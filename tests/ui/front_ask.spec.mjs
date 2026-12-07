// Ask GradBuddy's button and panel (2026-12-04, the front door's step 5; the spec's section 4), set on in the page with
// setFlags (the fixture serves the file's front-door flags off). /api/ask is stubbed per case with what the function
// answers ({ screen, slots } or an error status), so no model is called; the role and company words resolve against
// the site's own lists. The button is on every screen but the door; the door has the box; the card draws the page's
// own labels; Go there lands on the address (a gated one through the gate); none shows the fixed line; an error shows
// one action; the sentence is stored nowhere in the browser; the funnel gets three events with names only. With
// ASK_LOG_ENABLED on (2026-12-05) the line under the box says the sentence is kept and each step posts one ask_log row.
import { createRequire } from "node:module";
import { test, expect, unexpected, setFlags, axe, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, K = FD.ask, G = FD.gate;
// About as the page shows it with the front door on (the flags here are ON): "resume" without accents (Copy.withFront)
const AB = Copy.withFront({ about: JSON.parse(JSON.stringify(Copy.about)) }).about;
const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));
// UAT_COPY_ENABLED off: the door's box is these tests' subject, and the owner's words of 2026-12-06 take it off the door
// (tests/ui/uat_dec6.spec.mjs holds that state)
const ON = { FRONT_DOOR_ENABLED: true, SIDE_MENU_ENABLED: true, ASK_ENABLED: true, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, UAT_COPY_ENABLED: false };
const BAD = "<img src=x onerror=window.__asked=1>";
// what the stub answers for a sentence: { status, body }
const ANSWERS = {
  "PM jobs in New York that sponsor visas": { status: 200, body: { screen: "jobs", slots: { role: "product manager", place: "New York", sponsor: true } } },
  "who should I talk to at Netflix": { status: 200, body: { screen: "people", slots: { company: "Netflix" } } },
  "Who should I talk to at Netflix": { status: 200, body: { screen: "people", slots: { company: "Netflix" } } },
  "what salary should I ask for": { status: 200, body: { screen: "none", slots: {} } },
  "slow one": { status: 504, body: { error: "timeout" } },
  "too many": { status: 429, body: { error: "rate_limited", scope: "ip" } },
  "zebracorn remote jobs": { status: 200, body: { screen: "jobs", slots: { remote: true, q: "zebracorn" } } },
  "inject me": { status: 200, body: { screen: "jobs", slots: { place: BAD, q: BAD } } },
  "business analyst jobs": { status: 200, body: { screen: "jobs", slots: { role: "business analyst" } } },
  // what the model answered with the goal Data or Business Analyst in its context (evals/ask.mjs, 2026-12-05)
  "remote analyst jobs for new grads": { status: 200, body: { screen: "jobs", slots: { role: "analytics", remote: true, new_grad: true } } },
};

async function open(visitor, hash, { flags = ON, storage = {} } = {}) {
  const page = await visitor.open({ storage: { "guide.seen": GUIDE_SEEN, ...storage }, intake: false });
  page.asked = []; page.events = []; page.logged = [];
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p !== "/api/ask") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const body = r.request().postDataJSON(); page.asked.push(body);
    const a = ANSWERS[body.text] || { status: 200, body: { screen: "none", slots: {} } };
    return r.fulfill({ status: a.status, contentType: "application/json", body: JSON.stringify(a.body) });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const req = r.request();
    if (req.method() === "POST" && /\/rest\/v1\/events/.test(req.url())) { try { for (const x of [].concat(req.postDataJSON())) page.events.push(x); } catch { } }
    if (req.method() === "POST" && /\/rest\/v1\/ask_log/.test(req.url())) { try { for (const x of [].concat(req.postDataJSON())) page.logged.push(x); } catch { } }
    return r.fulfill({ status: req.method() === "POST" ? 201 : 200, contentType: "application/json", body: req.method() === "POST" ? "" : "[]" });
  });
  await page.goto("/" + hash);
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => v.id);
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
// open the panel and send a sentence by the box and Enter
async function ask(page, text) {
  if (await page.locator("#ask-panel").isHidden()) await page.click("#ask-btn");
  await page.fill("#ask-q", text);
  await page.press("#ask-q", "Enter");
}
const overlap = (a, b) => !!(a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height);
// the screen's own fixed and sticky controls in view, and its search form, that the button's box meets
const covered = page => page.evaluate(() => {
  const btn = document.querySelector("#ask-btn").getBoundingClientRect(), hits = [];
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("#ask-btn, #ask-panel")) continue;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!["fixed", "sticky"].includes(cs.position) && !el.matches("#jsearch, #jsearch *, #jquick, #jquick *, #jsort")) continue;
    if (cs.display === "none" || cs.visibility === "hidden" || !r.width || !r.height) continue;
    if (r.x < btn.right && btn.x < r.right && r.y < btn.bottom && btn.y < r.bottom) hits.push(el.id || el.className || el.tagName);
  }
  return hits;
});

