// The owner's run-through of 2026-12-06, milestone 2, set in the page with setFlags (the front door on, each new flag on
// and off beside it): RIGHT_SIDEBAR_ENABLED (the door's "See the steps" and home's "Explore" open the right sidebar;
// Escape closes it and the focus goes back; "Start building" picks and opens Build), PROJECT_SETS_ENABLED (every write
// is a set kept in this browser; two writes leave one earlier set, which a reload keeps and which opens and picks),
// BUILD_GUIDE_ENABLED (one download, no brief buttons; the file carries the part for an AI assistant),
// SHARE_PROMPTS_ENABLED (each place changes the tips; the two prompts copy) and OPEN_ADJUST_ENABLED (one card
// rewritten, the other two kept). /api/open is stubbed, so no model is called. The "on" cases run with web/config.js
// exactly as it ships for the workshop of 2026-12-07 (the fixture's `shipped`, no flag set in the page: the chat intake,
// the five writer switches and the adjust on); the "off" cases set their flags in the page as before.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), FD = Copy.map.front, D = FD.door, O = Copy.map.open, P = O.projects, K = O.picked, E = O.examples, S = O.share;
const PG = require("../../web/project_guide.js");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const BASE = { FRONT_DOOR_ENABLED: true, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: true, PROJECT_CARD_LIGHT_ENABLED: true, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: true, PROJECT_EXAMPLES_ENABLED: true, SIDE_MENU_ENABLED: true, ASK_ENABLED: true, GUIDE_ENABLED: false, FEEDBACK_PROMPT_ENABLED: false, UAT_COPY_ENABLED: true, UAT_LAYOUT_ENABLED: true };
const M2 = { RIGHT_SIDEBAR_ENABLED: true, PROJECT_SETS_ENABLED: true, BUILD_GUIDE_ENABLED: true, SHARE_PROMPTS_ENABLED: true, OPEN_ADJUST_ENABLED: false };
const ON = { ...BASE, ...M2 };
const OFF = { ...BASE, RIGHT_SIDEBAR_ENABLED: false, PROJECT_SETS_ENABLED: false, BUILD_GUIDE_ENABLED: false, SHARE_PROMPTS_ENABLED: false, OPEN_ADJUST_ENABLED: false };
const REFLECT = "Which claim did you lead with, and which strong claim did you leave off?";
const held = (over = {}) => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; t.cards = t.cards.map(c => ({ ...c, reflect: REFLECT, done_when: ["It fits one page.", "Each claim names its source."], brief: { scenario: "A team wants one page.", reader: "An account executive" } })); return JSON.stringify({ ...t, ...over }); };
const noCards = () => held({ cards: null });
const FIRST = JSON.parse(HELD_TREE).cards[0].id;
const tools = kind => KIT.kinds.find(k => k.id === kind).examples.slice(0, 2).map(e => ({ name: e.name, url: e.url, free: e.free, own: false }));
const project = (i, title, kind, level) => ({
  id: `p${i}`, level, title, ship: "A public page that compares how three apps pitch their product.", atlas_skills: ["positioning_messaging", "gtm"],
  steps: ["Pick three apps.", "Compare them in a table.", "Publish the page."], prompt: "Help me write a positioning teardown.",
  build_with: { kind, examples: tools(kind).map(t => t.name), tools: tools(kind) }, live_on: { place: "linkedin" }, share: { place: "linkedin", how: "Post the page.", post: "I compared three apps." },
  why_role: { text: "The role owns positioning.", posting_quote: null }, why_person: { text: "You sold software.", resume_quote: null }, reflect: REFLECT,
});
const SET1 = [project(1, "A teardown of three onboarding flows", "design_decks", "beginner"), project(2, "A launch brief for a partner program", "research", "beginner"), project(3, "A pricing page test plan", "dashboards", "intermediate")];
const SET2 = [project(4, "A churn interview guide", "research", "beginner"), project(5, "A competitor price sheet", "design_decks", "beginner"), project(6, "A webinar funnel dashboard", "dashboards", "intermediate")];
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });

