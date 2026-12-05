// Find jobs off the main thread (2026-11-28): the store, the one answer per question, the messages between the page
// and the store (Jobs.host, Jobs.client; web/jobs.js, the last section) and web/jobs_worker.js itself, run here in a
// vm with a stand-in for the worker's globals. The browser side (a real Worker, the fallback) is
// tests/ui/jobs_worker.spec.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { web, require, readJson } from "./_load.mjs";

const J = require(path.join(web, "jobs.js"));
const FILE = readJson("jobs_open.json"), META = readJson("jobs_meta.json");
const tick = () => new Promise(r => setTimeout(r, 0));
const tables = meta => ({ roleNames: meta.role_labels, skillNames: meta.skill_ids.map(id => id.replace(/_/g, " ")), fieldByRole: Object.fromEntries(meta.rolesAll.map(id => [id, id.startsWith("tech.") ? "engineering" : id.startsWith("product.") ? "product" : "business"])), year: 2026 });
const FACETS = { field: ["product", "business", "engineering"], level: ["associate", "mid", "staff", "director"], entry: J.ENTRY_IDS, years: ["2", "5", "8"], group: ["fortune500", "startup", "mba_employer"], sponsor: J.SPONSOR, remote: [true], noclear: [true] };
const QUERY = { q: "product manager", filter: J.filterOf(J.parseState("remote=1&level=mid")), sort: "newest", page: 2, open: "", have: null, facets: FACETS, quick: [["sponsor", "yes"], ["entry", "grads"], ["remote", true]] };

// a store over the real file, loaded once
const STORE = J.openStore(FILE, true); STORE.ctx = J.tableCtx(STORE.meta, tables(STORE.meta));

test("openStore: the file without its postings is the meta; the counts are the file's own", () => {
  assert.equal(STORE.meta.nRows, FILE.rows.length);
  assert.equal(STORE.meta.nRows, META.n_open, "jobs_meta.json n_open");
  assert.equal(STORE.meta.nCompanies, META.n_companies);
  assert.deepEqual(STORE.meta.roles, FILE.roles); assert.deepEqual(STORE.meta.skill_ids, FILE.skill_ids);
  assert.ok(!("rows" in STORE.meta) && !("titles" in STORE.meta) && !("companies" in STORE.meta), "no posting crosses with the meta");
  assert.ok(JSON.stringify(STORE.meta).length < 40_000, "the meta is small: " + JSON.stringify(STORE.meta).length);
});

test("openStore without the tech set: its rows and roles are gone before anything counts them", () => {
  const s = J.openStore(FILE, false);
  assert.ok(s.rows.length > 0 && s.rows.every(r => r.set !== "tech"));
  assert.ok(s.meta.roles.every(id => !id.startsWith("tech.")));
  assert.deepEqual(s.meta.rolesAll, FILE.roles, "the rows index the whole list");
  if (META.without_tech) { assert.equal(s.meta.nRows, META.without_tech.n_open); assert.equal(s.meta.nCompanies, META.without_tech.n_companies); }
  assert.equal(FILE.rows.length, STORE.rows.length, "the file itself is not changed");
});

test("tableCtx: the names and fields the tables give, the namespace for a role they leave out", () => {
  const c = J.tableCtx({ roles: ["product.pm", "pmm"], role_labels: { "product.pm": "PM", pmm: "PMM" } }, { roleNames: { pmm: "Product Marketing Manager" }, skillNames: ["SQL", "Roadmaps"], fieldByRole: { pmm: "marketing" }, year: 2026 });
  assert.equal(c.roleName({ role: "pmm" }), "Product Marketing Manager"); assert.equal(c.roleName({ role: "x" }), "");
  assert.deepEqual(c.skillNames({ skills: [1, 0] }), ["Roadmaps", "SQL"]);
  assert.equal(c.fieldOf("pmm"), "marketing"); assert.equal(c.fieldOf("product.pm"), "product"); assert.equal(c.fieldOf("toString"), "");
  assert.equal(c.year, 2026); assert.deepEqual(c.roleIds, ["product.pm", "pmm"]); assert.equal(c.roleKey("pmm"), "pmm");
});