test("the button is on home, Browse jobs and a role page, not on the door; the door has the box under its buttons", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  await expect(page.locator("#fd-door-h")).toBeVisible();
  await expect(page.locator("#ask-btn")).toBeHidden();
  const box = page.locator("#fd-ask-door");
  await expect(box).toBeVisible();
  await expect(box.locator("label[for=ask-door-q]")).toHaveText(K.doorLabel);
  await expect(page.locator("#ask-door-q")).toHaveAttribute("maxlength", "200");
  expect(await page.evaluate(() => { const a = document.querySelector("#fd-browse"), b = document.querySelector("#fd-ask-door"); return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }), "under the buttons").toBe(true);
  await axeBoth(page, "the door's Ask box");
  for (const h of ["#/home", "#/jobs", "#/role/pmm"]) {
    await page.evaluate(x => { location.hash = x; }, h);
    await page.locator("#main .page h1, #fd-gate-h").first().waitFor();
    await expect(page.locator("#ask-btn"), h).toBeVisible();
    await expect(page.locator("#ask-btn"), h).toHaveAccessibleName(K.button);
  }
  await page.evaluate(() => { location.hash = "#/"; });
  await expect(page.locator("#fd-door-h")).toBeVisible();
  await expect(page.locator("#ask-btn"), "not on the door").toBeHidden();
  expect(page.asked).toEqual([]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a jobs sentence: the card draws the page's labels; Go there lands on Browse jobs with the query; three events, names only", async ({ visitor }) => {
  const page = await open(visitor, "#/home");
  await page.click("#ask-btn");
  await expect(page.locator("#ask-panel")).toBeVisible();
  await expect(page.locator("#ask-q")).toBeFocused();
  await expect(page.locator("#ask-panel")).toHaveAttribute("role", "dialog");
  await expect(page.locator("#ask-panel")).toHaveAccessibleName(K.heading);
  await expect(page.locator("#ask-lead")).toHaveText(K.lead);
  await expect(page.locator("label[for=ask-q]")).toHaveText(K.label);
  await expect(page.locator("#ask-ex [data-ask-ex]")).toHaveText(K.examples);
  await ask(page, "PM jobs in New York that sponsor visas");
  await expect(page.locator("#ask-card")).toBeVisible();
  expect(page.asked[0]).toEqual({ text: "PM jobs in New York that sponsor visas", ctx: {} });
  await expect(page.locator("#ask-said")).toContainText("PM jobs in New York that sponsor visas");
  await expect(page.locator("#ask-screen")).toHaveText(Copy.jobs.heading);
  await expect(page.locator("#ask-card .ask-chip")).toHaveText(["Product Manager", "New York", Copy.jobs.quick.sponsor]);
  await expect(page.locator("#ask-ex")).toBeHidden();
  await expect(page.locator("#ask-go")).toHaveText(K.go);
  await expect(page.locator("#ask-go")).not.toHaveClass(/primary/);
  await axeBoth(page, "Ask's panel with a card");
  // Not what you meant?: the card goes, the sentence stays in the box, focused, and the examples show
  await page.click("#ask-redo");
  await expect(page.locator("#ask-card")).toHaveCount(0);
  await expect(page.locator("#ask-q")).toBeFocused();
  await expect(page.locator("#ask-q")).toHaveValue("PM jobs in New York that sponsor visas");
  await expect(page.locator("#ask-ex")).toBeVisible();
  // an example fills the box and sends it
  await page.locator("[data-ask-ex='0']").click();
  await expect(page.locator("#ask-q")).toHaveValue(K.examples[0]);
  await expect(page.locator("#ask-card")).toBeVisible();
  await page.click("#ask-go");
  await expect.poll(() => hashOf(page)).toMatch(/^#\/jobs\?/);
  const q = new URLSearchParams((await hashOf(page)).split("?")[1]);
  expect(q.get("loc")).toBe("New York"); expect(q.get("sponsor")).toBe("yes"); expect(q.get("role")).toBeTruthy();
  await expect(page.locator("#ask-panel")).toBeHidden();
  await expect(page.locator("#jsort")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#jsearch input[name=loc]")).toHaveValue("New York");
  const ev = () => page.events.filter(e => /^ask_/.test(e.name));
  await expect.poll(() => ev().map(e => e.name)).toEqual(["ask_shown", "ask_not_meant", "ask_shown", "ask_go"]);
  for (const e of ev()) {
    expect(e.cta).toBe("jobs"); expect(e.field_id).toBe("role+place+sponsor");
    expect(e.program).toBeNull(); expect(e.role_id).toBeNull();
    expect(JSON.stringify(e)).not.toMatch(/New York|PM jobs|visas/);
  }
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a people sentence before the intake goes through the gate, which names the screen and keeps the address", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await ask(page, "who should I talk to at Netflix");
  await expect(page.locator("#ask-screen")).toHaveText(FD.bar.network, { timeout: 30_000 });
  await expect(page.locator("#ask-card .ask-chip")).toHaveText(["Netflix"]);
  await page.click("#ask-go");
  await expect(page.locator("#fd-gate-h")).toHaveText(Copy.fill(G.named, { screen: G.screens.network }));
  expect(await hashOf(page)).toBe("#/home");
  expect(await page.evaluate(() => sessionStorage.getItem("front.next"))).toMatch(/^#\/network\?.*target=Netflix/);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("none shows the fixed line and the examples; a 504 and a 429 show one action, Browse jobs with the sentence searched", async ({ visitor }) => {
  const page = await open(visitor, "#/home");
  await ask(page, "what salary should I ask for");
  await expect(page.locator("#ask-none")).toHaveText(K.none);
  await expect(page.locator("#ask-ex")).toBeVisible();
  await expect(page.locator("#ask-card")).toHaveCount(0);
  for (const text of ["slow one", "too many"]) {
    await ask(page, text);
    const go = page.locator("#ask-search");
    await expect(go).toHaveText(K.fallback);
    await expect(page.locator("#ask-out a, #ask-out button"), "one action").toHaveCount(1);
    await expect(page.locator("#ask-ex")).toBeHidden();
    await expect(go).toHaveAttribute("href", "#/jobs?q=" + text.replace(/ /g, "+"));
  }
  await page.click("#ask-search");
  await expect.poll(() => hashOf(page)).toBe("#/jobs?q=too+many");
  await expect(page.locator("#jsearch input[name=q]")).toHaveValue("too many", { timeout: 30_000 });
  expect(page.events.filter(e => /^ask_/.test(e.name)), "no card, no event").toEqual([]);
  expect(unexpected(page.consoleErrors.filter(e => !/status of (504|429)/.test(e.text)))).toEqual([]);
});

test("a slot's words are drawn as text, never as markup; the sentence is stored nowhere", async ({ visitor }) => {
  const page = await open(visitor, "#/home");
  await ask(page, "inject me");
  await expect(page.locator("#ask-card")).toBeVisible();
  await expect(page.locator("#ask-card .ask-chip").first()).toHaveText(BAD);
  await expect(page.locator("#ask-panel img")).toHaveCount(0);
  expect(await page.evaluate(() => window.__asked)).toBeUndefined();
  await ask(page, "zebracorn remote jobs");
  await expect(page.locator("#ask-card .ask-chip")).toHaveText([Copy.jobs.quick.remote, Copy.fill(Copy.jobs.quoted, { q: "zebracorn" })]);
  const kept = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]));
  expect(kept).not.toMatch(/zebracorn|inject me|onerror/);
  expect(await hashOf(page)).toBe("#/home");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Escape closes the panel and focus goes back to the button; so does its ×", async ({ visitor }) => {
  const page = await open(visitor, "#/explore");
  await page.locator("#main .page h1").first().waitFor();
  await page.click("#ask-btn");
  await expect(page.locator("#ask-btn")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#ask-q")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#ask-panel")).toBeHidden();
  await expect(page.locator("#ask-btn")).toBeFocused();
  await expect(page.locator("#ask-btn")).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter");
  await expect(page.locator("#ask-q")).toBeFocused();
  await page.click("#ask-x");
  await expect(page.locator("#ask-panel")).toBeHidden();
  await expect(page.locator("#ask-btn")).toBeFocused();
});

test("phone: the button covers none of Browse jobs' own controls, and the panel fits 375 px", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator("#jsort")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#ask-btn")).toBeVisible();
  expect(await covered(page)).toEqual([]);
  const b = await page.locator("#ask-btn").boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(375); expect(b.y + b.height).toBeLessThanOrEqual(812);
  for (const sel of ["#jsearch", "#jsort", "#fd-menu-btn"]) expect(overlap(b, await page.locator(sel).boundingBox()), sel).toBe(false);
  await ask(page, "PM jobs in New York that sponsor visas");
  await expect(page.locator("#ask-card")).toBeVisible();
  const p = await page.locator("#ask-panel").boundingBox();
  expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x + p.width).toBeLessThanOrEqual(375);
  expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y + p.height).toBeLessThanOrEqual(812);
  expect(await page.evaluate(() => document.querySelector("#ask-panel").scrollWidth <= document.querySelector("#ask-panel").clientWidth)).toBe(true);
  expect(overlap(p, await page.locator("#ask-btn").boundingBox())).toBe(false);
});

