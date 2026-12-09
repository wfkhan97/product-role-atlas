// Milestone 3 of the owner's run-through (2026-12-06): FRONT_DOOR_CHAT_ENABLED (the door of the Main mock),
// CHAT_INTAKE_ENABLED (the intake as one thread, web/intake_chat.js over web/intake_thread.js) and ASK_THREAD_ENABLED
// (Ask's setup chat), each on in the file with its off state the screen of before; and the client side of the four
// writer switches (OPEN_COMPANIES_ENABLED, LINK_READER_ENABLED, OPEN_ROLE_LABEL_ENABLED, COMPANY_LOOKUP_ENABLED), off
// in the file. The switches inside app.js's screens are held by their source, the pure parts are called both ways.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const Copy = require(path.join(web, "copy.js"));
const T = require(path.join(web, "intake_thread.js"));
const IC = require(path.join(web, "intake_chat.js"));
const { OpenFlow } = require(path.join(web, "app.js"));
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
const html = fs.readFileSync(path.join(web, "index.html"), "utf8");
const L = Copy.map.front.intake;
const ROLES = [{ id: "pmm", label: "Product Marketing Manager", field: "marketing", fieldLabel: "Marketing", nOpen: 622 }, { id: "product.pm", label: "Product Manager", field: "product", fieldLabel: "Product", nOpen: 900 }, { id: "chief_of_staff", label: "Chief of Staff", field: "ops", fieldLabel: "Operations", nOpen: 40 }, { id: "strategy_manager", label: "Strategy", field: "ops", fieldLabel: "Operations", nOpen: 300 }];
const deps = o => ({ roles: ROLES, search: q => ROLES.filter(r => r.label.toLowerCase().includes(String(q).toLowerCase().split(" ")[0])), ...o });
const RESUME = "I worked three years as a product marketing analyst at a software company and led two launches. ".repeat(6);
const ctx = (o = {}) => ({ live: o.live !== false, acts: [], flags: { companies: false, link: false, roleLabel: false, lookup: false, shots: false, ...o.flags }, counts: o.counts || null, ui: { rstatus: "", xstatus: "", linkOpen: false, promptShown: false, copied: "" }, writing: null, hrefs: {}, drafts: {} });

test("config.js: the three screens' flags on, the four writer switches on, each a plain boolean under its comment", () => {
  for (const k of ["FRONT_DOOR_CHAT_ENABLED", "CHAT_INTAKE_ENABLED", "ASK_THREAD_ENABLED"]) assert.match(cfg, new RegExp(`^\\s*${k}: true,`, "m"), k);
  for (const k of ["OPEN_COMPANIES_ENABLED", "LINK_READER_ENABLED", "OPEN_ROLE_LABEL_ENABLED", "COMPANY_LOOKUP_ENABLED"]) assert.match(cfg, new RegExp(`^\\s*${k}: true,`, "m"), k);
  // web/api/open.js reads the same lines (FLAG_NAMES): with them true (and the adjust), it reads every new field
  const Open = require(path.join(web, "api", "open.js"));
  assert.deepEqual(Open.flags(path.join(web, "config.js")), { companies: true, adjust: true, lookup: true, roleLabel: true, plain: true, companyFacts: true, adjustTool: true, toolsNo: true, focus: true, companyNamed: true, focusParts: true });   // the focus's parts: on since the owner's flip (2026-12-08)
  assert.ok(html.indexOf(`src="intake_thread.js"`) < html.indexOf(`src="intake_chat.js"`) && html.indexOf(`src="intake_chat.js"`) < html.indexOf(`src="app.js"`), "the engine, the chat, then app.js");
});

