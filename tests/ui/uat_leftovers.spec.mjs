// The leftovers of the run-through (UAT 2026-12-06), with web/config.js as it ships (the fixture's `shipped`) and each
// flag's off state set in the page (setFlags): ROLE_SKILLS_PANEL_ENABLED (a field's skills panel on Explore roles for
// every field: Software engineering and Security had an empty half), REWRITE_THREAD_WAIT_ENABLED (the wait after "These
// don't suit me" as the thread's writing message), COMPANY_TYPEAHEAD_ENABLED (the companies step's type-ahead) and
// UAT_POLISH_ENABLED (five small ones). /api/* is stubbed or answers 503: no model is called.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe, pmmCompanies } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

// ---------- A. the skills panel on a field's page (ROLE_SKILLS_PANEL_ENABLED) ----------
// the flag ships off (owner, 2026-12-08: the code is kept): the panel tests set it on in the page
async function field(visitor, id, flags = { ROLE_SKILLS_PANEL_ENABLED: true }) {
  const page = await visitor.open({ storage: { "door.email": "ui-harness@gmail.com", "door.where": "", "door.seen": "1" }, intake: false, shipped: true });
  if (flags) await setFlags(page.context(), flags);
  await page.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await page.goto(`/#/field/${id}`);
  await expect(page.locator("#fd-roles a.r").first()).toBeVisible({ timeout: 20_000 });
  return page;
}
const dots = page => page.locator("#chart circle[data-sk]");
for (const [id, label] of [["software", "Software engineering"], ["product", "Product"], ["security", "Security"]]) {
  test(`Explore roles, ${label}: the skills panel beside the roles has its skills, each named`, async ({ visitor }) => {
    const page = await field(visitor, id);
    await expect(page.locator("#main h1")).toHaveText(label);
    await expect(page.locator("#chart")).toBeVisible();
    await expect.poll(() => dots(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(10);
    expect(await page.locator("#chart text.sm-name").count()).toBe(await dots(page).count());
    // the panel takes its half and is not an empty box: its height holds the lanes
    const box = await page.locator("#chart").boundingBox();
    expect(box.height).toBeGreaterThan(300);
    // a skill opens its card in the side panel, naming it
    const sk = await dots(page).first().getAttribute("data-sk");
    await dots(page).first().dispatchEvent("click", { bubbles: true });
    await expect(page.locator(".sm-card h2").first()).toBeVisible();
    expect(await page.locator(`#chart circle.sel[data-sk="${sk}"]`).count()).toBe(1);
    expect(unexpected(page.consoleErrors)).toEqual([]);
  });
}
test("Explore roles, Security: a role row lights its skills in the panel; the tech field keeps no skill-map link", async ({ visitor }, info) => {
  test.skip(info.project.name === "phone", "hover lights on a desktop; a phone taps");
  const page = await field(visitor, "security");
  await expect.poll(() => dots(page).count()).toBeGreaterThanOrEqual(10);
  await page.locator("#fd-roles a.r").first().hover();
  await expect.poll(() => page.locator("#chart circle.lit").count()).toBeGreaterThan(0);
  await expect(page.locator("[data-map]")).toHaveCount(0);
});
test("ROLE_SKILLS_PANEL_ENABLED off: Software engineering and Security list their roles with no panel, as before; Product keeps its panel", async ({ visitor }) => {
  for (const id of ["software", "security"]) {
    const page = await field(visitor, id, { ROLE_SKILLS_PANEL_ENABLED: false });
    await page.waitForTimeout(800);
    await expect(page.locator("#chart")).toBeHidden();
    await expect(dots(page)).toHaveCount(0);
    await page.close();
  }
  const page = await field(visitor, "product", { ROLE_SKILLS_PANEL_ENABLED: false });
  await expect.poll(() => dots(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(10);
});

// ---------- the thread, as the shipped site draws it (the helpers of uat_m3.spec.mjs, the shortest answers) ----------
const FD = Copy.map.front, L = FD.intake, P = Copy.map.open.projects;
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
const EMAIL = "ui-harness@gmail.com";
const tools = kind => KIT.kinds.find(k => k.id === kind).examples.slice(0, 2).map(e => ({ name: e.name, url: e.url, free: e.free, own: false }));
const project = (i, title, kind, level) => ({
  id: `p${i}`, level, title, ship: "A public page that compares how three apps pitch their product.",
  atlas_skills: ["positioning_messaging", "gtm"], steps: ["Pick three apps.", "Copy each home page headline.", "Compare them in a table.", "Publish the page and share the link."],
  prompt: "Help me write a positioning teardown of three products.",
  build_with: { kind, examples: tools(kind).map(t => t.name), tools: tools(kind) }, live_on: { place: "linkedin" },
  share: { place: "linkedin", how: "Post the page with one screenshot.", post: "I compared how three apps pitch themselves." },
  why_role: { text: "The role owns positioning.", posting_quote: null }, why_person: { text: "You sold software, so you know these buyers.", resume_quote: null },
});
const SET1 = [project(1, "A positioning teardown of three apps", "design_decks", "beginner"), project(2, "A launch brief for a partner program", "research", "beginner"), project(3, "A pricing page test plan", "dashboards", "intermediate")];
const SET2 = [project(4, "A churn interview guide", "research", "beginner"), project(5, "A competitor price sheet", "design_decks", "beginner"), project(6, "A webinar funnel dashboard", "dashboards", "intermediate")];
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });
const resumeFile = { name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from(TEXT) };
// web/config.js as shipped; `flags` set in the page over it. page.asked: the /api/open bodies
async function thread(visitor, hash, { answer = () => ok(SET1), flags = null, storage = {} } = {}) {
  const page = await visitor.open({ storage: { "door.where": "", ...storage }, intake: false, shipped: true });
  page.asked = [];
  const ctx = page.context();
  if (flags) await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const body = r.request().postDataJSON(); page.asked.push(body);
    const a = answer(body, page.asked.length);
    if (a.hold) await a.hold;
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) }).catch(() => { });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "attached" });
  return page;
}
const box = page => page.locator("#ic-q");
const sendBtn = page => page.locator("#ic-send");
const asked = (page, text) => page.locator("#ic-log .msg.bot .msg-title", { hasText: text });
const chip = (page, name) => page.locator("#ic-log button.ic-chip:not([disabled])", { hasText: name });
const titles = page => page.locator("#pj-row .pj-card h2");
const kept = (page, k) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || "null"), k);
async function toEmail(page, companies = []) {
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  for (const c of companies) { await box(page).fill(c); await box(page).press("Enter"); }
  await sendBtn(page).click();
  await expect(asked(page, L.resume.q)).toBeVisible();
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await expect(asked(page, L.extras.q)).toBeVisible();
  await sendBtn(page).click();
  await chip(page, L.code.options.ai_tools).click();
  await expect(asked(page, L.tools.q)).toBeVisible();
  await sendBtn(page).click();
  await chip(page, "LinkedIn").click();
  await expect(asked(page, L.email.q)).toBeVisible();
}
async function toProjects(page, companies) {
  await toEmail(page, companies);
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
}
async function noneOfThese(page, reason = "Less writing and more data, please.") {
  if (!(await page.locator("#pj-fb").isVisible())) await page.click("#pj-none-open");   // after a failed rewrite the box stays open
  await page.fill("#pj-fb", reason);
  await page.click("#pj-rewrite");
}

