// Milestone 3 of the owner's run-through (2026-12-06), with web/config.js exactly as it ships for the workshop of
// 2026-12-07 (the fixture's `shipped`: no flag set in the page, the five writer switches on, Ask on); a case of a flag's
// other state sets its flags in the page (setFlags) over the fixture's usual config: FRONT_DOOR_CHAT_ENABLED (the door of the Main mock and the browse-jobs greeting of
// Door-browse), CHAT_INTAKE_ENABLED (the intake as one thread with GradBuddy: the Chat-* mocks) and ASK_THREAD_ENABLED
// (Ask's panel with the setup chat: Projects-ask), then the five writer switches (three companies, a role in the
// person's words, the link reader, the company lookup, "Adjust this project") and the screens after the thread (These
// don't suit me, Explore, Build, Share). /api/open is stubbed with projects as the function returns them, /api/link and
// /api/ask per case, /api/infer and the rest answer 503, so no model is called. SHOTS=1 writes the owner's screenshots
// (1440 and 390, light and dark) to the run-through's reports folder.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe, pmmCompanies } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, L = FD.intake, K = FD.chat;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
const EMAIL = "ui-harness@gmail.com";
const SHOTS = process.env.SHOTS ? path.join(ROOT, "..", "..", "..", "data", "experiments", "scratch", "uat-2026-12-06-mocks", "reports", "shots") : null;
const BASE = { FRONT_DOOR_ENABLED: true, SIDE_MENU_ENABLED: true, ASK_ENABLED: false, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, UAT_COPY_ENABLED: true, UAT_LAYOUT_ENABLED: true, OPEN_EXTRAS_ENABLED: true, EXTRAS_IMAGE_ENABLED: false, OPEN_TARGET_ENABLED: true, FEEDBACK_PROMPT_ENABLED: false };
const ON = { ...BASE, FRONT_DOOR_CHAT_ENABLED: true, CHAT_INTAKE_ENABLED: true, ASK_THREAD_ENABLED: true };
const OFF = { ...BASE, FRONT_DOOR_CHAT_ENABLED: false, CHAT_INTAKE_ENABLED: false, ASK_THREAD_ENABLED: false };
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
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });

// `answer(body, n)`: the stub's reply to the nth write; `ask`: /api/ask's reply by sentence; `link`: /api/link's reply.
// page.asked: the /api/open bodies
// `flags` null (the default): web/config.js as shipped; an object: those flags set in the page over the fixture's config
async function open(visitor, hash, { storage = {}, answer = () => ok(SET1), flags = null, ask = {}, link = null } = {}) {
  const page = await visitor.open({ storage: { "door.where": "", ...storage }, intake: false, shipped: !flags });
  page.asked = [];
  const ctx = page.context();
  if (flags) await setFlags(ctx, flags);
  await ctx.addInitScript(() => { window.__copied = []; try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: t => { window.__copied.push(t); return Promise.resolve(); } } }); } catch { } });
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p === "/api/ask") { const a = ask[(r.request().postDataJSON() || {}).text]; return r.fulfill({ status: a ? a.status : 503, contentType: "application/json", body: JSON.stringify(a ? a.body : {}) }); }
    if (p === "/api/link" && link) return r.fulfill({ status: link.status || 200, contentType: "application/json", body: JSON.stringify(link.body) });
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
const log = page => page.locator("#ic-log");
const me = page => page.locator("#ic-log .msg.me .msg-body");
const box = page => page.locator("#ic-q");
const sendBtn = page => page.locator("#ic-send");
const asked = (page, text) => page.locator("#ic-log .msg.bot .msg-title", { hasText: text });
const chip = (page, name) => page.locator("#ic-log button.ic-chip:not([disabled])", { hasText: name });
const others = page => unexpected(page.consoleErrors).filter(e => !/Error: (open|adjust) (429|500)|status of (429|500)/.test(e.text));
const resumeFile = { name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from(TEXT) };
const shot = async (page, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const w = page.viewportSize().width;
  for (const theme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: theme });
    await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
    await page.waitForTimeout(600);   // the colours' transitions end
    await page.screenshot({ path: path.join(SHOTS, `m3_${name}_${w >= 1000 ? 1440 : 390}_${theme}.png`), fullPage: true });
  }
  await page.evaluate(() => { delete document.documentElement.dataset.theme; });
};
// the thread to the step named, by the shortest answers: a role chip, no company, the resume as a file, no extras
async function toResume(page) {
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  await sendBtn(page).click();
  await expect(asked(page, L.resume.q)).toBeVisible();
}
async function toCode(page) {
  await toResume(page);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await expect(asked(page, L.extras.q)).toBeVisible();
  await sendBtn(page).click();
  await expect(asked(page, L.code.q)).toBeVisible();
}
// the whole thread, the shortest way, to "Your projects are ready", then See my projects
async function toProjects(page) {
  await toEmail(page);
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
}
async function toEmail(page) {
  await toCode(page);
  await chip(page, L.code.options.ai_tools).click();
  await expect(asked(page, L.tools.q)).toBeVisible();
  await sendBtn(page).click();
  await chip(page, "LinkedIn").click();
  await expect(asked(page, L.email.q)).toBeVisible();
}

// ---------- A. the door ----------
test("door: centered, two buttons, the line under them; Just browse jobs opens the greeting and shows it is chosen; an example asks Ask's router; with the router down, Search jobs for these words", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await expect(page.locator("#fd-door-h")).toHaveText(FD.door.headline);
  await expect(page.locator(".fdc-lead")).toHaveText(K.lead);
  await expect(page.locator("#fd-start")).toHaveText(FD.door.start);
  await expect(page.locator("#fd-browse")).toHaveText(new RegExp(FD.door.browse));
  await expect(page.locator(".fdc-time")).toHaveText(K.time);
  await expect(page.locator("#pj-shelf-h")).toHaveText(FD.door.examples);
  await expect(page.locator("#fdc-browse")).toBeHidden();
  expect(await axe(page, "door")).toEqual([]);
  await page.click("#fd-browse");
  await expect(page.locator("#fd-browse")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#fd-browse .fdc-mark")).toBeVisible();   // not by colour alone
  await expect(page.locator("#fdc-browse")).toBeVisible();
  await expect(page.locator("#fdc-browse")).toContainText(K.browse.hi);
  await expect(page.locator("#fdc-browse")).toContainText(K.browse.line);
  await expect(page.locator("#fdc-browse")).toContainText(K.browse.tryThese);
  await expect(page.locator("#fdc-browse .ask-ex-b")).toHaveText(K.browse.examples);
  await expect(page.locator("#fdc-ask-send")).toHaveText(K.browse.find);
  await expect(page.locator("#fdc-ask-q")).toBeFocused();
  await expect(page.locator(".fdc-lead")).toBeHidden();
  await expect(page.locator("#pj-shelf")).toBeHidden();
  await expect(page.locator("#fdc-all")).toHaveText(K.browse.all);
  expect(await axe(page, "door, browse")).toEqual([]);
  await page.locator("#fdc-browse .ask-ex-b").first().click();
  const fallback = page.locator("#fdc-browse a", { hasText: FD.ask.fallback });
  await expect(fallback).toBeVisible();   // /api/ask answers 503 here: the words go to Browse jobs
  await fallback.click();
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#\/jobs\?q=PM/);
  expect(others(page)).toEqual([]);
});

