// The room's findings (2026-12-08, feat/room-findings; PLAN.md "The room's findings"). Each change behind its own flag
// in web/config.js, each flag's state held here, and each off path the screen or the request of before.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const { OpenFlow } = require(path.join(web, "app.js"));
const T = require(path.join(web, "intake_thread.js"));
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
const flagOn = name => new RegExp(`^\\s*${name}: true,`, "m").test(cfg);

// ---------- item 8: the resume cut ends at a whole word (RESUME_CUT_WORD_ENABLED) ----------
test("RESUME_CUT_WORD_ENABLED is on, under the room's comment", () => {
  assert.ok(flagOn("RESUME_CUT_WORD_ENABLED"));
  assert.match(cfg, /feat\/room-findings[\s\S]*RESUME_CUT_WORD_ENABLED: true,/);
});

test("wordCut: back to the end of the last whole word; within the cap, or no space, the plain cut", () => {
  assert.equal(OpenFlow.wordCut("short", 10), "short");
  assert.equal(OpenFlow.wordCut("alpha beta gamma", 8), "alpha", "\"alpha be\" loses the half word and its space");
  assert.equal(OpenFlow.wordCut("alpha beta gamma", 10), "alpha beta", "the cap falls on a space: the whole word stays");
  assert.equal(OpenFlow.wordCut("alpha beta gamma", 11), "alpha beta", "the cap's last character is the space");
  assert.equal(OpenFlow.wordCut("supercalifragilistic", 5), "super", "one long word: the plain cut");
  assert.equal(OpenFlow.wordCut("alpha\nbeta gamma", 8), "alpha", "a line end is a space too");
  // the thread's copy of the rule is the same
  for (const [t, n] of [["alpha beta gamma", 8], ["alpha beta gamma", 10], ["supercalifragilistic", 5], ["a b c d e f", 4], ["x".repeat(50) + " y", 51]]) assert.equal(T.wordCut(t, n), OpenFlow.wordCut(t, n), `${t} ${n}`);
});

test("cutResume with word: never ends in a half word; off (no o.word), the 40,000th character as before", () => {
  const words = Array.from({ length: 9000 }, (_, i) => "word" + i).join(" ");   // words of varied length
  const on = OpenFlow.cutResume(words, { word: true }), off = OpenFlow.cutResume(words);
  assert.equal(off.text, words.slice(0, OpenFlow.MAX_TEXT), "off: the plain cut");
  assert.ok(on.text.length <= OpenFlow.MAX_TEXT);
  assert.ok(words.startsWith(on.text) && /\s/.test(words[on.text.length]), "on: the next character in the full text is a space");
  assert.ok(words.split(" ").includes(on.text.split(" ").pop()), "the last word read is a whole word of the resume");
  assert.equal(on.words, on.text.split(" ").length);
  const short = "a resume within the cap";
  assert.equal(OpenFlow.cutResume(short, { word: true }).text, short, "within the cap: the same bytes");
  assert.match(app, /const cutWord = \(\) => \(\{ word: cfgOn\("RESUME_CUT_WORD_ENABLED"\) \}\);/);
});

test("the thread keeps a long resume to its last whole word with deps.resumeWord, and at the cap without", () => {
  const roles = [{ id: "product.pm", label: "Product Manager", field: "product" }];
  const text = Array.from({ length: 9000 }, (_, i) => "skill" + i).join(" ");
  const keep = deps => { let s = T.create({ roles, ...deps }); s = T.answer(s, "role", "product.pm"); s = T.skip(s, "companies"); return T.answer(s, "resume", { kind: "paste", text }).answers.resume; };
  const on = keep({ resumeWord: true }), off = keep({});
  assert.equal(off.text, text.slice(0, T.LIMITS.text));
  assert.equal(on.text, OpenFlow.wordCut(text, T.LIMITS.text));
  assert.ok(/\s/.test(text[on.text.length]));
  assert.equal(on.total, text.length, "the length in all is kept for the line");
  // read again (a reload): the same text
  const s2 = T.restore({ v: T.VERSION, kind: "intake_thread", answers: { resume: { kind: "paste", text } }, status: { resume: "done" } }, { roles, resumeWord: true });
  assert.equal(s2.answers.resume.text, on.text);
});

// ---------- item 1: several companies in one entry (COMPANY_SPLIT_ENABLED) ----------
const C = require(path.join(web, "intake_chat.js"));
const ROLES = [{ id: "product.pm", label: "Product Manager", field: "product" }, { id: "pmm", label: "Product Marketing Manager", field: "product" }];
const atCompanies = deps => { const s = T.create({ roles: ROLES, ...deps }); return T.answer(s, "role", "product.pm"); };
const coBot = s => T.view(s).items.find(i => i.kind === "bot" && i.step === "companies");

