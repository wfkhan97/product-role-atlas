// More about you, under the resume (2026-12-05, CONFIG.OPEN_EXTRAS_ENABLED; after Harsh's session, item D): the front
// door set on in the page with setFlags, the extras flag on or off the same way. With the box empty the request is the
// same bytes as with the flag off; with text it carries `extras`, every write of the tree sends it again, home says so,
// and no event or console line holds a word of it. The flag off: no box, no button, no `extras`, no chip. /api/open is
// stubbed, so no model is called.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, X = FD.extras, H = FD.home;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const BASE = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, FRONT_DOOR_ENABLED: true,
  // this spec checks the files-only words: screenshots (EXTRAS_IMAGE_ENABLED, extras_image.spec.mjs) stay off
  // whatever web/config.js says
  EXTRAS_IMAGE_ENABLED: false };
const ON = { ...BASE, OPEN_EXTRAS_ENABLED: true }, OFF = { ...BASE, OPEN_EXTRAS_ENABLED: false };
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
const SET2 = [project(4, "A churn interview guide", "research", "beginner"), project(5, "A competitor price sheet", "design_decks", "beginner"), project(6, "A webinar funnel dashboard", "dashboards", "intermediate")];
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });
// words found nowhere else on the path, so a leak into an event or a console line is plain
const EXTRA = "Zorblat tutoring marketplace I built in Airtable with Zapier, 40 tutors matched each week.";

// page.asked: the /api/open bodies parsed; page.raw: the same as sent; page.events: the events POSTs; page.lines:
// every console line
async function open(visitor, hash, { storage = {}, answer = () => ok(SET1), flags = ON } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false });
  page.asked = []; page.raw = []; page.events = []; page.lines = [];
  page.on("console", m => page.lines.push(m.text()));
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    page.raw.push(r.request().postData()); page.asked.push(r.request().postDataJSON());
    const a = answer(page.asked[page.asked.length - 1], page.asked.length);
    if (a.hold) await a.hold;
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const post = r.request().method() === "POST";
    if (post) page.events.push(r.request().postData() || "");
    return r.fulfill({ status: post ? 201 : 200, contentType: "application/json", body: post ? "" : "[]" });
  });
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const step = page => hashOf(page).then(h => (/^#\/map\/find\/(\w+)/.exec(h) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").first().waitFor(); };
const cards = page => page.locator("#pj-row .pj-card");
const ctas = page => page.events.map(e => { try { return JSON.parse(e); } catch { return null; } }).flat().filter(e => e && /^cta_/.test(e.name)).map(e => `${e.cta}:${e.name.slice(4)}`);
// question 1 (pmm), then question 2 with `fill` run there, then question 3 and the write
async function toResume(page) {
  await at(page, "roles");
  await page.click(`[data-fdrole="pmm"]`);
  await page.click("#sp-go"); await at(page, "resume");
}
async function walk(page, fill = async () => {}) {
  await toResume(page);
  await fill();
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(1);
  await expect.poll(() => hashOf(page)).toBe("#/home");
  await expect(cards(page)).toHaveCount(3);
}

test("D: the flag on with the box empty sends the same bytes as the flag off, with no extras key", async ({ visitor }) => {
  const on = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await walk(on, async () => { await expect(on.locator("#fd-extras")).toBeVisible(); });
  const off = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME } });
  await walk(off, async () => { await expect(off.locator("#fd-extras")).toHaveCount(0); });
  expect(on.raw[0]).toBe(off.raw[0]);
  // and the body is the one of before the box existed: its keys in writeOpen's order, with nothing after them
  const keys = Object.keys(JSON.parse(on.raw[0]));
  expect(keys.slice(0, 5)).toEqual(["email", "text", "roles", "posting", "answers"]);
  expect(keys.slice(5).filter(k => k !== "jobs")).toEqual([]);
  expect(Object.keys(on.asked[0])).not.toContain("extras");
  await expect(on.locator("#fd-goal")).not.toContainText(H.extrasOn);
  expect(ctas(on)).not.toContain("open_extras:click");
  expect(unexpected(on.consoleErrors)).toEqual([]);
});

