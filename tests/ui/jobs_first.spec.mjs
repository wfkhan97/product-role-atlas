// Jobs first (2026-12-02, CONFIG.JOBS_FIRST_ENABLED, on in web/config.js since 2026-12-03): the flag is set in the page
// (an init script sets it as config.js assigns CONFIG), on for the walk and off for the last case, never in the file.
// The Supabase REST calls are stubbed (fixtures.mjs), /api/* answers 503 (no model call), and no project is asked
// for: the project flow's first step is only read. The walk, as a phone (390 px) and as a desktop:
//   - the top bar holds Browse jobs, Recommended for you and Classes; home keeps the Projects and Who to meet cards
//   - a card's link and the panel's first link open the job's own page; the page holds the facts, the visa flag,
//     the way to apply, Your fit (the job's skills split), A project and Who to meet, and fits the width
//   - each of the three leads where it says: the fit screen with the job, the project flow with the job, Networking
//     at the company
//   - no résumé: the fit block asks for one; a job today's file does not hold says so; the role page has the block
//   - with the flag off, #/job/… is home, the card keeps its fit link, the panel starts at the fit, the role rail keeps
//     who to meet and a project
// JF_SHOTS=<dir> saves the job page's screenshot per project there.
import path from "node:path";
import { test, expect as baseExpect, gotoHash, waitForScreen, GENERAL_EMAIL, CAMPUS_EMAIL, FRONT_ON, pageCopy } from "./fixtures.mjs";

// the 14 MB file loads cold in these tests
const expect = baseExpect.configure({ timeout: 30_000 });
const Copy = pageCopy(), JB = Copy.jobs, N = Copy.next, FT = Copy.fit;   // as the page shows them (the front door's spelling with FRONT_ON)
const TEXT = "Product Manager, Acme, 2021 – 2024. Led the roadmap for a payments product; ran A/B tests, wrote SQL for product analytics, interviewed customers and wrote requirements.";
const RESUME = JSON.stringify({ text: TEXT, name: "my_resume.txt", words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));

// the flags as config.js assigns CONFIG (an init script runs in the page: its values come as the argument)
const FLAGS = f => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) Object.assign(c, f); } }); };
const flags = on => ({ JOBS_FIRST_ENABLED: on, GUIDE_ENABLED: false, FEEDBACK_ENABLED: false });
const GUIDE_ON = { JOBS_FIRST_ENABLED: true, GUIDE_ENABLED: true, FEEDBACK_ENABLED: false };

async function visit(visitor, { resume = false, email = GENERAL_EMAIL, on = true, init = null, seen = SEEN, hash = "#/home" } = {}) {
  const page = await visitor.open({ storage: { "door.email": email, "door.where": "", "door.seen": "1", ...(seen ? { "guide.seen": seen } : {}), ...(resume ? { resume: RESUME } : {}) } });
  await page.context().addInitScript(FLAGS, init || flags(on));
  await page.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"stub"}' }));
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  if (hash !== "#/home") await gotoHash(page, hash);
  return page;
}
async function firstJob(page, role = "product.pm") {
  await gotoHash(page, `#/jobs?role=${role}`);
  const card = page.locator("#jlist .jcard").first();
  await card.waitFor({ timeout: 60_000 });
  const id = await card.getAttribute("data-id");
  const row = await page.evaluate(async id => { const st = window.Jobs.openStore(await (await fetch("data/jobs_open.json")).json(), !!(window.CONFIG || {}).TECH_ENABLED); const r = st.byId.get(id); return { id: r.id, role: r.role, title: r.title, company: r.company, key: window.Jobs.jobKey(r.url) }; }, id);
  return { card, row };
}
const fitsWidth = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
// with the front door the side menu holds the sections whatever Jobs first says, and home is the projects
const NO_BAR = "the front door's side menu holds the sections and home is the projects, whatever Jobs first says (front_menu.spec.mjs, front_home.spec.mjs)";
const barKeys = page => page.locator("#verbs a.toplink[data-verb]").evaluateAll(as => as.map(a => a.dataset.verb));

