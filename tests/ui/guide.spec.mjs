// The guide (web/guide.js, the usability pass of 2026-11-06): each screen's tips on a first visit, in the state the step
// table names (fresh, campus, general; with and without a résumé), as a phone and as a desktop. The flag is forced on
// in the page (an init script sets CONFIG.GUIDE_ENABLED as config.js assigns CONFIG), never in web/config.js. Every
// context stubs the Supabase REST POSTs (fixtures.mjs); the cta rows are caught here and never leave the machine, and
// POST /api/infer answers 503. No Tally form is submitted.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { test, expect, gotoHash, axe, GENERAL_EMAIL, CAMPUS_EMAIL, FRONT_ON, pageCopy } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const Copy = pageCopy();   // the strings as the page shows them (the front door's spelling with FRONT_ON)
const GuideTable = require("../../web/guide.js")({});
const G = Copy.guide;
const TEXT = fs.readFileSync(path.join(ROOT, "evals", "resumes", "grad_student_new.txt"), "utf8");
const RESUME = JSON.stringify({ text: TEXT, name: "grad_student_new.txt", words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const ROLE = "product.pm";

// the flag on, in the page only: config.js assigns window.CONFIG, and the setter adds the flag to what it assigns. The
// feedback prompt that asks on its own is on in both (FEEDBACK_PROMPT_ENABLED, off in the file since 2026-12-06): the
// guide's rule that the prompt waits for a run is checked against a prompt that can ask.
const FLAG_ON = extra => {
  let v;
  Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: x => { v = x; if (x) { x.GUIDE_ENABLED = true; x.FEEDBACK_PROMPT_ENABLED = true; Object.assign(x, extra || {}); } } });
};
// the flag off, whatever web/config.js ships (it ships on since 2026-11-07)
const FLAG_OFF = () => {
  let v;
  Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: x => { v = x; if (x) { x.GUIDE_ENABLED = false; x.FEEDBACK_PROMPT_ENABLED = true; } } });
};
// a page in one state: email (null: fresh, the door), a résumé or not, the guide's seen-state, more storage
async function visit(visitor, { email = GENERAL_EMAIL, resume = false, hash = "#/home", seen = null, storage = {}, flag = true, flags = {} } = {}) {
  const kv = { ...(email ? { "door.email": email, "door.where": "", "door.seen": "1" } : {}), ...(resume ? { resume: RESUME } : {}), ...(seen ? { "guide.seen": JSON.stringify(seen) } : {}), ...storage };
  const page = await visitor.open({ storage: kv, intake: !!email });   // fresh: no finished intake either
  const ctx = page.context();
  await ctx.addInitScript(flag ? FLAG_ON : FLAG_OFF, flags);   // flags: more CONFIG flags for the page (MEET_REDESIGN_ENABLED)
  await ctx.route("**/api/infer", r => r.request().method() === "POST" ? r.fulfill({ status: 503, body: "{}" }) : r.continue());
  page.rows = [];
  await ctx.route(/\.supabase\.co\/rest\/v1\/events/, r => { if (r.request().method() === "POST") { try { const b = r.request().postDataJSON(); for (const x of [].concat(b)) page.rows.push(x); } catch { } } return r.fulfill({ status: 201, body: "" }); });
  await page.goto("/" + hash);
  return page;
}
const ctaRows = page => page.rows.filter(r => /^cta_/.test(r.name) && /^guide_/.test(r.cta || "")).map(r => `${r.name} ${r.cta} ${r.screen}`);
const card = page => page.locator(".guide-card");
const isPhone = info => info.project.name === "phone";
// with the front door home has no tips (guideShown, web/app.js) and About you is the goal, not the questions
const NO_HOME_TIPS = "the front door's home shows no tips: the projects, not the verbs or About you's questions (front_home.spec.mjs)";
const NO_YOU_TIPS = "the front door's About you is the goal with Change and Forget, not the questions or the summary (front_home.spec.mjs)";
// with the front door no tip opens by itself, on any screen (owner, 2026-12-04), and "Show me around" is the side
// menu's item under More: front_menu.spec.mjs opens the tips from it and checks that none opens alone. Here only the
// tests that see no tip run with the flags on.
const NO_AUTO = "with the front door no tip opens by itself; Show me around is in the side menu (front_menu.spec.mjs)";
const FRONT_KEEPS = new Set(["door (fresh): no tip, no guide row, no seen-state (the door's own copy is the guide there)", "the flag off: no tip, no relaunch link", "the door shows no relaunch link"]);
test.beforeEach(({}, info) => { test.skip(FRONT_ON && !FRONT_KEEPS.has(info.title), NO_AUTO); });

