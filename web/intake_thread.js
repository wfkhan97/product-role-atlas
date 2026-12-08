/* IntakeThread (UAT 2026-12-06): the open flow's intake as ONE scripted chat thread with GradBuddy. Pure: no DOM, no
   network, no model. A reducer over a plain state: every function takes a state and returns a new one (the old one is
   never changed); view(state) says what to draw. A classic script (window.IntakeThread) that loads in node for
   tests/web/intake_thread.test.mjs, the pattern of web/ui.js.

   The thread, in order (STEPS; the owner's mocks Chat-role, Chat-resume, Chat-tools, Chat-writing, Chat-ready,
   Chat-notsure): the greeting; role; companies (up to three, optional); resume (a file, a screenshot or pasted text);
   extras, "more about you" (optional: the prompt to copy, files, screenshots, links, notes typed in the box); code (how
   technical); tools (optional); share (where to show the work, optional); email (gone when the caller passes a session
   address). Then the phase "writing" (the message with its steps folded open, and "While you wait" while facts are
   given) and "ready" (the steps folded shut, "Your projects are ready").

   "Not sure yet" stays in the thread, inside the role step: two ways to start. "Recommend roles from my resume" asks the
   resume there (the resume step is then answered inside the role step and not asked again), then names roles
   (suggest(), or deps.recommend). "Let me explore" (or any typed words that are not a role) shows the closest roles and
   fields from the site's own role search (deps.search), a chip to keep the person's own words (the answer records
   { id: the closest role, label: their words }), the fields, and all fields.

   Changing an earlier answer (change(state, step)): allowed while the phase is "intake" for any answered or skipped step.
   The step is asked again in its place, with its answer kept until a new one is given (cancel() puts it back). THE RULE:
   no later answer depends on an earlier one, so a change re-asks nothing else; every later answer stands, and the thread
   goes on at the first step still without an answer. The role keeps the companies (the owner's Projects-ask mock:
   "Stays the same: Harvey, your resume, your tools"); the only parts reset are inside the role step (its not-sure path
   and the person's own words). INVALIDATES is the table where a future dependency goes. After the email (the write has
   started) the thread is read-only: changes go through Ask GradBuddy (Projects-ask mock).

   API (deps: { roles: [{ id, label, name?, alias?, field, fieldLabel, nOpen? }], search(q) → roles or ids (the site's
   RoleSearch.hits), recommend(text) → ids (optional; suggest() is the async way), fields: [{ id, label, open }]
   (optional; else from roles), email: a session address (optional: no email step) }):
     create(deps, saved?)           a fresh thread, or restore(saved) when given
     view(state)                    { items, current, composer, error, go, complete } (items: { id, kind: "note" | "bot"
                                    | "me" | "module", step, lines: [{ key, text, tone }], controls, active, changeable,
                                    act }). Every control option carries `act`: { fn, step, value } to pass to act(),
                                    or { ext } for what the caller does itself (choose a file, copy the prompt, ...)
     act(state, act)                dispatches an act descriptor to the functions below
     answer(state, step, value?)    answers the current step (value omitted: the step's picks so far, or its draft)
     send(state, text?)             the composer's Enter: the text (or the draft) as the current step takes typed text
     add / remove(state, step, x)   companies (a name), extras (an item; an id), tools (a name; an id)
     set(state, step, patch)        role: { way } | { field } | { all }; tools: { toggle: id } | { try_new }
     update(state, "extras", id, p) a link's read: { status: "read", text } | { status: "failed" }
     skip(state, step)              an optional current step, unanswered
     change(state, step) / cancel   re-open an earlier answer / put it back
     draft(state, text)             the unsent text in the box, kept per step
     closest(state, q, ids)         the caller's own closest roles for typed words (an async search with posting titles)
     suggest(state, ids)            the roles named from the resume ("Recommend roles from my resume")
     writing(state, progress)       { stage: "read" | "company" | "write" | "check", fail: key | null, facts: { open,
                                    employers, top: [names] } }; a retry is writing(state, { stage: "read", fail: null })
     ready(state, { cards: [{ title, level }], seconds })
     rewriting(state, progress)     a ready thread as it reads writing again (the rewrite's wait), never stored; null else
     writingItems(state)            the writing message's items alone
     serialize(state) / restore(json, deps)   a plain JSON object, versioned (v, kind); restore never throws: an old or
                                    garbled blob is a fresh thread, a bad field is that step unanswered, unknown fields
                                    are ignored
     flow(state)                    the answers as today's open.flow (Routes.OpenFlow.clean's shape) for find()
     payload(state, opts?)          the body writeOpen sends to /api/open (opts.answers(flow): Routes.OpenFlow.answers
                                    bound to the kit and field; else a mirror of it), plus companies, tools, share,
                                    role_label; null until the intake is complete
     validate(step, text)           the composer's check: null or { key, vars }
     COPY, SOURCES, LIMITS, STEPS, KEY   the strings (word for word from the mocks; they live in web/copy.js under
                                    map.front.intake, loaded first), where each came from, the caps
   deps.polish (CONFIG.UAT_POLISH_ENABLED): a kept role's words drawn once, as the answer with its Change.
   deps.maxCompanies (1 to LIMITS.companies, default the limit): how many companies the step takes (one while
   CONFIG.OPEN_COMPANIES_ENABLED is off). A link's read may carry a title (update's patch.title): the item's name.
   deps.resumeCut (CONFIG.RESUME_CUT_ENABLED, 2026-12-08): a resume over LIMITS.text gets one line under its answer (how
   many of its words were read; the answer keeps `total` and `words`), more about you cut for the write gets one line in
   its step, the resume's box takes a longer paste (LIMITS.paste), and a write's fail may be refused_<kind> (a request the
   function refused): its line says what to change, with no Try again.
   deps.resumeWord (CONFIG.RESUME_CUT_WORD_ENABLED, 2026-12-08): a resume over LIMITS.text is cut at the end of its last
   whole word within the cap (wordCut, the rule of app.js Routes.OpenFlow.wordCut); off, at the cap itself.
   deps.companySplit (CONFIG.COMPANY_SPLIT_ENABLED, 2026-12-08): add(state, "companies", text) takes several names in one
   entry (splitCompanies), or a list of names, up to the step's cap, and keeps one line for under the chips (state.note:
   { step, key, vars, whole?, parts? }); unsplit(state) puts a name split on "and" alone back as typed. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root.Copy || require("./copy.js"));
  else root.IntakeThread = factory(root.Copy);
})(typeof self !== "undefined" ? self : this, function (Copy) {
  "use strict";
  const VERSION = 1, KIND = "intake_thread";
  // the suggested storage key: this browser only (it holds the resume text and the extras), never in SYNCED_KEYS
  const KEY = "open.thread";
  const STEPS = ["role", "companies", "resume", "extras", "code", "tools", "share", "email"];
  const OPTIONAL = ["companies", "extras", "tools", "share"];
  // a change to the key step resets these later steps (none today: see the rule in the head comment)
  const INVALIDATES = { role: [], companies: [], resume: [], extras: [], code: [], tools: [], share: [], email: [] };
  const LIMITS = {
    minText: 80,          // pasted resume, characters after trimming: app.js:318 OpenFlow.MIN_TEXT = web/api/tree.js:34 minText
    minWords: 40,         // a resume file (or screenshot) in words: app.js:4983 and :5021 (r.words < 40)
    text: 40000,          // resume text kept and sent: web/api/tree.js:34 LIMITS.text (the writer refuses more)
    paste: 200000,        // what the resume's box takes with deps.resumeCut: a longer paste is kept, then cut to `text` with a line
    name: 255,            // a file's name: web/state.js:58 NAME_MAX
    email: 320,           // app.js:395 OpenFlow.emailOk
    company: 120,         // app.js:299 LIM.company (= web/quests.js LIMITS.jobCompany)
    companies: 3,         // the owner's mock Chat-role: "Add up to three"
    notes: 4000,          // the typed box under more about you: app.js:2306 EXTRAS_MAX
    items: 5,             // files, screenshots and links in all: app.js:2316 EXTRAS_ITEMS
    itemText: 20000,      // one item's text: app.js:2318 (Quests.LIMITS.extras)
    extras: 20000,        // what a write sends, joined: web/quests.js:44 LIMITS.extras, clipExtras
    ownTools: 300,        // app.js:299 LIM.ownTools
    ownPlaces: 200,       // app.js:299 LIM.ownPlaces
    tool: 60,             // one typed tool name (new)
    label: 80,            // the person's own words for a role (new; = web/quests.js LIMITS.jobRole)
    query: 200,           // typed words at the role step (new)
    url: 2000,            // a link (new)
    roles: 3,             // closest roles and suggested roles shown
    fields: 3,            // fields shown before "See all"
  };
  const TECH = ["no_code", "ai_tools", "read_code", "write_code"];   // web/quests.js TECH
  // app.js:317 OpenFlow.ROLE_CHIPS; a chip whose role deps.roles lacks is not drawn
  const ROLE_CHIPS = ["product.pm", "tech.software_engineer", "data_scientist", "management_consultant", "pmm", "strategy_manager", "data_analyst"];
  const TOOLS = [["claude", "Claude"], ["chatgpt", "ChatGPT"], ["canva", "Canva"], ["powerpoint", "PowerPoint"], ["google_slides", "Google Slides"], ["figma", "Figma"], ["lovable", "Lovable"], ["sheets", "Excel or Google Sheets"], ["github", "GitHub"]];
  const SHARE = ["linkedin", "github", "own_site", "pdf", "not_sure"];
  const STAGES = ["queued", "read", "company", "write", "check", "done"];
  // refused_<kind> (deps.resumeCut, 2026-12-08): a write the function refused (app.js Routes.OpenFlow.refusal); its line
  // (Copy.map.front.refused) says what to change and no Try again is offered. refused_other is not kept across a reload
  // (restore), so reloading the page writes again, as its line says.
  const REFUSED = ["short", "long", "email", "role", "other"];
  const FAILS = ["failed", "timeout", "limited", "limitedIp", "limitedDay", ...REFUSED.map(k => "refused_" + k)];
  const refusedOf = f => typeof f === "string" && f.startsWith("refused_") && REFUSED.includes(f.slice(8)) ? f.slice(8) : null;
  const RESUME_KINDS = ["file", "shot", "paste"];
  const ITEM_KINDS = ["file", "shot", "link"];
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;   // app.js:395
  const URL_RE = /^https?:\/\/[^\s"'<>]+$/i;        // app.js:345 (linkedinUrl)
  const ROLE_RE = /^[a-z][a-z0-9_.]{1,63}$/;        // web/state.js ROLE_RE

  // ---------- the strings: word for word from the mocks (SOURCES says which); "invented" where no mock has one ----------
  const COPY = Copy.map.front.intake;
  // where each string came from: a mock file under data/experiments/scratch/uat-2026-12-06-mocks/, web/copy.js (the path),
  // or "invented" (no mock has it; for the owner to read). A key not listed under a group takes the group's source.
  const SOURCES = {
    title: "every mock's header ('/ Get my three projects')",
    "thread.earlier": "Chat-resume", "thread.none": "invented", "thread.change": "invented (the transcript: earlier answers can be changed)",
    greeting: "Chat-role",
    "role.q": "Chat-role", "role.lead": "Chat-role", "role.common": "Chat-role", "role.notSure": "Chat-role", "role.notSureMe": "Chat-notsure", "role.placeholder": "Chat-notsure", "role.send": "Chat-notsure",
    "notsure.lead": "Chat-notsure", "notsure.resume": "Chat-notsure", "notsure.resumeBody": "Chat-notsure", "notsure.explore": "Chat-notsure", "notsure.exploreBody": "Chat-notsure",
    "notsure.recs": "invented", "notsure.reading": "invented", "notsure.none": "invented",
    "closest.lead": "Chat-notsure", "closest.none": "invented", "closest.keep": "Chat-notsure", "closest.byField": "Chat-notsure", "closest.fieldRoles": "Chat-notsure", "closest.open": "Chat-notsure", "closest.all": "Chat-notsure",
    "companies.q": "Chat-role", "companies.lead": "Chat-role", "companies.moreOne": "Chat-role", "companies.more": "invented (Chat-role's line with a number)", "companies.full": "copy.js map.front.extras.full",
    "companies.leadNoLookup": "Chat-role (its last sentence left out)", "companies.leadOne": "Chat-role (without 'Add up to three')", "companies.leadOneNoLookup": "Chat-role (both left out)", "companies.research": "Chat-role",
    "companies.dupe": "invented", "companies.long": "invented", "companies.remove": "Chat-role (aria 'Remove Harvey') = copy.js map.front.company.remove", "companies.placeholder": "Chat-role", "companies.next": "Chat-role",
    "resume.readingPaste": "invented (the owner's words, 2026-12-08: the chat says the resume is being read)",
    "companies.splitTwo": "Room-answers (room-2026-12-07-mocks)", "companies.splitThree": "invented (Room-answers' line with three)", "companies.over": "invented", "companies.overOne": "invented", "companies.keepOne": "invented",
    "resume.q": "Chat-resume", "resume.lead": "Chat-resume", "resume.choose": "Chat-resume", "resume.drop": "Chat-resume", "resume.fold": "Chat-resume", "resume.foldLead": "Chat-resume", "resume.placeholder": "Chat-resume", "resume.aria": "Chat-resume",
    "resume.pasted": "invented", "resume.none": "invented (copy.js map.front.resume.none names two typed lines)", "resume.min": "copy.js map.front.resume.min", "resume.short": "copy.js map.front.resume.short", "resume.shortOne": "copy.js map.front.resume.shortOne",
    "resume.fewWords": "copy.js common.resume.fewWords", "resume.next": "Chat-resume", "resume.reading": "copy.js map.front.extras.reading", "resume.cantRead": "copy.js map.front.extras.cantRead",
    "extras.q": "Chat-resume", "extras.lead": "Chat-resume", "extras.promptLead": "Chat-resume", "extras.copy": "Chat-resume = copy.js map.front.extras.copy", "extras.also": "Chat-resume", "extras.addFiles": "Chat-resume = copy.js map.front.extras.addFilesShots",
    "extras.addLink": "Chat-resume", "extras.chars": "Chat-resume ('2,140 characters')", "extras.reading": "copy.js map.front.extras.reading", "extras.linkFailed": "Chat-resume", "extras.addShot": "Chat-resume", "extras.remove": "Chat-resume",
    "extras.removeAria": "Chat-resume (aria) = copy.js map.front.extras.removeAria", "extras.full": "copy.js map.front.extras.full", "extras.empty": "copy.js map.front.extras.empty", "extras.badLink": "invented", "extras.notes": "invented (Chat-tools says 'a summary from Claude', which the thread cannot know)",
    "extras.linkLabel": "invented", "extras.linkAdd": "invented", "extras.shotLimit": "copy.js map.front.extras.shotLimit", "extras.copied": "copy.js map.front.extras.copied ('above' made 'below')",
    "extras.placeholder": "Chat-resume", "extras.next": "Chat-resume", "extras.prompt": "copy.js map.front.extras.prompt (not repeated here: promptRef)",
    "code.q": "Chat-tools", "code.options": "Chat-tools = copy.js map.flow.tech.files.options", "code.none": "copy.js map.open.noTech",
    "tools.q": "Chat-tools", "tools.lead": "Chat-tools", "tools.tryNew": "Chat-tools", "tools.yes": "Chat-tools", "tools.no": "Chat-tools", "tools.meYes": "Chat-tools", "tools.chips": "Chat-tools (the nine chips)",
    "tools.meNo": "invented", "tools.meYesOnly": "invented", "tools.meNoOnly": "invented", "tools.placeholder": "invented", "tools.remove": "invented (the pattern of copy.js map.front.extras.removeAria)", "tools.next": "invented (the mocks' Next)", "tools.full": "invented",
    "share.q": "Chat-tools ('when it is done' made 'when it is ready': the copy rule refuses the passive)", "share.options": "Chat-tools",
    "email.q": "Chat-tools", "email.placeholder": "Chat-tools", "email.write": "Chat-tools", "email.bad": "copy.js map.open.badEmail",
    "writing.title": "Chat-writing", "writing.lead": "Chat-writing", "writing.doing": "Chat-writing", "writing.read": "Chat-writing", "writing.readBare": "copy.js map.front.wait.read", "writing.company": "Chat-writing",
    "writing.write": "Chat-writing", "writing.check": "Chat-writing", "writing.research": "invented", "writing.done": "Chat-writing", "writing.now": "Chat-writing", "writing.next": "Chat-writing",
    "writing.failed": "copy.js map.front.wait.failed", "writing.timeout": "copy.js map.front.wait.timeout", "writing.limited": "copy.js map.front.wait.limited", "writing.limitedIp": "copy.js map.front.wait.limitedIp", "writing.limitedDay": "copy.js map.front.wait.limitedDay", "writing.retry": "copy.js map.front.wait.retry",
    "wait.title": "Chat-writing", "wait.open": "Chat-writing", "wait.employers": "Chat-writing", "wait.most": "Chat-writing", "wait.network": "Chat-writing", "wait.networkBare": "invented (Chat-writing's line without a company)",
    "wait.browse": "Chat-writing", "wait.meet": "Chat-writing", "wait.foot": "Chat-writing",
    "ready.wrote": "Chat-ready", "ready.title": "Chat-ready", "ready.head": "Chat-ready (without the company)", "ready.headCompany": "Chat-ready", "ready.quick": "Chat-ready", "ready.stretch": "Chat-ready", "ready.see": "Chat-ready", "ready.foot": "Chat-ready",
    "ready.minute": "Chat-ready ('1 minute 48 seconds')", "ready.minutes": "invented (plural of Chat-ready's)", "ready.second": "invented (singular of Chat-ready's)", "ready.seconds": "Chat-ready",
  };

  // ---------- small helpers ----------
  const fill = (s, v) => String(s == null ? "" : s).replace(/\{(\w+)\}/g, (m, k) => v && v[k] != null ? String(v[k]) : m);
  const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
  const str = x => typeof x === "string" ? x : "";
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim();
  const fmt = n => Number(n).toLocaleString("en-US");
  const wordsOf = t => { const x = String(t || "").trim(); return x ? x.split(/\s+/).length : 0; };   // app.js:4928
  const emailOk = e => { const t = String(e == null ? "" : e).trim(); return t.length <= LIMITS.email && EMAIL_RE.test(t); };   // app.js:395
  const toolLabel = id => (TOOLS.find(t => t[0] === id) || [])[1] || null;
  const andList = xs => xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
  const clipExtras = (parts, cap = LIMITS.extras) => {   // web/quests.js:151, the same join and cut
    const text = parts.map(p => String(p || "").replace(/\u0000/g, "").trim()).filter(Boolean).join("\n\n---\n\n");
    return text.length > cap ? { text: text.slice(0, cap), cut: true } : { text, cut: false };
  };
  // the person's own words for a role: the typed words up to " at ", " in ", " for " or " with " ("Chief of staff at a
  // startup" is "Chief of staff", as Chat-notsure shows), trimmed and capped
  const ownWords = q => { const t = String(q || "").replace(/\s+/g, " ").trim(); return (t.replace(/\s+(at|in|for|with)\s+.*$/i, "").trim() || t).slice(0, LIMITS.label); };
  // a resume over the cap: its length and words in all (none within it)
  const cutOf = text => text.length > LIMITS.text ? { total: text.length, words: wordsOf(text) } : {};
  // the first `max` characters back to the end of the last whole word in them (app.js Routes.OpenFlow.wordCut, held equal
  // by tests/web/room_findings.test.mjs); a text within `max`, or with no space in it, is the plain cut
  function wordCut(text, max) {
    const t = String(text == null ? "" : text);
    if (t.length <= max) return t;
    const k = t.slice(0, max);
    if (/\s/.test(t[max])) return k.trimEnd();
    const at = k.search(/\s\S*$/);
    return at > 0 ? k.slice(0, at).trimEnd() : /[\uD800-\uDBFF]$/.test(k) ? k.slice(0, -1) : k;   // never half a surrogate pair
  }
  // several companies typed in one entry (CONFIG.COMPANY_SPLIT_ENABLED, 2026-12-08): the names between commas, semicolons
  // and the word "and" ("Microsoft, Spotify and Book of the Month" is three; "A, B, and C" too), each trimmed, empty ones
  // and repeats (case and punctuation aside) out. Words with none of those ("book of the month", "trader joes") are one.
  // A name split on "and" whose parts are the same name, or that leaves a part empty ("Johnson and Johnson"), stays whole:
  // the split never loses text. Every split entry can be put back as one name (add's note: `whole`, unsplit).
  function splitCompanies(text) {
    const t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!t) return [];
    const parts = [];
    t.split(/\s*[,;]+\s*/).forEach((seg, i) => {
      const s = (i ? seg.replace(/^and\s+/i, "") : seg).trim(); if (!s) return;
      const xs = s.split(/\s+and\s+/i).map(x => x.trim());
      const lose = xs.length > 1 && (xs.some(x => !x) || xs.some((x, j) => xs.findIndex(y => norm(y) === norm(x)) !== j));
      parts.push(...(lose ? [s] : xs.filter(Boolean)));
    });
    return parts.filter((x, i) => parts.findIndex(y => norm(y) === norm(x)) === i);
  }
  // the resume text kept: the cap, at a whole word with deps.resumeWord
  const keptText = (s, text) => depsOf(s).resumeWord ? wordCut(text, LIMITS.text) : text.slice(0, LIMITS.text);
  // more about you as a write sends it (payload; app.js extrasJoin): the notes, then each item with text
  const extrasParts = (notes, A) => [str(notes).slice(0, LIMITS.notes), ...A.extras.items.filter(i => i.text).map(i => i.text)];
  // whether what a write sends of more about you is cut: an item over its own cap, or everything joined over the writer's
  // (the notes as typed while the step is asked, else as answered)
  const extrasCut = s => { const A = s.answers, notes = currentStep(s) === "extras" && typeof s.drafts.extras === "string" ? s.drafts.extras : A.extras.notes; return A.extras.items.some(i => i.cut && i.text) || clipExtras(extrasParts(notes, A)).cut; };
  const linkShown = u => { const t = String(u || "").replace(/^https?:\/\//i, "").replace(/^www\./i, ""); return t.length > 28 ? t.slice(0, 27) + "…" : t; };

  // deps live on the state as a hidden property: never serialized, never compared
  const attach = (s, deps) => { Object.defineProperty(s, "deps", { value: deps || {}, enumerable: false, writable: true, configurable: true }); return s; };
  const depsOf = s => (s && s.deps) || {};
  const clone = s => attach(JSON.parse(JSON.stringify(s)), depsOf(s));
  const rolesOf = s => Array.isArray(depsOf(s).roles) ? depsOf(s).roles.filter(r => r && typeof r.id === "string") : null;
  const roleOf = (s, id) => { const rs = rolesOf(s); return rs ? rs.find(r => r.id === id) || null : null; };
  const roleKnown = (s, id) => typeof id === "string" && ROLE_RE.test(id) && (!rolesOf(s) || !!roleOf(s, id));
  const roleName = (s, id) => { const r = roleOf(s, id); return r ? r.name || r.label || id : id; };
  const sessionEmail = s => { const e = depsOf(s).email; return typeof e === "string" && emailOk(e) ? e.trim() : null; };
  const stepsOf = s => sessionEmail(s) ? STEPS.filter(x => x !== "email") : STEPS.slice();
  const maxCos = s => { const m = depsOf(s).maxCompanies; return Number.isInteger(m) && m >= 1 && m <= LIMITS.companies ? m : LIMITS.companies; };

  const emptyAnswers = () => ({ role: null, companies: [], resume: null, extras: { notes: "", items: [] }, code: null, tools: { picked: [], own: [], try_new: null }, share: null, email: "" });
  const emptyExplore = () => ({ notSure: false, way: null, q: "", field: null, all: false, closest: null, recs: null });
  const fresh = deps => attach({ v: VERSION, kind: KIND, phase: "intake", status: {}, answers: emptyAnswers(), explore: emptyExplore(), drafts: {}, changing: null, before: null, error: null, seq: 0, writing: null, ready: null }, deps);
  const create = (deps, saved) => saved != null ? restore(saved, deps) : fresh(deps);

  const done = (s, step) => !!s.status[step];
  function currentStep(s) {
    if (s.phase !== "intake") return s.phase;
    const inRole = st => st === "role" && s.explore.way === "resume" && !done(s, "resume");
    if (s.changing) return inRole(s.changing) ? "resume" : s.changing;
    for (const st of stepsOf(s)) if (!done(s, st)) return inRole(st) ? "resume" : st;
    return null;
  }
  const complete = s => stepsOf(s).every(st => done(s, st));
  // the role step is open while it is asked, and while the resume is asked inside it ("Recommend roles from my resume")
  const roleOpen = s => s.phase === "intake" && (currentStep(s) === "role" || (currentStep(s) === "resume" && s.explore.way === "resume" && (s.changing === "role" || (!s.changing && !done(s, "role")))));
  const fail = (s, step, key, vars) => { const t = clone(s); t.error = { step, key, ...(vars ? { vars } : {}) }; return t; };
  // after an answer: a change closes (and what it invalidates is reset), and a complete intake starts the write
  function settle(t, step) {
    t.error = null;
    if (t.changing === step) {
      t.changing = null; t.before = null; delete t.failed;   // a new answer after a failed write: the write is queued again
      for (const k of INVALIDATES[step] || []) { delete t.status[k]; t.answers[k] = emptyAnswers()[k]; }
    }
    if (t.phase === "intake" && complete(t)) { t.phase = "writing"; t.writing = { stage: "queued", fail: null, facts: null }; }
    return t;
  }
  const mark = (t, step, how) => { t.status[step] = how; delete t.drafts[step]; return settle(t, step); };

  // ---------- validation (the composer's check; answer uses the same) ----------
  function validate(step, text, kind) {
    const t = String(text == null ? "" : text).trim();
    if (step === "email") return emailOk(t) ? null : { key: "email.bad" };
    if (step === "companies") return !t ? { key: "companies.empty" } : t.length > LIMITS.company ? { key: "companies.long", vars: { max: LIMITS.company } } : null;
    if (step === "resume") {
      if (!t) return { key: "resume.none" };
      if (kind === "file" || kind === "shot") { const w = wordsOf(t); return w < LIMITS.minWords ? { key: "resume.fewWords", vars: { words: w } } : null; }
      const n = Math.max(0, LIMITS.minText - t.length);
      return n === 0 ? null : n === 1 ? { key: "resume.shortOne" } : { key: "resume.short", vars: { n } };
    }
    return null;
  }

  // ---------- the reducers ----------
  function answer(s, step, value) {
    const cur = currentStep(s);
    if (s.phase !== "intake" || !(step === cur || (step === "role" && roleOpen(s)))) return fail(s, step, "thread.notNow");
    const t = clone(s);
    if (step === "role") {
      if (isObj(value) && value.notSure) { t.explore = { ...emptyExplore(), notSure: true }; t.error = null; return t; }
      const id = typeof value === "string" ? value : isObj(value) ? value.id : null;
      if (!roleKnown(t, id)) return fail(s, step, "role.unknown");
      const label = isObj(value) && value.label ? (typeof value.label === "string" ? value.label : ownWords(t.explore.q)).replace(/\s+/g, " ").trim().slice(0, LIMITS.label) : "";
      t.answers.role = label ? { id, label } : { id };
      return mark(t, "role", "done");
    }
    if (step === "companies") {
      const xs = value === undefined ? t.answers.companies : value;
      if (!Array.isArray(xs)) return fail(s, step, "companies.empty");
      const clean = [];
      for (const x of xs) {
        const n = str(x).replace(/\s+/g, " ").trim();
        if (!n) continue;
        if (n.length > LIMITS.company) return fail(s, step, "companies.long", { max: LIMITS.company });
        if (clean.some(c => norm(c) === norm(n))) continue;   // "Google" and "Google." are one company (targetOk's rule)
        clean.push(n);
      }
      if (clean.length > maxCos(s)) return fail(s, step, "companies.full", { max: maxCos(s) });
      t.answers.companies = clean; delete t.note;
      return mark(t, "companies", clean.length ? "done" : "skipped");
    }
    if (step === "resume") {
      let r = value;
      if (r === undefined) {
        const d = str(t.drafts.resume);
        if (!d.trim() && t.changing === "resume" && t.answers.resume) return mark(t, "resume", "done");
        r = { kind: "paste", text: d };
      }
      if (typeof r === "string") r = { kind: "paste", text: r };
      if (!isObj(r)) return fail(s, step, "resume.none");
      const kind = RESUME_KINDS.includes(r.kind) ? r.kind : "paste";
      const text = str(r.text).replace(/\u0000/g, "").trim();
      const bad = validate("resume", text, kind);
      if (bad) return fail(s, step, bad.key, { ...(bad.vars || {}), ...(bad.key === "resume.fewWords" ? { name: str(r.name) } : {}) });
      // a resume over the cap keeps its first LIMITS.text characters, and its length and words in all (`total`, `words`)
      // for the line that says how much was read (deps.resumeCut)
      t.answers.resume = { kind, name: kind === "paste" ? "" : str(r.name).slice(0, LIMITS.name), text: keptText(t, text), ...cutOf(text) };
      return mark(t, "resume", "done");
    }
    if (step === "extras") {
      if (isObj(value)) {
        if (typeof value.notes === "string") t.drafts.extras = value.notes;
        if (Array.isArray(value.items)) { t.answers.extras.items = []; for (const it of value.items) { const r = add(t, "extras", it); if (r.error) return fail(s, step, r.error.key, r.error.vars); t.answers.extras = r.answers.extras; t.seq = r.seq; } }
      }
      t.answers.extras.notes = str(t.drafts.extras).trim().slice(0, LIMITS.notes);
      const any = !!t.answers.extras.notes || t.answers.extras.items.length > 0;
      return mark(t, "extras", any ? "done" : "skipped");
    }
    if (step === "code") {
      if (!TECH.includes(value)) return fail(s, step, "code.none");
      t.answers.code = value;
      return mark(t, "code", "done");
    }
    if (step === "tools") {
      if (isObj(value)) {
        t.answers.tools = { picked: TOOLS.map(x => x[0]).filter(id => (value.picked || []).includes(id)), own: [], try_new: value.try_new === true || value.try_new === false ? value.try_new : null };
        for (const n of Array.isArray(value.own) ? value.own : []) { const r = add(t, "tools", n); if (!r.error) t.answers.tools = r.answers.tools; }
      }
      const T = t.answers.tools, any = T.picked.length > 0 || T.own.length > 0 || T.try_new !== null;
      return mark(t, "tools", any ? "done" : "skipped");
    }
    if (step === "share") {
      if (!SHARE.includes(value)) return fail(s, step, "share.none");
      t.answers.share = value;
      return mark(t, "share", "done");
    }
    if (step === "email") {
      const e = String(value === undefined ? str(t.drafts.email) : value).trim();
      if (!emailOk(e)) return fail(s, step, "email.bad");
      t.answers.email = e;
      return mark(t, "email", "done");
    }
    return fail(s, step, "thread.notNow");
  }

  function skip(s, step) {
    if (s.phase !== "intake" || step !== currentStep(s) || !OPTIONAL.includes(step)) return fail(s, step, "thread.notNow");
    const t = clone(s);
    t.answers[step] = emptyAnswers()[step];
    return mark(t, step, "skipped");
  }

  // the typed words at the role step: a role (or a field) named exactly is taken; anything else shows the closest
  function roleTyped(s, text) {
    const q = String(text || "").replace(/\s+/g, " ").trim().slice(0, LIMITS.query);
    if (!q) return fail(s, "role", "role.empty");
    const n = norm(q), rs = rolesOf(s) || [];
    const own = norm(ownWords(q)), exact = rs.find(r => [r.label, r.name, r.alias].some(x => x && (norm(x) === n || norm(x) === own)));   // "Chief of staff at a startup" names Chief of Staff
    if (exact) { const t = clone(s); t.drafts.role = ""; return answer(t, "role", { id: exact.id }); }
    const t = clone(s), f = fieldsOf(s).find(x => norm(x.label) === n);
    t.explore = { ...t.explore, q, field: f ? f.id : null, all: false, closest: null, way: t.explore.notSure ? "explore" : null };
    delete t.drafts.role; t.error = null;
    return t;
  }

  function send(s, text) {
    const cur = currentStep(s);
    const v = text === undefined ? str(s.drafts[cur]) : String(text);
    if (cur === "role") return roleTyped(s, v);
    if (cur === "companies") return add(s, "companies", v);
    if (cur === "resume") return answer(s, "resume", { kind: "paste", text: v });
    if (cur === "extras") { const t = clone(s); t.drafts.extras = v.slice(0, LIMITS.notes); return answer(t, "extras"); }
    if (cur === "tools") return add(s, "tools", v);
    if (cur === "email") return answer(s, "email", v);
    return fail(s, cur, "thread.noText");
  }

  function add(s, step, x) {
    if (s.phase !== "intake" || step !== currentStep(s)) return fail(s, step, "thread.notNow");
    const t = clone(s);
    // several companies in one entry (deps.companySplit): each name added in turn, up to the step's cap, and one line
    // under the chips (t.note) saying what was done, with the way back to the entry as one name; a list ({ names, whole }:
    // the caller's own split, each name spelled, and the entry as typed) is taken as it is
    if (step === "companies" && depsOf(s).companySplit) {
      delete t.note;
      const given = isObj(x) && Array.isArray(x.names) ? x : Array.isArray(x) ? { names: x } : null;
      const names = given ? given.names.map(n => str(n).replace(/\s+/g, " ").trim()).filter(Boolean) : splitCompanies(x);
      const entry = (given ? str(given.whole) : str(x)).replace(/\s+/g, " ").trim();
      if (names.length > 1) {
        for (const n of names) { const bad = validate("companies", n); if (bad) return fail(s, step, bad.key, bad.vars); }
        const fresh = names.filter((n, i) => !t.answers.companies.some(c => norm(c) === norm(n)) && names.findIndex(m => norm(m) === norm(n)) === i);
        if (!fresh.length) return fail(s, step, "companies.dupe", { company: andList(names) });
        const room = maxCos(s) - t.answers.companies.length;
        if (room <= 0) return fail(s, step, "companies.full", { max: maxCos(s) });
        const take = fresh.slice(0, room), left = fresh.slice(room);
        t.answers.companies.push(...take); delete t.drafts.companies; t.error = null;
        // every split offers its way back: the entry as typed, as one name, in place of the names it gave
        const back = entry && entry.length <= LIMITS.company ? { whole: entry, parts: take } : {};
        t.note = left.length ? { step, key: maxCos(s) === 1 ? "companies.overOne" : "companies.over", vars: { names: andList(left) }, ...back }
          : { step, key: names.length === 2 ? "companies.splitTwo" : "companies.splitThree", ...back };
        return t;
      }
      x = names[0] || "";
    }
    if (step === "companies") {
      const n = str(x).replace(/\s+/g, " ").trim();
      const bad = validate("companies", n); if (bad) return fail(s, step, bad.key, bad.vars);
      if (t.answers.companies.some(c => norm(c) === norm(n))) return fail(s, step, "companies.dupe", { company: n });
      if (t.answers.companies.length >= maxCos(s)) return fail(s, step, "companies.full", { max: maxCos(s) });
      t.answers.companies.push(n); delete t.drafts.companies; t.error = null;
      return t;
    }
    if (step === "extras") {
      const it = isObj(x) ? x : {};
      if (t.answers.extras.items.length >= LIMITS.items) return fail(s, step, "extras.full", { max: LIMITS.items });
      const kind = ITEM_KINDS.includes(it.kind) ? it.kind : null;
      if (!kind) return fail(s, step, "extras.kind");
      if (kind === "link") {
        let u = str(it.url).trim(); if (u && !/^[a-z]+:\/\//i.test(u)) u = "https://" + u;
        if (!URL_RE.test(u) || u.length > LIMITS.url || !/^https?:\/\/[^/\s]+\.[^/\s]+/i.test(u)) return fail(s, step, "extras.badLink");
        const status = it.status === "read" || it.status === "failed" ? it.status : "reading", whole = str(it.text).replace(/\u0000/g, "").trim(), text = whole.slice(0, LIMITS.itemText);
        t.answers.extras.items.push({ id: ++t.seq, kind, url: u, status: status === "read" && !text ? "failed" : status, text: status === "read" ? text : "", ...(status === "read" && whole.length > LIMITS.itemText ? { cut: true } : {}) });
      } else {
        const name = str(it.name).slice(0, LIMITS.name), text = str(it.text).replace(/\u0000/g, "").trim();
        if (!text) return fail(s, step, "extras.empty", { name });
        t.answers.extras.items.push({ id: ++t.seq, kind, name, text: text.slice(0, LIMITS.itemText), ...(text.length > LIMITS.itemText ? { cut: true } : {}) });
      }
      t.error = null;
      return t;
    }
    if (step === "tools") {
      const n = str(x).replace(/\s+/g, " ").trim();
      if (!n) return fail(s, step, "tools.empty");
      const chip = TOOLS.find(([, l]) => norm(l) === norm(n));
      const T = t.answers.tools;
      if (chip) { if (!T.picked.includes(chip[0])) T.picked = TOOLS.map(y => y[0]).filter(id => id === chip[0] || T.picked.includes(id)); }
      else {
        const name = n.slice(0, LIMITS.tool);
        if (!T.own.some(o => norm(o) === norm(name))) {
          if ([...T.picked.map(toolLabel), ...T.own, name].join(", ").length > LIMITS.ownTools) return fail(s, step, "tools.full", { max: LIMITS.ownTools });
          T.own.push(name);
        }
      }
      delete t.drafts.tools; t.error = null;
      return t;
    }
    return fail(s, step, "thread.notNow");
  }

  // "Keep "<text>" as one name" (deps.companySplit): a name split on " and " alone goes back to the words as typed
  function unsplit(s) {
    const n = s.note;
    if (s.phase !== "intake" || currentStep(s) !== "companies" || !n || !n.whole || !Array.isArray(n.parts)) return fail(s, "companies", "thread.notNow");
    const t = clone(s);
    t.answers.companies = t.answers.companies.filter(c => !n.parts.some(p => norm(p) === norm(c)));
    delete t.note;
    if (!t.answers.companies.some(c => norm(c) === norm(n.whole)) && t.answers.companies.length < maxCos(s)) t.answers.companies.push(n.whole.slice(0, LIMITS.company));
    t.error = null;
    return t;
  }

  function remove(s, step, key) {
    if (s.phase !== "intake" || step !== currentStep(s)) return fail(s, step, "thread.notNow");
    const t = clone(s);
    if (step === "companies") delete t.note;
    if (step === "companies") t.answers.companies = t.answers.companies.filter(c => c.toLowerCase() !== str(key).toLowerCase());
    else if (step === "extras") t.answers.extras.items = t.answers.extras.items.filter(i => i.id !== key);
    else if (step === "tools") { t.answers.tools.picked = t.answers.tools.picked.filter(id => id !== key); t.answers.tools.own = t.answers.tools.own.filter(o => o !== key); }
    else return fail(s, step, "thread.notNow");
    t.error = null;
    return t;
  }

  // a link's read, which the caller does (the page, or a screenshot in its place): any time before the write
  function update(s, step, id, patch) {
    if (s.phase !== "intake" || step !== "extras") return s;
    const t = clone(s), it = t.answers.extras.items.find(i => i.id === id && i.kind === "link");
    if (!it || !isObj(patch)) return s;
    const whole = str(patch.text).replace(/\u0000/g, "").trim(), text = whole.slice(0, LIMITS.itemText);
    delete it.cut;
    if (patch.status === "read" && text) { it.status = "read"; it.text = text; if (whole.length > LIMITS.itemText) it.cut = true; const n = str(patch.title).replace(/\s+/g, " ").trim().slice(0, LIMITS.name); if (n) it.name = n; }
    else if (patch.status === "failed" || patch.status === "read") { it.status = "failed"; it.text = ""; }
    else if (patch.status === "reading") { it.status = "reading"; it.text = ""; }
    return t;
  }

  function set(s, step, patch) {
    if (s.phase !== "intake" || !(step === currentStep(s) || (step === "role" && roleOpen(s))) || !isObj(patch)) return fail(s, step, "thread.notNow");
    const t = clone(s);
    if (step === "role") {
      if (patch.way === "resume" || patch.way === "explore") { t.explore = { ...t.explore, notSure: true, way: patch.way }; }
      if (typeof patch.field === "string" && fieldsOf(t).some(f => f.id === patch.field)) t.explore.field = patch.field;
      if (patch.field === null) t.explore.field = null;
      if (patch.all === true || patch.all === false) t.explore.all = patch.all;
      t.error = null;
      return t;
    }
    if (step === "tools") {
      const T = t.answers.tools;
      if (typeof patch.toggle === "string" && toolLabel(patch.toggle)) T.picked = T.picked.includes(patch.toggle) ? T.picked.filter(x => x !== patch.toggle) : TOOLS.map(y => y[0]).filter(id => id === patch.toggle || T.picked.includes(id));
      if (patch.try_new === true || patch.try_new === false || patch.try_new === null) T.try_new = patch.try_new;
      t.error = null;
      return t;
    }
    // "Not sure yet" (resume way) answers the resume inside the role step: the resume control is active then
    return fail(s, step, "thread.notNow");
  }

  function draft(s, text) {
    const cur = currentStep(s), c = composerOf(s, cur);
    if (!c || !c.accepts) return s;
    const t = clone(s); t.drafts[cur] = String(text == null ? "" : text).slice(0, c.maxLength); t.error = null;
    return t;
  }

  // a write that failed (2026-12-06): every answer can be changed, as in the intake; the change takes the thread back to
  // the intake, and a Cancel puts the failed write back as it was (a new answer writes again)
  const failedWrite = s => s.phase === "writing" && !!s.writing && !!s.writing.fail;
  function change(s, step) {
    if (failedWrite(s) && stepsOf(s).includes(step) && done(s, step)) { const t = clone(s); t.failed = t.writing; t.phase = "intake"; t.writing = null; return change(t, step); }
    if (s.phase !== "intake" || !stepsOf(s).includes(step) || !done(s, step) || s.changing === step) return s;
    const t = s.changing ? cancel(s) : clone(s);
    t.before = { step, answer: JSON.parse(JSON.stringify(t.answers[step])), status: t.status[step], ...(step === "role" ? { explore: JSON.parse(JSON.stringify(t.explore)) } : {}) };
    t.changing = step; t.error = null;
    if (step === "role") t.explore = emptyExplore();
    if (step === "email" && !str(t.drafts.email)) t.drafts.email = t.answers.email;
    if (step === "extras" && !str(t.drafts.extras)) t.drafts.extras = t.answers.extras.notes;
    return t;
  }
  function cancel(s) {
    if (!s.changing) return s;
    const t = clone(s), b = t.before;
    if (b && b.step === t.changing) { t.answers[b.step] = b.answer; t.status[b.step] = b.status; if (b.explore) t.explore = b.explore; }
    delete t.drafts[t.changing];
    t.changing = null; t.before = null; t.error = null;
    if (t.failed) { if (t.phase === "intake" && complete(t)) { t.phase = "writing"; t.writing = t.failed; } delete t.failed; }
    return t;
  }

  function closest(s, q, ids) {
    if (s.explore.q !== q || !Array.isArray(ids)) return s;
    const t = clone(s); t.explore.closest = [...new Set(ids.map(x => isObj(x) ? x.id : x).filter(id => roleKnown(t, id)))].slice(0, LIMITS.roles);
    return t;
  }
  function suggest(s, ids) {
    if (!Array.isArray(ids)) return s;
    const t = clone(s); t.explore.recs = [...new Set(ids.map(x => isObj(x) ? x.id : x).filter(id => roleKnown(t, id)))].slice(0, LIMITS.roles);
    return t;
  }

  function writing(s, p) {
    if (s.phase !== "writing" || !isObj(p)) return s;
    const t = clone(s), w = t.writing;
    if (STAGES.includes(p.stage) && p.stage !== "done") w.stage = p.stage;
    if (p.fail === null || FAILS.includes(p.fail)) w.fail = p.fail;
    if (p.facts === null) w.facts = null; else if (isObj(p.facts)) w.facts = cleanFacts(p.facts);
    return t;
  }
  function ready(s, r) {
    if (s.phase !== "writing" || !isObj(r)) return s;
    const t = clone(s);
    t.phase = "ready"; t.writing = { ...t.writing, stage: "done", fail: null };
    t.ready = cleanReady(r);
    return t;
  }
  // the rewrite's wait (CONFIG.REWRITE_THREAD_WAIT_ENABLED, 2026-12-07): a ready thread as it reads while it writes
  // again ("These don't suit me"), for its writing message alone; the answers as they stand, the projects page's
  // progress (writing()'s shape). Never stored: the thread kept stays ready. null for a thread that is not ready.
  function rewriting(s, p) {
    if (!s || s.phase !== "ready" || !complete(s)) return null;
    const t = clone(s); t.phase = "writing"; t.ready = null; t.writing = { stage: "queued", fail: null, facts: null };
    return writing(t, isObj(p) ? p : {});
  }
  // the writing message's items alone (the message and its "While you wait" card), as view() draws them
  const writingItems = s => s && s.phase === "writing" ? view(s).items.filter(it => it.step === "writing") : [];
  const cleanFacts = f => isObj(f) ? { open: Number.isInteger(f.open) && f.open > 0 ? f.open : null, employers: Number.isInteger(f.employers) && f.employers > 0 ? f.employers : null, top: Array.isArray(f.top) ? f.top.filter(x => typeof x === "string" && x.trim()).slice(0, 2).map(x => x.trim().slice(0, 120)) : [] } : null;
  const cleanReady = r => ({ cards: (Array.isArray(r.cards) ? r.cards : []).filter(c => isObj(c) && typeof c.title === "string" && c.title.trim()).slice(0, 3).map(c => ({ title: c.title.trim().slice(0, 200), level: c.level === "intermediate" ? "intermediate" : "beginner" })), seconds: Number.isInteger(r.seconds) && r.seconds >= 0 ? r.seconds : null });

  // one act descriptor from view() to the function it names; an `ext` act is the caller's own and comes back unchanged
  function act(s, a) {
    if (!isObj(a) || a.ext) return s;
    const F = { answer, skip, add, remove, set, change, cancel, send, draft, unsplit };
    const f = F[a.fn]; if (!f) return s;
    if (a.fn === "cancel") return cancel(s);
    if (a.fn === "unsplit") return unsplit(s);
    if (a.fn === "send" || a.fn === "draft") return f(s, a.value);
    return f(s, a.step, a.value);
  }

  // ---------- the fields and the closest roles, from deps ----------
  function fieldsOf(s) {
    const d = depsOf(s);
    if (Array.isArray(d.fields)) return d.fields.filter(f => isObj(f) && typeof f.id === "string").map(f => ({ id: f.id, label: str(f.label) || f.id, open: Number.isFinite(f.open) ? f.open : null, roles: (rolesOf(s) || []).filter(r => r.field === f.id) }));
    const by = new Map();
    for (const r of rolesOf(s) || []) {
      if (!r.field) continue;
      const f = by.get(r.field) || { id: r.field, label: r.fieldLabel || r.field, open: null, roles: [] };
      f.roles.push(r); if (Number.isFinite(r.nOpen)) f.open = (f.open || 0) + r.nOpen;
      by.set(r.field, f);
    }
    return [...by.values()];
  }
  function searchIds(s, q) {
    const fn = depsOf(s).search;
    const run = x => { try { return (fn ? fn(x) || [] : []).map(r => isObj(r) ? r.id : r).filter(id => roleKnown(s, id)); } catch { return []; } };
    let ids = run(q);
    if (!ids.length && ownWords(q) !== q) ids = run(ownWords(q));
    if (!ids.length) {   // word by word, the roles most words find first
      const stop = new Set(["the", "and", "for", "with", "role", "roles", "job", "jobs", "startup", "company", "work"]);
      const cnt = new Map();
      norm(q).split(" ").filter(w => w.length >= 3 && !stop.has(w)).forEach(w => run(w).forEach((id, i) => cnt.set(id, (cnt.get(id) || 0) + 10 - Math.min(i, 9))));
      ids = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    }
    return [...new Set(ids)];
  }
  const closestIds = s => (s.explore.closest || searchIds(s, s.explore.q)).slice(0, LIMITS.roles);
  function recIds(s) {
    if (s.explore.recs) return s.explore.recs;
    const fn = depsOf(s).recommend, r = s.answers.resume;
    if (!fn || !r) return null;
    try { return (fn(r.text) || []).map(x => isObj(x) ? x.id : x).filter(id => roleKnown(s, id)).slice(0, LIMITS.roles); } catch { return null; }
  }

  // ---------- the view ----------
  const L = (key, vars, tone) => { const path = key.split("."); let v = COPY; for (const p of path) v = v == null ? v : v[p]; return { key, text: fill(v, vars), ...(tone ? { tone } : {}) }; };
  const T = (key, vars) => L(key, vars).text;
  function errorText(e) {
    if (!e) return null;
    const key = e.key, path = key.split("."); let v = COPY; for (const p of path) v = v == null ? v : v[p];
    return typeof v === "string" ? fill(v, e.vars) : null;
  }
  function meText(s, step) {
    const A = s.answers, st = s.status[step];
    if (st === "skipped") return T("thread.none");
    if (step === "role") return A.role ? A.role.label || roleName(s, A.role.id) : "";
    if (step === "companies") return A.companies.join(", ");
    if (step === "resume") return A.resume ? A.resume.kind === "paste" ? T("resume.pasted") : A.resume.name || T("resume.pasted") : "";
    // a link is listed once it was read: one that failed (or is still being read) is not an answer and is never sent
    if (step === "extras") { const xs = A.extras.items.filter(i => i.kind !== "link" || i.status === "read").map(i => i.kind === "link" ? i.name || linkShown(i.url) : i.name); if (A.extras.notes) xs.push(T("extras.notes")); return xs.length || !A.extras.items.length ? xs.join(", ") : T("thread.none"); }
    if (step === "code") return A.code ? COPY.code.options[A.code] : "";
    if (step === "tools") {
      const names = toolNames(s), tn = A.tools.try_new;
      if (!names.length) return tn === true ? T("tools.meYesOnly") : tn === false ? T("tools.meNoOnly") : T("thread.none");
      return tn === true ? T("tools.meYes", { names: names.join(", ") }) : tn === false ? T("tools.meNo", { names: names.join(", ") }) : names.join(", ");
    }
    if (step === "share") return A.share ? COPY.share.options[A.share] : "";
    if (step === "email") return A.email;
    return "";
  }
  const toolNames = s => [...s.answers.tools.picked.map(toolLabel).filter(Boolean), ...s.answers.tools.own];
  function composerOf(s, cur) {
    const go = { fn: "send" };
    switch (cur) {
      case "role": return { step: "role", accepts: true, multiline: false, placeholder: T("role.placeholder"), placeholderKey: "role.placeholder", maxLength: LIMITS.query, enter: go, button: { label: T("role.send"), key: "role.send", act: go } };
      case "companies": { const full = s.answers.companies.length >= maxCos(s); return { step: cur, accepts: !full, multiline: false, placeholder: T("companies.placeholder"), placeholderKey: "companies.placeholder", maxLength: LIMITS.company, enter: go, button: { label: T("companies.next"), key: "companies.next", act: { fn: "answer", step: cur } } }; }
      case "resume": return { step: cur, accepts: true, multiline: true, placeholder: T("resume.placeholder"), placeholderKey: "resume.placeholder", maxLength: depsOf(s).resumeCut ? LIMITS.paste : LIMITS.text, minLength: LIMITS.minText, enter: null, button: { label: T("resume.next"), key: "resume.next", act: go } };
      case "extras": return { step: cur, accepts: true, multiline: true, placeholder: T("extras.placeholder"), placeholderKey: "extras.placeholder", maxLength: LIMITS.notes, enter: null, button: { label: T("extras.next"), key: "extras.next", act: go } };
      case "code": case "share": return { step: cur, accepts: false, multiline: false, placeholder: "", placeholderKey: null, maxLength: 0, enter: null, button: null };
      case "tools": return { step: cur, accepts: true, multiline: false, placeholder: T("tools.placeholder"), placeholderKey: "tools.placeholder", maxLength: LIMITS.tool, enter: go, button: { label: T("tools.next"), key: "tools.next", act: { fn: "answer", step: cur } } };
      case "email": return { step: cur, accepts: true, multiline: false, kind: "email", placeholder: T("email.placeholder"), placeholderKey: "email.placeholder", maxLength: LIMITS.email, enter: go, button: { label: T("email.write"), key: "email.write", act: go } };
      default: return null;
    }
  }
  function view(s) {
    const cur = currentStep(s), intake = s.phase === "intake", editable = intake || failedWrite(s), items = [];
    let n = 0;
    const id = (step, kind) => `${step}:${kind}:${n++}`;
    const bot = (step, lines, controls, active) => items.push({ id: id(step, "bot"), kind: "bot", step, lines, controls: controls || [], active: !!active });
    const me = (step, text, changeable) => items.push({ id: id(step, "me"), kind: "me", step, text, changeable: !!changeable && editable, act: changeable && editable ? { fn: "change", step } : null });
    const answered = st => done(s, st) && s.changing !== st;
    const shown = st => done(s, st) || st === cur;
    const chipsOf = (step, opts, fn) => ({ type: "chips", options: opts.map(([value, label, on]) => ({ value, label, on: !!on, act: { fn: fn || "answer", step, value } })) });

    if (intake && Object.keys(s.status).length) items.push({ id: id("thread", "note"), kind: "note", step: null, lines: [L("thread.earlier", null, "small")], controls: [], active: false });
    bot("greeting", [L("greeting")]);

    // ----- role -----
    const E = s.explore, A = s.answers, roleCur = roleOpen(s);
    const chips = ROLE_CHIPS.filter(x => !rolesOf(s) || roleOf(s, x)).map(x => [x, roleName(s, x), A.role && A.role.id === x]);
    bot("role", [L("role.q"), L("role.lead", null, "muted")], [{ type: "label", text: T("role.common") }, chipsOf("role", chips), { type: "link", label: T("role.notSure"), act: { fn: "answer", step: "role", value: { notSure: true } } }], roleCur && !E.notSure && !E.q);
    if (E.notSure) {
      me("role", T("role.notSureMe"), false);
      bot("role", [L("notsure.lead")], [{ type: "cards", options: [
        { value: "resume", title: T("notsure.resume"), body: T("notsure.resumeBody"), on: E.way === "resume", act: { fn: "set", step: "role", value: { way: "resume" } } },
        { value: "explore", title: T("notsure.explore"), body: T("notsure.exploreBody"), on: E.way === "explore", act: { fn: "set", step: "role", value: { way: "explore" } } }] }], roleCur && !E.q && E.way !== "resume");
      if (E.way === "resume" && !E.q) {
        resumeItems(true);
        if (done(s, "resume")) {
          const recs = recIds(s);
          if (recs && recs.length) bot("role", [L("notsure.recs")], [chipsOf("role", recs.map(x => [x, roleName(s, x), A.role && A.role.id === x]))], roleCur && cur === "role");
          else if (!recs) items.push({ id: id("role", "module"), kind: "module", step: "role", module: "waiting", lines: [L("notsure.reading", null, "muted")], controls: [], active: false });
        }
      }
    }
    // a kept role (the person's own words, the "Keep" chip): with deps.polish (UAT_POLISH_ENABLED, 2026-12-07) the words
    // show once, as the answer with its Change (the closest roles' message quotes what was typed); off, the typed words
    // and then the answer again, as before
    const keptOnce = !!depsOf(s).polish && !!E.q && answered("role") && !!(A.role && A.role.label);
    if (E.q) {
      if (!keptOnce) me("role", E.q, false);
      const ids = closestIds(s), words = ownWords(E.q), fs = fieldsOf(s);
      const near = [...new Set(ids.map(x => (roleOf(s, x) || {}).field).filter(Boolean))];
      const top = (near.length ? near.map(f => fs.find(x => x.id === f)).filter(Boolean) : fs.slice().sort((a, b) => (b.open || 0) - (a.open || 0))).slice(0, LIMITS.fields);
      const fieldCard = f => { const names = f.roles.map(r => r.name || r.label); return { value: f.id, title: f.label, body: names.length > 3 ? T("closest.fieldRoles", { names: names.slice(0, 3).join(" · "), n: names.length - 3 }) : names.join(" · "), meta: f.open != null ? T("closest.open", { n: fmt(f.open) }) : "", on: E.field === f.id, act: { fn: "set", step: "role", value: { field: f.id } } }; };
      const controls = [];
      if (ids.length) controls.push(chipsOf("role", [...ids.map(x => [x, roleName(s, x), A.role && A.role.id === x && !A.role.label]), [{ id: ids[0], label: words }, T("closest.keep", { words }), A.role && !!A.role.label]]));
      controls.push({ type: "label", text: T("closest.byField") }, { type: "cards", options: (E.all ? fs : top).map(fieldCard) });
      if (!E.all && fs.length > top.length) controls.push({ type: "link", label: T("closest.all", { n: fs.length }), act: { fn: "set", step: "role", value: { all: true } } });
      bot("role", [ids.length ? L("closest.lead", { words }) : L("closest.none", { words })], controls, roleCur && !E.field);
      if (E.field) { const f = fs.find(x => x.id === E.field); if (f) items.push({ id: id("role", "module"), kind: "module", step: "role", module: "field", lines: [{ key: null, text: f.label, tone: "label" }], controls: [chipsOf("role", f.roles.map(r => [r.id, r.name || r.label, A.role && A.role.id === r.id]))], active: roleCur }); }
    }
    if (answered("role")) me("role", meText(s, "role"), true);

    // ----- the rest, in order; a step is drawn once answered, or when it is asked -----
    function resumeItems(inRole) {
      const active = cur === "resume";
      bot("resume", [L("resume.q"), L("resume.lead", null, "muted")], [
        { type: "file", label: T("resume.choose"), hint: T("resume.drop"), act: { ext: "chooseResume" } },
        { type: "fold", summary: T("resume.fold"), lead: T("resume.foldLead"), placeholder: T("resume.placeholder"), aria: T("resume.aria"), draft: "resume", act: { ext: "resumeShot" } }], active);
      if (answered("resume")) me("resume", meText(s, "resume"), true);
      // a resume over the cap (deps.resumeCut): one line under the answer, how many of its words were read; no step
      const R = A.resume;
      if (answered("resume") && R && R.total > LIMITS.text && depsOf(s).resumeCut) bot("resume", [{ key: "front.resume.cut", text: fill(Copy.map.front.resume.cut, { read: fmt(wordsOf(R.text)), total: fmt(R.words) }) }]);
      return inRole;
    }
    const inRoleResume = E.notSure && E.way === "resume" && !E.q;
    for (const st of stepsOf(s).slice(1)) {
      if (!shown(st)) continue;
      const active = st === cur;
      if (st === "companies") {
        const xs = A.companies, max = maxCos(s), left = max - xs.length;
        bot(st, [L("companies.q"), L("companies.lead", null, "muted")], [
          { type: "chips", options: xs.map(c => ({ value: c, label: c, on: true, remove: T("companies.remove", { company: c }), act: { fn: "remove", step: st, value: c } })) },
          { type: "text", tone: "small", text: max === 1 ? "" : left === 0 ? T("companies.full", { max }) : left === 1 ? T("companies.moreOne") : xs.length ? T("companies.more", { n: left }) : "" },
          // several typed in one entry (deps.companySplit): what was done, and a name split on "and" alone can be kept whole
          ...(active && s.note && s.note.step === st ? [{ type: "text", tone: "small", key: s.note.key, text: T(s.note.key, s.note.vars) }, ...(s.note.whole ? [{ type: "link", label: T("companies.keepOne", { text: s.note.whole }), act: { fn: "unsplit", step: st } }] : [])] : [])], active);
      } else if (st === "resume") {
        if (inRoleResume) continue;
        resumeItems(false); continue;
      } else if (st === "extras") {
        const list = A.extras.items.map(i => i.kind === "link"
          ? { id: i.id, label: i.name || linkShown(i.url), sub: i.status === "reading" ? T("extras.reading", { name: linkShown(i.url) }) : i.status === "failed" ? T("extras.linkFailed") : T("extras.chars", { chars: fmt(i.text.length) }), failed: i.status === "failed",
            remove: T("extras.removeAria", { name: linkShown(i.url) }), act: { fn: "remove", step: st, value: i.id }, actions: i.status === "failed" ? [{ label: T("extras.addShot"), act: { ext: "addScreenshot", id: i.id } }, { label: T("extras.remove"), act: { fn: "remove", step: st, value: i.id } }] : [] }
          : { id: i.id, label: i.name, sub: T("extras.chars", { chars: fmt(i.text.length) }), failed: false, remove: T("extras.removeAria", { name: i.name }), act: { fn: "remove", step: st, value: i.id }, actions: [] });
        bot(st, [L("extras.q"), L("extras.lead", null, "muted")], [
          { type: "card", text: T("extras.promptLead"), button: { label: T("extras.copy"), kind: "primary", act: { ext: "copyPrompt", promptRef: "map.front.extras.prompt" } } },
          { type: "text", tone: "muted", text: T("extras.also") },
          { type: "buttons", options: [{ label: T("extras.addFiles"), act: { ext: "addFiles" }, disabled: A.extras.items.length >= LIMITS.items }, { label: T("extras.addLink"), act: { ext: "addLink" }, disabled: A.extras.items.length >= LIMITS.items }] },
          { type: "list", items: list },
          ...(A.extras.items.length >= LIMITS.items ? [{ type: "text", tone: "small", text: T("extras.full", { max: LIMITS.items }) }] : []),
          // what a write sends is cut (deps.resumeCut): an item over its cap, or the notes and items joined over the writer's
          ...(depsOf(s).resumeCut && extrasCut(s) ? [{ type: "text", tone: "small", key: "front.extras.cut", text: fill(Copy.map.front.extras.cut, { cap: fmt(LIMITS.extras) }) }] : [])], active);
      } else if (st === "code") {
        bot(st, [L("code.q")], [chipsOf(st, TECH.map(x => [x, COPY.code.options[x], A.code === x]))], active);
      } else if (st === "tools") {
        const tl = A.tools;
        bot(st, [L("tools.q"), L("tools.lead", null, "muted")], [
          { type: "chips", multi: true, options: [...TOOLS.map(([v, l]) => ({ value: v, label: l, on: tl.picked.includes(v), act: { fn: "set", step: st, value: { toggle: v } } })), ...tl.own.map(o => ({ value: o, label: o, on: true, remove: T("tools.remove", { name: o }), act: { fn: "remove", step: st, value: o } }))] },
          { type: "label", text: T("tools.tryNew") },
          { type: "chips", options: [{ value: true, label: T("tools.yes"), on: tl.try_new === true, act: { fn: "set", step: st, value: { try_new: tl.try_new === true ? null : true } } }, { value: false, label: T("tools.no"), on: tl.try_new === false, act: { fn: "set", step: st, value: { try_new: tl.try_new === false ? null : false } } }] }], active);
      } else if (st === "share") {
        bot(st, [L("share.q")], [chipsOf(st, SHARE.map(x => [x, COPY.share.options[x], A.share === x]))], active);
      } else if (st === "email") {
        bot(st, [L("email.q")], [], active);
      }
      if (answered(st)) me(st, meText(s, st), true);
    }

    // ----- the write -----
    if (s.phase !== "intake") {
      const W = s.writing || { stage: "queued", fail: null, facts: null }, F = W.facts || {}, rn = roleName(s, A.role.id), cos = A.companies;
      const order = ["read", ...(cos.length ? ["company"] : []), "write", "check"];
      const at = W.stage === "done" ? order.length : Math.max(0, order.indexOf(W.stage === "queued" ? "read" : W.stage));
      const rowText = k => k === "read" ? (F.open ? T("writing.read", { n: fmt(F.open), role: rn }) : T("writing.readBare", { role: rn })) : k === "company" ? T("writing.company", { companies: andList(cos) }) : T("writing." + k);
      const rows = order.map((k, i) => { const status = i < at ? "done" : i === at ? "now" : "next"; return { key: k, text: rowText(k), status, statusText: T("writing." + status) }; });
      if (s.phase === "writing") {
        const ctr = [{ type: "steps", summary: T("writing.doing"), open: true, rows }];
        const rk = refusedOf(W.fail);
        if (rk) ctr.push({ type: "text", tone: "error", key: "front.refused." + rk, text: Copy.map.front.refused[rk] });
        else if (W.fail) ctr.push({ type: "text", tone: "error", key: "writing." + W.fail, text: T("writing." + W.fail) }, { type: "buttons", options: [{ label: T("writing.retry"), kind: "primary", act: { ext: "retry" } }] });
        bot("writing", [L("writing.title"), L("writing.lead", null, "muted")], ctr, true);
        if (W.facts && !W.fail) {
          const stats = [...(F.open ? [{ value: fmt(F.open), label: T("wait.open", { role: rn }) }] : []), ...(F.employers ? [{ value: fmt(F.employers), label: T("wait.employers") }] : [])];
          items.push({ id: id("writing", "module"), kind: "module", step: "writing", module: "wait", title: T("wait.title"), lines: [], controls: [
            ...(stats.length ? [{ type: "stats", items: stats }] : []),
            ...(F.top && F.top.length ? [{ type: "text", strong: T("wait.most"), text: F.top.map(x => x.replace(/\.$/, "") + ".").join(" ") }] : []),
            { type: "text", text: cos.length ? T("wait.network", { company: andList(cos) }) : T("wait.networkBare") },
            { type: "buttons", options: [{ label: T("wait.browse"), act: { ext: "browseRoles", newTab: true } }, { label: T("wait.meet"), act: { ext: "whoToMeet", newTab: true } }] },
            { type: "text", tone: "small", text: T("wait.foot") }], active: false });
        }
      } else {
        const R = s.ready || { cards: [], seconds: null };
        bot("ready", [], [{ type: "steps", summary: R.seconds != null ? T("ready.wrote", { time: duration(R.seconds) }) : T("writing.doing"), open: false, rows }], false);
        const head = cos.length ? T("ready.headCompany", { role: A.role.label || rn, company: cos.join(", ") }) : T("ready.head", { role: A.role.label || rn });
        bot("ready", [L("ready.title")], [{ type: "card", head, list: R.cards.map(c => ({ tag: T(c.level === "intermediate" ? "ready.stretch" : "ready.quick"), title: c.title })), button: { label: T("ready.see"), kind: "primary", act: { ext: "seeProjects" } } }, { type: "text", tone: "muted", text: T("ready.foot") }], true);
      }
    }
    const composer = intake ? composerOf(s, cur) : null;
    if (composer) composer.value = str(s.drafts[cur]);
    const err = s.error ? { step: s.error.step, key: s.error.key, text: errorText(s.error) } : null;
    return { items, current: cur, composer, error: err, go: s.phase === "writing" && !!s.writing && s.writing.stage === "queued", complete: complete(s), changing: s.changing };
  }
  function duration(sec) {
    const m = Math.floor(sec / 60), r = sec % 60, R = COPY.ready;
    const mm = m === 1 ? R.minute : fill(R.minutes, { n: m }), ss = r === 1 ? R.second : fill(R.seconds, { n: r });
    return m && r ? `${mm} ${ss}` : m ? mm : ss;
  }

  // ---------- today's shapes: open.flow, and the body writeOpen sends ----------
  function flow(s) {
    const A = s.answers, names = toolNames(s);
    const share = A.share;
    const out = {
      roles: A.role ? [A.role.id] : [], tech: A.code || null, tools: {}, own_tools: names.join(", ").slice(0, LIMITS.ownTools), try_new: A.tools.try_new,
      places: share === "linkedin" ? ["linkedin"] : share === "github" ? ["github_pages"] : share === "own_site" || share === "pdf" ? [] : null,
      own_places: share === "pdf" ? COPY.share.options.pdf.slice(0, LIMITS.ownPlaces) : "",
      portfolio: { has: share === "own_site" ? true : null, host: null, note: "" },
      email: sessionEmail(s) || A.email || "", posting: "", jobs: [],
    };
    if (A.companies.length) out.company = A.companies[0];   // today's find() reads one company (app.js:3150)
    return out;
  }
  // Routes.OpenFlow.answers without the kit (app.js:544): pass opts.answers for the field's own places and kinds
  const mirrorAnswers = (f, places) => ({ tech: f.tech, tools: {}, own_tools: f.own_tools.trim(), try_new: f.try_new, places: Array.isArray(f.places) ? f.places.slice() : places.slice(), own_places: f.own_places.trim(), portfolio: { host: null, note: f.portfolio.has ? f.portfolio.note.trim() : "" } });
  function payload(s, opts) {
    const o = opts || {};
    if (!complete(s)) return null;
    const A = s.answers, f = flow(s);
    const body = { email: f.email, text: A.resume.text, roles: f.roles, posting: "", answers: typeof o.answers === "function" ? o.answers(f) : mirrorAnswers(f, Array.isArray(o.defaultPlaces) ? o.defaultPlaces : ["linkedin"]) };
    const ex = clipExtras(extrasParts(A.extras.notes, A)).text;
    if (ex) body.extras = ex;
    if (A.companies.length) body.companies = A.companies.slice();
    const names = toolNames(s); if (names.length) body.tools = names;
    if (A.share) body.share = A.share;
    if (A.role.label) body.role_label = A.role.label;
    return body;
  }

  // a ready thread with some answers replaced (the answers' sidebar, CONFIG.ANSWERS_SIDEBAR_ENABLED, 2026-12-08): each
  // given step's answer as given (read as restore reads a kept one), the optional steps done or skipped by what they now
  // hold, the thread still ready; `ready` ({ cards, seconds }) the new set's titles once written. An answer that does not
  // hold, or a thread that is not ready, gives the thread back unchanged
  function amend(s, answers, rdy) {
    if (!s || s.phase !== "ready") return s;
    const o = serialize(s), a = { ...o.answers, ...(isObj(answers) ? answers : {}) }, st = { ...o.status };
    if (Array.isArray(a.companies)) st.companies = a.companies.length ? "done" : "skipped";
    if (isObj(a.extras)) st.extras = str(a.extras.notes).trim() || (a.extras.items || []).length ? "done" : "skipped";
    if (isObj(a.tools)) st.tools = (a.tools.picked || []).length || (a.tools.own || []).length || a.tools.try_new === true || a.tools.try_new === false ? "done" : "skipped";
    if ("share" in (answers || {})) st.share = a.share ? "done" : "skipped";
    // another role: the not-sure path that led to the old one goes with it
    const ex = isObj(a.role) && isObj(o.answers.role) && a.role.id !== o.answers.role.id ? emptyExplore() : o.explore;
    const t = restore({ ...o, answers: a, status: st, explore: ex, ...(isObj(rdy) ? { ready: rdy } : {}) }, depsOf(s));
    return t.phase === "ready" ? t : s;
  }

  // ---------- storage ----------
  const serialize = s => JSON.parse(JSON.stringify(s));
  function restore(raw, deps) {
    let o = raw;
    try { if (typeof o === "string") o = JSON.parse(o); } catch { o = null; }
    const t = fresh(deps);
    if (!isObj(o) || o.v !== VERSION || o.kind !== KIND) return t;
    try {
      const a = isObj(o.answers) ? o.answers : {}, st = isObj(o.status) ? o.status : {};
      const ok = {};
      // role
      if (isObj(a.role) && roleKnown(t, a.role.id)) { t.answers.role = { id: a.role.id }; if (typeof a.role.label === "string" && a.role.label.trim()) t.answers.role.label = a.role.label.trim().slice(0, LIMITS.label); ok.role = true; }
      // companies
      if (Array.isArray(a.companies) && a.companies.length <= LIMITS.companies && a.companies.every(c => typeof c === "string" && c.trim() && c.trim().length <= LIMITS.company)) { t.answers.companies = a.companies.map(c => c.replace(/\s+/g, " ").trim()).filter((c, i, xs) => xs.findIndex(x => norm(x) === norm(c)) === i); ok.companies = true; }
      // resume
      if (isObj(a.resume) && RESUME_KINDS.includes(a.resume.kind) && typeof a.resume.text === "string" && !validate("resume", a.resume.text, a.resume.kind)) {
        // the length in all: the text's own when it is over the cap (a resume seeded from the site's), else the kept one
        const full = a.resume.text.trim(), kept = Number.isInteger(a.resume.total) && a.resume.total > LIMITS.text && Number.isInteger(a.resume.words) && a.resume.words > 0 ? { total: a.resume.total, words: a.resume.words } : {};
        t.answers.resume = { kind: a.resume.kind, name: str(a.resume.name).slice(0, LIMITS.name), text: keptText(t, full), ...(full.length > LIMITS.text ? cutOf(full) : kept) }; ok.resume = true;
      }
      // extras
      if (isObj(a.extras)) {
        const items = [];
        for (const i of Array.isArray(a.extras.items) ? a.extras.items.slice(0, LIMITS.items) : []) {
          if (!isObj(i) || !Number.isInteger(i.id) || i.id < 1 || items.some(x => x.id === i.id) || !ITEM_KINDS.includes(i.kind)) continue;
          if (i.kind === "link") { if (typeof i.url === "string" && URL_RE.test(i.url) && i.url.length <= LIMITS.url && ["reading", "read", "failed"].includes(i.status)) items.push({ id: i.id, kind: "link", url: i.url, status: i.status === "reading" || (i.status === "read" && !str(i.text).trim()) ? "failed" : i.status, text: i.status === "read" ? str(i.text).slice(0, LIMITS.itemText) : "", ...(i.status === "read" && typeof i.name === "string" && i.name.trim() ? { name: i.name.trim().slice(0, LIMITS.name) } : {}), ...(i.status === "read" && (i.cut === true || str(i.text).length > LIMITS.itemText) ? { cut: true } : {}) }); }
          else if (typeof i.text === "string" && i.text.trim()) items.push({ id: i.id, kind: i.kind, name: str(i.name).slice(0, LIMITS.name), text: i.text.slice(0, LIMITS.itemText), ...(i.cut === true || i.text.length > LIMITS.itemText ? { cut: true } : {}) });
        }
        t.answers.extras = { notes: str(a.extras.notes).slice(0, LIMITS.notes), items }; ok.extras = true;
      }
      if (TECH.includes(a.code)) { t.answers.code = a.code; ok.code = true; }
      if (isObj(a.tools)) {
        const picked = Array.isArray(a.tools.picked) ? TOOLS.map(x => x[0]).filter(id => a.tools.picked.includes(id)) : [];
        const own = Array.isArray(a.tools.own) ? [...new Set(a.tools.own.filter(x => typeof x === "string" && x.trim()).map(x => x.trim().slice(0, LIMITS.tool)))].slice(0, 20) : [];
        t.answers.tools = { picked, own, try_new: a.tools.try_new === true || a.tools.try_new === false ? a.tools.try_new : null }; ok.tools = true;
      }
      if (SHARE.includes(a.share)) { t.answers.share = a.share; ok.share = true; }
      if (typeof a.email === "string" && emailOk(a.email)) { t.answers.email = a.email.trim(); ok.email = true; }
      // a step counts as answered only with an answer that holds; a skipped optional step needs none
      for (const k of STEPS) {
        if (st[k] === "done" && ok[k] && (k !== "companies" || t.answers.companies.length) && (k !== "role" || t.answers.role) && (k !== "resume" || t.answers.resume) && (k !== "code" || t.answers.code) && (k !== "share" || t.answers.share) && (k !== "email" || t.answers.email)) t.status[k] = "done";
        else if (st[k] === "skipped" && OPTIONAL.includes(k)) { t.status[k] = "skipped"; t.answers[k] = emptyAnswers()[k]; }
      }
      // the not-sure path
      if (isObj(o.explore)) {
        const e = o.explore;
        t.explore = { notSure: e.notSure === true, way: e.way === "resume" || e.way === "explore" ? e.way : null, q: str(e.q).slice(0, LIMITS.query), field: typeof e.field === "string" && fieldsOf(t).some(f => f.id === e.field) ? e.field : null, all: e.all === true,
          closest: Array.isArray(e.closest) ? e.closest.filter(x => roleKnown(t, x)).slice(0, LIMITS.roles) : null, recs: Array.isArray(e.recs) ? e.recs.filter(x => roleKnown(t, x)).slice(0, LIMITS.roles) : null };
      }
      // the unsent text in the box, per step, each to its step's cap
      if (isObj(o.drafts)) for (const [k, v] of Object.entries(o.drafts)) { const c = composerOf(t, k); if (STEPS.includes(k) && typeof v === "string" && c && c.maxLength) t.drafts[k] = v.slice(0, c.maxLength); }
      t.seq = Math.max(Number.isInteger(o.seq) && o.seq >= 0 ? o.seq : 0, ...t.answers.extras.items.map(i => i.id));
      // a change under way: the step must be answered, and what it held before must be readable
      if (typeof o.changing === "string" && t.status[o.changing] && isObj(o.before) && o.before.step === o.changing && (o.before.status === "done" || o.before.status === "skipped")) {
        const before = restore({ v: VERSION, kind: KIND, answers: { [o.changing]: o.before.answer }, status: { [o.changing]: o.before.status } }, deps);
        if (before.status[o.changing]) {
          t.changing = o.changing;
          t.before = { step: o.changing, answer: before.answers[o.changing], status: before.status[o.changing], ...(o.changing === "role" && isObj(o.before.explore) ? { explore: restore({ v: VERSION, kind: KIND, explore: o.before.explore }, deps).explore } : {}) };
        }
      }
      if (isObj(o.error) && typeof o.error.key === "string" && (o.error.step === null || typeof o.error.step === "string")) t.error = { step: o.error.step, key: o.error.key, ...(isObj(o.error.vars) ? { vars: o.error.vars } : {}) };
      // the write: only with every step answered
      if ((o.phase === "writing" || o.phase === "ready") && complete(t) && !t.changing) {
        const w = isObj(o.writing) ? o.writing : {};
        t.phase = o.phase;
        t.writing = { stage: STAGES.includes(w.stage) ? w.stage : "queued", fail: FAILS.includes(w.fail) && w.fail !== "refused_other" ? w.fail : null, facts: w.facts == null ? null : cleanFacts(w.facts) };
        if (t.phase === "writing" && t.writing.stage === "done") t.writing.stage = "check";
        if (o.phase === "ready") { if (isObj(o.ready)) { t.ready = cleanReady(o.ready); t.writing.stage = "done"; t.writing.fail = null; } else { t.phase = "writing"; t.writing.stage = "queued"; } }
      } else if (complete(t) && !t.changing) { t.phase = "writing"; t.writing = { stage: "queued", fail: null, facts: null }; }
    } catch { return fresh(deps); }
    return t;
  }

  return { create, view, act, answer, send, add, remove, set, update, skip, change, cancel, draft, closest, suggest, writing, ready, rewriting, writingItems, serialize, restore, flow, payload, validate, wordCut, splitCompanies, unsplit, amend,
    current: currentStep, complete, COPY, SOURCES, LIMITS, STEPS, OPTIONAL, INVALIDATES, TECH, TOOLS, SHARE, ROLE_CHIPS, KEY, VERSION, FAILS, REFUSED, fill, ownWords, emailOk };
});
