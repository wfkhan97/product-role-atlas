// web/intake_thread.js (UAT 2026-12-06): the open flow's intake as one scripted chat thread. A pure reducer: the steps in
// order, the optional ones skipped, the companies' cap, the role by chip, typed, typed in the person's own words and
// "Not sure yet" both ways, a change to each earlier answer (nothing else re-asked), a round trip through storage at
// every step (the draft in the box and the write included), an old or garbled blob as a fresh thread, and the body the
// writer gets equal to today's for an intake that uses none of the new steps.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web, readJson } from "./_load.mjs";

const T = require(path.join(web, "intake_thread.js"));
const RoleSearch = require(path.join(web, "rolesearch.js"));
const Quests = require(path.join(web, "quests.js"));
const { OpenFlow } = require(path.join(web, "app.js"));
const kit = readJson("build_kit.json");

const ROLES = [
  { id: "product.pm", label: "Product Manager", field: "product", fieldLabel: "Product", nOpen: 3000 },
  { id: "pmm", label: "Product Marketing Manager", field: "marketing", fieldLabel: "Marketing", nOpen: 622 },
  { id: "tech.software_engineer", label: "Software Engineer", field: "software", fieldLabel: "Software", nOpen: 5000 },
  { id: "data_scientist", label: "Data Scientist", field: "data_ai", fieldLabel: "Data and AI", nOpen: 1200 },
  { id: "management_consultant", label: "Management Consultant", field: "consulting_strategy", fieldLabel: "Consulting and strategy", nOpen: 2000 },
  { id: "strategy_manager", label: "Strategy", field: "consulting_strategy", fieldLabel: "Consulting and strategy", nOpen: 900 },
  { id: "data_analyst", label: "Data or Business Analyst", field: "analytics", fieldLabel: "Analytics", nOpen: 2500 },
  { id: "program_manager", label: "Program Manager", field: "operations", fieldLabel: "Operations and general management", nOpen: 2000 },
  { id: "general_manager", label: "General Manager", field: "operations", fieldLabel: "Operations and general management", nOpen: 1500 },
];
const deps = (more = {}) => ({ roles: ROLES, search: q => RoleSearch.hits(ROLES, q), ...more });
const RESUME = "Two years as an analyst at a bank. I built its risk dashboard in Excel and SQL, and led a team of four through a migration.";
const FILE_TEXT = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
const EMAIL = "you@cornell.edu";

// the whole intake, each step answered; `skip` names optional steps left unanswered
function walk(s, o = {}) {
  const sk = new Set(o.skip || []);
  s = T.answer(s, "role", o.role || "pmm");
  if (sk.has("companies")) s = T.answer(s, "companies"); else { for (const c of o.companies || ["Harvey", "Book of the Month"]) s = T.add(s, "companies", c); s = T.answer(s, "companies"); }
  s = T.answer(s, "resume", { kind: "file", name: "wk332_resume.pdf", text: FILE_TEXT });
  if (sk.has("extras")) s = T.skip(s, "extras");
  else { s = T.add(s, "extras", { kind: "file", name: "MBA elevator pitch.pdf", text: "My pitch." }); s = T.draft(s, "A summary from my assistant."); s = T.send(s); }
  s = T.answer(s, "code", o.code || "ai_tools");
  if (sk.has("tools")) s = T.answer(s, "tools");
  else { s = T.set(s, "tools", { toggle: "claude" }); s = T.set(s, "tools", { toggle: "powerpoint" }); s = T.set(s, "tools", { toggle: "sheets" }); s = T.set(s, "tools", { try_new: true }); s = T.answer(s, "tools"); }
  s = sk.has("share") ? T.skip(s, "share") : T.answer(s, "share", "linkedin");
  if (!o.noEmail) s = T.send(s, EMAIL);
  return s;
}
const meTexts = s => T.view(s).items.filter(i => i.kind === "me").map(i => i.text);
const roundTrip = (s, d) => T.restore(JSON.parse(JSON.stringify(T.serialize(s))), d);