test("D: text in the box with a resume file on file goes with the write and again with a new set; home says so; no event or console line holds it; the copy and the write are counted", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, answer: (b, n) => ok(n === 1 ? SET1 : SET2) });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await walk(page, async () => {
    await expect(page.locator("#sp-change")).toBeVisible();
    await expect(page.locator("#fd-typed")).toHaveCount(0);
    await page.fill("#fd-extras", "  " + EXTRA + "\n");
    await expect(page.locator("#fd-extras-n")).toHaveText(Copy.fill(X.count, { n: (EXTRA.length + 3).toLocaleString("en-US"), max: "4,000" }));
    await page.click("#fd-extras-copy");
    await expect(page.locator("#fd-extras-out")).toHaveText(X.copied);
  });
  expect(page.asked[0].extras).toBe(EXTRA);
  expect(Object.keys(page.asked[0]).pop(), "appended after the keys of before").toBe("extras");
  expect(page.asked[0].text).not.toContain("Zorblat");
  await expect(page.locator("#fd-goal")).toContainText(H.extrasOn);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")))).extras).toBe(true);
  // the tree holds the boolean, never the text; the flow neither
  expect(await page.evaluate(() => (localStorage.getItem("open.tree") || "") + (localStorage.getItem("open.flow") || ""))).not.toContain("Zorblat");
  // None of these: the box's text again
  await page.click("#pj-none-open"); await page.fill("#pj-fb", "Shorter projects please");
  await page.click("#pj-rewrite");
  await expect.poll(() => page.asked.length).toBe(2);
  expect(page.asked[1].extras).toBe(EXTRA);
  await expect(cards(page).first().locator("h2")).toHaveText(SET2[0].title);
  await expect(page.locator("#fd-goal")).toContainText(H.extrasOn);
  // the counts: one press of the copy button, one per write with extra text; none carries the text
  await expect.poll(() => ctas(page).filter(c => c === "open_extras:click").length).toBe(2);
  expect(ctas(page).filter(c => c === "extras_prompt:click")).toHaveLength(1);
  for (const e of page.events) expect(e).not.toMatch(/Zorblat|Airtable|Zapier/);
  for (const l of page.lines) expect(l).not.toMatch(/Zorblat|Airtable|Zapier/);
  // the box says nothing about what is kept or where it stays (privacy lines are About's, which this flag does not edit)
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("D: the box shows with a file on file and with none; extras alone never pass question 2, and typed lines still do", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await toResume(page);
  await expect(page.locator("#fd-typed")).toBeVisible();
  await expect(page.locator("#fd-extras")).toBeVisible();
  await expect(page.locator("label[for=fd-extras]")).toHaveText(X.label);
  await expect(page.locator("#fd-extras-n")).toHaveAttribute("aria-live", "polite");
  await expect(page.locator("#fd-extras-n")).toHaveText("0 of 4,000");
  // the count stays; no line on what to take out or what is private (2026-12-05), and the box names only what is there
  await expect(page.locator("#fd-extras-care")).toHaveCount(0);
  for (const line of await page.locator(".fd-extras label, .fd-extras p").allTextContents()) expect(line).not.toMatch(/private|keep|kept|browser/i);   // the prompt's own words, hidden until a refused copy, are the assistant's
  await expect(page.locator("#fd-extras")).toHaveAttribute("aria-describedby", "fd-extras-lead fd-extras-n");
  expect(X.care).toBeUndefined();
  await expect(page.locator("#fd-extras")).toHaveAttribute("maxlength", "4000");
  await expect(page.locator("#fd-extras"), "the box's placeholder (owner, 2026-12-06)").toHaveAttribute("placeholder", X.placeholder);
  // one green main action: Next; the copy button is a second one
  await expect(page.locator("#main .btn.primary:visible")).toHaveCount(1);
  await expect(page.locator("#fd-extras-copy")).not.toHaveClass(/primary/);
  await page.fill("#fd-extras", EXTRA);
  await page.click("#sp-go");
  await expect(page.locator("#sp-err")).toContainText(FD.resume.none);
  await expect(page.locator("#fd-typed")).toBeFocused();
  expect(await step(page)).toBe("resume");
  // typed lines pass, and the resume they make holds none of the box's words
  const typed = "Two years as an analyst at a bank. I built its weekly risk dashboard in Excel and SQL for the desk.";
  await page.fill("#fd-typed", typed);
  await page.click("#sp-go"); await at(page, "tech");
  const resume = await page.evaluate(() => JSON.parse(localStorage.getItem("resume")));
  expect(resume.text).toContain("analyst");
  expect(resume.text).not.toContain("Zorblat");
  // back on question 2 with the typed lines on file: the box is there, with its text
  await page.click("#sp-back"); await at(page, "resume");
  await expect(page.locator(".sp-file span"), "the typed lines' own line (owner, 2026-12-06)").toHaveText(FD.resume.onFileTyped);
  await expect(page.locator("#fd-extras")).toHaveValue(EXTRA);
  expect(page.asked).toHaveLength(0);
});

