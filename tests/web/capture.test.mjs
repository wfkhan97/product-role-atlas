// web/capture.js: the waitlist and the funnel counts, with fetch, the config and sessionStorage replaced.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, root } from "./_load.mjs";

const factory = require(path.join(web, "capture.js"));
const CFG = { SUPABASE_URL: "https://x.supabase.co/", SUPABASE_PUBLISHABLE_KEY: "pk", CAPTURE_ENABLED: true, JOURNEY_ENABLED: true };
const OLD_CFG = { ...CFG, JOURNEY_ENABLED: false };   // before 2026-11-05_journey.sql is applied
const memStorage = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
// a Capture over a recording fetch: calls[] holds { url, init, body }; `local` is the browser-wide store (the visitor id,
// the action count), `user` the signed-in person's id when the browser holds a session
function make(opts = {}) {
  const calls = [];
  const fetch = opts.fetch || (async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { ok: true }; });
  const storage = opts.storage === null ? () => null : () => (opts.storage || make.store || (make.store = memStorage()));
  const local = opts.local === null ? () => null : () => (opts.local || make.local || (make.local = memStorage()));
  const C = factory({ fetch, config: () => opts.config || CFG, storage, local, user: () => opts.user || null, random: () => null });
  return { C, calls };
}

test("every call is a no-op when CAPTURE_ENABLED is false: nothing is fetched and the promise resolves false", async () => {
  const { C, calls } = make({ config: { ...CFG, CAPTURE_ENABLED: false }, storage: memStorage() });
  assert.equal(await C.event("start", { stage: "looking" }), false);
  assert.equal(await C.waitlist("a@b.co", "fit", {}), false);
  assert.equal(calls.length, 0);
});

