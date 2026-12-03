// web/levels.js: Explore careers' level filter (PLAN.md "Explore careers filters by level", 2026-12-02). The four
// words against the three sets' level ids in the real data files, each role's postings by level as Atlas.index()
// carries them, the years and student default with its boundaries, the kept choice, the filter and a card's line.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, readJson, atlasFactory, Matcher } from "./_load.mjs";

const Copy = require(path.join(web, "copy.js"));
const Jobs = require(path.join(web, "jobs.js"));
const L = require(path.join(web, "levels.js"));
const M = readJson("graph_mba.json"), T = readJson("graph_tech.json"), G = readJson("graph.json");
const atlas = () => atlasFactory({ load: url => JSON.parse(fs.readFileSync(path.join(web, url), "utf8")), Matcher, config: () => ({ TECH_ENABLED: true }) });

// the fold written out once more by hand: a senior manager is still a manager, a group manager leads, a VP and a chief
// officer sit with the directors (web/jobs.js FOUR)
const FOLD = { associate: "associate", mid: "mid", senior: "mid", staff: "staff", group: "staff", director: "director", vp: "director", cpo: "director" };

test("the four words are Find jobs' words, in ladder order", () => {
  assert.deepEqual(L.IDS, ["associate", "mid", "staff", "director"]);
  assert.deepEqual(L.labels("mba"), Copy.jobs.levels);
  assert.deepEqual(L.labels("product"), Copy.jobs.levels);
  assert.deepEqual(L.labels("tech"), Copy.jobs.levelsTech);
  assert.equal(L.PREF, "explore.level");
});

test("every level id of the three sets and of every ladder maps to one of the four words, as Find jobs folds it", () => {
  for (const [set, X] of [["mba", M], ["tech", T], ["product", G]]) {
    assert.deepEqual(X.levels, Object.keys(FOLD), `${set}: the eight shared level ids`);
    for (const id of X.levels) {
      assert.equal(L.wordOf(set, id), FOLD[id], `${set} ${id}`);
      assert.equal(L.wordOf(set, id), Jobs.levelWord({ set, level: id }), `${set} ${id}: the same word as a Find jobs card`);
    }
    for (const [name, ladder] of Object.entries(X.ladders || {})) for (const id of Object.keys(ladder.levels)) assert.ok(L.IDS.includes(L.wordOf(set, id)), `${set} ladder ${name}: ${id}`);
  }
  assert.equal(L.wordOf("mba", "nonsense"), null);
});

test("a ladder's own words: every ladder of the three sets has a short word per group, and a bank's Associate is never Manager", () => {
  const ladders = [...Object.entries(M.ladders).map(([k, v]) => ["mba", k, v.levels]), ...Object.entries(T.ladders).map(([k, v]) => ["tech", k, v.levels]), ["product", "product", G.level_labels]];
  assert.ok(ladders.length >= 7, `${ladders.length} ladders`);
  for (const [set, name, levels] of ladders) {
    const w = L.ladderWords(levels, set);
    for (const id of L.IDS) {
      assert.ok(w[id] && w[id].length <= L.LABEL_MAX, `${set}:${name} ${id}: "${w[id]}" fits a phone card`);
      assert.equal(w[id][0], w[id][0].toUpperCase(), `${set}:${name} ${id} starts with a capital`);
      const own = L.ladderWord(levels, id);
      const ids = Object.keys(FOLD).filter(x => FOLD[x] === id && levels[x]);
      if (ids.length) assert.ok(own && levels[ids[0]].replace(/Vice President/g, "VP").toLowerCase().startsWith(own.split(" / ")[0].toLowerCase()), `${set}:${name} ${id}: "${own}" starts with the ladder's own first label`);
      else { assert.equal(own, null, `${set}:${name} ${id}: no level on the ladder`); assert.equal(w[id], L.labels(set)[id], "the shared word stands in"); }
    }
  }
  // the words the owner's case turns on, from the real files
  assert.equal(L.ladderWord(M.ladders.bank.levels, "mid"), "Associate / VP");
  assert.equal(L.ladderWord(M.ladders.bank.levels, "associate"), "Analyst");
  assert.equal(L.ladderWord(M.ladders.corporate.levels, "mid"), "Manager / Senior manager");
  assert.equal(L.ladderWord(M.ladders.corporate.levels, "associate"), "Analyst / associate");
  assert.equal(L.ladderWord(M.ladders.consulting.levels, "mid"), "Consultant / Associate");
  assert.equal(L.ladderWord(T.ladders.bank.levels, "mid"), "Associate / AVP");
  // the rule on its own: parts deduplicated in any case, the first alone when two are too long
  assert.equal(L.ladderWord({ mid: "Manager / manager", senior: "Senior manager" }, "mid"), "Manager / Senior manager");
  assert.equal(L.ladderWord({ associate: "analyst / A very long second part here" }, "associate"), "Analyst");
  assert.equal(L.ladderWord({}, "mid"), null);
});

