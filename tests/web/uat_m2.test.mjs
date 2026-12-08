// The owner's run-through of 2026-12-06, milestone 2: five flags in web/config.js, each with today's screen as its
// fallback. RIGHT_SIDEBAR_ENABLED (the door's examples and home's Explore in the right sidebar), PROJECT_SETS_ENABLED
// (every write a set kept in this browser), BUILD_GUIDE_ENABLED (Build as the mock; the guide's part for an assistant),
// SHARE_PROMPTS_ENABLED (Share as the mock: places, two prompts, tips) and OPEN_ADJUST_ENABLED (one card rewritten; off
// on this branch, read by /api/open too). The screens sit inside app.js, which node does not draw, so each switch is held
// by its source; the pure parts (Quests' sets, the copy) are called. The guide and the prompts are
// tests/web/project_guide.test.mjs's; the screens in a browser are tests/ui/uat_m2.spec.mjs's.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";
import { checkAll, strings } from "../../evals/copy_lib.mjs";

const Copy = require(path.join(web, "copy.js"));
const Q = require(path.join(web, "quests.js"));
const API = require(path.join(web, "api", "open.js"));
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
const css = fs.readFileSync(path.join(web, "style.css"), "utf8");
const fn = (name, end) => app.slice(app.indexOf(name), end ? app.indexOf(end, app.indexOf(name)) : undefined);

test("config.js: the five flags are plain booleans, all five on, each under its comment", () => {
  for (const k of ["RIGHT_SIDEBAR_ENABLED", "PROJECT_SETS_ENABLED", "BUILD_GUIDE_ENABLED", "SHARE_PROMPTS_ENABLED"]) assert.match(cfg, new RegExp(`\\n  // [^\\n]*\\n(?:  //[^\\n]*\\n)*  ${k}: true,\\n`), k);
  assert.match(cfg, /\n  OPEN_ADJUST_ENABLED: true,\n/);
  assert.match(cfg, /The function reads this same line and answers 404 while it is off/);
  // the server reads the same line: on in the file, so mode "adjust" is served; the line off is 404 off
  const f = path.join(fs.mkdtempSync(path.join(require("os").tmpdir(), "m2-")), "config.js");
  fs.writeFileSync(f, cfg); assert.equal(API.flags(f).adjust, true);
  fs.writeFileSync(f, cfg.replace("OPEN_ADJUST_ENABLED: true", "OPEN_ADJUST_ENABLED: false")); assert.equal(API.flags(f).adjust, false);
});

test("each flag needs the front door and reads its own key; the adjust needs the sidebar", () => {
  assert.match(app, /const sidebarOn = \(\) => frontDoorOn\(\) && cfgOn\("RIGHT_SIDEBAR_ENABLED"\) && !!window\.Sidebar;/);
  assert.match(app, /const setsOn = \(\) => frontDoorOn\(\) && cfgOn\("PROJECT_SETS_ENABLED"\);/);
  assert.match(app, /const buildGuideOn = \(\) => frontDoorOn\(\) && partsOn\(\) && cfgOn\("BUILD_GUIDE_ENABLED"\);/);
  assert.match(app, /const sharePromptsOn = \(\) => frontDoorOn\(\) && partsOn\(\) && cfgOn\("SHARE_PROMPTS_ENABLED"\);/);
  assert.match(app, /const adjustOn = \(\) => sidebarOn\(\) && cfgOn\("OPEN_ADJUST_ENABLED"\);/);
});

