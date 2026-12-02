// Find jobs remembers (2026-12-02, CONFIG.JOBS_TRACK_ENABLED): the key a mark is kept on and that it outlives a
// refresh (two files in the shape of jobs_open.json, the same postings renumbered, moved and re-prefixed), the New rule
// at its day boundary, the filter over the marks, the counts of the count line, Jobs.answer with marks on the page's
// path and across a worker's message boundary, and web/state.js's requests for the two tables (paged reads, one column
// per write, Forget only with the flag). The screen itself is tests/ui/jobs_track.spec.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { web, require, readJson } from "./_load.mjs";

const J = require(path.join(web, "jobs.js"));
const Copy = require(path.join(web, "copy.js"));
const stateFactory = require(path.join(web, "state.js"));
const root = path.resolve(web, "..");
const tick = () => new Promise(r => setTimeout(r, 0));

// ---------- two refreshes of the same postings ----------
// The first file: five postings. The second: the same five, each with another number (build_graph renumbers), in
// another order, the companies in another order (so another companyIdx), the URL prefixes cut differently, and the URL
// changes a refresh makes while the posting stays (Bank of America's per-visit suffix, Workday's /apply, an Ashby board
// renamed, a tracking parameter, the host's case, a trailing slash, a fragment). And one posting whose URL changed for
// real: another Greenhouse job id. And one row with no URL.
const LEVELS = { product: ["associate", "mid"], mba: ["associate", "mid"], tech: ["associate", "mid"] };
const FILE_A = {
  generated: "2026-11-28", levels: LEVELS, skill_ids: [], flags: J.FLAGS,
  companies: [
    { name: "Bank of America", group: "fortune50", sector: "Banking", url_prefix: "https://careers.bankofamerica.com/en-us/job-detail/" },
    { name: "CVS Health", group: "fortune10", sector: "Health", url_prefix: "https://cvshealth.wd1.myworkdayjobs.com/CVS_Health_Careers/job/" },
    { name: "Beacon", group: "startup", sector: "Software", url_prefix: "" },
    { name: "Acme", group: "startup", sector: "Software", url_prefix: "" },
    { name: "Robin", group: "startup", sector: "Fintech", url_prefix: "" },
  ],
  locations: ["New York, NY", "Remote"], roles: ["product_manager"], titles: ["Product Manager", "Director, Product", "PM, Growth", "Analyst", "Associate"],
  rows: [
    [10, 0, 0, 0, 1, 0, 1, [], "26034523/product-manager-vaulting-esomprank-vmx1amhydn-42", "2026-11-20", null],
    [11, 1, 0, 1, 1, 1, 1, [], "Work-At-Home-Arizona/Director--Product_R1054125", "2026-11-28", null],
    [12, 2, 0, 2, 0, 0, 1, [], "https://jobs.ashbyhq.com/beaconsoftware/DB75070D-0848-434F-8605-FF3E267FAEE9", "2026-11-28", null],
    [13, 3, 0, 3, 0, 0, 1, [], "https://Acme.example.com/careers/analyst/?utm_source=x&b=2&a=1#top", "2026-11-10", null],
    [14, 4, 0, 4, 0, 0, 1, [], "https://boards.greenhouse.io/robin/jobs/8204521?t=x&gh_jid=8204521", "2026-11-10", null],
    [15, 3, 0, 0, 0, 1, 1, [], "", "2026-11-10", null],
  ],
};
const FILE_B = {
  generated: "2026-12-02", levels: LEVELS, skill_ids: [], flags: J.FLAGS,
  companies: [
    { name: "Robin", group: "startup", sector: "Fintech", url_prefix: "https://job-boards.greenhouse.io/robin/jobs/" },
    { name: "Acme", group: "startup", sector: "Software", url_prefix: "https://www.acme.example.com/" },
    { name: "Beacon", group: "startup", sector: "Software", url_prefix: "https://jobs.ashbyhq.com/" },
    { name: "CVS Health", group: "fortune10", sector: "Health", url_prefix: "" },
    { name: "Bank of America", group: "fortune50", sector: "Banking", url_prefix: "https://careers.bankofamerica.com/" },
  ],
  locations: ["Remote", "New York, NY"], roles: ["product_manager"], titles: ["Associate", "Analyst", "PM, Growth", "Director, Product", "Product Manager"],
  rows: [
    [3, 0, 0, 0, 0, 1, 1, [], "8204521", "2026-11-10", null],
    [4, 1, 0, 1, 0, 1, 1, [], "careers/analyst?a=1&b=2", "2026-11-10", null],
    [5, 2, 0, 2, 0, 1, 1, [], "beaconholdings/db75070d-0848-434f-8605-ff3e267faee9", "2026-11-28", null],
    [6, 3, 0, 3, 1, 0, 1, [], "https://cvshealth.wd1.myworkdayjobs.com/CVS_Health_Careers/job/Work-At-Home-Arizona/Director--Product_R1054125/apply", "2026-11-28", null],
    [7, 4, 0, 4, 1, 1, 1, [], "en-us/job-detail/26034523/product-manager-vaulting-esomprank-l1o6glvli4-44", "2026-11-20", null],
    // a new posting at Robin: another Greenhouse job, so another key
    [8, 0, 0, 1, 0, 1, 1, [], "8999999", "2026-12-02", null],
  ],
};
const byTitle = rows => Object.fromEntries(rows.map(r => [r.company + "|" + r.title, r]));

