// "Build Your Portfolio with AI" at /portfolio (web/portfolio.html, 2026-12-07), and the way to it from /fly: the
// credit, the steps, a copy button, nothing wider than a phone, no console error and no WCAG A/AA violation uncounted.
import { test, expect, axe, unexpected } from "./fixtures.mjs";

test("/portfolio draws the credited guide, its eight steps and the handout", async ({ visitor }) => {
  const page = await visitor.open({ intake: false });
  await page.goto("/portfolio");
  await expect(page.locator("h1")).toHaveText("Build Your Portfolio with AI");
  await expect(page.locator(".pf-credit")).toContainText("Cornell Tech AI Society");
  await expect(page.locator("section[id^=pf-s]")).toHaveCount(8);
  await expect(page.locator('a[href="portfolio-guide.pdf"]')).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide, "nothing wider than the screen").toBeLessThanOrEqual(0);
  const v = await axe(page, "/portfolio");
  test.info().annotations.push({ type: "axe-count", description: String(v.length) });
  expect(unexpected(page.consoleErrors), JSON.stringify(page.consoleErrors, null, 1)).toEqual([]);
});

test("a copy button puts its own prompt on the clipboard", async ({ visitor }) => {
  const page = await visitor.open({ intake: false });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/portfolio");
  await page.locator('button[data-copy="pf-p-words"]').click();
  await expect(page.locator('[data-said="pf-p-words"]')).toHaveText(/Copied/);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toMatch(/^Attached: my résumé/);
  expect(clip).toMatch(/Wait for my OK after each one\./);
});

test("/fly offers the quick prompt and links to the full guide", async ({ visitor }) => {
  const page = await visitor.open({ intake: false });
  await page.goto("/fly");
  await expect(page.locator("#fly-prompt-sec h3")).toHaveCount(2);
  await page.locator('#fly-prompt-sec a[href="portfolio"]').click();
  await expect(page).toHaveURL(/\/portfolio$/);
  await expect(page.locator("h1")).toHaveText("Build Your Portfolio with AI");
});
