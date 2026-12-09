// Explore roles and skills, redesigned (CONFIG.EXPLORE_ROLES_ENABLED, 2026-12-08; web/explore.js). web/config.js as it
// ships (`shipped`: the front door and the side menu on) with this flag set on in the page (it ships off until its own
// flip), /api/* answering 503 (the patterns' read alone). The
// three screens (Explore roles, a role's page, the page with one skill in the right sidebar) as a phone (390) and a
// desktop (1440), axe in the light and the dark theme, no sideways scroll at 390; a product, an MBA and a tech résumé and
// none; the tech gate (ROLE_SKILLS_PANEL_ENABLED); the keyboard once (a skill opened, Escape gives the focus back); the
// guide's tips on the new page; the flag off (the screens of before).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { test, expect, setFlags, axe, GENERAL_EMAIL, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const Copy = require("../../web/copy.js");
const C = Copy.withFront(JSON.parse(JSON.stringify({ explore: Copy.explore, guide: Copy.guide })));   // the front door's spelling, as shipped
const EP = C.explore.page, ES = C.explore.skill, ST = C.explore.start;
const resumeOf = file => { const text = fs.readFileSync(path.join(ROOT, "evals", file), "utf8"); return JSON.stringify({ text, name: path.basename(file), words: text.split(/\s+/).length, inferred: [], aiRead: false }); };
const PRODUCT = resumeOf("resumes/grad_student_new.txt"), MBA = resumeOf("resumes/experienced_with_coursework.txt"), TECH = resumeOf("resumes_tech/meng_cs_new_grad.txt");

async function open(visitor, info, { hash, resume = null, flags = null, storage = {}, shipped = true } = {}) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", ...(resume ? { resume } : {}), ...storage }, intake: false, shipped });
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1440, height: 900 });
  const ctx = page.context();
  await setFlags(ctx, { EXPLORE_ROLES_ENABLED: true, ...(flags || {}) });
  await ctx.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }).catch(() => { }));
  await page.goto("/" + hash);
  return page;
}
const rolePage = async (page, lists = true) => {
  await expect(page.locator("#er-act")).toBeVisible({ timeout: 30_000 });
  if (lists) await expect(page.locator("#er-lists:not([aria-busy]) .er-list-h").first()).toBeVisible({ timeout: 30_000 });
};
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => `${v.id}: ${v.nodes.map(n => n.target.join(" ")).slice(0, 3).join(", ")}`);
// axe in the light theme and the dark one (the page follows the device's; the colours' transitions end first)
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
const noSideways = async page => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: "no sideways scroll" }).toBeLessThanOrEqual(1);
const mainText = page => page.locator("#main").innerText();

// ---------- Explore roles ----------
test("Explore roles with no résumé and no goal: the one box, the line that asks for the résumé, the fields open", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/explore" });
  await expect(page.locator("#er-ask .msg-title")).toHaveText(ST.ask);
  await expect(page.locator("#er-q")).toBeVisible();
  await expect(page.locator("#er-closest")).toHaveCount(0);
  await expect(page.locator(".er-noresume")).toContainText(ST.noResume);
  await expect(page.locator("#er-fields")).toHaveJSProperty("open", true);
  await expect(page.locator("#er-fields .fcard").first()).toBeVisible();
  // the box: a role by name, then Enter opens its page
  await page.locator("#er-q").fill("product manager");
  await expect(page.locator("#er-find li[role=option]").first()).toBeVisible();
  await noSideways(page);
  await axeBoth(page, "explore roles, no résumé");
  await page.locator("#er-q").press("Enter");
  await expect(page).toHaveURL(/#\/role\//);
  await rolePage(page);
});

