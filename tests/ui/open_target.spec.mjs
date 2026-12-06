// The target: a role, a level and a company (2026-12-05, CONFIG.OPEN_TARGET_ENABLED; PLAN.md "The target"): the front
// door set on in the page with setFlags, the target flag on or off the same way. With no company and no job picked
// above Senior the request is the same bytes as with the flag off; a company adds only its postings in reach and sends
// `target` { company, n }; a company with none in reach sends n 0, no job of its, and home says so in one line; a job
// carried in above Senior stays named, is read bare, sends `above`, and home says so. The flag off: no target. The
// jobs are the committed web/data/jobs_open.json as the page reads it; /api/open is stubbed, so no model is called.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), H = Copy.map.front.home;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const BASE = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, FRONT_DOOR_ENABLED: true, OPEN_EXTRAS_ENABLED: false };
const ON = { ...BASE, OPEN_TARGET_ENABLED: true }, OFF = { ...BASE, OPEN_TARGET_ENABLED: false };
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
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });

// page.asked: the /api/open bodies parsed; page.raw: the same as sent
async function open(visitor, hash, { storage = {}, answer = () => ok(SET1), flags = ON } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false });
  page.asked = []; page.raw = [];
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    page.raw.push(r.request().postData()); page.asked.push(r.request().postDataJSON());
    const a = answer(page.asked[page.asked.length - 1], page.asked.length);
    if (a.hold) await a.hold;
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const step = page => hashOf(page).then(h => (/^#\/map\/find\/(\w+)/.exec(h) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").first().waitFor(); };
const cards = page => page.locator("#pj-row .pj-card");
const tree = page => page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")));
// the jobs file as the page reads it: a role's rows, each with whether it is in reach (window.Jobs.inReach)
const roleRows = (page, role) => page.evaluate(async role => {
  const st = window.Jobs.openStore(await (await fetch("data/jobs_open.json")).json(), !!(window.CONFIG || {}).TECH_ENABLED);
  return [...st.byId.values()].filter(r => r.role === role && r.title && r.company).map(r => ({ id: r.id, role: r.role, title: r.title, company: r.company, level: r.level, reach: window.Jobs.inReach(r), key: window.Jobs.jobKey(r.url) }));
}, role);
// question 1 with a role chip and, when given, a company typed whole and picked from the list; then 2 and 3
async function pickCompany(page, name) {
  await page.click("#fd-co"); await page.fill("#fd-co", name);
  const hit = page.locator(`#fd-co-list [data-co="${name.replace(/"/g, '\\"')}"]`);
  await hit.waitFor({ timeout: 30_000 }); await hit.click();
  await expect(page.locator("#fd-co-on")).toContainText(name);
}
async function walk(page, { role = "product.pm", company = null, chip = true } = {}) {
  await at(page, "roles");
  if (chip) await page.click(`[data-fdrole="${role}"]`);
  if (company) await pickCompany(page, company);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(1);
}
const home = async page => { await expect.poll(() => hashOf(page)).toBe("#/home"); await expect(cards(page)).toHaveCount(3); };

test("the target: the flag on with no company and no job sends the same bytes as the flag off, with no target key, and home has no line", async ({ visitor }) => {
  const on = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await walk(on); await home(on);
  const off = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME } });
  await walk(off); await home(off);
  expect(on.raw[0]).toBe(off.raw[0]);
  const keys = Object.keys(JSON.parse(on.raw[0]));
  expect(keys).toEqual(["email", "text", "roles", "posting", "answers"]);
  expect((await tree(on)).target).toBeUndefined();
  await expect(on.locator("#fd-target")).toHaveCount(0);
  expect(unexpected(on.consoleErrors)).toEqual([]);
});

