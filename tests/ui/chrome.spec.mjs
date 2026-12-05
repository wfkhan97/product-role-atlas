// The chrome, the feedback box, the sign-in and About: the fixes of 2026-11-06 (the usability pass, cluster
// "feedback, the sign-in, About and the chrome"). Every context stubs the Supabase REST POSTs (fixtures.mjs), and
// here also POST /api/infer (503) and POST */auth/v1/otp, so no email goes out; the feedback rows are caught, never
// sent. The strings come from web/copy.js, so a copy edit moves the spec with it.
import { createRequire } from "node:module";
import { test, expect, gotoHash, waitForScreen, setFlags, GENERAL_EMAIL, CAMPUS_EMAIL, FRONT_ON } from "./fixtures.mjs";
import { sentences, wordCount, MAX_WORDS } from "../../evals/copy_lib.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js");
const hashOf = page => page.evaluate(() => location.hash);

// a visitor past the door, with POST /api/infer at 503 and the GoTrue send answered by `otp` ({ status, body })
async function visit(visitor, { email = GENERAL_EMAIL, hash = "#/home", otp = { status: 200, body: {} }, storage = {}, flags = null } = {}) {
  const page = await visitor.open({ storage: { "door.email": email, "door.where": "", "door.seen": "1", ...storage } });
  const ctx = page.context();
  if (flags) await setFlags(ctx, flags);
  await ctx.route("**/api/infer", r => r.request().method() === "POST" ? r.fulfill({ status: 503, body: "{}" }) : r.continue());
  page.otpCalls = [];
  await ctx.route(/\/auth\/v1\/otp/, r => { page.otpCalls.push(r.request().postDataJSON()); return r.fulfill({ status: otp.status, contentType: "application/json", body: JSON.stringify(otp.body) }); });
  page.rows = [];
  await ctx.route(/\.supabase\.co\/rest\/v1\/feedback/, r => { if (r.request().method() === "POST") page.rows.push(r.request().postDataJSON()); return r.fulfill({ status: 201, body: "" }); });
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  if (hash !== "#/home") await gotoHash(page, hash);
  return page;
}
// the footer's Feedback (the top bar's went on 2026-12-02)
const openSheet = async page => { await page.locator("#foot-feedback").click(); await page.locator("#fb-box").waitFor(); };

// ---------- the feedback box ----------
test("feedback: the email box opens empty; one press offers the door's address, and only then does the row carry it", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  await openSheet(page);
  await expect(page.locator("#fb-email")).toHaveValue("");
  const use = page.locator("#fb-use");
  await expect(use).toBeVisible();
  await expect(use).toContainText(GENERAL_EMAIL);
  await page.locator("#fb-text").fill("The first sentence.");
  await page.locator("#fb-send").click();
  await expect.poll(() => page.rows.length).toBe(1);
  expect(page.rows[0].email, "no press, no email").toBeUndefined();
  await expect(page.locator("#fb-box")).toHaveCount(0, { timeout: 6000 });
  await openSheet(page);
  await page.locator("#fb-use").click();
  await expect(page.locator("#fb-email")).toHaveValue(GENERAL_EMAIL);
  await page.locator("#fb-text").fill("The second sentence.");
  await page.locator("#fb-send").click();
  await expect.poll(() => page.rows.length).toBe(2);
  expect(page.rows[1].email).toBe(GENERAL_EMAIL);
});

test("feedback: an address that is not an email stops Send with one line, and focus goes to the field", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  await openSheet(page);
  await page.locator("#fb-text").fill("Test sentence.");
  await page.locator("#fb-email").fill("not-an-email");
  await page.locator("#fb-send").click();
  await expect(page.locator("#fb-out")).toHaveText(Copy.feedback.badEmail);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe("fb-email");
  await page.waitForTimeout(300);
  expect(page.rows.length, "nothing sent").toBe(0);
});

// ---------- the sign-in and the map gate ----------
test("sign-in: one line says what the map is; a refused send shows a way to ask for an invite and the way back", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/signin", otp: { status: 422, body: { code: 422, error_code: "otp_disabled", msg: "Signups not allowed for otp" } } });
  await waitForScreen(page, "signin");
  await expect(page.locator("#main")).toContainText(Copy.signin.mapLine);
  await page.locator("#si-email").fill("nobody@example.com");
  await page.locator("#si-send").click();
  await expect(page.locator("#si-out .si-no")).toHaveText(Copy.signin.refused);
  const ask = page.locator("#si-out #si-ask");
  await expect(ask).toBeVisible();
  await expect(page.locator("#si-out a[href='#/skills']")).toBeVisible();
  await expect(page.locator("#main a[href='#/skills']:visible"), "the way back drawn once").toHaveCount(1);
  await ask.click();
  await page.locator("#fb-box").waitFor();
  await expect(page.locator("#fb-box")).toContainText(Copy.feedback.inviteLead);
});

