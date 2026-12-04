// The preload hints in web/index.html (2026-11-29): the token stylesheets, the Google Fonts sheet and the two small
// data files the door and home wait on are asked for beside the page, and each is fetched once, the hint's response
// being the one the stylesheet or the script then uses.
import { test, expect, FRONT_ON } from "./fixtures.mjs";

const WATCHED = /tokens\/(fonts|colors|typography|spacing|motion|base)\.css|fonts\.googleapis\.com\/css2|data\/(sp27_campus|jobs_meta)\.json/;

test("first paint: every preloaded file is fetched once, and home draws with them", async ({ visitor }) => {
  const page = await visitor.open({ storage: { "door.seen": "1" } });
  const asked = {};
  page.on("request", r => { const m = r.url().match(WATCHED); if (m) asked[m[0]] = (asked[m[0]] || 0) + 1; });
  const warnings = []; page.on("console", m => { if (/preload/i.test(m.text())) warnings.push(m.text()); });
  await page.goto("/#/home");
  await expect(page.locator(FRONT_ON ? "#main #fd-goal" : "#main .verbs")).toBeVisible();   // the cards, or with the front door the goal over the projects
  await page.waitForTimeout(3500);   // Chromium warns about a preload nothing used about three seconds after load
  expect(Object.keys(asked).length, JSON.stringify(asked)).toBe(9);
  for (const [url, n] of Object.entries(asked)) expect(n, `${url} fetched ${n} times`).toBe(1);
  expect(warnings, "no preload went unused or was fetched in another mode").toEqual([]);
});

test("first paint: the token styles apply (the hints change no cascade)", async ({ visitor }) => {
  const page = await visitor.fresh();
  const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(font).toMatch(/Geist/);
});