test("an event posts exactly name, session, visitor, stage, program, role_id and field_id to the events table with the publishable key", async () => {
  const { C, calls } = make({ storage: memStorage(), local: memStorage() });
  assert.equal(await C.event("role", { stage: "targeting", program: "business", role_id: "fpa", resume: "SECRET", skills: ["x"] }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/events");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.apikey, "pk");
  assert.equal(calls[0].init.headers.Authorization, "Bearer pk");
  assert.deepEqual(Object.keys(calls[0].body).sort(), ["field_id", "name", "program", "role_id", "session", "stage", "visitor"], "no other key leaves the browser");
  assert.deepEqual({ ...calls[0].body, session: "…", visitor: "…" }, { name: "role", session: "…", visitor: "…", stage: null, program: "business", role_id: "fpa", field_id: null }, "the stage column stays and is always null (the search stage went, 2026-12-02)");
  assert.match(calls[0].body.session, /^[0-9a-f]{24}$/);
  assert.match(calls[0].body.visitor, /^[0-9a-f]{24}$/);
});

// ---------- the journey (2026-11-05): the visitor, the screen, the signed-in person, the calls to action, the heartbeat ----------
test("with JOURNEY_ENABLED off, an event is the row of before: the old keys only, the new names, the cta and the heartbeat send nothing", async () => {
  const { C, calls } = make({ config: OLD_CFG, storage: memStorage(), local: memStorage(), user: "11111111-1111-4111-8111-111111111111" });
  C.screen("role");
  assert.equal(await C.event("role", { role_id: "pmm", cta: "heart" }), true);
  assert.deepEqual(Object.keys(calls[0].body).sort(), ["field_id", "name", "program", "role_id", "session", "stage"], "no visitor, screen, user_id or cta");
  assert.equal(await C.event("home"), false, "a journey name waits for the migration");
  assert.equal(await C.cta("heart", "shown"), false);
  let t = 0; C.tick(t, true, t); for (let i = 0; i < 7; i++) { t += 5000; C.tick(t, true, t); }
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 1, "no heartbeat row");
  assert.equal(C.action(), 1, "the action count is the browser's and needs no table");
});

test("the visitor id lives in localStorage across sessions; without it the page keeps one; a signed-in id rides along only when it is a uuid", async () => {
  const local = memStorage();
  const a = make({ storage: memStorage(), local }), b = make({ storage: memStorage(), local });
  await a.C.event("home"); await b.C.event("home");
  assert.equal(a.calls[0].body.visitor, b.calls[0].body.visitor, "the same browser, two sessions, one visitor");
  assert.notEqual(a.calls[0].body.session, b.calls[0].body.session);
  const c = make({ storage: memStorage(), local: null });
  assert.equal(c.C.visitor(), c.C.visitor());
  const u = make({ storage: memStorage(), local: memStorage(), user: "11111111-1111-4111-8111-111111111111" });
  await u.C.event("map");
  assert.equal(u.calls[0].body.user_id, "11111111-1111-4111-8111-111111111111");
  const bad = make({ storage: memStorage(), local: memStorage(), user: "not-a-uuid" });
  await bad.C.event("map");
  assert.ok(!("user_id" in bad.calls[0].body), "a malformed id never leaves");
});

test("screen(name) names the route's event and every event after carries the screen; a route off the list sends nothing", async () => {
  const { C, calls } = make({ storage: memStorage(), local: memStorage() });
  assert.equal(C.screen("skills"), "explore", "the launcher sends Explore's event");
  assert.equal(C.screen("event"), "event_prep");
  assert.equal(C.screen("role"), "role");
  await C.event("role", { role_id: "pmm" }); await C.event("posting_link", { role_id: "pmm" });
  assert.equal(calls[0].body.screen, "role"); assert.equal(calls[1].body.screen, "role");
  assert.equal(C.screen("nope"), null);
  await C.event("home");
  assert.ok(!("screen" in calls[2].body), "an unknown route clears the screen");
  await C.event("home", { screen: "about" });
  assert.equal(calls[3].body.screen, "about", "a screen given with the event wins");
  for (const s of C.SCREENS) assert.ok(C.EVENTS.has(s === "skills" ? "explore" : s === "event" ? "event_prep" : s), `${s} has an event`);
});

test("cta(id, step) sends cta_<step> with the id; an unknown step or a malformed id sends nothing", async () => {
  const { C, calls } = make({ storage: memStorage(), local: memStorage() });
  assert.equal(await C.cta("intake_skills", "shown", { surface: "skills" }), true);
  assert.deepEqual([calls[0].body.name, calls[0].body.cta, calls[0].body.surface], ["cta_shown", "intake_skills", "skills"]);
  assert.equal(await C.cta("heart", "done"), true);
  assert.equal(calls[1].body.name, "cta_done");
  assert.equal(await C.cta("heart", "hover"), false);
  assert.equal(await C.cta("Heart me", "shown"), false);
  assert.equal(calls.length, 2);
  await C.event("role", { cta: "x y" });
  assert.ok(!("cta" in calls[2].body), "a malformed cta on a plain event is dropped");
});

test("action() counts in localStorage and sends nothing; actions() reads it, zero when the store is closed", async () => {
  const local = memStorage();
  const { C, calls } = make({ storage: memStorage(), local });
  assert.equal(C.actions(), 0);
  assert.equal(C.action(), 1); assert.equal(C.action(), 2);
  assert.equal(make({ storage: memStorage(), local }).C.actions(), 2, "the count is the browser's, not the page's");
  assert.equal(calls.length, 0);
  assert.equal(make({ storage: memStorage(), local: null }).C.actions(), 0);
});

test("tick: visible, active time accrues; thirty seconds of it sends one heartbeat with the milliseconds, capped at a minute; hidden or idle time never counts", async () => {
  const { C, calls } = make({ storage: memStorage(), local: memStorage() });
  C.screen("role");
  let t = 1000;
  assert.equal(C.tick(t, true, t), null, "the first tick only starts the clock");
  for (let i = 0; i < 5; i++) { t += 5000; assert.equal(C.tick(t, true, t), null); }   // 25 s visible
  t += 5000; assert.equal(C.tick(t, true, t), 30000, "30 s reached: one beat");
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual([calls[0].body.name, calls[0].body.ms, calls[0].body.screen], ["heartbeat", 30000, "role"]);
  for (let i = 0; i < 12; i++) { t += 5000; assert.equal(C.tick(t, false, t), null); }    // a minute hidden: nothing
  for (let i = 0; i < 12; i++) { t += 5000; assert.equal(C.tick(t, true, t - 90000), null); }   // a minute visible but idle: nothing
  for (let i = 0; i < 20; i++) { t += 5000; C.tick(t, true, t); }                           // 100 s visible and active: beats of 30, 30, 30
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(calls.map(c => c.body.ms), [30000, 30000, 30000, 30000]);
  t += 200000; assert.equal(C.tick(t, true, t), 60000, "one long gap counts at most a minute");
});

test("an unknown event name is not sent, and no stage is sent at all (the search stage went, 2026-12-02)", async () => {
  const { C, calls } = make({ storage: memStorage() });
  assert.equal(await C.event("resume_text", { stage: "looking" }), false, "only the closed list of names");
  assert.equal(calls.length, 0);
  await C.event("explore", { stage: "whatever" }); await C.event("explore", { stage: "looking" });
  assert.equal(calls[0].body.stage, null, "any stage handed in is null");
  assert.equal(calls[1].body.stage, null, "an old stage value too");
});

test("the session id is stable within a session and differs between sessions", async () => {
  const s = memStorage();
  const a = make({ storage: s }), b = make({ storage: s }), other = make({ storage: memStorage() });
  assert.equal(a.C.session(), a.C.session());
  assert.equal(a.C.session(), b.C.session(), "the same sessionStorage gives the same id");
  assert.notEqual(a.C.session(), other.C.session());
  await a.C.event("start"); await a.C.event("explore");
  assert.equal(a.calls[0].body.session, a.calls[1].body.session);
});

test("without sessionStorage (private mode, a throwing accessor) the id still exists and holds for the page", async () => {
  const { C } = make({ storage: null });
  assert.match(C.session(), /^[0-9a-f]{24}$/);
  assert.equal(C.session(), C.session());
  const throwing = factory({ fetch: async () => ({ ok: true }), config: () => CFG, storage: () => { throw new Error("blocked"); } });
  assert.match(throwing.session(), /^[0-9a-f]{24}$/);
});

test("a waitlist click posts the email, the source and the context as a plain insert, then fires waitlist_<source>", async () => {
  const { C, calls } = make({ storage: memStorage() });
  assert.equal(await C.waitlist("  Someone@Cornell.edu ", "show", { role_id: "fpa", stage: "looking", program: "business", fields: ["finance", "consulting"], resume: "SECRET" }), true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/waitlist", "no on_conflict: the duplicate-ignoring upsert needs select, which anon does not have");
  assert.equal(calls[0].init.headers.Prefer, "return=minimal");
  assert.deepEqual(calls[0].body, { email: "Someone@Cornell.edu", source: "show", role_id: "fpa", stage: null, program: "business", fields: ["finance", "consulting"] });
  assert.equal(calls[1].body.name, "waitlist_show");
  assert.equal(calls[1].body.role_id, "fpa");
  assert.equal(calls[1].url, "https://x.supabase.co/rest/v1/events");
});

test("an application row carries no free text: a `note` in the context is not sent", async () => {
  const { C, calls } = make({ storage: memStorage() });
  await C.waitlist("a@b.co", "classes", { role_id: "fpa", note: "Product manager at a climate startup" });
  assert.equal("note" in calls[0].body, false);
  assert.equal(calls[0].body.source, "classes", "the class picker's foot is a source");
  assert.equal(calls[1].body.name, "waitlist_classes");
});

test("a second click with the same email and source is answered 409 by the unique index and still reads as joined", async () => {
  const dup = make({ fetch: async url => ({ ok: false, status: url.includes("/waitlist") ? 409 : 201 }), storage: memStorage() });
  assert.equal(await dup.C.waitlist("a@b.co", "fit"), true);
  const refused = make({ fetch: async () => ({ ok: false, status: 401 }), storage: memStorage() });
  assert.equal(await refused.C.waitlist("a@b.co", "fit"), false, "any other refusal is not joined");
  assert.equal(await refused.C.event("start"), false, "an event never treats a 409 as done");
  const ev409 = make({ fetch: async () => ({ ok: false, status: 409 }), storage: memStorage() });
  assert.equal(await ev409.C.event("start"), false);
});

test("a waitlist call with a bad email or an unknown source sends nothing", async () => {
  const { C, calls } = make({ storage: memStorage() });
  assert.equal(await C.waitlist("not an email", "show", {}), false);
  assert.equal(await C.waitlist("a@b.co", "footer", {}), false);
  assert.equal(await C.waitlist("", "fit", {}), false);
  assert.equal(calls.length, 0);
});

test("an error from fetch, or a response that is not ok, never throws: the promise resolves false", async () => {
  const boom = make({ fetch: async () => { throw new TypeError("Failed to fetch"); }, storage: memStorage() });
  assert.equal(await boom.C.event("start"), false);
  assert.equal(await boom.C.waitlist("a@b.co", "fit"), false);
  const sync = factory({ fetch: () => { throw new Error("sync"); }, config: () => CFG, storage: memStorage, random: () => null });
  assert.equal(await sync.event("start"), false);
  const notOk = make({ fetch: async () => ({ ok: false, status: 401 }), storage: memStorage() });
  assert.equal(await notOk.C.event("start"), false);
});

test("the names and the sources the script accepts are the ones the migrations allow (the latest definition wins)", async () => {
  const fs = await import("fs");
  const dir = path.join(web, "..", "pipeline", "sql");
  const files = fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}_(capture|doors|positioning|journey)\.sql$/.test(f)).sort();
  assert.deepEqual(files, ["2026-10-25_capture.sql", "2026-10-31_doors.sql", "2026-11-01_positioning.sql", "2026-11-05_journey.sql"]);
  const list = (sql, col) => { const m = [...sql.matchAll(new RegExp(col + " in \\(([^)]*)\\)", "g"))]; return m.length ? [...m[m.length - 1][1].matchAll(/'([a-z_]+)'/g)].map(x => x[1]) : null; };
  let names = null, sources = null;
  for (const f of files) { const sql = fs.readFileSync(path.join(dir, f), "utf8"); names = list(sql, "name") || names; sources = list(sql, "source") || sources; }
  const { C } = make({ storage: memStorage() });
  // the last closed list of names (2026-11-01) is exactly the old list; the journey migration keeps only a shape,
  // which every name, old and new, must match
  assert.deepEqual([...C.OLD_EVENTS].sort(), [...names].sort());
  const journey = fs.readFileSync(path.join(dir, "2026-11-05_journey.sql"), "utf8");
  const shape = new RegExp(/name ~ '([^']+)'/.exec(journey)[1]);
  for (const n of C.EVENTS) assert.match(n, shape, `${n} fits the table's shape`);
  assert.deepEqual([...C.SOURCES].sort(), [...sources].sort());
  assert.ok(C.SOURCES.includes("classes") && C.EVENTS.has("waitlist_classes"));
  assert.ok(C.SOURCES.includes("door") && C.SOURCES.includes("intake_network") && C.EVENTS.has("door_passed") && C.EVENTS.has("home_jobs"));
  assert.ok(C.SOURCES.includes("intake_positioning") && C.EVENTS.has("intake_positioning"), "the positioning box (2026-11-01)");
});

