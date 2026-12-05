// After Harsh's session (2026-12-04; built 2026-12-05), the front door set on in the page with setFlags and each item's
// flags-off case beside it: A, the heading over the cards counts them; B, "Write three new ones" needs a reason of ten
// characters; C, a job the person carried in is named on home and the wait (never the company's own postings, never
// sent with its mark), and question 1 gets back only that job from a tree when no answers are kept; E, the funnel's
// counts on the path, read from the Supabase events POSTs. /api/open is stubbed, so no model is called.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, H = FD.home, P = Copy.map.open.projects;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const BASE = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, SIDE_MENU_ENABLED: false, ASK_ENABLED: false };
const ON = { ...BASE, FRONT_DOOR_ENABLED: true }, OFF = { ...BASE, FRONT_DOOR_ENABLED: false };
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
const SET2 = [project(4, "A churn interview guide", "research", "beginner"), project(5, "A competitor price sheet", "design_decks", "beginner"), project(6, "A webinar funnel dashboard", "dashboards", "intermediate")];
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });
// a held tree (the fixture's three cards) with `n` cards and the jobs given
const tree = ({ n = 3, jobs } = {}) => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; t.cards = t.cards.slice(0, n); if (jobs) t.jobs = jobs; return JSON.stringify(t); };
const JOBS = [{ id: "p101", title: "Product Marketing Manager", company: "Acme", role: "pmm", picked: true }, { id: "p102", title: "Senior PMM", company: "Globex", role: "pmm", picked: false }, { id: "p103", title: "PMM, Growth", company: "Globex", role: "pmm", picked: false }];

// `answer(body, n)`: the stub's reply to the nth write ({ status, body, hold }); page.asked: the /api/open bodies;
// page.events: the rows POSTed to the events table
async function open(visitor, hash, { storage = {}, answer = () => ok(SET1), flags = ON } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false });
  page.asked = []; page.events = [];
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const body = r.request().postDataJSON(); page.asked.push(body);
    const a = answer(body, page.asked.length);
    if (a.hold) await a.hold;
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const post = r.request().method() === "POST";
    if (post && /\/rest\/v1\/events/.test(r.request().url())) page.events.push(r.request().postDataJSON());
    return r.fulfill({ status: post ? 201 : 200, contentType: "application/json", body: post ? "" : "[]" });
  });
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const step = page => hashOf(page).then(h => (/^#\/map\/find\/(\w+)/.exec(h) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").first().waitFor(); };
const cards = page => page.locator("#pj-row .pj-card");
// the console errors a failed write logs on purpose (writeOpen's catch) are expected here
const others = page => unexpected(page.consoleErrors).filter(e => !/Error: open (429|500)|status of (429|500)/.test(e.text));
const ctas = page => page.events.filter(e => /^cta_/.test(e.name)).map(e => `${e.cta}:${e.name.slice(4)}`);
const NEW_IDS = /^(front_(q1|q2|resume_file|resume_typed|company|carried|tune|see_jobs|see_people)|open_fail_(limit|timeout|other))$/;

// ---------- A. the heading counts the cards ----------
test("A: the heading over the cards says how many, on home and on the projects page; the crumb and the tab keep Your projects", async ({ visitor }) => {
  for (const [n, words] of [[3, "Three projects for you to build"], [2, "Two projects for you to build"], [1, "One project for you to build"]]) {
    const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree({ n }) } });
    await expect(cards(page)).toHaveCount(n);
    await expect(page.locator(".pj h1")).toHaveText(words);
    await expect(page.locator(".pj h1")).toHaveText(H.cardsHeading[n]);
    await page.evaluate(() => { location.hash = "#/map/projects"; });
    await expect(page.locator("#crumbs .here")).toHaveText(P.heading);
    await expect(page.locator(".pj h1")).toHaveText(words);
    await expect.poll(() => page.title()).toMatch(new RegExp("^" + P.heading));
    expect(unexpected(page.consoleErrors)).toEqual([]);
  }
});

