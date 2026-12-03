// Explore careers' level filter (2026-12-02; web/levels.js, PLAN.md "Explore careers filters by level"), on a phone
// and a desktop: four labelled boxes in a fieldset on a field's roles and on Explore careers' role lists; all checked
// with no résumé, a résumé's levels with one (and the line that says so); a choice kept in this browser
// (localStorage account.prefs) over a reload and, with accounts forced on and PostgREST stubbed as accounts.spec.mjs
// stubs it, pushed to user_state once; every role card's level line; a level with no postings in a role hides it;
// nothing checked leaves the way back; axe finds nothing in the filter or the cards. /api/* answers 503 here (no
// model call), and the guide reads every screen as seen.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, GENERAL_EMAIL } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js");
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "web");
const M = JSON.parse(fs.readFileSync(path.join(WEB, "data", "graph_mba.json"), "utf8"));
const LV = Copy.explore.levels, WORDS = Copy.jobs.levels;
const IDS = ["associate", "mid", "staff", "director"];

// a role's postings at the four words, folded by hand as web/levels.js folds them (the web scripts other than copy.js
// do not load in the spec runner); a field where checking Lead or principal alone hides roles (an MBA role with no
// lead postings in the year)
const FOLD = { associate: "associate", mid: "mid", senior: "mid", staff: "staff", group: "staff", director: "director", vp: "director", cpo: "director" };
const at = (f, levels) => Object.entries(M.roles[f].by_level).reduce((a, [l, n]) => a + (levels.includes(FOLD[l]) ? n : 0), 0);
const HIDE = M.groups.map(g => ({ id: g.id, families: g.families, hidden: g.families.filter(f => !at(f, ["staff"])) })).find(g => g.id !== "product" && g.hidden.length);
const FIELD = "finance", NROLES = M.groups.find(g => g.id === FIELD).families.length;
// the words web/levels.js gives the corporate ladder (graph_mba.json ladders.corporate), which every finance role is on;
// tests/web/levels.test.mjs checks the rule against every ladder
const CORP = { associate: "Analyst / associate", mid: "Manager / Senior manager", staff: "Lead / principal", director: "Director / VP" };
const box = (page, id) => page.locator(`#lvf input[name="lv"][value="${id}"]`);

const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "classes", "jobs", "skills", "role", "fit", "explore", "field", "network", "you", "about", "course", "play", "professor", "event"].map(k => [k, 99])));
const resume = text => JSON.stringify({ name: "cv.txt", text, words: text.split(/\s+/).filter(Boolean).length, inferred: [], aiRead: false });
// an MBA student who was a data engineer for five years (the owner's case), and a finance director of sixteen years
const STUDENT = resume(`Sam Park
EDUCATION
Cornell University, Johnson MBA, Expected May 2027
EXPERIENCE
Data Engineer, Gamma Co  Jul 2020 - Jun 2025
Built data pipelines in Python and SQL for the finance team; automated reporting.`);
const SENIOR = resume(`Jordan Lee
EXPERIENCE
Director of Finance, Acme Corp  Jan 2015 - Present
Led financial planning and analysis for a $2B business unit, built the annual budget and forecasts.
Senior Financial Analyst, Beta Inc  Jun 2010 - Dec 2014
Built models for capital allocation and reported variances to the CFO.
EDUCATION
BS Finance, State University 2010`);