test("D: uploading comes first (owner, 2026-12-06): lead, Add files, its status, the box of three rows, its count, the copy button, the prompt; Tab goes the same way", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  const ids = ["fd-extras-lead", "fd-xpick", "fd-xstatus", "fd-extras", "fd-extras-n", "fd-extras-copy", "fd-extras-prompt"];
  expect(await page.evaluate(ids => ids.slice(1).every((id, i) => {
    const a = document.getElementById(ids[i]), b = document.getElementById(id);
    return a.closest(".fd-extras") && b.closest(".fd-extras") && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  }), ids)).toBe(true);
  await expect(page.locator("#fd-extras")).toHaveAttribute("rows", "3");
  await expect(page.locator("#fd-extras")).toHaveAttribute("maxlength", "4000");
  await page.locator("#fd-xpick").focus();
  await page.keyboard.press("Tab"); await expect(page.locator("#fd-extras")).toBeFocused();
  await page.keyboard.press("Tab"); await expect(page.locator("#fd-extras-copy")).toBeFocused();
});

test("D: the copy button puts the prompt on the clipboard; a refused clipboard keeps the line to copy by hand and shows the prompt", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await toResume(page);
  await expect(page.locator("#fd-extras-copy")).toHaveText(X.copy);
  await expect(page.locator("#fd-extras-prompt")).toBeHidden();
  await page.click("#fd-extras-copy");
  await expect(page.locator("#fd-extras-out")).toHaveText(X.copied);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(X.prompt);
  await expect(page.locator("#fd-extras-prompt")).toBeHidden();
  // refused: the clipboard and the old fallback both fail
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("denied")); document.execCommand = () => false; });
  await page.click("#fd-extras-copy");
  await expect(page.locator("#fd-extras-out")).toHaveText(Copy.map.open.picked.copyFailed);
  const box = page.locator("#fd-extras-prompt");
  await expect(box).toBeVisible();
  await expect(box).toHaveValue(X.prompt);
  await expect(box).toHaveAttribute("readonly", "");
  await expect(box).toHaveAttribute("aria-label", X.promptAria);
});

test("D: a reload keeps the text in the box; Forget on About you clears it", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  await page.fill("#fd-extras", EXTRA);
  await page.reload();
  await at(page, "resume");
  await expect(page.locator("#fd-extras")).toHaveValue(EXTRA);
  await expect(page.locator("#fd-extras-n")).toHaveText(`${EXTRA.length} of 4,000`);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("open.extras")))).toBe(EXTRA);
  await page.evaluate(() => { location.hash = "#/you"; });
  await page.click("#fd-you-forget");
  await page.click("#fd-forget-yes");
  await expect(page.locator("#fd-you-out")).toHaveText(FD.you.forgotten);
  expect(await page.evaluate(() => localStorage.getItem("open.extras"))).toBeNull();
});

