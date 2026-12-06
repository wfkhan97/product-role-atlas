// The guided front door's intake and wait (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; the spec's 3.2 and 3.3), set on in
// the page with setFlags (the fixture serves the file's front-door flags off to every other spec). Three questions at
// #/map/find/<step>, "Question n of 3"; the wait at #/map/projects whose lines turn Done on the write's own events;
// "Tune these projects" after the first set. /api/open is stubbed with projects as the function returns them, so no
// model is called; /api/infer answers 503 (the patterns' read alone).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), O = Copy.map.open, FD = Copy.map.front, P = O.projects;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const ON = { FRONT_DOOR_ENABLED: true, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null };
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

// `answer(body, n)`: the stub's reply to the nth write ({ status, body, hold })
async function open(visitor, hash, { storage = {}, answer = () => ok(SET1), flags = ON } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false });
  page.asked = [];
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
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main .page h1").first().waitFor({ state: "visible" });
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const step = page => hashOf(page).then(h => (/^#\/map\/find\/(\w+)/.exec(h) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").first().waitFor(); };
const place = page => page.locator(".sp-nav .small.muted");
const cards = page => page.locator("#pj-row .pj-card");
const pickRole = async (page, id = "pmm") => { await at(page, "roles"); await page.click(`[data-fdrole="${id}"]`); await expect(page.locator(".fd-picked .sp-role")).toHaveCount(1); };
// step 4, the look (spec 3.9): the color a token gives on this page now (a probe in the page), an element's color, and
// the screen's main actions: every visible .btn.primary in #main, its words once (home's cards repeat "Pick this one")
const tokenColor = (page, token) => page.evaluate(t => { const s = document.createElement("span"); s.style.color = `var(${t})`; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; }, token);
const colorOf = loc => loc.evaluate(el => getComputedStyle(el).color);
const mains = page => page.locator("#main .btn.primary:visible").allTextContents().then(t => [...new Set(t.map(s => s.trim()))]);
const precedes = (page, a, b) => page.evaluate(([a, b]) => { const x = document.querySelector(a), y = document.querySelector(b); return !!(x && y && x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING); }, [a, b]);
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => v.id);
// axe in the light theme and the dark one (the device's, which the page follows; the colors' transitions end first)
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}

