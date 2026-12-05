// Stamped addresses (web/build_stamp.mjs, web/assets.js; 2026-11-29) in a real browser. The spec stamps a copy of web/
// in a temp folder, serves it with tests/ui/serve.mjs (WEB_ROOT; the server applies vercel.json's rule: ?v= is kept
// for a year) and checks that every file the page asks for carries its stamp, that the screens draw from it, and
// that a second visit in the same browser profile takes every stamped file from the browser's own copy.
import { test, expect, chromium } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { frontConfig, FRONT_ON } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
test.describe.configure({ mode: "serial" });
let dir, server, base;

test.beforeAll(async ({}, info) => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "stamped-ui-"));
  fs.cpSync(path.join(ROOT, "web"), dir, { recursive: true });
  // the copy's accounts flag off, whatever web/config.js holds: this spec is about the open site's files (the fixtures'
  // accountsOff does the same for the other specs; a route here would hide the browser cache this spec measures); the
  // front door's three flags as FRONT_FLAGS says, as the fixtures serve them, written before the copy is stamped
  const cfg = path.join(dir, "config.js");
  fs.writeFileSync(cfg, frontConfig(fs.readFileSync(cfg, "utf8").replace(/^(\s*)ACCOUNTS_ENABLED:\s*true,/m, "$1ACCOUNTS_ENABLED: false,")));
  execFileSync("node", [path.join(dir, "build_stamp.mjs"), "--force"]);
  const port = 8900 + info.workerIndex + (info.project.name === "phone" ? 0 : 50);
  base = `http://localhost:${port}`;
  server = spawn("node", [path.join(ROOT, "tests/ui/serve.mjs")], { env: { ...process.env, PORT: String(port), WEB_ROOT: dir }, stdio: "ignore" });
  await expect.poll(async () => { try { return (await fetch(base + "/config.js")).status; } catch { return 0; } }, { timeout: 15_000 }).toBe(200);
});
test.afterAll(() => { if (server) server.kill(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

const seen = { "door.seen": "1", "guide.seen": JSON.stringify({ home: 1, jobs: 1, role: 1, skills: 1 }) };
// these contexts are the spec's own, not the visitor fixture's, so they stub the capture writes themselves (2026-12-05:
// each run left rows of home, jobs and explore in the production events table under a new visitor id)
const noCapture = ctx => ctx.route(/\.supabase\.co\//, r => r.request().method() === "GET" ? r.fulfill({ status: 200, contentType: "application/json", body: "[]" }) : r.fulfill({ status: 201, body: "" }));
const init = s => { for (const [k, v] of Object.entries(s)) { try { localStorage.setItem(k, v); } catch { } } };
// the files of this site a page asked for: [path with its query, bytes that crossed the network]
const resources = page => page.evaluate(() => performance.getEntriesByType("resource").filter(e => e.name.startsWith(location.origin)).map(e => [e.name.slice(location.origin.length), e.transferSize]));

test("stamped: every script, stylesheet and data file is asked for with its stamp, and the screens draw", async ({ browser }, info) => {
  const ctx = await browser.newContext({ ...info.project.use, baseURL: base }); await ctx.addInitScript(init, seen); await noCapture(ctx);
  const page = await ctx.newPage(); const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.goto("/#/home");
  await expect(page.locator(FRONT_ON ? "#main #fd-gate" : "#main .verbs")).toBeVisible();   // the front door's home before the intake: the gate card
  await page.evaluate(() => { location.hash = "#/jobs"; });
  await expect(page.locator("#jlist .jcard").first()).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => { location.hash = "#/explore"; });
  await expect(page.locator("#main h1")).toBeVisible();
  const asked = (await resources(page)).map(r => r[0]).filter(u => /\.(js|css|json)(\?|$)/.test(u));
  expect(asked.length).toBeGreaterThan(40);
  expect(asked.filter(u => !/\?v=[0-9a-f]{12}$/.test(u)), "asked for without a stamp").toEqual([]);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/Geist/);
  expect(errors).toEqual([]);
  await ctx.close();
});

test("stamped: a second visit takes every stamped file from the browser's own copy", async ({}, info) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "stamped-profile-"));
  const { browserName, ...use } = info.project.use;
  const ctx = await chromium.launchPersistentContext(profile, { ...use, baseURL: base }); await ctx.addInitScript(init, seen); await noCapture(ctx);
  try {
    const visit = async () => {
      const page = await ctx.newPage();
      await page.goto("/#/jobs");
      await expect(page.locator("#jlist .jcard").first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(1000);   // the product graph warms behind the first screen
      const r = await resources(page); await page.close(); return r;
    };
    const first = await visit();
    expect(first.filter(([u]) => /\?v=/.test(u)).every(([, n]) => n > 0), "the first visit downloads").toBe(true);
    const second = await visit();
    const stamped = second.filter(([u]) => /\?v=/.test(u));
    expect(stamped.length).toBeGreaterThan(40);
    expect(stamped.filter(([, n]) => n > 0).map(([u]) => u), "stamped files that crossed the network again").toEqual([]);
    expect(stamped.some(([u]) => u.startsWith("/data/jobs_open.json?v=")), "the 14 MB postings file among them").toBe(true);
  } finally { await ctx.close(); fs.rmSync(profile, { recursive: true, force: true }); }
});

// the worker asks for its own files (its script, the scripts it imports, the postings): none shows in the page's own
// resource list, so the requests are counted as the browser sends them
test("stamped, the Find jobs worker on: the worker's script, its imports and the postings carry their stamps", async ({ browser }, info) => {
  const ctx = await browser.newContext({ ...info.project.use, baseURL: base }); await ctx.addInitScript(init, seen); await noCapture(ctx);
  await ctx.addInitScript(() => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) c.JOBS_WORKER_ENABLED = true; } }); });
  const page = await ctx.newPage(); const asked = []; const errors = [];
  page.on("request", r => { const u = r.url(); if (u.startsWith(base) && /\.(js|css|json)(\?|$)/.test(u)) asked.push(u.slice(base.length)); });
  page.on("pageerror", e => errors.push(String(e))); page.on("console", m => { if (/worker failed/.test(m.text())) errors.push(m.text()); });
  await page.goto("/#/jobs");
  await expect(page.locator("#jlist .jcard").first()).toBeVisible({ timeout: 30_000 });
  for (const f of ["/jobs_worker.js", "/copy.js", "/jobs.js", "/data/jobs_open.json"]) expect(asked.filter(u => u.startsWith(f + "?v=")).length, `${f} asked for with a stamp`).toBeGreaterThan(0);
  expect(asked.filter(u => !/\?v=[0-9a-f]{12}$/.test(u)), "asked for without a stamp").toEqual([]);
  expect(errors, "the worker ran: no fallback to the page").toEqual([]);
  await ctx.close();
});
