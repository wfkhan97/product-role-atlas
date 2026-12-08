// The room's findings (2026-12-08, feat/room-findings; PLAN.md "The room's findings"), with web/config.js as it ships
// (the fixture's `shipped`) and an off case set in the page (setFlags). /api/open is stubbed and every call to it counted
// (page.asked); every other /api/* answers 503, /api/infer held where a test needs the resume's read to last. No model
// is called. Each test runs as a phone (390) and a desktop (set to 1440 here); axe in the light and the dark theme.
//   COMPANY_SPLIT_ENABLED     several companies in one entry of the chat become chips, free typing stays one
//   RESUME_READ_LINE_ENABLED  the chat says the resume is being read for as long as the read lasts
//   ANSWERS_SIDEBAR_ENABLED   "Change" opens every answer in the right sidebar; no write unless "Update my projects"
//                             is pressed and an answer that needs one changed (the same role again is none); × and
//                             Escape change nothing; where to share applies at once; the old set goes to Previously
//                             generated; #/map/find/<step> with projects ready opens the sidebar, not the chat
//   CARD_ADJUST_ENABLED       "Make adjustments" on every card opens the panel with the cursor in its box
//   OPEN_FOCUS_ENABLED        the reason of "These don't suit me" is the focus: a tag over the cards, sent again
//   PROJECT_SKETCH_ENABLED    a drawing on each card (hidden from a screen reader), a named one in the panel
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, L = FD.intake, AN = FD.answers, P = Copy.map.open.projects;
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

// web/config.js as shipped; `flags` over it in the page; page.asked: every /api/open body. `infer`: a promise /api/infer
// waits on (the resume's read), else it answers 503 at once
async function open(visitor, info, { answer = (b, n) => ok(n === 1 ? SET1 : SET2), flags = null, infer = null, storage = {}, hash = "#/map" } = {}) {
  const page = await visitor.open({ storage: { "door.where": "", ...storage }, intake: false, shipped: true });
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1440, height: 900 });
  page.asked = [];
  const ctx = page.context();
  if (flags) await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p === "/api/infer" && infer) await infer;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" }).catch(() => { });
    const body = r.request().postDataJSON(); page.asked.push(body);
    const a = answer(body, page.asked.length);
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
const side = page => page.locator("#pj-answers");
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => `${v.id}: ${v.nodes.map(n => n.target.join(" ")).slice(0, 3).join(", ")}`);
// axe in the light theme and the dark one (the page follows the device's; the colours' transitions end first)
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
async function toResume(page, companies = []) {
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  for (const c of companies) { await box(page).fill(c); await box(page).press("Enter"); }
  await sendBtn(page).click();
  await expect(asked(page, L.resume.q)).toBeVisible();
}
async function toProjects(page, companies = ["Adobe"]) {
  await toResume(page, companies);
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
  await page.locator(".ic-ready a.btn").click();
  await expect(titles(page)).toHaveText(SET1.map(p => p.title));
  expect(page.asked.length).toBe(1);
}
// "Change" over the cards: the sidebar with every answer
async function change(page) {
  await page.locator("#fd-goal-change").click();
  await expect(side(page)).toBeVisible();
  await expect(side(page).locator(".sidebar-title")).toHaveText(AN.title);
}