test("D, the flag off: no box, no button, no extras in the request though this browser holds some, and no chip", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME, "open.extras": JSON.stringify(EXTRA) } });
  await walk(page, async () => {
    await expect(page.locator("#fd-extras, #fd-extras-copy, #fd-extras-prompt")).toHaveCount(0);
  });
  expect(Object.keys(page.asked[0])).not.toContain("extras");
  expect(page.raw[0]).not.toContain("Zorblat");
  await expect(page.locator("#fd-goal")).not.toContainText(H.extrasOn);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")))).not.toHaveProperty("extras");
  expect(ctas(page).filter(c => /extras/.test(c))).toEqual([]);
  // a tree that says a write carried some shows no chip with the flag off
  const t = JSON.parse(HELD_TREE); t.email = EMAIL; t.extras = true;
  const p2 = await open(visitor, "#/home", { flags: OFF, storage: { resume: RESUME, "open.tree": JSON.stringify(t) } });
  await expect(cards(p2)).toHaveCount(3);
  await expect(p2.locator("#fd-goal")).not.toContainText(H.extrasOn);
});

test("D: the side menu's goal says More about you added when the write arrives, with no screen change", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/map", { flags: { ...ON, SIDE_MENU_ENABLED: true }, storage: { resume: RESUME }, answer: () => ({ ...ok(SET1), hold }) });
  await toResume(page);
  await page.fill("#fd-extras", EXTRA);
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(1);
  await expect.poll(() => hashOf(page)).toBe("#/home");
  const goal = page.locator("#fd-side-goal");
  await expect(goal.locator(".fd-chip").first()).toHaveText("Product Marketing Manager");
  await expect(goal).not.toContainText(H.extrasOn);
  await page.evaluate(() => { window.__hashes = []; addEventListener("hashchange", e => window.__hashes.push(e.newURL)); });
  release();
  await expect(cards(page)).toHaveCount(3);
  await expect(goal).toContainText(H.extrasOn);
  expect(await hashOf(page)).toBe("#/home");
  expect(await page.evaluate(() => window.__hashes), "no screen change drew it").toEqual([]);
  // the menu's other chips are the ones home shows over the cards
  expect(await goal.locator(".fd-chip").allTextContents()).toEqual(await page.locator("#fd-goal .fd-chip").allTextContents());
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// ---------- files under the box (2026-12-05): an item { name, text } each, open.extras.items, five at most ----------
const ITEMS = "open.extras.items";
const txt = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text, "utf8") });
const ESSAY = "Quorvane essay: why I started a campus repair cafe and what it taught me about users.";
const NOTES = "Plimsoll notes on a budgeting app I prototyped in Figma for international students.";
const itemsHeld = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), ITEMS);
const fmt = n => n.toLocaleString("en-US");

