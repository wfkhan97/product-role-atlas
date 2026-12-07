// web/app.js Routes.OpenFlow with the guided front door (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; the spec's 3.2): three
// questions with the email on the third, the step a person comes back to, the company kept on the flow and the tree,
// the typed lines held to the writer's own floor, the company box's hits, the wait's facts from a role's own file, the
// role chips real ids, and no tips on the intake or the wait.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web, realAtlas } from "./_load.mjs";

const { OpenFlow } = require(path.join(web, "app.js"));
const Copy = require(path.join(web, "copy.js"));

test("steps: the front door asks roles, resume, tech; off, the six steps as before; tools and share are the tune steps", () => {
  assert.deepEqual(OpenFlow.steps(true, false, true), ["roles", "resume", "tech"]);
  assert.deepEqual(OpenFlow.steps(true, true, true), ["roles", "resume", "tech"], "signed in: the same three");
  assert.deepEqual(OpenFlow.steps(true, false, false), ["roles", "resume", "tech", "tools", "share", "email"]);
  assert.deepEqual(OpenFlow.steps(true), OpenFlow.steps(true, false, false), "no third argument: as before");
  assert.deepEqual(OpenFlow.steps(false, false, true), ["roles", "resume", "email"], "the front door needs the build quests");
  assert.deepEqual(OpenFlow.TUNE, ["tools", "share"]);
});

test("missing and firstMissing with the front door: the tech step lacks its answer, then the email", () => {
  const S = OpenFlow.steps(true, false, true);
  assert.equal(OpenFlow.missing("tech", { tech: null, email: "" }, true), "tech");
  assert.equal(OpenFlow.missing("tech", { tech: "no_code", email: "nope" }, true), "email");
  assert.equal(OpenFlow.missing("tech", { tech: "no_code", email: "a@b.co" }, true), null);
  assert.equal(OpenFlow.missing("tech", { tech: "no_code", email: "" }), null, "off: the tech step asks no email");
  assert.equal(OpenFlow.firstMissing(S, { roles: ["pmm"], resume: true, tech: "no_code", email: "" }, undefined, true), "tech");
  assert.equal(OpenFlow.firstMissing(S, { roles: ["pmm"], resume: true, tech: "no_code", email: "a@b.co" }, undefined, true), null);
});

test("land: a person who left comes back on the first question without an answer; a named step is kept unless an earlier one lacks", () => {
  const S = OpenFlow.steps(true, false, true);
  const none = { roles: [], resume: false, tech: null, email: "" };
  assert.equal(OpenFlow.land(S, none, null, true), "roles");
  assert.equal(OpenFlow.land(S, { ...none, roles: ["pmm"] }, null, true), "resume", "left on question 2: back on question 2");
  assert.equal(OpenFlow.land(S, { ...none, roles: ["pmm"], resume: true }, null, true), "tech");
  assert.equal(OpenFlow.land(S, { roles: ["pmm"], resume: true, tech: "no_code", email: "a@b.co" }, null, true), "tech", "all answered: the last, whose button writes");
  assert.equal(OpenFlow.land(S, { ...none, roles: ["pmm"] }, "roles", true), "roles", "Back to question 1 stays there");
  assert.equal(OpenFlow.land(S, { ...none, roles: ["pmm"] }, "tech", true), "resume", "a later step is not reached past a missing answer");
});

test("clean and migrate: the company is a name of 120 characters at most, kept only when there is one; a bad one is reset and named", () => {
  assert.equal(OpenFlow.clean({ company: " Google " }).company, "Google");
  for (const bad of [undefined, null, "", "   ", 7, ["Google"], "x".repeat(121)]) assert.ok(!("company" in OpenFlow.clean({ company: bad })), JSON.stringify(bad));
  assert.ok(!("company" in OpenFlow.clean(null)), "a flow without one reads as before");
  const m = OpenFlow.migrate({ roles: ["product.pm"], company: "Netflix" });
  assert.deepEqual(m.reset, []);
  assert.equal(m.flow.company, "Netflix");
  assert.deepEqual(OpenFlow.migrate(m.flow), m, "a migrated flow migrates to itself");
  for (const bad of [5, "", { name: "Netflix" }]) { const r = OpenFlow.migrate({ roles: ["pmm"], company: bad }); assert.deepEqual(r.reset, ["company"], JSON.stringify(bad)); assert.ok(!("company" in r.flow)); }
});

