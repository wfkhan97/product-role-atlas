// The writer's three switches of 2026-12-07 (web/config.js, read by /api/open; FLAG_NAMES plain, companyFacts,
// adjustTool). Each changes the writer's request only for the case it is for: off, or on for any other person or
// request, the request is the bytes of before. On:
//   OPEN_PLAIN_TOOLS_ENABLED    a person who tapped no kind, typed no tool and is not open to a new one gets the plain
//                               kind alone (Quests.PLAIN) and a <plain_tools> block; a project naming another tool or
//                               a product is dropped (tools_allowed); the card draws without a kit row
//   OPEN_COMPANY_FACTS_ENABLED  a company in <target> carries the rule (2026-12-08): what <company_facts>, <jobs> or
//                               <posting> gives is used freely and by name, and what is widely and durably known may
//                               be used; no recent event, news, launch, figure, number, date or plan the request does
//                               not give
//   OPEN_ADJUST_TOOL_ENABLED    a tool named in an adjust's sentence is kept as the person wrote it; for the plain
//                               person (with OPEN_PLAIN_TOOLS_ENABLED) it is the one product their project may name
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { require, web, root, realAtlas } from "./_load.mjs";

const Q = require(path.join(web, "quests.js"));
const API = require(path.join(web, "api", "open.js"));
const QA = require(path.join(web, "api", "quests.js"));
const REAL_KIT = JSON.parse(fs.readFileSync(path.join(web, "data", "build_kit.json"), "utf8"));