test("D, files: Add files reads a file into a row with its count; Remove takes it out and gives the focus to the button; the key holds only the items", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  const pick = page.locator("#fd-xpick");
  await expect(pick).toHaveText(X.addFiles);
  await expect(pick).toBeEnabled();
  await expect(pick).not.toHaveClass(/primary/);
  await expect(page.locator("#main .btn.primary:visible")).toHaveCount(1);
  await expect(page.locator("#fd-xfile")).toHaveAttribute("type", "file");
  await expect(page.locator("#fd-xfile")).toHaveAttribute("multiple", "");
  await expect(page.locator("#fd-xstatus")).toHaveAttribute("role", "status");
  // one drop zone on the screen: the resume's
  await expect(page.locator(".drop")).toHaveCount(await page.locator("#drop").count());
  expect(await itemsHeld(page)).toBeNull();
  await page.setInputFiles("#fd-xfile", [txt("essay.txt", "  " + ESSAY + "\n")]);
  const list = page.locator("#fd-xlist");
  await expect(list).toHaveAttribute("aria-label", X.listAria);
  await expect(list.locator("li")).toHaveCount(1);
  await expect(list.locator("li").first()).toContainText(Copy.fill(X.added, { name: "essay.txt", chars: fmt(ESSAY.length) }));
  await expect(list.locator("[data-xremove]")).toHaveAttribute("aria-label", Copy.fill(X.removeAria, { name: "essay.txt" }));
  expect(await itemsHeld(page)).toEqual([{ name: "essay.txt", text: ESSAY }]);
  // never in the flow or the tree
  expect(await page.evaluate(() => (localStorage.getItem("open.tree") || "") + (localStorage.getItem("open.flow") || ""))).not.toContain("Quorvane");
  await expect.poll(() => ctas(page).filter(c => c === "extras_file:done").length).toBe(1);
  // the screen's lines say nothing about where the file goes or stays
  for (const line of await page.locator(".fd-extras label, .fd-extras p, .fd-extras li").allTextContents()) expect(line).not.toMatch(/private|keep|kept|browser|store|screenshot/i);
  await list.locator("[data-xremove]").click();
  await expect(page.locator("#fd-xlist")).toHaveCount(0);
  await expect(pick).toBeFocused();
  expect(await page.evaluate(k => localStorage.getItem(k), ITEMS)).toBeNull();
  for (const e of page.events) expect(e).not.toMatch(/Quorvane|essay\.txt/);
  for (const l of page.lines) expect(l).not.toMatch(/Quorvane|essay\.txt/);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("D, files: five items at most; a pick past five keeps the first ones, the button is disabled and one line says so; Remove opens it again", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  await page.setInputFiles("#fd-xfile", [1, 2, 3].map(i => txt(`a${i}.md`, `Note ${i} on a project.`)));
  await expect(page.locator("#fd-xlist li")).toHaveCount(3);
  await expect(page.locator("#fd-xfull")).toHaveCount(0);
  await page.setInputFiles("#fd-xfile", [4, 5, 6].map(i => txt(`a${i}.txt`, `Note ${i} on a project.`)));
  await expect(page.locator("#fd-xlist li")).toHaveCount(5);
  await expect(page.locator("#fd-xpick")).toBeDisabled();
  await expect(page.locator("#fd-xfull")).toHaveText(Copy.fill(X.full, { max: "5" }));
  // the status line says what was added and that the pick was cut at the cap
  await expect(page.locator("#fd-xstatus")).toHaveText(`${Copy.fill(X.addedMany, { n: "2" })} ${Copy.fill(X.full, { max: "5" })}`);
  expect((await itemsHeld(page)).map(x => x.name)).toEqual(["a1.md", "a2.md", "a3.md", "a4.txt", "a5.txt"]);
  await page.locator('[data-xremove="1"]').click();
  await expect(page.locator("#fd-xlist li")).toHaveCount(4);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.removed, { name: "a2.md" }));
  await expect(page.locator("#fd-xpick")).toBeEnabled();
  await expect(page.locator("#fd-xpick")).toBeFocused();
  await expect(page.locator("#fd-xfull")).toHaveCount(0);
  expect((await itemsHeld(page)).map(x => x.name)).toEqual(["a1.md", "a3.md", "a4.txt", "a5.txt"]);
  // a reload draws the rows again from this browser
  await page.reload(); await at(page, "resume");
  await expect(page.locator("#fd-xlist li")).toHaveCount(4);
});

test("D, files: a file that cannot be read and an empty one each get one status line; nothing else breaks and the next file still adds", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  await page.evaluate(() => { window.mammoth = { extractRawText: () => Promise.reject(new Error("not a docx")) }; });
  await page.setInputFiles("#fd-xfile", [{ name: "cv.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("not a zip") }]);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.cantRead, { name: "cv.docx" }));
  await page.setInputFiles("#fd-xfile", [txt("blank.txt", "   \n\t ")]);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.empty, { name: "blank.txt" }));
  await expect(page.locator("#fd-xlist")).toHaveCount(0);
  expect(await itemsHeld(page)).toBeNull();
  await expect.poll(() => ctas(page).filter(c => c === "extras_fail:shown").length).toBe(2);
  await page.setInputFiles("#fd-xfile", [txt("notes.txt", NOTES)]);
  await expect(page.locator("#fd-xlist li")).toHaveCount(1);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.addedOne, { name: "notes.txt" }));
  // the step still goes on
  await page.click("#sp-go"); await at(page, "tech");
});

