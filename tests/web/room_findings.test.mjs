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
  assert.equal(coBot(s).controls.find(c => c.type === "link").label, "Keep \"Stripe, Amex\" as one name", "a comma split offers the way back too (review 2)");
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
  assert.match(rf, /ui\.reading = fill\(L\.resume\.reading, \{ name: f\.name \}\); ui\.rstatus = D\.flags\(\)\.readLine \? "" : ui\.reading; draw\(\);/, "one live line while it reads (review 10c)");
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

// ---------- the review of 2026-12-08 ----------
test("review 1: a split never loses text; \"Johnson and Johnson\" stays one name, in the thread and the chat", () => {
  assert.deepEqual(T.splitCompanies("Johnson and Johnson"), ["Johnson and Johnson"]);
  assert.deepEqual(T.splitCompanies("Johnson and Johnson, Pfizer"), ["Johnson and Johnson", "Pfizer"]);
  assert.deepEqual(T.splitCompanies("Stripe and Amex"), ["Stripe", "Amex"]);
  assert.deepEqual(C.typedCompanies("Johnson and Johnson", null, true), ["Johnson and Johnson"]);
  const s = T.add(atCompanies({ companySplit: true }), "companies", "Johnson and Johnson");
  assert.deepEqual(s.answers.companies, ["Johnson and Johnson"]); assert.ok(!s.note);
});

test("review 2: the chat's own path (typedCompanies, then add with the entry) offers \"Keep … as one name\" for every split, and it works", () => {
  for (const [typed, chips] of [["Barnes and Noble", ["Barnes", "Noble"]], ["Bed, Bath and Beyond", ["Bed", "Bath", "Beyond"]], ["Ernst and Young", ["Ernst", "Young"]]]) {
    const xs = C.typedCompanies(typed, { Microsoft: 3 }, true);
    let s = T.add(atCompanies({ companySplit: true }), "companies", { names: xs, whole: typed });   // as intake_chat.js send() and button() call it
    assert.deepEqual(s.answers.companies, chips, typed);
    const link = coBot(s).controls.find(c => c.type === "link");
    assert.equal(link.label, `Keep "${typed}" as one name`, typed);
    s = T.act(s, link.act);
    assert.deepEqual(s.answers.companies, [typed], typed);
  }
  const src = fs.readFileSync(path.join(web, "intake_chat.js"), "utf8");
  assert.equal((src.match(/T\.add\(s, "companies", \{ names: xs, whole: (v|text) \}\)/g) || []).length, 2, "send() and button() pass the entry");
  // the sidebar: the chat's rule over the role's companies the chat read, and its own way back
  const side = src.length && app.slice(app.indexOf("const addCompany = () => {"), app.indexOf("async function readFiles("));
  assert.match(side, /IntakeChat\.typedCompanies\(v, co, true\)/);
  assert.match(side, /ui\.undo = xs\.length > 1 && take\.length && v\.length <= TH\.LIMITS\.company \? \{ whole: v, parts: take \} : null;/);
  assert.match(app, /b\.id === "ans-co-keep" && ui\.undo/);
});

test("review 9: wordCut never ends inside a surrogate pair (both copies)", () => {
  for (const f of [T.wordCut, OpenFlow.wordCut]) {
    assert.equal(f("😀😀😀", 3), "😀"); assert.equal(f("😀😀😀", 4), "😀😀"); assert.equal(f("ab😀c d", 3), "ab");
    assert.ok(!/[\uD800-\uDBFF]$/.test(f("x".repeat(5) + "😀".repeat(5), 8)));
  }
});

