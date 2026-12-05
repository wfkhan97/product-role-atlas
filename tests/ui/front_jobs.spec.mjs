// Browse jobs, thinned (2026-12-04, the front door's step 6; the spec's section 3.8), set on in the page with setFlags
// (the fixture serves the file's front-door flags off): the skill chips on cards hidden unless the box shows them (kept
// in this browser), Level and Company open on the rail and the rest behind "More filters (n)", one chip per choice,
// Newest mixing companies inside a day, Best match only with search words, and the note of what Ask set after its
// "Go there" (/api/ask stubbed). The last case runs with the front door off: the screen as on main.
import { createRequire } from "node:module";
import { test, expect, unexpected, setFlags, axe } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), JB = Copy.jobs, FJ = Copy.jobs.front, K = Copy.map.front.ask;
const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));
const ON = { FRONT_DOOR_ENABLED: true, SIDE_MENU_ENABLED: true, ASK_ENABLED: true, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false };
const OFF = { ...ON, FRONT_DOOR_ENABLED: false, SIDE_MENU_ENABLED: false, ASK_ENABLED: false };
const SENTENCE = "PM jobs in New York that sponsor visas";

async function open(visitor, hash, { flags = ON } = {}) {
  const page = await visitor.open({ storage: { "guide.seen": GUIDE_SEEN, "door.seen": "1" }, intake: false });
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    if (new URL(r.request().url()).pathname !== "/api/ask") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ screen: "jobs", slots: { role: "product manager", place: "New York", sponsor: true } }) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  if (hash.startsWith("#/jobs")) await cards(page);
  return page;
}
const cards = page => page.locator("#jlist .jcard").first().waitFor({ timeout: 30_000 });
const hashOf = page => page.evaluate(() => location.hash);
const query = async page => new URLSearchParams((await hashOf(page)).split("?")[1] || "");
const ids = page => page.$$eval("#jlist .jcard", cs => cs.map(c => c.dataset.id));
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => v.id);
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
const more = page => page.locator("#jrail [data-more-filters]");
// a role row on the rail: More filters open, the Role group open, the row clicked
async function pickRole(page, label) {
  if (await more(page).getAttribute("aria-expanded") === "false") await more(page).click();
  const role = page.locator('#jrail details[data-group="role"]');
  if (!(await role.evaluate(d => d.open))) await role.locator("summary").click();
  await role.locator("button.frow[data-key=role]", { hasText: label }).first().click();
  await expect.poll(async () => (await query(page)).get("role")).toBeTruthy();
  await cards(page);
}