// 2026-11-12: the launcher's "Have an invite…? Sign in." is gone; the sign-in opens by its address only
test("the launcher draws no sign-in line", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/skills" });
  await page.locator("#lf-body").waitFor();
  await expect(page.locator("#main .lf-slot")).toHaveCount(0);
  await expect(page.locator('#main a[href^="#/signin"]')).toHaveCount(0);
});

// with the open tree off in the page (on in web/config.js since 2026-11-11: tests/ui/open_tree.spec.mjs has the on case)
test("the map gate, open tree off: #/map?build=1&role=… as a visitor lands on the sign-in with next carried", async ({ visitor }) => {
  const page = await visit(visitor);
  await page.context().addInitScript(() => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) c.OPEN_TREE_ENABLED = false; } }); });
  await page.reload();
  await gotoHash(page, "#/map?build=1&role=product.pm");
  await expect.poll(() => hashOf(page)).toBe("#/signin?next=" + encodeURIComponent("#/map?build=1&role=product.pm"));
  await waitForScreen(page, "signin");
});

test("sign-in: a rate limit says to wait, never to check the connection", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/signin", otp: { status: 429, body: { code: 429, error_code: "over_email_send_rate_limit", msg: "Email rate limit exceeded" } } });
  await waitForScreen(page, "signin");
  await page.locator("#si-email").fill("someone@example.com");
  await page.locator("#si-send").click();
  await expect(page.locator("#si-out .si-no")).toHaveText(Copy.signin.rateLimited);
});

// ---------- About ----------
test("About: a late class count keeps the scroll and the open employer list", async ({ visitor }) => {
  // a visitor who has seen About's tips: a first visit opens them and scrolls to the first one, which is the guide's
  // move and not the late count's (guide.spec.mjs has the tips)
  const page = await visitor.open({ storage: { "door.email": CAMPUS_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": JSON.stringify({ about: 99 }) } });
  let release; const held = new Promise(r => { release = r; });
  await page.context().route(/data\/catalog\/cornell_tech\.json/, async r => { await held; await r.continue(); });
  await page.goto("/#/about");
  await page.locator("#main h1").waitFor();
  await page.locator("details.disc[data-k='about-top'] > summary").click();
  await expect(page.locator("details.disc[data-k='about-top']")).toHaveAttribute("open", "");
  const y0 = await page.evaluate(() => { window.scrollTo(0, Math.min(600, document.documentElement.scrollHeight - innerHeight)); return window.scrollY; });
  expect(y0).toBeGreaterThan(0);
  await page.waitForTimeout(3000);
  release();
  await expect(page.locator("#ab-classes b")).not.toHaveText("—", { timeout: 20_000 });
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - y0)).toBeLessThan(3);
  await expect(page.locator("details.disc[data-k='about-top']")).toHaveAttribute("open", "");
});

test("About: the footer link and the page share one name; the count line has no sentence over the limit", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/about" });
  await page.locator("#main h1").waitFor();
  await expect(page.locator("footer.foot a[href='#/about']")).toHaveText(await page.locator("#main h1").innerText());
  const text = await page.locator("#main #about").innerText();
  const long = text.split("\n").flatMap(sentences).filter(s => wordCount(s) > MAX_WORDS);
  expect(long).toEqual([]);
});

test("About opened directly shows the same roles count Explore shows", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/explore" });
  await expect(page.locator("#main .lead").first()).toContainText(/\d+ roles/);
  const explore = (await page.locator("#main .lead").first().innerText()).match(/(\d[\d,]*) roles/)[1];
  const about = await visit(visitor, { hash: "#/about" });
  await about.reload();
  await about.locator("#main h1").waitFor();
  await expect(about.locator(".about-facts .fact", { hasText: Copy.about.facts.roles }).locator("b")).toHaveText(explore, { timeout: 15_000 });
});