test("review 3: readiness is the projects existing and a thread made from them, never the kept thread's phase alone", () => {
  const a = src("const answersSeed = () => {", "function answersGo(");
  assert.match(a, /const k = chatKept\(\); if \(k && k\.phase === "ready"\) return k;\n\s*const sd = chatSeed\(\); if \(!sd \|\| sd\.phase !== "ready"\) return null;/);
  assert.match(a, /const answersReady = \(\) => \{ const h = openTree\(\); return answersOn\(\) && !openWriting && !openAdjusting && !!h && \(h\.cards \|\| \[\]\)\.length > 0 && !!answersSeed\(\); \};/);
  assert.doesNotMatch(a, /\(chatKept\(\) \|\| \{\}\)\.phase === "ready"; \};/, "the old rule is gone");
  assert.match(app, /if \(\(chatKept\(\) \|\| \{\}\)\.phase !== "ready"\) \{ const sd = answersSeed\(\); if \(!sd \|\| !chat\(\)\.adopt\(sd\)\) return false; \}/, "the sidebar adopts the made thread: nothing is written");
  assert.match(fs.readFileSync(path.join(web, "intake_chat.js"), "utf8"), /adopt: raw => \{ const t = T\.create\(tdeps\(\), raw\); if \(t\.phase !== "ready"\) return false;/);
});

test("review 4 and 5: Update checks first, keeps what was held, commits the answers once the write runs, and puts all back on a failure, a refusal or a throw", () => {
  const up = src("async function update() {", "    paint();\n    sideShift(true);");
  const i = k => { const n = up.indexOf(k); assert.ok(n >= 0, k); return n; };
  assert.ok(i("TH.amend(tb, answers)") < i("takeResume("), "the answers (the resume with them) are checked before the resume is kept");
  assert.ok(i("const keep = { thread: TH.serialize(tb), resume: state.resume, tree: store.get(OPEN_KEY)") < i("takeResume("));
  assert.ok(i("chatBuild(t1") < i("chat().replace(t1);"), "the answers are kept only once the build gave a tree");
  assert.match(up, /if \(!h\) \{ back\(\); return; \}/, "a build that throws: back");
  assert.match(up, /h\.seen = \[\.\.\.new Set\(\[\.\.\.\(\(old && old\.seen\) \|\| \[\]\), \.\.\.\(\(old && old\.cards\) \|\| \[\]\)\.map\(c => c\.title\)\]\)\]/, "the titles seen go on");
  assert.match(up, /const p = writeOpen\(h, \{ feedback: "", avoid: h\.seen \}\);/);
  assert.match(up, /if \(openTree\(\) === h\) back\(\{ why: h\.why, scope: h\.whyScope \|\| null, code: h\.whyCode \|\| null \}\);/, "a failed or refused write: back");
  const back = up.slice(up.indexOf("const back = (why) => {"), up.indexOf("// a new resume is the resume on file"));
  for (const k of ["openHeld = old;", "store.set(OPEN_KEY, keep.tree);", "state.resume = keep.resume;", "chat().adopt(keep.thread);", "answersFail = why || { why: \"failed\" };"]) assert.ok(back.includes(k), k);
  // the line over the cards: the failure's own words (a refusal its own), the way back to the sidebar, no Try again
  const fl = src("const ansFailHtml = () =>", "const whyHtml = () =>");
  assert.match(fl, /f\.why === "refused" \? refusedLine\(f\.code\)/); assert.match(fl, /data-answers=""/); assert.doesNotMatch(fl, /retry/);
});

