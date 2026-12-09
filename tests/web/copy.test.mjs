// web/copy.js and the copy rule (v19 B6): the table loads in node, its views (Door.COPY, Intake, Launcher.COPY,
// Network.COPY, the jobs words) read from it, fill() fills a slot and leaves an unknown one alone, and the three files
// the screens own (web/copy.js, web/data/sp27_campus.json, web/data/games.json) have no sentence over 20 words, no
// passive construction and no stoplist word. The checker is evals/copy_lib.mjs, the same one evals/copy.mjs runs.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web, readJson } from "./_load.mjs";
import { strings, checkAll, sentences, wordCount, passives, stoplisted, OWNER_WORDS } from "../../evals/copy_lib.mjs";

const Copy = require(path.join(web, "copy.js"));

test("the table has every group the screens read, and fill() fills {slots}", () => {
  for (const k of ["common", "door", "home", "intake", "you", "explore", "role", "fit", "jobs", "skills", "network", "classes", "signin", "map", "about", "games", "guide"]) assert.ok(Copy[k] && typeof Copy[k] === "object", k);
  assert.equal(Copy.fill("{n} of {m}", { n: 2, m: 5 }), "2 of 5");
  assert.equal(Copy.fill("{n} of {m}", { n: 0 }), "0 of {m}", "an unfilled slot stays as it is, never undefined");
  assert.equal(Copy.fill("no slots", {}), "no slots");
});

test("the views read from the table: Door.COPY, Intake, Launcher.COPY, Network.COPY and the jobs words", () => {
  const { Door, Intake } = require(path.join(web, "app.js"));
  const L = require(path.join(web, "launcher.js")), N = require(path.join(web, "network.js")), J = require(path.join(web, "jobs.js"));
  assert.equal(Door.COPY.heading, Copy.door.heading);
  assert.equal(Door.COPY.home, Copy.home.heading);
  assert.equal(Door.COPY.bar, Copy.common.bar);
  assert.equal(Door.verbs("", { nOpen: 1000, nCompanies: 100, nRoles: 10 })[0].title, Copy.home.verbs.jobs.title);
  assert.equal(Intake.heading, Copy.intake.heading);
  assert.equal(Intake.line, Copy.intake.line);
  assert.equal(Intake.gapsLine("X"), Copy.fill(Copy.intake.gapsLine, { label: "X" }));
  assert.equal(L.COPY, Copy.skills);
  assert.equal(L.BAND_LABEL, Copy.common.bands);
  assert.equal(N.COPY, Copy.network);
  assert.deepEqual(N.TYPES.map(t => t.label), Object.values(Copy.network.types).map(t => t.label));
  assert.equal(J.fitLine({ n: 1, m: 2 }), Copy.fill(Copy.jobs.fitLine, { n: 1, m: 2 }));
  assert.deepEqual(J.ENTRIES(2026).map(([, l]) => l), Object.values(Copy.jobs.entries).map(l => Copy.fill(l, { year: 2027 })));
  assert.equal(J.ENTRIES(2026).at(-1)[1], "Starts 2027 or later", "the last value names the year after the data's");
});

test("the checker: sentences, words, passives and the stoplist", () => {
  assert.deepEqual(sentences("One. Two? Three!"), ["One", "Two", "Three"]);
  assert.equal(wordCount("Pick a role from {roles} in {fields} fields"), 8, "a slot is one word");
  assert.equal(wordCount("Open on the class roster ↗"), 5, "a bare arrow is not a word");
  assert.deepEqual(passives("Nothing is uploaded."), ["is uploaded"]);
  assert.deepEqual(passives("The roster is not loaded yet."), ["is not loaded"]);
  assert.deepEqual(passives("We read it in your browser. Your campus stays here."), []);
  assert.deepEqual(passives("This is red and that is indeed the need."), [], "red, indeed and need are not participles");
  assert.deepEqual(stoplisted("We leverage data via tools in order to utilize them and facilitate work."), ["utilize", "leverage", "facilitate", "in order to", "via"]);
  assert.deepEqual(stoplisted("Via Veneto is a street"), ["via"]);
  assert.equal(checkAll([{ path: "x", text: "Open `code that is written here` and https://example.com/is-listed" }]).length, 0, "code spans and URLs are skipped");
});

test("the three gated files have no long sentence, no passive and no stoplist word", () => {
  const files = [["web/copy.js", Copy], ["web/data/sp27_campus.json", readJson("sp27_campus.json")], ["web/data/games.json", readJson("games.json")]];
  for (const [name, value] of files) {
    const list = strings(value);
    assert.ok(list.length > 0, `${name} has strings`);
    const off = checkAll(list, OWNER_WORDS[name]);
    assert.deepEqual(off.map(o => `${o.path} [${o.rule}] ${o.hit}`), [], `${name}: every string follows the rule`);
  }
});

