// A long resume and a refused write (2026-12-08, fix/resume-cut; CONFIG.RESUME_CUT_ENABLED). The workshop of 2026-12-07
// saw one person press "Write my projects" 31 times and get the failure line each time, within a second, with no line
// in the function's log: every request refused before any write, most likely a resume over the functions' 40,000
// characters. Here: the browser's cap equal to every function's, the cut (the same bytes within the cap), the table of
// refusals and their funnel ids, /api/open's one log line per refusal (its code and status alone), the thread's lines
// (the cut resume, more about you cut, a refusal with no Try again), and the flag's state with its off path.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, root, realAtlas } from "./_load.mjs";

const { OpenFlow } = require(path.join(web, "app.js"));
const Tree = require(path.join(web, "api", "tree.js"));
const QuestsApi = require(path.join(web, "api", "quests.js"));
const InferApi = require(path.join(web, "api", "infer.js"));
const OpenApi = require(path.join(web, "api", "open.js"));
const T = require(path.join(web, "intake_thread.js"));
const Copy = require(path.join(web, "copy.js"));
const Quests = require(path.join(web, "quests.js"));
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
const fnSrc = (start, end) => { const i = app.indexOf(start), j = app.indexOf(end, i + 1); assert.ok(i >= 0 && j > i, start); return app.slice(i, j); };

// a resume of `n` characters: words of five letters and a space
const long = (n, w = "skill") => (w + " ").repeat(Math.ceil(n / (w.length + 1))).slice(0, n);

test("the flag: on on this branch, with its comment in the file's style", () => {
  assert.match(cfg, /^\s*RESUME_CUT_ENABLED: true,/m);
  assert.match(cfg, /fix\/resume-cut[^\n]*\n(\s*\/\/[^\n]*\n)*\s*RESUME_CUT_ENABLED: true,/, "the comment over the flag");
  assert.match(cfg, /Off: the request and the screens as before\. No migration, no key\.\n\s*RESUME_CUT_ENABLED/);
});

test("one cap: the browser's MAX_TEXT is every function's resume cap (tree, open through tree, quests, infer) and the thread's", () => {
  assert.equal(OpenFlow.MAX_TEXT, Tree.LIMITS.text, "web/api/tree.js LIMITS.text, which /api/open applies through Tree.checkInput");
  assert.equal(OpenFlow.MAX_TEXT, QuestsApi.LIMITS.text, "/api/quests");
  assert.equal(OpenFlow.MAX_TEXT, InferApi.LIMITS.text, "/api/infer");
  assert.equal(OpenFlow.MAX_TEXT, T.LIMITS.text, "the thread keeps the same");
  assert.equal(OpenFlow.MAX_TEXT, Quests.LIMITS.resume, "the writer's own note of it");
});

test("cutResume: within the cap the text as given (the same bytes); over it, the first MAX_TEXT characters, which every function takes", () => {
  for (const t of ["", "short", "  padded resume\n", long(OpenFlow.MAX_TEXT), "  " + long(OpenFlow.MAX_TEXT) + "\u0000\n"]) {
    const c = OpenFlow.cutResume(t);
    assert.equal(c.text, t, "within the cap after the NULs and the ends go: untouched");
    assert.equal(c.cut, false);
  }
  const t = "\u0000  " + long(45000) + "  ", c = OpenFlow.cutResume(t);
  assert.equal(c.cut, true);
  assert.ok(c.text.length <= OpenFlow.MAX_TEXT);
  assert.equal(c.total, 45000 - 1, "the length in all, trimmed (the last character is a space)");
  assert.equal(c.totalWords, 7500);
  assert.equal(c.words, Math.ceil(OpenFlow.MAX_TEXT / 6));
  assert.ok(c.words < c.totalWords);
  for (const check of [Tree.checkInput, QuestsApi.checkInput, InferApi.checkInput]) {
    assert.equal(check({ mode: "write", text: t, roles: ["pmm"] }).error, "text_too_long", "today: refused");
    assert.ok(!check({ mode: "write", text: c.text, roles: ["pmm"] }).error, "cut: taken");
  }
  assert.equal(OpenFlow.cutResume(null).text, "");
});

