// The pure parts of the judged project eval (evals/quests_judged.mjs): the résumé order is stratified and stable (a
// bigger --limit extends the same set), no model call starts after the deadline, the cost arithmetic, and the redaction
// that keeps résumé words out of the baseline. Importing the eval runs nothing: its main only runs as a script.
import test from "node:test";
import assert from "node:assert/strict";
import { foreignQuotes, stratifiedOrder, roundRobin, beforeDeadline, assertBeforeDeadline, DEADLINE_MS, dollars, RATES, pickBy, shinglesOf, redact, REASONS, sentFocus, countCell, missTally, MISS_REASONS, MISS_PARTS, MISS_SCHEMA, declaresNot, bodyDiff } from "../../evals/quests_judged.mjs";

const items = [
  { id: "ext/b_mba_2", source: "external", field: "mba", role: "fpa" },
  { id: "ext/a_mba_1", source: "external", field: "mba", role: "fpa" },
  { id: "ext/c_mba_1", source: "external", field: "mba", role: "bizops" },
  { id: "ext/d_tech_1", source: "external", field: "tech", role: "tech.ml_engineer" },
  { id: "ext/e_prod_1", source: "external", field: "product", role: "product.pm" },
  { id: "tech/t1", source: "tech", field: "tech", role: "tech.ml_engineer" },
  { id: "resumes/r2", source: "resumes", field: "product", role: "product.pm" },
  { id: "resumes/r1", source: "resumes", field: "product", role: "product.pm" },
];

test("the order puts the checkout samples first, then round-robins the external ones over fields and roles", () => {
  assert.deepEqual(stratifiedOrder(items).map(x => x.id), ["resumes/r1", "tech/t1", "resumes/r2", "ext/c_mba_1", "ext/e_prod_1", "ext/d_tech_1", "ext/a_mba_1", "ext/b_mba_2"]);
  assert.deepEqual(roundRobin([[1, 2, 3], [4], [5, 6]]), [1, 4, 5, 2, 6, 3]);
});

test("the order does not depend on the order the files were listed in, so a bigger limit extends the same set", () => {
  const a = stratifiedOrder(items).map(x => x.id), b = stratifiedOrder([...items].reverse()).map(x => x.id);
  assert.deepEqual(a, b);
  for (const n of [1, 3, 5]) assert.deepEqual(a.slice(0, n), b.slice(0, n + 2).slice(0, n));
});

test("no model call after 2026-12-09 18:00 in New York", () => {
  assert.equal(DEADLINE_MS, Date.parse("2026-12-09T18:00:00-05:00"));
  assert.equal(beforeDeadline(Date.parse("2026-12-09T17:59:59-05:00")), true);
  assert.equal(beforeDeadline(Date.parse("2026-12-09T18:00:00-05:00")), false);
  assert.equal(beforeDeadline(Date.parse("2026-12-09T18:30:00-05:00")), false);
  assert.throws(() => assertBeforeDeadline(Date.parse("2026-12-10T09:00:00-05:00")), /deadline/);
  assert.doesNotThrow(() => assertBeforeDeadline(Date.parse("2026-12-08T09:00:00-05:00")));
});

test("the cost of a call is its usage at the model's rates per million tokens", () => {
  const u = { input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e6 };
  assert.equal(dollars(u, "claude-opus-5-5"), 4 + 20 + 0.2 + 5);
  assert.equal(dollars(u, "claude-sonnet-5-5"), 2 + 10 + 0.1 + 2.5);
  assert.equal(dollars({ input_tokens: 10000, output_tokens: 2000 }, "claude-sonnet-5-5"), 0.04);
  assert.equal(dollars(u, "some-fallback"), dollars(u, "claude-opus-5-5"), "an unknown model is priced at the dearest rates");
  assert.equal(dollars(null, "claude-opus-5-5"), 0);
  assert.ok(RATES["claude-sonnet-5-5"].cacheWrite === RATES["claude-sonnet-5-5"].in * 1.25);
});

test("a deterministic pick is the same for the same seed", () => {
  const xs = ["a", "b", "c", "d"];
  assert.equal(pickBy("ext/x|different", xs), pickBy("ext/x|different", xs));
  assert.equal(pickBy("anything", []), null);
});

