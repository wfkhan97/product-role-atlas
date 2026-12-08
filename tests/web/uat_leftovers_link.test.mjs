// The link reader, hardened (LINK_HARDENING_ENABLED, web/api/link.js): a timer per redirect hop beside the whole
// read's, and the caps counted by claim (a slot object per read, created without upsert) instead of read-then-write.
// No network: the resolver, the transport, the streams and the bucket are fakes.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { Readable } from "stream";
import { require, web } from "./_load.mjs";

const L = require(path.join(web, "api", "link.js"));
const WORDS = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
const PAGE = `<html><head><title>Jane</title></head><body><p>${WORDS}</p></body></html>`;
const DNS = { "jane.example": ["93.184.216.34"], "slow.example": ["93.184.216.35"], "rebind.example": ["10.0.0.7"] };

// pages: url → { status, headers, body, ms (delay before the headers), stall: "signal" (rejects on abort) | "deaf"
// (never answers, ignores the signal), bodyStall (headers come, the body never ends) }; dnsStall: names that never resolve
function web_(pages, { dnsStall = [] } = {}) {
  const seen = [], destroyed = [];
  const lookup = async host => {
    if (dnsStall.includes(host)) return new Promise(() => {});
    if (!(host in DNS)) throw new Error("ENOTFOUND");
    return DNS[host].map(a => ({ address: a, family: 4 }));
  };
  const transport = async (url, opts) => {
    seen.push(url.href);
    const p = pages[url.href];
    if (!p) throw new Error("ECONNREFUSED");
    if (p.stall === "deaf") return new Promise(() => {});
    if (p.stall === "signal") return new Promise((_, rej) => opts.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    if (p.ms) await new Promise((res, rej) => { const t = setTimeout(res, p.ms); opts.signal.addEventListener("abort", () => { clearTimeout(t); rej(Object.assign(new Error("aborted"), { name: "AbortError" })); }); });
    const stream = p.bodyStall ? new Readable({ read() {} }) : Readable.from([Buffer.from(p.body || "")]);
    if (p.bodyStall) { const d = stream.destroy.bind(stream); stream.destroy = (...a) => { destroyed.push(url.href); return d(...a); }; }
    return { status: p.status || 200, headers: { "content-type": "text/html", ...(p.headers || {}) }, stream };
  };
  return { lookup, transport, seen, destroyed };
}
const timed = async fn => { const t0 = Date.now(); const r = await fn(); return [r, Date.now() - t0]; };

test("a hop that stalls times out on its own timer: the answer is timeout ('cannot read'), well inside the whole read", async () => {
  const pages = { "https://jane.example/a": { status: 302, headers: { location: "https://slow.example/b" } }, "https://slow.example/b": { stall: "signal" } };
  const [on, msOn] = await timed(() => L.read("https://jane.example/a", { ...web_(pages), hardened: true, hopMs: 60, timeoutMs: 3000 }));
  assert.deepEqual(on, { ok: false, reason: "timeout", redirects: 1 });
  assert.ok(msOn < 600, `hop timer, not the whole read: ${msOn} ms`);
  // off: the same stall runs to the whole read's timer (the behaviour of before)
  const [off, msOff] = await timed(() => L.read("https://jane.example/a", { ...web_(pages), timeoutMs: 250 }));
  assert.deepEqual(off, { ok: false, reason: "timeout", redirects: 1 });
  assert.ok(msOff >= 240, `${msOff} ms`);
  // a transport deaf to its signal, a name lookup that never answers, a body that never ends: each bounded all the same
  const deaf = await timed(() => L.read("https://slow.example/b", { ...web_({ "https://slow.example/b": { stall: "deaf" } }), hardened: true, hopMs: 60, timeoutMs: 3000 }));
  assert.equal(deaf[0].reason, "timeout"); assert.ok(deaf[1] < 600, `${deaf[1]} ms`);
  const dns = await timed(() => L.read("https://slow.example/b", { ...web_({}, { dnsStall: ["slow.example"] }), hardened: true, hopMs: 60, timeoutMs: 3000 }));
  assert.deepEqual(dns[0], { ok: false, reason: "timeout", redirects: 0 }); assert.ok(dns[1] < 600, `${dns[1]} ms`);
  const w = web_({ "https://jane.example/": { bodyStall: true } });
  const body = await timed(() => L.read("https://jane.example/", { ...w, hardened: true, hopMs: 60, timeoutMs: 200 }));
  assert.equal(body[0].reason, "timeout"); assert.ok(body[1] >= 190 && body[1] < 800, `the body is under the whole read's timer: ${body[1]} ms`);
  assert.deepEqual(w.destroyed, ["https://jane.example/"], "the stalled body's stream is closed");
  assert.ok(L.REASONS.includes("timeout"));
  assert.equal(L.LIMITS.hopMs, 4000); assert.equal(L.LIMITS.timeoutMs, 8000);
});

test("the hop timer is per hop, not cumulative; every hop still gets every check", async () => {
  // three hops of 70 ms under a 100 ms hop timer: each inside its own, the read ok
  const pages = { "https://jane.example/1": { ms: 70, status: 302, headers: { location: "/2" } }, "https://jane.example/2": { ms: 70, status: 302, headers: { location: "/3" } }, "https://jane.example/3": { ms: 70, body: PAGE } };
  const r = await L.read("https://jane.example/1", { ...web_(pages), hardened: true, hopMs: 100, timeoutMs: 3000 });
  assert.equal(r.ok, true); assert.equal(r.redirects, 2); assert.match(r.text, /word59/);
  // a redirect to a private address or a refused port is still refused before any connection
  for (const loc of ["http://169.254.169.254/", "https://rebind.example/", "https://jane.example:8443/", "http://[::1]/"]) {
    const w = web_({ "https://jane.example/a": { status: 302, headers: { location: loc } } });
    const b = await L.read("https://jane.example/a", { ...w, hardened: true });
    assert.equal(b.ok, false, loc); assert.ok(["blocked", "bad_url"].includes(b.reason), `${loc} ${b.reason}`);
    assert.deepEqual(w.seen, ["https://jane.example/a"], loc);
  }
  const many = { "https://jane.example/0": { status: 302, headers: { location: "/1" } }, "https://jane.example/1": { status: 302, headers: { location: "/2" } }, "https://jane.example/2": { status: 302, headers: { location: "/3" } }, "https://jane.example/3": { status: 302, headers: { location: "/4" } } };
  assert.deepEqual(await L.read("https://jane.example/0", { ...web_(many), hardened: true }), { ok: false, reason: "redirects", redirects: 4 });
});

// a bucket like the storage API: GET 400/404 on a missing object; POST without x-upsert on an existing object is
// refused (400 { statusCode: "409", error: "Duplicate" }, or 409 with `conflict: 409`); every request yields first, so
// concurrent requests interleave as they would over the network
function bucket({ conflict = 400, failSlot = false, failHint = false } = {}) {
  const objects = {}, log = [];
  const fetchImpl = async (url, init = {}) => {
    await new Promise(r => setImmediate(r));
    const m = /\/storage\/v1\/object\/maps\/(.+)$/.exec(url); if (!m) return { ok: false, status: 500 };
    const name = m[1], method = init.method || "GET"; log.push(`${method} ${name}`);
    if (method === "GET") return name in objects ? { ok: true, status: 200, json: async () => objects[name] } : { ok: false, status: 400, json: async () => ({ statusCode: "404" }) };
    if (failSlot && name.startsWith("link/slot/")) return { ok: false, status: 500, json: async () => ({}) };
    if (failHint && !name.startsWith("link/slot/")) return { ok: false, status: 500, json: async () => ({}) };
    if (name in objects && init.headers["x-upsert"] !== "true") return conflict === 409 ? { ok: false, status: 409, json: async () => ({}) } : { ok: false, status: 400, json: async () => ({ statusCode: "409", error: "Duplicate", message: "The resource already exists" }) };
    objects[name] = JSON.parse(init.body); return { ok: true, status: 200 };
  };
  return { objects, log, io: { fetchImpl, cfg: { url: "https://x.supabase.co" }, key: "svc" } };
}
const DAY = "2026-12-07";

test("caps by claim: twelve reads at once under a day cap of five let exactly five through; read-then-write (off) lets all twelve", async () => {
  for (const conflict of [400, 409]) {
    const b = bucket({ conflict });
    const out = await Promise.all(Array.from({ length: 12 }, (_, i) => L.countClaimed(`198.51.100.${i}`, DAY, { ip: 300, day: 5 }, b.io)));
    assert.equal(out.filter(o => !o.limited).length, 5, `exactly the cap (${conflict})`);
    assert.ok(out.filter(o => o.limited).every(o => o.limited === "day"));
    const slots = Object.keys(b.objects).filter(k => k.startsWith(`link/slot/day/${DAY}/`)).map(k => +k.split("/").pop()).sort((x, y) => x - y);
    assert.deepEqual(slots, [1, 2, 3, 4, 5], "slots 1..5, none past the cap");
  }
  const b = bucket();
  const off = await Promise.all(Array.from({ length: 12 }, (_, i) => L.count(`198.51.100.${i}`, DAY, { ip: 300, day: 5 }, b.io)));
  assert.equal(off.filter(o => !o.limited).length, 12, "the race of before: every read saw n 0");
  // one address, the ip cap: the same holds per scope
  const c = bucket();
  const one = await Promise.all(Array.from({ length: 6 }, () => L.countClaimed("203.0.113.9", DAY, { ip: 2, day: 100 }, c.io)));
  assert.equal(one.filter(o => !o.limited).length, 2); assert.ok(one.filter(o => o.limited).every(o => o.limited === "ip"));
});

test("caps by claim: the hint is where to start, never the gate; the counts of before carry over; storage requests per read", async () => {
  const b = bucket();
  // the count objects of before are the hint: a day at 7 claims slot 8 next
  b.objects["link/day.json"] = { date: DAY, n: 7 };
  assert.deepEqual(await L.countClaimed("198.51.100.1", DAY, { ip: 300, day: 2000 }, b.io), { limited: null });
  assert.ok(`link/slot/day/${DAY}/8` in b.objects); assert.deepEqual(b.objects["link/day.json"], { date: DAY, n: 8 });
  // a hint lost or behind: the taken slots are refused one by one and the count stays right
  for (let k = 1; k <= 7; k++) b.objects[`link/slot/day/${DAY}/${k}`] = {};
  b.objects["link/day.json"] = { date: DAY, n: 2 };
  b.log.length = 0;
  await L.countClaimed("198.51.100.2", DAY, { ip: 300, day: 2000 }, b.io);
  assert.ok(`link/slot/day/${DAY}/9` in b.objects, "slots 3..8 refused, 9 won");
  assert.equal(b.log.filter(l => l.startsWith(`POST link/slot/day/`)).length, 7);
  // yesterday's hint is no hint
  b.objects["link/day.json"] = { date: "2026-12-06", n: 1999 };
  assert.deepEqual(await L.countClaimed("198.51.100.3", DAY, { ip: 300, day: 2000 }, b.io), { limited: null });
  // a hint at the cap refuses with the two reads alone, no claim
  const full = bucket();
  full.objects["link/day.json"] = { date: DAY, n: 5 };
  assert.deepEqual(await L.countClaimed("198.51.100.4", DAY, { ip: 300, day: 5 }, full.io), { limited: "day" });
  assert.deepEqual(full.log.map(l => l.split(" ")[0]), ["GET", "GET"]);
  // storage requests for one read let through, no contention: 4 before (2 reads, 2 writes), 6 by claim (+ 2 creates)
  const x = bucket(), y = bucket();
  await L.count("198.51.100.5", DAY, { ip: 300, day: 2000 }, x.io);
  await L.countClaimed("198.51.100.5", DAY, { ip: 300, day: 2000 }, y.io);
  assert.equal(x.log.length, 4); assert.equal(y.log.length, 6);
  assert.equal(L.slotName("ip/abc.json", DAY, 3), `slot/ip/abc/${DAY}/3`);
});

test("caps by claim: a slot that cannot be created is upstream (as a storage error is today); a hint that cannot be written is not; the handler gates on the claim", async () => {
  await assert.rejects(L.countClaimed("198.51.100.1", DAY, { ip: 300, day: 5 }, bucket({ failSlot: true }).io), /storage 500/);
  const h = bucket({ failHint: true });
  assert.deepEqual(await L.countClaimed("198.51.100.1", DAY, { ip: 300, day: 5 }, h.io), { limited: null });
  assert.ok(`link/slot/day/${DAY}/1` in h.objects);
  // the handler, hardened: five requests at once from one address under an ip cap of two
  const b = bucket(), w = web_({ "https://jane.example/": { body: PAGE } });
  const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(x) { this.body = JSON.parse(x); } });
  const deps = { ...b.io, enabled: true, hardening: true, day: DAY, caps: { ip: 2, day: 100 }, lookup: w.lookup, transport: w.transport };
  const log = console.log; console.log = () => {};
  let rs;
  try { rs = await Promise.all(Array.from({ length: 5 }, async () => { const r = res(); await L({ method: "POST", headers: { host: "h", "x-real-ip": "198.51.100.7" }, body: { url: "https://jane.example/" } }, r, deps); return r; })); }
  finally { console.log = log; }
  assert.deepEqual(rs.map(r => r.statusCode).sort(), [200, 200, 429, 429, 429]);
  assert.equal(w.seen.length, 2, "only the two let through read the page");
  assert.ok(rs.filter(r => r.statusCode === 429).every(r => r.body.scope === "ip"));
  // a slot error answers 502 upstream and reads nothing
  const e = bucket({ failSlot: true }), r = res(), err = console.error; console.error = () => {};
  try { await L({ method: "POST", headers: { host: "h" }, body: { url: "https://jane.example/" } }, r, { ...e.io, enabled: true, hardening: true, day: DAY, lookup: w.lookup, transport: w.transport }); }
  finally { console.error = err; }
  assert.equal(r.statusCode, 502); assert.equal(w.seen.length, 2);
});
