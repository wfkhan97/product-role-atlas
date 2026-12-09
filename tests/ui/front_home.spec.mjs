// The guided front door, step 2 (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; the spec's 3.1, 3.4 and 3.5), set on in the
// page with setFlags (the fixture serves the file's front-door flags off to every other spec): the door (#/) with the
// robot, one bubble, two ways in and three labeled examples; home before the intake (the gate card, what is open now,
// what opens after the three questions and what each needs); a gated address shows the gate naming it, and after
// question 3 home has the cards and one line back to it; home after the intake (the goal as chips, the three cards,
// Jobs that fit you and Who to meet); question 3's email read by the campus rule; About you; the door's examples. The
// line back and the two ways onward are tested with UAT_COPY_ENABLED off (the owner's words of 2026-12-06 take them
// away; tests/ui/uat_dec6.spec.mjs holds the flag on).
// /api/open is stubbed with projects as the function returns them, so no model is called; /api/infer answers 503.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe, CAMPUS_EMAIL, GENERAL_EMAIL } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, D = FD.door, G = FD.gate, H = FD.home;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const ON = { FRONT_DOOR_ENABLED: true, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null,
  // milestone 2 (2026-12-06) pinned off: this spec is about the screens before it (the steps under the card, Pick this one); uat_m2.spec.mjs has them on
  RIGHT_SIDEBAR_ENABLED: false, PROJECT_SETS_ENABLED: false };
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

