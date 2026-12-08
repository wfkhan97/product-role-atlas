// web/companies.js (2026-12-07, COMPANY_DIRECTORY_ENABLED): the company directory the company boxes suggest from,
// data/companies.json. Word-start matching in any case and without diacritics, other names, tickers on the whole text
// only, postings first, the cap of eight, the live jobs file's employers over the baked flag, and the one load.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { web, root, require } from "./_load.mjs";

const file = path.join(web, "companies.js");
const C = require(file);
// a fresh module (its own load cache)
const fresh = () => { delete require.cache[require.resolve(file)]; return require(file); };

const DATA = {
  generated: "2026-12-07",
  kinds: ["public", "venture-backed", "other"],
  sectors: ["Technology", "Telecommunications", "Financials"],
  sources: [
    { id: "sec_company_tickers_exchange", name: "SEC EDGAR", url: "https://example.org/sec", date_read: "2026-12-07" },
    { id: "jobs", name: "Our postings", url: "https://example.org/jobs", date_read: "2026-12-06" },
  ],
  companies: [
    ["Meta Platforms", ["Facebook"], ["META"], 0, 0, [0], 1],
    ["Apple", [], ["AAPL"], 0, 0, [0], 1, null],
    ["AT&T", [], ["T"], 0, 1, [0], 0],
    ["T. Rowe Price", [], ["TROW"], 0, 2, [0], 0],
    ["Bank of America", ["BofA"], ["BAC"], 0, 2, [0, 1], 1, "Bank of America Corporation"],
    ["Nestlé", [], [], 2, -1, [], 0],
    ["Metabase", [], [], 1, 0, [1], 0],
    ["Ometa Labs", [], [], 1, 0, [1], 1],
    ["Social Meta", [], [], 1, 0, [1], 0],
    ["Meta", [], [], 2, -1, [], 0],
  ],
};
const IX = C.index(DATA);
const names = (text, opts) => C.search(IX, text, opts).map(r => r.name);

test("index: one row per company, the generated date kept", () => {
  assert.equal(IX.size, DATA.companies.length);
  assert.equal(IX.generated, "2026-12-07");
});

test("empty or whitespace text (or only punctuation) finds nothing", () => {
  for (const t of ["", "   ", "\t\n", null, undefined, ".',-"]) assert.deepEqual(C.search(IX, t), [], JSON.stringify(t));
});

test("the result's shape: the words for kind and sector, the sources resolved, postings a boolean, jobsName defaulting to name", () => {
  const [boa] = C.search(IX, "bank");
  assert.deepEqual(boa, {
    name: "Bank of America", others: ["BofA"], tickers: ["BAC"], kind: "public", sector: "Financials",
    sources: [DATA.sources[0], DATA.sources[1]], postings: true, jobsName: "Bank of America Corporation", hint: null,
  });
  const [apple] = C.search(IX, "apple");
  assert.equal(apple.jobsName, "Apple", "a null jobsName is the name");
  assert.equal(apple.postings, true);
  const [nestle] = C.search(IX, "nestle");
  assert.equal(nestle.sector, null, "-1 is no sector");
  assert.equal(nestle.kind, "other");
  assert.deepEqual(nestle.sources, []);
  assert.equal(nestle.postings, false);
  assert.equal(nestle.jobsName, "Nestlé");
  // a result is a copy: changing it leaves the index alone
  boa.others.push("x"); boa.sources[0].name = "changed";
  assert.deepEqual(C.search(IX, "bank")[0].others, ["BofA"]);
  assert.equal(C.search(IX, "bank")[0].sources[0].name, "SEC EDGAR");
});

test("word-start matching: a later word matches, a mid-word substring never does", () => {
  assert.deepEqual(names("america"), ["Bank of America"]);
  assert.deepEqual(names("rowe"), ["T. Rowe Price"]);
  assert.deepEqual(names("merica"), []);
  assert.deepEqual(names("etabase"), []);
  assert.ok(!names("meta").includes("Ometa Labs"), "Ometa does not match meta");
  assert.deepEqual(names("labs"), ["Ometa Labs"]);
});