test("four words in a row from the résumé never reach the report; shorter overlaps stay", () => {
  const sh = shinglesOf("Led the migration of the billing platform to Stripe at Acme Corp in 2021.");
  assert.equal(redact("You led the migration of the billing platform last year.", sh), "You [résumé words] last year.");
  assert.equal(redact("A billing platform teardown.", sh), "A billing platform teardown.");
  assert.equal(redact("nothing here", new Set()), "nothing here");
});

test("the six rewrite reasons are the owner's strings, typos included", () => {
  assert.equal(REASONS.length, 6);
  assert.ok(REASONS[5].includes("intersting") && REASONS[5].includes("wpuld"));
  assert.equal(REASONS[0], "im targeting llm inference roles, not ci/cd");
});

test("a quotation in a judge's reason that the project does not hold is replaced", () => {
  const project = JSON.stringify({ title: "A churn dashboard", ship: "A dashboard of public churn signals." });
  assert.equal(foreignQuotes('It says "public churn signals" but cites "Written & verbal communication".', project), 'It says "public churn signals" but cites "[not the project\'s words]".');
});

test("the focus is the reason as the browser sends it: spaces made one, trimmed, at most 600 characters", () => {
  assert.equal(sentFocus("  im targeting   llm inference\nroles, not ci/cd "), "im targeting llm inference roles, not ci/cd");
  assert.equal(sentFocus("x".repeat(700)).length, 600);
  assert.equal(sentFocus(REASONS[5]), REASONS[5], "the owner's reasons go as typed, typos included");
  assert.equal(sentFocus(""), "");
});

test("counts read as pass, partial, fail of n; none is a dash", () => {
  assert.equal(countCell({ pass: 2, partial: 7, fail: 1 }), "2 pass, 7 partial, 1 fail of 10");
  assert.equal(countCell({ pass: 0, partial: 0, fail: 0 }), "–");
  assert.equal(countCell(null), "–");
});

test("misses are counted per part, a project may miss several, and one missing none is counted apart", () => {
  const m = (tool, real_users, kind_built) => ({ tool: { missed: tool, why: "" }, real_users: { missed: real_users, why: "" }, kind_built: { missed: kind_built, why: "" } });
  assert.deepEqual(missTally([m(true, true, false), m(false, true, false), m(false, false, false)]), { n: 3, several: 1, none: 1, tool: 1, real_users: 2, kind_built: 0 });
  assert.deepEqual(MISS_REASONS.map(i => REASONS[i].slice(0, 20)), ["Projects where I bui", "I want to practice m"], "reasons 2 and 4");
  assert.deepEqual(MISS_SCHEMA.required, MISS_PARTS);
});

test("the parts arm's says-so sentences: a why_person sentence that says the project does not do something", () => {
  assert.deepEqual(declaresNot("You led launches. This one is a deck, not a working app, because the data is private."), ["This one is a deck, not a working app, because the data is private."]);
  assert.deepEqual(declaresNot("It isn't tested with users. You know the field."), ["It isn't tested with users."]);
  assert.deepEqual(declaresNot("You built dashboards before. Nothing here is new to you."), [], "a word with no inside is no negation");
  assert.deepEqual(declaresNot(""), []);
});

test("two request bodies differ line by line: a line only in one side, and a top-level key that differs", () => {
  const b = (user, sys = "S") => ({ model: "m", system: [{ type: "text", text: sys }], messages: [{ role: "user", content: user }] });
  assert.deepEqual(bodyDiff(b("a\nb"), b("a\nb")), []);
  assert.deepEqual(bodyDiff(b("a\nb"), b("a\nx\nb")), [{ where: "user message", side: "three", text: "x" }]);
  assert.deepEqual(bodyDiff(b("a\nb"), b("b")), [{ where: "user message", side: "two", text: "a" }]);
  assert.deepEqual(bodyDiff({ ...b("a"), max_tokens: 1 }, { ...b("a"), max_tokens: 2 }), [{ where: "max_tokens", side: "differs", text: "1 → 2" }]);
});
