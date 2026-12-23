// The company directory wired into every company box (2026-12-08, feat/directory-wiring; PLAN.md "The company
// directory in the boxes"), with web/config.js as it ships and COMPANY_DIRECTORY_ENABLED set on in the page (it ships
// off until its one-line flip), the off case set off (setFlags). web/cobox.js draws each box's list; Who to meet's is web/pick.js with the directory's rows after its
// own. /api/open is stubbed and counted (page.asked); every other /api/* answers 503. No model is called. Each test runs
// as a phone (390, touch) and a desktop (set to 1440 here); axe in the light and the dark theme with a list open.
//   the chat's companies step     the role's companies, then the directory's; free typing kept; same names with hints
//   the answers' sidebar          the same box under "Change" of the companies
//   Who to meet's Company box     the directory's rows after the box's own; Enter keeps what was typed
//   Find jobs' company box        a pick or a typed name sets the Company filter; none here gives the empty state
//   (Ask's company word is web/ask.js directoryOf: tests/web/cobox.test.mjs and evals/ask.mjs)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe, gotoHash, waitForScreen, GENERAL_EMAIL } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, L = FD.intake, AN = FD.answers, JB = Copy.jobs;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
const EMAIL = "ui-harness@gmail.com";
const tools = kind => KIT.kinds.find(k => k.id === kind).examples.slice(0, 2).map(e => ({ name: e.name, url: e.url, free: e.free, own: false }));
const project = (i, title, kind, level, artifact) => ({
  id: `p${i}`, level, title, ship: "A public page that compares how three apps pitch their product.", artifact,
  atlas_skills: ["positioning_messaging", "gtm"], steps: ["Pick three apps.", "Copy each home page headline.", "Compare them in a table.", "Publish the page and share the link."],
  prompt: "Help me write a positioning teardown of three products.",
  build_with: { kind, examples: tools(kind).map(t => t.name), tools: tools(kind) }, live_on: { place: "linkedin" },
  share: { place: "linkedin", how: "Post the page with one screenshot.", post: "I compared how three apps pitch themselves." },
  why_role: { text: "The role owns positioning.", posting_quote: null }, why_person: { text: "You sold software, so you know these buyers.", resume_quote: null },
});
const SET1 = [project(1, "A positioning teardown of three apps", "design_decks", "beginner", "deck_prototype"), project(2, "A launch brief for a partner program", "research", "beginner", "finding"), project(3, "A pricing page test plan", "dashboards", "intermediate", "live_page")];
const SET2 = [project(4, "A churn interview guide", "research", "beginner", "sourced_list"), project(5, "A competitor price sheet", "design_decks", "beginner", "deck_prototype"), project(6, "A webinar funnel dashboard", "dashboards", "intermediate", "live_page")];
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });
const resumeFile = { name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from(TEXT) };
const ON = { COMPANY_DIRECTORY_ENABLED: true }, OFF = { COMPANY_DIRECTORY_ENABLED: false };

// The same-named pair of these tests: Glow (glow.io) with open postings, Glow (glowing.com) with none. glow.io's postings
// closed in a refresh of December 2026 and left two Glows with none, so the pair's state is set here over the committed
// files: the directory's postings mark, and one Senior PMM posting of Glow in the jobs file. The rest is the data's.
const GLOW = (() => {
  const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", f), "utf8"));
  const dir = read("companies.json"), jobs = read("jobs_open.json");
  const pair = ["glow.io", "glowing.com"].map(h => dir.companies.find(c => c[0] === "Glow" && c[8] === h));
  if (pair.some(c => !c)) throw new Error("web/data/companies.json: the two companies named Glow are not both there");
  pair[0][6] = 1; pair[1][6] = 0;
  const at = (xs, x) => { const i = xs.indexOf(x); return i >= 0 ? i : xs.push(x) - 1; };
  let co = jobs.companies.findIndex(c => c.name === "Glow");
  if (co < 0) co = jobs.companies.push({ name: "Glow", group: "startup", sector: "Technology", url_prefix: "" }) - 1;
  // [num, company, role, title, level, location, flags (1: the MBA set), skills, url, firstSeen, yoe, posted, start]
  jobs.rows.push([9999901, co, at(jobs.roles, "pmm"), at(jobs.titles, "Senior Product Marketing Manager"), jobs.levels.mba.indexOf("senior"), at(jobs.locations, "New York, New York, USA"), 1, [], "https://jobs.ashbyhq.com/glow/ui-harness", "2026-12-01", null, "2026-12-01", null]);
  return { "companies.json": JSON.stringify(dir), "jobs_open.json": JSON.stringify(jobs) };
})();

