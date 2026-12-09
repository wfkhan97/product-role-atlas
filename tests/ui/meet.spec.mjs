// Who to meet, redesigned (2026-12-08, the owner's Part 2B; MEET_REDESIGN_ENABLED, web/meet.js; PLAN.md "Who to meet,
// redesigned"), with web/config.js as it ships (`shipped`) and the goal held in this browser (open.tree). /api/* answers
// 503; nothing here submits a form or calls a model. Each test runs as a phone (390, touch) and a desktop (set to 1440).
//   the goal of three companies    the question, the chips, three cards with their LinkedIn search; axe light and dark
//   "What to say"                  the sidebar: the search again, Lead with, The ask, three questions, Copy; keyboard
//                                  only: Escape gives the focus back to its button; the clipboard holds the talking points
//   a company with no postings     typed in the box, kept as typed: one small line, the same three cards
//   the address                    a Cornell address shows the alum and faculty cards, another address neither
//   the flag off                   today's tabs and prep card
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, axe, waitForScreen, HELD_TREE, CAMPUS_EMAIL, GENERAL_EMAIL } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), M = Copy.network.meet, N = Copy.network;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const COS = ["Adobe", "Salesforce", "Google"];
// the goal: Product Marketing Manager at three companies, and a project picked
const tree = (cos = COS, pick = true) => { const t = JSON.parse(HELD_TREE); t.company = cos[0]; t.target = { company: cos[0], companies: cos.map(company => ({ company })) }; if (pick) t.pick = t.cards[0].id; return JSON.stringify(t); };
const PICKED = JSON.parse(HELD_TREE).cards[0].title;

async function open(visitor, info, { email = GENERAL_EMAIL, flags = null, hash = "#/network", held = tree() } = {}) {
  const page = await visitor.open({ storage: { "door.email": email, "door.where": "", "door.seen": "1", "guide.seen": JSON.stringify({ network: 9, home: 9 }), ...(held ? { "open.tree": held } : {}) }, intake: false, shipped: true });
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1440, height: 900 });
  if (flags) await setFlags(page.context(), flags);
  await page.context().route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }).catch(() => { }));
  await page.goto("/" + hash);
  return page;
}
// the site's own nodes: a node inside an iframe (the Tally form of the intake box) is the third party's (keyboard.spec.mjs)
const serious = async (page, name) => (await axe(page, name)).filter(v => v.impact === "critical" || v.impact === "serious").map(v => ({ ...v, nodes: v.nodes.filter(n => n.target.length === 1) })).filter(v => v.nodes.length).map(v => `${v.id}: ${v.nodes.slice(0, 2).map(n => n.target.join(" ")).join(", ")}`);
async function axeBoth(page, name) {
  await page.emulateMedia({ colorScheme: "light" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " light")).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(400);
  expect(await serious(page, name + " dark")).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
}
const noSideways = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const cards = page => page.locator("#meet-cards .meet-card");