// a .docx whose read waits for window.__release(text) (mammoth stubbed), so a test acts while it is in flight
const DOCX = name => ({ name, mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("zip") });
const slowDocx = page => page.evaluate(() => { window.mammoth = { extractRawText: () => new Promise(r => { window.__release = value => r({ value }); }) }; });
const released = page => page.waitForFunction(() => typeof window.__release === "function");

test("D, files, review A: Forget on About you while a file is read: the read comes back to nothing kept, counted or drawn", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  await slowDocx(page);
  await page.setInputFiles("#fd-xfile", [DOCX("essay.docx")]);
  await released(page);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.reading, { name: "essay.docx" }));
  await page.evaluate(() => { location.hash = "#/you"; });
  await page.click("#fd-you-forget"); await page.click("#fd-forget-yes");
  await expect(page.locator("#fd-you-out")).toHaveText(FD.you.forgotten);
  await page.evaluate(() => window.__release(" Quorvane essay text that came back late. "));
  await page.waitForTimeout(300);
  expect(await itemsHeld(page)).toBeNull();
  expect(ctas(page).filter(c => c === "extras_file:done")).toEqual([]);
  // back on question 2: no row, the button free, no line
  await page.evaluate(() => { location.hash = "#/map"; }); await toResume(page);
  await expect(page.locator("#fd-xlist")).toHaveCount(0);
  await expect(page.locator("#fd-xpick")).toBeEnabled();
  await expect(page.locator(".fd-xfiles")).not.toHaveAttribute("aria-busy", "true");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("D, files, review B: while a pick is read the button is disabled and the block busy; a second pick adds nothing; the cap is checked again after the read", async ({ visitor }) => {
  const four = [1, 2, 3, 4].map(i => ({ name: `n${i}.md`, text: `Note ${i}.` }));
  const page = await open(visitor, "#/map", { storage: { resume: RESUME, [ITEMS]: JSON.stringify(four) } });
  await toResume(page);
  await slowDocx(page);
  await page.locator("#fd-xpick").focus();
  await page.setInputFiles("#fd-xfile", [DOCX("late.docx")]);
  await released(page);
  await expect(page.locator("#fd-xpick")).toBeDisabled();
  await expect(page.locator(".fd-xfiles")).toHaveAttribute("aria-busy", "true");
  // a second pick while the first is read is not taken
  await page.setInputFiles("#fd-xfile", [txt("second.txt", NOTES)]);
  // the fifth place goes elsewhere (another tab) while the read runs: the read is not kept and the line says the cap
  await page.evaluate(([k, xs]) => localStorage.setItem(k, JSON.stringify(xs)), [ITEMS, [...four, { name: "other.md", text: "Other tab." }]]);
  await page.evaluate(() => window.__release("Late text."));
  await expect(page.locator(".fd-xfiles")).not.toHaveAttribute("aria-busy", "true");
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.full, { max: "5" }));
  expect((await itemsHeld(page)).map(x => x.name)).toEqual(["n1.md", "n2.md", "n3.md", "n4.md", "other.md"]);
  expect(ctas(page).filter(c => c === "extras_file:done")).toEqual([]);
  // the focus was on the button; at the cap it goes to the last Remove
  await expect(page.locator("#fd-xrows [data-xremove]").last()).toBeFocused();
});

test("D, files, review B and C: the button comes back with the focus after a read; the status says what was added", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  await slowDocx(page);
  await page.locator("#fd-xpick").focus();
  await page.setInputFiles("#fd-xfile", [DOCX("essay.docx")]);
  await released(page);
  await expect(page.locator("#fd-xpick")).toBeDisabled();
  await page.evaluate(() => window.__release(" Quorvane essay. "));
  await expect(page.locator("#fd-xpick")).toBeEnabled();
  await expect(page.locator("#fd-xpick")).toBeFocused();
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.addedOne, { name: "essay.docx" }));
  await page.setInputFiles("#fd-xfile", [txt("a.txt", ESSAY), txt("b.md", NOTES)]);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.addedMany, { n: "2" }));
  await expect(page.locator("#fd-xlist li")).toHaveCount(3);
});