test("any case, diacritics ignored on either side, whitespace collapsed", () => {
  assert.deepEqual(names("APPLE"), ["Apple"]);
  assert.deepEqual(names("aPpL"), ["Apple"]);
  assert.deepEqual(names("nestle"), ["Nestlé"]);
  assert.deepEqual(names("NESTLÉ"), ["Nestlé"]);
  assert.deepEqual(names("  bank   of  "), ["Bank of America"]);
});

test("several words match from a word start on", () => {
  assert.deepEqual(names("meta pl"), ["Meta Platforms"]);
  assert.deepEqual(names("bank of am"), ["Bank of America"]);
  assert.deepEqual(names("of america"), ["Bank of America"]);
  assert.deepEqual(names("ank of"), []);
  assert.deepEqual(names("bank america"), [], "the words must be in a row");
});

test("norm and bare: & and + are the word and, . and apostrophes go, the rest a space; a leading the and trailing legal words off", () => {
  assert.equal(C.norm("AT&T"), "at and t");
  assert.equal(C.norm("P&G"), "p and g");
  assert.equal(C.norm("Procter & Gamble"), C.norm("procter and gamble"));
  assert.equal(C.norm("Ben+Jerry\u2019s"), "ben and jerrys");
  assert.equal(C.norm("  T. Rowe   Price, Inc. "), "t rowe price inc");
  assert.equal(C.norm("Nestlé-Purina"), "nestle purina");
  assert.equal(C.bare("the walt disney company"), "walt disney");
  assert.equal(C.bare("apple inc"), "apple");
  assert.equal(C.bare("acme holdings co ltd"), "acme holdings");
  assert.equal(C.bare("eli lilly and company"), "eli lilly", "an and before a legal word goes with it");
  assert.equal(C.bare("procter and gamble"), "procter and gamble", "an and elsewhere stays");
  assert.equal(C.bare("the"), "the", "nothing left: unchanged");
  assert.equal(C.bare("company"), "company");
  assert.equal(C.bare("the company"), "company");
  assert.deepEqual(C.LEGAL, ["inc", "incorporated", "corp", "corporation", "co", "company", "companies", "ltd", "limited", "llc", "plc", "lp", "llp"]);
});

test("punctuation does not block a match: AT&T as at&t, T. Rowe as t rowe or t. rowe", () => {
  assert.deepEqual(names("at&t"), ["AT&T"]);
  assert.deepEqual(names("at and t"), ["AT&T"]);
  assert.deepEqual(names("AT&"), ["AT&T"]);
  assert.deepEqual(names("t rowe"), ["T. Rowe Price"]);
  assert.deepEqual(names("t. rowe"), ["T. Rowe Price"]);
  assert.deepEqual(names("t.rowe"), ["T. Rowe Price"], "one word, found squashed");
});

test("other names match from a word start: Facebook finds Meta, BofA finds Bank of America", () => {
  assert.deepEqual(names("facebook"), ["Meta Platforms"]);
  assert.deepEqual(names("face"), ["Meta Platforms"]);
  assert.deepEqual(names("bofa"), ["Bank of America"]);
  assert.deepEqual(names("acebook"), []);
});

test("a ticker matches only the whole text (or the text without its legal words), in any case", () => {
  assert.deepEqual(names("aapl"), ["Apple"]);
  assert.deepEqual(names("AAPL"), ["Apple"]);
  assert.deepEqual(names("aap"), [], "a ticker's start is no match");
  assert.deepEqual(names("aapl x"), []);
  assert.deepEqual(names("aapl inc"), ["Apple"], "the bare text is the ticker");
  assert.deepEqual(names("bac"), ["Bank of America"]);
  assert.deepEqual(names("ba"), ["Bank of America"], "the name's start, not the ticker");
  // "t": AT&T by its ticker (a whole match) before T. Rowe Price, whose name has the word t
  assert.deepEqual(names("t"), ["AT&T", "T. Rowe Price"]);
});

