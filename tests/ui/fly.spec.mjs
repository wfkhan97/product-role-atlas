// The paper-plane page (web/fly.html, 2026-12-06) at /fly, as the chip opens it: both ways to stay in touch drawn from
// config.js, the feedback form sending one row tagged "fly" (the fixtures answer every Supabase POST with 201 and it
// never leaves the machine), the copy button, and no console error or WCAG A/AA violation left uncounted.
import { test, expect, axe, unexpected } from "./fixtures.mjs";

test("/fly draws the thanks, the two links, the steps and the prompt", async ({ visitor }) => {
  const page = await visitor.open({ intake: false });
  await page.goto("/fly");
  await expect(page.locator("h1")).toHaveText("Thanks for coming.");
  await expect(page.locator("#fly-book")).toHaveAttribute("href", /^https:\/\/calendar\.app\.google\//);
  await expect(page.locator("#fly-linkedin")).toHaveAttribute("href", /linkedin\.com\/in\/wally-khan/);
  await expect(page.locator("#fly-chip ol.fly-steps > li")).toHaveCount(5);
  await expect(page.locator("#fly-feedback")).toBeVisible();
  const v = await axe(page, "/fly");
  test.info().annotations.push({ type: "axe-count", description: String(v.length) });
  expect(unexpected(page.consoleErrors), JSON.stringify(page.consoleErrors, null, 1)).toEqual([]);
});

test("the feedback form sends one row with the rating, the line and screen fly", async ({ visitor }) => {
  const page = await visitor.open({ intake: false });
  const sent = [];
  page.on("request", r => { if (r.method() === "POST" && /\/rest\/v1\/feedback$/.test(r.url())) sent.push(JSON.parse(r.postData())); });
  await page.goto("/fly");
  await page.locator("#fly-send").click();
  await expect(page.locator("#fly-out")).toHaveText(/Pick a rating or write a line/);
  await page.locator('label[for="fly-r4"]').click();
  await page.locator("#fly-text").fill("The prompt part was the best bit.");
  await page.locator("#fly-send").click();
  await expect(page.locator("#fly-out")).toHaveText(/Got it/);
  expect(sent).toEqual([{ text: "Rating 4/5 · The prompt part was the best bit.", prompted: false, screen: "fly" }]);
});

test("Copy the prompt puts the prompt on the clipboard", async ({ visitor, browserName }) => {
  const page = await visitor.open({ intake: false });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/fly");
  await page.locator("#fly-copy").click();
  await expect(page.locator("#fly-copied")).toHaveText(/Copied/);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toMatch(/^I just got an NFC keychain/);
  expect(clip).toMatch(/final link on its own line/);
});