test("with ASK_ENABLED off, or the front door off: no button, no box on the door, nothing asked", async ({ visitor }) => {
  for (const flags of [{ ...ON, ASK_ENABLED: false }, { ...ON, FRONT_DOOR_ENABLED: false, SIDE_MENU_ENABLED: false }]) {
    const page = await open(visitor, "#/", { flags });
    await page.locator("#main h1").first().waitFor();
    await expect(page.locator("#fd-ask-door:visible, #ask-door-q")).toHaveCount(0);
    for (const h of ["#/home", "#/jobs"]) {
      await page.evaluate(x => { location.hash = x; }, h);
      await page.locator("#main h1").first().waitFor();
      await page.waitForTimeout(300);
      await expect(page.locator("#ask-btn, #ask-panel"), h).toHaveCount(0);
    }
    expect(page.asked).toEqual([]);
  }
});

// The owner's list, item 5 (2026-12-04): one name for the analyst role. Question 1's chip said "Business Analyst" and
// Ask's card "Data or Business Analyst" for the same role; both say the role's own name, as its page's heading does.
test("the analyst role has one name: Ask's card, question 1's chip and the role page's heading", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await page.locator("#ask-btn").waitFor();
  await ask(page, "business analyst jobs");
  const chip = page.locator('#ask-panel .ask-chip[data-slot="role"]');
  await expect(chip).toHaveText("Data or Business Analyst");
  await page.goto("/#/role/data_analyst");
  await expect(page.locator("#main h1").first()).toHaveText("Data or Business Analyst");
  await page.goto("/#/map/find/roles");
  await expect(page.locator('[data-fdrole="data_analyst"]')).toHaveText("Data or Business Analyst");
});