test("FRONT_DOOR_CHAT_ENABLED: the Main door only with the flag and the front door; off, frontDoor draws as before", () => {
  assert.match(app, /const chatDoorOn = \(\) => frontDoorOn\(\) && cfgOn\("FRONT_DOOR_CHAT_ENABLED"\);/);
  assert.match(app, /if \(chatDoorOn\(\)\) return chatDoor\(\);\n    const D = Copy\.map\.front\.door;/, "the old door's code follows unchanged");
  const fn = app.slice(app.indexOf("async function chatDoor("), app.indexOf("// ---------- 1b. Ask GradBuddy"));
  assert.match(fn, /aria-pressed="false"/, "the chosen button says so by aria-pressed and a mark");
  assert.match(fn, /if \(askOn\(\)\) askMount\(slot, "fdc-ask"/, "Ask's router reads the box as the old door's box");
  assert.match(fn, /AskPanel\.fallbackHref\(text\)/, "Ask off: Browse jobs on the words");
  const K = Copy.map.front.chat;
  assert.equal(K.time, "A short chat with GradBuddy. About three minutes.");
  assert.equal(K.browse.label, "The job you are looking for"); assert.equal(K.browse.find, "Find jobs"); assert.equal(K.browse.examples.length, 3);
});

test("CHAT_INTAKE_ENABLED: every address of today's questions opens the thread with the flag; off, openForm as before", () => {
  assert.match(app, /const chatIntakeOn = \(\) => frontDoorOn\(\) && cfgOn\("CHAT_INTAKE_ENABLED"\) && !!\(window\.IntakeChat && window\.IntakeThread\);/);
  assert.match(app, /const form = h => chatIntakeOn\(\) \? chatScreen\(\) : openForm\(h\);/);
  assert.match(app, /if \(sub === "find"\) \{ await form\(held\); return; \}/);
  assert.match(app, /if \(!held \|\| R0\.query\.role\) \{ await form\(held\); return; \}/);
  // the chrome: folded and Ask hidden only while the thread holds it
  assert.match(app, /const on = askOn\(\) && name !== "door" && !chatHold;/);
  assert.match(app, /wide \? \(chatHold \? chatHoldOpen : Routes\.FrontMenu\.open\(/);
  // Tune is not offered when the thread asked tools and share
  assert.match(app, /\$\{front && !earlier && !chatIntakeOn\(\) \? `<p class="fd-tune">/);
  // the thread is this browser's: a personal key, never the account's
  assert.match(app, /const PERSONAL_KEYS = \[[^\]]*"open\.thread"/);
  assert.doesNotMatch(app.match(/const SYNCED_KEYS = \[[^\]]*\]/)[0], /open\.thread/);
  assert.equal(T.KEY, "open.thread");
});

test("ASK_THREAD_ENABLED: the setup chat only with the flag, Ask and the thread ready; Ask still routes only", () => {
  assert.match(app, /const askThreadOn = \(\) => askOn\(\) && cfgOn\("ASK_THREAD_ENABLED"\) && chatIntakeOn\(\);/);
  const fn = app.slice(app.indexOf("async function askThread("), app.indexOf("// ---------- the open form"));
  assert.match(fn, /if \(!askThreadOn\(\) \|\| \(chatKept\(\) \|\| \{\}\)\.phase !== "ready"\) \{ show\(null\); return; \}/);
  assert.doesNotMatch(fn, /fetch\(|api\/ask/, "no new request: the box under it is the router's");
  let s = T.create(deps());
  s = T.answer(s, "role", "pmm"); s = T.skip(s, "companies"); s = T.answer(s, "resume", { kind: "paste", text: RESUME });
  s = T.skip(s, "extras"); s = T.answer(s, "code", "ai_tools"); s = T.skip(s, "tools"); s = T.answer(s, "share", "linkedin"); s = T.answer(s, "email", "a@b.edu");
  s = T.ready(T.writing(s, { stage: "write" }), { cards: [{ title: "A", level: "beginner" }], seconds: 90 });
  const items = IC.setup(s);
  assert.deepEqual(items.slice(0, 3), [{ from: "bot", text: L.greeting }, { from: "bot", text: L.role.q }, { from: "me", text: "Product Marketing Manager" }]);
  assert.ok(items.every(x => x.from === "bot" || x.from === "me"));
  assert.ok(!items.some(x => x.text === L.ready.title), "the setup chat is the questions and answers");
});

test("the projects page's Change reopens a ready thread on one step, every other answer kept", () => {
  let s = T.create(deps());
  s = T.answer(s, "role", "pmm"); s = T.answer(s, "companies", ["Harvey"]); s = T.answer(s, "resume", { kind: "paste", text: RESUME });
  s = T.skip(s, "extras"); s = T.answer(s, "code", "ai_tools"); s = T.skip(s, "tools"); s = T.answer(s, "share", "linkedin"); s = T.answer(s, "email", "a@b.edu");
  s = T.ready(T.writing(s, { stage: "write" }), { cards: [{ title: "A", level: "beginner" }], seconds: 90 });
  const t = IC.reopen(s, "role", deps());
  assert.equal(t.phase, "intake"); assert.equal(T.current(t), "role"); assert.equal(t.answers.companies[0], "Harvey");
  const u = T.answer(t, "role", "product.pm");
  assert.equal(u.phase, "writing", "answered again: a new write"); assert.equal(u.answers.resume.text, RESUME.trim());
  assert.equal(IC.reopen(T.create(deps()), "role", deps()), null);
  assert.equal(IC.STEP_OF.roles, "role"); assert.equal(IC.STEP_OF.tech, "code");
});

test("IntakeChat: stable keys, the research note and the jobs file's spelling of a company", () => {
  assert.deepEqual(IC.keys([{ kind: "bot", step: "role" }, { kind: "me", step: "role" }, { kind: "bot", step: "role" }, { kind: "note", step: null }]), ["bot:role:1", "me:role:1", "bot:role:2", "note:-:1"]);
  assert.deepEqual(IC.research(["Harvey", "Book of the Month"], { Harvey: 3 }), ["Book of the Month"]);
  assert.deepEqual(IC.research(["Harvey"], null), [], "unknown: no note");
  assert.equal(IC.spelled("harvey", { Harvey: 3 }), "Harvey"); assert.equal(IC.spelled("Acme", { Harvey: 3 }), "Acme");
});

test("OPEN_ROLE_LABEL_ENABLED: the Keep chip only with the switch; the answer keeps the words and the tree sends role_label only with it", () => {
  let s = T.send(T.create(deps()), "Product storyteller at a startup");
  const bot = T.view(s).items.find(i => i.kind === "bot" && i.lines[0].key === "closest.lead");
  assert.ok(bot, "the closest roles");
  const keep = c => IC.itemHtml(bot, ctx(c)).includes("Keep &quot;Product storyteller&quot;");
  assert.equal(keep({ flags: { roleLabel: false } }), false); assert.equal(keep({ flags: { roleLabel: true } }), true);
  // the typed words that name a role up to " at " are that role (engine fix, 2026-12-06)
  const c = T.send(T.create(deps()), "Chief of staff at a startup");
  assert.deepEqual(c.answers.role, { id: "chief_of_staff" });
  assert.match(app, /if \(cfgOn\("OPEN_ROLE_LABEL_ENABLED"\) && typeof held\.role_label === "string" && held\.role_label\.trim\(\)\) body\.role_label = /);
  assert.match(app, /if \(cfgOn\("OPEN_ROLE_LABEL_ENABLED"\) && A\.role\.label\) held\.role_label = A\.role\.label;/);
  assert.match(app, /\(cfgOn\("OPEN_ROLE_LABEL_ENABLED"\) && held\.role_label\) \|\| held\.map\.role\.label/, "the goal's chip says the words");
});

test("OPEN_COMPANIES_ENABLED: one company off (the engine's cap), three on; targetOk takes companies; writeOpen drops them off", () => {
  let one = T.answer(T.create(deps({ maxCompanies: 1 })), "role", "pmm");
  one = T.add(one, "companies", "Harvey");
  assert.equal(T.add(one, "companies", "Adobe").error.key, "companies.full");
  assert.equal(T.view(one).composer.accepts, false);
  assert.ok(!JSON.stringify(T.view(one)).includes(L.companies.moreOne));
  let three = T.answer(T.create(deps()), "role", "pmm");
  for (const c of ["Harvey", "Adobe", "Book of the Month"]) three = T.add(three, "companies", c);
  assert.equal(three.answers.companies.length, 3);
  assert.match(fs.readFileSync(path.join(web, "intake_chat.js"), "utf8"), /maxCompanies: D\.flags\(\)\.companies \? 3 : 1/);
  const t = { company: "Harvey", n: 2, companies: [{ company: "Harvey", n: 2 }, { company: "Book of the Month", n: 0 }] };
  assert.deepEqual(OpenFlow.targetOk(t), t);
  assert.deepEqual(OpenFlow.targetOk({ company: "Harvey" }), { company: "Harvey" }, "one company: as before");
  for (const bad of [{ company: "Harvey", companies: [{ company: "Harvey" }] }, { company: "Harvey", companies: [{ company: "Adobe" }, { company: "Harvey" }] }, { company: "Harvey", companies: [{ company: "Harvey" }, { company: "harvey" }] }, { company: "Harvey", companies: [{ company: "Harvey" }, { company: "A", n: 9 }] }, { company: "Harvey", companies: [{ company: "Harvey" }, { company: "A" }, { company: "B" }, { company: "C" }] }]) assert.equal(OpenFlow.targetOk(bad), null, JSON.stringify(bad));
  assert.match(app, /if \(target && target\.companies && !cfgOn\("OPEN_COMPANIES_ENABLED"\)\) delete target\.companies;/);
  assert.match(app, /const cos = A\.companies\.filter\(\(c, i, xs\) => xs\.findIndex\(x => key\(x\) === key\(c\)\) === i\)\.slice\(0, cfgOn\("OPEN_COMPANIES_ENABLED"\) \? 3 : 1\);/);
});

test("COMPANY_LOOKUP_ENABLED: the research note beside a company with no open posting only with the switch; the companies step's lead says research only then", () => {
  let s = T.answer(T.create(deps()), "role", "pmm");
  s = T.add(s, "companies", "Book of the Month");
  const bot = T.view(s).items.find(i => i.step === "companies" && i.kind === "bot");
  const note = c => IC.itemHtml(bot, ctx(c)).includes(L.companies.research);
  assert.equal(note({ flags: { lookup: false }, counts: { Harvey: 3 } }), false);
  assert.equal(note({ flags: { lookup: true }, counts: { Harvey: 3 } }), true);
  assert.equal(note({ flags: { lookup: true }, counts: { "Book of the Month": 2 } }), false);
  assert.match(L.companies.leadNoLookup, /^This is optional\. Add up to three\. If a company is in my database, I use its open postings\.$/);
  // n 0 for a company with none in reach and no page left unread (the server's lookup reads it)
  assert.match(app, /return n > 0 \|\| \(!p\.inPool && !p\.more\) \? Math\.min\(3, n\) : undefined;/);
});

test("LINK_READER_ENABLED: Add a link only with the switch; a failed page has the mock's line, Add a screenshot and Remove; a read page is named by its title", () => {
  let s = T.answer(T.create(deps()), "role", "pmm");
  s = T.skip(s, "companies"); s = T.answer(s, "resume", { kind: "paste", text: RESUME });
  s = T.add(s, "extras", { kind: "link", url: "https://www.linkedin.com/jobs/view/4127" });
  const id = s.seq;
  const bot = st => T.view(st).items.find(i => i.step === "extras" && i.kind === "bot");
  assert.equal(IC.itemHtml(bot(s), ctx({ flags: { link: false } })).includes(L.extras.addLink), false);
  assert.equal(IC.itemHtml(bot(s), ctx({ flags: { link: true } })).includes(L.extras.addLink), true);
  const failed = T.update(s, "extras", id, { status: "failed" });
  const h = IC.itemHtml(bot(failed), ctx({ flags: { link: true } }));
  assert.ok(h.includes("I&#39;m sorry") || h.includes("I'm sorry, I could not read this page. Please add a screenshot of it instead."));
  assert.ok(h.includes(`>${L.extras.addShot}<`) && h.includes(`>${L.extras.remove}<`));
  const read = T.update(s, "extras", id, { status: "read", text: "A post about a launch.", title: "My launch post" });
  assert.equal(read.answers.extras.items[0].name, "My launch post");
  assert.equal(T.restore(T.serialize(read), deps()).answers.extras.items[0].name, "My launch post", "kept across a reload");
  assert.match(app, /if \(!cfgOn\("LINK_READER_ENABLED"\)\) return \{ ok: false \};/);
});

test("IntakeChat draws: a chosen chip by aria-pressed and a mark; an earlier question's controls disabled; no colour alone", () => {
  let s = T.answer(T.create(deps()), "role", "pmm");
  const role = T.view(s).items.find(i => i.step === "role" && i.kind === "bot");
  const h = IC.itemHtml(role, ctx({ live: false }));
  assert.match(h, /aria-pressed="true" data-a="\d+" disabled><span class="ic-mark" aria-hidden="true">✓<\/span>Product Marketing Manager/);
  const live = { ...ctx(), live: true };
  assert.doesNotMatch(IC.itemHtml(role, live), / disabled>/);
  const me = T.view(s).items.find(i => i.kind === "me");
  assert.match(IC.itemHtml(me, ctx()), /aria-label="Change: Product Marketing Manager"/);
});

// ---------- the tester's defects on the preview (2026-12-06) ----------
test("a company in the jobs file with postings only above the level reads as one to research (the counts are in reach: 0 for it), as the n 0 it is sent with", () => {
  const counts = { Intuit: 4, "1Password": 0 };   // web/app.js reachCounts: every company of the role, its postings in reach
  assert.deepEqual(IC.research(["Intuit", "1password", "Zebracorn"], counts), ["1password", "Zebracorn"]);
  assert.equal(IC.spelled("1password", counts), "1Password", "a company with none in reach keeps the file's spelling");
  let s = T.answer(T.create(deps()), "role", "pmm");
  s = T.add(s, "companies", "1Password");
  const bot = T.view(s).items.find(i => i.step === "companies" && i.kind === "bot");
  assert.equal(IC.itemHtml(bot, ctx({ flags: { lookup: true }, counts })).includes(L.companies.research), true);
});

test("a link that failed is not listed in the person's answer and its page is not sent; a read one is both", () => {
  let s = T.answer(T.create(deps()), "role", "pmm");
  s = T.skip(s, "companies"); s = T.answer(s, "resume", { kind: "paste", text: RESUME });
  s = T.add(s, "extras", { kind: "link", url: "https://example.com/nothing" }); const bad = s.seq;
  s = T.add(s, "extras", { kind: "link", url: "https://www.linkedin.com/jobs/view/4127" }); const refused = s.seq;
  s = T.add(s, "extras", { kind: "link", url: "https://example.org/post" }); const good = s.seq;
  s = T.update(s, "extras", bad, { status: "failed" });
  s = T.update(s, "extras", refused, { status: "failed" });
  s = T.update(s, "extras", good, { status: "read", text: "I launched a pricing page and wrote about it.", title: "My launch post" });
  s = T.answer(s, "extras");
  assert.equal(T.view(s).items.find(i => i.kind === "me" && i.step === "extras").text, "My launch post");
  s = T.answer(s, "code", "no_code"); s = T.skip(s, "tools"); s = T.answer(s, "share", "pdf"); s = T.answer(s, "email", "a@b.co");
  const body = T.payload(s);
  assert.equal(body.extras, "I launched a pricing page and wrote about it.");
  // only failed links: the answer says none
  let f = T.answer(T.create(deps()), "role", "pmm");
  f = T.skip(f, "companies"); f = T.answer(f, "resume", { kind: "paste", text: RESUME });
  f = T.add(f, "extras", { kind: "link", url: "https://example.com/nothing" }); f = T.update(f, "extras", f.seq, { status: "failed" });
  f = T.answer(f, "extras");
  const mine = T.view(f).items.find(i => i.kind === "me" && i.step === "extras");
  assert.ok(!mine || mine.text === L.thread.none, "no failed link in the bubble");
});

test("the share answer A PDF I can send: the request keeps no place the kit lacks, and the Share page opens on the PDF; the PDF's portfolio line says send", () => {
  const PG = require(path.join(web, "project_guide.js"));
  let s = T.answer(T.create(deps()), "role", "pmm");
  s = T.skip(s, "companies"); s = T.answer(s, "resume", { kind: "paste", text: RESUME }); s = T.skip(s, "extras");
  s = T.answer(s, "code", "no_code"); s = T.skip(s, "tools"); s = T.answer(s, "share", "pdf");
  assert.deepEqual(T.flow(s).places, [], "pdf is no place of web/data/build_kit.json: none is sent");
  assert.equal(PG.placeFor({ places: [] }, "pdf"), "pdf");
  assert.equal(PG.placeFor({ places: ["linkedin"] }, "pdf"), "linkedin", "a place the person named comes first");
  assert.equal(PG.placeFor({ places: [] }, null), "linkedin");
  assert.equal(PG.placeFor({ places: ["github_pages"] }), "github_pages");
  const card = { title: "A pricing teardown", ship: "A one-page PDF." };
  assert.match(PG.portfolioPrompt(card, { place: "pdf" }), /\nI will also send it as a PDF\.\n/);
  assert.doesNotMatch(PG.portfolioPrompt(card, { place: "pdf" }), /share it on/);
  for (const p of PG.SHARE_PLACES.filter(x => x.id !== "pdf")) assert.match(PG.portfolioPrompt(card, { place: p.id }), new RegExp(`\\nI will also share it on ${p.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.\\n`), p.id);
});

test("Build's plugin line reads as English for one, two and three tools", () => {
  const PG = require(path.join(web, "project_guide.js")), K = Copy.map.open.picked;
  const line = xs => Copy.fill(K.plugin, { tool: PG.orList(xs, K.toolOr) });
  assert.match(line(["Excel"]), /^Is the Excel plugin turned on in your assistant\?/);
  assert.match(line(["Excel", "Google Sheets"]), /^Is the Excel or Google Sheets plugin turned on in your assistant\?/);
  assert.match(line(["Excel", "Google Sheets", "Tableau"]), /^Is the Excel, Google Sheets or Tableau plugin turned on in your assistant\?/);
});

test("the side menu's lock says when it opens in the chat's words with CHAT_INTAKE_ENABLED, the old words off", () => {
  const S = Copy.map.front.side;
  assert.equal(S.lockedChat, "Opens once your projects are ready");
  assert.equal(S.locked, "Opens after the three questions");
});