test("a goal of three companies: the question, the goal's chips (the first on), three cards with their LinkedIn searches; the list folded", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await page.locator("#meet-cards").waitFor();
  await expect(page.locator("#meet-reach .msg-title")).toHaveText(Copy.fill(M.aiming, { role: "Product Marketing Manager" }));
  const chips = page.locator("#meet-reach [data-co]");
  await expect(chips).toHaveText(COS);
  await expect(chips.first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#meet-reach .meet-from")).toContainText(M.fromGoal);
  await expect(page.locator("#meet-change-role")).toHaveText(M.changeRole);
  await expect(page.locator("#main h1")).toHaveText(Copy.fill(M.heading, { company: COS[0] }));
  await expect(cards(page).locator("h3")).toHaveText([N.types.hm.label, N.types.inrole.label, N.types.recruiter.label]);
  for (const c of await cards(page).all()) {
    const a = c.locator("a.meet-find");
    await expect(a).toHaveText(M.find);
    expect(await a.getAttribute("href")).toMatch(/^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=/);
    expect(decodeURIComponent(await a.getAttribute("href"))).toContain(COS[0]);
    await expect(c.locator(".meet-searches")).toContainText(`Searches: ${COS[0]}`);
    await expect(c.locator("[data-say]")).toHaveText(M.say);
  }
  // no alum or faculty card for an address of no campus
  await expect(page.locator(".meet-closer")).toHaveCount(0);
  // the folded list: closed, then every company a button
  const more = page.locator("#meet-more");
  await expect(more.locator("summary")).toHaveText("More companies hiring Product Marketing Managers");
  await expect(more.locator(".meet-emps")).toBeHidden();
  await more.locator("summary").click();
  expect(await more.locator("[data-co-pick]").count()).toBeGreaterThan(5);
  // a second chip puts its company on
  await chips.nth(1).click();
  await expect(page.locator("#main h1")).toHaveText(Copy.fill(M.heading, { company: COS[1] }));
  await expect(page.locator("#meet-reach [data-co]").nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#meet-reach [data-co]").nth(1)).toBeFocused();
  expect(await noSideways(page)).toBe(true);
  await axeBoth(page, "meet: goal of three");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("What to say: the sidebar holds the search, Lead with and the picked project, the ask, three questions; keyboard only, Escape gives the focus back; Copy puts the talking points on the clipboard", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => { });
  await page.locator("#meet-cards").waitFor();
  const say = cards(page).first().locator("[data-say]");
  await say.focus();
  await page.keyboard.press("Enter");
  const side = page.locator("#nw-say");
  await expect(side).toBeVisible();
  await expect(side.locator(".sidebar-title")).toHaveText(M.title);
  await expect(side.locator(".sidebar-eyebrow")).toHaveText(`${N.types.hm.label} · ${COS[0]}`);
  const href = await cards(page).first().locator("a.meet-find").getAttribute("href");
  await expect(side.locator("a.meet-find")).toHaveAttribute("href", href);
  await expect(side.locator("h3")).toContainText([N.approach.leadWith, N.approach.ask, N.approach.questions]);
  await expect(side.locator(".meet-project")).toHaveText(Copy.fill(M.project, { title: PICKED.replace(/[.\s]+$/, "") }));
  await expect(side.locator("ol.meet-qs li")).toHaveCount(3);
  await expect(side.locator("details summary")).toContainText([M.titles, M.where]);
  await expect(side.locator("details").first()).not.toHaveAttribute("open", "");
  await axeBoth(page, "meet: what to say open");
  expect(await noSideways(page)).toBe(true);
  // the copy: the talking points as network.js gives them, the project line after Lead with
  await side.locator("#nw-copy").click();
  await expect(side.locator("#nw-copied")).toHaveText(N.approach.copied);
  const text = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  if (text != null) {
    expect(text.split("\n")[0]).toBe(`${N.types.hm.label} · ${COS[0]} · Product Marketing Manager`);
    expect(text).toContain(`${N.approach.leadWith}: `);
    expect(text).toContain(Copy.fill(M.project, { title: PICKED.replace(/[.\s]+$/, "") }));
    expect(text).toMatch(/\n1\. .+\n2\. .+\n3\. .+$/);
  }
  // Escape closes it and the focus is back on its button
  await side.locator(".sidebar-title").focus();
  await page.keyboard.press("Escape");
  await expect(side).toBeHidden();
  await expect(say).toBeFocused();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a company with no postings, typed in the box: kept as typed, one small line, the same three cards; the questions about the role in general", async ({ visitor }, info) => {
  const page = await open(visitor, info);
  await page.locator("#meet-cards").waitFor();
  const input = page.locator("#nw-target input");
  await input.click(); await input.pressSequentially("book of the month");
  await expect(page.locator("#nw-target li[role=option]").first()).toHaveText(Copy.fill(N.companyUse, { text: "book of the month" }));
  await input.press("Enter");
  await expect(page.locator("#main h1")).toHaveText(Copy.fill(M.heading, { company: "book of the month" }));
  const kept = page.locator("#meet-reach .chip-pick");
  await expect(kept).toContainText("book of the month");
  await expect(kept.locator(".chip-x")).toHaveAttribute("aria-label", Copy.fill(M.removeCo, { company: "book of the month" }));
  await expect(page.locator("#nw-note")).toHaveText(Copy.fill(M.noPostings, { company: "book of the month", role: "Product Marketing Manager" }));
  await expect(cards(page)).toHaveCount(3);
  await expect(cards(page).first().locator(".meet-searches")).toContainText("Searches: book of the month");
  await expect.poll(() => new URL(page.url()).hash).toContain("target=book+of+the+month");
  await cards(page).nth(1).locator("[data-say]").click();
  const side = page.locator("#nw-say");
  await expect(side.locator("ol.meet-qs li")).toHaveCount(3);
  await expect(side.locator("ol.meet-qs li").first()).toContainText("Product Marketing Manager");
  await page.keyboard.press("Escape");
  expect(await noSideways(page)).toBe(true);
  await axeBoth(page, "meet: no postings");
  // the × gives the box back, the first goal company on
  await kept.locator(".chip-x").click();
  await expect(page.locator("#nw-target input")).toBeFocused();
  await expect(page.locator("#main h1")).toHaveText(Copy.fill(M.heading, { company: COS[0] }));
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a Cornell address: the alum and faculty cards under the three, each one tap from its sidebar", async ({ visitor }, info) => {
  const page = await open(visitor, info, { email: CAMPUS_EMAIL });
  await page.locator("#meet-cards").waitFor();
  const closer = page.locator(".meet-closer");
  await expect(closer.locator("h2")).toHaveText(M.closer);
  await expect(closer.locator(".meet-card h3")).toHaveText([N.types.alum.label, N.types.faculty.label]);
  const alum = closer.locator("[data-card=alum] a.meet-find");
  await expect(alum).toHaveText(M.findAlumni);
  expect(decodeURIComponent(await alum.getAttribute("href"))).toContain("schoolFilter");
  await closer.locator("[data-card=faculty] [data-say]").click();
  const side = page.locator("#nw-say");
  await expect(side).toBeVisible();
  const profs = side.locator("[data-prof]");
  await expect(profs.first()).toHaveAttribute("aria-pressed", "true");
  if (await profs.count() > 1) {
    await profs.nth(1).click();
    await expect(side.locator("[data-prof]").nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(side.locator("[data-prof]").nth(1)).toBeFocused();
  }
  await expect(side.locator("ol.meet-qs li")).toHaveCount(3);
  expect(await noSideways(page)).toBe(true);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the address names another role than the goal's: \"You are looking at\", the goal's companies; Change the role opens the Role box", async ({ visitor }, info) => {
  const page = await open(visitor, info, { hash: "#/network?role=product.pm" });
  await page.locator("#meet-cards").waitFor();
  await expect(page.locator("#meet-reach .msg-title")).toHaveText(Copy.fill(M.looking, { role: "Product Manager" }));
  await expect(page.locator("#meet-reach [data-co]")).toHaveText(COS);
  await expect(page.locator("#meet-change-role")).toHaveAttribute("aria-expanded", "false");
  await page.locator("#meet-change-role").click();
  await expect(page.locator("#nw-role input")).toBeFocused();
  await expect(page.locator("#meet-change-role")).toHaveAttribute("aria-expanded", "true");
  await page.locator("#nw-role input").fill("Product Marketing");
  await page.locator("#nw-role li[role=option]").first().click();
  await expect(page.locator("#meet-reach .msg-title")).toHaveText(Copy.fill(M.aiming, { role: "Product Marketing Manager" }));
  await expect(page.locator("#meet-change-role")).toBeFocused();
});
// with no goal there is no front door gate to pass (the front door's own gate keeps Who to meet for a goal)
test("no goal held (the front door off): the role from the address, the three companies with the most open postings; no role: the screen asks for one", async ({ visitor }, info) => {
  const page = await open(visitor, info, { held: null, hash: "#/network?role=product.pm", flags: { FRONT_DOOR_ENABLED: false } });
  await page.locator("#meet-cards").waitFor();
  await expect(page.locator("#meet-reach .msg-title")).toHaveText(Copy.fill(M.looking, { role: "Product Manager" }));
  await expect(page.locator("#meet-reach [data-co]")).toHaveCount(3);
  await expect(page.locator("#meet-reach .meet-from")).toContainText(Copy.fill(M.fromTop, { role: "Product Manager" }));
  // "Change the role" opens the Role box in place
  await page.locator("#meet-change-role").click();
  await expect(page.locator("#nw-role input")).toBeFocused();
  await expect(page.locator(".sidebar[id=nw-say]")).toHaveCount(0);
  expect(await noSideways(page)).toBe(true);
  // a bare address with nothing to go on: the questions first, as today, and no card
  await page.evaluate(() => { location.hash = "#/about"; });
  await page.evaluate(() => { location.hash = "#/network"; });
  await expect(page.locator("#nw-you")).toBeVisible();
  await expect(page.locator("#meet-cards")).toHaveCount(0);
});

test("MEET_REDESIGN_ENABLED off: today's tabs and prep card", async ({ visitor }, info) => {
  const page = await open(visitor, info, { flags: { MEET_REDESIGN_ENABLED: false }, hash: "#/network?role=product.pmm" });
  await page.locator("#nw-prep").waitFor();
  await expect(page.locator(".nw-tabs [role=tab]").first()).toHaveText(N.types.hm.label);
  await expect(page.locator("#meet-cards")).toHaveCount(0);
});

// ---------- the box for another company: the company directory's rows after the box's own (web/cobox.js through pick.js) ----------
for (const dir of [true, false]) test(`another company, COMPANY_DIRECTORY_ENABLED ${dir ? "on" : "off"}: ${dir ? "the directory's rows after the box's own; a row pressed is kept as a chip" : "no directory row, the file never asked"}; "trader joes" kept as typed`, async ({ visitor }, info) => {
  const page = await open(visitor, info, { flags: { COMPANY_DIRECTORY_ENABLED: dir } });
  page.dirAsked = 0; page.on("request", r => { if (/\/data\/companies\.json/.test(r.url())) page.dirAsked++; });
  await page.locator("#meet-cards").waitFor();
  const input = page.locator("#nw-target input"), more = page.locator("#nw-target li.pick-more");
  await input.click();
  await input.pressSequentially("eon");
  if (dir) {
    await expect.poll(() => more.count(), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(page.dirAsked).toBe(1);
    await more.first().dispatchEvent("mousedown");
    await expect(page.locator("#meet-reach .chip-pick")).toHaveCount(1);
    await expect(page.locator("#main h1")).toHaveText(/^Three people worth meeting at /);
    await page.locator("#meet-reach .chip-pick .chip-x").click();
    await expect(page.locator("#nw-target input")).toBeFocused();
  } else {
    await page.waitForTimeout(800);
    await expect(more).toHaveCount(0);
    expect(page.dirAsked).toBe(0);
    await input.fill("");
  }
  await page.locator("#nw-target input").pressSequentially("trader joes");
  await page.locator("#nw-target input").press("Enter");
  await expect(page.locator("#meet-reach .chip-pick")).toContainText("trader joes");
  await expect(page.locator("#main h1")).toHaveText(Copy.fill(M.heading, { company: "trader joes" }));
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