test("surface leaves the browser only when the screen gives one of the five, on events and on waitlist rows alike", async () => {
  const { C, calls } = make({ storage: memStorage() });
  await C.event("home_jobs", { surface: "jobs" });
  assert.equal(calls[0].body.surface, "jobs");
  await C.event("explore", {});
  assert.equal("surface" in calls[1].body, false, "no surface, no key: the rows of before 2026-10-31_doors.sql are unchanged");
  await C.event("explore", { surface: "footer" });
  assert.equal("surface" in calls[2].body, false, "a surface outside the five is not sent");
  await C.waitlist("a@b.co", "intake_skills", { surface: "skills", role_id: "pm" });
  assert.equal(calls[3].body.surface, "skills");
  assert.equal(calls[3].body.source, "intake_skills");
});

test("the event after a waitlist row: waitlist_<source> for the six of v18, intake_<surface> for an intake box, none for the door", async () => {
  const { C, calls } = make({ storage: memStorage() });
  assert.equal(C.afterEvent("fit"), "waitlist_fit");
  assert.equal(C.afterEvent("intake_classes"), "intake_classes");
  assert.equal(C.afterEvent("door"), null);
  await C.waitlist("a@b.co", "intake_classes", { surface: "classes" });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.name, "intake_classes");
  assert.equal(calls[1].body.surface, "classes");
  await C.waitlist("a@b.co", "door", { surface: "door", program: "cs" });
  assert.equal(calls.length, 3, "the door row fires no event: the door screen fires door_passed itself");
  assert.equal(calls[2].body.source, "door");
});

