// One model call per company (COMPANY_SINGLE_FLIGHT_ENABLED, web/api/company.js): concurrent first lookups of one
// company share one call, in one instance through the map of lookups in flight, across instances through a marker
// created without upsert. The model, the bucket and the clock are fakes; two instances are two loads of the module.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web } from "./_load.mjs";

const FILE = path.join(web, "api", "company.js");
const C = require(FILE);
// a second instance: the same file loaded again, with its own map of lookups in flight
function another() { const id = require.resolve(FILE), held = require.cache[id]; delete require.cache[id]; const B = require(FILE); require.cache[id] = held; return B; }

const GOOD = ["Book of the Month is a US subscription service that ships one hardcover book a month to members.", "It sells mainly to adult readers who want a curated monthly pick."];
const DAY = "2026-12-07";

// a bucket that refuses to create an object that exists (as the storage API does: 400 { statusCode: "409", error:
// "Duplicate" }) unless x-upsert is set, and a model that answers after `ms`
function fakes({ ms = 60, fail = 0, lockStatus = null, storageDown = false } = {}) {
  const objects = {}, calls = { model: 0, creates: 0, deletes: 0, refused: 0 };
  const fetchImpl = async (url, init = {}) => {
    if (url.startsWith("https://api.anthropic.com/")) {
      const n = ++calls.model;
      await new Promise((res, rej) => { const t = setTimeout(res, ms); init.signal && init.signal.addEventListener("abort", () => { clearTimeout(t); rej(Object.assign(new Error("aborted"), { name: "AbortError" })); }); });
      if (n <= fail) return { ok: false, status: 500 };
      return { ok: true, status: 200, json: async () => ({ model: "claude-haiku-5-5", stop_reason: "end_turn", usage: { server_tool_use: { web_search_requests: 1 } }, content: [{ type: "text", text: GOOD.join("\n") }] }) };
    }
    const m = /\/storage\/v1\/object\/maps\/(.+)$/.exec(url);
    if (!m || storageDown) return { ok: false, status: 500 };
    const name = m[1];
    if (!init.method) return name in objects ? { ok: true, status: 200, json: async () => objects[name] } : { ok: false, status: 400, json: async () => ({ statusCode: "404", error: "not_found" }) };
    if (init.method === "DELETE") { calls.deletes++; delete objects[name]; return { ok: true, status: 200 }; }
    if (lockStatus && name.endsWith(".lock")) return { ok: false, status: lockStatus };
    if (name in objects && init.headers["x-upsert"] !== "true") { calls.refused++; return { ok: false, status: 400, json: async () => ({ statusCode: "409", error: "Duplicate" }) }; }
    calls.creates++; objects[name] = JSON.parse(init.body); return { ok: true, status: 200 };
  };
  return { objects, calls, io: { apiKey: "ak", fetchImpl, cfg: { url: "https://x.supabase.co" }, key: "svc", day: DAY, singleFlight: true, pollMs: 10 } };
}
const lock = co => C.lockName(co), entry = co => C.cacheName(co);

test("single flight off: N concurrent first lookups make N calls (the lookup of before)", async () => {
  const f = fakes();
  const all = await Promise.all(Array.from({ length: 4 }, () => C.lookup("Book of the Month", { ...f.io, singleFlight: false })));
  assert.equal(f.calls.model, 4);
  assert.ok(all.every(r => r.source === "model"));
  assert.ok(!Object.keys(f.objects).some(k => k.endsWith(".lock")), "off: no marker");
});

test("single flight in one instance: N concurrent first lookups share one call; the first is the call, the rest are cache hits", async () => {
  for (const key of ["svc", ""]) {                       // with the bucket, and with none (no marker: the map alone)
    const f = fakes();
    const all = await Promise.all(Array.from({ length: 5 }, (_, i) => C.lookup(i % 2 ? "BOOK OF THE MONTH!" : "Book of the Month", { ...f.io, key })));
    assert.equal(f.calls.model, 1, `one call (key ${JSON.stringify(key)})`);
    assert.deepEqual(all.map(r => r.source), ["model", "cache", "cache", "cache", "cache"]);
    assert.ok(all.every(r => JSON.stringify(r.facts) === JSON.stringify(GOOD)));
    assert.deepEqual(all.map(r => r.searches), [1, 0, 0, 0, 0], "a shared result's searches are counted once");
    assert.equal(C.inflight.size, 0, "nothing left in flight");
    if (key) { assert.ok(!(lock("Book of the Month") in f.objects), "the marker is deleted"); assert.deepEqual(f.objects[entry("Book of the Month")].facts, GOOD); }
  }
  // factsFor from two writes at once: one call, the second write's stats count a cache hit
  const f = fakes();
  const [a, b] = await Promise.all([C.factsFor(["Zorbco"], f.io), C.factsFor(["zorbco"], f.io)]);
  assert.equal(f.calls.model, 1);
  assert.deepEqual([a.stats.called, a.stats.cached, b.stats.called, b.stats.cached], [1, 0, 0, 1]);
  assert.deepEqual(b.facts, [{ company: "zorbco", facts: GOOD }]);
});

