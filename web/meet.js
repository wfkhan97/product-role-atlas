/* Meet: Who to meet, redesigned (2026-12-08, the owner's Part 2B; CONFIG.MEET_REDESIGN_ENABLED). The screen starts from
   the goal: "You are aiming for <role>. Who do you want to reach?", the goal's companies as chips and a box for another
   company; three cards (a hiring manager, someone in the role now, a recruiter), each with one line on why, one main
   button that opens the LinkedIn search web/network.js builds for it, the line saying what it searches, and "What to
   say", which opens the shared right sidebar (web/ui.js UI.sidebar, web/sidebar.js) with the search again, Lead with,
   The ask, the three questions and "Copy the talking points", "Titles to look for" and "Where this comes from" folded.
   Under them, for an address with a campus flag, two smaller cards: an alum in the role and, when the flag's roster is
   loaded, faculty on campus (Network.types: today's rule). The full list of companies hiring the role is folded last.
   Every search, label and talking point is what web/network.js builds (ctx, who, where, say): this file arranges them
   and adds four lines of its own (the why of each card, the line under the chips, the no-postings line and, with a
   picked project, "Or lead with the project you built"). It drafts no message and names no person but the roster's.
   The pure part (every function but Meet.onHashClose) loads in node for tests/web/meet.test.mjs; app.js networkScreen
   draws with it and wires the controls. Copy: web/copy.js Copy.network.meet. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./copy.js"), require("./network.js"), require("./ui.js"));
  else root.Meet = factory(root.Copy, root.Network, root.UI);
})(typeof self !== "undefined" ? self : this, function (Copy, Network, UI) {
  "use strict";
  const C = Copy.network, M = C.meet, AP = C.approach, fill = Copy.fill, esc = UI.esc;
  const fmt = n => Number(n || 0).toLocaleString("en-US");
  const low = s => String(s || "").trim().toLowerCase();
  const MAIN = ["hm", "inrole", "recruiter"];   // the three cards, in the mock's order
  const CLOSER = ["alum", "faculty"];           // the two smaller cards, under today's rule (Network.types)

  // ---------- the goal ----------
  // The goal this browser holds (app.js openTree()): its first role and its companies, as home's goal chips read them
  // (app.js frontGoal): the target's companies, else the tree's own list (o.polish, UAT_POLISH_ENABLED), else the one
  // company. Each company once (case aside), in the goal's order. Null with no goal.
  function goalOf(held, o) {
    if (!held || !held.map || !held.map.role) return null;
    const role = (Array.isArray(held.roles) && typeof held.roles[0] === "string" && held.roles[0]) || held.map.role.id || null;
    const t = held.target && Array.isArray(held.target.companies) && held.target.companies.length ? held.target.companies.map(c => c && c.company)
      : (o || {}).polish && Array.isArray(held.companies) && held.companies.length ? held.companies.slice() : [held.company];
    const seen = new Set(), companies = [];
    for (const c of t) { const n = String(c || "").trim(); if (n && !seen.has(low(n))) { seen.add(low(n)); companies.push(n); } }
    return { role, companies };
  }

  // ---------- the choices: the chips and the company on ----------
  // goal: the goal's companies ([] with none); employers: Network.ctx's (most open postings first); key: the company
  // asked for (the address, Ask, the box) or null. The chips are the goal's companies, else the three employers with the
  // most open postings of the role (from: "goal" | "top"). A company asked for and not among them is one more chip,
  // last, that can be removed (`kept`); it is never swapped for a suggestion. The company on: the one asked for, else
  // the first chip, else null. Gives { chips: [{ name, on, kept }], on, from }.
  function choices({ goal = [], employers = [], key = null } = {}) {
    const base = (goal || []).length ? goal.slice() : (employers || []).slice(0, 3).map(e => e.company);
    const from = (goal || []).length ? "goal" : "top";
    const k = typeof key === "string" && key.trim() ? key.trim() : null;
    const hit = k ? base.find(n => low(n) === low(k)) : null;
    const chips = base.map(name => ({ name, on: false, kept: false }));
    if (k && !hit) chips.push({ name: k, on: false, kept: true });
    // the company on keeps the spelling asked for (the screen gives the postings' own spelling first), a chip matches it case aside
    const on = k || (chips[0] || {}).name || null;
    for (const c of chips) c.on = low(c.name) === low(on);
    return { chips, on, from };
  }

  // ---------- the cards ----------
  // the three main cards for the company on (target: { company } or null): the type's label, the why, the first search
  // network.js builds for it (the button; its label is what the button searches) and the rest of its "where" rows
  // (the recruiter's postings and Handshake: in the sidebar, one tap away)
  function cards(K, target) {
    return MAIN.map(id => {
      const outs = Network.where(id, K, target);
      return { id, label: C.types[id].label, why: M.why[id], search: outs[0] || null, rest: outs.slice(1) };
    });
  }
  // the smaller cards the address opens (types: Network.types(flag, roster) ids): the alum (its search at the company
  // when there is one, else the school's), faculty on campus (no search: the professors are on the roster)
  function closer(K, target, types) {
    const ids = new Set(types || []), co = target && target.company ? target.company : null, R = K.role.label;
    const out = [];
    if (ids.has("alum")) {
      const outs = Network.where("alum", K, target), at = co ? outs[1] || outs[0] : outs[0];
      out.push({ id: "alum", label: C.types.alum.label, line: co ? fill(M.alumLine, { aRole: Network.an(R), company: co }) : fill(M.alumLineAny, { aRole: Network.an(R) }), button: M.findAlumni, search: at || null, rest: outs.filter(x => x !== at) });
    }
    if (ids.has("faculty")) out.push({ id: "faculty", label: C.types.faculty.label, line: fill(M.facultyLine, { role: R }), button: M.seeWho, search: null, rest: [] });
    return out;
  }

  // ---------- the lines ----------
  const question = (role, isGoal) => fill(isGoal ? M.aiming : M.looking, { role });
  const fromLine = (from, role) => from === "goal" ? M.fromGoal : fill(M.fromTop, { role });
  const heading = co => co ? fill(M.heading, { company: co }) : M.headingNone;
  // the one small line under the heading for a company with no open posting of the role (not on the employers' list)
  const noPostings = (K, co) => co && !Network.listedOf(K, co) ? fill(M.noPostings, { company: co, role: K.role.label }) : null;
  // "Or lead with the project you built: <title>." with a picked project; "" without one
  const projectLine = title => { const t = String(title || "").trim(); return t ? fill(M.project, { title: t.replace(/[.\s]+$/, "") }) : ""; };
  // the Copy button's text: network.js say()'s pasteText, the project line after "Lead with: …" when there is one
  function paste(text, line) {
    if (!line) return text;
    const head = `${AP.leadWith}: `;
    return String(text).split("\n").map(l => l.startsWith(head) ? `${l} ${line}` : l).join("\n");
  }
  // "More companies hiring Product Managers": a role named for a person takes an s; a function ("Treasury",
  // "Corporate Development") reads "hiring for Treasury"
  const PERSON = /(er|or|ist|ant|ent|ian|ive|ect|ate|ner|ive|lead|partner|associate|banker|recruiter|sdr|bdr)$/i;
  const moreLabel = role => { const r = String(role || "").trim(); return PERSON.test(r) && !/s$/i.test(r) ? fill(M.moreCos, { roles: r + "s" }) : fill(M.moreCosFor, { role: r }); };
  // "Where this comes from": the company's open postings of the role and the résumé when one was read; a company
  // with none, the role's postings in general; faculty, the campus roster
  function source(type, K, co) {
    const withResume = K.read ? M.andResume : "", R = K.role.label;
    if (type === "faculty") return fill(M.fromRoster, { withResume });
    const P = co ? Network.companyOf(K, co) : null;
    return P && P.n ? fill(P.n === 1 ? M.fromCoOne : M.fromCo, { company: co, n: fmt(P.n), role: R, withResume }) : fill(M.fromRole, { role: R, withResume });
  }
  // "Titles to look for": Network.who's level rows (each level's word and its titles), and its lead line (the hiring
  // manager's "look one level up" when no senior posting is open)
  function titles(type, K) {
    const W = Network.who(type, K);
    return { lead: W.lead || "", rows: (W.levels || []).map(l => ({ label: l.label, titles: l.titles.map(t => `${t.title} (${t.company})`) })) };
  }

  // ---------- the markup (strings for app.js's page(); ids the screen wires) ----------
  const linkOut = (o, cls, text) => `<a class="${esc(cls)}" href="${esc(o.href)}" target="_blank" rel="noopener">${esc(text || o.label)}</a>`;
  // the question and its chips. v: { role, isGoal, from, chips, roleOpen, kept (the kept chip's name) }; the box for
  // another company is #nw-target (Pick), the role box #nw-role when "Change the role" opened it
  function reachHtml(v) {
    const chips = v.chips.map(c => c.kept
      ? UI.chip(c.name, { on: c.on, remove: fill(M.removeCo, { company: c.name }), attrs: { "data-co-remove": c.name } })
      : UI.chip(c.name, { pressed: c.on, attrs: { "data-co": c.name } })).join("");
    const box = v.chips.some(c => c.kept) ? "" : `<div class="meet-box" id="nw-target"></div>`;
    const role = v.roleOpen ? `<div class="dlabel nw-role meet-role"><span>${esc(C.role)}</span><div id="nw-role"></div></div>` : "";
    const body = `<div class="meet-cos" role="group" aria-label="${esc(M.cosAria)}">${chips}${box}</div>
      <p class="small muted meet-from">${esc(fromLine(v.from, v.role))} ${UI.linkBtn(M.changeRole, { id: "meet-change-role", attrs: { "aria-expanded": v.roleOpen ? "true" : "false" } })}</p>${role}`;
    return `<div class="meet-reach" id="meet-reach">${UI.bubble(body, { title: question(v.role, v.isGoal), cls: "meet-q" })}</div>`;
  }
  // the three cards and the two smaller ones. v: { co, note, cards, closer }
  function cardsHtml(v) {
    const card = c => `<article class="surface meet-card" data-card="${esc(c.id)}"><h3>${esc(c.label)}</h3><p class="muted">${esc(c.why)}</p>
      <div class="meet-acts">${c.search ? `${linkOut(c.search, "btn primary meet-find", M.find)}<p class="small muted meet-searches">${esc(fill(M.searches, { what: c.search.label }))}</p>` : `<p class="small muted">${esc(C.noWhere)}</p>`}
      ${UI.linkBtn(M.say, { cls: "meet-say", attrs: { "data-say": c.id, "aria-controls": "nw-say", "aria-expanded": "false" } })}</div></article>`;
    const small = c => `<article class="surface meet-card meet-small" data-card="${esc(c.id)}"><div><h3>${esc(c.label)}</h3><p class="muted">${esc(c.line)}</p></div>
      <div class="meet-acts">${c.search ? linkOut(c.search, "btn meet-find", c.button) : UI.btn(c.button, { attrs: { "data-say": c.id, "aria-controls": "nw-say", "aria-expanded": "false" } })}${c.search ? UI.linkBtn(M.say, { cls: "meet-say", attrs: { "data-say": c.id, "aria-controls": "nw-say", "aria-expanded": "false" } }) : ""}</div></article>`;
    const head = `<div class="meet-head"><h1 class="meet-h" id="meet-h">${esc(heading(v.co))}</h1>${v.note ? `<p class="small muted meet-note" id="nw-note" role="status">${esc(v.note)}</p>` : ""}</div>`;
    const closerHtml = v.closer.length ? `<section class="meet-closer" aria-labelledby="meet-closer-h"><h2 id="meet-closer-h">${esc(M.closer)}</h2><div class="meet-grid meet-grid-small">${v.closer.map(small).join("")}</div></section>` : "";
    return `${head}<div class="meet-grid" id="meet-cards">${v.cards.map(card).join("")}</div>${closerHtml}`;
  }
  // the full list of companies hiring the role, folded: each a button that puts the company on; then Browse jobs with
  // the role set and the event prep screen for the role's field. v: { role, employers, jobsHref, event: { href, label } | null, open }
  function moreHtml(v) {
    const rows = v.employers.map(e => `<button type="button" class="r" data-co-pick="${esc(e.company)}"><span class="t">${esc(e.company)}</span><span class="n">${esc(fill(M.nOpen, { n: fmt(e.nOpen) }))}</span><span class="m">${esc(e.roles.slice(0, 4).join(", "))}</span></button>`).join("");
    return `<details class="meet-more" id="meet-more"${v.open ? " open" : ""}><summary>${esc(moreLabel(v.role))}</summary><p class="small muted">${esc(M.moreLine)}</p>
      ${rows ? `<div class="list dense meet-emps">${rows}</div>` : ""}<p class="nw-more"><a href="${esc(v.jobsHref)}">${esc(C.moreJobs)}</a></p>${v.event ? `<p class="nw-more nw-event"><a href="${esc(v.event.href)}">${esc(v.event.label)}</a></p>` : ""}</details>`;
  }
  // the sidebar's body and foot for one type. v: { type, card (the card's search and rest, null for faculty), S (say()),
  // titles, source, project (the line or ""), addResume (HTML or ""), profs (faculty: [{ slug, name, line, on }]),
  // prof (the professor on, or null), rosterFailed }
  function sideHtml(v) {
    const find = v.card && v.card.search ? `${linkOut(v.card.search, "btn primary meet-find", v.type === "alum" ? M.findAlumni : M.find)}<p class="small muted meet-searches">${esc(fill(M.searches, { what: v.card.search.label }))}</p>` : "";
    const rest = v.card && v.card.rest.length ? `<h3>${esc(M.morePlaces)}</h3><ul class="nw-outs meet-outs">${v.card.rest.map(o => `<li>${linkOut(o, "")} ↗</li>`).join("")}</ul>` : "";
    let profs = "";
    if (v.type === "faculty") {
      profs = v.rosterFailed ? `<p class="small muted">${esc(C.rosterFailed)}</p>` : v.profs.length
        ? `<h3>${esc(C.professor)}</h3><div class="meet-profs" role="group" aria-label="${esc(C.professor)}">${v.profs.map(p => UI.chip(p.name, { pressed: p.on, attrs: { "data-prof": p.slug } })).join("")}</div>${v.prof ? `<p class="small muted">${esc(v.prof.line)}</p><p class="nw-prof"><a href="#/professor/${encodeURIComponent(v.prof.slug)}">${esc(v.prof.name)} →</a></p>` : ""}`
        : `<p class="small muted">${esc(M.noProfs)}</p>`;
    }
    const talk = v.type === "faculty" && !v.prof ? "" : `<h3>${esc(AP.leadWith)}</h3><p>${esc(v.S.leadWith)}${v.addResume || ""}</p>${v.project ? `<p class="muted meet-project">${esc(v.project)}</p>` : ""}
      <h3>${esc(AP.ask)}</h3><p>${esc(v.S.ask)}</p>
      <h3>${esc(AP.questions)}</h3><ol class="qs meet-qs">${v.S.questions.map(q => `<li>${esc(q)}</li>`).join("")}</ol>
      <p class="acts-row">${UI.btn(M.copy, { id: "nw-copy" })}<span class="small muted" id="nw-copied" aria-live="polite"></span></p>`;
    const titlesHtml = v.titles && (v.titles.lead || v.titles.rows.length) ? `<details class="meet-fold"><summary>${esc(M.titles)}</summary>${v.titles.lead ? `<p class="small">${esc(v.titles.lead)}</p>` : ""}${v.titles.rows.length ? `<ul class="plain meet-titles">${v.titles.rows.map(r => `<li><b>${esc(r.label)}</b> · ${esc(r.titles.join(" · "))}</li>`).join("")}</ul>` : ""}</details>` : "";
    const from = `<details class="meet-fold"><summary>${esc(M.where)}</summary><p class="small muted">${esc(v.source)}</p><p class="small muted">${esc(AP.note)}</p></details>`;
    return `${find}${profs}${talk}${titlesHtml}${from}${rest}`;
  }
  const sideEyebrow = (type, who) => esc([C.types[type].label, who].filter(Boolean).join(" · "));

  // a move to another address closes the panel without taking the focus back (the page it opened from is gone);
  // the screen's own hash writes use replaceState, which fires no hashchange
  function onHashClose(win) {
    if (!win || !win.addEventListener) return;
    win.addEventListener("hashchange", () => { const S = win.Sidebar, c = S && S.current(); if (c && c.id === "nw-say") S.close({ back: false }); });
  }
  if (typeof window !== "undefined" && typeof document !== "undefined") onHashClose(window);

  return { MAIN, CLOSER, goalOf, choices, cards, closer, question, fromLine, heading, noPostings, projectLine, paste, moreLabel, source, titles, reachHtml, cardsHtml, moreHtml, sideHtml, sideEyebrow };
});