test("the boxes take the ladder's words when every role on screen shares it, the shared words otherwise", async () => {
  const A = atlas(), ix = await A.index();
  const field = id => ix.groups.find(g => g.id === id).roles.map(r => ix.roles[r]);
  const fin = L.boxWords(field("finance"));
  assert.equal(fin.ladder, "mba:corporate"); assert.equal(fin.words.mid, "Manager / Senior manager");
  const bank = L.boxWords(field("banking_investing"));
  assert.equal(bank.ladder, null, "banks and corporate roles: mixed"); assert.deepEqual(bank.words, Copy.jobs.levels);
  // on that mixed field each card still reads its own ladder: the banking associate is Associate, not Manager
  assert.equal(L.roleWords(ix.roles.ib_associate).mid, "Associate / VP");
  assert.equal(L.roleWords(ix.roles.treasury).mid, "Manager / Senior manager");
  const legal = L.boxWords(field("legal"));
  assert.equal(legal.ladder, "tech:legal"); assert.equal(legal.words.associate, "Associate counsel");
  assert.deepEqual(L.boxWords([ix.roles.ib_associate, ix.roles["tech.software_engineer"]]).words, Copy.jobs.levels, "mixed sets: the business words");
  assert.deepEqual(L.boxWords([]).words, Copy.jobs.levels);
  // the count the PLAN gives: 8 of the 11 MBA fields and the 5 tech fields are one ladder
  const single = ix.groups.filter(g => g.set !== "product").filter(g => L.boxWords(field(g.id)).ladder);
  assert.equal(single.length, 13, single.map(g => g.id).join(", "));
  await A.product();
  assert.equal(L.boxWords(field("product")).ladder, "product:product");
});

test("the index carries each role's postings by level: the MBA and tech sets' by_level (the year's postings), the product set's open US postings", async () => {
  const A = atlas(), ix = await A.index();
  let nm = 0, nt = 0;
  // the MBA set's own Product field is not in the index (the product set stands for it, web/atlas.js)
  for (const [f, r] of Object.entries(M.roles).filter(([f]) => ix.roles[f])) {
    const x = ix.roles[f]; assert.deepEqual(x.byLevel, r.by_level, f);
    assert.deepEqual(x.ladderLevels, M.ladders[r.ladder].levels, `${f}: its own ladder's labels`); assert.equal(x.ladderKey, "mba:" + r.ladder);
    const c = L.countsOf(x), want = Object.fromEntries(L.IDS.map(id => [id, 0]));
    for (const [lv, n] of Object.entries(r.by_level)) want[FOLD[lv]] += n;
    assert.deepEqual(c, want, `${f}: folded`);
    assert.equal(L.IDS.reduce((a, id) => a + c[id], 0), r.n, `${f}: the levels add up to the role's postings of the year`);
    nm++;
  }
  for (const [f, r] of Object.entries(T.roles)) {
    const x = ix.roles[A.techKey(f)]; assert.deepEqual(x.byLevel, r.by_level, f);
    assert.equal(L.IDS.reduce((a, id) => a + L.countsOf(x)[id], 0), r.n, `tech ${f}`);
    nt++;
  }
  assert.ok(nm >= 50 && nt >= 5, `${nm} MBA and ${nt} tech roles`);
  await A.product();
  const product = Object.values(ix.roles).filter(r => r.set === "product");
  assert.ok(product.length >= 5);
  for (const r of product) {
    const want = {}; for (const j of G.jobs) if (j.family === r.family && j.country === M.meta.country) want[j.level] = (want[j.level] || 0) + 1;
    assert.deepEqual(r.byLevel, want, r.id);
    assert.equal(L.IDS.reduce((a, id) => a + L.countsOf(r)[id], 0), r.nOpen, `${r.id}: the levels add up to its open US postings`);
  }
});