test("migrateTree: the tree keeps its company; a bad one is reset, the tree kept; the flow on the tree never carries one", () => {
  const tree = { map: { role: { id: "product.pm" }, tree: { nodes: [] } }, roles: ["product.pm"], email: "", posting: "", jobs: [], company: "Netflix" };
  assert.deepEqual(OpenFlow.migrateTree(tree).reset, []);
  assert.equal(OpenFlow.migrateTree(tree).tree.company, "Netflix");
  const bad = OpenFlow.migrateTree({ ...tree, company: 3 });
  assert.deepEqual(bad.reset, ["company"]); assert.ok(!("company" in bad.tree)); assert.ok(bad.tree.map);
  assert.ok(!("company" in OpenFlow.migrateTree({ ...tree, flow: { tech: "no_code", company: "Netflix" } }).tree.flow));
});

test("typed lines: held to the writer's own floor on the resume text, counted in characters after trimming", () => {
  const Tree = require(path.join(web, "api", "tree.js"));
  assert.equal(OpenFlow.MIN_TEXT, Tree.LIMITS.minText, "the floor /api/open applies through Tree.checkInput");
  assert.equal(OpenFlow.typedShort(""), 80);
  assert.equal(OpenFlow.typedShort("  " + "x".repeat(79) + "  "), 1);
  assert.equal(OpenFlow.typedShort("x".repeat(80)), 0);
  assert.equal(OpenFlow.typedShort(null), 80);
  assert.equal(Tree.checkInput({ text: "x".repeat(79), roles: ["pmm"] }).error, "text_too_short");
  assert.ok(!Tree.checkInput({ text: "x".repeat(80), roles: ["pmm"] }).error);
});

test("typedResume: the typed lines of question 2, by their mark or, kept before it, their name; a file is not", () => {
  assert.equal(OpenFlow.typedResume({ text: "x", name: "a.pdf", typed: true }), true);
  assert.equal(OpenFlow.typedResume({ text: "x", name: Copy.map.front.resume.typedName }), true);
  assert.equal(OpenFlow.typedResume({ text: "x", name: "resume.pdf" }), false);
  assert.equal(OpenFlow.typedResume(null), false);
  assert.equal(Copy.map.front.resume.reading, "Reading what you wrote");
  assert.equal(Copy.map.front.home.typedOn, "Two lines on file");
});

test("companyHits: each typed word starts a word of the name; the name that starts with it first, then the most postings", () => {
  const counts = { Google: 12, "Goldman Sachs": 30, "Alphabet Google Cloud": 4, Netflix: 9, Gone: 0 };
  assert.deepEqual(OpenFlow.companyHits(counts, "go").map(h => h.name), ["Goldman Sachs", "Google", "Alphabet Google Cloud"], "no company with no open posting");
  assert.deepEqual(OpenFlow.companyHits(counts, "google cl"), [{ name: "Alphabet Google Cloud", n: 4 }]);
  assert.deepEqual(OpenFlow.companyHits(counts, "  "), []);
  assert.ok(OpenFlow.companyHits(Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["Acme " + i, 1])), "acme").length <= 6);
});

test("roleFacts: the role page's two counts and the two skills its open postings ask for most, a credential left out; nothing, null", () => {
  const byId = { a: { name: "Alpha", cluster: "craft" }, b: { name: "Beta", cluster: "leadership" }, d: { name: "A degree", cluster: "credentials" }, c: { name: "Gamma", cluster: "craft" } };
  const R = { role: { nOpen: 10, nCompanies: 4 }, skillById: byId, jobs: [{ open: true, w: 1, skills: ["d", "a", "b"] }, { open: true, w: 1, skills: ["d", "a", "c"] }, { open: true, w: 1, skills: ["d", "b"] }, { open: false, w: 1, skills: ["c", "c"] }] };
  assert.deepEqual(OpenFlow.roleFacts(R), { open: 10, employers: 4, top: ["Alpha", "Beta"] });
  assert.equal(OpenFlow.roleFacts(null), null);
  assert.equal(OpenFlow.roleFacts({ role: {}, jobs: [], skillById: {} }), null);
  assert.deepEqual(OpenFlow.roleFacts({ role: { nOpen: 3 }, jobs: [] }), { open: 3, employers: null, top: [] });
});