test("the target: a company with postings in reach sends only those as its jobs and target { company, n } last; the tree's posting holds no out-of-reach title; no home line", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  const rows = await roleRows(page, "product.pm");
  // the company with the most product.pm postings out of reach among those with one in reach or more (twenty at most)
  const by = new Map(); for (const r of rows) { const c = by.get(r.company) || { in: 0, out: 0 }; r.reach ? c.in++ : c.out++; by.set(r.company, c); }
  const [company] = [...by].filter(([, c]) => c.in >= 1 && c.out >= 1 && c.in + c.out <= 20).sort((a, b) => b[1].out - a[1].out || a[0].localeCompare(b[0]))[0];
  const inTitles = new Set(rows.filter(r => r.company === company && r.reach).map(r => r.title));
  const outOnly = rows.filter(r => r.company === company && !r.reach && !inTitles.has(r.title)).map(r => r.title);
  expect(outOnly.length).toBeGreaterThan(0);
  await walk(page, { company });
  const body = page.asked[0];
  expect(body.jobs.length).toBeGreaterThan(0);
  for (const j of body.jobs) { expect(j.company).toBe(company); expect(inTitles.has(j.title), j.title).toBe(true); }
  expect(body.target).toEqual({ company, n: body.jobs.length });
  expect(Object.keys(body).pop(), "target after every other key").toBe("target");
  for (const t of outOnly) expect(body.posting).not.toContain(t);
  await home(page);
  expect((await tree(page)).target).toEqual({ company, n: body.jobs.length });
  await expect(page.locator("#fd-target")).toHaveCount(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the target: Product Manager at Spotify (its one posting a VP's): n 0, no job of Spotify sent, an empty posting, and home says so in one line under the goal", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  const spotify = (await roleRows(page, "product.pm")).filter(r => r.company === "Spotify");
  expect(spotify.length).toBeGreaterThan(0);
  expect(spotify.every(r => !r.reach), "as web/data/jobs_open.json stands: none in reach").toBe(true);
  await walk(page, { company: "Spotify" });
  const body = page.asked[0];
  expect(body.jobs).toBeUndefined();
  expect(body.posting).toBe("");
  expect(body.target).toEqual({ company: "Spotify", n: 0 });
  expect(Object.keys(body)).toEqual(["email", "text", "roles", "posting", "answers", "target"]);
  await home(page);
  const role = (await page.locator("#fd-goal .fd-chip").first().textContent()).trim();
  const line = page.locator("#fd-target");
  await expect(line).toHaveText(Copy.fill(H.targetNone, { company: "Spotify", role }));
  expect(await page.evaluate(() => { const g = document.querySelector("#fd-goal"), t = document.querySelector("#fd-target"); return g.nextElementSibling === t; }), "right under the goal chips").toBe(true);
  await expect(line).not.toContainText(/keep|kept|private|browser/i);
  expect((await tree(page)).target).toEqual({ company: "Spotify", n: 0 });
  // "None of these" sends the target again
  await page.click("#pj-none-open"); await page.fill("#pj-fb", "Shorter projects please"); await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(2);
  expect(page.asked[1].target).toEqual({ company: "Spotify", n: 0 });
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the target: a job carried in at VP stays picked and named on the wait and home, is read bare, sends above with that job's company and no n, and home says so", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/explore", { storage: { resume: RESUME }, answer: () => ({ ...ok(SET1), hold }) });
  const vp = (await roleRows(page, "product.pm")).find(r => r.level === "vp" && r.company === "Spotify") || (await roleRows(page, "product.pm")).find(r => r.level === "vp");
  expect(vp).toBeTruthy();
  await page.evaluate(h => { location.hash = h; }, `#/map?role=${vp.role}&job=${vp.id}&key=${vp.key}`);
  await at(page, "roles");
  await expect(page.locator("#sp-jpicked .sp-jrow")).toHaveCount(1, { timeout: 60_000 });
  await walk(page, { chip: false });
  const named = Copy.fill(H.forJob, { title: vp.title, company: vp.company });
  await expect(page.locator("#fd-wait-job")).toHaveText(named, { timeout: 60_000 });
  const body = page.asked[0];
  expect(body.jobs).toEqual([{ title: vp.title, company: vp.company, role: vp.role }]);
  expect(body.target).toEqual({ company: vp.company, above: true });
  expect(Object.keys(body).pop()).toBe("target");
  expect(body.posting.startsWith(`Job 1: ${vp.title} at ${vp.company}\nRole: `)).toBe(true);
  for (const w of ["Level:", "Years of experience", "The posting asks for"]) expect(body.posting).not.toContain(w);
  release();
  await home(page);
  await expect(page.locator("#fd-goal-job")).toHaveText(named);
  const role = (await page.locator("#fd-goal .fd-chip").first().textContent()).trim();
  await expect(page.locator("#fd-target")).toHaveText(Copy.fill(H.targetAbove, { a: /^[aeiou]/i.test(role) ? "an" : "a", role }));
  const held = await tree(page);
  expect(held.jobs).toEqual([expect.objectContaining({ id: vp.id, picked: true })]);
  expect(held.target).toEqual({ company: vp.company, above: true });
  expect(held.posting).not.toContain("Level:");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the target, the flag off: Spotify's VP posting joins as before, no target in any request, no line on home though the tree holds one", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME } });
  await walk(page, { company: "Spotify" });
  const body = page.asked[0];
  expect(body.target).toBeUndefined();
  expect((body.jobs || []).map(j => j.company)).toContain("Spotify");
  expect(body.posting).toContain("Level:");
  await home(page);
  const held = await tree(page);
  expect(held.target).toBeUndefined();
  await expect(page.locator("#fd-target")).toHaveCount(0);
  // a tree built with the flag on, read with it off: no line, and a write sends no target
  held.target = { company: "Spotify", n: 0 };
  const p2 = await open(visitor, "#/home", { flags: OFF, storage: { resume: RESUME, "open.tree": JSON.stringify(held) } });
  await expect(cards(p2)).toHaveCount(3);
  await expect(p2.locator("#fd-target")).toHaveCount(0);
  await p2.click("#pj-none-open"); await p2.fill("#pj-fb", "Shorter projects please"); await p2.click("#pj-rewrite");
  await expect.poll(() => p2.asked.length).toBe(1);
  expect(p2.asked[0].target).toBeUndefined();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
