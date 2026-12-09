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
   picked project, its line first under Lead with and The ask naming it). It drafts no message and names no person but the roster's.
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
  // a row of Network.where that opens LinkedIn: only such a row is a "Find them on LinkedIn" button
  const isLinkedIn = o => !!o && /^https:\/\/www\.linkedin\.com\//.test(o.href);
  // the three main cards for the company on (target: { company } or null): the type's label, the why, the first search
  // network.js builds for it (the button; its label is what the button searches) and the rest of its "where" rows
  // (the recruiter's postings and Handshake: in the sidebar, one tap away). A first row that is not a LinkedIn search
  // (the recruiter's Handshake, for a role with no open posting and no company) is the button under its own label.
  function cards(K, target) {
    return MAIN.map(id => {
      const outs = Network.where(id, K, target), first = outs[0] || null;
      return { id, label: C.types[id].label, why: M.why[id], search: first, linkedin: isLinkedIn(first), rest: outs.slice(1) };
    });
  }
  // the faculty card's line: what the roster gives (types: the card shows under today's rule). The line that says what
  // they teach only when the roster loaded and a professor shown teaches one of the role's asks; else what is true
  function facultyState(K, rosterFailed) {
    if (rosterFailed) return { ok: false, line: M.noRoster };
    const profs = Network.who("faculty", K).profs || [];
    return profs.some(p => (p.asks || []).length || (p.covers || []).length) ? { ok: true, line: fill(M.facultyLine, { role: K.role.label }) } : { ok: false, line: fill(M.noProfs, { role: K.role.label }) };
  }
  // the smaller cards the address opens (types: Network.types(flag, roster) ids): the alum (its search at the company
  // when there is one, else the school's), faculty on campus (no search: the professors are on the roster)
  function closer(K, target, types, rosterFailed) {
    const ids = new Set(types || []), co = target && target.company ? target.company : null, R = K.role.label;
    const out = [];
    if (ids.has("alum")) {
      const outs = Network.where("alum", K, target), at = co ? outs[1] || outs[0] : outs[0];
      out.push({ id: "alum", label: C.types.alum.label, line: co ? fill(M.alumLine, { aRole: Network.an(R), company: co }) : fill(M.alumLineAny, { aRole: Network.an(R) }), button: M.findAlumni, search: at || null, linkedin: isLinkedIn(at), rest: outs.filter(x => x !== at) });
    }
    if (ids.has("faculty")) out.push({ id: "faculty", label: C.types.faculty.label, line: facultyState(K, rosterFailed).line, button: M.seeWho, search: null, rest: [] });
    return out;
  }

  // ---------- the lines ----------
  const question = (role, isGoal) => fill(isGoal ? M.aiming : M.looking, { role });
  const fromLine = (from, role) => from === "goal" ? M.fromGoal : fill(M.fromTop, { role });
  const heading = co => co ? fill(M.heading, { company: co }) : M.headingNone;
  // the one small line under the heading for a company with no open posting of the role (not on the employers' list):
  // o.known false (no posting of ours names it, app.js learnCompany) is "I hold no open postings for <company>"; else
  // our postings name it in another role (or a closed one) and the line names the role (as Network.companyNote does)
  const noPostings = (K, co, o) => co && !Network.listedOf(K, co) ? fill((o || {}).known === false ? M.noPostings : M.noPostingsRole, { company: co, role: K.role.label }) : null;
  // a picked project's title as these lines use it: trimmed, its own closing period gone (the template adds one)
  const plainTitle = title => String(title || "").trim().replace(/[.\s]+$/, "");
  // the title goes in quotation marks (owner, 2026-12-08); a title that ends in ? or ! takes no second mark after them
  const quoted = line => line.replace(/([?!])"\./, '$1"');
  // "The project you built: <title>." with a picked project, first under Lead with; "" without one
  const projectLine = title => { const t = plainTitle(title); return t ? quoted(fill(M.project, { title: t })) : ""; };
  // The ask with a picked project (owner, 2026-12-08): "I built <title>. Could I have <the card's time> to hear what you
  // think of it?", with or without a company. Null for faculty (its ask stays today's), for no project and for a type
  // with no such ask: say()'s ask stands. (K and target are kept in the call for the screen's one shape.)
  function projectAsk(type, K, target, title) {
    const t = plainTitle(title), A = AP.asksProject;
    return t && A[type] ? quoted(fill(A[type], { title: t })) : null;
  }
  // the Copy button's text: network.js say()'s pasteText; with a picked project, its line first after "Lead with: "
  // (the résumé line second) and The ask's line replaced by `ask` when there is one. No project: say()'s, byte for byte
  function paste(text, line, ask) {
    if (!line) return text;
    const head = `${AP.leadWith}: `, askHead = `${AP.ask}: `;
    return String(text).split("\n").map(l => l.startsWith(head) ? `${head}${line} ${l.slice(head.length)}` : ask && l.startsWith(askHead) ? `${askHead}${ask}` : l).join("\n");
  }
  // "More companies hiring Product Managers" only for a label that is plainly a person's title: its last word one of
  // PEOPLE, no " or ", " and " or "/" in it. Every other label ("Corporate Development", "Account Executive or SDR",
  // "Treasury") reads "hiring for <role>". tests/web/meet.test.mjs runs the rule over every role label of the three sets.
  const PEOPLE = new Set(["manager", "engineer", "analyst", "designer", "scientist", "associate", "consultant", "developer", "specialist", "lead", "director", "researcher", "recruiter", "executive", "officer", "strategist", "architect", "accountant", "controller", "banker", "planner", "partner", "coordinator", "administrator"]);
  const personTitle = role => { const r = String(role || "").trim(); if (!r || /\s(or|and)\s|\//i.test(r)) return false; const w = r.split(/\s+/).pop(); return /^[A-Z][a-z]+$/.test(w) && PEOPLE.has(w.toLowerCase()); };
  const moreLabel = role => { const r = String(role || "").trim(); return personTitle(r) ? fill(M.moreCos, { roles: r + "s" }) : fill(M.moreCosFor, { role: r }); };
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
  // the professors as today's faculty tab listed them (Network.who("faculty"), its order), each with today's count
  // line (n: "n of m gaps" with a résumé, "teaches n of the m skills…" without, else its class codes), its line and the
  // skills it covers or teaches (m), and the old Professor box's hint (Network.targetsOf) when it says something else
  function profRows(K) {
    const hints = Object.fromEntries(Network.targetsOf("faculty", K).map(t => [t.key, t.hint]));
    return (Network.who("faculty", K).profs || []).map(p => {
      const xs = p.read ? p.covers : p.asks;
      const n = xs.length ? fill(p.read ? C.gapsOf : C.teachesOf, { n: xs.length, m: p.read ? p.nGaps : p.nAsks }) : p.codes.slice(0, 2).join(", ");
      const m = p.line + (xs.length ? fill(p.read ? C.covers : C.teachesNames, { names: p.names.join(", ") }) : "");
      const hint = hints[p.slug] && hints[p.slug] !== n ? hints[p.slug] : "";
      return { slug: p.slug, name: p.name, n, m, hint };
    });
  }
  const PROFS_SHOWN = 8;   // today's faculty tab: eight, then "n more"

  // ---------- the markup (strings for app.js's page(); ids the screen wires) ----------
  const linkOut = (o, cls, text) => `<a class="${esc(cls)}" href="${esc(o.href)}" target="_blank" rel="noopener">${esc(text || o.label)}</a>`;
  // a card's main button: "Find them on LinkedIn" and the line saying what it searches for a LinkedIn search; any other
  // place under its own label (never "LinkedIn" on a link that is not)
  const findHtml = (o, linkedin, cls, text) => linkedin ? `${linkOut(o, cls, text)}<p class="small muted meet-searches">${esc(fill(M.searches, { what: o.label }))}</p>` : linkOut(o, cls, o.label);
  // the question and its chips. v: { role, isGoal, from, chips ([{ name, label?, on, kept }]: label is the words shown,
  // name the key), roleOpen }. Every chip is a toggle (aria-pressed); the kept one has its own × beside it. The box for
  // another company is #nw-target (Pick), the role box #nw-role when "Change the role" opened it
  function reachHtml(v) {
    const chips = v.chips.map(c => {
      const t = UI.chip(c.label || c.name, { pressed: c.on, attrs: { "data-co": c.name } });
      return c.kept ? `<span class="meet-kept">${t}${UI.close(fill(M.removeCo, { company: c.label || c.name }), { cls: "meet-x", attrs: { "data-co-remove": c.name } })}</span>` : t;
    }).join("");
    const box = v.chips.some(c => c.kept) ? "" : `<div class="meet-box" id="nw-target"></div>`;
    const role = v.roleOpen ? `<div class="dlabel nw-role meet-role"><span>${esc(C.role)}</span><div id="nw-role"></div></div>` : "";
    const body = `<div class="meet-cos" role="group" aria-label="${esc(M.cosAria)}">${chips}${box}</div>
      <p class="small muted meet-from">${esc(fromLine(v.from, v.role))} ${UI.linkBtn(M.changeRole, { id: "meet-change-role", attrs: { "aria-expanded": v.roleOpen ? "true" : "false" } })}</p>${role}`;
    return `<div class="meet-reach" id="meet-reach">${UI.bubble(body, { title: question(v.role, v.isGoal), cls: "meet-q" })}</div>`;
  }
  const sayAttrs = id => ({ "data-say": id, "aria-controls": "nw-say", "aria-expanded": "false" });
  // the three cards and the two smaller ones. v: { co (the words shown), note, cards, closer }
  function cardsHtml(v) {
    const card = c => `<article class="surface meet-card" data-card="${esc(c.id)}"><h3>${esc(c.label)}</h3><p class="muted">${esc(c.why)}</p>
      <div class="meet-acts">${c.search ? findHtml(c.search, c.linkedin, "btn primary meet-find", M.find) : `<p class="small muted">${esc(C.noWhere)}</p>`}
      ${UI.linkBtn(M.say, { cls: "meet-say", attrs: sayAttrs(c.id) })}</div></article>`;
    const small = c => `<article class="surface meet-card meet-small" data-card="${esc(c.id)}"><div><h3>${esc(c.label)}</h3><p class="muted">${esc(c.line)}</p></div>
      <div class="meet-acts">${c.search ? linkOut(c.search, "btn meet-find", c.linkedin ? c.button : c.search.label) : UI.btn(c.button, { attrs: sayAttrs(c.id) })}${c.search ? UI.linkBtn(M.say, { cls: "meet-say", attrs: sayAttrs(c.id) }) : ""}</div></article>`;
    const head = `<div class="meet-head"><h1 class="meet-h" id="meet-h">${esc(heading(v.co))}</h1>${v.note ? `<p class="small muted meet-note" id="nw-note" role="status">${esc(v.note)}</p>` : ""}</div>`;
    const closerHtml = v.closer.length ? `<section class="meet-closer" aria-labelledby="meet-closer-h"><h2 id="meet-closer-h">${esc(M.closer)}</h2><div class="meet-grid meet-grid-small">${v.closer.map(small).join("")}</div></section>` : "";
    return `${head}<div class="meet-grid" id="meet-cards">${v.cards.map(card).join("")}</div>${closerHtml}`;
  }
  // the full list of companies hiring the role, folded: each a button that puts the company on, with its count of open
  // postings of the role; then Browse jobs with the role set and the event prep screen for the role's field.
  // v: { role, employers, jobsHref, event: { href, label } | null, open }
  function moreHtml(v) {
    const rows = v.employers.map(e => `<button type="button" class="r" data-co-pick="${esc(e.company)}"><span class="t">${esc(e.company)}</span><span class="n">${esc(fill(e.nOpen === 1 ? M.nOpenOne : M.nOpen, { n: fmt(e.nOpen) }))}</span><span class="m">${esc(e.roles.slice(0, 4).join(", "))}</span></button>`).join("");
    return `<details class="meet-more" id="meet-more"${v.open ? " open" : ""}><summary>${esc(moreLabel(v.role))}</summary><p class="small muted">${esc(fill(M.moreLine, { role: v.role }))}</p>
      ${rows ? `<div class="list dense meet-emps">${rows}</div>` : ""}<p class="nw-more"><a href="${esc(v.jobsHref)}">${esc(C.moreJobs)}</a></p>${v.event ? `<p class="nw-more nw-event"><a href="${esc(v.event.href)}">${esc(v.event.label)}</a></p>` : ""}</details>`;
  }
  // the sidebar's body for one type. v: { type, card (the card's search and rest, null for faculty), S (say()),
  // titles, source, project (the line or ""), ask (projectAsk, or null: say()'s), addResume (HTML or ""), profs (faculty: profRows), prof (the slug on),
  // faculty ({ ok, line }: facultyState) }
  function sideHtml(v) {
    const find = v.card && v.card.search ? findHtml(v.card.search, v.card.linkedin, "btn primary meet-find", v.type === "alum" ? M.findAlumni : M.find) : "";
    const rest = v.card && v.card.rest.length ? `<h3>${esc(M.morePlaces)}</h3><ul class="nw-outs meet-outs">${v.card.rest.map(o => `<li>${linkOut(o, "")} ↗</li>`).join("")}</ul>` : "";
    let profs = "", profOn = null;
    if (v.type === "faculty") {
      const list = v.profs || [];
      profOn = list.find(p => p.slug === v.prof) || null;
      const row = p => `<div class="r meet-prof${p.slug === v.prof ? " on" : ""}"><button type="button" class="linkish meet-prof-b t" data-prof="${esc(p.slug)}" aria-pressed="${p.slug === v.prof}">${esc(p.name)}</button><span class="n">${esc(p.n)}</span><span class="m">${esc(p.m)}${p.hint ? ` · ${esc(p.hint)}` : ""}</span></div>`;
      const first = list.slice(0, PROFS_SHOWN), rest = list.slice(PROFS_SHOWN);
      profs = list.length
        ? `<h3>${esc(C.professor)}</h3>${v.faculty && !v.faculty.ok ? `<p class="small muted">${esc(v.faculty.line)}</p>` : ""}<div class="list dense meet-profs" role="group" aria-label="${esc(C.professor)}">${first.map(row).join("")}</div>${rest.length ? `<details class="meet-fold meet-profs-more"><summary>${esc(fill(M.moreProfs, { n: fmt(rest.length) }))}</summary><div class="list dense meet-profs">${rest.map(row).join("")}</div></details>` : ""}${profOn ? `<p class="nw-prof"><a href="#/professor/${encodeURIComponent(profOn.slug)}">${esc(profOn.name)} →</a></p>` : ""}`
        : `<p class="small muted">${esc(v.faculty ? v.faculty.line : M.noRoster)}</p>`;
    }
    // with a picked project its line comes first under Lead with and v.ask (projectAsk) is The ask; without, as before
    const talk = v.type === "faculty" && !profOn ? "" : `<h3>${esc(AP.leadWith)}</h3>${v.project ? `<p class="meet-project">${esc(v.project)}</p>` : ""}<p>${esc(v.S.leadWith)}${v.addResume || ""}</p>
      <h3>${esc(AP.ask)}</h3><p>${esc(v.project && v.ask ? v.ask : v.S.ask)}</p>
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

  return { MAIN, CLOSER, PROFS_SHOWN, goalOf, choices, cards, closer, facultyState, profRows, isLinkedIn, personTitle, question, fromLine, heading, noPostings, projectLine, projectAsk, paste, moreLabel, source, titles, reachHtml, cardsHtml, moreHtml, sideHtml, sideEyebrow };
});
