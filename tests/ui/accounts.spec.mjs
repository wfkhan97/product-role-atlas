// Accounts for everyone (2026-12-02), with CONFIG.ACCOUNTS_ENABLED forced on in the page (an init script, whatever
// web/config.js ships: off). GoTrue and PostgREST are stubbed with page.route: a small in-memory account store per
// person, keyed by the bearer token, so no request reaches Supabase and no email is sent. /api/* is stubbed too (no
// model call). What runs here: the gate on every route and the way back after a code sign-in; the link page (no verify
// on load, one on the press, a spent link); the first sign-in carrying this browser's copy up and a second person
// seeing none of it; Forget's DELETE per table; the email-limit line and its one capture row; a returning session
// kept offline and a refused refresh sent to the sign-in.
import { createRequire } from "node:module";
import { test, expect } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
// the copy as the page has it with the flag on: a fresh table with the overlay, never the shared one other specs read
const Copy = (() => { const p = require.resolve("../../web/copy.js"), held = require.cache[p]; delete require.cache[p]; const c = require(p); if (held) require.cache[p] = held; else delete require.cache[p]; return c.withAccounts(c); })();
const S = Copy.signin;
const ON = () => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) { c.ACCOUNTS_ENABLED = true; c.GUIDE_ENABLED = false; c.FEEDBACK_ENABLED = false; } } }); };
const PEOPLE = {
  "one@cornell.edu": { id: "11111111-aaaa-4aaa-8aaa-111111111111", token: "tok-one" },
  "two@cornell.edu": { id: "22222222-bbbb-4bbb-8bbb-222222222222", token: "tok-two" },
};
const TABLES = ["profiles", "hearts", "reads", "resumes", "user_state"];
const TEXT = "Product marketing manager. Led the launch of a payments product for small businesses. Wrote positioning and messaging, ran pricing research, built the sales enablement kit and trained forty account executives. ".repeat(3);
const RESUME = { name: "cv.pdf", text: TEXT, words: TEXT.split(/\s+/).filter(Boolean).length, inferred: [], aiRead: false };
const TREE = { email: "one@cornell.edu", map: { role: { id: "pmm", label: "Product Marketing Manager" }, tree: { nodes: [] } }, roles: ["pmm"], cards: [], mine: {}, pick: null, seen: [] };

// one browser with the flag on and the stubs; `db` is shared between pages of a test (the account store)
async function world(visitor, { storage = {}, db = {}, otp = () => ({ status: 200, body: {} }), linkUsed = false, refresh = null } = {}) {
  const page = await visitor.open({ storage: { "guide.seen": JSON.stringify({}), ...storage } });
  page.calls = []; page.events = [];
  const ctx = page.context();
  await ctx.addInitScript(ON);
  await page.route("**/api/**", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ inferred: [] }) }));
  await page.route(/\.supabase\.co\/auth\/v1\//, async r => {
    const req = r.request(), url = new URL(req.url()), p = url.pathname.replace(/^\/auth\/v1\//, "");
    page.calls.push(`${req.method()} auth/${p}`);
    const session = email => { const u = PEOPLE[email]; return { access_token: u.token, refresh_token: "r-" + u.token, expires_in: 3600, token_type: "bearer", user: { id: u.id, email } }; };
    if (p === "otp") { const a = otp(req.postDataJSON()); return r.fulfill({ status: a.status, contentType: "application/json", body: JSON.stringify(a.body) }); }
    if (p === "verify") {
      const b = req.postDataJSON();
      if (b.token_hash) return linkUsed ? r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: 403, error_code: "otp_expired", msg: "Email link is invalid or has expired" }) }) : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session("one@cornell.edu")) });
      return b.token === "123456" ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session(b.email)) }) : r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error_code: "otp_expired" }) });
    }
    if (p === "token") { if (refresh) return refresh(r); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session("one@cornell.edu")) }); }
    return r.fulfill({ status: 204, body: "" });   // logout
  });
  await page.route(/\.supabase\.co\/rest\/v1\//, async r => {
    const req = r.request(), url = new URL(req.url()), table = url.pathname.split("/").pop(), m = req.method();
    if (["events", "waitlist", "feedback"].includes(table)) { if (table === "events") page.events.push(req.postDataJSON()); return r.fulfill({ status: 201, body: "" }); }
    const tok = /Bearer (\S+)/.exec(req.headers()["authorization"] || "")[1], who = Object.values(PEOPLE).find(u => u.token === tok);
    page.calls.push(`${m} ${table}`);
    if (!who) return r.fulfill({ status: 401, contentType: "application/json", body: "{}" });
    const rows = ((db[who.id] ||= {})[table] ||= []);
    if (m === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
    if (m === "DELETE") { db[who.id][table] = []; return r.fulfill({ status: 204, body: "" }); }
    const row = req.postDataJSON(), key = table === "hearts" ? x => x.role_id === row.role_id : table === "reads" ? x => x.role_id === row.role_id && x.resume_hash === row.resume_hash : () => true;
    const at = rows.findIndex(key);
    if (at >= 0) rows[at] = { ...rows[at], ...row }; else rows.push(row);
    return r.fulfill({ status: 201, body: "" });
  });
  return page;
}
const hash = page => page.evaluate(() => location.hash);
async function codeSignin(page, email) {
  await expect(page.locator("#main #si-email")).toBeVisible({ timeout: 20_000 });
  await page.locator("#si-email").fill(email);
  await page.locator("#si-send").click();
  await expect(page.locator("#main #si-code")).toBeVisible();
  await page.locator("#si-code").fill("123456");
  await page.locator("#si-send").click();
}