// ---------- B. the rewrite's wait (REWRITE_THREAD_WAIT_ENABLED) ----------
test("These don't suit me: the wait is the thread's writing message with its steps and its card, then the new set", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await thread(visitor, "#/map", { answer: (b, n) => n === 1 ? ok(SET1) : { ...ok(SET2), hold } });
  await toProjects(page);
  await noneOfThese(page);
  const rw = page.locator("#pj-rw");
  await expect(rw.locator(".msg.bot .msg-title")).toHaveText(L.writing.title);
  await expect(rw).toContainText(L.writing.lead);
  await expect(rw.locator(".ic-steps summary")).toHaveText(L.writing.doing);
  await expect(rw.locator(".ic-steps")).toHaveAttribute("open", "");
  await expect(rw).toContainText(L.writing.write);
  await expect(rw).toContainText(L.writing.check);
  await expect(rw.locator(".ic-wait h2")).toHaveText(L.wait.title);
  await expect(page.locator("#fd-wait")).toHaveCount(0);
  await expect(page.locator("#open-writing")).toHaveCount(0);
  expect(await axe(page, "rewrite wait")).toEqual([]);
  release();
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  await expect(page.locator("#pj-rw")).toHaveCount(0);
  expect(page.asked.length).toBe(2);
  expect(page.asked[1].focus).toContain("Less writing and more data");   // OPEN_FOCUS_ENABLED: the reason rides in focus
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("REWRITE_THREAD_WAIT_ENABLED off: the wait after These don't suit me is the wait screen of before", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await thread(visitor, "#/map", { flags: { REWRITE_THREAD_WAIT_ENABLED: false }, answer: (b, n) => n === 1 ? ok(SET1) : { ...ok(SET2), hold } });
  await toProjects(page);
  await noneOfThese(page);
  await expect(page.locator("#fd-wait h1")).toHaveText(FD.wait.title);
  await expect(page.locator("#pj-rw")).toHaveCount(0);
  release();
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
});