// ---------- item 1: several companies in one entry ----------
test("companies: one entry with three names becomes three chips and the mock's line; free typing stays one name", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  await box(page).fill("Microsoft, Spotify and Book of the Month"); await box(page).press("Enter");
  const bot = page.locator("#ic-log .msg.bot", { has: page.locator(".msg-title", { hasText: L.companies.q }) });
  await expect(bot.locator(".chip-pick")).toHaveCount(3);
  await expect(bot).toContainText(L.companies.splitThree);
  for (const n of ["Microsoft", "Spotify", "Book of the Month"]) await expect(bot.locator(".chip-pick", { hasText: n })).toHaveCount(1);
  // remove all three, then two free names, each taken as typed
  for (let i = 0; i < 3; i++) await bot.locator(".chip-x").first().click();
  await expect(bot.locator(".chip-pick")).toHaveCount(0);
  for (const n of ["book of the month", "trader joes"]) { await box(page).fill(n); await box(page).press("Enter"); }
  await expect(bot.locator(".chip-pick")).toHaveText(["book of the month", "trader joes"].map(n => new RegExp(n)));
  await expect(bot).not.toContainText(L.companies.splitTwo);
  // more than the step takes: the first and one line naming the rest
  await box(page).fill("Stripe, Amex"); await box(page).press("Enter");
  await expect(bot.locator(".chip-pick")).toHaveCount(3);
  await expect(bot).toContainText(Copy.fill(L.companies.over, { names: "Amex" }));
  await axeBoth(page, "companies split");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("COMPANY_SPLIT_ENABLED off: the entry is one chip, as before", async ({ visitor }, info) => {
  const page = await open(visitor, info, { flags: { COMPANY_SPLIT_ENABLED: false } });
  await chip(page, "Product Marketing Manager").click();
  await box(page).fill("Microsoft, Spotify"); await box(page).press("Enter");
  const bot = page.locator("#ic-log .msg.bot", { has: page.locator(".msg-title", { hasText: L.companies.q }) });
  await expect(bot.locator(".chip-pick")).toHaveCount(1);
  await expect(bot.locator(".chip-pick")).toContainText("Microsoft, Spotify");
});

// ---------- item 7: the chat says the resume is being read ----------
test("resume: while it is read the thread says so in GradBuddy's line; the line goes when the read ends", async ({ visitor }, info) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, info, { infer: hold });
  await toResume(page);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  const line = page.locator("#ic-reading");
  await expect(line).toBeVisible();
  await expect(line).toContainText(Copy.fill(L.resume.reading, { name: "resume.txt" }));
  await expect(line).toContainText("GradBuddy:");   // who speaks, said
  await axeBoth(page, "resume reading");
  release();
  await expect(asked(page, L.extras.q)).toBeVisible();
  await expect(line).toHaveCount(0);
});

test("RESUME_READ_LINE_ENABLED off: no line while the resume is read, as before", async ({ visitor }, info) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, info, { infer: hold, flags: { RESUME_READ_LINE_ENABLED: false } });
  await toResume(page);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await page.waitForTimeout(600);
  await expect(page.locator("#ic-reading")).toHaveCount(0);
  release();
  await expect(asked(page, L.extras.q)).toBeVisible();
});

