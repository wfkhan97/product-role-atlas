// The guided front door, step 3 (2026-12-04, CONFIG.SIDE_MENU_ENABLED with FRONT_DOOR_ENABLED; the spec's 3.6, the side
// menu that folds), set on in the page with setFlags (the fixture serves the file's front-door flags off to every other
// spec): open beside the page at 1024 px and wider, folded on Browse jobs, a press of the button kept across a reload;
// on a phone closed, opening over the page, Escape, the scrim and an item closing it; the current item marked; a lock
// on the sections the intake opens; the goal at its foot after the intake; no menu on the door; and with the flag off
// the top bar as before. FD_SHOTS=<dir> saves a screenshot of each state there.
// /api/open is stubbed with projects as the function returns them, so no model is called; /api/infer answers 503. The
// tips are off (GUIDE_ENABLED): they cover the page, and the menu does not depend on them.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, S = FD.side, B = FD.bar, G = FD.gate;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const ON = { FRONT_DOOR_ENABLED: true, SIDE_MENU_ENABLED: true, ASK_ENABLED: false, GUIDE_ENABLED: false, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null };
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

async function open(visitor, hash, { storage = {}, flags = ON } = {}) {
  const page = await visitor.open({ storage, intake: false });
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, projects: SET1, model: "claude-opus-5-5", dropped: [] }) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const desktopOnly = info => test.skip(info.project.name !== "desktop", "the menu beside the page: the desktop project");
const phoneOnly = info => test.skip(info.project.name !== "phone", "the menu over the page: the phone project");
const shot = async (page, name) => { if (process.env.FD_SHOTS) { fs.mkdirSync(process.env.FD_SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.FD_SHOTS, name + ".png") }); } };
const noSideScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => v.id);
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
const side = page => page.locator("#fd-side");
const kept = page => page.evaluate(() => localStorage.getItem("front.menu"));

