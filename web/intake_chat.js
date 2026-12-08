/* IntakeChat (2026-12-06, milestone 3; CONFIG.CHAT_INTAKE_ENABLED with the front door): the intake as one scripted
   chat thread with GradBuddy, drawn from web/intake_thread.js (IntakeThread: the pure engine, its view and its rules)
   with the chat family of web/ui.js. A classic script (window.IntakeChat) loaded after intake_thread.js and before
   app.js; the pure parts load in node for tests/web/intake_chat.test.mjs.

   What app.js gives (create(deps)): the role list and the session's email (load), the role search (search, titles),
   the resume recommender (recommend: Launcher.recommend over the rough read), the file and screenshot readers, the
   resume takers (takeResume, takeTyped: the site's own resume on file), the link reader, the prompt's copy, the
   companies with open postings in the role (companyCounts), the build (build: the tree grounded here, as the old
   question 3's Find), the write (write: writeOpen, unchanged), the failure's key (why), the role's facts (facts), the
   held tree (held), the wait card's links, the chrome (hold: the side menu folded and Ask's button hidden until the
   projects are ready) and the flags. Nothing here calls a network address itself.

   What it keeps: the thread (IntakeThread.serialize) in localStorage under IntakeThread.KEY ("open.thread"), this
   browser only (never the account), with three keys of its own beside it: `at` (when the write began, so a reload
   mid-write knows whether its write finished, and the ready line says how long it took), `co` (the companies with open
   postings in the picked role, { name: n }, for "I will research this one") and `jobs` (posting ids a link carried in).
   Every keystroke in the box is kept (IntakeThread.draft), so a reload loses nothing typed.

   Drawing: one log (role="log") of messages, each keyed by its kind, its step and its place in the step; a message
   that changes is patched in place (morph), so the focus stays and a screen reader hears only what is new. The box
   at the bottom is the typed answer to the current question. Every control of an earlier question is disabled (the
   Tab order follows the thread); "Change" under an answer re-asks that step alone.

     IntakeChat.create(deps)            the controller: mount(el, { at }), state(), forget(), ready()
     IntakeChat.STEP_OF                 today's step names (#/map/find/<step>) to the thread's
     IntakeChat.keys(items)             each view item's stable key
     IntakeChat.reopen(state, step)     a thread whose projects are ready, open again to change one step
     IntakeChat.setup(state)            the saved chat as [{ from: "bot" | "me", text }] (Ask's panel)
     IntakeChat.research(cos, counts)   the companies with no open posting in the role
     IntakeChat.itemHtml(item, ctx)     one message's HTML (pure) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./intake_thread.js"), require("./ui.js"), require("./copy.js"));
  else root.IntakeChat = factory(root.IntakeThread, root.UI, root.Copy);
})(typeof self !== "undefined" ? self : this, function (T, UI, Copy) {
  "use strict";
  const esc = UI.esc, fill = Copy.fill;
  const C = () => Copy.map.front.intake;
  const STEP_OF = { roles: "role", role: "role", company: "companies", companies: "companies", resume: "resume", extras: "extras", tech: "code", code: "code", tools: "tools", share: "share", email: "email" };
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim();
  const andList = xs => xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];

  // ---------- pure parts ----------
  function keys(items) {
    const seen = {};
    return (items || []).map(it => { const k = `${it.kind}:${it.step || "-"}`; seen[k] = (seen[k] || 0) + 1; return `${k}:${seen[k]}`; });
  }
  // the companies of the step with no open posting in the role ({ name: n } from the jobs file), none while unknown
  const research = (cos, counts) => !counts ? [] : (cos || []).filter(c => !Object.keys(counts).some(k => norm(k) === norm(c) && counts[k] > 0));
  // the companies step's type-ahead (CONFIG.COMPANY_TYPEAHEAD_ENABLED, 2026-12-07): the companies of the jobs file with
  // postings in the role (the step's own counts, { name: n in reach }), matched case and punctuation aside: a word of
  // the name that starts with the typed words first, then the typed letters anywhere in it; more postings in reach
  // first, then the name. The ones already added are left out; `max` at most (8)
  const flat = x => String(x == null ? "" : x).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  function companyMatches(counts, q, picked, max = 8) {
    const t = flat(q); if (!t || !counts) return [];
    const tight = t.replace(/ /g, ""), have = (picked || []).map(norm);
    const out = [];
    for (const [name, n] of Object.entries(counts)) {
      if (!name || have.includes(norm(name))) continue;
      const f = flat(name), tier = (" " + f).includes(" " + t) ? 0 : f.replace(/ /g, "").includes(tight) ? 1 : -1;
      if (tier >= 0) out.push({ name, n: Number(n) || 0, tier });
    }
    return out.sort((a, b) => a.tier - b.tier || b.n - a.n || a.name.localeCompare(b.name)).slice(0, max).map(x => x.name);
  }
  // the companies of the thread the tree's target sends with n 0 (the ones with no posting in reach)
  const sentNone = (cos, tg) => (cos || []).filter(c => ((tg && (tg.companies || [tg])) || []).some(x => x && norm(x.company) === norm(c) && x.n === 0));
  // the jobs file's own spelling of a typed company, when one matches it word for word
  const spelled = (name, counts) => { const k = counts && Object.keys(counts).find(x => norm(x) === norm(name)); return k || name; };
  // what one typed entry of the companies step adds (CONFIG.COMPANY_SPLIT_ENABLED, 2026-12-08): the jobs file's company it
  // names whole ("&" read as "and"), else each name IntakeThread.splitCompanies finds in it, each spelled as the file does;
  // off, the entry as one name, as before
  const amp = s => norm(String(s || "").replace(/&/g, " and "));
  function typedCompanies(text, counts, on) {
    const v = String(text == null ? "" : text).trim();
    if (!on) return [spelled(v, counts)];
    const whole = counts && Object.keys(counts).find(x => amp(x) === amp(v));
    if (whole) return [whole];
    const xs = T.splitCompanies(v).map(n => spelled(n, counts));
    return xs.length ? xs : [v];
  }
  // the company row of the writing steps (null: the row's own words, every company named). With the lookup on, the
  // companies with postings ("Looked at …") then the ones looked up ("Looked up … on the web"). `polish`
  // (CONFIG.UAT_POLISH_ENABLED, 2026-12-07): with the lookup off, a company sent with none (`res`) is not said to have
  // been looked at; with none left the row goes (""). Off, as before.
  function companyText(cos, res, o) {
    const L = C(), f = o || {}, xs = cos || [], no = res || [], known = xs.filter(c => !no.includes(c));
    if (!no.length) return null;
    if (f.lookup) return [known.length ? fill(L.writing.company, { companies: andList(known) }) : "", fill(L.writing.research, { companies: andList(no) })].filter(Boolean).join(". ");
    if (f.polish) return known.length ? fill(L.writing.company, { companies: andList(known) }) : "";
    return null;
  }
  // the rewrite's wait (CONFIG.REWRITE_THREAD_WAIT_ENABLED, 2026-12-07): the thread's writing message and its "While you
  // wait" card for a thread writing again (T.rewriting), drawn as the thread draws them. o: { flags, hrefs, res (the
  // companies sent with none) }. { html, acts }: each data-a's act (the failure's Try again is { ext: "retry" })
  function writingHtml(t, o) {
    const f = o || {}, acts = [], flags = f.flags || {};
    const writing = { failed: !!(t && t.writing && t.writing.fail), companyText: companyText(t ? t.answers.companies : [], f.res, flags) };
    const ctx = { live: true, acts, flags, counts: null, ui: { copied: "" }, writing, hrefs: f.hrefs || {}, drafts: {} };
    return { html: T.writingItems(t).map(it => itemHtml(it, ctx)).join(""), acts };
  }
  // a ready thread open again on one step (the projects page's Change): the answers kept, the step asked again; null
  // when the step was never answered
  function reopen(s, step, deps) {
    const o = T.serialize(s);
    if (!o.status || !o.status[step]) return null;
    const t = T.restore({ ...o, phase: "intake", writing: null, ready: null, changing: step, before: { step, answer: o.answers[step], status: o.status[step], ...(step === "role" ? { explore: o.explore } : {}) } }, deps || s.deps);
    return T.change(T.cancel(t), step);
  }
  // the setup chat for Ask's panel: each question (its first line) and each answer, read only
  function setup(s) {
    const out = [];
    for (const it of T.view(s).items) {
      if (it.kind === "me" && it.text) out.push({ from: "me", text: it.text });
      else if (it.kind === "bot" && it.step !== "writing" && it.step !== "ready" && it.lines && it.lines[0]) out.push({ from: "bot", text: it.lines[0].text });
    }
    return out;
  }

  // ---------- one message's HTML ----------
  // ctx: { live (the controls take input), acts (the registry: each control's act pushed, its index on data-a), flags,
  // counts, ui ({ rstatus, xstatus, linkOpen, promptShown, copied }), writing ({ companies with/without postings }) }
  const reg = (ctx, a) => { ctx.acts.push(a); return ctx.acts.length - 1; };
  const dis = live => live ? "" : " disabled";
  function chipsHtml(c, item, ctx) {
    const L = C();
    const opts = (c.options || []).filter(o => !(item.step === "role" && o.value && typeof o.value === "object" && o.value.label && !ctx.flags.roleLabel));
    if (!opts.length) return "";
    const cos = item.step === "companies";
    const name = item.lines && item.lines[0] && item.lines[0].text ? ` aria-label="${esc(item.lines[0].text)}"` : "";
    return `<div class="ic-chips" role="group"${name}>${opts.map(o => {
      if (o.remove) {
        const note = cos && ctx.flags.lookup && research([o.label], ctx.counts).length ? `<span class="ic-note small">${esc(L.companies.research)}</span>` : "";
        // the research note on its own line under the name at a phone's width (UAT_POLISH_ENABLED: .chip-research)
        return `<span class="chip on chip-pick${note && ctx.flags.polish ? " chip-research" : ""}">${esc(o.label)}${note}<button type="button" class="chip-x" aria-label="${esc(o.remove)}" data-a="${reg(ctx, o.act)}"${dis(ctx.live)}>×</button></span>`;
      }
      return `<button type="button" class="chip ic-chip${o.on ? " on" : ""}" aria-pressed="${o.on ? "true" : "false"}" data-a="${reg(ctx, o.act)}"${dis(ctx.live)}><span class="ic-mark" aria-hidden="true">✓</span>${esc(o.label)}</button>`;
    }).join("")}</div>`;
  }
  function controlHtml(c, item, ctx) {
    const L = C();
    switch (c.type) {
      case "label": return `<p class="small muted ic-label">${esc(c.text)}</p>`;
      case "chips": return chipsHtml(c, item, ctx);
      case "link": return `<p class="ic-linkrow">${UI.linkBtn(c.label, { cls: "ic-link", attrs: { "data-a": reg(ctx, c.act), disabled: !ctx.live } })}</p>`;
      case "cards": return `<div class="ic-cards" role="group"${item.lines && item.lines[0] && item.lines[0].text ? ` aria-label="${esc(item.lines[0].text)}"` : ""}>${c.options.map(o => `<button type="button" class="ic-card${o.on ? " on" : ""}" aria-pressed="${o.on ? "true" : "false"}" data-a="${reg(ctx, o.act)}"${dis(ctx.live)}><span class="ic-card-t"><span class="ic-mark" aria-hidden="true">✓</span>${esc(o.title)}</span>${o.body ? `<span class="small muted">${esc(o.body)}</span>` : ""}${o.meta ? `<span class="small muted">${esc(o.meta)}</span>` : ""}</button>`).join("")}</div>`;
      case "file": return `<div class="ic-drop" data-drop="resume"><button type="button" class="btn" data-a="${reg(ctx, c.act)}"${dis(ctx.live)}>${esc(c.label)}</button><span class="muted">${esc(c.hint)}</span></div>${ctx.live && ctx.ui.rstatus ? `<p class="small muted ic-status" role="status">${esc(ctx.ui.rstatus)}</p>` : ""}`;
      case "fold": return `<details class="msg-mod fold ic-fold" data-keep-open><summary class="msg-mod-sum">${esc(c.summary)}</summary><div class="msg-mod-body"><p class="muted">${esc(c.lead)}</p><textarea class="ic-paste" rows="4" aria-label="${esc(c.aria)}" placeholder="${esc(c.placeholder)}" data-draft="${esc(c.draft)}"${dis(ctx.live)}>${esc(ctx.drafts[c.draft] || "")}</textarea></div></details>`;
      case "text": return c.text ? `<p class="${UI.cx("ic-text", c.tone === "small" && "small muted", c.tone === "muted" && "muted", c.tone === "error" && "ic-fail")}"${c.tone === "error" ? ' role="alert"' : ""}>${c.strong ? `<strong>${esc(c.strong)}</strong> ` : ""}${esc(c.text)}</p>` : "";
      case "card": {
        if (c.list) return `<div class="msg-mod ic-ready"><p class="small muted">${esc(c.head)}</p><ul class="ic-titles">${c.list.map(x => `<li>${UI.pill(x.tag, "neutral")}<span class="ic-title">${esc(x.title)}</span></li>`).join("")}</ul><p>${linkOrBtn(c.button, ctx)}</p></div>`;
        const ui = ctx.ui;
        return `<div class="msg-mod ic-prompt"><p>${esc(c.text)}</p><p class="ic-row">${UI.btn(c.button.label, { kind: "primary", attrs: { "data-a": reg(ctx, c.button.act), disabled: !ctx.live } })}<span class="small muted" role="status">${esc(ui.copied || "")}</span></p>${ui.promptShown ? `<textarea class="ic-paste" rows="8" readonly aria-label="${esc(Copy.map.front.extras.promptAria)}">${esc(Copy.map.front.extras.prompt)}</textarea>` : ""}</div>`;
      }
      case "buttons": {
        const xs = c.options.filter(o => !(o.act && o.act.ext === "addLink" && !ctx.flags.link));
        const extra = item.step === "extras" ? `${ctx.ui.linkOpen && ctx.live ? `<form class="ic-linkform" data-form="link" novalidate><label class="small" for="ic-link-q">${esc(L.extras.linkLabel)}</label><div class="composer-row"><input type="url" id="ic-link-q" inputmode="url" autocomplete="url" maxlength="2000"><button type="submit" class="btn">${esc(L.extras.linkAdd)}</button></div></form>` : ""}${ctx.live ? `<p class="small muted ic-status" role="status">${esc(ctx.ui.xstatus || "")}</p>` : ""}` : "";
        return `<p class="ic-row">${xs.map(o => linkOrBtn(o, ctx)).join("")}</p>${extra}`;
      }
      case "list": return c.items.length ? `<ul class="ic-list">${c.items.map(x => x.failed
        ? `<li class="ic-item failed"><span>${esc(x.label)}</span><span class="ic-fail">${esc(x.sub)}</span><span class="ic-row">${x.actions.map(o => UI.btn(o.label, { cls: o.act.fn === "remove" ? "quiet" : "", attrs: { "data-a": reg(ctx, o.act), disabled: !ctx.live } })).join("")}</span></li>`
        : `<li class="ic-item"><span class="ic-row"><span class="ic-ok" aria-hidden="true">✓</span><span>${esc(x.label)}</span><span class="small muted">${esc(x.sub)}</span></span>${UI.close(x.remove, { cls: "ic-x", attrs: { "data-a": reg(ctx, x.act), disabled: !ctx.live } })}</li>`).join("")}</ul>` : "";
      case "steps": {
        // a failed write stops the turning arc: the step it stopped at waits again for Try again
        const stopped = ctx.writing && ctx.writing.failed;
        // a company row whose text is "" (companyText: no company left to name) is not drawn
        const rows = c.rows.map(r => ({ text: r.key === "company" && ctx.writing && ctx.writing.companyText != null ? ctx.writing.companyText : r.text, state: r.status === "done" ? "done" : r.status === "now" && !stopped ? "running" : "waiting", label: r.status === "now" && stopped ? L.writing.next : r.statusText })).filter(r => r.text !== "");
        return `<details class="msg-mod fold ic-steps" data-fold="${c.open ? "open" : "shut"}"${c.open ? " open" : ""}><summary class="msg-mod-sum">${esc(c.summary)}</summary><div class="msg-mod-body">${UI.steps(rows, { label: c.summary })}</div></details>`;
      }
      case "stats": return `<div class="ic-stats">${c.items.map(x => `<div><p class="ic-num">${esc(x.value)}</p><p class="muted">${esc(x.label)}</p></div>`).join("")}</div>`;
      default: return "";
    }
  }
  // an ext act that opens a page is a link: the wait's two (a new tab) and "See my projects"
  function linkOrBtn(o, ctx) {
    const a = o.act || {}, href = a.ext && ctx.hrefs ? ctx.hrefs[a.ext] : null;
    if (href) return UI.btn(o.label, { kind: o.kind === "primary" ? "primary" : undefined, href, attrs: a.newTab ? { target: "_blank", rel: "noopener" } : {} });
    return UI.btn(o.label, { kind: o.kind === "primary" ? "primary" : undefined, attrs: { "data-a": reg(ctx, a), disabled: !!o.disabled || !ctx.live } });
  }
  // the line while a resume is read (CONFIG.RESUME_READ_LINE_ENABLED): GradBuddy's message with the turning ring (a
  // decoration) and the words; the log it joins is the live region, so a screen reader hears it once
  const readingHtml = text => UI.bubble(`<p class="ic-reading">${UI.spinner()}<span>${esc(text)}</span></p>`, { id: "ic-reading" });
  function itemHtml(it, ctx) {
    const L = C();
    if (it.kind === "note") return `<p class="ic-note-line small muted">${esc(it.lines.map(l => l.text).join(" "))}</p>`;
    if (it.kind === "me") {
      const change = it.changeable && it.act ? { label: L.thread.change, aria: `${L.thread.change}: ${it.text}`, attrs: { "data-a": reg(ctx, it.act) } } : null;
      return UI.bubble(esc(it.text), { from: "me", change });
    }
    if (it.kind === "module") {
      if (it.module === "wait") return `<section class="card ic-wait" aria-labelledby="ic-wait-h"><h2 id="ic-wait-h">${esc(it.title)}</h2>${it.controls.map(c => controlHtml(c, it, ctx)).join("")}</section>`;
      return `<div class="msg-mod ic-mod">${it.lines.map(l => `<p class="${l.tone === "label" ? "msg-mod-title" : "muted"}">${esc(l.text)}</p>`).join("")}${it.controls.map(c => controlHtml(c, it, ctx)).join("")}</div>`;
    }
    const [first, ...rest] = it.lines || [];
    const body = `${rest.map(l => `<p class="${l.tone === "muted" ? "muted" : l.tone === "small" ? "small muted" : ""}">${esc(l.text)}</p>`).join("")}${(it.controls || []).map(c => controlHtml(c, it, ctx)).join("")}`;
    return UI.bubble(body, { title: first ? first.text : "", cls: it.active ? "ic-now" : "" });
  }

  // ---------- the browser: the controller ----------
  function create(deps) {
    const D = deps;
    let s = null, at = null, co = null, jobs = [], root = null, running = false, recAsked = null, lastCur = null;
    const ui = { reading: "", rstatus: "", xstatus: "", linkOpen: false, promptShown: false, copied: "", busy: false, syncBox: false, ta: { items: [], active: -1 } };
    // a reload or a closed tab aborts the write in flight: that is no failure to keep (the next page writes again)
    let leaving = false;
    if (typeof addEventListener === "function") {
      addEventListener("pagehide", () => { leaving = true; });
      addEventListener("pageshow", () => { leaving = false; });   // back from the back-forward cache: the page lives again
    }
    // forget() bumps it: a write or a read begun before a Forget ends without touching the thread that replaced it
    let life = 0;
    // resumeCut (CONFIG.RESUME_CUT_ENABLED): the thread says when the resume or more about you is cut, and a refused write
    // says what to change (IntakeThread's view)
    const tdeps = () => ({ companySplit: !!D.flags().split, roles: D.roles(), search: D.search, fields: undefined, email: D.email(), maxCompanies: D.flags().companies ? 3 : 1, polish: !!D.flags().polish, resumeCut: !!D.flags().resumeCut, resumeWord: !!D.flags().resumeWord });
    const save = () => D.store({ ...T.serialize(s), at, co, jobs });
    const load = () => {
      const raw = D.stored();
      s = T.create(tdeps(), raw || D.seed() || undefined);
      at = raw && Number.isFinite(raw.at) ? raw.at : null; co = raw && raw.co && typeof raw.co === "object" ? raw.co : null;
      jobs = raw && Array.isArray(raw.jobs) ? raw.jobs.filter(x => typeof x === "string").slice(0, 3) : [];
    };
    const set = next => { s = next; save(); draw(); kick(); };
    // the thread in memory read again with today's deps; a link whose read is still on its way in this page stays
    // "reading" (restore turns a stored "reading" into "failed": after a reload no read comes back)
    const again = cur => {
      let t = T.restore(T.serialize(cur), tdeps());
      for (const i of cur.answers.extras.items) if (i.kind === "link" && i.status === "reading") t = T.update(t, "extras", i.id, { status: "reading" });
      return t;
    };
    const roleId = () => s.answers.role ? s.answers.role.id : null;

    // what follows a change of state: the write once the intake is complete, the closest roles for typed words, the
    // roles from the resume, the companies of the role
    function kick() {
      const v = T.view(s);
      if (v.go && !running) run();
      const E = s.explore;
      if (E.q && !E.closest && D.titles && kick.q !== E.q) { const q = kick.q = E.q; D.titles(q).then(ids => { if (s.explore.q === q && Array.isArray(ids) && ids.length) set(T.closest(s, q, ids)); }).catch(e => console.error(e)); }
      if (E.way === "resume" && s.status.resume && !s.status.role && !E.recs && s.answers.resume && recAsked !== s.answers.resume.text) {
        const text = recAsked = s.answers.resume.text;
        Promise.resolve().then(() => D.recommend(text)).then(ids => { if (s.answers.resume && s.answers.resume.text === text) set(T.suggest(s, Array.isArray(ids) ? ids : [])); }).catch(e => { console.error(e); set(T.suggest(s, [])); });
      }
      if (v.current === "companies" && roleId() && (!co || co.__role !== roleId() || co.__reach !== 1) && !kick.co) {
        const id = kick.co = roleId();
        D.companyCounts(id).then(c => { kick.co = null; if (roleId() === id) { co = { ...(c || {}), __role: id, __reach: 1 }; save(); draw(); } }).catch(e => { kick.co = null; console.error(e); });
      }
      D.hold(s.phase !== "ready");
    }
    // { company: postings at a level in reach } (counts of before 2026-12-06, every level, lack __reach and are read again)
    const counts = () => co && co.__role === roleId() && co.__reach === 1 ? Object.fromEntries(Object.entries(co).filter(([k]) => k !== "__role" && k !== "__reach")) : null;

    // ---------- the write ----------
    const failKey = held => D.why(held);
    async function run() {
      if (running || !s) return;
      running = true;
      const mine = life, gone = () => mine !== life || !s;   // a Forget during the write: stop, write nothing back
      if (!at || (s.writing && s.writing.stage === "queued")) at = Date.now();
      s = T.writing(s, { stage: "read", fail: null }); save(); draw();
      const role = roleId();
      Promise.resolve(D.facts(role)).then(f => { if (f && !gone() && s.phase === "writing") { s = T.writing(s, { facts: f }); save(); draw(); } }).catch(() => { });
      let held = null;
      try {
        held = await D.build(s, { at, jobs, stage: st => { if (gone()) return; s = T.writing(s, { stage: st }); save(); draw(); } });
      } catch (e) { console.error(e); if (gone()) return; running = false; if (leaving) return; s = T.writing(s, { fail: "failed" }); save(); draw(); return; }
      if (gone() || !held) { if (!gone()) running = false; return; }
      s = T.writing(s, { stage: "write" }); save(); draw();
      const r = await D.write(held);
      if (gone()) return;
      running = false;
      if (leaving) return;
      if (r === "ok" && (held.cards || []).length) {
        s = T.writing(s, { stage: "check" });
        s = T.ready(s, { cards: held.cards.map(c => ({ title: c.title, level: c.project_level })), seconds: Math.max(0, Math.round((Date.now() - at) / 1000)) });
        save(); draw(); D.hold(false);
        if (root && root.isConnected) { const b = root.querySelector(".ic-ready a.btn"); if (b) b.focus({ preventScroll: true }); }
      } else { s = T.writing(s, { fail: failKey(held) }); save(); draw(); }
    }
    // a reload in the middle of the write: the write this thread began finished (ready), or it begins again
    function resume() {
      if (s.phase !== "writing" || running) return;
      const h = D.held();
      if (h && at && h.threadAt === at && (h.cards || []).length && !h.why) {
        s = T.ready(s, { cards: h.cards.map(c => ({ title: c.title, level: c.project_level })), seconds: Math.max(0, Math.round((Date.now() - at) / 1000)) });
        save(); return;
      }
      if (!s.writing.fail) run();
    }

    // ---------- drawing ----------
    function morph(a, b) {
      if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
      if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
      const focused = a === document.activeElement;
      for (const x of [...a.attributes]) if (!b.hasAttribute(x.name) && !(a.nodeName === "DETAILS" && x.name === "open")) a.removeAttribute(x.name);
      for (const x of [...b.attributes]) if (a.getAttribute(x.name) !== x.value) {
        if (a.nodeName === "DETAILS" && x.name === "open") continue;
        if (x.name === "value" && focused) continue;
        a.setAttribute(x.name, x.value);
      }
      // a fold keeps the person's own open or shut, until the message says otherwise (the writing steps fold shut at ready)
      if (a.nodeName === "DETAILS" && a.dataset.fold !== b.dataset.fold) { a.dataset.fold = b.dataset.fold || ""; a.open = b.hasAttribute("open"); }
      if (a.nodeName === "TEXTAREA" || a.nodeName === "INPUT") { const v = a.nodeName === "TEXTAREA" ? b.value : b.getAttribute("value") || ""; if (!focused && a.value !== v && a.nodeName === "TEXTAREA") a.value = v; return; }
      const ac = [...a.childNodes], bc = [...b.childNodes];
      for (let i = 0; i < Math.max(ac.length, bc.length); i++) {
        if (i >= bc.length) ac[i].remove();
        else if (i >= ac.length) a.appendChild(bc[i]);
        else morph(ac[i], bc[i]);
      }
    }
    const frag = html => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
    let acts = [];
    function draw() {
      if (!root || !root.isConnected) return;
      const v = T.view(s), L = C(), log = root.querySelector("#ic-log"), cnt = counts();
      const live = it => {
        if (it.kind === "me") return true;
        if (it.step === "writing" || it.step === "ready") return true;
        if (s.phase !== "intake") return false;
        if (it.step === v.current) return true;
        return it.step === "role" && (v.current === "role" || (v.current === "resume" && s.explore.way === "resume" && !s.status.role && !s.changing) || s.changing === "role");
      };
      // once the tree is grounded, the companies it sends with n 0 (the ones the server looks up), else the counts' guess
      const h = s.phase !== "intake" && D.held ? D.held() : null, tg = h && at && h.threadAt === at && h.target ? h.target : null;
      const res = tg ? sentNone(s.answers.companies, tg) : research(s.answers.companies, cnt);
      const writing = { failed: !!(s.writing && s.writing.fail), companyText: companyText(s.answers.companies, res, D.flags()) };
      const hrefs = D.hrefs(s);
      acts = [];
      const ks = keys(v.items), want = v.items.map((it, i) => {
        const ctx = { live: live(it) && !ui.busy, acts, flags: D.flags(), counts: cnt, ui, writing, hrefs, drafts: s.drafts };
        let html = itemHtml(it, ctx);
        // the recommender found no role: one line, and the common roles and the box stay open
        if (it.kind === "module" && it.module === "waiting" && s.explore.recs && !s.explore.recs.length) html = `<p class="muted">${esc(L.notsure.none)}</p>`;
        return { key: ks[i], html };
      });
      if (s.phase === "intake" && s.explore.way === "resume" && s.status.resume && Array.isArray(s.explore.recs) && !s.explore.recs.length && !s.status.role) want.push({ key: "none:role:1", html: `<p class="muted ic-none">${esc(L.notsure.none)}</p>` });
      // the resume being read (CONFIG.RESUME_READ_LINE_ENABLED, 2026-12-08): GradBuddy's line at the foot of the thread for
      // as long as the read lasts (a file, a screenshot or a paste: it can take 10 to 20 seconds), gone when it ends
      if (ui.reading && D.flags().readLine) want.push({ key: "reading:resume:1", html: readingHtml(ui.reading) });
      const have = new Map([...log.children].map(n => [n.dataset.key, n]));
      let prev = null;
      for (const w of want) {
        const n = frag(`<div class="ic-item-wrap" data-key="${esc(w.key)}">${w.html}</div>`);
        let cur = have.get(w.key);
        if (cur) { have.delete(w.key); morph(cur, n); cur = log.querySelector(`[data-key="${CSS.escape(w.key)}"]`) || cur; }
        else cur = n;
        const after = prev ? prev.nextSibling : log.firstChild;
        if (cur !== after) log.insertBefore(cur, after);
        prev = cur;
      }
      for (const n of have.values()) n.remove();
      drawComposer(v);
      if (lastCur !== null && lastCur !== v.current) focusNext(v);
      lastCur = v.current;
    }
    function drawComposer(v) {
      const f = root.querySelector("#ic-form"), c = v.composer, err = root.querySelector("#ic-err");
      const errText = v.error && v.error.text ? v.error.text : "";
      if (err.textContent !== errText) err.textContent = errText;
      err.hidden = !errText;
      if (!c || (!c.accepts && !c.button)) { f.hidden = true; return; }
      f.hidden = false;
      const kind = c.multiline ? "textarea" : c.kind === "email" ? "email" : "text";
      let q = f.querySelector("#ic-q");
      if (!q || q.dataset.kind !== kind || q.dataset.step !== c.step) {
        const box = kind === "textarea" ? `<textarea id="ic-q" rows="1" data-kind="textarea"></textarea>` : `<input type="${kind}" id="ic-q" data-kind="${kind}"${kind === "email" ? ' autocomplete="email" inputmode="email"' : ' autocomplete="off"'}>`;
        const old = q; q = frag(box); q.dataset.step = c.step;
        if (old) old.replaceWith(q); else f.querySelector(".composer-row").prepend(q);
        q.value = c.value || "";
      } else if ((ui.syncBox || q !== document.activeElement) && q.value !== (c.value || "")) q.value = c.value || "";
      ui.syncBox = false;
      const had = q === document.activeElement;
      q.placeholder = c.placeholder || ""; q.maxLength = c.maxLength || 524288; q.disabled = !c.accepts || ui.busy;
      q.hidden = !c.accepts;
      if (errText) { q.setAttribute("aria-invalid", "true"); q.setAttribute("aria-describedby", "ic-err"); } else { q.removeAttribute("aria-invalid"); q.removeAttribute("aria-describedby"); }
      f.querySelector("#ic-lab").textContent = c.placeholder || (c.button && c.button.label) || "";
      const b = f.querySelector("#ic-send"); b.textContent = c.button ? c.button.label : ""; b.hidden = !c.button; b.disabled = ui.busy;
      // the box full (the companies at their cap) hides it: the focus it had goes to Next
      if (q.hidden && had && !b.hidden) b.focus({ preventScroll: true });
      if (!q.value.trim()) ui.ta = { items: [], active: -1 };
      drawTa();
    }
    // ---------- the companies' type-ahead (COMPANY_TYPEAHEAD_ENABLED): the box as a combobox over a listbox ----------
    // ↓ ↑ move the mark, Enter adds the marked company (with none marked, Enter adds the typed name as before), Escape
    // closes the list, Tab leaves it; a press on an option adds it. A typed name not in the list is taken as before.
    const taOn = () => !!D.flags().typeahead && !!s && s.phase === "intake" && T.current(s) === "companies";
    function taUpdate(text) {
      const items = taOn() ? companyMatches(counts(), text, s.answers.companies) : [];
      ui.ta = { items, active: -1 }; drawTa();
    }
    function drawTa() {
      if (!root) return;
      const q = root.querySelector("#ic-q"), row = root.querySelector("#ic-form .composer-row"); if (!q || !row) return;
      let lb = root.querySelector("#ic-co-list");
      if (!taOn() || q.dataset.step !== "companies" || q.hidden) {
        if (lb) lb.remove();
        for (const a of ["role", "aria-autocomplete", "aria-expanded", "aria-controls", "aria-activedescendant"]) q.removeAttribute(a);
        return;
      }
      if (!lb) { lb = document.createElement("ul"); lb.id = "ic-co-list"; lb.className = "ic-co-list"; lb.setAttribute("role", "listbox"); lb.setAttribute("aria-label", Copy.map.front.company.listAria); row.appendChild(lb); }
      const xs = ui.ta.items, at = ui.ta.active;
      lb.innerHTML = xs.map((name, i) => `<li role="option" id="ic-co-o${i}" class="ic-co-opt${i === at ? " active" : ""}" aria-selected="${i === at}" data-co="${esc(name)}">${esc(name)}</li>`).join("");
      lb.hidden = !xs.length;
      q.setAttribute("role", "combobox"); q.setAttribute("aria-autocomplete", "list"); q.setAttribute("aria-controls", "ic-co-list");
      q.setAttribute("aria-expanded", String(xs.length > 0));
      if (xs.length && at >= 0) { q.setAttribute("aria-activedescendant", "ic-co-o" + at); const o = lb.querySelector(".active"); if (o && o.scrollIntoView) o.scrollIntoView({ block: "nearest" }); }
      else q.removeAttribute("aria-activedescendant");
    }
    const taClose = () => { if (ui.ta.items.length || ui.ta.active >= 0) { ui.ta = { items: [], active: -1 }; drawTa(); } };
    function taPick(name) {
      ui.ta = { items: [], active: -1 };
      const q = root.querySelector("#ic-q"); if (q) q.value = "";
      send(name);
      const b = root.querySelector("#ic-q"); if (b && !b.hidden) b.focus({ preventScroll: true });
    }
    // after an answer: the box when it takes the next answer, else the next question's first control
    function focusNext(v) {
      if (!root || !root.isConnected) return;
      const q = root.querySelector("#ic-q"), f = root.querySelector("#ic-form");
      const now = root.querySelector(".ic-now");
      if (now) now.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      if (v.composer && v.composer.accepts && q && !q.hidden && !f.hidden) { q.focus({ preventScroll: true }); return; }
      const first = now && now.querySelector("button:not([disabled]), a[href], textarea:not([disabled]), input:not([disabled])");
      if (first) first.focus({ preventScroll: true });
    }

    // ---------- the person's acts ----------
    async function send(text) {
      const cur = T.current(s), v = String(text == null ? "" : text);
      ui.syncBox = true;   // the box shows what the thread kept of it (emptied once taken), focused or not
      if (cur === "resume") {
        const bad = T.validate("resume", v);
        if (bad) { set(T.send(s, v)); return; }
        ui.busy = true; ui.reading = C().resume.readingPaste; draw();
        const ok = await D.takeTyped(v.trim()).catch(e => { console.error(e); return false; });
        ui.busy = false; ui.reading = "";
        set(ok ? T.send(s, v) : T.send(s, ""));
        return;
      }
      if (cur === "companies") { const xs = typedCompanies(v, counts(), !!D.flags().split); set(xs.length > 1 ? T.add(s, "companies", { names: xs, whole: v }) : T.send(s, xs[0])); return; }
      set(T.send(s, v));
    }
    function button() {
      const v = T.view(s), c = v.composer, q = root.querySelector("#ic-q"), text = q && c && c.accepts ? q.value : "";
      if (!c || !c.button) return;
      const a = c.button.act;
      ui.syncBox = true;
      if (a.fn === "answer") {
        // a name typed and not yet added goes in first (Next with "Harvey" in the box adds Harvey, then goes on)
        if (text.trim()) {
          const xs = c.step === "companies" ? typedCompanies(text, counts(), !!D.flags().split) : null;
          const t = xs && xs.length > 1 ? T.add(s, "companies", { names: xs, whole: text }) : T.send(s, xs ? xs[0] : text);
          if (t.error) { set(t); return; }
          // a split entry stays on the step, so its line can be read (Next again goes on)
          if (t.note) { set(t); return; }
          s = t;
        }
        set(T.answer(s, c.step));
        return;
      }
      send(text);
    }
    function dispatch(a, el) {
      if (!a) return;
      if (!a.ext && a.fn === "remove" && el) {
        // a chip or an item removed: the focus goes to the next remove button of its list, else the box, else the
        // question's first control (never the page's body)
        const cls = el.classList.contains("chip-x") ? ".chip-x" : el.classList.contains("ic-x") ? ".ic-x" : null;
        const list = cls ? [...root.querySelectorAll(cls)] : [], i = list.indexOf(el);
        set(T.act(s, a));
        if (el.isConnected && document.activeElement === el) return;
        const now = cls ? [...root.querySelectorAll(cls)].filter(b => !b.disabled) : [];
        const q = root.querySelector("#ic-q"), form = root.querySelector("#ic-form");
        const to = now[Math.min(Math.max(i, 0), now.length - 1)] || (q && form && !form.hidden ? q : null) || root.querySelector(".ic-now button:not([disabled]), .ic-now input:not([disabled])");
        if (to) to.focus();
        return;
      }
      if (!a.ext) { set(T.act(s, a)); return; }
      const files = id => root.querySelector(id);
      switch (a.ext) {
        case "chooseResume": files("#ic-file-resume").click(); break;
        case "addFiles": files("#ic-file-x").click(); break;
        case "addScreenshot": files("#ic-file-shot").dataset.for = String(a.id); files("#ic-file-shot").click(); break;
        case "addLink": ui.linkOpen = !ui.linkOpen; draw(); { const i = root.querySelector("#ic-link-q"); if (i) i.focus(); } break;
        case "copyPrompt": Promise.resolve(D.copyPrompt()).then(r => { ui.copied = r.line || ""; ui.promptShown = !r.ok; draw(); }); break;
        case "retry": if (s.phase === "writing") run(); break;
        default: break;
      }
    }
    async function resumeFile(f) {
      const L = C();
      if (!f || ui.busy) return;
      // one live line while it reads: the thread's (RESUME_READ_LINE_ENABLED), else the one under the button, as before
      ui.busy = true; ui.reading = fill(L.resume.reading, { name: f.name }); ui.rstatus = D.flags().readLine ? "" : ui.reading; draw();
      let text = "", kind = "file";
      try {
        if (D.isImage(f)) {
          kind = "shot";
          const r = D.flags().shots ? await D.readShot(f) : { line: L.resume.cantRead };
          if (r.line) throw Object.assign(new Error("shot"), { line: fill(r.line, { name: f.name }) });
          text = r.text;
        } else text = String(await D.readFile(f) || "").replace(/\u0000/g, "").trim();
      } catch (e) { ui.busy = false; ui.reading = ""; ui.rstatus = e.line || fill(L.resume.cantRead, { name: f.name }); draw(); return; }
      const bad = T.validate("resume", text, kind);
      if (bad) { ui.busy = false; ui.reading = ""; ui.rstatus = ""; set(T.answer(s, "resume", { kind, name: f.name, text })); return; }
      const ok = await D.takeResume({ text, name: f.name, words: text.split(/\s+/).filter(Boolean).length }).catch(e => { console.error(e); return false; });
      ui.busy = false; ui.reading = ""; ui.rstatus = ok ? "" : fill(L.resume.cantRead, { name: f.name });
      if (ok) set(T.answer(s, "resume", { kind, name: f.name, text })); else draw();
    }
    async function extrasFiles(list, replace) {
      const L = C(), X = L.extras;
      for (const f of list) {
        if (s.answers.extras.items.length >= T.LIMITS.items) { ui.xstatus = fill(X.full, { max: T.LIMITS.items }); break; }
        ui.xstatus = fill(X.reading, { name: f.name }); ui.busy = true; draw();
        let text = "", kind = "file";
        try {
          if (D.isImage(f)) {
            kind = "shot";
            if (!D.flags().shots) throw new Error("off");
            const r = await D.readShot(f);
            if (r.line) { ui.xstatus = fill(r.line, { name: f.name }); continue; }
            text = r.text;
          } else if (D.isDoc(f)) text = String(await D.readFile(f) || "").replace(/\u0000/g, "").trim();
          else throw new Error("kind");
        } catch (e) { ui.xstatus = fill(Copy.map.front.extras.cantRead, { name: f.name }); continue; }
        finally { ui.busy = false; }
        const t = T.add(s, "extras", { kind, name: f.name, text });
        if (t.error) { ui.xstatus = t.error.key === "extras.empty" ? fill(X.empty, { name: f.name }) : fill(X.full, { max: T.LIMITS.items }); continue; }
        s = t;
        if (replace != null) { s = T.remove(s, "extras", replace); replace = null; }
        ui.xstatus = fill(Copy.map.front.extras.addedOne, { name: f.name });
        save();
      }
      ui.busy = false; save(); draw();
    }
    async function addLink(url) {
      const t = T.add(s, "extras", { kind: "link", url });
      if (t.error) { ui.xstatus = C().extras.badLink; draw(); return; }
      ui.linkOpen = false; ui.xstatus = ""; set(t);
      // the link form gone with its focus: back to "Add a link", for another
      { const b = [...root.querySelectorAll("[data-a]")].find(el => !el.disabled && (acts[+el.dataset.a] || {}).ext === "addLink"); if (b) b.focus(); }
      const id = s.seq;
      const mine = life;
      const r = await Promise.resolve(D.readLink(s.answers.extras.items.find(i => i.id === id).url)).catch(() => null);
      if (mine !== life || !s) return;   // forgotten meanwhile
      s = T.update(s, "extras", id, r && r.ok && r.text ? { status: "read", text: r.text, title: r.title || "" } : { status: "failed" });
      save(); draw();
      const b = root && root.querySelector(".ic-item.failed button"); if (b && !(r && r.ok)) b.focus();
    }

    function wire() {
      root.addEventListener("click", e => {
        const b = e.target.closest("[data-a]"); if (!b || !root.contains(b) || b.disabled) return;
        e.preventDefault(); dispatch(acts[+b.dataset.a], b);
      });
      root.addEventListener("input", e => {
        const t = e.target;
        if (t.id === "ic-q" || t.dataset.draft) {
          s = T.draft(s, t.value); save();
          if (t.id === "ic-q") taUpdate(t.value);
          if (t.dataset.draft) { const q = root.querySelector("#ic-q"); if (q && T.current(s) === t.dataset.draft && q !== t) q.value = t.value; }
          else { const p = root.querySelector(`[data-draft="${T.current(s)}"]`); if (p) p.value = t.value; }
          const err = root.querySelector("#ic-err"); if (err && !err.hidden && !s.error) { err.hidden = true; err.textContent = ""; t.removeAttribute("aria-invalid"); }
        }
      });
      root.querySelector("#ic-form").addEventListener("submit", e => { e.preventDefault(); if (!ui.busy) button(); });
      root.addEventListener("submit", e => { if (e.target.dataset.form === "link") { e.preventDefault(); const i = root.querySelector("#ic-link-q"); if (i && i.value.trim()) addLink(i.value.trim()); } });
      root.addEventListener("keydown", e => {
        // the companies' type-ahead first: its keys while its list is open
        if (e.target.id === "ic-q" && taOn() && !e.isComposing) {
          const n = ui.ta.items.length;
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !n && e.target.value.trim()) taUpdate(e.target.value);
          const m = ui.ta.items.length;
          if (m && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); const a = ui.ta.active; ui.ta.active = e.key === "ArrowDown" ? (a + 1) % m : a <= 0 ? m - 1 : a - 1; drawTa(); return; }
          if (m && e.key === "Enter" && ui.ta.active >= 0 && !ui.busy) { e.preventDefault(); taPick(ui.ta.items[ui.ta.active]); return; }
          if (m && e.key === "Escape") { e.preventDefault(); taClose(); return; }
          if (e.key === "Tab") taClose();
        }
        // Enter answers in the box (Shift+Enter is a new line in a long answer); Escape leaves the text where it is
        if (e.target.id === "ic-q" && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault(); if (ui.busy) return;
          const c = T.view(s).composer; if (!c) return;
          // an empty box on a step with Next (the companies, the tools) is Next
          if (c.enter && !(c.button && c.button.act.fn === "answer" && !e.target.value.trim())) send(e.target.value); else button();
        }
      });
      const fr = root.querySelector("#ic-file-resume"), fx = root.querySelector("#ic-file-x"), fs = root.querySelector("#ic-file-shot");
      fr.onchange = () => { const f = fr.files[0]; fr.value = ""; resumeFile(f); };
      fx.onchange = () => { const l = [...fx.files]; fx.value = ""; extrasFiles(l); };
      fs.onchange = () => { const l = [...fs.files]; fs.value = ""; extrasFiles(l, fs.dataset.for ? +fs.dataset.for : null); };
      root.addEventListener("dragover", e => { if (e.target.closest("[data-drop]")) { e.preventDefault(); e.target.closest("[data-drop]").classList.add("over"); } });
      root.addEventListener("dragleave", e => { const d = e.target.closest("[data-drop]"); if (d) d.classList.remove("over"); });
      root.addEventListener("mousedown", e => { if (e.target.closest("#ic-co-list")) e.preventDefault(); });   // the box keeps the focus
      root.addEventListener("click", e => { const o = e.target.closest("#ic-co-list [data-co]"); if (o && !ui.busy) taPick(o.dataset.co); });
      root.addEventListener("focusout", e => { if (e.target.id === "ic-q" && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("#ic-co-list"))) taClose(); });
      root.addEventListener("drop", e => { const d = e.target.closest("[data-drop]"); if (!d) return; e.preventDefault(); d.classList.remove("over"); if (T.current(s) === "resume") resumeFile(e.dataTransfer.files[0]); });
    }

    function mount(el, o) {
      const opts = o || {};
      if (!s) load(); else s = again(s);   // the role list may have arrived since
      // a deep link to one of today's steps (#/map/find/<step>): that step asked again when it was answered
      const step = STEP_OF[opts.at] || null;
      if (step) {
        if (s.phase === "ready") { const t = reopen(s, step, tdeps()); if (t) s = t; }
        else if (s.phase === "writing" && s.writing && s.writing.fail && s.status[step]) s = T.change(s, step);   // a failed write: that answer can change
        else if (s.phase === "intake" && s.status[step] && s.changing !== step) s = T.change(s, step);
      }
      // a link that names a role (a job's "A project for this job"): the role answered when it was not; with projects
      // ready, the role asked again (the person picks: nothing is written until the thread is complete)
      if (Array.isArray(opts.jobs) && opts.jobs.length) jobs = opts.jobs.slice(0, 3);
      if (opts.role) {
        if (s.phase === "intake" && !s.status.role) { const t = T.answer(s, "role", opts.role); if (!t.error) s = t; }
        else if (s.phase === "ready" && s.answers.role && s.answers.role.id !== opts.role) { const t = reopen(s, "role", tdeps()); if (t) s = t; }
      }
      save();
      const L = C();
      const shots = D.flags().shots;
      el.innerHTML = `<div class="ic" id="ic">
          <h1 class="sr-only" id="ic-h">${esc(L.title)}</h1>
          <div class="thread ic-thread"><div class="thread-log" id="ic-log" role="log" aria-live="polite" aria-labelledby="ic-h"></div></div>
          <form class="composer ic-composer" id="ic-form" novalidate hidden><p class="composer-hint ic-err" id="ic-err" role="alert" hidden></p><label class="sr-only" id="ic-lab" for="ic-q"></label><div class="composer-row"><button type="submit" class="btn primary composer-send" id="ic-send"></button></div></form>
          <input type="file" id="ic-file-resume" accept=".pdf,.docx,.txt,.md${shots ? "," + D.shotAccept() : ""}" hidden tabindex="-1">
          <input type="file" id="ic-file-x" accept=".pdf,.docx,.txt,.md${shots ? "," + D.shotAccept() : ""}" multiple hidden tabindex="-1">
          <input type="file" id="ic-file-shot" accept="${esc(D.shotAccept())}" hidden tabindex="-1">
        </div>`;
      root = el.querySelector("#ic");
      wire();
      lastCur = null;
      draw(); lastCur = T.view(s).current;
      kick();
      resume();
      // the question asked now in view: a deep link's step, else the last message
      const now = root.querySelector(".ic-now") || root.querySelector("#ic-log > :last-child");
      if (now && (step || Object.keys(s.status).length)) now.scrollIntoView({ block: "center" });
      // arrived with the focus nowhere (the door's "Get my three projects" by Enter, a link): the question asked now
      if (!document.activeElement || document.activeElement === document.body) focusNext(T.view(s));
      return root;
    }
    return {
      mount,
      state: () => { if (!s) load(); else s = again(s); return s; },
      ready: () => { if (!s) load(); return s.phase === "ready"; },
      // a ready thread whose answers changed outside the chat (the answers' sidebar, IntakeThread.amend): kept as given
      replace: next => { if (!next || next.phase !== "ready") return false; s = next; save(); return true; },
      // a kept thread that is not ready while projects exist (the answers' sidebar): the thread made from them (app.js
      // chatSeed) in its place, when it reads as ready; nothing runs, nothing is written
      adopt: raw => { const t = T.create(tdeps(), raw); if (t.phase !== "ready") return false; life++; running = false; s = t; at = null; save(); return true; },
      forget: () => { life++; s = null; at = null; co = null; jobs = []; running = false; recAsked = null; },
    };
  }

  return { create, STEP_OF, keys, reopen, setup, research, sentNone, spelled, typedCompanies, readingHtml, companyMatches, companyText, writingHtml, itemHtml, controlHtml };
});
