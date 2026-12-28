// The employers we cannot read now on Find jobs (2026-12-27; web/unread.js, pipeline.unread_employers), with
// CONFIG.UNREAD_EMPLOYERS_ENABLED set in the page (setFlags; it ships off until its one-line flip). The three files are
// served from fixtures here, so no refresh moves a case: Quillmere Advisory (a made-up name, so no posting holds it) in
// the MBA file, and the employer of the file's first posting in the product file (an employer with postings shown).
//   on, a search names an employer with no posting   the note in the empty state, its link to the board in a new tab
//   on, the Company filter names it                  the same note
//   on, an employer whose postings show              the note under the results, never over a card
//   on, the closed line under the results            "N employers we cannot read now", the list behind it
//   off                                              no file asked for, nothing drawn, the empty state as before
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), W = Copy.jobs.unread, fill = Copy.fill;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));
const JOBS = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "jobs_open.json"), "utf8"));
const SHOWN = JOBS.companies[JOBS.rows[0][1]].name;   // an employer whose postings the screen shows
const NONE = "Quillmere Advisory", NONE_URL = "https://quillmere.wd1.myworkdayjobs.com/External";
const SHOWN_URL = "https://example.com/careers/shown";
const FILES = {
  "unread_employers.json": { reference: "2026-12-22", days: 14, employers: [{ company: SHOWN, url: SHOWN_URL, last_read: "2026-11-30" }] },
  "unread_employers_mba.json": { reference: "2026-12-26", days: 14, employers: [{ company: NONE, url: NONE_URL, last_read: "2026-11-15" }] },
  "unread_employers_tech.json": { reference: "2026-12-24", days: 14, employers: [] },
};

async function open(visitor, hash, { on = true } = {}) {
  const page = await visitor.open({ storage: { "guide.seen": GUIDE_SEEN, "door.seen": "1" }, intake: false });
  const ctx = page.context();
  await setFlags(ctx, { UNREAD_EMPLOYERS_ENABLED: on });
  page.unreadAsked = [];
  await ctx.route(u => /^\/data\/unread_employers/.test(u.pathname), r => {
    const f = new URL(r.request().url()).pathname.split("/").pop(); page.unreadAsked.push(f);
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(FILES[f]) }).catch(() => { });
  });
  await ctx.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }).catch(() => { }));
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#jlist .jcard, #jlist .jempty").first().waitFor({ timeout: 30_000 });
  return page;
}
const search = async (page, q) => { await page.locator("#jsearch input[name=q]").fill(q); await page.locator("#jsearch input[name=q]").press("Enter"); };
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => `${v.id}: ${v.nodes.map(n => n.target.join(" ")).slice(0, 3).join(", ")}`);
const noSideways = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

async function boardLink(link, url, name) {
  await expect(link).toHaveAttribute("href", url);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener");
  await expect(link).toHaveText(fill(W.link, { employer: name }));
}

test("on: a search that names an employer we cannot read gives the note and its board in the empty state", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await search(page, "quillmere");
  const empty = page.locator("#jlist .jempty");
  await expect(empty).toBeVisible();
  const note = empty.locator(".junread-note");
  await expect(note).toHaveCount(1);
  await expect(note).toContainText(fill(W.note, { employer: NONE }));
  await boardLink(note.locator("a"), NONE_URL, NONE);
  await expect(page.locator("#junread-notes")).toBeHidden();   // said once, in the empty state
  expect([...new Set(page.unreadAsked)].sort()).toEqual(["unread_employers.json", "unread_employers_mba.json", "unread_employers_tech.json"]);
  expect(await noSideways(page)).toBe(true);
  for (const scheme of ["light", "dark"]) { await page.emulateMedia({ colorScheme: scheme }); await page.waitForTimeout(300); expect(await serious(page, `unread ${scheme}`)).toEqual([]); }
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("on: the Company filter that names it gives the same note", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs?company=" + encodeURIComponent(NONE));
  const note = page.locator("#jlist .jempty .junread-note");
  await expect(note).toContainText(fill(W.note, { employer: NONE }));
  await boardLink(note.locator("a"), NONE_URL, NONE);
});

test("on: an employer whose postings show gets its note under the results, never over a card", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await search(page, SHOWN);
  await expect(page.locator("#jlist .jcard").first()).toBeVisible();
  const note = page.locator("#junread-notes .junread-note");
  await expect(note).toHaveCount(1);
  await boardLink(note.locator("a"), SHOWN_URL, SHOWN);
  const lastCard = await page.locator("#jlist .jcard").last().boundingBox(), at = await note.boundingBox();
  expect(at.y, "under the last card").toBeGreaterThan(lastCard.y + lastCard.height - 1);
  await expect(page.locator("#jnotes .junread-note")).toHaveCount(0);
  // a search that names no such employer takes the note away
  await search(page, "product manager");
  await expect(page.locator("#jlist .jcard").first()).toBeVisible();
  await expect(page.locator(".junread-note")).toHaveCount(0);
  await expect(page.locator("#junread-notes")).toBeHidden();
});

test("on: one closed line under the results counts them and opens the list, each a link to its board", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  const d = page.locator("#junread");
  await expect(d).toBeVisible();
  await expect(d).not.toHaveAttribute("open", "");
  await expect(d.locator("summary")).toHaveText(fill(W.list, { n: 2 }));
  const first = await page.locator("#jlist .jcard").first().boundingBox(), line = await d.boundingBox();
  expect(line.y, "under the postings").toBeGreaterThan(first.y);
  await d.locator("summary").click();
  await expect(d).toHaveAttribute("open", "");
  await expect(d.locator("p")).toHaveText(W.listLead);
  const links = d.locator(".junread-list a");
  await expect(links).toHaveCount(2);
  await expect(d.locator(".junread-list a", { hasText: NONE })).toHaveAttribute("href", NONE_URL);
  for (const a of await links.all()) { await expect(a).toHaveAttribute("target", "_blank"); await expect(a).toHaveAttribute("rel", "noopener"); }
  await expect(d.locator(".junread-list li", { hasText: NONE })).toContainText(fill(W.lastRead, { date: "15 Nov" }));
  // a redraw (a search) keeps the line as the person left it
  await search(page, "analyst");
  await expect(d).toHaveAttribute("open", "");
  expect(await noSideways(page)).toBe(true);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("off: no file is asked for and the screen is as before", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs", { on: false });
  await search(page, "quillmere");
  await expect(page.locator("#jlist .jempty")).toBeVisible();
  await expect(page.locator(".junread-note, #junread, .junread-box")).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(page.unreadAsked).toEqual([]);
  expect(await page.evaluate(() => performance.getEntriesByType("resource").some(e => /unread_employers/.test(e.name)))).toBe(false);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
