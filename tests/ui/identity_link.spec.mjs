// The identity link (2026-12-05, CONFIG.IDENTITY_LINK_ENABLED; web/capture.js link): the flags set in the page with
// setFlags. On (with capture on and the Supabase REST endpoint stubbed): question 3's email, once accepted, posts one
// identity_link row { visitor, email lower-cased }; a load with an email already kept posts one, and the next load none
// (capture.linked); no events row carries the email. Off: no request to identity_link and no marker. /api/open is
// stubbed, so no model is called.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const BASE = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, FRONT_DOOR_ENABLED: true, CAPTURE_ENABLED: true };
const ON = { ...BASE, IDENTITY_LINK_ENABLED: true }, OFF = { ...BASE, IDENTITY_LINK_ENABLED: false };
const tools = kind => KIT.kinds.find(k => k.id === kind).examples.slice(0, 2).map(e => ({ name: e.name, url: e.url, free: e.free, own: false }));
const project = (i, title, kind, level) => ({
  id: `p${i}`, level, title, ship: "A public page that compares how three apps pitch their product.",
  atlas_skills: ["positioning_messaging", "gtm"], steps: ["Pick three apps.", "Copy each home page headline.", "Compare them in a table.", "Publish the page and share the link."],
  prompt: "Help me write a positioning teardown of three products. Compare their headlines and the proof each offers.",
  build_with: { kind, examples: tools(kind).map(t => t.name), tools: tools(kind) }, live_on: { place: "linkedin" },
  share: { place: "linkedin", how: "Post the page with one screenshot.", post: "I compared how three apps pitch themselves." },
  why_role: { text: "The role owns positioning.", posting_quote: null }, why_person: { text: "You sold software, so you know these buyers.", resume_quote: null },
});
const SET1 = [project(1, "A positioning teardown of three apps", "design_decks", "beginner"), project(2, "A launch brief for a partner program", "research", "beginner"), project(3, "A pricing page test plan", "dashboards", "intermediate")];

// page.linked: the identity_link POST bodies; page.posts: every Supabase POST as sent
async function open(visitor, hash, { storage = {}, flags = ON } = {}) {
  const page = await visitor.open({ storage, intake: false });
  page.linked = []; page.posts = []; page.asked = 0;
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    if (new URL(r.request().url()).pathname !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    page.asked++;
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, projects: SET1, model: "claude-opus-5-5", dropped: [] }) });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const req = r.request(), post = req.method() === "POST";
    if (post) { page.posts.push({ url: req.url(), body: req.postData() || "" }); if (/\/rest\/v1\/identity_link/.test(req.url())) page.linked.push(req.postDataJSON()); }
    return r.fulfill({ status: post ? 201 : 200, contentType: "application/json", body: post ? "" : "[]" });
  });
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const step = page => page.evaluate(() => location.hash).then(h => (/^#\/map\/find\/(\w+)/.exec(h) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").first().waitFor(); };
const linkPosts = page => page.posts.filter(p => /\/rest\/v1\/identity_link/.test(p.url));
// the three questions with question 3's email typed
async function walk(page, email) {
  await at(page, "roles");
  await page.click(`[data-fdrole="pmm"]`); await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`);
  await page.fill("#sp-email", email);
  await page.click("#sp-go");
  await expect.poll(() => page.asked).toBe(1);
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
}

test("identity link on: question 3's email posts one row with exactly visitor and the email lower-cased; no event carries it", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await walk(page, "  Ana.Lee@Example.COM ");
  await page.waitForTimeout(300);
  expect(page.linked).toHaveLength(1);
  expect(Object.keys(page.linked[0]).sort()).toEqual(["email", "visitor"]);
  expect(page.linked[0]).toEqual({ visitor: await page.evaluate(() => localStorage.getItem("capture.visitor")), email: "ana.lee@example.com" });
  expect(page.posts.some(p => /\/rest\/v1\/waitlist/.test(p.url)), "the waitlist row still goes").toBe(true);
  for (const p of page.posts.filter(p => /\/rest\/v1\/(events|ask_log|rewrite_log)/.test(p.url))) expect(p.body.toLowerCase()).not.toContain("ana.lee");
  const mark = await page.evaluate(() => localStorage.getItem("capture.linked"));
  expect(mark).not.toContain("@");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("identity link on: a load with an email kept posts one row; the next load posts none", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": HELD_TREE, "door.email": "Kept@Example.com", "door.where": "", "door.seen": "1" } });
  await expect.poll(() => page.linked.length).toBe(1);
  expect(page.linked[0]).toEqual({ visitor: await page.evaluate(() => localStorage.getItem("capture.visitor")), email: "kept@example.com" });
  await page.reload();
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  await page.waitForTimeout(500);
  expect(page.linked).toHaveLength(1);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("identity link off: question 3 and a load with an email kept send no request to identity_link and keep no marker", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME } });
  await walk(page, "ana.lee@example.com");
  await page.reload();
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  await page.waitForTimeout(500);
  expect(linkPosts(page)).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.getItem("capture.linked"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("door.email"))).toBe("ana.lee@example.com");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