async function open(visitor, hash, { storage = {}, config = {} } = {}) {
  const page = await visitor.open({ storage, intake: false });
  page.asked = [];
  const ctx = page.context();
  await setFlags(ctx, { ...ON, ...config });
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    page.asked.push(r.request().postDataJSON());
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, projects: SET1, model: "claude-opus-5-5", dropped: [] }) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
// step 4, the look (spec 3.9): the color a token gives on this page now (a probe in the page), an element's color, and
// the screen's main actions: every visible .btn.primary in #main, its words once (home's cards repeat "Pick this one")
const tokenColor = (page, token) => page.evaluate(t => { const s = document.createElement("span"); s.style.color = `var(${t})`; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; }, token);
const colorOf = loc => loc.evaluate(el => getComputedStyle(el).color);
const mains = page => page.locator("#main .btn.primary:visible").allTextContents().then(t => [...new Set(t.map(s => s.trim()))]);
const precedes = (page, a, b) => page.evaluate(([a, b]) => { const x = document.querySelector(a), y = document.querySelector(b); return !!(x && y && x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING); }, [a, b]);
const serious = async (page, name) => { const v = (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious"); if (process.env.AXE_DEBUG) for (const x of v) for (const n of x.nodes) console.log(name, x.id, n.target.join(" "), n.failureSummary.split("\n").slice(0, 3).join(" | ")); return v.map(v => v.id); };
// axe in the light theme and the dark one (the device's, which the page follows)
// (after each switch, the colors' transitions end before axe reads them)
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
// the three questions, answered with the resume on file (role pmm, unless `role`; a company when `company` is true)
async function intake(page, { company = false, email = EMAIL } = {}) {
  await expect.poll(() => hashOf(page)).toBe("#/map/find/roles");
  await page.click(`[data-fdrole="pmm"]`);
  await expect(page.locator(".fd-picked .sp-role")).toHaveCount(1);
  let name = null;
  if (company) {
    await page.click("#fd-co"); await page.fill("#fd-co", "a");
    const first = page.locator("#fd-co-list [data-co]").first();
    await first.waitFor({ timeout: 30_000 });
    name = await first.getAttribute("data-co");
    await first.click();
    await expect(page.locator("#fd-co-on")).toContainText(name);
  }
  await page.click("#sp-go"); await expect.poll(() => hashOf(page)).toBe("#/map/find/resume");
  await page.click("#sp-go"); await expect.poll(() => hashOf(page)).toBe("#/map/find/tech");
  await page.click(`[data-tech="no_code"]`);
  await page.fill("#sp-email", email);
  await page.click("#sp-go");
  return name;
}

test("the door: the robot and one bubble, two ways in, the line under them, three labeled examples; no form, no email box, no tip", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await expect(page.locator("#fd-door-h")).toHaveText(D.headline);
  await expect(page.locator(".fd-bubble .lead")).toHaveText(D.lead);
  await expect(page.locator(".fd-greet svg.fd-bot")).toHaveAttribute("aria-hidden", "true");
  // step 4 (spec 3.9): the whole robot here, the head alone in the bar beside the name (no square mark)
  await expect(page.locator(".fd-greet svg.fd-bot")).toHaveAttribute("viewBox", "0 0 96 96");
  await expect(page.locator(".fd-greet svg.fd-bot .fd-bot-mouth, .fd-greet svg.fd-bot rect[y=\"72\"]")).toHaveCount(2);
  await expect(page.locator("header.top .fd-brand-bot svg")).toBeVisible();
  await expect(page.locator("header.top .fd-brand-bot svg")).toHaveAttribute("viewBox", "0 0 40 40");
  await expect(page.locator("header.top .fd-brand-bot svg")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("header.top .fd-brand-bot svg .fd-bot-mouth")).toHaveCount(0);
  await expect(page.locator("header.top .brand .mark")).toBeHidden();
  // one main action, then the second: in the DOM and on screen; the second is neutral; links blue
  expect(await mains(page)).toEqual([D.start]);
  await expect(page.locator("#fd-browse")).not.toHaveClass(/primary/);
  expect(await precedes(page, "#fd-start", "#fd-browse")).toBe(true);
  expect((await page.locator("#fd-browse").boundingBox()).x).toBeGreaterThan((await page.locator("#fd-start").boundingBox()).x - 1);
  await expect(page.locator("#fd-start")).toHaveText(D.start);
  await expect(page.locator("#fd-start")).toHaveAttribute("href", "#/map");
  await expect(page.locator("#fd-browse")).toHaveText(D.browse);
  await expect(page.locator(".fd-time")).toHaveText(D.time);
  await expect(page.locator("#fd-ask-door")).toBeHidden();
  await expect(page.locator("#fd-ask-door")).toHaveCount(1);
  const ex = page.locator("#pj-shelf .pj-ex");
  await expect(ex).toHaveCount(3);
  await expect(page.locator("#pj-shelf-h")).toHaveText(D.examples);
  for (let i = 0; i < 3; i++) {
    await expect(ex.nth(i).locator(".pj-ex-label .fd-tag")).toHaveText(D.tag);
    // UAT_COPY_ENABLED (on in the file, 2026-12-06): "Example · <its kind>", no sample line (off: uat_dec6.spec.mjs)
    await expect(ex.nth(i).locator(".pj-ex-label")).toHaveText(new RegExp(`^${D.tag} · (${Object.values(Copy.map.open.examples.artifacts).join("|")})$`));
    await expect(ex.nth(i)).not.toContainText(D.sample);
  }
  expect(await colorOf(ex.first().locator(".pj-ex-more"))).toBe(await tokenColor(page, "--secondary"));
  expect(await colorOf(page.locator("footer.foot a.footlink"))).toBe(await tokenColor(page, "--secondary"));
  await expect(page.locator("#door-form, #door-slot, iframe"), "no Tally form, no native door form").toHaveCount(0);
  await expect(page.locator("#main input[type=email]"), "no email on the door").toHaveCount(0);
  await page.waitForTimeout(1500);
  await expect(page.locator(".guide-card, dialog.guide, .guide")).toHaveCount(0);
  await axeBoth(page, "front door");
  await page.click("#fd-start");
  await expect.poll(() => hashOf(page)).toBe("#/map/find/roles");
  expect(await page.evaluate(() => localStorage.getItem("door.seen"))).toBe("1");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Just browse jobs opens Browse jobs with no bounce; the Fit sort waits for the intake", async ({ visitor }) => {
  const page = await open(visitor, "#/", { storage: { resume: RESUME } });
  await page.click("#fd-browse");
  await expect(page.locator("#jsort")).toBeVisible({ timeout: 30_000 });
  expect(await hashOf(page)).toMatch(/^#\/jobs/);
  await expect(page.locator("#jsort option[value=fit]"), "no Fit sort before the intake, though a resume is on file").toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("door.seen"))).toBe("1");
});