test("D, files, review D: a picture or any other kind is never read as text: the cannot-read line, a fail count, nothing kept", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  const bin = (name, mimeType) => ({ name, mimeType, buffer: Buffer.from("GIF89a\u0000\u0001binary junk text", "binary") });
  for (const [name, type] of [["a.gif", "image/gif"], ["b.heic", "image/heic"], ["c.bmp", "image/bmp"], ["d.png", "image/png"], ["e.jpg", "image/jpeg"]]) {
    await page.setInputFiles("#fd-xfile", [bin(name, type)]);
    await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.cantRead, { name }));
  }
  expect(await itemsHeld(page)).toBeNull();
  await expect(page.locator("#fd-xlist")).toHaveCount(0);
  await expect.poll(() => ctas(page).filter(c => c === "extras_fail:shown").length).toBe(5);
});

test("D, files: the request's extras is the typed text then each file in order, one string; home says so; no event or console line holds a word", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await walk(page, async () => {
    await page.fill("#fd-extras", EXTRA);
    await page.setInputFiles("#fd-xfile", [txt("essay.txt", ESSAY), txt("notes.md", NOTES)]);
    await expect(page.locator("#fd-xlist li")).toHaveCount(2);
  });
  expect(page.asked[0].extras).toBe([EXTRA, ESSAY, NOTES].join("\n\n---\n\n"));
  expect(Object.keys(page.asked[0]).pop()).toBe("extras");
  await expect(page.locator("#fd-goal")).toContainText(H.extrasOn);
  for (const e of page.events) expect(e).not.toMatch(/Zorblat|Quorvane|Plimsoll|essay\.txt|notes\.md/);
  for (const l of page.lines) expect(l).not.toMatch(/Zorblat|Quorvane|Plimsoll|essay\.txt|notes\.md/);
  // files alone, nothing typed: the files' join
  const p2 = await open(visitor, "#/map", { storage: { resume: RESUME, [ITEMS]: JSON.stringify([{ name: "notes.md", text: NOTES }]) } });
  await walk(p2);
  expect(p2.asked[0].extras).toBe(NOTES);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("D, files: past the writer's cap the join is cut and one line under the list says so; the typed text moves the line too", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  const big = "w".repeat(19000);
  await walk(page, async () => {
    await page.setInputFiles("#fd-xfile", [txt("long.txt", big)]);
    await expect(page.locator("#fd-xlist li")).toHaveCount(1);
    await expect(page.locator("#fd-xcut")).toHaveCount(0);
    await page.fill("#fd-extras", "t".repeat(2000));
    await expect(page.locator("#fd-xcut")).toHaveText(Copy.fill(X.cut, { cap: "20,000" }));
    await page.fill("#fd-extras", "short");
    await expect(page.locator("#fd-xcut")).toHaveCount(0);
    await page.fill("#fd-extras", "t".repeat(2000));
    await expect(page.locator("#fd-xcut")).toBeVisible();
  });
  expect(page.asked[0].extras.length).toBe(20000);
  expect(page.asked[0].extras.startsWith("t".repeat(2000) + "\n\n---\n\nw")).toBe(true);
});

test("D, files: a file added and removed leaves a request the same bytes as the flag off, with no extras key", async ({ visitor }) => {
  const on = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await walk(on, async () => {
    await on.setInputFiles("#fd-xfile", [txt("essay.txt", ESSAY)]);
    await on.locator("[data-xremove]").click();
    await expect(on.locator("#fd-xlist")).toHaveCount(0);
  });
  const off = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME } });
  await walk(off);
  expect(Object.keys(on.asked[0])).not.toContain("extras");
  expect(on.raw[0]).toBe(off.raw[0]);
  await expect(on.locator("#fd-goal")).not.toContainText(H.extrasOn);
});

