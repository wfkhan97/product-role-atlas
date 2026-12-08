// The rewrite log (2026-12-05, CONFIG.REWRITE_LOG_ENABLED; web/capture.js rewriteLog): the flags set in the page with
// setFlags. On (with capture on and the Supabase REST endpoint stubbed), one "Write three new ones" press that sends a
// reason posts one rewrite_log row with exactly visitor, text, role_id and cards; Try again after the failed rewrite
// posts none; the reason is in no event and no console line; the screen says nothing more than with the flag off. Off,
// or with capture off: no request to rewrite_log. /api/open is stubbed, so no model is called.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const BASE = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, FRONT_DOOR_ENABLED: true, CAPTURE_ENABLED: true };
const ON = { ...BASE, REWRITE_LOG_ENABLED: true }, OFF = { ...BASE, REWRITE_LOG_ENABLED: false };
const tools = kind => KIT.kinds.find(k => k.id === kind).examples.slice(0, 2).map(e => ({ name: e.name, url: e.url, free: e.free, own: false }));
const project = (i, title, kind, level) => ({
  id: `p${i}`, level, title, ship: "A public page that compares how three apps pitch their product.",
  atlas_skills: ["positioning_messaging", "gtm"], steps: ["Pick three apps.", "Copy each home page headline.", "Compare them in a table.", "Publish the page and share the link."],
  prompt: "Help me write a positioning teardown of three products. Compare their headlines and the proof each offers.",
  build_with: { kind, examples: tools(kind).map(t => t.name), tools: tools(kind) }, live_on: { place: "linkedin" },
  share: { place: "linkedin", how: "Post the page with one screenshot.", post: "I compared how three apps pitch themselves." },
  why_role: { text: "The role owns positioning.", posting_quote: null }, why_person: { text: "You sold software, so you know these buyers.", resume_quote: null },
});
const SET2 = [project(4, "A churn interview guide", "research", "beginner"), project(5, "A competitor price sheet", "design_decks", "beginner"), project(6, "A webinar funnel dashboard", "dashboards", "intermediate")];
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });
const tree = n => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; t.cards = t.cards.slice(0, n); return JSON.stringify(t); };
// words found nowhere else on the path, so a leak is plain
const REASON = "Fewer Quillbrook decks, more spreadsheet work please";

// page.asked: the /api/open bodies; page.logged: the rewrite_log POST bodies; page.posts: every Supabase POST as sent;
// page.lines: every console line
async function open(visitor, hash, { storage = {}, answer = () => ok(SET2), flags = ON } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false });
  page.asked = []; page.logged = []; page.posts = []; page.lines = [];
  page.on("console", m => page.lines.push(m.text()));
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    page.asked.push(r.request().postDataJSON());
    const a = answer(page.asked.length);
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const req = r.request(), post = req.method() === "POST";
    if (post) { page.posts.push({ url: req.url(), body: req.postData() || "" }); if (/\/rest\/v1\/rewrite_log/.test(req.url())) page.logged.push(req.postDataJSON()); }
    return r.fulfill({ status: post ? 201 : 200, contentType: "application/json", body: post ? "" : "[]" });
  });
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const cards = page => page.locator("#pj-row .pj-card");
const others = page => unexpected(page.consoleErrors).filter(e => !/Error: open 500|status of 500/.test(e.text));
const rewriteLogPosts = page => page.posts.filter(p => /\/rest\/v1\/rewrite_log/.test(p.url));

test("rewrite log on: one press posts one rewrite_log row with exactly visitor, text, role_id and cards; Try again after a failure posts none; the reason goes nowhere else", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree(2) }, answer: n => n === 1 ? { status: 500, body: {} } : ok(SET2) });
  await expect(cards(page)).toHaveCount(2);
  await page.click("#pj-none-open"); await page.fill("#pj-fb", "  " + REASON + "  ");
  await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(1);
  await expect(page.locator("#open-why")).toBeVisible();
  await expect.poll(() => page.logged.length).toBe(1);
  const row = page.logged[0];
  expect(Object.keys(row).sort()).toEqual(["cards", "role_id", "text", "visitor"]);
  expect(row).toEqual({ visitor: row.visitor, text: REASON, role_id: "pmm", cards: 2 });
  expect(row.visitor).toMatch(/^[0-9a-f]{24}$/);
  expect(row.visitor).toBe(await page.evaluate(() => localStorage.getItem("capture.visitor")));
  // OPEN_FOCUS_ENABLED (2026-12-08): the press's reason rides in focus, its spaces made one, and not in feedback
  expect(page.asked[0].focus).toBe(REASON); expect(page.asked[0].feedback).toBe("");
  // Try again sends the reason again, and logs nothing more: the press was logged once
  await page.click("#open-retry");
  await expect.poll(() => page.asked.length).toBe(2);
  await expect(cards(page)).toHaveCount(3);
  await page.waitForTimeout(300);
  expect(page.logged).toHaveLength(1);
  // the reason reaches rewrite_log alone: no event, no ask_log, no console line
  for (const p of page.posts.filter(p => !/\/rest\/v1\/rewrite_log/.test(p.url))) expect(p.body).not.toContain("Quillbrook");
  for (const l of page.lines) expect(l).not.toContain("Quillbrook");
  expect(others(page)).toEqual([]);
});

test("rewrite log on, front door off: the projects page's press posts one row too, with the cards on screen", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: { ...ON, FRONT_DOOR_ENABLED: false }, storage: { resume: RESUME, "open.tree": tree(3) } });
  await expect(cards(page)).toHaveCount(3);
  await page.click("#pj-none-open"); await page.fill("#pj-fb", REASON);
  await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(1);
  await expect.poll(() => page.logged.length).toBe(1);
  expect(page.logged[0]).toEqual({ visitor: page.logged[0].visitor, text: REASON, role_id: "pmm", cards: 3 });
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("rewrite log off, or capture off: the press sends the write and no request goes to rewrite_log; the screen is the same as with it on", async ({ visitor }) => {
  const texts = [];
  for (const flags of [OFF, { ...ON, CAPTURE_ENABLED: false }, ON]) {
    const page = await open(visitor, "#/home", { flags, storage: { resume: RESUME, "open.tree": tree(3) } });
    await expect(cards(page)).toHaveCount(3);
    await page.click("#pj-none-open"); await page.fill("#pj-fb", REASON);
    texts.push(await page.locator("#main").innerText());
    await page.click("#pj-rewrite");
    await expect.poll(() => page.asked.length).toBe(1);
    await expect(cards(page).first().locator("h2")).toHaveText(SET2[0].title);
    texts.push(await page.locator("#main").innerText());
    await page.waitForTimeout(300);
    if (flags === ON) expect(rewriteLogPosts(page)).toHaveLength(1);
    else expect(rewriteLogPosts(page), JSON.stringify(flags)).toHaveLength(0);
    expect(unexpected(page.consoleErrors)).toEqual([]);
  }
  // no text on any screen: with the box open and after the new set, the page reads the same with the flag on and off
  expect(texts[4]).toBe(texts[0]);
  expect(texts[5]).toBe(texts[1]);
});