test("the key: the same posting in two refreshes has the same key, though its number, row and company index changed", () => {
  const a = byTitle(J.rowsOf(FILE_A)), b = byTitle(J.rowsOf(FILE_B));
  const same = ["Bank of America|Product Manager", "CVS Health|Director, Product", "Beacon|PM, Growth", "Acme|Analyst", "Robin|Associate"];
  for (const t of same) {
    assert.notEqual(a[t].id, b[t].id, t + ": the row id is not the key");
    assert.notEqual(a[t].url, b[t].url, t + ": the URL as written changed");
    assert.match(J.jobKey(a[t].url), /^[0-9a-f]{16}$/);
    assert.equal(J.jobKey(a[t].url), J.jobKey(b[t].url), t);
  }
  assert.equal(new Set(same.map(t => J.jobKey(a[t].url))).size, same.length, "five postings, five keys");
  // a changed requisition is another posting: a new key
  const robinNew = J.rowsOf(FILE_B).find(r => r.id === "m8");
  assert.notEqual(J.jobKey(robinNew.url), J.jobKey(b["Robin|Associate"].url));
  // no URL: no key
  assert.equal(J.jobKey(J.rowsOf(FILE_A).find(r => r.id === "m15").url), "");
  assert.equal(J.jobKey("not a url"), ""); assert.equal(J.jobKey("mailto:a@b.co"), ""); assert.equal(J.jobKey(null), "");
});

test("canonicalUrl: an ATS id where the URL carries one, else the URL normalised", () => {
  const c = J.canonicalUrl;
  assert.equal(c("https://www.betterment.com/careers/current-openings/job?gh_jid=8231561&gh_jid=8231561"), "greenhouse:8231561");
  assert.equal(c("https://app.careerpuck.com/job-board/domino-data-lab/job/8187025?gh_jid=8187025"), c("https://job-boards.greenhouse.io/dominodatalab/jobs/8187025"), "a board's own page and Greenhouse's: one posting");
  assert.equal(c("https://jobs.lever.co/aledade/946d319e-f8c4-4d11-835d-59db22227213"), "lever:946d319e-f8c4-4d11-835d-59db22227213");
  assert.equal(c("https://jobs.smartrecruiters.com/AristaNetworks/744000150515129-technical-program-manager-hardware-pel-?oga=true"), "smartrecruiters:744000150515129");
  assert.equal(c("https://www.amazon.jobs/en/jobs/10574707/principal-product-manager"), "amazon:10574707");
  assert.equal(c("https://3m.wd1.myworkdayjobs.com/Search/job/US-California-Irvine/Global-Product-Management-Analyst_R01169588"), "workday:3m:r01169588");
  assert.equal(c("https://3m.wd1.myworkdayjobs.com/Other/job/US-Remote/Retitled-Analyst_R01169588/apply/"), "workday:3m:r01169588", "a retitle or a move keeps the requisition");
  assert.equal(c("HTTP://Example.COM/Jobs/42/?utm_campaign=x&ref=y&z=1#apply"), "https://example.com/Jobs/42?z=1", "the path keeps its case");
  assert.equal(c("https://example.com/"), "https://example.com/");
  assert.equal(c("https://example.com:8443/a"), "https://example.com:8443/a");
  assert.notEqual(c("https://example.com/job?id=1"), c("https://example.com/job?id=2"), "a parameter that names the job stays");
});