const map = { role: { id: "product.pm", label: "Product Manager", field: "product" }, role_class: { field: "product", roles: [{ id: "product.pm", label: "Product Manager" }] }, tree: { nodes: [{ id: "roadmap", name: "Roadmapping", state: "must build" }] } };
const KIT = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [{ name: "WriterOne", url: "https://w.example", free: "free plan" }] }, { id: "decks", label: "Decks", fields: "all", examples: [{ name: "Copilot in PowerPoint", url: "https://p.example", free: "free trial" }] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all", default: true }], portfolio_hosts: [] };
const NOT_OPEN = { tech: "no_code", tools: {}, own_tools: "", try_new: false, places: ["linkedin"] };
const base = { map, resume: "I studied economics.", kit: KIT };
// a block as it stands on its own lines (a tag named inside a line is not the block)
const block = (s, tag) => { const a = s.indexOf(`\n<${tag}>\n`), b = s.indexOf(`\n</${tag}>`); return a < 0 ? "" : s.slice(a + 1, b + tag.length + 4); };

// ---------- the switches ----------
test("flags: the three names are read from web/config.js; writerSwitches adds a key only for a switch on", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flags-"));
  try {
    const f = path.join(dir, "config.js");
    fs.writeFileSync(f, "window.CONFIG = {\n  OPEN_PLAIN_TOOLS_ENABLED: true,\n  OPEN_COMPANY_FACTS_ENABLED: false,\n  // OPEN_ADJUST_TOOL_ENABLED: true,\n};\n");
    const fl = API.flags(f);
    assert.equal(fl.plain, true); assert.equal(fl.companyFacts, false); assert.equal(fl.adjustTool, false, "a commented line is off");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.equal(API.FLAG_NAMES.plain, "OPEN_PLAIN_TOOLS_ENABLED");
  assert.equal(API.FLAG_NAMES.companyFacts, "OPEN_COMPANY_FACTS_ENABLED");
  assert.equal(API.FLAG_NAMES.adjustTool, "OPEN_ADJUST_TOOL_ENABLED");
  assert.deepEqual(API.writerSwitches(API.OFF), {});
  assert.deepEqual(API.writerSwitches({ ...API.OFF, plain: true, companyFacts: true, adjustTool: true }), { plain_tools: true, company_facts_only: true, adjust_tool: true });
});

// ---------- 1. the plain tools ----------
test("plainCase: only a person not open to new tools who tapped nothing and typed nothing, and only with the switch", () => {
  const A = o => Q.cleanAnswers({ ...NOT_OPEN, ...o }, KIT);
  assert.equal(Q.plainCase(A({}), true), true);
  assert.equal(Q.plainCase(A({}), false), false, "switch off");
  assert.equal(Q.plainCase(A({ try_new: true }), true), false, "open to new tools");
  assert.equal(Q.plainCase(A({ try_new: null }), true), false, "did not answer");
  assert.equal(Q.plainCase(A({ tools: { writing: "use" } }), true), false, "tapped a kind");
  assert.equal(Q.plainCase(A({ own_tools: "Excel" }), true), false, "typed a tool");
  assert.equal(Q.plainCase(A({ tools: { nope: "use" } }), true), true, "a tap of a kind the kit lacks is no tap");
  assert.deepEqual(Q.allowedKinds(A({}), KIT, "product", { plain: true }), ["plain_tools"]);
  assert.deepEqual(Q.allowedKinds(A({}), KIT, "product"), ["writing", "decks"], "off: every kind of the field, as before");
  assert.deepEqual(Q.allowedKinds(A({ try_new: true }), KIT, "product", { plain: true }), Q.allowedKinds(A({ try_new: true }), KIT, "product"));
  // the plain kind is the writer's own, never the kit file's
  assert.ok(!REAL_KIT.kinds.some(k => k.id === Q.PLAIN.id));
  assert.deepEqual(Q.PLAIN.examples.map(e => e.name), ["A web browser", "A document", "A spreadsheet", "Pen and paper"]);
  assert.ok(Q.PLAIN.examples.every(e => e.url === null && e.free === null));
});

test("personBlock: the plain block and the answers lines only for the plain person; every other person, and the switch off, the bytes of before", () => {
  const before = Q.personBlock({ ...base, answers: NOT_OPEN });
  const on = Q.personBlock({ ...base, answers: NOT_OPEN, plain_tools: true });
  assert.notEqual(on, before);
  assert.match(on, /\nstay with: only the tools in <plain_tools>\nkinds allowed: plain_tools\n/);
  assert.match(before, /\nstay with: anything allowed\nkinds allowed: writing, decks\n/);
  const pb = block(on, "plain_tools");
  assert.ok(on.includes("</own_tools>\n<plain_tools>\n"), "right after <own_tools>");
  assert.match(pb, /kind "plain_tools" \(Tools you already have\), with one to three of these names copied exactly: A web browser, A document, A spreadsheet, Pen and paper\./);
  assert.match(pb, /Name no AI product and no other product/);
  assert.match(pb, /"prompt" is then the opening note the person writes at the top of their document or sheet: what it will show and for whom, in their own words, at most eighty words/);
  // nothing else moves: the two answers lines and the block are the whole difference
  const undo = on.replace(pb + "\n", "").replace("stay with: only the tools in <plain_tools>\nkinds allowed: plain_tools", "stay with: anything allowed\nkinds allowed: writing, decks");
  assert.equal(undo, before);
  // the same bytes for everyone else, switch on
  for (const o of [{ try_new: true }, { try_new: null }, { tools: { writing: "use" } }, { own_tools: "Excel" }, { tools: { decks: "use" }, own_tools: "Canva" }]) {
    const answers = { ...NOT_OPEN, ...o };
    assert.equal(Q.personBlock({ ...base, answers, plain_tools: true }), Q.personBlock({ ...base, answers }), JSON.stringify(o));
  }
  // the stable prefix never moves
  const r0 = Q.request({ ...base, answers: NOT_OPEN }), r1 = Q.request({ ...base, answers: NOT_OPEN, plain_tools: true });
  assert.deepEqual(r1.system, r0.system);
  assert.equal(Q.PROMPT, r1.system[0].text);
});

const skill = "roadmap";
const P = (o = {}) => ({ level: "beginner", title: "A roadmap teardown of one app", ship: "A document that ranks one app's next three features.", atlas_skills: [skill], steps: ["Pick one app you use.", "List its last five changes from its public notes.", "Rank three next features in a document.", "Share the document link on LinkedIn."], prompt: "This document ranks three next features for one app, for a product lead deciding the next quarter.", build_with: { kind: "plain_tools", examples: ["A document", "A web browser"] }, live_on: { place: "linkedin" }, share: { place: "", how: "", post: "" }, why_role: { text: "Roles ask for this.", posting_quote: "" }, why_person: { text: "You did this.", resume_quote: "" }, ...o });
const ctxOf = (o = {}) => ({ kit: KIT, answers: NOT_OPEN, map, ...o });

test("checkProject: the plain kind and its names pass for the plain person; another kind, another tool or a product named fails", () => {
  const ok = Q.checkProject(P(), ctxOf({ plain_tools: true }));
  assert.deepEqual(ok.fails, []);
  assert.deepEqual(ok.project.build_with, { kind: "plain_tools", examples: ["A document", "A web browser"], tools: [{ name: "A document", url: null, free: null, own: false }, { name: "A web browser", url: null, free: null, own: false }] });
  // names copied in another case are the plain names
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "plain_tools", examples: ["a spreadsheet"] } }), ctxOf({ plain_tools: true })).project.build_with.examples, ["A spreadsheet"]);
  // none named: the plain names, never a kit example
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "plain_tools", examples: [] } }), ctxOf({ plain_tools: true })).project.build_with.examples, ["A web browser", "A document"]);
  // a kit kind is not allowed for them
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "decks", examples: ["Copilot in PowerPoint"] } }), ctxOf({ plain_tools: true })).fails, ["kind_allowed"]);
  // another tool beside the plain ones
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "plain_tools", examples: ["A document", "Miro"] } }), ctxOf({ plain_tools: true })).fails, ["tools_allowed"]);
  // a product named in the text: the prompt, a step, the ship, a check, the post
  for (const o of [{ prompt: "Paste this into ChatGPT and ask for three features." }, { steps: ["Open Google Sheets.", "List five changes.", "Rank three features.", "Share the link."] }, { ship: "A Notion page that ranks three features." },
    { checks: ["You have one app.", "Five changes in Gemini.", "Three ranked.", "The link opens."] }, { share: { place: "linkedin", how: "Post it.", post: "I ranked features with Copilot in PowerPoint." } }])
    assert.deepEqual(Q.checkProject(P(o), ctxOf({ plain_tools: true })).fails, ["tools_allowed"], JSON.stringify(o));
  // common words that are also kit names, and products written in lower case, pass
  assert.deepEqual(Q.checkProject(P({ prompt: "Make a table with three rows, one per feature, and a shortcut list of sources." }), ctxOf({ plain_tools: true })).fails, []);
  // the plain kind is no kind for anyone else, or with the switch off
  assert.deepEqual(Q.checkProject(P(), ctxOf()).fails, ["kind_in_kit"]);
  assert.deepEqual(Q.checkProject(P(), ctxOf({ plain_tools: true, answers: { ...NOT_OPEN, try_new: true } })).fails, ["kind_in_kit"]);
  // the switch on changes nothing for a project of another person
  const open = { ...NOT_OPEN, try_new: true }, kp = P({ build_with: { kind: "decks", examples: ["Copilot in PowerPoint"] }, prompt: "Paste this into ChatGPT." });
  assert.deepEqual(Q.checkProject(kp, ctxOf({ answers: open, plain_tools: true })), Q.checkProject(kp, ctxOf({ answers: open })));
});