test("three questions, each \"Question n of 3\"; Back keeps the answers; leaving on question 2 and coming back to #/map lands on question 2; no tips", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await at(page, "roles");
  await expect(place(page)).toHaveText(Copy.fill(FD.questionOf, { n: 1, m: 3 }));
  await expect(page.locator(".sp-ask")).toHaveText(FD.roles.title);
  await expect(page.locator("#fd-q"), "the role search").toBeVisible();
  await expect(page.locator("#sp-jq"), "no sample-jobs search").toHaveCount(0);
  await expect(page.locator("#sp-posting"), "no paste box").toHaveCount(0);
  await expect(page.locator("#pj-shelf"), "no example shelf under question 1").toHaveCount(0);
  await expect(page.locator(".fd-explore a")).toHaveAttribute("href", "#/explore");
  // step 4 (spec 3.9): the front door's own words over the question and in the crumbs; one main action (Next), no
  // Back on question 1; the link blue; axe in both themes
  await expect(page.locator(".sp-kicker")).toHaveText(FD.door.start);
  await expect(page.locator("#crumbs")).toHaveText(new RegExp(`^${FD.bar.projects}\\s*/\\s*${FD.door.start}$`));
  await expect(page.locator("#crumbs")).not.toContainText(O.heading);
  expect(await mains(page)).toEqual([Copy.map.flow.next]);
  await expect(page.locator("#sp-back")).toHaveCount(0);
  expect(await colorOf(page.locator(".fd-explore a"))).toBe(await tokenColor(page, "--secondary"));
  await axeBoth(page, "front door question 1");
  // the search finds a role by name
  await page.fill("#fd-q", "data scientist");
  await page.keyboard.press("Enter");
  await expect(page.locator(".fd-picked .sp-role")).toHaveText(["Data Scientist"]);
  await page.click("#fd-change");
  await expect(page.locator(".fd-picked")).toHaveCount(0);
  await pickRole(page, "pmm");
  await page.click("#sp-go");
  await at(page, "resume");
  await expect(place(page)).toHaveText(Copy.fill(FD.questionOf, { n: 2, m: 3 }));
  await expect(page.locator("#main")).toContainText(FD.resume.lead);
  // Next with nothing says what is missing and stays
  await page.click("#sp-go");
  await expect(page.locator("#sp-err")).toHaveText(FD.resume.none);
  // the main action, then Back, quiet (main, second, quiet: in the DOM and on screen); the error line amber
  expect(await mains(page)).toEqual([Copy.map.flow.next]);
  await expect(page.locator("#sp-back")).toHaveClass(/\bbtn\b.*\bquiet\b/);
  await expect(page.locator("#sp-back")).not.toHaveClass(/primary/);
  expect(await precedes(page, "#sp-go", "#sp-back"), "Back comes after Next").toBe(true);
  const [go, back] = [await page.locator("#sp-go").boundingBox(), await page.locator("#sp-back").boundingBox()];
  expect(back.x > go.x || back.y > go.y, "Back sits after Next on screen").toBe(true);
  expect(await colorOf(page.locator("#sp-err"))).toBe(await tokenColor(page, "--warning"));
  await page.fill("#fd-typed", "Analyst at a bank.");
  await page.click("#sp-back");
  await at(page, "roles");
  await expect(page.locator(".fd-picked .sp-role"), "the role is kept").toHaveCount(1);
  await page.click("#sp-go");
  await at(page, "resume");
  await expect(page.locator("#fd-typed"), "the typed lines are kept too").toHaveValue("Analyst at a bank.");
  // leave in the middle, come back to #/map: question 2
  await page.evaluate(() => { location.hash = "#/about"; });
  await page.locator("#main .page h1").first().waitFor();
  await page.evaluate(() => { location.hash = "#/map"; });
  await at(page, "resume");
  await page.evaluate(() => { location.hash = "#/map/find"; });
  await at(page, "resume");
  await page.reload(); await at(page, "resume");
  await expect(page.locator(".guide-card, dialog.guide")).toHaveCount(0);
  expect((await axe(page, "front door question 2")).filter(v => v.impact === "critical" || v.impact === "serious").map(v => v.id)).toEqual([]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("two typed lines: short says how many characters are left; long enough becomes the resume; question 3 has the email and stays put on a pick", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await pickRole(page);
  await page.click("#sp-go"); await at(page, "resume");
  await expect(page.locator("#fd-typed-n")).toHaveText(Copy.fill(FD.resume.min, { n: 80 }));
  const short = "Two years as an analyst at a bank.";
  await page.fill("#fd-typed", short);
  await expect(page.locator("#fd-typed-n")).toHaveText(Copy.fill(FD.resume.short, { n: 80 - short.length }));
  await page.click("#sp-go");
  await expect(page.locator("#sp-err")).toHaveText(Copy.fill(FD.resume.short, { n: 80 - short.length }));
  await expect.poll(() => step(page)).toBe("resume");
  const long = short + " I built its weekly risk dashboard in Excel and SQL for the trading desk.";
  await page.fill("#fd-typed", long);
  await expect(page.locator("#fd-typed-n")).toHaveText(FD.resume.enough);
  await page.click("#sp-go");
  await at(page, "tech");
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("resume")));
  expect(kept.text).toBe(long);
  expect(kept.name).toBe(FD.resume.typedName);
  await expect(place(page)).toHaveText(Copy.fill(FD.questionOf, { n: 3, m: 3 }));
  await expect(page.locator("[data-tech]")).toHaveCount(4);
  await expect(page.locator("#sp-email")).toHaveValue(EMAIL);
  // the line about tools and sharing sits under the four choices, never under the email field (owner, 2026-12-05)
  await expect(page.locator(".fd-later")).toHaveText(FD.tech.later);
  expect(await page.evaluate(() => { const l = document.querySelector(".fd-later"), e = document.querySelector("#sp-email"), t = [...document.querySelectorAll("[data-tech]")].pop(); return !!(t.compareDocumentPosition(l) & 4) && !!(l.compareDocumentPosition(e) & 4); }), "choices, then the line, then the email").toBe(true);
  await page.click(`[data-tech="ai_tools"]`);
  await expect(page.locator(`[data-tech="ai_tools"]`)).toHaveAttribute("aria-checked", "true");
  expect(await step(page), "a pick does not leave the step").toBe("tech");
  await page.fill("#sp-email", "nope");
  await page.click("#sp-go");
  await expect(page.locator("#sp-err")).toHaveText(O.badEmail);
  await page.fill("#sp-email", EMAIL);
  await expect(page.locator("#sp-go")).toHaveText(FD.tech.write);
  expect(await mains(page), "one main action on question 3").toEqual([FD.tech.write]);
  expect(await precedes(page, "#sp-go", "#sp-back")).toBe(true);
  await axeBoth(page, "front door question 3");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the wait: its lines turn Done on the write's events, the role's facts show, then the cards; tools and share go as an untouched flow gives them", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, answer: () => ({ ...ok(SET1), hold }) });
  await pickRole(page);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`);
  await page.click("#sp-go");
  await expect(page.locator("#fd-wait h1")).toHaveText(FD.wait.title);
  await expect(page.locator("#fd-wait")).toContainText(FD.wait.leadUat);   // UAT_COPY_ENABLED, on in the file (2026-12-06)
  await expect.poll(() => page.asked.length).toBe(1);
  const lines = page.locator(".fd-line");
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toHaveClass(/done/);
  await expect(lines.nth(1), "the request was sent").toHaveClass(/done/);
  await expect(lines.nth(2), "no answer yet").toHaveClass(/now/);
  await expect(lines.nth(2).locator(".fd-st")).toHaveText(FD.wait.now);
  expect(await colorOf(lines.nth(2).locator(".fd-st")), "the line under way is blue").toBe(await tokenColor(page, "--secondary"));
  expect(await mains(page), "no action while it waits").toEqual([]);
  await expect(page.locator("#fd-facts .fd-num").first()).toBeVisible();
  await expect(page.locator("#fd-facts")).toContainText(FD.wait.most);
  await axeBoth(page, "front door wait");
  expect(page.asked[0].answers).toMatchObject({ tech: "no_code", tools: {}, own_tools: "", try_new: null, places: ["linkedin"], own_places: "", portfolio: { host: null, note: "" } });
  expect(page.asked[0]).toMatchObject({ email: EMAIL, roles: ["pmm"] });
  release();
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator("#fd-tune")).toHaveText(FD.tune.link);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a failed write: one sentence and Try again; trying again writes the projects", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, answer: (b, n) => n === 1 ? { status: 500, body: { error: "upstream" } } : ok(SET1) });
  await pickRole(page);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`);
  await page.click("#sp-go");
  await expect(page.locator("#fd-fail")).toHaveText(FD.wait.failed);
  await expect(page.locator("#fd-wait button")).toHaveCount(1);
  await expect(page.locator("#fd-retry")).toHaveText(FD.wait.retry);
  expect(await mains(page), "Try again is the one main action").toEqual([FD.wait.retry]);
  await page.click("#fd-retry");
  await expect(cards(page)).toHaveCount(3);
  expect(page.asked.length).toBe(2);
});