test("order: whole matches first whatever the postings; then postings first, a complete word > the start > a later word, then array order", () => {
  // whole: Meta Platforms (its ticker META, postings) before Meta (its name, no postings); then no postings: Social
  // Meta (a complete word) before Metabase (a start)
  assert.deepEqual(names("meta"), ["Meta Platforms", "Meta", "Social Meta", "Metabase"]);
  const flat = C.index({ ...DATA, companies: DATA.companies.map(r => { const c = r.slice(); c[6] = 0; return c; }) });
  assert.deepEqual(C.search(flat, "meta").map(r => r.name), ["Meta", "Meta Platforms", "Social Meta", "Metabase"]);
  // whole: name > other name > ticker; then the name's ranks above the other names' ranks
  const rows = [["Alpha Beta", ["Gamma"], [], 0, 0, [], 0], ["Zed", ["Alpha"], [], 0, 0, [], 0], ["Alphabet", [], [], 0, 0, [], 0],
    ["Tick", [], ["ALPHA"], 0, 0, [], 0], ["Beta Alpha", [], [], 0, 0, [], 0], ["Ypsilon", ["Alpha Omega"], [], 0, 0, [], 0],
    ["Omikron", ["Alphanumeric"], [], 0, 0, [], 0], ["Alpha", [], [], 0, 0, [], 0]];
  const ix = C.index({ ...DATA, companies: rows });
  assert.deepEqual(C.search(ix, "alpha").map(r => r.name), ["Alpha", "Zed", "Tick", "Alpha Beta", "Beta Alpha", "Alphabet", "Ypsilon", "Omikron"]);
  // with postings, a whole match still goes first; postings order the rest
  const post = C.index({ ...DATA, companies: rows.map((r, i) => { const c = r.slice(); c[6] = i === 6 ? 1 : 0; return c; }) });
  assert.deepEqual(C.search(post, "alpha").map(r => r.name), ["Alpha", "Zed", "Tick", "Omikron", "Alpha Beta", "Beta Alpha", "Alphabet", "Ypsilon"]);
  // array order breaks a tie
  const tie = C.index({ ...DATA, companies: [["Acme Two", [], [], 0, 0, [], 0], ["Acme One", [], [], 0, 0, [], 0]] });
  assert.deepEqual(C.search(tie, "acme").map(r => r.name), ["Acme Two", "Acme One"]);
});

// ---------- the cases found on the real file (2026-12-07 review) ----------
const row = (name, others = [], tickers = [], postings = 1) => [name, others, tickers, 0, 0, [0], postings];
const find = (rows, text) => C.search(C.index({ ...DATA, companies: rows }), text).map(r => r.name);

test("ge: GE Aerospace (the complete word) before General Motors (a start), with or without GE as an other name", () => {
  assert.deepEqual(find([row("General Motors", ["GM"]), row("GE Aerospace")], "ge"), ["GE Aerospace", "General Motors"]);
  assert.deepEqual(find([row("General Motors", ["GM"]), row("GE Aerospace", ["GE", "General Electric"])], "ge"), ["GE Aerospace", "General Motors"]);
});

test("eli: Eli Lilly (the complete word) before EliseAI (a start) within a postings group; the postings rule still comes first", () => {
  assert.deepEqual(find([row("EliseAI"), row("Eli Lilly", ["Lilly"])], "eli"), ["Eli Lilly", "EliseAI"]);
  assert.deepEqual(find([row("EliseAI", [], [], 0), row("Eli Lilly", ["Lilly"], [], 0)], "eli"), ["Eli Lilly", "EliseAI"]);
  // the owner's rule: a company with postings before a better word match without (Eli Lilly is still among the eight)
  assert.deepEqual(find([row("EliseAI"), row("Eli Lilly", ["Lilly"], [], 0)], "eli"), ["EliseAI", "Eli Lilly"]);
});

test("p&g finds Procter & Gamble (its other name, whole) before PG&E; procter and gamble is its whole name", () => {
  const rows = [row("PG&E", ["pgecorp"]), row("Procter & Gamble", ["Gillette", "P&G"])];
  assert.deepEqual(find(rows, "p&g"), ["Procter & Gamble"]);
  assert.deepEqual(find(rows, "P & G"), ["Procter & Gamble"]);
  assert.deepEqual(find(rows, "procter and gamble"), ["Procter & Gamble"]);
  assert.deepEqual(find(rows, "procter & gamble"), ["Procter & Gamble"]);
  assert.deepEqual(find(rows, "pg"), ["PG&E"]);
});