test("door with Ask on: the greeting's box is Ask's router (an example asks it; Go there goes); the flags off: the door of before", async ({ visitor }) => {
  const page = await open(visitor, "#/", { ask: { [K.browse.examples[1]]: { status: 200, body: { screen: "jobs", slots: { role: "data analyst", remote: true, new_grad: true } } } } });
  await page.click("#fd-browse");
  await expect(page.locator("#fdc-ask-q")).toBeFocused();
  await page.locator("#fdc-browse .ask-ex-b", { hasText: K.browse.examples[1] }).click();
  await expect(page.locator("#fdc-ask-go")).toBeVisible();
  await page.click("#fdc-ask-go");
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#\/jobs\?/);
  const old = await open(visitor, "#/", { flags: OFF });
  await expect(old.locator("#fd-door-h")).toHaveText(FD.door.headline);
  await expect(old.locator(".fdc-hero")).toHaveCount(0);
  await expect(old.locator("a#fd-browse")).toHaveAttribute("href", "#/jobs");
  await old.click("#fd-start");
  await expect(old.locator(".sp-ask").first()).toBeVisible();   // the three questions of before
  await expect(old.locator("#ic")).toHaveCount(0);
});

// ---------- B. the intake ----------
test("the whole intake: role by chip, a company, resume by file, extras, code, tools, share, email; the writing message and the wait card, then ready; the request has today's fields; the menu and Ask come back", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/", { answer: () => ({ ...ok(SET1), hold }) });
  await page.click("#fd-start");
  await expect(page.locator("#ic")).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/map/find");
  await expect(page.locator(".ask-btn")).toBeHidden();
  if (page.viewportSize().width >= 1024) await expect(page.locator("body")).toHaveClass(/fd-folded/);
  await expect(log(page)).toContainText(L.greeting);
  await expect(asked(page, L.role.q)).toBeVisible();
  await expect(log(page)).toContainText(L.role.lead);
  expect(await axe(page, "role")).toEqual([]);
  await chip(page, "Product Marketing Manager").click();
  await expect(me(page).first()).toContainText("Product Marketing Manager");
  await expect(asked(page, L.companies.q)).toBeVisible();
  await expect(box(page)).toBeFocused();
  await box(page).fill("Acme Research Labs");
  await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  await expect(page.locator("#ic-log")).toContainText(Copy.fill(L.companies.more, { n: 2 }));   // up to three (OPEN_COMPANIES_ENABLED)
  await expect(page.locator("#ic-log .chip-pick")).toContainText(L.companies.research);   // no posting here (COMPANY_LOOKUP_ENABLED)
  await sendBtn(page).click();
  await expect(asked(page, L.resume.q)).toBeVisible();
  await expect(page.locator("#ic-log summary", { hasText: L.resume.fold })).toBeVisible();
  expect(await axe(page, "resume")).toEqual([]);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await expect(asked(page, L.extras.q)).toBeVisible();
  await expect(page.locator("#ic-log .msg.me", { hasText: "resume.txt" })).toBeVisible();
  // more about you: the prompt card first, then the files; a file added, then notes in the box
  const order = await page.locator("#ic-log .ic-now .msg-body").evaluate(b => [...b.querySelectorAll(".ic-prompt, .ic-row .btn")].map(x => x.className));
  expect(order[0]).toMatch(/ic-prompt/);
  await page.locator("#ic-file-x").setInputFiles({ name: "MBA elevator pitch.txt", mimeType: "text/plain", buffer: Buffer.from("I led a pricing study for a startup and wrote its launch memo. ".repeat(5)) });
  await expect(page.locator("#ic-log .ic-item")).toContainText("MBA elevator pitch.txt");
  await expect(page.locator("#ic-log .ic-item")).toContainText("characters");
  await expect(page.locator("#ic-log button", { hasText: L.extras.addLink })).toBeVisible();   // LINK_READER_ENABLED
  await box(page).fill("I care about legal tech and I host a podcast on AI.");
  expect(await axe(page, "extras")).toEqual([]);
  await sendBtn(page).click();
  await expect(asked(page, L.code.q)).toBeVisible();
  await chip(page, L.code.options.ai_tools).click();
  await expect(asked(page, L.tools.q)).toBeVisible();
  await chip(page, "Claude").click();
  await expect(page.locator("#ic-log button.ic-chip", { hasText: "Claude" })).toHaveAttribute("aria-pressed", "true");
  await chip(page, "PowerPoint").click();
  await chip(page, L.tools.yes).click();
  await sendBtn(page).click();
  await expect(me(page).filter({ hasText: "Claude, PowerPoint. Open to a new tool." })).toHaveCount(1);
  await expect(asked(page, L.share.q)).toBeVisible();
  await chip(page, "LinkedIn").click();
  await expect(asked(page, L.email.q)).toBeVisible();
  await expect(sendBtn(page)).toHaveText(L.email.write);
  await expect(box(page)).toHaveAttribute("type", "email");
  await box(page).fill(EMAIL);
  await box(page).press("Enter");
  // the writing message, its steps folded open, and the wait card
  await expect(asked(page, L.writing.title)).toBeVisible();
  await expect(page.locator(".ic-steps")).toHaveAttribute("open", "");
  await expect(page.locator(".ic-steps .stepline")).toHaveCount(4);
  await expect(page.locator(".ic-steps .stepline.running")).toContainText(L.writing.write);
  await expect(page.locator(".ic-steps .stepline.running .stepline-s")).toHaveText(L.writing.now);
  await expect(page.locator(".ic-wait")).toBeVisible();
  await expect(page.locator(".ic-wait h2")).toHaveText(L.wait.title);
  await expect(page.locator(".ic-wait a[target=_blank]")).toHaveCount(2);
  await expect(page.locator(".ask-btn")).toBeHidden();
  expect(await axe(page, "writing")).toEqual([]);
  expect(page.asked.length).toBe(1);
  const b = page.asked[0];
  expect(Object.keys(b).sort()).toEqual(["answers", "email", "extras", "posting", "roles", "target", "text"].sort());
  expect(b.email).toBe(EMAIL); expect(b.roles).toEqual(["pmm"]); expect(b.text).toContain(TEXT.slice(0, 40));
  expect(b.answers.tech).toBe("ai_tools"); expect(b.answers.own_tools).toBe("Claude, PowerPoint"); expect(b.answers.try_new).toBe(true);
  expect(b.answers.places).toEqual(["linkedin"]);
  expect(b.extras).toContain("legal tech"); expect(b.extras).toContain("pricing study");
  expect(b.target).toEqual({ company: "Acme Research Labs", n: 0 });   // no posting in reach: n 0; one company: no companies; a role chip: no role_label
  release();
  await expect(page.locator(".ic-ready")).toBeVisible();
  await expect(page.locator(".ic-wait")).toHaveCount(0);
  await expect(log(page)).toContainText(L.ready.title);
  await expect(page.locator(".ic-titles li")).toHaveCount(3);
  await expect(page.locator(".ic-titles li").first()).toContainText(Copy.map.open.projects.levelsUat.beginner);
  await expect(page.locator(".ic-titles li").nth(2)).toContainText(Copy.map.open.projects.levelsUat.intermediate);
  await expect(page.locator(".ic-steps summary")).toHaveText(/^Wrote three projects in \d/);
  await expect(page.locator(".ic-steps")).not.toHaveAttribute("open", "");
  await expect(log(page)).toContainText(L.ready.foot);
  await expect(page.locator(".ask-btn")).toBeVisible();
  await expect(page.locator(".ic-ready a.btn")).toBeFocused();
  expect(await axe(page, "ready")).toEqual([]);
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator("#fd-tune")).toHaveCount(0);   // tools and share were asked in the thread
  // C. Ask's panel: the setup chat folded, then GradBuddy's line; Ask routes only
  await page.click(".ask-btn");
  await expect(page.locator("#ask-setup summary")).toHaveText(/^Your setup chat · \d+ messages$/);
  await expect(page.locator("#ask-setup")).not.toHaveAttribute("open", "");
  await expect(page.locator("#ask-ready")).toHaveText(K.ready);
  await expect(page.locator("#ask-lead")).toBeHidden();
  await page.locator("#ask-setup summary").click();
  await expect(page.locator("#ask-setup .msg.me", { hasText: "Product Marketing Manager" })).toBeVisible();
  await expect(page.locator("#ask-setup button")).toHaveCount(0);   // read only
  expect(await axe(page, "ask panel")).toEqual([]);
  expect(others(page)).toEqual([]);
});