async function open(visitor, info, { flags = ON, hash = "#/map", ask = null } = {}) {
  const page = await visitor.open({ storage: { "door.where": "" }, intake: false, shipped: true });
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1440, height: 900 });
  page.asked = []; page.dirAsked = 0;
  const ctx = page.context();
  await setFlags(ctx, flags);
  page.askBodies = [];
  for (const [f, body] of Object.entries(GLOW)) await ctx.route(u => u.pathname === `/data/${f}`, r => r.fulfill({ status: 200, contentType: "application/json", body }).catch(() => { }));
  page.on("request", r => { if (/\/data\/companies\.json/.test(r.url())) page.dirAsked++; });
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p === "/api/ask" && ask) { page.askBodies.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ask) }).catch(() => { }); }
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" }).catch(() => { });
    const body = r.request().postDataJSON(); page.asked.push(body);
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ok(page.asked.length === 1 ? SET1 : SET2).body) }).catch(() => { });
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
const opts = page => page.locator("#ic-co-list [role=option]");
// a chip's own words (its first text: the research note and the × follow)
const chipNames = page => page.locator("#ic-log .chip-pick").evaluateAll(xs => xs.map(x => x.firstChild.textContent.trim()));
const kept = (page, k) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || "null"), k);
const side = page => page.locator("#pj-answers");
// the Tally feedback form's own frame (a third party's page, loaded late) is not this change's: its nodes are left out
const ours = v => ({ ...v, nodes: v.nodes.filter(n => !String(n.target[0] || "").startsWith("#iFrameResizer")) });
const serious = async (page, name) => (await axe(page, name)).map(ours).filter(v => v.nodes.length && (v.impact === "critical" || v.impact === "serious")).map(v => `${v.id}: ${v.nodes.map(n => n.target.join(" ")).slice(0, 3).join(", ")}`);
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
// no sideways scroll at the page's width
const noSideways = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const press = async (page, loc, info) => { if (info.project.name === "phone") await loc.tap(); else await loc.click(); };
async function toCompanies(page) {
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  await expect(box(page)).toBeFocused();
}
async function finish(page) {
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
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
}
// a same-named pair in the list: two options of one name, each with its own hint
async function pairShown(list, name) {
  const pair = list.filter({ has: list.page().locator(".cobox-hint, .pick-hint") }).filter({ hasText: new RegExp(`^${name}\\b`) });
  await expect.poll(() => pair.count(), { timeout: 15_000 }).toBe(2);
  const hints = await pair.locator(".cobox-hint, .pick-hint").allTextContents();
  expect(new Set(hints).size, `${name}: two hints`).toBe(2);
  return { pair, hints };
}