test("A: a new set's heading follows the new cards and takes the focus; a failed first write keeps Your projects", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree({ n: 2 }) }, answer: () => ok(SET2) });
  await expect(page.locator(".pj h1")).toHaveText(H.cardsHeading[2]);
  await page.click("#pj-none-open"); await page.fill("#pj-fb", "Shorter projects please");
  await page.click("#pj-rewrite");
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator(".pj h1")).toHaveText(H.cardsHeading[3]);
  await expect(page.locator(".pj h1")).toBeFocused();
  // no cards: a first write that failed draws the wait's failure under Your projects
  const t = JSON.parse(tree()); t.cards = null;
  const p2 = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": JSON.stringify(t) }, answer: () => ({ status: 500, body: {} }) });
  await expect(p2.locator("#fd-fail")).toBeVisible();
  await expect(p2.locator("#fd-wait h1")).toHaveText(P.heading);
});

test("A, flags off: the projects page's heading stays Your projects over three cards", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: OFF, storage: { resume: RESUME, "open.tree": tree() } });
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator(".pj h1")).toHaveText(P.heading);
});

// ---------- B. a new set needs a reason ----------
test("B: under What should be different, a short reason sends nothing, says what is missing and keeps the focus; ten characters send it with the titles to avoid", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree() }, answer: (b, n) => n === 1 ? { status: 500, body: {} } : ok(SET2) });
  await page.click("#pj-none-open");
  const box = page.locator("#pj-fb"), need = page.locator("#pj-fb-n");
  await expect(page.locator("#pj-fb-lead")).toHaveText(H.reason);
  await expect(page.locator("#pj-fb-lead")).toHaveText("Tell me what to change, so the next three fit you better.");
  await expect(box).toHaveAttribute("aria-describedby", "pj-fb-lead pj-fb-n");
  await expect(need).toHaveAttribute("aria-live", "polite");
  await expect(need).toHaveText(Copy.fill(FD.resume.min, { n: 10 }));
  // empty: nothing sent, the box focused and marked
  await page.click("#pj-rewrite");
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute("aria-invalid", "true");
  await expect(need).toHaveClass(/fd-need-err/);
  // nine characters after trimming: one more
  await page.fill("#pj-fb", "  Less text  ");
  await expect(need).toHaveText(FD.resume.shortOne);
  await page.click("#pj-rewrite");
  await expect(box).toBeFocused();
  await page.waitForTimeout(300);
  expect(page.asked.length, "nothing was sent").toBe(0);
  // ten: the line clears and the press sends the reason and the titles shown
  await page.fill("#pj-fb", "Less text.");
  await expect(need).toHaveText("");
  await expect(box).not.toHaveAttribute("aria-invalid", "true");
  await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(1);
  expect(page.asked[0].feedback).toBe("Less text.");
  expect(page.asked[0].avoid).toEqual(SET1.map(p => p.title));
  // the write failed: Try again sends the kept reason, with no new check
  await page.locator("#open-retry").click();
  await expect.poll(() => page.asked.length).toBe(2);
  expect(page.asked[1].feedback).toBe("Less text.");
  await expect(cards(page).first().locator("h2")).toHaveText(SET2[0].title);
  expect(others(page)).toEqual([]);
});

test("B, flags off: an empty box still writes a new set, with no line under it", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: OFF, storage: { resume: RESUME, "open.tree": tree() }, answer: () => ok(SET2) });
  await page.click("#pj-none-open");
  await expect(page.locator("#pj-fb-lead, #pj-fb-n")).toHaveCount(0);
  await expect(page.locator("#pj-fb")).not.toHaveAttribute("aria-describedby", /.+/);
  await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(1);
  expect(page.asked[0].feedback).toBe("");
});

// ---------- C. a carried job is named ----------
// the first open posting of a role in the jobs file the page reads, as Browse jobs holds it
const firstRow = (page, role) => page.evaluate(async role => { const st = window.Jobs.openStore(await (await fetch("data/jobs_open.json")).json(), !!(window.CONFIG || {}).TECH_ENABLED); for (const r of st.byId.values()) if (r.role === role && r.title && r.company) return { id: r.id, role: r.role, title: r.title, company: r.company, key: window.Jobs.jobKey(r.url) }; return null; }, role);