test("the rewrite's failure: the first write's 429 line in the thread, Try again writes again; See my projects goes back to the cards held", async ({ visitor }) => {
  let fail = true;
  const page = await thread(visitor, "#/map", { answer: (b, n) => n === 1 ? ok(SET1) : fail ? { status: 429, body: { error: "limited", scope: "day" } } : ok(SET2) });
  await toProjects(page);
  await noneOfThese(page);
  const rw = page.locator("#pj-rw");
  await expect(rw.locator("[role=alert]")).toHaveText(L.writing.limitedDay);
  await expect(rw.locator("button", { hasText: L.writing.retry })).toBeVisible();
  expect(await axe(page, "rewrite failed")).toEqual([]);
  await rw.locator("#pj-rw-back").click();
  await expect(titles(page)).toHaveText(SET1.map(p => p.title));
  // the cards' own line for the failure, as before
  await expect(page.locator("#open-why")).toBeVisible();
  // again, then Try again in the thread's message
  await noneOfThese(page, "Fewer slides, more numbers.");
  await expect(rw.locator("[role=alert]")).toHaveText(L.writing.limitedDay);
  fail = false;
  await rw.locator("button", { hasText: L.writing.retry }).click();
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  expect(page.asked.length).toBe(4);
  expect(page.asked[3].focus).toContain("Fewer slides");
});

test("the rewrite's failure as the first write's: a 500 says the writer failed", async ({ visitor }) => {
  const page = await thread(visitor, "#/map", { answer: (b, n) => n === 1 ? ok(SET1) : { status: 500, body: {} } });
  await toProjects(page);
  await noneOfThese(page);
  await expect(page.locator("#pj-rw [role=alert]")).toHaveText(L.writing.failed);
});

test("Forget during the rewrite's wait: nothing comes back and no error when the write lands", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await thread(visitor, "#/map", { answer: (b, n) => n === 1 ? ok(SET1) : { ...ok(SET2), hold } });
  await toProjects(page);
  await noneOfThese(page);
  await expect(page.locator("#pj-rw")).toBeVisible();
  await expect.poll(() => page.asked.length).toBe(2);
  await page.evaluate(() => { location.hash = "#/you"; });
  await page.click("#fd-you-forget");
  await page.click("#fd-forget-yes");
  await expect(page.locator("#fd-you-out")).toBeVisible();
  release();
  await page.waitForTimeout(800);
  expect(await kept(page, "open.thread")).toBe(null);
  expect(await kept(page, "open.tree")).toBe(null);
  expect(page.consoleErrors.filter(e => /pageerror/.test(e.text))).toEqual([]);
});