test("answer is the screen's old pipeline, step for step: search, filter, dedupe, fit, sort, page and the counts", () => {
  const ctx = STORE.ctx, ids = rows => rows.map(r => r.id);
  for (const q of [QUERY, { ...QUERY, q: "", filter: J.filterOf(J.blankState()), page: 1 }, { ...QUERY, q: "machine learning engineer zanzibar", filter: {}, sort: "best", page: 1 }, { ...QUERY, q: "analyst", sort: "fit", page: 1, have: FILE.skill_ids.slice(0, 40) }, { ...QUERY, q: "pm", sort: "company", page: 1, filter: J.filterOf(J.parseState("field=product&loc=new+york")) }]) {
    const a = J.answer(STORE, q);
    // the filters but Level, the dedupe, then Level on the copy the dedupe keeps (2026-12-04, the owner's item 7)
    const found = J.searchJobsRelaxed(STORE.rows, q.q, ctx), d0 = J.dedupe(J.filterJobs(found.rows, { ...q.filter, level: "" }, ctx));
    const d = { rows: d0.rows.filter(r => !q.filter.level || J.levelWord(r) === q.filter.level), dupes: d0.dupes };
    const have = q.have ? new Set(q.have) : null, fits = have ? new Map(d.rows.map(r => [r.id, J.fitOf(r, have, FILE.skill_ids)])) : null;
    const pg = J.pageOf(J.sortJobs(d.rows, q.sort, fits), q.page);
    assert.deepEqual(ids(a.rows), ids(pg.rows), `the page of "${q.q}"`);
    assert.deepEqual(a.rows, pg.rows);
    assert.deepEqual([a.from, a.to, a.total, a.pages, a.page, a.relaxed], [pg.from, pg.to, pg.total, pg.pages, pg.page, found.relaxed]);
    assert.equal(a.folded, d.rows.reduce((x, r) => x + (d.dupes[r.id] || 0), 0));
    for (const r of pg.rows) { assert.equal(a.dupes[r.id] || 0, d.dupes[r.id] || 0); if (fits) assert.deepEqual(a.fits[r.id], fits.get(r.id)); }
    assert.equal(a.fits === null, !have);
    // the counts beside the list count postings as the list shows them (2026-12-04)
    const L = { asList: true }, lv = r => !q.filter.level || J.levelWord(r) === q.filter.level;
    for (const facet of Object.keys(FACETS)) assert.deepEqual(a.counts[facet], J.facetCounts(found.rows, q.filter, facet, FACETS[facet], ctx, L), facet);
    const per = (rows, fn) => { const m = {}; for (const r of rows) { const k = fn(r); if (k) (m[k] ||= []).push(r); } return Object.fromEntries(Object.entries(m).map(([k, rs]) => [k, J.dedupe(rs).rows.filter(lv).length]).filter(([, n]) => n > 0)); };
    const cm = per(J.filterJobs(found.rows, { ...q.filter, company: "", level: "" }, ctx), r => r.company);
    const sm = per(J.filterJobs(found.rows, { ...q.filter, sector: "", level: "" }, ctx), r => r.sector);
    assert.deepEqual(a.companies, cm); assert.deepEqual(a.sectors, sm);
    assert.deepEqual(a.quick, q.quick.map(([k, v]) => J.facetCounts(found.rows, q.filter, k, [v], ctx, L)[v] || 0));
  }
  assert.ok(J.answer(STORE, { ...QUERY, q: "machine learning engineer zanzibar", filter: {} }).relaxed, "the all-but-one pass crosses too");
});

test("answer: the open posting comes with its row whatever the filters, and null for an id the file lacks", () => {
  const row = STORE.rows[STORE.rows.length - 1];
  const a = J.answer(STORE, { ...QUERY, q: "zanzibar", open: row.id });
  assert.equal(a.total, 0); assert.deepEqual(a.open, row);
  assert.equal(J.answer(STORE, { ...QUERY, open: "p0nothing" }).open, null);
  assert.equal(J.answer(STORE, QUERY).open, null);
});

test("an answer survives the crossing to the page (a structured clone), with true as a facet value", () => {
  const a = J.answer(STORE, QUERY), b = structuredClone(a);
  assert.deepEqual(b, a);
  assert.equal(typeof b.counts.remote[true], "number"); assert.equal(b.quick.length, 3);
  assert.ok(JSON.stringify(a).length < 400_000, "one page and its counts, not the file: " + JSON.stringify(a).length);
});

// ---------- the store's side of the messages ----------
const small = () => ({ ...FILE, rows: FILE.rows.slice(0, 400) });
function hosted(load, later) { const out = []; return { out, on: J.host(load || (async () => small()), m => out.push(m), later) }; }

