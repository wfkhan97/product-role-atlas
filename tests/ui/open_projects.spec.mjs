// The portfolio flow as it ships (2026-11-27, SKILL_TREE_ENABLED off): #/map is the open flow for everyone, the six
// questions at #/map/find/<step>, then three projects at #/map/projects (a row that snaps on a phone, three columns on
// a desktop), the one picked at #/map/projects/<id> with its steps, prompt and the project guide to download. The
// flags are set in the page by an init script, whatever web/config.js holds; /api/open is stubbed with projects as the
// function returns them, so no model is called. OPEN_SHOTS=1 saves the screens under
// data/experiments/scratch/open-projects/shots/ (gitignored).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, FRONT_ON } from "./fixtures.mjs";

// the six-step flow, which the front door replaces: run with the front door off only
test.skip(() => FRONT_ON, "the front door's three questions replace the six-step flow; its projects are home's (front_door.spec.mjs, front_home.spec.mjs)");

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), MC = Copy.map, O = MC.open, P = O.projects, K = O.picked, F = MC.flow;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SHOTS = path.join(ROOT, "data", "experiments", "scratch", "open-projects", "shots");
const KIT = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "build_kit.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const ON = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: false, BOOKING_TALLY: "wA1b2C", SESSION_URL: null };
const hashOf = page => page.evaluate(() => location.hash);
const flags = extra => [x => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) Object.assign(c, x); } }); }, extra];
const shot = async (page, name) => { if (process.env.OPEN_SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}-${test.info().project.name}.png`), fullPage: true }); } };
const tools = kind => KIT.kinds.find(k => k.id === kind).examples.slice(0, 2).map(e => ({ name: e.name, url: e.url, free: e.free, own: false }));
const project = (i, title, kind, place, level) => ({
  id: `p${i}`, level, title, ship: "A public page that compares how three freight apps pitch their product.",
  atlas_skills: ["positioning_messaging", "gtm"], steps: ["Pick three apps your old customers used.", "Copy each home page headline and pitch.", "Ask the assistant to compare them in a table.", "Publish the page and share the link."],
  prompt: "Help me write a positioning teardown of three freight software products. Compare their headlines and the proof each offers.",
  build_with: { kind, examples: tools(kind).map(t => t.name), tools: [...tools(kind), { name: "PowerPoint", url: null, free: null, own: true }] }, live_on: { place },
  share: { place: "linkedin", how: "Post the page with one screenshot and what surprised you.", post: "I compared how three freight apps pitch themselves. Here is my teardown." },
  why_role: { text: "Product marketers own positioning.", posting_quote: null }, why_person: { text: "You sold logistics software, so you know these buyers.", resume_quote: null },
});
const SET1 = [project(1, "A positioning teardown of three freight apps", "design_decks", "linkedin", "beginner"), project(2, "A launch brief for a partner program", "research", "notion_page", "beginner"), project(3, "A pricing page test plan for a tracker", "dashboards", "substack", "intermediate")];
const SET2 = [project(4, "A churn interview guide for freight teams", "research", "linkedin", "beginner"), project(5, "A competitor price sheet for three carriers", "design_decks", "linkedin", "beginner"), project(6, "A webinar funnel dashboard for a launch", "dashboards", "linkedin", "intermediate")];
const ok = projects => ({ status: 200, body: { ok: true, projects, model: "claude-opus-5-5", dropped: [] } });

// `answer(body, n)`: the stub's reply to the nth ask ({ status, body, hold }); `session`: a made-up session and the
// Supabase project stubbed (a person signed in, with a map file)
async function visitorAt(visitor, hash, { config = ON, storage = {}, answer = () => ok(SET1), session = null } = {}) {
  const base = { "door.email": "", "door.where": "", "door.seen": "1", resume: RESUME };
  if (session) Object.assign(base, { "maps.session": JSON.stringify(session), "door.email": session.email });
  const page = await visitor.open({ storage: { ...base, ...storage }, intake: false });
  page.asked = []; page.api = []; page.posts = [];
  const ctx = page.context();
  await ctx.addInitScript(...flags(config));
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname; page.api.push(p);
    if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const body = r.request().postDataJSON(); page.asked.push(body);
    const a = answer(body, page.asked.length);
    if (a.hold) await a.hold;
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const req = r.request(), url = new URL(req.url());
    if (/\/rest\/v1\//.test(url.pathname)) { if (req.method() === "POST") page.posts.push(url.pathname.split("/").pop()); return r.fulfill({ status: req.method() === "POST" ? 201 : 200, contentType: "application/json", body: req.method() === "POST" ? "" : "[]" }); }
    if (/\/storage\/v1\/object\//.test(url.pathname)) { page.api.push("storage"); return r.fulfill({ status: 404, contentType: "application/json", body: "{}" }); }
    return r.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.goto("/" + hash);
  await page.locator("#main .page h1").first().waitFor({ state: "visible" });
  return page;
}
const step = page => hashOf(page).then(h => (/^#\/map\/find\/(\w+)/.exec(h) || [])[1] || null);
const next = page => page.click("#sp-go");
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").waitFor(); };
// from the roles step (a role picked) to the projects page
async function walk(page, { tools: kinds = [], own = "", tryNew = null, places = [], ownPlaces = "", host = null, note = "" } = {}) {
  await at(page, "roles"); await next(page);
  await at(page, "resume"); await next(page);
  await at(page, "tech"); await page.click(`[data-tech="no_code"]`);
  await at(page, "tools");
  if (own) await page.fill("#sp-own-tools", own);
  for (const k of kinds) await page.click(`[data-kind="${k}"]`);
  if (tryNew !== null) await page.click(`[data-try="${tryNew}"]`);
  await next(page);
  await at(page, "share");
  for (const k of places) await page.click(`[data-place="${k}"]`);
  if (ownPlaces) await page.fill("#sp-own-places", ownPlaces);
  if (host) { await page.click(`[data-pf="true"]`); await page.click(`[data-host="${host}"]`); if (note) await page.fill("#sp-pf-note", note); }
  await next(page);
  await at(page, "email");
  await page.fill("#sp-email", EMAIL);
  await page.click("#sp-go");
  await expect.poll(() => hashOf(page)).toBe("#/map/projects");
}
const cards = page => page.locator("#pj-row .pj-card");

test("the roles step: the main role by its field and a chip, more of its field by chip; no search box; other fields left out with a line and Start over", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map");
  await at(page, "roles");
  await expect(page.locator(".sp-ask")).toHaveText(O.roles.title);
  await expect(page.locator("#sp-q"), "roles are picked by clicking, never by a search").toHaveCount(0);
  await expect(page.locator("#sp-jobs"), "no sample jobs before a role").toHaveCount(0);
  // two roles of one label are told apart by their field: each field lists its own
  await page.click(".sp-fields [data-browse='product']");
  await expect(page.locator("#sp-browse [data-toggle='product.pmm']")).toBeVisible();
  await page.click(".sp-fields [data-browse='marketing']");
  await expect(page.locator("#sp-browse [data-toggle='product.pmm']")).toHaveCount(0);
  await page.click("#sp-browse [data-toggle='pmm']");
  await expect(page.locator(".sp-picked .sp-role")).toHaveText([/Product Marketing Manager \(Marketing\)/]);
  await expect(page.locator("[data-drop='pmm']")).toBeFocused();
  // the field is set: one visible line says so; only its roles show
  await expect(page.locator("#sp-one")).toContainText(Copy.fill(O.roles.oneField, { field: "Marketing" }));
  await expect(page.locator("#sp-browse [data-toggle='product.pm']")).toHaveCount(0);
  await page.click("#sp-browse [data-toggle='brand_manager']");
  await expect(page.locator("#sp-browse [data-toggle='brand_manager']")).toBeFocused();
  await expect(page.locator(".sp-picked .sp-role")).toHaveCount(2);
  // a chip of the field adds a third
  const chip = page.locator("#sp-browse [data-toggle][aria-pressed='false']").first();
  const third = await chip.getAttribute("data-toggle");
  await chip.click();
  await expect(page.locator(`[data-drop="${third}"]`)).toBeVisible();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("open.flow")))).roles).toEqual(["pmm", "brand_manager", third]);
  await shot(page, "roles");
  // Start over clears the picks and every field comes back
  await page.click("#sp-over");
  await expect(page.locator(".sp-picked .sp-role")).toHaveCount(0);
  await expect(page.locator("#sp-one")).toHaveCount(0);
  await expect(page.locator(".sp-fields [data-browse='software']")).toBeVisible();   // the tech set's fields too
  await expect(page.locator(".sp-fields [data-browse]").first(), "the focus goes to the first field").toBeFocused();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("open.flow")))).roles).toEqual([]);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the tools and share steps write their answers into the /api/open request; the old accounts address lands on share", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm");
  await at(page, "roles"); await next(page); await at(page, "resume"); await next(page);
  await at(page, "tech"); await page.click(`[data-tech="no_code"]`);
  await at(page, "tools");
  await expect(page.locator(".sp-ask")).toHaveText(F.tools.title);
  await expect(page.locator("#sp-own-tools")).toHaveAttribute("placeholder", F.tools.ownHint);
  await expect(page.locator("#sp-kinds-h")).toHaveText(Copy.fill(F.tools.kinds, { field: "Marketing" }));
  const kinds = await page.locator("[data-kind]").evaluateAll(bs => bs.map(b => b.dataset.kind));
  const Quests = require("../../web/quests.js");
  expect(kinds).toEqual(Quests.fieldKinds(KIT, "marketing", "no_code"));
  await expect(page.locator("[data-kind] [data-v]")).toHaveCount(0);   // no Use it / Want to learn pair
  await page.fill("#sp-own-tools", "PowerPoint, Google Sheets with Gemini");
  await page.click(`[data-kind="design_decks"]`);
  await expect(page.locator(`[data-kind="design_decks"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(`[data-kind="design_decks"]`)).toBeFocused();
  await page.click(`[data-try="false"]`);
  await expect(page.locator(`[data-try="false"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#main")).toContainText(F.tools.tryNewLine);
  await shot(page, "tools");
  await next(page);
  await at(page, "share");
  await expect(page.locator(".sp-ask")).toHaveText(F.share.title);
  await expect(page.locator(`[data-place="linkedin"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(`[data-place="kaggle"]`)).toHaveCount(0);
  await page.click(`[data-place="canva_link"]`);
  await page.fill("#sp-own-places", "Instagram");
  await expect(page.locator("[data-host]")).toHaveCount(0);
  await page.click(`[data-pf="true"]`);
  await expect(page.locator("[data-host]")).toHaveCount(KIT.portfolio_hosts.length);
  await page.click(`[data-host="squarespace"]`);
  await page.fill("#sp-pf-note", "jordanlee.com");
  await shot(page, "share");
  // a reload keeps every answer, and the old step's address lands here
  await page.evaluate(() => { location.hash = "#/map/find/accounts"; });
  await at(page, "share");
  await page.reload(); await at(page, "share");
  await expect(page.locator(`[data-host="squarespace"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#sp-pf-note")).toHaveValue("jordanlee.com");
  await next(page); await at(page, "email");
  await page.fill("#sp-email", EMAIL); await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(1);
  expect(page.asked[0].answers).toEqual({ tech: "no_code", tools: { design_decks: "use" }, own_tools: "PowerPoint, Google Sheets with Gemini", try_new: false, places: ["linkedin", "canva_link"], own_places: "Instagram", portfolio: { host: "squarespace", note: "jordanlee.com" } });
  expect(page.asked[0]).toMatchObject({ email: EMAIL, roles: ["pmm"] });
  expect(page.asked[0].feedback).toBeUndefined();
});

test("the three cards: a waiting state while the function writes, then level, title, what you ship, build with, show it on and Pick; the pick and its ticks stay through a reload", async ({ visitor }) => {
  let release; const hold = new Promise(r => { release = r; });
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm", { answer: () => ({ ...ok(SET1), hold }) });
  await walk(page, { own: "PowerPoint", tools: ["design_decks"] });
  await expect(page.locator("#open-writing")).toContainText(P.writing);
  await expect(page.locator("#open-writing")).toContainText(P.keepOpen);
  await expect(page.locator("#main")).not.toContainText(/\b(seconds?|minutes?)\b/i);
  await shot(page, "waiting");
  release();
  await expect(cards(page)).toHaveCount(3);
  const first = cards(page).first();
  await expect(first.locator(".pj-level")).toHaveText(P.levels.beginner);
  await expect(cards(page).nth(2).locator(".pj-level")).toHaveText(P.levels.intermediate);
  await expect(first.locator("h2")).toHaveText(SET1[0].title);
  await expect(first).toContainText(P.youShip);
  await expect(first).toContainText("Decks and visuals");
  await expect(first).toContainText(`Canva (${KIT.kinds.find(k => k.id === "design_decks").examples[0].free})`);
  await expect(first).toContainText(`PowerPoint (${P.yours})`);
  await expect(first).toContainText(P.showOn);
  await expect(cards(page).nth(1)).toContainText("A public Notion page");
  await expect(page.locator("[data-pick]")).toHaveCount(3);
  await expect(page.locator("#open-book")).toHaveCount(0);
  await expect(page.locator("#pj-session")).toHaveCount(0);   // SESSION_URL null: no line
  await expect(page.locator(".mapnav, #map-body")).toHaveCount(0);
  expect(page.api.filter(p => p === "/api/tree" || p === "/api/quests")).toEqual([]);
  await shot(page, "cards");
  // pick the second: its page
  await cards(page).nth(1).locator("[data-pick]").click();
  await expect.poll(() => hashOf(page)).toMatch(/^#\/map\/projects\/side-a-launch-brief/);
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[1].title);
  await expect(page.locator(".pj-one")).toContainText(K.whyRole);
  await expect(page.locator(".pj-one")).toContainText(SET1[1].why_person.text);
  await expect(page.locator(".pj-steps li")).toHaveCount(4);
  await expect(page.locator("#pj-prompt")).toHaveText(SET1[1].prompt);
  await expect(page.locator("#pj-post")).toHaveText(SET1[1].share.post);
  await expect(page.locator(".pj-tools a").first()).toHaveAttribute("href", /^https:\/\//);
  await page.locator(".pj-steps input[data-step='1']").check();
  await shot(page, "picked");
  await page.reload();
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[1].title);
  await expect(page.locator(".pj-steps input[data-step='1']")).toBeChecked();
  // #/map and the skill tree's old addresses come back to the pick or the projects, never a tree
  await page.evaluate(() => { location.hash = "#/map"; });
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[1].title);
  for (const h of ["#/map/tree", "#/map/quests", "#/map/start", "#/map?build=1"]) {
    await page.evaluate(x => { location.hash = x; }, h);
    await expect.poll(() => hashOf(page)).toBe("#/map/projects");
    await expect(cards(page)).toHaveCount(3);
  }
  await page.click(`[data-pick="${(await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).cards[0].id))}"]`);
  await page.locator("#pj-back").click();
  await expect.poll(() => hashOf(page)).toBe("#/map/projects");
  expect(page.asked.length, "nothing asked again").toBe(1);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("None of these: what should be different and the titles shown go to the function; three new ones replace the three; a 429 says today's limit", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm", { answer: (b, n) => n === 1 ? ok(SET1) : n === 2 ? ok(SET2) : { status: 429, body: { error: "rate_limited", scope: "email" } } });
  await walk(page);
  await expect(cards(page)).toHaveCount(3);
  await page.click("#pj-none-open");
  await expect(page.locator("#pj-fb")).toBeFocused();
  await expect(page.locator("label[for='pj-fb']")).toHaveText(P.noneTitle);
  await page.fill("#pj-fb", "Less writing, more numbers.");
  await shot(page, "none");
  await page.click("#pj-rewrite");
  await expect(cards(page).locator("h2")).toHaveText(SET2.map(p => p.title));
  expect(page.asked[1].feedback).toBe("Less writing, more numbers.");
  expect(page.asked[1].avoid).toEqual(SET1.map(p => p.title));
  expect(page.asked[1].answers).toEqual(page.asked[0].answers);
  // again: every title shown so far, six at most; the cap answers
  await page.click("#pj-none-open");
  await page.fill("#pj-fb", "Shorter.");
  await page.click("#pj-rewrite");
  await expect(page.locator("#open-why")).toHaveText(P.limited);
  expect(page.asked[2].avoid).toEqual([...SET1, ...SET2].map(p => p.title));
  await expect(cards(page).locator("h2")).toHaveText(SET2.map(p => p.title), { timeout: 2000 });
});

test("the download: one file named for the project, with its title and the portfolio part for the host the person named", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm");
  await walk(page, { host: "squarespace", note: "jordanlee.com" });
  await cards(page).first().locator("[data-pick]").click();
  await expect(page.locator("#pj-download")).toHaveText(K.download);
  // the guide and the brief sit on top of the page, before the steps (owner, 2026-11-27)
  expect(await page.evaluate(() => !!(document.querySelector("#pj-download").compareDocumentPosition(document.querySelector(".pj-steps")) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await shot(page, "picked-top");
  // the brief for an AI assistant: a Markdown file of the same name, coaching rules first, then the project
  const [md] = await Promise.all([page.waitForEvent("download"), page.click("#pj-brief-dl")]);
  expect(md.suggestedFilename()).toBe("project-guide-a-positioning-teardown-of-three-freight-apps.md");
  const brief = fs.readFileSync(await md.path(), "utf8");
  expect(brief).toMatch(/^# Project brief: /);
  expect(brief.indexOf("## How to coach me")).toBeLessThan(brief.indexOf("## The project"));
  expect(brief).toContain(SET1[0].prompt);
  expect(brief).toContain("Open your portfolio in the Squarespace editor.");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  expect(dl.suggestedFilename()).toBe("project-guide-a-positioning-teardown-of-three-freight-apps.html");
  const text = fs.readFileSync(await dl.path(), "utf8");
  expect(text).toMatch(/^<!doctype html>/);
  expect(text).toContain(`<h1>${SET1[0].title}</h1>`);
  expect(text).toContain("Add it to your portfolio");
  expect(text).toContain("Open your portfolio in the Squarespace editor.");
  expect(text).toContain("Your site: jordanlee.com");
  expect(text).toContain(SET1[0].prompt);
  expect(text).not.toMatch(/\ssrc=|<link\b|@import/);
  // the file as a person opens it: it reads on this screen, with nothing fetched
  const file = await page.context().newPage();
  const reqs = []; file.on("request", r => { if (!r.url().startsWith("data:")) reqs.push(r.url()); });
  await file.setContent(text);
  await expect(file.locator("h1")).toHaveText(SET1[0].title);
  expect(await file.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  await file.locator("input[data-tick='s0']").check();
  expect(reqs).toEqual([]);
  if (process.env.OPEN_SHOTS) await file.screenshot({ path: path.join(SHOTS, `guide-${test.info().project.name}.png`), fullPage: true });
});

test("the picked project in three parts (PROJECT_PARTS_ENABLED): Overview, Build and Share each at its own address; ticks count on Build and unlock the finish on Share", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm", { config: { ...ON, PROJECT_PARTS_ENABLED: true } });
  await walk(page, { own: "PowerPoint", tools: ["design_decks"], host: "squarespace", note: "jordanlee.com" });
  await cards(page).first().locator("[data-pick]").click();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).cards[0].id);
  const base = "#/map/projects/" + id;
  // Overview: what you make, practise and need, why; no steps, no prompt, no download
  await expect.poll(() => hashOf(page)).toBe(base);
  const one = page.locator(".pj-one");
  await expect(one).toHaveAttribute("data-part", "overview");
  await expect(page.locator(".pj-parts a")).toHaveText([/Start/, /Build/, /Share/]);
  await expect(page.locator(".pj-parts a[aria-current='page']")).toContainText(K.parts.overview);
  for (const h of [K.make, K.practise, K.need, K.whyRole, K.whyYou]) await expect(one.locator("h2", { hasText: h })).toBeVisible();
  await expect(one).toContainText(SET1[0].ship);
  await expect(one).toContainText("Positioning");
  await expect(one).toContainText(`PowerPoint (${P.yours})`);
  await expect(page.locator(".pj-tools a").first()).toHaveAttribute("href", /^https:\/\//);
  await expect(page.locator(".pj-steps, #pj-prompt, #pj-download, #pj-post")).toHaveCount(0);
  await expect(page.locator("#pj-start")).toHaveText(K.start);
  await expect(page.locator("#main")).not.toContainText(/\b(seconds?|minutes?|mission)\b/i);
  await shot(page, "part-overview");
  // Build: the brief, the guide, the steps and the prompt; a tick moves the count and stays through a reload
  await page.click("#pj-start");
  await expect.poll(() => hashOf(page)).toBe(base + "/build");
  await expect(one).toHaveAttribute("data-part", "build");
  await expect(page.locator(".pj-one h1")).toBeFocused();
  await expect(page.locator(".pj-brief")).toContainText(SET1[0].ship);
  await expect(page.locator(".pj-steps li")).toHaveCount(4);
  await expect(page.locator("#pj-prompt")).toHaveText(SET1[0].prompt);
  await expect(page.locator("#pj-done")).toHaveText(Copy.fill(K.done, { n: 0, m: 4 }));
  expect(await page.evaluate(() => !!(document.querySelector("#pj-download").compareDocumentPosition(document.querySelector(".pj-steps")) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await page.locator(".pj-steps input[data-step='0']").check();
  await expect(page.locator("#pj-done")).toHaveText(Copy.fill(K.done, { n: 1, m: 4 }));
  await expect(page.locator("#pj-count")).toHaveText("1/4");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  expect(dl.suggestedFilename()).toBe("project-guide-a-positioning-teardown-of-three-freight-apps.html");
  await page.reload();
  await expect(one).toHaveAttribute("data-part", "build");
  await expect(page.locator(".pj-steps input[data-step='0']")).toBeChecked();
  await shot(page, "part-build");
  // Share: where it lives, the portfolio template for the host named, the post, the checks; no finish yet
  await page.click("#pj-to-share");
  await expect.poll(() => hashOf(page)).toBe(base + "/share");
  await expect(one).toHaveAttribute("data-part", "share");
  await expect(page.locator("#pj-post")).toHaveText(SET1[0].share.post);
  await expect(page.locator("#pj-portfolio")).toContainText("Open your portfolio in the Squarespace editor.");
  await expect(page.locator("#pj-portfolio")).toContainText("Your site: jordanlee.com");
  await expect(page.locator(".pj-ready li")).toHaveCount(5);
  await expect(page.locator("#pj-finish")).toHaveCount(0);
  await expect(page.locator("#pj-notyet")).toContainText(Copy.fill(K.done, { n: 1, m: 4 }));
  await page.locator(".pj-ready input[data-ready='2']").check();
  await shot(page, "part-share");
  // every step ticked: the finish names the skills and the other two projects
  await page.goBack();
  await expect(one).toHaveAttribute("data-part", "build");
  for (const i of [1, 2, 3]) await page.locator(`.pj-steps input[data-step='${i}']`).check();
  await page.click("#pj-to-share");
  await expect(page.locator("#pj-finish h2")).toHaveText(K.finished);
  await expect(page.locator("#pj-finish")).toContainText("Positioning");
  await expect(page.locator("#pj-finish .pj-others a")).toHaveText([SET1[1].title, SET1[2].title]);
  await expect(page.locator(".pj-ready input[data-ready='2']")).toBeChecked();
  await shot(page, "part-finish");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  // an address with a part no one wrote lands on the Overview; #/map comes back to the pick
  await page.evaluate(x => { location.hash = x + "/nowhere"; }, base);
  await expect.poll(() => hashOf(page)).toBe(base);
  await page.locator("#pj-finish, .pj-parts").first().waitFor();
  await page.locator(".pj-parts a[data-part='overview']").click();
  await expect(page.locator("#pj-start")).toHaveText(K.resume);
  expect(page.asked.length, "nothing asked again").toBe(1);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the lighter card and Who asks for this (their flags on): the card keeps level in words, title, what you ship, the tools and Pick; the Start part names the role, its sectors and open postings", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm", { config: { ...ON, PROJECT_PARTS_ENABLED: true, PROJECT_CARD_LIGHT_ENABLED: true, PROJECT_ASKS_ENABLED: true } });
  await walk(page, { own: "PowerPoint", tools: ["design_decks"] });
  await expect(cards(page)).toHaveCount(3);
  const first = cards(page).first();
  await expect(first.locator(".pj-level")).toHaveText(P.levelsPlain.beginner);
  await expect(cards(page).nth(2).locator(".pj-level")).toHaveText(P.levelsPlain.intermediate);
  await expect(first.locator("h2")).toHaveText(SET1[0].title);
  await expect(first).toContainText(SET1[0].ship);
  await expect(first.locator(".pj-with")).toHaveText(Copy.fill(P.withTools, { tools: "Canva, Gamma, PowerPoint" }));
  await expect(first.locator(".pj-skills, .pj-recipe")).toHaveCount(0);
  await expect(page.locator("[data-pick]")).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  await shot(page, "cards-light");
  await first.locator("[data-pick]").click();
  const asks = page.locator("#pj-asks");
  await expect(asks.locator("h2")).toHaveText(K.asks);
  // the numbers are the role file's own: the same function over the same file
  const Quests = require("../../web/quests.js");
  const G = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "graph_mba.json"), "utf8"));
  const jobs = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "graph_mba", "pmm.json"), "utf8")).jobs.map(j => ({ ...j, skills: j.skills.map(i => typeof i === "number" ? G.skill_ids[i] : i) }));
  const A = Quests.whoAsks(jobs, SET1[0].atlas_skills);
  // the line under the heading names the role in lower case (owner, 2026-12-08); the count line left the card
  await expect(asks.locator("h2 + p")).toHaveText("This project helps you build skills that will make you more competitive for product marketing manager roles.");
  await expect(asks).not.toContainText(`${A.n.toLocaleString()} of ${A.total.toLocaleString()}`);
  await expect(asks.locator(".chip")).toHaveText(A.sectors.map(s => s.name));
  await expect(asks.locator("li a")).toHaveCount(A.live.length);
  await expect(asks.locator("li a").first()).toHaveAttribute("href", A.live[0].url);
  await expect(asks.locator("li a").first()).toHaveAttribute("target", "_blank");
  await expect(asks.locator("li a").first()).toContainText(A.live[0].company);
  await expect(asks).toContainText(Copy.fill(K.asksMethod, { role: "Product Marketing Manager" }));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  await shot(page, "part-start-asks");
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the writer's parts (PROJECT_CHECKS_ENABLED): done-when on Start, the scenario, the reader, a check under each step and the own-words step on Build, the question on Share; an older project draws without them", async ({ visitor }) => {
  const PARTS = { artifact: "finding", brief: { scenario: "A seller keeps losing deals to one rival and needs counters.", reader: "An account executive at a mid-market software firm." },
    done_when: ["A public page titled as a teardown of three apps.", "A table with one row per app."],
    checks: ["Three app names sit at the top of your notes.", "Each headline is pasted beside its app.", "The table has three rows, one per app.", "The link opens in a private window."],
    own_step: 0, reflect: "Which app's pitch did you find weakest, and what made you sure?" };
  const set = [{ ...SET1[0], ...PARTS }, SET1[1], SET1[2]];
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm", { config: { ...ON, PROJECT_PARTS_ENABLED: true, PROJECT_CHECKS_ENABLED: true }, answer: () => ok(set) });
  await walk(page);
  await cards(page).first().locator("[data-pick]").click();
  await expect(page.locator("#pj-donewhen li")).toHaveText(PARTS.done_when);
  await page.click("#pj-start");
  await expect(page.locator("#pj-scenario")).toHaveText(PARTS.brief.scenario);
  await expect(page.locator("#pj-reader")).toHaveText(Copy.fill(K.briefFor, { reader: PARTS.brief.reader }));
  await expect(page.locator(".pj-steps .pj-check")).toHaveText(PARTS.checks.map(c => `${K.check} ${c}`));
  await expect(page.locator(".pj-steps .pj-own")).toHaveCount(1);
  await expect(page.locator(".pj-steps li").first().locator(".pj-own")).toHaveText(K.ownTag);
  await page.locator(".pj-steps input[data-step='0']").check();
  await expect(page.locator("#pj-count")).toHaveText("1/4");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  await shot(page, "part-build-checks");
  // the guide carries them too
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pj-download")]);
  const text = fs.readFileSync(await dl.path(), "utf8");
  for (const t of [PARTS.checks[2], PARTS.done_when[0], PARTS.reflect.replace(/'/g, "&#39;")]) expect(text).toContain(t);
  await page.click("#pj-to-share");
  await expect(page.locator("#pj-reflect")).toHaveText(PARTS.reflect);
  await shot(page, "part-share-reflect");
  // the second project was written without the parts: it draws as before
  await page.evaluate(() => { location.hash = "#/map/projects"; });
  await cards(page).nth(1).locator("[data-pick]").click();
  await expect(page.locator(".pj-one h1")).toHaveText(SET1[1].title);
  await expect(page.locator("#pj-donewhen")).toHaveCount(0);
  await page.click("#pj-start");
  await expect(page.locator(".pj-steps li")).toHaveCount(4);
  await expect(page.locator(".pj-check, .pj-own, #pj-scenario")).toHaveCount(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the example shelf (PROJECT_EXAMPLES_ENABLED): three examples under the first question, the field's once a role is picked, each opening to its steps and checks; off, no shelf", async ({ visitor }) => {
  const EX = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "project_examples.json"), "utf8")), E = O.examples;
  const page = await visitorAt(visitor, "#/map", { config: { ...ON, PROJECT_EXAMPLES_ENABLED: true } });
  await at(page, "roles");
  const shelf = page.locator("#pj-shelf");
  await expect(shelf.locator("h2")).toHaveText(E.heading);
  await expect(shelf).toContainText(E.lead);
  await expect(shelf.locator(".pj-ex")).toHaveCount(3);
  // a role picked: its field's three
  await page.click(".sp-fields [data-browse='marketing']");
  await page.click("#sp-browse [data-toggle='pmm']");
  await expect(shelf.locator("h2")).toHaveText(Copy.fill(E.headingField, { field: "Marketing" }));
  await expect(shelf.locator(".pj-ex summary b")).toHaveText(EX.fields.marketing.map(x => x.title));
  const first = shelf.locator(".pj-ex").first(), x = EX.fields.marketing[0];
  await expect(first.locator("ol")).toBeHidden();
  await first.locator("summary").click();
  await expect(first.locator("ol li")).toHaveCount(x.steps.length);
  await expect(first.locator("ol .pj-check").first()).toContainText(x.checks[0]);
  await expect(first.locator("ul li")).toHaveText(x.done_when);
  await expect(shelf).not.toContainText(/\b(seconds?|minutes?|hours?|mission)\b/i);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  await shot(page, "shelf");
  await next(page); await at(page, "resume");
  await expect(page.locator("#pj-shelf")).toHaveCount(0);
  expect(unexpected(page.consoleErrors)).toEqual([]);
  const off = await visitorAt(visitor, "#/map");
  await at(off, "roles");
  await expect(off.locator("#pj-shelf")).toHaveCount(0);
});

test("a 429 says which limit ran out: the network's and everyone's each have their own line", async ({ visitor }) => {
  for (const [scope, line] of [["ip", P.limitedIp], ["day", P.limitedDay]]) {
    const page = await visitorAt(visitor, "#/map?build=1&role=pmm", { answer: (b, n) => n === 1 ? ok(SET1) : { status: 429, body: { error: "rate_limited", scope } } });
    await walk(page);
    await expect(cards(page)).toHaveCount(3);
    await page.click("#pj-none-open"); await page.fill("#pj-fb", "Shorter."); await page.click("#pj-rewrite");
    await expect(page.locator("#open-why")).toHaveText(line);
    await expect(cards(page).locator("h2")).toHaveText(SET1.map(p => p.title));   // the three stay
    await page.close();
  }
});

test("the function failing: the two no-model projects in the same frame, without Pick, and Try again asks once more; the session line only with an address", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm", { config: { ...ON, SESSION_URL: "https://cal.example.com/wally/30min" }, answer: (b, n) => n === 1 ? { status: 502, body: { error: "upstream" } } : ok(SET1) });
  await walk(page);
  await expect(page.locator("#open-preview .pj-card")).toHaveCount(2);
  await expect(page.locator("#open-preview [data-pick]")).toHaveCount(0);
  await expect(page.locator("#open-why")).toContainText(P.failed);
  const s = page.locator("#pj-session");
  await expect(s).toHaveText(P.sessionFree);
  await expect(page.locator(".pj-help")).toHaveText("Having trouble or want to dive deeper? Book a 30-minute follow up or 90-minute working session with Wally.");
  await expect(page.locator("#pj-session-paid")).toHaveAttribute("href", /^https:\/\/tally\.so\/r\//);
  await expect(s).toHaveAttribute("href", "https://cal.example.com/wally/30min");
  await expect(s).toHaveAttribute("target", "_blank");
  await shot(page, "fallback");
  await page.click("#open-retry");
  await expect(cards(page)).toHaveCount(3);
  await expect(page.locator("[data-pick]")).toHaveCount(3);
  expect(page.asked.length).toBe(2);
});

test("a signed-in person with the skill tree off gets the open flow on #/map: no map read, no tree, no Quests page", async ({ visitor }) => {
  const session = { access_token: "ui-harness-token", refresh_token: "", expires_at: 4102444800, uid: "00000000-0000-4000-8000-00000000c0de", email: "ui-harness@cornell.edu" };
  const page = await visitorAt(visitor, "#/map", { session });
  await at(page, "roles");
  await expect(page.locator("#main h1")).toHaveText(O.heading);
  for (const h of ["#/map/tree", "#/map/quests", "#/map/start"]) {
    await page.evaluate(x => { location.hash = x; }, h);
    await at(page, "roles");
  }
  await expect(page.locator(".mapnav, #map-body, .tr-form, a[href^='#/map/start']")).toHaveCount(0);
  expect(page.api.filter(p => p === "storage"), "the session's map file is never read").toEqual([]);
  // the fit screen draws no "Get your tree"
  await page.goto("/#/role/pmm/fit");
  await page.locator("#main .fitcols").first().waitFor();
  await expect(page.locator("#get-tree, .tree-cta")).toHaveCount(0);
});

test("the cards on a phone: one row that snaps, one card per screen, dots and Previous and Next as real buttons; three columns on a desktop", async ({ visitor }, info) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=pmm");
  await walk(page);
  await expect(cards(page)).toHaveCount(3);
  const box = i => cards(page).nth(i).boundingBox();
  const vw = await page.evaluate(() => window.innerWidth);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "the page never scrolls sideways").toBe(true);
  if (info.project.name === "phone") {
    await expect(page.locator(".pj-car")).toHaveAttribute("aria-roledescription", "carousel");
    await expect(page.locator("#pj-prev")).toBeDisabled();
    await expect(page.locator("[data-dot]")).toHaveCount(3);
    await expect(page.locator("[data-dot='0']")).toHaveAttribute("aria-current", "true");
    const b0 = await box(0);
    expect(b0.width).toBeGreaterThan(vw * 0.8);
    expect((await box(1)).x).toBeGreaterThan(vw * 0.9);   // the second card waits at the edge, a sliver showing
    await page.click("#pj-next");
    await expect(page.locator("[data-dot='1']")).toHaveAttribute("aria-current", "true");
    await expect.poll(async () => Math.round((await box(1)).x)).toBeLessThan(40);
    await page.click("[data-dot='2']");
    await expect(page.locator("[data-dot='2']")).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#pj-next")).toBeDisabled();
    await page.click("#pj-prev");
    await expect(page.locator("[data-dot='1']")).toHaveAttribute("aria-current", "true");
    // a keyboard user reaches each card's Pick; the row brings it into view
    await page.locator("[data-pick]").nth(2).focus();
    await expect.poll(async () => Math.round((await box(2)).x)).toBeLessThan(40);
    await shot(page, "phone-cards");
  } else {
    await expect(page.locator(".pj-ctl")).toBeHidden();
    const [a, b, c] = [await box(0), await box(1), await box(2)];
    expect(Math.abs(a.y - b.y) < 2 && Math.abs(b.y - c.y) < 2, "three columns on one line").toBe(true);
    expect(c.x + c.width).toBeLessThanOrEqual(vw);
  }
});