test("RIGHT_SIDEBAR_ENABLED: on, the door's cards and home's Explore open UI.sidebar through window.Sidebar; off, the <details> and Pick this one as before", () => {
  const shelf = fn("function shelfHtml(", "async function openForm(");
  assert.match(shelf, /const side = !!door && sidebarOn\(\);/, "the door's shelf only (question 1's shelf keeps its <details>)");
  assert.match(shelf, /\$\{side \? `<div class="pj-ex-grid">\$\{xs\.map\(sideCard\)\.join\(""\)\}<\/div>` : xs\.map\(card\)\.join\(""\)\}/, "off: the cards of before");
  assert.match(shelf, /UI\.sidebar\(\{ id: "ex-side"/); assert.match(shelf, /Sidebar\.open\(el, opener, \{ onClose:/);
  assert.match(shelf, /const go = \$\("#fd-start"\); if \(go\) go\.click\(\); else toHash\("#\/map"\);/, "Get three like this starts as the door's main button does");
  assert.match(shelf, /E\.openSide/, "the open card says so in words");
  const ps = fn("async function projectsScreen(", "let partShown = null;");
  assert.match(ps, /const side = sidebarOn\(\) && cardLightOn\(\);/);
  assert.match(ps, /\$\{side \? `<button type="button" class="btn primary" data-explore=[\s\S]*?: `<button type="button" class="btn primary" data-pick="\$\{esc\(c\.id\)\}">\$\{esc\(P\.pick\)\}<\/button>`\}/, "off: Pick this one");
  assert.match(ps, /esc\(side \? P\.leadSide : fill\(front \? Copy\.map\.front\.home\.lead : P\.lead, \{ role \}\)\)/, "off: the lead of before");
  // Start building picks as Pick did and opens Build
  assert.match(ps, /held\.pick = c\.id; openKeep\(held\);\s+Sidebar\.close\(\{ back: false \}\);\s+\{ const a = document\.activeElement; if \(a && a\.id === "pj-side-start"\) a\.blur\(\); \}.*\s+location\.hash = partHref\(c\.id, "build"\);/);
  assert.match(ps, /P\.exploreOpen/);
  // the page makes room beside the panel on a wide screen, only while it is open
  assert.match(css, /@media \(min-width: 641px\) \{ body\.side-open \.main \{ padding-right: calc\(440px \+ var\(--gutter\)\); \} \}/);
  assert.match(app, /const sideShift = on => document\.body\.classList\.toggle\("side-open", !!on\);/);
  // no time estimate in the panel (the owner removed them, 2026-11-10)
  assert.doesNotMatch(fn("function explore(", "async function adjust("), /weekend|hours?\b|DURATION/i);
});

test("PROJECT_SETS_ENABLED: every write and every adjust adds a set; Forget and sign-out clear them; the account never keeps them", () => {
  const w = fn("function writeOpen(held, ask)", "const loadApprentice");
  assert.ok(w.indexOf("keepSet(held);") < w.indexOf("held.cards = cards;"), "the cards before the write are a set first");
  assert.ok(w.indexOf("keepSet(held, true);") > w.indexOf("held.cards = cards;"), "then the write is the newest");
  assert.match(app, /const keepSet = \(held, fresh\) => \{\s+if \(!setsOn\(\) \|\| !held \|\| openHeld !== held\) return setsHeld\(\);/, "off: nothing kept");
  assert.match(app, /const OPEN_SETS_KEY = "open\.sets";/);
  assert.match(app, /const PERSONAL_KEYS = \[[^\]]*"open\.sets"/, "cleared at sign-out");
  assert.doesNotMatch(app.match(/const ACCOUNT_ITEM = \{[^}]*\}/)[0], /open\.sets/, "browser only");
  assert.match(fn("function forgetOpen()", "async function openScreen()"), /store\.set\(OPEN_SETS_KEY, null\)/);
  assert.match(app, /const cardById = \(held, id\) => setsOn\(\) \? Quests\.findCard\(held, setsHeld\(\), id\) : \(\(held\.cards \|\| \[\]\)\.find\(x => x\.id === id\) \|\| null\);/);
  assert.match(fn("function pickedScreen(", "async function drawOpenNext("), /const c = cardById\(held, id\);/, "a project picked from an older set keeps its page");
  // no line on screen says what is kept or where: About alone says that (CLAUDE.md)
  for (const k of ["latest", "earlier", "previous", "previousOne", "toLatest", "openSet"]) assert.doesNotMatch(Copy.map.open.projects[k], /browser|kept|keep|store|save/i, k);
});

const card = (id, title) => ({ id, title, kind: "side_project", project_level: "beginner", steps: ["a"], ship: "s" });
const heldOf = (cards, over = {}) => ({ map: { role: { id: "pmm", label: "Product Marketing Manager" } }, company: "Harvey", cards, dropped: 0, ...over });

test("Quests sets: setOf keeps what the page draws; syncSets adds the held cards only when they are not the newest; addSet never drops but past the cap", () => {
  const A = [card("side-a", "A"), card("side-b", "B"), card("side-c", "C")], B = [card("side-d", "D"), card("side-e", "E"), card("side-f", "F")];
  const s1 = Q.setOf(heldOf(A), "2026-12-06T16:31:00.000Z");
  assert.deepEqual(Object.keys(s1), ["id", "at", "role", "role_id", "company", "cards", "dropped"]);
  assert.equal(s1.role, "Product Marketing Manager"); assert.equal(s1.company, "Harvey"); assert.deepEqual(s1.cards, A);
  assert.notEqual(s1.cards, A, "a copy, never the held array");
  assert.equal(Q.setOf(heldOf(A, { company: "", target: { companies: [{ company: "Harvey" }, { company: "Ironclad" }] } }), "x").company, "Harvey, Ironclad");
  // sync: nothing held, or the newest already the held cards: the list as it was
  assert.deepEqual(Q.syncSets([], heldOf([]), "t"), []);
  const one = Q.syncSets([], heldOf(A), "2026-12-06T16:00:00Z");
  assert.equal(one.length, 1);
  assert.deepEqual(Q.syncSets(one, heldOf(A), "later"), one);
  const two = Q.syncSets(one, heldOf(B), "2026-12-06T16:31:00Z");
  assert.deepEqual(two.map(s => s.cards[0].id), ["side-d", "side-a"], "newest first; the old one kept");
  // the cap: ten, the oldest dropped
  let s = [];
  for (let i = 0; i < 14; i++) s = Q.addSet(s, Q.setOf(heldOf([card("side-" + i, "T" + i)]), `2026-12-06T10:${String(i).padStart(2, "0")}:00Z`));
  assert.equal(Q.SETS_MAX, 10); assert.equal(s.length, 10);
  assert.deepEqual(s.map(x => x.cards[0].id), Array.from({ length: 10 }, (_, k) => "side-" + (13 - k)));
  // a broken list kept in the browser is read as what it can be
  assert.deepEqual(Q.cleanSets(null), []); assert.deepEqual(Q.cleanSets([null, { id: 3 }, { id: "x", cards: [] }, "s"]), []);
});

test("Quests.findCard: the held cards first, then each set's, newest first; Quests.setWhen reads today, yesterday and a date alone", () => {
  const A = [card("side-a", "A")], B = [card("side-b", "B"), card("side-a", "A again")];
  const sets = [Q.setOf(heldOf(B), "2"), Q.setOf(heldOf(A), "1")];
  assert.equal(Q.findCard(heldOf(B), sets, "side-a").title, "A again");
  assert.equal(Q.findCard(heldOf([]), sets, "side-a").title, "A again");
  assert.equal(Q.findCard(heldOf([]), [sets[1]], "side-a").title, "A");
  assert.equal(Q.findCard(heldOf([]), sets, "side-z"), null);
  const now = new Date(2026, 11, 6, 18, 0);
  const at = (d, h, m) => new Date(2026, 11, d, h, m).toISOString();
  assert.deepEqual(Q.setWhen(at(6, 16, 31), now), { day: "today", date: "Dec 6", time: "4:31 PM" });
  assert.deepEqual(Q.setWhen(at(5, 9, 5), now), { day: "yesterday", date: "Dec 5", time: "9:05 AM" });
  assert.deepEqual(Q.setWhen(at(1, 12, 0), now), { day: null, date: "Dec 1", time: "12:00 PM" });
  assert.deepEqual(Q.setWhen("2026-12-01", now), { day: null, date: "Dec 1", time: null }, "a set made from cards written before sets: the date alone");
  assert.equal(Q.setWhen("", now), null); assert.equal(Q.setWhen("not a date", now), null);
});

// a project as /api/open returns it, for Quests.cardOf
const KIT1 = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all" }], portfolio_hosts: [] };
const proj = (title, ship = "A page.") => ({ title, ship, level: "beginner", artifact: "live_page", atlas_skills: ["roadmap"], steps: ["a", "b", "c"], prompt: "p",
  build_with: { kind: "writing", examples: [] }, live_on: { place: "linkedin" }, share: null, why_role: { text: "" }, why_person: { text: "" } });
// three projects written as app.js writeOpen does with the sets on: each card's id apart from every card held or in a set
const write = (held, sets, projects, date) => {
  const taken = Q.takenIds(held, sets); let m = { cards: [], worlds: [] }; const cards = [];
  for (const p of projects) { const c = Q.cardOf(p, m, { kit: KIT1, date, taken }); cards.push(c); m = Q.addSide(m, c); }
  return cards;
};

test("card ids are unique across the sets: the same title in a second write, an adjust that keeps the title; findCard returns each set's own card", () => {
  const first = write(heldOf([]), [], [proj("Launch teardown", "one"), proj("Pricing page", "one"), proj("Win-loss memo", "one")], "2026-12-05");
  assert.deepEqual(first.map(c => c.id), ["side-launch-teardown", "side-pricing-page", "side-win-loss-memo"]);
  let held = heldOf(first), sets = Q.syncSets([], held, "2026-12-05T10:00:00Z");
  // a second write with a title of the first: its own id; the first set's cards keep theirs
  const second = write(held, sets, [proj("Launch teardown", "two"), proj("Churn study", "two"), proj("Pricing page", "two")], "2026-12-06");
  assert.deepEqual(second.map(c => c.id), ["side-launch-teardown-2", "side-churn-study", "side-pricing-page-2"]);
  held = heldOf(second); sets = Q.addSet(sets, Q.setOf(held, "2026-12-06T10:00:00Z"));
  assert.deepEqual(sets[1].cards.map(c => c.id), first.map(c => c.id), "ids of cards already kept never change");
  // an adjust of card 0 that keeps its title: apart from the other two and from the card it replaces (still in a set)
  let m = { cards: [], worlds: [] }; second.forEach((c, k) => { if (k !== 0) m = Q.addSide(m, c); });
  const adj = Q.cardOf(proj("Launch teardown", "adjusted"), m, { kit: KIT1, taken: Q.takenIds(held, sets) });
  assert.equal(adj.id, "side-launch-teardown-3");
  const held3 = heldOf(second.map((c, k) => k === 0 ? adj : c)); sets = Q.addSet(sets, Q.setOf(held3, "2026-12-06T11:00:00Z"));
  // each set's own card, by id, whichever set is held
  assert.equal(Q.findCard(held3, sets, "side-launch-teardown").ship, "one");
  assert.equal(Q.findCard(held3, sets, "side-launch-teardown-2").ship, "two");
  assert.equal(Q.findCard(held3, sets, "side-launch-teardown-3").ship, "adjusted");
  assert.equal(Q.findCard(heldOf(first), sets, "side-pricing-page-2").ship, "two");
  // without `taken` (the sets off) cardOf is as before
  assert.equal(Q.cardOf(proj("Launch teardown"), { cards: [] }, { kit: KIT1 }).id, "side-launch-teardown");
});

test("syncSets: a stale tab's cards already in any set add nothing; a set made from cards written before sets takes their date alone", () => {
  const A = [card("side-a", "A"), card("side-b", "B")], B = [card("side-c", "C")];
  const sets = Q.addSet(Q.syncSets([], heldOf(A), "2026-12-06T09:00:00Z"), Q.setOf(heldOf(B), "2026-12-06T10:00:00Z"));
  assert.deepEqual(Q.syncSets(sets, heldOf(A), "2026-12-06T12:00:00Z"), sets, "an older set is not added again as the latest");
  const old = [{ ...card("side-x", "X"), written: "2026-11-30" }, { ...card("side-y", "Y"), written: "2026-12-01" }];
  const s = Q.syncSets([], heldOf(old), "2026-12-06T12:00:00.000Z");
  assert.equal(s[0].at, "2026-12-01", "the cards' own written date, a date alone");
  assert.equal(Q.setWhen(s[0].at, new Date(2026, 11, 6, 12)).time, null);
  assert.equal(Q.syncSets([], heldOf([card("side-z", "Z")]), "2026-12-06T12:00:00.000Z")[0].at, "2026-12-06T12:00:00.000Z", "no written date: `at`");
  assert.equal(Q.addSet([], Q.setOf(heldOf(old), "2026-12-06T12:00:00.000Z"))[0].at, "2026-12-06T12:00:00.000Z", "a fresh write keeps its own time");
});

test("a pick from an earlier set survives: migrateTree finds it in the sets; home's row and a bare #/map look there too", () => {
  const { OpenFlow } = require(path.join(web, "app.js"));
  const tree = { map: { role: { id: "product.pm" }, tree: { nodes: [] } }, roles: ["product.pm"], email: "", posting: "", cards: [card("side-new", "New")], pick: "side-old" };
  const sets = [Q.setOf(heldOf([card("side-new", "New")]), "2"), Q.setOf(heldOf([card("side-old", "Old")]), "1")];
  const kept = OpenFlow.migrateTree(tree, sets);
  assert.deepEqual(kept.reset, []); assert.equal(kept.tree.pick, "side-old");
  const gone = OpenFlow.migrateTree(tree);
  assert.deepEqual(gone.reset, ["pick"], "with no sets (the flag off) a pick not held is reset as before"); assert.equal(gone.tree.pick, null);
  assert.match(app, /Routes\.OpenFlow\.migrateTree\(store\.get\(OPEN_KEY\), setsOn\(\) \? store\.get\(OPEN_SETS_KEY\) : null\)/);
  assert.match(fn("function inHand(", "async function home()"), /const picked = held && held\.pick \? cardById\(held, held\.pick\) : null;/);
  assert.match(fn("async function openScreen()", "await projectsScreen(held, id, part);"), /const has = id => !!cardById\(held, id\);/);
});

test("BUILD_GUIDE_ENABLED: Build opens on Take it with you, then the prompt with its tool and the plugin line, then the steps; no brief buttons; the guide gets the assistant part; off, as before", () => {
  const pk = fn("function pickedScreen(", "async function drawOpenNext(");
  const on = pk.slice(pk.indexOf('} else if (at === "build" && buildGuideOn()) {'), pk.indexOf('} else if (at === "build") {'));
  assert.ok(on.length > 100);
  assert.ok(on.indexOf('id="pj-take"') < on.indexOf('id="pj-prompt"') && on.indexOf('id="pj-prompt"') < on.indexOf('class="pj-steps"'), "the mock's order");
  assert.doesNotMatch(on, /pj-brief-copy|pj-brief-dl|K\.copyBrief|K\.downloadBrief/);
  assert.match(on, /K\.takeAssist/); assert.match(on, /fill\(K\.plugin, \{ tool: ProjectGuide\.orList\(tn, K\.toolOr\) \}\) : K\.pluginNone/);
  const off = pk.slice(pk.indexOf('} else if (at === "build") {'));
  assert.match(off, /id="pj-brief-copy"/, "off: the brief's two buttons");
  assert.match(pk, /if \(!\$\("#pj-brief-dl"\)\) return;/, "no brief button, no wiring");
  assert.match(pk, /\.\.\.\(buildGuideOn\(\) \? \{ assistant: guideAssistant\(held, c, kit\) \} : \{\}\)/, "off: the guide's options as before");
  // the assistant part reads names the site already holds, never the resume's text, its lines or the email
  const ga = fn("function guideAssistant(", "let partShown");
  assert.doesNotMatch(ga, /resume|\.text\b|\.line\b|email/);
  const K = Copy.map.open.picked;
  assert.equal(K.takeAssist, "You can also upload this guide to Claude, ChatGPT or the assistant you use. It then guides you through the project one step at a time, and asks you questions before it gives answers.");
  assert.equal(Copy.fill(K.plugin, { tool: "PowerPoint" }), "Is the PowerPoint plugin turned on in your assistant? The guide tells your assistant to ask whether you want to build in the chat or in the tool itself.");
});

test("SHARE_PROMPTS_ENABLED: the places as chips with aria-pressed, the two prompts copied from ProjectGuide, the place's tips; no draft post, question or checklist; off, as before", () => {
  const pk = fn("function pickedScreen(", "async function drawOpenNext(");
  const on = pk.slice(pk.indexOf("} else if (sharePromptsOn()) {"), pk.indexOf("const pf = ProjectGuide.portfolio(c,"));
  assert.match(on, /UI\.chip\(S\.places\[x\.id\], \{ pressed: x\.id === place/);
  assert.doesNotMatch(on, /pj-post"|sh\.post|c\.reflect \? `<h3>|data-ready|W\.checks/, "the draft post, the one question and the checklist go");
  assert.match(on, /fill\(S\.postAsks, \{ question: c\.reflect \}\)/, "the card's line asks the project's own question");
  assert.match(pk, /ProjectGuide\.portfolioPrompt\(c, promptOpts\(\)\)/); assert.match(pk, /ProjectGuide\.postPrompt\(c, promptOpts\(\)\)/);
  assert.match(on, /helpLine|pj-next/); assert.match(pk, /\$\{helpLine\(held\)\}/, "Having trouble stays");
  assert.match(app, /const sharePlace = c => sharePicked\.get\(c\.id\) \|\| ProjectGuide\.placeFor\(heldAnswers\(openTree\(\) \|\| \{\}\), chatIntakeOn\(\) \? \(\(chatKept\(\) \|\| \{\}\)\.answers \|\| \{\}\)\.share : null\);/);
  // the chosen place is not said by colour alone
  assert.match(css, /\.pj-chips \.chip\[aria-pressed="true"\]::before \{ content: "✓";/);
  const S = Copy.map.open.share;
  assert.deepEqual(Object.keys(S.places), ["linkedin", "github_pages", "canva", "x", "pdf"]);
  assert.deepEqual(Object.values(S.places), ["LinkedIn", "GitHub Pages", "A public Canva link", "X", "A PDF I send"]);
  assert.equal(S.openPlace.pdf, undefined, "a PDF has no address to open");
});

test("OPEN_ADJUST_ENABLED: on on this branch; with it, the block in the Explore panel, a write's body with mode adjust, that card alone replaced and the set kept", () => {
  const ex = fn("function explore(", "async function adjust(");
  assert.match(ex, /const adj = adjustOn\(\) && !shownSet\(\)/, "off: no block; an earlier set has none either");
  assert.match(ex, /placeholder="\$\{esc\(A\.hint\)\}"/); assert.match(ex, /<label class="tr-lab" id="pj-adj-l" for="pj-adj">/);
  const ao = fn("function adjustOpen(held, index, ask)", "let setShown");
  assert.match(ao, /const body = \{ \.\.\.openBody\(held, null\), mode: "adjust", adjust: \{ cards, index, ask: String\(ask \|\| ""\)\.slice\(0, Quests\.LIMITS\.adjustAsk\) \} \};/);
  assert.match(ao, /setTimeout\(\(\) => stop\.abort\(\), OPEN_WRITE_MS\)/, "the write's timeout");
  assert.match(ao, /r\.status === 401 && accountsOn\(\)/); assert.match(ao, /if \(!r\.ok\) throw await openError\(r, "adjust"\)/); assert.match(fn("async function openError(", "function writeOpen("), /limited: r\.status === 429/, "the write's 429, shared (openError, 2026-12-08)");
  assert.match(ao, /Quests\.cardOf\(j\.project, m, \{ kit, date: todayIso\(\), model: j\.model, taken: setsOn\(\) \? Quests\.takenIds\(held, setsHeld\(\)\) : null \}\)/, "its id apart from every card held or in a set");
  assert.match(ao, /held\.cards = cards\.map\(\(c, k\) => k === index \? card : c\)/, "only that card");
  assert.ok(ao.indexOf("keepSet(held);") < ao.indexOf("held.cards = cards.map") && ao.indexOf("keepSet(held, true);") > ao.indexOf("held.cards = cards.map"), "the set before is kept");
  const ad = fn("async function adjust(", "let quiet = false;");
  assert.match(ad, /if \(!ask\) \{ if \(out\) out\.textContent = A\.need;/, "the sentence is required");
  assert.match(ad, /UI\.spinner\(\)\} \$\{esc\(A\.busy\)\}/, "a spinner and words while it runs");
  assert.match(ad, /r\.scope === "ip" \? P\.limitedIp : r\.scope === "day" \? P\.limitedDay : P\.limited\) : P\.failed/, "a rewrite's messages");
  assert.equal(Copy.map.open.projects.adjust.hint, "I don't have Canva. Use PowerPoint instead.");
});

test("the new words follow the copy rule (one owner's sentence excepted, its length only)", () => {
  const O = Copy.map.open;
  const entries = [...strings(O.share, "map.open.share"), ...strings(O.projects.adjust, "map.open.projects.adjust"), ...["explore", "exploreOpen", "sideClose", "leadSide", "make", "practise", "latest", "earlier", "toLatest", "previous", "previousOne", "openSet", "setOpen"].map(k => ({ path: "map.open.projects." + k, text: O.projects[k] })), ...["openSide", "sideClose", "getThree"].map(k => ({ path: "map.open.examples." + k, text: O.examples[k] })), ...["takeAssist", "promptTool", "copyPromptBtn", "plugin", "pluginNone"].map(k => ({ path: "map.open.picked." + k, text: O.picked[k] }))];
  assert.deepEqual(checkAll(entries, { "map.open.share.before": O.share.before }), []);
  assert.ok(!entries.some(e => /\b(hours?|minutes?|weekends?)\b/i.test(e.text)), "no time estimate");
});

// the two chat assistants read as one name on a project's screens (owner, 2026-12-07)
test("showTools: Claude or ChatGPT alone shows the pair, once; other names and the guide file are as written", () => {
  const PG = require(path.join(web, "project_guide.js")), pair = Copy.map.open.projects.toolPair;
  assert.equal(pair, "Claude/ChatGPT");
  assert.deepEqual(PG.showTools(["Claude"], pair), [pair]);
  assert.deepEqual(PG.showTools(["chatgpt "], pair), [pair]);
  assert.deepEqual(PG.showTools(["Claude", "Canva", "ChatGPT"], pair), [pair, "Canva"]);
  assert.deepEqual(PG.showTools(["Claude Code", "Copilot in PowerPoint", "", "Canva", "Canva"], pair), ["Claude Code", "Copilot in PowerPoint", "Canva"]);
  assert.deepEqual(PG.showTools(["Claude"]), ["Claude"]);
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.equal((app.match(/ProjectGuide\.showTools\(/g) || []).length, 2);   // the card's "Build it with" and the Build part's tool and plugin lines
});