test("host: load answers the meta, ctx answers ok, a query answers one page", async () => {
  const h = hosted();
  await h.on({ type: "load", id: 1, url: "data/jobs_open.json", tech: true });
  assert.deepEqual(Object.keys(h.out[0]), ["id", "ok", "meta"]); assert.equal(h.out[0].id, 1); assert.equal(h.out[0].meta.nRows, 400);
  h.on({ type: "ctx", id: 2, tables: tables(h.out[0].meta) });
  assert.deepEqual(h.out[1], { id: 2, ok: true });
  h.on({ type: "query", id: 3, query: { ...QUERY, q: "", filter: {}, page: 1 } });
  assert.equal(h.out.length, 2, "a query is answered on the next turn");
  await tick();
  assert.equal(h.out[2].id, 3); assert.equal(h.out[2].ok, true); assert.equal(h.out[2].answer.rows.length, 50);
});

test("host: find answers the row a link's ref names, or null (2026-12-02, the job in hand)", async () => {
  const h = hosted();
  await h.on({ type: "load", id: 1, url: "u", tech: true });
  const r = J.openStore(small(), true).rows[7];
  h.on({ type: "find", id: 2, ref: J.jobRefOf(r) });
  assert.deepEqual(h.out[1], { id: 2, ok: true, row: r });
  h.on({ type: "find", id: 3, ref: { job: "m999999", key: "ffffffffffffffff" } });
  assert.deepEqual(h.out[2], { id: 3, ok: true, row: null });
});

test("host: load is handed the url; a failed load answers ok false with the reason, and a later load can succeed", async () => {
  const urls = []; let fail = true;
  const h = hosted(async url => { urls.push(url); if (fail) throw new Error("data/jobs_open.json: 503"); return small(); });
  await h.on({ type: "load", id: 1, url: "data/jobs_open.json", tech: true });
  assert.deepEqual(h.out[0], { id: 1, ok: false, error: "data/jobs_open.json: 503" });
  h.on({ type: "query", id: 2, query: QUERY });
  assert.deepEqual(h.out[1], { id: 2, ok: false, error: "the postings are not loaded" });
  fail = false; await h.on({ type: "load", id: 3, url: "data/jobs_open.json", tech: true });
  assert.equal(h.out[2].ok, true); assert.deepEqual(urls, ["data/jobs_open.json", "data/jobs_open.json"]);
});

test("host: messages that come while the file loads wait for it, in order", async () => {
  let release; const gate = new Promise(r => { release = r; });
  const h = hosted(async () => { await gate; return small(); });
  const p = h.on({ type: "load", id: 1, url: "u", tech: true });
  h.on({ type: "ctx", id: 2, tables: {} }); h.on({ type: "query", id: 3, query: { ...QUERY, q: "", filter: {}, page: 1 } });
  await tick(); assert.equal(h.out.length, 0);
  release(); await p; await tick(); await tick();
  assert.deepEqual(h.out.map(m => [m.id, m.ok]), [[1, true], [2, true], [3, true]]);
});

test("host: of the queries that queue up only the last is worked out; the others are stale at once", () => {
  let run = null; const h = hosted(null, fn => { run = fn; });
  return h.on({ type: "load", id: 1, url: "u", tech: true }).then(() => {
    h.on({ type: "ctx", id: 2, tables: {} });
    h.on({ type: "query", id: 3, query: { ...QUERY, q: "analyst", filter: {}, page: 1 } });
    h.on({ type: "query", id: 4, query: { ...QUERY, q: "engineer", filter: {}, page: 1 } });
    h.on({ type: "query", id: 5, query: { ...QUERY, q: "", filter: {}, page: 1 } });
    assert.deepEqual(h.out.slice(2), [{ id: 3, ok: true, stale: true }, { id: 4, ok: true, stale: true }]);
    run();
    assert.equal(h.out.length, 5); assert.equal(h.out[4].id, 5); assert.equal(h.out[4].answer.total > 0, true);
    h.on({ type: "query", id: 6, query: { ...QUERY, q: "", filter: {}, page: 1 } }); run();
    assert.equal(h.out[5].id, 6, "the next query is taken up after the turn");
  });
});

test("host: an unknown message and a query that throws answer ok false, and the host goes on", async () => {
  const h = hosted();
  await h.on({ type: "load", id: 1, url: "u", tech: true });
  h.on({ type: "nonsense", id: 2 }); h.on(null); h.on("text");
  assert.deepEqual(h.out[1], { id: 2, ok: false, error: "unknown message" }); assert.equal(h.out.length, 2);
  h.on({ type: "query", id: 3, query: { q: "", quick: [1] } }); await tick();   // quick wants pairs: this throws inside answer
  assert.equal(h.out[2].id, 3); assert.equal(h.out[2].ok, false);
  h.on({ type: "query", id: 4, query: {} }); await tick();
  assert.equal(h.out[3].ok, true);
});