// The goal's role wins a role word that matches several roles (the owner, 2026-12-05: "analytics" read as Business
// Analytics for a person whose goal was Data or Business Analyst); and "Who should I talk to at Netflix" lands on Who to
// meet with Netflix kept (2026-12-05) and one line saying the goal's role has no open posting there.
test("with the goal Data or Business Analyst: \"analytics\" is the goal's role, and Netflix is named on Who to meet", async ({ visitor }) => {
  const tree = JSON.stringify({ ...JSON.parse(HELD_TREE), roles: ["data_analyst"] });
  // About you answered, as the owner's browser had it: with none, Who to meet asks its questions before any role
  const you = JSON.stringify({ where: "business", stage: "looking", fields: [] });
  const page = await open(visitor, "#/jobs", { storage: { "door.email": "ui-harness@gmail.com", "door.where": "", "door.seen": "1", "open.tree": tree, you } });
  await page.locator("#ask-btn").waitFor();
  await ask(page, "remote analyst jobs for new grads");
  await expect(page.locator('#ask-panel .ask-chip[data-slot="role"]')).toHaveText("Data or Business Analyst", { timeout: 30_000 });
  expect(page.asked[0].ctx.role).toBe("Data or Business Analyst");
  await ask(page, "Who should I talk to at Netflix");
  await expect(page.locator("#ask-screen")).toHaveText(FD.bar.network, { timeout: 30_000 });
  await page.click("#ask-go");
  await page.locator("#main #nw-prep").waitFor({ timeout: 30_000 });
  await expect(page.locator("#main #nw-target input")).toHaveValue("Netflix");
  await expect(page.locator("#main #nw-note")).toHaveText(Copy.fill(Copy.network.companyNoOpen, { company: "Netflix", role: "Data or Business Analyst" }));
  await expect.poll(async () => new URLSearchParams((await hashOf(page)).split("?")[1]).get("target")).toBe("Netflix");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

// The owner's list, item 8 (2026-12-04): the button covered home's last line at narrow widths. With the button on,
// the page leaves the button's height under its last block: scrolled to the end, the last block ends above the
// button, from a phone to the widest desktop (and the footer's links too).
for (const width of [390, 768, 1024, 1280]) {
  test(`at ${width} px, home scrolled to its end: the page's last block and the footer's links end above the button`, async ({ visitor }) => {
    const page = await open(visitor, "#/home", { storage: { "door.email": "ui-harness@gmail.com", "door.where": "", "door.seen": "1", "open.tree": HELD_TREE } });
    await page.setViewportSize({ width, height: 800 });
    await page.locator("#fd-goal").waitFor();
    await page.locator("#ask-btn").waitFor();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const b = document.querySelector("#ask-btn").getBoundingClientRect(), p = document.querySelector("#main > .page, #main > *");
      const last = [...p.querySelectorAll("*")].filter(e => e.getClientRects().length && !e.children.length && e.textContent.trim()).pop();
      const links = [...document.querySelectorAll("footer.foot .footlink")].filter(e => e.getClientRects().length);
      return { btnTop: b.top, last: last.getBoundingClientRect().bottom, main: document.querySelector("#main").getBoundingClientRect().bottom, foot: Math.max(...links.map(e => e.getBoundingClientRect().bottom)) };
    });
    expect(r.last, "the page's last line ends above the button").toBeLessThan(r.btnTop);
    // the room is the page's own, not only the footer's: under its last line the page leaves at least the space the
    // button takes from the window's bottom edge (56 px of main padding left 72 px of button over it, 2026-12-04)
    expect(r.main - r.last, "the space under the page's last line").toBeGreaterThanOrEqual(800 - r.btnTop);
    expect(r.foot, "the footer's links end above the button").toBeLessThan(r.btnTop);
  });
}