async function visit(visitor, storage = {}) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": GUIDE_SEEN, ...storage } });
  await page.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  return page;
}
const boxes = page => page.locator('#lvf input[name="lv"]');
const checked = page => page.evaluate(() => [...document.querySelectorAll('#lvf input[name="lv"]:checked')].map(i => i.value));
async function openField(page, id = FIELD) {
  await page.goto(`/#/field/${id}`);
  await expect(page.locator("#lvf")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#fd-roles a.r").first()).toBeVisible();
}

test("no résumé: four labelled boxes in a fieldset, all checked, and every role card names its levels", async ({ visitor }) => {
  const page = await visit(visitor);
  await openField(page);
  await expect(page.locator("#lvf legend")).toHaveText(LV.legend);
  await expect(boxes(page)).toHaveCount(4);
  // one ladder on the screen: the boxes carry its words
  await expect(page.locator("#lvf")).toHaveAttribute("data-ladder", "mba:corporate");
  for (const id of IDS) await expect(page.getByRole("checkbox", { name: CORP[id], exact: true })).toBeChecked();
  await expect(page.getByRole("group", { name: LV.legend })).toBeVisible();
  await expect(page.locator("#lvf-note")).not.toContainText(LV.fromResume);
  const cards = page.locator("#fd-roles a.r");
  await expect(cards).toHaveCount(NROLES);
  for (const c of await cards.all()) await expect(c.locator(".lv")).toHaveText(/(Analyst \/ associate|Manager \/ Senior manager|Lead \/ principal|Director \/ VP) (<1|\d+)%/);
  // a manager role is never the only level on a card: the owner's case, Treasury, shows four
  await expect(page.locator('#fd-roles a.r[data-role="treasury"] .lv')).toContainText(CORP.associate);
  await expect(page.locator('#fd-roles a.r[data-role="treasury"] .lv > span')).toHaveCount(4);
  // the launcher's lists (Explore careers, #/skills): the same boxes and a level line on every row
  await page.goto(`/#/skills?field=${FIELD}`);
  await expect(page.locator("#lf-list a.r").first()).toBeVisible({ timeout: 20_000 });
  await expect(boxes(page)).toHaveCount(4);
  expect(await checked(page)).toEqual(IDS);
  const rows = page.locator("#lf-list a.r");
  await expect(rows).toHaveCount(NROLES);
  for (const r of await rows.all()) await expect(r.locator(".lv")).toBeVisible();
  // a search's hits carry it too
  await page.locator("#lf-q").fill("treasury");
  await expect(page.locator("#lf-list a.r .lv").first()).toBeVisible();
});

test("a bank's Associate is never Manager: on a mixed field the boxes keep the shared words and each card its own ladder's", async ({ visitor }) => {
  const page = await visit(visitor);
  await openField(page, "banking_investing");
  await expect(page.locator("#lvf")).toHaveAttribute("data-ladder", "mixed");
  for (const id of IDS) await expect(page.getByRole("checkbox", { name: WORDS[id], exact: true })).toBeVisible();
  const ib = page.locator('#fd-roles a.r[data-role="ib_associate"] .lv');
  await expect(ib).toContainText("Analyst ");
  await expect(ib).toContainText("Associate / VP ");
  await expect(ib).not.toContainText("Manager");
  // a corporate role on the same field reads its own ladder
  const corp = Object.keys(M.roles).find(f => M.roles[f].group === "banking_investing" && M.roles[f].ladder === "corporate");
  if (corp) await expect(page.locator(`#fd-roles a.r[data-role="${corp}"] .lv`)).toContainText(CORP.mid);
  // a search mixes the ladders too: the shared words on the boxes, the ladder's on each row
  await page.goto("/#/skills?q=associate");
  await expect(page.locator("#lf-list a.r").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#lvf")).toHaveAttribute("data-ladder", "mixed");
  await expect(page.getByRole("checkbox", { name: WORDS.mid, exact: true })).toBeVisible();
  await expect(page.locator('#lf-list a.r[href="#/role/ib_associate"] .lv')).toContainText("Associate / VP");
});

test("a student's résumé checks Analyst or associate and Manager, and says why; a senior one checks the levels above", async ({ visitor }) => {
  const page = await visit(visitor, { resume: STUDENT, you: JSON.stringify({ where: "business", stage: "looking", fields: [] }) });
  await openField(page);
  await expect.poll(() => checked(page)).toEqual(["associate", "mid"]);
  await expect(page.locator("#lvf-note")).toContainText(LV.fromResume);
  await expect(page.locator("#lvf-note [data-lv-all]")).toHaveText(LV.showAll);
  await expect(page.locator("#fd-roles .lv .off").first()).toBeVisible();   // the other levels stay on the cards, muted
  const senior = await visit(visitor, { resume: SENIOR });
  await openField(senior);
  await expect.poll(() => checked(senior)).toEqual(["staff", "director"]);
  await expect(senior.locator("#lvf-note")).toContainText(LV.fromResume);
});

test("a choice is the person's: kept in account.prefs, it wins over the résumé after a reload; the keyboard toggles a box", async ({ visitor }) => {
  const page = await visit(visitor, { resume: STUDENT });
  await openField(page);
  await expect.poll(() => checked(page)).toEqual(["associate", "mid"]);
  const mid = page.getByRole("checkbox", { name: CORP.mid, exact: true });
  await mid.focus();
  await page.keyboard.press("Space");
  await expect(mid).not.toBeChecked();
  await expect(mid).toBeFocused();   // the boxes stay where they are; only the cards are drawn again
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("account.prefs")))).toEqual({ "explore.level": ["associate"] });
  await expect(page.locator("#lvf-note")).not.toContainText(LV.fromResume);
  await page.reload();
  await expect(page.locator("#lvf")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => checked(page)).toEqual(["associate"]);
  // the launcher reads the same choice
  await page.goto(`/#/skills?field=${FIELD}`);
  await expect(page.locator("#lf-list")).toBeVisible({ timeout: 20_000 });
  expect(await checked(page)).toEqual(["associate"]);
  // all four checked by the person is a choice too, kept as such
  await page.locator("[data-lv-all]").click();
  expect(await checked(page)).toEqual(IDS);
  await expect(boxes(page).first()).toBeFocused();
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("account.prefs")))).toEqual({ "explore.level": IDS });
});

