// The pure parts of the company-rule measurement (evals/quests_company.mjs): the "names the company" check, the tally
// arithmetic of one write and of many, the intervals, and the clock gate. Importing the eval runs nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { namesCompany, companyRe, tallyWrite, sumTallies, ofN, perN, wilson, fisher, beforeDeadline, assertBeforeDeadline, DEADLINE_MS, dollars, statementKey, normStatement, wordsFound, classifyMessage, CLASSIFY_PROMPT, DEFINITIONS, REQS, ARMS, ARM_INFO, bodyLines, lineDiff, slug } from "../../evals/quests_company.mjs";

test("the arms: off sends no switch, on and on-reworded send it, in that report order", () => {
  assert.deepEqual(ARMS, ["off", "on", "reworded"]);
  assert.deepEqual(ARMS.map(a => ARM_INFO[a].on), [false, true, true]);
});

test("a body as lines: strings split on newlines, each line says where it sits, keys sorted", () => {
  const b = { model: "m", messages: [{ role: "user", content: "a\nb" }], system: [{ type: "text", text: "s" }] };
  assert.deepEqual(bodyLines(b), ["messages[0].content: a", "messages[0].content: b", "messages[0].role: user", "model: m", "system[0].text: s", "system[0].type: text"]);
  assert.deepEqual(bodyLines({ n: 3, f: null }), ["f: null", "n: 3"]);
});

test("the line diff: what one body drops and the other adds, nothing when the same", () => {
  assert.deepEqual(lineDiff(["a", "b", "c"], ["a", "b", "c"]), { removed: [], added: [] });
  assert.deepEqual(lineDiff(["a", "rule old", "c"], ["a", "rule new", "c"]), { removed: ["rule old"], added: ["rule new"] });
  assert.deepEqual(lineDiff(["a", "c"], ["a", "b", "c"]), { removed: [], added: ["b"] });
  assert.deepEqual(lineDiff(["x", "a"], ["a"]), { removed: ["x"], added: [] });
  const on = bodyLines({ messages: [{ content: "k\n# rule A\nt" }] }), on2 = bodyLines({ messages: [{ content: "k\n# rule B\nt" }] });
  assert.deepEqual(lineDiff(on, on2), { removed: ["messages[0].content: # rule A"], added: ["messages[0].content: # rule B"] });
});

test("prompt version 2 is version 1 with exactly the two added worked examples, before the not-counted line", async () => {
  const E = await import("../../evals/quests_company.mjs");
  assert.equal(E.CALIBRATION_ADDED.length, 2);
  assert.equal(E.CLASSIFY_PROMPTS[2].replace(E.CALIBRATION_ADDED.join("\n") + "\n", ""), E.CLASSIFY_PROMPTS[1]);
  assert.ok(E.CLASSIFY_PROMPTS[2].indexOf(E.CALIBRATION_ADDED[1]) < E.CLASSIFY_PROMPTS[2].indexOf("- Not counted (they only set the scenario)"));
  assert.match(E.CALIBRATION_ADDED[0], /\(b\).*public reviews/); assert.match(E.CALIBRATION_ADDED[1], /\(c\).*wants/);
  assert.notEqual(E.CLASSIFY_DIRS[1], E.CLASSIFY_DIRS[2]);
});

test("a company's file name", () => {
  assert.equal(slug("Trader Joe's"), "trader_joe_s");
  assert.equal(slug("Book of the Month"), "book_of_the_month");
});

test("names the company: case-insensitive, anywhere, never inside a longer word", () => {
  assert.ok(namesCompany("A deck on spotify's free tier", "Spotify"));
  assert.ok(namesCompany("Title\nSteps: open SPOTIFY", "Spotify"));
  assert.ok(!namesCompany("A spotifyish playlist", "Spotify"));
  assert.ok(namesCompany("Stripe's docs", "Stripe"));
  assert.ok(!namesCompany("pinstripes and stripes", "Stripe"));
  assert.ok(!namesCompany("", "Spotify"));
});

test("names the company: Trader Joe's with or without its apostrophe or s, curled or straight; Book of the Month or BOTM", () => {
  for (const t of ["Trader Joe's", "Trader Joes", "Trader Joe’s", "TRADER JOE", "trader  joe's flyer"]) assert.ok(namesCompany(t, "Trader Joe's"), t);
  assert.ok(!namesCompany("a trader on Joe's street", "Trader Joe's"));
  for (const t of ["Book of the Month", "book of the month members", "BOTM box", "Book  of the\nMonth"]) assert.ok(namesCompany(t, "Book of the Month"), t);
  assert.ok(!namesCompany("the book of the year", "Book of the Month"));
  assert.ok(companyRe("Trader Joe's").flags.includes("i"));
});

