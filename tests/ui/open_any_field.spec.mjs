// The open flow for any field (2026-12-02): a role whose work is files (FP&A, in Finance) is asked about code in its
// own words, with what its hiring asks to see (web/data/standards.json, Preview.work), and told its work can go out as
// a PDF, on LinkedIn or to a coffee chat; the project's Share part says the same. A product role keeps the words of
// before. Both send /api/open the same answers in the same shape; /api/open is stubbed, so no model is called.
// OPEN_SHOTS=1 saves the screens under data/experiments/scratch/open-any-field/shots/ (gitignored).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, FRONT_ON } from "./fixtures.mjs";

// the six-step flow, which the front door replaces: run with the front door off only
test.skip(() => FRONT_ON, "the front door's three questions replace the six-step flow and its code and share steps (front_door.spec.mjs)");

const require = createRequire(import.meta.url);
const Copy = require("../../web/copy.js"), O = Copy.map.open, K = O.picked, F = Copy.map.flow;
const Preview = require("../../web/preview.js"), PG = require("../../web/project_guide.js");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const STANDARDS = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "data", "standards.json"), "utf8"));
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const ON = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: true, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: false, BOOKING_TALLY: null, SESSION_URL: null };
const flags = extra => [x => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) Object.assign(c, x); } }); }, extra];
const project = i => ({
  id: `p${i}`, level: i === 3 ? "intermediate" : "beginner", title: `A variance memo number ${i}`, ship: "A one-page variance memo for one public company.",
  atlas_skills: ["financial_modeling"], steps: ["Pick one public company.", "Pull two years of its revenue.", "Write what changed and why.", "Save the memo."],
  prompt: "Help me read the variance between two years of revenue for [the company].",
  build_with: { kind: "research", examples: ["Gemini Notebook"], tools: [{ name: "Excel", url: null, free: null, own: true }] }, live_on: { place: "linkedin" },
  share: { place: "linkedin", how: "Feature the memo on your profile.", post: "I read two years of one company's revenue. Here is what changed." },
  why_role: { text: "FP&A explains variances.", posting_quote: null }, why_person: { text: "You built budgets before.", resume_quote: null },
});
const SET = [project(1), project(2), project(3)];
const SHOTS = path.join(ROOT, "data", "experiments", "scratch", "open-any-field", "shots");
const shot = async (page, name) => { if (process.env.OPEN_SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}-${test.info().project.name}.png`), fullPage: true }); } };

async function visitorAt(visitor, hash) {
  const page = await visitor.open({ storage: { "door.email": "", "door.where": "", "door.seen": "1", resume: RESUME }, intake: false });
  page.asked = [];
  const ctx = page.context();
  await ctx.addInitScript(...flags(ON));
  await ctx.route("**/api/**", async r => {
    if (new URL(r.request().url()).pathname !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    page.asked.push(r.request().postDataJSON());
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, projects: SET, model: "claude-opus-5-5", dropped: [] }) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main .page h1").first().waitFor({ state: "visible" });
  return page;
}
const step = page => page.evaluate(() => (/^#\/map\/find\/(\w+)/.exec(location.hash) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").waitFor(); };

// the same taps for both roles: no code, nothing typed, LinkedIn as tapped for them, no site
async function walk(page) {
  await at(page, "roles"); await page.click("#sp-go");
  await at(page, "resume"); await page.click("#sp-go");
  await at(page, "tech");
}
async function finish(page) {
  await page.click(`[data-tech="no_code"]`);
  await at(page, "tools"); await page.click("#sp-go");
  await at(page, "share");
}
async function send(page) {
  await page.click(`[data-pf="false"]`);
  await page.click("#sp-go"); await at(page, "email");
  await page.fill("#sp-email", EMAIL); await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(1);
}
const SAME = { tech: "no_code", tools: {}, own_tools: "", try_new: null, places: ["linkedin"], own_places: "", portfolio: { host: null, note: "" } };

test("a finance role: the code question and the share step in its words, what FP&A hiring asks to see; the same request; the Share part says PDF, LinkedIn and coffee chat", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=fpa");
  await walk(page);
  const T = F.tech.files, S = F.share.files, work = Preview.work(STANDARDS, ["fpa"]).items;
  await expect(page.locator(".sp-ask")).toHaveText(T.title);
  await expect(page.locator("#sp-tech-lead")).toContainText("hiring asks to see work like " + work[0] + ", or " + work[1]);
  await expect(page.locator("[data-tech]")).toHaveText(Object.values(T.options));
  await expect(page.locator("#main")).not.toContainText(F.tech.title);
  await shot(page, "finance-tech");
  await finish(page);
  await expect(page.locator("#sp-where")).toHaveText(Copy.fill(S.where, { work: work[0] }));
  await expect(page.locator("#sp-own-places")).toHaveAttribute("placeholder", S.ownHint);
  await expect(page.locator("#sp-pf-h")).toHaveText(S.portfolio);
  await expect(page.locator("#sp-pf-lead")).toHaveText(S.portfolioLead);
  await expect(page.locator(`[data-place="github_pages"], [data-place="kaggle"]`)).toHaveCount(0);
  await expect(page.locator("#main")).not.toContainText(/GitHub|repositor|deploy/i);
  await shot(page, "finance-share");
  await send(page);
  expect(page.asked[0].answers).toEqual(SAME);
  expect(page.asked[0]).toMatchObject({ roles: ["fpa"] });
  // the picked project's Share part: the words for work made as files
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await page.locator("#pj-row .pj-card [data-pick]").first().click();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).cards[0].id);
  await page.evaluate(x => { location.hash = "#/map/projects/" + x + "/share"; }, id);
  await expect(page.locator(".pj-one")).toHaveAttribute("data-part", "share");
  const W = PG.WORDS.files;
  await expect(page.locator(".pj-one")).toContainText(W.liveLead);
  for (const l of W.none) await expect(page.locator("#pj-portfolio")).toContainText(l);
  await expect(page.locator(".pj-ready li")).toHaveText(W.checks);
  await shot(page, "finance-part-share");
  await expect(page.locator("#main")).not.toContainText(PG.WORDS.checks[0]);
  await expect(page.locator("#main")).not.toContainText(/\b(seconds?|minutes?|hours?)\b/i);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("a product role keeps the words of before and sends the same answers", async ({ visitor }) => {
  const page = await visitorAt(visitor, "#/map?build=1&role=product.pm");
  await walk(page);
  await expect(page.locator(".sp-ask")).toHaveText(F.tech.title);
  await expect(page.locator("#sp-tech-lead")).toHaveCount(0);
  await expect(page.locator("[data-tech]")).toHaveText(Object.values(F.tech.options));
  await finish(page);
  await expect(page.locator("#sp-where, #sp-pf-lead")).toHaveCount(0);
  await expect(page.locator("#sp-pf-h")).toHaveText(F.share.portfolio);
  await expect(page.locator("#sp-own-places")).toHaveAttribute("placeholder", F.share.ownHint);
  await send(page);
  expect(page.asked[0].answers).toEqual(SAME);
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await page.locator("#pj-row .pj-card [data-pick]").first().click();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).cards[0].id);
  await page.evaluate(x => { location.hash = "#/map/projects/" + x + "/share"; }, id);
  await expect(page.locator(".pj-one")).toHaveAttribute("data-part", "share");
  await expect(page.locator(".pj-one")).toContainText(PG.WORDS.liveLead);
  await expect(page.locator(".pj-ready li")).toHaveText(PG.WORDS.checks);
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