test("a typed role: one the atlas has is taken; other words show the closest roles, the fields and Keep (OPEN_ROLE_LABEL_ENABLED); Keep sends role_label and the projects page's goal says the words; the switch off, no Keep", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await expect(asked(page, L.role.q)).toBeVisible();
  await box(page).fill("Product Marketing Manager");
  await box(page).press("Enter");
  await expect(asked(page, L.companies.q)).toBeVisible();
  const p3 = await open(visitor, "#/map");
  await expect(asked(p3, L.role.q)).toBeVisible();
  await box(p3).fill("Community marketing lead at a startup");
  await box(p3).press("Enter");
  await expect(p3.locator("#ic-log")).toContainText(Copy.fill(L.closest.lead, { words: "Community marketing lead" }));
  await expect(p3.locator("#ic-log")).toContainText(L.closest.byField);
  await expect(p3.locator("#ic-log button", { hasText: /^See all \d+ fields$/ })).toBeVisible();
  expect(await axe(p3, "closest roles")).toEqual([]);
  await chip(p3, "Keep \"Community marketing lead\"").click();
  await expect(me(p3).filter({ hasText: /^You: Community marketing lead$/ })).toHaveCount(1);
  await sendBtn(p3).click();   // no company
  await p3.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(p3).click();   // no extras
  await chip(p3, L.code.options.no_code).click();
  await sendBtn(p3).click();   // no tools
  await chip(p3, "Not sure yet").click();
  await box(p3).fill(EMAIL); await box(p3).press("Enter");
  await expect(p3.locator(".ic-ready")).toBeVisible();
  await expect(p3.locator(".ic-ready")).toContainText(Copy.fill(L.ready.head, { role: "Community marketing lead" }));
  expect(p3.asked[0].role_label).toBe("Community marketing lead");
  expect(p3.asked[0].roles.length).toBe(1);
  await p3.locator(".ic-ready a.btn").click();
  await expect(p3.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(p3.locator("#fd-goal .fd-chip").first()).toHaveText("Community marketing lead");   // the tag in the person's words
  // the switch off (set in the page): no Keep, and no role_label
  const p2 = await open(visitor, "#/map", { flags: { ...ON, OPEN_ROLE_LABEL_ENABLED: false } });
  await expect(asked(p2, L.role.q)).toBeVisible();
  await box(p2).fill("Community marketing lead at a startup");
  await sendBtn(p2).click();
  await expect(p2.locator("#ic-log")).toContainText(Copy.fill(L.closest.lead, { words: "Community marketing lead" }));
  await expect(p2.locator("#ic-log", { hasText: "Keep \"Community marketing lead\"" })).toHaveCount(0);
  expect(others(p3)).toEqual([]);
});

test("Not sure yet, both ways: explore by typed words and a field; recommend from the resume", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await page.locator("#ic-log button", { hasText: L.role.notSure }).click();
  await expect(page.locator("#ic-log")).toContainText(L.notsure.lead);
  await expect(page.locator(".ic-card", { hasText: L.notsure.explore })).toBeVisible();
  await page.locator(".ic-card", { hasText: L.notsure.explore }).click();
  await expect(page.locator(".ic-card", { hasText: L.notsure.explore })).toHaveAttribute("aria-pressed", "true");
  await box(page).fill("marketing");
  await box(page).press("Enter");
  await expect(page.locator("#ic-log")).toContainText(L.closest.byField);
  await page.locator("#ic-log button", { hasText: /^See all \d+ fields$/ }).click();
  await page.locator(".ic-card", { hasText: "Product" }).first().click();
  await expect(page.locator(".ic-mod .msg-mod-title")).toBeVisible();
  await page.locator(".ic-mod button.ic-chip").first().click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  // the resume way: the resume asked inside the role step, then roles named from it
  const p2 = await open(visitor, "#/map");
  await p2.locator("#ic-log button", { hasText: L.role.notSure }).click();
  await p2.locator(".ic-card", { hasText: L.notsure.resume }).click();
  await expect(asked(p2, L.resume.q)).toBeVisible();
  await p2.locator("#ic-file-resume").setInputFiles(resumeFile);
  await expect(p2.locator("#ic-log")).toContainText(L.notsure.recs, { timeout: 20000 });
  const rec = p2.locator("#ic-log .msg.bot", { hasText: L.notsure.recs }).locator("button.ic-chip").first();
  const name = await rec.innerText();
  await rec.click();
  await expect(asked(p2, L.companies.q)).toBeVisible();
  await expect(me(p2).filter({ hasText: name.replace("✓", "").trim() })).toHaveCount(1);
  await sendBtn(p2).click();
  await expect(asked(p2, L.extras.q)).toBeVisible();   // the resume is not asked again
});