// ---------- item 2: every answer in the sidebar; no write unless Update, and none when nothing changed ----------
test("Change opens every answer in the sidebar; Escape, × and Close change nothing; the same role, or nothing, writes nothing", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  const before = await kept(page, "open.thread");
  await change(page);
  for (const k of ["role", "companies", "resume", "extras", "code", "tools", "share"]) await expect(side(page).locator(`#ans-${k}-l`)).toHaveText(AN.labels[k]);
  await expect(side(page).locator("#ans-role-v")).toHaveText("Product Marketing Manager");
  await expect(side(page).locator("#ans-companies-v")).toHaveText("Adobe");
  await expect(side(page).locator("#ans-update")).toHaveText(AN.update);
  await expect(side(page)).toContainText(AN.updateLead);
  await axeBoth(page, "answers sidebar");
  // Escape: closed, nothing changed, nothing written
  await side(page).locator("#ans-code-btn").click();
  await side(page).locator(`input[name="ans-code"][value="write_code"]`).check();
  await page.keyboard.press("Escape");
  await expect(side(page)).toBeHidden();
  expect((await kept(page, "open.thread")).answers).toEqual(before.answers);
  // the × and "Close without changing anything"
  for (const how of [".sidebar-x", "#ans-close"]) {
    await change(page);
    await side(page).locator("#ans-code-btn").click();
    await side(page).locator(`input[name="ans-code"][value="write_code"]`).check();
    await side(page).locator(how).click();
    await expect(side(page)).toBeHidden();
    expect((await kept(page, "open.thread")).answers.code).toBe("ai_tools");
  }
  // the same role picked again, then Update: a line, no write
  await change(page);
  await side(page).locator("#ans-role-btn").click();
  await side(page).locator("#ans-role-sel").selectOption("product.pm");
  await side(page).locator("#ans-role-sel").selectOption("pmm");
  await side(page).locator("#ans-update").click();
  await expect(side(page).locator("#ans-msg")).toHaveText(AN.nothing);
  // nothing touched at all: the same
  await page.waitForTimeout(400);
  expect(page.asked.length, "no write").toBe(1);
  await expect(titles(page)).toHaveText(SET1.map(p => p.title));
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("where to share applies at once with no write; a real change writes one new set on Update and the old set goes to Previously generated", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  await change(page);
  await side(page).locator("#ans-share-btn").click();
  await side(page).locator(`input[name="ans-share"][value="pdf"]`).check();
  await expect(side(page).locator("#ans-share-line")).toHaveText(AN.shareSaved);
  await expect(side(page).locator("#ans-share-v")).toHaveText(L.share.options.pdf);
  expect((await kept(page, "open.thread")).answers.share).toBe("pdf");
  await page.waitForTimeout(300);
  expect(page.asked.length, "where to share: no write").toBe(1);
  // the companies: one entry, two names (the split), then Update
  await side(page).locator("#ans-companies-btn").click();
  await side(page).locator("#ans-co-in").fill("Spotify and Book of the Month");
  await side(page).locator("#ans-co-in").press("Enter");
  await expect(side(page).locator("#ans-companies-v")).toHaveText("Adobe, Spotify, Book of the Month");
  await expect(side(page).locator("#ans-companies-line")).toHaveText(L.companies.splitTwo);
  expect(page.asked.length, "editing writes nothing").toBe(1);
  await side(page).locator("#ans-update").click();
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  expect(page.asked.length, "one write").toBe(2);
  expect(page.asked[1].target && (page.asked[1].target.companies || []).map(c => c.company)).toEqual(["Adobe", "Spotify", "Book of the Month"]);
  await expect(page.locator("#pj-sets summary")).toHaveText(P.previousOne);
  expect((await kept(page, "open.thread")).answers.companies).toEqual(["Adobe", "Spotify", "Book of the Month"]);
  await page.waitForTimeout(400);
  expect(page.asked.length, "and no second write").toBe(2);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("with projects ready, #/map/find/<step> opens the sidebar on that answer, not the chat, and writes nothing", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  await page.evaluate(() => { location.hash = "#/map/find/tools"; });
  await expect(side(page)).toBeVisible();
  await expect(side(page).locator("#ans-tools-ed")).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/home");
  await page.waitForTimeout(400);
  expect(page.asked.length).toBe(1);
});

test("keyboard: Change by Enter, Tab into an answer, Escape closes and the focus goes back to Change", async ({ visitor }, info) => {
  test.skip(info.project.name === "phone", "once, on a desktop");
  const page = await open(visitor, info);
  await toProjects(page);
  await page.locator("#fd-goal-change").focus();
  await page.keyboard.press("Enter");
  await expect(side(page)).toBeVisible();
  await expect(side(page).locator(".sidebar-title")).toBeFocused();
  // Tab reaches the first answer's Change, which opens its editor in place
  for (let i = 0; i < 6 && !(await side(page).locator("#ans-role-btn").evaluate(e => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(side(page).locator("#ans-role-btn")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(side(page).locator("#ans-role-btn")).toHaveAttribute("aria-expanded", "true");
  await expect(side(page).locator("#ans-role-sel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(side(page)).toBeHidden();
  await expect(page.locator("#fd-goal-change")).toBeFocused();
  expect(page.asked.length).toBe(1);
});

test("ANSWERS_SIDEBAR_ENABLED off: Change goes to the chat on the role, as before", async ({ visitor }, info) => {
  const page = await open(visitor, info, { flags: { ANSWERS_SIDEBAR_ENABLED: false } });
  await toProjects(page);
  await page.locator("#fd-goal-change").click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/map/find");
  await expect(side(page)).toHaveCount(0);
});

// ---------- items 3, 4 and 6 on the cards ----------
test("each card: its sketch hidden from a screen reader, its kind in words, Explore and Make adjustments; the panel opens with the cursor in the box", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  const card = page.locator("#pj-row .pj-card").first();
  await expect(card.locator(".sk-card")).toHaveAttribute("aria-hidden", "true");
  await expect(card.locator(".pj-kind")).toHaveText(Copy.map.open.examples.artifacts.deck_prototype);
  await expect(page.locator("#pj-row [data-adjust]")).toHaveCount(3);
  await expect(card.locator("[data-adjust]")).toHaveText(P.makeAdjust);
  await card.locator("[data-adjust]").click();
  const panel = page.locator("#pj-side");
  await expect(panel).toBeVisible();
  await expect(page.locator("#pj-adj")).toBeFocused();
  await expect(page.locator("#pj-adj-l")).toHaveText(P.adjustAsk);
  // the box first, then "What it could look like" and its one named image
  await expect(panel.locator(".sidebar-body > :first-child")).toHaveId("pj-adjust");
  await expect(panel.locator("h3", { hasText: P.sketch.heading })).toBeVisible();
  const img = panel.locator(".sk-side[role=img]");
  await expect(img).toHaveAttribute("aria-label", /^A sketch of a deck or prototype, with Title, The problem/);
  await axeBoth(page, "make adjustments");
  await page.keyboard.press("Escape");
  await expect(card.locator("[data-adjust]")).toBeFocused();
  expect(page.asked.length, "opening writes nothing").toBe(1);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("These don't suit me: the reason is the focus tag over the cards and is sent with the next write; the box starts empty", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  await page.click("#pj-none-open");
  await page.fill("#pj-fb", "consumer onboarding");
  await page.click("#pj-rewrite");
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  expect(page.asked[1].focus).toBe("consumer onboarding");
  await expect(page.locator("#fd-goal-focus")).toContainText(Copy.fill(FD.home.focusTag, { focus: "consumer onboarding" }));
  await page.click("#pj-none-open");
  await expect(page.locator("#pj-fb")).toHaveValue("");
  // the next write carries it again: an adjust
  await page.locator("#pj-row [data-adjust]").first().click();
  await page.fill("#pj-adj", "Use PowerPoint.");
  await page.click("#pj-adj-go");
  await expect.poll(() => page.asked.length).toBe(3);
  expect(page.asked[2].mode).toBe("adjust");
  expect(page.asked[2].focus).toBe("consumer onboarding");
  await axeBoth(page, "focus tag");
});

test("the flags off: no sketch, no Make adjustments, the reason in feedback once and no tag", async ({ visitor }, info) => {
  const page = await open(visitor, info, { flags: { PROJECT_SKETCH_ENABLED: false, CARD_ADJUST_ENABLED: false, OPEN_FOCUS_ENABLED: false } });
  await toProjects(page);
  await expect(page.locator(".sk")).toHaveCount(0);
  await expect(page.locator("[data-adjust]")).toHaveCount(0);
  await page.click("#pj-none-open");
  await page.fill("#pj-fb", "consumer onboarding");
  await page.click("#pj-rewrite");
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  expect(page.asked[1].feedback).toBe("consumer onboarding");
  expect("focus" in page.asked[1]).toBe(false);
  await expect(page.locator("#fd-goal-focus")).toHaveCount(0);
});

// ---------- the review of 2026-12-08 ----------
const RESUME = JSON.stringify({ text: TEXT, name: "resume.txt", words: TEXT.split(/\s+/).length });
const treeWithEmail = () => JSON.stringify({ ...JSON.parse(HELD_TREE), email: EMAIL });
const heldTitles = () => JSON.parse(HELD_TREE).cards.map(c => c.title);

test("review 2: in the real chat, \"Barnes and Noble\" splits with \"Keep … as one name\", which puts it back whole; \"Johnson and Johnson\" never splits", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await chip(page, "Product Marketing Manager").click();
  await box(page).fill("Barnes and Noble"); await box(page).press("Enter");
  const bot = page.locator("#ic-log .msg.bot", { has: page.locator(".msg-title", { hasText: L.companies.q }) });
  await expect(bot.locator(".chip-pick")).toHaveCount(2);
  const keepOne = bot.locator("button", { hasText: Copy.fill(L.companies.keepOne, { text: "Barnes and Noble" }) });
  await expect(keepOne).toBeVisible();
  await keepOne.click();
  await expect(bot.locator(".chip-pick")).toHaveCount(1);
  await expect(bot.locator(".chip-pick")).toContainText("Barnes and Noble");
  await bot.locator(".chip-x").click();
  await box(page).fill("Johnson and Johnson"); await box(page).press("Enter");
  await expect(bot.locator(".chip-pick")).toHaveCount(1);
  await expect(bot.locator(".chip-pick")).toContainText(/Johnson (and|&) Johnson/);   // the postings' own spelling when they hold it
});

// review 3: projects held with no ready thread kept: a tree from the questions of before, or a second browser (the
// same storage: open.thread is this browser's only and never synced)
test("review 3, projects with no thread kept (the questions of before, a second browser): Change opens the sidebar; nothing is written without the press", async ({ visitor }, info) => {
  const page = await open(visitor, info, { storage: { "open.tree": treeWithEmail(), resume: RESUME }, hash: "#/home", answer: () => ok(SET2) });
  await expect(titles(page)).toHaveText(heldTitles());
  await page.locator("#fd-goal-change").click();
  await expect(side(page)).toBeVisible();
  await expect(side(page).locator("#ans-role-v")).toHaveText("Product Marketing Manager");
  await page.keyboard.press("Escape");
  await expect(side(page)).toBeHidden();
  await page.evaluate(() => { location.hash = "#/map/find/roles"; });
  await expect(side(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(page.asked.length, "no write").toBe(0);
  await side(page).locator("#ans-code-btn").click();
  await side(page).locator(`input[name="ans-code"][value="write_code"]`).check();
  await side(page).locator("#ans-update").click();
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  expect(page.asked.length, "one write, on the press").toBe(1);
  expect(page.asked[0].answers.tech).toBe("write_code");
});

test("review 3, a thread left mid-change in the chat: Change opens the sidebar, and nothing is written", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  await page.evaluate(() => { const t = JSON.parse(localStorage.getItem("open.thread")); Object.assign(t, { phase: "intake", changing: "role", before: { step: "role", answer: t.answers.role, status: "done" }, ready: null, writing: null }); localStorage.setItem("open.thread", JSON.stringify(t)); history.replaceState(null, "", "#/home"); });
  await page.reload();
  await expect(titles(page)).toHaveText(SET1.map(p => p.title));
  await page.locator("#fd-goal-change").click();
  await expect(side(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(page.asked.length, "only the first write").toBe(1);
  expect((await kept(page, "open.thread")).phase).toBe("ready");
});

// review 4: a failed or refused Update leaves the set, the answers and the way back as they were
for (const [kind, reply, words] of [["a 500", { status: 500, body: {} }, P.failed], ["a refusal (400)", { status: 400, body: { error: "text_too_short" } }, FD.refused.short]]) {
  test(`review 4, ${kind} after Update: the three before stay with their answers, one line says so, Change opens the sidebar again`, async ({ visitor }, info) => {
    const page = await open(visitor, info, { answer: (b, n) => n === 1 ? ok(SET1) : reply });
    await toProjects(page);
    const before = await kept(page, "open.thread");
    await change(page);
    await side(page).locator("#ans-companies-btn").click();
    await side(page).locator("#ans-co-in").fill("Spotify"); await side(page).locator("#ans-co-in").press("Enter");
    await side(page).locator("#ans-update").click();
    await expect(page.locator("#ans-fail")).toContainText(words);
    await expect(titles(page)).toHaveText(SET1.map(p => p.title));
    expect(page.asked.length).toBe(2);
    expect((await kept(page, "open.thread")).answers).toEqual(before.answers);
    expect((await kept(page, "open.tree")).cards.map(c => c.title)).toEqual(SET1.map(p => p.title));
    await expect(page.locator("#ans-fail button")).toHaveCount(0);
    await page.locator("#ans-fail a").click();
    await expect(side(page)).toBeVisible();
    await expect(side(page).locator("#ans-companies-v")).toHaveText("Adobe");
    await page.waitForTimeout(400);
    expect(page.asked.length, "nothing more without the press").toBe(2);
  });
}

test("review 10b: the focus tag's × removes the focus and writes nothing", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  await page.click("#pj-none-open"); await page.fill("#pj-fb", "consumer onboarding"); await page.click("#pj-rewrite");
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  await page.locator(`#fd-goal-focus button[aria-label="${FD.home.focusRemove}"]`).click();
  await expect(page.locator("#fd-goal-focus")).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(page.asked.length).toBe(2);
  expect((await kept(page, "open.tree")).focus).toBeUndefined();
});

test("review 6: the résumé row does not say new for the résumé on file", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await toProjects(page);
  await change(page);
  await expect(side(page).locator("#ans-resume-v")).toHaveText("resume.txt");
});
