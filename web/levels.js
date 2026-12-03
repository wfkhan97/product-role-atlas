/* Explore careers' level filter (2026-12-02; PLAN.md "Explore careers filters by level"): the pure parts. A role is
   not one level: its postings run from analyst to director, and a role card shows the share of them at each level.
   The four level words are Find jobs' (web/jobs.js LEVEL_WORDS: the eight level ids of the three sets folded to
   associate, mid, staff, director; the tech set has its own words for the same ids): the filter's groups and the
   saved choice. What a person reads is the role's own ladder's words for each group (ladderWord), so a bank's
   Associate never reads as Manager; the boxes take a ladder's words when every role on screen shares it (boxWords).
   The checked levels hide the roles with no postings at any of them. The first choice is the default (defaultLevels:
   a résumé read for its years, or a student's two levels; all four without one); a person's own choice wins from then
   on and is kept with Prefs under PREF. No DOM, no fetch: loads as a classic script after jobs.js (window.Levels) and
   in node (require("web/levels.js")). The words are web/copy.js (Copy.jobs.levels, Copy.explore.levels). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory((root && root.Copy) || require("./copy.js"), (root && root.Jobs) || require("./jobs.js"));
  else root.Levels = factory(root.Copy, root.Jobs);
})(typeof self !== "undefined" ? self : this, function (Copy, Jobs) {
  "use strict";
  const IDS = ["associate", "mid", "staff", "director"];
  const PREF = "explore.level";

  // ---------- the words: a level id of a set to one of the four, and the four's labels ----------
  const wordOf = (set, level) => ((Jobs.LEVEL_WORDS[set] || Jobs.LEVEL_WORDS.mba)[level]) || null;
  const labels = set => Object.fromEntries(Jobs.levelLabels(set));
  // a role's postings by level id (Atlas.index() byLevel) folded to the four words: { associate, mid, staff, director }
  function fold(byLevel, set) {
    const out = Object.fromEntries(IDS.map(id => [id, 0]));
    for (const [level, n] of Object.entries(byLevel || {})) { const w = wordOf(set, level); if (w && n > 0) out[w] += n; }
    return out;
  }
  const countsOf = role => fold(role && role.byLevel, role && role.set);
  // The role page's level steps (Atlas.STEPS: entry, mid, senior, lead; all) to Find jobs' level word, for the link
  // from a role page's posting count (2026-12-02). Entry is associate; mid and senior are both Find jobs' mid (which
  // folds senior into mid, so the link shows mid and senior postings alike); lead spans two words (staff and director)
  // and the filter holds one, so lead and all carry no level. The ids match on every ladder: a bank's mid step is its
  // Associate, and Find jobs files it under its mid word too (the bank-ladder note in PLAN.md Later).
  const STEP_WORD = { entry: "associate", mid: "mid", senior: "mid", lead: null, all: null };
  const wordOfStep = step => Object.prototype.hasOwnProperty.call(STEP_WORD, step) ? STEP_WORD[step] : null;

  // ---------- a ladder's own words for the four groups ----------
  // The words a person reads on a role are its own ladder's (graph*.json ladders.<id>.levels; the product set's
  // level_labels), so a bank's Associate never reads as Manager. The rule, once: the labels of the group's level ids on
  // the ladder, in ladder order, cut at " / " into parts; "Vice President" shortened to "VP"; a part already there (in
  // any case) dropped; the first two parts joined by " / ", or the first alone when that is over LABEL_MAX characters
  // (it then fits a 390 px card on one line beside its share); the first letter capitalized. A group with no level id
  // on the ladder has no word (null), and the shared word stands in (ladderWords).
  const ORDER = ["associate", "mid", "senior", "staff", "group", "director", "vp", "cpo"];
  const LABEL_MAX = 24;
  const ABBR = [[/\bVice President\b/g, "VP"]];
  function ladderWord(levels, group) {
    const parts = [];
    for (const id of ORDER) {
      if (wordOf("mba", id) !== group || !levels || !levels[id]) continue;
      const label = ABBR.reduce((t, [re, to]) => t.replace(re, to), String(levels[id]));
      for (const p of label.split("/").map(x => x.trim()).filter(Boolean)) if (!parts.some(x => x.toLowerCase() === p.toLowerCase())) parts.push(p);
    }
    if (!parts.length) return null;
    const two = parts.slice(0, 2).join(" / "), w = two.length > LABEL_MAX ? parts[0] : two;
    return w[0].toUpperCase() + w.slice(1);
  }
  // { group: word } for a ladder's labels, the set's shared word where the ladder has none
  function ladderWords(levels, set) {
    const shared = labels(set);
    return Object.fromEntries(IDS.map(id => [id, ladderWord(levels, id) || shared[id]]));
  }
  // a role's words: its own ladder's (Atlas.index() ladderLevels), else the set's shared words
  const roleWords = role => role && role.ladderLevels ? ladderWords(role.ladderLevels, role.set) : labels(role && role.set);
  // the boxes' words for the roles on a screen: their ladder's when they all share one (Atlas ladderKey), else the
  // shared words (the set's when they share a set, the business words otherwise). { words, ladder: key or null }
  function boxWords(roles) {
    const rs = (roles || []).filter(Boolean), keys = new Set(rs.map(r => r.ladderKey || null)), sets = new Set(rs.map(r => r.set));
    if (rs.length && keys.size === 1 && rs[0].ladderKey && rs[0].ladderLevels) return { words: roleWords(rs[0]), ladder: rs[0].ladderKey };
    return { words: labels(sets.size === 1 ? rs[0].set : "mba"), ladder: null };
  }
  const atLevels = (counts, checked) => (checked || []).reduce((a, id) => a + (counts[id] || 0), 0);

  // ---------- a role card's level line ----------
  // every level the role has postings at, in ladder order, with its share of the role's postings ("<1%" for a share
  // that rounds to nothing) and whether it is checked; the card shows them all, the unchecked ones muted
  const pct = (n, of) => !of || !n ? "0%" : n / of < 0.005 ? "<1%" : `${Math.round(100 * n / of)}%`;
  function cardLevels(counts, checked) {
    const of = IDS.reduce((a, id) => a + (counts[id] || 0), 0), on = new Set(checked || []);
    return IDS.filter(id => counts[id] > 0).map(id => ({ id, n: counts[id], share: pct(counts[id], of), on: on.has(id) }));
  }

  // ---------- the filter ----------
  // the roles with postings at a checked level, in the order given; with every level checked none is hidden, and a
  // role with no postings by level at all (an index without by_level) is never hidden
  function filterRoles(roles, checked) {
    const all = IDS.every(id => (checked || []).includes(id));
    const shown = [], hidden = [];
    for (const r of roles || []) {
      const c = countsOf(r), any = IDS.some(id => c[id] > 0);
      (all || !any || atLevels(c, checked) > 0 ? shown : hidden).push(r);
    }
    return { shown, hidden, all, none: !(checked || []).length };
  }

  // ---------- the default: what the résumé says, else every level ----------
  // Years of work (Atlas.roughFit `years`: the résumé's dated work, internships out; web/match.js totalYears) to the
  // levels, generously: each band spans the level it reads as and the next, and a year count within EDGE of a band's
  // edge takes the band on the other side too (4.7 years: 2 to 5 and 5 to 8). The starts are the matcher's
  // (web/match.js levelFrom: mid from 2 years, senior from 5, which Find jobs folds into Manager; a pivoter reads as mid
  // from 8) and Find jobs' years filter (2, 5, 8).
  const BANDS = [[0, ["associate"]], [2, ["associate", "mid"]], [5, ["mid", "staff"]], [8, ["mid", "staff", "director"]], [12, ["staff", "director"]]];
  const EDGE = 0.5;
  // a current student (the résumé says expected, class of, candidate; or About you names a program): the levels a
  // graduate is hired at, whatever the years before the degree. An MBA lands at associate or manager in a company and
  // at associate in a bank, which is the mid id there (graph_mba.json ladders.bank: mid is "Associate")
  const STUDENT = ["associate", "mid"];
  function forYears(years) {
    const y = Math.max(0, Number(years) || 0), out = new Set();
    BANDS.forEach(([from, levels], i) => {
      const to = i + 1 < BANDS.length ? BANDS[i + 1][0] : Infinity;
      if (y >= from - EDGE && y < to + EDGE) levels.forEach(l => out.add(l));   // the band, widened by EDGE each side
    });
    return IDS.filter(id => out.has(id));
  }
  // read: the rough read of the résumé on file ({ years, isStudent, roles }) or null; program: About you names one.
  // Gives { levels, why }: why "resume" when the résumé set them, null when every level is checked for want of one.
  function defaultLevels({ read, program } = {}) {
    if (!read) return { levels: IDS.slice(), why: null };
    if (read.isStudent || program) return { levels: STUDENT.slice(), why: "resume" };
    const dated = (read.roles || []).some(r => r && r.start != null);
    if (!dated && !(Number(read.years) > 0)) return { levels: IDS.slice(), why: null };   // nothing to read years from
    return { levels: forYears(read.years), why: "resume" };
  }
  // a kept choice, cleaned: the known ids in ladder order; an empty list is a choice too (nothing checked); anything
  // that is not a list is no choice
  const clean = v => Array.isArray(v) ? IDS.filter(id => v.includes(id)) : null;
  // the levels on screen: the person's kept choice, else the default. { levels, why: "saved" | "resume" | null }
  function choose({ saved, read, program } = {}) {
    const s = clean(saved);
    return s ? { levels: s, why: "saved" } : defaultLevels({ read, program });
  }

  return { IDS, PREF, BANDS, EDGE, STUDENT, LABEL_MAX, STEP_WORD, wordOfStep, wordOf, labels, ladderWord, ladderWords, roleWords, boxWords, fold, countsOf, atLevels, pct, cardLevels, filterRoles, forYears, defaultLevels, clean, choose };
});