test("About counts the verbs this visitor has, and names alumni only for a campus address", async ({ visitor }) => {
  const general = await visit(visitor, { hash: "#/about" });
  await general.locator("#main h1").waitFor();
  const lead = await general.locator("#main .lead").first().innerText();
  expect(lead).toContain(Copy.about.counts[3]);
  await expect(general.locator("#main")).not.toContainText(/alumni/i);
  await expect(general.locator("#main h3", { hasText: Copy.about.classes })).toHaveCount(0);
  const campus = await visit(visitor, { email: CAMPUS_EMAIL, hash: "#/about" });
  await campus.locator("#main h1").waitFor();
  expect(await campus.locator("#main .lead").first().innerText()).toContain(Copy.about.counts[4]);
  await expect(campus.locator("#main")).toContainText(/alumni/i);
});

// ---------- the top bar ----------
// a professor opened from Networking: the bar of three (Jobs first, on since 2026-12-03) has no Who to meet, so it marks
// nothing; with the flag off the five sections are back and Who to meet is marked (the crumbs move the mark)
for (const [state, flags, mark] of [["on", null, null], ["off", { JOBS_FIRST_ENABLED: false }, Copy.common.bar.network]]) {
  test(`the current mark: a professor opened from Networking marks ${mark ? "Networking" : "no item"} (Jobs first ${state})`, async ({ visitor }) => {
    const page = await visit(visitor, { email: CAMPUS_EMAIL, hash: "#/network?role=product.pm&type=faculty", flags });
    const skip = page.locator("#main button", { hasText: "Skip for now" });
    await expect(skip.or(page.locator("#main a.r[href^='#/professor/']").first())).toBeVisible({ timeout: 20_000 });
    if (await skip.isVisible()) await skip.click();
    await page.locator("#main a.r[href^='#/professor/']").first().click();
    await expect.poll(() => hashOf(page)).toMatch(/^#\/professor\//);
    // with the front door the side menu holds the sections and marks a screen's own (FRONT_SECTION in web/app.js: a
    // professor is Classes'), Jobs first on or off
    if (FRONT_ON) {
      await expect(page.locator("#main h1")).toBeVisible();
      await expect(page.locator("#verbs a.toplink[data-verb]")).toHaveCount(0);
      await expect(page.locator("#fd-side [aria-current='page'] .fd-side-t")).toHaveText(Copy.map.front.bar.classes);
    } else if (mark) await expect(page.locator("#verbs [aria-current='page']")).toHaveText(mark);
    else {
      await expect(page.locator("#main h1")).toBeVisible();
      await expect(page.locator("#verbs a.toplink[data-verb]")).toHaveCount(3);
      await expect(page.locator("#verbs [aria-current='page']")).toHaveCount(0);
    }
  });
}

test("the chrome: the top bar holds the three items and nothing else; Feedback and Show me around are the footer's, styled as its links", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/jobs" });
  if (FRONT_ON) {
    // the front door: the side menu holds the sections and the bar none (front_menu.spec.mjs: the menu's items)
    await page.locator("#jsearch").waitFor();
    await expect(page.locator("#verbs a.toplink[data-verb]")).toHaveCount(0);
    // and Show me around is the menu's last item under More, not the footer's (owner, 2026-12-04)
    await expect(page.locator("#fd-side .fd-side-t")).toHaveText([Copy.map.front.bar.projects, Copy.map.front.bar.jobs, Copy.map.front.bar.network, Copy.map.front.bar.classes, Copy.map.front.bar.explore, Copy.guide.relaunch]);
  } else {
    // Jobs first (on since 2026-12-03): Browse jobs and Recommended for you, and Classes only for an address that opens a
    // roster (this one opens none); Projects and Who to meet are home's cards
    await expect.poll(() => page.locator("#verbs a.toplink[data-verb]").evaluateAll(as => as.map(a => a.dataset.verb))).toEqual(["jobs", "skills"]);
    await expect(page.locator("#verbs a.toplink[data-verb]")).toHaveText([Copy.common.bar.jobs, Copy.common.bar.skills]);
    const campus = await visit(visitor, { email: CAMPUS_EMAIL, hash: "#/jobs" });
    await expect.poll(() => campus.locator("#verbs a.toplink[data-verb]").evaluateAll(as => as.map(a => a.dataset.verb))).toEqual(["jobs", "skills", "classes"]);
  }
  const style = loc => loc.evaluate(e => { const s = getComputedStyle(e); return { color: s.color, weight: s.fontWeight, size: s.fontSize, line: s.textDecorationLine }; });
  await expect(page.locator("#verbs [data-feedback], #verbs [data-guide]")).toHaveCount(0);
  await expect(page.locator("#foot-feedback")).toBeVisible();
  await expect(page.locator("#foot-guide")).toBeVisible({ visible: !FRONT_ON });
  expect(await style(page.locator("#foot-feedback"))).toEqual(await style(page.locator("footer.foot a[href='#/about']")));
  if (!FRONT_ON) expect(await style(page.locator("#foot-guide"))).toEqual(await style(page.locator("footer.foot a[href='#/about']")));
  // the footer's two are buttons: a keyboard reaches them and Enter opens them
  await page.locator("#foot-feedback").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#fb-box")).toBeVisible();
});