test("D, files: Forget on About you, Forget them under the cards and Start over each clear the items; About you counts them as kept", async ({ visitor }) => {
  const items = JSON.stringify([{ name: "essay.txt", text: ESSAY }]);
  // About you: the items alone make Forget show
  const you = await open(visitor, "#/you", { storage: { [ITEMS]: items } });
  await you.locator("#fd-you-forget").click();
  await you.click("#fd-forget-yes");
  await expect(you.locator("#fd-you-out")).toHaveText(FD.you.forgotten);
  expect(await itemsHeld(you)).toBeNull();
  // Forget them under the cards
  const t = JSON.parse(HELD_TREE); t.email = EMAIL;
  const home = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": JSON.stringify(t), [ITEMS]: items, "open.extras": JSON.stringify(EXTRA) } });
  await expect(cards(home)).toHaveCount(3);
  await home.click("#open-forget"); await home.click("#open-forget-yes");
  await expect.poll(() => hashOf(home)).toBe("#/map/find/roles");
  expect(await home.evaluate(k => [localStorage.getItem(k), localStorage.getItem("open.extras")], ITEMS)).toEqual([null, null]);
  // Start over on the About you of before the front door
  const old = await open(visitor, "#/you", { flags: { ...OFF, FRONT_DOOR_ENABLED: false }, storage: { resume: RESUME, you: JSON.stringify({ where: "business", stage: "looking", fields: [] }), [ITEMS]: items } });
  await old.click("#start-over"); await old.click("#so-yes");
  await expect.poll(() => itemsHeld(old)).toBeNull();
});

test("D, files, the flag off: no Add files button, and nothing writes the items key", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME } });
  await walk(page, async () => {
    await expect(page.locator("#fd-xpick, #fd-xfile, #fd-xlist")).toHaveCount(0);
  });
  expect(await page.evaluate(k => localStorage.getItem(k), ITEMS)).toBeNull();
  // items left in this browser are not sent with the flag off
  const p2 = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME, [ITEMS]: JSON.stringify([{ name: "essay.txt", text: ESSAY }]) } });
  await walk(p2);
  expect(Object.keys(p2.asked[0])).not.toContain("extras");
  expect(p2.raw[0]).not.toContain("Quorvane");
});

// About's Privacy part (the owner's sentence, 2026-12-05): with the flag on, one paragraph after the resume's says what
// the box sends; with it off, or with the front door off, the part is the same bytes as before
test("D, About: the flag on adds the paragraph after the resume's; off, the Privacy part is as before", async ({ visitor }) => {
  const LINE = "What you add under “Add more about you” goes to our project writer too. We do not store it.";
  const privacy = async flags => {
    const page = await open(visitor, "#/about", { flags });
    await page.locator("#about-privacy").waitFor();
    return { page, html: await page.locator("#about-privacy").evaluate(e => e.outerHTML), keys: await page.locator("#about-privacy p").evaluateAll(ps => ps.map(p => p.dataset.privacy)) };
  };
  const five = ["privacyEmail", "privacyTyped", "privacyResume", "privacySell", "privacyRemove"];
  const on = await privacy(ON);
  expect(on.keys).toEqual(["privacyEmail", "privacyTyped", "privacyResume", "privacyExtras", "privacySell", "privacyRemove"]);
  await expect(on.page.locator('#about-privacy p[data-privacy="privacyResume"] + p')).toHaveText(LINE);
  const off = await privacy(OFF);
  expect(off.keys).toEqual(five);
  await expect(off.page.locator("#main")).not.toContainText("Add more about you");
  // the only difference the flag makes is that one paragraph
  expect(on.html.replace(/<p class="small" data-privacy="privacyExtras">[^<]*<\/p>/, "")).toBe(off.html);
  const noDoor = await privacy({ ...ON, FRONT_DOOR_ENABLED: false });
  expect(noDoor.keys).toEqual(five);
  for (const p of [on.page, off.page, noDoor.page]) expect(unexpected(p.consoleErrors)).toEqual([]);
});
