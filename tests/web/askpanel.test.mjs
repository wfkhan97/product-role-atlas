// Ask GradBuddy's panel (2026-12-04, web/askpanel.js): what the card draws for a resolved answer (the page's own labels,
// only the filters the address carries, a slot's words escaped), the fallback's address, the request (same origin, a
// give-up, every failure one kind), and the funnel's three events (web/capture.js: the screen and the slot names, never
// a value). The example sentences are sentences the eval covers.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { web, root, require } from "./_load.mjs";

const AP = require(path.join(web, "askpanel.js"));
const Ask = require(path.join(web, "ask.js"));
const Copy = require(path.join(web, "copy.js"));
const capture = require(path.join(web, "capture.js"));
const K = Copy.map.front.ask;

const ROLES = [
  { id: "product.pm", label: "Product Manager", field: "product", fieldLabel: "Product" },
  { id: "data_scientist", label: "Data Scientist", field: "analytics", fieldLabel: "Analytics" },
];
const COMPANIES = { "Netflix": 30, "JPMorgan Chase": 90 };
const resolve = a => Ask.resolve(a, { roles: ROLES, companies: COMPANIES });

test("a jobs answer: Browse jobs by its own name, the role's label, the place's words and the jobs screen's own words", () => {
  const r = resolve({ screen: "jobs", slots: { role: "product manager", place: "New York", sponsor: true, remote: true, new_grad: true, level: "senior", company: "netflix", q: "fintech" } });
  const c = AP.card(r, Copy);
  assert.equal(c.name, Copy.jobs.heading);
  assert.deepEqual(c.chips.map(x => x.slot), ["role", "company", "place", "remote", "sponsor", "new_grad", "level", "q"]);
  assert.deepEqual(c.chips.map(x => x.text), ["Product Manager", "Netflix", "New York", Copy.jobs.quick.remote, Copy.jobs.quick.sponsor, Copy.jobs.quick.grads, Copy.jobs.levels.mid, Copy.fill(Copy.jobs.quoted, { q: "fintech" })]);
  assert.equal(c.href, Ask.href(r));
  assert.match(c.href, /^#\/jobs\?/);
});

test("each screen draws only the filters its address carries, by the page's own names", () => {
  const people = AP.card(resolve({ screen: "people", slots: { role: "data scientist", company: "JPMorgan", who: "hm", place: "Boston", remote: true } }), Copy);
  assert.equal(people.name, Copy.map.front.bar.network);
  assert.deepEqual(people.chips.map(x => x.text), ["Data Scientist", Copy.network.types.hm.label, "JPMorgan Chase"]);
  const faculty = AP.card(resolve({ screen: "people", slots: { company: "Netflix", who: "faculty" } }), Copy);
  assert.deepEqual(faculty.chips.map(x => x.slot), ["who"], "no company for faculty, as the address has none");
  const classes = AP.card(resolve({ screen: "classes", slots: { role: "product manager", q: "SQL" } }), Copy);
  assert.equal(classes.name, Copy.map.front.bar.classes);
  assert.deepEqual(classes.chips.map(x => x.slot), ["role"], "the classes screen takes no search words");
  assert.equal(AP.card(resolve({ screen: "roles", slots: {} }), Copy).name, Copy.map.front.bar.explore);
  assert.equal(AP.card(resolve({ screen: "roles", slots: { role: "product manager" } }), Copy).href, "#/role/product.pm");
  assert.equal(AP.card(resolve({ screen: "projects", slots: {} }), Copy).name, Copy.map.front.bar.projects);
  assert.equal(AP.card(resolve({ screen: "about", slots: {} }), Copy).name, Copy.you.heading);
  assert.equal(AP.card(resolve({ screen: "none", slots: { role: "product manager" } }), Copy), null);
  assert.equal(AP.card(null, Copy), null);
});

test("nothing the model wrote is drawn as markup: a slot's words are escaped, an unknown role word becomes search words", () => {
  const bad = "<img src=x onerror=alert(1)>";
  const r = resolve({ screen: "jobs", slots: { place: bad, role: "<b>zzz</b>" } });
  const html = AP.cardHtml(AP.card(r, Copy), K, "ask");
  assert.ok(!html.includes("<img") && !html.includes("<b>"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(html.includes(Copy.jobs.heading) && html.includes(K.go) && html.includes(K.notMeant));
});

test("none is the fixed line; an error is one action, Browse jobs with the sentence in its search box", () => {
  assert.equal(K.none, "I can open a screen and set its filters. I cannot answer that yet.");
  assert.ok(AP.outcomeHtml("none", {}, K, "ask").includes(K.none));
  assert.equal(AP.fallbackHref("data jobs & more"), "#/jobs?q=data+jobs+%26+more");
  assert.equal(AP.fallbackHref("  "), "#/jobs");
  const fail = AP.outcomeHtml("error", { text: '"><script>x</script>' }, K, "ask");
  assert.ok(fail.includes(K.fallback) && !fail.includes("<script>"));
  assert.equal((fail.match(/<a /g) || []).length, 1, "one action");
});

test("request: POST api/ask with the sentence and the goal's words; a status, a bad answer or a give-up is one failure", async () => {
  const sent = [];
  const ok = await AP.request("PM jobs", { role: "Product Manager", company: "" }, { fetch: async (url, init) => { sent.push({ url, init }); return { ok: true, status: 200, json: async () => ({ screen: "jobs", slots: {} }) }; } });
  assert.deepEqual(ok, { ok: true, answer: { screen: "jobs", slots: {} } });
  assert.equal(sent[0].url, "api/ask");
  assert.equal(sent[0].init.method, "POST");
  assert.deepEqual(JSON.parse(sent[0].init.body), { text: "PM jobs", ctx: { role: "Product Manager" } });
  assert.ok(sent[0].init.signal);
  for (const status of [404, 429, 504, 502]) assert.deepEqual(await AP.request("x", {}, { fetch: async () => ({ ok: false, status }) }), { ok: false, status });
  assert.equal((await AP.request("x", {}, { fetch: async () => ({ ok: true, status: 200, json: async () => ({ nope: 1 }) }) })).ok, false);
  assert.equal((await AP.request("x", {}, { fetch: async () => { throw new TypeError("network"); } })).ok, false);
  const slow = await AP.request("x", {}, { timeout: 20, fetch: (u, init) => new Promise((_, no) => init.signal.addEventListener("abort", () => no(Object.assign(new Error("aborted"), { name: "AbortError" })))) });
  assert.deepEqual(slow, { ok: false, status: 408 });
  const long = []; await AP.request("y".repeat(300), {}, { fetch: async (u, init) => { long.push(JSON.parse(init.body)); return { ok: false, status: 400 }; } });
  assert.equal(long[0].text.length, AP.LIMIT);
  assert.ok(AP.TIMEOUT_MS > 4000 && AP.TIMEOUT_MS <= 6000, "a little above the function's own four seconds");
});

test("the three events carry the screen and the slot names, never a value or the sentence", async () => {
  const calls = [];
  const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
  const C = capture({ fetch: async (url, init) => { calls.push(JSON.parse(init.body)); return { ok: true }; }, config: () => ({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: "pk", CAPTURE_ENABLED: true, JOURNEY_ENABLED: true }), storage: mem, local: mem, user: () => null, random: () => null });
  const r = resolve({ screen: "jobs", slots: { role: "product manager", place: "New York", sponsor: true, q: "fintech" } });
  for (const step of ["shown", "go", "not_meant"]) assert.equal(await C.ask(step, r.screen, Ask.slotNames(r)), true);
  assert.deepEqual(calls.map(c => c.name), ["ask_shown", "ask_go", "ask_not_meant"]);
  for (const c of calls) {
    assert.equal(c.cta, "jobs"); assert.equal(c.field_id, "role+place+sponsor+q");
    assert.equal(c.program, null); assert.equal(c.role_id, null);
    assert.ok(!JSON.stringify(c).match(/New York|fintech|product|Product/), "no value leaves");
  }
  assert.equal(await C.ask("shown", "none", []), false, "no card, no event");
  assert.equal(await C.ask("other", "jobs", []), false);
  assert.equal(await C.event("ask_go", { cta: "jobs", slots: ["role", "New York"], program: "mba", role_id: "pm" }), true);
  assert.deepEqual([calls.at(-1).field_id, calls.at(-1).program, calls.at(-1).role_id], ["role", null, null], "only listed slot names, no other column");
  for (const n of C.ASK_EVENTS) assert.match(n, /^[a-z][a-z0-9_]{1,39}$/);
});

test("the three example sentences are sentences of the eval's set", () => {
  const set = JSON.parse(fs.readFileSync(path.join(root, "evals", "ask_sentences.json"), "utf8")).sentences.map(s => s.text.toLowerCase());
  assert.equal(K.examples.length, 3);
  for (const e of K.examples) assert.ok(set.includes(e.toLowerCase()), e);
  assert.ok(K.examples.every(e => e.length <= AP.LIMIT));
});
