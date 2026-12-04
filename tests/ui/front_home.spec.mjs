// The guided front door, step 2 (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; the spec's 3.1, 3.4 and 3.5), set on in the
// page with setFlags (the fixture serves the file's front-door flags off to every other spec): the door (#/) with the
// robot, one bubble, two ways in and three labeled examples; home before the intake (the gate card, what is open now,
// what opens after the three questions and what each needs); a gated address shows the gate naming it and comes back
// after question 3; home after the intake (the goal as chips, the three cards, Jobs that fit you and Who to meet).
// /api/open is stubbed with projects as the function returns them, so no model is called; /api/infer answers 503.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, D = FD.door, G = FD.gate, H = FD.home;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const ON = { FRONT_DOOR_ENABLED: true, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null };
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

async function open(visitor, hash, { storage = {} } = {}) {
  const page = await visitor.open({ storage });
  page.asked = [];
  const ctx = page.context();
  await setFlags(ctx, ON);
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
async function intake(page, { company = false } = {}) {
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
  await page.fill("#sp-email", EMAIL);
  await page.click("#sp-go");
  return name;
}

test("the door: the robot and one bubble, two ways in, the line under them, three labeled examples; no form, no email box, no tip", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await expect(page.locator("#fd-door-h")).toHaveText(D.headline);
  await expect(page.locator(".fd-bubble .lead")).toHaveText(D.lead);
  await expect(page.locator(".fd-greet svg.fd-bot")).toHaveAttribute("aria-hidden", "true");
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
    await expect(ex.nth(i).locator(".pj-ex-label")).toContainText(D.sample);
  }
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

test("a gated address before the intake shows the gate naming it; the three questions come back to it", async ({ visitor }) => {
  const page = await open(visitor, "#/classes", { storage: { resume: RESUME, "door.email": EMAIL } });
  await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.classes }));
  await page.evaluate(() => { location.hash = "#/network?role=pmm"; });
  await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.network }));
  await expect(page.locator("#fd-gate-needs")).toHaveText(G.needs.goal);
  expect(await hashOf(page)).toBe("#/home");
  await axeBoth(page, "front gate");
  await page.click(".fd-card #fd-start");
  await intake(page);
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toMatch(/^#\/network\?role=pmm/);
  await expect(page.locator("#fd-gate")).toHaveCount(0);
  await expect.poll(() => page.asked.length, { message: "the write starts at once" }).toBe(1);
  expect(await page.evaluate(() => sessionStorage.getItem("front.next")), "used once").toBeNull();
  // home then holds the cards
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("home after the intake: the goal as chips, the three cards, Jobs that fit you and Who to meet; #/ goes home", async ({ visitor }) => {
  const page = await open(visitor, "#/", { storage: { resume: RESUME } });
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
  await page.locator("#nw-role").waitFor({ timeout: 30_000 });
  await expect(page.locator("#fd-gate")).toHaveCount(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