// ---------- the Ask log (2026-12-05, CONFIG.ASK_LOG_ENABLED; web/capture.js askLog) ----------
const LOG_ON = { ...ON, ASK_LOG_ENABLED: true };
const ROW_KEYS = ["ask_id", "event", "ms", "screen", "slots", "text", "visitor"];
// No line under the box says the sentence is kept: what we keep is said on the About page alone (owner, 2026-12-05)
const noNote = async page => {
  await expect(page.locator("#ask-door-note, #ask-note, .ask-note")).toHaveCount(0);
  for (const q of await page.locator("#ask-door-q, #ask-q").all()) await expect(q).not.toHaveAttribute("aria-describedby", /./);
  await expect(page.locator("#fd-ask-door, #ask-panel").getByText("I save what you type")).toHaveCount(0);
};
test("Ask log on: no line under the box on the door or in the panel; each step of a sentence posts one ask_log row under one id", async ({ visitor }) => {
  const page = await open(visitor, "#/", { flags: LOG_ON });
  await expect(page.locator("#fd-ask-door")).toBeVisible();
  await noNote(page);
  await axeBoth(page, "the door's Ask box with the log on");
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#ask-btn").waitFor();
  await page.click("#ask-btn");
  await expect(page.locator("#ask-panel")).toBeVisible();
  await noNote(page);
  // a card, Not what you meant?, an example (a second sentence), Go there
  await ask(page, "  PM jobs in New York that sponsor visas  ");
  await expect(page.locator("#ask-card")).toBeVisible();
  await page.click("#ask-redo");
  await page.locator("[data-ask-ex='1']").click();
  await expect(page.locator("#ask-screen")).toHaveText(FD.bar.network, { timeout: 30_000 });
  await page.click("#ask-go");
  await expect(page.locator("#ask-panel")).toBeHidden();
  // nothing matched, then a failure (504)
  await ask(page, "what salary should I ask for");
  await expect(page.locator("#ask-none")).toBeVisible();
  await ask(page, "slow one");
  await expect(page.locator("#ask-search")).toBeVisible();
  await expect.poll(() => page.logged.length).toBe(6);
  const rows = page.logged;
  expect(rows.map(r => r.event)).toEqual(["shown", "not_meant", "shown", "go", "none", "error"]);
  for (const r of rows) {
    expect(Object.keys(r).sort()).toEqual(ROW_KEYS);
    expect(r.ask_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(Number.isInteger(r.ms) && r.ms >= 0).toBe(true);
  }
  const vid = await page.evaluate(() => localStorage.getItem("capture.visitor"));
  expect(new Set(rows.map(r => r.visitor))).toEqual(new Set([vid]));
  const ids = rows.map(r => r.ask_id);
  expect(ids[1], "Not what you meant? is the first sentence's").toBe(ids[0]);
  expect(ids[3], "Go there is the second sentence's").toBe(ids[2]);
  expect(new Set(ids).size, "four sentences, four ids").toBe(4);
  expect(rows[1].ms).toBeGreaterThanOrEqual(rows[0].ms);
  expect(rows[0]).toMatchObject({ text: "PM jobs in New York that sponsor visas", screen: "jobs", slots: { place: "New York", sponsor: true } });
  expect(rows[0].slots.role).toBeTruthy();
  expect(rows[1]).toMatchObject({ text: rows[0].text, screen: "jobs", slots: rows[0].slots });
  expect(rows[2]).toMatchObject({ text: K.examples[1], screen: "people", slots: { company: "Netflix" } });
  expect(rows[4]).toMatchObject({ text: "what salary should I ask for", screen: "none", slots: {} });
  expect(rows[5]).toMatchObject({ text: "slow one", screen: null, slots: {} });
  // the funnel's events are as before: names only, never the sentence
  expect(JSON.stringify(page.events)).not.toMatch(/New York|salary|slow one/);
  // About says what is kept
  await page.evaluate(() => { location.hash = "#/about"; });
  await expect(page.getByText(AB.privacyTyped)).toBeVisible();
  expect(unexpected(page.consoleErrors.filter(e => !/status of 504/.test(e.text)))).toEqual([]);
});

test("Ask log: a sentence of more than 200 characters is cut to 200 in the row (the box takes 200, the browser cuts too)", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { flags: LOG_ON });
  await page.locator("#ask-btn").waitFor();
  await page.click("#ask-btn");
  await page.evaluate(t => { const q = document.querySelector("#ask-q"); q.removeAttribute("maxlength"); q.value = t; }, "b".repeat(260));
  await page.press("#ask-q", "Enter");
  await expect(page.locator("#ask-none")).toBeVisible();
  await expect.poll(() => page.logged.length).toBe(1);
  expect(page.logged[0].text).toBe("b".repeat(200));
  expect(page.asked[0].text.length).toBe(200);
});