test("Explore roles with a résumé and a goal: the goal's role, three close roles each with what the résumé shows, the fields folded", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/explore", resume: PRODUCT, storage: { "open.flow": JSON.stringify({ roles: ["product.pm"] }) } });
  await expect(page.locator("#er-goal-h")).toHaveText(ST.goal);
  await expect(page.locator("h1")).toHaveText(ST.ask);   // the question is the page's h1; then h2, then h3
  await expect(page.locator(".er-goal h3")).toHaveText("Product Manager");
  await expect(page.locator(".er-goal a.er-see")).toHaveAttribute("href", "#/role/product.pm");
  const cards = page.locator("#er-closest .er-role");
  await expect(cards).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await expect(cards.nth(i).locator(".er-shows")).toContainText(/^You already show .+\.$/);
    expect(await cards.nth(i).locator("h3").innerText()).not.toBe("Product Manager");
  }
  await expect(page.locator("#er-fields")).toHaveJSProperty("open", false);
  // Look with words that match no role says so and keeps the box
  await page.locator("#er-q").fill("zzqx");
  await page.locator("#er-look").click();
  await expect(page.locator("#er-look-note")).toHaveText(ST.none);
  await noSideways(page);
  await axeBoth(page, "explore roles, a résumé");
});

// ---------- a role's page ----------
test("a product résumé on Product Manager: one sentence in the band's words, three lists of five at most with their own marks, the actions, everything folded", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/product.pm", resume: PRODUCT });
  await rolePage(page);
  await expect(page.locator("#main h1")).toHaveText("Product Manager");
  await expect(page.locator("#er-level")).toContainText(/open postings at [\d,]+ employers · Level shown: /);
  const said = await page.locator("#er-stand .msg-body").innerText();
  expect(said).toContain("Here is where you stand for Product Manager.");
  expect(Object.values(EP.bandWords).some(w => said.includes(`reads as ${w}`)), said).toBe(true);
  // three lists, each its own mark (a tick, a half ring, a ring) beside its name; five at most
  for (const k of ["show", "close", "build"]) {
    const sec = page.locator(`.er-${k}`);
    await expect(sec.locator(".er-list-h")).toContainText(EP.lists[k]);
    await expect(sec.locator(`svg.er-mark.${k}[aria-hidden="true"]`)).toHaveCount(1);
    expect(await sec.locator(".er-skill").count()).toBeLessThanOrEqual(5);
  }
  expect(await mainText(page)).not.toMatch(/\d+ ?%/);   // no percentage on the page
  await expect(page.locator("#er-act a.btn.primary")).toHaveText(EP.project);
  await expect(page.locator("#er-act a.btn.primary")).toHaveAttribute("href", "#/map?role=product.pm");
  await expect(page.locator("#er-act a", { hasText: EP.meet })).toHaveAttribute("href", "#/network?role=product.pm");
  await expect(page.locator("#er-act a", { hasText: EP.jobs })).toHaveAttribute("href", /^#\/jobs\?.*role=product\.pm/);
  await expect(page.locator("#er-all")).toHaveJSProperty("open", false);
  await expect(page.locator("#er-all > summary")).toContainText(/Everything the postings ask for · \d+ skills in \d+ groups/);
  await expect(page.locator("#er-all > summary .er-all-p")).toContainText(/each with how often postings ask for it\./);
  // the ways onward of before, one tap away: Save, the game, the course check, the fit screen
  await expect(page.locator(".role-head button.heart-save")).toBeVisible();
  await expect(page.locator(".er-more a[href='#/play/know-the-role?role=product.pm']")).toBeVisible();
  await expect(page.locator(".er-more a[href='#/role/product.pm/course']")).toBeVisible();
  // the fit screen's link: not while the front door's gate holds it (no intake finished here; the next test has one)
  await expect(page.locator(".er-more a[href='#/role/product.pm/fit']")).toHaveCount(0);
  // the fold open: every skill with its list's mark and word
  await page.locator("#er-all > summary").click();
  await expect(page.locator("#er-all .er-state").first()).toBeVisible();
  expect(await page.locator("#er-all .er-group li").count()).toBe(await page.locator("#er-all .er-state").count());
  // Change level: the chips appear, a pick redraws at that level with its count, the focus stays on the chip and the
  // fold stays open once the fit arrives
  await page.locator("#er-level-btn").click();
  await expect(page.locator("#er-levels")).toBeVisible();
  await page.locator('#er-levels [data-er-level="entry"]').click();
  await expect(page.locator("#er-level")).toContainText(/Level shown: Entry · [\d,]+ postings at this level/);
  await rolePage(page);
  await expect.poll(() => page.evaluate(() => document.activeElement && document.activeElement.dataset.erLevel)).toBe("entry");
  await expect(page.locator("#er-all")).toHaveJSProperty("open", true);
  await noSideways(page);
  await axeBoth(page, "role, product résumé");
});