// the steps the table gives this state, kept when a target is in the page: in the DOM, a box larger than zero, inside
// the page's width (read here in the test, not from the guide)
async function expectedSteps(page, screen, ctxState) {
  const rows = GuideTable.STEPS.filter(r => r.screen === screen && (!r.when || r.when(ctxState)));
  const out = [];
  for (const r of rows) {
    const sel = await page.evaluate(sels => {
      for (const s of sels) { const e = document.querySelector(s); if (!e) continue; const q = e.getBoundingClientRect(); if (q.width > 0 && q.height > 0 && q.left >= -1 && q.right <= document.documentElement.clientWidth + 1) return s; }
      return null;
    }, r.target);
    if (sel) out.push({ id: r.id, sel });
  }
  return out;
}
// one tip on screen: the count, the copy, the target in the viewport after the scroll, focus in the card, the dim or
// the sheet; returns the target's selector
async function checkTip(page, info, screen, i, n, step) {
  await expect(page.locator("#guide-n")).toHaveText(Copy.fill(G.count, { i, n }));
  await expect(page.locator("#guide-t")).toHaveText(G.steps[screen][step.id].title);
  await expect(page.locator("#guide-b")).toHaveText(G.steps[screen][step.id].body);
  await expect(page.locator('.guide-card [data-g="back"]')).toBeVisible({ visible: i > 1 });
  await expect(page.locator('.guide-card [data-g="next"]')).toHaveText(i === n ? G.done : G.next);
  await expect.poll(() => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }, step.sel), { message: `${screen}.${step.id}: ${step.sel} in the viewport` }).toBe(true);
  expect(await page.evaluate(() => { const c = document.querySelector(".guide-card"); return !!c && c.contains(document.activeElement); }), "focus is in the card").toBe(true);
  if (isPhone(info)) {
    await expect(card(page)).toHaveClass(/guide-sheet/);
    await expect(page.locator(".guide-hole")).toHaveCount(0);
    await expect(page.locator(step.sel).first()).toHaveClass(/guide-ring/);
    await expect.poll(() => page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().top < document.querySelector(".guide-card").getBoundingClientRect().top, step.sel), { message: `${step.sel} starts above the sheet` }).toBe(true);
    // the sheet never hides the target when the target fits above it (the audit of 2026-12-02, finding 18)
    await expect.poll(() => page.evaluate(sel => { const t = document.querySelector(sel).getBoundingClientRect(), top = document.querySelector(".guide-card").getBoundingClientRect().top; return t.height > top - 16 || t.bottom <= top; }, step.sel), { message: `${step.sel} whole above the sheet when it fits` }).toBe(true);
  } else {
    await expect(page.locator(".guide-hole")).toHaveCount(1);
    await expect.poll(() => page.evaluate(sel => { const t = document.querySelector(sel).getBoundingClientRect(), h = document.querySelector(".guide-hole").getBoundingClientRect(); return Math.abs(t.left - 4 - h.left) < 2 && Math.abs(t.top - 4 - h.top) < 2 && Math.abs(t.width + 8 - h.width) < 2; }, step.sel), { message: `the hole sits on ${step.sel}` }).toBe(true);
    const inView = await page.evaluate(() => { const r = document.querySelector(".guide-card").getBoundingClientRect(); return r.left >= 15 && r.top >= 15 && r.right <= innerWidth - 15 && r.bottom <= innerHeight - 15; });
    expect(inView, "the card stays inside the window").toBe(true);
  }
}
// a whole run: every tip, Next then Done; the cta rows for it
async function walk(page, info, screen, ctxState, { min = 1, absent = [] } = {}) {
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  const steps = await expectedSteps(page, screen, ctxState);
  expect(steps.length, `${screen}: steps present`).toBeGreaterThanOrEqual(min);
  for (const id of absent) expect(steps.map(s => s.id), `${screen}.${id} has no target in this state`).not.toContain(id);
  for (let i = 1; i <= steps.length; i++) {
    await checkTip(page, info, screen, i, steps.length, steps[i - 1]);
    await page.locator('.guide-card [data-g="next"]').click();
  }
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator(".guide-hole")).toHaveCount(0);
  const want = [`cta_shown guide_${screen} ${screen}`, ...(steps.length > 1 ? [`cta_click guide_${screen} ${screen}`] : []), `cta_done guide_${screen} ${screen}`];
  await expect.poll(() => ctaRows(page)).toEqual(want);
  // the run marks the screen seen at the table's version (jobs ships at 2 since the quick filters)
  const version = await page.evaluate(s => Guide.SCREENS[s].version, screen);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("guide.seen")))[screen]).toBe(version);
  return steps;
}
const C = (resume, extra = {}) => ({ resume, config: { FEEDBACK_ENABLED: true, GUIDE_ENABLED: true }, ...extra });