test("COMPANY_SPLIT_ENABLED is on; the chat's flag and the thread's deps carry it", () => {
  assert.ok(flagOn("COMPANY_SPLIT_ENABLED"));
  assert.match(app, /split: cfgOn\("COMPANY_SPLIT_ENABLED"\)/);
  assert.match(fs.readFileSync(path.join(web, "intake_chat.js"), "utf8"), /const tdeps = \(\) => \(\{ companySplit: !!D\.flags\(\)\.split,/);
});

test("splitCompanies: commas, semicolons and \"and\"; free typing stays one name", () => {
  assert.deepEqual(T.splitCompanies("Microsoft, Spotify and Book of the Month"), ["Microsoft", "Spotify", "Book of the Month"]);
  assert.deepEqual(T.splitCompanies("MetLife, McKinsey"), ["MetLife", "McKinsey"]);
  assert.deepEqual(T.splitCompanies("A; B;; C"), ["A", "B", "C"]);
  assert.deepEqual(T.splitCompanies("Adobe, Figma, and Canva"), ["Adobe", "Figma", "Canva"], "the serial comma");
  assert.deepEqual(T.splitCompanies("Stripe AND Amex"), ["Stripe", "Amex"]);
  assert.deepEqual(T.splitCompanies("book of the month"), ["book of the month"]);
  assert.deepEqual(T.splitCompanies("trader joes"), ["trader joes"]);
  assert.deepEqual(T.splitCompanies("Brandon Industries"), ["Brandon Industries"], "\"and\" inside a word is no split");
  assert.deepEqual(T.splitCompanies("Google, google."), ["Google"], "the same name once");
  assert.deepEqual(T.splitCompanies("  "), []);
});

test("one entry, three chips and the mock's line; more than three, the first three and one line naming the rest", () => {
  let s = T.add(atCompanies({ companySplit: true }), "companies", "Microsoft, Spotify and Book of the Month");
  assert.deepEqual(s.answers.companies, ["Microsoft", "Spotify", "Book of the Month"]);
  assert.ok(coBot(s).controls.some(c => c.text === "You typed three companies in one line. I added them as three."));
  s = T.add(atCompanies({ companySplit: true }), "companies", "MetLife, McKinsey");
  assert.equal(coBot(s).controls.find(c => c.key === "companies.splitTwo").text, "You typed two companies in one line. I added them as two.");
  s = T.add(atCompanies({ companySplit: true }), "companies", "Stripe, Amex, PayPal, Visa and Block");
  assert.deepEqual(s.answers.companies, ["Stripe", "Amex", "PayPal"]);
  assert.equal(coBot(s).controls.find(c => c.key === "companies.over").text, "I take up to three companies, so I left out Visa and Block.");
  // one already there: room for two
  s = T.add(T.add(atCompanies({ companySplit: true }), "companies", "Adobe"), "companies", "Figma, Canva, Notion");
  assert.deepEqual(s.answers.companies, ["Adobe", "Figma", "Canva"]);
  assert.equal(s.note.key, "companies.over");
  assert.equal(T.add(s, "companies", "X, Y").error.key, "companies.full", "full: refused as before");
  // one company with OPEN_COMPANIES_ENABLED off (maxCompanies 1)
  s = T.add(atCompanies({ companySplit: true, maxCompanies: 1 }), "companies", "Stripe and Amex");
  assert.deepEqual(s.answers.companies, ["Stripe"]);
  assert.equal(s.note.key, "companies.overOne");
  // the line goes with the next action on the step
  assert.ok(!T.remove(s, "companies", "Stripe").note);
});

test("free typing is taken as typed; a name split on \"and\" alone can be kept whole", () => {
  for (const name of ["book of the month", "trader joes"]) {
    const s = T.add(atCompanies({ companySplit: true }), "companies", name);
    assert.deepEqual(s.answers.companies, [name]); assert.ok(!s.note);
  }
  let s = T.add(atCompanies({ companySplit: true }), "companies", "Barnes and Noble");
  assert.deepEqual(s.answers.companies, ["Barnes", "Noble"]);
  const link = coBot(s).controls.find(c => c.type === "link");
  assert.equal(link.label, "Keep \"Barnes and Noble\" as one name");
  s = T.act(s, link.act);
  assert.deepEqual(s.answers.companies, ["Barnes and Noble"]); assert.ok(!s.note);
  s = T.add(atCompanies({ companySplit: true }), "companies", "Stripe, Amex");
  assert.ok(!coBot(s).controls.some(c => c.type === "link"), "a comma split offers no such link");
});

test("the chat: a company the role's postings hold whole is never split (\"&\" read as \"and\"); each part spelled as the file does", () => {
  const counts = { "Procter & Gamble": 4, Microsoft: 9, Spotify: 0 };
  assert.deepEqual(C.typedCompanies("procter and gamble", counts, true), ["Procter & Gamble"]);
  assert.deepEqual(C.typedCompanies("microsoft, spotify and book of the month", counts, true), ["Microsoft", "Spotify", "book of the month"]);
  assert.deepEqual(C.typedCompanies("Microsoft, Spotify", counts, false), ["Microsoft, Spotify"], "off: one name, as before");
});

// ---------- item 7: the chat says the resume is being read (RESUME_READ_LINE_ENABLED) ----------
test("RESUME_READ_LINE_ENABLED is on; the line is GradBuddy's, with words beside the ring, set for a file and a paste and cleared on every way out", () => {
  assert.ok(flagOn("RESUME_READ_LINE_ENABLED"));
  assert.match(app, /readLine: cfgOn\("RESUME_READ_LINE_ENABLED"\)/);
  const html = C.readingHtml("Reading resume.pdf…");
  assert.match(html, /class="msg bot"/); assert.match(html, /<span class="spinner" aria-hidden="true"><\/span><span>Reading resume\.pdf…<\/span>/);
  assert.match(html, /GradBuddy:/, "who speaks is said, not shown by colour");
  const src = fs.readFileSync(path.join(web, "intake_chat.js"), "utf8");
  assert.match(src, /if \(ui\.reading && D\.flags\(\)\.readLine\) want\.push\(\{ key: "reading:resume:1", html: readingHtml\(ui\.reading\) \}\);/, "off: no line");
  const rf = src.slice(src.indexOf("async function resumeFile("), src.indexOf("async function extrasFiles("));
  assert.equal((rf.match(/ui\.reading = "";/g) || []).length, 3, "cleared when the file fails, when it is too short, and when the read ends");
  assert.match(rf, /ui\.reading = ui\.rstatus; draw\(\);/);
  const sd = src.slice(src.indexOf("async function send("), src.indexOf("function button("));
  assert.match(sd, /ui\.reading = C\(\)\.resume\.readingPaste; draw\(\);[\s\S]*ui\.busy = false; ui\.reading = "";/);
  assert.equal(require(path.join(web, "copy.js")).map.front.intake.resume.readingPaste, "Reading your resume…");
});

// ---------- the writer: items 9 (no answer means no) and 4 (the focus), as /api/open reads them ----------
const Q = require(path.join(web, "quests.js"));
const OpenApi = require(path.join(web, "api", "open.js"));
const KIT = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [{ name: "Google Docs" }] }, { id: "decks", label: "Decks", fields: "all", examples: [{ name: "Canva" }] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all", default: true }], portfolio_hosts: [] };
const MAP = { role: { id: "product.pm", label: "Product Manager", field: "product" }, role_class: { field: "product", roles: [{ id: "product.pm", label: "Product Manager" }] }, tree: { nodes: [{ id: "roadmap", name: "Roadmapping", state: "must build" }] } };
const RESUME_FIX = fs.readFileSync(path.join(web, "..", "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const openBody = extra => ({ email: "room@school.edu", text: RESUME_FIX, roles: ["pmm"], ...extra });

test("the two writer switches are on and named for /api/open", () => {
  assert.ok(flagOn("OPEN_TOOLS_NO_ANSWER_ENABLED")); assert.ok(flagOn("OPEN_FOCUS_ENABLED"));
  assert.equal(OpenApi.FLAG_NAMES.toolsNo, "OPEN_TOOLS_NO_ANSWER_ENABLED"); assert.equal(OpenApi.FLAG_NAMES.focus, "OPEN_FOCUS_ENABLED");
  assert.equal(OpenApi.OFF.toolsNo, false); assert.equal(OpenApi.OFF.focus, false);
  const fl = OpenApi.flags(path.join(web, "config.js")); assert.equal(fl.toolsNo, true); assert.equal(fl.focus, true);
});

test("item 9, no answer means no: tools picked and \"open to a new tool\" unanswered is held to them; any other person unchanged", () => {
  const thread = { tech: "ai_tools", tools: {}, own_tools: "Claude, Canva", try_new: null, places: ["linkedin"], own_places: "", portfolio: { host: null, note: "" } };
  assert.equal(Q.noAnswerIsNo(thread).try_new, false);
  assert.equal(Q.noAnswerIsNo({ ...thread, own_tools: "", tools: { writing: "use" } }).try_new, false, "a kind tapped");
  for (const a of [{ ...thread, try_new: true }, { ...thread, try_new: false }, { ...thread, own_tools: "" }, {}]) assert.deepEqual(Q.noAnswerIsNo(a), a, JSON.stringify(a));
  assert.ok(Q.strictTools(Q.noAnswerIsNo(thread)), "then held to what they named");
  assert.ok(!Q.plainCase(Q.noAnswerIsNo({ ...thread, own_tools: "" }), true), "no tools at all: never the plain case through this");
  // /api/open: on, the request's answers say "no"; off, as sent
  const on = OpenApi.checkInput(openBody({ answers: thread }), KIT, null, { toolsNo: true }), off = OpenApi.checkInput(openBody({ answers: thread }), KIT);
  assert.equal(on.answers.try_new, false); assert.equal(off.answers.try_new, null);
  const block = a => Q.personBlock({ map: MAP, resume: "r", answers: a, kit: KIT });
  assert.match(block(on.answers), /open to new tools: no\nstay with: what they named or tapped/);
  assert.match(block(off.answers), /open to new tools: not answered\nstay with: anything allowed/);
  // the check: a project built with a tool they did not pick is dropped; one built with theirs is kept
  const p = name => ({ level: "beginner", title: "A roadmap teardown", ship: "A page that ranks one roadmap.", atlas_skills: ["roadmap"], steps: ["Pick a product.", "Rank its roadmap.", "Post it on LinkedIn."], prompt: "Help me rank a roadmap.", build_with: { kind: "decks", examples: [name] }, live_on: { place: "linkedin" } });
  const ctx = a => ({ kit: KIT, answers: a, map: MAP, tree: Q.treeOf(MAP), resume: "r" });
  assert.deepEqual(Q.checkProject(p("Google Docs"), ctx(on.answers)).fails, ["tools_allowed"]);
  assert.deepEqual(Q.checkProject(p("Canva"), ctx(on.answers)).fails, []);
  assert.deepEqual(Q.checkProject(p("Google Docs"), ctx(off.answers)).fails, [], "off: any tool, as before");
});

test("item 4, the focus: the first block of the person's material; absent or empty, the same bytes (on with nothing to send = off)", () => {
  const input = { map: MAP, resume: "r", answers: {}, kit: KIT };
  const plain = JSON.stringify(Q.request(input));
  assert.equal(JSON.stringify(Q.request({ ...input, focus: "" })), plain);
  assert.equal(JSON.stringify(Q.request({ ...input, focus: "   " })), plain);
  const msg = Q.request({ ...input, focus: "im targeting llm inference roles, not ci/cd" }).messages[0].content;
  assert.ok(msg.startsWith("<focus>\n# What the person said they want"), "the first thing the writer reads of the person");
  assert.match(msg, /\nim targeting llm inference roles, not ci\/cd\n<\/focus>\n<roles>/);
  assert.equal(Q.focusBlock("<b>no tags</b>"), Q.focusBlock(" b no tags /b "), "free text: no tags");
  assert.ok(Q.focusBlock("x".repeat(900)).includes("x".repeat(600) + "\n</focus>"), "the feedback's cap");
  // /api/open: read only with the switch on and words in it; off, dropped
  assert.equal(OpenApi.checkInput(openBody({ focus: "  something for fun " }), KIT, null, { focus: true }).focus, "something for fun");
  assert.ok(!("focus" in OpenApi.checkInput(openBody({ focus: "something for fun" }), KIT)));
  assert.ok(!("focus" in OpenApi.checkInput(openBody({ focus: "   " }), KIT, null, { focus: true })));
  // the writer gets it for a write and for an adjust (writeIn), after the other keys
  assert.match(fs.readFileSync(path.join(web, "api", "open.js"), "utf8"), /\.\.\.\(input\.focus \? \{ focus: input\.focus \} : \{\}\), \.\.\.writerSwitches\(fl\)/);
});

test("off: the entry is one chip, as before", () => {
  const s = T.add(atCompanies({}), "companies", "Microsoft, Spotify and Book of the Month");
  assert.deepEqual(s.answers.companies, ["Microsoft, Spotify and Book of the Month"]); assert.ok(!s.note);
});