test("roles are not one level: in the real data every MBA and tech role has postings at two or more of the four", async () => {
  const ix = await atlas().index();
  for (const r of Object.values(ix.roles)) {
    const c = L.countsOf(r);
    assert.ok(L.IDS.filter(id => c[id] > 0).length >= 2, `${r.id}: ${JSON.stringify(c)}`);
  }
  // the case in the owner's note: Treasury has analyst or associate, manager, lead and director postings
  assert.ok(L.IDS.every(id => L.countsOf(ix.roles.treasury)[id] > 0), JSON.stringify(L.countsOf(ix.roles.treasury)));
});

test("years of work to levels: each band and both sides of every edge", () => {
  const cases = [
    [0, ["associate"]], [1, ["associate"]], [1.49, ["associate"]],
    [1.5, ["associate", "mid"]], [2, ["associate", "mid"]], [2.49, ["associate", "mid"]], [3, ["associate", "mid"]], [4.49, ["associate", "mid"]],
    [4.5, ["associate", "mid", "staff"]], [5, ["associate", "mid", "staff"]], [5.49, ["associate", "mid", "staff"]],
    [5.5, ["mid", "staff"]], [7.49, ["mid", "staff"]],
    [7.5, ["mid", "staff", "director"]], [8, ["mid", "staff", "director"]], [8.49, ["mid", "staff", "director"]], [11.49, ["mid", "staff", "director"]],
    [11.5, ["mid", "staff", "director"]], [12, ["mid", "staff", "director"]], [12.49, ["mid", "staff", "director"]],
    [12.5, ["staff", "director"]], [30, ["staff", "director"]],
    [-3, ["associate"]], [NaN, ["associate"]],
  ];
  for (const [y, want] of cases) assert.deepEqual(L.forYears(y), want, `${y} years`);
});

test("the default: every level without a résumé, a student's two levels, else the years", () => {
  const all = ["associate", "mid", "staff", "director"];
  assert.deepEqual(L.defaultLevels({}), { levels: all, why: null });
  assert.deepEqual(L.defaultLevels({ read: null, program: true }), { levels: all, why: null }, "a program alone, no résumé: every level");
  const dated = years => ({ years, isStudent: false, roles: [{ title: "Engineer", start: 2019, end: 2024 }] });
  // the owner's case: an MBA student with five years as a data engineer is hired at associate, not manager
  assert.deepEqual(L.defaultLevels({ read: { ...dated(5), isStudent: true } }), { levels: ["associate", "mid"], why: "resume" });
  assert.deepEqual(L.defaultLevels({ read: dated(5), program: true }), { levels: ["associate", "mid"], why: "resume" }, "About you names a program");
  assert.deepEqual(L.defaultLevels({ read: dated(3) }), { levels: ["associate", "mid"], why: "resume" });
  assert.deepEqual(L.defaultLevels({ read: dated(10) }), { levels: ["mid", "staff", "director"], why: "resume" });
  assert.deepEqual(L.defaultLevels({ read: dated(0.5) }), { levels: ["associate"], why: "resume" });
  assert.deepEqual(L.defaultLevels({ read: { years: 0, isStudent: false, roles: [] } }), { levels: all, why: null }, "no dated work: nothing to read");
  assert.deepEqual(L.defaultLevels({ read: { years: 0, isStudent: false, roles: [{ title: "Analyst", start: null }] } }), { levels: all, why: null });
});

test("a kept choice wins over the default and is cleaned; an empty list is a choice", () => {
  const read = { years: 10, isStudent: false, roles: [{ start: 2014 }] };
  assert.deepEqual(L.choose({ saved: ["director", "associate"], read }), { levels: ["associate", "director"], why: "saved" });
  assert.deepEqual(L.choose({ saved: ["associate", "mid", "staff", "director"] }), { levels: L.IDS, why: "saved" }, "all four kept is a choice too");
  assert.deepEqual(L.choose({ saved: [], read }), { levels: [], why: "saved" });
  assert.deepEqual(L.choose({ saved: ["vp", "x"] }), { levels: [], why: "saved" }, "unknown ids drop out");
  assert.deepEqual(L.choose({ saved: "mid", read }), { levels: ["mid", "staff", "director"], why: "resume" }, "not a list: no choice");
  assert.deepEqual(L.choose({ saved: null }), { levels: L.IDS, why: null });
});

