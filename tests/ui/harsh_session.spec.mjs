// After Harsh's session (2026-12-04; built 2026-12-05), the front door set on in the page with setFlags and each item's
// flags-off case beside it: A, the heading over the cards counts them; B, "Write three new ones" needs a reason of ten
// characters, and the one line under the box turns amber on a short press; C, a job the person carried in is named on
// home and the wait (never the company's own postings, never sent with its mark), and question 1 gets back only that
// job from a tree when no answers are kept; E, the funnel's counts on the path, read from the Supabase events POSTs;
// L, one list of projects (home), every way back goes there; F, Forget them asks once, its yes neutral, and no line
// under the cards or beside Forget on About you says what is kept (About alone says it). /api/open is stubbed, so no
// model is called.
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
// home's See jobs and See people with the owner's words of 2026-12-06 off (UAT_COPY_ENABLED takes them away; tests/ui/uat_dec6.spec.mjs holds it on)
const ON_OLD_WORDS = { ...ON, UAT_COPY_ENABLED: false };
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
test("A: the heading over the cards says how many on home; a picked project's crumb keeps Your projects", async ({ visitor }) => {
  for (const [n, words] of [[3, "Three projects for you to build"], [2, "Two projects for you to build"], [1, "One project for you to build"]]) {
    const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree({ n }) } });
    await expect(cards(page)).toHaveCount(n);
    await expect(page.locator(".pj h1")).toHaveText(words);
    await expect(page.locator(".pj h1")).toHaveText(H.cardsHeading[n]);
    // #/map/projects is home with the front door (L below)
    await page.evaluate(() => { location.hash = "#/map/projects"; });
    await expect.poll(() => hashOf(page)).toBe("#/home");
    await expect(page.locator(".pj h1")).toHaveText(words);
    await cards(page).first().locator("[data-pick]").click();
    await expect(page.locator("#crumbs a").first()).toHaveText(P.heading);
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
test("B: under What should be different, one line; a short reason sends nothing, turns that line amber, marks the box and keeps the focus; ten characters send it with the titles to avoid", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree() }, answer: (b, n) => n === 1 ? { status: 500, body: {} } : ok(SET2) });
  await page.click("#pj-none-open");
  const box = page.locator("#pj-fb"), line = page.locator("#pj-fb-lead");
  await expect(line).toHaveText(H.reason);
  await expect(line).toHaveText("Tell me what to change, so the next three fit you better.");
  // the one line: no count of what is missing (the "Write N more characters" line went, 2026-12-05)
  await expect(page.locator("#pj-fb-n")).toHaveCount(0);
  await expect(page.locator("#pj-none p.small")).toHaveCount(1);
  for (const w of [Copy.fill(FD.resume.min, { n: 10 }), FD.resume.shortOne, "more characters"]) await expect(page.locator("#pj-none")).not.toContainText(w);
  await expect(box).toHaveAttribute("aria-describedby", "pj-fb-lead");
  await expect(line).toHaveAttribute("role", "status");
  await expect(line).toHaveClass(/muted/);
  await expect(line).not.toHaveClass(/fd-need-err/);
  // empty: nothing sent, the box focused and marked, the line amber with the same words
  await page.click("#pj-rewrite");
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute("aria-invalid", "true");
  await expect(line).toHaveClass(/fd-need-err/);
  await expect(line).not.toHaveClass(/muted/);
  await expect(line).toHaveText(H.reason);
  expect(await line.evaluate(el => getComputedStyle(el).color)).toBe(await page.evaluate(() => { const s = document.createElement("span"); s.style.color = "var(--warning)"; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; }));
  await expect(page.locator("#pj-rewrite")).toBeEnabled();
  // nine characters after trimming: still amber, still nothing sent
  await page.fill("#pj-fb", "  Less text  ");
  await expect(line).toHaveClass(/fd-need-err/);
  await page.click("#pj-rewrite");
  await expect(box).toBeFocused();
  await expect(line).toHaveText(H.reason);
  await page.waitForTimeout(300);
  expect(page.asked.length, "nothing was sent").toBe(0);
  // ten: the amber and the mark clear as it is typed, and the press sends the reason and the titles shown
  await page.fill("#pj-fb", "Less text.");
  await expect(line).not.toHaveClass(/fd-need-err/);
  await expect(line).toHaveClass(/muted/);
  await expect(box).not.toHaveAttribute("aria-invalid", "true");
  await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(1);
  // OPEN_FOCUS_ENABLED (2026-12-08): the reason rides in focus, not in feedback
  expect(page.asked[0].focus).toBe("Less text."); expect(page.asked[0].feedback).toBe("");
  expect(page.asked[0].avoid).toEqual(SET1.map(p => p.title));
  // the write failed: Try again sends the kept reason, with no new check
  await page.locator("#open-retry").click();
  await expect.poll(() => page.asked.length).toBe(2);
  expect(page.asked[1].focus).toBe("Less text.");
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
  const page = await open(visitor, "#/map", { flags: ON_OLD_WORDS, answer: (b, n) => n === 1 ? { status: 429, body: { error: "rate_limited", scope: "ip" } } : n === 2 ? { status: 500, body: {} } : ok(SET1) });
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
  expect(others(page)).toEqual([]);
});