// ---------- every screen of the table, in the states it names ----------
test("door (fresh): no tip, no guide row, no seen-state (the door's own copy is the guide there)", async ({ visitor }) => {
  const page = await visit(visitor, { email: null, hash: "#/" });
  await page.locator("#main section.door").waitFor();
  await page.waitForTimeout(1500);
  await expect(page.locator(".guide-card, .guide-sheet, .guide-hole, .guide-ring")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("guide.seen"))).toBeNull();
  expect(ctaRows(page)).toEqual([]);
});

for (const [label, email] of [["general", GENERAL_EMAIL], ["campus", CAMPUS_EMAIL]]) {
  test(`home (${label}): the verbs, About you's questions, then the relaunch link (the footer's, 2026-12-02)`, async ({ visitor }, info) => {
    test.skip(FRONT_ON, NO_HOME_TIPS);
    const page = await visit(visitor, { email });
    const steps = await walk(page, info, "home", C(false), { min: 3 });
    expect(steps.map(s => s.id)).toEqual(["verbs", "you", "relaunch"]);
    expect(steps[2].sel).toBe("#foot-guide");
  });
}

// the audit of 2026-12-02, finding 18: on a phone (390 px) the first tip covered the first view and the scroll hid the
// heading. Now the page scrolls only as far as shows the target whole above the sheet: none for a target in view.
test("a phone's first tip keeps the first view: the target whole above the sheet, the heading in view", async ({ visitor }, info) => {
  test.skip(!isPhone(info), "the sheet is a phone's");
  for (const [hash, h] of [...(FRONT_ON ? [] : [["#/home", "#main h1"]]), ["#/jobs", "#main h1"]]) {   // the front door's home has no tip
    const page = await visit(visitor, { hash });
    await expect(card(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".guide-ring")).toHaveCount(1);
    const m = await page.evaluate(h => { const t = document.querySelector(".guide-ring").getBoundingClientRect(), c = document.querySelector(".guide-card").getBoundingClientRect(), hd = document.querySelector(h).getBoundingClientRect(); return { innerWidth, t: [t.top, t.bottom], sheet: c.top, head: [hd.top, hd.bottom] }; }, h);
    expect(m.innerWidth).toBe(390);
    expect(m.t[0], `${hash}: the target's top in view`).toBeGreaterThanOrEqual(0);
    expect(m.t[1], `${hash}: the target ends above the sheet ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.sheet);
    expect(m.head[0], `${hash}: the heading in view ${JSON.stringify(m)}`).toBeGreaterThanOrEqual(0);
    await page.close();
  }
});

test("home (general, every question answered): no About you tip on the summary box", async ({ visitor }, info) => {
  test.skip(FRONT_ON, NO_HOME_TIPS);
  const page = await visit(visitor, { storage: { you: JSON.stringify({ where: "business", stage: "looking", fields: ["marketing"] }) } });
  const steps = await walk(page, info, "home", C(false), { min: 2, absent: ["you"] });
  expect(steps.map(s => s.id)).toEqual(["verbs", "relaunch"]);
});
test("classes (campus, no role): the role box, the résumé, the subjects; no band without a role", async ({ visitor }, info) => {
  const page = await visit(visitor, { email: CAMPUS_EMAIL, hash: "#/classes" });
  const steps = await walk(page, info, "classes", C(false), { min: 3, absent: ["band", "gaps"] });
  expect(steps.map(s => s.id)).toEqual(["role", "resume", "subjects"]);
  await expect(page.locator("#cls-add ul.pick-list")).toBeHidden();   // the run hands focus back to the role box; the list stays shut
});
test("classes (campus, a role, no résumé): role, band, résumé, subjects", async ({ visitor }, info) => {
  const page = await visit(visitor, { email: CAMPUS_EMAIL, hash: `#/classes?role=${ROLE}` });
  const steps = await walk(page, info, "classes", C(false), { min: 4 });
  expect(steps.map(s => s.id)).toEqual(["role", "band", "resume", "subjects"]);
});
test("classes (campus, a role and a résumé): role, band, gaps, subjects", async ({ visitor }, info) => {
  const page = await visit(visitor, { email: CAMPUS_EMAIL, resume: true, hash: `#/classes?role=${ROLE}` });
  const steps = await walk(page, info, "classes", C(true), { min: 4, absent: ["resume"] });
  expect(steps.map(s => s.id)).toEqual(["role", "band", "gaps", "subjects"]);
});

for (const resume of [false, true]) {
  const tag = resume ? "a résumé" : "no résumé";
  test(`jobs (general, ${tag}): search, quick filters, fields, ${resume ? "cardFit" : "card"}`, async ({ visitor }, info) => {
    const page = await visit(visitor, { resume, hash: "#/jobs" });
    const steps = await walk(page, info, "jobs", C(resume), { min: 4 });
    expect(steps.map(s => s.id)).toEqual(["search", "quick", "fields", resume ? "cardFit" : "card"]);
  });
  test(`skills (general, ${tag}): fields, search, ${resume ? "resumeFit" : "resume"}`, async ({ visitor }, info) => {
    const page = await visit(visitor, { resume, hash: "#/skills" });
    const steps = await walk(page, info, "skills", C(resume), { min: 3 });
    expect(steps.map(s => s.id)).toEqual(["fields", "search", resume ? "resumeFit" : "resume"]);
  });
  test(`role (general, ${tag}): level, areas, ${resume ? "railFit" : "rail"} (the rail tab on a phone)`, async ({ visitor }, info) => {
    const page = await visit(visitor, { resume, hash: `#/role/${ROLE}` });
    const steps = await walk(page, info, "role", C(resume), { min: 3 });
    expect(steps.map(s => s.id)).toEqual(["level", "areas", resume ? "railFit" : "rail"]);
    expect(steps[2].sel).toBe(isPhone(info) ? ".rail-tab" : resume ? "#aside.rail .lead-rail" : "#rail-drop");
  });
}

test("fit (general, a résumé): level, counts, links, posting, once the columns draw", async ({ visitor }, info) => {
  const page = await visit(visitor, { resume: true, hash: `#/role/${ROLE}/fit` });
  const steps = await walk(page, info, "fit", C(true), { min: 3 });
  expect(steps.map(s => s.id).filter(id => id !== "links")).toEqual(["level", "counts", "posting"]);
});
// 2026-12-08: the web font landed a second after the first tip, the level control narrowed (and on the fit screen moved)
// and the hole stayed where the fallback font had put it. No node is added, nothing scrolls and the window keeps its
// size: the hole follows the target's box and the boxes around it.
test("the hole follows a layout change that adds no node: the target's own box, then a box above it", async ({ visitor }, info) => {
  test.skip(isPhone(info), "a phone has the sheet and a ring, no hole");
  const page = await visit(visitor, { hash: `#/role/${ROLE}/course` });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  const sel = ".seg.course-level";
  const sits = () => page.evaluate(sel => { const t = document.querySelector(sel).getBoundingClientRect(), h = document.querySelector(".guide-hole").getBoundingClientRect(); return Math.abs(t.left - 4 - h.left) < 2 && Math.abs(t.top - 4 - h.top) < 2 && Math.abs(t.width + 8 - h.width) < 2; }, sel);
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(sits, { message: "the hole sits on the level at first" }).toBe(true);
  await page.evaluate(sel => { document.querySelector(sel).style.paddingRight = "40px"; }, sel);   // the target's own box
  await expect.poll(sits, { message: "the hole follows the target's new width" }).toBe(true);
  await page.evaluate(() => { document.querySelector("#main h1").style.marginBottom = "60px"; });   // the target moves, its size kept
  await expect.poll(sits, { message: "the hole follows the target down" }).toBe(true);
});
test("fit (general, no résumé): the columns never draw, so no tip shows and the screen stays unseen", async ({ visitor }) => {
  const page = await visit(visitor, { hash: `#/role/${ROLE}/fit` });
  await page.locator("#main .page h1, #main h1").first().waitFor();
  await page.waitForTimeout(4000);
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("guide.seen"))).toBeNull();
});