test("roleFacts on a real role file: the counts the role page shows", async () => {
  const A = realAtlas(), R = await A.role("pmm"), f = OpenFlow.roleFacts(R);
  assert.equal(f.open, R.role.nOpen); assert.equal(f.employers, R.role.nCompanies);
  assert.equal(f.top.length, 2);
});

test("the role chips are real role ids of the three sets", async () => {
  const A = realAtlas(), ix = await A.index(); await A.product();
  const tech = new Set(Object.keys(require(path.join(web, "data", "graph_tech.json")).roles).map(id => "tech." + id));
  for (const id of OpenFlow.ROLE_CHIPS) assert.ok(ix.roles[id] || tech.has(id), id);
});

test("the words: \"resume\" without accents, the tech answers as today, the wait's one duration is the spec's own sentence", () => {
  const F = Copy.map.front, all = JSON.stringify(F);
  assert.ok(!/résumé/i.test(all));
  assert.equal(F.questionOf, "Question {n} of {m}");
  assert.equal(F.wait.title, "I am writing your three projects.");
  assert.equal(F.wait.lead, "This takes about one minute. Keep this tab open.");
  assert.equal(F.resume.typed, "No resume on this device? Write two lines about your experience.");
  assert.match(F.resume.lead, /Without it I can only write generic projects\.$/);
  assert.equal(F.roles.explore, "Not sure yet? Explore roles first");
  assert.equal(F.tune.link, "Tune these projects");
  // the spec's own two sentences with a duration (3.3, the wait; 3.1 and 3.4, the door and the gate card), and the
  // wait's sentence in the owner's words while UAT_COPY_ENABLED is on (2026-12-06, the Chat-writing mock): no other
  assert.equal(F.door.time, "Three questions. About two minutes.");
  assert.equal(F.wait.leadUat, "This takes a couple of minutes. Please keep this tab open.");
  // (the intake thread and the door of milestone 3, 2026-12-06, apart: the mocks' own lines and the measured time)
  const rest = JSON.stringify({ ...F, intake: null, chat: null });
  assert.equal((rest.match(/\bminutes?\b|\bseconds?\b/gi) || []).length, 3, "no other duration");
  assert.equal(F.chat.time, "A short chat with GradBuddy. About three minutes.", "the Main mock's line");
  assert.equal(F.intake.writing.lead, "This takes a couple of minutes. Please keep this tab open.", "the Chat-writing mock's line");
  assert.deepEqual([F.intake.ready.minute, F.intake.ready.minutes, F.intake.ready.second, F.intake.ready.seconds], ["1 minute", "{n} minutes", "1 second", "{n} seconds"], "the time a write took, measured");
  const vals = [], walk = o => Object.values(o).forEach(v => typeof v === "string" ? vals.push(v) : v && typeof v === "object" && walk(v));
  walk({ chat: F.chat, intake: F.intake });
  const durs = vals.join("\n").match(/\bminutes?\b|\bseconds?\b/gi) || [];
  assert.equal(durs.length, 6, "no other duration in the thread or the door");
  assert.deepEqual(Object.keys(Copy.map.flow.tech.options), ["no_code", "ai_tools", "read_code", "write_code"]);
});

test("no tips on the intake or the wait: the guide has no steps for #/map", () => {
  const Guide = require(path.join(web, "guide.js"))({ config: () => ({ GUIDE_ENABLED: true }), copy: Copy });
  assert.equal(Guide.has("map"), false);
});