test("the key on the real file: every row has one, no two distinct postings share one, and the counts the PR reports", () => {
  const rows = J.rowsOf(readJson("jobs_open.json"));
  const empty = rows.filter(r => !J.jobKey(r.url)).length, canon = new Set(rows.map(r => J.canonicalUrl(r.url))), keys = new Set(rows.map(r => J.jobKey(r.url)));
  assert.equal(keys.size, canon.size, "no two canonical URLs hash to one key");
  assert.equal(empty, rows.filter(r => !r.url).length, "a key for every row with a URL");
  assert.ok(keys.size > rows.length * 0.85 && keys.size <= new Set(rows.map(r => r.url)).size, `${rows.length} rows, ${keys.size} keys`);
  console.log(`jobs_open.json: ${rows.length} rows, ${new Set(rows.map(r => r.url)).size} distinct URLs, ${keys.size} distinct keys, ${empty} without a URL`);
});

test("marks kept on the first file's keys hold on the second file's rows", () => {
  const A = J.openStore(FILE_A, true), B = J.openStore(FILE_B, true);
  const a = byTitle(A.rows);
  // the person, on the first file: Bank of America applied, CVS visited, Beacon seen
  const marks = { [J.jobKey(a["Bank of America|Product Manager"].url)]: 3, [J.jobKey(a["CVS Health|Director, Product"].url)]: 2, [J.jobKey(a["Beacon|PM, Growth"].url)]: 1 };
  B.marks = J.marksOf(marks);
  const q = view => J.answer(B, { q: "", filter: {}, sort: "company", page: 1, open: "", track: { since: null, view } });
  assert.deepEqual(q("applied").rows.map(r => r.company), ["Bank of America"]);
  assert.deepEqual(q("unseen").rows.map(r => r.company).sort(), ["Acme", "Robin", "Robin"], "the new Robin posting is not seen; the old one neither");
  assert.equal(q("all").nApplied, 1);
});

// ---------- New ----------
test("New: first seen on or after the day of the previous visit; nothing without a previous visit; never without first_seen", () => {
  const row = d => ({ first_seen: d });
  assert.equal(J.isNew(row("2026-11-29"), "2026-11-29"), true, "first seen on the day of the visit: New (it may have come after the visit)");
  assert.equal(J.isNew(row("2026-11-30"), "2026-11-29"), true);
  assert.equal(J.isNew(row("2026-11-28"), "2026-11-29"), false, "the day before the visit: seen then");
  assert.equal(J.isNew(row("2026-12-02"), null), false, "the first visit: nothing is New");
  assert.equal(J.isNew(row(null), "2026-11-01"), false, "the product set has no first_seen: never New");
  assert.equal(J.isNew(null, "2026-11-01"), false);
  // the day of a visit is the person's own (the browser's time zone)
  const at = new Date(2026, 10, 29, 23, 30);   // 29 Nov, 23:30 here
  assert.equal(J.visitDay(at.toISOString()), "2026-11-29");
  assert.equal(J.visitDay(new Date(2026, 0, 5, 0, 5).toISOString()), "2026-01-05");
  assert.equal(J.visitDay(null), null); assert.equal(J.visitDay("nonsense"), null);
});