// ---------- the gate ----------
// every screen of Routes' table (web/app.js SCREENS), with a route it draws; the door (#/) lands home after the sign-in
const ROUTES = ["#/home", "#/jobs", "#/skills", "#/skills?field=marketing", "#/network", "#/you", "#/explore", "#/field/marketing", "#/field/marketing/event",
  "#/role/pmm", "#/role/pmm/fit", "#/role/pmm/course", "#/play/know-the-role", "#/classes", "#/professor/keith-cowing", "#/map", "#/map/find/roles", "#/map/projects"];
for (const [i, part] of [ROUTES.slice(0, 9), ROUTES.slice(9)].entries()) {
  test(`the gate, part ${i + 1}: with no session each route is the sign-in, and a code sign-in comes back to that exact route`, async ({ visitor }) => {
    test.setTimeout(240_000);
    const page = await world(visitor);
    await page.goto("/#/signin");
    for (const target of part) {
      // signed out by hand, on About (public), so the next address is always a change the router sees
      await page.evaluate(() => { localStorage.removeItem("maps.session"); localStorage.removeItem("account.uid"); location.hash = "#/about"; });
      await expect(page.locator("#main h1")).toHaveText(Copy.about.heading);
      // record every hash the page is sent to, so a screen that rewrites its own address after drawing still shows the return
      await page.goto("/" + target);
      await expect.poll(() => hash(page)).toBe("#/signin?next=" + encodeURIComponent(target));
      await expect(page.locator("#verbs a.toplink")).toHaveCount(0);
      await page.evaluate(() => { window.__hashes = []; addEventListener("hashchange", e => window.__hashes.push(new URL(e.newURL).hash)); });
      await codeSignin(page, "one@cornell.edu");
      await expect.poll(() => page.evaluate(() => window.__hashes[0] || null), { message: target }).toBe(target);
      await expect(page.locator(".who")).toContainText("one@cornell.edu");
      await expect(page.locator("[data-signout]")).toBeVisible();
    }
  });
}

test("the gate: the door is the sign-in and then home; About and the sign-in need no session; a session passes at once", async ({ visitor }) => {
  const page = await world(visitor);
  await page.goto("/#/");
  await expect.poll(() => hash(page)).toBe("#/signin");
  await page.goto("/#/about");
  await expect(page.locator("#main h1")).toHaveText(Copy.about.heading);
  await expect(page.locator("#main")).toContainText(Copy.about.privacySaved);
  await page.goto("/#/signin");
  await page.evaluate(() => { window.__hashes = []; addEventListener("hashchange", e => window.__hashes.push(new URL(e.newURL).hash)); });
  await codeSignin(page, "one@cornell.edu");
  await expect.poll(() => page.evaluate(() => window.__hashes[0] || null)).toBe("#/home");
  await page.goto("/#/");
  await expect.poll(() => hash(page)).toBe("#/home");
  await page.goto("/#/signin?next=" + encodeURIComponent("https://evil.example/"));
  await expect.poll(() => hash(page)).toBe("#/home");
});

