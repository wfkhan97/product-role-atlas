// The six games on a 375 px phone (the games' UI pass, 2026-11-28): no screen a game reaches by its keys scrolls
// sideways, and every control on it sits inside the screen. Each game is played to its end by its own keys
// (games/README.md: 1 to 4 choose, Enter confirms); the phone project only, at 375 × 812.
import { test, expect, gotoHash } from "./fixtures.mjs";

const W = 375;
test.beforeEach(({}, info) => { test.skip(info.project.name !== "phone", "a 375 px phone: the phone project only"); });

const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "classes", "jobs", "skills", "role", "fit", "explore", "field", "network", "you", "about", "course", "play", "professor", "event"].map(k => [k, 99])));
const STORAGE = { "door.email": "ui-harness@gmail.com", "door.where": "", "door.seen": "1", "guide.seen": GUIDE_SEEN };
const pause = (page, ms = 120) => page.waitForTimeout(ms);
const blur = page => page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
const press = async (page, ...keys) => { for (const k of keys) { await page.keyboard.press(k); await pause(page, 60); } };
const enter = async page => { await blur(page); await page.keyboard.press("Enter"); await pause(page); };

// the page no wider than the phone, every enabled control inside it
async function fits(page, where) {
  await pause(page, 250);
  const m = await page.evaluate(w => ({
    sw: document.documentElement.scrollWidth,
    out: [...document.querySelectorAll("#main button:not([disabled]), #main a[href], #main input")].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > w + 0.5); }).map(b => b.textContent.trim().slice(0, 40) || b.outerHTML.slice(0, 60)),
  }), W);
  expect(m.sw, `${where}: no wider than the phone`).toBeLessThanOrEqual(W);
  expect(m.out, `${where}: every control inside the screen`).toEqual([]);
}
// open the game on Product Manager, check the start screen, then play it
async function open(visitor, slug, ready = "#gm-play") {
  const page = await visitor.open({ storage: STORAGE });
  await page.setViewportSize({ width: W, height: 812 });   // the phone project is 390 wide; the audit measured 375
  await page.goto("/#/home");
  await gotoHash(page, `#/play/${slug}?role=product.pm`);
  await page.locator(ready).waitFor();
  await fits(page, `${slug} start`);
  return page;
}
// repeat a step until the end screen's selector shows
async function until(page, sel, step, max = 60) {
  for (let i = 0; i < max && !(await page.locator(sel).count()); i++) await step(i);
  await expect(page.locator(sel)).toBeVisible();
}

test("Know the role: the board, the calls and the end fit a 375 px phone", async ({ visitor }) => {
  const page = await open(visitor, "know-the-role");
  await page.keyboard.press("Enter");
  await page.locator(".ktr-board .ktr-tile").first().waitFor();
  await fits(page, "the board");
  await enter(page); await page.locator("#ktr-next").waitFor(); await fits(page, "the board's reveal");
  await enter(page); await page.locator(".ktr-calls .gopt").first().waitFor(); await fits(page, "a call");
  await until(page, "#ktr-again", async () => { if (await page.locator(".ktr-calls").count()) await press(page, "1"); else await enter(page); });
  await fits(page, "the end");
});

test("Guess the role: a round, its reveal with Why open, and the end fit a 375 px phone", async ({ visitor }) => {
  const page = await open(visitor, "guess-the-role");
  await page.keyboard.press("Enter");
  await page.locator(".gtr-board").waitFor();
  await fits(page, "a round");
  for (const k of ["1", "2"]) if (await page.locator(".gtr-board").count()) await press(page, k);
  await page.locator(".gtr .gm-result").waitFor();
  await expect(page.locator(".gtr .verdict")).toBeVisible();
  await page.locator(".gtr .gm-why summary").click();
  await fits(page, "the reveal");
  await until(page, "#gtr-again", async () => { if (await page.locator(".gtr-board").count()) { for (const k of ["1", "2", "3", "4"]) if (await page.locator(".gtr-board").count()) await press(page, k); } else await enter(page); await pause(page, 200); });
  await fits(page, "the end");
});

test("Climb the ladder: the sort, the checked screen and the end fit a 375 px phone; Check can be pressed", async ({ visitor }) => {
  const page = await open(visitor, "climb-the-ladder");
  await page.keyboard.press("Enter");
  await page.locator(".cl-board").waitFor();
  await fits(page, "the sort");
  // place the three sentences by tapping one, then its rung: a finger's way, not the keys
  for (const k of [3, 2, 1]) { await page.locator(".cl-pile .cl-line[data-id]").first().click(); await page.locator(`.cl-slot[data-slot="${k}"]`).click(); }
  await expect(page.locator("#cl-check")).toBeEnabled();
  await page.locator("#cl-check").click();
  await page.locator("#cl-verdict").waitFor();
  await fits(page, "the checked screen");
  // the checked screen's measure is the results' measure: the green of "you", not grey
  const [measure, primary] = await page.evaluate(() => { const m = getComputedStyle(document.querySelector("#cl-verdict")).color; const p = document.createElement("i"); p.style.color = "var(--primary)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return [m, c]; });
  expect(measure).toBe(primary);
  await until(page, "#cl-again", async () => { if (await page.locator("#cl-check").count()) await press(page, "4", "3", "2", "1"); await enter(page); });
  await fits(page, "the end");
});

test("Where's the demand: a board half placed and the end fit a 375 px phone", async ({ visitor }) => {
  const page = await open(visitor, "wheres-the-demand");
  await page.keyboard.press("Enter");
  await page.locator(".wd-rank").waitFor();
  await fits(page, "the board");
  await press(page, "1", "2");
  await fits(page, "the board, two placed");
  await until(page, "#wd-again", async () => { if (await page.locator(".wd-rank").count()) await press(page, "1", "2", "3", "4", "5"); await enter(page); }, 20);
  await fits(page, "the end");
});

test("Spot the real ask: a line, its verdict and the end fit a 375 px phone", async ({ visitor }) => {
  const page = await open(visitor, "spot-the-real-ask");
  await page.keyboard.press("Enter");
  await page.locator(".sra-line").waitFor();
  await fits(page, "a line");
  await press(page, "1");
  await expect(page.locator(".sra .verdict")).toBeVisible();
  await fits(page, "the verdict");
  await until(page, "#sra-again", async () => { if ((await page.locator(".sra-line").count()) && !(await page.locator("#sra-next").count())) await press(page, "1"); else await enter(page); }, 150);
  await fits(page, "the end");
});

test("Skill path: the route form, a hop and the end fit a 375 px phone; the game's title is its own", async ({ visitor }) => {
  const page = await open(visitor, "skill-path", "#gm-play:not([disabled])");
  // the frame's h1 is the game's own size, not the open flow's step frame (.sp in .sp-page)
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".gm-start h1")).fontSize)).toBe("24px");
  await page.locator("#gm-change").click();
  await page.locator(".sp-start").waitFor();
  await fits(page, "the route form");
  await page.locator("#sp-go").click();
  await page.locator(".sp-cards .sp-card").first().waitFor();
  await fits(page, "a hop");
  await page.locator('[data-act="end-yes"]').click();
  await page.locator(".sp-end").waitFor();
  await fits(page, "the end");
});