test("a&m finds Alvarez & Marsal (no postings) first, though nine names with postings start with A&M", () => {
  const rows = [...Array.from({ length: 9 }, (_, i) => row(`A&M Partners ${i}`)), row("Alvarez & Marsal", ["A&M"], [], 0)];
  const r = find(rows, "a&m");
  assert.equal(r.length, 8);
  assert.equal(r[0], "Alvarez & Marsal");
});

test("a company without postings whose whole name is typed is first, though eight prefix matches with postings exist", () => {
  const rows = [...Array.from({ length: 9 }, (_, i) => row(`Acme Labs ${i}`)), row("Acme", [], [], 0)];
  const r = find(rows, "acme");
  assert.equal(r.length, 8);
  assert.deepEqual(r.slice(0, 2), ["Acme", "Acme Labs 0"]);
});

test("a ticker typed whole beats prefix and word matches with postings", () => {
  const rows = [...Array.from({ length: 9 }, (_, i) => row(`ZZ Top ${i}`)), row("Zebra Technologies", [], ["ZBRA", "ZZ"], 0)];
  assert.equal(find(rows, "zz")[0], "Zebra Technologies");
  assert.equal(find(rows, "ZZ").length, 8);
});

test("a leading the and trailing legal words: the hartford, apple inc, the walt disney company, ford motor company, bain and co", () => {
  const rows = [row("The Hartford"), row("Hartford HealthCare", [], [], 0), row("Apple"), row("Apple Hospitality REIT"),
    row("Walt Disney", ["Disney"]), row("Ford Motor", ["Ford"]), row("Bain Capital"), row("Bain & Company")];
  assert.equal(find(rows, "the hartford")[0], "The Hartford");
  assert.equal(find(rows, "hartford")[0], "The Hartford", "the stored name's bare form, typed without the");
  assert.equal(find(rows, "apple inc")[0], "Apple");
  assert.equal(find(rows, "Apple, Inc.")[0], "Apple");
  assert.deepEqual(find(rows, "the walt disney company"), ["Walt Disney"]);
  assert.deepEqual(find(rows, "ford motor company"), ["Ford Motor"]);
  assert.equal(find(rows, "bain and co")[0], "Bain & Company");
  assert.equal(find(rows, "bain & company")[0], "Bain & Company");
  // the other way: names stored with the legal words, typed without
  const stored = [row("Apple Inc."), row("The Walt Disney Company"), row("Eli Lilly and Company")];
  assert.deepEqual(find(stored, "apple"), ["Apple Inc."]);
  assert.deepEqual(find(stored, "walt disney"), ["The Walt Disney Company"]);
  assert.deepEqual(find(stored, "eli lilly"), ["Eli Lilly and Company"]);
  // "the" alone is a word, not stripped to nothing
  assert.deepEqual(find([row("The Trade Desk"), row("Theorem")], "the"), ["The Trade Desk", "Theorem"]);
});

test("squashed: exxonmobil finds Exxon Mobil, jpmorgan finds JP Morgan, jp morgan finds JPMorgan Chase; four characters at least", () => {
  assert.deepEqual(find([row("Exxon Mobil", ["Exxon"])], "exxonmobil"), ["Exxon Mobil"]);
  assert.deepEqual(find([row("JP Morgan")], "jpmorgan"), ["JP Morgan"]);
  assert.deepEqual(find([row("JPMorgan Chase", ["Chase", "J.P. Morgan"])], "jp morgan"), ["JPMorgan Chase"]);
  assert.deepEqual(find([row("Zed", ["Ex Xon Mobil"])], "exxonmob"), ["Zed"], "an other name squashed too");
  assert.deepEqual(find([row("J P M Group")], "jpm"), [], "three characters: no squashed match");
  assert.deepEqual(find([row("Mobil Exxon")], "exxonmobil"), [], "squashed from the start only");
  // the weakest rank: an other name's word start goes before it
  assert.deepEqual(find([row("Exxon Mobil"), row("Zed", ["Exxonmobil Chemical"])], "exxonmobil"), ["Zed", "Exxon Mobil"]);
});