test("the happy path: every step in the mocks' order, then the write, then ready", () => {
  let s = T.create(deps());
  const order = [];
  const at = () => order.push(T.view(s).current);
  at(); s = T.answer(s, "role", "pmm");
  at(); s = T.add(s, "companies", "Harvey"); s = T.answer(s, "companies");
  at(); s = T.answer(s, "resume", { kind: "file", name: "wk332_resume.pdf", text: FILE_TEXT });
  at(); s = T.send(s, "notes");
  at(); s = T.answer(s, "code", "ai_tools");
  at(); s = T.set(s, "tools", { toggle: "claude" }); s = T.answer(s, "tools");
  at(); s = T.answer(s, "share", "linkedin");
  at(); assert.equal(T.view(s).composer.button.label, "Write my projects");
  s = T.send(s, EMAIL);
  at();
  assert.deepEqual(order, ["role", "companies", "resume", "extras", "code", "tools", "share", "email", "writing"]);
  const v = T.view(s);
  assert.equal(v.go, true, "the caller starts the write");
  assert.equal(v.composer, null, "no box while writing");
  assert.deepEqual(v.items.filter(i => i.kind === "bot").map(i => i.step), ["greeting", "role", "companies", "resume", "extras", "code", "tools", "share", "email", "writing"]);
  assert.deepEqual(meTexts(s), ["Product Marketing Manager", "Harvey", "wk332_resume.pdf", "my notes", "I make things with AI tools", "Claude", "LinkedIn", EMAIL]);
  assert.ok(v.items.filter(i => i.kind === "me").every(i => i.changeable === false), "read-only once the write starts");

  s = T.writing(s, { stage: "write", facts: { open: 622, employers: 428, top: ["Written and verbal communication", "Positioning and messaging"] } });
  let w = T.view(s);
  assert.equal(w.go, false);
  const steps = w.items.find(i => i.step === "writing" && i.kind === "bot").controls[0];
  assert.equal(steps.open, true);
  assert.deepEqual(steps.rows.map(r => [r.text, r.statusText]), [
    ["Read your resume against 622 open Product Marketing Manager postings", "Done"],
    ["Looked at Harvey's open postings at your level", "Done"],
    ["Writing three projects that build the skills you still need", "Now"],
    ["Check each project against my rules", "Next"]]);
  const card = w.items.find(i => i.module === "wait");
  assert.equal(card.title, "While you wait");
  assert.match(JSON.stringify(card), /Written and verbal communication\. Positioning and messaging\./);
  assert.match(JSON.stringify(card), /alumni and people in this role at Harvey\./);

  s = T.ready(s, { cards: [{ title: "Sales battle card", level: "beginner" }, { title: "Landscape", level: "beginner" }, { title: "Launch page", level: "intermediate" }], seconds: 108 });
  w = T.view(s);
  assert.equal(w.current, "ready");
  assert.equal(w.items.find(i => i.module === "wait"), undefined, "the card goes away when the projects are ready");
  const done = w.items.filter(i => i.step === "ready");
  assert.equal(done[0].controls[0].summary, "Wrote three projects in 1 minute 48 seconds");
  assert.equal(done[0].controls[0].open, false);
  assert.ok(done[0].controls[0].rows.every(r => r.status === "done"));
  assert.equal(done[1].lines[0].text, "Your projects are ready.");
  assert.equal(done[1].controls[0].head, "Three projects · Product Marketing Manager · Harvey");
  assert.deepEqual(done[1].controls[0].list.map(x => x.tag), ["Quick win", "Quick win", "Stretch"]);
});

test("each optional step skipped: by skip() or by Next with nothing; the thread says none, the payload carries nothing new", () => {
  for (const step of T.OPTIONAL) {
    const s = walk(T.create(deps()), { skip: [step] });
    assert.equal(s.status[step], "skipped", step);
    assert.equal(T.view(s).current, "writing", step);
    assert.equal(T.view(s).items.find(i => i.kind === "me" && i.step === step).text, "None for now.", step);
  }
  const all = walk(T.create(deps()), { skip: T.OPTIONAL });
  const p = T.payload(all);
  for (const k of ["companies", "tools", "share", "role_label", "extras"]) assert.equal(k in p, false, k);
  assert.equal(T.skip(T.create(deps()), "role").error.key, "thread.notNow", "the role is not optional");
  let s = T.answer(T.create(deps()), "role", "pmm");
  assert.equal(T.skip(s, "extras").error.key, "thread.notNow", "only the current step");
});

