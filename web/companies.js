/* Product Role Atlas — the company directory (2026-12-07, COMPANY_DIRECTORY_ENABLED in web/config.js).
   Pure logic, no DOM, no fetch at load. Loaded as a classic script in the browser (window.Companies) and required from
   node by tests/web/companies.test.mjs. A company box asks it on the first keystroke (load), then per keystroke
   (search); data/companies.json is written by the pipeline and is the contract:
     { generated, kinds: [word], sectors: [word], sources: [{ id, name, url, date_read }],
       companies: [[name, otherNames, tickers, kindIndex, sectorIndex | -1, [sourceIndex], postings 0|1, jobsName?, hint?]] }
   in priority order (array order is the last tie-break). jobsName (index 7) is the jobs files' spelling when it differs,
   else absent or 0; hint (index 8) tells apart rows whose bare names collide (a domain such as "glow.io", or a ticker),
   present only on those rows. The hint is not searched.

   norm(s)   lower case, diacritics off, "&" and "+" the word "and", "." and apostrophes deleted, any other run that is
             not a letter or a digit one space, trimmed: "AT&T" is "at and t", "Procter & Gamble" "procter and gamble".
   bare(n)   a normalised name without a leading "the" and without trailing complete LEGAL words (repeatedly, each
             with an "and" just before it), when something is left: "the walt disney company" is "walt disney", "eli
             lilly and company" is "eli lilly". The Python side mirrors norm, bare, LEGAL.
   index(data)               -> the index: each name and other name normalised, as it is and bare, once
   search(index, text, opts) -> at most eight companies { name, others, tickers, kind, sector, sources, postings,
                                jobsName, hint (or null) }. The typed text is tried as norm(text) and as bare(norm(text)). Order:
     (a) whole matches, whatever the postings: a form of the text equals a form of the name, of an other name, or a
         ticker (normalised); among them with postings first, then name > other name > ticker, then array order;
     (b) the rest, with postings first; within each group the text
           1 equals a run of complete words of the name   ("ge" in "GE Aerospace")
           2 starts the name                              ("ge" in "General Motors")
           3 starts a later word of the name              ("motors" in "General Motors")
           4 equals a run of complete words of an other name
           5 starts an other name or a later word of it
           6 squashed: the text without spaces (4 characters or more) starts a name or other name without spaces
             ("exxonmobil" finds "Exxon Mobil", "jp morgan" finds "JPMorgan Chase")
         then array order. A mid-word substring never matches.
     opts.limit lowers the cap of eight; opts.open (a Set or an array of the live jobs file's employer names) replaces
     the file's postings flag: a company has postings when its name or jobsName is in it (normalised).
   load(getJson)             -> a promise of the index, data/companies.json fetched once; a failed load is forgotten */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Companies = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX = 8;
  const FILE = "data/companies.json";
  const LEGAL = ["inc", "incorporated", "corp", "corporation", "co", "company", "companies", "ltd", "limited", "llc", "plc", "lp", "llp"];
  const LEGAL_SET = new Set(LEGAL);
  const SQUASH_MIN = 4;
  // (a) the whole matches: name, other name, ticker; (b) the rest: six ranks (see the header). Each comes twice, with
  // postings and without, so there are 2 * 3 + 2 * 6 buckets.
  const WHOLE = 3, RANKS = 6;

  function norm(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
      .replace(/[&+]/g, " and ").replace(/[.'\u2019]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  function bare(n) {
    const w = String(n || "").split(" ").filter(Boolean);
    if (w.length > 1 && w[0] === "the") w.shift();
    while (w.length > 1 && LEGAL_SET.has(w[w.length - 1])) {
      w.pop();
      if (w.length > 1 && w[w.length - 1] === "and") w.pop();   // "& Co", "and Company": the "and" goes with it
    }
    return w.join(" ");
  }

  // A normalised name as it is and bare, each with its padded form (" n ") for the word tests and its squashed form.
  function forms(s) {
    const n = norm(s);
    if (!n) return [];
    const b = bare(n);
    return (b && b !== n ? [n, b] : [n]).map(f => ({ n: f, p: " " + f + " ", sq: f.replace(/ /g, "") }));
  }

  function index(data) {
    const d = data || {};
    const kinds = d.kinds || [], sectors = d.sectors || [], sources = d.sources || [];
    const rows = (d.companies || []).map((r, i) => {
      const name = String(r[0] || ""), others = Array.isArray(r[1]) ? r[1].map(String) : [];
      const tickers = Array.isArray(r[2]) ? r[2].map(String) : [];
      const jobsName = r[7] ? String(r[7]) : name;
      return {
        i, name, others, tickers, jobsName, hint: r[8] ? String(r[8]) : null,
        kind: kinds[r[3]] != null ? kinds[r[3]] : null,
        sector: r[4] != null && r[4] >= 0 && sectors[r[4]] != null ? sectors[r[4]] : null,
        sources: (Array.isArray(r[5]) ? r[5] : []).map(k => sources[k]).filter(Boolean)
          .map(s => ({ id: s.id, name: s.name, url: s.url, date_read: s.date_read })),
        postings: r[6] === 1 || r[6] === true,
        fName: forms(name), fOthers: others.flatMap(forms), nTickers: tickers.map(norm).filter(Boolean),
        n: norm(name), nJobs: norm(jobsName),
      };
    });
    return { generated: d.generated || null, size: rows.length, rows, openCache: new WeakMap() };
  }

  // opts.open as a Set of normalised employer names, kept per Set or array given.
  function openSet(ix, open) {
    if (!open || typeof open !== "object") return null;
    let s = ix.openCache.get(open);
    if (!s) { s = new Set(); for (const v of open) { const k = norm(v); if (k) s.add(k); } ix.openCache.set(open, s); }
    return s;
  }

  const result = r => ({ name: r.name, others: r.others.slice(), tickers: r.tickers.slice(), kind: r.kind, sector: r.sector,
    sources: r.sources.map(s => ({ ...s })), postings: r.postings, jobsName: r.jobsName, hint: r.hint });

  // The query forms: the text normalised and bare, each with what the tests need.
  function queries(text) {
    const q = norm(text);
    if (!q) return [];
    const b = bare(q);
    return (b !== q ? [q, b] : [q]).map(f => ({ q: f, word: " " + f + " ", start: " " + f, sq: f.replace(/ /g, "") }));
  }

  // A row's match: 0..2 a whole match (name, other, ticker), 3..8 the six ranks of (b), -1 none.
  function rankOf(r, qs) {
    let best = -1;
    for (const x of qs) {
      for (const f of r.fName) if (f.n === x.q) return 0;
      for (const f of r.fOthers) if (f.n === x.q) { best = 1; break; }
      if (best < 0) for (const t of r.nTickers) if (t === x.q) { best = 2; break; }
    }
    if (best >= 0) return best;
    for (const x of qs) {
      let k = -1;
      for (const f of r.fName) {
        const m = f.p.includes(x.word) ? 0 : f.p.startsWith(x.start) ? 1 : f.p.includes(x.start) ? 2 : -1;
        if (m >= 0 && (k < 0 || m < k)) k = m;
      }
      if (k < 0) for (const f of r.fOthers) {
        const m = f.p.includes(x.word) ? 3 : f.p.includes(x.start) ? 4 : -1;
        if (m >= 0 && (k < 0 || m < k)) k = m;
      }
      if (k < 0 && x.sq.length >= SQUASH_MIN) {
        for (const f of r.fName) if (f.sq.startsWith(x.sq)) { k = 5; break; }
        if (k < 0) for (const f of r.fOthers) if (f.sq.startsWith(x.sq)) { k = 5; break; }
      }
      if (k >= 0 && (best < 0 || WHOLE + k < best)) best = WHOLE + k;
    }
    return best;
  }

  function search(ix, text, opts) {
    const o = opts || {};
    const qs = queries(text);
    if (!ix || !qs.length) return [];
    const limit = Math.max(0, Math.min(MAX, o.limit == null ? MAX : Math.floor(Number(o.limit)) || 0));
    if (!limit) return [];
    const open = openSet(ix, o.open);
    // One bucket per (group, postings, rank), filled in array order and capped at the limit: no sort over the matches.
    const buckets = Array.from({ length: 2 * WHOLE + 2 * RANKS }, () => []);
    for (const r of ix.rows) {
      const k = rankOf(r, qs);
      if (k < 0) continue;
      const has = open ? open.has(r.n) || open.has(r.nJobs) : r.postings;
      const b = k < WHOLE ? (has ? 0 : WHOLE) + k : 2 * WHOLE + (has ? 0 : RANKS) + (k - WHOLE);
      if (buckets[b].length >= limit) continue;
      buckets[b].push(has === r.postings ? r : { ...r, postings: has });
      if (b === 0 && buckets[0].length >= limit) break;   // the best bucket is full: nothing later can beat it
    }
    const out = [];
    for (const b of buckets) for (const r of b) { if (out.length >= limit) break; out.push(r); }
    return out.map(result);
  }

  let loading = null;
  function load(getJson) {
    if (!loading) {
      loading = Promise.resolve().then(() => getJson(FILE)).then(index);
      loading.catch(() => { loading = null; });
    }
    return loading;
  }

  return { index, search, load, norm, bare, LEGAL: LEGAL.slice(), SQUASH_MIN, MAX, FILE };
});