test("companies, as shipped: three, two with open postings here and one not in the data; the one says I will research this one; target.companies carries each, the unknown one with n 0; zero companies sends no target; the switch off, one", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  await expect(log(page)).toContainText(L.companies.lead);
  for (const c of ["Intuit", "Salesforce", "Zebracorn Unknown Studio"]) { await box(page).fill(c); await box(page).press("Enter"); }
  const picks = page.locator("#ic-log .chip-pick");
  await expect(picks).toHaveCount(3);
  await expect(picks.filter({ hasText: "Zebracorn Unknown Studio" })).toContainText(L.companies.research);
  await expect(picks.filter({ hasText: "Intuit" })).not.toContainText(L.companies.research);
  await expect(picks.filter({ hasText: "Salesforce" })).not.toContainText(L.companies.research);
  await expect(page.locator("#ic-log")).toContainText(Copy.fill(L.companies.full, { max: 3 }));
  await expect(box(page)).toBeHidden();
  expect(await axe(page, "three companies")).toEqual([]);
  await sendBtn(page).click();
  await expect(me(page).filter({ hasText: "Intuit, Salesforce, Zebracorn Unknown Studio" })).toHaveCount(1);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(page).click();
  await chip(page, L.code.options.write_code).click();
  await sendBtn(page).click();
  await chip(page, "GitHub").click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-steps")).toContainText(Copy.fill(L.writing.research, { companies: "Zebracorn Unknown Studio" }));
  await expect(page.locator(".ic-ready")).toBeVisible();
  const t = page.asked[0].target;
  expect(t.company).toBe("Intuit");
  expect(t.companies.map(c => c.company)).toEqual(["Intuit", "Salesforce", "Zebracorn Unknown Studio"]);
  expect(t.companies[2]).toEqual({ company: "Zebracorn Unknown Studio", n: 0 });
  for (const c of t.companies.slice(0, 2)) if ("n" in c) expect(c.n).toBeGreaterThanOrEqual(0);
  expect(Array.isArray(page.asked[0].answers.places)).toBe(true);   // GitHub where the field has it (OpenFlow.answers keeps the field's own places)
  const p2 = await open(visitor, "#/map");
  await toEmail(p2);
  await box(p2).fill(EMAIL); await box(p2).press("Enter");
  await expect(p2.locator(".ic-ready")).toBeVisible();
  expect(p2.asked[0].target).toBeUndefined();
  // OPEN_COMPANIES_ENABLED off (set in the page): one company, the lead without "up to three"
  const p3 = await open(visitor, "#/map", { flags: { ...ON, OPEN_COMPANIES_ENABLED: false } });
  await chip(p3, "Product Marketing Manager").click();
  await box(p3).fill("Acme Research Labs"); await box(p3).press("Enter");
  await expect(p3.locator("#ic-log .chip-pick")).toHaveCount(1);
  await expect(p3.locator("#ic-log")).not.toContainText(L.companies.moreOne);
  expect(others(page)).toEqual([]);
});

test("resume by paste (the fold and the box write one draft); every code answer; Change re-asks that step alone", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await toResume(page);
  await page.locator("#ic-log summary", { hasText: L.resume.fold }).click();
  await page.locator(".ic-paste").fill("Short.");
  await expect(box(page)).toHaveValue("Short.");
  await sendBtn(page).click();
  await expect(page.locator("#ic-err")).toHaveText(/more characters/);
  await box(page).fill(TEXT.slice(0, 400));
  await sendBtn(page).click();
  await expect(me(page).filter({ hasText: L.resume.pasted })).toHaveCount(1);
  await sendBtn(page).click();
  for (const k of ["no_code", "ai_tools", "read_code", "write_code"]) {
    await chip(page, L.code.options[k]).click();
    const ans = page.locator("#ic-log .msg.me", { hasText: L.code.options[k] });
    await expect(ans).toHaveCount(1);
    if (k !== "write_code") await ans.locator(".msg-change").click();
  }
  await expect(asked(page, L.tools.q)).toBeVisible();
  // Change the role: only the role is asked again; the companies, resume and code stand
  await page.locator("#ic-log .msg.me", { hasText: "Product Marketing Manager" }).locator(".msg-change").click();
  await chip(page, "Product Manager").click();
  await expect(me(page).filter({ hasText: "Product Manager" })).not.toHaveCount(0);
  await expect(asked(page, L.tools.q)).toBeVisible();
  await expect(page.locator("#ic-log .msg.me", { hasText: L.resume.pasted })).toHaveCount(1);
});

test("a reload in the middle of the intake keeps every answer and the unsent text in the box; in the middle of the write it asks again and lands ready", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await toCode(page);
  await chip(page, L.code.options.read_code).click();
  await box(page).fill("Not sent yet");
  await page.reload();
  await expect(asked(page, L.tools.q)).toBeVisible();
  await expect(box(page)).toHaveValue("Not sent yet");
  await expect(me(page).filter({ hasText: L.code.options.read_code })).toHaveCount(1);
  await expect(me(page).filter({ hasText: "resume.txt" })).toHaveCount(1);
  // the write: held, the page reloaded, asked again, answered
  let n = 0; const never = new Promise(() => { });
  const p2 = await open(visitor, "#/map", { answer: () => (++n === 1 ? { ...ok(SET1), hold: never } : ok(SET1)) });
  await toEmail(p2);
  await box(p2).fill(EMAIL); await box(p2).press("Enter");
  await expect(p2.locator(".ic-steps")).toBeVisible();
  await expect.poll(() => p2.asked.length).toBe(1);
  await p2.reload();
  // back writing or ready, never at an empty thread: every answer is still there
  await expect(p2.locator(".ic-steps, .ic-ready").first()).toBeVisible();
  for (const a of ["Product Marketing Manager", "resume.txt", L.code.options.ai_tools, "LinkedIn", EMAIL]) await expect(me(p2).filter({ hasText: a })).toHaveCount(1);
  await expect(p2.locator(".ic-ready")).toBeVisible({ timeout: 20000 });
  expect(p2.asked.length).toBe(2);
  const [a, b] = p2.asked;
  expect(b.email).toBe(a.email); expect(b.roles).toEqual(a.roles); expect(b.text).toBe(a.text); expect(b.answers).toEqual(a.answers);
});

test("the write fails: GradBuddy says which limit, with Try again, which writes again", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { answer: (b, n) => n === 1 ? { status: 429, body: { error: "rate_limited", scope: "ip" } } : ok(SET1) });
  await toEmail(page);
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator("#ic-log [role=alert]")).toHaveText(L.writing.limitedIp);
  await page.locator("#ic-log button", { hasText: L.writing.retry }).click();
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked.length).toBe(2);
});

