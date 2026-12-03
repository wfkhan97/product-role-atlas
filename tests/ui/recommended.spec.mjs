// Recommended for you (#/skills, 2026-12-02): the résumé first; with one on file, ten roles that fit in two groups,
// the person's level as chips that redraw everything at once and keep the level (you.level), and the open postings
// that fit at that level, with Find jobs' worker off and on. Without a résumé, a chip says so and the fields stay
// below. The résumé is the grad_student_new fixture of evals/resumes/, never a real person's.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, waitForScreen, gotoHash, GENERAL_EMAIL } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "evals", "resumes", "grad_student_new.txt"), "utf8");
const RESUME = JSON.stringify({ text: TEXT, name: "grad_student_new.txt", words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));
const flag = on => [x => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) c.JOBS_WORKER_ENABLED = x; } }); }, on];

async function open(visitor, { resume = true, worker = false } = {}) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": GUIDE_SEEN, ...(resume ? { resume: RESUME } : {}) } });
  await page.addInitScript(...flag(worker));
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  await gotoHash(page, "#/skills");
  await page.locator("#lf-side .lf-step").first().waitFor();
  return page;
}
const pressed = page => page.locator('#lf-assume [data-level][aria-pressed="true"]');

for (const worker of [false, true]) test(`a résumé on file: ten roles in two groups, then the jobs that fit at the level (worker ${worker ? "on" : "off"})`, async ({ visitor }) => {
  test.setTimeout(90_000);
  const page = await open(visitor, { worker });
  const C = await page.evaluate(() => window.Copy.skills);
  await expect(page.locator("#main h1")).toHaveText(C.heading);
  // the résumé box comes before the fields
  const side = await page.locator("#lf-side").boundingBox(), tiles = await page.locator(".lf-tiles").boundingBox();
  expect(side.y).toBeLessThan(tiles.y);
  // the roles: ten, in the two groups, each a link to its fit
  await expect(page.locator("#lf-rec [data-rec-role]")).toHaveCount(10, { timeout: 30_000 });
  await expect(page.locator('#lf-rec .lf-group[data-group="near"] h3')).toHaveText(C.rec.near);
  await expect(page.locator('#lf-rec .lf-group[data-group="far"] h3')).toHaveText(C.rec.far);
  expect(await page.locator('#lf-rec .lf-group[data-group="far"] [data-rec-role]').count()).toBeGreaterThanOrEqual(4);
  for (const href of await page.locator("#lf-rec [data-rec-role]").evaluateAll(as => as.map(a => a.getAttribute("href")))) expect(href).toMatch(/^#\/role\/[a-z0-9_.]+\/fit$/);
  // the level the résumé reads as (a student): Analyst or associate, pressed
  await expect(pressed(page)).toHaveCount(1);
  await expect(pressed(page)).toHaveAttribute("data-level", "associate");
  await expect(page.locator("#lf-assume")).toContainText(C.rec.from.resume);
  // the jobs that fit, at that level, and the way to all of them in Find jobs
  await expect(page.locator("#lf-rec [data-rec-job]").first()).toBeVisible({ timeout: 45_000 });
  const nJobs = await page.locator("#lf-rec [data-rec-job]").count();
  expect(nJobs).toBeGreaterThan(0); expect(nJobs).toBeLessThanOrEqual(10);
  await expect(page.locator("#lf-alljobs")).toHaveAttribute("href", /^#\/jobs\?.*level=associate.*sort=fit|^#\/jobs\?.*sort=fit.*level=associate/);
  // which thread held the postings: a worker's own fetch is not in the page's resource list
  const byPage = await page.evaluate(() => performance.getEntriesByType("resource").some(e => /data\/jobs_open\.json/.test(e.name)));
  expect(byPage, worker ? "the worker read the postings" : "the page read the postings").toBe(!worker);
  // each role row says its open postings at the level once the postings answered
  await expect(page.locator("#lf-rec [data-rec-role] .m").first()).toContainText("open at Analyst or associate level");
  // a band or N of M, once each role is read
  await expect(page.locator("#lf-rec [data-rec-role] .n", { hasText: C.rec.reading })).toHaveCount(0, { timeout: 60_000 });
});

test("the level chips: one tap redraws the roles and the jobs at the new level and keeps it as the person's level", async ({ visitor }) => {
  test.setTimeout(90_000);
  const page = await open(visitor);
  await expect(page.locator("#lf-rec [data-rec-job]").first()).toBeVisible({ timeout: 45_000 });
  const before = await page.locator("#lf-rec [data-rec-job]").evaluateAll(as => as.map(a => a.dataset.recJob));
  await page.locator('#lf-assume [data-level="mid"]').click();
  await expect(pressed(page)).toHaveAttribute("data-level", "mid");
  await expect(page.locator('#lf-assume [data-level="mid"]')).toBeFocused();
  await expect(page.locator("#lf-rec .lf-roles h2")).toContainText("Manager");
  await expect(page.locator("#lf-rec .lf-jobs p.small").first()).toContainText("Manager");
  await expect(page.locator("#lf-alljobs")).toHaveAttribute("href", /level=mid/, { timeout: 45_000 });
  const after = await page.locator("#lf-rec [data-rec-job]").evaluateAll(as => as.map(a => a.dataset.recJob));
  expect(after).not.toEqual(before);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("you")).level)).toBe("mid");
  // the pick is the person's now: the line says so, and Find jobs' link opens at that level in the Fit order
  const C = await page.evaluate(() => window.Copy.skills);
  await expect(page.locator("#lf-assume")).toContainText(C.rec.from.you);
  await page.locator("#lf-alljobs").click();
  await page.locator(".jcard").first().waitFor();
  await expect(page.locator("#jsort")).toHaveValue("fit");
  await expect(page.locator("#jactive")).toContainText("Manager");
});

test("no résumé: a chip says so and leads to the box; the fields stay below", async ({ visitor }) => {
  const page = await open(visitor, { resume: false });
  const C = await page.evaluate(() => window.Copy.skills);
  await expect(page.locator("#lf-add")).toHaveText(C.rec.noResume);
  await expect(page.locator("#lf-rec [data-rec-role]")).toHaveCount(0);
  await page.locator("#lf-add").click();
  await expect(page.locator("#file-pick")).toBeFocused();
  await expect(page.locator(".lf-tiles .fcard").first()).toBeVisible();
});
