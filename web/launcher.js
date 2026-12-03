/* Explore careers (#/skills; "Explore roles & build skills" until 2026-11-01): the pure parts of the launcher (owner's
   pick S5, 2026-10-31). The prefix search over
   every role, the fields with their roles by open postings, the three skills most of a role's postings ask for, the
   closest roles for a résumé on file and the light match lines. No DOM, no fetch: every function takes the index
   (`ix` from Atlas.index(), with Atlas.product() loaded when the Product field should carry its roles) or plain
   arrays, and gives structures the screen draws. Loads as a classic script (window.Launcher) and in node
   (require("web/launcher.js")). Nothing here is a score or a percentage: a match reads "N of M".
   The strings are web/copy.js (Copy.skills, the bands Copy.common.bands): COPY here is a view over that table. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root.Copy || require("./copy.js"));
  else root.Launcher = factory(root.Copy);
})(typeof self !== "undefined" ? self : this, function (Copy) {
  "use strict";
  const ASKS = 3;   // the skills most of a role's postings ask for, shown on its row
  const BAND_LABEL = Copy.common.bands;

  // the launcher's strings (web/copy.js, Copy.skills); {name} slots are filled with fill()
  const COPY = Copy.skills;
  const fill = Copy.fill;
  const fmt = n => Number(n || 0).toLocaleString("en-US");

  // ---------- the prefix search ----------
  // the words of a label: "FP&A Manager" → fp&a, fp, a, manager; so "prod man" finds Product Manager and "fp&a" FP&A Manager
  const words = label => [...new Set(String(label || "").toLowerCase().split(/\s+/).flatMap(w => [w, ...w.split(/[^a-z0-9]+/)]).filter(Boolean))];
  // each typed word is a prefix of a word in the label, or in the title people hold for an MBA role named by its
  // function (label0: "Treasury Manager" for "Treasury"); an empty query matches nothing
  function matches(role, q) {
    const qs = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!qs.length) return false;
    const ws = role.words || words(role.label0 && role.label0 !== role.label ? role.label + " " + role.label0 : role.label);
    return qs.every(w => ws.some(x => x.startsWith(w)));
  }

  // ---------- the fields and their roles ----------
  const byOpen = (a, b) => (b.nOpen || 0) - (a.nOpen || 0) || String(a.label).localeCompare(String(b.label));
  const nameOf = (ix, id) => { const s = ix.skillById && ix.skillById[id]; return s ? s.name : id; };
  const credential = (ix, id) => { const s = ix.skillById && ix.skillById[id]; return !s || s.cluster === "credentials"; };
  // the skills most of a role's postings ask for, as the role page ranks them: defining first, then the asks by share
  const asksOf = (ix, role) => [...(role.definingList || []), ...(role.asks || [])].filter(a => !credential(ix, a.id)).slice(0, ASKS).map(a => nameOf(ix, a.id));
  const fieldOf = g => ({ id: g.id, label: g.label });
  // a role under a field: the label, its open postings, the three skills most of its postings ask for. The row
  // carries the field, because the same role reads differently under another field.
  const roleRow = (ix, role, field) => ({ id: role.id, label: role.label, nOpen: role.nOpen || 0, asks: asksOf(ix, role), field: field ? fieldOf(field) : null });
  // the groups a role is listed under (a role with several fields lists under each)
  const groupsOf = (ix, id) => ix.groups.filter(g => (g.roles || []).includes(id));
  // the fields with their roles sorted by open postings, and the field's open count
  function fields(ix) {
    return ix.groups.map(g => {
      const roles = (g.roles || []).map(id => ix.roles[id]).filter(Boolean).map(r => roleRow(ix, r, g)).sort(byOpen);
      return { id: g.id, label: g.label, roles, nOpen: roles.reduce((a, r) => a + r.nOpen, 0) };
    });
  }
  // the roles a query finds, by open postings, each with the fields it lists under
  function searchRoles(ix, q) {
    const hits = [];
    for (const r of Object.values(ix.roles)) {
      if (!matches(r, q)) continue;
      const gs = groupsOf(ix, r.id);
      hits.push({ ...roleRow(ix, r, gs[0] || null), fields: gs.map(fieldOf) });
    }
    return hits.sort(byOpen);
  }
  const roleCount = ix => Object.keys(ix.roles).length;
  const lead = ix => fill(COPY.lead, { roles: roleCount(ix), fields: ix.groups.length });
  const hitsLine = n => n === 1 ? COPY.hit : fill(COPY.hits, { n });

  // ---------- a résumé on file ----------
  // the core of a match result's rows: the skills most postings ask for (tier core), how many the résumé shows
  const SHOWN = new Set(["evidenced", "transferable", "through", "inferred"]);   // inferred: the model read (web/infer.js)
  function coreOf(rows) {
    const core = (rows || []).filter(x => x.tier === "core");
    const shown = core.filter(x => SHOWN.has(x.status));
    const gaps = core.filter(x => !SHOWN.has(x.status)).sort((a, b) => (b.w || 0) - (a.w || 0));
    return { n: shown.length, m: core.length, shown, gaps };
  }
  // the closest roles: fits as [{ roleId, n, m }], ranked by how many top skills the résumé shows, then the smaller ask
  function closestRoles(ix, fits, n) {
    return (fits || []).filter(f => ix.roles[f.roleId]).map(f => ({ id: f.roleId, label: ix.roles[f.roleId].label, n: f.n, m: f.m, band: f.band || null }))
      .sort((a, b) => b.n - a.n || a.m - b.m || byOpen(ix.roles[a.id], ix.roles[b.id])).slice(0, n == null ? 3 : n);
  }
  // ---------- Recommended for you (2026-12-02): the roles that fit a résumé, at the person's level ----------
  // The person's level is one of the eight ids every set grades on (web/state.js LEVELS); the screen offers the four
  // words Find jobs' cards and Level filter use (Jobs.LEVEL_WORDS: senior folds into mid, group into staff, vp and cpo
  // into director). FOUR_OF gives an id's word, STEP_OF the role page's step (Atlas.STEPS) for the matcher.
  const LEVEL_IDS = ["associate", "mid", "senior", "staff", "group", "director", "vp", "cpo"];
  const LEVEL_CHOICES = ["associate", "mid", "staff", "director"];
  const FOUR_OF = { associate: "associate", mid: "mid", senior: "mid", staff: "staff", group: "staff", director: "director", vp: "director", cpo: "director" };
  const STEP_OF = { associate: "entry", mid: "mid", senior: "senior", staff: "lead", group: "lead", director: "lead", vp: "lead", cpo: "lead" };
  const isLevel = l => LEVEL_IDS.includes(l);
  // the level a résumé reads as, when the person has not said: a student, or under three years of work, is an analyst
  // or associate; anyone else a manager. A lead or a director is the person's own choice, never a guess.
  const levelFromResume = rg => !rg ? null : (rg.isStudent || !(rg.years >= 3)) ? "associate" : "mid";
  // a role's postings at a level word, from the index's count per level id (role.byLevel: every posting the build read,
  // open or not), or null when the index has no counts for the role
  const atLevel = (role, four) => !role || !role.byLevel || !Object.keys(role.byLevel).length ? null :Object.entries(role.byLevel).reduce((a, [l, n]) => a + (FOUR_OF[l] === four ? n || 0 : 0), 0);
  // The roles to recommend: up to REC.n with a rough score over 0 (web/atlas.js roughFit), never two with one label,
  // never one with no posting at the person's level. Two groups, so the list is not one field: "near", the roles in the
  // fields of the roles the résumé holds (else the top role's field), at most REC.near; "far", the other fields, at most
  // REC.perField a field, by score. Places a group leaves empty go to the other. The roles in opts.aim (you.aim) come
  // first in their group whatever their score. Each row: { id, label, field: { id, label }, nOpen, score, aimed }.
  const REC = { n: 10, near: 5, perField: 3 };
  function recommend(ix, rg, opts = {}) {
    const n = opts.n || REC.n, four = FOUR_OF[opts.level] || null, aim = (opts.aim || []).filter(id => ix.roles[id]);
    const scores = (rg && rg.scores) || {};
    const fieldLabel = id => (ix.groups.find(g => g.id === id) || {}).label || "";
    const ok = r => r && (r.nOpen || 0) > 0 && (!four || atLevel(r, four) !== 0);
    const seen = new Set(), cands = [];
    const add = (id, aimed) => {
      const r = ix.roles[id]; if (!ok(r) && !aimed) return;
      if (!r || seen.has(r.label)) return; seen.add(r.label);
      cands.push({ id, label: r.label, field: { id: r.group, label: fieldLabel(r.group) }, nOpen: r.nOpen || 0, score: scores[id] || 0, aimed: !!aimed });
    };
    aim.forEach(id => add(id, true));
    Object.keys(scores).filter(id => scores[id] > 0 && ix.roles[id]).sort((a, b) => scores[b] - scores[a] || byOpen(ix.roles[a], ix.roles[b])).forEach(id => add(id, false));
    // a held role's field: the index's, else the MBA graph's group (the MBA set's product roles are not in the index:
    // the product set stands for that field, web/jobs.js fieldLookup)
    const mbaGroup = id => { for (const g of (ix.M && ix.M.groups) || []) if ((g.families || []).includes(id)) return g.id; return null; };
    const held = ((rg && rg.held) || []).map(id => (ix.roles[id] || {}).group || mbaGroup(id)).filter(Boolean);
    const home = new Set(held.length ? held : cands.filter(c => !c.aimed).slice(0, 1).map(c => c.field.id));
    const near = [], far = [], perField = {};
    const take = (c, cap) => {
      const list = home.has(c.field.id) ? near : far;
      if (cap && !c.aimed && (list === near ? near.length >= REC.near : (perField[c.field.id] || 0) >= REC.perField)) return false;
      list.push(c); perField[c.field.id] = (perField[c.field.id] || 0) + 1; return true;
    };
    const left = [];
    for (const c of cands) { if (near.length + far.length >= n) break; if (!take(c, true)) left.push(c); }
    for (const c of left) { if (near.length + far.length >= n) break; take(c, false); }
    const order = xs => xs.sort((a, b) => (b.aimed ? 1 : 0) - (a.aimed ? 1 : 0) || b.score - a.score);
    return { near: order(near), far: order(far) };
  }

  // the light match lines for one role: fit as { band, label, n, m } (band from Matcher.bandOf, or null when the
  // role's group has no bands yet). Never a percentage: "N of the M skills most <role> postings ask for".
  function matchLines(fit) {
    const label = fit.label || (fit.role && fit.role.label) || "";
    const band = fit.band || null, bandLabel = BAND_LABEL[band] || null;
    return {
      band, bandLabel,
      bandLine: bandLabel ? fill(COPY.resume.band, { band: bandLabel, role: label }) : null,
      line: fill(COPY.resume.line, { n: fit.n, m: fit.m, role: label, are: fit.n === 1 ? COPY.resume.is : COPY.resume.are }),
      fitLink: fill(COPY.resume.fit, { role: label }),
    };
  }

  return { COPY, BAND_LABEL, ASKS, fill, fmt, words, matches, fields, searchRoles, roleRow, roleCount, lead, hitsLine, coreOf, closestRoles, matchLines,
    LEVEL_IDS, LEVEL_CHOICES, FOUR_OF, STEP_OF, isLevel, levelFromResume, atLevel, REC, recommend };
});