const kept = [{ text: "Spotify onboarding" }, { text: "A deck for spotify" }, { text: "Churn at a music app" }];
test("one write's tally: projects naming it, every, the kinds, and the (c) verdicts", () => {
  const statements = [
    { n: 1, statements: [{ kind: "b", key: "k1" }, { kind: "c", key: "kT" }] },
    { n: 2, statements: [{ kind: "c", key: "kF" }, { kind: "c", key: "kX" }, { kind: "a", key: "k2" }] },
    { n: 3, statements: [] },
    { n: 4, statements: [{ kind: "c", key: "kT" }] },   // a project the write did not keep: not counted
  ];
  const t = tallyWrite({ kept, statements, company: "Spotify", verdicts: { kT: "true", kF: "false" } });
  assert.deepEqual(t, { kept: 3, naming: 2, every: false, a: 1, b: 1, c: 3, cTrue: 1, cFalse: 1, cCannot: 0, cUnchecked: 1, anyC: true, anyFalse: true });
  const u = tallyWrite({ kept: kept.slice(0, 2), statements: [], company: "Spotify" });
  assert.equal(u.every, true); assert.equal(u.anyC, false); assert.equal(u.c, 0);
  assert.equal(tallyWrite({ kept: [], statements: [], company: "Spotify" }).every, false);   // nothing kept is not "every"
  assert.equal(tallyWrite({ kept, statements: [{ n: 1, statements: [{ kind: "c", key: "kC" }] }], company: "Spotify", verdicts: { kC: "cannot tell" } }).cCannot, 1);
});

test("many writes' tallies sum, the yes/no ones as counts of writes", () => {
  const a = tallyWrite({ kept, statements: [{ n: 1, statements: [{ kind: "c", key: "kF" }] }], company: "Spotify", verdicts: { kF: "false" } });
  const b = tallyWrite({ kept: kept.slice(0, 2), statements: [{ n: 2, statements: [{ kind: "b", key: "x" }] }], company: "Spotify" });
  const s = sumTallies([a, b]);
  assert.deepEqual(s, { writes: 2, kept: 5, naming: 4, every: 1, a: 0, b: 1, c: 1, cTrue: 0, cFalse: 1, cCannot: 0, cUnchecked: 0, anyC: 1, anyFalse: 1 });
  assert.deepEqual(sumTallies([]).writes, 0);
});

test("rates carry their counts", () => {
  assert.equal(ofN(7, 40), "7 of 40, 18%");
  assert.equal(ofN(0, 0), "0 of 0");
  assert.equal(perN(9, 40, "write"), "9 in 40 writes, 0.23 a write");
});

test("the intervals: Wilson for a share, Fisher's exact test for two shares", () => {
  const [lo, hi] = wilson(0, 5); assert.equal(lo, 0); assert.ok(Math.abs(hi - 0.4345) < 1e-3);
  const [l2, h2] = wilson(5, 5); assert.ok(Math.abs(l2 - 0.5655) < 1e-3); assert.equal(h2, 1);
  assert.ok(Math.abs(fisher(0, 5, 4, 5) - 0.0476) < 1e-3);
  assert.ok(Math.abs(fisher(0, 5, 3, 5) - 0.1667) < 1e-3);
  assert.equal(fisher(2, 40, 2, 40), 1);
  assert.ok(Math.abs(fisher(1, 3, 3, 3) - 0.4) < 1e-9);
});

test("no model call after 2026-12-09 18:00 in New York", () => {
  assert.equal(DEADLINE_MS, Date.parse("2026-12-09T18:00:00-05:00"));
  assert.ok(beforeDeadline(Date.parse("2026-12-09T17:59:59-05:00")));
  assert.ok(!beforeDeadline(Date.parse("2026-12-09T18:00:00-05:00")));
  assert.throws(() => assertBeforeDeadline(Date.parse("2026-12-10T09:00:00-05:00")), /deadline/);
  assert.doesNotThrow(() => assertBeforeDeadline(Date.parse("2026-12-08T12:00:00-05:00")));
});

test("cost from usage: Opus 5.5 and Sonnet 5.5 rates", () => {
  assert.ok(Math.abs(dollars({ input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e6 }, "claude-opus-5-5") - 29.2) < 1e-9);
  assert.ok(Math.abs(dollars({ input_tokens: 1e6, output_tokens: 1e6 }, "claude-sonnet-5-5") - 12) < 1e-9);
  assert.equal(dollars(null, "claude-opus-5-5"), 0);
});

test("statement keys fold case, quotes and spacing; the words are found in the project", () => {
  assert.equal(statementKey("Spotify", "Spotify has an AI Playlist."), statementKey("Spotify", "  spotify has an  AI playlist "));
  assert.notEqual(statementKey("Spotify", "x"), statementKey("Stripe", "x"));
  assert.equal(normStatement("Trader Joe’s runs no loyalty card."), "trader joe's runs no loyalty card");
  assert.ok(wordsFound("Spotify’s  AI Playlist", "Open Spotify's AI Playlist help page"));
  assert.ok(!wordsFound("", "anything"));
});

test("the classifier reads the definitions word for word and never the arm", () => {
  assert.ok(CLASSIFY_PROMPT.includes(DEFINITIONS));
  const m = classifyMessage("Glossier", REQS.find(r => r.company === "Glossier").facts, [{ text: "A" }, { text: "B" }]);
  assert.match(m, /<company_facts>\n- Glossier is an American/);
  assert.match(m, /## Project 2\nB/);
  assert.equal(classifyMessage("Spotify", null, [{ text: "A" }]).includes("<company_facts>\nnone\n</company_facts>"), true);
  for (const s of [m, CLASSIFY_PROMPT]) assert.ok(!/\b(arm|OPEN_COMPANY_FACTS|flag)\b/i.test(s));
});