test("explore (general, the cards): views, cards; no Find a skill", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: "#/explore" });
  const steps = await walk(page, info, "explore", C(false), { min: 2, absent: ["find"] });
  expect(steps.map(s => s.id)).toEqual(["views", "cards"]);
});
test("explore (general, the skill map): views, Find a skill; no cards", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: "#/explore?view=map" });
  const steps = await walk(page, info, "explore", C(false), { min: 2, absent: ["cards"] });
  expect(steps.map(s => s.id).sort()).toEqual(["find", "views"]);
});
test("field (general, a business field): roles, chart, heart", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: "#/field/marketing" });
  const steps = await walk(page, info, "field", C(false), { min: 3 });
  expect(steps.map(s => s.id)).toEqual(["roles", "chart", "heart"]);
});
test("network (general, past the questions gate with a role): role, types, prep, copy, once the prep card draws", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: `#/network?role=${ROLE}` });
  const steps = await walk(page, info, "network", C(false), { min: 4 });
  expect(steps.map(s => s.id)).toEqual(["role", "types", "prep", "copy"]);
});
test("network (general, at the questions gate): the prep card never draws, so no tip shows and the screen stays unseen", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/network" });
  await page.locator("#nw-you").waitFor();
  await page.waitForTimeout(4000);
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("guide.seen"))).toBeNull();
});
test("you (general, the questions): the answers and the bar; no summary steps", async ({ visitor }, info) => {
  test.skip(FRONT_ON, NO_YOU_TIPS);
  const page = await visit(visitor, { hash: "#/you" });
  const steps = await walk(page, info, "you", C(false), { min: 2, absent: ["answers", "resume"] });
  expect(steps.map(s => s.id)).toEqual(["opts", "steps"]);
});
test("you (general, a résumé: the summary): the answers and the résumé link; no wizard steps", async ({ visitor }, info) => {
  test.skip(FRONT_ON, NO_YOU_TIPS);
  const page = await visit(visitor, { resume: true, hash: "#/you" });
  const steps = await walk(page, info, "you", C(true), { min: 2, absent: ["opts", "steps"] });
  expect(steps.map(s => s.id)).toEqual(["answers", "resume"]);
});
test("course (general, no course read): the level, the description box; no result yet", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: `#/role/${ROLE}/course` });
  const steps = await walk(page, info, "course", C(false), { min: 2, absent: ["result"] });
  expect(steps.map(s => s.id)).toEqual(["level", "read"]);
});
test("play (general, a live game): the rounds (once one starts), the board, the rules and Quit, once the board draws; the game stays open", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: `#/play/know-the-role?role=${ROLE}` });
  const steps = await walk(page, info, "play", C(false), { min: 2 });
  expect(steps.map(s => s.id).filter(id => id !== "round")).toEqual(["body", "tools"]);   // the dots draw once a round starts
  expect(await page.evaluate(() => location.hash)).toMatch(/^#\/play\/know-the-role/);
});
test("play: Esc skips the tips and does not quit the game", async ({ visitor }) => {
  const page = await visit(visitor, { hash: `#/play/know-the-role?role=${ROLE}` });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => location.hash)).toMatch(/^#\/play\/know-the-role/);
});
test("professor (campus, no role): the classes and what the profile holds; no gaps without a role", async ({ visitor }, info) => {
  // a professor with a profile: the first one a class's detail panel links to (Find classes already seen)
  const page = await visit(visitor, { email: CAMPUS_EMAIL, hash: "#/classes", seen: { classes: 2 } });   // classes ships at 2
  await page.locator("#main #cls-list").waitFor();
  await page.locator(".cls-card", { has: page.locator("a[data-prof]") }).first().locator("[data-open]").click();
  const href = await page.locator("#aside a[href^='#/professor/']").first().getAttribute("href");
  await page.evaluate(h => { location.hash = h; }, href);
  const steps = await walk(page, info, "professor", C(false), { min: 1, absent: ["gaps"] });
  expect(steps.map(s => s.id)).toContain("classes");
});
for (const [kind, id] of [["networking", "employers"], ["roundtable", "roundtable"], ["hackathon", "build"]]) {
  test(`event (general, ${kind}): the kinds, then the ${id} block only`, async ({ visitor }, info) => {
    const page = await visit(visitor, { hash: `#/field/marketing/event?${kind}` });
    const steps = await walk(page, info, "event", C(false), { min: 2 });
    expect(steps.map(s => s.id)).toEqual(["kinds", id]);
  });
}
for (const [label, email] of [["general", GENERAL_EMAIL], ["campus", CAMPUS_EMAIL]]) {
  test(`about (${label}): the counts, the employers, then Feedback (the footer's, 2026-12-02)`, async ({ visitor }, info) => {
    const page = await visit(visitor, { email, hash: "#/about" });
    const steps = await walk(page, info, "about", C(false), { min: 3 });
    expect(steps.map(s => s.id)).toEqual(["facts", "employers", "feedback"]);
    expect(steps[2].sel).toBe("#foot-feedback");
  });
}