test("E, flags off: none of the new counts on a failed new set and the links of the projects page", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: OFF, storage: { resume: RESUME, "open.tree": tree() }, answer: () => ({ status: 429, body: { error: "rate_limited", scope: "email" } }) });
  await page.click("#pj-none-open"); await page.fill("#pj-fb", "Less writing please"); await page.click("#pj-rewrite");
  await expect(page.locator("#open-why")).toBeVisible();
  await page.waitForTimeout(500);
  expect(page.events.length, "capture sends on this path").toBeGreaterThan(0);
  expect(page.events.filter(e => NEW_IDS.test(e.cta || ""))).toEqual([]);
});

// ---------- L. one list of projects ----------
const firstId = page => page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).cards[0].id);

test("L: every way back from a picked project goes home, and #/map/projects lands on home without a new history entry", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { flags: ON_OLD_WORDS, storage: { resume: RESUME, "open.tree": tree() } });
  await expect(cards(page)).toHaveCount(3);
  const id = await firstId(page);
  // a direct visit: home, the address replaced (the assignment's own entry, none more), the goal and the ways onward
  const n0 = await page.evaluate(() => history.length);
  await page.evaluate(() => { location.hash = "#/map/projects"; });
  await expect.poll(() => hashOf(page)).toBe("#/home");
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator("#fd-goal")).toBeVisible();
  await expect(page.locator("#fd-jobs")).toBeVisible();
  expect(await page.evaluate(() => history.length)).toBe(n0 + 1);
  // a bare #/map with none picked: home too
  await page.evaluate(() => { location.hash = "#/map"; });
  await expect.poll(() => hashOf(page)).toBe("#/home");
  // the picked project: See the other two, the foot link and the crumb point home
  await cards(page).first().locator("[data-pick]").click();
  await expect.poll(() => hashOf(page)).toBe("#/map/projects/" + id);
  await expect(page.locator("#pj-back")).toHaveAttribute("href", "#/home");
  await expect(page.locator(".pj-foot a")).toHaveAttribute("href", "#/home");
  await expect(page.locator("#crumbs a").first()).toHaveAttribute("href", "#/home");
  await expect(page.locator("#crumbs a").first()).toHaveText(P.heading);
  // a bare #/map with one picked still opens it
  await page.evaluate(() => { location.hash = "#/map"; });
  await expect.poll(() => hashOf(page)).toBe("#/map/projects/" + id);
  await page.click("#pj-back");
  await expect.poll(() => hashOf(page)).toBe("#/home");
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator("#fd-goal")).toBeVisible();
  // a project that is gone: its button goes home
  await page.evaluate(() => { location.hash = "#/map/projects/nope"; });
  await expect(page.locator("#main .pj a.btn.primary")).toHaveAttribute("href", "#/home");
  await expect(page.locator("#crumbs a").first()).toHaveAttribute("href", "#/home");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("L: with the parts on, See the other two goes home from each part, and the part's address keeps working", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { flags: { ...ON, PROJECT_PARTS_ENABLED: true }, storage: { resume: RESUME, "open.tree": tree() } });
  const id = await firstId(page);
  for (const part of ["", "/build", "/share"]) {
    await page.evaluate(h => { location.hash = h; }, "#/map/projects/" + id + part);
    await expect.poll(() => hashOf(page)).toBe("#/map/projects/" + id + part);
    await expect(page.locator("#pj-back")).toHaveAttribute("href", "#/home");
  }
  await page.click("#pj-back");
  await expect.poll(() => hashOf(page)).toBe("#/home");
  await expect(cards(page)).toHaveCount(3);
});

test("L, flags off: the projects page stays, and a picked project goes back to it", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: OFF, storage: { resume: RESUME, "open.tree": tree() } });
  await expect(cards(page)).toHaveCount(3);
  expect(await hashOf(page)).toBe("#/map/projects");
  const id = await firstId(page);
  await cards(page).first().locator("[data-pick]").click();
  await expect.poll(() => hashOf(page)).toBe("#/map/projects/" + id);
  await expect(page.locator("#pj-back")).toHaveAttribute("href", "#/map/projects");
  await expect(page.locator(".pj-foot a")).toHaveAttribute("href", "#/map/projects");
  await page.click("#pj-back");
  await expect.poll(() => hashOf(page)).toBe("#/map/projects");
  await expect(cards(page)).toHaveCount(3);
});