// ---------- the level_set event (2026-12-02): behind LEVEL_EVENT_ENABLED until the events table has its column ----------
test("level_set: nothing leaves while LEVEL_EVENT_ENABLED is off; on, the level picked rides in its own column, one of four words", async () => {
  const off = make({ storage: memStorage(), local: memStorage() });
  assert.ok(off.C.EVENTS.has("level_set") && /^[a-z][a-z0-9_]{1,39}$/.test("level_set"), "on the closed list, in the table's shape");
  assert.equal(await off.C.event("level_set", { surface: "skills", level: "mid" }), false);
  assert.equal(off.calls.length, 0, "the flag is off: no row (PostgREST would refuse the unknown column)");
  const on = make({ config: { ...CFG, LEVEL_EVENT_ENABLED: true }, storage: memStorage(), local: memStorage() });
  assert.equal(await on.C.event("level_set", { surface: "skills", level: "mid", program: "business" }), true);
  assert.equal(on.calls[0].body.name, "level_set"); assert.equal(on.calls[0].body.level, "mid"); assert.equal(on.calls[0].body.surface, "skills");
  for (const level of ["senior", "", null, "Manager"]) assert.equal(await on.C.event("level_set", { level }), false, String(level));
  assert.equal(on.calls.length, 1, "a level off the four words sends nothing");
  await on.C.event("role", { role_id: "fpa", level: "mid" });
  assert.ok(!("level" in on.calls[1].body), "no other event carries a level");
  assert.deepEqual(on.C.LEVEL_VALUES, ["associate", "mid", "staff", "director"]);
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-02_level_event.sql"), "utf8");
  assert.match(sql, /add column if not exists level text\s+check \(level is null or level in \('associate', 'mid', 'staff', 'director'\)\)/, "the migration's column takes the same four words");
  assert.doesNotMatch(sql, /drop (table|column)|delete from/i, "additive only");
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*LEVEL_EVENT_ENABLED: false,/m, "off until the migration is applied");
});

// ---------- the company directory (2026-12-07): wired (web/cobox.js), behind COMPANY_DIRECTORY_ENABLED until its one-line flip ----------
test("COMPANY_DIRECTORY_ENABLED is on: the company boxes suggest from the directory", () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*COMPANY_DIRECTORY_ENABLED: true,/m, "on since the flip");
  assert.match(cfg, /The company directory \(2026-12-07; web\/companies\.js\)[^]*?Needs no migration and no key; the flip is its own one-line PR\.\n\s*COMPANY_DIRECTORY_ENABLED: true,/, "the comment over the flag says what it turns on, that it needs no migration and that the flip is its own PR");
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8"), at = f => html.indexOf(`<script src="${f}"></script>`);
  assert.ok(at("companies.js") > 0 && at("companies.js") < at("cobox.js") && at("cobox.js") < at("intake_chat.js") && at("cobox.js") < at("app.js"), "the directory and the box load before the screens");
  assert.doesNotMatch(html, /companies\.json/, "the page never asks for the directory at load");
});