test("a skill in the right sidebar: how often in words, a posting's own words with its employer, the résumé, ways to build; no What it means", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/product.pm", resume: PRODUCT });
  await rolePage(page);
  const btn = page.locator('.er-show [data-er-skill="roadmap"]');
  await btn.click();
  const side = page.locator("#er-skill");
  await expect(side).toBeVisible();
  await expect(side.locator(".sidebar-title")).toHaveText("Roadmapping");
  await expect(side.locator(".sidebar-eyebrow")).toContainText(`${EP.lists.show} · Product Manager`);
  await expect(side.locator("svg.er-mark.show")).toHaveCount(1);
  await expect(side).toContainText(ES.often);
  await expect(side).toContainText(/(About \d+ in 10|Nearly all|Fewer than 1 in 10) Product Manager postings ask for it\./);
  await expect(side.locator("#er-quote h3")).toHaveText(ES.quote);
  await expect(side.locator("#er-quote figcaption")).not.toBeEmpty();
  await expect(side.locator("#er-res h3")).toHaveText(ES.resume);
  await expect(side.locator("#er-res")).toContainText(ES.status.evidenced);
  await expect(side.locator(".er-ways a", { hasText: ES.project })).toHaveAttribute("href", "#/map?role=product.pm");
  await expect(side.locator(".er-ways a", { hasText: ES.people })).toHaveAttribute("href", "#/network?role=product.pm");
  await expect(side.locator("#er-meaning")).toBeEmpty();   // SKILL_MEANING_ENABLED off: no line, no heading
  await expect(side.getByText(ES.meaning)).toHaveCount(0);
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  expect(await side.innerText()).not.toMatch(/\d+ ?%/);
  expect(page.consoleErrors.filter(e => /skill_sentences/.test(e.text + e.url))).toEqual([]);
  await noSideways(page);
  await axeBoth(page, "role, a skill open");
});

test("the keyboard alone: Tab to a skill, Enter opens it in the sidebar, Escape closes it and gives the focus back", async ({ visitor }, info) => {
  test.skip(info.project.name !== "desktop", "once, on the desktop");
  const page = await open(visitor, info, { hash: "#/role/product.pm", resume: PRODUCT });
  await rolePage(page);
  await page.locator("#er-level-btn").focus();
  let id = null;
  for (let i = 0; i < 40 && !id; i++) { await page.keyboard.press("Tab"); id = await page.evaluate(() => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.erSkill || null : null); }
  expect(id, "a skill's button takes the focus by Tab").not.toBeNull();
  await page.keyboard.press("Enter");
  await expect(page.locator("#er-skill")).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement.closest("#er-skill"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#er-skill")).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.activeElement.dataset.erSkill || null)).toBe(id);
  // the page draws again while the skill is open (a level picked elsewhere): Escape gives the focus to the same skill
  // in the new draw
  await page.locator(`[data-er-skill="${id}"]`).first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#er-skill")).toBeVisible();
  await page.evaluate(() => { window.dispatchEvent(new Event("resize")); });
  await page.locator("#er-level-btn").evaluate(b => b.click());   // a redraw (opens the level chips)
  await page.locator('#er-levels [data-er-level="all"]').evaluate(b => b.click());
  await rolePage(page);
  await page.locator("#er-skill .sidebar-title").focus();
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.activeElement.dataset.erSkill || document.activeElement.id || null)).toBe(id);
});

test("an MBA résumé on Management Consultant: the three lists from the business set's fit, five at most, a skill opens", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/management_consultant", resume: MBA });
  await rolePage(page);
  await expect(page.locator("#er-stand .msg-title")).toHaveText("Here is where you stand for Management Consultant.");
  for (const k of ["show", "close", "build"]) expect(await page.locator(`.er-${k} .er-skill`).count()).toBeLessThanOrEqual(5);
  await page.locator(".er-build .er-skill").first().click();
  await expect(page.locator("#er-skill")).toBeVisible();
  await expect(page.locator("#er-skill #er-res")).toContainText(ES.resume);
  await noSideways(page);
  await axeBoth(page, "role, MBA résumé, a skill open");
});