test("a level hides the roles with no postings at it, says how many, and nothing checked keeps the way back", async ({ visitor }) => {
  expect(HIDE, "a field where Lead or principal alone hides a role").toBeTruthy();
  const page = await visit(visitor, { "account.prefs": JSON.stringify({ "explore.level": ["staff"] }) });
  await openField(page, HIDE.id);
  await expect(page.locator("#fd-roles a.r")).toHaveCount(HIDE.families.length - HIDE.hidden.length);
  for (const f of HIDE.hidden) await expect(page.locator(`#fd-roles a.r[data-role="${f}"]`)).toHaveCount(0);
  await expect(page.locator("#lvf-note")).toContainText(HIDE.hidden.length === 1 ? LV.hiddenOne : Copy.fill(LV.hidden, { n: HIDE.hidden.length }));
  await expect(page.locator("#lvf-note")).toContainText(LV.sorted);
  // the cards come biggest at the checked level first: their lead counts never rise down the list
  const leads = await page.locator("#fd-roles a.r").evaluateAll(as => as.map(a => a.dataset.role));
  const lead = f => at(f, ["staff"]);
  for (let i = 1; i < leads.length; i++) expect(lead(leads[i - 1])).toBeGreaterThanOrEqual(lead(leads[i]));
  // nothing checked: no card, the line that says so and Show all levels
  await box(page, "staff").uncheck();
  await expect(page.locator("#fd-roles a.r")).toHaveCount(0);
  await expect(page.locator("#lvf-note")).toContainText(LV.none);
  await page.locator("[data-lv-all]").click();
  await expect(page.locator("#fd-roles a.r")).toHaveCount(HIDE.families.length);
  expect(await checked(page)).toEqual(IDS);
  await expect(page.locator("#lvf-note [data-lv-all]")).toHaveCount(0);
});