test("the theme button names what a press does, every press changes the page, and the second follows the device again", async ({ visitor }) => {
  for (const scheme of ["light", "dark"]) {
    const page = await visit(visitor, { hash: "#/jobs" });
    await page.emulateMedia({ colorScheme: scheme });
    const btn = page.locator("#theme");
    const read = () => page.evaluate(() => ({ label: document.querySelector("#theme").getAttribute("aria-label"), bg: getComputedStyle(document.body).backgroundColor }));
    const other = scheme === "light" ? "dark" : "light";
    // the page hears the device's change in a listener, a moment after emulateMedia returns: wait for the name
    await expect.poll(async () => (await read()).label, { message: "from the device's theme a press shows the other" }).toBe(Copy.fill(Copy.common.themeTo, { theme: Copy.common.themeNames[other] }));
    let was = await read();
    const first = was.bg;
    for (let i = 1; i <= 3; i++) {
      await btn.click();
      const now = await read();
      expect(now.label, `${scheme} press ${i}: the name changes`).not.toBe(was.label);
      expect(now.bg, `${scheme} press ${i}: the page changes`).not.toBe(was.bg);
      if (i % 2 === 0) expect(now.bg, `${scheme} press ${i}: back to the device's theme`).toBe(first);
      was = now;
    }
  }
});

test("the crumbs follow one rule: the section as the top bar names it, then the screen", async ({ visitor }) => {
  const page = await visit(visitor, { email: CAMPUS_EMAIL });
  const crumbs = () => page.locator("#crumbs a, #crumbs .here").allInnerTexts();
  // the front door: the section as the menu names it (Copy.map.front.bar); #/skills has no item in the menu and keeps its name
  const FB = Copy.map.front.bar;
  const sections = FRONT_ON
    ? [["#/jobs", [FB.jobs]], ["#/skills", [Copy.common.bar.skills]], ["#/network", [FB.network]], ["#/classes", [FB.classes]], ["#/explore", [FB.explore, Copy.explore.crumb]], ["#/about", [Copy.about.heading]]]
    : [["#/jobs", [Copy.common.bar.jobs]], ["#/skills", [Copy.common.bar.skills]], ["#/network", [Copy.common.bar.network]], ["#/classes", [Copy.common.bar.classes]], ["#/about", [Copy.about.heading]]];
  for (const [hash, want] of sections) {
    await gotoHash(page, hash);
    await page.locator("#main h1").first().waitFor();
    await expect.poll(crumbs, hash).toEqual(want);
  }
  await gotoHash(page, "#/role/product.pm");
  await page.locator("#main h1").first().waitFor();
  if (FRONT_ON) {
    await expect.poll(async () => (await crumbs())[0]).toBe(FB.explore);
    await expect(page.locator("#crumbs a").first()).toHaveAttribute("href", "#/explore");
    await expect(page.locator('#fd-side [aria-current="page"]')).toHaveAttribute("title", FB.explore);
    return;
  }
  await expect.poll(async () => (await crumbs())[0]).toBe(Copy.common.bar.skills);
  await expect(page.locator("#verbs [aria-current='page']")).toHaveText(Copy.common.bar.skills);
});

test("the skill map's key swatch is a round dot, not the top bar", async ({ visitor }) => {
  const page = await visit(visitor, { hash: "#/explore" });
  await page.locator("#v-map").click();
  const sw = page.locator(".swkey i.sw.top");
  await sw.waitFor();
  const box = await sw.evaluate(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return { w: r.width, h: r.height, radius: s.borderRadius }; });
  expect(Math.abs(box.w - box.h)).toBeLessThan(1);
  expect(box.w).toBeLessThan(16);
  expect(box.radius).toBe("50%");
});
