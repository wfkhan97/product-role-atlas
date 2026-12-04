// The door's fixes of 2026-11-06 (the usability pass, cluster "the door"), on both viewports:
//   - the door's own chrome (the top bar's verbs, the brand, the footer's About) passes the door as "Skip for now" does
//     and lands where it points; a cold deep link still meets the door once
//   - the Tally door has the site's own "Skip for now" under the form, with Tally loaded and with Tally blocked
//   - right after the Tally return with a Cornell address, the top bar shows Find classes without a reload
//   - About you on home: the label counts the same steps as the bar
import { test, expect, gotoHash, waitForScreen, setFlags, FRONT_ON } from "./fixtures.mjs";

// with the front door the old door (the email, Tally, Skip for now) and the old home's About you are gone: #/ is the
// robot and two ways in, home before the intake the gate card (front_door.spec.mjs, front_home.spec.mjs)
const OLD_DOOR = "the front door replaces the old door and home (front_door.spec.mjs, front_home.spec.mjs)";

const seen = page => page.evaluate(() => localStorage.getItem("door.seen"));
const hashOf = page => page.evaluate(() => location.hash);
// the screen drawn once the door is gone: the door's section away and a heading in its place
async function landed(page, hash) {
  await expect.poll(() => hashOf(page)).toBe(hash);
  await expect(page.locator("#main section.door")).toHaveCount(0);
  await expect(page.locator("#main h1").first()).toBeVisible();
  expect(await seen(page)).toBe("1");
}

// Jobs first (on since 2026-12-03): the bar holds Browse jobs and Recommended for you here; Who to meet is in the bar
// only with the flag off, set off in the page for its case
const CHROME = [
  ["the top bar's Find jobs", "#verbs a[href='#/jobs']", "#/jobs"],
  ["the top bar's Explore careers", "#verbs a[href='#/skills']", "#/skills"],
  ["the top bar's Networking (Jobs first off)", "#verbs a[href='#/network']", "#/network", { JOBS_FIRST_ENABLED: false }],
  ["the brand", "header a.brand", "#/home"],
  ["the footer's About", "footer.foot a[href='#/about']", "#/about"],
];
for (const [what, sel, hash, flags] of CHROME) {
  test(`door: ${what} passes the door and lands on ${hash}`, async ({ visitor }) => {
    test.skip(FRONT_ON && hash === "#/skills", "the front door's bar and menu have no Explore careers (front_menu.spec.mjs: its items)");
    test.skip(FRONT_ON && hash === "#/network", "with the front door Who to meet waits for the intake: the gate (front_home.spec.mjs)");
    const page = flags ? await visitor.open({ intake: false }) : await visitor.fresh();
    if (flags) { await setFlags(page.context(), flags); await page.goto("/#/"); await waitForScreen(page, "door"); }
    expect(await seen(page)).toBeNull();
    await page.locator(sel).click();
    await landed(page, hash);
  });
}

test("door: a cold deep link still meets the door once, and its top bar link to the same screen passes it", async ({ visitor }) => {
  test.skip(FRONT_ON, OLD_DOOR);
  const page = await visitor.open();
  await page.goto("/#/jobs");
  await waitForScreen(page, "door");
  await page.locator("#verbs a[href='#/jobs']").click();
  await landed(page, "#/jobs");
});

for (const blocked of [false, true]) {
  test(`door: the site's own Skip under the Tally slot passes the door (Tally ${blocked ? "blocked" : "as it loads"})`, async ({ visitor }) => {
    test.skip(FRONT_ON, OLD_DOOR);
    const page = await visitor.open();
    if (blocked) await page.context().route(/tally\.so/, r => r.abort());
    await page.goto("/#/");
    await waitForScreen(page, "door");
    const skips = page.locator("#main section.door a.door-skip:visible");
    await expect(skips).toHaveCount(1);
    // the site's own Skip is there while the Tally form loads (or fails to): a visitor never waits on Tally to get in
    await expect(page.locator("#door-tally-skip")).toBeVisible();
    if (blocked) {
      // the native fallback draws once the slot is in view for three seconds: it brings its own Skip, and the site's goes
      await page.locator("#door-slot").scrollIntoViewIfNeeded();
      await expect(page.locator("#door-form")).toBeVisible({ timeout: 10_000 });
      await expect(skips).toHaveCount(1);
    }
    await skips.first().click();
    await waitForScreen(page, "home");
    await landed(page, "#/home");
  });
}