// ---------- the filter and the counts ----------
// rows that fold (one title at one company in one place, two URLs) and a set of marks
const FOLD = {
  generated: "2026-12-02", levels: LEVELS, skill_ids: [], flags: J.FLAGS,
  companies: [{ name: "Acme", group: "startup", sector: "Software", url_prefix: "https://acme.example.com/jobs/" }, { name: "Zeta", group: "startup", sector: "Software", url_prefix: "https://zeta.example.com/jobs/" }],
  locations: ["New York, NY"], roles: ["product_manager"], titles: ["Product Manager", "Analyst", "Associate"],
  rows: [
    [1, 0, 0, 0, 0, 0, 1, [], "1", "2026-12-02", null],   // Acme PM, New York: shown
    [2, 0, 0, 0, 0, 0, 1, [], "2", "2026-11-01", null],   // the same title, place and employer at another URL: folded
    [3, 0, 0, 1, 0, 0, 1, [], "3", "2026-11-29", null],
    [4, 1, 0, 2, 0, 0, 1, [], "4", "2026-11-28", null],
    [5, 1, 0, 1, 0, 0, 1, [], "", "2026-12-01", null],    // no URL: no key, never marked
  ],
};
const store = marks => { const st = J.openStore(FOLD, true); st.marks = J.marksOf(marks || {}); return st; };
const key = n => J.jobKey("https://acme.example.com/jobs/" + n), zkey = n => J.jobKey("https://zeta.example.com/jobs/" + n);
const ask = (st, view, since, extra) => J.answer(st, { q: "", filter: {}, sort: "company", page: 1, open: "", track: { since, view }, ...(extra || {}) });

test("the filter: All, Not seen, Applied; the view runs before the fold, so an applied twin is never hidden", () => {
  const st = store({ [key(2)]: 3, [key(3)]: 1, [zkey(4)]: 2 });
  assert.deepEqual(ask(st, "all").rows.map(r => r.id).sort(), ["m1", "m3", "m4", "m5"], "the twin m2 folds under m1");
  assert.deepEqual(ask(st, "applied").rows.map(r => r.id), ["m2"], "the twin applied to shows under Applied");
  assert.deepEqual(ask(st, "unseen").rows.map(r => r.id), ["m1", "m5"], "the rows with no mark; a row with no key is never marked");
  assert.equal(ask(st, "all").folded, 1); assert.equal(ask(st, "applied").folded, 0);
  for (const v of ["all", "unseen", "applied"]) assert.equal(J.viewHit(0, v), v !== "applied");
  assert.equal(J.viewHit(3, "applied"), true); assert.equal(J.viewHit(2, "applied"), false); assert.equal(J.viewHit(1, "unseen"), false);
});

test("the counts: New and applied over the whole list (not the page), after the fold, as total is; keys for the rows shown", () => {
  const st = store({ [key(1)]: 3, [key(2)]: 3, [zkey(4)]: 3 });
  const a = ask(st, "all", "2026-11-29");
  assert.equal(a.total, 4);
  assert.equal(a.nNew, 3, "m1 (12-02), m3 (11-29, the visit's own day), m5 (12-01); not m4 (11-28)");
  assert.equal(a.nApplied, 2, "m1 and m4; m2 is m1's twin and counts once, as the Applied view shows it");
  assert.equal(ask(st, "applied", "2026-11-29").total, a.nApplied, "the count under All is the Applied view's total");
  assert.equal(ask(st, "unseen", "2026-11-29").nApplied, 0);
  // a twin applied to while the posting shown is not: the count still has it, as the Applied view does
  const twin = store({ [key(2)]: 3 });
  assert.equal(ask(twin, "all").nApplied, 1); assert.deepEqual(ask(twin, "applied").rows.map(r => r.id), ["m2"]);
  assert.equal(ask(st, "all", null).nNew, 0, "no previous visit: no New");
  assert.deepEqual(a.keys, { m1: key(1), m3: key(3), m4: zkey(4), m5: "" });
  // over the whole list: a page of one row still counts the four
  const big = J.openStore({ ...FOLD, titles: Array.from({ length: 120 }, (_, i) => "Job " + i), rows: Array.from({ length: 120 }, (_, i) => [i + 1, i % 2, 0, i, 0, 0, 1, [], String(1000 + i), "2026-12-02", null]) }, true);
  big.marks = J.marksOf(Object.fromEntries(Array.from({ length: 120 }, (_, i) => [J.jobKey(`https://${i % 2 ? "zeta" : "acme"}.example.com/jobs/${1000 + i}`), 3])));
  const p2 = J.answer(big, { q: "", filter: {}, sort: "company", page: 2, open: "", track: { since: "2026-12-01", view: "all" } });
  assert.equal(p2.rows.length, 50); assert.equal(p2.total, 120); assert.equal(p2.nApplied, 120); assert.equal(p2.nNew, 120);
  // the open posting: its key, and whether it is in the list
  const open = ask(st, "unseen", "2026-11-29", { open: "m4" });
  assert.equal(open.keys.m4, zkey(4)); assert.equal(open.openIn, false, "applied: not in the Not seen list");
  assert.equal(ask(st, "all", null, { open: "m4" }).openIn, true);
  // the count line's words
  assert.equal(Copy.fill(Copy.jobs.track.newCount, { n: 6 }) + " · " + Copy.fill(Copy.jobs.track.appliedCount, { n: 4 }), "6 new · 4 applied");
});

