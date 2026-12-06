// Accounts for everyone (2026-12-02), with CONFIG.ACCOUNTS_ENABLED forced on in the page (an init script, whatever
// web/config.js ships: off). GoTrue and PostgREST are stubbed with page.route: a small in-memory account store per
// person, keyed by the bearer token, so no request reaches Supabase and no email is sent. /api/* is stubbed too (no
// model call). What runs here: the gate on every route and the way back after a code sign-in; the link page (no verify
// on load, one on the press, a spent link); the first sign-in carrying this browser's copy up and a second person
// seeing none of it; Forget's DELETE per table; the email-limit line and its one capture row; a returning session
// kept offline and a refused refresh sent to the sign-in.
import { test, expect, FRONT_ON, pageCopy } from "./fixtures.mjs";

// the copy as the page has it with the flag on: a fresh table with the overlay, never the shared one other specs read
// (pageCopy: and the front door's spelling with FRONT_ON)
const Copy = pageCopy(c => c.withAccounts(c));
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
  page.opened = [];   // the /api/open requests: { auth, body }; page.openAnswer is the reply
  await page.route("**/api/**", r => {
    const req = r.request();
    if (new URL(req.url()).pathname === "/api/open") { page.opened.push({ auth: req.headers()["authorization"] || null, body: req.postDataJSON() }); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(page.openAnswer || { ok: true, projects: [], model: "m", dropped: [] }) }); }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ inferred: [] }) });
  });
  await page.route(/\.supabase\.co\/auth\/v1\//, async r => {
    const req = r.request(), url = new URL(req.url()), p = url.pathname.replace(/^\/auth\/v1\//, "");
    page.calls.push(`${req.method()} auth/${p}`);
    const session = email => { const u = PEOPLE[email]; return { access_token: u.token, refresh_token: "r-" + u.token, expires_in: 3600, token_type: "bearer", user: { id: u.id, email } }; };
    if (p === "otp") { (page.otpRedirects ||= []).push(url.searchParams.get("redirect_to")); const a = otp(req.postDataJSON()); return r.fulfill({ status: a.status, contentType: "application/json", body: JSON.stringify(a.body) }); }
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
    if (["events", "waitlist", "feedback"].includes(table)) { if (table === "events") page.events.push(req.postDataJSON()); if (table === "waitlist") (page.waitlist ||= []).push(req.postDataJSON()); return r.fulfill({ status: 201, body: "" }); }
    const tok = /Bearer (\S+)/.exec(req.headers()["authorization"] || "")[1], who = Object.values(PEOPLE).find(u => u.token === tok);
    page.calls.push(`${m} ${table}`);
    if (page.failRest && page.failRest(table, m)) return r.fulfill({ status: 500, contentType: "application/json", body: "{}" });   // bad Wi-Fi, or the account refusing
    if (!who) return r.fulfill({ status: 401, contentType: "application/json", body: "{}" });
    const rows = ((db[who.id] ||= {})[table] ||= []);
    if (m === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
    if (m === "DELETE") { const role = /role_id=eq\.([^&]+)/.exec(url.search); db[who.id][table] = role ? rows.filter(x => x.role_id !== decodeURIComponent(role[1])) : []; return r.fulfill({ status: 204, body: "" }); }
    const row = req.postDataJSON(), key = table === "hearts" ? x => x.role_id === row.role_id : table === "reads" ? x => x.role_id === row.role_id && x.resume_hash === row.resume_hash : () => true;
    const at = rows.findIndex(key);
    if (at >= 0) rows[at] = { ...rows[at], ...row }; else rows.push(row);
    return r.fulfill({ status: 201, body: "" });
  });
  return page;
}
const hash = page => page.evaluate(() => location.hash);
// The return after a sign-in is read from the hashchange events (e.newURL), not location.hash: a screen may rewrite its
// own address with replaceState once drawn. The event of the sign-in's own address can arrive after the listener is
// set, so the return is the first hash that is not the sign-in's.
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
      await expect.poll(() => page.evaluate(() => window.__hashes.find(h => !h.startsWith("#/signin")) || null), { message: target }).toBe(target);
      await expect(page.locator(".who")).toContainText("one@cornell.edu");
      await expect(page.locator("[data-signout]")).toBeVisible();
    }
  });
}