test("C and E: a job carried in with a company named: home and the wait name the carried job only, the request's jobs carry no mark, and the counts go up without a name", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/explore", { storage: { resume: RESUME }, answer: () => ({ ...ok(SET1), hold }) });
  const row = await firstRow(page, "product.pm");
  expect(row).not.toBeNull();
  await page.evaluate(h => { location.hash = h; }, `#/map?role=${row.role}&job=${row.id}&key=${row.key}`);
  await at(page, "roles");
  await expect(page.locator("#sp-jpicked .sp-jrow")).toHaveCount(1, { timeout: 60_000 });
  await expect.poll(() => ctas(page)).toContain("front_carried:shown");
  // a company: its newest postings join the picks
  await page.click("#fd-co"); await page.fill("#fd-co", "a");
  const first = page.locator("#fd-co-list [data-co]").first();
  await first.waitFor({ timeout: 30_000 });
  const company = await first.getAttribute("data-co");
  await first.click();
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  // the wait names the carried job
  const line = Copy.fill(H.forJob, { title: row.title, company: row.company });
  await expect(page.locator("#fd-wait-job")).toHaveText(line, { timeout: 60_000 });
  await expect.poll(() => page.asked.length).toBe(1);
  const jobs = page.asked[0].jobs;
  expect(jobs[0]).toEqual({ title: row.title, company: row.company, role: row.role });
  for (const j of jobs) expect(Object.keys(j).sort()).toEqual(["company", "role", "title"]);
  release();
  await expect.poll(() => hashOf(page)).toBe("#/home");
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator("#fd-goal-job")).toHaveText(line);
  const held = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")));
  expect(held.jobs[0]).toMatchObject({ id: row.id, picked: true });
  for (const j of held.jobs.slice(1)) expect(j.picked).toBe(false);
  // E: the counts of this path, and no name or typed word in any event
  const got = ctas(page);
  for (const c of ["front_carried:shown", "front_q1:done", "front_company:done", "front_q2:done", "front_resume_file:done"]) expect(got).toContain(c);
  expect(got).not.toContain("front_resume_typed:done");
  expect(got.filter(c => c === "front_carried:shown")).toHaveLength(1);
  const sent = JSON.stringify(page.events);
  for (const w of [company, row.company, row.title, EMAIL]) expect(sent).not.toContain(w);
  // C, the check: no answers kept here, Change opens question 1 with the carried job alone, never the company's postings
  await page.evaluate(() => localStorage.removeItem("open.flow"));
  await page.evaluate(() => { location.hash = "#/map/find/roles"; });
  await at(page, "roles");
  await expect(page.locator("#sp-jpicked .sp-jrow")).toHaveCount(1, { timeout: 60_000 });
  await expect(page.locator("#sp-jpicked .sp-jrow")).toContainText(row.title);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("open.flow")))).jobs).toEqual([row.id]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("C: two picked jobs read as a count; a tree built before the mark shows no chip", async ({ visitor }) => {
  const two = JOBS.map((j, i) => ({ ...j, picked: i < 2 }));
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree({ jobs: two }) } });
  await expect(page.locator("#fd-goal-job")).toHaveText(Copy.fill(H.forJobs, { n: 2 }));
  await expect(page.locator("#fd-goal-job")).toHaveText("For 2 jobs you picked");
  const old = JOBS.map(({ picked, ...j }) => j);
  const p2 = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree({ jobs: old }) } });
  await expect(cards(p2)).toHaveCount(3);
  await expect(p2.locator("#fd-goal-job")).toHaveCount(0);
  await expect(p2.locator("#fd-goal")).not.toContainText("For");
});