test("open before the intake: Browse jobs, Explore roles, a role page and About draw at their own address", async ({ visitor }) => {
  const page = await open(visitor, "#/explore");
  for (const h of ["#/explore", "#/role/pmm", "#/about", "#/jobs"]) {
    await page.evaluate(x => { location.hash = x; }, h);
    await page.locator("#main .page h1").first().waitFor();
    await expect(page.locator("#fd-gate")).toHaveCount(0);
    await expect(page.locator("section.fd-door")).toHaveCount(0);
    expect((await hashOf(page)).split("?")[0], h).toBe(h);
  }
});

test("home before the intake: the green card, what is open now and what opens after the three questions, each with what it needs", async ({ visitor }) => {
  const page = await open(visitor, "#/home");
  await expect(page.locator("#fd-gate-h")).toHaveText(G.title);
  await expect(page.locator(".fd-card svg.fd-bot")).toHaveCount(1);
  await expect(page.locator(".fd-card svg.fd-bot"), "the whole robot on the gate card").toHaveAttribute("viewBox", "0 0 96 96");
  expect(await mains(page), "one main action on the gate").toEqual([D.start]);
  expect(await colorOf(page.locator('[data-fd-open="jobs"] a'))).toBe(await tokenColor(page, "--secondary"));
  expect(await colorOf(page.locator('[data-fd-locked="fit"] .fd-needs'))).toBe(await tokenColor(page, "--warning"));
  await expect(page.locator("#fd-gate-needs")).toHaveCount(0);
  await expect(page.locator(".fd-card #fd-start")).toHaveText(D.start);
  await expect(page.locator("#fd-open-h")).toHaveText(G.openNow);
  await expect(page.locator("[data-fd-open]")).toHaveCount(3);
  await expect(page.locator('[data-fd-open="jobs"] a')).toHaveAttribute("href", "#/jobs");
  await expect(page.locator('[data-fd-open="examples"] a')).toHaveAttribute("href", "#/");
  await expect(page.locator('[data-fd-open="explore"] a')).toHaveAttribute("href", "#/explore");
  await expect(page.locator("#fd-later-h")).toHaveText(G.later);
  await expect(page.locator('[data-fd-locked="fit"] .fd-needs')).toHaveText(G.locked.fit.needs);
  await expect(page.locator('[data-fd-locked="network"] .fd-needs')).toHaveText(G.locked.people.needs);
  await expect(page.locator('[data-fd-locked="classes"] .fd-needs')).toContainText(G.locked.classes.needs);
  await expect(page.locator('[data-fd-locked] a'), "a locked section has no link").toHaveCount(0);
  await expect(page.locator(".home-page .verbs, section.home-you"), "the old home is not drawn").toHaveCount(0);
  // the bar: Your projects, Jobs, Who to meet, and More with Classes and Explore roles
  await expect(page.locator("#verbs > a.toplink")).toHaveText([FD.bar.projects, FD.bar.jobs, FD.bar.network]);
  await page.click("#fd-more summary");
  await expect(page.locator("#fd-more .fd-more-list a")).toHaveText([FD.bar.classes, FD.bar.explore]);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);
  await expect(page.locator(".guide-card, dialog.guide, .guide")).toHaveCount(0);
  await axeBoth(page, "front home before the intake");
});