test("without track, the answer is as before: no keys, no counts, the marks play no part", () => {
  const st = store({ [key(1)]: 3 });
  const a = J.answer(st, { q: "", filter: {}, sort: "company", page: 1, open: "" });
  assert.deepEqual(a.rows.map(r => r.id), ["m3", "m1", "m5", "m4"]);
  for (const k of ["keys", "nNew", "nApplied", "openIn"]) assert.ok(!(k in a), k);
  assert.equal(st.keys, null, "no key is worked out for a screen without marks");
});

test("marksOf takes good keys and levels only", () => {
  const m = J.marksOf({ [key(1)]: 3, [key(2)]: 2, [key(3)]: 1, bad: 3, ["a".repeat(16)]: 4, ["b".repeat(16)]: 0, ["c".repeat(16)]: "3" });
  assert.deepEqual([...m.values()], [3, 2, 1]);
});

test("the view in the link: view=unseen and view=applied are kept; anything else is All and stays out", () => {
  assert.equal(J.parseState("view=unseen").view, "unseen"); assert.equal(J.parseState("view=applied").view, "applied");
  assert.equal(J.parseState("view=all").view, ""); assert.equal(J.parseState("view=nonsense").view, ""); assert.equal(J.parseState("").view, "");
  assert.equal(J.stateQuery({ ...J.blankState(), view: "applied", q: "pm" }), "q=pm&view=applied");
  assert.equal(J.stateQuery(J.blankState()), "");
});

// ---------- both paths: the page's store and a worker's, across a message boundary ----------
// a worker stand-in: every message is structured-cloned each way and answered on a later turn, as a real one is
function cloningWorker(load) {
  const w = { got: [], ended: false };
  const on = J.host(load, m => setTimeout(() => w.onmessage && w.onmessage({ data: structuredClone(m) }), 0));
  w.postMessage = m => { w.got.push(m.type); on(structuredClone(m)); };
  w.terminate = () => { w.ended = true; };
  return w;
}
test("Jobs.answer with marks, on the page's path and a worker's: the same answer, the marks sent once, not with each query", async () => {
  const marks = { [key(2)]: 3, [key(3)]: 1, [zkey(4)]: 2 };
  const query = view => ({ q: "", filter: {}, sort: "company", page: 1, open: "m4", have: null, facets: {}, quick: [], track: { since: "2026-11-29", view } });
  const answers = {};
  for (const [name, spawn] of [["page", () => null], ["worker", () => cloningWorker(async () => FOLD)]]) {
    let w = null;
    const c = J.client({ url: "u", tech: true, spawn: () => (w = spawn()), load: async () => FOLD });
    await c.load(); await c.setCtx({});
    assert.equal(await c.setMarks(marks), true);
    answers[name] = { all: await c.query(query("all")), unseen: await c.query(query("unseen")), applied: await c.query(query("applied")) };
    assert.equal(c.mode(), name);
    if (w) assert.deepEqual(w.got, ["load", "ctx", "marks", "query", "query", "query"], "one marks message, three queries");
    // a change: the whole set again
    await c.setMarks({ ...marks, [key(1)]: 3 });
    const after = await c.query(query("all"));
    assert.equal(after.nApplied, 1, name + ": m1 now applied too, but m1 and its twin m2 are one posting on the list");
    const applied = await c.query(query("applied"));
    assert.deepEqual(applied.rows.map(r => r.id), ["m1"], name + ": both twins applied to fold into one card");
    assert.equal(applied.total, after.nApplied);
  }
  assert.deepEqual(answers.worker, answers.page);
  assert.deepEqual(answers.page.applied.rows.map(r => r.id), ["m2"]);
  assert.deepEqual(answers.page.unseen.rows.map(r => r.id), ["m1", "m5"]);
  assert.equal(answers.page.all.nNew, 3); assert.equal(answers.page.all.nApplied, 1);
});

