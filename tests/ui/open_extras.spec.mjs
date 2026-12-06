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
const BASE = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, FRONT_DOOR_ENABLED: true };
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
  await expect(page.locator("#fd-extras")).toHaveValue(EXTRA);
  expect(page.asked).toHaveLength(0);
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

// About's Privacy part (the owner's sentence, 2026-12-05): with the flag on, one paragraph after the resume's says what
// the box sends; with it off, or with the front door off, the part is the same bytes as before
test("D, About: the flag on adds the owner's sentence after the resume's paragraph; off, the Privacy part is as before", async ({ visitor }) => {
  const privacy = async flags => {
    const page = await open(visitor, "#/about", { flags });
    await page.locator("#about-privacy").waitFor();
    return { page, html: await page.locator("#about-privacy").evaluate(e => e.outerHTML), keys: await page.locator("#about-privacy p").evaluateAll(ps => ps.map(p => p.dataset.privacy)) };
  };
  const on = await privacy(ON);
  expect(on.keys).toEqual(["privacyEmail", "privacyTyped", "privacyResume", "privacyExtras", "privacySell", "privacyRemove"]);
  await expect(on.page.locator('#about-privacy p[data-privacy="privacyResume"] + p')).toHaveText("What you add under “Add more about you” goes to the project writer too. We do not store it.");
  expect(Copy.about.privacyExtras).toBe("What you add under “Add more about you” goes to the project writer too. We do not store it.");
  const five = ["privacyEmail", "privacyTyped", "privacyResume", "privacySell", "privacyRemove"];
  const off = await privacy(OFF);
  expect(off.keys).toEqual(five);
  await expect(off.page.locator("#main")).not.toContainText(Copy.about.privacyExtras);
  // the only difference the flag makes is that one paragraph
  expect(on.html.replace(/<p class="small" data-privacy="privacyExtras">[^<]*<\/p>/, "")).toBe(off.html);
  // the box needs the front door: the extras flag on with the front door off draws the five
  const noDoor = await privacy({ ...ON, FRONT_DOOR_ENABLED: false });
  expect(noDoor.keys).toEqual(five);
  for (const p of [on.page, off.page, noDoor.page]) expect(unexpected(p.consoleErrors)).toEqual([]);
});