// ---------- the page's side: the stale rule and the fallback ----------
// a stand-in for a Worker: it keeps what is posted; the test answers by hand, in any order
function fakeWorker() { const w = { got: [], ended: false, postMessage(m) { w.got.push(m); }, terminate() { w.ended = true; }, say(m) { w.onmessage({ data: m }); } }; return w; }

test("client: a later query wins; the earlier one resolves to null at once and its late answer is dropped", async () => {
  const w = fakeWorker(), c = J.client({ url: "u", tech: () => true, spawn: () => w, load: () => { throw new Error("the page must not load"); } });
  const loaded = c.load(); assert.equal(c.mode(), "worker");
  assert.deepEqual(w.got[0], { type: "load", id: 1, url: "u", tech: true });
  w.say({ id: 1, ok: true, meta: { nRows: 7 } }); assert.deepEqual(await loaded, { nRows: 7 });
  assert.equal(c.load(), loaded, "one load per client");
  const first = c.query({ q: "a" }), second = c.query({ q: "ab" });
  assert.equal(await first, null, "superseded before any answer came");
  w.say({ id: w.got[1].id, ok: true, answer: { total: 1 } });   // the first query's answer, late
  w.say({ id: w.got[2].id, ok: true, answer: { total: 2 } });
  assert.deepEqual(await second, { total: 2 });
  const third = c.query({ q: "abc" }); w.say({ id: w.got[3].id, ok: true, answer: { total: 3 } });
  assert.deepEqual(await third, { total: 3 }, "a query with no later one gets its answer");
});

test("client: answers out of order still give the last query its own answer; a stale mark from the store is null", async () => {
  const w = fakeWorker(), c = J.client({ url: "u", spawn: () => w });
  c.load(); w.say({ id: 1, ok: true, meta: {} });
  const a = c.query({ q: "a" }), b = c.query({ q: "b" }), ida = w.got[1].id, idb = w.got[2].id;
  w.say({ id: idb, ok: true, answer: { q: "b" } }); w.say({ id: ida, ok: true, answer: { q: "a" } });
  assert.equal(await a, null); assert.deepEqual(await b, { q: "b" });
  const d = c.query({ q: "d" }); w.say({ id: w.got[3].id, ok: true, stale: true });
  assert.equal(await d, null);
});

test("client: an error answer rejects, and a failed load can be asked again", async () => {
  const w = fakeWorker(), c = J.client({ url: "u", spawn: () => w });
  const p = c.load(); w.say({ id: 1, ok: false, error: "u: 503" });
  await assert.rejects(p, /u: 503/);
  const again = c.load(); assert.notEqual(again, p); w.say({ id: 2, ok: true, meta: { nRows: 1 } });
  assert.deepEqual(await again, { nRows: 1 });
});

for (const [name, spawn] of [["no spawn", undefined], ["spawn gives null (no Worker in this browser, or the flag off)", () => null], ["spawn throws", () => { throw new Error("SecurityError"); }]]) {
  test(`client fallback, ${name}: the same host runs on the page`, async () => {
    const urls = [], c = J.client({ url: "data/jobs_open.json", tech: true, spawn, load: async url => { urls.push(url); return small(); } });
    const meta = await c.load(); assert.equal(c.mode(), "page"); assert.equal(meta.nRows, 400); assert.deepEqual(urls, ["data/jobs_open.json"]);
    assert.equal(await c.setCtx(tables(meta)), true);
    const a = c.query({ ...QUERY, q: "manager", filter: {}, page: 1 }), b = c.query({ ...QUERY, q: "", filter: {}, page: 1 });
    assert.equal(await a, null, "the stale rule holds on the page too");
    assert.equal((await b).rows.length, 50);
  });
}

test("client fallback: a worker that errors is ended, the page takes over and what was not answered is sent again", async () => {
  const w = fakeWorker(), fell = [];
  const c = J.client({ url: "u", tech: true, spawn: () => w, load: async () => small(), onFallback: e => fell.push(e) });
  const loaded = c.load();
  let prevented = false; w.onerror({ message: "Script error", preventDefault() { prevented = true; } });   // the worker's script did not load
  assert.equal(w.ended, true); assert.equal(c.mode(), "page"); assert.equal(fell.length, 1); assert.equal(prevented, true);
  assert.equal((await loaded).nRows, 400, "the load that was waiting is answered by the page");
  assert.equal((await c.query({ ...QUERY, q: "", filter: {}, page: 1 })).rows.length, 50);
  w.onerror({}); assert.equal(fell.length, 1, "one fallback");
});