// ---------- the controls ----------
test("Back goes to the previous tip and hides on the first", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.locator('.guide-card [data-g="next"]').click();
  await expect(page.locator("#guide-n")).toHaveText(Copy.fill(G.count, { i: 2, n: 4 }));   // Find jobs has four tips
  await page.locator('.guide-card [data-g="back"]').click();
  await expect(page.locator("#guide-n")).toHaveText(Copy.fill(G.count, { i: 1, n: 4 }));
  await expect(page.locator('.guide-card [data-g="back"]')).toBeHidden();
  void info;
});

test("Esc skips: the card goes, guide_skip done with the screen, focus back in the page, and a second visit shows nothing", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  expect(await card(page).evaluate(c => c.tagName + (c.open ? " open" : "") + (c.matches(":modal") ? " modal" : ""))).toBe("DIALOG open");
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => ctaRows(page)).toEqual(["cta_shown guide_jobs jobs", "cta_done guide_skip jobs"]);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.matches("#main h1"))).toBe(true);
  await gotoHash(page, "#/about");
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.locator('.guide-card [data-g="skip"]').click();
  await gotoHash(page, "#/jobs");
  await page.locator("#jsearch").waitFor();
  await page.waitForTimeout(3500);
  await expect(card(page)).toHaveCount(0);
  expect(ctaRows(page).filter(r => r.includes("guide_jobs")).length, "no second shown").toBe(1);
});