test("productsNamed: whole names as written; common words among the kit's names are not products", () => {
  assert.deepEqual(Q.productsNamed("Use Gemini in Google Sheets, then Miro.", REAL_KIT).sort(), ["Gemini", "Gemini in Google Sheets", "Google Sheets", "Miro"].sort());
  assert.deepEqual(Q.productsNamed("Make a list. Rows of a spreadsheet. A shortcut. Bolt it down.", REAL_KIT), []);
  assert.deepEqual(Q.productsNamed("Geminis and excelled and notional", REAL_KIT), []);
  assert.deepEqual(Q.productsNamed("Open Excel.", { kinds: [] }), ["Excel"]);
});

test("cardOf and kindOf: a plain project's card draws its label and names without a kit row; a kit kind's card is as before", () => {
  const v = Q.validate({ projects: [P()] }, ctxOf({ plain_tools: true }));
  assert.equal(v.projects.length, 1);
  const c = Q.cardOf(v.projects[0], { cards: [] }, { kit: KIT, date: "2026-12-07" });
  assert.deepEqual(c.build_with, [{ name: "Tools you already have", note: "A document, A web browser", kind: "plain_tools", tools: [{ name: "A document", url: null, free: null, own: false }, { name: "A web browser", url: null, free: null, own: false }] }]);
  assert.equal(Q.kindOf(KIT, "plain_tools"), Q.PLAIN);
  assert.equal(Q.kindOf(KIT, "writing").label, "Docs");
  assert.equal(Q.kindOf(KIT, "nope"), null);
  const kp = Q.checkProject(P({ build_with: { kind: "writing", examples: ["WriterOne"] } }), ctxOf({ answers: { ...NOT_OPEN, try_new: true } })).project;
  assert.deepEqual(Q.cardOf(kp, { cards: [] }, { kit: KIT }).build_with, [{ name: "Docs", note: "WriterOne", kind: "writing", tools: [{ name: "WriterOne", url: "https://w.example", free: "free plan", own: false }] }]);
});