test("a limit names its scope in one sentence", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, answer: () => ({ status: 429, body: { error: "rate_limited", scope: "ip" } }) });
  await pickRole(page);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect(page.locator("#fd-fail")).toHaveText(FD.wait.limitedIp);
  await expect(page.locator("#fd-retry")).toBeVisible();
});

test("Tune these projects: tools, then share, then a new set with the new answers and the old titles to avoid", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, answer: (b, n) => ok(n === 1 ? SET1 : SET2) });
  await pickRole(page);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect(cards(page)).toHaveCount(3);
  await page.click("#fd-tune");
  await at(page, "tools");
  await page.fill("#sp-own-tools", "PowerPoint");
  await page.click(`[data-kind="design_decks"]`);
  await page.click("#sp-go");
  await at(page, "share");
  await expect(page.locator("#sp-go")).toHaveText(FD.tune.write);
  await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(2);
  expect(page.asked[1].answers).toMatchObject({ tech: "no_code", tools: { design_decks: "use" }, own_tools: "PowerPoint" });
  expect(page.asked[1].avoid).toEqual(expect.arrayContaining(SET1.map(p => p.title)));
  await expect(cards(page).first().locator("h2")).toHaveText(SET2[0].title);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a company picked on question 1: the request carries that company's newest postings in the role as its jobs", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await pickRole(page, "product.pm");
  await page.click("#fd-co");
  await page.fill("#fd-co", "a");
  const first = page.locator("#fd-co-list [data-co]").first();
  await first.waitFor({ timeout: 30_000 });
  const name = await first.getAttribute("data-co");
  await first.click();
  await expect(page.locator("#fd-co-on")).toContainText(name);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("open.flow")))).company).toBe(name);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-back"); await at(page, "roles");
  await expect(page.locator("#fd-co-on"), "Back keeps the company").toContainText(name);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(1);
  const jobs = page.asked[0].jobs || [];
  expect(jobs.length).toBeGreaterThan(0);
  expect(jobs.length).toBeLessThanOrEqual(3);
  for (const j of jobs) expect(j.company).toBe(name);
  await expect(cards(page)).toHaveCount(3);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")))).company).toBe(name);
});