test("× and a click outside the card skip too; a click on the target ends the run and goes through", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.locator('.guide-card [data-g="close"]').click();
  await expect(card(page)).toHaveCount(0);
  await page.locator("footer.foot #foot-guide").click();
  await expect(card(page)).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(card(page)).toHaveCount(0);
  await page.locator("footer.foot #foot-guide").click();
  await expect(card(page)).toBeVisible();
  await page.locator('#jsearch input[name="q"]').click();
  await expect(card(page)).toHaveCount(0);
  await page.keyboard.type("analyst");
  await expect(page.locator('#jsearch input[name="q"]')).toHaveValue(/analyst/);
  await expect.poll(() => ctaRows(page)).toEqual([
    "cta_shown guide_jobs jobs", "cta_done guide_skip jobs",
    "cta_click guide_relaunch jobs", "cta_shown guide_jobs jobs", "cta_done guide_skip jobs",
    "cta_click guide_relaunch jobs", "cta_shown guide_jobs jobs", "cta_click guide_jobs jobs",
  ]);
});

test("Tab and Shift+Tab stay among the card's buttons", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.locator('.guide-card [data-g="next"]').click();   // Back shows on the second tip
  const inCard = () => page.evaluate(() => { const c = document.querySelector(".guide-card"); return c.contains(document.activeElement) && document.activeElement !== c ? document.activeElement.dataset.g : null; });
  const seen = [];
  for (let k = 0; k < 6; k++) { await page.keyboard.press("Tab"); seen.push(await inCard()); }
  expect(seen.every(Boolean), `Tab: ${seen}`).toBe(true);
  expect(new Set(seen)).toEqual(new Set(["close", "skip", "back", "next"]));
  for (let k = 0; k < 5; k++) { await page.keyboard.press("Shift+Tab"); expect(await inCard()).toBeTruthy(); }
  // a native <dialog> shown non-modal (it carried role="dialog" aria-modal="false" by hand until 2026-11-28)
  expect(await page.locator(".guide-card").evaluate(c => ({ tag: c.tagName, open: c.open, modal: c.matches(":modal") }))).toEqual({ tag: "DIALOG", open: true, modal: false });
  expect(await page.locator(".guide-card").getAttribute("aria-labelledby")).toBe("guide-t");
  expect(await page.evaluate(() => [...document.querySelectorAll("[inert]")].length), "the page is never inert").toBe(0);
});

for (const closed of [false, true]) test(`a class's panel opened ${closed ? "and closed " : ""}before the first tip: no tip on this visit, the focus stays ${closed ? "on the class's title" : "on its heading"}, and the next visit shows the tip`, async ({ visitor }) => {
  const page = await visit(visitor, { email: CAMPUS_EMAIL, seen: { home: 99, jobs: 99 } });
  await page.locator("#main h1").first().waitFor();
  // the title pressed in the frame the list is drawn, well before the screen has been still for a tip
  await page.evaluate(() => new Promise(done => {
    const look = () => { const b = document.querySelector("#main #cls-list .cls-card [data-open]"); if (b) { b.click(); done(); } else requestAnimationFrame(look); };
    location.hash = "#/classes"; look();
  }));
  await expect(page.locator("#aside #cls-detail-h")).toBeFocused();
  if (closed) await page.keyboard.press("Escape");
  const held = closed ? page.locator("#main .cls-card [data-open]").first() : page.locator("#aside #cls-detail-h");
  await expect(held).toBeFocused();
  await page.waitForTimeout(3500);   // past the longest wait for a still screen (3 s)
  await expect(card(page)).toHaveCount(0);
  await expect(held).toBeFocused();
  await page.evaluate(() => { location.hash = "#/jobs"; });
  await page.locator("#jlist .jcard").first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => { location.hash = "#/classes"; });
  await expect(page.locator("#guide-t")).toHaveText(G.steps.classes.role.title, { timeout: 15_000 });
});

