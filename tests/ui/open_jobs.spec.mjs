// The Projects flow's sample jobs (2026-12-02): on the roles step, once a role is picked, one box searches the open
// postings of the picked roles (Browse jobs' search, through the same client: run with the worker flag off and on),
// grouped by role when there are several; a company the words name gets its own row that picks its newest postings;
// three at most, each a row that comes off; a role removed takes its jobs; Browse jobs' "A project for this job"
// arrives with the job picked; the picks reach /api/open as jobs and as the posting text. The postings are the real
// web/data/jobs_open.json; what a test expects of them is worked out here from the same file with web/jobs.js, so a
// refresh of the file changes no line. /api/open is stubbed, so no model is called.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, FRONT_ON } from "./fixtures.mjs";

// the six-step flow, which the front door replaces: run with the front door off only
test.skip(() => FRONT_ON, "the front door's question 1 takes a company, not sample jobs (front_door.spec.mjs: a company's newest postings as the jobs)");

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), O = Copy.map.open, JO = O.jobs;
// web/jobs.js is a classic script whose wrapper reads `this`, which Playwright's loader leaves undefined: run it in a
// context of its own, with the words it reads
const Jobs = (() => { const m = { exports: {} }; vm.runInNewContext(fs.readFileSync(fileURLToPath(new URL("../../web/jobs.js", import.meta.url)), "utf8"), { module: m, Copy, URL, URLSearchParams, setTimeout }); return m.exports; })();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const ON = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: false, SESSION_URL: null };
const flags = extra => [x => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) Object.assign(c, x); } }); }, extra];

// the postings as the site reads them, and the roles' keys (Jobs.roleKey: pmm and product.pmm are one role)
const STORE = Jobs.openStore(JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "jobs_open.json"), "utf8")), true);
const KEY = Jobs.roleKey(STORE.meta), inRole = role => r => KEY(r.role) === KEY(role);
const PMM = STORE.rows.filter(inRole("pmm"));
// the company with the most PMM postings: its name typed whole names it
const BY = {}; for (const r of PMM) BY[r.company] = (BY[r.company] || 0) + 1;
const CO = Object.keys(BY).sort((a, b) => BY[b] - BY[a] || a.localeCompare(b))[0];
// a posting two role sets hold is two rows of the file and one in every answer (Jobs.answer drops the copies), so the
// company's rows here are the answer's: with the copies in, a copy of the picked job would be expected beside it
const CO_ROWS = Jobs.dedupe(PMM.filter(r => r.company === CO)).rows;
const flowOf = page => page.evaluate(() => JSON.parse(localStorage.getItem("open.flow")));
const step = page => page.evaluate(() => (/^#\/map\/find\/(\w+)/.exec(location.hash) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").waitFor(); };
const tools = kind => [{ name: "WriterOne", url: null, free: null, own: false }].map(t => ({ ...t, kind }));
const project = i => ({
  id: `p${i}`, level: i === 3 ? "intermediate" : "beginner", title: `Project ${i} for a payments launch`, ship: "A page that compares three launches.", atlas_skills: ["positioning_messaging"],
  steps: ["Pick three launches.", "Compare them.", "Publish the page."], prompt: "Help me compare three launches.",
  build_with: { kind: "research", examples: ["WriterOne"], tools: tools("research") }, live_on: { place: "linkedin" }, share: null,
  why_role: { text: "The job asks for launches.", posting_quote: null }, why_person: { text: "You ran launches.", resume_quote: null },
});

async function visitorAt(visitor, hash, config = ON) {
  const page = await visitor.open({ storage: { "door.email": "", "door.where": "", "door.seen": "1", resume: RESUME }, intake: false });
  page.asked = [];
  const ctx = page.context();
  await ctx.addInitScript(...flags(config));
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    page.asked.push(r.request().postDataJSON());
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, projects: [1, 2, 3].map(project), model: "claude-opus-5-5", dropped: [] }) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main .page h1").first().waitFor({ state: "visible" });
  return page;
}
const box = page => page.locator("#sp-jq");
const search = async (page, q) => { await box(page).fill(q); await expect(page.locator("#sp-jlist [role=option]").first()).toBeVisible({ timeout: 20_000 }); };