// ---------- the chat's companies step ----------
test("chat: the directory loads on the box's focus; a same-named pair shows its hints; a pick sends the name; 'book of the month' and 'trader joes' are kept as typed", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await page.waitForTimeout(500);
  expect(page.dirAsked, "never at page load").toBe(0);
  await toCompanies(page);
  await expect.poll(() => page.dirAsked, { timeout: 15_000 }).toBe(1);
  await box(page).pressSequentially("glow");
  const { pair, hints } = await pairShown(opts(page), "Glow");
  await expect(box(page)).toHaveAttribute("aria-expanded", "true");
  await axeBoth(page, "chat list open");
  expect(await noSideways(page)).toBe(true);
  // the one with no postings (glowing.com): picked by a press, its chip says the name
  const other = pair.filter({ hasText: "glowing.com" });
  await press(page, other, info);
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  expect(await chipNames(page), "the chip says the name").toEqual(["Glow"]);
  await expect(page.locator("#ic-log .chip-pick").first()).toContainText(L.companies.research);
  expect(hints).toContain("glowing.com");
  expect((await kept(page, "open.thread")).answers.companies).toEqual(["Glow (glowing.com)"]);
  await expect(box(page)).toBeFocused();
  // free typing: Enter with nothing marked keeps the text
  await box(page).pressSequentially("book of the month");
  await expect(opts(page)).toHaveCount(0);
  await box(page).press("Enter");
  await box(page).pressSequentially("trader joes");
  await expect(opts(page)).toHaveCount(0);
  await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(3);
  await finish(page);
  expect(page.asked[0].target.companies.map(c => c.company), "the writer gets the names").toEqual(["Glow", "book of the month", "trader joes"]);
  expect(page.asked[0].target.companies[0].n, "the other Glow's postings are not read for it").toBe(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("chat, keyboard only: ↓ marks, Enter takes the marked one; Escape closes and keeps the text; Tab leaves the list closed", async ({ visitor }, info) => {
  test.skip(info.project.name === "phone", "the keyboard once, on a desktop");
  const page = await open(visitor, info);
  await toCompanies(page);
  await box(page).pressSequentially("first bancorp");
  await pairShown(opts(page), "First Bancorp");
  await box(page).press("ArrowDown");
  await expect(box(page)).toHaveAttribute("aria-activedescendant", "ic-co-o0");
  await expect(opts(page).first()).toHaveAttribute("aria-selected", "true");
  await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  expect(await chipNames(page)).toEqual(["First Bancorp"]);
  await box(page).pressSequentially("first bancorp");
  await expect.poll(() => opts(page).count()).toBeGreaterThan(0);
  await box(page).press("Escape");
  await expect(box(page)).toHaveAttribute("aria-expanded", "false");
  await expect(box(page)).toHaveValue("first bancorp");
  await expect(asked(page, L.companies.q)).toBeVisible();
  await box(page).fill(""); await box(page).pressSequentially("first bancorp");
  await expect.poll(() => opts(page).count()).toBeGreaterThan(0);
  await box(page).press("Tab");
  await expect(box(page)).not.toBeFocused();
  await expect(page.locator("#ic-co-list")).toBeHidden();
  // the second First Bancorp: both chips read the same name, so each says its hint
  await box(page).fill(""); await box(page).pressSequentially("first bancorp");
  await expect.poll(() => opts(page).count()).toBeGreaterThan(0);
  await box(page).press("ArrowDown"); await box(page).press("Enter");
  const names = await chipNames(page);
  expect(names.length).toBe(2);
  expect(names.every(n => /^First Bancorp \(FB(P|NC)\)$/.test(n)) && names[0] !== names[1], names.join(" | ")).toBe(true);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("chat, COMPANY_DIRECTORY_ENABLED off: the role's companies alone, the file never asked", async ({ visitor }, info) => {
  const page = await open(visitor, info, { flags: OFF });
  await toCompanies(page);
  await box(page).pressSequentially("glow");
  await page.waitForTimeout(800);
  await expect(page.locator("#ic-co-list .cobox-hint")).toHaveCount(0);
  await box(page).fill(""); await box(page).pressSequentially("trader joes"); await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  expect(page.dirAsked).toBe(0);
});

// ---------- the answers' sidebar ----------
test("sidebar: the add box suggests from the directory; a same-named pick shows its name; free typing stays one name", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toCompanies(page);
  await box(page).fill("Adobe"); await box(page).press("Enter");
  await finish(page);
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await page.locator("#fd-goal-change").click();
  await expect(side(page)).toBeVisible();
  await side(page).locator("#ans-companies-btn").click();
  const input = side(page).locator("#ans-co-in");
  await input.pressSequentially("mosaic");
  const list = side(page).locator("#ans-co-list [role=option]");
  const { pair } = await pairShown(list, "Mosaic");
  await axeBoth(page, "sidebar list open");
  expect(await noSideways(page)).toBe(true);
  await press(page, pair.filter({ hasText: "mosaic.us" }), info);
  await expect(side(page).locator("#ans-companies-v")).toHaveText("Adobe, Mosaic");
  await expect(input).toHaveValue("");
  await input.pressSequentially("trader joes"); await input.press("Enter");
  await expect(side(page).locator("#ans-companies-v")).toHaveText("Adobe, Mosaic, trader joes");
  expect(page.asked.length, "editing writes nothing").toBe(1);
  await side(page).locator("#ans-update").click();
  await expect.poll(() => page.asked.length).toBe(2);
  expect(page.asked[1].target.companies.map(c => c.company)).toEqual(["Adobe", "Mosaic", "trader joes"]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// ---------- Who to meet ----------
async function network(visitor, info, flags = ON) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1" } });
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1440, height: 900 });
  page.dirAsked = 0; page.on("request", r => { if (/\/data\/companies\.json/.test(r.url())) page.dirAsked++; });
  await setFlags(page.context(), { MEET_REDESIGN_ENABLED: false, ...flags });   // today's box; the redesign's is meet.spec.mjs's
  await page.route(/\/api\/infer$/, route => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"stub"}' }));
  await page.goto("/#/home"); await waitForScreen(page, "home");
  await gotoHash(page, "#/network?role=product.pm&type=hm");
  await page.locator("#main #nw-prep").waitFor();
  return page;
}
test("Who to meet: the directory's rows after the box's own, hints on a same-named pair; Enter keeps what was typed", async ({ visitor }, info) => {
  const page = await network(visitor, info);
  expect(page.dirAsked).toBe(0);
  const input = page.locator("#main #nw-target input"), list = page.locator("#main #nw-target li[role=option]");
  await input.click();
  await expect.poll(() => page.dirAsked, { timeout: 15_000 }).toBe(1);
  await input.fill(""); await input.pressSequentially("eon");
  await pairShown(list, "E[oO][nN]");
  await expect(list.first()).not.toHaveClass(/pick-more/);
  await axeBoth(page, "who to meet list open");
  expect(await noSideways(page)).toBe(true);
  // free typing: the first row is Use “…”, Enter keeps it
  await input.fill(""); await input.pressSequentially("trader joes");
  await expect(list.first()).toHaveText(Copy.fill(Copy.network.companyUse, { text: "trader joes" }));
  await input.press("Enter");
  await expect(input).toHaveValue("trader joes");
  await expect.poll(() => new URL(page.url()).hash).toContain("target=trader+joes");
  // a directory row taken by a press: kept as picked, never swapped for a listed company
  await input.click(); await input.fill(""); await input.pressSequentially("first bancorp");
  const more = page.locator("#main #nw-target li.pick-more", { hasText: "FBNC" });
  await expect(more).toHaveCount(1);
  await more.dispatchEvent("mousedown");
  await expect(input).toHaveValue("First Bancorp (FBNC)");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
test("Who to meet, COMPANY_DIRECTORY_ENABLED off: no directory row, the file never asked", async ({ visitor }, info) => {
  const page = await network(visitor, info, OFF);
  const input = page.locator("#main #nw-target input");
  await input.click(); await input.fill(""); await input.pressSequentially("eon");
  await page.waitForTimeout(800);
  await expect(page.locator("#main #nw-target li.pick-more")).toHaveCount(0);
  expect(page.dirAsked).toBe(0);
});

// ---------- Find jobs ----------
async function jobs(visitor, info, flags = ON) {
  const page = await network(visitor, info, flags);
  await gotoHash(page, "#/jobs");
  await page.locator("#jcount").filter({ hasText: /\d/ }).waitFor({ timeout: 30_000 });
  return page;
}
test("Find jobs: a typed company with no posting gives the empty state with its chip; a pick sets the file's company", async ({ visitor }, info) => {
  const page = await jobs(visitor, info);
  const input = page.locator("#jco-q");
  await expect(page.locator('label[for="jco-q"]')).toHaveText(JB.coBox.label);
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await input.pressSequentially("trader joes");
  await expect(page.locator("#jco-list [role=option]")).toHaveCount(0);
  await input.press("Enter");
  await expect(page.locator(".jempty")).toBeVisible();
  await expect(page.locator(".jempty [data-remove=company]")).toContainText("trader joes");
  await expect.poll(() => new URL(page.url()).hash).toContain("company=trader");
  await page.locator(".jempty [data-remove=company]").click();
  await expect(page.locator(".jempty")).toHaveCount(0);
  // a same-named pair: the one with postings is the file's Glow
  await input.click(); await input.pressSequentially("glow");
  const { pair } = await pairShown(page.locator("#jco-list [role=option]"), "Glow");
  await axeBoth(page, "find jobs list open");
  expect(await noSideways(page)).toBe(true);
  // the theme switch takes the focus off the box here, which closes its list: open it again to pick
  await input.click(); await input.fill(""); await input.pressSequentially("glow");
  await pairShown(page.locator("#jco-list [role=option]"), "Glow");
  await press(page, pair.filter({ hasText: "glow.io" }), info);
  await expect.poll(() => new URL(page.url()).hash).toContain("company=Glow");
  await expect(page.locator("#jactive [data-remove=company], .jempty [data-remove=company]").first()).toContainText("Glow");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
test("Find jobs, COMPANY_DIRECTORY_ENABLED off: no company box, the file never asked", async ({ visitor }, info) => {
  const page = await jobs(visitor, info, OFF);
  await expect(page.locator("#jco-q")).toHaveCount(0);
  expect(page.dirAsked).toBe(0);
});

// ---------- the review of 2026-12-08 ----------
// both Glows picked in the chat: the target keeps both, the writer reads "Glow" and "Glow (glowing.com)"; the tree keeps
// the kept strings, so no screen reads glow.io's postings for the other (findings 1, 2, 7)
async function bothGlows(page, info) {
  await toCompanies(page);
  await box(page).pressSequentially("glow");
  const { pair } = await pairShown(opts(page), "Glow");
  await press(page, pair.filter({ hasText: "glow.io" }), info);
  await box(page).pressSequentially("glow");
  await pairShown(opts(page), "Glow").catch(() => { });
  await press(page, opts(page).filter({ hasText: "glowing.com" }), info);
  expect((await kept(page, "open.thread")).answers.companies).toEqual(["Glow", "Glow (glowing.com)"]);
  expect(await chipNames(page), "two chips that read the same say their hints").toEqual(["Glow", "Glow (glowing.com)"]);
}
test("both same-named companies: the target sent keeps both, by two distinct names; the tree keeps the kept strings", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await bothGlows(page, info);
  await finish(page);
  const tg = page.asked[0].target;
  expect(tg, "the target is never dropped").toBeTruthy();
  expect(tg.companies.map(c => c.company)).toEqual(["Glow", "Glow (glowing.com)"]);
  expect(tg.companies[0].n, "glow.io's own posting is read").toBeGreaterThan(0);
  expect(tg.companies[1].n, "no posting of glow.io is read for the other Glow").toBe(0);
  const tree = await kept(page, "open.tree");
  expect(tree.company).toBe("Glow");
  expect(tree.target.companies.map(c => c.company)).toEqual(["Glow", "Glow (glowing.com)"]);
  expect(tree.hinted).toEqual(["Glow (glowing.com)"]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// its Who to meet is today's screen (MEET_REDESIGN_ENABLED held off here); the redesign's hinted pick is meet.spec.mjs's
test("one same-named company: the writer reads its name; home, Who to meet and Ask keep it apart from its namesake", async ({ visitor }, info) => {
  const page = await open(visitor, info, { flags: { ...ON, MEET_REDESIGN_ENABLED: false }, ask: { screen: "people", slots: { company: "Glow" } } });
  await toCompanies(page);
  await box(page).pressSequentially("glow");
  const { pair } = await pairShown(opts(page), "Glow");
  await press(page, pair.filter({ hasText: "glowing.com" }), info);
  await finish(page);
  expect(page.asked[0].target.company, "the writer reads the name").toBe("Glow");
  expect(page.asked[0].target.n).toBe(0);
  // the writing line: looked up on the web, by its name (finding 7)
  await expect(page.locator("#ic-log")).toContainText(Copy.fill(L.writing.research, { companies: "Glow" }));
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  // (a) the tree keeps the kept string, which names no posting (the card's postings read nothing of glow.io)
  expect((await kept(page, "open.tree")).company).toBe("Glow (glowing.com)");
  // (b) home's Who to meet carries the kept company; the box keeps it, the searches use the name without the hint
  const people = page.locator('a[href^="#/network"]').first();
  await expect(people).toHaveAttribute("href", /target=Glow\+%28glowing\.com%29/);
  // (d) Ask: the goal's company goes as its words; the router's "Glow" comes back as the company kept
  await page.click("#ask-btn"); await page.fill("#ask-q", "who should I meet at my company"); await page.press("#ask-q", "Enter");
  await expect(page.locator("#ask-go")).toBeVisible();
  expect(page.askBodies[0].ctx.company).toBe("Glow");
  await page.click("#ask-go");
  await expect.poll(() => new URL(page.url()).hash).toContain("target=Glow+%28glowing.com%29");
  await page.locator("#main #nw-prep").waitFor();
  await expect(page.locator("#main #nw-target input")).toHaveValue("Glow (glowing.com)");
  const links = await page.locator("#main #nw-prep a[href*='linkedin']").evaluateAll(as => as.map(a => decodeURIComponent(a.getAttribute("href"))));
  expect(links.length).toBeGreaterThan(0);
  for (const h of links) expect(h, "a search names the company, never the hint (finding 5)").not.toMatch(/glowing\.com|Glow \(glowing/);
  expect(links.some(h => /keywords=Glow\b/.test(h)), "the searches name Glow").toBe(true);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("(c) a thread made again from the projects keeps the kept company: the next update reads none of the namesake's postings", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toCompanies(page);
  await box(page).pressSequentially("glow");
  const { pair } = await pairShown(opts(page), "Glow");
  await press(page, pair.filter({ hasText: "glowing.com" }), info);
  await finish(page);
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  // the kept thread gone (a second tab's, a cleared key): the sidebar's thread is made from the tree (chatSeed)
  await page.evaluate(() => localStorage.removeItem("open.thread"));
  await page.reload();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await page.locator("#fd-goal-change").click();
  await expect(side(page)).toBeVisible();
  await expect(side(page).locator("#ans-companies-v")).toHaveText("Glow");
  await side(page).locator("#ans-companies-btn").click();
  const input = side(page).locator("#ans-co-in");
  await input.pressSequentially("trader joes"); await input.press("Enter");
  await side(page).locator("#ans-update").click();
  await expect.poll(() => page.asked.length).toBe(2);
  expect(page.asked[1].target.companies[0]).toEqual({ company: "Glow", n: 0 });
  expect((await kept(page, "open.tree")).target.companies[0].company).toBe("Glow (glowing.com)");
});

test("the chat: a picked name with a comma is one company (finding 3)", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toCompanies(page);
  await box(page).pressSequentially("clayton dubilier");
  const o = opts(page).filter({ hasText: "Clayton, Dubilier" });
  await expect(o).toHaveCount(1, { timeout: 15_000 });
  await press(page, o, info);
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  expect((await kept(page, "open.thread")).answers.companies).toEqual(["Clayton, Dubilier & Rice"]);
});

test("Find jobs: a whole name typed in another case takes the file's spelling; the box has a visible label (findings 9, 10)", async ({ visitor }, info) => {
  const page = await jobs(visitor, info);
  const input = page.locator("#jco-q");
  await expect(page.locator('label[for="jco-q"]')).toBeVisible();
  await expect(input).toHaveAttribute("aria-controls", "jco-list");
  await expect(page.locator("#jco-list")).toHaveCount(1);
  await input.scrollIntoViewIfNeeded(); await input.click();
  await input.pressSequentially("NETFLIX"); await input.press("Enter");
  await expect.poll(() => new URL(page.url()).hash).toContain("company=Netflix");
  await expect(page.locator(".jempty")).toHaveCount(0);
  // a part of a name is kept as typed: the honest empty state
  await page.locator("#jactive [data-remove=company]").click();
  await input.click(); await input.pressSequentially("netfl"); await input.press("Enter");
  await expect(page.locator(".jempty")).toBeVisible();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