test("a returning session: kept while the refresh cannot reach GoTrue; a refused refresh goes to the sign-in with the route kept", async ({ visitor }) => {
  const old = JSON.stringify({ access_token: "tok-one", refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) - 60, uid: PEOPLE["one@cornell.edu"].id, email: "one@cornell.edu" });
  const offline = await world(visitor, { storage: { "maps.session": old }, refresh: r => r.abort("internetdisconnected") });
  await offline.goto("/#/jobs");
  await expect(offline.locator("#main h1")).toBeVisible({ timeout: 20_000 });
  await offline.waitForTimeout(800);
  expect(await hash(offline)).toBe("#/jobs");
  const refused = await world(visitor, { storage: { "maps.session": old }, refresh: r => r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error_code: "refresh_token_not_found" }) }) });
  await refused.goto("/#/jobs");
  await expect.poll(() => hash(refused)).toBe("#/signin?next=" + encodeURIComponent("#/jobs"));
});

// ---------- the link page ----------
test("the link page: loading it alone verifies nothing; the press verifies once, signs in and lands where the email was asked from", async ({ visitor }) => {
  const page = await world(visitor, { storage: { "signin.next": JSON.stringify({ next: "#/role/pmm/fit", at: Date.now() }) } });
  await page.goto("/signin.html?token_hash=0123456789abcdef0123456789abcdef");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  expect(page.calls.filter(c => c === "POST auth/verify")).toHaveLength(0);
  await expect(page.locator("h1")).toHaveText(S.linkHeading);
  await page.locator("#sl-go").click();
  await page.waitForURL(u => u.pathname === "/" && u.hash.startsWith("#/role/pmm"), { timeout: 20_000 });
  expect(page.calls.filter(c => c === "POST auth/verify")).toHaveLength(1);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("maps.session"))).email).toBe("one@cornell.edu");
});

test("the link page: a spent link says so and offers a new email; with no next kept it lands home", async ({ visitor }) => {
  const used = await world(visitor, { linkUsed: true });
  await used.goto("/signin.html?token_hash=0123456789abcdef0123456789abcdef");
  await used.locator("#sl-go").click();
  await expect(used.locator("#sl-out")).toContainText(S.linkUsed);
  await expect(used.locator("#sl-new")).toHaveAttribute("href", "./#/signin");
  expect(used.calls.filter(c => c === "POST auth/verify")).toHaveLength(1);
  const fresh = await world(visitor);
  await fresh.goto("/signin.html?token_hash=0123456789abcdef0123456789abcdef");
  await fresh.locator("#sl-go").click();
  await fresh.waitForURL(u => u.hash === "#/home", { timeout: 20_000 });
});

// ---------- the first sign-in, a second person, Forget ----------
const SEED = { you: { where: "business", stage: "looking", fields: ["marketing"] }, hearts: ["pmm", "cfo"], resume: RESUME, "open.flow": { roles: ["pmm"], tech: "no_code", email: "one@cornell.edu" }, "open.tree": TREE, "guide.seen": { home: 1, jobs: 1 }, "map.steps.c1": [true, false] };
const seeded = () => Object.fromEntries(Object.entries(SEED).map(([k, v]) => [k, JSON.stringify(v)]));
const SYNCED = ["you", "hearts", "resume", "open.flow", "open.tree", "guide.seen", "map.steps.c1"];
const local = (page, keys) => page.evaluate(ks => Object.fromEntries(ks.map(k => [k, localStorage.getItem(k)])), keys);

