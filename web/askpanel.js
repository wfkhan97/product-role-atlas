/* Ask GradBuddy's button and panel (2026-12-04, the front door's step 5; the spec's section 4; behind
   CONFIG.ASK_ENABLED with the front door on: app.js askOn). Route only: one sentence goes to POST /api/ask, which
   answers words ({ screen, slots }); web/ask.js turns the words into ids with the site's own lists, and this file
   draws what the page itself knows about those ids. A classic script (window.AskPanel) loaded after ask.js and before
   app.js; the pure part loads in node for tests/web/askpanel.test.mjs.

   What is drawn. The card names the screen by the page's own name for it and each filter the address carries by the
   page's own words (the role's label from the role list, the company's name from the jobs file, the jobs screen's
   words for remote, sponsorship, new graduates and the level, Who to meet's words for the person). Nothing the model
   wrote is drawn as text but a slot's own words (the place, the search words and a word nothing matched), and those
   are escaped. This file keeps the sentence in the box and nowhere else: no storage, no address but the jobs search
   words of the fallback or of an answer that carries them. (With CONFIG.ASK_LOG_ENABLED on, app.js hands each step
   to Capture.askLog and passes the `note` line drawn under the box.)

     AskPanel.card(resolved, Copy)    { screen, name, chips: [{ slot, text }], href } for an answer with a screen, else null
     AskPanel.fallbackHref(text)      Browse jobs with the sentence in its search box (#/jobs?q=…)
     AskPanel.request(text, ctx, o)   the POST, given up after TIMEOUT_MS: { ok: true, answer } or { ok: false, status }
     AskPanel.cardHtml / outcomeHtml  the card, the fixed line of "none", the one action of an error (strings)
     AskPanel.mount(el, opts)         the box, the sentence, the outcome and the examples, wired (the browser only) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(() => require("./ask.js"), () => require("./jobs.js"));
  else root.AskPanel = factory(() => root.Ask, () => root.Jobs);
})(typeof self !== "undefined" ? self : this, function (A, J) {
  "use strict";
  const LIMIT = 200;
  // the function gives the model 4 s after its counts; the browser gives up a little after that
  const TIMEOUT_MS = 5000;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fill = (s, v) => String(s || "").replace(/\{(\w+)\}/g, (m, k) => v && v[k] != null ? String(v[k]) : m);
  // the filters each screen's address carries (web/ask.js href): a slot the address drops is not drawn
  const CARRIES = { jobs: ["role", "company", "place", "remote", "sponsor", "new_grad", "level", "q"], people: ["role", "who", "company"], classes: ["role"], roles: ["role"], projects: [], about: [] };

  // the page's own name for each screen
  function screenName(screen, Copy) {
    const B = Copy.map.front.bar;
    return { jobs: Copy.jobs.heading, projects: B.projects, people: B.network, classes: B.classes, roles: B.explore, about: Copy.you.heading }[screen] || "";
  }
  function card(r, Copy) {
    if (!r || !CARRIES[r.screen]) return null;
    const JB = Copy.jobs, keep = CARRIES[r.screen].filter(k => !(k === "company" && r.screen === "people" && r.who === "faculty"));
    const text = {
      role: () => r.role && r.role.label, company: () => r.company, place: () => r.place,
      remote: () => r.remote && JB.quick.remote, sponsor: () => r.sponsor && JB.quick.sponsor, new_grad: () => r.new_grad && JB.quick.grads,
      level: () => r.level && JB.levels[A().JOBS_LEVEL[r.level]], who: () => r.who && (Copy.network.types[r.who] || {}).label,
      q: () => r.q && fill(JB.quoted, { q: r.q }),
    };
    const chips = keep.map(slot => ({ slot, text: text[slot]() })).filter(c => typeof c.text === "string" && c.text);
    return { screen: r.screen, name: screenName(r.screen, Copy), chips, href: A().href(r) };
  }
  const fallbackHref = text => { const q = J().stateQuery({ q: String(text || "").trim().slice(0, LIMIT) }); return "#/jobs" + (q ? "?" + q : ""); };

  // the request: same origin, the sentence and the goal's labels; any failure (a status, a timeout, the network, an
  // answer that is not { screen }) is { ok: false }, which draws the fallback
  async function request(text, ctx, o = {}) {
    const doFetch = o.fetch || ((...a) => fetch(...a)), stop = new AbortController(), timer = setTimeout(() => stop.abort(), o.timeout || TIMEOUT_MS);
    const c = ctx || {}, body = { text: String(text || "").slice(0, LIMIT), ctx: {} };
    if (c.role) body.ctx.role = String(c.role); if (c.company) body.ctx.company = String(c.company);
    try {
      const r = await doFetch(o.url || "api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
      if (!r || !r.ok) return { ok: false, status: r ? r.status : 0 };
      const answer = await r.json().catch(() => null);
      return answer && typeof answer.screen === "string" ? { ok: true, answer } : { ok: false, status: r.status };
    } catch (e) { return { ok: false, status: e && e.name === "AbortError" ? 408 : 0 }; }
    finally { clearTimeout(timer); }
  }

  // ---------- the strings ----------
  const cardHtml = (c, K, id) => `<div class="ask-card" id="${id}-card">
      <p class="ask-card-lab small">${esc(K.card)}</p>
      <p class="ask-card-screen" id="${id}-screen">${esc(c.name)}</p>
      ${c.chips.length ? `<ul class="ask-chips" aria-label="${esc(K.filters)}">${c.chips.map(x => `<li class="ask-chip" data-slot="${esc(x.slot)}">${esc(x.text)}</li>`).join("")}</ul>` : ""}
      <div class="ask-card-acts"><a class="btn ask-go" id="${id}-go" href="${esc(c.href)}">${esc(K.go)}</a><button type="button" class="linkish link" id="${id}-redo">${esc(K.notMeant)}</button></div>
    </div>`;
  // what shows under the sentence: the card, the fixed line of "none", the error's one action, or the busy line
  function outcomeHtml(kind, o, K, id) {
    if (kind === "card") return cardHtml(o.card, K, id);
    if (kind === "none") return `<p class="ask-none" id="${id}-none">${esc(K.none)}</p>`;
    if (kind === "error") return `<div class="ask-fail" id="${id}-fail"><p class="small muted">${esc(K.failed)}</p><a class="btn ask-go" id="${id}-search" href="${esc(fallbackHref(o.text))}">${esc(K.fallback)}</a></div>`;
    if (kind === "busy") return `<p class="small muted ask-busy">${esc(K.busy)}</p>`;
    return "";
  }

  // ---------- the body, wired (the browser) ----------
  // opts: id (the prefix of every id), copy (Copy.map.front.ask), Copy (the whole table), label (the box's visible
  // label), send (the box's button), examples (shown at the start), note (a line under the box, the Ask log's: none
  // drawn without it), ask(text) → { ok, resolved } | { ok: false } (the request and the resolve, app.js; called once
  // per sentence sent), onShown(resolved), onGo(resolved, href), onRedo(resolved), onNone(resolved), onError(),
  // onFallback(). Only the latest sentence's outcome draws and calls back: an answer overtaken by a newer one does neither.
  function mount(el, opts) {
    const o = opts || {}, K = o.copy, id = o.id || "ask";
    let seq = 0, now = null;   // now: the resolved answer on screen
    el.innerHTML = `<p class="ask-said" id="${id}-said" hidden></p>
      <div class="ask-out" id="${id}-out" aria-live="polite"></div>
      <div class="ask-ex" id="${id}-ex"${o.examples === false ? " hidden" : ""}><p class="small muted m-0" id="${id}-ex-h">${esc(K.examplesLabel)}</p>
        <div class="ask-ex-list" role="group" aria-labelledby="${id}-ex-h">${K.examples.map((t, i) => `<button type="button" class="chip ask-ex-b" data-ask-ex="${i}">${esc(t)}</button>`).join("")}</div></div>
      <form class="ask-form" id="${id}-form" novalidate>
        <label class="ask-lab" for="${id}-q">${esc(o.label || K.label)}</label>
        <div class="ask-row"><input type="text" id="${id}-q" name="q" maxlength="${LIMIT}" autocomplete="off" enterkeyhint="go" placeholder="${esc(K.placeholder)}"${o.note ? ` aria-describedby="${id}-note"` : ""}><button type="submit" class="btn ask-send" id="${id}-send">${esc(o.send || K.send)}</button></div>
        ${o.note ? `<p class="small muted ask-note" id="${id}-note">${esc(o.note)}</p>` : ""}
      </form>`;
    const $ = s => el.querySelector(s), q = $(`#${id}-q`), out = $(`#${id}-out`), said = $(`#${id}-said`), ex = $(`#${id}-ex`), send = $(`#${id}-send`), form = $(`#${id}-form`);
    const show = (kind, x) => { out.innerHTML = outcomeHtml(kind, x || {}, K, id); };
    function draw(kind, x) {
      show(kind, x);
      ex.hidden = !(kind === "none" || kind === "empty");
      if (kind === "card") {
        const go = $(`#${id}-go`), redo = $(`#${id}-redo`);
        go.onclick = () => { if (o.onGo) o.onGo(now, go.getAttribute("href")); };
        redo.onclick = () => { const r = now; now = null; show(""); ex.hidden = false; said.hidden = true; q.focus(); if (o.onRedo) o.onRedo(r); };
      }
      if (kind === "error") { const s = $(`#${id}-search`); s.onclick = () => { if (o.onFallback) o.onFallback(s.getAttribute("href")); }; }
    }
    async function ask(raw) {
      const text = String(raw || "").trim().slice(0, LIMIT);
      if (!text) { q.focus(); return; }
      const mine = ++seq; now = null;
      said.hidden = false; said.innerHTML = `<span class="sr-only">${esc(K.you)} </span>${esc(text)}`;
      ex.hidden = true; send.disabled = true; el.setAttribute("aria-busy", "true"); show("busy");
      let res; try { res = await o.ask(text); } catch { res = { ok: false }; }
      if (mine !== seq || !el.isConnected) return;
      send.disabled = false; el.removeAttribute("aria-busy");
      if (!res || !res.ok) { draw("error", { text }); if (o.onError) o.onError(); return; }
      const c = res.resolved && res.resolved.screen !== "none" ? card(res.resolved, o.Copy) : null;
      if (!c || !c.href) { draw("none"); if (o.onNone) o.onNone(res.resolved || null); return; }
      now = res.resolved; draw("card", { card: c });
      if (o.onShown) o.onShown(now);
    }
    form.onsubmit = e => { e.preventDefault(); ask(q.value); };
    el.querySelectorAll("[data-ask-ex]").forEach(b => b.onclick = () => { q.value = K.examples[+b.dataset.askEx]; ask(q.value); });
    return { focus: () => q.focus(), ask, input: q };
  }

  return { LIMIT, TIMEOUT_MS, CARRIES, screenName, card, fallbackHref, request, cardHtml, outcomeHtml, mount, esc };
});