test("client fallback mid-way: the load and the ctx are replayed before the waiting query", async () => {
  const w = fakeWorker(), c = J.client({ url: "u", tech: true, spawn: () => w, load: async () => small() });
  const loaded = c.load(); w.say({ id: 1, ok: true, meta: J.openStore(small(), true).meta });
  const meta = await loaded;
  const ctxP = c.setCtx(tables(meta)); w.say({ id: 2, ok: true }); await ctxP;
  const stale = c.query({ ...QUERY, q: "analyst", filter: {}, page: 1 }), waiting = c.query({ ...QUERY, q: "manager", filter: {}, page: 1 });
  w.onmessageerror({});
  assert.equal(await stale, null);
  const a = await waiting, want = J.openStore(small(), true); want.ctx = J.tableCtx(want.meta, tables(want.meta));
  assert.deepEqual(a, J.answer(want, { ...QUERY, q: "manager", filter: {}, page: 1 }), "searched with the names the ctx gave");
  assert.ok(a.total > 0);
});

test("client fallback: postMessage that throws falls back too", async () => {
  const w = fakeWorker(); w.postMessage = () => { throw new Error("DataCloneError"); };
  const c = J.client({ url: "u", tech: true, spawn: () => w, load: async () => small() });
  assert.equal((await c.load()).nRows, 400); assert.equal(c.mode(), "page");
});

// ---------- web/jobs_worker.js itself, with the globals a worker has ----------
test("jobs_worker.js: imports copy.js and jobs.js, fetches the url it is told and answers by postMessage", async () => {
  const posted = [], fetched = [], imported = [];
  const self = { setTimeout, console, postMessage: m => posted.push(m) };
  self.self = self;
  self.fetch = async url => { fetched.push(url); return url === "data/missing.json" ? { ok: false, status: 404 } : { ok: true, json: async () => small() }; };
  const ctx = vm.createContext(self);
  self.importScripts = (...files) => { for (const f of files) { imported.push(f); vm.runInContext(fs.readFileSync(path.join(web, f), "utf8"), ctx, { filename: f }); } };
  vm.runInContext(fs.readFileSync(path.join(web, "jobs_worker.js"), "utf8"), ctx, { filename: "jobs_worker.js" });
  assert.deepEqual(imported, ["copy.js", "jobs.js"]);
  assert.equal(typeof self.onmessage, "function");
  self.onmessage({ data: { type: "load", id: 1, url: "data/missing.json", tech: true } });
  await tick(); await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(posted[0])), { id: 1, ok: false, error: "data/missing.json: 404" });
  self.onmessage({ data: { type: "load", id: 2, url: "data/jobs_open.json", tech: false } });
  self.onmessage({ data: { type: "ctx", id: 3, tables: {} } });
  self.onmessage({ data: { type: "query", id: 4, query: { q: "", filter: {}, sort: "newest", page: 1 } } });
  for (let i = 0; i < 20 && posted.length < 4; i++) await tick();
  assert.deepEqual(fetched, ["data/missing.json", "data/jobs_open.json"]);
  assert.deepEqual(posted.slice(1).map(m => [m.id, m.ok]), [[2, true], [3, true], [4, true]]);
  assert.ok(posted[3].answer.rows.length > 0 && posted[3].answer.rows.every(r => r.set !== "tech"));
});

// ---------- the screen asks; it does not search ----------
test("app.js runs no search or filter of its own: every question goes through the client", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  for (const fn of ["searchJobs", "searchJobsRelaxed", "filterJobs", "facetCounts", "sortJobs", "dedupe", "pageOf", "rowsOf"]) assert.ok(!app.includes(`Jobs.${fn}(`), `app.js calls Jobs.${fn}`);
  assert.ok(app.includes("search.query("), "the draw asks the client");
  // route() starts the guide's tips when the screen's function returns: it returns after the first answer is drawn
  assert.ok(/\n    await draw\(\);[^\n]*\n  \}\n/.test(app), "jobsScreen awaits its first draw");
  assert.ok(/new Worker\(assetUrl\("jobs_worker\.js"\)\)/.test(app) && app.includes("JOBS_WORKER_ENABLED"), "the worker starts behind its flag");
  assert.ok(fs.existsSync(path.join(web, "jobs_worker.js")));
  assert.ok(!fs.readFileSync(path.join(web, "index.html"), "utf8").includes("jobs_worker.js"), "the worker script is not a page script");
  const config = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(config, /JOBS_WORKER_ENABLED: (true|false),/);
});