test("axe finds no fault in the boxes or the cards, and the boxes wrap inside a phone's width", async ({ visitor }) => {
  const page = await visit(visitor, { resume: STUDENT });
  await openField(page);
  await expect.poll(() => checked(page)).toEqual(["associate", "mid"]);
  const r = await new AxeBuilder({ page }).include("#lvf").include("#fd-roles").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: innerWidth, box: document.querySelector("#lvf").scrollWidth, boxW: document.querySelector("#lvf").clientWidth }));
  expect(w.doc).toBeLessThanOrEqual(w.win);
  expect(w.box).toBeLessThanOrEqual(w.boxW + 1);
  // every level word with its share sits whole inside its card (a word never breaks: white-space nowrap)
  const out = await page.locator("#fd-roles a.r").evaluateAll(as => as.flatMap(a => { const r = a.getBoundingClientRect(); return [...a.querySelectorAll(".lv > span")].filter(s => { const b = s.getBoundingClientRect(); return b.right > r.right + 0.5 || b.height > 1.6 * (parseFloat(getComputedStyle(s).lineHeight) || 1.4 * parseFloat(getComputedStyle(s).fontSize)); }).map(s => s.textContent); }));
  expect(out).toEqual([]);
});

// ---------- with accounts on: the choice goes to the account's user_state.prefs, once ----------
const ON = () => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) { c.ACCOUNTS_ENABLED = true; c.GUIDE_ENABLED = false; c.FEEDBACK_ENABLED = false; } } }); };
const ONE = { id: "11111111-aaaa-4aaa-8aaa-111111111111", token: "tok-one", email: "one@cornell.edu" };
test("with accounts on and a session, a change of box sends one user_state upsert carrying prefs[\"explore.level\"]", async ({ visitor }) => {
  test.setTimeout(90_000);
  const page = await visit(visitor);
  await page.context().addInitScript(ON);
  const db = {}, posts = [];
  await page.route(/\.supabase\.co\/auth\/v1\//, async r => {
    const p = new URL(r.request().url()).pathname.replace(/^\/auth\/v1\//, "");
    const session = { access_token: ONE.token, refresh_token: "r-" + ONE.token, expires_in: 3600, token_type: "bearer", user: { id: ONE.id, email: ONE.email } };
    if (p === "otp") return r.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    if (p === "verify" || p === "token") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session) });
    return r.fulfill({ status: 204, body: "" });
  });
  await page.route(/\.supabase\.co\/rest\/v1\//, async r => {
    const req = r.request(), table = new URL(req.url()).pathname.split("/").pop(), m = req.method();
    if (["events", "waitlist", "feedback"].includes(table)) return r.fulfill({ status: 201, body: "" });
    const rows = (db[table] ||= []);
    if (m === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
    if (m === "DELETE") { db[table] = []; return r.fulfill({ status: 204, body: "" }); }
    const row = req.postDataJSON(); if (table === "user_state") posts.push(row);
    if (rows.length && table !== "hearts" && table !== "reads") rows[0] = { ...rows[0], ...row }; else rows.push(row);
    return r.fulfill({ status: 201, body: "" });
  });
  await page.goto("/#/signin");
  await expect(page.locator("#main #si-email")).toBeVisible({ timeout: 20_000 });
  await page.locator("#si-email").fill(ONE.email);
  await page.locator("#si-send").click();
  await expect(page.locator("#main #si-code")).toBeVisible();
  await page.locator("#si-code").fill("123456");
  await page.locator("#si-send").click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBe(ONE.id);
  await page.waitForTimeout(1000);   // the first sync's writes are in
  const before = posts.length;
  await openField(page);
  await box(page, "director").uncheck();
  const want = ["associate", "mid", "staff"];
  await expect.poll(() => posts.slice(before).filter(p => p.prefs && p.prefs["explore.level"]).length, { timeout: 10_000 }).toBe(1);
  await page.waitForTimeout(1200);   // and no second one after the push's debounce
  const sent = posts.slice(before).filter(p => p.prefs && p.prefs["explore.level"]);
  expect(sent).toHaveLength(1);
  expect(sent[0].prefs["explore.level"]).toEqual(want);
  expect(sent[0].user_id).toBe(ONE.id);
});