test("door: the native line under the email names the campus whose address opens Classes", async ({ visitor }) => {
  test.skip(FRONT_ON, OLD_DOOR);
  const page = await visitor.open();
  await page.context().route(/tally\.so/, r => r.abort());
  await page.goto("/#/");
  await waitForScreen(page, "door");
  await page.locator("#door-slot").scrollIntoViewIfNeeded();
  await expect(page.locator("#door-form")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#door-form")).toContainText("A Cornell email also opens Classes.");
  await expect(page.locator("#door-form")).not.toContainText("A school address opens them");
});

test("home: right after the Tally return with a Cornell address, the top bar shows Classes", async ({ visitor }) => {
  test.skip(FRONT_ON, OLD_DOOR);
  const page = await visitor.campus();   // #/home?email=…@cornell.edu&where= in a fresh browser, no reload
  await expect(page.locator("#verbs a[href='#/classes']")).toBeVisible();
  expect(await hashOf(page)).toBe("#/home");
});

test("home: About you's label counts the same steps as its bar, at every step, and never asks the search stage", async ({ visitor }) => {
  test.skip(FRONT_ON, OLD_DOOR);
  const page = await visitor.general();
  const body = page.locator("#home-you-body");
  const check = async i => {
    await expect(body.locator(".eyebrow")).toContainText(`Step ${i} of 3`);
    await expect(body.locator(".steps i")).toHaveCount(3);
    await expect(body.locator(".steps i.done")).toHaveCount(i);
  };
  await check(1);
  await body.locator("[data-opt]").first().click();   // the program
  await check(2);
  await expect(body).not.toContainText("Where are you in your search?");   // dropped on 2026-12-02
  await body.locator("[data-yi='next']").click();      // no field: on to the résumé
  await check(3);
  await expect(body.locator("#drop")).toBeVisible();
});

// 2026-11-29: on a slow line home drew seconds after "Skip for now". The product graph (10 MB) was asked for at boot
// beside the files home waits on, and home's counts file (480 bytes) queued behind it. The graph now warms after them.
test("door: the product graph is asked for only after the files home waits on have arrived", async ({ visitor }) => {
  const page = await visitor.fresh();
  const done = new Set(); let early = null, graph = 0;
  page.on("requestfinished", r => { const m = r.url().match(/data\/(graph_mba|jobs_meta)\.json/); if (m) done.add(m[1]); });
  page.on("request", r => { if (/data\/graph\.json/.test(r.url())) { graph++; if (done.size < 2) early = [...done]; } });
  await page.reload();
  await expect(page.locator("#main section.door")).toBeVisible();
  await expect.poll(() => graph, "the graph still warms behind the door").toBeGreaterThan(0);
  expect(early, "graph.json was asked for before graph_mba.json and jobs_meta.json finished").toBeNull();
});

test("door: home draws while the product graph is still on its way", async ({ visitor }) => {
  test.skip(FRONT_ON, OLD_DOOR);
  const page = await visitor.fresh();
  let release; const held = new Promise(r => { release = r; });
  await page.route("**/data/graph.json", async r => { await held; await r.continue(); });
  await page.reload();
  await page.locator("#door-skip, #door-tally-skip").first().click();
  await landed(page, "#/home");
  await expect(page.locator("#main .verbs")).toBeVisible();
  release();
});

test("a link straight to the Product field asks for the product graph itself, without waiting for the warm-up", async ({ visitor }) => {
  const page = await visitor.open({ storage: { "door.seen": "1" } });
  await page.route("**/data/jobs_meta.json", async r => { await new Promise(x => setTimeout(x, 4000)); await r.continue(); });
  await gotoHash(page, "#/explore");
  await page.reload();
  await page.locator("#main h1").first().waitFor();
  await expect(page.locator("#main")).toContainText("Product", { timeout: 3500 });
});
