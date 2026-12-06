// Milestone 3 of the owner's run-through (2026-12-06), set on in the page with setFlags (the fixture serves its three
// flags off to every other spec): FRONT_DOOR_CHAT_ENABLED (the door of the Main mock and the browse-jobs greeting of
// Door-browse), CHAT_INTAKE_ENABLED (the intake as one thread with GradBuddy: the Chat-* mocks) and ASK_THREAD_ENABLED
// (Ask's panel with the setup chat: Projects-ask). /api/open is stubbed with projects as the function returns them,
// /api/ask per case, /api/infer and the rest answer 503, so no model is called. SHOTS=1 writes the owner's screenshots
// (1440 and 390, light and dark) to the run-through's reports folder.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe } from "./fixtures.mjs";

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
async function open(visitor, hash, { storage = {}, answer = () => ok(SET1), flags = ON, ask = {}, link = null } = {}) {
  const page = await visitor.open({ storage: { "door.where": "", ...storage }, intake: false });
  page.asked = [];
  const ctx = page.context();
  await setFlags(ctx, flags);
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
const others = page => unexpected(page.consoleErrors).filter(e => !/Error: open (429|500)|status of (429|500)/.test(e.text));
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
async function toEmail(page) {
  await toCode(page);
  await chip(page, L.code.options.ai_tools).click();
  await expect(asked(page, L.tools.q)).toBeVisible();
  await sendBtn(page).click();
  await chip(page, "LinkedIn").click();
  await expect(asked(page, L.email.q)).toBeVisible();
}

// ---------- A. the door ----------
test("door: centered, two buttons, the line under them; Just browse jobs opens the greeting and shows it is chosen; an example routes (Ask off: Browse jobs on its words)", async ({ visitor }) => {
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
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#\/jobs\?q=PM/);
  expect(others(page)).toEqual([]);
});

test("door with Ask on: the greeting's box is Ask's router (an example asks it; Go there goes); the flags off: the door of before", async ({ visitor }) => {
  const page = await open(visitor, "#/", { flags: { ...ON, ASK_ENABLED: true }, ask: { [K.browse.examples[1]]: { status: 200, body: { screen: "jobs", slots: { role: "data analyst", remote: true, new_grad: true } } } } });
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
  const page = await open(visitor, "#/", { flags: { ...ON, ASK_ENABLED: true }, answer: () => ({ ...ok(SET1), hold }) });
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
  await expect(page.locator("#ic-log")).not.toContainText(L.companies.moreOne);   // one company with OPEN_COMPANIES_ENABLED off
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
  await expect(page.locator("#ic-log", { hasText: L.extras.addLink })).toHaveCount(0);   // LINK_READER_ENABLED off: no "Add a link"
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
  expect(b.target).toEqual({ company: "Acme Research Labs", n: 0 });   // no posting in reach: n 0, no companies, no role_label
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

test("a typed role: one the atlas has is taken; other words show the closest roles and fields (no Keep chip with OPEN_ROLE_LABEL_ENABLED off); on, Keep sends role_label", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await expect(asked(page, L.role.q)).toBeVisible();
  await box(page).fill("Product Marketing Manager");
  await box(page).press("Enter");
  await expect(asked(page, L.companies.q)).toBeVisible();
  const p2 = await open(visitor, "#/map");
  await expect(asked(p2, L.role.q)).toBeVisible();
  await box(p2).fill("Community marketing lead at a startup");
  await sendBtn(p2).click();
  await expect(p2.locator("#ic-log")).toContainText(Copy.fill(L.closest.lead, { words: "Community marketing lead" }));
  await expect(p2.locator("#ic-log", { hasText: "Keep \"Community marketing lead\"" })).toHaveCount(0);
  await expect(p2.locator("#ic-log")).toContainText(L.closest.byField);
  await expect(p2.locator("#ic-log button", { hasText: /^See all \d+ fields$/ })).toBeVisible();
  const p3 = await open(visitor, "#/map", { flags: { ...ON, OPEN_ROLE_LABEL_ENABLED: true } });
  await box(p3).fill("Community marketing lead at a startup");
  await box(p3).press("Enter");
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
  expect(p3.asked[0].role_label).toBe("Community marketing lead");
  expect(p3.asked[0].roles.length).toBe(1);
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

test("companies: with OPEN_COMPANIES_ENABLED on, three, and target.companies sent with each n; zero companies sends no target", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: { ...ON, OPEN_COMPANIES_ENABLED: true } });
  await chip(page, "Product Marketing Manager").click();
  for (const c of ["Acme Research Labs", "Zebracorn Studios", "Globex Unknown"]) { await box(page).fill(c); await box(page).press("Enter"); }
  await expect(page.locator("#ic-log .chip-pick")).toHaveCount(3);
  await expect(page.locator("#ic-log")).toContainText(Copy.fill(L.companies.full, { max: 3 }));
  await expect(box(page)).toBeHidden();
  await sendBtn(page).click();
  await expect(me(page).filter({ hasText: "Acme Research Labs, Zebracorn Studios, Globex Unknown" })).toHaveCount(1);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await sendBtn(page).click();
  await chip(page, L.code.options.write_code).click();
  await sendBtn(page).click();
  await chip(page, "GitHub").click();
  await box(page).fill(EMAIL); await box(page).press("Enter");
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked[0].target).toEqual({ company: "Acme Research Labs", n: 0, companies: [{ company: "Acme Research Labs", n: 0 }, { company: "Zebracorn Studios", n: 0 }, { company: "Globex Unknown", n: 0 }] });
  expect(Array.isArray(page.asked[0].answers.places)).toBe(true);   // GitHub where the field has it (OpenFlow.answers keeps the field's own places)
  const p2 = await open(visitor, "#/map");
  await toEmail(p2);
  await box(p2).fill(EMAIL); await box(p2).press("Enter");
  await expect(p2.locator(".ic-ready")).toBeVisible();
  expect(p2.asked[0].target).toBeUndefined();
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
  await expect(p2.locator(".ic-ready")).toBeVisible({ timeout: 20000 });
  expect(p2.asked.length).toBe(2);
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

test("keyboard only: the door to ready by Tab, Space and Enter", async ({ visitor }) => {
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

// ---------- the Milestone 4 switches, wired here (each off in the file) ----------
test("LINK_READER_ENABLED on: Add a link; a page that cannot be read says so with Add a screenshot and Remove; one that can is an item", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: { ...ON, LINK_READER_ENABLED: true }, link: { status: 200, body: { ok: false, reason: "too_little_text" } } });
  await toResume(page);
  await page.locator("#ic-file-resume").setInputFiles(resumeFile);
  await page.locator("#ic-log button", { hasText: L.extras.addLink }).click();
  await expect(page.locator("#ic-link-q")).toBeFocused();
  await page.locator("#ic-link-q").fill("https://www.linkedin.com/jobs/view/4127");
  await page.locator("#ic-link-q").press("Enter");
  await expect(page.locator(".ic-item.failed")).toContainText(L.extras.linkFailed);
  await expect(page.locator(".ic-item.failed button", { hasText: L.extras.addShot })).toBeVisible();
  await page.locator(".ic-item.failed button", { hasText: L.extras.remove }).click();
  await expect(page.locator(".ic-item")).toHaveCount(0);
  const p2 = await open(visitor, "#/map", { flags: { ...ON, LINK_READER_ENABLED: true }, link: { status: 200, body: { ok: true, title: "My launch post", text: "I launched a pricing page for a startup and wrote about it. ".repeat(4), cut: false } } });
  await toResume(p2);
  await p2.locator("#ic-file-resume").setInputFiles(resumeFile);
  await p2.locator("#ic-log button", { hasText: L.extras.addLink }).click();
  await p2.locator("#ic-link-q").fill("https://example.com/post");
  await p2.locator("#ic-link-q").press("Enter");
  await expect(p2.locator(".ic-item")).toContainText("My launch post");
  await sendBtn(p2).click();
  await chip(p2, L.code.options.no_code).click(); await sendBtn(p2).click(); await chip(p2, "LinkedIn").click();
  await box(p2).fill(EMAIL); await box(p2).press("Enter");
  await expect(p2.locator(".ic-ready")).toBeVisible();
  expect(p2.asked[0].extras).toContain("pricing page");
});

test("COMPANY_LOOKUP_ENABLED on: a company with no open posting in the role says I will research this one, and the writing step says so; off, neither", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: { ...ON, COMPANY_LOOKUP_ENABLED: true } });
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
  const p2 = await open(visitor, "#/map");
  await chip(p2, "Product Marketing Manager").click();
  await box(p2).fill("Zebracorn Unknown Studio"); await box(p2).press("Enter");
  await expect(p2.locator("#ic-log .chip-pick")).toHaveCount(1);
  await p2.waitForTimeout(500);
  await expect(p2.locator("#ic-log .chip-pick")).not.toContainText(L.companies.research);
});

// ---------- the owner's screenshots (SHOTS=1): each screen at 1440 and 390, light and dark ----------
test("screenshots for the owner", async ({ visitor }, info) => {
  test.skip(!SHOTS || info.project.name !== "desktop", "SHOTS=1, desktop project");
  test.setTimeout(300000);
  for (const width of [1440, 390]) {
    let release; const hold = new Promise(r => { release = r; });
    const page = await open(visitor, "#/", { flags: { ...ON, ASK_ENABLED: true }, answer: () => ({ ...ok(SET1), hold }) });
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