test("companies: zero, one and three; a fourth refused; a duplicate and an over-long name refused", () => {
  let s = T.answer(T.create(deps()), "role", "pmm");
  assert.equal(T.answer(s, "companies").status.companies, "skipped", "zero: Next with none");
  let one = T.send(T.draft(s, "Harvey"), undefined);
  assert.deepEqual(one.answers.companies, ["Harvey"]);
  const bot = v => v.items.find(i => i.kind === "bot" && i.step === "companies");
  assert.equal(bot(T.view(one)).controls[1].text, "You can add 2 more.");
  assert.equal(T.view(one).composer.value, "", "the box empties after Enter");
  one = T.answer(one, "companies");
  assert.deepEqual(one.answers.companies, ["Harvey"]);
  let three = s;
  for (const c of ["Harvey", "Book of the Month", "Stripe"]) three = T.add(three, "companies", c);
  assert.equal(bot(T.view(T.remove(three, "companies", "Stripe"))).controls[1].text, "You can add one more.");
  assert.equal(bot(T.view(three)).controls[1].text, "You added 3, the most I take. Remove one to add another.");
  assert.equal(T.view(three).composer.accepts, false);
  const fourth = T.add(three, "companies", "Ramp");
  assert.equal(fourth.error.key, "companies.full");
  assert.equal(T.view(fourth).error.text, "You added 3, the most I take. Remove one to add another.");
  assert.deepEqual(fourth.answers.companies, ["Harvey", "Book of the Month", "Stripe"]);
  assert.equal(T.answer(s, "companies", ["a", "b", "c", "d"]).error.key, "companies.full");
  assert.equal(T.add(three, "companies", "harvey").error.key, "companies.dupe");
  assert.equal(T.add(s, "companies", "x".repeat(121)).error.key, "companies.long");
  three = T.answer(three, "companies");
  assert.equal(meTexts(three)[1], "Harvey, Book of the Month, Stripe");
  const w = walk(T.create(deps()), { companies: ["Harvey", "Book of the Month", "Stripe"] });
  assert.deepEqual(T.payload(w).companies, ["Harvey", "Book of the Month", "Stripe"]);
  assert.equal(T.flow(w).company, "Harvey", "today's find() reads the first");
});