for (const worker of [false, true]) {
  test(`sample jobs (worker ${worker ? "on" : "off"}): a combobox over the picked role's open jobs; a job by the keyboard, the company row takes its newest, three at most; a row comes off; a reload keeps them`, async ({ visitor }) => {
    const page = await visitorAt(visitor, "#/map?role=pmm", { ...ON, JOBS_WORKER_ENABLED: worker });
    await at(page, "roles");
    await expect(page.locator("#sp-q"), "no role search on this step").toHaveCount(0);
    await expect(page.locator("#sp-jobs-h")).toHaveText(JO.title);
    await expect(box(page)).toHaveAttribute("role", "combobox");
    await expect(box(page)).toHaveAttribute("aria-expanded", "false");
    await expect(box(page)).toHaveAttribute("aria-label", JO.label);
    // the paste box sits under the search, closed
    await expect(page.locator("#sp-posting summary")).toHaveText(JO.paste);
    await expect(page.locator("#sp-posting-text")).toBeHidden();
    // the company typed whole: its row first, then that role's jobs (each one of the role's open postings)
    await search(page, CO);
    await expect(box(page)).toHaveAttribute("aria-expanded", "true");
    await expect(box(page)).toHaveAttribute("aria-controls", "sp-jlist");
    await expect(page.locator("#sp-jlist")).toHaveAttribute("role", "listbox");
    const opts = page.locator("#sp-jlist [role=option]");
    await expect(opts.first()).toHaveText(new RegExp(`^${Copy.fill(JO.anyAtOne, { company: CO, n: "XX" }).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("XX", "\\d+")}$`));
    await expect(opts.first()).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#sp-jlist .sp-jg-h"), "one role: no group heading").toHaveCount(0);
    const shown = await page.locator("#sp-jlist [data-job]").evaluateAll(xs => xs.map(x => x.dataset.job));
    expect(shown.length).toBeGreaterThan(0);
    const pmmIds = new Set(PMM.map(r => r.id));
    expect(shown.filter(id => !pmmIds.has(id)), "only the picked role's postings").toEqual([]);
    // the arrow keys move the mark; Enter picks the marked job
    await page.keyboard.press("ArrowDown");
    await expect(box(page)).toHaveAttribute("aria-activedescendant", "sp-job-1");
    await expect(opts.nth(1)).toHaveAttribute("aria-selected", "true");
    const first = await opts.nth(1).getAttribute("data-job");
    await page.keyboard.press("Enter");
    await expect(page.locator("#sp-jpicked-h")).toHaveText(JO.picked);
    await expect(page.locator(".sp-jrow")).toHaveCount(1);
    const firstRow = STORE.byId.get(first);
    await expect(page.locator("#sp-jsay")).toHaveText(Copy.fill(JO.added, { title: firstRow.title, company: firstRow.company }));
    await expect(box(page)).toBeFocused();
    await expect(box(page)).toHaveValue("");
    expect((await flowOf(page)).jobs).toEqual([first]);
    // the company row: its newest postings, as many as fit under three
    await search(page, CO);
    await expect(page.locator(`#sp-jlist [data-job="${first}"]`), "a picked job is not offered again").toHaveCount(0);
    await page.keyboard.press("Enter");
    const want = [first, ...Jobs.companyPick(CO_ROWS, [first], 3)];
    await expect.poll(async () => (await flowOf(page)).jobs).toEqual(want.slice(0, 3));
    await expect(page.locator(".sp-jrow")).toHaveCount(Math.min(3, want.length));
    if (want.length >= 3) {
      await expect(box(page), "three picked: the box rests").toBeDisabled();
      await expect(page.locator("#sp-jfull")).toHaveText(JO.full);
      await expect(page.locator("[data-jdrop]").first()).toBeFocused();
    }
    // a row comes off by its button, which names the job
    const gone = STORE.byId.get(want[0]);
    await expect(page.locator(`[data-jdrop="${want[0]}"]`)).toHaveAttribute("aria-label", Copy.fill(JO.removeAria, { title: gone.title, company: gone.company }));
    await page.click(`[data-jdrop="${want[0]}"]`);
    await expect(page.locator("#sp-jsay")).toHaveText(Copy.fill(JO.removed, { title: gone.title, company: gone.company }));
    await expect(box(page)).toBeEnabled();
    await expect(box(page)).toBeFocused();
    expect((await flowOf(page)).jobs).toEqual(want.slice(1, 3));
    // Escape empties the box
    await box(page).fill(CO);
    await expect(box(page)).toHaveAttribute("aria-expanded", "true", { timeout: 20_000 });
    await page.keyboard.press("Escape");
    await expect(box(page)).toHaveValue("");
    await expect(box(page)).toHaveAttribute("aria-expanded", "false");
    // a reload reads the ids again against the postings and shows them
    await page.reload();
    await at(page, "roles");
    await expect(page.locator(".sp-jrow")).toHaveCount(want.slice(1, 3).length, { timeout: 20_000 });
    await expect(page.locator("#sp-jgone")).toHaveCount(0);
    expect(unexpected(page.consoleErrors)).toEqual([]);
  });
}

