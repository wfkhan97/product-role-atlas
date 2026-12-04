// The open flow from older saved state (2026-12-02, @webkit: the desktop-webkit project runs these too). A person on a
// call could not get past the tools step in a browser that had used the site before. Each shape open.flow and
// open.tree have had is seeded here, and the flow must move through every step to the projects, with no page error,
// the one line about cleared answers shown when something was reset and not otherwise, and the stored state
// versioned after. The flags are set in the page as the portfolio flow ships them; /api/open is stubbed (no model).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, FRONT_ON } from "./fixtures.mjs";

// the six-step flow, which the front door replaces: run with the front door off only
test.skip(() => FRONT_ON, "the front door's three questions replace the six-step flow whose saved shapes these walk (front_door.spec.mjs)");

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), O = Copy.map.open;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "map.json"), "utf8"));
const ON = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: false, SESSION_URL: null };
const flags = [x => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) Object.assign(c, x); } }); }, ON];
const project = i => ({ id: `p${i}`, level: "beginner", title: `Project ${i}`, ship: "A page.", atlas_skills: ["gtm"], steps: ["One.", "Two.", "Three."], prompt: "Help me.",
  build_with: { kind: "research", examples: [], tools: [] }, live_on: { place: "linkedin" }, share: { place: "linkedin", how: "Post it.", post: "I made it." },
  why_role: { text: "Why.", posting_quote: null }, why_person: { text: "You.", resume_quote: null } });

// [name, open.flow, open.tree, whether the line about cleared answers shows]
const SHAPES = [
  ["nothing saved", null, null, false],
  ["the answers of 2026-11-12 (use/learn tools, accounts)", { roles: ["pmm"], tech: "no_code", tools: { design_decks: "learn", research: "use" }, accounts: { linkedin: "have" }, email: "", posting: "" }, null, true],
  ["the answers of 2026-11-27 (no version)", { roles: ["pmm"], tech: "no_code", tools: { research: "use" }, own_tools: "Excel", try_new: true, places: ["linkedin"], own_places: "", portfolio: { has: false, host: null, note: "" }, email: "", posting: "" }, null, false],
  ["answers of the wrong types", { roles: "pmm", tech: 3, tools: ["research"], try_new: "yes", places: "linkedin", portfolio: "notion", email: null, posting: {} }, null, true],
  ["answers that are not an object", "[1,2]", null, true],
  ["a role the site no longer has", { roles: ["no_such_role"], tech: "no_code" }, null, true],
  ["the tree of 2026-11-11 (email and map)", null, { email: "a@b.co", map: MAP }, false],
  ["the tree of 2026-11-12 (tech, tools, accounts beside the map)", null, { email: "a@b.co", map: MAP, roles: ["pmm"], tech: "no_code", tools: { research: "learn" }, accounts: { linkedin: "have" }, posting: "", cards: null, mine: {}, asked: null, why: null }, true],
  ["a broken tree", null, { email: 4, map: { role: "x" }, roles: "x", cards: "x" }, true],
];

for (const [name, flow, tree, resetShown] of SHAPES) {
  test(`@webkit the open flow from ${name}: every step moves on to the projects`, async ({ visitor }, info) => {
    test.skip(info.project.name === "phone", "the steps are the same on a phone (open_projects.spec.mjs)");
    const storage = { "door.email": "", "door.where": "", "door.seen": "1", resume: RESUME };
    if (flow != null) storage["open.flow"] = typeof flow === "string" ? flow : JSON.stringify(flow);
    if (tree != null) storage["open.tree"] = JSON.stringify(tree);
    const page = await visitor.open({ storage, intake: false });
    const ctx = page.context(), asked = [];
    await ctx.addInitScript(...flags);
    await ctx.route("**/api/**", async r => {
      const p = new URL(r.request().url()).pathname;
      if (p !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
      asked.push(r.request().postDataJSON());
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, projects: [project(1), project(2), project(3)], model: "claude-opus-5-5", dropped: [] }) });
    });
    await page.goto("/#/map/find/roles");
    const step = () => page.evaluate(() => (/^#\/map\/find\/(\w+)/.exec(location.hash) || [])[1] || location.hash);
    const at = async s => { await expect.poll(step).toBe(s); await page.locator(".sp-ask").waitFor(); };
    await at("roles");
    if (resetShown) await expect(page.locator("#sp-reset")).toHaveText(O.reset);
    else await expect(page.locator("#sp-reset")).toHaveCount(0);
    if (!(await page.locator(".sp-picked .sp-role").count())) { await page.click(".sp-fields [data-browse='marketing']"); await page.click("#sp-browse [data-toggle='pmm']"); }
    await page.click("#sp-go");
    await at("resume"); await expect(page.locator("#sp-reset"), "the line goes once the person moves on").toHaveCount(0);
    await page.click("#sp-go");
    await at("tech");
    if (!(await page.locator('[data-tech][aria-checked="true"]').count())) await page.click('[data-tech="no_code"]'); else await page.click("#sp-go");
    await at("tools");
    if ((await page.getAttribute('[data-try="true"]', "aria-pressed")) !== "true") await page.click('[data-try="true"]');   // a second press would clear it
    await page.click("#sp-go");
    await at("share");
    await page.click("#sp-go");
    await at("email");
    await page.fill("#sp-email", "ui-harness@gmail.com");
    await page.click("#sp-go");
    await expect.poll(() => page.evaluate(() => location.hash), { timeout: 20_000 }).toBe("#/map/projects");
    await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
    expect(asked.length).toBe(1);
    expect(asked[0].answers.try_new).toBe(true);
    expect(page.consoleErrors.filter(e => /^pageerror/.test(e.text)), "no page error").toEqual([]);
    const saved = await page.evaluate(() => ({ flow: JSON.parse(localStorage.getItem("open.flow")), tree: JSON.parse(localStorage.getItem("open.tree")) }));
    expect(saved.flow.v, "the answers carry the version").toBe(1);
    expect(saved.flow).not.toHaveProperty("accounts");
  });
}

test("@webkit a reload after a reset keeps the answers and shows no line again", async ({ visitor }, info) => {
  test.skip(info.project.name === "phone", "a desktop is enough");
  const page = await visitor.open({ storage: { "door.email": "", "door.where": "", "door.seen": "1", resume: RESUME, "open.flow": JSON.stringify({ roles: ["pmm"], tech: "no_code", tools: { research: "learn" }, accounts: {} }) }, intake: false });
  await page.context().addInitScript(...flags);
  await page.context().route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await page.goto("/#/map/find/tools");
  await expect(page.locator("#sp-reset")).toHaveText(O.reset);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/map/find/tools");   // roles, résumé and tech kept
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("open.flow")))).toMatchObject({ v: 1, roles: ["pmm"], tech: "no_code", tools: {} });
  await page.reload();
  await page.locator(".sp-ask").waitFor();
  await expect(page.locator("#sp-reset")).toHaveCount(0);
});