test("single flight in one instance: the first caller leaving does not stop the call a second caller waits on; each caller keeps its own budget", async () => {
  const f = fakes({ ms: 80 });
  const ctl = new AbortController();
  const p1 = C.lookup("Acme Robotics", { ...f.io, signal: ctl.signal });
  const p2 = C.lookup("Acme Robotics", f.io);
  setTimeout(() => ctl.abort(), 10);
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.source, "failed", "the caller that left has no facts, as before");
  assert.equal(r2.source, "cache"); assert.deepEqual(r2.facts, GOOD); assert.equal(f.calls.model, 1);
  // a caller with a shorter budget than the shared call's stops at its own, never later
  const g = fakes({ ms: 300 });
  const long = C.lookup("Slowco", g.io), t0 = Date.now();
  const short = await C.lookup("Slowco", { ...g.io, timeoutMs: 40 });
  assert.equal(short.source, "failed"); assert.ok(Date.now() - t0 < 250, `${Date.now() - t0} ms`);
  assert.equal((await long).source, "model"); assert.equal(g.calls.model, 1);
  // every caller gone: the shared call is aborted and a new caller starts afresh
  const h = fakes({ ms: 200 }), c = new AbortController();
  const gone = C.lookup("Goneco", { ...h.io, signal: c.signal }); c.abort();
  assert.equal((await gone).source, "failed");
  assert.equal(C.inflight.size, 0);
  assert.equal((await C.lookup("Goneco", h.io)).source, "model");
});

test("the marker across instances: the winner calls, the loser reads the winner's entry; no second call", async () => {
  const f = fakes({ ms: 120 }), B = another();
  assert.notEqual(B.inflight, C.inflight, "two instances, two maps");
  const [a, b] = await Promise.all([C.lookup("Book of the Month", f.io), new Promise(r => setTimeout(r, 15)).then(() => B.lookup("Book of the Month", f.io))]);
  assert.equal(f.calls.model, 1, "one call across both instances");
  assert.equal(a.source, "model"); assert.equal(b.source, "cache"); assert.deepEqual(b.facts, GOOD);
  assert.equal(f.calls.refused, 1, "the loser's create was refused");
  assert.ok(!(lock("Book of the Month") in f.objects), "the winner deleted its marker");
  // the winner failed (no entry, marker deleted): the loser makes its own call within its budget
  const g = fakes({ ms: 60, fail: 1 }), B2 = another();
  const [x, y] = await Promise.all([C.lookup("Acme Robotics", g.io), new Promise(r => setTimeout(r, 15)).then(() => B2.lookup("Acme Robotics", g.io))]);
  assert.equal(x.source, "failed"); assert.equal(y.source, "model"); assert.deepEqual(y.facts, GOOD); assert.equal(g.calls.model, 2);
});

test("the marker: a stale one does not block; a fresh one held by nobody ends at the budget, never later; storage errors are the path of before", async () => {
  const now = Date.parse("2026-12-07T12:00:00Z"), clock = () => now;
  // stale (older than the budget): replaced, and the call made at once
  const f = fakes({ ms: 10 });
  f.objects[lock("Book of the Month")] = { at: now - (C.LIMITS.timeoutMs + C.LIMITS.cacheMs + 1) };
  let t0 = Date.now();
  const s = await C.lookup("Book of the Month", { ...f.io, now: clock });
  assert.equal(s.source, "model"); assert.equal(f.calls.model, 1); assert.ok(Date.now() - t0 < 300);
  assert.ok(!(lock("Book of the Month") in f.objects));
  // a fresh marker whose holder never writes (a winner still calling in another instance): the loser polls until its
  // own budget runs out and has no facts; it never calls and never takes longer
  const g = fakes();
  g.objects[lock("Zorbco")] = { at: now - 1000 };
  t0 = Date.now();
  const w = await C.lookup("Zorbco", { ...g.io, now: clock, timeoutMs: 150 });
  const ms = Date.now() - t0;
  assert.equal(w.source, "failed"); assert.equal(g.calls.model, 0); assert.ok(ms >= 140 && ms < 600, `${ms} ms`);
  // the holder writes its entry while the loser polls: the loser takes it
  const h = fakes();
  h.objects[lock("Quuxco")] = { at: now };
  setTimeout(() => { h.objects[entry("Quuxco")] = { company: "Quuxco", date: DAY, facts: GOOD, model: "m" }; delete h.objects[lock("Quuxco")]; }, 40);
  const q = await C.lookup("Quuxco", { ...h.io, now: clock });
  assert.equal(q.source, "cache"); assert.deepEqual(q.facts, GOOD); assert.equal(h.calls.model, 0);
  // the marker's create fails (5xx), or the whole bucket is down: the lookup of before (its own call, facts back)
  for (const o of [{ lockStatus: 500 }, { lockStatus: 403 }, { storageDown: true }]) {
    const d = fakes(o);
    const r = await C.lookup("Flimco", d.io);
    assert.equal(r.source, "model", JSON.stringify(o)); assert.deepEqual(r.facts, GOOD); assert.equal(d.calls.model, 1);
  }
  // takeLock on its own: held, then busy, then held again once stale
  const k = fakes(), io = { fetchImpl: k.io.fetchImpl, cfg: k.io.cfg, key: "svc", staleMs: 1000 };
  assert.equal(await C.takeLock("Lockco", { ...io, now: () => 0 }), "held");
  assert.equal(await C.takeLock("Lockco", { ...io, now: () => 500 }), "busy");
  assert.equal(await C.takeLock("Lockco", { ...io, now: () => 1501 }), "held");
  assert.deepEqual(k.objects[lock("Lockco")], { at: 1501 });
  assert.match(lock("Lockco"), /^open\/company\/[0-9a-f]{40}\.lock$/);
});