test("the gate: the door is the sign-in and then Find jobs; About and the sign-in need no session; a session passes at once", async ({ visitor }) => {
  const page = await world(visitor);
  await page.goto("/#/");
  await expect.poll(() => hash(page)).toBe("#/signin");
  await page.goto("/#/about");
  await expect(page.locator("#main h1")).toHaveText(Copy.about.heading);
  await expect(page.locator("#about-privacy")).toContainText(Copy.about.privacyRemove);
  await page.goto("/#/signin");
  await page.evaluate(() => { window.__hashes = []; addEventListener("hashchange", e => window.__hashes.push(new URL(e.newURL).hash)); });
  await codeSignin(page, "one@cornell.edu");
  await expect.poll(() => page.evaluate(() => window.__hashes.find(h => !h.startsWith("#/signin")) || null)).toBe("#/jobs");
  await page.goto("/#/");
  await expect.poll(() => hash(page)).toBe("#/home");
  await page.goto("/#/about");   // away from home first, so the next poll sees the sign-in's own redirect
  await expect(page.locator("#main h1")).toHaveText(Copy.about.heading);
  await page.goto("/#/signin?next=" + encodeURIComponent("https://evil.example/"));
  await expect.poll(() => hash(page)).toBe("#/jobs");
});

test("a returning session: kept while the refresh cannot reach GoTrue; a refused refresh goes to the sign-in with the route kept", async ({ visitor }) => {
  const old = JSON.stringify({ access_token: "tok-one", refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) - 60, uid: PEOPLE["one@cornell.edu"].id, email: "one@cornell.edu" });
  const offline = await world(visitor, { storage: { "maps.session": old }, refresh: r => r.abort("internetdisconnected") });
  await offline.goto("/#/jobs");
  await expect(offline.locator("#main h1")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => offline.calls.includes("POST auth/token")).toBe(true);   // the refresh was tried and could not reach GoTrue
  await offline.waitForTimeout(500);   // a quiet moment: nothing may send the page to the sign-in now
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

test("the link page: a spent link says so and offers a new email; with no next kept it lands on Find jobs", async ({ visitor }) => {
  const used = await world(visitor, { linkUsed: true });
  await used.goto("/signin.html?token_hash=0123456789abcdef0123456789abcdef");
  await used.locator("#sl-go").click();
  await expect(used.locator("#sl-out")).toContainText(S.linkUsed);
  await expect(used.locator("#sl-new")).toHaveAttribute("href", "./#/signin");
  expect(used.calls.filter(c => c === "POST auth/verify")).toHaveLength(1);
  const fresh = await world(visitor);
  await fresh.goto("/signin.html?token_hash=0123456789abcdef0123456789abcdef");
  await fresh.locator("#sl-go").click();
  await fresh.waitForURL(u => u.hash === "#/jobs", { timeout: 20_000 });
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
  await page.route(/\.supabase\.co\/rest\/v1\/resumes/, r => { if (r.request().method() !== "POST") return r.fallback(); page.refused = (page.refused || 0) + 1; return r.fulfill({ status: 500, body: "" }); });
  await page.goto("/#/signin");
  await codeSignin(page, "one@cornell.edu");
  await expect(page.locator(".who")).toContainText("one@cornell.edu");
  await expect.poll(() => page.refused || 0).toBeGreaterThan(0);   // the upload was tried and refused (codeSignin awaits the sync before it leaves)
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
  // the front door's About you asks once first (2026-12-04): before the press it says the account and its email stay;
  // its Forget opens the row whose yes is the account's own
  if (FRONT_ON) {
    await expect(page.locator("#fd-you-kept")).toHaveText(Copy.map.front.you.accountKept);
    await expect(page.locator("#you-forget")).toBeHidden();
    await page.locator("#fd-you-forget").click();
    await expect(page.locator("#fd-forget-q")).toHaveText(Copy.map.front.you.accountAsk);
  }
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

// ---------- changes that have not reached the account (the review of 2026-12-02) ----------
const ONE = PEOPLE["one@cornell.edu"];
const dirty = page => page.evaluate(() => JSON.parse(localStorage.getItem("account.dirty") || "[]"));
const signedInAs = async (page, email) => { await page.goto("/#/signin"); await codeSignin(page, email); await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBe(PEOPLE[email].id); };

test("a heart and a preference that fail to save stay here across reloads, and go up once the account answers", async ({ visitor }) => {
  test.setTimeout(120_000);
  const db = {};
  const page = await world(visitor, { db });
  await signedInAs(page, "one@cornell.edu");
  page.failRest = (t, m) => m === "POST" && (t === "hearts" || t === "user_state");
  await page.goto("/#/role/pmm");
  await page.locator('[data-heart="pmm"]').first().click();
  await page.evaluate(() => window.Prefs.set("explore.level", "senior"));
  await expect.poll(() => dirty(page)).toEqual(expect.arrayContaining(["heart:pmm", "prefs"]));
  await expect.poll(() => page.calls.filter(c => c === "POST hearts").length).toBeGreaterThan(0);
  // a reload with the account still refusing: the account (no heart, no prefs) does not win over the unsent change
  const loads = page.calls.filter(c => c === "GET user_state").length;
  await page.reload();
  await expect.poll(() => page.calls.filter(c => c === "GET user_state").length).toBeGreaterThan(loads);   // the reload's load ran
  await expect.poll(() => page.calls.filter(c => c === "POST hearts").length).toBeGreaterThan(1);   // and the retry was sent
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("hearts")))).toContain("pmm");
  expect(await page.evaluate(() => window.Prefs.get("explore.level"))).toBe("senior");
  expect(await dirty(page)).toEqual(expect.arrayContaining(["heart:pmm", "prefs"]));
  expect((db[ONE.id].hearts || []).length).toBe(0);
  // the account answers again: the next load sends both and the list empties
  page.failRest = null;
  await page.reload();
  await expect.poll(() => dirty(page)).toEqual([]);
  expect(db[ONE.id].hearts.map(h => h.role_id)).toEqual(["pmm"]);
  expect(Object.assign({}, ...db[ONE.id].user_state).prefs).toEqual({ "explore.level": "senior" });
});