test("a version bump re-shows a seen screen once", async ({ visitor }, info) => {
  const S = FRONT_ON ? "about" : "home";   // the screen bumped: the front door's home has no tips, About has
  const page = await visit(visitor, { hash: "#/jobs", seen: { [S]: 1, jobs: 2 } });   // jobs ships at 2 since the quick filters
  await page.locator("#jsearch").waitFor();
  await page.waitForTimeout(3500);
  await expect(card(page)).toHaveCount(0);
  // the table's version raised in the page (a lower stored version is 0, which reads as unseen)
  await page.evaluate(s => { Guide.SCREENS[s].version = 2; }, S);
  await gotoHash(page, `#/${S}`);
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.locator('.guide-card [data-g="skip"]').click();
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("guide.seen")))).toEqual({ [S]: 2, jobs: 2 });
  await gotoHash(page, "#/jobs");
  await page.locator("#jsearch").waitFor();
  await gotoHash(page, `#/${S}`);
  await page.waitForTimeout(3500);
  await expect(card(page)).toHaveCount(0);
  expect(ctaRows(page)).toEqual([`cta_shown guide_${S} ${S}`, `cta_done guide_skip ${S}`]);
  void info;
});

test("the relaunch link: in the footer beside Feedback, out of the top bar; it replays the screen's tips and sends guide_relaunch", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: "#/skills", seen: { home: 1, skills: 1 } });
  await page.locator("#lf-q").waitFor();
  await page.waitForTimeout(1500);
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator("#verbs [data-guide], #verbs [data-feedback]")).toHaveCount(0);
  const foot = page.locator("#foot-guide");
  await expect(foot).toHaveText(G.relaunch);
  await expect(page.locator("#foot-feedback + #foot-guide")).toHaveCount(1);
  await expect(foot).toBeVisible();
  await foot.click();
  void info;
  await expect(card(page)).toBeVisible();
  await expect(page.locator("#guide-n")).toHaveText(Copy.fill(G.count, { i: 1, n: 3 }));
  await expect.poll(() => ctaRows(page)).toEqual(["cta_click guide_relaunch skills", "cta_shown guide_skills skills"]);
});

test("the relaunch link with no tip in the page: one card says so, Close shuts it, nothing is sent", async ({ visitor }) => {
  const page = await visit(visitor, { hash: `#/role/${ROLE}/fit` });
  await page.locator("#main h1").first().waitFor();
  await page.locator("#foot-guide").click();
  await expect(page.locator(".guide-none")).toContainText(G.none);
  await page.locator(".guide-none button").click();
  await expect(page.locator(".guide-none")).toHaveCount(0);
  expect(ctaRows(page)).toEqual([]);
});

test("the flag off: no tip, no relaunch link", async ({ visitor }) => {
  const page = await visit(visitor, { flag: false, hash: "#/jobs" });
  await page.locator("#jsearch").waitFor();
  await page.waitForTimeout(3500);
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator("[data-guide]")).toHaveCount(0);
  await expect(page.locator("#foot-guide")).toBeHidden();
  expect(ctaRows(page)).toEqual([]);
});

test("the door shows no relaunch link", async ({ visitor }) => {
  const page = await visit(visitor, { email: null, hash: "#/" });
  await page.locator("#main section.door").waitFor();
  await expect(page.locator("[data-guide]")).toHaveCount(0);
  await expect(page.locator("#foot-guide")).toBeHidden();
});

test("a route change mid-run removes the overlay at once and sends nothing more", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => { location.hash = "#/about"; });
  await expect(page.locator(".guide-card, .guide-hole")).toHaveCount(0, { timeout: 500 });
  expect(ctaRows(page)).toEqual(["cta_shown guide_jobs jobs"]);
});

test("the feedback prompt does not open while a run is due or open; it does on a screen already seen", async ({ visitor }) => {
  const storage = { "journey.actions": "50" };   // past the prompt's twelve actions
  const page = await visit(visitor, { hash: "#/jobs", storage });
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1000);
  await expect(page.locator("#fb-box")).toHaveCount(0);
  const control = await visit(visitor, { hash: "#/jobs", storage, seen: { home: 1, jobs: 2 } });
  await expect(control.locator("#fb-box")).toBeVisible({ timeout: 10_000 });
  await expect(card(control)).toHaveCount(0);
});

// ---------- accessibility ----------
for (const [screen, hash, resume] of [["home", "#/home", false], ["jobs", "#/jobs", false], ["role", `#/role/${ROLE}`, true]]) {
  test(`axe (WCAG 2.1 A and AA): the guide open on ${screen} adds no violation`, async ({ visitor }) => {
    test.skip(FRONT_ON && screen === "home", NO_HOME_TIPS);
    const page = await visit(visitor, { hash, resume });
    await expect(card(page)).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(600);
    const key = v => v.nodes.map(n => `${v.id} ${n.target.join(" ")}`);
    const open = (await axe(page, `${screen} with the guide`)).flatMap(key);
    await page.locator('.guide-card [data-g="skip"]').click();
    await expect(card(page)).toHaveCount(0);
    const closed = new Set((await axe(page, `${screen} without`)).flatMap(key));
    expect(open.filter(k => !closed.has(k)), "violations the guide adds").toEqual([]);
    expect(open.filter(k => /guide/.test(k)), "none on the guide's own nodes").toEqual([]);
  });
}