// The copy pass after step 2 (owner, 2026-12-04, from Cowork's walk of the preview).
test("the copy pass: no privacy line at question 3 (About alone, 2026-12-05), the chips with the roles' own names, one spelling with the flag on", () => {
  const F = Copy.map.front;
  assert.equal(F.tech.keeps, undefined); assert.equal(F.you.emailKept, undefined); assert.equal(F.ask.saved, undefined);
  // the chips say each role's own name, as its page and Ask's card do: no short names of their own (owner, 2026-12-04)
  assert.equal(F.roles.chipNames, undefined);
  // withFront: a fresh table, every string without accents and with the American verb; the stored table is untouched
  const p = require.resolve(path.join(web, "copy.js")), held = require.cache[p]; delete require.cache[p];
  const on = require(p); require.cache[p] = held; on.withFront(on);
  const strings = []; (function walk(o) { for (const v of Object.values(o)) { if (typeof v === "string") strings.push(v); else if (v && typeof v === "object") walk(v); } })(on);
  assert.ok(strings.length > 1500);
  assert.equal(strings.filter(t => /r[ée]sum[ée]/i.test(t) && /é/.test(t)).length, 0, "no accent left");
  assert.equal(strings.filter(t => /practis/i.test(t)).length, 0);
  assert.equal(on.map.open.picked.practise, "What you'll practice");
  assert.match(Copy.map.open.picked.practise, /practise/, "off: as it was");
  const app = require("fs").readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(app, /frontDoorOn\(\) && uatLevels\(\)\[c\.project_level\]/, "the project's page says the card's level words");
  assert.match(app, /const uatLevels = \(\) => \{ const P = Copy\.map\.open\.projects; return uatCopyOn\(\) \? P\.levelsUat : P\.levelsPlain; \};/, "the card's words: the owner's with UAT_COPY_ENABLED, else as before");
  assert.doesNotMatch(app, /fd-keeps|fd-you-kept"[^>]*>\$\{esc\(Y\.emailKept/, "no privacy line under the email or Forget");
});

test("asksLive: the company's own asking postings first, then the rest, which do not follow the employer's name; whoAsks is as it was", () => {
  const Q = require(path.join(web, "quests.js"));
  const j = (company, title, skills, extra = {}) => ({ company, title, skills, open: true, url: `https://jobs.example.com/${company}/${title}`.replace(/\s+/g, "-"), ...extra });
  const jobs = [
    j("Acme", "PMM", ["gtm"], { first_seen: "2026-11-01" }), j("Birch", "PMM", ["gtm"], { first_seen: "2026-11-20" }),
    j("Cedar", "PMM", ["product.gtm"], { first_seen: "2026-11-10" }), j("Zeta", "PMM", ["gtm"], { first_seen: "2026-10-01" }),
    j("Zeta", "Senior PMM", ["gtm", "positioning_messaging"], { first_seen: "2026-09-01" }), j("Zeta", "Closed", ["gtm"], { open: false }),
    j("Dune", "PMM", ["gtm"], { url: "javascript:alert(1)" }), j("Elm", "PMM", ["sql"]),
  ];
  const skills = ["gtm", "positioning_messaging"], names = xs => xs.map(x => `${x.company}/${x.title}`);
  assert.deepEqual(Q.whoAsks(jobs, skills).live.map(x => x.company), ["Zeta", "Acme", "Birch"], "whoAsks: by name, as before");
  assert.deepEqual(names(OpenFlow.asksLive(jobs, skills, " zeta ")), ["Zeta/Senior PMM", "Zeta/PMM", "Birch/PMM", "Cedar/PMM", "Acme/PMM"], "the company's two open postings, then the newest of the rest");
  assert.deepEqual(names(OpenFlow.asksLive(jobs, skills, "Nobody")), ["Zeta/Senior PMM", "Birch/PMM", "Cedar/PMM"]);
  assert.deepEqual(names(OpenFlow.asksLive(jobs, skills, null)), ["Zeta/Senior PMM", "Birch/PMM", "Cedar/PMM"]);
  assert.deepEqual(OpenFlow.asksLive(jobs, [], "Zeta"), []);
  assert.deepEqual(OpenFlow.asksLive(null, skills, "Zeta"), []);
});