test("refusal: a 4xx but 401, 422 and 429, or 503 not_configured, by its code; a real failure is none", () => {
  for (const [status, error] of [[200, undefined], [401, "no_session"], [422, "no_valid"], [429, "rate_limited"], [500, undefined], [502, "upstream"], [503, undefined], [503, "upstream"], [504, "timeout"], [0, undefined]]) assert.equal(OpenFlow.refusal(status, error), null, `${status} ${error}`);
  const want = { text_required: "short", text_too_short: "short", text_too_long: "long", body_too_large: "long", email_required: "email", roles_required: "role", unknown_role: "role", too_many_roles: "role", dup_role: "role", mixed_fields: "role", bad_jobs: "other", bad_adjust: "other", adjust_ask_required: "other", cross_origin: "other", off: "other", bad_json: "other", method_not_allowed: "other" };
  for (const [code, kind] of Object.entries(want)) assert.deepEqual(OpenFlow.refusal(code === "off" ? 404 : code === "cross_origin" ? 403 : 400, code), { code, kind }, code);
  assert.deepEqual(OpenFlow.refusal(503, "not_configured"), { code: "not_configured", kind: "other" });
  assert.deepEqual(OpenFlow.refusal(413, undefined), { code: "body_too_large", kind: "long" }, "the host's own 413");
  assert.deepEqual(OpenFlow.refusal(400, "a_new_code"), { code: "other", kind: "other" }, "a code the table lacks");
  assert.deepEqual(OpenFlow.refusal(404, { not: "text" }), { code: "other", kind: "other" });
  // every code /api/open's head comment lists is in the table
  const head = fs.readFileSync(path.join(web, "api", "open.js"), "utf8").split("*/")[0];
  for (const code of ["email_required", "text_required", "text_too_short", "roles_required", "too_many_roles", "dup_role", "unknown_role", "mixed_fields", "bad_jobs", "bad_adjust", "adjust_ask_required", "not_configured", "cross_origin"]) { assert.ok(head.includes(code), code); assert.ok(Object.hasOwn(OpenFlow.REFUSED, code), code); }
  // one line for each kind, and nothing else in the group
  assert.deepEqual(Object.keys(Copy.map.front.refused).sort(), [...new Set(Object.values(OpenFlow.REFUSED))].sort());
  assert.deepEqual(Object.keys(Copy.map.front.refused).sort(), [...T.REFUSED].sort(), "the thread knows the same kinds");
});