// `answer(body, n)` replies to the nth POST /api/open; navigator.clipboard.writeText keeps what it was given (window.__copied)
// flags null: the config as shipped
async function open(visitor, hash, { storage = {}, flags = null, answer = () => ({ status: 503, body: {} }) } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false, shipped: !flags });
  const ctx = page.context();
  page.asked = [];
  if (flags) await setFlags(ctx, flags);
  await ctx.addInitScript(() => { window.__copied = []; try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: t => { window.__copied.push(t); return Promise.resolve(); } } }); } catch { } });
  await ctx.route("**/api/**", async r => {
    if (new URL(r.request().url()).pathname !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const body = r.request().postDataJSON(); page.asked.push(body);
    const a = answer(body, page.asked.length);
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const stored = (page, k) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || "null"), k);
const focusedIs = (page, sel) => page.evaluate(s => document.activeElement === document.querySelector(s), sel);

test("the door's example in the right sidebar: Example · kind, the steps with their checks; the card says it is open; Escape closes and the focus goes back; Get three like this starts the questions", async ({ visitor }) => {
  const page = await open(visitor, "#/");
  const btn = page.locator("[data-ex-steps]").first();
  await expect(page.locator("#pj-shelf .pj-ex-card")).toHaveCount(3);
  await expect(page.locator("#pj-shelf details")).toHaveCount(0);
  await btn.click();
  const side = page.locator("#ex-side");
  await expect(side).toBeVisible();
  await expect(side).toHaveAttribute("role", "dialog");
  await expect(side.locator(".sidebar-eyebrow")).toContainText(`${D.tag} · `);
  await expect(side.locator(".sidebar-title")).toHaveText(await page.locator(".pj-ex-card").first().locator(".pj-ex-title").innerText());
  await expect(side.locator("h3")).toHaveText([K.doneWhen, K.steps]);
  expect(await side.locator(".side-steps li").count()).toBeGreaterThan(2);
  // the open card says so in words, in place of its link
  await expect(page.locator(".pj-ex-card").first().locator(".pj-ex-open")).toHaveText(E.openSide);
  await expect(btn).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(side).toBeHidden();
  await expect(btn).toBeVisible();
  expect(await focusedIs(page, "[data-ex-steps]")).toBe(true);
  // the foot starts the questions as "Get my three projects" does
  await btn.click();
  await page.click("#ex-side-go");
  await expect.poll(() => hashOf(page)).toMatch(/^#\/map/);
  await expect(side).toBeHidden();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the door with the sidebar off: the steps unfold under the card, as before", async ({ visitor }) => {
  const page = await open(visitor, "#/", { flags: OFF });
  await expect(page.locator("#pj-shelf details.pj-ex")).toHaveCount(3);
  await expect(page.locator("[data-ex-steps], #ex-side")).toHaveCount(0);
});

test("home with the sidebar: the mock's header, Explore on each card, the Start part on the right; Escape gives the focus back; Start building picks and opens Build", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": held() } });
  await expect(page.locator(".pj h1")).toHaveText(FD.home.cardsHeading[3]);
  await expect(page.locator("#fd-goal-change")).toHaveAttribute("href", "#/map/find/roles");
  await expect(page.locator(".pj > .lead")).toHaveText(P.leadSide.replace(/résumé/g, "resume"));
  await expect(page.locator("[data-explore]")).toHaveText([P.explore, P.explore, P.explore]);
  await expect(page.locator("[data-pick]")).toHaveCount(0);
  const first = page.locator(`[data-explore="${FIRST}"]`);
  await first.click();
  const side = page.locator("#pj-side");
  await expect(side).toBeVisible();
  await expect(side.locator(".sidebar-title")).toHaveText(JSON.parse(HELD_TREE).cards[0].title);
  await expect(side.locator(".sidebar-eyebrow")).toHaveText(P.levelsUat.beginner);
  await expect(side.locator("h3").first()).toHaveText(P.make);
  await expect(side).toContainText("For: An account executive");
  await expect(side).not.toContainText(/weekend|hour|minute/i);
  await expect(page.locator(`.pj-card[data-card="${FIRST}"] .pj-open-note`)).toHaveText(P.exploreOpen);
  await expect(page.locator("#pj-adjust"), "OPEN_ADJUST_ENABLED on as shipped: the block").toBeVisible();
  await page.keyboard.press("Escape");
  await expect(side).toBeHidden();
  expect(await focusedIs(page, `[data-explore="${FIRST}"]`)).toBe(true);
  // the × closes it too; then Start building
  await first.click();
  await side.locator(".sidebar-x").click();
  await expect(side).toBeHidden();
  await first.click();
  await page.click("#pj-side-start");
  await expect.poll(() => hashOf(page)).toBe(`#/map/projects/${FIRST}/build`);
  await expect(side).toBeHidden();
  expect((await stored(page, "open.tree")).pick).toBe(FIRST);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("home with the sidebar off: Pick this one opens the Start part, as before", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": held() }, flags: OFF });
  await expect(page.locator("[data-pick]")).toHaveText([P.pick, P.pick, P.pick]);
  await expect(page.locator("[data-explore], #pj-when, #pj-sets")).toHaveCount(0);
  await page.locator("[data-pick]").first().click();
  await expect.poll(() => hashOf(page)).toBe(`#/map/projects/${FIRST}`);
  expect(await stored(page, "open.sets")).toBe(null);
});

test("the sets: two writes leave one earlier set, a reload keeps it; it opens labelled as earlier, its project explores and picks, and its page stays after the switch back", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": noCards() }, answer: (b, n) => ok(n === 1 ? SET1 : SET2) });
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(SET1.map(p => p.title));
  await expect(page.locator("#pj-when")).toContainText("Latest · written today at");
  await expect(page.locator("#pj-sets")).toHaveCount(0);
  await page.click("#pj-none-open");
  await page.fill("#pj-fb", "Less writing and more data, please.");
  await page.click("#pj-rewrite");
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(SET2.map(p => p.title));
  await expect(page.locator("#pj-sets summary")).toHaveText(P.previousOne);
  expect((await stored(page, "open.sets")).length).toBe(2);
  await page.reload();
  await expect(page.locator("#pj-sets summary")).toHaveText(P.previousOne);
  await page.click("#pj-sets summary");
  await expect(page.locator("#pj-sets .pj-set")).toContainText("3 projects");
  await page.click("[data-open-set]");
  await expect(page.locator("#pj-when")).toContainText("An earlier set · written today at");
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(SET1.map(p => p.title));
  await expect(page.locator("#pj-none"), "These don't suit me acts on the latest").toHaveCount(0);
  await expect(page.locator("#pj-sets .pj-set-now")).toHaveText(P.setOpen);
  const old = await page.locator("[data-explore]").first().getAttribute("data-explore");
  await page.locator("[data-explore]").first().click();
  await page.click("#pj-side-start");
  await expect.poll(() => hashOf(page)).toBe(`#/map/projects/${old}/build`);
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[0].title);
  await page.locator(".pj-steps input[data-step]").first().check();
  await page.reload();
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[0].title);
  await expect(page.locator(".pj-steps input[data-step]").first()).toBeChecked();
  await page.click("#pj-back");
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(SET2.map(p => p.title));
  await expect(page.locator("#pj-when")).toContainText("Latest · written today at");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a project picked from an earlier set stays picked: home after a reload keeps it, a bare #/map opens it, no reset line", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": noCards() }, answer: (b, n) => ok(n === 1 ? SET1 : SET2) });
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(SET1.map(p => p.title));
  await page.click("#pj-none-open");
  await page.fill("#pj-fb", "Less writing and more data, please.");
  await page.click("#pj-rewrite");
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(SET2.map(p => p.title));
  await page.click("#pj-sets summary");
  await page.click("[data-open-set]");
  const old = await page.locator("[data-explore]").first().getAttribute("data-explore");
  await page.locator("[data-explore]").first().click();
  await page.click("#pj-side-start");
  await expect.poll(() => hashOf(page)).toBe(`#/map/projects/${old}/build`);
  await page.goto("/#/home");
  await expect(page.locator("#pj-row .pj-card h2")).toHaveCount(3);
  await page.reload();
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(SET2.map(p => p.title));
  expect((await stored(page, "open.tree")).pick, "the pick is not erased on the reload").toBe(old);
  await page.goto("/#/map");
  await expect.poll(() => hashOf(page)).toBe(`#/map/projects/${old}`);
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[0].title);
  await page.goto("/#/map/find/roles");
  await expect(page.locator("#main h1").first()).toBeVisible();
  await expect(page.locator("#sp-reset"), "nothing was reset").toHaveCount(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Escape closes the Explore panel with the focus back in the page", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": held() } });
  await page.locator(`[data-explore="${FIRST}"]`).click();
  const side = page.locator("#pj-side");
  await expect(side).toBeVisible();
  await page.locator(".pj h1").evaluate(h => { h.tabIndex = -1; h.focus(); });
  expect(await page.evaluate(() => !document.activeElement.closest("#pj-side"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(side).toBeHidden();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Build with the guide part: Take it with you first, one button and no brief buttons; the prompt card names its tool and the plugin; the file carries the part for an AI assistant", async ({ visitor }) => {
  const t = JSON.parse(held()); t.company = "Harvey"; t.answers = { tech: "ai_tools", tools: {}, places: [] };
  const page = await open(visitor, `#/map/projects/${FIRST}/build`, { storage: { resume: RESUME, "open.tree": JSON.stringify(t) } });
  await expect(page.locator(".pj-one section").first()).toHaveAttribute("id", "pj-take");
  await expect(page.locator("#pj-take button")).toHaveText([K.download]);
  await expect(page.locator("#pj-take")).toContainText(K.takeAssist);
  await expect(page.locator("#pj-brief-copy, #pj-brief-dl")).toHaveCount(0);
  const names = t.cards[0].build_with[0].tools.map(x => x.name);
  await expect(page.locator("#pj-tool")).toHaveText(`Tool: ${names.join(", ")}`);
  await expect(page.locator("#pj-plugin")).toHaveText(Copy.fill(K.plugin, { tool: names.join(K.toolOr) }));
  await expect(page.locator("#pj-done")).toHaveText(Copy.fill(K.done, { n: 0, m: 3 }));
  await page.click("[data-copy='pj-prompt']");
  await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(1);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  const guide = fs.readFileSync(await dl.path(), "utf8");
  expect(guide).toContain('id="for-your-assistant"');
  expect(guide).toContain(PG.ASSIST.marker);
  expect(guide).toContain("Company: Harvey");
  expect(guide).toContain(`ask me whether I want to build in this chat or in ${names.join(" or ")} itself`);
  expect(guide).not.toContain(TEXT.slice(0, 60));
  expect(guide).not.toContain(EMAIL);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Build with the guide part off: the brief and its two buttons, as before; the file has no assistant part", async ({ visitor }) => {
  const page = await open(visitor, `#/map/projects/${FIRST}/build`, { storage: { resume: RESUME, "open.tree": held() }, flags: OFF });
  await expect(page.locator("#pj-brief-copy, #pj-brief-dl")).toHaveCount(2);
  await expect(page.locator("#pj-take, #pj-plugin")).toHaveCount(0);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  expect(fs.readFileSync(await dl.path(), "utf8")).not.toContain("for-your-assistant");
});

test("Share with the prompts: each place changes the tips and the Open link; the two prompts copy, the post prompt asks the project's question first; no draft post, question or checklist", async ({ visitor }) => {
  const page = await open(visitor, `#/map/projects/${FIRST}/share`, { storage: { resume: RESUME, "open.tree": held() } });
  await expect(page.locator("#pj-place-h")).toHaveText(S.heading);
  await expect(page.locator('[data-place][aria-pressed="true"]')).toHaveText([S.places.linkedin]);
  await expect(page.locator("#pj-post, #pj-reflect, .pj-ready")).toHaveCount(0);
  await expect(page.locator("#pj-share-post")).toContainText(REFLECT);
  for (const pl of PG.SHARE_PLACES) {
    await page.click(`[data-place="${pl.id}"]`);
    await expect(page.locator(`[data-place="${pl.id}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-place][aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator("#pj-tips-h")).toHaveText(S.tipsFor[pl.id]);
    await expect(page.locator("#pj-tips li")).toHaveText(pl.tips);
    if (pl.url) await expect(page.locator("#pj-open-place")).toHaveText(S.openPlace[pl.id]); else await expect(page.locator("#pj-open-place")).toHaveCount(0);
  }
  await page.click('[data-place="x"]');
  await page.click("#pj-copy-pf");
  await page.click("#pj-copy-post");
  const [pf, post] = await page.evaluate(() => window.__copied);
  expect(pf).toContain("how my portfolio is set up");
  expect(post).toContain("for X");
  expect(post.indexOf(REFLECT)).toBeGreaterThan(0);
  expect(post.indexOf(REFLECT)).toBeLessThan(post.indexOf("Then help me draft"));
  await expect(page.locator(".pj-help")).toContainText("Having trouble or want to dive deeper?");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Share with the prompts off: the draft post, the question and the checklist, as before", async ({ visitor }) => {
  const page = await open(visitor, `#/map/projects/${FIRST}/share`, { storage: { resume: RESUME, "open.tree": held() }, flags: OFF });
  await expect(page.locator("#pj-post")).toHaveCount(1);
  await expect(page.locator("#pj-reflect")).toHaveCount(1);
  await expect(page.locator(".pj-ready input")).not.toHaveCount(0);
  await expect(page.locator("[data-place]")).toHaveCount(0);
});

test("Adjust this project (on as shipped): a sentence is needed; the request is a write's body with mode adjust; that card alone changes and the set before is kept", async ({ visitor }) => {
  const NEW = project(9, "A battle card built in PowerPoint", "design_decks", "beginner");
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": held() }, answer: () => ({ status: 200, body: { ok: true, project: { ...NEW, id: "p2" }, index: 1, model: "claude-opus-5-5", dropped: [] } }) });
  const before = JSON.parse(held()).cards;
  await page.locator(`[data-explore="${before[1].id}"]`).click();
  await expect(page.locator("#pj-adj")).toHaveAttribute("placeholder", P.adjust.hint);
  await expect(page.locator("#pj-adjust")).toContainText(P.adjust.lead);
  await page.click("#pj-adj-go");
  await expect(page.locator("#pj-adj-out")).toHaveText(P.adjust.need);
  expect(page.asked.length).toBe(0);
  await page.fill("#pj-adj", "I don't have Canva. Use PowerPoint instead.");
  await page.click("#pj-adj-go");
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText([before[0].title, NEW.title, before[2].title]);
  const b = page.asked[0];
  expect(b.mode).toBe("adjust");
  expect(b.adjust.index).toBe(1);
  expect(b.adjust.ask).toBe("I don't have Canva. Use PowerPoint instead.");
  expect(b.adjust.cards.map(c => c.title)).toEqual(before.map(c => c.title));
  expect(b.text.length).toBeGreaterThan(100);
  await expect(page.locator("#pj-side .sidebar-title")).toHaveText(NEW.title);
  await expect(page.locator("#pj-sets summary")).toHaveText(P.previousOne);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("Adjust this project: a failure keeps the old card and says why", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { resume: RESUME, "open.tree": held() }, answer: () => ({ status: 429, body: { error: "limited", scope: "day" } }) });
  const before = JSON.parse(held()).cards;
  await page.locator(`[data-explore="${before[0].id}"]`).click();
  await page.fill("#pj-adj", "Shorter, please.");
  await page.click("#pj-adj-go");
  await expect(page.locator("#pj-adj-out")).toHaveText(P.limitedDay);
  await expect(page.locator("#pj-adj-go")).toHaveText(P.adjust.button);
  await expect(page.locator("#pj-row .pj-card h2")).toHaveText(before.map(c => c.title));
});