test("review 6: the résumé row says new only for another résumé's text", () => {
  assert.match(app, /\(!was\.resume \|\| d\.resume\.text !== was\.resume\.text\) && d\.resume\.name \? fill\(AN\.resumeNew/);
});

test("review 7: the focus is ranked below the rules that outrank it, and no focus is the bytes of before", () => {
  const b = Q.focusBlock("VP of Product strategy projects");
  assert.match(b, /Follow it wherever every rule in this request allows/);
  assert.match(b, /These outrank it wherever they conflict: <target> \(its level and its rule on facts about a company\), <plain_tools>, every rule on facts about the world, and the person's sentence in <adjust> for the project it changes\./);
  assert.doesNotMatch(b, /Follow it first/);
  const input = { map: MAP, resume: "r", answers: {}, kit: KIT };
  assert.equal(JSON.stringify(Q.request({ ...input, focus: "" })), JSON.stringify(Q.request(input)));
});

test("review 8: a link's job goes into the write the press starts; nothing opens later over a write", () => {
  const os = src("async function openScreen()", "// ---------- the intake as one thread");
  assert.match(os, /const jobs = !sub && \/\^\[pmt\]\\d\{1,9\}\$\/\.test\(R0\.query\.job \|\| ""\) \? \[R0\.query\.job\] : \[\];/);
  assert.match(os, /answersPending = !busy && \(sub === "find" \|\| R0\.query\.role !== cur\.id \|\| jobs\.length\) \?/);
  assert.match(app, /const carried = \[\.\.\.\(\(old && old\.jobs\) \|\| \[\]\)\.filter\(j => j\.picked\)\.map\(j => j\.id\), \.\.\.jobsIn\]\.slice\(0, 3\);/);
  assert.match(app, /if \(!changed\.length && !jobsIn\.length\) \{/, "a job alone is a change the press writes");
  assert.equal((app.match(/if \(answersPending && \(writing\(\) \|\| openAdjusting\)\) answersPending = null;/g) || []).length, 2);
});

test("review 10b: the focus tag has its own × with a name in words, which writes nothing", () => {
  assert.match(app, /<button type="button" class="fd-focus-x" data-focus-off aria-label="\$\{esc\(H\.focusRemove\)\}">×<\/button>/);
  const h = src("const b = e.target && e.target.closest ? e.target.closest(\"[data-focus-off]\")", "async function answersSide(");
  assert.match(h, /delete h\.focus; openKeep\(h\);/); assert.doesNotMatch(h, /writeOpen|fetch/);
  assert.equal(require(path.join(web, "copy.js")).map.front.home.focusRemove, "Remove focus");
});

// ---------- the owner's addition A: the target company named in every project (OPEN_COMPANY_NAMED_ENABLED) ----------
test("the company named: on, <target> ends on the rule (one company or several), which says naming states nothing; off, the bytes of before", () => {
  assert.ok(flagOn("OPEN_COMPANY_NAMED_ENABLED"));
  assert.equal(OpenApi.FLAG_NAMES.companyNamed, "OPEN_COMPANY_NAMED_ENABLED");
  assert.deepEqual(OpenApi.writerSwitches({ companyNamed: true }), { company_named: true });
  assert.deepEqual(OpenApi.writerSwitches({}), {});
  const base = { map: MAP, resume: "r", answers: {}, kit: KIT, company_facts_only: true };
  for (const target of [{ company: "Airbnb", n: 0 }, { company: "Adobe", n: 2, companies: [{ company: "Adobe", n: 2 }, { company: "Spotify", n: 0 }] }]) {
    const off = Q.personBlock({ ...base, target }), on = Q.personBlock({ ...base, target, company_named: true });
    assert.notEqual(on, off);
    const many = !!target.companies;
    const rule = `# Name ${many ? "one of these companies" : "the company"} in every project's "title" or its "ship" line. Naming a company, or setting a project at it, states nothing about it: it never breaks the rule on facts about a company above.`;
    assert.equal(on, off.replace("\n</target>", `\n${rule}\n</target>`), "one line more, last in <target>");
    assert.match(off, /state no recent event/, "the facts rule stands beside it (reworded by fix/company-facts-use)");
  }
  assert.equal(Q.personBlock({ ...base, company_named: true }), Q.personBlock(base), "no company: no rule");
});

test("off: the entry is one chip, as before", () => {
  const s = T.add(atCompanies({}), "companies", "Microsoft, Spotify and Book of the Month");
  assert.deepEqual(s.answers.companies, ["Microsoft, Spotify and Book of the Month"]); assert.ok(!s.note);
});

// a function's source in app.js, from its first line to the next marker
const src = (start, end) => { const i = app.indexOf(start), j = app.indexOf(end, i + 1); assert.ok(i >= 0 && j > i, start); return app.slice(i, j); };

// ---------- item 4 in the browser: the focus kept, shown and sent (OPEN_FOCUS_ENABLED) ----------
test("the focus: sent last in every write's body and only with words; the press's reason becomes it; the reason box starts empty after a set", () => {
  assert.match(app, /const focusOn = \(\) => frontDoorOn\(\) && cfgOn\("OPEN_FOCUS_ENABLED"\);/);
  const ob = src("function openBody(", "async function openError(");
  assert.match(ob, /if \(focusOn\(\) && typeof held\.focus === "string" && held\.focus\.trim\(\)\) body\.focus = held\.focus\.trim\(\)\.slice\(0, Quests\.LIMITS\.feedback\);\n\s*return body;/, "the last key, so no focus is the same bytes");
  assert.match(src("function adjustOpen(", "let setShown"), /\{ \.\.\.openBody\(held, null\), mode: "adjust"/, "an adjust carries it too");
  const rw = src("const rewrite = ask => {", "const first = () =>");
  assert.match(rw, /const press = focusOn\(\) && ask\.log && String\(ask\.feedback \|\| ""\)\.trim\(\);/, "only the \"Write three new ones\" press sets it");
  assert.match(rw, /held\.focus = String\(ask\.feedback\)\.replace\(\/\\s\+\/g, " "\)\.trim\(\)\.slice\(0, Quests\.LIMITS\.feedback\); openKeep\(held\);/);
  assert.match(rw, /feedback: focusOn\(\) && \(press \|\| held\.focus\) \? "" : ask\.feedback/, "the reason rides in focus, not twice; off as before");
  assert.match(app, /if \(r === "ok" && focusOn\(\)\) ui\.feedback = "";/, "no old reason left in the box to type onto");
});

test("focusShort and the tag: the focus whole up to 60 characters, else cut at a word with …; a broken one is dropped from the tree", () => {
  assert.equal(OpenFlow.focusShort("  consumer   onboarding "), "consumer onboarding");
  const long = "AI deployment projects inside a regulated enterprise like a bank or hospital, covering compliance";
  const s = OpenFlow.focusShort(long);
  assert.ok(s.endsWith("…") && s.length <= 60 && long.startsWith(s.slice(0, -1)));
  assert.match(app, /fill\(H\.focusTag, \{ focus: Routes\.OpenFlow\.focusShort\(held\.focus\) \}\)/);
  assert.equal(require(path.join(web, "copy.js")).map.front.home.focusTag, "Focus: {focus}", "the word says what it is: never by its edge alone");
  const tree = { map: { role: { id: "pmm" }, tree: { nodes: [] } }, roles: ["pmm"], email: "", posting: "", jobs: [] };
  assert.equal(OpenFlow.migrateTree({ ...tree, focus: "consumer onboarding" }).tree.focus, "consumer onboarding");
  for (const bad of [42, "", "x".repeat(601)]) { const m = OpenFlow.migrateTree({ ...tree, focus: bad }); assert.ok(!("focus" in m.tree)); assert.deepEqual(m.reset, ["focus"]); }
});

// ---------- item 6: the sketch (PROJECT_SKETCH_ENABLED) ----------
const Sketch = require(path.join(web, "sketch.js"));
test("PROJECT_SKETCH_ENABLED is on; one drawing per kind of project, every kind the writer has", () => {
  assert.ok(flagOn("PROJECT_SKETCH_ENABLED"));
  assert.deepEqual([...Sketch.KINDS].sort(), [...Q.ARTIFACTS].sort());
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8");
  assert.ok(html.indexOf('src="ui.js"') < html.indexOf('src="sketch.js"') && html.indexOf('src="sketch.js"') < html.indexOf('src="app.js"'), "after ui.js, before app.js");
  assert.equal(Sketch.card("nothing"), ""); assert.equal(Sketch.side(null), "");
});

test("the card's sketch is decoration: hidden from a screen reader, no words; the panel's is one image named with every section", () => {
  const Copy = require(path.join(web, "copy.js"));
  for (const k of Sketch.KINDS) {
    const c = Sketch.card(k);
    assert.match(c, /^<div class="sk sk-card sk-[a-z_]+" aria-hidden="true">/, k);
    assert.doesNotMatch(c.replace(/<[^>]+>/g, ""), /\S/, `${k}: no text in the small drawing`);
    const sections = Copy.map.open.projects.sketch.sections[k];
    assert.ok(Array.isArray(sections) && sections.length >= 3, k);
    const s = Sketch.side(k);
    const label = s.match(/role="img" aria-label="([^"]+)"/)[1];
    for (const t of sections) { assert.ok(label.includes(t.replace(/'/g, "'")), `${k} label names ${t}`); assert.ok(s.includes(`>${t.replace(/'/g, "'")}<`) || s.includes(`· ${t}<`), `${k} draws ${t}`); }
    assert.match(s, /<figcaption class="small muted">A sketch of what this kind of project usually holds\. Yours will look different\.<\/figcaption>/);
  }
  assert.equal(Sketch.labelOf("deck_prototype"), "A sketch of a deck or prototype, with Title, The problem, What I found, The recommendation, How to measure it");
  assert.match(Sketch.side("deck_prototype"), /1 · Title/, "a deck's slides are numbered, as the mock draws them");
});

test("the sketch on the card and in the panel only with the flag; off, the card and the panel as before", () => {
  assert.match(app, /const sketchOn = \(\) => frontDoorOn\(\) && cfgOn\("PROJECT_SKETCH_ENABLED"\) && !!window\.Sketch;/);
  const lc = src("const kindWords = c =>", "const card = (c, i, n) =>");
  assert.match(lc, /\$\{sketchOn\(\) \? Sketch\.card\(c\.artifact\) : ""\}/);
  assert.match(lc, /: uatLevels\(\)\[c\.project_level\] \? `<p class="pj-level lv-\$\{esc\(c\.project_level\)\}">\$\{esc\(uatLevels\(\)\[c\.project_level\]\)\}<\/p>` : ""\}<h2>/, "no kind words: the level line of before");
  const ex = src("function explore(id, opener, said, o = {}) {", "let quiet = false;");
  assert.match(ex, /const sk = sketchOn\(\) \? Sketch\.side\(c\.artifact\) : "";/);
  assert.match(ex, /\$\{sk \? `<h3>\$\{esc\(P\.sketch\.heading\)\}<\/h3>\$\{sk\}` : ""\}<h3>\$\{esc\(P\.make\)\}<\/h3>/);
});

// ---------- item 3: "Make adjustments" on every card (CARD_ADJUST_ENABLED) ----------
test("CARD_ADJUST_ENABLED is on; the button beside Explore on the latest set's cards, opening the same panel with the box first and the cursor in it", () => {
  assert.ok(flagOn("CARD_ADJUST_ENABLED"));
  assert.match(app, /const cardAdjustOn = \(\) => frontDoorOn\(\) && cfgOn\("CARD_ADJUST_ENABLED"\);/);
  const lc = src("const kindWords = c =>", "const card = (c, i, n) =>");
  assert.match(lc, /const adjBtn = c => cardAdjustOn\(\) && side && adjustOn\(\) && !shownSet\(\) \? `<button type="button" class="btn" data-adjust="\$\{esc\(c\.id\)\}" aria-controls="pj-side" aria-expanded="false"/);
  assert.match(app, /main\.querySelectorAll\("\[data-adjust\]"\)\.forEach\(b => b\.onclick = \(\) => explore\(b\.dataset\.adjust, b, "", \{ adjust: true \}\)\);/);
  const ex = src("function explore(id, opener, said, o = {}) {", "let quiet = false;");
  assert.match(ex, /const adjTop = !!o\.adjust && cardAdjustOn\(\);/);
  assert.match(ex, /\$\{adjTop \? " data-autofocus" : ""\}/, "the cursor in the box (Sidebar.open focuses [data-autofocus])");
  assert.match(ex, /if \(adjTop\) body = adj \+ body;/, "the box first, as the mock draws it");
  assert.match(ex, /\$\{esc\(cardAdjustOn\(\) \? P\.adjustAsk : A\.label\)\}/);
  assert.equal(require(path.join(web, "copy.js")).map.open.projects.adjustAsk, "What should change in this project?");
  assert.match(ex, /markOpen\(id, false, by\)/, "closed, the focus back on the button that opened it");
});

// ---------- item 2: every answer in the sidebar (ANSWERS_SIDEBAR_ENABLED) ----------
test("ANSWERS_SIDEBAR_ENABLED is on; with the chat, the shared sidebar and the front door", () => {
  assert.ok(flagOn("ANSWERS_SIDEBAR_ENABLED"));
  assert.match(app, /const answersOn = \(\) => frontDoorOn\(\) && chatIntakeOn\(\) && cfgOn\("ANSWERS_SIDEBAR_ENABLED"\) && !!window\.Sidebar && cfgOn\("RIGHT_SIDEBAR_ENABLED"\);/);
});

test("answersDiff: what a person would call a change; the same role picked again, the same companies in another order or case, spaces in notes are none", () => {
  const a = { role: { id: "product.pm" }, companies: ["Microsoft", "Spotify"], resume: { kind: "file", name: "a.pdf", text: "one two" }, extras: { notes: "hi there", items: [] }, code: "ai_tools", tools: { picked: ["canva"], own: [], try_new: null }, share: "linkedin", focus: "" };
  const c = x => JSON.parse(JSON.stringify(x));
  assert.deepEqual(OpenFlow.answersDiff(a, c(a)), []);
  assert.deepEqual(OpenFlow.answersDiff(a, { ...c(a), role: { id: "product.pm" } }), [], "re-entering the same role");
  assert.deepEqual(OpenFlow.answersDiff(a, { ...c(a), companies: ["spotify", "Microsoft."] }), []);
  assert.deepEqual(OpenFlow.answersDiff(a, { ...c(a), extras: { notes: " hi   there ", items: [] } }), []);
  assert.deepEqual(OpenFlow.answersDiff(a, { ...c(a), role: { id: "pmm" } }), ["role"]);
  assert.deepEqual(OpenFlow.answersDiff(a, { ...c(a), tools: { picked: ["canva"], own: [], try_new: false } }), ["tools"]);
  assert.deepEqual(OpenFlow.answersDiff(a, { ...c(a), focus: "consumer onboarding" }), ["focus"]);
  const share = OpenFlow.answersDiff(a, { ...c(a), share: "pdf" });
  assert.deepEqual(share, ["share"]); assert.deepEqual(OpenFlow.answersWrite(share), [], "where to share needs no write");
  assert.deepEqual(OpenFlow.answersWrite(["share", "code"]), ["code"]);
});

test("IntakeThread.amend: a ready thread with answers replaced stays ready; an answer that does not hold gives it back unchanged", () => {
  let s = T.create({ roles: ROLES });
  s = T.answer(s, "role", "product.pm"); s = T.add(s, "companies", "Microsoft"); s = T.answer(s, "companies");
  s = T.answer(s, "resume", { kind: "paste", text: "I led onboarding experiments at a consumer app and wrote the launch plans. ".repeat(3) });
  s = T.answer(s, "extras"); s = T.answer(s, "code", "ai_tools"); s = T.answer(s, "tools", { picked: ["canva"], own: [], try_new: null }); s = T.answer(s, "share", "linkedin"); s = T.answer(s, "email", "a@b.edu");
  s = T.ready(T.writing(s, { stage: "write" }), { cards: [{ title: "A", level: "beginner" }], seconds: 9 });
  const t = T.amend(s, { role: { id: "pmm" }, companies: [], tools: { picked: [], own: ["Excel"], try_new: false } });
  assert.equal(t.phase, "ready"); assert.equal(t.answers.role.id, "pmm"); assert.deepEqual(t.answers.companies, []); assert.equal(t.status.companies, "skipped");
  assert.deepEqual(t.answers.tools, { picked: [], own: ["Excel"], try_new: false }); assert.equal(t.answers.email, "a@b.edu", "what was not changed stays");
  assert.deepEqual(t.ready.cards, [{ title: "A", level: "beginner" }]);
  assert.equal(T.view(t).go, false, "no write starts from an amended thread");
  assert.equal(T.amend(s, { role: { id: "no.such" } }), s, "an unknown role: unchanged");
  assert.equal(T.amend(s, { resume: { kind: "paste", text: "short" } }), s, "a resume too short: unchanged");
  assert.equal(T.amend(T.amend(s, { share: "pdf" }), null, { cards: [{ title: "B", level: "intermediate" }] }).ready.cards[0].title, "B", "the new set's titles");
  assert.equal(T.amend(s, { share: "pdf" }).answers.share, "pdf");
});

test("no write unless \"Update my projects\" is pressed and an answer that needs one changed: the code path", () => {
  const side = src("async function answersSide(", "// ---------- the open form");
  // nothing is written while editing: the only write paths are update() (one chatBuild, then the projects page's one write)
  assert.equal((side.match(/chatBuild\(/g) || []).length, 1);
  assert.doesNotMatch(side, /adjustOpen\(|fetch\(/, "the sidebar never posts by itself");
  assert.equal((side.match(/writeOpen\(/g) || []).length, 1, "one write, in update()");
  assert.ok(side.indexOf("writeOpen(") > side.indexOf("async function update() {"), "and only there");
  const up = side.slice(side.indexOf("async function update() {"));
  assert.match(up, /if \(ui\.busy \|\| openWriting\) return;\n\s*const changed = OF\.answersWrite\(OF\.answersDiff\(was, d\)\);\n\s*if \(!changed\.length && !jobsIn\.length\) \{[^\n]*AN\.nothing[^\n]*return; \}/, "nothing changed: a line, no write");
  assert.match(side, /el\.querySelector\("#ans-update"\)|b\.id === "ans-update"\) \{ update\(\); return; \}/, "update() runs on the button alone");
  assert.match(side, /UI\.btn\(AN\.close, \{ id: "ans-close", attrs: \{ "data-sidebar-close": true \} \}\)/, "Close without changing anything closes as × and Escape do");
  assert.match(side, /async function shareNow\(v\)[\s\S]*TH\.amend\(chat\(\)\.state\(\), \{ share: v \}\)[\s\S]*was\.share = v;/, "where to share applies at once, and is then no change");
  // today's ways into the chat, with projects ready, open the sidebar instead
  assert.match(src("async function openScreen()", "// ---------- the intake as one thread"), /if \(projectsHeld && \(sub === "find" \|\| \(!sub && R0\.query\.role\)\)\) \{/);
  assert.match(app, /const projectsHeld = answersOn\(\) && !!held && \(held\.cards \|\| \[\]\)\.length > 0 && !!answersSeed\(\);/, "during a write too: home, nothing written");
  for (const id of ["fd-side-goal-change", "${id}-change"]) assert.ok(app.includes(`id="${id}"\${answersOn() ? \` data-answers=""\` : ""}>`), id);
  assert.match(app, /<a href="#\/map\/find\/roles"\$\{answersOn\(\) \? ` data-answers=""` : ""\}>\$\{esc\(P\.change\)\}<\/a>/);
});

test("the sidebar's words: the Room-answers mock's, no line about what is kept or sent, no time", () => {
  const AN = require(path.join(web, "copy.js")).map.front.answers;
  assert.equal(AN.title, "Your answers"); assert.equal(AN.update, "Update my projects");
  assert.equal(AN.updateLead, "I write three new ones. Today's three move to Previously generated.");
  assert.equal(AN.close, "Close", "true once where to share was applied (review 10a)");
  for (const t of Object.values(AN).flatMap(v => typeof v === "string" ? [v] : Object.values(v))) assert.doesNotMatch(t, /\b(stored|saved in|browser|minutes?|hours?|seconds?)\b/i, t);
});