test("a fallback from the worker to the page sends the marks again before the waiting query", async () => {
  const w = { got: [], postMessage(m) { w.got.push(m); }, terminate() {} };
  const c = J.client({ url: "u", tech: true, spawn: () => w, load: async () => FOLD });
  c.load().catch(() => {}); c.setCtx({}).catch(() => {}); c.setMarks({ [key(3)]: 3 }).catch(() => {});
  const p = c.query({ q: "", filter: {}, sort: "company", page: 1, open: "", track: { since: null, view: "applied" } });
  w.onerror({ message: "the worker broke" });
  const a = await p;
  assert.deepEqual(a.rows.map(r => r.id), ["m3"], "the page's store has the marks");
});

// ---------- web/state.js: the two tables ----------
const CFG = on => ({ SUPABASE_URL: "https://x.supabase.co/", SUPABASE_PUBLISHABLE_KEY: "pk", JOBS_TRACK_ENABLED: on });
const UID = "11111111-aaaa-4aaa-8aaa-111111111111";
const SESSION = { access_token: "tok", refresh_token: "r", expires_at: 9999999999, uid: UID, email: "a@b.co" };
function makeState(answer, on = true) {
  const calls = [];
  const S = stateFactory({ fetch: async (url, init = {}) => { calls.push({ url: url.replace("https://x.supabase.co/rest/v1/", ""), method: init.method, headers: init.headers, keepalive: init.keepalive, body: init.body ? JSON.parse(init.body) : null }); return answer ? answer(url, init) : { ok: true, json: async () => [] }; }, config: () => CFG(on), crypto: () => globalThis.crypto });
  return { S, calls };
}
const K = n => n.toString(16).padStart(16, "0");

test("loadMarks: every mark, a page of 1000 at a time, as { key: level }; a failed page is null", async () => {
  const all = Array.from({ length: 2345 }, (_, i) => ({ job_key: K(i), seen_at: "t", visited_at: i % 3 ? "t" : null, applied_at: i % 5 ? null : "t" }));
  const { S, calls } = makeState(async url => { const u = new URL(url), off = Number(u.searchParams.get("offset")), lim = Number(u.searchParams.get("limit")); return { ok: true, json: async () => all.slice(off, off + lim) }; });
  const m = await S.loadMarks(SESSION);
  assert.equal(Object.keys(m).length, 2345);
  assert.equal(m[K(0)], 3); assert.equal(m[K(1)], 2); assert.equal(m[K(3)], 1);
  assert.deepEqual(calls.map(c => c.url), [0, 1000, 2000].map(o => `job_marks?select=job_key,seen_at,visited_at,applied_at&user_id=eq.${UID}&order=job_key.asc&limit=1000&offset=${o}`));
  for (const c of calls) assert.equal(c.headers.Authorization, "Bearer tok");
  const failed = makeState(async url => /offset=1000/.test(url) ? { ok: false, status: 500 } : { ok: true, json: async () => all.slice(0, 1000) });
  assert.equal(await failed.S.loadMarks(SESSION), null);
  assert.equal(await makeState().S.loadMarks(null), null, "no session, no call");
  assert.equal(S.levelOfRow({ seen_at: null, visited_at: null, applied_at: null }), 0, "a row with every time null is no mark");
});