// the front door's Newest (2026-12-04, spec 3.8, finding S5): query.mix crosses to the store like every other part of
// the question, so the worker and the page give one order; over the real file page one is not the companies of A
test("mix: the host answers the same mixed Newest as answer() on the page; page one mixes the alphabet; pages agree", async () => {
  const q = { ...QUERY, q: "", filter: {}, page: 1, mix: true };
  const onPage = J.answer(STORE, q), plain = J.answer(STORE, { ...q, mix: false });
  const h = hosted(async () => FILE);
  await h.on({ type: "load", id: 1, url: "u", tech: true });
  h.on({ type: "ctx", id: 2, tables: tables(h.out[0].meta) });
  h.on({ type: "query", id: 3, query: q }); await tick();
  assert.deepEqual(h.out[2].answer.rows.map(r => r.id), onPage.rows.map(r => r.id), "the worker's order is the page's");
  const letters = a => new Set(a.rows.map(r => r.company[0].toUpperCase())).size;
  assert.ok(letters(onPage) > 8, "page one, mixed: " + letters(onPage) + " first letters");
  assert.ok(letters(onPage) > letters(plain), `mixed ${letters(onPage)} letters, plain ${letters(plain)}`);
  assert.deepEqual(J.answer(STORE, q).rows.map(r => r.id), onPage.rows.map(r => r.id), "the same order on the next ask");
  const day = r => (J.dateOf(r) || { date: "" }).date, p2 = J.answer(STORE, { ...q, page: 2 });
  const both = [...onPage.rows, ...p2.rows];
  assert.equal(new Set(both.map(r => r.id)).size, both.length, "page two repeats nothing of page one");
  for (let i = 1; i < both.length; i++) assert.ok(!day(both[i]) || day(both[i - 1]) >= day(both[i]), "the days still newest first");
});

// The owner's item 7 (2026-12-04): with Product Manager picked, Level's counts added up to 7,540 under a line of 3,933
// postings. A Product Manager posting is held by the product set (product.pm) and the MBA set (product_manager), and
// the counts were taken before the dedupe that folds the two copies (121 postings the two sets read at two levels).
// Now each count is what its click leaves, and Level is read on the copy the list shows, so the levels add up.
test("answer's counts are the list's: each value's count is the total its click shows, each posting once", () => {
  const base = { q: "", sort: "newest", page: 1, open: "", have: null, quick: [["sponsor", "yes"], ["entry", "grads"], ["remote", true]] };
  const levels = ["", "associate", "mid", "staff", "director"];
  const a = J.answer(STORE, { ...base, filter: J.filterOf(J.parseState("role=product.pm")), facets: { level: levels, role: ["product.pm"], sponsor: J.SPONSOR } });
  assert.ok(a.folded > 0, "the role's postings hold copies");
  assert.equal(a.counts.level[""], a.total, "the whole of Level is the count line");
  assert.equal(a.counts.role["product.pm"], a.total, "the role's own count is the count line");
  for (const v of levels.slice(1)) {
    const b = J.answer(STORE, { ...base, filter: J.filterOf(J.parseState(`role=product.pm&level=${v}`)), facets: {} });
    assert.equal(a.counts.level[v], b.total, `Level ${v}: the count is what the click shows`);
  }
  for (const v of J.SPONSOR) assert.equal(a.counts.sponsor[v], J.answer(STORE, { ...base, filter: J.filterOf(J.parseState(`role=product.pm&sponsor=${v}`)), facets: {} }).total, `sponsor ${v}`);
  assert.equal(a.quick[0], a.counts.sponsor.yes, "the quick filter counts as its rail row does");
  const sum = levels.slice(1).reduce((t, v) => t + a.counts.level[v], 0);
  assert.equal(sum, a.total, "the levels add up to the line: a posting the two sets read at two levels is at the level of the copy shown");
  const top = Object.entries(a.companies).sort((x, y) => y[1] - x[1])[0];
  assert.equal(top[1], J.answer(STORE, { ...base, filter: J.filterOf(J.parseState(`role=product.pm&company=${encodeURIComponent(top[0])}`)), facets: {} }).total, "a company's count is what its click shows");
});