test("keyboard only, as shipped: the door to ready by Tab, Space and Enter, and See my projects", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await page.locator("#fd-start").focus();
  await page.keyboard.press("Enter");
  await expect(asked(page, L.role.q)).toBeVisible();
  // Tab from the box goes back into the thread: the common roles are buttons in the Tab order
  await page.locator("#ic-log button.ic-chip", { hasText: "Product Marketing Manager" }).focus();
  await page.keyboard.press("Enter");
  await expect(box(page)).toBeFocused();
  await page.keyboard.type("Acme Research Labs");
  await page.keyboard.press("Enter");   // a name: added
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  await page.keyboard.press("Enter");   // the box empty: Next
  await expect(asked(page, L.resume.q)).toBeVisible();
  await expect(box(page)).toBeFocused();
  await page.keyboard.insertText(TEXT.slice(0, 300));
  await page.keyboard.press("Enter");
  await expect(asked(page, L.extras.q)).toBeVisible();
  await expect(box(page)).toBeFocused();
  await page.keyboard.press("Escape");   // Esc loses nothing
  await page.keyboard.type("A note");
  await page.keyboard.press("Enter");
  await expect(asked(page, L.code.q)).toBeVisible();
  await expect(page.locator(".ic-now button.ic-chip").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(asked(page, L.tools.q)).toBeVisible();
  await expect(box(page)).toBeFocused();
  await page.keyboard.press("Enter");   // nothing typed: Enter answers with the chips as they are (none: None for now)
  await expect(asked(page, L.share.q)).toBeVisible();
  await expect(page.locator(".ic-now button.ic-chip").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(box(page)).toBeFocused();
  await page.keyboard.type(EMAIL);
  await page.keyboard.press("Enter");
  await expect(page.locator(".ic-ready a.btn")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
});

test("390 wide: nothing scrolls sideways on the door, the thread and the writing message", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await page.setViewportSize({ width: 390, height: 844 });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(await wide()).toBe(false);
  await page.click("#fd-browse");
  expect(await wide()).toBe(false);
  await page.click("#fd-start");
  await toCode(page);
  expect(await wide()).toBe(false);
});

// ---------- the Milestone 4 switches (on in the file; each off case sets its flag in the page) ----------
test("LINK_READER_ENABLED (on as shipped): Add a link; a page that cannot be read says so with Add a screenshot and Remove; one that can is an item", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { link: { status: 200, body: { ok: false, reason: "too_little_text" } } });
  await toResume(page);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await page.locator("#ic-log button", { hasText: L.extras.addLink }).click();
  await expect(page.locator("#ic-link-q")).toBeFocused();
  await page.locator("#ic-link-q").fill("https://www.linkedin.com/jobs/view/4127");
  await page.locator("#ic-link-q").press("Enter");
  await expect(page.locator(".ic-item.failed")).toContainText("I'm sorry, I could not read this page. Please add a screenshot of it instead.");
  await expect(page.locator(".ic-item.failed button", { hasText: L.extras.addShot })).toBeVisible();
  await expect(page.locator(".ic-item.failed button", { hasText: L.extras.remove })).toBeVisible();
  expect(await axe(page, "link failed")).toEqual([]);
  await page.locator(".ic-item.failed button", { hasText: L.extras.remove }).click();
  await expect(page.locator(".ic-item")).toHaveCount(0);
  const p2 = await open(visitor, "#/map", { link: { status: 200, body: { ok: true, title: "My launch post", text: "I launched a pricing page for a startup and wrote about it. ".repeat(4), cut: false } } });
  await toResume(p2);
  await p2.locator("#ic-file-resume").setInputFiles(resumeFile);
  await p2.locator("#ic-log button", { hasText: L.extras.addLink }).click();
  await p2.locator("#ic-link-q").fill("https://example.com/post");
  await p2.locator("#ic-link-q").press("Enter");
  await expect(p2.locator(".ic-item")).toContainText("My launch post");
  await expect(p2.locator(".ic-item.failed")).toHaveCount(0);
  await sendBtn(p2).click();
  await chip(p2, L.code.options.no_code).click(); await sendBtn(p2).click(); await chip(p2, "LinkedIn").click();
  await box(p2).fill(EMAIL); await box(p2).press("Enter");
  await expect(p2.locator(".ic-ready")).toBeVisible();
  expect(p2.asked[0].extras).toContain("pricing page");
});

test("COMPANY_LOOKUP_ENABLED (on as shipped): a company with no open posting in the role says I will research this one, and the writing step says so; off, neither", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await chip(page, "Product Marketing Manager").click();
  await box(page).fill("Zebracorn Unknown Studio"); await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toContainText(L.companies.research);
  await sendBtn(page).click();
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(page).click(); await chip(page, L.code.options.no_code).click(); await sendBtn(page).click(); await chip(page, "LinkedIn").click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-steps")).toContainText(Copy.fill(L.writing.research, { companies: "Zebracorn Unknown Studio" }));
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked[0].target).toEqual({ company: "Zebracorn Unknown Studio", n: 0 });
  const p2 = await open(visitor, "#/map", { flags: { ...ON, COMPANY_LOOKUP_ENABLED: false } });
  await chip(p2, "Product Marketing Manager").click();
  await box(p2).fill("Zebracorn Unknown Studio"); await box(p2).press("Enter");
  await expect(p2.locator("#ic-log .chip-pick")).toHaveCount(1);
  await p2.waitForTimeout(500);
  await expect(p2.locator("#ic-log .chip-pick")).not.toContainText(L.companies.research);
});


// ---------- after the thread, as shipped: These don't suit me, Explore, Adjust, Build, Share ----------
const SET2 = [project(4, "A churn interview guide", "research", "beginner"), project(5, "A competitor price sheet", "design_decks", "beginner"), project(6, "A webinar funnel dashboard", "dashboards", "intermediate")];
const titles = page => page.locator("#pj-row .pj-card h2");
const P = Copy.map.open.projects, PK = Copy.map.open.picked, S = Copy.map.open.share;
const PG = require("../../web/project_guide.js");
const wide = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

test("These don't suit me, after the thread: a new set, and the one before kept as one previous set", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { answer: (b, n) => ok(n === 1 ? SET1 : SET2) });
  await toProjects(page);
  await expect(titles(page)).toHaveText(SET1.map(p => p.title));
  await expect(page.locator("#pj-none-open")).toHaveText(P.noneUat);
  await page.click("#pj-none-open");
  await page.fill("#pj-fb", "Less writing and more data, please.");
  expect(await axe(page, "these don't suit me")).toEqual([]);
  await page.click("#pj-rewrite");
  await expect(titles(page)).toHaveText(SET2.map(p => p.title));
  await expect(page.locator("#pj-sets summary")).toHaveText(P.previousOne);
  expect(page.asked.length).toBe(2);
  expect(JSON.stringify(page.asked[1])).toContain("Less writing and more data");
  await page.click("#pj-sets summary");
  await expect(page.locator("#pj-sets .pj-set")).toHaveCount(1);
  await expect(page.locator("#pj-sets .pj-set")).toContainText("3 projects");
  expect(await axe(page, "two sets")).toEqual([]);
  expect(others(page)).toEqual([]);
});

test("Adjust this project, after the thread: one card replaced, the other two untouched, the set before kept; a failure leaves the old card", async ({ visitor }) => {
  const NEW = project(9, "A battle card built in PowerPoint", "design_decks", "beginner");
  let fail = false;
  const page = await open(visitor, "#/map", { answer: b => b.mode === "adjust" ? (fail ? { status: 429, body: { error: "limited", scope: "day" } } : { status: 200, body: { ok: true, project: { ...NEW, id: "p2" }, index: 1, model: "claude-opus-5-5", dropped: [] } }) : ok(SET1) });
  await toProjects(page);
  const ids = await page.locator("[data-explore]").evaluateAll(b => b.map(x => x.dataset.explore));
  await page.locator(`[data-explore="${ids[1]}"]`).click();
  await expect(page.locator("#pj-side")).toBeVisible();
  await expect(page.locator("#pj-adjust")).toContainText(P.adjust.lead);
  expect(await axe(page, "explore with adjust")).toEqual([]);
  await page.click("#pj-adj-go");
  await expect(page.locator("#pj-adj-out")).toHaveText(P.adjust.need);
  await page.fill("#pj-adj", "I don't have Canva. Use PowerPoint instead.");
  await page.click("#pj-adj-go");
  await expect(titles(page)).toHaveText([SET1[0].title, NEW.title, SET1[2].title]);
  const b = page.asked.find(x => x.mode === "adjust");
  expect(b.adjust.index).toBe(1);
  expect(b.adjust.cards.map(c => c.title)).toEqual(SET1.map(c => c.title));
  await expect(page.locator("#pj-side .sidebar-title")).toHaveText(NEW.title);
  await expect(page.locator("#pj-sets summary")).toHaveText(P.previousOne);
  // a failure: the card stays as it was and the panel says why
  fail = true;
  await page.fill("#pj-adj", "Shorter, please.");
  await page.click("#pj-adj-go");
  await expect(page.locator("#pj-adj-out")).toHaveText(P.limitedDay);
  await expect(page.locator("#pj-adj-go")).toHaveText(P.adjust.button);
  await expect(titles(page)).toHaveText([SET1[0].title, NEW.title, SET1[2].title]);
  expect(others(page)).toEqual([]);
});

