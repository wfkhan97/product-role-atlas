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
  const STATE_OF = { evidenced: "show", transferable: "close", through: "close", inferred: "close", thin: "close", presumed: "close", gap: "build" };
  const KINDS = ["show", "close", "build"];
  const stateOf = status => STATE_OF[status] || null;
  // the AI slot (the matcher's "__ai", AI literacy) with no skill of its own is craft: a technical ask
  const isCraft = (byId, id, generic) => id === "__ai" || Network.askable({ skillById: byId || {} }, id, generic instanceof Set ? generic : new Set(generic || []));

  // rows: computeFit's r.rows. The differentiators (tier diff) and the industry slot (__domain) are not what most postings
  // ask for, so they stay out, as the fit's own lists leave them out; one row per skill, by share.
  function lists(rows, o = {}) {
    const n = o.cap || CAP, byId = o.skillById || {}, generic = o.generic instanceof Set ? o.generic : new Set(o.generic || []);
    const out = { show: [], close: [], build: [], more: [] }, seen = new Set();
    const keep = (rows || []).filter(x => x && x.tier !== "diff" && x.slot !== "__domain" && STATE_OF[x.status]).slice().sort((a, b) => (b.w || 0) - (a.w || 0));
    for (const x of keep) {
      if (seen.has(x.id)) continue; seen.add(x.id);
      const kind = STATE_OF[x.status], craft = isCraft(byId, x.id, generic);
      const item = { id: x.id, slot: x.slot, name: (byId[x.id] && byId[x.id].name) || x.name || x.slotName || x.id, kind, status: x.status, share: x.w || 0, craft };
      if (craft && out[kind].length < n) out[kind].push(item); else out.more.push(item);
    }
    return out;
  }
  // skills: the role's skills (R.skills), shareOf(id): the share in the view (Atlas.shares(slice).share)
  function mostAsked(skills, shareOf, o = {}) {
    const n = o.cap || CAP, byId = o.skillById || {}, generic = o.generic instanceof Set ? o.generic : new Set(o.generic || []);
    return (skills || []).filter(s => s && s.cluster !== "credentials" && s.kind !== "credential" && s.cluster !== "domain" && isCraft(byId, s.id, generic))
      .map(s => ({ id: s.id, name: s.name, share: shareOf(s.id) || 0, kind: "ask", craft: true })).filter(x => x.share > 0)
      .sort((a, b) => b.share - a.share || String(a.name).localeCompare(String(b.name))).slice(0, n);
  }

  // ---------- words ----------
  function shareWords(v) {
    const S = EP().share, n = Math.round((Number(v) || 0) * 10);
    return n >= 10 ? S.nearlyAll : n < 1 ? S.few : fill(S.about, { n });
  }
  const oftenLine = (v, role, level) => fill(ES().oftenLine, { share: cap(shareWords(v)), role, level: level ? fill(ES().atLevel, { level }) : "" });
  // fit: computeFit's answer ({ band, bandNext, r.whatIfSkills, core, coreHave }) or null while it is read. The band's
  // own words, in the sentence; with no band for the role's group, "N of M", never a score.
  function standing(fit, role) {
    const P = EP(), title = fill(P.standTitle, { role });
    if (!fit) return { title, body: P.standReading, ready: false };
    const W = P.bandWords;
    if (fit.band && W[fit.band]) {
      let body = fill(P.standBand, { band: W[fit.band] });
      const names = ((fit.r && fit.r.whatIfSkills) || []).map(x => Network.inText(x));
      if (fit.bandNext && fit.bandNext !== fit.band && W[fit.bandNext] && names.length) body += " " + fill(P.standNext, { names: Network.join(names), next: W[fit.bandNext] });
      return { title, body, ready: true };
    }
    const m = (fit.core || []).length;
    return { title, body: m ? fill(P.standCount, { n: (fit.coreHave || []).length, m, role }) : "", ready: true };
  }
  // r: the matcher's result (fit.r). A skill the matcher scores has its row; one it does not (asked by fewer postings)
  // is read from the résumé's evidence the same result holds (strength 2 a line of work, 1 a mention), else a gap
  function rowFor(r, id) {
    if (!r) return null;
    const row = (r.rows || []).find(x => x.id === id) || (r.rows || []).find(x => x.slot === id);
    if (row) return row;
    const e = (r.evidence || {})[id], strength = e ? e.strength || 0 : 0;
    const lines = e && Array.isArray(e.lines) ? e.lines.slice().sort((a, b) => (b.strength || 0) - (a.strength || 0)) : [];
    return { id, slot: id, status: strength >= 2 ? (e.transfer ? "transferable" : "evidenced") : strength === 1 ? "thin" : "gap", lines, w: null };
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
  // ev: R.evidence(id) ({ group: [{ text, company, title, url }] }), jobs: R.jobs (the role's postings the browser holds).
  // Only a line from one of this role's own postings, matched by its address; the level's group first.
  function pickQuote(ev, jobs, prefer) {
    if (!ev || typeof ev !== "object") return null;
    const own = new Set((jobs || []).map(j => j && j.url).filter(Boolean));
    const groups = Object.keys(ev).filter(g => Array.isArray(ev[g]));
    const order = prefer && groups.includes(prefer) ? [prefer, ...groups.filter(g => g !== prefer)] : groups;
    for (const g of order) for (const q of ev[g]) if (q && q.text && q.company && q.url && own.has(q.url)) return { text: cutQuote(q.text), company: String(q.company) };
    return null;
  }
  // file: web/data/skill_sentences.json ({ skills: { id: { sentence, sets } } }), on main once the other thread lands
  function meaningOf(file, id) {
    const s = file && file.skills && Object.prototype.hasOwnProperty.call(file.skills, id) ? file.skills[id] : null;
    return s && typeof s.sentence === "string" && s.sentence.trim() ? s.sentence.trim() : null;
  }
  // a role close to the résumé: the craft skills its postings ask for most (defining first) that the rough read shows
  function closestLine(role, shown, byId, generic) {
    if (!role || !shown) return "";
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
  const mostCard = items => `<section class="surface er-list er-most" aria-labelledby="er-h-most"><h2 class="er-list-h" id="er-h-most"><span>${esc(EP().most)}</span></h2><ul class="er-items">${items.map(x => `<li>${skillBtn(x)}<span class="small muted er-share">${esc(cap(shareWords(x.share)))}</span></li>`).join("")}</ul></section>`;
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
  // groups: [{ label, skills: [{ id, name, share }] }]
  function everything(groups, o = {}) {
    const P = EP(), gs = (groups || []).filter(g => g.skills && g.skills.length), n = gs.reduce((a, g) => a + g.skills.length, 0);
    const words = fill(P.everything, { skills: n === 1 ? P.skillOne : fill(P.skillsN, { n: fmt(n) }), groups: gs.length === 1 ? P.groupOne : fill(P.groupsN, { n: fmt(gs.length) }) });
    const group = g => `<section class="er-group"><h3>${esc(g.label)}</h3><ul class="er-items">${g.skills.map(s => `<li>${s.open === false ? `<span>${esc(s.name)}</span>` : skillBtn(s)}<span class="small muted er-share">${esc(cap(shareWords(s.share)))}</span></li>`).join("")}</ul></section>`;
    return `<details class="er-all" id="er-all"${o.open ? " open" : ""}><summary>${esc(words)}</summary><div class="er-groups">${gs.map(group).join("")}</div></details>`;
  }

  return { CAP, KINDS, STATE_OF, on, meaningOn, listsShown, stateOf, isCraft, lists, mostAsked, shareWords, oftenLine, standing, rowFor, resumeLine, cutQuote, pickQuote, meaningOf, closestLine, mark, skillBtn, listCard, mostCard, quoteHtml, meaningHtml, resumeHtml, everything, esc };
});