test("saveMarks: one column per write, so a late Seen never takes back an Applied; Undo sets applied_at null; keepalive on the visit", async () => {
  const { S, calls } = makeState(async () => ({ ok: true }));
  assert.equal(await S.saveMarks(SESSION, "seen", [K(1), K(2), K(1), "bad"]), true);
  assert.equal(calls[0].method, "POST"); assert.equal(calls[0].url, "job_marks?on_conflict=user_id,job_key&columns=user_id,job_key,seen_at,updated_at");
  assert.equal(calls[0].headers.Prefer, "resolution=merge-duplicates,return=minimal");
  assert.deepEqual(calls[0].body.map(r => Object.keys(r).sort()), [["job_key", "seen_at", "updated_at", "user_id"], ["job_key", "seen_at", "updated_at", "user_id"]]);
  assert.deepEqual(calls[0].body.map(r => r.job_key), [K(1), K(2)]);
  assert.equal(await S.saveMarks(SESSION, "visited", [K(1)], { keepalive: true }), true);
  assert.equal(calls[1].keepalive, true); assert.ok(calls[1].body[0].visited_at); assert.ok(!("seen_at" in calls[1].body[0]) && !("applied_at" in calls[1].body[0]));
  assert.equal(await S.saveMarks(SESSION, "applied", [K(1)]), true); assert.ok(calls[2].body[0].applied_at);
  assert.equal(await S.saveMarks(SESSION, "unapplied", [K(1)]), true); assert.equal(calls[3].body[0].applied_at, null); assert.ok(!("visited_at" in calls[3].body[0]));
  assert.equal(await S.saveMarks(SESSION, "nonsense", [K(1)]), false); assert.equal(await S.saveMarks(SESSION, "seen", []), true);
  assert.equal(calls.length, 4);
  // each request names exactly its columns (columns=), and every row of it carries exactly those keys: an upsert with
  // merge-duplicates then sets these columns and no other, so no mixed batch can null a mark
  for (const [c, col] of calls.map((c, i) => [c, ["seen_at", "visited_at", "applied_at", "applied_at"][i]])) {
    const named = new URL("https://x/" + c.url).searchParams.get("columns").split(",");
    assert.deepEqual(named, ["user_id", "job_key", col, "updated_at"]);
    for (const row of c.body) assert.deepEqual(Object.keys(row).sort(), [...named].sort());
  }
  // a big set goes in batches of 500; a refused batch is false
  const big = makeState(async () => ({ ok: true }));
  assert.equal(await big.S.saveMarks(SESSION, "seen", Array.from({ length: 1200 }, (_, i) => K(i))), true);
  assert.deepEqual(big.calls.map(c => c.body.length), [500, 500, 200]);
  const off = makeState(async () => { throw new Error("offline"); });
  assert.equal(await off.S.saveMarks(SESSION, "applied", [K(1)]), false);
});

test("the visit: read, then written; a failed read is null; Forget asks the two tables only with the flag on", async () => {
  const { S, calls } = makeState(async (url, init) => init.method === "GET" ? { ok: true, json: async () => [{ last_visit: "2026-11-29T15:00:00+00:00" }] } : { ok: true });
  assert.deepEqual(await S.loadVisit(SESSION), { at: "2026-11-29T15:00:00+00:00" });
  assert.equal(calls[0].url, `job_visits?select=last_visit&user_id=eq.${UID}`);
  assert.equal(await S.saveVisit(SESSION, "2026-12-02T10:00:00Z"), true);
  assert.equal(calls[1].url, "job_visits?on_conflict=user_id"); assert.equal(calls[1].body.user_id, UID); assert.equal(calls[1].body.last_visit, "2026-12-02T10:00:00.000Z");
  assert.deepEqual(await makeState(async () => ({ ok: true, json: async () => [] })).S.loadVisit(SESSION), { at: null }, "the first visit");
  assert.equal(await makeState(async () => ({ ok: false, status: 500 })).S.loadVisit(SESSION), null);
  const on = makeState(async () => ({ ok: true }));
  assert.equal(await on.S.forget(SESSION), true);
  assert.deepEqual(on.calls.map(c => c.url.split("?")[0]), ["reads", "hearts", "profiles", "resumes", "user_state", "job_marks", "job_visits"]);
  const off = makeState(async () => ({ ok: true }), false);
  assert.equal(await off.S.forget(SESSION), true);
  assert.deepEqual(off.calls.map(c => c.url.split("?")[0]), ["reads", "hearts", "profiles", "resumes", "user_state"], "before the migration Forget does not ask tables that are not there");
});

