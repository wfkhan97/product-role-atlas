// A long resume and a refused write (2026-12-08, fix/resume-cut; CONFIG.RESUME_CUT_ENABLED), with web/config.js as it
// ships (the fixture's `shipped`; the flag's off case sets it off in the page). /api/open is stubbed (no model call),
// every other /api/* answers 503 and the Supabase REST endpoint is stubbed, its events POSTs read. The thread: a resume
// file of 45,000 characters gets one line under its answer saying how many of its words were read, the request that
// leaves the browser carries at most 40,000 characters of it, and the cards arrive. A refused write (a 400) says what to
// change with no Try again and counts open_refused_<code>. The older wait (CHAT_INTAKE_ENABLED off in the page): a
// refusal with no Try again, and a reload that writes again. The flag off: the whole text, and a refusal is today's
// failure line with Try again.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, L = FD.intake;
// web/app.js does not load under the runner (its wrapper reads `this`): the cap is web/api/tree.js's, which
// tests/web/resume_cut.test.mjs holds equal to Routes.OpenFlow.MAX_TEXT, and the cut is cutResume's
const MAX = require("../../web/api/tree.js").LIMITS.text;
const words = t => { const x = t.trim(); return x ? x.split(/\s+/).length : 0; };
// with RESUME_CUT_WORD_ENABLED on as shipped (2026-12-08) the cut ends at a whole word: the thread's own rule
// (Routes.OpenFlow.wordCut, which tests/web/room_findings.test.mjs holds; written out here as app.js does not load)
const wordCut = (t, max) => { if (t.length <= max) return t; const k = t.slice(0, max); if (/\s/.test(t[max])) return k.trimEnd(); const at = k.search(/\s\S*$/); return at > 0 ? k.slice(0, at).trimEnd() : /[\uD800-\uDBFF]$/.test(k) ? k.slice(0, -1) : k; };
const OpenFlow = { MAX_TEXT: MAX, cutResume: t => { const full = t.replace(/\u0000/g, "").trim(), kept = wordCut(full, MAX); return { cut: full.length > MAX, text: full.length > MAX ? kept : t, words: words(kept), totalWords: words(full) }; } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
const EMAIL = "ui-harness@gmail.com";
// a real resume's lines over and over, to 45,000 characters
const BIG = (TEXT + "\n\n").repeat(Math.ceil(45000 / (TEXT.length + 2))).slice(0, 45000);
const bigFile = { name: "long_resume.txt", mimeType: "text/plain", buffer: Buffer.from(BIG) };
const fmt = n => Number(n).toLocaleString("en-US");
const CUT = OpenFlow.cutResume(BIG);
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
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
const ok = () => ({ status: 200, body: { ok: true, projects: SET1, model: "claude-opus-5-5", dropped: [] } });

// `answer(body, n)`: the stub's reply to the nth write; page.asked: the /api/open bodies; page.events: the events rows
async function open(visitor, hash, { storage = {}, answer = ok, flags = null } = {}) {
  const page = await visitor.open({ storage: { "door.where": "", ...storage }, intake: false, shipped: true });
  page.asked = []; page.events = [];
  const ctx = page.context();
  if (flags) await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const body = r.request().postDataJSON(); page.asked.push(body);
    const a = answer(body, page.asked.length);
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) }).catch(() => { });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const post = r.request().method() === "POST";
    if (post && /\/rest\/v1\/events/.test(r.request().url())) { const b = r.request().postDataJSON(); page.events.push(...(Array.isArray(b) ? b : [b])); }
    return r.fulfill({ status: post ? 201 : 200, contentType: "application/json", body: post ? "" : "[]" });
  });
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "attached" });
  return page;
}
const asked = (page, text) => page.locator("#ic-log .msg.bot .msg-title", { hasText: text });
const chip = (page, name) => page.locator("#ic-log button.ic-chip:not([disabled])", { hasText: name });
const sendBtn = page => page.locator("#ic-send");
const box = page => page.locator("#ic-q");
const ctas = page => page.events.filter(e => /^cta_/.test(e.name)).map(e => `${e.cta}:${e.name.slice(4)}`);
// the failed writes' console lines are expected here: a refusal and the off case's 413
const others = page => unexpected(page.consoleErrors).filter(e => !/Error: open (400|413|503)|status of (400|413)/.test(e.text));
const cutLine = page => page.locator("#ic-log .msg.bot .msg-title", { hasText: Copy.fill(FD.resume.cut, { read: fmt(CUT.words), total: fmt(CUT.totalWords) }) });

// the thread with a resume file, the shortest way to the email; then the email sends the write
async function toWrite(page, file) {
  await expect(asked(page, L.role.q)).toBeVisible();
  await chip(page, "Product Marketing Manager").click();
  await expect(asked(page, L.companies.q)).toBeVisible();
  await sendBtn(page).click();
  await expect(asked(page, L.resume.q)).toBeVisible();
  await page.locator("#ic-file-resume").setInputFiles(file);
  await expect(asked(page, L.extras.q)).toBeVisible({ timeout: 30_000 });
}
async function finish(page) {
  await sendBtn(page).click();
  await expect(asked(page, L.code.q)).toBeVisible();
  await chip(page, L.code.options.ai_tools).click();
  await expect(asked(page, L.tools.q)).toBeVisible();
  await sendBtn(page).click();
  await chip(page, "LinkedIn").click();
  await expect(asked(page, L.email.q)).toBeVisible();
  await box(page).fill(EMAIL); await box(page).press("Enter");
}

