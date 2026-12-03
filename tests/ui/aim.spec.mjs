// Roles you're aiming for, the one role search and the level carried (2026-12-02). On Recommended for you (#/skills)
// a résumé on file shows "Roles you're aiming for": optional, a role search (web/rolesearch.js) with the combobox's
// keys and names, chips with ×, kept as you.aim, and the roles redrawn with the aimed one first. The search finds a
// role by its postings' titles ("financial analyst" finds FP&A). The open flow's roles step has the same keys. A level
// chip sends level_set only with CONFIG.LEVEL_EVENT_ENABLED on. The résumé is the grad_student_new fixture of
// evals/resumes/, never a real person's.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, waitForScreen, gotoHash, GENERAL_EMAIL, unexpected } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "evals", "resumes", "grad_student_new.txt"), "utf8");
const RESUME = JSON.stringify({ text: TEXT, name: "grad_student_new.txt", words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));
// a flag set in the page after config.js assigns CONFIG
const flags = set => [s => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) Object.assign(c, s); } }); }, set];

async function open(visitor, { resume = true, set = {} } = {}) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": GUIDE_SEEN, ...(resume ? { resume: RESUME } : {}) } });
  await page.addInitScript(...flags(set));
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  await gotoHash(page, "#/skills");
  await page.locator("#lf-side .lf-step").first().waitFor();
  return page;
}
const you = page => page.evaluate(() => JSON.parse(localStorage.getItem("you") || "null"));

