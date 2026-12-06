/* Find jobs: the pure logic behind one search over every open posting (PLAN.md v19, step B4; the spec is the
   owner's search_logic.md). No DOM, no data of its own: the rows are web/data/jobs_open.json (written by
   pipeline.jobs_open, column-oriented; rowsOf expands it once), and `ctx` hands in what the rows do not carry (a role's name and field, a skill's name), so
   the same code runs in node: require("web/jobs.js") gives the functions; in the browser they are window.Jobs.
   A person's fit is never a number on its own: fitLine says "N of the M skills". The words (the level words, the
   entry marks, the employer types, the fit line) are web/copy.js, Copy.jobs.
   The query is words, read the same way every time, with no model: every word must hit a row (AND), a whole word
   scoring more than the start of one, weighted by the field it hits. A short form in ALIASES ("mle", "pm", "swe")
   also hits by the words it stands for; when nothing has every word of a longer query, searchJobsRelaxed gives the
   rows that miss one; queryHints names the filters a query's words ask for ("new grad", "remote", "visa").
   The screen does not call the search itself: it asks through client(), which keeps the file in a Web Worker
   (web/jobs_worker.js loads this script and copy.js) or, without one, on the page; the last section has the messages. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root.Copy || require("./copy.js"));   // node: require("web/jobs.js")
  else root.Jobs = factory(root.Copy);
})(typeof self !== "undefined" ? self : this, function (Copy) {
  "use strict";
  const W = Copy.jobs, fill = Copy.fill;
  const PAGE = 50;
  const PRODUCT_NS = "product.";   // web/atlas.js productKey: the product set's roles are product.<family>

  // ---------- the file: column-oriented (pipeline.jobs_open), expanded once into row objects ----------
  // A row of the file is [num, companyIdx, roleIdx, titleIdx, levelIdx, locationIdx, flags, skills, url, firstSeen, yoe,
  // posted, start]; rowsOf gives { id, set, role, title, company, group, sector, level, entry, intern, location, remote,
  // sponsorship, url, skills, first_seen, yoe, clearance, posted, grad, start }, the shape every function below takes. The skills
  // stay indexes into file.skill_ids and hold no credential: the years asked are yoe (a number or null), a clearance is
  // its own flag. posted is the board's own posting date and first_seen the day our scrape first saw the posting (both
  // YYYY-MM-DD or null); a file written before the twelfth column gives posted null. The set is a bit: mba (id m<num>),
  // tech (id t<num>, role tech.<family>), else product (id p<num>); the tech set's one entry mark, new graduates, is
  // its own bit and reads as entry "grad". grad is the title's own mark, in any set (the title says the job is for new
  // graduates, pipeline.jobs_open GRAD_TITLE), and start the year such a title names, or null; a file written before
  // the thirteenth column gives start null.
  const FLAGS = { mba: 1, intern: 2, remote: 4, entry_mba: 8, entry_pre_mba: 16, sponsor_yes: 32, sponsor_no: 64, clearance: 128, tech: 256, entry_grad: 512, grad_title: 1024 };
  const ID_PREFIX = { product: "p", mba: "m", tech: "t" };
  function rowsOf(file) {
    const F = Object.assign({}, FLAGS, file.flags || {}), C = file.companies || [], L = file.locations || [], R = file.roles || [], T = file.titles || [], levels = file.levels || {};
    return (file.rows || []).map(r => {
      const [num, ci, ri, ti, li, loci, flags, skills, url, firstSeen, yoe, posted, start] = r, c = C[ci] || {}, set = flags & F.tech ? "tech" : flags & F.mba ? "mba" : "product";
      return {
        id: ID_PREFIX[set] + num, set, role: R[ri], title: T[ti], company: c.name, group: c.group, sector: c.sector == null ? null : c.sector,
        level: (levels[set] || [])[li], entry: flags & F.entry_mba ? "mba" : flags & F.entry_pre_mba ? "pre_mba" : flags & F.entry_grad ? "grad" : null,
        intern: !!(flags & F.intern), location: L[loci] || "", remote: !!(flags & F.remote),
        sponsorship: flags & F.sponsor_yes ? "yes" : flags & F.sponsor_no ? "no" : null,
        url: (c.url_prefix || "") + (url || ""), skills: skills || [], first_seen: firstSeen == null ? null : firstSeen,
        yoe: yoe == null ? null : yoe, clearance: !!(flags & F.clearance), posted: posted == null ? null : posted,
        grad: !!(flags & F.grad_title), start: start == null ? null : start,
      };
    });
  }

  // ---------- the level words: four on the rail and the card, from each set's own level ids ----------
  // The three sets grade on the same eight ids (graph.json, graph_mba.json and graph_tech.json `levels`); the words
  // fold them to four. For the tech set a senior engineer is still mid, staff and principal are staff, and a VP and a
  // CTO sit with the directors.
  // A senior manager is still a manager; a group manager leads; a VP and a chief officer sit with the directors.
  const FOUR = { associate: "associate", mid: "mid", senior: "mid", staff: "staff", group: "staff", director: "director", vp: "director", cpo: "director" };
  // The ids are shared, the words are not: the tech set's cards say "Mid-level or senior" where a business card says
  // "Manager" (Copy.jobs.levelsTech), and the rail shows the tech words while a tech field is picked (levelLabels).
  const LEVEL_WORDS = {
    labels: ["associate", "mid", "staff", "director"].map(id => [id, W.levels[id]]),
    techLabels: ["associate", "mid", "staff", "director"].map(id => [id, W.levelsTech[id]]),
    product: Object.assign({}, FOUR),
    mba: Object.assign({}, FOUR),
    tech: Object.assign({}, FOUR),
  };
  const levelLabels = set => set === "tech" ? LEVEL_WORDS.techLabels : LEVEL_WORDS.labels;
  // The Entry facet: new graduates, MBA entry, internship, and the jobs that start after this year. "New graduates"
  // holds the MBA set's pre-MBA mark, the tech set's grad mark and any title that says it is for new graduates, so the
  // product set has the mark too. The last value's year is the file's own year plus one (a file written in 2026 says
  // "Starts 2027 or later"), so ENTRIES is a function of that year; without one, the year it is now.
  const ENTRY_IDS = ["grads", "mba", "intern", "later"];
  const ENTRIES = year => ENTRY_IDS.map(id => [id, fill(W.entries[id], { year: (year || new Date().getFullYear()) + 1 })]);
  // a link from before the values were renamed: bachelor (and pre_mba, which the facet once took) is New graduates
  const ENTRY_ALIAS = { bachelor: "grads", pre_mba: "grads" };
  const EMPLOYERS = ["fortune500", "startup", "mba_employer"].map(id => [id, W.employers[id]]);
  // the sorts in the order the menu lists them (Fit only with a résumé on file), and the one a person starts on:
  // Fit with a résumé, Newest without one
  const SORTS = ["fit", "newest", "best", "company"];
  const defaultSort = have => have ? "fit" : "newest";
  // o.words (the front door, 2026-12-04, spec 3.8): Best match is how well a posting matches the search words, so it
  // is offered only while there are some; o.words false drops it. Without o, every sort as before.
  const sortChoices = (have, o) => (have ? SORTS : SORTS.filter(v => v !== "fit")).filter(v => !(o && o.words === false && v === "best"));
  // ---------- the rail thinned (the front door, 2026-12-04, spec 3.8) ----------
  // Level and Company stay open; every other group is behind "More filters (n)". MORE_GROUP names the group of each
  // key of the chips over the list (remote and noclear are the one Work group); n is how many of those groups hold a
  // chip that is on (moreCount), so a choice the closed part holds is always counted, and counted once per group.
  const FRONT_OPEN = ["level", "company"];
  const MORE_GROUP = { field: "field", role: "role", entry: "entry", years: "years", sector: "sector", group: "group", sponsor: "sponsor", remote: "work", noclear: "work" };
  const moreCount = keys => new Set((keys || []).map(k => MORE_GROUP[k]).filter(Boolean)).size;
  // one chip per choice: a role picked from the rail (or carried by a link or Ask) sets its field too, and the chips
  // show the role alone. fieldMine says the person picked the field itself; then it is a choice of its own and keeps
  // its chip.
  const chipShown = (key, state, fieldMine) => !(key === "field" && state && state.role && !fieldMine);
  // the keys a link from Ask GradBuddy may set (web/ask.js href): Clear on the note sets these back
  const ASK_KEYS = ["role", "company", "loc", "remote", "sponsor", "entry", "level", "q"];
  // the years a person has: a posting fits when it asks for that many or fewer, or names no number (owner's decision
  // on the skills audit, 2026-11-06: years of experience is a filter, not a skill)
  const YEARS = ["2", "5", "8"].map(id => [id, W.years[id]]);
  const yearsHit = (row, max) => row.yoe == null || row.yoe <= Number(max);
  const levelWord = row => (LEVEL_WORDS[row.set] || {})[row.level] || row.level || "";
  const levelLabel = row => (levelLabels(row.set).find(([id]) => id === levelWord(row)) || [, row.level])[1] || "";
  // the employer type from the company group: fortune50..fortune500 are one type
  const employerOf = group => group === "startup" ? "startup" : group === "mba_employer" ? "mba_employer" : /^fortune/.test(String(group || "")) ? "fortune500" : String(group || "");
  const fieldOfRole = (id, ctx) => ctx && ctx.fieldOf ? (ctx.fieldOf(id) || "") : String(id || "").startsWith(PRODUCT_NS) ? "product" : "";
  // One field per role for the filter, its counts, the rail and the card (2026-11-08): the index's group, else the
  // group the MBA graph puts the role in, else the product namespace. The index leaves out the MBA set's own Product
  // group (atlas.js: the product set stands for that field), so without the second step product_manager and
  // product_strategy had no field and the Product filter dropped them while their cards said "Product".
  function fieldLookup(ix) {
    const mba = new Map();
    for (const g of (ix && ix.M && ix.M.groups) || []) for (const f of g.families || []) mba.set(f, g.id);
    const roles = (ix && ix.roles) || {};
    return id => (roles[id] || {}).group || mba.get(id) || fieldOfRole(id);
  }
  // Roles that share a label are one role to the filter (2026-11-08): the product set's product.pm and the MBA set's
  // product_manager are both "Product Manager", product.pmm and pmm both "Product Marketing Manager". The key of a
  // role is the first id in D.roles with its label; the file lists the product set first, so the key is the product
  // set's id. An id the file does not list is its own key.
  function roleKey(D) {
    const labels = (D && D.role_labels) || {}, first = new Map(), key = new Map();
    for (const id of (D && D.roles) || []) { const l = labels[id]; if (!l) { key.set(id, id); continue; } if (!first.has(l)) first.set(l, id); key.set(id, first.get(l)); }
    return id => key.get(id) || id;
  }
  const keyOf = (id, ctx) => ctx && ctx.roleKey ? ctx.roleKey(id) : id;
  // whether a role (any id of its key) has postings in a field; ctx.roleIds lists the ids a key may stand for
  const roleInField = (role, field, ctx) => {
    const k = keyOf(role, ctx), all = (ctx && ctx.roleIds) || [role];
    return all.filter(id => keyOf(id, ctx) === k).concat(role).some(id => fieldOfRole(id, ctx) === field);
  };
  const roleName = (row, ctx) => ctx && ctx.roleName ? ctx.roleName(row) || "" : "";
  const skillNames = (row, ctx) => { const v = ctx && ctx.skillNames ? ctx.skillNames(row) : []; return Array.isArray(v) ? v.join(" ") : String(v || ""); };

  // ---------- the query ----------
  // Before the words are cut, an ampersand between letters joins them ("FP&A" reads as "fpa", "AT&T" as "att") and
  // "H-1B" reads as "h1b"; every other mark splits, so "new-grad" is "new grad". The rows' text is cut the same way,
  // so a title that says "FP&A" has the word a person types.
  const normalise = t => String(t || "").toLowerCase().replace(/(?<=[a-z])&(?=[a-z])/g, "").replace(/\bh-1b\b/g, "h1b");
  const words = t => normalise(t).split(/[^a-z0-9]+/).filter(Boolean);
  // one word against one text's words: 2 for a whole word, 1 for the start of a word, 0 for nothing
  function hit(tok, ws) { let best = 0; for (const w of ws) { if (w === tok) return 2; if (best === 0 && w.startsWith(tok)) best = 1; } return best; }
  // The short forms a student types for a job, and the words they stand for (2026-11-08: "MLE new grad" found the two
  // titles that spell "MLE" and none of the thousands that say "Machine Learning Engineer"). A table, not a model: it
  // is read the same way every time, and a wrong entry is one line to fix. A query word in the table hits a row when
  // the word itself is a whole word of the row (a title "PM, Growth" hits "pm") or when every word of its expansion
  // hits the row, as if the person had typed them; it scores the better of the two. The short form never counts as the
  // start of a longer word: "pm" would find "PMO" and "po" "PowerPoint" (23,142 postings by the start of a word
  // against 1 by the word), and the expansion finds the long forms. Each entry was checked against the open postings
  // (2026-11-08). "de" is left out: of the 166 postings with "de" as a word, 139 have it in the location (Delaware),
  // and the 30 titles with it are Spanish or French ("Líder de Producto") or Delaware, none a data engineer; a
  // location is searched, so "de" would mix Delaware postings into a data-engineer search. The other two-letter forms
  // are rare as words (da in 4 titles, po 1, ui 45, pe 11, all in their sense here) or common in their own sense (ai,
  // hr, sr, ux). "and" and "of" in an expansion are not asked for, so "Financial Planning & Analysis" hits "fpa".
  const ALIASES = {
    mle: "machine learning engineer", swe: "software engineer", sde: "software development engineer",
    pm: "product manager", apm: "associate product manager", pmm: "product marketing manager", tpm: "technical program manager",
    po: "product owner", ds: "data scientist", da: "data analyst", fde: "forward deployed engineer",
    ib: "investment banking", pe: "private equity", vc: "venture capital", bd: "business development",
    cs: "customer success", csm: "customer success manager", ux: "user experience", ui: "user interface",
    ml: "machine learning", ai: "artificial intelligence", eng: "engineer", mgr: "manager", sr: "senior", jr: "junior",
    dev: "developer", ops: "operations", bizops: "business operations", hr: "human resources", qa: "quality assurance",
    sec: "security", fpa: "financial planning and analysis", gm: "general manager", cos: "chief of staff",
    ae: "account executive", sdr: "sales development representative", ldp: "leadership development program",
  };
  const LINK_WORDS = new Set(["and", "of"]);
  const EXPAND = Object.fromEntries(Object.entries(ALIASES).map(([k, v]) => [k, words(v).filter(w => !LINK_WORDS.has(w))]));
  const expansionOf = tok => Object.prototype.hasOwnProperty.call(EXPAND, tok) ? EXPAND[tok] : null;
  // the searched fields and their weights: title 3, company 2, role name 2, skill names 1, location 1. The words of
  // a row are cut once per ctx (the names a ctx gives can change when its data loads) and kept beside the row.
  const tokenize = (row, ctx) => [[words(row.title), 3], [words(row.company), 2], [words(roleName(row, ctx)), 2], [words(skillNames(row, ctx)), 1], [words(row.location), 1]];
  const NO_CTX = {}, CACHE = new WeakMap();
  function searched(row, ctx) {
    const key = ctx && typeof ctx === "object" ? ctx : NO_CTX;
    let rows = CACHE.get(key); if (!rows) CACHE.set(key, rows = new WeakMap());
    let f = rows.get(row); if (!f) rows.set(row, f = tokenize(row, ctx));
    return f;
  }
  // one query word against a row's fields: its best hit times that field's weight; a short form of the table scores the
  // better of its whole-word hit and its expansion's words' average
  function wordScore(tok, fields) {
    const ex = expansionOf(tok);
    let best = 0;
    for (const [ws, w] of fields) { const h = (ex ? (ws.includes(tok) ? 2 : 0) : hit(tok, ws)) * w; if (h > best) best = h; }
    if (!ex) return best;
    let sum = 0;
    for (const e of ex) { const s = wordScore(e, fields); if (!s) return best; sum += s; }
    return Math.max(best, sum / ex.length);
  }
  // the strength: every word must hit something (AND); the strength sums the words' scores. An empty query gives 1.
  // `slack` is how many words may miss (the all-but-one pass below gives 1).
  function strengthOf(row, q, ctx, slack) {
    const toks = Array.isArray(q) ? q : words(q);
    if (!toks.length) return 1;
    const fields = searched(row, ctx);
    let total = 0, missed = 0;
    for (const t of toks) {
      const s = wordScore(t, fields);
      if (!s && ++missed > (slack || 0)) return 0;
      total += s;
    }
    return total;
  }
  // the rows that match, each with its strength
  function searchJobs(jobs, q, ctx, slack) {
    const toks = Array.isArray(q) ? q : words(q), out = [];
    for (const row of jobs) { const s = strengthOf(row, toks, ctx, slack); if (s) out.push(Object.assign({}, row, { strength: s })); }
    return out;
  }
  // The all-but-one fallback: when a query of two or more words finds nothing, the rows that match every word but one,
  // and relaxed true so the screen can say so. One typo or one word no posting uses ("zanzibar") then leaves the rest
  // of the query working instead of an empty list. It runs only after an empty exact pass, so a query that finds
  // something costs what it did. Never two misses: past one, the list stops being about the query.
  function searchJobsRelaxed(jobs, q, ctx) {
    const toks = words(q), rows = searchJobs(jobs, toks, ctx);
    if (rows.length || toks.length < 2) return { rows, relaxed: false };
    const loose = searchJobs(jobs, toks, ctx, 1);
    return { rows: loose, relaxed: loose.length > 0 };
  }
  // The filters a query's words name: "new grad", "remote", "sponsorship" and the like are what the Entry, Work and
  // Visa sponsorship filters say better, since a posting's mark can come from its text and not its title. Each hint is
  // { key, val, words, at }: the filter, its value, the query words it was read from and their places in words(q), so
  // the screen can turn the filter on and take those words out (dropWords). A year after the file's (`year`, passed in)
  // names "Starts {year} or later". Two-word phrases are read before one word, so "new grad" is one hint.
  const HINT_PHRASES = [
    [["new", "grad"], "entry", "grads"], [["new", "grads"], "entry", "grads"], [["new", "graduate"], "entry", "grads"], [["new", "graduates"], "entry", "grads"],
    [["entry", "level"], "entry", "grads"], [["early", "career"], "entry", "grads"], [["early", "careers"], "entry", "grads"],
    [["grad"], "entry", "grads"], [["grads"], "entry", "grads"], [["graduate"], "entry", "grads"], [["graduates"], "entry", "grads"],
    [["intern"], "entry", "intern"], [["interns"], "entry", "intern"], [["internship"], "entry", "intern"], [["internships"], "entry", "intern"],
    [["remote"], "remote", true],
    [["sponsor"], "sponsor", "yes"], [["sponsors"], "sponsor", "yes"], [["sponsorship"], "sponsor", "yes"], [["visa"], "sponsor", "yes"], [["h1b"], "sponsor", "yes"],
  ].sort((a, b) => b[0].length - a[0].length);
  function queryHints(q, year) {
    const toks = words(q), out = [], byKey = new Map();
    const add = (key, val, at) => {
      const k = key + "=" + val;
      let h = byKey.get(k); if (!h) { byKey.set(k, h = { key, val, words: [], at: [] }); out.push(h); }
      for (const i of at) { h.words.push(toks[i]); h.at.push(i); }
    };
    for (let i = 0; i < toks.length;) {
      const p = HINT_PHRASES.find(([ws]) => ws.every((w, j) => toks[i + j] === w));
      if (p) { add(p[1], p[2], p[0].map((_, j) => i + j)); i += p[0].length; continue; }
      if (/^20\d\d$/.test(toks[i]) && Number(toks[i]) > (year || new Date().getFullYear())) add("entry", "later", [i]);
      i += 1;
    }
    return out;
  }
  // the query without the words at those places (a hint's `at`), the rest kept in order
  const dropWords = (q, at) => { const skip = new Set(at || []); return words(q).filter((_, i) => !skip.has(i)).join(" "); };

  // ---------- the filters ----------
  // f = { field, role, level, entry, years, sector, location, remote, sponsor, noclear, group, company }; a missing or
  // empty key is off. sector is the employer's industry (companies[].sector); noclear keeps postings that ask for no
  // security clearance. sponsor is one of two values, like level: "yes" keeps the postings that say they sponsor a
  // visa, "open" every posting that does not say it will not (most say nothing either way).
  const blankFilter = () => ({ field: "", role: "", level: "", entry: "", years: "", sector: "", location: "", remote: false, sponsor: "", noclear: false, group: "", company: "" });
  const SPONSOR = ["yes", "open"];
  const sponsorHit = (row, v) => v === "yes" ? row.sponsorship === "yes" : v === "open" ? row.sponsorship !== "no" : true;
  // the year "later" counts from is the file's (ctx.year, the year of its generated date): a start after it
  const yearOf = ctx => (ctx && ctx.year) || new Date().getFullYear();
  function entryHit(row, entry, ctx) {
    entry = ENTRY_ALIAS[entry] || entry;
    if (entry === "intern") return !!row.intern;
    if (entry === "mba") return row.entry === "mba";
    if (entry === "grads") return row.entry === "pre_mba" || row.entry === "grad" || !!row.grad;
    if (entry === "later") return row.start != null && row.start > yearOf(ctx);
    return false;
  }
  // every word must start a word in the posting's location; "remote" also matches the flag
  const locHit = (row, toks) => { const ws = words(row.location); return toks.every(t => (t === "remote" && row.remote) || hit(t, ws) > 0); };
  function matches(row, f, ctx, locToks) {
    if (f.field && fieldOfRole(row.role, ctx) !== f.field) return false;
    if (f.role && keyOf(row.role, ctx) !== keyOf(f.role, ctx)) return false;
    if (f.level && levelWord(row) !== f.level) return false;
    if (f.entry && !entryHit(row, f.entry, ctx)) return false;
    if (f.years && !yearsHit(row, f.years)) return false;
    if (f.sector && row.sector !== f.sector) return false;
    if (locToks.length && !locHit(row, locToks)) return false;
    if (f.remote && !row.remote) return false;
    if (f.sponsor && !sponsorHit(row, f.sponsor)) return false;
    if (f.noclear && row.clearance) return false;
    if (f.group && employerOf(row.group) !== f.group && row.group !== f.group) return false;
    if (f.company && row.company !== f.company) return false;
    return true;
  }
  function filterJobs(jobs, f, ctx) {
    f = Object.assign(blankFilter(), f || {});
    const locToks = words(f.location);
    return jobs.filter(row => matches(row, f, ctx, locToks));
  }
  // how many rows each value of a facet would leave on, with the other filters as they are (the facet's own current
  // value plays no part); a field value drops a role outside that field, as the rail does.
  // One pass over the rows for the other filters, then the facet's own test on what is left: a facet whose test is
  // "the row's value equals it" (role, level, sector, company) is a tally, so a hundred roles cost one pass and not a
  // hundred (a click recounted every facet in 248 ms on the 2026-11 file). Field and location keep the plain way: a
  // field value changes the role filter, a location is words.
  const TALLY = {
    role: (row, ctx) => keyOf(row.role, ctx), level: row => levelWord(row), sector: row => row.sector, company: row => row.company,
  };
  // opts.asList (2026-12-04): count postings as the list shows them (answer): the filters but Level, then the dedupe
  // (one posting per title, company and place, its first copy in the file's order), then Level read on that copy. So
  // a posting two role sets both hold (a Product Manager posting is product.pm and product_manager) counts once, under
  // one level, and each count is what its click shows. Before, Level's counts for Product Manager added up to 7,540
  // under a line of 3,933 postings: the copies were counted twice, and 121 postings the two sets read at two levels
  // would still have counted under both. Without it every row counts, as the unit tests state their cases.
  function facetCounts(jobs, f, facet, values, ctx, opts) {
    if (opts && opts.asList) return listCounts(jobs, f, facet, values, ctx);
    const out = {};
    if (facet === "field" || facet === "location") {
      for (const v of values) {
        const g = Object.assign(blankFilter(), f || {}, { [facet]: v });
        if (facet === "field" && g.role && v && !roleInField(g.role, v, ctx)) g.role = "";
        out[v] = filterJobs(jobs, g, ctx).length;
      }
      return out;
    }
    const off = blankFilter()[facet];
    const base = filterJobs(jobs, Object.assign({}, f || {}, { [facet]: off }), ctx);
    const keyFn = TALLY[facet];
    if (keyFn) {
      const n = new Map();
      for (const row of base) { const k = keyFn(row, ctx); n.set(k, (n.get(k) || 0) + 1); }
      for (const v of values) out[v] = !v ? base.length : n.get(facet === "role" ? keyOf(v, ctx) : v) || 0;
      return out;
    }
    for (const v of values) {
      if (!v) { out[v] = base.length; continue; }
      const one = Object.assign(blankFilter(), { [facet]: v });
      let c = 0; for (const row of base) if (matches(row, one, ctx, [])) c += 1;
      out[v] = c;
    }
    return out;
  }
  // the list's own steps (answer): every filter but Level, the dedupe, then Level on the copy the dedupe keeps
  const levelOk = f => { const lv = (f && f.level) || ""; return lv ? row => levelWord(row) === lv : () => true; };
  const unleveled = f => Object.assign({}, f || {}, { level: "" });
  function listRows(rows, f) { const ok = levelOk(f); return dedupe(rows).rows.filter(ok); }
  // { value: n } of the postings the list would show for each value: rows grouped by key(row) (none: skipped), each
  // group deduped on its own, in the rows' order, then Level read on what is kept
  function listTally(rows, key, f) {
    const ok = levelOk(f), seen = new Set(), n = new Map();
    for (const r of rows) {
      const k = key(r); if (k == null || k === "") continue;
      const sk = k + "\u0001" + dupeKeyOf(r); if (seen.has(sk)) continue; seen.add(sk);
      if (ok(r)) n.set(k, (n.get(k) || 0) + 1);
    }
    return n;
  }
  function listCounts(jobs, f, facet, values, ctx) {
    const out = {};
    if (facet === "field" || facet === "location") {
      for (const v of values) {
        const g = Object.assign(blankFilter(), f || {}, { [facet]: v });
        if (facet === "field" && g.role && v && !roleInField(g.role, v, ctx)) g.role = "";
        out[v] = listRows(filterJobs(jobs, unleveled(g), ctx), g).length;
      }
      return out;
    }
    if (facet === "level") {
      const shown = dedupe(filterJobs(jobs, unleveled(f), ctx)).rows, n = new Map();
      for (const r of shown) { const k = levelWord(r); n.set(k, (n.get(k) || 0) + 1); }
      for (const v of values) out[v] = !v ? shown.length : n.get(v) || 0;
      return out;
    }
    const base = filterJobs(jobs, unleveled(Object.assign({}, f || {}, { [facet]: blankFilter()[facet] })), ctx);
    const all = () => listRows(base, f).length;
    const keyFn = TALLY[facet];
    if (keyFn) {
      const n = listTally(base, r => keyFn(r, ctx), f);
      for (const v of values) out[v] = !v ? all() : n.get(facet === "role" ? keyOf(v, ctx) : v) || 0;
      return out;
    }
    for (const v of values) {
      if (!v) { out[v] = all(); continue; }
      const one = Object.assign(blankFilter(), { [facet]: v });
      out[v] = listRows(base.filter(row => matches(row, one, ctx, [])), f).length;
    }
    return out;
  }
  const isFiltered = f => { f = Object.assign(blankFilter(), f || {}); return Object.keys(f).some(k => f[k] === true || (typeof f[k] === "string" && f[k].trim() !== "")); };

  // ---------- the fit ----------
  // { n, m }: the posting's skills the résumé shows, of the skills it asks for. Never a percentage. The résumé
  // gives skill ids; with skillIds (the file's list) the row's indexes become ids first, else they compare as they are.
  function fitOf(row, haveSkillIds, skillIds) {
    const have = haveSkillIds instanceof Set ? haveSkillIds : new Set(haveSkillIds || []);
    const ids = skillIds ? (row.skills || []).map(i => skillIds[i]) : (row.skills || []);
    let n = 0; for (const id of ids) if (have.has(id)) n += 1;
    return { n, m: ids.length };
  }
  const fitLine = fit => fill(W.fitLine, { n: fit.n, m: fit.m });

  // ---------- the card's facts line: field · role · location ----------
  // The field is always there (usability pass 2026-11-06, B-32): ctx.fieldName(row) gives the field's name, and a row
  // whose role has none in the data gets the stand-in W.noField, so every card has the same three parts. `loc` is the
  // location as the card shows it (the screen cuts a long one); without it, the row's own.
  function cardFacts(row, ctx, loc) {
    const field = (ctx && ctx.fieldName ? ctx.fieldName(row) : "") || W.noField;
    return [field, roleName(row, ctx), loc == null ? row.location : loc].filter(Boolean);
  }

  // ---------- the visa flag and the ways onward (the audit of 2026-12-02, findings 1 and 2) ----------
  // The visa flag a card and the panel show: "yes" when the posting says it sponsors a visa, "no" when it says it does
  // not, null when it says nothing (most postings): nothing is shown then. Strict, as the owner decided: silence is
  // never read as a yes.
  const visaFlag = row => row && row.sponsorship === "yes" ? "yes" : row && row.sponsorship === "no" ? "no" : null;
  // A posting's ways onward, in order: the fit screen for its role, the Projects flow with the role picked, and who to
  // meet for the role at its company (Networking reads role, type and target). `o.project` is false when the Projects
  // flow is off; `o.tree` when the skill tree is on, whose form opens on ?build=1. Every link is about the role, so a
  // row with no role has none. The fit and the project carry the posting too (2026-12-02, "the job in hand"): its id
  // and its key (jobRefOf), never its text. `o.key` is the row's key when the screen holds it; else it is worked out
  // from the URL here.
  function onward(row, o) {
    const id = row && row.role, opt = o || {};
    if (!id) return [];
    const e = encodeURIComponent, ref = jobRefOf(row, opt.key), carry = ref ? String(new URLSearchParams(ref)) : "";
    const out = [{ key: "fit", href: `#/role/${e(id)}/fit${carry ? "?" + carry : ""}` }];
    if (opt.project) out.push({ key: "project", href: `#/map?${opt.tree ? "build=1&" : ""}role=${e(id)}${carry ? "&" + carry : ""}` });
    out.push({ key: "people", href: "#/network?" + new URLSearchParams({ role: id, type: "hm", ...(row.company ? { target: row.company } : {}) }) });
    return out;
  }
  // ---------- a posting carried by its link (2026-12-02, "the job in hand") ----------
  // A link names a posting by { job, key }: job is the row's id in this file (p, m or t and a number), key its jobKey.
  // The id is quick to look up and changes at every build; the key outlives a build. A row with no such id has no ref;
  // one with no key (no URL) carries the id alone.
  const JOB_ID_RE = /^[pmt]\d{1,7}$/;
  function jobRefOf(row, key) {
    if (!row || !JOB_ID_RE.test(String(row.id || ""))) return null;
    const k = key != null ? String(key) : row.url ? jobKey(row.url) : "";
    return KEY_RE.test(k) ? { job: row.id, key: k } : { job: row.id };
  }
  // the job's own page (Jobs first, 2026-12-02, CONFIG.JOBS_FIRST_ENABLED): #/job/<id>?key=<key>, the id in the path and
  // the key in the query, the same ref jobRefOf gives; null for a row that has no ref
  function pageHref(row, key) {
    const ref = jobRefOf(row, key);
    return ref ? `#/job/${ref.job}${ref.key ? "?key=" + ref.key : ""}` : null;
  }
  // the ref a link's query names ({ job, key }), or null when it names none or a malformed one
  function jobRef(query) {
    const q = query || {}, id = String(q.job || ""), k = String(q.key || "");
    if (!JOB_ID_RE.test(id)) return null;
    return KEY_RE.test(k) ? { job: id, key: k } : { job: id };
  }
  // the row a ref names in a store: the row of that id when its key agrees (or the ref has no key), else the row of
  // that key (the file was rebuilt since the link was made, and ids moved), else null
  function findRow(store, ref) {
    if (!store || !ref) return null;
    const own = ref.job ? store.byId.get(ref.job) : null;
    const keyOfRow = r => store.noUrl && store.noUrl.has(r.id) ? "" : jobKey(r.url);
    if (own && (!ref.key || keyOfRow(own) === ref.key)) return own;
    if (!ref.key) return null;
    for (const [id, k] of keysOf(store)) if (k === ref.key) return store.byId.get(id) || null;
    return null;
  }

  // ---------- sample jobs for a project (2026-12-02) ----------
  // The Projects flow's roles step: a person picks up to three open postings of the roles they picked, by title or by
  // company, and the projects are written for them. The search is this file's, asked through client() one role at a
  // time (sampleQuery), so the scoping to the picked roles is the role filter's; the rest is pure:
  //   sampleQuery(q, role, o)        one role's question (o.company: that company's postings, newest first)
  //   sampleResults(per, o)          the rows grouped by role (picked ones and rows of another role left out, a row in
  //                                  one group only, o.perRole each) and the company the words name, or null
  //   sampleCompany(q, counts)       { name, n }: the company the typed words name, from { company: postings }
  //   addPick(picks, id, cap)        { picks, full }: an id added, never past the cap
  //   companyPick(rows, picks, cap)  the company's newest postings that fit under the cap (one of a copied listing)
  //   resolvePicks(ids, rowOf, roles, keyOf)  { kept: [{ id, row, role }], dropped }: ids that still name an open
  //                                  posting of a picked role (role: the picked role it counts under)
  //   jobText(row, ctx, o), combinePosting(parts, cap)  the text the tree and the writer read for the picks
  //   inReach(row, o)                the posting is at a level a student aims for (the front door's target, 2026-12-05)
  const SAMPLE = { cap: 3, perRole: 5, posting: 20000 };
  const JOB_ID = JOB_ID_RE;   // a posting's id in the file, as a link carries it (jobRefOf)
  const sampleQuery = (q, role, o) => {
    const opt = o || {};
    return { q: opt.company ? "" : String(q || ""), filter: Object.assign(blankFilter(), { role: role || "", company: opt.company || "" }), sort: opt.company ? "newest" : "best", page: 1, open: opt.open || "", have: null, me: null, facets: {}, quick: [] };
  };
  // the typed words name a company when every word starts a word of its name and the words, run together, start the
  // name run together ("goo" and "google" name Google; "data" names Datadog; "product google" names none). The name
  // typed whole comes first, then the one with more postings, then the name.
  function sampleCompany(q, counts) {
    const toks = words(q), typed = toks.join("");
    if (typed.length < 2) return null;
    const hits = Object.keys(counts || {}).filter(name => {
      const ws = words(name);
      return (counts[name] || 0) > 0 && ws.join("").startsWith(typed) && toks.every(t => hit(t, ws) > 0);
    }).map(name => ({ name, n: counts[name], whole: words(name).join("") === typed }));
    hits.sort((a, b) => (b.whole ? 1 : 0) - (a.whole ? 1 : 0) || b.n - a.n || cmp(a.name, b.name));
    return hits.length ? { name: hits[0].name, n: hits[0].n } : null;
  }
  // per = [{ role, rows, companies }], one per picked role in the person's order (a query's answer each)
  function sampleResults(per, o) {
    const opt = o || {}, mine = new Set(opt.picked || []), seen = new Set(), counts = {};
    const k = opt.keyOf || (id => id), size = opt.perRole || SAMPLE.perRole;
    const groups = [];
    for (const g of per || []) {
      const rows = [];
      for (const r of (g && g.rows) || []) {
        if (!r || mine.has(r.id) || seen.has(r.id) || k(r.role) !== k(g.role)) continue;
        seen.add(r.id); rows.push(r);
        if (rows.length >= size) break;
      }
      for (const [name, n] of Object.entries((g && g.companies) || {})) counts[name] = (counts[name] || 0) + n;
      if (rows.length) groups.push({ role: g.role, rows });
    }
    return { groups, company: sampleCompany(opt.q, counts) };
  }
  function addPick(picks, id, cap) {
    const now = (picks || []).slice(), max = cap || SAMPLE.cap;
    if (!id || now.includes(id)) return { picks: now, full: false };
    if (now.length >= max) return { picks: now, full: true };
    return { picks: now.concat([id]), full: false };
  }
  // the company's rows over the picked roles: newest first (Jobs.dateOf), the picked ones and copies of one listing
  // left out, as many as fit under the cap
  function companyPick(rows, picks, cap) {
    const now = picks || [], room = Math.max(0, (cap || SAMPLE.cap) - now.length), mine = new Set(now), byId = new Map();
    for (const r of rows || []) if (r && !mine.has(r.id) && !byId.has(r.id)) byId.set(r.id, r);
    const day = r => (dateOf(r) || { date: "" }).date;
    const sorted = dedupe([...byId.values()]).rows.sort((a, b) => day(a) === day(b) ? cmp(a.id, b.id) : !day(a) ? 1 : !day(b) ? -1 : day(a) < day(b) ? 1 : -1);
    return sorted.slice(0, room).map(r => r.id);
  }
  function resolvePicks(ids, rowOf, roles, keyOf) {
    const k = keyOf || (id => id), kept = [], dropped = [];
    for (const id of ids || []) {
      const row = JOB_ID.test(String(id)) && rowOf ? rowOf(id) : null;
      const role = row ? (roles || []).find(r => k(r) === k(row.role)) : null;
      if (row && role && !kept.some(x => x.id === id) && kept.length < SAMPLE.cap) kept.push({ id, row, role }); else dropped.push(id);
    }
    return { kept, dropped };
  }
  // One posting as text for the tree's posting read (web/apprentice.js) and the writer's <posting>. The file holds no
  // posting's own words: its title, employer, role, place, level and the skills it asks for are what there is.
  // o.bare (the front door's target, 2026-12-05): a job the person picked above Senior keeps its title, employer, role
  // and place only, so neither the tree's gaps nor the writer read a director's level, years or skills
  function jobText(row, ctx, o) {
    if (!row) return "";
    const bare = !!(o && o.bare);
    const skills = bare ? [] : (ctx && ctx.skillNames ? [].concat(ctx.skillNames(row) || []) : []).filter(Boolean);
    return [
      `${row.title || ""}${row.company ? ` at ${row.company}` : ""}`,
      roleName(row, ctx) ? `Role: ${roleName(row, ctx)}` : "",
      row.location ? `Location: ${row.location}${row.remote ? " (remote)" : ""}` : row.remote ? "Location: remote" : "",
      !bare && levelLabel(row) ? `Level: ${levelLabel(row)}` : "",
      !bare && row.yoe != null ? `Years of experience asked: ${row.yoe}` : "",
      skills.length ? `The posting asks for: ${skills.join(", ")}` : "",
    ].filter(Boolean).join("\n");
  }
  // In reach (the front door's target, 2026-12-05): a student's target is a role, a level and a company, and we serve
  // master's and MBA students, so a posting is in reach at associate, mid or senior on its own set's ladder (the ids
  // rowsOf reads from the file's `levels` table; a role file's postings carry the same ids). Staff, group, director,
  // vp and cpo are not. A row with no level is out of reach, except for a job the person picked (o.picked): one we
  // cannot place is never taken from them.
  const REACH = ["associate", "mid", "senior"];
  const inReach = (row, o) => { const lv = row && typeof row.level === "string" ? row.level : ""; return lv ? REACH.includes(lv) : !!(o && o.picked); };
  // The parts joined with a line between them, the whole at most `cap` characters. When it is over, the room is shared
  // evenly: a part shorter than its share keeps all of it and gives the rest to the longer ones, so three jobs and a
  // pasted posting all fit.
  const SEP = "\n\n---\n\n";
  function combinePosting(parts, cap) {
    const max = cap || SAMPLE.posting, xs = (parts || []).map(p => String(p == null ? "" : p).replace(/\u0000/g, "").trim()).filter(Boolean);
    if (!xs.length) return "";
    let room = Math.max(0, max - SEP.length * (xs.length - 1));
    const give = new Array(xs.length).fill(0), order = xs.map((x, i) => i).sort((a, b) => xs[a].length - xs[b].length);
    order.forEach((i, n) => { const share = Math.floor(room / (xs.length - n)); give[i] = Math.min(xs[i].length, share); room -= give[i]; });
    return xs.map((x, i) => x.slice(0, give[i]).trim()).filter(Boolean).join(SEP);
  }

  // ---------- the order ----------
  const cmp = (a, b) => String(a || "").localeCompare(String(b || ""), "en", { sensitivity: "base" });
  const tie = (a, b) => cmp(a.company, b.company) || cmp(a.title, b.title);
  const byStrength = (a, b) => (b.strength || 0) - (a.strength || 0);
  const fitLookup = fits => !fits ? null : typeof fits === "function" ? fits : fits instanceof Map ? r => fits.get(r.id) : r => fits[r.id];
  // The fit order (usability pass 2026-11-06, B-03; owner's decision 3a): the share N/M, not the count N. By the count,
  // a long Staff posting (21 of its 52 skills) beat an entry posting (9 of its 12), so a new graduate saw Staff and
  // Principal jobs first. The share has a floor on M: a posting that asks for fewer than FIT_FLOOR skills counts as if
  // it asked for FIT_FLOOR, so the share is N / max(M, FIT_FLOOR). We chose this form, not "short postings after the
  // rest", because a short posting with a good match still ranks by how much of it you show. Without the floor, a thin
  // posting (2 of its 2 skills) tops every list. 15 sits near the 7th percentile of M over the open postings
  // (2026-11-06: p5 13, p10 17, median 27), so it touches only the thin ones; the auditor's case holds up to a floor of 22.
  // The card keeps "N of the M skills" (fitLine): the share orders the list and is never shown.
  const FIT_FLOOR = 15;
  const fitShare = fit => fit && fit.n ? fit.n / Math.max(fit.m || 0, FIT_FLOOR) : 0;
  // A row's date and which kind it is: the board's posting date when it has one, else the day our scrape first saw it
  // ("listed"), else null. first_seen clusters on scrape days, so the screen never calls it a posting date.
  const dateOf = row => row && row.posted ? { date: row.posted, kind: "posted" } : row && row.first_seen ? { date: row.first_seen, kind: "listed" } : null;
  // the day as the card shows it: "3 Nov", with the year when it is not this year's ("3 Nov 2025"). The month words are
  // Copy.jobs.months, not a locale's, so every browser prints the same.
  function dayLabel(iso, now) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return "";
    return `${d} ${W.months[m - 1]}${y !== (now || new Date()).getFullYear() ? " " + y : ""}`;
  }
  // "Posted 3 Nov", "Listed here 5 Nov", or "" for a row with neither date
  const dateLine = (row, now) => { const x = dateOf(row); return x ? fill(W[x.kind], { date: dayLabel(x.date, now) }) : ""; };
  // "best": strength, then the fit share when fits are given, then company A–Z, title A–Z;
  // "fit": the fit share first, then strength (without fits, the same as best); "newest": the date of dateOf, newest
  // first, the undated last, a tie in the best order; "company": company A–Z, title A–Z
  // The person's level in the Fit order (2026-12-02, the experience audit's finding 9: an early-career résumé saw a
  // "Lead or principal, 6+ years" posting first, because a long senior posting can share as much of its skills as an
  // entry one). opts.me is the person's level, one of the eight ids (you.level, else the screen's guess). On the four
  // words the cards show, a posting more than one word above the person's (a Lead or a Director for an Analyst, a
  // Director for a Manager) goes after every posting at, under or one word above it, each part in the fit order.
  // A posting with no level, and every posting without opts.me, keeps its place. Only the Fit order reads it.
  const RANK = ["associate", "mid", "staff", "director"];
  const farAbove = (row, me) => { const m = RANK.indexOf(FOUR[me]), r = RANK.indexOf(levelWord(row)); return m >= 0 && r >= 0 && r - m > 1; };
  function sortJobs(rows, mode, fits, opts) {
    const fit = fitLookup(fits), me = opts && opts.me;
    const reach = (a, b) => me ? (farAbove(a, me) ? 1 : 0) - (farAbove(b, me) ? 1 : 0) : 0;
    // compared as N_y * max(M_x, floor) against N_x * max(M_y, floor): whole numbers, so equal shares tie exactly
    const byFit = (a, b) => { if (!fit) return 0; const x = fit(a) || { n: 0, m: 0 }, y = fit(b) || { n: 0, m: 0 }; return (y.n || 0) * Math.max(x.m || 0, FIT_FLOOR) - (x.n || 0) * Math.max(y.m || 0, FIT_FLOOR); };
    const best = (a, b) => byStrength(a, b) || byFit(a, b) || tie(a, b);
    // YYYY-MM-DD strings order as dates; "" (no date) sorts after every date
    const day = r => (dateOf(r) || { date: "" }).date;
    const out = rows.slice();
    if (mode === "company") out.sort(tie);
    else if (mode === "newest") {
      const byDay = (a, b) => { const x = day(a), y = day(b); return x === y ? 0 : !x ? 1 : !y ? -1 : x < y ? 1 : -1; };
      out.sort((a, b) => byDay(a, b) || best(a, b));
      // opts.mix (the front door, 2026-12-04; spec 3.8, finding S5): inside one day the companies take turns, so page one
      // is not the companies that start with A. Each company's postings of the day keep the order above (rank 0 is its
      // first); all the day's rank-0 postings come first, then the rank-1, and so on. Inside a rank, companies go in
      // the order of hash64(day|company): fixed for the file, so every load and every page agree, and different from
      // one day to the next, so no company is always first. No Math.random, nothing of the clock.
      if (opts && opts.mix) {
        const rank = new Map(), pos = new Map(), seen = new Map(), salt = new Map();
        out.forEach((r, i) => { const k = day(r) + "|" + r.company, n = seen.get(k) || 0; seen.set(k, n + 1); rank.set(r, n); pos.set(r, i); if (!salt.has(k)) salt.set(k, hash64(k)); });
        const h = r => salt.get(day(r) + "|" + r.company);
        out.sort((a, b) => byDay(a, b) || rank.get(a) - rank.get(b) || (h(a) < h(b) ? -1 : h(a) > h(b) ? 1 : 0) || pos.get(a) - pos.get(b));
      }
    }
    else if (mode === "fit") out.sort((a, b) => reach(a, b) || byFit(a, b) || byStrength(a, b) || tie(a, b));
    else out.sort(best);
    return out;
  }

  // ---------- the dedupe: one title at one company in one location is one posting ----------
  const dupeKey = r => [r.title, r.company, r.location].map(x => String(x || "").toLowerCase().trim()).join("|");
  // the key kept per row object, so the counts (facetCounts' asList) build each string once
  const DUPE_KEYS = new WeakMap();
  const dupeKeyOf = r => { let k = DUPE_KEYS.get(r); if (k === undefined) { k = dupeKey(r); DUPE_KEYS.set(r, k); } return k; };
  function dedupe(rows) {
    const seen = new Map(), out = [], dupes = {};
    for (const r of rows) {
      const k = dupeKeyOf(r);
      if (seen.has(k)) { const id = seen.get(k); dupes[id] = (dupes[id] || 0) + 1; continue; }
      seen.set(k, r.id); out.push(r);
    }
    return { rows: out, dupes };
  }

  // ---------- the person's marks: Seen, Visited, Applied, and New since the last visit (2026-12-02) ----------
  // Behind CONFIG.JOBS_TRACK_ENABLED with a session (web/app.js, web/state.js, pipeline/sql/2026-12-02_jobs_tracking.sql).
  // A mark is kept on a key that outlives a refresh. The row's id does not: p<num> is the index into graph.json's jobs
  // and m<num>, t<num> a counter build_graph restarts on every build (of 50,596 postings matched between the files of
  // 2026-11-28 and 2026-12-02, 334 kept their id). The key is the posting's own: its ATS id where the URL carries one
  // (a Greenhouse gh_jid or /jobs/<id>, an Ashby or Lever posting UUID, a Workday requisition, a SmartRecruiters,
  // Amazon or Bank of America job number), else its URL with the scheme and host in lower case, no "www.", no fragment,
  // no tracking parameter, the others sorted, no trailing "/apply" or "/"; hashed to 16 hex digits (jobKey). The ATS
  // ids mend what changes in a URL between refreshes while the posting stays: Bank of America's per-visit "esomprank"
  // suffix, Workday's "/apply", an Ashby board renamed (raw URLs: 99.0% of matched postings the same; keys: see the
  // test). A posting whose URL changes otherwise is a new key: its marks do not follow it. A row with no URL has no key
  // ("") and takes no mark. Two rows with one key are one listing (a posting the product and the MBA sets both hold).
  const TRACKING_PARAM = /^(utm_\w*|gh_src|oga|source|src|ref|referrer|lever-source|lever-origin|fbclid|gclid|mc_cid|mc_eid)$/i;
  const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  const ATS = [
    [/(^|\.)greenhouse\.io$/, /\/jobs\/(\d+)$/, "greenhouse"],
    [/^jobs\.ashbyhq\.com$/, new RegExp(`^/[^/]+/(${UUID})$`, "i"), "ashby"],
    [/^jobs\.lever\.co$/, new RegExp(`^/[^/]+/(${UUID})$`, "i"), "lever"],
    [/^jobs\.smartrecruiters\.com$/, /^\/[^/]+\/(\d{6,})(?:-|$)/, "smartrecruiters"],
    [/^amazon\.jobs$/, /\/jobs\/(\d+)(?:\/|$)/, "amazon"],
    [/^careers\.bankofamerica\.com$/, /\/job-detail\/(\d+)(?:\/|$)/, "bankofamerica"],
  ];
  function canonicalUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    let u; try { u = new URL(s); } catch { return ""; }
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    const host = u.hostname.toLowerCase().replace(/^www\./, ""), path = u.pathname.replace(/\/+$/, "").replace(/\/apply$/i, "").replace(/\/+$/, "");
    const gh = u.searchParams.get("gh_jid");
    if (gh && /^\d+$/.test(gh)) return "greenhouse:" + gh;
    for (const [h, re, name] of ATS) { const m = h.test(host) && re.exec(path); if (m) return name + ":" + m[1].toLowerCase(); }
    // a Workday requisition: .../job/<where>/<title>_<requisition>, unique within the tenant (the host's first label)
    const wd = /\.myworkdayjobs\.com$/.test(host) && /\/job\/.*_([A-Za-z0-9][A-Za-z0-9-]*)$/.exec(path);
    if (wd) return "workday:" + host.split(".")[0] + ":" + wd[1].toLowerCase();
    const params = [...new Set([...u.searchParams].filter(([k]) => !TRACKING_PARAM.test(k)).map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)))].sort();
    return "https://" + host + (u.port && u.port !== "80" && u.port !== "443" ? ":" + u.port : "") + (path || "/") + (params.length ? "?" + params.join("&") : "");
  }
  // 64 bits of a string as 16 hex digits (cyrb53's two lanes, both kept whole): no WebCrypto, so the worker, the page
  // and node give the same key at once. The 58,848 distinct URLs of the 2026-12-02 file are 58,830 canonical ones
  // (www., a repeated gh_jid), and no two of those meet on a key (the test).
  function hash64(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  const jobKey = url => { const c = canonicalUrl(url); return c ? hash64(c) : ""; };
  const KEY_RE = /^[0-9a-f]{16}$/;
  // the marks, highest reached: 1 Seen (the panel opened), 2 Visited (Open role clicked), 3 Applied (the person said
  // so; Undo takes it back to Visited). MARKS names them by level.
  const MARK = { seen: 1, visited: 2, applied: 3 }, MARKS = ["", "seen", "visited", "applied"];
  // the filter over the person's marks: every posting, the ones with no mark, the ones applied to
  const VIEWS = ["all", "unseen", "applied"];
  const viewHit = (level, view) => view === "unseen" ? !level : view === "applied" ? level === MARK.applied : true;
  // New: the day our scrape first saw the posting is on or after the day of the person's previous visit (`since`,
  // YYYY-MM-DD). On or after, not after: first_seen is a day, a scrape lands at any hour, and a posting first seen on
  // the day of the visit may have come after it; so a day's postings may show New twice, and none is lost. No previous
  // visit (since null): nothing is New. A row without first_seen (the product set's) is never New.
  const isNew = (row, since) => !!(since && row && row.first_seen && row.first_seen >= since);
  // the day of a visit in the person's own calendar (the browser's time zone), YYYY-MM-DD; null for no visit
  function visitDay(at) {
    const d = at ? new Date(at) : null;
    if (!d || isNaN(d)) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  // a store's marks from what the page sends ({ key: level }): good keys and levels only
  function marksOf(obj) {
    const m = new Map();
    for (const [k, v] of Object.entries(obj || {})) if (KEY_RE.test(k) && (v === 1 || v === 2 || v === 3)) m.set(k, v);
    return m;
  }

  // ---------- the page ----------
  function pageOf(rows, page, size) {
    size = size || PAGE;
    const total = rows.length, pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, Math.floor(Number(page)) || 1), pages);
    const slice = rows.slice((page - 1) * size, page * size);
    const from = total ? (page - 1) * size + 1 : 0, to = total ? from + slice.length - 1 : 0;
    return { rows: slice, from, to, total, pages, page };
  }

  // ---------- the hash: every filter, the query, the sort, the page and the open posting ----------
  // view is the filter over the person's marks (VIEWS; "" is all), read by the screen only with marks on (app.js trackOn)
  const KEYS = ["q", "field", "role", "level", "entry", "years", "sector", "loc", "remote", "sponsor", "noclear", "group", "company", "view", "sort", "page", "open"];
  const BOOL = new Set(["remote", "noclear"]);
  // `sort` is the default sort of the person reading (defaultSort): it is what an absent or unknown sort means, and
  // it stays out of the link
  const blankState = (sort = "newest") => ({ q: "", field: "", role: "", level: "", entry: "", years: "", sector: "", loc: "", remote: false, sponsor: "", noclear: false, group: "", company: "", view: "", sort, page: 1, open: "" });
  // reads "q=product&level=mid", "?q=…", "#/jobs?q=…" or a full hash; what is absent takes its default
  function parseState(query, sort = "newest") {
    const s = blankState(sort);
    let str = String(query || "");
    const i = str.indexOf("?");
    if (i >= 0) str = str.slice(i + 1); else if (str.startsWith("#")) str = str.slice(1);
    const h = new URLSearchParams(str);
    for (const k of KEYS) {
      if (!h.has(k)) continue;
      const v = h.get(k);
      if (BOOL.has(k)) s[k] = v === "1" || v === "true";
      else if (k === "page") s.page = Math.max(1, Math.floor(Number(v)) || 1);
      else if (k === "sort") s.sort = SORTS.includes(v) ? v : sort;
      // sponsor was a switch until it had two values: an old link's sponsor=1 is "says it sponsors"
      else if (k === "sponsor") s.sponsor = v === "1" || v === "true" ? "yes" : SPONSOR.includes(v) ? v : "";
      else if (k === "entry") s.entry = ENTRY_ALIAS[v] || v;
      else if (k === "view") s.view = VIEWS.includes(v) && v !== "all" ? v : "";
      else s[k] = v;
    }
    return s;
  }
  // the query string of a state: empty values, false, the default sort and page 1 stay out
  function stateQuery(state, sort = "newest") {
    const s = Object.assign(blankState(sort), state || {}), h = new URLSearchParams();
    for (const k of KEYS) {
      const v = s[k];
      if (v == null || v === "" || v === false) continue;
      if (k === "sort" && v === sort) continue;
      if (k === "page" && Number(v) === 1) continue;
      h.set(k, v === true ? "1" : String(v));
    }
    return h.toString();
  }
  // the filter object of a state (the hash says loc; the filter says location)
  const filterOf = s => ({ field: s.field || "", role: s.role || "", level: s.level || "", entry: s.entry || "", years: s.years || "", sector: s.sector || "", location: s.loc || "", remote: !!s.remote, sponsor: SPONSOR.includes(s.sponsor) ? s.sponsor : "", noclear: !!s.noclear, group: s.group || "", company: s.company || "" });

  // ---------- the search off the main thread: one answer per question (2026-11-28) ----------
  // The screen never holds the file. A store holds it (openStore), in a Web Worker (web/jobs_worker.js) or, when a
  // worker cannot run, on the page; the screen asks through client() and gets, per question, one page of rows and the
  // numbers around it. Six messages, each { type, id, … } and answered { id, ok, … } or { id, ok: false, error }:
  //   load   { url, tech }   fetch and expand the file; the answer's meta is the file without its postings
  //                          ({ generated, skill_ids, roles, rolesAll, role_labels, nRows, nCompanies })
  //   ctx    { tables }      the names the file does not carry, as tables (tableCtx): the screen reads them from the
  //                          graph index, which stays on the page
  //   marks  { marks }       the person's marks, whole ({ key: level }; 2026-12-02, with JOBS_TRACK_ENABLED)
  //   query  { query }       the answer of answer(), or { stale: true } when a later query was waiting already
  //   titles { q }           { counts }: titleCounts over the store's titles (the role search, 2026-12-02)
  //   find   { ref }         the row a link's { job, key } names (findRow), or null: the fit screen and the project
  //                          flow read the posting a link carried (2026-12-02)
  // The store without the tech set's rows and roles when the site hides that set (CONFIG.TECH_ENABLED), before
  // anything counts them. rolesAll keeps every role id of the file: the rows index that list.
  function openStore(file, tech) {
    const techBit = Object.assign({}, FLAGS, file.flags || {}).tech, rolesAll = file.roles || [];
    const D = tech ? file : Object.assign({}, file, { rows: (file.rows || []).filter(r => !(r[6] & techBit)) });
    const rows = rowsOf(D), byId = new Map(rows.map(r => [r.id, r]));
    const meta = {
      generated: file.generated, skill_ids: file.skill_ids || [], roles: tech ? rolesAll : rolesAll.filter(id => !id.startsWith("tech.")), rolesAll,
      role_labels: file.role_labels || {}, nRows: rows.length, nCompanies: new Set(rows.map(r => r.company)).size,
    };
    // keys: each row's key (jobKey), worked out at the first question that asks for marks (keysOf: about 0.1 s over
    // the whole file, so a screen without marks pays nothing); marks: the person's ({ key: level }, a `marks`
    // message), empty until the screen sends them. A row whose own URL is empty (rowsOf gives it the company's prefix,
    // a careers page and not the posting) has no key: noUrl (none in the 2026-12-02 file).
    const noUrl = new Set(); (D.rows || []).forEach((r, i) => { if (!r[8] && rows[i]) noUrl.add(rows[i].id); });
    return { rows, byId, meta, ctx: {}, keys: null, noUrl, marks: new Map() };
  }
  const keysOf = store => store.keys || (store.keys = new Map(store.rows.map(r => [r.id, store.noUrl && store.noUrl.has(r.id) ? "" : jobKey(r.url)])));
  // the ctx of a store from tables: { roleNames: { roleId: name }, skillNames: [name, by the file's skill index],
  // fieldByRole: { roleId: fieldId }, year }. Functions do not cross to a worker; these do.
  function tableCtx(meta, tables) {
    const t = tables || {}, roleNames = t.roleNames || {}, names = t.skillNames || [], fieldBy = t.fieldByRole || {};
    const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    return {
      roleName: r => own(roleNames, r.role) ? roleNames[r.role] : "", skillNames: r => (r.skills || []).map(i => names[i]),
      fieldOf: id => own(fieldBy, id) ? fieldBy[id] : fieldOfRole(id), year: t.year, roleKey: roleKey(meta), roleIds: meta.roles,
    };
  }
  // One question, whole: the search (with the all-but-one pass), the filters, the dedupe, the fit, the order and the
  // page, then the numbers the rail and the quick filters show beside it.
  // query = { q, filter (filterOf), sort, page, open (a posting id or ""), have (the résumé's skill ids, or null),
  //           me (the person's level, one of the eight ids, or null: sortJobs' opts.me),
  //           mix (true: Newest mixes companies inside a day, sortJobs' opts.mix; the front door's screen sends it),
  //           facets: { facet: [values] } (facetCounts for each), quick: [[key, value]] }
  // answer = { rows, from, to, total, pages, page (pageOf of the list), relaxed, folded (postings folded as copies),
  //            dupes and fits (for the page's rows and the open posting; fits null without a résumé), open (that row
  //            or null), counts: { facet: { value: n } }, companies and sectors ({ name: n } over the rows the other
  //            filters keep), quick: [n] }
  // With the person's marks on (2026-12-02), query.track = { since (YYYY-MM-DD or null), view (VIEWS) } and the marks
  // are the store's (a `marks` message). The view filters the rows before the dedupe: a listing is its key, so the
  // Applied view shows every listing applied to, never one folded under a twin at another URL. The answer then also
  // has keys ({ id: key } for the page's rows and the open posting), nNew (the postings of the list that say New, over
  // the whole list after the dedupe, as total is), nApplied (the postings of the list applied to, as the Applied view
  // would count them: so "4 applied" under All is the Applied view's total, and 0 under Not seen) and openIn (whether
  // the open posting is in the list), all worked out here, where every row is.
  function answer(store, query) {
    const ctx = store.ctx, q = query || {}, f = q.filter || {}, have = q.have ? new Set(q.have) : null, track = q.track || null;
    const found = searchJobsRelaxed(store.rows, q.q || "", ctx), searched = found.rows;
    const keys = track ? keysOf(store) : null, marks = store.marks || new Map();
    const keyOfRow = r => (keys && keys.get(r.id)) || "";
    const levelOf = r => { const k = keyOfRow(r); return k ? marks.get(k) || 0 : 0; };
    // the filters but Level, the dedupe, then Level on the copy the dedupe keeps (2026-12-04): a posting two role sets
    // hold at two levels is one posting at one level, so Level's counts add up to the list (listCounts)
    let kept = filterJobs(searched, unleveled(f), ctx);
    if (track && track.view && track.view !== "all") kept = kept.filter(r => viewHit(levelOf(r), track.view));
    const d0 = dedupe(kept), d = { rows: d0.rows.filter(levelOk(f)), dupes: d0.dupes };
    const fits = have ? new Map(d.rows.map(r => [r.id, fitOf(r, have, store.meta.skill_ids)])) : null;
    const pg = pageOf(sortJobs(d.rows, q.sort, fits, { me: q.me, mix: !!q.mix }), q.page);
    const open = q.open ? store.byId.get(q.open) || null : null;
    const shown = pg.rows.map(r => r.id).concat(open ? [open.id] : []), dupes = {}, pageFits = fits ? {} : null;
    for (const id of shown) { if (d.dupes[id]) dupes[id] = d.dupes[id]; if (fits && fits.has(id)) pageFits[id] = fits.get(id); }
    let folded = 0; for (const r of d.rows) folded += d.dupes[r.id] || 0;
    // every number beside the list counts postings as the list shows them (facetCounts' asList)
    const L = { asList: true }, mapOf = n => Object.fromEntries(n);
    const counts = {}; for (const facet of Object.keys(q.facets || {})) counts[facet] = facetCounts(searched, f, facet, q.facets[facet], ctx, L);
    const companies = mapOf(listTally(filterJobs(searched, unleveled(Object.assign({}, f, { company: "" })), ctx), r => r.company, f));
    const sectors = mapOf(listTally(filterJobs(searched, unleveled(Object.assign({}, f, { sector: "" })), ctx), r => r.sector, f));
    const quick = (q.quick || []).map(([key, val]) => facetCounts(searched, f, key, [val], ctx, L)[val] || 0);
    const out = { rows: pg.rows, from: pg.from, to: pg.to, total: pg.total, pages: pg.pages, page: pg.page, relaxed: found.relaxed, folded, dupes, fits: pageFits, open, counts, companies, sectors, quick };
    if (track) {
      const pageKeys = {}; for (const id of shown) pageKeys[id] = keys.get(id) || "";
      let nNew = 0; for (const r of d.rows) if (isNew(r, track.since)) nNew += 1;
      const nApplied = listRows(kept.filter(r => levelOf(r) === MARK.applied), f).length;
      Object.assign(out, { keys: pageKeys, nNew, nApplied, openIn: !!open && d.rows.some(r => r.id === open.id) });
    }
    return out;
  }
  // ---------- a role's posting titles, for the role search (2026-12-02; web/rolesearch.js) ----------
  // titleIndex(rows): per role id, the distinct titles of its postings as [words, title, n]: the title's words cut as
  // the search cuts them (words), the first spelling seen, and how many postings carry it. titleCounts(index, q): per
  // role, how many postings have a title that holds every typed word (a word of the title starts with it), and the
  // title most of them carry: { roleId: { n, title } }. An empty query gives {}. So "financial analyst" finds the
  // roles whose postings are called that, whatever the role's own name.
  function titleIndex(rows) {
    const by = new Map();
    for (const r of rows || []) {
      if (!r || !r.role || !r.title) continue;
      const ws = words(r.title), k = ws.join(" ");
      if (!k) continue;
      let m = by.get(r.role); if (!m) by.set(r.role, m = new Map());
      const e = m.get(k); if (e) e[2]++; else m.set(k, [ws, r.title, 1]);
    }
    return new Map([...by].map(([id, m]) => [id, [...m.values()]]));
  }
  function titleCounts(index, q) {
    const qs = words(q), out = {};
    if (!qs.length || !index) return out;
    for (const [id, list] of index) {
      let n = 0, best = null;
      for (const [ws, title, c] of list) {
        if (!qs.every(w => ws.some(x => x.startsWith(w)))) continue;
        n += c; if (!best || c > best[1]) best = [title, c];
      }
      if (n) out[id] = { n, title: best[0] };
    }
    return out;
  }

  // The store's side of the messages: host(load, post) gives the function a message goes to. load(url) resolves to the
  // parsed file; post(message) sends an answer. Messages that come while the file loads wait for it. A query is
  // answered on the next turn (`later`, a zero timer), so of the queries that queued up behind a slow one only the
  // last is worked out: the others are answered { stale: true } at once.
  function host(load, post, later) {
    let store = null, loading = null, waiting = null, due = false;
    const soon = later || (fn => setTimeout(fn, 0));
    const fail = (id, e) => post({ id, ok: false, error: String((e && e.message) || e) });
    const run = () => {
      const m = waiting; waiting = null; due = false;
      if (!m) return;
      try { post({ id: m.id, ok: true, answer: answer(store, m.query) }); } catch (e) { fail(m.id, e); }
    };
    return function onMessage(m) {
      if (!m || typeof m !== "object") return;
      if (m.type === "load") {
        const p = loading = Promise.resolve().then(() => load(m.url)).then(file => { store = openStore(file, m.tech); post({ id: m.id, ok: true, meta: store.meta }); })
          .catch(e => fail(m.id, e)).then(() => { if (loading === p) loading = null; });
        return p;
      }
      if (loading) return loading.then(() => onMessage(m));
      if (!store) return fail(m.id, "the postings are not loaded");
      if (m.type === "ctx") { store.ctx = tableCtx(store.meta, m.tables); return post({ id: m.id, ok: true }); }
      if (m.type === "marks") { store.marks = marksOf(m.marks); return post({ id: m.id, ok: true }); }
      if (m.type === "titles") {
        try { store.titles = store.titles || titleIndex(store.rows); return post({ id: m.id, ok: true, counts: titleCounts(store.titles, m.q) }); } catch (e) { return fail(m.id, e); }
      }
      if (m.type === "find") return post({ id: m.id, ok: true, row: findRow(store, m.ref) });
      if (m.type === "query") {
        if (waiting) post({ id: waiting.id, ok: true, stale: true });
        waiting = m;
        if (!due) { due = true; soon(run); }
        return;
      }
      fail(m.id, "unknown message");
    };
  }
  // The screen's side: client({ url, tech, spawn, load, onFallback }) gives { load, setCtx, query, mode }, each a
  // promise. spawn() returns a Worker running web/jobs_worker.js, or null (or throws) where none can run; load(url) is
  // how the page itself reads the file. With a worker the file is fetched, parsed and searched there. Without one, or
  // when the worker reports an error (its script did not load, a message did not arrive), the same host runs on the
  // page: the client ends the worker, tells onFallback, and sends again what was not answered, so the screen works as
  // it did before there was a worker.
  // The stale rule: a later query wins. query() resolves to the answer, or to null when another query was asked
  // before this one's answer came; an answer that arrives for a query no longer waited for is dropped.
  function client(opts) {
    const o = opts || {}, pending = new Map(), sent = {};
    let seq = 0, port = null, mode = null, loadP = null, asked = 0;
    const settle = m => {
      const p = m && pending.get(m.id); if (!p) return;
      pending.delete(m.id);
      if (m.ok) p.resolve(m); else p.reject(new Error(m.error || "the postings worker failed"));
    };
    const local = () => { const h = host(o.load, settle); mode = "page"; port = { post: m => { h(m); }, end() {} }; };
    const fallback = e => {
      if (mode !== "worker") return;
      try { port.end(); } catch (x) { /* ended already */ }
      local();
      if (o.onFallback) o.onFallback(e);
      for (const type of ["load", "ctx", "marks", "query", "titles", "find"]) { const m = sent[type]; if (m && ((type !== "query" && type !== "titles" && type !== "find") || pending.has(m.id))) port.post(m); }
    };
    const start = () => {
      if (port) return;
      let w = null;
      try { w = o.spawn ? o.spawn() : null; } catch (e) { w = null; }
      if (!w) return local();
      mode = "worker";
      w.onmessage = e => settle(e.data);
      w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); fallback(e); };
      w.onmessageerror = fallback;
      port = { post: m => w.postMessage(m), end: () => w.terminate() };
    };
    const send = m => new Promise((resolve, reject) => {
      start();
      m.id = ++seq; sent[m.type] = m; pending.set(m.id, { resolve, reject });
      try { port.post(m); } catch (e) { if (mode === "worker") fallback(e); else { pending.delete(m.id); reject(e); } }
    });
    return {
      load: () => loadP || (loadP = send({ type: "load", url: o.url, tech: !!(typeof o.tech === "function" ? o.tech() : o.tech) }).then(m => m.meta).catch(e => { loadP = null; throw e; })),
      setCtx: tables => send({ type: "ctx", tables }).then(() => true),
      // the person's marks, whole ({ key: level }), once per screen open and after each change; the last one is sent
      // again on a fallback, as the file and the names are
      setMarks: marks => send({ type: "marks", marks: marks || {} }).then(() => true),
      // the role search's question (web/rolesearch.js): per role, the postings whose title holds every typed word
      titles: q => send({ type: "titles", q: String(q || "") }).then(m => m.counts || {}),
      // the row a link's ref names (findRow), or null; asked after load
      find: ref => send({ type: "find", ref }).then(m => m.row || null),
      query: query => {
        const before = pending.get(asked);
        if (before) { pending.delete(asked); before.resolve({ stale: true }); }
        const p = send({ type: "query", query }); asked = seq;
        return p.then(m => m.stale ? null : m.answer);
      },
      mode: () => mode,
    };
  }

  return { SAMPLE, JOB_ID, sampleQuery, sampleCompany, sampleResults, addPick, companyPick, resolvePicks, jobText, combinePosting, inReach, REACH, canonicalUrl, hash64, jobKey, KEY_RE, jobRef, jobRefOf, pageHref, findRow, MARK, MARKS, VIEWS, viewHit, isNew, visitDay, marksOf, openStore, titleIndex, titleCounts, tableCtx, answer, host, client, PAGE, PRODUCT_NS, FIT_FLOOR, fitShare, FLAGS, rowsOf, LEVEL_WORDS, ENTRIES, ENTRY_IDS, SPONSOR, EMPLOYERS, YEARS, SORTS, defaultSort, sortChoices, FRONT_OPEN, MORE_GROUP, moreCount, chipShown, ASK_KEYS, KEYS, yearsHit, levelWord, levelLabel, levelLabels, employerOf, fieldOfRole, fieldLookup, roleKey, roleInField, words, ALIASES, strengthOf, searchJobs, searchJobsRelaxed, queryHints, dropWords, blankFilter, filterJobs, facetCounts, isFiltered, fitOf, fitLine, cardFacts, visaFlag, onward, dateOf, dayLabel, dateLine, farAbove, sortJobs, dedupe, pageOf, blankState, parseState, stateQuery, filterOf };
});