test("Explore, Start building, Build, Share, after the thread: one download whose guide has the assistant's part and the role and no email or resume; each of the five places changes the tips; both prompts copy", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await toProjects(page);
  const first = page.locator("[data-explore]").first(), id = await first.getAttribute("data-explore");
  await first.click();
  await expect(page.locator("#pj-side")).toBeVisible();
  await page.click("#pj-side-start");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/map/projects/${id}/build`);
  // Build: Take it with you first, one button
  await expect(page.locator(".pj-one section").first()).toHaveAttribute("id", "pj-take");
  await expect(page.locator("#pj-take button")).toHaveText([PK.download]);
  await expect(page.locator("#pj-brief-copy, #pj-brief-dl")).toHaveCount(0);
  expect(await axe(page, "build")).toEqual([]);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  const guide = fs.readFileSync(await dl.path(), "utf8");
  expect(guide).toContain('id="for-your-assistant"');
  expect(guide).toContain(PG.ASSIST.marker);
  expect(guide).toContain("Product Marketing Manager");
  expect(guide).not.toContain(EMAIL);
  for (const bit of [TEXT.slice(0, 60), TEXT.slice(400, 460)]) expect(guide).not.toContain(bit.trim());
  await page.click("[data-copy='pj-prompt']");
  await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(1);
  // Share: each place picked says so in words and a mark, and changes the tips
  await page.click('a[data-part="share"]');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/map/projects/${id}/share`);
  await expect(page.locator("#pj-place-h")).toHaveText(S.heading);
  expect(PG.SHARE_PLACES.length).toBe(5);
  for (const pl of PG.SHARE_PLACES) {
    await page.click(`[data-place="${pl.id}"]`);
    await expect(page.locator(`[data-place="${pl.id}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-place][aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator("#pj-tips-h")).toHaveText(S.tipsFor[pl.id]);
    await expect(page.locator("#pj-tips li")).toHaveText(pl.tips);
  }
  expect(await axe(page, "share")).toEqual([]);
  await page.evaluate(() => { window.__copied = []; });
  await page.click("#pj-copy-pf");
  await page.click("#pj-copy-post");
  await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(2);
  const [pf, post] = await page.evaluate(() => window.__copied);
  expect(pf).toContain("how my portfolio is set up");
  expect(post.length).toBeGreaterThan(50);
  expect(others(page)).toEqual([]);
});

test("no state by colour alone: a chosen chip, card or place has aria-pressed and a visible mark; the open card and the set on screen say so in words", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { answer: (b, n) => ok(n === 1 ? SET1 : SET2) });
  await page.locator("#ic-log button", { hasText: L.role.notSure }).click();
  const card = page.locator(".ic-card", { hasText: L.notsure.explore });
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator(".ic-mark")).toBeVisible();
  const p2 = await open(visitor, "#/map", { answer: (b, n) => ok(n === 1 ? SET1 : SET2) });
  await toCode(p2);
  await chip(p2, L.code.options.ai_tools).click();
  const claude = p2.locator("#ic-log button.ic-chip", { hasText: "Claude" });
  await expect(claude.locator(".ic-mark")).toBeHidden();
  await claude.click();
  await expect(claude).toHaveAttribute("aria-pressed", "true");
  await expect(claude.locator(".ic-mark")).toBeVisible();
  await sendBtn(p2).click();
  await chip(p2, "LinkedIn").click();
  await box(p2).fill(EMAIL); await box(p2).press("Enter");
  await p2.locator(".ic-ready a.btn").click();
  // the level in words; the card whose panel is open says so; the set on screen says so
  for (const t of await p2.locator("#pj-row .pj-level").allInnerTexts()) expect(t.trim().length).toBeGreaterThan(2);
  const ex = p2.locator("[data-explore]").first(), id = await ex.getAttribute("data-explore");
  await ex.click();
  await expect(p2.locator(`.pj-card[data-card="${id}"] .pj-open-note`)).toHaveText(P.exploreOpen);
  await p2.keyboard.press("Escape");
  await p2.click("#pj-none-open"); await p2.fill("#pj-fb", "Other ones."); await p2.click("#pj-rewrite");
  await expect(titles(p2)).toHaveText(SET2.map(p => p.title));
  await p2.click("#pj-sets summary"); await p2.click("[data-open-set]");
  await expect(p2.locator("#pj-sets .pj-set-now")).toHaveText(P.setOpen);
  // Share's place: pressed, with the ✓ drawn before its name
  const pick = p2.locator("[data-explore]").first();
  await pick.click(); await p2.click("#pj-side-start");
  await p2.click('a[data-part="share"]');
  const on = p2.locator('[data-place][aria-pressed="true"]');
  await expect(on).toHaveCount(1);
  expect(await on.evaluate(el => getComputedStyle(el, "::before").content)).toContain("✓");
  expect(await p2.locator('[data-place][aria-pressed="false"]').first().evaluate(el => getComputedStyle(el, "::before").content)).not.toContain("✓");
});

for (const width of [1440, 390]) {
  test(`${width} wide: nothing scrolls sideways and axe finds nothing on the door, the thread, the projects, Explore, Build and Share`, async ({ visitor }) => {
    const page = await open(visitor, "#/");
    await page.setViewportSize({ width, height: width > 1000 ? 900 : 844 });
    await expect(page.locator("#fd-start")).toBeVisible();
    expect(await wide(page)).toBe(false);
    expect(await axe(page, `door ${width}`)).toEqual([]);
    await page.click("#fd-start");
    await toCode(page);
    expect(await wide(page)).toBe(false);
    expect(await axe(page, `thread ${width}`)).toEqual([]);
    await chip(page, L.code.options.ai_tools).click();
    await expect(asked(page, L.tools.q)).toBeVisible();
    await sendBtn(page).click();
    await chip(page, "LinkedIn").click();
    await box(page).fill(EMAIL); await box(page).press("Enter");
    await expect(page.locator(".ic-ready")).toBeVisible();
    expect(await wide(page)).toBe(false);
    await page.locator(".ic-ready a.btn").click();
    await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
    expect(await wide(page)).toBe(false);
    expect(await axe(page, `projects ${width}`)).toEqual([]);
    await page.locator("[data-explore]").first().click();
    await expect(page.locator("#pj-side")).toBeVisible();
    expect(await wide(page)).toBe(false);
    await page.click("#pj-side-start");
    await expect(page.locator("#pj-take")).toBeVisible();
    expect(await wide(page)).toBe(false);
    expect(await axe(page, `build ${width}`)).toEqual([]);
    await page.click('a[data-part="share"]');
    await expect(page.locator("#pj-place-h")).toBeVisible();
    expect(await wide(page)).toBe(false);
    expect(await axe(page, `share ${width}`)).toEqual([]);
  });
}

// ---------- the review's fixes (2026-12-06) ----------
const kept = (page, k) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || "null"), k);

test("Forget during the write: nothing comes back (no thread, no projects) and no error when the write lands", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/map", { answer: () => ({ ...ok(SET1), hold }) });
  await toEmail(page);
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-wait")).toBeVisible();
  await expect.poll(() => page.asked.length).toBe(1);
  await page.evaluate(() => { location.hash = "#/you"; });
  await page.click("#fd-you-forget");
  await page.click("#fd-forget-yes");
  await expect(page.locator("#fd-you-out")).toBeVisible();
  release();
  await page.waitForTimeout(800);
  expect(await kept(page, "open.thread")).toBe(null);
  expect(await kept(page, "open.tree")).toBe(null);
  expect(page.consoleErrors.filter(e => /pageerror/.test(e.text))).toEqual([]);
  await page.evaluate(() => { location.hash = "#/map"; });
  await expect(asked(page, L.role.q)).toBeVisible();
  await expect(me(page)).toHaveCount(0);   // a fresh thread
});

test("Forget the resume (the resume step's Forget): the thread's copy of it goes too", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await toProjects(page);
  expect((await kept(page, "open.thread")).answers.resume).toBeTruthy();
  await setFlags(page.context(), { CHAT_INTAKE_ENABLED: false });   // the resume step of the questions of before, which has Forget
  // the address set with no hashchange (ANSWERS_SIDEBAR_ENABLED, 2026-12-08: with projects ready, #/map/find/<step> in
  // the page as it is opens the answers' sidebar), then a reload with the chat off
  await page.evaluate(() => history.replaceState(null, "", "#/map/find/resume")); await page.reload();   // a hash alone loads no new page
  await expect(page.locator("#main .sp-ask").first()).toBeVisible();   // the question drawn before it is read: a count right after the reload is 0
  if (!(await page.locator("#sp-change").count())) await page.locator("button", { hasText: "← Back" }).click();   // question 3 opened: back to the resume
  await page.click("#sp-change");
  await page.click("#forget");
  await expect.poll(async () => (await kept(page, "open.thread")).answers.resume).toBeUndefined();
  expect((await kept(page, "open.thread")).status.resume).toBeUndefined();
  expect(await kept(page, "resume")).toBe(null);
});

test("after a failed write an answer can still be changed, and the new answer writes again", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { answer: (b, n) => n === 1 ? { status: 500, body: {} } : ok(SET1) });
  await toEmail(page);
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator("#ic-log [role=alert]")).toBeVisible();
  const code = page.locator("#ic-log .msg.me", { hasText: L.code.options.ai_tools });
  await expect(code.locator(".msg-change")).toBeVisible();
  await code.locator(".msg-change").click();
  await chip(page, L.code.options.write_code).click();
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked.length).toBe(2);
  expect(page.asked[1].answers.tech).toBe("write_code");
});

test("back-forward cache: a page shown again after pagehide still reports a failed write", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/map", { answer: () => ({ status: 500, body: {}, hold }) });
  await toEmail(page);
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect.poll(() => page.asked.length).toBe(1);
  await page.evaluate(() => { dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })); dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); });
  release();
  await expect(page.locator("#ic-log [role=alert]")).toBeVisible();
  await expect(page.locator("#ic-log button", { hasText: L.writing.retry })).toBeVisible();
});

test("removing a chip keeps the focus in the thread (the next ×, then the box); every chip group has a name; a file over the drop zone changes more than colour", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await chip(page, "Product Marketing Manager").click();
  for (const c of ["Intuit", "Salesforce"]) { await box(page).fill(c); await box(page).press("Enter"); }
  await page.locator("#ic-log .chip-pick .chip-x").first().click();
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  await expect(page.locator("#ic-log .chip-pick .chip-x")).toBeFocused();
  await page.locator("#ic-log .chip-pick .chip-x").click();
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(0);
  await expect(box(page)).toBeFocused();
  for (const g of await page.locator("#ic-log [role=group]").all()) expect((await g.getAttribute("aria-label") || "").trim().length).toBeGreaterThan(0);
  await sendBtn(page).click();
  await expect(asked(page, L.resume.q)).toBeVisible();
  const drop = page.locator(".ic-drop").first();
  const before = await drop.evaluate(d => getComputedStyle(d).borderTopStyle);
  await drop.evaluate(d => { const e = new Event("dragover", { bubbles: true, cancelable: true }); d.dispatchEvent(e); });
  await expect(drop).toHaveClass(/over/);
  expect(before).toBe("dashed");
  expect(await drop.evaluate(d => getComputedStyle(d).borderTopStyle)).toBe("solid");
});

test("two names for one company (\"Zebracorn Studio\" and \"zebracorn studio.\"): one chip, the dupe said, and the target sent", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await chip(page, "Product Marketing Manager").click();
  await box(page).fill("Zebracorn Studio"); await box(page).press("Enter");
  await box(page).fill("zebracorn studio."); await box(page).press("Enter");
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(1);
  await expect(page.locator("#ic-err")).toHaveText(Copy.fill(L.companies.dupe, { company: "zebracorn studio." }));
  await box(page).fill("Harvey"); await box(page).press("Enter");
  await sendBtn(page).click();
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(page).click(); await chip(page, L.code.options.no_code).click(); await sendBtn(page).click(); await chip(page, "LinkedIn").click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked[0].target.companies.map(c => c.company)).toEqual(["Zebracorn Studio", "Harvey"]);
});

// ---------- the tester's defects on the preview (2026-12-06), as shipped ----------
test("a company in the file with postings only above the level says I will research this one, is sent with n 0 and is named as looked up; the goal shows every company; A PDF I can send opens Share on the PDF; the focus lands on each new screen's heading", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await page.locator("#fd-start").focus();
  await page.keyboard.press("Enter");
  await expect(asked(page, L.role.q)).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!(document.activeElement && document.activeElement.closest("#ic")))).toBe(true);   // the question, never the body
  await chip(page, "Product Marketing Manager").click();
  const CO = pmmCompanies();   // picked from the data (fixtures.mjs)
  for (const c of [CO.reach, CO.above]) { await box(page).fill(c); await box(page).press("Enter"); }
  const picks = page.locator("#ic-log .chip-pick");
  await expect(picks.filter({ hasText: CO.above })).toContainText(L.companies.research);   // in the file, every posting in the role above the level
  await expect(picks.filter({ hasText: CO.reach })).not.toContainText(L.companies.research);
  await sendBtn(page).click();
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(page).click(); await chip(page, L.code.options.no_code).click(); await sendBtn(page).click();
  await chip(page, L.share.options.pdf).click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  const steps = page.locator(".ic-steps");
  await expect(steps).toContainText(Copy.fill(L.writing.research, { companies: CO.above }));
  await expect(steps).toContainText(Copy.fill(L.writing.company, { companies: CO.reach }));
  await expect(steps).not.toContainText(`${CO.reach} and ${CO.above}`);
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked[0].target.companies[1]).toEqual({ company: CO.above, n: 0 });
  expect(page.asked[0].target.companies[0].n).toBeGreaterThan(0);
  expect(page.asked[0].answers.places).not.toContain("pdf");   // the server's kit has no PDF place: the request as before
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await expect(page.locator(".pj h1")).toBeFocused();
  await expect(page.locator("#fd-goal .fd-chip", { hasText: CO.reach })).toHaveCount(1);
  await expect(page.locator("#fd-goal .fd-chip", { hasText: CO.above })).toHaveCount(1);
  await expect(page.locator("#fd-goal")).toContainText(FD.home.resumeOn);
  const first = page.locator("[data-explore]").first(), id = await first.getAttribute("data-explore");
  await first.click();
  await page.click("#pj-side-start");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/map/projects/${id}/build`);
  await expect(page.locator(".pj-one h1")).toBeFocused();
  await expect(page.locator("#pj-plugin")).toHaveText(/^Is the [^,]+ or [^,]+ plugin turned on/);   // two tools in the stub's card
  await page.click('a[data-part="share"]');
  await expect(page.locator('[data-place="pdf"]')).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => { window.__copied = []; });
  await page.click("#pj-copy-pf");
  await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(1);
  const [pf] = await page.evaluate(() => window.__copied);
  expect(pf).toContain("I will also send it as a PDF.");
  expect(others(page)).toEqual([]);
});