test("the hint (index 8) for same-named rows: kept and returned, never searched; a 0 at index 7 is no jobs name", () => {
  const rows = [
    ["Glow", [], [], 1, 0, [1], 1, 0, "glow.io"],                 // a hint, no jobs name
    ["Glow", [], [], 1, -1, [0], 0, "Glow Inc", "glowing.com"],  // both
    ["Glowforge", [], [], 1, 0, [1], 0],                          // neither
    ["Mosaic", [], ["MOS"], 0, 0, [0], 0, null, "MOS"],           // a ticker as the hint, jobs name null
  ];
  const ix = C.index({ ...DATA, companies: rows });
  const r = C.search(ix, "glow");
  assert.deepEqual(r.map(x => [x.name, x.jobsName, x.hint]), [["Glow", "Glow", "glow.io"], ["Glow", "Glow Inc", "glowing.com"], ["Glowforge", "Glowforge", null]]);
  assert.equal(C.search(ix, "mosaic")[0].hint, "MOS");
  assert.equal(C.search(ix, "mosaic")[0].jobsName, "Mosaic");
  assert.equal(C.search(IX, "apple")[0].hint, null, "a row of eight fields has no hint");
  assert.deepEqual(C.search(ix, "glow.io"), [], "the hint is not searched");
  assert.deepEqual(C.search(ix, "glowing"), [], "nor its words");
  // open by a jobs name of 0 does not count "0"
  assert.equal(C.search(ix, "glow", { open: ["0"] }).some(x => x.postings), false);
});

test("at most eight; opts.limit lowers the cap and never raises it", () => {
  const many = C.index({ ...DATA, companies: Array.from({ length: 20 }, (_, i) => [`Acme ${i}`, [], [], 0, 0, [], i % 2]) });
  const all = C.search(many, "acme");
  assert.equal(all.length, 8);
  assert.deepEqual(all.map(r => r.name), ["Acme 1", "Acme 3", "Acme 5", "Acme 7", "Acme 9", "Acme 11", "Acme 13", "Acme 15"], "postings first, in array order");
  assert.equal(C.search(many, "acme", { limit: 3 }).length, 3);
  assert.equal(C.search(many, "acme", { limit: 50 }).length, 8);
  assert.deepEqual(C.search(many, "acme", { limit: 0 }), []);
  assert.equal(C.MAX, 8);
});

test("opts.open (a Set or an array of the live employers) replaces the baked postings flag, by name or jobsName", () => {
  const open = new Set(["Metabase", "Bank of America Corporation"]);
  const r = C.search(IX, "meta", { open });
  assert.deepEqual(r.map(x => x.name), ["Meta", "Meta Platforms", "Metabase", "Social Meta"], "the whole matches (name, then ticker) first; then the open one");
  assert.deepEqual(r.map(x => x.postings), [false, false, true, false], "Meta Platforms' baked 1 gives way");
  assert.equal(C.search(IX, "bank", { open: ["Bank of America Corporation"] })[0].postings, true, "found by jobsName, from an array");
  assert.equal(C.search(IX, "bank", { open: ["Bank of America"] })[0].postings, true, "found by name");
  assert.equal(C.search(IX, "bank", { open: [] })[0].postings, false, "an empty list: nobody has postings");
  assert.equal(C.search(IX, "bank")[0].postings, true, "without opts.open, the baked flag again");
});