// Cowork's review (2026-12-04): question 3 lands on home as every finish does, the wait and then the cards, with one
// line over the cards back to the section asked for; the line shows for that return only
test("a gated address before the intake shows the gate naming it; after the three questions home has the cards and a line back to it", async ({ visitor }) => {
  const page = await open(visitor, "#/classes", { config: { UAT_COPY_ENABLED: false }, storage: { resume: RESUME, "door.email": EMAIL } });
  await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.classes }));
  await page.evaluate(() => { location.hash = "#/network?role=pmm"; });
  await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.network }));
  await expect(page.locator("#fd-gate-needs")).toHaveText(G.needs.goal);
  expect(await hashOf(page)).toBe("#/home");
  await axeBoth(page, "front gate");
  await page.click(".fd-card #fd-start");
  await intake(page);
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  await expect(page.locator("#fd-gate")).toHaveCount(0);
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect.poll(() => page.asked.length, { message: "one write" }).toBe(1);
  const back = page.locator("#fd-back-go");
  await expect(back).toHaveText(Copy.fill(H.onward, { screen: FD.bar.network }));
  await expect(back).toHaveAttribute("href", "#/network?role=pmm");
  expect(await page.locator("#fd-back").evaluate(el => !!(el.compareDocumentPosition(document.querySelector("#pj-row")) & Node.DOCUMENT_POSITION_FOLLOWING)), "the line is over the cards").toBe(true);
  if (process.env.FD_SHOTS) await page.screenshot({ path: path.join(process.env.FD_SHOTS, `home-gated-return-${test.info().project.name}.png`), fullPage: true });
  await axeBoth(page, "front home after a gated return");
  await back.click();
  await page.locator("#meet-cards").waitFor({ timeout: 30_000 });   // Who to meet redesigned (MEET_REDESIGN_ENABLED)
  expect(await page.evaluate(() => sessionStorage.getItem("front.next")), "used once").toBeNull();
  // home again: the cards, no line
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator("#fd-back")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("front.next"))).toBeNull();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the line back goes once home is left another way; a normal finish has no line", async ({ visitor }) => {
  const page = await open(visitor, "#/role/pmm/fit", { config: { UAT_COPY_ENABLED: false }, storage: { resume: RESUME } });
  await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.fit }));
  await page.click(".fd-card #fd-start");
  await intake(page);
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator("#fd-back-go")).toHaveText(Copy.fill(H.onward, { screen: G.screens.fit }));
  await expect(page.locator("#fd-back-go")).toHaveAttribute("href", "#/role/pmm/fit");
  await page.evaluate(() => { location.hash = "#/jobs"; });
  await expect(page.locator("#jsort")).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => sessionStorage.getItem("front.next"))).toBeNull();
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator("#fd-back")).toHaveCount(0);
});