// ---------- the migration and the flag ----------
test("the migration: additive, safe twice, both tables under row-level security for the person's own rows, nothing for anon", () => {
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-12-02_jobs_tracking.sql"), "utf8"), code = sql.replace(/--[^\n]*/g, "");
  assert.ok(!/\bdrop\s+(table|column)\b|\balter\s+table\s+\S+\s+(drop|alter|add)\b|\btruncate\b|\bdelete\s+from\b/i.test(code), "nothing dropped, rewritten or added to an earlier table");
  assert.match(code, /create table if not exists public\.job_marks \(\s*user_id uuid not null references auth\.users \(id\) on delete cascade,\s*job_key text not null check \(job_key ~ '\^\[0-9a-f\]\{16\}\$'\)/);
  assert.match(code, /primary key \(user_id, job_key\)/);
  assert.match(code, /create table if not exists public\.job_visits \(\s*user_id uuid primary key references auth\.users \(id\) on delete cascade/);
  for (const t of ["job_marks", "job_visits"]) {
    assert.match(code, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(code, new RegExp(`drop policy if exists "${t}: own" on public\\.${t};\\ncreate policy "${t}: own" on public\\.${t} for all to authenticated using \\(user_id = auth\\.uid\\(\\)\\) with check \\(user_id = auth\\.uid\\(\\)\\)`));
  }
  assert.match(code, /revoke all on public\.job_marks, public\.job_visits from anon;/);
  assert.match(code, /grant select, insert, update, delete on public\.job_marks, public\.job_visits to authenticated;/);
  assert.ok(!/grant[^;]*anon/i.test(code), "no grant to anon");
  assert.ok(![...code.matchAll(/(create|drop) policy[^;]* on public\.(\w+)/g)].some(m => !["job_marks", "job_visits"].includes(m[2])), "policies on the new tables only");
  assert.ok(!/\burl\b|\btitle\b/i.test(code.replace(/comment on [^']*'(?:[^']|'')*';/g, "")), "no URL or title column");
  // the flag is a plain boolean (its value is the owner's: a one-line PR flips it)
  const config = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(config, /^\s*JOBS_TRACK_ENABLED: (true|false),$/m);
});

test("app.js: the marks run only with the flag and a session; unsent marks follow the dirty list at sign-out and Forget", () => {
  const src = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(src, /const trackOn = \(\) => !!\(\(window\.CONFIG \|\| \{\}\)\.JOBS_TRACK_ENABLED && accountsOn\(\) && window\.State && Auth\.stored\(\)\);/);
  assert.match(src, /const tracking = trackOn\(\), tP = tracking \? trackOpen\(\)/);
  // Forget: taken out before the delete, put back when it fails
  assert.match(src, /const unsentMarks = await trackStop\(\);[^\n]*\n\s*const s = await Auth\.session\(\), done = s \? await State\.forget\(s\)/);
  assert.match(src, /if \(!done\) \{[^\n]*trackRestore\(unsentMarks\);/);
  // sign-out: flushed with the dirty list, and what is left keeps the keepUnsent path
  assert.match(src, /const unsent = dirtyList\(\)\.length > 0 \|\| trackUnsent\(\);[\s\S]{0,200}clearLocal\(true, unsent\)/);
  assert.ok(!/const PERSONAL_KEYS = \[[^\]]*jobs\.marks\.pending/.test(src), "not a personal key: it goes with the dirty list");
  assert.match(src, /if \(!keepUnsent\) \{ rawDrop\(ACCOUNT_UID_KEY\); rawDrop\(DIRTY_KEY\); rawDrop\(TRACK_PENDING_KEY\); \}/);
  assert.match(src, /if \(trackOn\(\) && trackUnsent\(\)\) trackResume\(\)/, "sent at the next sign-in or load");
  // the marks held are the uid's own: an account sync's reload of memory keeps them (and the day of the previous visit,
  // read once per page load); another uid's pending marks are dropped, never read
  assert.ok(!/function reloadMemory\(\) \{[^}]*trackHeld = null/.test(src), "reloadMemory keeps the visit read this page load");
  assert.match(src, /const trackHold = uid => \{\n\s*const p = rawGet\(TRACK_PENDING_KEY\); if \(p && p\.uid !== uid\) rawPut\(TRACK_PENDING_KEY, null\);/);
  assert.match(src, /const pendingOps = uid => \{ const p = rawGet\(TRACK_PENDING_KEY\); return p && p\.uid === uid/);
});
