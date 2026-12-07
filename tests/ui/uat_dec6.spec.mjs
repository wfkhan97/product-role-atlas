// The owner's run-through of 2026-12-06, milestone 1, set in the page with setFlags (the front door on, each UAT flag on
// and, where it is cheap, off beside it): UAT_COPY_ENABLED (the door's examples say "Example · <kind>" with no lead and
// no Ask box; home has no "Go on to …" and no Jobs that fit you or Who to meet; "These don't suit me"; Quick win and
// Stretch on the cards, the picked project and the guide; "See generated projects"; the prompt's heading; the wait's
// couple of minutes) and UAT_LAYOUT_ENABLED (the door, the wait and the picked project centered at the mocks' widths;
// question 1's company chip with its × apart and no ring left after a pick by pointer). FEEDBACK_PROMPT_ENABLED is
// feedback_wait.spec.mjs's. /api/open is stubbed, so no model is called. The "on" cases run with web/config.js exactly as
// it ships for the workshop of 2026-12-07 (the fixture's `shipped`, no flag set in the page); the "off" cases, and question
// 1 (a screen the shipped chat intake replaces), set their flags in the page as before.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, D = FD.door, P = Copy.map.open.projects, K = Copy.map.open.picked;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const BASE = { FRONT_DOOR_ENABLED: true, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: true, PROJECT_CARD_LIGHT_ENABLED: true, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: true, PROJECT_EXAMPLES_ENABLED: true, SIDE_MENU_ENABLED: true, ASK_ENABLED: true, GUIDE_ENABLED: false, FEEDBACK_PROMPT_ENABLED: false };
const ON = { ...BASE, UAT_COPY_ENABLED: true, UAT_LAYOUT_ENABLED: true }, OFF = { ...BASE, UAT_COPY_ENABLED: false, UAT_LAYOUT_ENABLED: false };
const held = () => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; return JSON.stringify(t); };
const noCards = () => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; t.cards = null; return JSON.stringify(t); };
const FIRST = JSON.parse(HELD_TREE).cards[0].id;

// flags null: the config as shipped
async function open(visitor, hash, { storage = {}, flags = null, hold = null } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false, shipped: !flags });
  const ctx = page.context();
  if (flags) await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    if (new URL(r.request().url()).pathname === "/api/open" && hold) await hold;
    return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const box = (page, sel) => page.locator(sel).first().boundingBox();
// the main column's box: #main without its padding
const column = page => page.evaluate(() => { const m = document.querySelector("#main"), r = m.getBoundingClientRect(), s = getComputedStyle(m); return { left: r.left + parseFloat(s.paddingLeft), right: r.right - parseFloat(s.paddingRight) }; });

for (const on of [true, false]) {
  test(`the door, UAT copy ${on ? "on" : "off"}: ${on ? "no lead, \"Example · <kind>\", no Ask box" : "the lead, the sample line on each card and Ask's box, as before"}`, async ({ visitor }) => {
    const page = await visitor.open({ intake: false, shipped: on });
    if (!on) await setFlags(page.context(), OFF);
    await page.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
    await page.goto("/#/");
    const ex = page.locator("#pj-shelf .pj-ex");
    await expect(ex).toHaveCount(3);
    const kinds = Object.values(Copy.map.open.examples.artifacts);
    for (let i = 0; i < 3; i++) {
      const label = (await ex.nth(i).locator(".pj-ex-label").innerText()).replace(/\s+/g, " ").trim();
      if (on) expect(kinds.map(k => `${D.tag} · ${k}`)).toContain(label);
      else expect(label).toBe(`${D.tag} · ${D.sample}`);
    }
    await expect(page.locator("#pj-shelf > p"), "the shelf's lead").toHaveCount(on ? 0 : 1);
    await expect(page.locator("#main")).not.toContainText(on ? "sample resume" : "\u0000");
    await expect(page.locator("#fd-ask-door")).toBeVisible({ visible: !on });
    // the layout: centered in the column at 1280 (the door has no side menu), the left edge as before off
    if (test.info().project.name === "desktop") {
      const c = await column(page), d = await box(page, "#main > .page");
      if (on) { expect(Math.abs((d.x - c.left) - (c.right - d.x - d.width))).toBeLessThan(4); expect(d.width).toBeLessThanOrEqual(1080); }
      else expect(Math.abs(d.x - c.left)).toBeLessThan(2);
    }
    expect(unexpected(page.consoleErrors)).toEqual([]);
  });
}

test("home, UAT copy on: no line back, no Jobs that fit you or Who to meet, These don't suit me, Quick win and Stretch, the lead on one measure", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": held() } });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  // a gated address kept in this tab: off it would draw "Go on to Who to meet"
  await page.evaluate(() => { sessionStorage.setItem("front.next", "#/network?role=pmm"); location.hash = "#/jobs"; });
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator("#fd-back")).toHaveCount(0);
  await expect(page.locator(".fd-next, #fd-jobs, #fd-people")).toHaveCount(0);
  await expect(page.locator("#pj-none-open")).toHaveText(P.noneUat);
  await expect(page.locator("#pj-row .pj-level")).toHaveText([P.levelsUat.beginner, P.levelsUat.beginner, P.levelsUat.intermediate]);
  await expect(page.locator("#main")).not.toContainText(P.levelsPlain.beginner);
  // the level is said in words, not by color alone
  for (const t of await page.locator("#pj-row .pj-level").allInnerTexts()) expect(t.trim().length).toBeGreaterThan(2);
  expect(await page.locator(".pj > .lead").evaluate(el => getComputedStyle(el).maxWidth)).toBe("none");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("home, UAT copy off: the line back, Jobs that fit you and Who to meet, None of these and the plain level words, as before", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": held() }, flags: OFF });
  await page.evaluate(() => { sessionStorage.setItem("front.next", "#/network?role=pmm"); location.hash = "#/jobs"; });
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator(".fd-next h2")).toHaveText([FD.home.jobs.title, FD.home.people.title]);
  await expect(page.locator("#pj-none-open")).toHaveText(P.none);
  await expect(page.locator("#pj-row .pj-level").first()).toHaveText(P.levelsPlain.beginner);
});