test("the first sign-in carries this browser's copy up, then the copy here is the account's; sign-out clears it and a second person sees none of it", async ({ visitor }) => {
  test.setTimeout(120_000);
  const db = {};
  const page = await world(visitor, { storage: seeded(), db });
  await page.goto("/#/signin");
  await codeSignin(page, "one@cornell.edu");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBe(PEOPLE["one@cornell.edu"].id);
  const mine = db[PEOPLE["one@cornell.edu"].id];
  expect(mine.profiles[0].you).toEqual(SEED.you);
  expect(mine.hearts.map(h => h.role_id).sort()).toEqual(["cfo", "pmm"]);
  expect(mine.resumes[0].text).toBe(TEXT);
  const st = Object.assign({}, ...mine.user_state);
  expect(st.open_flow.roles).toEqual(["pmm"]);
  expect(st.open_tree.map.role.id).toBe("pmm");
  expect(st.guide_seen).toEqual({ home: 1, jobs: 1 });
  expect(st.project_steps).toEqual({ c1: [true, false] });
  // the anonymous copies are gone, replaced by the account's cache (marked with its uid)
  const after = await local(page, SYNCED);
  expect(JSON.parse(after.resume).text).toBe(TEXT);
  await expect(page.locator(".who")).toContainText("one@cornell.edu");
  await page.locator("[data-signout]").click();
  await expect.poll(() => local(page, [...SYNCED, "account.uid", "door.email"])).toEqual(Object.fromEntries([...SYNCED, "account.uid", "door.email"].map(k => [k, null])));
  // a second person on the same browser
  await page.goto("/#/you");
  await codeSignin(page, "two@cornell.edu");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBe(PEOPLE["two@cornell.edu"].id);
  expect(await local(page, ["you", "hearts", "resume", "open.flow", "open.tree", "map.steps.c1"])).toEqual({ you: null, hearts: null, resume: null, "open.flow": null, "open.tree": null, "map.steps.c1": null });
  await expect(page.locator("#main")).not.toContainText("cv.pdf");
  // and the first person's copy comes back on their own sign-in, from the account
  await page.locator("[data-signout]").click();
  await page.goto("/#/home");
  await codeSignin(page, "one@cornell.edu");
  await expect.poll(async () => { const r = await page.evaluate(() => localStorage.getItem("resume")); return r && JSON.parse(r).text; }).toBe(TEXT);
});

test("a first sign-in whose upload fails keeps this browser's copy as it was, unmarked", async ({ visitor }) => {
  const page = await world(visitor, { storage: seeded() });
  await page.route(/\.supabase\.co\/rest\/v1\/resumes/, r => r.request().method() === "POST" ? r.fulfill({ status: 500, body: "" }) : r.fallback());
  await page.goto("/#/signin");
  await codeSignin(page, "one@cornell.edu");
  await expect(page.locator(".who")).toContainText("one@cornell.edu");
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => localStorage.getItem("account.uid"))).toBeNull();
  const kept = await local(page, SYNCED);
  for (const k of SYNCED) expect(kept[k], k).not.toBeNull();
});

test("Forget deletes the person's rows in every table, the résumé's included, and this browser's copies", async ({ visitor }) => {
  const db = {};
  const page = await world(visitor, { storage: seeded(), db });
  await page.goto("/#/signin");
  await codeSignin(page, "one@cornell.edu");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBe(PEOPLE["one@cornell.edu"].id);
  await page.goto("/#/you");
  await page.locator("#you-forget").click();
  await expect(page.locator("#you-forget-out")).toHaveText(Copy.you.forgotten, { timeout: 15_000 });
  for (const t of TABLES) expect(page.calls, t).toContain(`DELETE ${t}`);
  for (const t of TABLES) expect(db[PEOPLE["one@cornell.edu"].id][t] || []).toHaveLength(0);
  expect(await local(page, SYNCED)).toEqual(Object.fromEntries(SYNCED.map(k => [k, null])));
});

// ---------- a failed email ----------
for (const [what, status, body, kind] of [["the email limit", 429, { code: 429, error_code: "over_email_send_rate_limit", msg: "Email rate limit exceeded" }, "limit"], ["the sender down", 500, { code: 500, msg: "Error sending magic link email" }, "send"]]) {
  test(`${what}: the sign-in says we can't send emails now, and one capture row tells the owner`, async ({ visitor }) => {
    const page = await world(visitor, { otp: () => ({ status, body }) });
    await page.goto("/#/signin");
    await page.locator("#si-email").fill("one@cornell.edu");
    await page.locator("#si-send").click();
    await expect(page.locator("#main .si-no")).toHaveText("We can't send sign-in emails right now. Try again in an hour.");
    await expect.poll(() => page.events.filter(e => /^signin_email_/.test(e.name)).length).toBe(1);
    const row = page.events.find(e => /^signin_email_/.test(e.name));
    expect(row.name).toBe("signin_email_" + kind);
    expect(row.screen).toBe("signin");
    expect(JSON.stringify(row)).not.toContain("one@cornell.edu");
  });
}