test("a resume of 45,000 characters: one line says how much was read, the request carries 40,000 at most, the cards arrive", async ({ visitor }) => {
  expect(CUT.cut).toBe(true);
  const page = await open(visitor, "#/map/find");
  await toWrite(page, bigFile);
  // the line, right under the resume's answer, and the thread goes on (no step)
  await expect(cutLine(page)).toBeVisible();
  const order = await page.locator("#ic-log > .ic-item-wrap").evaluateAll(ns => ns.map(n => n.dataset.key));
  expect(order.indexOf("bot:resume:2")).toBe(order.indexOf("me:resume:1") + 1);
  await finish(page);
  await expect(page.locator(".ic-ready")).toBeVisible();
  expect(page.asked).toHaveLength(1);
  expect(page.asked[0].text.length).toBeLessThanOrEqual(OpenFlow.MAX_TEXT);
  expect(page.asked[0].text).toBe(CUT.text);
  await page.locator(".ic-ready a.btn").click();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  // the line is in no event and no console line; the cut counts nothing
  expect(JSON.stringify(page.events)).not.toContain(fmt(CUT.words));
  expect(others(page)).toEqual([]);
});

test("a refused write (400): the line says what to change, no Try again, counted by its code; Change and a new resume write again", async ({ visitor }) => {
  const page = await open(visitor, "#/map/find", { answer: (b, n) => n === 1 ? { status: 400, body: { error: "text_too_short" } } : ok() });
  await toWrite(page, { name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from(TEXT) });
  await expect(page.locator("#ic-log .msg.bot .msg-title", { hasText: FD.resume.cut.split(",")[0] })).toHaveCount(0, { timeout: 1000 });
  await finish(page);
  const fail = page.locator("#ic-log .ic-fail");
  await expect(fail).toHaveText(FD.refused.short);
  await expect(page.locator("#ic-log button", { hasText: L.writing.retry })).toHaveCount(0);
  await expect.poll(() => ctas(page)).toContain("open_refused_text_too_short:shown");
  expect(ctas(page)).not.toContain("open_fail_other:shown");
  expect(page.asked).toHaveLength(1);
  // Change under the resume's answer, a new file: the write goes again and the cards arrive
  await page.locator("#ic-log .msg.me", { hasText: "resume.txt" }).getByRole("button").click();
  await page.locator("#ic-file-resume").setInputFiles({ name: "resume2.txt", mimeType: "text/plain", buffer: Buffer.from(TEXT + "\nMore lines.") });
  await expect(page.locator(".ic-ready")).toBeVisible({ timeout: 30_000 });
  expect(page.asked).toHaveLength(2);
  expect(others(page)).toEqual([]);
});

test("the older wait (CHAT_INTAKE_ENABLED off in the page): a refusal shows its line with no Try again; one no answer mends writes again at a reload", async ({ visitor }) => {
  const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
  const t = JSON.parse(HELD_TREE); t.email = EMAIL; t.cards = null;
  const page = await open(visitor, "#/home", { flags: { CHAT_INTAKE_ENABLED: false }, storage: { resume: RESUME, "open.tree": JSON.stringify(t), "door.email": EMAIL, "door.seen": "1" }, answer: (b, n) => n === 1 ? { status: 503, body: { error: "not_configured" } } : ok() });
  await expect(page.locator("#fd-fail")).toHaveText(FD.refused.other);
  await expect(page.locator("#fd-retry")).toHaveCount(0);
  await expect.poll(() => ctas(page)).toContain("open_refused_not_configured:shown");
  // the line says to reload the page: the reload writes again
  await page.reload();
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  expect(page.asked).toHaveLength(2);
});

test("the flag off: the whole resume goes, no line, and a 413 is today's failure line with Try again", async ({ visitor }) => {
  const page = await open(visitor, "#/map/find", { flags: { RESUME_CUT_ENABLED: false }, answer: () => ({ status: 413, body: { error: "text_too_long" } }) });
  await toWrite(page, bigFile);
  await expect(page.locator("#ic-log .msg.me", { hasText: "long_resume.txt" })).toBeVisible();
  await expect(cutLine(page)).toHaveCount(0);
  await finish(page);
  await expect(page.locator("#ic-log .ic-fail")).toHaveText(L.writing.failed);
  await expect(page.locator("#ic-log button", { hasText: L.writing.retry })).toBeVisible();
  expect(page.asked[0].text).toBe(BIG.trim());
  await expect.poll(() => ctas(page)).toContain("open_fail_other:shown");
  expect(ctas(page).some(c => c.startsWith("open_refused_"))).toBe(false);
});