test("the funnel's ids: open_refused_<code>, each one a cta the events table and Capture take", () => {
  const CTA_RE = /^[a-z][a-z0-9_]{1,31}$/;   // web/capture.js CTA_RE = pipeline/sql/2026-11-05_journey.sql's check on events.cta
  const sql = fs.readFileSync(path.join(root, "pipeline", "sql", "2026-11-05_journey.sql"), "utf8");
  assert.match(sql, /cta \~ '\^\[a-z\]\[a-z0-9_\]\{1,31\}\$'/, "the column's check is the shape, no list: no migration");
  for (const code of Object.keys(OpenFlow.REFUSED)) assert.match(OpenFlow.refusedCta(code), CTA_RE, code);
  assert.equal(OpenFlow.refusedCta("text_too_long"), "open_refused_text_too_long");
  assert.equal(OpenFlow.refusedCta("whatever it says"), "open_refused_other", "never a word from the answer");
  assert.match(fs.readFileSync(path.join(web, "capture.js"), "utf8"), /CTA_RE = \/\^\[a-z\]\[a-z0-9_\]\{1,31\}\$\//);
});

test("the off path: the request as before (sentText the text as kept), the error read only for a 429, no refusal, no line", () => {
  assert.match(app, /const resumeCutOn = \(\) => cfgOn\("RESUME_CUT_ENABLED"\);/);
  assert.match(app, /const sentText = text => resumeCutOn\(\) \? Routes\.OpenFlow\.cutResume\(text, cutWord\(\)\)\.text : text;/, "off: the text as kept");
  assert.match(app, /const resumeCutHtml = r => \{\n\s*if \(!resumeCutOn\(\) \|\| !r\) return "";/, "off: no line");
  const oe = fnSrc("async function openError(", "function writeOpen(");
  assert.match(oe, /const j = r\.status === 429 \|\| resumeCutOn\(\) \?/, "off: only the 429's answer is read, as before");
  assert.match(oe, /const refused = resumeCutOn\(\) \? Routes\.OpenFlow\.refusal\(r\.status, j\.error\) : null;/, "off: never refused");
  // every request that carries the resume text sends it through sentText
  assert.match(fnSrc("function openBody(", "function writeOpen("), /text: sentText\(state\.resume\.text\)/, "/api/open (a write and an adjust)");
  assert.equal((app.match(/text: sentText\(state\.resume\.text\)/g) || []).length, 4, "/api/open, /api/tree twice, /api/quests");
  assert.match(app, /post\("api\/quests", sess, \{ mode: "write", text: sentText\(state\.resume\.text\)/);
  assert.match(app, /const sent = sentText\(r\.text\);\n\s*const list = await Infer\.read\(sent,/, "/api/infer");
  assert.doesNotMatch(app, /text: state\.resume\.text[,\s}]/, "no request sends the resume uncut");
  // the thread and its chat: the flag rides in the deps
  assert.match(app, /resumeCut: resumeCutOn\(\), resumeWord: cfgOn\("RESUME_CUT_WORD_ENABLED"\) \}\)[,;]/);
  assert.match(fs.readFileSync(path.join(web, "intake_chat.js"), "utf8"), /resumeCut: !!D\.flags\(\)\.resumeCut, resumeWord: !!D\.flags\(\)\.resumeWord \}\);/);
  // a refusal is the only new kind of failure: chatWhy, the wait, the projects and the old flow's note read it, and only
  // why "failed" offers Try again on the projects and the old flow (as before)
  assert.match(app, /const chatWhy = held => held\.why === "refused" \? "refused_" \+ Routes\.OpenFlow\.refusedKind\(held\.whyCode\)/);
  assert.match(app, /\$\{o\.refused \? "" : `<p class="fd-go"><button type="button" class="btn primary lg" id="fd-retry">/, "the wait: no Try again for a refusal");
  assert.equal((app.match(/held\.why === "failed" && state\.resume \?/g) || []).length, 2);
});

test("migrateTree keeps a refusal and its code; a code the table lacks goes without a word", () => {
  const tree = { map: { role: { id: "pmm" }, tree: { nodes: [] } }, roles: ["pmm"], email: "", posting: "", jobs: [] };
  const m = OpenFlow.migrateTree({ ...tree, why: "refused", whyCode: "text_too_short" });
  assert.deepEqual(m.reset, []); assert.equal(m.tree.why, "refused"); assert.equal(m.tree.whyCode, "text_too_short");
  const bad = OpenFlow.migrateTree({ ...tree, why: "refused", whyCode: "<script>" });
  assert.deepEqual(bad.reset, []); assert.equal(bad.tree.why, "refused"); assert.ok(!("whyCode" in bad.tree));
  assert.ok(!("whyCode" in OpenFlow.migrateTree({ ...tree, why: "failed", whyCode: "off" }).tree), "a code only with a refusal");
});

// ---------- /api/open: one log line per refusal, the code and the status, never the request ----------
const MARK = "SECRETWORD", EMAIL = "secret.person@school.edu";
const RESUME = fs.readFileSync(path.join(root, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } });
const req = (body, headers = {}) => ({ method: "POST", headers: { host: "h", "x-real-ip": "203.0.113.7", ...headers }, body });
const KIT = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all", default: true, note: "A post.", url: "https://www.linkedin.com", checked: "2026-11-27" }], portfolio_hosts: [] };
const full = () => { const objects = { "open/day.json": { date: new Date().toISOString().slice(0, 10), n: 9 } }; return async (url, init = {}) => { const m = /\/storage\/v1\/object\/maps\/(.+)$/.exec(url); if (!m) return { ok: false, status: 500 }; if (!init.method) return objects[m[1]] ? { ok: true, status: 200, json: async () => objects[m[1]] } : { ok: false, status: 404 }; objects[m[1]] = JSON.parse(init.body); return { ok: true, status: 200 }; }; };

test("/api/open logs one line per refusal: {fn, refused: the code, status}, and nothing of the request", async () => {
  const BODY = { email: EMAIL, text: `${MARK} ` + RESUME, roles: ["pmm"], tech: "no_code", extras: `${MARK} extras`, feedback: `${MARK} feedback` };
  const deps = (more = {}) => ({ fetchImpl: full(), cfg: { url: "https://x.supabase.co", key: "pk" }, key: "svc", apiKey: "ak", enabled: true, accounts: false, kit: KIT, A: realAtlas(), standards: null, caps: { email: 4, ip: 8, day: 9 }, call: async () => { throw new Error("no call in a refusal"); }, ...more });
  const cases = [
    [{ ...BODY, text: `${MARK} ` + long(45000) }, deps(), 413, "text_too_long"],
    [{ ...BODY, email: `${MARK}-not-an-address` }, deps(), 400, "email_required"],
    [{ ...BODY, text: `${MARK} short` }, deps(), 400, "text_too_short"],
    [{ ...BODY, roles: ["not_a_role"] }, deps(), 400, "unknown_role"],
    [{ ...BODY, roles: [] }, deps(), 400, "roles_required"],
    [BODY, deps({ enabled: false }), 404, "off"],
    [BODY, deps({ apiKey: "" }), 503, "not_configured"],
    [{ ...BODY, mode: "adjust" }, deps({ flags: { adjust: false } }), 404, "off"],
    [BODY, deps(), 429, "rate_limited"],
  ];
  const logs = [], log = console.log; console.log = (...a) => logs.push(a.join(" "));
  try {
    for (const [body, d, status, error] of cases) {
      const r = res(); await OpenApi.handler(req(body), r, d);
      assert.equal(r.statusCode, status, error); assert.equal(r.body.error, error);
    }
    const r = res(); await OpenApi.handler(req(BODY, { origin: "https://evil.example" }), r, deps());
    assert.equal(r.statusCode, 403);
  } finally { console.log = log; }
  assert.deepEqual(logs, [...cases.map(([, , status, error]) => JSON.stringify({ fn: "open", refused: error, status })), JSON.stringify({ fn: "open", refused: "cross_origin", status: 403 })]);
  for (const l of logs) { assert.ok(!l.includes(MARK) && !l.includes("school.edu") && !l.includes("secret") && !/"scope"|"email"|"ip"/.test(l), l); }
  // the 429's answer keeps its scope (the browser's line names the limit)
  const r = res(); console.log = () => {}; try { await OpenApi.handler(req(BODY), r, deps()); } finally { console.log = log; }
  assert.deepEqual(r.body, { error: "rate_limited", scope: "day" });
});

// ---------- the thread (web/intake_thread.js) ----------
const ROLES = [{ id: "pmm", label: "Product Marketing Manager", field: "marketing", fieldLabel: "Marketing", nOpen: 622 }];
const tdeps = on => ({ roles: ROLES, search: () => [], ...(on ? { resumeCut: true } : {}) });
const WORDS = long(45000);
function upTo(s, resume) {
  s = T.answer(s, "role", "pmm"); s = T.answer(s, "companies");
  return T.answer(s, "resume", resume);
}
const cutLines = s => T.view(s).items.filter(i => i.kind === "bot" && i.step === "resume" && i.lines.some(l => l.key === "front.resume.cut"));
const finish = s => { if (T.current(s) === "extras") s = T.skip(s, "extras"); s = T.answer(s, "code", "no_code"); s = T.skip(s, "tools"); s = T.skip(s, "share"); return T.send(s, "you@cornell.edu"); };

test("the thread: a resume over the cap says how many of its words were read, under the answer, for a file and a paste alike", () => {
  for (const kind of ["file", "paste"]) {
    let s = upTo(T.create(tdeps(true)), { kind, name: "long.pdf", text: WORDS });
    assert.equal(s.answers.resume.text.length, T.LIMITS.text);
    assert.deepEqual([s.answers.resume.total, s.answers.resume.words], [45000 - 1, 7500]);
    const lines = cutLines(s);
    assert.equal(lines.length, 1, kind);
    assert.equal(lines[0].lines[0].text, Copy.fill(Copy.map.front.resume.cut, { read: "6,667", total: "7,500" }));
    assert.equal(T.view(s).current, "extras", "no step: the thread goes on");
    const items = T.view(s).items, me = items.findIndex(i => i.kind === "me" && i.step === "resume");
    assert.equal(items[me + 1].id, lines[0].id, "right under the resume's answer");
    // kept across a reload, and a thread seeded from the site's resume knows its length too
    assert.equal(cutLines(T.restore(JSON.parse(JSON.stringify(T.serialize(s))), tdeps(true))).length, 1);
    const seeded = JSON.parse(JSON.stringify(T.serialize(s))); seeded.answers.resume = { kind, name: "long.pdf", text: WORDS };
    assert.deepEqual([T.restore(seeded, tdeps(true)).answers.resume.total, T.restore(seeded, tdeps(true)).answers.resume.words], [45000 - 1, 7500]);
    // off: the screen as before
    assert.equal(cutLines(upTo(T.create(tdeps(false)), { kind, name: "long.pdf", text: WORDS })).length, 0);
  }
  // within the cap: no line, no new keys
  const s = upTo(T.create(tdeps(true)), { kind: "file", name: "cv.pdf", text: long(3000) });
  assert.equal(cutLines(s).length, 0); assert.deepEqual(Object.keys(s.answers.resume).sort(), ["kind", "name", "text"]);
  // the box takes a longer paste with the flag (the cut and its line follow), the cap as before without it
  assert.equal(T.view(T.answer(T.answer(T.create(tdeps(true)), "role", "pmm"), "companies")).composer.maxLength, T.LIMITS.paste);
  assert.equal(T.view(T.answer(T.answer(T.create(tdeps(false)), "role", "pmm"), "companies")).composer.maxLength, T.LIMITS.text);
});

test("the thread: more about you cut for the write says so in its step (an item over its cap, or all of it over the writer's)", () => {
  const at = on => T.answer(T.answer(T.answer(T.create(tdeps(on)), "role", "pmm"), "companies"), "resume", { kind: "file", name: "cv.pdf", text: long(3000) });
  const cutLine = s => (T.view(s).items.find(i => i.kind === "bot" && i.step === "extras") || { controls: [] }).controls.filter(c => c.key === "front.extras.cut");
  let s = T.add(at(true), "extras", { kind: "file", name: "a.pdf", text: long(15000) });
  assert.equal(cutLine(s).length, 0, "within the cap");
  s = T.add(s, "extras", { kind: "file", name: "b.pdf", text: long(15000) });
  assert.equal(cutLine(s).length, 1, "joined over the writer's cap");
  assert.equal(cutLine(s)[0].text, Copy.fill(Copy.map.front.extras.cut, { cap: "20,000" }));
  const one = T.add(at(true), "extras", { kind: "file", name: "big.pdf", text: long(30000) });
  assert.equal(one.answers.extras.items[0].cut, true); assert.equal(cutLine(one).length, 1, "one item over its own cap");
  assert.equal(T.restore(JSON.parse(JSON.stringify(T.serialize(one))), tdeps(true)).answers.extras.items[0].cut, true);
  assert.equal(cutLine(T.add(at(false), "extras", { kind: "file", name: "big.pdf", text: long(30000) })).length, 0, "off: as before");
  // the body sends what it sent before: the notes and the items joined and cut to the writer's cap
  const done = finish(T.answer(T.add(at(true), "extras", { kind: "file", name: "big.pdf", text: long(30000) }), "extras"));
  assert.equal(T.payload(done).extras, Quests.clipExtras([long(30000).trim().slice(0, T.LIMITS.itemText)]).text);
});

test("the thread: a refused write says what to change, with no Try again; refused_other is not kept across a reload", () => {
  let s = finish(upTo(T.create(tdeps(true)), { kind: "file", name: "cv.pdf", text: long(3000) }));
  assert.equal(s.phase, "writing");
  const ctl = st => T.view(st).items.find(i => i.kind === "bot" && i.step === "writing").controls;
  for (const k of T.REFUSED) {
    const t = T.writing(s, { stage: "write", fail: "refused_" + k });
    const c = ctl(t);
    assert.deepEqual(c.filter(x => x.type === "text" && x.tone === "error").map(x => x.text), [Copy.map.front.refused[k]], k);
    assert.equal(c.filter(x => x.type === "buttons").length, 0, "no Try again");
    assert.ok(T.view(t).items.filter(i => i.kind === "me").every(i => i.changeable), "every answer can change");
    const back = T.restore(JSON.parse(JSON.stringify(T.serialize(t))), tdeps(true));
    assert.equal(back.writing.fail, k === "other" ? null : "refused_" + k, "a reload writes again only for other");
  }
  // a real failure: today's line and Try again
  const f = ctl(T.writing(s, { stage: "write", fail: "failed" }));
  assert.equal(f.find(x => x.tone === "error").text, T.COPY.writing.failed);
  assert.equal(f.find(x => x.type === "buttons").options[0].label, T.COPY.writing.retry);
  assert.equal(T.writing(s, { fail: "refused_nonsense" }).writing.fail, null, "a fail the thread lacks is not taken");
});

test("the copy: one plain line each, no privacy line, no time estimate", () => {
  for (const line of [...Object.values(Copy.map.front.refused), Copy.map.front.resume.cut]) {
    assert.ok(line.length < 140, line);
    assert.doesNotMatch(line, /privacy|private|kept|stored|minute|second|hour/i, line);
  }
  assert.match(Copy.map.front.resume.cut, /\{read\}.*\{total\} words/);
});