test("a tech résumé on Software Engineer with ROLE_SKILLS_PANEL_ENABLED off (as shipped): no sentence and no lists, the actions, everything open", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/tech.software_engineer", resume: TECH });
  await rolePage(page, false);
  await expect(page.locator("#main h1")).toHaveText("Software Engineer");
  await expect(page.locator("#er-stand")).toHaveCount(0);
  await expect(page.locator("#er-lists")).toHaveCount(0);
  await expect(page.locator("#er-all")).toHaveJSProperty("open", true);
  await page.locator("#er-all .er-skill").first().click();
  await expect(page.locator("#er-skill")).toBeVisible();
  await expect(page.locator("#er-skill #er-res")).toBeEmpty();   // no résumé part while the lists wait
  await expect(page.locator("#er-act > p")).toHaveText(EP.buildLeadRole);   // no class line from gaps: no fit is read
  await noSideways(page);
  await axeBoth(page, "role, tech, gated");
});

test("a tech résumé on Software Engineer with ROLE_SKILLS_PANEL_ENABLED on: the sentence and the three lists", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/tech.software_engineer", resume: TECH, flags: { ROLE_SKILLS_PANEL_ENABLED: true } });
  await rolePage(page);
  await expect(page.locator("#er-stand .msg-title")).toHaveText("Here is where you stand for Software Engineer.");
  await expect(page.locator(".er-build .er-list-h")).toContainText(EP.lists.build);
  await noSideways(page);
});

test("no résumé on Product Manager: one list of what the postings ask for most, one line that asks for the résumé", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/product.pm" });
  await expect(page.locator("#er-act")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#er-stand")).toHaveCount(0);
  await expect(page.locator(".er-most .er-list-h")).toHaveText(EP.most);
  const n = await page.locator(".er-most .er-skill").count();
  expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(5);
  await expect(page.locator(".er-ask-resume p").first()).toHaveText(EP.askResume);
  await expect(page.locator(".er-ask-resume #drop")).toBeVisible();
  await page.locator(".er-most .er-skill").first().click();
  await expect(page.locator("#er-skill #er-res")).toContainText(ES.noResume);
  await noSideways(page);
  await axeBoth(page, "role, no résumé, a skill open");
});

// ---------- the guide, and the flag off ----------
test("the guide's tips on the new role page (front door off, so a tip opens by itself): where you stand, the lists, the actions", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/product.pm", resume: PRODUCT, shipped: false, flags: { EXPLORE_ROLES_ENABLED: true, GUIDE_ENABLED: true } });
  await rolePage(page);
  const card = page.locator(".guide-card");
  for (const id of ["stand", "lists", "act"]) {
    await expect(page.locator("#guide-t")).toHaveText(Copy.guide.steps.role[id].title, { timeout: 15_000 });
    await card.locator('[data-g="next"]').click();
  }
  await expect(card).toHaveCount(0);
});

test("the fit screen's link once the intake is done (the gate open); never on a tech role whose lists wait", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/role/product.pm", resume: PRODUCT, storage: { "open.tree": HELD_TREE } });
  await rolePage(page);
  await expect(page.locator(".er-more a[href='#/role/product.pm/fit']")).toBeVisible();
  await page.goto("/#/role/tech.software_engineer");
  await rolePage(page, false);
  await expect(page.locator(".er-more a[href$='/fit']")).toHaveCount(0);
  await expect(page.locator(".er-more a[href$='/course']")).toBeVisible();
});

test("the flag off: Explore roles and the role page as before", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/explore", flags: { EXPLORE_ROLES_ENABLED: false } });
  await expect(page.locator(".fcards .fcard").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#er-ask")).toHaveCount(0);
  await page.goto("/#/role/product.pm");
  await expect(page.locator(".filters .seg")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("details.areabox").first()).toBeVisible();
  await expect(page.locator("#er-act")).toHaveCount(0);
});