test("Roles you're aiming for: a role search with the combobox's keys, found by a posting title; chips; kept; the roles redrawn with it first", async ({ visitor }) => {
  test.setTimeout(120_000);
  const page = await open(visitor);
  const RC = await page.evaluate(() => window.Copy.skills.rec), A = await page.evaluate(() => window.Copy.map.flow.aim);
  await expect(page.locator("#lf-rec [data-rec-role]").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#lf-aim-h")).toHaveText(RC.aimHead);
  await expect(page.locator("#lf-aim")).toContainText(RC.aimLead);
  const q = page.locator("#lf-aim-q");
  await expect(q).toHaveAttribute("role", "combobox");
  await expect(q).toHaveAttribute("aria-expanded", "false");
  // a job title no role is named: the roles whose postings carry it
  await q.fill("financial analyst");
  const fpa = page.locator('#lf-aim-search [role="option"][data-add="fpa"]');
  await expect(fpa).toBeVisible({ timeout: 60_000 });
  await expect(fpa).toContainText(A.fromTitle.split("{")[0].trim());
  await expect(q).toHaveAttribute("aria-expanded", "true");
  const list = await q.getAttribute("aria-controls");
  await expect(page.locator(`#${list}`)).toHaveAttribute("role", "listbox");
  // the first option is marked; ↓ moves the mark, ↑ moves it back, and the box names the marked one
  const marked = () => page.locator(`#${list} [role="option"][aria-selected="true"]`);
  await expect(marked()).toHaveCount(1);
  const first = await marked().getAttribute("id");
  await expect(q).toHaveAttribute("aria-activedescendant", first);
  await q.press("ArrowDown");
  const second = await marked().getAttribute("id");
  expect(second).not.toBe(first);
  await expect(q).toHaveAttribute("aria-activedescendant", second);
  await q.press("ArrowUp");
  await expect(q).toHaveAttribute("aria-activedescendant", first);
  // Escape empties the box and closes the list
  await q.press("Escape");
  await expect(q).toHaveValue("");
  await expect(q).toHaveAttribute("aria-expanded", "false");
  // ↓ to FP&A and Enter adds it
  await q.fill("financial analyst");
  await expect(fpa).toBeVisible({ timeout: 30_000 });
  const n = await page.locator(`#${list} [role="option"]`).evaluateAll(os => os.findIndex(o => o.dataset.add === "fpa"));
  for (let i = 0; i < n; i++) await q.press("ArrowDown");
  await expect(fpa).toHaveAttribute("aria-selected", "true");
  await q.press("Enter");
  await expect(page.locator('#lf-aim [data-aim-drop="fpa"]')).toBeVisible();
  await expect(page.locator("#lf-aim-q")).toBeFocused();
  expect((await you(page)).aim).toEqual(["fpa"]);
  // the roles drawn again: the aimed one first in its group, and it says so
  const aimed = page.locator('#lf-rec [data-rec-role="fpa"]');
  await expect(aimed).toBeVisible({ timeout: 30_000 });
  await expect(aimed).toHaveAttribute("data-aimed", "");
  await expect(aimed.locator(".m")).toContainText(RC.aimed);
  expect(await aimed.evaluate(a => a.parentElement.firstElementChild === a)).toBe(true);
  // a click adds a second; a picked role is never offered again
  await page.locator("#lf-aim-q").fill("product manager");
  await expect(page.locator('#lf-aim-search [role="option"]').first()).toBeVisible();
  await page.locator('#lf-aim-search [role="option"]').first().click();
  await expect(page.locator("#lf-aim [data-aim-drop]")).toHaveCount(2);
  await page.locator("#lf-aim-q").fill("fp&a");
  await expect(page.locator('#lf-aim-search [data-add="fpa"]')).toHaveCount(0);
  // the × removes a role; a reload keeps what is left
  await page.locator('#lf-aim [data-aim-drop="fpa"]').click();
  await expect(page.locator("#lf-aim [data-aim-drop]")).toHaveCount(1);
  expect((await you(page)).aim).toHaveLength(1);
  await page.reload();
  await expect(page.locator("#lf-aim [data-aim-drop]")).toHaveCount(1);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("three roles at most: the search closes and says why; nothing is required", async ({ visitor }) => {
  test.setTimeout(90_000);
  const page = await open(visitor);
  const RC = await page.evaluate(() => window.Copy.skills.rec);
  for (const word of ["treasury", "brand", "recruiter"]) {
    await page.locator("#lf-aim-q").fill(word);
    await page.locator('#lf-aim-search [role="option"]').first().waitFor();
    await page.locator("#lf-aim-q").press("Enter");
  }
  await expect(page.locator("#lf-aim [data-aim-drop]")).toHaveCount(3);
  await expect(page.locator("#lf-aim-q")).toBeDisabled();
  await expect(page.locator("#lf-aim")).toContainText(RC.aimFull);
  // with no aim at all the roles are drawn as before: the box is optional
  for (let i = 0; i < 3; i++) await page.locator("#lf-aim [data-aim-drop]").first().click();
  expect((await you(page)).aim).toBeUndefined();
  await expect(page.locator("#lf-rec [data-aimed]")).toHaveCount(0);
});

test("without a résumé there is no aim box; the screen asks for nothing", async ({ visitor }) => {
  const page = await open(visitor, { resume: false });
  await expect(page.locator("#lf-aim")).toHaveCount(0);
});

test("a level chip sends level_set only with LEVEL_EVENT_ENABLED on, with the level and no text", async ({ visitor }) => {
  test.setTimeout(90_000);
  for (const on of [false, true]) {
    const page = await open(visitor, { set: { LEVEL_EVENT_ENABLED: on } });
    const sent = [];
    page.on("request", r => { if (/\/rest\/v1\/events/.test(r.url()) && r.method() === "POST") { try { sent.push(JSON.parse(r.postData())); } catch { } } });
    await page.locator('#lf-assume [data-level="mid"]').click();
    await expect(page.locator('#lf-assume [data-level="mid"]')).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(500);
    const level = sent.filter(b => b.name === "level_set");
    if (!on) expect(level).toEqual([]);
    else { expect(level).toHaveLength(1); expect(level[0].level).toBe("mid"); expect(level[0].surface).toBe("skills"); }
  }
});

test("the open flow's roles step: the same search, its keys and a role found by its postings' titles", async ({ visitor }) => {
  test.setTimeout(90_000);
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": GUIDE_SEEN } });
  await page.goto("/#/map");
  await page.locator(".sp-ask").waitFor();
  const q = page.locator("#sp-q");
  await expect(q).toHaveAttribute("role", "combobox");
  await q.fill("financial analyst");
  await expect(page.locator('#sp-search [role="option"][data-add="fpa"]')).toBeVisible({ timeout: 60_000 });
  const first = await page.locator('#sp-search [role="option"][aria-selected="true"]').getAttribute("id");
  await q.press("ArrowDown");
  await expect(q).not.toHaveAttribute("aria-activedescendant", first);
  await q.press("ArrowUp");
  await expect(q).toHaveAttribute("aria-activedescendant", first);
  const id = await page.locator(`#${first}`).getAttribute("data-add");
  await q.press("Enter");
  await expect(page.locator(`[data-drop="${id}"]`)).toBeVisible();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("open.flow")))).roles).toEqual([id]);
});