// ---------- the employers we cannot read now (2026-12-27): wired (web/unread.js), behind UNREAD_EMPLOYERS_ENABLED until its one-line flip ----------
test("UNREAD_EMPLOYERS_ENABLED is off, and off asks for no file: Find jobs is as before", async () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*UNREAD_EMPLOYERS_ENABLED: false,/m, "off until its one-line flip");
  assert.match(cfg, /The employers we cannot read now \(2026-12-27; web\/unread\.js, pipeline\.unread_employers\)[^]*?Off: the screen is as before and no such file is fetched\.[^]*?the flip is its own one-line PR\.\n\s*UNREAD_EMPLOYERS_ENABLED: false,/, "the comment over the flag says what it turns on, what off means and that the flip is its own PR");
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8"), at = f => html.indexOf(`<script src="${f}"></script>`);
  assert.ok(at("companies.js") > 0 && at("companies.js") < at("unread.js") && at("unread.js") < at("app.js"), "the module loads after the names it compares and before the screens");
  assert.doesNotMatch(html, /unread_employers/, "the page never asks for the files at load");
  // off = no request: the module's load asks nothing, and the screen reaches it only through the flag
  const U = require(path.join(web, "unread.js")), asked = [];
  assert.deepEqual(await U.load({ config: { UNREAD_EMPLOYERS_ENABLED: false }, tech: true, getJson: u => { asked.push(u); return {}; } }), []);
  assert.deepEqual(asked, []);
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.equal((app.match(/Unread\.load\(/g) || []).length, 1, "one way to the files");
  assert.match(app, /const unreadList = \(\) => !unreadOn\(\) \? Promise\.resolve\(\[\]\) : unreadP \|\|= Unread\.load\(/, "and it is behind the flag");
  assert.match(app, /const unreadOn = \(\) => cfgOn\("UNREAD_EMPLOYERS_ENABLED"\)/);
  assert.match(app, /\$\{UL\.length \? `<div class="junread-box">/, "an empty list draws nothing");
});

// ---------- the focus's parts (2026-12-08): OPEN_FOCUS_PARTS_ENABLED is on (the owner's flip, from the eval) ----------
test("OPEN_FOCUS_PARTS_ENABLED is on: with a focus, the writer's <focus> block carries the parts line", () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*OPEN_FOCUS_PARTS_ENABLED: true,/m, "on since the owner's flip");
});

// ---------- the Ask log (2026-12-05): behind ASK_LOG_ENABLED until pipeline/sql/2026-12-05_ask_log.sql is applied ----------
const LOG_CFG = { ...CFG, ASK_LOG_ENABLED: true };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
test("askId: a v4 uuid, from crypto.randomUUID when there is one, else getRandomValues, else Math.random; a fresh one each call", () => {
  const plain = make().C;
  const a = plain.askId(), b = plain.askId();
  assert.match(a, UUID); assert.notEqual(a, b);
  const viaUUID = factory({ random: () => ({ randomUUID: () => "0F8FAD5B-D9CB-469F-A165-70867728950E", getRandomValues: () => { throw new Error("not used"); } }) });
  assert.equal(viaUUID.askId(), "0f8fad5b-d9cb-469f-a165-70867728950e");
  const viaBytes = factory({ random: () => ({ getRandomValues: b => b.fill(255) }) });
  assert.equal(viaBytes.askId(), "ffffffff-ffff-4fff-bfff-ffffffffffff");
});

test("askLog: one row to ask_log with exactly ask_id, visitor, text, screen, slots, event and ms; the sentence trimmed and cut to 200", async () => {
  const local = memStorage();
  const { C, calls } = make({ config: LOG_CFG, storage: memStorage(), local, user: "0f8fad5b-d9cb-469f-a165-70867728950e" });
  assert.equal(C.askLogOn(), true);
  const id = C.askId();
  const long = "  " + "a".repeat(250) + "  ";
  assert.equal(await C.askLog({ id, event: "shown", text: long, screen: "jobs", slots: { role: "pm", place: " New York ", sponsor: true, remote: false, level: "", q: 7, email: "a@b.co", screen: "jobs" }, ms: 812.6 }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/ask_log");
  assert.equal(calls[0].init.headers.Authorization, "Bearer pk");
  const row = calls[0].body;
  assert.deepEqual(Object.keys(row).sort(), ["ask_id", "event", "ms", "screen", "slots", "text", "visitor"], "no email, no session, no account id");
  assert.equal(row.ask_id, id); assert.equal(row.visitor, C.visitor()); assert.match(row.visitor, /^[0-9a-f]{24}$/);
  assert.equal(row.text, "a".repeat(200)); assert.equal(row.screen, "jobs"); assert.equal(row.event, "shown"); assert.equal(row.ms, 813);
  assert.deepEqual(row.slots, { role: "pm", place: "New York", sponsor: true }, "slot keys only, a word or true");
  // the later steps of the same sentence carry the same id; a screen off Ask's list is null; ms is clamped
  await C.askLog({ id, event: "go", text: "pm jobs", screen: "jobs", slots: {}, ms: -5 });
  await C.askLog({ id, event: "not_meant", text: "pm jobs", screen: "nowhere", ms: 1e9 });
  await C.askLog({ id, event: "none", text: "salary?", screen: "none", slots: null, ms: 10 });
  await C.askLog({ id, event: "error", text: "slow", screen: null, slots: { q: "x".repeat(100) }, ms: 10 });
  assert.deepEqual(calls.slice(1).map(c => [c.body.ask_id, c.body.event, c.body.screen, c.body.ms]), [[id, "go", "jobs", 0], [id, "not_meant", null, C.ASK_LOG_MS], [id, "none", "none", 10], [id, "error", null, 10]]);
  assert.equal(calls[4].body.slots.q.length, 80);
  assert.deepEqual(C.ASK_LOG_EVENTS, ["shown", "go", "not_meant", "none", "error"]);
  // refused before any fetch: a step off the list, an id not a v4 uuid, an empty sentence
  for (const bad of [{ id, event: "sent", text: "x" }, { id: "abc", event: "go", text: "x" }, { id, event: "go", text: "   " }, { id, event: "go" }]) assert.equal(await C.askLog(bad), false, JSON.stringify(bad));
  assert.equal(calls.length, 5);
  assert.equal(calls.filter(c => !/ask_log$/.test(c.url)).length, 0, "the log writes no event row");
});

test("askLog: nothing leaves with ASK_LOG_ENABLED off, or with CAPTURE_ENABLED off (or no Supabase key); askLogOn says the same", async () => {
  for (const config of [CFG, { ...LOG_CFG, CAPTURE_ENABLED: false }, { ...LOG_CFG, SUPABASE_PUBLISHABLE_KEY: "" }]) {
    const { C, calls } = make({ config, storage: memStorage(), local: memStorage() });
    assert.equal(C.askLogOn(), false);
    assert.equal(await C.askLog({ id: C.askId(), event: "shown", text: "pm jobs", screen: "jobs", ms: 1 }), false);
    assert.equal(calls.length, 0);
  }
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*ASK_LOG_ENABLED: true,/m, "on since 2026-12-05: the migration is applied");
  assert.match(cfg, /2026-12-05_ask_log\.sql applied \(list_tables shows ask_log\) before it flips[^\n]*\n[^\n]*\n\s*ASK_LOG_ENABLED: true,/, "the comment over the flag names the migration and list_tables");
});

test("the Ask log's migration: one insert-only table, anon may insert and never select, the columns the browser sends with the checks it keeps, no email", async () => {
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-05_ask_log.sql"), "utf8"), code = sql.replace(/--[^\n]*/g, "");
  assert.match(code, /create table if not exists public\.ask_log/);
  const cols = [...code.matchAll(/^\s{2}([a-z_]+) (?:bigint|timestamptz|uuid|text|jsonb|integer)\b/gm)].map(m => m[1]);
  assert.deepEqual(cols, ["id", "created_at", "ask_id", "visitor", "text", "screen", "slots", "event", "ms"]);
  const { C, calls } = make({ config: LOG_CFG, storage: memStorage(), local: memStorage() });
  await C.askLog({ id: C.askId(), event: "shown", text: "x", screen: "jobs", slots: { role: "pm" }, ms: 1 });
  for (const k of Object.keys(calls[0].body)) assert.ok(cols.includes(k), `${k} is a column`);
  assert.match(code, /char_length\(text\) between 1 and 200/);
  const events = [.../event in \(([^)]*)\)/.exec(code)[1].matchAll(/'([a-z_]+)'/g)].map(m => m[1]);
  assert.deepEqual(events, C.ASK_LOG_EVENTS, "the table's steps are the browser's");
  const shape = new RegExp(/screen ~ '([^']+)'/.exec(code)[1]);
  for (const s of [...C.ASK_SCREENS, "none"]) assert.match(s, shape);
  assert.match(code, /jsonb_typeof\(slots\) = 'object' and char_length\(slots::text\) <= 2000/);
  assert.match(code, new RegExp(`ms >= 0 and ms <= ${C.ASK_LOG_MS}`));
  assert.match(code, /visitor ~ '\^\[0-9a-f\]\{24\}\$'/);
  assert.match(code, /enable row level security/);
  assert.match(code, /revoke all on public\.ask_log from anon, authenticated;\s*grant insert on public\.ask_log to anon;/);
  assert.match(code, /for insert to anon\s+with check \(/);
  assert.ok(!/grant select|for select|for update|for delete/.test(code), "nothing readable or changeable from the browser");
  for (const c of cols) assert.doesNotMatch(c, /email|user|session/, "no email, no account id, no session id");
  assert.doesNotMatch(code, /drop table|drop column|delete from|alter table public\.(events|waitlist|feedback)/i, "nothing of an earlier table changes");
});

// Privacy lines live on the About page alone (owner, 2026-12-05): the Ask log keeps writing its rows, but no line under
// Ask's box says so, on the door or in the panel; About's Privacy part names Ask GradBuddy, drawn whatever the flags.
test("the Ask log writes rows with no line under the box: no `note` reaches the panel, no copy key holds the old line; About names it", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8"), panel = fs.readFileSync(path.join(web, "askpanel.js"), "utf8");
  const Copy = require(path.join(web, "copy.js"));
  assert.equal(Copy.map.front.ask.saved, undefined);
  assert.doesNotMatch(app, /note: askLogOn\(\)|front\.ask\.saved/);
  assert.doesNotMatch(panel, /o\.note|ask-note|-note"/);
  assert.match(app, /Capture\.askLog\(\{ id: sent\.id, event/, "the rows still go");
  assert.match(Copy.about.privacyTyped, /Ask GradBuddy/);
  const about = app.slice(app.indexOf("async function about()"), app.indexOf("const ABOUT_PRIVACY"));
  assert.ok(about.length > 100);
  assert.doesNotMatch(about, /askLogOn|accountsOn|feedbackOn|levelEventOn|CAPTURE_ENABLED/, "the Privacy part has no flag conditions");
});

// ---------- the rewrite log (2026-12-05): behind REWRITE_LOG_ENABLED until pipeline/sql/2026-12-05_rewrite_log.sql is applied ----------
const RW_CFG = { ...CFG, REWRITE_LOG_ENABLED: true };
test("rewriteLog: one row to rewrite_log with exactly visitor, text, role_id and cards; the reason trimmed and cut to 600", async () => {
  const { C, calls } = make({ config: RW_CFG, storage: memStorage(), local: memStorage(), user: "0f8fad5b-d9cb-469f-a165-70867728950e" });
  assert.equal(C.rewriteLogOn(), true);
  assert.equal(C.REWRITE_LOG_TEXT, 600);
  assert.equal(await C.rewriteLog({ text: "  " + "b".repeat(700) + "  ", role: "data_analyst", cards: 3, email: "a@b.co", title: "A project" }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/rewrite_log");
  assert.equal(calls[0].init.headers.Authorization, "Bearer pk");
  const row = calls[0].body;
  assert.deepEqual(Object.keys(row).sort(), ["cards", "role_id", "text", "visitor"], "no email, no session, no account id, no title");
  assert.equal(row.visitor, C.visitor()); assert.match(row.visitor, /^[0-9a-f]{24}$/);
  assert.equal(row.text, "b".repeat(600)); assert.equal(row.role_id, "data_analyst"); assert.equal(row.cards, 3);
  // a role off the shape is null; the cards are clamped to 0..3
  await C.rewriteLog({ text: "more coding", role: "Data Analyst", cards: 7 });
  await C.rewriteLog({ text: "less coding", role: null, cards: -2 });
  assert.deepEqual(calls.slice(1).map(c => [c.body.text, c.body.role_id, c.body.cards]), [["more coding", null, 3], ["less coding", null, 0]]);
  // refused before any fetch: an empty reason
  for (const bad of [{ text: "   ", role: "pm", cards: 3 }, { role: "pm", cards: 3 }, null]) assert.equal(await C.rewriteLog(bad), false, JSON.stringify(bad));
  assert.equal(calls.length, 3);
  assert.equal(calls.filter(c => !/rewrite_log$/.test(c.url)).length, 0, "the log writes no event row and no ask_log row");
});

test("rewriteLog: nothing leaves with REWRITE_LOG_ENABLED off, or with CAPTURE_ENABLED off (or no Supabase key); rewriteLogOn says the same; the flag is on", async () => {
  for (const config of [CFG, { ...RW_CFG, CAPTURE_ENABLED: false }, { ...RW_CFG, SUPABASE_PUBLISHABLE_KEY: "" }]) {
    const { C, calls } = make({ config, storage: memStorage(), local: memStorage() });
    assert.equal(C.rewriteLogOn(), false);
    assert.equal(await C.rewriteLog({ text: "more coding", role: "pm", cards: 3 }), false);
    assert.equal(calls.length, 0);
  }
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*REWRITE_LOG_ENABLED: true,/m, "on since 2026-12-06: the migration is applied");
  assert.match(cfg, /2026-12-05_rewrite_log\.sql applied \(list_tables shows rewrite_log\) before it flips[^\n]*\n[^\n]*\n\s*REWRITE_LOG_ENABLED: true,/, "the comment over the flag names the migration and list_tables");
});

test("the rewrite log's migration: one insert-only table, anon may insert and never select, the columns the browser sends with the checks it keeps, no email", async () => {
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-05_rewrite_log.sql"), "utf8"), code = sql.replace(/--[^\n]*/g, "");
  assert.match(code, /create table if not exists public\.rewrite_log/);
  const cols = [...code.matchAll(/^\s{2}([a-z_]+) (?:bigint|timestamptz|text|smallint)\b/gm)].map(m => m[1]);
  assert.deepEqual(cols, ["id", "created_at", "visitor", "text", "role_id", "cards"]);
  const { C, calls } = make({ config: RW_CFG, storage: memStorage(), local: memStorage() });
  await C.rewriteLog({ text: "x", role: "pm", cards: 1 });
  for (const k of Object.keys(calls[0].body)) assert.ok(cols.includes(k), `${k} is a column`);
  assert.match(code, new RegExp(`char_length\\(text\\) between 1 and ${C.REWRITE_LOG_TEXT}`));
  assert.match(code, /cards smallint not null check \(cards between 0 and 3\)/);
  assert.match(code, /visitor ~ '\^\[0-9a-f\]\{24\}\$'/);
  assert.match(code, /role_id is null or role_id ~ '\^\[a-z\]\[a-z0-9_\.\]\{1,63\}\$'/);
  assert.match(code, /enable row level security/);
  assert.match(code, /revoke all on public\.rewrite_log from anon, authenticated;\s*grant insert on public\.rewrite_log to anon;/);
  assert.match(code, /for insert to anon\s+with check \(/);
  assert.ok(!/grant select|for select|for update|for delete/.test(code), "nothing readable or changeable from the browser");
  for (const c of cols) assert.doesNotMatch(c, /email|user|session|title/, "no email, no account id, no session id, no title");
  assert.doesNotMatch(code, /drop table|drop column|delete from|alter table public\.(events|waitlist|feedback|ask_log)/i, "nothing of an earlier table changes");
  // the box's limit is the table's
  const Quests = require(path.join(web, "quests.js"));
  assert.equal(Quests.LIMITS.feedback, C.REWRITE_LOG_TEXT);
});

test("the rewrite log is wired to the press alone: writeOpen logs only a write marked by #pj-rewrite, and draws no line", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  // with OPEN_FOCUS_ENABLED (2026-12-08) the press's reason rides in body.focus, marked on the press's log alone
  assert.match(app, /const said = body\.feedback \|\| \(ask && ask\.log && ask\.log\.focus \? body\.focus \|\| "" : ""\);\n\s*if \(ask && ask\.log && said && window\.Capture && Capture\.rewriteLogOn && Capture\.rewriteLogOn\(\)\) Capture\.rewriteLog\(\{ text: said, role: body\.roles\[0\], cards: ask\.log\.cards \}\);/);
  assert.equal((app.match(/Capture\.rewriteLog\(/g) || []).length, 1, "one call site");
  assert.match(app, /rewrite\(\{ feedback: ui\.feedback, log: true \}\)/, "the Write three new ones press marks its write");
  assert.equal((app.match(/\blog: true/g) || []).length, 1, "no other caller marks a write (Try again, Tune)");
  assert.match(app, /held\.ask = ask \? \{ feedback: ask\.feedback \|\| "" \} : null/, "the mark is never kept on the tree");
  assert.doesNotMatch(app, /rewriteLogOn\(\) \?[^\n]*(note|<p)/, "no line drawn on the flag");
});

// ---------- the identity link (2026-12-05): behind IDENTITY_LINK_ENABLED until pipeline/sql/2026-12-05_identity_link.sql is applied ----------
const LINK_CFG = { ...CFG, IDENTITY_LINK_ENABLED: true };
test("link: one identity_link row with exactly visitor and the email trimmed and lower-cased; once per pair, kept as a hash", async () => {
  const local = memStorage();
  const { C, calls } = make({ config: LINK_CFG, storage: memStorage(), local });
  assert.equal(C.linkOn(), true);
  assert.equal(await C.link("  Ana.Lee@Cornell.EDU "), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/identity_link");
  assert.deepEqual(calls[0].body, { visitor: C.visitor(), email: "ana.lee@cornell.edu" });
  const mark = local.getItem(C.LINKED_KEY);
  assert.ok(mark && !/@|ana|cornell/i.test(mark), "the marker holds a hash, never the address");
  assert.match(JSON.parse(mark)[0], /^[0-9a-f]{16}$/);
  // the same pair again (any case), two at once: no second request
  assert.equal(await C.link("ana.lee@cornell.edu"), true);
  await Promise.all([C.link("b@c.io"), C.link("B@c.io")]);
  assert.equal(calls.length, 2);
  // not an email: refused before any fetch
  for (const bad of ["", "nope", "a@b", "x".repeat(320) + "@b.co", null]) assert.equal(await C.link(bad), false, String(bad));
  assert.equal(calls.length, 2);
  // a 409 (the pair written before, from another page) reads as done and marks it
  const local2 = memStorage();
  const dup = make({ config: LINK_CFG, storage: memStorage(), local: local2, fetch: async () => ({ ok: false, status: 409 }) });
  assert.equal(await dup.C.link("a@b.co"), true);
  assert.equal(JSON.parse(local2.getItem("capture.linked")).length, 1);
});

test("link: the waitlist links the email it takes; no email on the event that follows; off (or capture off) nothing is sent and no marker kept", async () => {
  const { C, calls } = make({ config: LINK_CFG, storage: memStorage(), local: memStorage() });
  await C.waitlist("New@Person.co", "build", { role_id: "pmm" });
  await new Promise(r => setTimeout(r, 0));
  const urls = calls.map(c => c.url.replace(/^.*\/rest\/v1\//, ""));
  assert.deepEqual(urls.sort(), ["events", "identity_link", "waitlist"]);
  assert.equal(calls.find(c => /identity_link$/.test(c.url)).body.email, "new@person.co");
  for (const c of calls.filter(c => /events$/.test(c.url))) assert.ok(!JSON.stringify(c.body).includes("@"), "no email on an event row");
  for (const config of [CFG, { ...LINK_CFG, CAPTURE_ENABLED: false }]) {
    const local = memStorage();
    const off = make({ config, storage: memStorage(), local });
    assert.equal(off.C.linkOn(), false);
    assert.equal(await off.C.link("a@b.co"), false);
    await off.C.waitlist("a@b.co", "build", {});
    assert.equal(off.calls.filter(c => /identity_link$/.test(c.url)).length, 0);
    assert.equal(local.getItem("capture.linked"), null);
  }
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*IDENTITY_LINK_ENABLED: true,/m, "on since 2026-12-06: the migration is applied");
  assert.match(cfg, /2026-12-05_identity_link\.sql applied \(list_tables shows identity_link\) before it flips[^\n]*\n[^\n]*\n\s*IDENTITY_LINK_ENABLED: true,/);
});

test("the identity link's migration: insert-only table with a unique pair, an owner-only view out of the API, no email column anywhere else", () => {
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-05_identity_link.sql"), "utf8"), code = sql.replace(/--[^\n]*/g, "");
  assert.match(code, /create table if not exists public\.identity_link/);
  const table = code.slice(code.indexOf("create table"), code.indexOf(");", code.indexOf("create table")));
  const cols = [...table.matchAll(/^\s{2}([a-z_]+) (?:bigint|timestamptz|text)\b/gm)].map(m => m[1]);
  assert.deepEqual(cols, ["id", "created_at", "visitor", "email"]);
  assert.match(table, /visitor text not null check \(visitor ~ '\^\[0-9a-f\]\{24\}\$'\)/);
  assert.match(table, /email text not null check \(email = lower\(btrim\(email\)\) and char_length\(email\) between 3 and 320/);
  assert.match(table, /unique \(visitor, email\)/);
  assert.match(code, /alter table public\.identity_link enable row level security;\s*revoke all on public\.identity_link from anon, authenticated;\s*grant insert on public\.identity_link to anon;/);
  assert.match(code, /for insert to anon\s+with check \(/);
  assert.ok(!/grant select|for select|for update|for delete|grant [a-z, ]+ on (schema )?owner_reports/i.test(code), "nothing readable from the browser");
  // the view: its own schema, the reader's rights, every right revoked
  assert.match(code, /create schema if not exists owner_reports;\s*revoke all on schema owner_reports from public, anon, authenticated;/);
  assert.match(code, /create or replace view owner_reports\.activity_people with \(security_invoker = true\)/);
  assert.match(code, /revoke all on owner_reports\.activity_people from public, anon, authenticated;/);
  for (const t of ["events", "ask_log", "rewrite_log", "identity_link"]) assert.match(code, new RegExp(`from public\\.${t}\\b`));
  assert.match(code, /order by visitor, created_at, id/, "a visitor's earliest link");
  assert.match(code, /l\.email like 'cowork\.%' or l\.email = 'wk332@cornell\.edu'/);
  assert.match(code, /as person/);
  assert.doesNotMatch(code, /alter table public\.(events|ask_log|rewrite_log|waitlist)|drop table|delete from/i, "no earlier table changes");
  for (const f of ["2026-12-05_ask_log.sql", "2026-12-05_rewrite_log.sql", "2026-11-05_journey.sql"]) assert.doesNotMatch(fs.readFileSync(path.join(root, "pipeline", "sql", f), "utf8").replace(/--[^\n]*/g, ""), /^\s*(add column if not exists\s+)?email\s+text/mi, `${f}: no email column`);
});

test("the identity link is wired where an email is accepted and once on load; capture.linked goes with the personal keys", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(app, /const PERSONAL_KEYS = \[[^\]]*"door\.email"[^\]]*"capture\.linked"\]/);
  assert.match(app, /function keepDoor\(email, where\) \{\n[^\n]*\n\s*linkEmail\(email\);/);
  assert.match(app, /const noteSignedIn = \(\) => \{[^\n]*linkEmail\(\(window\.Auth && Auth\.stored\(\) \|\| \{\}\)\.email\)/);
  assert.match(app, /setTimeout\(\(\) => \{ try \{ linkEmail\(doorKept\(\)\.email\); \} catch \{ \} \}, 0\);/);
  assert.match(app, /const linkEmail = email => \{ if \(email && window\.Capture && Capture\.linkOn && Capture\.linkOn\(\)\) Capture\.link\(email\); \};/);
});