test("two roles: the hits are grouped by role, under the roles' names; a role removed takes its jobs; a saved id that is no longer open goes with a line", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?role=pmm");
  await at(page, "roles");
  await page.click("#sp-browse [data-toggle='brand_manager']");
  await search(page, "marketing");
  const heads = page.locator("#sp-jlist .sp-jg-h");
  await expect(heads).toHaveCount(2);
  await expect(heads.nth(0)).toHaveText(/^Product Marketing Manager/);
  await expect(heads.nth(1)).toHaveText("Brand Manager");
  const brand = page.locator("#sp-jlist [role=group][aria-labelledby='sp-jg-1'] [data-job]").first();
  const bid = await brand.getAttribute("data-job");
  expect(KEY(STORE.byId.get(bid).role)).toBe(KEY("brand_manager"));
  await brand.click();
  await search(page, "marketing");
  const pid = await page.locator("#sp-jlist [role=group][aria-labelledby='sp-jg-0'] [data-job]").first().getAttribute("data-job");
  await page.click(`#sp-jlist [data-job="${pid}"]`);
  expect((await flowOf(page)).jobs).toEqual([bid, pid]);
  await expect(page.locator(".sp-jrow").nth(0)).toContainText("Brand Manager");
  // Brand Manager removed: its job goes with it, the PMM job stays
  await page.click("[data-drop='brand_manager']");
  await expect(page.locator(".sp-jrow")).toHaveCount(1);
  expect((await flowOf(page)).jobs).toEqual([pid]);
  // an id kept from before that no longer names an open posting: dropped, with one line
  await page.evaluate(id => { const f = JSON.parse(localStorage.getItem("open.flow")); f.jobs = [id, "p999999999"]; localStorage.setItem("open.flow", JSON.stringify(f)); }, pid);
  await page.reload();
  await at(page, "roles");
  await expect(page.locator("#sp-jgone")).toHaveText(JO.gone, { timeout: 20_000 });
  await expect(page.locator(".sp-jrow")).toHaveCount(1);
  expect((await flowOf(page)).jobs).toEqual([pid]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("from Browse jobs: job=<id> arrives picked; an unknown id, or one of another role, is left out without a word", async ({ visitor }) => {
  const row = PMM.find(r => r.role === "pmm") || PMM[0];
  const page = await visitorAt(visitor, `#/map?role=${row.role}&job=${row.id}`);
  await at(page, "roles");
  await expect(page.locator(".sp-jrow")).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator(".sp-jrow")).toContainText(row.title);
  expect((await flowOf(page)).jobs).toEqual([row.id]);
  await expect(page.locator("#sp-jgone")).toHaveCount(0);
  const other = STORE.rows.find(r => KEY(r.role) !== KEY("pmm") && r.role && !r.role.startsWith("tech."));
  for (const id of ["p999999999", other.id]) {
    const p2 = await visitorAt(visitor, `#/map?role=pmm&job=${id}`);
    await at(p2, "roles");
    await box(p2).focus();   // the postings load; nothing is added
    await expect.poll(() => p2.evaluate(() => !!document.querySelector("#sp-jobs"))).toBe(true);
    await p2.waitForTimeout(1500);
    await expect(p2.locator(".sp-jrow")).toHaveCount(0);
    await expect(p2.locator("#sp-jgone")).toHaveCount(0);
    expect((await flowOf(p2)).jobs).toEqual([]);
  }
});

test("the picks reach /api/open: the jobs' title, company and role, and their text with the pasted posting as the posting", async ({ visitor }) => {
  const row = PMM.find(r => r.role === "pmm") || PMM[0];
  const page = await visitorAt(visitor, `#/map?role=${row.role}&job=${row.id}`);
  await at(page, "roles");
  await expect(page.locator(".sp-jrow")).toHaveCount(1, { timeout: 20_000 });
  await page.locator("#sp-posting summary").click();
  await page.fill("#sp-posting-text", "We need positioning and launches.");
  await page.click("#sp-go");
  await at(page, "resume"); await page.click("#sp-go");
  await at(page, "tech"); await page.click(`[data-tech="no_code"]`);
  await at(page, "tools"); await page.click("#sp-go");
  await at(page, "share"); await page.click("#sp-go");
  await at(page, "email");
  await page.fill("#sp-email", "ui-harness@gmail.com");
  await page.click("#sp-go");
  await expect.poll(() => page.asked.length, { timeout: 20_000 }).toBe(1);
  const body = page.asked[0];
  expect(body.jobs).toEqual([{ title: row.title, company: row.company, role: row.role }]);
  expect(body.posting.startsWith(`Job 1: ${row.title} at ${row.company}\n`)).toBe(true);
  expect(body.posting).toContain("\n\n---\n\nA posting the person pasted:\nWe need positioning and launches.");
  expect(body.posting.length).toBeLessThanOrEqual(20000);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")));
  expect(kept.jobs.map(j => j.id)).toEqual([row.id]);
  expect(kept.pasted).toBe("We need positioning and launches.");
  // "Change answers" comes back with the job picked and the pasted text alone in its box
  await page.evaluate(() => { location.hash = "#/map/find/roles"; });
  await at(page, "roles");
  await expect(page.locator(".sp-jrow")).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator("#sp-posting-text")).toHaveValue("We need positioning and launches.");
});