test("the role by a chip, typed exactly, and typed words the database lacks kept as the person's own", () => {
  const v0 = T.view(T.create(deps()));
  const chips = v0.items.find(i => i.step === "role").controls[1].options;
  assert.deepEqual(chips.map(c => c.label), ["Product Manager", "Software Engineer", "Data Scientist", "Management Consultant", "Product Marketing Manager", "Strategy", "Data or Business Analyst"]);
  let s = T.act(T.create(deps()), chips[4].act);
  assert.deepEqual(s.answers.role, { id: "pmm" });
  s = T.send(T.create(deps()), "product marketing manager");
  assert.deepEqual(s.answers.role, { id: "pmm" }, "typed exactly: taken");
  assert.equal(T.answer(T.create(deps()), "role", "unicorn").error.key, "role.unknown");

  // typed words the role search finds near, not exactly: the closest roles and a chip that keeps the words
  s = T.send(T.create(deps()), "Strategy lead at a startup");
  assert.equal(T.view(s).current, "role");
  let last = T.view(s).items.at(-1);
  assert.equal(last.lines[0].text, "I don't have a role called \"Strategy lead\". These are the closest roles I found. Pick one, or keep your own words and I write for that role from what I know.");
  const opts = last.controls[0].options;
  assert.equal(opts[0].value, "strategy_manager");
  const keep = opts.at(-1);
  assert.equal(keep.label, "Keep \"Strategy lead\"");
  s = T.act(s, keep.act);
  assert.deepEqual(s.answers.role, { id: "strategy_manager", label: "Strategy lead" });
  assert.equal(T.view(s).items.filter(i => i.kind === "me" && i.step === "role").at(-1).text, "Strategy lead");
  const p = T.payload(walk(T.create(deps()), { role: { id: "strategy_manager", label: "Strategy lead" } }));
  assert.deepEqual(p.roles, ["strategy_manager"]);
  assert.equal(p.role_label, "Strategy lead");

  // nothing near: the fields, all of them, and a field's roles
  s = T.send(T.create(deps()), "Chief of staff at a startup");
  last = T.view(s).items.at(-1);
  assert.match(last.lines[0].text, /^I don't have a role called "Chief of staff", and nothing close/);
  s = T.closest(s, "Chief of staff at a startup", ["strategy_manager", "program_manager", "general_manager", "nope"]);
  last = T.view(s).items.at(-1);
  assert.deepEqual(last.controls[0].options.map(o => o.label), ["Strategy", "Program Manager", "General Manager", "Keep \"Chief of staff\""], "the caller's closest (posting titles) replaces the search");
  assert.equal(T.closest(s, "other words", ["pmm"]), s, "an answer for older words is dropped");
  const fields = last.controls.find(c => c.type === "cards").options;
  assert.deepEqual(fields.map(f => f.value), ["consulting_strategy", "operations"]);
  assert.equal(fields[1].meta, "3,500 open");
  const all = last.controls.find(c => c.type === "link");
  assert.equal(all.label, "See all 7 fields");
  s = T.act(s, all.act);
  assert.equal(T.view(s).items.at(-1).controls.find(c => c.type === "cards").options.length, 7);
  s = T.set(s, "role", { field: "operations" });
  const mod = T.view(s).items.at(-1);
  assert.equal(mod.module, "field");
  assert.deepEqual(mod.controls[0].options.map(o => o.label), ["Program Manager", "General Manager"]);
  s = T.act(s, mod.controls[0].options[1].act);
  assert.deepEqual(s.answers.role, { id: "general_manager" });
  assert.equal(T.view(s).current, "companies");
});

test("Not sure yet, both ways: explore by typed words, or roles from the resume asked inside the role step", () => {
  // explore
  let s = T.act(T.create(deps()), T.view(T.create(deps())).items.find(i => i.step === "role").controls[2].act);
  assert.equal(s.explore.notSure, true);
  let v = T.view(s);
  assert.deepEqual(v.items.slice(-2).map(i => i.text || i.lines[0].text), ["Not sure yet", "That's fine. There are two ways to start."]);
  assert.deepEqual(v.items.at(-1).controls[0].options.map(o => o.title), ["Recommend roles from my resume", "Let me explore"]);
  assert.equal(v.composer.placeholder, "Type a role, a field or a job title");
  s = T.set(s, "role", { way: "explore" });
  s = T.send(s, "data");
  assert.deepEqual(T.view(s).items.at(-1).controls[0].options.slice(0, 2).map(o => o.value), ["data_scientist", "data_analyst"]);
  s = T.answer(s, "role", "data_analyst");
  assert.equal(T.view(s).current, "companies");

  // from the resume
  s = T.set(T.answer(T.create(deps()), "role", { notSure: true }), "role", { way: "resume" });
  v = T.view(s);
  assert.equal(v.current, "resume", "the resume is asked inside the role step");
  assert.equal(v.composer.placeholder, "Paste your resume text");
  s = T.send(s, RESUME);
  v = T.view(s);
  assert.equal(v.current, "role");
  assert.equal(v.items.at(-1).module, "waiting", "the caller's read of the resume is on its way");
  s = T.suggest(s, ["management_consultant", "strategy_manager", "ghost"]);
  v = T.view(s);
  const recs = v.items.at(-1);
  assert.equal(recs.active, true);
  assert.deepEqual(recs.controls[0].options.map(o => o.label), ["Management Consultant", "Strategy"]);
  s = T.act(s, recs.controls[0].options[0].act);
  assert.equal(T.view(s).current, "companies");
  s = T.answer(s, "companies");
  assert.equal(T.view(s).current, "extras", "the resume is not asked again");
  assert.deepEqual(T.view(s).items.filter(i => i.kind === "bot").map(i => i.step), ["greeting", "role", "role", "resume", "role", "companies", "extras"]);
  // deps.recommend in place of suggest()
  const d = deps({ recommend: () => ["pmm"] });
  s = T.send(T.set(T.answer(T.create(d), "role", { notSure: true }), "role", { way: "resume" }), RESUME);
  assert.deepEqual(T.view(s).items.at(-1).controls[0].options.map(o => o.value), ["pmm"]);
});

test("changing an earlier answer re-asks only that step; every later answer stands and the thread goes on where it was", () => {
  const base = walk(T.create(deps()), { noEmail: true });
  assert.equal(T.view(base).current, "email");
  const redo = {
    role: s => T.answer(s, "role", "product.pm"),
    companies: s => T.answer(T.add(T.remove(s, "companies", "Harvey"), "companies", "Stripe"), "companies"),
    resume: s => T.send(s, RESUME),
    extras: s => T.answer(T.remove(s, "extras", 1), "extras", { notes: "" }),
    code: s => T.answer(s, "code", "write_code"),
    tools: s => T.answer(T.set(s, "tools", { try_new: false }), "tools"),
    share: s => T.answer(s, "share", "github"),
  };
  for (const [step, fn] of Object.entries(redo)) {
    let s = T.change(base, step);
    assert.equal(T.view(s).current, step, step);
    assert.equal(T.view(s).changing, step);
    assert.equal(T.view(s).items.some(i => i.kind === "me" && i.step === step), false, `${step}: its bubble gives way to the question`);
    s = fn(s);
    assert.equal(s.error, null, step);
    assert.equal(T.view(s).current, "email", `${step}: back to the email, nothing else re-asked`);
    for (const other of T.STEPS.filter(x => x !== step && x !== "email")) assert.deepEqual(s.answers[other], base.answers[other], `${step} kept ${other}`);
    assert.notDeepEqual(s.answers[step], base.answers[step], step);
  }
  // the email itself, after it is sent, is no longer changeable: the write has begun
  const sent = T.send(base, EMAIL);
  assert.equal(T.change(sent, "role"), sent);
  // a change in the middle returns to the first step without an answer
  let mid = T.answer(T.answer(T.answer(T.create(deps()), "role", "pmm"), "companies"), "resume", { kind: "paste", text: RESUME });
  mid = T.answer(T.change(mid, "role"), "role", "data_scientist");
  assert.equal(T.view(mid).current, "extras");
  // cancel puts the answer back; a skipped step can be changed too
  const back = T.cancel(T.change(base, "code"));
  assert.deepEqual(back, base);
  const sk = walk(T.create(deps()), { skip: ["companies"], noEmail: true });
  const ch = T.answer(T.add(T.change(sk, "companies"), "companies", "Harvey"), "companies");
  assert.equal(ch.status.companies, "done");
  assert.equal(T.view(ch).current, "email");
  // the role's own words go with a new role
  let kept = walk(T.create(deps()), { role: { id: "strategy_manager", label: "Strategy lead" }, noEmail: true });
  kept = T.answer(T.change(kept, "role"), "role", "pmm");
  assert.deepEqual(kept.answers.role, { id: "pmm" });
  assert.deepEqual(T.INVALIDATES.role, [], "the rule: a change invalidates no later step");
});

test("serialize then restore equals the state at every step, with a draft in the box, a change under way and the write", () => {
  const d = deps();
  const states = [];
  let s = T.create(d); states.push(s);
  s = T.draft(s, "chief of"); states.push(s);
  s = T.answer(s, "role", { notSure: true }); states.push(s);
  s = T.set(s, "role", { way: "explore" }); states.push(s);
  s = T.send(s, "Chief of staff at a startup"); states.push(s);
  s = T.closest(s, "Chief of staff at a startup", ["strategy_manager"]); states.push(s);
  s = T.set(s, "role", { field: "operations" }); states.push(s);
  s = T.answer(s, "role", { id: "strategy_manager", label: "Chief of staff" }); states.push(s);
  s = T.add(s, "companies", "Harvey"); states.push(s);
  s = T.draft(s, "Book of"); states.push(s);
  s = T.answer(s, "companies"); states.push(s);
  s = T.draft(s, "half a pasted resume"); states.push(s);
  s = T.send(s, RESUME); states.push(s);
  s = T.add(s, "extras", { kind: "link", url: "linkedin.com/jobs/view/4127001" }); states.push(s);
  s = T.add(s, "extras", { kind: "shot", name: "pitch.png", text: "My pitch, read from a screenshot." }); states.push(s);
  s = T.update(s, "extras", 1, { status: "failed" }); states.push(s);
  s = T.draft(s, "notes not sent yet"); states.push(s);
  s = T.send(s); states.push(s);
  s = T.change(s, "companies"); states.push(s);
  s = T.draft(s, "Str"); states.push(s);
  s = T.cancel(s); states.push(s);
  s = T.answer(s, "code", "read_code"); states.push(s);
  s = T.set(s, "tools", { toggle: "figma" }); states.push(s);
  s = T.add(s, "tools", "Tableau"); states.push(s);
  s = T.answer(s, "tools"); states.push(s);
  s = T.answer(s, "share", "pdf"); states.push(s);
  s = T.draft(s, "you@corn"); states.push(s);
  s = T.send(s, "nope"); states.push(s);   // an error is kept too
  s = T.send(s, EMAIL); states.push(s);
  s = T.writing(s, { stage: "read" }); states.push(s);
  s = T.writing(s, { stage: "company", facts: { open: 900, employers: 300, top: ["Strategy"] } }); states.push(s);
  s = T.writing(s, { fail: "timeout" }); states.push(s);
  s = T.writing(s, { stage: "read", fail: null }); states.push(s);
  s = T.ready(s, { cards: [{ title: "One", level: "beginner" }], seconds: 42 }); states.push(s);
  // a link still being read (states 13 and 14) comes back failed: after a reload no read is on its way (2026-12-06)
  const after = (x, i) => i === 13 || i === 14 ? T.update(x, "extras", 1, { status: "failed" }) : x;
  assert.equal(states[14].answers.extras.items[0].status, "reading");
  states.forEach((x, i) => {
    assert.deepEqual(roundTrip(x, d), after(x, i), `state ${i}`);
    assert.deepEqual(T.restore(JSON.stringify(T.serialize(x)), d), after(x, i), `state ${i} through a string`);
    assert.deepEqual(T.view(roundTrip(x, d)), T.view(after(x, i)), `view ${i}`);
  });
  assert.equal(T.view(states[1]).composer.value, "chief of", "the unsent text is back in the box");
  assert.equal(T.view(roundTrip(states[19], d)).composer.value, "Str");
  assert.equal(T.serialize(s).v, 1);
  assert.equal(T.serialize(s).kind, "intake_thread");
  assert.equal("deps" in T.serialize(s), false, "the functions are never stored");
});

test("restore of an old or garbled blob: a fresh thread, never a throw; a bad field is that step unanswered; unknown fields ignored", () => {
  const d = deps(), blank = T.create(d);
  for (const raw of [undefined, null, "", "{", "null", 42, [], [1], { v: 2, kind: "intake_thread" }, { v: 1 }, { v: 1, kind: "other" }, { v: "1", kind: "intake_thread" },
    { v: 1, kind: "intake_thread", answers: "zzz", status: [], drafts: 5, explore: "x", writing: 3, phase: "ready" }]) {
    assert.deepEqual(T.restore(raw, d), blank, JSON.stringify(raw));
  }
  const good = T.serialize(walk(T.create(d), { noEmail: true }));
  const bent = JSON.parse(JSON.stringify(good));
  bent.answers.code = "wizard"; bent.answers.companies = ["a", "b", "c", "d"]; bent.answers.resume.text = "too short";
  bent.extra_field = { anything: true }; bent.answers.future = 1; bent.drafts.code = "no box here";
  const r = T.restore(bent, d);
  assert.equal(r.status.code, undefined); assert.equal(r.status.companies, undefined); assert.equal(r.status.resume, undefined);
  assert.equal(r.status.extras, "done"); assert.equal(r.status.share, "done");
  assert.equal(T.view(r).current, "companies");
  assert.equal("extra_field" in r, false); assert.equal(r.drafts.code, undefined);
  // a role the site no longer has
  const gone = T.restore(good, deps({ roles: ROLES.filter(x => x.id !== "pmm") }));
  assert.equal(gone.status.role, undefined);
  assert.equal(T.view(gone).current, "role");
  // a phase that runs ahead of its answers goes back to the intake
  const ahead = JSON.parse(JSON.stringify(good)); ahead.phase = "ready"; ahead.ready = { cards: [], seconds: 1 };
  assert.equal(T.restore(ahead, d).phase, "intake");
  assert.equal(T.create(d, "{garbled").phase, "intake");
});

test("payload equals today's writer body for an intake that uses none of the new steps", () => {
  const field = "marketing";
  let s = T.create(deps());
  s = T.answer(s, "role", "pmm");
  s = T.answer(s, "companies");
  s = T.send(s, RESUME);
  s = T.skip(s, "extras");
  s = T.answer(s, "code", "no_code");
  s = T.skip(s, "tools");
  s = T.skip(s, "share");
  s = T.send(s, EMAIL);
  // today (app.js openForm, find, writeOpen): open.flow through OpenFlow.migrate, the tree's answers from OpenFlow.answers,
  // and the body { email, text, roles, posting, answers } with no jobs, extras or target
  const today = OpenFlow.migrate({ roles: ["pmm"], tech: "no_code", email: EMAIL }).flow;
  const body = { email: EMAIL, text: RESUME, roles: ["pmm"], posting: "", answers: OpenFlow.answers(today, kit, field) };
  const mine = T.payload(s, { answers: f => OpenFlow.answers(f, kit, field) });
  assert.equal(JSON.stringify(mine), JSON.stringify(body), "the same bytes, key order included");
  assert.equal(JSON.stringify(T.payload(s)), JSON.stringify(body), "the mirror without the kit agrees here");
  // flow() is today's open.flow shape: OpenFlow.clean takes it unchanged
  const f = T.flow(s);
  assert.deepEqual(OpenFlow.clean(f), f);
  assert.deepEqual(T.flow(walk(T.create(deps()))), OpenFlow.clean(T.flow(walk(T.create(deps())))));
  assert.equal(T.payload(T.answer(T.create(deps()), "role", "pmm")), null, "nothing until the intake is complete");
});

test("payload with every new step: companies, tools, share, the role's own words, extras joined as the writer joins them", () => {
  const s = walk(T.create(deps()), { role: { id: "strategy_manager", label: "Chief of staff" } });
  const p = T.payload(s, { answers: f => OpenFlow.answers(f, kit, "consulting_strategy") });
  assert.deepEqual(Object.keys(p), ["email", "text", "roles", "posting", "answers", "extras", "companies", "tools", "share", "role_label"]);
  assert.deepEqual(p.companies, ["Harvey", "Book of the Month"]);
  assert.deepEqual(p.tools, ["Claude", "PowerPoint", "Excel or Google Sheets"]);
  assert.equal(p.answers.own_tools, "Claude, PowerPoint, Excel or Google Sheets", "today's writer reads them as own_tools");
  assert.equal(p.answers.try_new, true);
  assert.deepEqual(p.answers.places, ["linkedin"]);
  assert.equal(p.share, "linkedin");
  assert.equal(p.role_label, "Chief of staff");
  assert.equal(p.text, FILE_TEXT);
  assert.equal(p.extras, Quests.clipExtras(["A summary from my assistant.", "My pitch."]).text);
  // share places as today's flow holds them
  const share = x => T.flow(T.answer(T.change(walk(T.create(deps()), { noEmail: true }), "share"), "share", x));
  assert.deepEqual(share("github").places, ["github_pages"]);
  assert.deepEqual(share("own_site").portfolio, { has: true, host: null, note: "" });
  assert.equal(share("pdf").own_places, "A PDF I can send");
  assert.equal(share("not_sure").places, null, "the kit's own defaults");
});

test("validation: the resume's floors, the email, the box's caps, the extras' items and a link that cannot be read", () => {
  let s = T.answer(T.answer(T.create(deps()), "role", "pmm"), "companies");
  let e = T.send(s, "too short");
  assert.equal(T.view(e).error.text, "Write 71 more characters.");
  assert.equal(T.view(T.send(s, "x".repeat(79))).error.text, "Write 1 more character.");
  assert.equal(T.view(T.send(s, "")).error.text, "Add your resume to go on.");
  e = T.answer(s, "resume", { kind: "file", name: "scan.pdf", text: "a few words only" });
  assert.equal(T.view(e).error.text, "scan.pdf: we read only 4 words. If this is a scan, try a text or DOCX export.");
  assert.equal(T.validate("resume", "x".repeat(80)), null);
  assert.equal(T.answer(s, "resume", { kind: "paste", text: "y".repeat(50000) }).answers.resume.text.length, 40000, "the writer's cap");
  assert.equal(T.draft(s, "z".repeat(50000)).drafts.resume.length, 40000);
  s = T.send(s, RESUME);
  assert.equal(T.draft(s, "n".repeat(5000)).drafts.extras.length, 4000, "the notes' cap, app.js EXTRAS_MAX");
  for (let i = 0; i < 5; i++) s = T.add(s, "extras", { kind: "file", name: `f${i}.pdf`, text: "text " + i });
  assert.equal(T.add(s, "extras", { kind: "file", name: "six.pdf", text: "six" }).error.key, "extras.full");
  assert.equal(T.add(T.remove(s, "extras", 5), "extras", { kind: "file", name: "x", text: "  " }).error.key, "extras.empty");
  s = T.remove(s, "extras", 5);
  assert.equal(T.add(s, "extras", { kind: "link", url: "not a link" }).error.key, "extras.badLink");
  s = T.add(s, "extras", { kind: "link", url: "linkedin.com/jobs/view/4127001234" });
  const link = s.answers.extras.items.at(-1);
  assert.equal(link.url, "https://linkedin.com/jobs/view/4127001234");
  const row = () => T.view(s).items.find(i => i.step === "extras").controls.find(c => c.type === "list").items.at(-1);
  assert.equal(row().label, "linkedin.com/jobs/view/4127…");
  s = T.update(s, "extras", link.id, { status: "failed" });
  assert.equal(row().sub, "I'm sorry, I could not read this page. Please add a screenshot of it instead.");
  assert.deepEqual(row().actions.map(a => a.label), ["Add a screenshot", "Remove"]);
  s = T.update(s, "extras", link.id, { status: "read", text: "The posting's text." });
  assert.equal(row().sub, "19 characters");
  s = T.answer(s, "extras");
  s = T.answer(s, "code", "ai_tools");
  s = T.answer(s, "tools");
  s = T.answer(s, "share", "linkedin");
  e = T.send(s, "not an email");
  assert.equal(T.view(e).error.text, "Enter your email to go on.");
  assert.equal(T.view(T.draft(e, "y")).error, null, "typing clears the line");
  assert.equal(T.answer(s, "code", "wizard").error.key, "thread.notNow");
  assert.equal(T.view(T.answer(T.answer(T.answer(T.answer(T.create(deps()), "role", "pmm"), "companies"), "resume", { kind: "paste", text: RESUME }), "extras")).composer.accepts, false, "the code step takes no typed text");
});

test("signed in: no email step; the last answer starts the write with the session's address", () => {
  const d = deps({ email: "me@school.edu" });
  const s = walk(T.create(d), { noEmail: true });
  assert.equal(T.view(s).current, "writing");
  assert.equal(T.view(s).items.some(i => i.step === "email"), false);
  assert.equal(T.payload(s).email, "me@school.edu");
});

test("the write fails and is tried again; the composer is gone while writing", () => {
  let s = T.writing(walk(T.create(deps())), { stage: "write" });
  s = T.writing(s, { fail: "limited" });
  let v = T.view(s);
  const b = v.items.find(i => i.step === "writing");
  assert.equal(b.controls[1].text, "This email has reached today's limit on new projects, so come back tomorrow.");
  assert.deepEqual(b.controls[2].options[0].act, { ext: "retry" });
  s = T.writing(s, { stage: "read", fail: null });
  assert.equal(s.writing.fail, null);
  assert.equal(T.answer(s, "code", "no_code").error.key, "thread.notNow");
  assert.equal(T.ready(T.create(deps()), { cards: [] }).phase, "intake", "ready only after a write");
});

test("after a failed write every answer can be changed: Change reopens that step, a new answer queues the write again, Cancel puts the failed write back (review 2026-12-06)", () => {
  let s = T.writing(walk(T.create(deps())), { stage: "write" });
  s = T.writing(s, { fail: "failed" });
  const mine = T.view(s).items.filter(i => i.kind === "me" && i.changeable);
  assert.ok(mine.length >= 5, "the answers are changeable");
  assert.deepEqual(mine.find(i => i.step === "code").act, { fn: "change", step: "code" });
  assert.equal(T.view(s).composer, null, "no box while the write stands failed");
  let t = T.act(s, { fn: "change", step: "code" });
  assert.equal(t.phase, "intake"); assert.equal(t.changing, "code");
  t = T.answer(t, "code", "write_code");
  assert.equal(t.phase, "writing"); assert.equal(t.writing.stage, "queued"); assert.equal(t.writing.fail, null);
  assert.equal(t.answers.code, "write_code");
  assert.equal(T.view(t).go, true, "the write runs again");
  assert.equal("failed" in T.serialize(t), false);
  const c = T.cancel(T.change(s, "email"));
  assert.equal(c.phase, "writing"); assert.equal(c.writing.fail, "failed", "Cancel: the failed write as it was");
  assert.equal(T.view(c).go, false);
});

test("a link still reading at a reload comes back failed (no read is on its way); read and failed links stay as they are", () => {
  let s = T.answer(T.answer(T.answer(T.create(deps()), "role", "pmm"), "companies"), "resume", { kind: "file", name: "r.pdf", text: FILE_TEXT });
  s = T.add(s, "extras", { kind: "link", url: "example.com/a" });
  s = T.add(s, "extras", { kind: "link", url: "example.com/b", status: "read", text: "A page about pricing." });
  s = T.add(s, "extras", { kind: "link", url: "example.com/c", status: "failed" });
  assert.deepEqual(s.answers.extras.items.map(i => i.status), ["reading", "read", "failed"]);
  const r = T.restore(JSON.stringify(T.serialize(s)), deps());
  assert.deepEqual(r.answers.extras.items.map(i => i.status), ["failed", "read", "failed"]);
  const v = JSON.stringify(T.view(r));
  assert.match(v, /could not read this page/i, "the failed line and its two buttons, not Reading forever");
});

test("companies that differ only in case or punctuation are one: add says it is a dupe, answer and restore keep one (the target is never dropped)", () => {
  let s = T.answer(T.create(deps({ maxCompanies: 3 })), "role", "pmm");
  s = T.add(s, "companies", "Google");
  const d = T.add(s, "companies", "Google.");
  assert.equal(d.error.key, "companies.dupe");
  assert.equal(T.add(s, "companies", "  google  ").error.key, "companies.dupe");
  s = T.add(s, "companies", "Harvey");
  assert.deepEqual(T.answer(s, "companies", ["Google", "Google.", "Harvey", "harvey!"]).answers.companies, ["Google", "Harvey"]);
  const raw = { ...T.serialize(T.answer(s, "companies")) };
  raw.answers = { ...raw.answers, companies: ["Google", "Google.", "Harvey"] };
  assert.deepEqual(T.restore(raw, deps({ maxCompanies: 3 })).answers.companies, ["Google", "Harvey"]);
  // the target built from them passes OpenFlow.targetOk
  const t = { company: "Google", n: 0, companies: [{ company: "Google", n: 0 }, { company: "Harvey" }] };
  assert.deepEqual(OpenFlow.targetOk(t), t);
  assert.equal(OpenFlow.targetOk({ ...t, companies: [{ company: "Google" }, { company: "Google." }] }), null, "why the engine dedupes");
});

test("the copy table: every string has a source, nothing in the thread falls back to a key", () => {
  const leaves = (o, p = "") => Object.entries(o).flatMap(([k, v]) => typeof v === "string" ? [p + k] : leaves(v, p + k + "."));
  const missing = leaves(T.COPY).filter(k => !T.SOURCES[k] && !T.SOURCES[k.split(".").slice(0, -1).join(".")]);
  assert.deepEqual(missing, []);
  const v = JSON.stringify(T.view(T.writing(walk(T.create(deps())), { stage: "check", facts: { open: 1 } })));
  assert.doesNotMatch(v, /\{[a-z]+\}/, "every template filled");
  assert.equal(T.COPY.greeting, "Hi, I'm GradBuddy. I can help you find project ideas for your portfolio, based on your past experience and the jobs you are applying for.");
  assert.equal(T.KEY, "open.thread");
});
