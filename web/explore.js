/* Explore: the pure part of Explore roles and skills, redesigned (CONFIG.EXPLORE_ROLES_ENABLED, 2026-12-08; PLAN.md
   "Explore roles, redesigned"). The testers called the role page overkill: 46 skills in 9 groups, a percentage on each,
   have and gap told by a green or an orange dot, a legend to read them. This file arranges what the matcher already
   computes (web/match.js is not touched, nor how app.js calls it) into three short lists in plain words, the sentence
   GradBuddy says about where the person stands, and the right sidebar of one skill. No DOM, no fetch: app.js gathers
   the data (the fit of computeFit, the role from Atlas.role, the evidence quotes from R.evidence) and draws what these
   functions return. A classic script (window.Explore) loaded after network.js and before app.js; node requires it for
   tests/web/explore_roles.test.mjs.

     Explore.on(config)                 the flag, EXPLORE_ROLES_ENABLED
     Explore.meaningOn(config)          "What it means" is read (SKILL_MEANING_ENABLED, with the flag)
     Explore.listsShown(set, config)    a role set's lists show: a tech role's wait on ROLE_SKILLS_PANEL_ENABLED, the gate
                                        its field's chart has (app.js field)
     Explore.stateOf(status)            a matcher row's status as one of the three lists: show, close, build
     Explore.isCraft(byId, id, generic) a craft skill: the rule network.js uses for its questions (Network.askable: not a
                                        behaviour, not a credential, not generic to the role set)
     Explore.lists(rows, opts)          the three lists from a fit's rows: craft skills only, by share, CAP each; the rest
                                        in `more` (they stay in the fold of everything the postings ask for)
     Explore.mostAsked(skills, shareOf, opts)  no résumé: the craft skills most postings ask for, CAP at most
     Explore.shareWords(v)              a share in words: "about 6 in 10", "nearly all", "fewer than 1 in 10"
     Explore.oftenLine(v, role, level)  the sidebar's line on how often postings ask for it
     Explore.standing(fit, role)        GradBuddy's sentence: { title, body }, the band's words, never a score
     Explore.rowFor(r, id)              the matcher's row for a skill, else one read from its evidence (a skill below the
                                        share the matcher scores), else a gap
     Explore.resumeLine(row)            what the résumé shows of it: { lead, quote }
     Explore.cutQuote(text, max)        a line cut at a whole word
     Explore.pickQuote(ev, jobs, prefer) a quoted line from one of the role's own postings, with its employer, or null
     Explore.meaningOf(file, id)        the skill's sentence in web/data/skill_sentences.json, or null
     Explore.closestLine(role, shown, byId, generic)  "You already show …" for a role close to the résumé, or ""
     Explore.mark(kind), listCard, mostCard, skillBtn, quoteHtml, meaningHtml, resumeHtml, everything: the markup */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root.Copy || require("./copy.js"), root.Network || require("./network.js"));
  else root.Explore = factory(root.Copy, root.Network);
})(typeof self !== "undefined" ? self : this, function (Copy, Network) {
  "use strict";
  const CAP = 5;   // at most five skills a list (owner, 2026-12-08)
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fill = Copy.fill;
  const fmt = n => Number(n || 0).toLocaleString("en-US");
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : "";
  const EP = () => Copy.explore.page, ES = () => Copy.explore.skill;

  const on = cfg => !!(cfg && cfg.EXPLORE_ROLES_ENABLED);
  const meaningOn = cfg => on(cfg) && !!(cfg && cfg.SKILL_MEANING_ENABLED);
  const listsShown = (set, cfg) => set !== "tech" || !!(cfg && cfg.ROLE_SKILLS_PANEL_ENABLED);

  // the matcher's statuses (web/match.js score): shown with a line of work; shown another way (in other words, through
  // a carrier skill, read by the model from a line that does not name it, named once, presumed from a role held); not
  // found
  // (review of 2026-12-08: thin and presumed are not shown, as the sidebar says and as the fit's gap rule counts them,
  // so they are To build; You are close is a skill the résumé shows another way)
  const STATE_OF = { evidenced: "show", transferable: "close", through: "close", inferred: "close", thin: "build", presumed: "build", gap: "build" };
  const KINDS = ["show", "close", "build"];
  const SMALL = 10;   // a share in words needs this many postings; under it, the count itself
  const stateOf = status => STATE_OF[status] || null;
  // the AI slot (the matcher's "__ai", AI literacy) with no skill of its own is craft: a technical ask
  const isCraft = (byId, id, generic) => id === "__ai" || Network.askable({ skillById: byId || {} }, id, generic instanceof Set ? generic : new Set(generic || []));

  // rows: computeFit's r.rows. The differentiators (tier diff) and the industry slot (__domain) are not what most postings
  // ask for, so they stay out, as the fit's own lists leave them out; one row per skill, by share.
  // o.countOf(id, share): the postings of the view that ask for it (for a small view's count)
  function lists(rows, o = {}) {
    const n = o.cap || CAP, byId = o.skillById || {}, generic = o.generic instanceof Set ? o.generic : new Set(o.generic || []), countOf = o.countOf || (() => null);
    const out = { show: [], close: [], build: [], more: [] }, seen = new Set(), rest = { show: [], close: [], build: [] };
    // a row is drawn only as a skill of the role (the fold's name and row): the AI slot with no skill of its own ("AI
    // literacy") and the industry slot are not skills the fold lists
    const keep = (rows || []).filter(x => x && x.tier !== "diff" && x.slot !== "__domain" && byId[x.id] && STATE_OF[x.status]).slice().sort((a, b) => (b.w || 0) - (a.w || 0));
    for (const x of keep) {
      if (seen.has(x.id)) continue; seen.add(x.id);
      const kind = STATE_OF[x.status], craft = isCraft(byId, x.id, generic);
      const item = { id: x.id, slot: x.slot, name: byId[x.id].name || x.name || x.id, kind, status: x.status, share: x.w || 0, count: countOf(x.id, x.w || 0), craft };
      (craft ? out[kind] : rest[kind]).push(item);
    }
    // craft first, then the other skills of that status (ways of working, the generic ones) by share, five at most: a
    // list is empty only when no skill of the fold has its status
    for (const k of KINDS) { const all = [...out[k], ...rest[k]]; out[k] = all.slice(0, n); out.more.push(...all.slice(n)); }
    return out;
  }
  // skills: the role's skills (R.skills), shareOf(id): the share in the view (Atlas.shares(slice).share)
  function mostAsked(skills, shareOf, o = {}) {
    const n = o.cap || CAP, byId = o.skillById || {}, generic = o.generic instanceof Set ? o.generic : new Set(o.generic || []), countOf = o.countOf || (() => null);
    return (skills || []).filter(s => s && s.cluster !== "credentials" && s.kind !== "credential" && s.cluster !== "domain" && isCraft(byId, s.id, generic))
      .map(s => ({ id: s.id, name: s.name, share: shareOf(s.id) || 0, count: countOf(s.id, shareOf(s.id) || 0), kind: "ask", craft: true })).filter(x => x.share > 0)
      .sort((a, b) => b.share - a.share || String(a.name).localeCompare(String(b.name))).slice(0, n);
  }

  // ---------- words ----------
  function shareWords(v) {
    const S = EP().share, x = Number(v) || 0, n = Math.round(x * 10);
    return x >= 0.995 ? S.all : n >= 10 ? S.nearlyAll : n < 1 ? S.few : fill(S.about, { n });
  }
  // the share as a person reads it: in tenths when the view has SMALL postings or more, else the count ("3 of 4")
  const small = n => n != null && n < SMALL;
  const shareText = (v, n, k) => small(n) && k != null ? fill(EP().share.count, { k, n }) : shareWords(v);
  // o: { share, n (the postings of the view), k (those that ask for it), role, level }
  function oftenLine(o) {
    const level = o.level ? fill(ES().atLevel, { level: o.level }) : "";
    if (small(o.n) && o.k != null) return fill(o.n === 1 ? ES().oftenOne : ES().oftenCount, { k: o.k, n: o.n, role: o.role, level });
    return fill(ES().oftenLine, { share: cap(shareWords(o.share)), role: o.role, level });
  }
  // the matcher's what-if (web/match.js score): the three gaps it credits, by weight, then by share
  const whatIfRows = rows => (rows || []).filter(r => r.status === "gap" && r.tier !== "diff").sort((a, b) => (b.weight || 0) - (a.weight || 0) || (b.w || 0) - (a.w || 0)).slice(0, 3);
  // fit: computeFit's answer ({ band, bandNext, r.rows, core, coreHave }) or null while it is read. o.build: the To build
  // list as drawn; o.n: the postings of the view. The band's own words; a next band only when the first skills drawn
  // under To build are exactly the ones the matcher's what-if credits, and from a view of SMALL postings or more, so the
  // sentence names only skills on the page and promises only what the matcher computed. No band: "N of M".
  function standing(fit, role, o = {}) {
    const P = EP(), title = fill(P.standTitle, { role });
    if (!fit) return { title, body: P.standReading, ready: false, named: [] };
    const W = P.bandWords, build = o.build || [], n = o.n;
    const top = whatIfRows(fit.r && fit.r.rows), drawn = build.slice(0, top.length);
    const same = top.length > 0 && drawn.length === top.length && top.every(t => drawn.some(d => d.id === t.id || d.slot === t.slot));
    let body = "", named = [];
    if (fit.band && W[fit.band]) {
      body = fill(P.standBand, { band: W[fit.band] });
      if (same && !small(n) && fit.bandNext && fit.bandNext !== fit.band && W[fit.bandNext]) { named = drawn; body += " " + fill(P.standNext, { names: Network.join(drawn.map(d => Network.inText(d.name))), next: W[fit.bandNext] }); }
      else if (build.length) body += " " + P.standBuild;
    } else {
      const m = (fit.core || []).length;
      body = [m ? fill(P.standCount, { n: (fit.coreHave || []).length, m, role }) : "", build.length ? P.standBuild : ""].filter(Boolean).join(" ");
    }
    return { title, body, ready: true, named };
  }
  // r: the matcher's result (fit.r). A skill the matcher scores has its row; one it does not (asked by fewer postings)
  // is read from the résumé's evidence the same result holds (strength 2 a line of work, 1 a mention), else a gap
  // as the matcher rules it: a behaviour is shown only through a carrier skill, so named alone it is thin; a skill the
  // model read found in a line that does not name it is inferred. skill: R.skillById[id] (its kind)
  function rowFor(r, id, skill) {
    if (!r) return null;
    const row = (r.rows || []).find(x => x.id === id) || (r.rows || []).find(x => x.slot === id);
    if (row) return row;
    const e = (r.evidence || {})[id], strength = e ? e.strength || 0 : 0;
    const lines = e && Array.isArray(e.lines) ? e.lines.slice().sort((a, b) => (b.strength || 0) - (a.strength || 0)) : [];
    if (skill && skill.kind === "behaviour") return { id, slot: id, status: strength >= 1 ? "thin" : "gap", lines, w: null };
    const status = strength >= 2 ? (e.transfer ? "transferable" : "evidenced") : e && e.inferred ? "inferred" : strength === 1 ? "thin" : "gap";
    return { id, slot: id, status, lines: status === "inferred" ? [...lines.filter(l => l.kind === "inferred"), ...lines.filter(l => l.kind !== "inferred")] : lines, w: null };
  }
  const SHOWS = new Set(["evidenced", "transferable", "through", "inferred"]);
  function resumeLine(row) {
    const C = ES().status; if (!row || !C[row.status]) return null;
    const lead = row.status === "through" ? fill(C.through, { through: Network.inText(row.throughName || "") }) : C[row.status];
    const line = SHOWS.has(row.status) ? (row.lines || []).find(l => l && l.text) : null;
    return { lead, quote: line ? cutQuote(line.text, 200) : null };
  }
  // cut at the last whole word that fits, never inside one; a line with no space in its first `max` characters is kept whole
  function cutQuote(text, max = 160) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (t.length <= max) return t;
    const head = t.slice(0, max + 1), at = head.lastIndexOf(" ");
    if (at <= 0) return t;
    return head.slice(0, at).replace(/[\s,;:(–—-]+$/, "") + "…";
  }
  // the words a quoted line must hold to be about the skill: its name's words (a long word by its first five letters, a
  // short one such as SQL or AI whole) and the artefacts its evidence entry names; a few words every name shares are left out
  const COMMON = new Set(["management", "manager", "skills", "skill", "and", "the", "with", "work", "working", "other", "general"]);
  function quoteTerms(skill) {
    if (!skill) return [];
    const words = String(skill.name || "").replace(/\(.*?\)/g, " ").toLowerCase().split(/[^a-z0-9+#]+/).filter(w => w.length >= 2 && !COMMON.has(w));
    const arts = ((skill.how_shown || {}).artefacts || []).map(a => String(a).toLowerCase()).filter(a => a.length >= 3);
    return [...new Set([...words.map(w => w.length >= 5 ? w.slice(0, 5) : w), ...arts])];
  }
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // a line is quoted only when it names the skill and holds no address, email or money figure
  function quoteOk(text, terms) {
    const t = String(text || "");
    if (/https?:|www\.|\S+@\S+\.\w|[$€£]\s?\d|\b\d[\d,.]*\s?(k|usd|eur|gbp)\b|\bsalary\b|\bcompensation\b/i.test(t)) return false;
    if (!terms || !terms.length) return false;
    return terms.some(w => new RegExp(`(^|[^a-z0-9])${reEsc(w)}${w.length >= 5 ? "" : "s?(?![a-z0-9])"}`, "i").test(t));
  }
  // ev: R.evidence(id) ({ group: [{ text, company, title, url }] }), jobs: R.jobs (the role's postings the browser holds),
  // terms: quoteTerms(skill). Only a line from one of this role's own postings, matched by its address, that names the
  // skill; the level's group first.
  function pickQuote(ev, jobs, prefer, terms) {
    if (!ev || typeof ev !== "object") return null;
    const own = new Set((jobs || []).map(j => j && j.url).filter(Boolean));
    const groups = Object.keys(ev).filter(g => Array.isArray(ev[g]));
    const order = prefer && groups.includes(prefer) ? [prefer, ...groups.filter(g => g !== prefer)] : groups;
    for (const g of order) for (const q of ev[g]) if (q && q.text && q.company && q.url && own.has(q.url) && quoteOk(q.text, terms)) return { text: cutQuote(q.text), company: String(q.company) };
    return null;
  }
  // file: web/data/skill_sentences.json ({ skills: { id: { sentence, sets } } }), on main once the other thread lands
  function meaningOf(file, id) {
    const s = file && file.skills && Object.prototype.hasOwnProperty.call(file.skills, id) ? file.skills[id] : null;
    return s && typeof s.sentence === "string" && s.sentence.trim() ? s.sentence.trim() : null;
  }
  // a role close to the résumé: the craft skills its postings ask for most (defining first) that the rough read shows
  // with a line of work in its own words (evidenced: strength 2 or more, not in other words). ev: the rough read's
  // evidence for the role's set (rg.ev, rg.evT)
  function closestLine(role, ev, byId, generic) {
    if (!role || !ev) return "";
    const shown = { has: id => !!(ev[id] && ev[id].strength >= 2 && !ev[id].transfer) };
    const asks = [...(role.definingList || []), ...[...(role.asks || [])].sort((a, b) => b.share - a.share)];
    const names = [], seen = new Set();
    for (const a of asks) {
      if (seen.has(a.id)) continue; seen.add(a.id);
      if (!shown.has(a.id) || !isCraft(byId, a.id, generic) || (byId[a.id] || {}).cluster === "domain") continue;
      names.push(Network.inText((byId[a.id] || {}).name || a.id, (byId[a.id] || {}).kind));
      if (names.length === 2) break;
    }
    return names.length ? fill(Copy.explore.start.shows, { names: Network.join(names) }) : "";
  }

  // ---------- markup ----------
  // a shape per list, so no state rests on colour: a tick, a half-filled ring, an empty ring (the mock's)
  const MARKS = {
    show: `<path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
    close: `<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/>`,
    build: `<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
  };
  const mark = kind => MARKS[kind] ? `<svg class="er-mark ${kind}" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${MARKS[kind]}</svg>` : "";
  const skillBtn = x => `<button type="button" class="er-skill" data-er-skill="${esc(x.id)}" aria-controls="er-skill" aria-expanded="false">${esc(x.name)}</button>`;
  function listCard(kind, items) {
    const P = EP();
    const body = items.length ? `<ul class="er-items">${items.map(x => `<li>${skillBtn(x)}</li>`).join("")}</ul>` : `<p class="small muted">${esc(P.empty[kind])}</p>`;
    return `<section class="surface er-list er-${kind}" aria-labelledby="er-h-${kind}"><h2 class="er-list-h" id="er-h-${kind}">${mark(kind)}<span>${esc(P.lists[kind])}</span></h2>${body}${kind === "close" && items.length ? `<p class="small muted">${esc(P.closeNote)}</p>` : ""}</section>`;
  }
  const mostCard = (items, n) => `<section class="surface er-list er-most" aria-labelledby="er-h-most"><h2 class="er-list-h" id="er-h-most"><span>${esc(EP().most)}</span></h2><ul class="er-items">${items.map(x => `<li>${skillBtn(x)}<span class="small muted er-share">${esc(cap(shareText(x.share, n, x.count)))}</span></li>`).join("")}</ul></section>`;
  const quoteHtml = q => q ? `<h3>${esc(ES().quote)}</h3><figure class="er-q"><blockquote>“${esc(q.text)}”</blockquote><figcaption class="small muted">${esc(q.company)}</figcaption></figure>` : "";
  const meaningHtml = s => s ? `<h3>${esc(ES().meaning)}</h3><p>${esc(s)}</p>` : "";
  // r: resumeLine's answer; reading: the fit is on its way; none: no résumé (the link or the drop zone is the screen's)
  function resumeHtml(r, o = {}) {
    const S = ES();
    if (o.none) return `<h3>${esc(S.resume)}</h3><p class="muted">${esc(S.noResume)}</p>`;
    if (o.reading) return `<h3>${esc(S.resume)}</h3><p class="muted">${esc(EP().standReading)}</p>`;
    if (!r) return "";
    return `<h3>${esc(S.resume)}</h3><p>${esc(r.lead)}</p>${r.quote ? `<figure class="er-q"><blockquote>“${esc(r.quote)}”</blockquote></figure>` : ""}`;
  }
  // every group the postings ask for, every skill, every share, folded (owner, 2026-12-08: nothing the page had is lost)
  // groups: [{ label, skills: [{ id, name, share, count, kind }] }]; o.n: the postings of the view; a skill's kind (show,
  // close, build) is drawn as its list's mark and word beside it when there is a résumé; the summary's second line names
  // the first groups
  function everything(groups, o = {}) {
    const P = EP(), gs = (groups || []).filter(g => g.skills && g.skills.length), n = gs.reduce((a, g) => a + g.skills.length, 0);
    const words = fill(P.everything, { skills: n === 1 ? P.skillOne : fill(P.skillsN, { n: fmt(n) }), groups: gs.length === 1 ? P.groupOne : fill(P.groupsN, { n: fmt(gs.length) }) });
    const first = gs.slice(0, 3).map(g => g.label), rest = gs.length - first.length;
    const preview = !gs.length ? "" : rest > 0 ? fill(rest === 1 ? P.previewOne : P.previewMore, { names: first.join(", "), n: rest }) : fill(P.previewAll, { names: Network.join(first) });
    const state = s => s.kind && MARKS[s.kind] ? `<span class="small er-state">${mark(s.kind)}<span>${esc(P.lists[s.kind])}</span></span>` : "";
    const group = g => `<section class="er-group"><h3>${esc(g.label)}</h3><ul class="er-items">${g.skills.map(s => `<li>${s.open === false ? `<span>${esc(s.name)}</span>` : skillBtn(s)}${state(s)}<span class="small muted er-share">${esc(cap(shareText(s.share, o.n, s.count)))}</span></li>`).join("")}</ul></section>`;
    return `<details class="er-all" id="er-all"${o.open ? " open" : ""}><summary><span class="er-all-t">${esc(words)}</span>${preview ? `<span class="small muted er-all-p">${esc(preview)}</span>` : ""}</summary><div class="er-groups">${gs.map(group).join("")}</div></details>`;
  }

  return { CAP, SMALL, KINDS, STATE_OF, shareText, whatIfRows, quoteTerms, quoteOk, on, meaningOn, listsShown, stateOf, isCraft, lists, mostAsked, shareWords, oftenLine, standing, rowFor, resumeLine, cutQuote, pickQuote, meaningOf, closestLine, mark, skillBtn, listCard, mostCard, quoteHtml, meaningHtml, resumeHtml, everything, esc };
});