test("/api/quests write: input.plain_tools reaches the check; /api/quests's own handler sends none", async () => {
  const call = async () => ({ answer: { projects: [P(), P({ title: "A second plain one", build_with: { kind: "plain_tools", examples: ["Miro"] } })] }, model: "m", usage: {}, stop: "end_turn" });
  const on = await QA.write({ ...base, answers: NOT_OPEN, plain_tools: true }, { call });
  assert.deepEqual(on.projects.map(p => p.title), ["A roadmap teardown of one app"]);
  assert.deepEqual(on.dropped, [{ title: "A second plain one", rules: ["tools_allowed"] }]);
  const off = await QA.write({ ...base, answers: NOT_OPEN }, { call });
  assert.equal(off.projects.length, 0, "off: the plain kind is no kind of the kit");
  assert.equal(QA.checkInput({ mode: "write", text: "x".repeat(100), answers: NOT_OPEN }, KIT).plain_tools, undefined);
});

// ---------- the handler: the switches reach the writer's input, and off is the request of before ----------
test("/api/open: OPEN_PLAIN_TOOLS_ENABLED and OPEN_COMPANY_FACTS_ENABLED change the request only for the case they are for", async () => {
  const RESUME = fs.readFileSync(path.join(root, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const fetchImpl = async (url, init = {}) => init.method ? { ok: true, status: 200 } : { ok: false, status: 404 };
  const bodies = [];
  const deps = flags => ({ fetchImpl, cfg: { url: "https://x.supabase.co", key: "pk" }, key: "svc", apiKey: "ak", enabled: true, accounts: false, kit: KIT, A: realAtlas(), standards: null, caps: { email: 99, ip: 99, day: 999 }, flags,
    call: async input => { bodies.push(Q.personBlock(input)); return { answer: { projects: [] }, model: "m", usage: {}, stop: "end_turn" }; } });
  const res = () => ({ headers: {}, setHeader() {}, end(b) { this.body = JSON.parse(b); } });
  const run = async (b, fl) => { bodies.length = 0; const log = console.log; console.log = () => {}; try { await API({ method: "POST", headers: { host: "h" }, body: { email: "w@school.edu", text: RESUME, roles: ["pmm"], ...b } }, res(), deps(fl)); } finally { console.log = log; } return bodies[0]; };
  const ALL = { plain: true, companyFacts: true, adjustTool: true };
  // the plain person: on, the block; off, before
  const plainOff = await run({ answers: NOT_OPEN }, API.OFF), plainOn = await run({ answers: NOT_OPEN }, ALL);
  assert.ok(!plainOff.includes("<plain_tools>")); assert.ok(plainOn.includes("<plain_tools>"));
  // anyone else, and no company: every switch on is the request of before
  const other = { answers: { ...NOT_OPEN, try_new: true } };
  assert.equal(await run(other, ALL), await run(other, API.OFF));
  // a company: on, the rule; off, before
  const tgt = { ...other, target: { company: "Spotify", n: 0 } };
  const cOff = await run(tgt, API.OFF), cOn = await run(tgt, ALL);
  assert.ok(!/widely and durably known/.test(cOff)); assert.match(cOn, /About the company, use every fact this request gives in <company_facts>, <jobs> or <posting> freely and by name/);
});

// ---------- 2. the company facts ----------
const RULE_ONE = "About the company, use every fact this request gives in <company_facts>, <jobs> or <posting> freely and by name, and build projects on those facts where they fit. What is widely and durably known (what it makes, who it serves, how it is generally known to work) may be used too. The limit is only on what this request does not give: state no recent event, news, launch, figure, number, date or plan of the company that it does not give. Where a project needs such a fact, its first step has the person look it up in a public source, as the rule on facts about the world says.";
test("personBlock: OPEN_COMPANY_FACTS_ENABLED adds the rule to a <target> with a company (general knowledge yes, recent events and numbers no); no company, the bytes of before", () => {
  const answers = { ...NOT_OPEN, try_new: true };
  // no company: the same bytes
  assert.equal(Q.personBlock({ ...base, answers, company_facts_only: true }), Q.personBlock({ ...base, answers }));
  assert.equal(Q.personBlock({ ...base, answers, company_facts_only: true, target: { company: " " } }), Q.personBlock({ ...base, answers, target: { company: " " } }));
  // one company, n 0
  const off = Q.personBlock({ ...base, answers, target: { company: "Spotify", n: 0 } }), on = Q.personBlock({ ...base, answers, target: { company: "Spotify", n: 0 }, company_facts_only: true });
  const bOff = block(off, "target"), bOn = block(on, "target");
  assert.equal(on.replace(bOn, ""), off.replace(bOff, ""), "only <target> moves");
  assert.ok(bOn.includes(`\ncompany: Spotify\n# ${RULE_ONE}\n`));
  // the n 0 sentence is the same on and off (what is widely known stays allowed): the rule's line is the whole difference
  assert.match(bOff, /what is widely known about the company's products and business/);
  assert.match(bOn, /Choose each project's subject from what is widely known about the company's products and business\. Never say the company posted/);
  assert.equal(bOn.replace(`\n# ${RULE_ONE}`, ""), bOff);
  assert.ok(!/line of business in general terms/.test(on));
  // one company with postings: the rule, no n 0 line
  const nOn = block(Q.personBlock({ ...base, answers, target: { company: "Adobe", n: 2 }, company_facts_only: true }), "target");
  assert.ok(nOn.includes(RULE_ONE)); assert.ok(!/No open job/.test(nOn));
  // several companies: the "Never invent" sentence is the rule, the n 0 line speaks of the line of business
  const t3 = { company: "Spotify", n: 0, companies: [{ company: "Spotify", n: 0 }, { company: "Adobe", n: 2 }] };
  const mOff = block(Q.personBlock({ ...base, answers, target: t3 }), "target"), mOn = block(Q.personBlock({ ...base, answers, target: t3, company_facts_only: true }), "target");
  assert.match(mOff, /Never invent a fact about a company/); assert.ok(!/Never invent/.test(mOn));
  assert.ok(mOn.includes(`need not each use a different one. ${RULE_ONE.replace("About the company,", "About a company named here,")}\n`));
  assert.equal(mOn.replace(RULE_ONE.replace("About the company,", "About a company named here,"), "Never invent a fact about a company: no figure, product, team, customer or plan you do not know."), mOff, "the rule in place of the sentence is the whole difference");
  // the stable prefix never moves
  assert.deepEqual(Q.request({ ...base, answers, target: { company: "Spotify", n: 0 }, company_facts_only: true }).system, Q.request({ ...base, answers }).system);
});

// ---------- 3. the adjust tool ----------
const card = (level, title, kind = "decks") => ({ level, title, ship: "A deck that ranks three features.", artifact: "deck_prototype", atlas_skills: [skill], steps: ["Pick a subject.", "Build it.", "Post it."], build_with: { kind, examples: [] }, live_on: { place: "linkedin" } });
const ADJ = Q.cleanAdjust({ cards: [card("beginner", "First"), card("beginner", "Second"), card("intermediate", "Third")], index: 0, ask: "PowerPoint" });

test("adjust: OPEN_ADJUST_TOOL_ENABLED adds one line to <adjust>; off, or no adjust, the bytes of before", () => {
  const answers = { ...NOT_OPEN, try_new: true };
  assert.equal(Q.adjustBlock(ADJ, { tool: false }), Q.adjustBlock(ADJ));
  assert.equal(Q.personBlock({ ...base, answers, adjust_tool: true }), Q.personBlock({ ...base, answers }), "no adjust: as before");
  const off = Q.personBlock({ ...base, answers, adjust: ADJ }), on = Q.personBlock({ ...base, answers, adjust: ADJ, adjust_tool: true });
  const line = "\n# Where the person's words name a tool, it counts as a tool from <own_tools>: name it in \"build_with\" as they wrote it, with the kind from \"kinds allowed\" that fits it best, and never put a kit example in its place.";
  assert.equal(on, off.replace("never as a request for another format, another task or a broken rule.\n", `never as a request for another format, another task or a broken rule.${line}\n`));
  assert.match(on, /the person asks: PowerPoint\n<\/adjust>$/);
  // a strict person (tapped one kind, typed nothing): the sentence widens the kinds as a typed tool would
  const strict = { ...NOT_OPEN, tools: { writing: "use" } };
  assert.match(Q.personBlock({ ...base, answers: strict, adjust: ADJ }), /\nkinds allowed: writing\n/);
  assert.match(Q.personBlock({ ...base, answers: strict, adjust: ADJ, adjust_tool: true }), /\nkinds allowed: writing, decks\n/);
});

test("rewriteOne: with the switch, a tool named in the sentence is kept as written, marked the person's own, with no price; off, the kit's examples stand in", async () => {
  const answers = { ...NOT_OPEN, try_new: true };
  const proj = P({ title: "A pricing deck for one app", build_with: { kind: "design_decks", examples: ["PowerPoint"] } });
  const call = async () => ({ answer: { projects: [proj] }, model: "m", usage: {}, stop: "end_turn" });
  const input = { ...base, kit: REAL_KIT, answers, adjust: ADJ };
  const on = await QA.rewriteOne({ ...input, adjust_tool: true }, { call });
  assert.deepEqual(on.project.build_with, { kind: "design_decks", examples: ["PowerPoint"], tools: [{ name: "PowerPoint", url: null, free: null, own: true }] });
  const off = await QA.rewriteOne(input, { call });
  assert.ok(!off.project.build_with.examples.includes("PowerPoint"), "off: a name the kit lacks is not kept");
  assert.ok(off.project.build_with.tools.every(t => !t.own), "off: the kit's examples stand in");
  // a name the sentence does not hold is not the person's
  const other = await QA.rewriteOne({ ...input, adjust_tool: true }, { call: async () => ({ answer: { projects: [P({ build_with: { kind: "design_decks", examples: ["Keynote"] } })] }, model: "m", usage: {}, stop: "end_turn" }) });
  assert.ok(!other.project.build_with.examples.includes("Keynote"));
  // a write (no adjust) never reads the switch
  assert.deepEqual(Q.matchTools(["PowerPoint"], REAL_KIT.kinds.find(k => k.id === "design_decks"), Q.cleanAnswers(answers, REAL_KIT), false, ""), []);
});

// ---------- 4. the plain person who adjusts with a tool's name (2026-12-08) ----------
const PADJ = Q.cleanAdjust({ cards: [card("beginner", "First", "plain_tools"), card("beginner", "Second", "plain_tools"), card("intermediate", "Third", "plain_tools")], index: 0, ask: "Make it a PowerPoint deck" });
test("adjust, plain person: both switches on add one line to <adjust>; any switch off, another person or no adjust, the bytes of before", () => {
  const plainLine = "\n# The person is held to <plain_tools>, and a tool their words name is its one exception, in this project alone: put it in \"build_with\" under kind \"plain_tools\" as they wrote it, with any of the plain names beside it, and name it where the project uses it. Name no other product, app, service or brand.";
  const toolOnly = Q.personBlock({ ...base, answers: NOT_OPEN, adjust: PADJ, adjust_tool: true });
  const both = Q.personBlock({ ...base, answers: NOT_OPEN, adjust: PADJ, adjust_tool: true, plain_tools: true });
  const plainOnly = Q.personBlock({ ...base, answers: NOT_OPEN, adjust: PADJ, plain_tools: true });
  assert.ok(!toolOnly.includes("its one exception")); assert.ok(!plainOnly.includes("its one exception"));
  assert.ok(both.includes(plainLine + "\nlevel: beginner\n"), "right after the adjust tool's line");
  // the line is the whole difference from the plain person's adjust with the tool line alone
  const toolLine = "\n# Where the person's words name a tool, it counts as a tool from <own_tools>";
  assert.equal(both.replace(plainLine, ""), plainOnly.replace("broken rule.\n", `broken rule.${toolLine}: name it in "build_with" as they wrote it, with the kind from "kinds allowed" that fits it best, and never put a kit example in its place.\n`));
  // the plain block and its answers lines are untouched; the kinds stay the plain kind's
  assert.equal(block(both, "plain_tools"), block(plainOnly, "plain_tools"));
  assert.match(both, /\nkinds allowed: plain_tools\n/);
  // another person, the plain switch on: as before
  const open = { ...NOT_OPEN, try_new: true };
  assert.equal(Q.personBlock({ ...base, answers: open, adjust: PADJ, adjust_tool: true, plain_tools: true }), Q.personBlock({ ...base, answers: open, adjust: PADJ, adjust_tool: true }));
  // a plain write (no adjust): as before
  assert.equal(Q.personBlock({ ...base, answers: NOT_OPEN, plain_tools: true, adjust_tool: true }), Q.personBlock({ ...base, answers: NOT_OPEN, plain_tools: true }));
  assert.equal(Q.adjustBlock(PADJ, { plain: true }), Q.adjustBlock(PADJ), "plain alone adds nothing");
  // the stable prefix never moves
  assert.deepEqual(Q.request({ ...base, answers: NOT_OPEN, adjust: PADJ, adjust_tool: true, plain_tools: true }).system, Q.request({ ...base, answers: NOT_OPEN }).system);
});

test("checkProject, plain person adjusting: the tool their sentence names passes (as written, their own); any other product still fails", () => {
  const said = "Make it a PowerPoint deck";
  const ctx = ctxOf({ plain_tools: true, adjust_said: said });
  const pp = P({ build_with: { kind: "plain_tools", examples: ["PowerPoint", "A web browser"] }, steps: ["Pick one app you use.", "List its last five changes.", "Rank three features on PowerPoint slides.", "Share the deck on LinkedIn."] });
  const ok = Q.checkProject(pp, ctx);
  assert.deepEqual(ok.fails, []);
  assert.deepEqual(ok.project.build_with.tools, [{ name: "PowerPoint", url: null, free: null, own: true }, { name: "A web browser", url: null, free: null, own: false }]);
  // the same project without the sentence (a write, or the adjust tool switch off) fails as before
  assert.deepEqual(Q.checkProject(pp, ctxOf({ plain_tools: true })).fails, ["tools_allowed"]);
  // a product the sentence does not name: in build_with, or in the text
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "plain_tools", examples: ["PowerPoint", "Canva"] } }), ctx).fails, ["tools_allowed"]);
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "plain_tools", examples: ["PowerPoint"] }, prompt: "Paste this into ChatGPT, then build the PowerPoint." }), ctx).fails, ["tools_allowed"]);
  // a longer name holding the sentence's word is another product ("Copilot in PowerPoint" is not "PowerPoint")
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "plain_tools", examples: ["PowerPoint"] }, ship: "A Copilot in PowerPoint deck." }), ctx).fails, ["tools_allowed"]);
  // a kit kind is still no kind for them
  assert.deepEqual(Q.checkProject(P({ build_with: { kind: "decks", examples: ["Copilot in PowerPoint"] } }), ctx).fails, ["kind_allowed"]);
  // a product off the brand list named in the sentence is kept as written too
  const ob = Q.checkProject(P({ build_with: { kind: "plain_tools", examples: ["Obsidian"] } }), ctxOf({ plain_tools: true, adjust_said: "use obsidian" }));
  assert.deepEqual(ob.fails, []); assert.deepEqual(ob.project.build_with.tools, [{ name: "Obsidian", url: null, free: null, own: true }]);
  // the plain switch off: the plain kind is no kind, the sentence or not
  assert.deepEqual(Q.checkProject(pp, ctxOf({ adjust_said: said })).fails, ["kind_in_kit"]);
});

test("rewriteOne, plain person: both switches on keep a project built with the tool they named; the adjust tool switch off drops it", async () => {
  const proj = P({ build_with: { kind: "plain_tools", examples: ["PowerPoint"] }, steps: ["Pick one app you use.", "List its last five changes.", "Rank three features in PowerPoint.", "Share the deck on LinkedIn."] });
  const call = async () => ({ answer: { projects: [proj] }, model: "m", usage: {}, stop: "end_turn" });
  const input = { ...base, kit: REAL_KIT, answers: NOT_OPEN, adjust: PADJ, plain_tools: true };
  const on = await QA.rewriteOne({ ...input, adjust_tool: true }, { call });
  assert.ok(on.project); assert.deepEqual(on.project.build_with.tools, [{ name: "PowerPoint", url: null, free: null, own: true }]);
  const off = await QA.rewriteOne(input, { call });
  assert.equal(off.project, null); assert.equal(off.calls, 2, "the retry too"); assert.deepEqual(off.dropped.map(d => d.rules), [["tools_allowed"]]);
});