test("C, flags off: no chip, and a new set's request carries jobs as title, company and role only", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: OFF, storage: { resume: RESUME, "open.tree": tree({ jobs: JOBS }) }, answer: () => ok(SET2) });
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator("#fd-goal, #fd-goal-job")).toHaveCount(0);
  await page.click("#pj-none-open"); await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(1);
  expect(page.asked[0].jobs).toEqual(JOBS.map(({ title, company, role }) => ({ title, company, role })));
});

// ---------- E. counts on the path ----------
test("E: typed lines count as typed, never their words; a limit and a failure count by kind; Tune, See jobs and See people count a press", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { answer: (b, n) => n === 1 ? { status: 429, body: { error: "rate_limited", scope: "ip" } } : n === 2 ? { status: 500, body: {} } : ok(SET1) });
  await at(page, "roles");
  await page.click(`[data-fdrole="pmm"]`);
  await page.click("#sp-go"); await at(page, "resume");
  const typed = "Two years as an analyst at a bank. I built its weekly risk dashboard in Excel and SQL for the desk.";
  await page.fill("#fd-typed", typed);
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect(page.locator("#fd-fail")).toHaveText(FD.wait.limitedIp, { timeout: 60_000 });
  await expect.poll(() => ctas(page)).toContain("open_fail_limit:shown");
  await page.click("#fd-retry");
  await expect(page.locator("#fd-fail")).toHaveText(FD.wait.failed);
  await expect.poll(() => ctas(page)).toContain("open_fail_other:shown");
  await page.click("#fd-retry");
  await expect(cards(page)).toHaveCount(3);
  let got = ctas(page);
  for (const c of ["front_q1:done", "front_q2:done", "front_resume_typed:done"]) expect(got).toContain(c);
  for (const c of ["front_company:done", "front_resume_file:done", "front_carried:shown", "open_fail_timeout:shown"]) expect(got).not.toContain(c);
  expect(got.filter(c => c === "open_fail_limit:shown")).toHaveLength(1);
  expect(got.filter(c => c === "open_fail_other:shown")).toHaveLength(1);
  expect(JSON.stringify(page.events)).not.toContain("analyst");
  // home's three links
  await expect.poll(() => hashOf(page)).toBe("#/home");
  await page.click("#fd-jobs");
  await expect.poll(() => ctas(page)).toContain("front_see_jobs:click");
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#fd-people").click();
  await expect.poll(() => ctas(page)).toContain("front_see_people:click");
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#fd-tune").click();
  await expect.poll(() => ctas(page)).toContain("front_tune:click");
  for (const e of page.events.filter(e => NEW_IDS.test(e.cta || ""))) {
    for (const k of Object.keys(e)) expect(["name", "session", "stage", "program", "role_id", "field_id", "visitor", "screen", "user_id", "cta"], `${e.cta}: ${k}`).toContain(k);
    expect(e.program).toBeNull(); expect(e.field_id).toBeNull(); expect(e.role_id).toBeNull();
  }
  // About's privacy line says what is counted
  await page.evaluate(() => { location.hash = "#/about"; });
  await expect(page.getByText(Copy.about.privacyFront.replace(/résumé/g, "resume"), { exact: false })).toBeVisible();
  expect(others(page)).toEqual([]);
});

test("E, flags off: none of the new counts on a failed new set and the links of the projects page; About says nothing new", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: OFF, storage: { resume: RESUME, "open.tree": tree() }, answer: () => ({ status: 429, body: { error: "rate_limited", scope: "email" } }) });
  await page.click("#pj-none-open"); await page.fill("#pj-fb", "Less writing please"); await page.click("#pj-rewrite");
  await expect(page.locator("#open-why")).toBeVisible();
  await page.waitForTimeout(500);
  expect(page.events.length, "capture sends on this path").toBeGreaterThan(0);
  expect(page.events.filter(e => NEW_IDS.test(e.cta || ""))).toEqual([]);
  await page.evaluate(() => { location.hash = "#/about"; });
  await page.locator("#main h1").first().waitFor();
  await expect(page.getByText("On the three questions", { exact: false })).toHaveCount(0);
});
