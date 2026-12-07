// The workshop's attendee guide (web/workshop.html, 2026-12-07) at /workshop, as the room deck's QR code opens it: the
// timetable, the six steps, the link into the site, the PDF, the exit form, the copy button, and no console error or
// WCAG A/AA violation left uncounted.
import { test, expect, axe, unexpected } from "./fixtures.mjs";

test("/workshop draws the timetable, the six steps and the three ways out", async ({ visitor }) => {
  const page = await visitor.open({ intake: false });
  await page.goto("/workshop");
  await expect(page.locator("h1")).toHaveText("Project Making Workshop");
  await expect(page.locator("#ws-run tbody tr")).toHaveCount(6);
  await expect(page.locator('section[id^="ws-s"]')).toHaveCount(7);   // six steps and "If you get stuck" (ws-stuck)
  await expect(page.locator("#ws-open")).toHaveAttribute("href", "./");
  await expect(page.locator("#ws-pdf")).toHaveAttribute("href", "workshop.pdf");
  await expect(page.locator("#ws-form")).toHaveAttribute("href", "https://tally.so/r/q5dGa8");
  const pdf = await page.request.get("/workshop.pdf");
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  // nothing runs off the side of a phone: the wide tables scroll inside their own box
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  const v = await axe(page, "/workshop");
  test.info().annotations.push({ type: "axe-count", description: String(v.length) });
  expect(v.map(x => x.id)).toEqual([]);
  expect(unexpected(page.consoleErrors), JSON.stringify(page.consoleErrors, null, 1)).toEqual([]);
});

test("Copy the scoping prompt puts the prompt on the clipboard", async ({ visitor }) => {
  const page = await visitor.open({ intake: false });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/workshop");
  await page.locator("#ws-copy").click();
  await expect(page.locator("#ws-copied")).toHaveText(/^Copied\. .*guide file/);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toMatch(/^Before we start step 1, help me scope this project\./);
  expect(clip).toMatch(/Do not start building yet\.$/);
});