test("load: data/companies.json asked once, the promise kept; a failed load is retried on the next call", async () => {
  const M = fresh();
  const asked = [];
  const getJson = async url => { asked.push(url); return DATA; };
  const p1 = M.load(getJson), p2 = M.load(getJson);
  assert.equal(p1, p2, "the same promise");
  const ix = await p1;
  await M.load(getJson);
  assert.deepEqual(asked, ["data/companies.json"]);
  assert.deepEqual(M.search(ix, "apple").map(r => r.name), ["Apple"]);

  const N = fresh();
  let calls = 0;
  const flaky = async () => { calls++; if (calls === 1) throw new Error("offline"); return DATA; };
  await assert.rejects(N.load(flaky), /offline/);
  const again = await N.load(flaky);
  assert.equal(calls, 2, "asked again after the failure");
  assert.equal(again.size, DATA.companies.length);
  await N.load(flaky);
  assert.equal(calls, 2, "kept once it worked");

  const S = fresh();
  let n = 0;
  const throwsSync = () => { n++; if (n === 1) throw new Error("sync"); return DATA; };
  await assert.rejects(S.load(throwsSync), /sync/, "a getJson that throws is a rejected promise, not a throw");
  assert.equal((await S.load(throwsSync)).size, DATA.companies.length);
});