test("a pasted resume reads Resume on file on the goal; a failed link is not in the answer or the request, and the focus goes back to Add a link; the menu's lock says when it opens", async ({ visitor }) => {
  let n = 0;
  const page = await open(visitor, "#/map", { link: { status: 200, body: { ok: false, reason: "too_little_text" } } });
  await page.route("**/api/link", r => { n++; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(n === 1 ? { ok: false, reason: "too_little_text" } : { ok: true, title: "My launch post", text: "I launched a pricing page for a startup and wrote about it. ".repeat(4), cut: false }) }); });
  await toResume(page);
  await page.locator("#ic-log summary", { hasText: L.resume.fold }).click();
  await page.locator(".ic-paste").fill(TEXT.slice(0, 400));
  await sendBtn(page).click();
  await expect(asked(page, L.extras.q)).toBeVisible();
  for (const url of ["https://example.com/", "https://example.org/post"]) {
    await page.locator("#ic-log button", { hasText: L.extras.addLink }).click();
    await page.locator("#ic-link-q").fill(url);
    await page.locator("#ic-link-q").press("Enter");
    if (url.endsWith("post")) await expect(page.locator("#ic-log button", { hasText: L.extras.addLink })).toBeFocused();
  }
  await expect(page.locator(".ic-item.failed")).toHaveCount(1);
  await expect(page.locator(".ic-item:not(.failed)")).toContainText("My launch post");
  await sendBtn(page).click();
  await expect(me(page).filter({ hasText: "My launch post" })).toHaveCount(1);
  await expect(me(page).filter({ hasText: "example.com" })).toHaveCount(0);
  await chip(page, L.code.options.no_code).click(); await sendBtn(page).click(); await chip(page, "LinkedIn").click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked[0].extras).toContain("pricing page");
  expect(page.asked[0].extras).not.toContain("example.com");
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#fd-goal")).toContainText(FD.home.resumeOn);
  await expect(page.locator("#fd-goal")).not.toContainText(FD.home.typedOn);
  // the menu's lock, before any projects
  const p2 = await open(visitor, "#/jobs");
  await expect(p2.locator(".fd-side-link[data-locked] .sr-only").first()).toHaveText(FD.side.lockedChat);
});