test("the picked project, UAT copy on: See generated projects, the prompt's heading, Quick win on the page and in the guide; 820 px centered", async ({ visitor }) => {
  const page = await open(visitor, `#/map/projects/${FIRST}/build`, { storage: { resume: RESUME, "open.tree": held() } });
  await expect(page.locator("#pj-back")).toHaveText("← " + K.backUat);
  await expect(page.locator("#pj-back")).toHaveAttribute("href", "#/home");
  await expect(page.locator(".pj-one .pj-level")).toHaveText(P.levelsUat.beginner);
  await expect(page.locator(".pj-one h2", { hasText: K.promptUat })).toHaveCount(1);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  const guide = fs.readFileSync(await dl.path(), "utf8");
  expect(guide).toContain(P.levelsUat.beginner);
  expect(guide).not.toContain(">Beginner<");
  if (test.info().project.name === "desktop") {
    const c = await column(page), d = await box(page, ".pj-one");
    expect(d.width).toBeLessThanOrEqual(820);
    expect(Math.abs((d.x - c.left) - (c.right - d.x - d.width))).toBeLessThan(4);
  }
  await page.click("#pj-back");
  await expect.poll(() => hashOf(page)).toBe("#/home");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the picked project, UAT copy off: See the other two and Your starter prompt, as before", async ({ visitor }) => {
  const page = await open(visitor, `#/map/projects/${FIRST}/build`, { storage: { resume: RESUME, "open.tree": held() }, flags: OFF });
  await expect(page.locator("#pj-back")).toHaveText("← " + K.back);
  await expect(page.locator(".pj-one h2", { hasText: K.prompt })).toHaveText(K.prompt);
  await expect(page.locator(".pj-one .pj-level")).toHaveText(P.levelsPlain.beginner);
});

for (const on of [true, false]) {
  test(`the wait, UAT copy ${on ? "on: a couple of minutes, centered at 780 px" : "off: one minute, as before"}`, async ({ visitor }) => {
    let release; const hold = new Promise(r => { release = r; });
    const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": noCards() }, flags: on ? null : OFF, hold });
    await expect(page.locator("#fd-wait")).toBeVisible();
    await expect(page.locator("#fd-wait .lead")).toHaveText(on ? FD.wait.leadUat : FD.wait.lead);
    if (on && test.info().project.name === "desktop") {
      const c = await column(page), d = await box(page, "#fd-wait");
      expect(d.width).toBeLessThanOrEqual(780);
      expect(Math.abs((d.x - c.left) - (c.right - d.x - d.width))).toBeLessThan(4);
    }
    release();
    await expect(page.locator("#fd-fail")).toBeVisible();
  });
}

test("question 1's company, UAT layout on: the chip's × apart from the name with no box, no ring after a pick by pointer; Enter lands on the ×", async ({ visitor }) => {
  const flow = JSON.stringify({ roles: ["pmm"], jobs: [] });
  const page = await open(visitor, "#/map/find/roles", { storage: { "open.flow": flow }, flags: ON });
  const pick = async how => {
    await page.fill("#fd-co", "goo");
    await page.locator("#fd-co-list li").first().waitFor({ timeout: 30_000 });
    if (how === "click") await page.locator("#fd-co-list li").first().click(); else await page.press("#fd-co", "Enter");
    await expect(page.locator("#fd-co-on")).toBeVisible();
  };
  await pick("click");
  await expect(page.locator("#fd-co-list, #fd-co-hits, #fd-co")).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id), "no focus on the × after a click").not.toBe("fd-co-drop");
  const x = page.locator("#fd-co-drop");
  await expect(x).toHaveClass(/chip-x/);
  const st = await x.evaluate(el => { const s = getComputedStyle(el); return { bg: s.backgroundColor, border: s.borderTopWidth, outline: s.outlineStyle }; });
  expect(st.bg).toBe("rgba(0, 0, 0, 0)"); expect(st.border).toBe("0px"); expect(st.outline).toBe("none");
  // the space between the name and the ×
  const gap = await page.locator("#fd-co-on").evaluate(chip => { const r = document.createRange(); r.selectNodeContents(chip.firstChild); return chip.querySelector(".chip-x").getBoundingClientRect().left - r.getBoundingClientRect().right; });
  expect(gap).toBeGreaterThanOrEqual(6);
  await x.click();
  await expect(page.locator("#fd-co")).toBeFocused();
  await pick("enter");
  await expect(page.locator("#fd-co-drop")).toBeFocused();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("question 1's company, UAT layout off: the chip as before, the × focused after a pick", async ({ visitor }) => {
  const page = await open(visitor, "#/map/find/roles", { storage: { "open.flow": JSON.stringify({ roles: ["pmm"], jobs: [] }) }, flags: OFF });
  await page.fill("#fd-co", "goo");
  await page.locator("#fd-co-list li").first().waitFor({ timeout: 30_000 });
  await page.locator("#fd-co-list li").first().click();
  await expect(page.locator("#fd-co-drop")).toBeFocused();
  await expect(page.locator("#fd-co-drop")).not.toHaveClass(/chip-x/);
});