// ---------- C. the companies step's type-ahead (COMPANY_TYPEAHEAD_ENABLED) ----------
const opts = page => page.locator("#ic-co-list [role=option]");
async function toCompanies(page) {
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  await expect(box(page)).toBeFocused();
}
test("companies type-ahead: typing lists the role's companies, arrows mark one, Enter adds it; a free name is kept as typed; Escape closes; a press adds", async ({ visitor }) => {
  const page = await thread(visitor, "#/map");
  await toCompanies(page);
  await expect(box(page)).toHaveAttribute("role", "combobox");
  await expect(box(page)).toHaveAttribute("aria-expanded", "false");
  // the counts load with the step: a common letter lists companies (eight at most)
  await expect.poll(async () => { await box(page).fill(""); await box(page).pressSequentially("s"); return opts(page).count(); }, { timeout: 20_000 }).toBeGreaterThan(1);
  expect(await opts(page).count()).toBeLessThanOrEqual(8);
  await expect(box(page)).toHaveAttribute("aria-expanded", "true");
  await expect(box(page)).toHaveAttribute("aria-controls", "ic-co-list");
  expect(await axe(page, "companies type-ahead open")).toEqual([]);
  // the first word of the first company, typed: that company is offered
  const first = (await opts(page).first().textContent()).trim();
  await box(page).fill(""); await box(page).pressSequentially(first.split(/\s+/)[0].slice(0, 4).toLowerCase());
  await expect(opts(page).filter({ hasText: first })).toHaveCount(1);
  const n = await opts(page).count(), at = (await opts(page).allTextContents()).map(x => x.trim()).indexOf(first);
  for (let i = 0; i <= at; i++) await box(page).press("ArrowDown");
  await expect(box(page)).toHaveAttribute("aria-activedescendant", `ic-co-o${at}`);
  await expect(opts(page).nth(at)).toHaveAttribute("aria-selected", "true");
  expect(n).toBeGreaterThan(0);
  await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  await expect(page.locator("#ic-log .chip-pick").first()).toContainText(first);
  await expect(box(page)).toHaveValue("");
  await expect(box(page)).toHaveAttribute("aria-expanded", "false");
  await expect(box(page)).toBeFocused();
  // a name not in the list: Enter with nothing marked takes it as typed
  await box(page).pressSequentially("Zebracorn Unknown Studio");
  await expect(opts(page)).toHaveCount(0);
  await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(2);
  await expect(page.locator("#ic-log .chip-pick").nth(1)).toContainText("Zebracorn Unknown Studio");
  // Escape closes the list and keeps the text; a press on an option adds it
  await box(page).pressSequentially("s");
  await expect.poll(() => opts(page).count()).toBeGreaterThan(0);
  await box(page).press("Escape");
  await expect(box(page)).toHaveAttribute("aria-expanded", "false");
  await expect(box(page)).toHaveValue("s");
  await box(page).fill(""); await box(page).pressSequentially("s");
  await expect.poll(() => opts(page).count()).toBeGreaterThan(0);
  const third = (await opts(page).first().textContent()).trim();
  await opts(page).first().click();
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(3);
  await expect(page.locator("#ic-log .chip-pick").nth(2)).toContainText(third);
  // three at most, as before: the box goes
  await expect(box(page)).toBeHidden();
  await expect(page.locator("#ic-co-list")).toHaveCount(0);
  // the rest of the thread, and the request names the three as typed or picked
  await sendBtn(page).click();
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(page).click(); await chip(page, L.code.options.no_code).click(); await sendBtn(page).click(); await chip(page, "LinkedIn").click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked[0].target.companies.map(c => c.company)).toEqual([first, "Zebracorn Unknown Studio", third]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("companies type-ahead, Tab leaves the list closed and moves on; light and dark draw the list", async ({ visitor }) => {
  const page = await thread(visitor, "#/map");
  await toCompanies(page);
  await expect.poll(async () => { await box(page).fill(""); await box(page).pressSequentially("s"); return opts(page).count(); }, { timeout: 20_000 }).toBeGreaterThan(0);
  for (const th of ["light", "dark"]) {
    await page.evaluate(t => { document.documentElement.dataset.theme = t; }, th);
    await page.waitForTimeout(400);   // the colours' transitions end before axe reads them
    await expect(page.locator("#ic-co-list")).toBeVisible();
    const b = await page.locator("#ic-co-list").boundingBox(), vw = page.viewportSize().width;
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(vw + 1);
    expect(await axe(page, `type-ahead ${th}`)).toEqual([]);
  }
  await box(page).press("Tab");
  await expect(box(page)).toHaveAttribute("aria-expanded", "false");
  await expect(box(page)).not.toBeFocused();
});

test("COMPANY_TYPEAHEAD_ENABLED off: the plain box of before, no list; a typed name is taken", async ({ visitor }) => {
  const page = await thread(visitor, "#/map", { flags: { COMPANY_TYPEAHEAD_ENABLED: false } });
  await toCompanies(page);
  await box(page).pressSequentially("s");
  await page.waitForTimeout(600);
  await expect(page.locator("#ic-co-list")).toHaveCount(0);
  expect(await box(page).getAttribute("role")).toBe(null);
  await box(page).fill("Harvey"); await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
});

// ---------- D. UAT_POLISH_ENABLED: what shows ----------
const PGW = require("../../web/project_guide.js").wordsFor(false);
// one company with postings in reach, one with postings only above it (fixtures.mjs: picked from the data)
const CO = pmmCompanies();
async function twoCompanies(page) {
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  for (const c of [CO.reach, CO.above]) { await box(page).fill(c); await box(page).press("Escape"); await box(page).press("Enter"); }
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(2);
}
async function finish(page) {
  await sendBtn(page).click();
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(page).click(); await chip(page, L.code.options.no_code).click(); await sendBtn(page).click(); await chip(page, "LinkedIn").click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
}
const looked = cos => Copy.fill(L.writing.company, { companies: cos });

test("polish: the research chip keeps its name and × on one line, the note under them, inside the screen (light and dark)", async ({ visitor }) => {
  const page = await thread(visitor, "#/map");
  await twoCompanies(page);
  const c = page.locator("#ic-log .chip-pick", { hasText: CO.above });
  await expect(c).toContainText(L.companies.research);
  await expect(c).toHaveClass(/chip-research/);
  const vw = page.viewportSize().width;
  for (const th of ["light", "dark"]) {
    await page.evaluate(t => { document.documentElement.dataset.theme = t; }, th);
    await page.waitForTimeout(400);   // the colours' transitions end before axe reads them
    const [name, x, note, chipBox] = await c.evaluate(el => {
      const r = n => { const b = n.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
      const range = document.createRange(); range.selectNodeContents(el.firstChild);
      const rects = [...range.getClientRects()];
      return [{ top: rects[0].top, lines: new Set(rects.map(q => Math.round(q.top))).size }, r(el.querySelector(".chip-x")), r(el.querySelector(".ic-note")), r(el)];
    });
    expect(name.lines).toBe(1);   // the name on one line
    expect(Math.abs(x.top - name.top)).toBeLessThan(16);   // the × beside it
    expect(note.top).toBeGreaterThanOrEqual(x.bottom - 4);   // the note under them
    expect(chipBox.right).toBeLessThanOrEqual(vw);
    expect(await axe(page, `research chip ${th}`)).toEqual([]);
  }
});

test("polish with the lookup and the target off: the writing step names only the company with postings; the goal shows every company", async ({ visitor }) => {
  const page = await thread(visitor, "#/map", { flags: { COMPANY_LOOKUP_ENABLED: false, OPEN_TARGET_ENABLED: false } });
  await twoCompanies(page);
  await finish(page);
  const steps = page.locator(".ic-steps");
  await expect(steps).toContainText(looked(CO.reach));
  await expect(steps).not.toContainText(CO.above);
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator("#fd-goal .fd-chip", { hasText: CO.reach })).toHaveCount(1);
  await expect(page.locator("#fd-goal .fd-chip", { hasText: CO.above })).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#fd-goal .fd-chip", { hasText: CO.above })).toHaveCount(1);
});

test("UAT_POLISH_ENABLED off, the lookup and the target off: the step of before names both, the goal the first company alone; the chip of before", async ({ visitor }) => {
  const page = await thread(visitor, "#/map", { flags: { UAT_POLISH_ENABLED: false, COMPANY_LOOKUP_ENABLED: false, OPEN_TARGET_ENABLED: false } });
  await twoCompanies(page);
  await expect(page.locator("#ic-log .chip-research")).toHaveCount(0);
  await finish(page);
  await expect(page.locator(".ic-steps")).toContainText(looked(`${CO.reach} and ${CO.above}`));
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#fd-goal .fd-chip", { hasText: CO.reach })).toHaveCount(1);
  await expect(page.locator("#fd-goal .fd-chip", { hasText: CO.above })).toHaveCount(0);
});

for (const on of [true, false]) {
  test(`polish ${on ? "on" : "off"}: a kept role ${on ? "once" : "twice, as before"} in the thread; the guide file ${on ? "without" : "with"} A draft post`, async ({ visitor }) => {
    const page = await thread(visitor, "#/map", on ? {} : { flags: { UAT_POLISH_ENABLED: false } });
    await expect(asked(page, L.role.q)).toBeVisible();
    await box(page).fill("Community marketing lead at a startup"); await box(page).press("Enter");
    await chip(page, "Keep \"Community marketing lead\"").click();
    const mine = page.locator("#ic-log .msg.me .msg-body");
    await expect(mine.filter({ hasText: /Community marketing lead$/ })).toHaveCount(1);
    await expect(mine.filter({ hasText: /at a startup/ })).toHaveCount(on ? 0 : 1);
    await expect(page.locator("#ic-log .msg.me").filter({ hasText: "Community marketing lead" }).locator(".msg-change")).toHaveCount(1);
    await finish(page);
    await page.locator(".ic-ready a.btn").click();
    await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
    await page.locator("[data-explore]").first().click();
    await page.click("#pj-side-start");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
    const guide = fs.readFileSync(await dl.path(), "utf8");
    expect(guide.includes(PGW.post)).toBe(!on);
    expect(guide.includes(SET1[0].share.post) || guide.includes(SET1[1].share.post)).toBe(!on);
  });
}

// ---------- the plain kind (the writer's OPEN_PLAIN_TOOLS_ENABLED, 2026-12-07): a kind the kit file lacks ----------
const PLAIN_TOOLS = [{ name: "A spreadsheet", url: null, free: null, own: false }, { name: "A web browser", url: null, free: null, own: false }];
const plainProject = (i, title) => ({ ...project(i, title, "design_decks", "beginner"), build_with: { kind: "plain_tools", examples: PLAIN_TOOLS.map(t => t.name), tools: PLAIN_TOOLS } });
const PLAIN_SET = [plainProject(7, "A price comparison in a spreadsheet"), plainProject(8, "A one-page market map"), plainProject(9, "A pen and paper user journey")];
test("a project written with the plain kind: the card, the Explore panel, Build and the guide say Tools you already have and the tools' names, never its id, and ask about no plugin", async ({ visitor }) => {
  const page = await thread(visitor, "#/map", { answer: () => ok(PLAIN_SET) });
  await toProjects(page);
  const noId = async () => expect(await page.evaluate(() => document.body.innerText)).not.toContain("plain_tools");
  await expect(page.locator("#pj-row")).toContainText("A spreadsheet");
  await noId();
  await page.locator("[data-explore]").first().click();
  await expect(page.locator("#pj-side")).toBeVisible();
  await expect(page.locator("#pj-side")).toContainText("Tools you already have");
  await expect(page.locator("#pj-side")).toContainText("A web browser");
  await noId();
  await page.click("#pj-side-start");
  await expect(page.locator("#pj-tool")).toContainText("A spreadsheet, A web browser");
  await expect(page.locator("#pj-plugin")).toHaveCount(0);
  await noId();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  const guide = fs.readFileSync(await dl.path(), "utf8");
  expect(guide).not.toContain("plain_tools");
  expect(guide).toContain("Tools you already have");
  expect(guide).not.toMatch(/plugin or connector/);
  await page.evaluate(() => { location.hash = location.hash.replace(/\/build$/, ""); });   // the Overview part: the project's own address
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/\/projects\/side-[^/]+$/);
  await expect(page.locator("#main")).toContainText("Tools you already have");
  await noId();
});