test("the filter hides the roles with no postings at a checked level, never with all four checked", () => {
  const role = (id, byLevel, set = "mba") => ({ id, set, byLevel });
  const roles = [role("a", { associate: 5, mid: 10 }), role("b", { director: 3, vp: 1 }), role("c", { senior: 2 }), role("d", {}), role("e", { staff: 1 }, "tech")];
  const ids = f => f.shown.map(r => r.id);
  let f = L.filterRoles(roles, ["associate"]);
  assert.deepEqual(ids(f), ["a", "d"], "d has no levels at all and is never hidden");
  assert.deepEqual(f.hidden.map(r => r.id), ["b", "c", "e"]);
  assert.equal(f.all, false); assert.equal(f.none, false);
  f = L.filterRoles(roles, ["mid"]);
  assert.deepEqual(ids(f), ["a", "c", "d"], "a senior manager posting counts as Manager");
  f = L.filterRoles(roles, ["director", "staff"]);
  assert.deepEqual(ids(f), ["b", "d", "e"]);
  f = L.filterRoles(roles, L.IDS);
  assert.deepEqual(ids(f), ["a", "b", "c", "d", "e"]); assert.equal(f.all, true); assert.deepEqual(f.hidden, []);
  f = L.filterRoles(roles, []);
  assert.equal(f.none, true); assert.deepEqual(ids(f), ["d"]);
  assert.equal(L.atLevels(L.countsOf(roles[0]), ["associate", "mid"]), 15);
});

test("a card's level line: every level with postings, its share, checked or not", () => {
  assert.deepEqual(L.cardLevels({ associate: 1, mid: 300, staff: 0, director: 99 }, ["associate"]), [
    { id: "associate", n: 1, share: "<1%", on: true }, { id: "mid", n: 300, share: "75%", on: false }, { id: "director", n: 99, share: "25%", on: false }]);
  assert.deepEqual(L.cardLevels({ associate: 0, mid: 0, staff: 0, director: 0 }, L.IDS), []);
  assert.equal(L.pct(0, 10), "0%"); assert.equal(L.pct(1, 3), "33%");
});

// ---------- the role page's posting count opens Browse jobs at its step (2026-12-02) ----------
test("wordOfStep: a role page's step as Find jobs' level word; the ids underneath are the same on every ladder", () => {
  assert.deepEqual(["entry", "mid", "senior", "lead", "all", "nonsense", undefined].map(L.wordOfStep), ["associate", "mid", "mid", null, null, null, null]);
  // the step and the word hold the same level ids, so the link shows the step's postings (Find jobs' mid also holds senior)
  const STEP_OF = { associate: "entry", mid: "mid", senior: "senior", staff: "lead", group: "lead", director: "lead", vp: "lead", cpo: "lead" };
  for (const set of ["product", "mba", "tech"]) for (const [id, step] of Object.entries(STEP_OF)) {
    const w = L.wordOfStep(step);
    if (w) assert.equal(Jobs.LEVEL_WORDS[set][id], w, `${set} ${id}`);
  }
  // the bank ladder's mid step is its Associate, and Find jobs files that id under mid as well: the filter is unchanged
  const href = require(path.join(web, "network.js")).jobsHref({ role: { id: "ib_associate", group: "finance" } }, L.wordOfStep("mid"));
  assert.equal(href, "#/jobs?field=finance&role=ib_associate&level=mid");
  assert.equal(Jobs.filterOf(Jobs.parseState(href)).level, "mid");
  assert.equal("#/jobs?" + Jobs.stateQuery(Jobs.parseState(href)), href, "the jobs screen keeps the link as it is");
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(app, /Network\.jobsHref\(\{ role \}, window\.Levels \? Levels\.wordOfStep\(state\.level\) : null\)/, "the role page's count carries its step");
});