test("the top bar holds three items; home keeps the Projects and Who to meet cards", async ({ visitor }) => {
  test.skip(FRONT_ON, NO_BAR);
  const page = await visit(visitor, { email: CAMPUS_EMAIL });
  await expect.poll(() => barKeys(page)).toEqual(["jobs", "skills", "classes"]);
  await expect(page.locator('#main .verbs a[href="#/network"]')).toHaveCount(1);
  await expect(page.locator('#main .verbs a[href="#/map"]')).toHaveCount(1);
  // an address that opens no roster: no Classes
  const general = await visit(visitor);
  await expect.poll(() => barKeys(general)).toEqual(["jobs", "skills"]);
  // the routes still work, and the bar marks no section for them
  await gotoHash(general, "#/network?role=product.pm");
  await general.locator("#meet-cards").waitFor({ timeout: 60_000 });
  await expect(general.locator("#verbs a.toplink.on")).toHaveCount(0);
  expect(await fitsWidth(general)).toBe(true);
});

test("card → the job's own page → its fit, a project and who to meet; the page fits the width", async ({ visitor }, info) => {
  const page = await visit(visitor, { resume: true });
  const { card, row } = await firstJob(page);
  const href = `#/job/${row.id}?key=${row.key}`;
  await expect(card.locator("a.jpage-link")).toHaveAttribute("href", href);
  await expect(card.locator("a.jpage-link")).toHaveText(JB.toPage);
  await expect(card.locator("a.jfit-link")).toHaveCount(0);
  // the panel's first way onward is the same page
  await card.locator("[data-open]").click();
  await expect(page.locator("#jdetail .jnext a").first()).toHaveAttribute("href", href);
  await expect(page.locator("#jdetail .jnext a").nth(1)).toHaveText(JB.onward.fit);
  await page.keyboard.press("Escape");
  await card.locator("a.jpage-link").click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(href);
  // the facts
  await expect(page.locator("#main h1.job-t")).toHaveText(row.title, { timeout: 60_000 });
  await expect(page.locator("#main .eyebrow").first()).toContainText(row.company);
  await expect(page.locator("#crumbs a").first()).toHaveAttribute("href", `#/jobs?role=${row.role}&open=${row.id}`);
  if (FRONT_ON) await expect(page.locator("#fd-side [aria-current='page']")).toHaveAttribute("data-side", "jobs");   // the side menu marks it
  else await expect(page.locator("#verbs a.toplink.on")).toHaveAttribute("data-verb", "jobs");
  const block = page.locator('#main [data-next-block="job"]');
  await expect(block.locator(".next-card")).toHaveCount(3);
  // Your fit: the read, the job's skills split, the whole fit with the job carried
  const fit = block.locator('[data-next="fit"]');
  await expect(fit.locator("[data-next-fit]")).toHaveAttribute("href", `#/role/${row.role}/fit?job=${row.id}&key=${row.key}`);
  // A project: the open flow with the job carried; Who to meet: LinkedIn searches at the company and the prep screen
  await expect(block.locator("[data-next-project]")).toHaveAttribute("href", `#/map?role=${row.role}&job=${row.id}&key=${row.key}`);
  await expect(block.locator("[data-next-project]")).toHaveText(N.project.button);
  const people = block.locator('[data-next="people"]');
  await expect(people).toContainText(row.company);
  expect(await people.locator(".next-links a").count()).toBeGreaterThanOrEqual(2);
  await expect(people.locator(".next-links a").first()).toHaveAttribute("href", /^https:\/\/www\.linkedin\.com\/search\/results\/people\//);
  await expect(people.locator("[data-next-people]")).toHaveAttribute("href", "#/network?" + new URLSearchParams({ role: row.role, type: "hm", target: row.company }));
  await expect(page.locator("#main .job-skills-h")).toBeVisible();
  expect(await fitsWidth(page), "nothing wider than the page").toBe(true);
  if (process.env.JF_SHOTS) await page.screenshot({ path: path.join(process.env.JF_SHOTS, `job-page-${info.project.name}.png`), fullPage: true });
  // each block leads where it says
  await fit.locator("[data-next-fit]").click();
  await expect(page.locator(`#main [data-fit-job="${row.id}"] h2`)).toHaveText(row.title);
  await page.goBack();
  await expect(page.locator("#main h1.job-t")).toHaveText(row.title);
  await block.locator("[data-next-project]").click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/map/find/roles");
  await expect(page.locator("#main #sp-jpicked .sp-jrow"), "the job arrives picked as a sample job").toContainText(row.title, { timeout: 60_000 });
  await gotoHash(page, href);
  await expect(page.locator("#main h1.job-t")).toHaveText(row.title);
  await people.locator("[data-next-people]").click();
  await page.locator("#meet-cards").waitFor({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(() => new URLSearchParams(location.hash.split("?")[1]).get("target"))).toBe(row.company);
  expect(await fitsWidth(page)).toBe(true);
});

test("no résumé: the fit block asks for one and comes back here; a job today's file does not hold says so", async ({ visitor }) => {
  const page = await visit(visitor);
  const { row } = await firstJob(page);
  await gotoHash(page, `#/job/${row.id}?key=${row.key}`);
  const add = page.locator('#main [data-next="fit"] a[data-resume-link]');
  await expect(add).toHaveText(N.fit.noResume, { timeout: 60_000 });
  await expect(add).toHaveAttribute("href", /^#\/you\?step=\d+&next=/);
  await expect(page.locator("#main [data-next-fit]")).toHaveCount(0);
  await gotoHash(page, "#/job/p9999999?key=ffffffffffffffff");
  await expect(page.locator("#main [data-job-gone]")).toHaveText(N.gone, { timeout: 60_000 });
  await expect(page.locator('#main a[href="#/jobs"]')).toHaveText(N.goneLink);
});

test("the role page holds the same block for the role; the rail keeps its course link and drops the two the block holds", async ({ visitor }) => {
  const page = await visit(visitor, { resume: true, hash: "#/role/product.pm" });
  const block = page.locator('#main [data-next-block="role"]');
  await expect(block.locator(".next-card")).toHaveCount(3, { timeout: 60_000 });
  await expect(block.locator("[data-next-fit]")).toHaveAttribute("href", "#/role/product.pm/fit", { timeout: 60_000 });
  await expect(block.locator("[data-next-project]")).toHaveText(N.project.buttonRole);
  await expect(block.locator("[data-next-people]")).toHaveAttribute("href", "#/network?role=product.pm");
  expect(await block.locator(".next-links a").count()).toBeGreaterThanOrEqual(1);
  await expect(page.locator("[data-rail-people], [data-rail-project]")).toHaveCount(0);
  await expect(page.locator('a[href="#/role/product.pm/course"]').first()).toBeAttached();
  expect(await fitsWidth(page)).toBe(true);
});

test("the guide's home tips run with three items in the bar", async ({ visitor }) => {
  test.skip(FRONT_ON, NO_BAR);
  const page = await visit(visitor, { init: GUIDE_ON, seen: null, email: CAMPUS_EMAIL });
  await expect.poll(() => barKeys(page)).toEqual(["jobs", "skills", "classes"]);
  const card = page.locator(".guide-card");
  await expect(card).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 6 && await card.count(); i++) await page.locator('.guide-card [data-g="next"]').click();
  await expect(card).toHaveCount(0);
  expect(page.consoleErrors.filter(e => /pageerror/.test(e.text))).toEqual([]);
});

test("with the flag off: #/job/… is home, the card keeps its fit link, the bar its five sections", async ({ visitor }) => {
  test.skip(FRONT_ON, NO_BAR);
  const page = await visit(visitor, { on: false, resume: true });
  await expect.poll(() => barKeys(page)).toEqual(["jobs", "skills", "build", "network"]);
  const { card, row } = await firstJob(page);
  await expect(card.locator("a.jpage-link")).toHaveCount(0);
  await expect(card.locator("a.jfit-link")).toHaveCount(1);
  await gotoHash(page, `#/job/${row.id}?key=${row.key}`);
  await expect(page.locator("#main .verbs")).toBeVisible();
  await expect(page.locator("#main [data-next-block]")).toHaveCount(0);
  // the panel's ways onward start at the fit; the role page's rail keeps who to meet and a project, and has no block
  await gotoHash(page, `#/jobs?role=${row.role}`);
  await card.locator("[data-open]").click();
  await expect(page.locator("#jdetail .jnext a")).toHaveText([JB.onward.fit, JB.onward.project, JB.onward.people]);
  await gotoHash(page, "#/role/product.pm");
  await expect(page.locator("a[data-rail-people]").first()).toHaveAttribute("href", "#/network?role=product.pm", { timeout: 60_000 });
  await expect(page.locator("a[data-rail-project]").first()).toHaveAttribute("href", "#/map?role=product.pm");
  await expect(page.locator("#main [data-next-block]")).toHaveCount(0);
});