test("a link that names a role (from a job or the fit screen) opens on question 1 with the role picked, though the resume is on file", async ({ visitor }) => {
  const page = await open(visitor, "#/map?role=pmm", { storage: { resume: RESUME } });
  await at(page, "roles");
  await expect(page.locator(".fd-picked .sp-role")).toHaveCount(1);
  await expect(page.locator("#fd-co")).toBeVisible();
});

// The copy pass after step 2 (owner, 2026-12-04): the chips say each role's own name (the owner's list, item 5: one
// name for the analyst role), question 2's line that goes once the box holds enough, and one spelling on the screens the
// flow leads to. Question 3 has no privacy line: what we keep is said on the About page alone (owner, 2026-12-05).
test("the copy pass: the chips say the roles' own names, question 2's line clears at 80 characters, no privacy line at question 3, no accent on the path", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await at(page, "roles");
  await expect(page.locator('[data-fdrole="pmm"]')).toHaveText("Product Marketing Manager");
  await expect(page.locator('[data-fdrole="data_analyst"]')).toHaveText("Data or Business Analyst");
  // every chip's words are its role's label in the index, the name its role page's heading shows
  const labels = await page.evaluate(async () => { const ix = await window.Atlas.index(); return [...document.querySelectorAll("[data-fdrole]")].map(b => [b.textContent, (ix.roles[b.dataset.fdrole] || {}).label]); });
  expect(labels.length).toBeGreaterThan(5);
  for (const [chip, label] of labels) expect(chip).toBe(label);
  await pickRole(page);
  await expect(page.locator(".fd-picked .sp-role")).toHaveText("Product Marketing Manager");
  await page.click("#sp-go");
  await at(page, "resume");
  await page.click("#sp-go");
  await expect(page.locator("#sp-err")).toHaveText(FD.resume.none);
  await page.fill("#fd-typed", "x".repeat(79));
  await expect(page.locator("#sp-err")).toHaveCount(1);
  await page.fill("#fd-typed", "Two years as an analyst at a bank. I built its risk dashboard in Excel and SQL there.");
  await expect(page.locator("#sp-err"), "the line goes with enough typed").toHaveCount(0);
  await expect(page.locator("#fd-typed-n")).toHaveText(FD.resume.enough);
  await page.click("#sp-go");
  await at(page, "tech");
  await expect(page.locator("#sp-email")).toBeVisible();
  await expect(page.locator(".fd-keeps")).toHaveCount(0);
  await expect(page.locator("#main")).not.toContainText(/We keep|We do not keep|stay in this browser/);
  expect(await page.evaluate(() => { const out = []; (function walk(o) { for (const v of Object.values(o)) { if (typeof v === "string") { if (/é|practis/.test(v)) out.push(v); } else if (v && typeof v === "object") walk(v); } })(window.Copy); return out; }), "no accent and no British verb in what a screen says").toEqual([]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// Cowork's review (2026-12-04): typed lines in place of a file are said as such, in the steps while they are read, on
// the wait and on the goal (home, the menu's foot, About you)
test("typed lines: \"Reading what you wrote\" while read and on the wait, \"Two lines on file\" on home, the menu and About you", async ({ visitor }, info) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/map", { answer: () => ({ ...ok(SET1), hold }), flags: { ...ON, SIDE_MENU_ENABLED: true, GUIDE_ENABLED: false } });
  await pickRole(page);
  await page.click("#sp-go"); await at(page, "resume");
  // the model read held, so the steps stay on screen
  let let_infer; const inferHold = new Promise(r => { let_infer = r; });
  await page.route(/\/api\/infer$/, async r => { await inferHold; return r.fulfill({ status: 503, contentType: "application/json", body: "{}" }); });
  await page.fill("#fd-typed", "Two years as an analyst at a bank. I built its weekly risk dashboard in Excel and SQL.");
  await page.click("#sp-go");
  const proc = page.locator("#drop .proc");
  await expect(proc).toContainText(FD.resume.reading);
  await expect(proc).not.toContainText(Copy.common.resume.steps.file);
  // no file was given, so the zone's "Drop a PDF…" line steps aside and the steps stand alone (step 4)
  await expect(page.locator("#drop")).toHaveClass(/typed-read/);
  await expect(page.locator("#drop > p").first()).toBeHidden();
  await expect(page.locator("#file-status")).toBeHidden();
  if (process.env.FD_SHOTS) await page.screenshot({ path: path.join(process.env.FD_SHOTS, `reading-typed-${info.project.name}.png`) });
  let_infer();
  await at(page, "tech");
  await page.click(`[data-tech="no_code"]`);
  await page.click("#sp-go");
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  const first = page.locator("#fd-lines .fd-line").first();
  await expect(first).toContainText(Copy.fill(FD.wait.readTyped, { role: "Product Marketing Manager" }).split(" open ")[0]);
  await expect(first).not.toContainText("your resume");
  if (process.env.FD_SHOTS) await page.screenshot({ path: path.join(process.env.FD_SHOTS, `wait-typed-${info.project.name}.png`), fullPage: true });
  release();
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator("#fd-goal .fd-chip").nth(1)).toHaveText(FD.home.typedOn);
  await expect(page.locator("#fd-goal")).not.toContainText(FD.home.resumeOn);
  await expect(page.locator("#fd-side-goal .fd-chip").nth(1)).toHaveText(FD.home.typedOn);
  await page.evaluate(() => { location.hash = "#/you"; });
  await expect(page.locator("#fd-you-goal .fd-chip").nth(1)).toHaveText(FD.home.typedOn);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// The owner's list, item 1 (2026-12-04): three of ten identical writes came back with two projects (rule
// no_duration). Two cards from a write that dropped one say so in one line over the cards, on the wait's result (home)
// and on the projects page, and after a reload: the count of dropped projects is kept beside the cards in open.tree.
// Three cards, or two from a write that dropped none, show no line.
const two = (dropped = [["no_duration"]]) => ({ status: 200, body: { ok: true, projects: SET1.slice(0, 2), model: "claude-opus-5-5", dropped } });
async function finish(page) {
  await pickRole(page);
  await page.click("#sp-go"); await at(page, "resume");
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`);
  await page.click("#sp-go");
}
test("two projects from a write that dropped one: one line over the cards, on home, on the projects page and after a reload", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, answer: (b, n) => n === 1 ? two() : ok(SET2) });
  await finish(page);
  await expect(cards(page)).toHaveCount(2);
  await expect.poll(() => hashOf(page)).toBe("#/home");
  const line = page.locator("#fd-two");
  await expect(line).toHaveText("One project did not pass my checks, so here are two.");
  await expect(line).toHaveText(FD.home.two);
  expect(await precedes(page, "#fd-two", "#pj-row"), "the line sits over the cards").toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).dropped)).toBe(1);
  await page.reload();
  await expect(cards(page)).toHaveCount(2);
  await expect(line).toHaveText(FD.home.two);
  await page.evaluate(() => { location.hash = "#/map/projects"; });
  await expect(cards(page)).toHaveCount(2);
  await expect(line).toHaveText(FD.home.two);
  // a new set of three: the line goes
  await page.click("#pj-none-open");
  await page.fill("#pj-fb", "Shorter projects");
  await page.click("#pj-rewrite");
  await expect(cards(page)).toHaveCount(3);
  await expect(line).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).dropped)).toBe(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

for (const [label, answer, n] of [["three cards", () => ok(SET1), 3], ["two from a write that dropped none", () => two([]), 2]]) {
  test(`no line over ${label}`, async ({ visitor }) => {
    const page = await open(visitor, "#/map", { storage: { resume: RESUME }, answer });
    await finish(page);
    await expect(cards(page)).toHaveCount(n);
    await expect(page.locator("#fd-two")).toHaveCount(0);
  });
}