test("a heart pressed after the stored token expired is sent with a refreshed one", async ({ visitor }) => {
  const db = {};
  const page = await world(visitor, { db });
  await signedInAs(page, "one@cornell.edu");
  await page.goto("/#/role/pmm");
  await expect(page.locator('[data-heart="pmm"]').first()).toBeVisible({ timeout: 20_000 });
  // an hour later: the token on file is spent (PostgREST refuses it); the refresh gives tok-one again
  await page.evaluate(uid => localStorage.setItem("maps.session", JSON.stringify({ access_token: "tok-spent", refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) - 10, uid, email: "one@cornell.edu" })), ONE.id);
  await page.locator('[data-heart="pmm"]').first().click();
  await expect.poll(() => (db[ONE.id].hearts || []).map(h => h.role_id)).toEqual(["pmm"]);
  expect(page.calls).toContain("POST auth/token");
  await expect.poll(() => dirty(page)).toEqual([]);
});

test("sign-out sends what changed a moment ago before it clears this browser", async ({ visitor }) => {
  const db = {};
  const page = await world(visitor, { db });
  await signedInAs(page, "one@cornell.edu");
  await page.evaluate(() => window.Prefs.set("explore.level", "entry"));
  await page.locator("[data-signout]").click();   // within the 600 ms the push would wait
  await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBeNull();
  expect(Object.assign({}, ...db[ONE.id].user_state).prefs).toEqual({ "explore.level": "entry" });
  expect(await local(page, ["account.prefs", "account.dirty"])).toEqual({ "account.prefs": null, "account.dirty": null });
});

test("sign-out with a change the account refused keeps it for the same person and sends it at their next sign-in", async ({ visitor }) => {
  test.setTimeout(120_000);
  const db = {};
  const page = await world(visitor, { db });
  await signedInAs(page, "one@cornell.edu");
  page.failRest = (t, m) => m === "POST" && t === "user_state";
  await page.evaluate(() => window.Prefs.set("explore.level", "lead"));
  await page.locator("[data-signout]").click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("maps.session"))).toBeNull();
  await expect.poll(() => hash(page)).toMatch(/^#\/signin/);   // every route is the sign-in: nothing of it shows
  // kept, marked with its uid
  expect(await local(page, ["account.uid", "account.dirty"])).toEqual({ "account.uid": ONE.id, "account.dirty": JSON.stringify(["prefs"]) });
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("account.prefs")))).toEqual({ "explore.level": "lead" });
  // the same person signs in again and the account answers: the change goes up and the list empties
  page.failRest = null;
  await codeSignin(page, "one@cornell.edu");
  await expect.poll(() => dirty(page)).toEqual([]);
  expect(Object.assign({}, ...db[ONE.id].user_state).prefs).toEqual({ "explore.level": "lead" });
});