test("desktop, before the intake: open beside the page, the items, the current one marked, three locks, no bar items", async ({ visitor }, info) => {
  desktopOnly(info);
  const page = await open(visitor, "#/explore");
  await expect(side(page)).toBeVisible();
  await expect(page.locator("body")).not.toHaveClass(/fd-folded/);
  await expect(page.locator("#fd-menu-btn")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#fd-menu-btn")).toHaveAttribute("aria-label", S.fold);
  await expect(side(page)).toHaveAttribute("aria-label", S.aria);
  await expect(page.locator("#fd-side .fd-side-t")).toHaveText([B.projects, B.jobs, B.network, B.classes, B.explore]);
  await expect(page.locator("#fd-side .fd-side-h")).toHaveText(B.more);
  await expect(page.locator('#fd-side [aria-current="page"]')).toHaveCount(1);
  await expect(page.locator('#fd-side a[data-side="explore"]')).toHaveAttribute("aria-current", "page");
  // the lock on Your projects, Who to meet and Classes, said to a screen reader too
  await expect(page.locator("#fd-side a[data-locked]")).toHaveCount(3);
  for (const k of ["projects", "network", "classes"]) {
    await expect(page.locator(`#fd-side a[data-side="${k}"] .fd-lock`)).toHaveCount(1);
    await expect(page.locator(`#fd-side a[data-side="${k}"]`)).toHaveAccessibleName(new RegExp(S.locked));
  }
  await expect(page.locator("#fd-side .fd-side-goal")).toContainText(S.noGoal);
  // the robot and the name in the thin bar; the bar's own items are gone
  await expect(page.locator("header.top .fd-brand-bot svg")).toBeVisible();
  await expect(page.locator("header.top .fd-brand-bot svg"), "the head alone in the bar").toHaveAttribute("viewBox", "0 0 40 40");
  await expect(page.locator("header.top .brand .mark")).toBeHidden();
  await expect(page.locator("#verbs a.toplink")).toHaveCount(0);
  // the menu's link is blue (a link: spec 3.9), on Explore roles too, where the page's own links stay as they were
  expect(await page.evaluate(() => { const s = document.createElement("span"); s.style.color = "var(--secondary)"; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return getComputedStyle(document.querySelector("#fd-side-start")).color === c; })).toBe(true);
  await expect(page.locator("body")).not.toHaveClass(/fd-look/);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "desktop-open-before-intake");
  await axeBoth(page, "front menu open");
  // a locked item goes where the bar's goes: the gate, naming it
  await page.click('#fd-side a[data-side="network"]');
  await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.network }));
  await expect(page.locator('#fd-side a[data-side="projects"]')).toHaveAttribute("aria-current", "page");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("desktop: folded on Browse jobs beside the filter rail; each press kept for its place across a reload", async ({ visitor }, info) => {
  desktopOnly(info);
  const page = await open(visitor, "#/jobs");
  await page.locator("#jfilters").waitFor({ timeout: 30_000 });
  await expect(page.locator("body")).toHaveClass(/fd-folded/);
  await expect(page.locator("#fd-menu-btn")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#fd-menu-btn")).toHaveAttribute("aria-label", S.open);
  await expect(page.locator('#fd-side a[data-side="jobs"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator('#fd-side a[data-side="jobs"]')).toHaveAccessibleName(B.jobs);
  const nav = await side(page).boundingBox(), rail = await page.locator("#jfilters").boundingBox();
  expect(nav.width).toBeLessThanOrEqual(72);
  expect(rail.x, "the folded menu does not cover the filter rail").toBeGreaterThanOrEqual(nav.x + nav.width);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "desktop-folded-jobs");
  // opened on Browse jobs: kept for Browse jobs only
  await page.click("#fd-menu-btn");
  await expect(page.locator("body")).not.toHaveClass(/fd-folded/);
  expect(JSON.parse(await kept(page))).toEqual({ jobs: true });
  await page.reload();
  await page.locator("#jfilters").waitFor({ timeout: 30_000 });
  await expect(page.locator("body")).not.toHaveClass(/fd-folded/);
  expect(await noSideScroll(page)).toBe(true);
  // folded elsewhere: kept for the rest, Browse jobs keeps its own
  await page.evaluate(() => { location.hash = "#/explore"; });
  await expect(page.locator('#fd-side a[data-side="explore"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator("body")).not.toHaveClass(/fd-folded/);
  await page.click("#fd-menu-btn");
  await expect(page.locator("body")).toHaveClass(/fd-folded/);
  expect(JSON.parse(await kept(page))).toEqual({ jobs: true, rest: false });
  await page.reload();
  await expect(page.locator('#fd-side a[data-side="explore"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator("body")).toHaveClass(/fd-folded/);
  await page.evaluate(() => { location.hash = "#/jobs"; });
  await page.locator("#jfilters").waitFor({ timeout: 30_000 });
  await expect(page.locator("body")).not.toHaveClass(/fd-folded/);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("phone: closed, the button opens it over the page; Escape, the scrim and an item close it, focus back on the button", async ({ visitor }, info) => {
  phoneOnly(info);
  const page = await open(visitor, "#/explore");
  const btn = page.locator("#fd-menu-btn");
  await expect(btn).toBeVisible();
  await expect(side(page)).toBeHidden();
  await expect(btn).toHaveAttribute("aria-expanded", "false");
  await expect(btn).toHaveAttribute("aria-label", S.open);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "phone-closed");
  await btn.click();
  await expect(side(page)).toBeVisible();
  await expect(page.locator("#fd-side-scrim")).toBeVisible();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#fd-side a[data-side=projects]")).toBeFocused();
  await expect(page.locator('#fd-side a[data-side="explore"]')).toHaveAttribute("aria-current", "page");
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "phone-open");
  await page.keyboard.press("Escape");
  await expect(side(page)).toBeHidden();
  await expect(page.locator("#fd-side-scrim")).toBeHidden();
  await expect(btn).toBeFocused();
  await expect(btn).toHaveAttribute("aria-expanded", "false");
  // the scrim closes it (a tap on the page beside the menu)
  await btn.click();
  await expect(side(page)).toBeVisible();
  const vp = page.viewportSize();
  await page.mouse.click(vp.width - 10, vp.height / 2);
  await expect(side(page)).toBeHidden();
  await expect(btn).toBeFocused();
  // its own × closes it
  await btn.click();
  await page.click("#fd-side .fd-side-x");
  await expect(side(page)).toBeHidden();
  // choosing an item closes it and goes there; the menu stays closed on the next screen, and nothing was kept
  await btn.click();
  await page.click('#fd-side a[data-side="jobs"]');
  await expect.poll(() => hashOf(page)).toMatch(/^#\/jobs/);
  await expect(side(page)).toBeHidden();
  await expect(btn).toBeFocused();
  expect(await kept(page)).toBeNull();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the door has no menu: the bar's items as before, no menu button", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await page.locator("#fd-start").waitFor();
  await expect(page.locator("#verbs > a.toplink")).toHaveText([B.projects, B.jobs, B.network]);
  await expect(page.locator("#fd-menu-btn")).toHaveCount(0);
  await expect(side(page)).toHaveCount(0);
  // leaving the door draws the menu; coming back puts it away
  await page.click("#fd-browse");
  await expect(page.locator("#fd-menu-btn")).toBeVisible();
  await page.evaluate(() => { location.hash = "#/"; });
  await page.locator("#fd-start").waitFor();
  await expect(page.locator("#fd-menu-btn")).toBeHidden();
  await expect(side(page)).toBeHidden();
  await expect(page.locator("#verbs > a.toplink")).toHaveText([B.projects, B.jobs, B.network]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("desktop, after the intake: no locks, Your projects marked on home, the goal and Change at the foot, Who to meet on the company", async ({ visitor }, info) => {
  desktopOnly(info);
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await expect.poll(() => hashOf(page)).toBe("#/map/find/roles");
  await page.click(`[data-fdrole="pmm"]`);
  // a company on question 1 (Cowork's review, 2026-12-04: the menu's Who to meet opened on Amazon)
  await page.click("#fd-co"); await page.fill("#fd-co", "a");
  const first = page.locator("#fd-co-list [data-co]").first();
  await first.waitFor({ timeout: 30_000 });
  const company = await first.getAttribute("data-co");
  await first.click();
  await page.click("#sp-go"); await expect.poll(() => hashOf(page)).toBe("#/map/find/resume");
  await page.click("#sp-go"); await expect.poll(() => hashOf(page)).toBe("#/map/find/tech");
  await page.click(`[data-tech="no_code"]`);
  await page.fill("#sp-email", EMAIL);
  await page.click("#sp-go");
  await expect.poll(() => hashOf(page), { timeout: 30_000 }).toBe("#/home");
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator("#fd-side a[data-locked]")).toHaveCount(0);
  await expect(page.locator('#fd-side a[data-side="projects"]')).toHaveAttribute("aria-current", "page");
  const held = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")));
  await expect(page.locator("#fd-side-goal .fd-chip").first()).toHaveText(held.map.role.label);
  await expect(page.locator("#fd-side-goal-change")).toHaveAttribute("href", "#/map/find/roles");
  await expect(page.locator("#fd-goal"), "home's own goal is still drawn once").toHaveCount(1);
  // Who to meet in the menu opens on the company, as home's See people does: one address
  const people = "#/network?" + new URLSearchParams({ role: "pmm", type: "hm", target: company });
  // home's See people is gone with UAT_COPY_ENABLED (on in the file, 2026-12-06): the menu's link is the way there
  await expect(page.locator("#fd-people")).toHaveCount(0);
  await expect(page.locator('#fd-side a[data-side="network"]')).toHaveAttribute("href", people);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "desktop-open-after-intake");
  await page.click('#fd-side a[data-side="network"]');
  // Who to meet redesigned (MEET_REDESIGN_ENABLED): the goal's company is the chip pressed
  await page.locator("#main #meet-cards").waitFor({ timeout: 30_000 });
  await expect(page.locator("#main #meet-reach [data-co]", { hasText: company })).toHaveAttribute("aria-pressed", "true");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the flag off: the top bar holds the three items and More, as before, and no menu is built", async ({ visitor }) => {
  const page = await open(visitor, "#/explore", { flags: { ...ON, SIDE_MENU_ENABLED: false } });
  await expect(page.locator("#verbs > a.toplink")).toHaveText([B.projects, B.jobs, B.network]);
  await page.click("#fd-more summary");
  await expect(page.locator("#fd-more .fd-more-list a")).toHaveText([B.classes, B.explore]);
  await expect(page.locator('#verbs a[data-verb="explore"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#fd-menu-btn, #fd-side, #fd-side-scrim")).toHaveCount(0);
  // the robot's head beside the name all the same: it is the front door's bar, menu or not (step 4)
  await expect(page.locator("header.top .fd-brand-bot svg")).toBeVisible();
  await expect(page.locator("header.top .fd-brand-bot svg")).toHaveAttribute("viewBox", "0 0 40 40");
  await expect(page.locator("body")).not.toHaveClass(/fd-sm/);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// ---------- the owner's list of 2026-12-04 ----------
const GUIDE = Copy.guide;
const TIPS = { ...ON, GUIDE_ENABLED: true };
const tip = page => page.locator(".guide-card");

// Item 2: with the front door no tip opens by itself, on any screen, at a first visit or a version bump; "Show me
// around" is an item of the side menu under More, on a screen that has tips, and opens that screen's tips
test("tips: none opens by itself; Show me around under More opens the screen's tips; no item where a screen has none", async ({ visitor }, info) => {
  desktopOnly(info);
  test.setTimeout(90_000);
  // jobs seen at version 1 (it ships at 2): a version bump opened it before; role and explore never seen
  const page = await open(visitor, "#/jobs", { storage: { "guide.seen": JSON.stringify({ jobs: 1 }) }, flags: TIPS });
  await page.locator("#jlist .jcard").first().waitFor();
  const item = page.locator("#fd-side .fd-side-more #fd-side-guide");
  for (const [hash, ready] of [["#/jobs", "#jlist .jcard"], ["#/explore", "#main .page h1"], ["#/role/pmm", "#main .page h1"]]) {
    await page.evaluate(h => { location.hash = h; }, hash);
    await page.locator(ready).first().waitFor();
    await page.waitForTimeout(2500);   // past the guide's quiet wait
    await expect(tip(page), `no tip by itself on ${hash}`).toHaveCount(0);
    await expect(item, `Show me around under More on ${hash}`).toHaveText(GUIDE.relaunch);
    await expect(page.locator("#foot-guide"), "the footer's link gives way to the menu's item").toBeHidden();
  }
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("guide.seen")))).toEqual({ jobs: 1 });
  // pressed on Browse jobs: that screen's tips, from the first
  await page.evaluate(() => { location.hash = "#/jobs"; });
  await page.locator("#jlist .jcard").first().waitFor();
  await item.click();
  await expect(tip(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#guide-n")).toHaveText(new RegExp("^" + GUIDE.count.replace("{i}", "1").replace("{n}", "\\d+") + "$"));
  const ids = require("../../web/guide.js")({}).STEPS.filter(s => s.screen === "jobs").map(s => s.id);
  const plain = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "");   // the page's copy says "resume"
  expect(ids.map(id => plain(GUIDE.steps.jobs[id].title))).toContain(plain(await page.locator("#guide-t").textContent()));
  await page.keyboard.press("Escape");
  await expect(tip(page)).toHaveCount(0);
  // home with the front door has no tips: no item there
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#fd-gate, #fd-goal").first().waitFor();
  await expect(page.locator("#fd-side-guide")).toHaveCount(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("tips on a phone: Show me around closes the menu over the page and opens the screen's tips", async ({ visitor }, info) => {
  phoneOnly(info);
  const page = await open(visitor, "#/explore", { flags: TIPS });
  await page.locator("#main .page h1").first().waitFor();
  await page.waitForTimeout(2500);
  await expect(tip(page)).toHaveCount(0);
  await page.click("#fd-menu-btn");
  await expect(side(page)).toBeVisible();
  await page.click("#fd-side-guide");
  await expect(page.locator("body")).not.toHaveClass(/fd-side-open/);
  await expect(tip(page)).toBeVisible({ timeout: 15_000 });
});

test("tips with the side menu off and the front door on: none by itself, the footer's Show me around opens them", async ({ visitor }) => {
  const page = await open(visitor, "#/explore", { flags: { ...TIPS, SIDE_MENU_ENABLED: false } });
  await page.locator("#main .page h1").first().waitFor();
  await page.waitForTimeout(2500);
  await expect(tip(page)).toHaveCount(0);
  await expect(page.locator("#fd-side")).toHaveCount(0);
  const foot = page.locator("#foot-guide");
  await expect(foot).toBeVisible();
  await expect(foot).toHaveText(GUIDE.relaunch);
  await foot.click();
  await expect(tip(page)).toBeVisible({ timeout: 15_000 });
});

// Item 4: during the intake the foot shows the role picked on question 1 and the company, not "no goal yet"
test("the foot during the intake: the role once picked, then the company, with Change", async ({ visitor }, info) => {
  desktopOnly(info);
  const page = await open(visitor, "#/map/find/roles");
  await page.locator('[data-fdrole="pmm"]').waitFor();
  const foot = page.locator("#fd-side .fd-side-goal");
  await expect(foot).toContainText(S.noGoal);
  await page.click('[data-fdrole="pmm"]');
  await expect(page.locator("#fd-side-goal .fd-chip")).toHaveText(["Product Marketing Manager"]);
  await expect(foot).not.toContainText(S.noGoal);
  await expect(page.locator("#fd-side-goal-change")).toHaveAttribute("href", "#/map/find/roles");
  await page.click("#fd-co"); await page.fill("#fd-co", "a");
  const co = page.locator("#fd-co-list [data-co]").first();
  await co.waitFor({ timeout: 30_000 });
  const name = await co.getAttribute("data-co");
  await co.click();
  await expect(page.locator("#fd-side-goal .fd-chip")).toHaveText(["Product Marketing Manager", name]);
  // the next question, and a reload, keep it
  await page.click("#sp-go"); await expect.poll(() => hashOf(page)).toBe("#/map/find/resume");
  await expect(page.locator("#fd-side-goal .fd-chip")).toHaveText(["Product Marketing Manager", name]);
  await page.reload();
  await expect(page.locator("#fd-side-goal .fd-chip")).toHaveText(["Product Marketing Manager", name]);
  // Change starts over on question 1: the role is dropped there, and so is it here
  await page.evaluate(() => { location.hash = "#/map/find/roles"; });
  await page.click("#fd-change");
  await expect(foot).toContainText(S.noGoal);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