test("the owner's own words skip the length rule only while they are the live text, and nothing else does", () => {
  const live = Object.fromEntries(strings(Copy).map(e => [e.path, e.text]));
  for (const [p, text] of Object.entries(OWNER_WORDS["web/copy.js"])) {
    assert.equal(live[p], text, `${p}: the exception names the string web/copy.js holds`);
    assert.ok(checkAll([{ path: p, text }]).some(o => o.rule === "long"), `${p} runs over the rule, so it needs the exception`);
  }
  const ex = OWNER_WORDS["web/copy.js"], p = "door.inside";
  assert.equal(checkAll([{ path: p, text: ex[p] }], ex).length, 0);
  assert.equal(checkAll([{ path: p, text: ex[p] + " and more words" }], ex).filter(o => o.rule === "long").length, 1, "an edited text meets the rule again");
  assert.equal(checkAll([{ path: "door.heading", text: ex[p] }], ex).filter(o => o.rule === "long").length, 1, "the same words at another path meet the rule");
  assert.deepEqual(Object.keys(OWNER_WORDS), ["web/copy.js"], "only the screen table carries owner's words");
});

// the owner's sentence on "Add more about you" (2026-12-05): it meets every rule, so it needs no OWNER_WORDS entry, and
// it is pinned here instead; "We do not store it." is the adaptation for a page without the image sentence
test("About's line on Add more about you: the owner's sentence verbatim, then the one-thing store sentence; it needs no exception", () => {
  assert.equal(Copy.about.privacyExtrasSent, "What you add under “Add more about you” goes to our project writer too.");
  assert.equal(Copy.about.privacyExtrasStore, "We do not store it.");
  for (const p of ["about.privacyExtrasSent", "about.privacyExtrasStore"]) {
    assert.ok(!(p in OWNER_WORDS["web/copy.js"]), `${p} is not an exception`);
    assert.deepEqual(checkAll([{ path: p, text: p === "about.privacyExtrasSent" ? Copy.about.privacyExtrasSent : Copy.about.privacyExtrasStore }]), [], `${p} meets every rule`);
  }
});

// screenshots under the box (2026-12-05, CONFIG.EXTRAS_IMAGE_ENABLED): the owner's three sentences of About's paragraph
// and his two drafts for the box, verbatim; each meets every rule, so none is an exception
test("screenshots: the owner's About sentences and his two box drafts verbatim; none needs an exception", () => {
  const A = Copy.about, X = Copy.map.front.extras;
  assert.equal([A.privacyExtrasSent, A.privacyExtrasShot, A.privacyExtrasStoreBoth].join(" "), "What you add under “Add more about you” goes to our project writer too. A screenshot goes to our AI reader first, to read its text. We do not store either.");
  assert.equal(X.leadShots, "A resume leaves things out. Add an essay, a cover letter, a LinkedIn post, a screenshot, or notes on projects you built. I use them to choose what your projects are about.");
  assert.equal(X.copiedShots, "Copied. Paste it into ChatGPT or Claude, then paste the answer in the box above, or add a screenshot of it.");
  const pins = { "about.privacyExtrasShot": A.privacyExtrasShot, "about.privacyExtrasStoreBoth": A.privacyExtrasStoreBoth, "map.front.extras.leadShots": X.leadShots, "map.front.extras.copiedShots": X.copiedShots };
  for (const [p, text] of Object.entries(pins)) {
    assert.ok(!(p in OWNER_WORDS["web/copy.js"]), `${p} is not an exception`);
    assert.deepEqual(checkAll([{ path: p, text }]), [], `${p} meets every rule`);
  }
});

// the room's polish (owner, 2026-12-06): the line after the copy button points at the box above, the box's placeholder,
// and the typed lines' own line on question 2; each verbatim, each meets every rule, so none is an exception
test("the room's polish: the copied lines, the box's placeholder and the typed lines' line verbatim; none needs an exception", () => {
  const X = Copy.map.front.extras, R = Copy.map.front.resume;
  assert.equal(X.copied, "Copied. Paste it into ChatGPT or Claude, then paste the answer in the box above.");
  assert.equal(X.placeholder, "Or type or paste here.");
  assert.equal(R.onFileTyped, "Your typed lines are on file.");
  assert.equal(Copy.map.tree.onFile, "{name} is on file.", "a file's line does not change");
  const pins = { "map.front.extras.copied": X.copied, "map.front.extras.placeholder": X.placeholder, "map.front.resume.onFileTyped": R.onFileTyped };
  for (const [p, text] of Object.entries(pins)) {
    assert.ok(!(p in OWNER_WORDS["web/copy.js"]), `${p} is not an exception`);
    assert.deepEqual(checkAll([{ path: p, text }]), [], `${p} meets every rule`);
  }
});

test("no screen string says utilize, leverage, facilitate, via or in order to, and no fit line carries a percentage", () => {
  const list = strings(Copy);
  for (const { path: p, text } of list) {
    assert.ok(!/\butili[sz]|\bleverag|\bfacilitat|\bvia\b|\bin order to\b/i.test(text), `${p}: "${text}"`);
    if (/^(fit|skills|network)\./.test(p) && /\{n\}/.test(text)) assert.ok(!/%|\bscore\b/i.test(text), `${p} reads N of M, never a score: "${text}"`);
  }
});