test("the skill chips on cards are hidden; the box shows them, and the choice is kept after a reload", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await expect(page.locator("#jlist .jtags")).toHaveCount(0);
  const box = page.getByRole("checkbox", { name: FJ.showSkills });
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(page.locator("#jlist .jtags").first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("jobs.skills"))).toBe("true");
  await page.reload(); await cards(page);
  await expect(page.getByRole("checkbox", { name: FJ.showSkills })).toBeChecked();
  await expect(page.locator("#jlist .jtags").first()).toBeVisible();
  await page.getByRole("checkbox", { name: FJ.showSkills }).uncheck();
  await expect(page.locator("#jlist .jtags")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("jobs.skills"))).toBe("false");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the rail: Level and Company open, then More filters (n), a button that opens the rest; n counts the groups with a choice", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  const groups = page.locator("#jrail > details");
  await expect(groups).toHaveCount(2);
  expect(await groups.evaluateAll(ds => ds.map(d => [d.dataset.group, d.open]))).toEqual([["level", true], ["company", true]]);
  await expect(more(page)).toHaveText(FJ.more);
  await expect(more(page)).toHaveAttribute("aria-expanded", "false");
  await expect(more(page)).toHaveAttribute("aria-controls", "jmore");
  await expect(page.locator("#jmore")).toBeHidden();
  await more(page).click();
  await expect(more(page)).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#jmore")).toBeVisible();
  expect(await page.locator("#jmore > details").evaluateAll(ds => ds.map(d => d.dataset.group))).toEqual(["field", "role", "entry", "years", "sector", "group", "sponsor", "work"]);
  // a quick filter (Remote) and a role: two groups behind the button hold a choice
  await page.locator('#jquick [data-key="remote"]').click();
  await expect(more(page)).toHaveText(Copy.fill(FJ.moreN, { n: 1 }));
  await pickRole(page, "Product Manager");
  await expect(more(page)).toHaveText(Copy.fill(FJ.moreN, { n: 2 }));
  // closed, the count still says it, and the chips over the list list every choice
  await more(page).click();
  await expect(page.locator("#jmore")).toBeHidden();
  await expect(page.locator("#jactive [data-remove]")).toHaveCount(2);
  // a Level row (open) adds a chip, not to n
  await page.locator('#jrail details[data-group="level"] button.frow[data-key=level]').first().click();
  await expect(page.locator("#jactive [data-remove]")).toHaveCount(3);
  await expect(more(page)).toHaveText(Copy.fill(FJ.moreN, { n: 2 }));
  // Keyboard: the button takes Enter, and focus stays on it after the redraw
  await more(page).focus(); await page.keyboard.press("Enter");
  await expect(more(page)).toHaveAttribute("aria-expanded", "true");
  await expect(more(page)).toBeFocused();
  await axeBoth(page, "Browse jobs, More filters open");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("one chip per choice: a role click shows the role alone; its chip takes the field the click set with it", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await pickRole(page, "Product Manager");
  const q = await query(page);
  expect(q.get("field")).toBeTruthy();   // the address keeps the field the screen needs
  await expect(page.locator("#jactive [data-remove]")).toHaveCount(1);
  await expect(page.locator('#jactive [data-remove="role"]')).toContainText("Product Manager");
  await page.locator('#jactive [data-remove="role"]').click();
  await expect.poll(async () => { const p = await query(page); return [p.get("role"), p.get("field")]; }).toEqual([null, null]);
  await expect(page.locator("#jactive [data-remove]")).toHaveCount(0);
  // a field the person picks is a choice of its own: field then role is two chips, and the role's chip leaves the field
  await page.locator('#jrail details[data-group="field"] button.frow[data-key=field]', { hasText: "Product" }).first().click();
  await cards(page);
  await expect(page.locator('#jactive [data-remove="field"]')).toHaveCount(1);
  await pickRole(page, "Product Manager");
  await expect(page.locator("#jactive [data-remove]")).toHaveCount(2);
  await page.locator('#jactive [data-remove="role"]').click();
  await expect.poll(async () => (await query(page)).get("field")).toBeTruthy();
  await expect(page.locator("#jactive [data-remove]")).toHaveCount(1);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Newest mixes companies inside a day: page one is not the companies of A, and the order is the same on reload", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs");
  await expect(page.locator("#jsort")).toHaveValue("newest");
  const companies = () => page.$$eval("#jlist .jcard .eyebrow", ps => ps.map(p => p.textContent.split(" · ")[0].trim()));
  const first = await companies();
  expect(new Set(first.map(c => c[0].toUpperCase())).size).toBeGreaterThan(8);
  const before = await ids(page);
  await page.reload(); await cards(page);
  expect(await ids(page)).toEqual(before);
  // page two follows on, nothing of page one again
  await page.locator('#jpager [data-page="1"]').click();
  await expect.poll(async () => (await query(page)).get("page")).toBe("2");
  await cards(page);
  const two = await ids(page);
  expect(two.filter(id => before.includes(id))).toEqual([]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Best match is in the sort menu only while there are search words; an address asking for it without words falls back", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs?sort=best");
  await expect(page.locator("#jsort")).toHaveValue("newest");
  expect(await page.locator("#jsort option").evaluateAll(os => os.map(o => o.value))).toEqual(["newest", "company"]);
  expect((await query(page)).get("sort")).toBeNull();
  await page.fill("#jsearch input[name=q]", "growth");
  await page.press("#jsearch input[name=q]", "Enter");
  await expect.poll(() => page.locator("#jsort option").evaluateAll(os => os.map(o => o.value))).toEqual(["newest", "best", "company"]);
  await page.selectOption("#jsort", "best");
  await expect.poll(async () => (await query(page)).get("sort")).toBe("best");
  await page.fill("#jsearch input[name=q]", "");
  await page.press("#jsearch input[name=q]", "Enter");
  await expect(page.locator("#jsort")).toHaveValue("newest");
  await expect.poll(async () => (await query(page)).get("sort")).toBeNull();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("after Ask's Go there: a blue note says what it set, by the page's labels; Change opens Ask; Clear takes them off", async ({ visitor }) => {
  const page = await open(visitor, "#/home");
  await page.click("#ask-btn");
  await page.fill("#ask-q", SENTENCE); await page.press("#ask-q", "Enter");
  const shown = await page.locator("#ask-card .ask-chip").allTextContents();
  await page.click("#ask-go");
  await cards(page);
  const note = page.locator("#jasknote");
  await expect(note).toBeVisible();
  await expect(note).toHaveAttribute("role", "status");
  await expect(note).toContainText(FJ.askSet);
  await expect(note.locator(".ask-chip")).toHaveText(shown);   // the same words Ask's card showed
  expect(shown).toEqual(["Product Manager", "New York", JB.quick.sponsor]);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain("visas");
  await axeBoth(page, "Browse jobs with Ask's note");
  // Change: Ask's panel, its box focused; the note stays
  await note.getByRole("button", { name: FJ.askChange }).click();
  await expect(page.locator("#ask-panel")).toBeVisible();
  await expect(page.locator("#ask-q")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#ask-panel")).toBeHidden();
  await expect(note).toBeVisible();
  // Clear: the filters Ask set go, and the note
  await note.getByRole("button", { name: FJ.askClear }).click();
  await expect(page.locator("#jasknote")).not.toHaveClass(/jask-note/);
  await expect.poll(async () => { const q = await query(page); return ["role", "field", "loc", "sponsor"].map(k => q.get(k)); }).toEqual([null, null, null, null]);
  await expect(page.locator("#jsearch input[name=q]")).toBeFocused();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Ask's note goes when the person changes a filter, and a reload or a plain visit to the address has none", async ({ visitor }) => {
  const page = await open(visitor, "#/home");
  await page.click("#ask-btn");
  await page.fill("#ask-q", SENTENCE); await page.press("#ask-q", "Enter");
  await page.click("#ask-go");
  await cards(page);
  await expect(page.locator("#jasknote.jask-note")).toBeVisible();
  const addr = await hashOf(page);
  await page.locator('#jrail details[data-group="level"] button.frow[data-key=level]').first().click();
  await expect(page.locator("#jasknote.jask-note")).toHaveCount(0);
  await page.reload(); await cards(page);
  await expect(page.locator("#jasknote.jask-note")).toHaveCount(0);
  await page.evaluate(h => { location.hash = h; }, addr); await cards(page);
  await expect(page.locator("#jasknote.jask-note")).toHaveCount(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("phone: the Filters link reaches the thinned rail, and More filters opens there", async ({ visitor }, info) => {
  test.skip(info.project.name !== "phone", "the phone layout");
  const page = await open(visitor, "#/jobs");
  await page.locator("[data-to-filters]").click();
  await expect(page.locator("#jfilters")).toBeFocused();
  await expect(more(page)).toBeInViewport();
  await more(page).click();
  await expect(page.locator('#jmore details[data-group="field"]')).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(wide).toBe(true);
  await axeBoth(page, "Browse jobs on a phone, More filters open");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("with the front door off: skill chips shown, the whole rail, Best match without words, a role click as today", async ({ visitor }) => {
  const page = await open(visitor, "#/jobs", { flags: OFF });
  await expect(page.locator("#jlist .jtags").first()).toBeVisible();
  await expect(page.locator("#jskills")).toHaveCount(0);
  await expect(more(page)).toHaveCount(0);
  await expect(page.locator("#jasknote")).toHaveCount(0);
  expect(await page.locator("#jrail > details").evaluateAll(ds => ds.map(d => [d.dataset.group, d.open]))).toEqual(
    [["field", true], ["role", false], ["level", false], ["entry", false], ["years", false], ["sector", false], ["group", false], ["sponsor", false], ["company", false], ["work", false]]);
  expect(await page.locator("#jsort option").evaluateAll(os => os.map(o => o.value))).toEqual(["newest", "best", "company"]);
  const role = page.locator('#jrail details[data-group="role"]');
  await role.locator("summary").click();
  await role.locator("button.frow[data-key=role]", { hasText: "Product Manager" }).first().click();
  await expect.poll(async () => (await query(page)).get("role")).toBeTruthy();
  await cards(page);
  await expect(page.locator("#jactive [data-remove]")).toHaveCount(2);   // the field and the role, as on main
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