test("a refused change left at sign-out never reaches the next person who signs in here", async ({ visitor }) => {
  const db = {};
  const page = await world(visitor, { db });
  await signedInAs(page, "one@cornell.edu");
  page.failRest = (t, m) => m === "POST" && t === "user_state";
  await page.evaluate(() => window.Prefs.set("explore.level", "lead"));
  await page.locator("[data-signout]").click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("maps.session"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("account.dirty"))).toBe(JSON.stringify(["prefs"]));
  page.failRest = null;
  await codeSignin(page, "two@cornell.edu");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBe(PEOPLE["two@cornell.edu"].id);
  expect(await local(page, ["account.prefs", "account.dirty"])).toEqual({ "account.prefs": null, "account.dirty": null });
  expect(await page.evaluate(() => window.Prefs.get("explore.level"))).toBeNull();
  expect(((db[PEOPLE["two@cornell.edu"].id] || {}).user_state || []).some(r => r.prefs && r.prefs["explore.level"])).toBe(false);
  expect(((db[ONE.id] || {}).user_state || []).some(r => r.prefs && r.prefs["explore.level"])).toBe(false);
});

// ---------- the open flow signed in: no email step ----------
const PROJECTS = [1, 2, 3].map(i => ({ id: `p${i}`, level: i < 3 ? "beginner" : "intermediate", title: `A positioning teardown number ${i}`, ship: "A public page that compares how three freight apps pitch their product.",
  atlas_skills: ["positioning_messaging"], steps: ["Pick three apps.", "Copy each headline.", "Compare them in a table.", "Publish the page."], prompt: "Help me write a positioning teardown of three freight software products.",
  build_with: { kind: "writing", examples: [], tools: [] }, live_on: { place: "linkedin" }, share: { place: "linkedin", how: "Post the page.", post: "I compared three apps." },
  why_role: { text: "Product marketers own positioning.", posting_quote: null }, why_person: { text: "You sold logistics software.", resume_quote: null } }));