// ---------- F. Forget them asks once ----------
const heldTree = page => page.evaluate(() => JSON.parse(localStorage.getItem("open.tree") || "null"));

test("F: Forget them asks once; Keep closes the row and gives the focus back; the yes forgets and opens question 1", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": tree() } });
  await expect(cards(page)).toHaveCount(3);
  // no line under the cards says where the projects are kept (owner, 2026-12-05); Change and Forget them side by side
  await expect(page.locator(".pj-kept")).not.toContainText(P.kept);
  await expect(page.locator(".pj-kept")).toHaveText(`${P.change} · ${P.forget}`);
  const fg = page.locator("#open-forget"), ask = page.locator("#fd-forget-ask");
  await expect(ask).toBeHidden();
  await expect(fg).toHaveAttribute("aria-expanded", "false");
  await fg.click();
  await expect(ask).toBeVisible();
  await expect(page.locator("#fd-forget-q")).toHaveText(H.forgetAsk);
  await expect(fg).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#fd-forget-keep")).toBeFocused();
  await expect(page.locator("#open-forget-yes")).toHaveText(FD.you.forgetYes);
  // removing is never the main action: the yes is neutral, as Forget on About you is (owner, 2026-12-05)
  await expect(page.locator("#open-forget-yes")).toHaveClass(/\bbtn\b/);
  await expect(page.locator("#open-forget-yes")).not.toHaveClass(/primary/);
  await expect(page.locator("#fd-forget-ask .primary")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#open-forget-yes")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#fd-forget-keep")).toBeFocused();
  expect(await heldTree(page), "the first press forgets nothing").not.toBeNull();
  await page.click("#fd-forget-keep");
  await expect(ask).toBeHidden();
  await expect(fg).toBeFocused();
  await expect(fg).toHaveAttribute("aria-expanded", "false");
  expect(await heldTree(page)).not.toBeNull();
  await fg.click();
  await page.click("#open-forget-yes");
  await expect.poll(() => hashOf(page)).toBe("#/map/find/roles");
  expect(await heldTree(page)).toBeNull();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("F, flags off: one press of Forget them forgets, with no row", async ({ visitor }) => {
  const page = await open(visitor, "#/map/projects", { flags: OFF, storage: { resume: RESUME, "open.tree": tree() } });
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator(".pj-kept")).toHaveText(`${P.kept} ${P.change} · ${P.forget}`);   // the line as before
  await expect(page.locator("#fd-forget-ask")).toHaveCount(0);
  await expect(page.locator("#open-forget")).not.toHaveAttribute("aria-expanded", /.*/);
  await page.click("#open-forget");
  await expect.poll(() => hashOf(page)).toBe("#/map/find/roles");
  expect(await heldTree(page)).toBeNull();
});

test("F, About you: Forget has no line beside it; its yes is neutral, Keep gives the focus back, the yes forgets", async ({ visitor }) => {
  const page = await open(visitor, "#/you", { storage: { resume: RESUME, "open.tree": tree() } });
  const fg = page.locator("#fd-you-forget"), ask = page.locator("#fd-forget-ask");
  await expect(fg).toBeVisible();
  await expect(page.locator(".fd-you-forget")).toHaveText(FD.you.forget);
  await expect(page.locator("#main")).not.toContainText("from this browser.");
  await fg.click();
  await expect(ask).toBeVisible();
  await expect(page.locator("#fd-forget-q")).toHaveText(FD.you.forgetAsk);   // the question still says what goes
  await expect(page.locator("#fd-forget-keep")).toBeFocused();
  await expect(page.locator("#fd-forget-yes")).toHaveClass(/\bbtn\b/);
  await expect(page.locator("#fd-forget-yes")).not.toHaveClass(/primary/);
  await expect(page.locator("#fd-forget-keep")).toHaveClass(/quiet/);
  // side by side on one line, the yes first
  const [y, k] = [await page.locator("#fd-forget-yes").boundingBox(), await page.locator("#fd-forget-keep").boundingBox()];
  expect(Math.abs((y.y + y.height / 2) - (k.y + k.height / 2))).toBeLessThan(2);
  expect(y.x + y.width).toBeLessThanOrEqual(k.x);
  await page.click("#fd-forget-keep");
  await expect(ask).toBeHidden();
  await expect(fg).toBeFocused();
  await fg.click();
  await page.click("#fd-forget-yes");
  await expect(page.locator("#fd-you-out")).toHaveText(FD.you.forgotten);
  expect(await heldTree(page)).toBeNull();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
