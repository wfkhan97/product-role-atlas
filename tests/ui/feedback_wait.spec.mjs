// The feedback prompt waits (owner, 2026-12-06; fix/room-polish), with FEEDBACK_PROMPT_ENABLED set on in the page: with the prompt due (twelve actions in this browser,
// never asked), question 2 of the open flow and the wait (its failure included) show no dialog and leave the prompt
// unasked; home, after them, shows it. The front door and the feedback flags are set on in the page (setFlags), the
// guide off so no tip takes the check; /api/open is stubbed, so no model is called.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags, HELD_TREE } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const FLAGS = { FEEDBACK_ENABLED: true, FEEDBACK_PROMPT_ENABLED: true, GUIDE_ENABLED: false, FRONT_DOOR_ENABLED: true, OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, SIDE_MENU_ENABLED: false, ASK_ENABLED: false };
const DUE = { "journey.actions": "20" };   // past the twelve actions, never asked: the prompt is due
const noCards = () => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; t.cards = null; return JSON.stringify(t); };

async function open(visitor, hash, { storage = {}, answer = () => ({ status: 503, body: {} }), flags = {} } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", resume: RESUME, ...DUE, ...storage }, intake: false });
  const ctx = page.context();
  await setFlags(ctx, { ...FLAGS, ...flags });
  await ctx.route("**/api/**", async r => {
    if (new URL(r.request().url()).pathname !== "/api/open") return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const a = answer();
    if (a.hold) await a.hold;
    return r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.body || {}) });
  });
  await ctx.route(/\.supabase\.co\//, r => r.fulfill({ status: r.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: r.request().method() === "POST" ? "" : "[]" }));
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const step = page => page.evaluate(() => (/^#\/map\/find\/(\w+)/.exec(location.hash) || [])[1] || null);
const asked = page => page.evaluate(() => localStorage.getItem("feedback.asked"));
// a check runs when a screen draws; give it the time the screen takes, then the box is there or it is not
const settle = page => page.waitForTimeout(1500);

test("the prompt, due, opens on no question and no wait, and is not marked asked there; home after them shows it", async ({ visitor }) => {
  const page = await open(visitor, "#/map");
  await expect.poll(() => step(page)).toBe("roles");
  await page.click(`[data-fdrole="pmm"]`);
  await page.click("#sp-go");
  await expect.poll(() => step(page)).toBe("resume");
  await page.reload();   // question 2 drawn by the route: the check runs here
  await page.locator(".sp-ask").first().waitFor();
  expect(await step(page)).toBe("resume");
  await settle(page);
  await expect(page.locator("#fb-box"), "no dialog over question 2").toHaveCount(0);
  expect(await asked(page), "a held check is not asked").toBeNull();
  // home: nothing holds it, so the prompt opens
  await page.evaluate(() => { location.hash = "#/home"; });
  await expect(page.locator("#fb-box")).toBeVisible();
  expect(await asked(page)).not.toBeNull();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("the wait and its failure show no dialog, at #/home itself; once the cards are there the prompt opens", async ({ visitor }) => {
  let release, n = 0;
  const hold = new Promise(r => { release = r; });
  const page = await open(visitor, "#/home", { storage: { "open.tree": noCards() }, answer: () => (++n === 1 ? { hold, status: 500, body: {} } : { status: 500, body: {} }) });
  await expect(page.locator("#fd-wait")).toBeVisible();
  await settle(page);
  await expect(page.locator("#fb-box"), "no dialog over the wait").toHaveCount(0);
  expect(await asked(page)).toBeNull();
  release();
  await expect(page.locator("#fd-fail")).toBeVisible();
  await settle(page);
  await expect(page.locator("#fb-box"), "no dialog over the wait's failure").toHaveCount(0);
  expect(await asked(page)).toBeNull();
  // home with cards: the prompt opens
  const done = await open(visitor, "#/home", { storage: { "open.tree": (() => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; return JSON.stringify(t); })() } });
  await expect(done.locator("#fb-box")).toBeVisible();
});

// FEEDBACK_PROMPT_ENABLED off (the owner, 2026-12-06: "turn the flag off"): the prompt, due, never opens on its own and
// is never marked asked; the footer's Feedback still opens the box
test("FEEDBACK_PROMPT_ENABLED off: due on home with the cards, no box opens and nothing is marked; the footer's link still opens it", async ({ visitor }) => {
  const page = await open(visitor, "#/home", { storage: { "open.tree": (() => { const t = JSON.parse(HELD_TREE); t.email = EMAIL; return JSON.stringify(t); })() }, flags: { FEEDBACK_PROMPT_ENABLED: false } });
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3);
  await settle(page);
  await page.evaluate(() => { location.hash = "#/jobs"; });
  await settle(page);
  await expect(page.locator("#fb-box"), "no prompt").toHaveCount(0);
  expect(await asked(page)).toBeNull();
  await page.locator("#foot-feedback").click();
  await expect(page.locator("#fb-box")).toBeVisible();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});
