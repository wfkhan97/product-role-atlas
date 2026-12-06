// Accounts for everyone (2026-12-02, CONFIG.ACCOUNTS_ENABLED): the gate's `next` rule (Auth.Gate), the email's link
// (Auth.verifyLink, web/signin.html), the failed-email lines and their log, State.merge over every item the account
// keeps, the requests of the new items and Forget's tables, /api/open's 401 and per-person count, /api/infer's 401,
// the copy overlay, the migration's shape, and the flag shipped off. Nothing reaches the network: every fetch is fake.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, root, realAtlas } from "./_load.mjs";

const authFactory = require(path.join(web, "auth.js"));
const stateFactory = require(path.join(web, "state.js"));
const Copy = require(path.join(web, "copy.js"));
const OpenApi = require(path.join(web, "api", "open.js"));
const InferApi = require(path.join(web, "api", "infer.js"));
const Q = require(path.join(web, "quests.js"));
// the copy as the browser has it with the flag on: a fresh table, the overlay applied
const copyOn = () => { const p = require.resolve(path.join(web, "copy.js")), held = require.cache[p]; delete require.cache[p]; const c = require(p); require.cache[p] = held; return c.withAccounts(c); };
const CopyOn = copyOn();

const CFG = { SUPABASE_URL: "https://x.supabase.co/", SUPABASE_PUBLISHABLE_KEY: "pk", ACCOUNTS_ENABLED: true };
const UID = "11111111-aaaa-4aaa-8aaa-111111111111", UID2 = "22222222-bbbb-4bbb-8bbb-222222222222";
const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const b64url = o => Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = payload => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.sig`;
const TOKEN = jwt({ sub: UID, email: "student@example.com", exp: NOW / 1000 + 3600, role: "authenticated" });
const SESSION = { access_token: "tok", refresh_token: "r", expires_at: 9999999999, uid: UID, email: "a@b.co" };
const memStorage = () => { const m = {}; return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => typeof body === "string" ? body : JSON.stringify(body), json: async () => typeof body === "string" ? JSON.parse(body) : body });
function makeAuth(answer, opts = {}) {
  const calls = [], storage = opts.storage || memStorage(), failures = [];
  const A = authFactory({ fetch: async (url, init = {}) => { calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null }); return answer(url, init); }, config: () => CFG, storage: () => storage, now: () => opts.now || NOW, copy: () => opts.copy || CopyOn, onEmailFailure: (...a) => failures.push(a) });
  return { A, calls, storage, failures };
}

// ---------- the gate's `next` ----------
test("Gate.nextOf takes an in-app hash of any route, bounded, and nothing else; signinHash and landing round-trip it", () => {
  const G = authFactory({}).Gate;
  for (const h of ["#/home", "#/jobs", "#/skills?field=marketing&q=pm", "#/role/pmm", "#/role/pmm/fit", "#/role/product.pm/course", "#/field/marketing", "#/field/marketing/event",
    "#/network", "#/you?step=3", "#/explore", "#/about", "#/classes", "#/professor/jane-doe", "#/play/know-the-role", "#/map", "#/map/find/roles", "#/map/projects/p1/build", "#/map?build=1&role=tech.software_engineer"]) {
    assert.equal(G.nextOf(h), h, h);
    assert.equal(G.landing(new URLSearchParams(G.signinHash(h).split("?").slice(1).join("?")).get("next")), h, "round trip " + h);
  }
  for (const h of ["", null, undefined, "#/", "#", "#/signin", "#/signin?next=%23%2Fhome", "https://evil.example/#/home", "javascript:alert(1)", "#/home#access_token=x", "#/map?token_hash=abc",
    "#/x?q=<script>", "#//evil.example", "#/home\nx", "#/" + "a".repeat(600), "/#/home", "#/home?x=\"y\""]) {
    assert.equal(G.nextOf(h), null, JSON.stringify(h));
    assert.equal(G.signinHash(h), "#/signin");
    assert.equal(G.landing(h), "#/jobs");
  }
  assert.equal(G.nextOf("#/" + "a".repeat(510)), "#/" + "a".repeat(510), "512 characters at most");
  assert.ok(G.open("signin") && G.open("about") && !G.open("home") && !G.open("map") && !G.open("door"));
});

test("rememberNext keeps the address for an hour, once; takeNext validates it again", () => {
  const storage = memStorage(); let now = NOW;
  const A = authFactory({ storage: () => storage, now: () => now });
  A.rememberNext("#/role/pmm/fit");
  assert.equal(A.takeNext(), "#/role/pmm/fit");
  assert.equal(A.takeNext(), null, "taken once");
  A.rememberNext("#/jobs"); now += 61 * 60 * 1000;
  assert.equal(A.takeNext(), null, "older than the hour: home");
  A.rememberNext("javascript:alert(1)"); assert.equal(storage.getItem(A.NEXT_KEY), null);
  storage.setItem(A.NEXT_KEY, JSON.stringify({ next: "https://evil.example", at: NOW })); now = NOW;
  assert.equal(A.takeNext(), null, "a hand-written value is read through the same rule");
});

// ---------- the email's link ----------
test("verifyLink posts the token hash with type email, keeps the session, and reads a spent link as used", async () => {
  const ok = makeAuth(async () => reply(200, { access_token: TOKEN, refresh_token: "ref", expires_in: 3600, user: { id: UID, email: "student@example.com" } }));
  const r = await ok.A.verifyLink("pkce_0123456789abcdef0123456789abcdef");
  assert.equal(r.ok, true); assert.equal(r.session.uid, UID); assert.equal(r.session.email, "student@example.com");
  assert.equal(ok.calls.length, 1);
  assert.equal(ok.calls[0].url, "https://x.supabase.co/auth/v1/verify");
  assert.equal(ok.calls[0].init.method, "POST");
  assert.deepEqual(ok.calls[0].body, { type: "email", token_hash: "pkce_0123456789abcdef0123456789abcdef" }, "the token hash and its type, nothing else (GoTrue refuses an email beside a token_hash)");
  assert.equal(JSON.parse(ok.storage.getItem("maps.session")).uid, UID, "kept where the app reads it");
  const used = makeAuth(async () => reply(403, { code: 403, error_code: "otp_expired", msg: "Email link is invalid or has expired" }));
  assert.deepEqual(await used.A.verifyLink("0123456789abcdef0123456789abcdef"), { ok: false, used: true, message: CopyOn.signin.linkUsed });
  assert.equal(used.storage.getItem("maps.session"), null);
  const bad = makeAuth(async () => reply(200, {}));
  for (const t of ["", "short", "has space in it 0123456789", "<script>0123456789abcdef</script>"]) assert.equal((await bad.A.verifyLink(t)).used, true, t);
  assert.equal(bad.calls.length, 0, "a malformed hash sends nothing");
  assert.equal((await makeAuth(async () => reply(500, "boom")).A.verifyLink("0123456789abcdef0123456789abcdef")).message, CopyOn.signin.serviceFailed);
  assert.equal((await makeAuth(async () => { throw new TypeError("offline"); }).A.verifyLink("0123456789abcdef0123456789abcdef")).message, CopyOn.signin.failed);
});

test("both sends ask for the link page of the origin that asked: a preview's email opens the preview", async () => {
  const PREVIEW = { origin: "https://gradbuddy-atlas-git-feat-accounts-wk332.vercel.app", pathname: "/", search: "?x=1", hash: "#/signin?next=%23%2Fjobs" };
  const calls = [];
  const A = authFactory({ fetch: async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return reply(200, {}); }, config: () => CFG, storage: () => memStorage(), now: () => NOW, copy: () => CopyOn, location: () => PREVIEW });
  await A.sendCode("a@b.co"); await A.sendLink("a@b.co");
  for (const c of calls) {
    const u = new URL(c.url);
    assert.equal(u.origin + u.pathname, "https://x.supabase.co/auth/v1/otp");
    assert.equal(u.searchParams.get("redirect_to"), "https://gradbuddy-atlas-git-feat-accounts-wk332.vercel.app/signin.html", "no query and no hash: the template appends ?token_hash=");
  }
  assert.deepEqual(calls.map(c => c.body.create_user), [true, false], "the invited send keeps create_user false");
  assert.equal(A.redirectTo({ origin: "https://gradbuddy.dev", pathname: "/" }), "https://gradbuddy.dev/signin.html");
  assert.equal(A.redirectTo({ origin: "http://localhost:8787", pathname: "/sub/index.html" }), "http://localhost:8787/sub/signin.html");
});

test("index.html forwards a ?token_hash= landing (GoTrue fell back to the site's address) to signin.html and verifies nothing", () => {
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8");
  const s = html.match(/<script>([^<]*token_hash[^<]*)<\/script>/);
  assert.ok(s, "the forward is an inline script of index.html");
  assert.ok(html.indexOf(s[0]) < html.indexOf("<script src="), "before any other script");
  assert.ok(!/fetch|verify|Auth\./.test(s[1]), "nothing but the forward");
  // run it against a fake location
  const run = search => { let to = null; new Function("location", s[1])({ search, replace: u => { to = u; } }); return to; };
  assert.equal(run("?token_hash=abc123abc123abc123"), "signin.html?token_hash=abc123abc123abc123");
  assert.equal(run("?x=1&token_hash=abc"), "signin.html?x=1&token_hash=abc");
  assert.equal(run(""), null); assert.equal(run("?next=x"), null);
});

test("the link page calls nothing on load: verifyLink runs only in the button's handler", () => {
  const src = fs.readFileSync(path.join(web, "signin.js"), "utf8");
  const handler = src.indexOf("btn.onclick = async () => {"), call = src.indexOf("Auth.verifyLink(");
  assert.ok(handler > 0 && call > handler, "the one verify call sits inside the click handler");
  assert.equal(src.split("verifyLink(").length - 1, 1);
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(src), "no request of its own");
  const html = fs.readFileSync(path.join(web, "signin.html"), "utf8");
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(scripts, ["config.js", "copy.js", "auth.js", "signin.js"], "no capture, no app: nothing that could post on load");
});

// ---------- a failed email ----------
test("a failed send: GoTrue's rate answers and a 5xx read as the one line, and the log gets the kind, never the address", async () => {
  const LINE = "We can't send sign-in emails right now. Try again in an hour.";
  assert.equal(CopyOn.signin.rateLimited, LINE); assert.equal(CopyOn.signin.sendDown, LINE);
  const cases = [
    [429, { code: 429, error_code: "over_email_send_rate_limit", msg: "Email rate limit exceeded" }, "limit", LINE],
    [500, { code: 500, error_code: "unexpected_failure", msg: "Error sending magic link email" }, "send", LINE],
    [502, "Bad gateway", "send", LINE],
    [429, { msg: "For security purposes, you can only request this after 42 seconds." }, "limit", "Too many emails in a short time. Try again in 42 seconds."],
    [422, { msg: "Signups not allowed for otp" }, null, CopyOn.signin.codeRefused],
  ];
  for (const [status, body, kind, line] of cases) {
    const { A, failures } = makeAuth(async () => reply(status, body));
    assert.deepEqual(await A.sendCode("student@example.com"), { ok: false, message: line }, JSON.stringify(body));
    assert.deepEqual(failures, kind ? [[kind]] : [], "one log call, the kind alone");
    const l = makeAuth(async () => reply(status, body));
    const r = await l.A.sendLink("student@example.com");
    if (kind) assert.equal(r.message, line);
    assert.deepEqual(l.failures, kind ? [[kind]] : []);
  }
  const net = makeAuth(async () => { throw new TypeError("offline"); });
  await net.A.sendCode("a@b.co"); assert.deepEqual(net.failures, [], "a network failure is the person's connection: not logged");
  // flag off: the words of before (the overlay is not applied)
  assert.equal(Copy.signin.sendDown, Copy.signin.serviceFailed);
  assert.equal(Copy.signin.rateLimited, "Too many emails sent. Try again in an hour.");
});

test("the log is a capture event whose name the closed list and the table's shape take", () => {
  const C = require(path.join(web, "capture.js"))({});
  for (const n of ["signin_email_limit", "signin_email_send"]) { assert.ok(C.EVENTS.has(n), n); assert.match(n, /^[a-z][a-z0-9_]{1,39}$/); }
  const src = fs.readFileSync(path.join(web, "auth.js"), "utf8");
  assert.match(src, /onEmailFailure: kind => \{ if \(root\.Capture && \(root\.CONFIG \|\| \{\}\)\.ACCOUNTS_ENABLED\) root\.Capture\.event\("signin_email_" \+ kind, \{ screen: "signin" \}\); \}/, "only with accounts on, with the screen and no address");
});

// ---------- State: the merge, the new items, Forget ----------
const RESUME = { text: "Led the launch of a payments product. ".repeat(20), name: "cv.pdf", words: 140, hash: "b".repeat(64), inferred: [{ id: "payments", line: "Led the launch", why: "x" }], aiRead: true };
const TREE = (cards, extra = {}) => ({ email: "a@b.co", map: { role: { id: "pmm", label: "PMM" }, tree: { nodes: [] } }, roles: ["pmm"], cards: cards.map(id => ({ id, title: "T " + id })), mine: {}, pick: null, seen: [], ...extra });
test("merge at a first sign-in: every item, the browser's wins where set, unions where the owner said, and `up` lists what goes up", () => {
  const S = stateFactory({});
  const local = {
    you: { where: "business", stage: "looking", fields: ["marketing"] }, hearts: ["pmm", "fpa"], resume: RESUME,
    flow: { v: 2, roles: ["pmm"], tech: "no_code", email: "a@b.co" }, tree: TREE(["c1", "c2", "c3"], { mine: { c1: { choice: "start" } }, seen: ["Old A"] }),
    guide: { home: 1, jobs: 1 }, steps: { c1: [true, false] }, prefs: { "explore.level": "entry" },
  };
  const remote = {
    you: { where: "tech", stage: null, fields: [] }, hearts: ["cfo", "fpa"], resume: { ...RESUME, text: "An older résumé text that is long enough to count here.", hash: "c".repeat(64) },
    flow: { roles: ["cfo"] }, tree: TREE(["c1", "c2", "c3"], { mine: { c1: { choice: "skip" }, c2: { choice: "shipped" }, zz: { choice: "start" } }, pick: "c2", seen: ["Old B"] }),
    guide: { home: 2, skills: 1 }, steps: { c9: [true] }, prefs: { "explore.level": "senior", "jobs.sort": "newest" },
  };
  const m = S.merge(local, remote);
  assert.deepEqual(m.you, local.you);
  assert.deepEqual(m.hearts, ["cfo", "fpa", "pmm"]);
  assert.equal(m.resume.text, RESUME.text, "the résumé on this browser wins");
  assert.deepEqual(m.flow, local.flow, "the flow as the browser holds it, its version field too");
  assert.deepEqual(m.tree.cards.map(c => c.id), ["c1", "c2", "c3"], "the browser's projects");
  assert.deepEqual(m.tree.mine, { c1: { choice: "start" }, c2: { choice: "shipped" } }, "the account's marks fill the same cards' gaps; the browser's mark wins; a mark for no card here is dropped");
  assert.equal(m.tree.pick, "c2", "the account's pick when the browser has none");
  assert.deepEqual(m.tree.seen, ["Old B", "Old A"]);
  assert.deepEqual(m.guide, { home: 2, skills: 1, jobs: 1 }, "a union, the higher version wins");
  assert.deepEqual(m.steps, { c9: [true], c1: [true, false] });
  assert.deepEqual(m.prefs, { "explore.level": "entry", "jobs.sort": "newest" });
  assert.deepEqual(m.up.you, local.you); assert.deepEqual(m.up.hearts, ["pmm"]);
  assert.equal(m.up.resume.text, RESUME.text);
  for (const k of ["flow", "tree", "guide", "steps", "prefs"]) assert.ok(m.up[k], k);
  // nothing local: the account's, and nothing goes up
  const fresh = S.merge({}, remote);
  assert.deepEqual(fresh.you, remote.you); assert.equal(fresh.resume.hash, "c".repeat(64)); assert.deepEqual(fresh.flow, remote.flow); assert.deepEqual(fresh.tree, remote.tree);
  assert.deepEqual(fresh.up, { you: null, hearts: [], resume: null, flow: null, tree: null, guide: null, steps: null, prefs: null });
  // the same on both sides: nothing goes up twice
  const again = S.merge(m, { ...m });
  assert.deepEqual(again.up, { you: null, hearts: [], resume: null, flow: null, tree: null, guide: null, steps: null, prefs: null });
});

test("merge with this account's cache on the browser: the account wins whole and nothing goes up", () => {
  const S = stateFactory({});
  const m = S.merge({ you: { where: "business" }, hearts: ["pmm"], resume: RESUME }, { you: null, hearts: ["cfo"], resume: null, flow: null, tree: null, guide: {}, steps: {}, prefs: {} }, { cache: true });
  assert.deepEqual([m.you, m.hearts, m.resume, m.flow, m.tree], [null, ["cfo"], null, null, null]);
  assert.ok(Object.values(m.up).every(v => v === null || (Array.isArray(v) && !v.length)));
});

function makeState(answer) {
  const calls = [];
  const S = stateFactory({ fetch: async (url, init = {}) => { calls.push({ url: url.replace("https://x.supabase.co/rest/v1/", ""), method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : null }); return answer ? answer(url, init) : { ok: true, json: async () => [] }; }, config: () => CFG, crypto: () => globalThis.crypto });
  return { S, calls };
}
test("the new items go up with the person's token, bounded; the résumé's row holds its text until Forget", async () => {
  const { S, calls } = makeState();
  assert.equal(await S.saveResume(SESSION, RESUME), true);
  assert.equal(calls[0].url, "resumes?on_conflict=user_id"); assert.equal(calls[0].headers.Authorization, "Bearer tok");
  assert.deepEqual(Object.keys(calls[0].body).sort(), ["ai_read", "inferred", "name", "resume_hash", "text", "updated_at", "user_id", "words"]);
  assert.equal(calls[0].body.text, RESUME.text);
  assert.equal(await S.saveResume(SESSION, { ...RESUME, text: "x".repeat(S.TEXT_MAX + 1) }), false, "over the table's bound: nothing sent");
  assert.equal(await S.saveResume(SESSION, null), true); assert.deepEqual([calls[1].method, calls[1].url], ["DELETE", `resumes?user_id=eq.${UID}`]);
  assert.equal(await S.saveItem(SESSION, "flow", { v: 3, roles: ["pmm"], anything: { kept: true } }), true);
  assert.deepEqual(calls[2].body.open_flow, { v: 3, roles: ["pmm"], anything: { kept: true } }, "opaque: as the browser holds it");
  assert.equal(calls[2].url, "user_state?on_conflict=user_id");
  assert.equal(await S.saveItem(SESSION, "tree", TREE(["c1"])), true); assert.ok(calls[3].body.open_tree.map);
  assert.equal(await S.saveItem(SESSION, "tree", { map: {}, big: "x".repeat(1000000) }), false, "a tree over the bound is not sent");
  assert.equal(await S.saveItem(SESSION, "guide", { home: 1, "Bad Key": 2, jobs: "x" }), true); assert.deepEqual(calls[4].body.guide_seen, { home: 1 });
  assert.equal(await S.saveItem(SESSION, "nope", 1), false);
  assert.equal(await S.saveItem(null, "flow", {}), false);
  assert.equal(calls.length, 5);
});

test("savePref: keys by the rule, small values, one object; load hands the prefs back", async () => {
  const st = { open_flow: { roles: ["pmm"] }, open_tree: TREE(["c1"]), guide_seen: { home: 1 }, project_steps: { c1: [true] }, prefs: { "explore.level": "entry", "Bad": 1 } };
  const { S, calls } = makeState(async (url, init) => init.method === "GET" ? { ok: true, json: async () => (/user_state/.test(url) ? [st] : /resumes/.test(url) ? [{ text: RESUME.text, name: "cv.pdf", words: 140, resume_hash: "b".repeat(64), inferred: [], ai_read: true }] : []) } : { ok: true });
  const got = await S.load(SESSION);
  assert.deepEqual(got.prefs, { "explore.level": "entry" });
  assert.deepEqual([got.flow, got.guide, got.steps], [st.open_flow, { home: 1 }, { c1: [true] }]);
  assert.equal(got.resume.text, RESUME.text); assert.equal(got.resume.aiRead, true);
  assert.ok(calls.slice(0, 5).every(c => c.method === "GET" && c.url.includes(`user_id=eq.${UID}`)));
  assert.equal(await S.savePref(SESSION, "explore.level", "senior"), true);
  assert.deepEqual(calls.at(-1).body.prefs, { "explore.level": "senior" });
  assert.equal(await S.savePref(SESSION, "jobs.sort", "newest"), true);
  assert.deepEqual(calls.at(-1).body.prefs, { "explore.level": "senior", "jobs.sort": "newest" });
  for (const k of ["", "Explore", "a b", "x.y.z.w", "1abc", "a".repeat(30)]) assert.equal(await S.savePref(SESSION, k, 1), false, k);
  assert.equal(await S.savePref(SESSION, "big", "x".repeat(3000)), false);
  assert.equal(await S.savePref(SESSION, "jobs.sort", null), true); assert.deepEqual(calls.at(-1).body.prefs, { "explore.level": "senior" });
  assert.deepEqual(S.prefs(), { "explore.level": "senior" });
  // one failed read: null, so the browser keeps its copy
  const half = makeState(async url => /user_state/.test(url) ? { ok: false, status: 500 } : { ok: true, json: async () => [] });
  assert.equal(await half.S.load(SESSION), null);
});

test("Forget deletes the person's rows in every table, the résumé's included", async () => {
  const { S, calls } = makeState(async () => ({ ok: true }));
  // Find jobs' two tables (2026-12-02_jobs_tracking.sql) are on the list; Forget asks them only with JOBS_TRACK_ENABLED on
  // (tests/web/jobs_track.test.mjs), so before that migration a DELETE on a table that is not there cannot fail Forget
  assert.deepEqual(S.TABLES, ["reads", "hearts", "profiles", "resumes", "user_state", "job_marks", "job_visits"]);
  assert.equal(await S.forget(SESSION), true);
  const base = S.TABLES.filter(t => !S.JOB_TABLES.includes(t));
  assert.deepEqual(calls.map(c => [c.method, c.url]), base.map(t => ["DELETE", `${t}?user_id=eq.${UID}`]));
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-02_accounts.sql"), "utf8") + fs.readFileSync(path.join(root, "pipeline", "sql", "2026-11-05_state.sql"), "utf8") + fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-02_jobs_tracking.sql"), "utf8");
  for (const t of S.TABLES) assert.match(sql, new RegExp(`create table if not exists public\\.${t} \\(`), `${t} is a table of the three migrations`);
  const one = makeState(async url => /user_state/.test(url) ? { ok: false, status: 500 } : { ok: true });
  assert.equal(await one.S.forget(SESSION), false, "one table refused: Forget says it did not go through");
});

// ---------- the migration ----------
test("the migration: additive, safe twice, every new table under row-level security for the person's own rows, nothing for anon", () => {
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-02_accounts.sql"), "utf8");
  const code = sql.replace(/--[^\n]*/g, "");
  assert.ok(!/\bdrop\s+(table|column)\b|\balter\s+table\s+\S+\s+(drop|alter)\b|\btruncate\b|\bdelete\s+from\b/i.test(code), "nothing dropped or rewritten");
  for (const t of ["resumes", "user_state"]) {
    assert.match(code, new RegExp(`create table if not exists public\\.${t} \\(\\s*user_id uuid primary key references auth\\.users \\(id\\) on delete cascade`));
    assert.match(code, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(code, new RegExp(`drop policy if exists "${t}: own" on public\\.${t};\\ncreate policy "${t}: own" on public\\.${t} for all to authenticated using \\(user_id = auth\\.uid\\(\\)\\) with check \\(user_id = auth\\.uid\\(\\)\\)`));
  }
  assert.match(code, /revoke all on public\.resumes, public\.user_state from anon;/);
  assert.match(code, /grant select, insert, update, delete on public\.resumes, public\.user_state to authenticated;/);
  assert.ok(!/to anon|grant[^;]*anon/i.test(code.replace(/revoke all[^;]*;/g, "")), "no grant to anon");
  assert.ok(![...code.matchAll(/(create|drop) policy[^;]* on public\.(\w+)/g)].some(m => !["resumes", "user_state"].includes(m[2])), "policies on the new tables only");
  assert.match(code, /char_length\(text\) between 1 and 100000/);
  for (const c of ["open_flow", "open_tree", "guide_seen", "project_steps", "prefs"]) assert.match(code, new RegExp(`pg_column_size\\(${c}\\) <=`), c);
  assert.match(code, /comment on table public\.profiles/); assert.match(code, /comment on table public\.reads/);
});

// ---------- /api/open with accounts on: the session and the count per person ----------
const OPEN_KIT = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [{ name: "WriterOne", url: "https://example.com/w", checked: "2026-11-27" }] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all", default: true, note: "A post.", url: "https://www.linkedin.com", checked: "2026-11-27" }], portfolio_hosts: [] };
const RESUME_TEXT = fs.readFileSync(path.join(root, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const GOOD = (over = {}) => ({ level: "beginner", title: "A positioning teardown of three freight apps", ship: "A public page that compares the positioning of three freight apps.", atlas_skills: ["positioning_messaging"],
  steps: ["Pick three apps your old customers used.", "Copy each home page headline and pitch.", "Ask the assistant to compare them in a table.", "Publish the page and share the link."],
  prompt: "Help me write a positioning teardown of three freight software products. Compare their headlines and the proof each offers.", build_with: { kind: "writing", examples: ["WriterOne"] }, live_on: { place: "linkedin" },
  share: { place: "linkedin", how: "Post the page with one screenshot.", post: "I compared three freight apps. Here is what I learned." }, why_role: { text: "Product marketers own positioning." }, why_person: { text: "You sold logistics software.", resume_quote: "" }, ...over });
const A = realAtlas();
function openWorld(users) {
  const objects = {}, calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push([init.method || "GET", url]);
    if (/\/auth\/v1\/user$/.test(url)) { const tok = /Bearer (\S+)/.exec((init.headers || {}).authorization || "")[1]; const u = users[tok]; return u ? { ok: true, status: 200, json: async () => u } : { ok: false, status: 401, json: async () => ({}) }; }
    const m = /\/storage\/v1\/object\/maps\/(.+)$/.exec(url);
    if (!m) return { ok: false, status: 500 };
    if (!init.method) return objects[m[1]] ? { ok: true, status: 200, json: async () => objects[m[1]] } : { ok: false, status: 404 };
    objects[m[1]] = JSON.parse(init.body); return { ok: true, status: 200 };
  };
  return { objects, calls, fetchImpl };
}
const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } });
const openRun = async (w, d, headers = {}, body = { text: RESUME_TEXT, roles: ["pmm"], tech: "no_code" }) => { const r = res(); await OpenApi.handler({ method: "POST", headers: { host: "h", "x-real-ip": "203.0.113.7", ...headers }, body }, r, d); return r; };
function openDeps(w, extra = {}) {
  const d = { fetchImpl: w.fetchImpl, cfg: { url: "https://x.supabase.co", key: "pk" }, key: "svc", apiKey: "ak", enabled: true, accounts: true, kit: OPEN_KIT, A, standards: null, caps: { email: 4, ip: 8, day: 150, user: 3 }, asked: [], ...extra };
  d.call = extra.call || (async input => { d.asked.push(input); return { answer: { projects: [GOOD()] }, model: "m", usage: {}, stop: "end_turn" }; });
  return d;
}
const USERS = { t1: { id: UID, email: "one@school.edu" }, t2: { id: UID2, email: "two@school.edu" } };

test("/api/open with accounts on: 401 without a session GoTrue knows, and nothing counts or asks", async () => {
  const w = openWorld(USERS), d = openDeps(w);
  for (const h of [{}, { authorization: "Bearer nope" }, { authorization: "Basic t1" }]) {
    const r = await openRun(w, d, h);
    assert.deepEqual([r.statusCode, r.body.error], [401, "no_session"], JSON.stringify(h));
  }
  assert.equal(d.asked.length, 0);
  assert.ok(!w.calls.some(([, u]) => /storage/.test(u)), "no count read or written");
  const r = await openRun(w, d, { authorization: "Bearer t1" });
  assert.equal(r.statusCode, 200, "no email in the body: the session's address stands in");
  const down = openWorld(USERS); down.fetchImpl = async () => { throw new Error("gotrue down"); };
  assert.deepEqual((await openRun(down, openDeps(down), { authorization: "Bearer t1" })).body, { error: "upstream" });
});

test("/api/open with accounts on counts per person: the cap is the person's, another person still writes, a failure gives it back, the day's cap holds", async () => {
  const w = openWorld(USERS), d = openDeps(w);
  for (let i = 0; i < 3; i++) assert.equal((await openRun(w, d, { authorization: "Bearer t1" })).statusCode, 200);
  const r = await openRun(w, d, { authorization: "Bearer t1" });
  assert.deepEqual([r.statusCode, r.body.error, r.body.scope], [429, "rate_limited", "user"]);
  assert.equal((await openRun(w, d, { authorization: "Bearer t2" })).statusCode, 200, "another person on the same network address still writes");
  const U1 = `open/user/${OpenApi.hash(UID)}.json`;
  assert.equal(w.objects[U1].n, 3);
  assert.ok(!Object.keys(w.objects).some(k => /open\/(email|ip)\//.test(k)), "no email or network count with accounts on");
  // a failed write gives the person's count back; the day's stays
  const f = openWorld(USERS), fd = openDeps(f, { call: async () => { throw Object.assign(new Error("anthropic 529"), { status: 529 }); } });
  assert.equal((await openRun(f, fd, { authorization: "Bearer t1" })).statusCode, 502);
  assert.deepEqual([f.objects[U1].n, f.objects["open/day.json"].n], [0, 1]);
  // the day's cap
  const g = openWorld(USERS), gd = openDeps(g, { caps: { email: 4, ip: 8, day: 1, user: 3 } });
  assert.equal((await openRun(g, gd, { authorization: "Bearer t1" })).statusCode, 200);
  assert.deepEqual((await openRun(g, gd, { authorization: "Bearer t2" })).body.scope, "day");
  // the person's cap: its own variable, else the email cap's value
  assert.equal(OpenApi.userCap({}), 4); assert.equal(OpenApi.userCap({ OPEN_QUESTS_EMAIL_CAP: "8" }), 8); assert.equal(OpenApi.userCap({ OPEN_QUESTS_EMAIL_CAP: "8", OPEN_QUESTS_USER_CAP: "5" }), 5);
  assert.deepEqual(OpenApi.scopes({ uid: UID }).map(s => s[0]), ["user", "day"]);
  assert.deepEqual(OpenApi.scopes({ email: "a@b.co", ip: "1.2.3.4" }).map(s => s[0]), ["email", "ip", "day"]);
});

test("/api/open with accounts off is as before: no session asked, the email required, the three counts", async () => {
  const w = openWorld(USERS), d = openDeps(w, { accounts: false });
  assert.deepEqual((await openRun(w, d)).body, { error: "email_required" });
  assert.equal((await openRun(w, d, {}, { email: "x@school.edu", text: RESUME_TEXT, roles: ["pmm"], tech: "no_code" })).statusCode, 200);
  assert.ok(!w.calls.some(([, u]) => /auth\/v1\/user/.test(u)));
  assert.ok(Object.keys(w.objects).some(k => /open\/email\//.test(k)) && Object.keys(w.objects).some(k => /open\/ip\//.test(k)));
});

test("/api/infer with accounts on: 401 without a session, the model never asked; off, no session asked", async () => {
  const run = async (headers, deps) => { const r = res(); await InferApi.handler({ method: "POST", headers: { host: "h", ...headers }, body: { text: "x".repeat(100), found: [], set: "both" } }, r, deps); return r; };
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push(url); return /\/auth\/v1\/user$/.test(url) && /Bearer good/.test(init.headers.authorization) ? { ok: true, status: 200, json: async () => ({ id: UID }) } : { ok: false, status: 401, json: async () => ({}) }; };
  const d = { accounts: true, apiKey: "ak", fetchImpl, cfg: { url: "https://x.supabase.co", key: "pk" } };
  assert.deepEqual([(await run({}, d)).statusCode, (await run({ authorization: "Bearer bad" }, d)).statusCode], [401, 401]);
  assert.ok(seen.every(u => /auth\/v1\/user$/.test(u)), "GoTrue alone: no model call");
  assert.equal((await run({}, { ...d, accounts: false, apiKey: "" })).statusCode, 503, "off: as before (no key here)");
  // the functions read the flag from the config file they are given (web/config.js by default): both values, from a
  // copy of the real file with the one line set, so the flip PR changes no test
  const Tree = require(path.join(web, "api", "tree.js"));
  const real = fs.readFileSync(path.join(web, "config.js"), "utf8"), dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "acc-"));
  assert.match(real, /^\s*ACCOUNTS_ENABLED: (true|false),$/m, "config.js names the flag as a plain boolean");
  for (const v of [true, false]) {
    const f = path.join(dir, `config-${v}.js`);
    fs.writeFileSync(f, real.replace(/^(\s*)ACCOUNTS_ENABLED: (true|false),$/m, `$1ACCOUNTS_ENABLED: ${v},`));
    assert.equal(InferApi.accountsOn(f), v, `infer reads ${v}`);
    assert.equal(Tree.accountsOn(f), v, `open (through tree.js) reads ${v}`);
  }
  assert.equal(InferApi.accountsOn(path.join(dir, "missing.js")), false, "no file: off");
});

test("signed in, the open flow has no email step, and its steps, missing and firstMissing agree; off, as before", () => {
  const { OpenFlow } = require(path.join(web, "app.js"));
  assert.deepEqual(OpenFlow.steps(true, true), ["roles", "resume", "tech", "tools", "share"]);
  assert.deepEqual(OpenFlow.steps(false, true), ["roles", "resume"]);
  assert.deepEqual(OpenFlow.steps(true), ["roles", "resume", "tech", "tools", "share", "email"], "no session: unchanged");
  assert.deepEqual(OpenFlow.steps(false, false), ["roles", "resume", "email"]);
  const done = { roles: ["pmm"], resume: true, tech: "no_code", email: "" };
  assert.equal(OpenFlow.firstMissing(OpenFlow.steps(true, true), done), null, "no email asked when signed in");
  assert.equal(OpenFlow.firstMissing(OpenFlow.steps(true, false), done), "email", "the email still asked without a session");
  assert.equal(OpenFlow.firstMissing(OpenFlow.steps(true, true), { ...done, tech: null }), "tech");
});

test("app.js: unsent changes are a dirty list kept across reloads, cleared item by item on a true save, laid over the account's copy", () => {
  const src = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(src, /const DIRTY_KEY = "account\.dirty"/);
  assert.match(src, /if \(cache\) keepDirty\(m\);/, "cache mode keeps this browser's value for every dirty item");
  assert.match(src, /items\.forEach\(\(i, n\) => \{ if \(done\[n\] === true && \(dirtySeq\[i\] \|\| 0\) === seq\[i\]\) cleanDirty\(i\); \}\);/, "only a true save clears, and not a change made meanwhile");
  // (Find jobs' unsent marks, jobs.marks.pending, go with the list: tests/web/jobs_track.test.mjs)
  assert.match(src, /if \(!keepUnsent\) \{ rawDrop\(ACCOUNT_UID_KEY\); rawDrop\(DIRTY_KEY\);[^}]*\}/, "clearLocal(true) clears the list unless a sign-out keeps unsent changes");
  // (with Find jobs' unsent marks flushed in the same race: flushes holds pushAccount and trackResume)
  assert.match(src, /flushes\.push\(pushAccount\(\)\.catch\(\(\) => false\)\);[\s\S]{0,200}await Promise\.race\(\[Promise\.all\(flushes\), new Promise\(r => setTimeout\(\(\) => r\(false\), FLUSH_MS\)\)\]\)/, "sign-out flushes first, bounded");
});

// ---------- the copy and the flag ----------
test("the accounts lines replace every promise that the résumé is never stored, only with the flag on", () => {
  const keys = Object.keys(Copy.accounts.over);
  for (const p of keys) { const v = p.split(".").reduce((o, k) => o && o[k], Copy); assert.equal(typeof v, "string", p); }
  for (const p of ["you.forgetLine", "you.startOverAsk", "map.open.projects.kept", "map.open.picked.gone"]) assert.ok(keys.includes(p), p);
  // the privacy lines left every screen but About (owner, 2026-12-05), and About's Privacy part has no flag condition:
  // the accounts table replaces none of them, and the lines it used to replace are gone
  for (const p of ["door.privacy", "you.savedLine", "skills.resume.privacy", "about.privacyEmail", "about.privacySaved", "map.open.keeps", "map.open.keepsQuests", "map.open.kept", "map.open.keptQuests", "map.open.picked.stepsNote", "heart.kept"]) assert.ok(!keys.includes(p), p);
  for (const p of ["door.privacy", "you.savedLine", "skills.resume.privacy", "about.privacySaved", "map.open.keeps", "map.open.keepsQuests", "map.open.kept", "map.open.keptQuests", "map.open.picked.stepsNote", "heart.kept"]) assert.equal(p.split(".").reduce((o, k) => o && o[k], Copy), undefined, `${p} is gone`);
  const read = (C, p) => p.split(".").reduce((o, k) => o[k], C);
  for (const p of keys) assert.ok(!/not store|never does|stays here|this browser only|We keep neither/i.test(read(CopyOn, p)), p);
  assert.throws(() => Copy.withAccounts({ signin: {} }), /no line at/, "a renamed line fails here");
  // the browser's loader, run for each state with its own CONFIG (never the real config.js): on applies every line,
  // off applies none
  const vm = require("vm"), src = fs.readFileSync(path.join(web, "copy.js"), "utf8");
  const browserCopy = on => { const self = { CONFIG: { ACCOUNTS_ENABLED: on } }; vm.runInNewContext(src, { self }); return self.Copy; };
  const on = browserCopy(true), off = browserCopy(false);
  for (const p of keys) {
    assert.equal(read(on, p), Copy.accounts.over[p], `on: ${p}`);
    assert.equal(read(off, p), read(Copy, p), `off: ${p} as the table has it`);
  }
  assert.equal(on.about.privacyResume, off.about.privacyResume, "About's Privacy part is the same with the flag on or off");
});

test("app.js: the gate in route() runs before any screen, the account's copy goes through the browser's own reader, sign-out and Forget clear", () => {
  const src = fs.readFileSync(path.join(web, "app.js"), "utf8");
  const r = src.indexOf("function route()"), gate = src.indexOf("if (accountsOn() && !Auth.stored() && !Gate.open(parsed.name))", r), go = src.indexOf("const go = {", r);
  assert.ok(gate > r && gate < go, "the gate comes before the screen table");
  assert.match(src, /const accountItem = \(item, v\) => item === "flow" \? \(v && typeof v === "object" \? Routes\.OpenFlow\.migrate\(v\)\.flow : null\) : item === "tree" \? \(v && typeof v === "object" \? Routes\.OpenFlow\.migrateTree\(v\)\.tree/, "the account's flow and tree go through OpenFlow.migrate and migrateTree (wired 2026-12-02, after #271)");
  assert.match(src, /async function signOutAll\(\) \{[\s\S]*?clearLocal\(true\)/);
  assert.match(src, /State\.forget\(s\)[\s\S]{0,300}clearLocal\(true\)/);   // (a failed delete puts back the dirty list and Find jobs' unsent marks first)
  assert.ok(!/Auth\.signOut\(\); location\.hash = "#\/skills"/.test(src), "every sign-out goes through signOutAll");
});