test("signed in, the open flow asks no email: five steps, the last finds the projects with the session's address", async ({ visitor }) => {
  test.skip(FRONT_ON, "the front door's three questions replace the open flow's steps (front_door.spec.mjs, which runs with accounts off)");
  test.setTimeout(120_000);
  const page = await world(visitor, { storage: { resume: JSON.stringify(RESUME) } });
  page.openAnswer = { ok: true, projects: PROJECTS, model: "claude-opus-5-5", dropped: [] };
  await signedInAs(page, "one@cornell.edu");
  await page.goto("/#/map?build=1&role=pmm");
  const at = async name => { await expect.poll(() => hash(page)).toBe("#/map/find/" + name); await page.locator(".sp-ask").waitFor(); };
  const counter = n => expect(page.locator(".sp-nav .small")).toHaveText(Copy.fill(Copy.map.flow.stepOf, { n, m: 5 }));
  await at("roles"); await counter(1); await page.click("#sp-go");
  await at("resume"); await counter(2); await page.click("#sp-go");
  await at("tech"); await counter(3); await page.click('[data-tech="no_code"]');
  await at("tools"); await counter(4); await page.click("#sp-go");
  await at("share"); await counter(5);
  await expect(page.locator("#sp-go")).toHaveText(Copy.map.open.find);
  await expect(page.locator("#sp-email")).toHaveCount(0);
  await page.click("#sp-go");
  await expect.poll(() => hash(page)).toMatch(/^#\/map\/projects/);
  await expect(page.locator("#pj-row .pj-card")).toHaveCount(3, { timeout: 30_000 });
  expect(page.opened[0].auth).toBe("Bearer " + ONE.token);
  expect(page.opened[0].body.email).toBe("one@cornell.edu");
  expect((page.waitlist || []).map(w => w.email)).toContain("one@cornell.edu");
  // the email step's address is no step: it lands on one of the five
  await page.goto("/#/map/find/email");
  await expect.poll(() => hash(page)).not.toBe("#/map/find/email");
});

test("a résumé dropped while signed in goes to the account, and a second device shows it and the picked project after sign-in, with no reload", async ({ visitor }) => {
  test.skip(FRONT_ON, "the front door's three questions replace the open flow's steps (front_door.spec.mjs, which runs with accounts off)");
  test.setTimeout(150_000);
  const db = {};
  const a = await world(visitor, { db });
  a.openAnswer = { ok: true, projects: PROJECTS, model: "claude-opus-5-5", dropped: [] };
  await signedInAs(a, "one@cornell.edu");
  // the drop: takeResumeNow's store.set("resume") marks it dirty; pushAccount sends State.saveResume
  await a.goto("/#/you?step=2");
  await a.setInputFiles("#file", { name: "cv.txt", mimeType: "text/plain", buffer: Buffer.from(TEXT) });
  await expect.poll(() => ((db[ONE.id].resumes || [])[0] || {}).text, { timeout: 20_000 }).toBe(TEXT);
  expect(db[ONE.id].resumes[0].name).toBe("cv.txt");
  // the flow, and a project picked
  await a.goto("/#/map?build=1&role=pmm");
  const at = async name => { await expect.poll(() => hash(a)).toBe("#/map/find/" + name); await a.locator(".sp-ask").waitFor(); };
  await at("roles"); await a.click("#sp-go");
  await at("resume"); await a.click("#sp-go");
  await at("tech"); await a.click('[data-tech="no_code"]');
  await at("tools"); await a.click("#sp-go");
  await at("share"); await a.click("#sp-go");
  await expect(a.locator("#pj-row .pj-card")).toHaveCount(3, { timeout: 30_000 });
  await a.locator("#pj-row .pj-card").nth(1).locator("[data-pick]").click();
  await expect.poll(() => hash(a)).toMatch(/^#\/map\/projects\/./);
  const picked = await a.evaluate(() => JSON.parse(localStorage.getItem("open.tree")).pick);
  await expect.poll(() => (Object.assign({}, ...(db[ONE.id].user_state || [])).open_tree || {}).pick, { timeout: 20_000 }).toBe(picked);
  // a second device: nothing here; the sign-in alone brings the account's copy, drawn without a reload
  const b = await world(visitor, { db });
  await b.goto("/#/you");
  await expect(b.locator("#main #si-email")).toBeVisible({ timeout: 20_000 });
  await b.evaluate(() => { window.__samePage = true; });   // gone if anything reloads the page
  await codeSignin(b, "one@cornell.edu");
  await expect.poll(() => hash(b)).toMatch(/^#\/you/);
  await expect(b.locator("#main")).toContainText("cv.txt", { timeout: 20_000 });
  await b.evaluate(() => { location.hash = "#/map"; });
  await expect.poll(() => hash(b)).toMatch(new RegExp("^#/map/projects/" + picked));
  await expect(b.locator("#main h1").first()).toContainText(PROJECTS[1].title);
  expect(await b.evaluate(() => window.__samePage === true)).toBe(true);   // the same page throughout: no reload
});

// ---------- the link opens the page of the origin that asked (2026-12-02, for previews) ----------
test("the email asks for this origin's own link page, and the link page reached on this origin signs in here", async ({ visitor, baseURL }) => {
  const page = await world(visitor);
  await page.goto("/#/jobs");   // the gate: the sign-in, with #/jobs kept as the address to come back to
  await expect.poll(() => hash(page)).toBe("#/signin?next=" + encodeURIComponent("#/jobs"));
  await page.locator("#si-email").fill("one@cornell.edu");
  await page.locator("#si-send").click();
  await expect(page.locator("#main #si-code")).toBeVisible();
  expect(page.otpRedirects).toEqual([new URL("/signin.html", baseURL).href]);
  // the link as the template builds it: {{ .RedirectTo }}?token_hash=…
  await page.goto(page.otpRedirects[0] + "?token_hash=0123456789abcdef0123456789abcdef");
  await page.locator("#sl-go").click();
  await page.waitForURL(u => u.origin === new URL(baseURL).origin && u.pathname === "/" && u.hash === "#/jobs", { timeout: 20_000 });
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("maps.session"))).email).toBe("one@cornell.edu");
});

test("the fallback: a link that lands on the site's address with ?token_hash= is forwarded to the link page, which verifies only on the press", async ({ visitor }) => {
  const page = await world(visitor);
  await page.goto("/?token_hash=0123456789abcdef0123456789abcdef");
  await page.waitForURL(u => u.pathname === "/signin.html" && u.searchParams.get("token_hash") === "0123456789abcdef0123456789abcdef", { timeout: 20_000 });
  await page.waitForLoadState("networkidle");
  expect(page.calls.filter(c => c === "POST auth/verify")).toHaveLength(0);
  await page.locator("#sl-go").click();
  await page.waitForURL(u => u.pathname === "/" && u.hash === "#/jobs", { timeout: 20_000 });
  expect(page.calls.filter(c => c === "POST auth/verify")).toHaveLength(1);
});