// ---------- the owner's screenshots (SHOTS=1): each screen at 1440 and 390, light and dark ----------
// About's Privacy part (owner, 2026-12-07): the thread's two server reads are said on About, each with its switch
test("About says a link is read by our server and a company is looked up on the web; with a switch off, its words go", async ({ visitor }) => {
  const AB = Copy.withFront({ about: JSON.parse(JSON.stringify(Copy.about)) }).about;
  const on = await open(visitor, "#/about");
  await on.locator("#about-privacy").waitFor();
  await expect(on.locator('#about-privacy p[data-privacy="privacyExtras"]')).toContainText(AB.privacyLink);
  await expect(on.locator('#about-privacy p[data-privacy="privacyCompany"]')).toHaveText(AB.privacyCompany);
  expect(await on.locator("#about-privacy p").evaluateAll(ps => ps.map(p => p.dataset.privacy))).toEqual(["privacyEmail", "privacyTyped", "privacyResume", "privacyExtras", "privacyCompany", "privacySell", "privacyRemove"]);
  const off = await visitor.open({ storage: { "door.where": "" }, intake: false, shipped: true });
  await setFlags(off.context(), { LINK_READER_ENABLED: false, COMPANY_LOOKUP_ENABLED: false });
  await off.goto("/#/about");
  await off.locator("#about-privacy").waitFor();
  await expect(off.locator('#about-privacy p[data-privacy="privacyCompany"]')).toHaveCount(0);
  await expect(off.locator("#about-privacy")).not.toContainText(AB.privacyLink);
});

test("screenshots for the owner", async ({ visitor }, info) => {
  test.skip(!SHOTS || info.project.name !== "desktop", "SHOTS=1, desktop project");
  test.setTimeout(300000);
  for (const width of [1440, 390]) {
    let release; const hold = new Promise(r => { release = r; });
    const page = await open(visitor, "#/", { answer: () => ({ ...ok(SET1), hold }) });
    await page.setViewportSize({ width, height: width > 1000 ? 900 : 844 });
    await page.locator("#pj-shelf").waitFor();
    await shot(page, "door");
    await page.click("#fd-browse"); await shot(page, "door_browse"); await page.click("#fd-browse");
    await page.click("#fd-start");
    await expect(asked(page, L.role.q)).toBeVisible();
    await shot(page, "role");
    await page.locator("#ic-log button", { hasText: L.role.notSure }).click();
    await page.locator(".ic-card", { hasText: L.notsure.explore }).click();
    await box(page).fill("Community marketing lead at a startup"); await box(page).press("Enter");
    await expect(page.locator("#ic-log")).toContainText(L.closest.byField);
    await shot(page, "notsure");
    await chip(page, "Product Marketing Manager").first().click();
    await expect(asked(page, L.companies.q)).toBeVisible();
    await box(page).fill("Acme Research Labs"); await box(page).press("Enter");
    await shot(page, "companies");
    await sendBtn(page).click();
    await page.locator("#ic-log summary", { hasText: L.resume.fold }).click();
    await shot(page, "resume");
    await page.locator("#ic-file-resume").setInputFiles(resumeFile);
    await expect(asked(page, L.extras.q)).toBeVisible();
    await page.locator("#ic-file-x").setInputFiles({ name: "MBA elevator pitch.txt", mimeType: "text/plain", buffer: Buffer.from("I led a pricing study for a startup and wrote its launch memo. ".repeat(30)) });
    await expect(page.locator(".ic-item")).toHaveCount(1);
    await box(page).fill("I care about legal tech.");
    await shot(page, "extras");
    await sendBtn(page).click();
    await chip(page, L.code.options.ai_tools).click();
    for (const t of ["Claude", "PowerPoint", "Excel or Google Sheets"]) await chip(page, t).click();
    await chip(page, L.tools.yes).click(); await sendBtn(page).click();
    await chip(page, "LinkedIn").click();
    await expect(asked(page, L.email.q)).toBeVisible();
    await box(page).fill(EMAIL);
    await shot(page, "code_tools_share_email");
    await box(page).press("Enter");
    await expect(page.locator(".ic-wait")).toBeVisible();
    await page.locator(".ic-wait .ic-num").first().waitFor({ timeout: 8000 }).catch(() => { });
    await shot(page, "writing");
    release();
    await expect(page.locator(".ic-ready")).toBeVisible();
    await shot(page, "ready");
    await page.locator(".ic-ready a.btn").click();
    await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
    await page.click(".ask-btn");
    await page.locator("#ask-setup summary").click();
    await shot(page, "ask_thread");
  }
});