// ---------- the card's size and place (2026-12-02, @webkit: the desktop-webkit project runs these too) ----------
// Seen in Safari 26 at about 1190 px on Networking: the card as tall as the window, its rows spread down it, put
// beside the Role box at the window's top over the top bar. The card's height is its content's; it never covers its
// target or the top bar and stays in the window. SAFARI26 stands in for Safari 26's own height for a dialog (it
// resolved to the window's; neither Playwright engine does it): a rule on `dialog` alone, which the card's own rules
// must override.
const SAFARI26 = "dialog { height: calc(100vh - 16px); }";
async function measure(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".guide-card"), cr = c.getBoundingClientRect(), cs = getComputedStyle(c);
    // the content: each row's own text and buttons, stacked with the grid's gap and the rows' margins (a stretched
    // row is taller than what it holds, so the rows' own boxes are not read)
    const own = row => {
      let top = Infinity, bottom = -Infinity;
      for (const el of [row, ...row.querySelectorAll("*")]) {
        if (el.closest("[hidden]") || el.children.length) continue;
        let r = el.getBoundingClientRect();
        if (el.tagName !== "BUTTON" && el.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(el); r = g.getBoundingClientRect(); }
        if (r.height) { top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); }
      }
      return bottom > top ? bottom - top : 0;
    };
    const rows = [...c.children].filter(r => getComputedStyle(r).display !== "none"), px = (el, k) => parseFloat(getComputedStyle(el)[k]) || 0;
    const stacked = rows.reduce((a, r) => a + own(r) + px(r, "marginTop") + px(r, "marginBottom"), 0) + px(c, "rowGap") * (rows.length - 1);
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    const hole = document.querySelector(".guide-hole").getBoundingClientRect();
    const t = { left: hole.left + 4, top: hole.top + 4, right: hole.right - 4, bottom: hole.bottom - 4 };
    const bar = document.querySelector("header.top").getBoundingClientRect();
    return { h: cr.height, content: stacked + pad, rows: rows.length, title: document.querySelector("#guide-t").textContent,
      hitsTarget: cr.left < t.right && t.left < cr.right && cr.top < t.bottom && t.top < cr.bottom,
      hitsBar: bar.bottom > 0 && cr.top < bar.bottom, inside: cr.left >= 15 && cr.top >= 15 && cr.right <= innerWidth - 15 && cr.bottom <= innerHeight - 15 };
  });
}
for (const ua of [false, true]) {
  test(`@webkit network at 1190 px${ua ? ", with a dialog height as Safari 26 sets it" : ""}: each tip's card is as tall as its content, off its target and the top bar, inside the window`, async ({ visitor }, info) => {
    test.skip(isPhone(info), "a desktop width");
    const page = await visit(visitor, { hash: `#/network?role=${ROLE}` });
    await page.setViewportSize({ width: 1190, height: 800 });
    if (ua) await page.addStyleTag({ content: SAFARI26 });
    await expect(card(page)).toBeVisible({ timeout: 15_000 });
    const n = (await expectedSteps(page, "network", C(false))).length;
    expect(n).toBe(4);
    for (let i = 1; i <= n; i++) {
      await expect(page.locator("#guide-n")).toHaveText(Copy.fill(G.count, { i, n }));
      await page.waitForTimeout(400);   // the smooth scroll and the place after it
      const m = await measure(page);
      expect(m.h, `${m.title}: the card's height is its content's (${m.content.toFixed(1)} px)`).toBeLessThanOrEqual(m.content + 2 * m.rows);   // a text's glyphs sit up to 2 px inside its line
      expect(m.hitsTarget, `${m.title}: off its target`).toBe(false);
      expect(m.hitsBar, `${m.title}: off the top bar`).toBe(false);
      expect(m.inside, `${m.title}: inside the window`).toBe(true);
      await page.locator('.guide-card [data-g="next"]').click();
    }
    await expect(card(page)).toHaveCount(0);
  });
}

// ---------- Who to meet redesigned (MEET_REDESIGN_ENABLED, off as shipped: set on in the page) ----------
// its own three tips (web/guide.js: reach, cards, say, behind the flag); the four of today's screen find no row
test("network, MEET_REDESIGN_ENABLED on (general, a role): reach, cards, say, once the cards draw", async ({ visitor }, info) => {
  const page = await visit(visitor, { hash: `#/network?role=${ROLE}`, flags: { MEET_REDESIGN_ENABLED: true } });
  const steps = await walk(page, info, "network", { resume: false, config: { FEEDBACK_ENABLED: true, GUIDE_ENABLED: true, MEET_REDESIGN_ENABLED: true } }, { min: 3 });
  expect(steps.map(s => s.id)).toEqual(["reach", "cards", "say"]);
});