test("home after the intake: the goal as chips, the three cards, Jobs that fit you and Who to meet; #/ goes home", async ({ visitor }) => {
  const page = await open(visitor, "#/", { config: { UAT_COPY_ENABLED: false }, storage: { resume: RESUME } });
  await page.click("#fd-start");
  const company = await intake(page, { company: true });
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  const held = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")));
  const chips = page.locator("#fd-goal .fd-chip");
  await expect(chips).toHaveText([held.map.role.label, company, H.resumeOn, Copy.map.flow.tech.options.no_code]);
  await expect(page.locator("#fd-goal-change")).toHaveText(H.change);
  await expect(page.locator("#fd-goal-change")).toHaveAttribute("href", "#/map/find/roles");
  await expect(page.locator("#fd-jobs")).toHaveAttribute("href", "#/jobs?role=pmm&sort=fit");
  await expect(page.locator("#fd-people")).toHaveAttribute("href", "#/network?" + new URLSearchParams({ role: "pmm", type: "hm", target: company }));
  await expect(page.locator(".fd-next h2")).toHaveText([H.jobs.title, H.people.title]);
  await expect(page.locator("#fd-back"), "no line back after a finish from the door").toHaveCount(0);
  // one main action, repeated on each card ("Pick this one"); None of these is the second, neutral, after the cards
  expect(await mains(page)).toEqual([Copy.map.open.projects.pick]);
  await expect(page.locator("#pj-none-open")).not.toHaveClass(/primary/);
  expect(await precedes(page, "#pj-row", "#pj-none-open")).toBe(true);
  expect(await colorOf(page.locator("#fd-jobs"))).toBe(await tokenColor(page, "--secondary"));
  // the bar's Who to meet opens on the company too (Cowork's review, 2026-12-04: it opened on Amazon)
  await expect(page.locator('#verbs a[data-verb="network"]')).toHaveAttribute("href", "#/network?" + new URLSearchParams({ role: "pmm", type: "hm", target: company }));
  await expect(page.locator('#verbs a[data-verb="projects"]')).toHaveAttribute("aria-current", "page");
  await axeBoth(page, "front home after the intake");
  // Browse jobs now offers the Fit sort
  await page.click("#fd-jobs");
  await expect(page.locator("#jsort")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#jsort")).toHaveValue("fit");
  // the door sends a person who finished the intake home; a gated address opens
  await page.evaluate(() => { location.hash = "#/"; });
  await expect.poll(() => hashOf(page)).toBe("#/home");
  await page.evaluate(() => { location.hash = "#/network?role=pmm"; });
  await page.locator("#meet-cards").waitFor({ timeout: 30_000 });
  await expect(page.locator("#fd-gate")).toHaveCount(0);
  // a bare #/network opens on the goal's company, as the menu's link does (Cowork, 2026-12-05: it opened on Amazon);
  // an address that names a tab keeps its own default; redesigned (MEET_REDESIGN_ENABLED), the goal's company is the chip on
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#pj-row").waitFor({ timeout: 30_000 });
  await page.evaluate(() => { location.hash = "#/network"; });
  await page.locator("#main #meet-cards").waitFor({ timeout: 30_000 });
  await expect(page.locator("#main #meet-reach [data-co]", { hasText: company })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#main #meet-reach .msg-title")).toHaveText(/^You are aiming for /);
  await expect.poll(() => hashOf(page)).toBe("#/network?" + new URLSearchParams({ role: "pmm", type: "hm", target: company }));
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// a card picked on home: the picked page as the open flow had it (its own spec, open_projects.spec.mjs, walks the six
// steps, so it skips itself with FRONT_FLAGS=on)
test("a card picked on home opens its page: the steps and the prompt, a tick kept across a reload, nothing asked again", async ({ visitor }) => {
  const page = await open(visitor, "#/", { storage: { resume: RESUME } });
  await page.click("#fd-start");
  await intake(page);
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  await page.locator("#pj-row .pj-card").nth(1).locator("[data-pick]").click();
  await expect.poll(() => hashOf(page)).toMatch(/^#\/map\/projects\/side-a-launch-brief/);
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[1].title);
  await expect(page.locator(".pj-steps li")).toHaveCount(SET1[1].steps.length);
  await expect(page.locator("#pj-prompt")).toHaveText(SET1[1].prompt);
  await page.locator(".pj-steps input[data-step='1']").check();
  await page.reload();
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[1].title);
  await expect(page.locator(".pj-steps input[data-step='1']")).toBeChecked();
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  expect(page.asked.length, "nothing asked again").toBe(1);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// the picked project in parts, as production draws it (PROJECT_PARTS_ENABLED): home's card opens the Start part, its
// main button the Build part, and the download sits there, above the steps
test("a card picked on home, in parts: Start building opens Build, where the project guide downloads", async ({ visitor }) => {
  const page = await open(visitor, "#/", { storage: { resume: RESUME }, config: { PROJECT_PARTS_ENABLED: true } });
  await page.click("#fd-start");
  await intake(page);
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  await page.locator("#pj-row .pj-card").nth(1).locator("[data-pick]").click();
  await expect.poll(() => hashOf(page)).toMatch(/^#\/map\/projects\/side-a-launch-brief[^/]*$/);
  await expect(page.locator("#pj-download"), "no download on the Start part").toHaveCount(0);
  await page.click("#pj-start");
  await expect.poll(() => hashOf(page)).toMatch(/\/build$/);
  await expect(page.locator(".pj-steps li")).toHaveCount(SET1[1].steps.length);
  // the picked project's download (2026-12-05): on the Build part, one HTML file with the project, its steps and its prompt, and nothing it would fetch
  await expect(page.locator(".pj-dl #pj-download")).toHaveText(Copy.map.open.picked.download);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  expect(dl.suggestedFilename()).toMatch(/^project-guide-a-launch-brief.*\.html$/);
  const guide = fs.readFileSync(await dl.path(), "utf8");
  expect(guide).toMatch(/^<!doctype html>/);
  expect(guide).toContain(`<h1>${SET1[1].title}</h1>`);
  for (const st of SET1[1].steps) expect(guide).toContain(typeof st === "string" ? st : st.text);
  expect(guide).toContain(SET1[1].prompt);
  expect(guide).not.toMatch(/\ssrc=|<link\b|@import/);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// Cowork's review (2026-12-04): question 3's email does what the old door's did. Kept as door.email in this browser,
// the campus rule reads it: a cornell.edu address opens Classes and Who to meet's alumni and faculty tabs; another does
// not. The visit starts at #/classes, so home's line leads back to Classes when the address opens it, and only then.
for (const [what, email, campus] of [["a campus address opens Classes and the alumni and faculty tabs", CAMPUS_EMAIL, true], ["another address opens neither", GENERAL_EMAIL, false]]) {
  test(`question 3's email: ${what}`, async ({ visitor }) => {
    const page = await open(visitor, "#/classes", { config: { UAT_COPY_ENABLED: false }, storage: { resume: RESUME } });
    await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.classes }));
    await page.click(".fd-card #fd-start");
    await intake(page, { email });
    await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
    await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
    expect(await page.evaluate(() => localStorage.getItem("door.email"))).toBe(email);
    await expect(page.locator("#fd-back-go")).toHaveCount(campus ? 1 : 0);
    if (campus) { await expect(page.locator("#fd-back-go")).toHaveText(Copy.fill(H.onward, { screen: FD.bar.classes })); await page.click("#fd-back-go"); }
    else await page.evaluate(() => { location.hash = "#/classes"; });
    if (campus) {
      await page.locator("#main #cls-list").waitFor({ timeout: 30_000 });
      expect(await hashOf(page)).toBe("#/classes");
    } else {
      await expect.poll(() => hashOf(page)).toBe("#/home");
      await expect(page.locator(".home-bounce")).toContainText("Classes is for");
    }
    await page.evaluate(() => { location.hash = "#/network?role=pmm"; });
    // Who to meet redesigned (MEET_REDESIGN_ENABLED): the cards, the alum's and faculty's for a campus address only
    await page.locator("#main #meet-cards").waitFor({ timeout: 30_000 });
    const card = id => page.locator(`#main [data-card="${id}"]`);
    await expect(card("hm")).toHaveCount(1);
    await expect(card("alum")).toHaveCount(campus ? 1 : 0);
    await expect(card("faculty")).toHaveCount(campus ? 1 : 0);
    expect(unexpected(page.consoleErrors)).toEqual([]);
  });
}

// Cowork's review (2026-12-04): About you is the goal with Change and Forget; the program and fields steps are not asked
test("About you: the goal with Change and Forget; Forget clears the flow and the resume here; no program question", async ({ visitor }) => {
  const page = await open(visitor, "#/you", { storage: { resume: RESUME } });
  await expect(page.locator("#fd-you h1")).toHaveText(Copy.you.heading);
  await expect(page.locator("#fd-you-goal")).toHaveCount(0);
  await expect(page.locator("#fd-you-start")).toHaveAttribute("href", "#/map");
  expect(await mains(page), "no goal yet: the one main action is to get one").toEqual([D.start]);
  await expect(page.locator("#main .opt[data-opt]"), "no program or fields question").toHaveCount(0);
  await page.click("#fd-you-start");
  await intake(page, { company: true });
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await page.evaluate(() => { location.hash = "#/you"; });
  const held = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")));
  const chips = page.locator("#fd-you-goal .fd-chip");
  await expect(chips).toHaveText([held.map.role.label, held.company, H.resumeOn, Copy.map.flow.tech.options.no_code]);
  await expect(page.locator("#fd-you-goal-change")).toHaveAttribute("href", "#/map/find/roles");
  // with a goal: no green button (Forget is neutral, Change a blue link); no line beside Forget (About alone says what
  // we keep, owner 2026-12-05)
  expect(await mains(page)).toEqual([]);
  await expect(page.locator("#fd-you-forget")).not.toHaveClass(/primary/);
  expect(await colorOf(page.locator("#fd-you-goal-change"))).toBe(await tokenColor(page, "--secondary"));
  await expect(page.locator(".fd-you-forget .small")).toHaveCount(0);
  await expect(page.locator("#main .opt[data-opt]")).toHaveCount(0);
  if (process.env.FD_SHOTS) await page.screenshot({ path: path.join(process.env.FD_SHOTS, `about-you-${test.info().project.name}.png`), fullPage: true });
  await axeBoth(page, "front about you");
  // #/you?step=0 is the goal too; the resume step stays, where the resume links lead
  await page.evaluate(() => { location.hash = "#/you?step=0"; });
  await expect(page.locator("#fd-you-goal")).toHaveCount(1);
  await expect(page.locator("#main .opt[data-opt]")).toHaveCount(0);
  await page.evaluate(() => { location.hash = "#/you?step=2"; });
  await expect(page.locator("#main #drop")).toHaveCount(1);
  await page.click("#back");
  await expect.poll(() => hashOf(page)).toBe("#/you");
  await expect(page.locator("#fd-you-goal")).toHaveCount(1);
  // Forget asks once (the owner's list, item 3, 2026-12-04); no line says the email is kept: About alone says what we
  // keep (owner, 2026-12-05)
  await expect(page.locator("#fd-you-kept")).toHaveCount(0);
  await expect(page.locator("#main")).not.toContainText("We keep your email");
  await expect(page.locator("#fd-forget-ask")).toBeHidden();
  await page.click("#fd-you-forget");
  await expect(page.locator("#fd-forget-ask")).toBeVisible();
  await expect(page.locator("#fd-forget-q")).toHaveText(FD.you.forgetAsk);
  await expect(page.locator("#fd-you-forget")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#fd-forget-keep")).toBeFocused();
  await expect(page.locator("#fd-forget-yes")).not.toHaveClass(/primary/);   // removing is never the main action
  await page.click("#fd-forget-keep");
  await expect(page.locator("#fd-forget-ask")).toBeHidden();
  await expect(page.locator("#fd-you-forget")).toBeFocused();
  await expect(page.locator("#fd-you-goal"), "Keep changes nothing").toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem("open.tree"))).not.toBeNull();
  await page.click("#fd-you-forget");
  await page.click("#fd-forget-yes");
  await expect(page.locator("#fd-you-out")).toHaveText(FD.you.forgotten);
  await expect(page.locator("#fd-you-goal")).toHaveCount(0);
  await expect(page.locator("#fd-you-forget")).toHaveCount(0);
  const left = await page.evaluate(() => ["open.tree", "open.flow", "resume"].map(k => localStorage.getItem(k)));
  expect(left.map(v => v == null || v === "null")).toEqual([true, true, true]);
  // the email the door kept stays (the old door's, read by the campus rule)
  expect(await page.evaluate(() => localStorage.getItem("door.email"))).toBe(EMAIL);
  // home is the gate card again
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#fd-gate-h")).toHaveText(G.title);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// Cowork's review (2026-12-04): the door's three examples side by side from 900 px, one above another under it
test("the door's examples: three across at 900 px, stacked at 899 px", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await page.setViewportSize({ width: 900, height: 900 });
  const ex = page.locator("#pj-shelf .pj-ex");
  await expect(ex).toHaveCount(3);
  const boxes = async () => Promise.all([0, 1, 2].map(i => ex.nth(i).boundingBox()));
  let b = await boxes();
  expect(b[0].y).toBe(b[1].y); expect(b[1].y).toBe(b[2].y);
  expect(b[0].x).toBeLessThan(b[1].x); expect(b[1].x).toBeLessThan(b[2].x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (process.env.FD_SHOTS) await page.screenshot({ path: path.join(process.env.FD_SHOTS, `door-900-${test.info().project.name}.png`), fullPage: true });
  await page.setViewportSize({ width: 899, height: 900 });
  await expect.poll(async () => { const c = await boxes(); return c[0].y < c[1].y && c[1].y < c[2].y && c[0].x === c[1].x; }).toBe(true);
  if (process.env.FD_SHOTS) await page.screenshot({ path: path.join(process.env.FD_SHOTS, `door-899-${test.info().project.name}.png`), fullPage: true });
});

// step 4 (the look) is the front door's alone: with FRONT_DOOR_ENABLED off nothing of it is drawn or styled. The door
// is the old one, the bar keeps its square mark, no body class is set, and links keep the old green.
test("the flag off: no robot in the bar, no front door classes, links as before", async ({ visitor }) => {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.seen": "1" }, intake: false });
  await setFlags(page.context(), { FRONT_DOOR_ENABLED: false, SIDE_MENU_ENABLED: false, ASK_ENABLED: false });
  await page.goto("/#/explore");
  await page.locator("#main .page h1").first().waitFor();
  await expect(page.locator(".fd-brand-bot, #fd-side")).toHaveCount(0);
  await expect(page.locator("header.top .brand .mark")).toBeVisible();
  expect(await page.evaluate(() => [...document.body.classList].filter(c => c.startsWith("fd-")))).toEqual([]);
  expect(await colorOf(page.locator("footer.foot a.footlink"))).toBe(await tokenColor(page, "--primary"));
  await page.evaluate(() => { location.hash = "#/about"; });
  await page.locator("#main .page h1").first().waitFor();
  const a = page.locator("#main a:not(.btn):not(.link)").first();
  if (await a.count()) expect(await colorOf(a)).toBe(await tokenColor(page, "--primary"));
});