test("Ask log off, or capture off: no line under the box, no ask_log request; About's Privacy part is the same whole part (no flag conditions)", async ({ visitor }) => {
  // More about you's paragraph (OPEN_EXTRAS_ENABLED) is the one Privacy line a flag draws: off here, whatever
  // web/config.js says, so the part is the five paragraphs (open_extras.spec.mjs checks the sixth)
  for (const flags of [{ ...ON, ASK_LOG_ENABLED: false, OPEN_EXTRAS_ENABLED: false }, { ...LOG_ON, CAPTURE_ENABLED: false, OPEN_EXTRAS_ENABLED: false }]) {
    const page = await open(visitor, "#/", { flags });
    await expect(page.locator("#fd-ask-door")).toBeVisible();
    await noNote(page);
    await page.evaluate(() => { location.hash = "#/home"; });
    await page.locator("#ask-btn").waitFor();
    await ask(page, "PM jobs in New York that sponsor visas");
    await expect(page.locator("#ask-card")).toBeVisible();
    await expect(page.locator("#ask-note")).toHaveCount(0);
    await page.click("#ask-go");
    await ask(page, "what salary should I ask for");
    await expect(page.locator("#ask-none")).toBeVisible();
    await page.waitForTimeout(500);
    expect(page.logged, JSON.stringify(flags)).toEqual([]);
    await page.evaluate(() => { location.hash = "#/about"; });
    await page.locator("#main h1").first().waitFor();
    await expect(page.locator("#about-privacy p")).toHaveText([AB.privacyEmail, AB.privacyTyped, AB.privacyResume, AB.privacySell, AB.privacyRemove]);
  }
});