test("no DOM and no fetch at load: requiring the module asks for nothing", () => {
  const code = fs.readFileSync(file, "utf8").replace(/\/\*[^]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  assert.doesNotMatch(code, /\bdocument\b|\bfetch\(|\bwindow\b|\blocalStorage\b/);
});

// ---------- the real file, when the pipeline has written it ----------
const realPath = path.join(web, "data", "companies.json");
const hasReal = fs.existsSync(realPath);
const skipReal = !hasReal && "web/data/companies.json is not written yet";
let realIx = null, realData = null;
const real = () => { if (!realIx) { realData = JSON.parse(fs.readFileSync(realPath, "utf8")); realIx = C.index(realData); } return realIx; };

test("the real data/companies.json: every row parses, and a search per keystroke averages under 5 ms", { skip: skipReal }, () => {
  const ix = real(), data = realData;
  assert.ok(Array.isArray(data.kinds) && Array.isArray(data.sectors) && Array.isArray(data.sources) && Array.isArray(data.companies));
  for (const [i, r] of data.companies.entries()) {
    const at = `row ${i} (${JSON.stringify(r[0])})`;
    assert.ok(typeof r[0] === "string" && r[0].trim(), `${at}: a name`);
    assert.ok(Array.isArray(r[1]) && r[1].every(s => typeof s === "string"), `${at}: other names`);
    assert.ok(Array.isArray(r[2]) && r[2].every(s => typeof s === "string"), `${at}: tickers`);
    assert.ok(Number.isInteger(r[3]) && data.kinds[r[3]] != null, `${at}: a kind`);
    assert.ok(Number.isInteger(r[4]) && (r[4] === -1 || data.sectors[r[4]] != null), `${at}: a sector or -1`);
    assert.ok(Array.isArray(r[5]) && r[5].every(k => Number.isInteger(k) && data.sources[k]), `${at}: sources`);
    assert.ok(r[6] === 0 || r[6] === 1, `${at}: postings 0 or 1`);
    assert.ok(r[7] == null || r[7] === 0 || (typeof r[7] === "string" && r[7].trim()), `${at}: jobsName (or 0 before a hint)`);
    assert.ok(r[8] == null || (typeof r[8] === "string" && r[8].trim()), `${at}: hint`);
  }
  assert.equal(ix.size, data.companies.length);
  const first = data.companies[0][0];
  assert.equal(C.search(ix, first)[0].name, first, "the first company finds itself first");
  // every prefix of a few typed names, as a person types them, and the review's cases
  const typed = ["g", "go", "goo", "goog", "googl", "google", "a", "am", "ama", "amaz", "amazon", "m", "mi", "mic", "micro", "microsoft",
    "b", "ba", "ban", "bank", "bank ", "bank o", "bank of", "bank of a", "j", "jp", "jpm", "jp morgan", "s", "st", "str", "stripe", "x", "zz",
    "the", "the walt disney company", "procter and gamble", "exxonmobil", "ge", "eli", "p&g", "a&m", "apple inc"];
  for (const t of typed) C.search(ix, t);   // warm
  // the fastest of ten passes over the typed list: a loaded machine slows some passes (load 22 on 2026-12-08 made the
  // mean of all ten 6 ms), and the fastest one measures the search, not the machine
  let perSearch = Infinity;
  for (let k = 0; k < 10; k++) {
    const t0 = process.hrtime.bigint();
    for (const t of typed) { const r = C.search(ix, t); assert.ok(r.length <= 8); }
    perSearch = Math.min(perSearch, Number(process.hrtime.bigint() - t0) / 1e6 / typed.length);
  }
  // 5 ms, not 1: the whole suite runs in parallel and the file roughly doubles with the SEC list (0.35 ms alone)
  assert.ok(perSearch < 5, `a search took ${perSearch.toFixed(3)} ms on average in the fastest pass`);
  for (const r of C.search(ix, "a")) {
    assert.equal(typeof r.name, "string"); assert.equal(typeof r.postings, "boolean"); assert.equal(typeof r.jobsName, "string");
    assert.ok(data.kinds.includes(r.kind)); assert.ok(r.sector === null || data.sectors.includes(r.sector));
  }
});

test("the real file: the review's cases find their company among the eight", { skip: skipReal }, () => {
  const ix = real(), have = new Set(realData.companies.map(r => r[0])), fails = [];
  const cases = [["procter and gamble", "Procter & Gamble"], ["p&g", "Procter & Gamble"], ["a&m", "Alvarez & Marsal"], ["bain and co", "Bain & Company"],
    ["exxonmobil", "Exxon Mobil"], ["apple inc", "Apple"], ["ford motor company", "Ford Motor"], ["the walt disney company", "Walt Disney"],
    ["ge", "GE Aerospace"], ["eli", "Eli Lilly"], ["jp morgan", "JPMorgan Chase"]];
  for (const [t, want] of cases) if (have.has(want) && !C.search(ix, t).some(r => r.name === want)) fails.push(`${t} -> ${want}`);
  assert.deepEqual(fails, []);
  if (have.has("GE Aerospace")) assert.equal(C.search(ix, "ge")[0].name, "GE Aerospace");
  if (have.has("Procter & Gamble")) assert.equal(C.search(ix, "p&g")[0].name, "Procter & Gamble");
});

// Every alias name in pipeline/company_aliases.json, typed, finds its company among the eight. A failure where the
// alias is absent from the published row is the publish side's (pipeline/company_directory.py), not this module's.
test("the real file: every alias in pipeline/company_aliases.json finds its company among the eight", { skip: skipReal }, () => {
  const ix = real(), rows = new Map(realData.companies.map(r => [r[0], r]));
  const aliases = JSON.parse(fs.readFileSync(path.join(root, "pipeline", "company_aliases.json"), "utf8"));
  const fails = [];
  let checked = 0;
  for (const [key, entry] of Object.entries(aliases)) {
    if (key.startsWith("_") || !rows.has(key)) continue;
    for (const alias of (entry && entry.names) || []) {
      checked++;
      const got = C.search(ix, alias).map(r => r.name);
      if (!got.includes(key)) fails.push(`${JSON.stringify(alias)} -> ${key} (${rows.get(key)[1].includes(alias) ? "in the row" : "absent from the row"}; got ${got.slice(0, 3).join(", ") || "nothing"})`);
    }
  }
  assert.ok(checked > 0, "some aliases checked");
  assert.equal(fails.length, 0, `${fails.length} of ${checked} alias names do not find their company:\n  ${fails.join("\n  ")}`);
});

// Same-named results each carry a hint, and the hints differ (the owner, 2026-12-07: "glow" gives two rows named Glow,
// "eon" gives Eon and EON).
test("the real file: results that share a name (ignoring case) for glow and eon each have a hint, and the hints differ", { skip: skipReal }, () => {
  const ix = real(), bad = [];
  for (const t of ["glow", "eon"]) {
    const r = C.search(ix, t);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      if (r[i].name.toLowerCase() !== r[j].name.toLowerCase()) continue;
      if (!r[i].hint || !r[j].hint || r[i].hint === r[j].hint) bad.push(`${t}: ${r[i].name} (${r[i].hint}) / ${r[j].name} (${r[j].hint})`);
    }
  }
  assert.deepEqual(bad, []);
});
