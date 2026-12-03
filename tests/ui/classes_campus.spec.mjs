// The campus read on Find classes (2026-12-02): cornell.edu is Cornell Tech and Ithaca, so a Cornell address sees
// "change campus" and can say it is in Ithaca. With Ithaca's roster switch off (web/config.js ITHACA_ROSTER_ENABLED, as
// shipped), Ithaca's picker says its classes are not here yet and offers Cornell Tech's, never shown as Ithaca's; with
// the switch on in the page (an init script, never the file), Ithaca shows its own roster. Nothing here submits a form.
import { test, expect, gotoHash } from "./fixtures.mjs";

async function picker(page) {
  await gotoHash(page, "#/classes");
  await page.locator("#main #cls-list").waitFor();
  return page;
}
// the campus question, from the eyebrow's "change campus"
async function chooseCampus(page, id) {
  await page.locator("#cls-campus").click();
  await expect(page.locator("#main h1")).toHaveText("Pick your classes");
  await expect(page.locator("#main .lead")).toHaveText("Which campus are you at?");
  await page.locator(`#main [data-campus='${id}']`).click();
}
const ROSTER_ON = () => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) c.ITHACA_ROSTER_ENABLED = true; } }); };

test("campus: a Cornell address starts on Cornell Tech's roster and can say it is in Ithaca", async ({ visitor }) => {
  const page = await picker(await visitor.campus());
  await expect(page.locator("#main .eyebrow").first()).toContainText("Cornell Tech");
  await chooseCampus(page, "ithaca");
  // Ithaca has no roster here: one line says so, no class card, and the offer of Cornell Tech's
  await expect(page.locator("#main .eyebrow").first()).toContainText("Ithaca");
  await expect(page.locator("#cls-closed")).toHaveText("We have Cornell Tech's Spring 2027 classes. Ithaca's are not here yet.");
  await expect(page.locator("#main .cls-card")).toHaveCount(0);
  await expect(page.locator("#main [data-peek]")).toHaveText("See Cornell Tech's classes anyway");
  // the choice stays in this browser
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("classes.campus")))).toBe("ithaca");
  await page.reload();
  await expect(page.locator("#cls-closed")).toBeVisible();
});

test("campus: Ithaca looks at Cornell Tech's classes anyway, under a line that says whose they are, and goes back", async ({ visitor }) => {
  const page = await picker(await visitor.campus());
  await chooseCampus(page, "ithaca");
  await page.locator("#main [data-peek='cornell_tech']").click();
  await page.locator("#main #cls-list").waitFor();
  await expect(page.locator("#main .cls-card").first()).toBeVisible();
  await expect(page.locator("#cls-peek")).toContainText("These are Cornell Tech's classes, not Ithaca's.");
  await expect(page.locator("#main .eyebrow").first()).toContainText("Cornell Tech");
  // the look is not the person's campus: the stored campus stays Ithaca
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("classes.campus")))).toBe("ithaca");
  await page.locator("#cls-peek-back").click();
  await expect(page.locator("#cls-closed")).toBeVisible();
  await expect(page.locator("#main .cls-card")).toHaveCount(0);
});

test("campus: Ithaca's rail line says its classes are not here, rather than list Cornell Tech's", async ({ visitor }) => {
  const page = await picker(await visitor.campus());
  await chooseCampus(page, "ithaca");
  await expect(page.locator("#cls-closed")).toBeVisible();
  const line = await page.evaluate(async () => (await window.ClassScreens.coverGaps([{ id: "x", name: "X", tier: "core", w: 1 }])).closed);
  expect(line).toBe("Ithaca's Spring 2027 classes are not here yet.");
});

test("campus: back to Cornell Tech from the campus question shows its roster again", async ({ visitor }) => {
  const page = await picker(await visitor.campus());
  await chooseCampus(page, "ithaca");
  await expect(page.locator("#cls-closed")).toBeVisible();
  await chooseCampus(page, "cornell_tech");
  await page.locator("#main #cls-list").waitFor();
  await expect(page.locator("#cls-closed")).toHaveCount(0);
  await expect(page.locator("#cls-peek")).toHaveCount(0);
});

test("campus: with Ithaca's roster switch on in the page, Ithaca shows Johnson's classes taught there", async ({ visitor }) => {
  const page = await visitor.campus();
  await page.context().addInitScript(ROSTER_ON);
  await picker(page);
  await page.reload();
  await page.locator("#main #cls-list").waitFor();
  await chooseCampus(page, "ithaca");
  await page.locator("#main #cls-list").waitFor();
  await expect(page.locator("#main .eyebrow").first()).toContainText("Ithaca");
  await expect(page.locator("#cls-closed")).toHaveCount(0);
  await expect(page.locator("#cls-peek")).toHaveCount(0);
  await expect(page.locator("#main .cls-card [data-open='NBA 5060']")).toBeVisible();
  await expect(page.locator("#main .cls-card [data-open^='NBAY']")).toHaveCount(0);
});