// the usability pass of 2026-11-06 (cluster "Find classes and the campus gate")
test("after a bounce from Find classes, home's line names the campuses whose address opens it, from the campus list", () => {
  const { Door } = require(path.join(web, "app.js"));
  const list = [{ flag: "cornell", catalog: true }, { flag: "ienyc", catalog: false }];
  assert.equal(Door.bounceLine(list), "Classes is for Cornell email addresses today.");
  assert.equal(Door.bounceLine([...list, { flag: "ienyc", catalog: true }]), "Classes is for Cornell or IE email addresses today.");
  assert.equal(Door.bounceLine([]), Copy.home.classesClosed, "no campus with a roster: Find classes is not open");
  assert.ok(Copy.home.changeEmail, "the line's link to the door has words");
});

test("the Faculty tab's count says what it counts in plain words, never a bare \"asks\"", () => {
  const t = Copy.fill(Copy.network.teachesOf, { n: 3, m: 12 });
  assert.equal(t, "teaches 3 of the 12 skills this role's postings ask for most");
  assert.doesNotMatch(t, /\b\d+ asks\b/);
});

// the usability pass of 2026-11-06, cluster "feedback, the sign-in, About and the chrome"
test("C-24, About's count line ran to 22 words once the date filled in: no sentence over the limit with the longest date", () => {
  const filled = Copy.fill(Copy.about.countLine, { date: "30 Sep 2026", fortune: "468", startups: "1,204", mba: "97" });
  assert.deepEqual(checkAll([{ path: "about.countLine (filled)", text: filled }]).map(o => `${o.rule} ${o.hit}`), []);
  assert.doesNotMatch(Copy.about.jobsLine, /role sets/, "no unexplained term");
  assert.doesNotMatch(Copy.about.jobsLineTech, /role sets/, "no unexplained term");
  assert.doesNotMatch(Copy.about.editorial, /editorial|sub-skills|ladders/i, "no unexplained term");
});

test("C-25, About said \"Four things\" to every visitor: one count per number of verbs, and the alumni line apart", () => {
  for (const n of [3, 4]) assert.match(Copy.about.counts[n], new RegExp(`^${["", "One", "Two", "Three", "Four"][n]} things`));
  assert.doesNotMatch(Copy.about.lead, /Four|things/);
  assert.doesNotMatch(Copy.about.networkLine, /alumni/);
  assert.match(Copy.about.networkAlumni, /alumni/);
});

// "Who asks for this" on a project's Start part (owner, 2026-12-08, for the demo): one line naming the role as a
// common noun, no count. Copy.roleNoun lowers each word of the label but an all-capital word or one with a capital
// inside (FP&A, AI, SDR, iOS), and drops a trailing "role(s)" so "roles" never doubles: over every role label of the
// product (families), MBA and tech sets.
test("the asks line: the owner's sentence with the role in lower case, acronyms kept, never 'roles roles', no count", () => {
  const K = Copy.map.open.picked;
  const line = label => Copy.fill(K.asksLine, { role: Copy.roleNoun(label) });
  assert.equal(line("Product Manager"), "This project helps you build skills that will make you more competitive for product manager roles.");
  assert.equal(line("FP&A"), "This project helps you build skills that will make you more competitive for FP&A roles.");
  assert.equal(line("ML / AI Engineer"), "This project helps you build skills that will make you more competitive for ML / AI engineer roles.");
  assert.equal(line("Account Executive or SDR"), "This project helps you build skills that will make you more competitive for account executive or SDR roles.");
  assert.equal(line("Sales roles"), "This project helps you build skills that will make you more competitive for sales roles.");
  assert.ok(!/\{n\}|\{m\}|\{employers\}/.test(K.asksLine), "the count line left the card");
  const labels = [...Object.values(readJson("graph.json").families),
    ...Object.values(readJson("graph_mba.json").roles).map(r => r.label), ...Object.values(readJson("graph_tech.json").roles).map(r => r.label)];
  assert.ok(labels.length > 70, "the three sets' labels");
  for (const label of labels) {
    const noun = Copy.roleNoun(label), words = label.trim().split(/\s+/), out = noun.split(/\s+/);
    for (const w of words.filter(w => /[A-Z]/.test(w) && !/[a-z]/.test(w))) assert.ok(out.includes(w), `${label}: ${w} kept as written`);
    assert.ok(!/\broles? roles\b/i.test(line(label)), `${label}: no doubled roles`);
    assert.equal(noun.toLowerCase(), label.trim().replace(/\s+roles?$/i, "").toLowerCase(), `${label}: only the case changes`);
    for (const w of out) if (/[a-z]/.test(w) && !/.[A-Z]/.test(w)) assert.equal(w, w.toLowerCase(), `${label}: a plain word in lower case`);
  }
});
