/* RoleSearch (2026-12-02): the one role search that adds a role to a short list of picks. Recommended for you's
   "Roles you're aiming for" (you.aim), the open flow's roles step (#/map/find/roles) and the signed-in start screen's
   first step (#/map/start) all draw it. A text box with a listbox under it, the combobox pattern: the box owns the
   list (aria-controls, aria-expanded, aria-activedescendant), the first hit that can be picked is marked from the
   start, ↓ ↑ move the mark (and wrap), Enter adds the marked role, Escape empties the box, a click adds a role.
   Each hit is a role the person has not picked yet. The order (hits): the roles whose name, old name (label0, as
   `alias`) or field holds every typed word, ranked as web/pick.js ranks (the name typed in full first, then a name
   that starts with it, then one that starts with the first word, then one that holds it, then the rest); then, when
   places are left, the roles whose postings carry a title with every typed word ("financial analyst" finds Corporate
   Finance and FP&A), most postings first, each with the title most of them carry. The posting titles are Find jobs'
   file (data/jobs_open.json), asked through Jobs.client's `titles` message (web/jobs.js titleCounts) only when the
   names leave places, so the search answers at once by name and adds the title hits when they come.
   A classic script (window.RoleSearch) loaded before app.js; the pure part (hits) loads in node for
   tests/web/rolesearch.test.mjs.
   RoleSearch.mount(el, { roles: [{ id, label, name?, alias?, field, fieldLabel }], picked(): ids, field(): id or null
   (only that field's roles), disabled(role): a reason or null (shown, not pickable), titles(q): a promise of
   titleCounts or null, onPick(id), onInput(q), value, id (the box's id), placeholder, label, none, fromTitle (a
   template with {title}), full (the box disabled) }) draws into el and returns { focus(), destroy() }. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RoleSearch = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MAX = 6;
  // a role found by its postings' titles needs this many of them, so one stray title does not offer a role
  const TITLE_MIN = 3;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fill = (s, v) => String(s || "").replace(/\{(\w+)\}/g, (m, k) => v && v[k] != null ? String(v[k]) : m);
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim();

  // The hits for q: [{ ...role, title }] where title is null for a role found by its name, else the posting title that
  // found it. opts: picked (ids left out), field (only that field), titles ({ roleId: { n, title } } for q, or null),
  // max (MAX).
  function hits(roles, q, opts = {}) {
    const words = norm(q).split(" ").filter(Boolean); if (!words.length) return [];
    const typed = words.join(" "), mine = new Set(opts.picked || []), field = opts.field || null, max = opts.max || MAX;
    const open = (roles || []).filter(r => !mine.has(r.id) && (!field || r.field === field));
    const hit = r => { const l = norm(r.label), f = norm(r.fieldLabel), a = norm(r.alias); return words.every(w => l.includes(w) || f.includes(w) || a.includes(w)); };
    const rank = r => { const l = norm(r.label), a = norm(r.alias); return l === typed || a === typed ? 0 : l.startsWith(typed) ? 1 : l.startsWith(words[0]) ? 2 : l.includes(typed) ? 3 : 4; };
    const byName = open.filter(hit).map((r, i) => [r, rank(r), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => ({ ...x[0], title: null })).slice(0, max);
    const T = opts.titles || null;
    if (!T || byName.length >= max) return byName;
    // two roles that read the same (one name in two sets, as Product Manager): the one with more postings stays
    const shownAs = r => norm(r.name || r.label);
    const named = new Set(byName.map(r => r.id)), seen = new Set(byName.map(shownAs));
    const byTitle = open.filter(r => !named.has(r.id) && T[r.id] && T[r.id].n >= TITLE_MIN).map((r, i) => [r, T[r.id].n, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
    const out = byName.slice();
    for (const [r] of byTitle) {
      if (out.length >= max) break;
      if (seen.has(shownAs(r))) continue;
      seen.add(shownAs(r)); out.push({ ...r, title: T[r.id].title });
    }
    return out;
  }

  let mounts = 0;
  function mount(el, opts) {
    const o = opts || {}, n = ++mounts, id = o.id || `rs-${n}`, lid = `${id}-list`;
    const s = { q: String(o.value || ""), hi: 0, titles: null, titlesFor: null, ask: 0 };
    const picked = () => (o.picked ? o.picked() : []) || [];
    const reason = r => (o.disabled ? o.disabled(r) : null) || null;
    el.innerHTML = `<input type="search" id="${esc(id)}" role="combobox" aria-expanded="false" aria-controls="${esc(lid)}" aria-autocomplete="list" autocomplete="off" spellcheck="false" value="${esc(s.q)}" placeholder="${esc(o.placeholder || "")}"${o.label ? ` aria-label="${esc(o.label)}"` : ""}${o.full ? " disabled" : ""}><div class="rs-hits" id="${esc(id)}-hits"></div>`;
    const input = el.querySelector("input"), box = el.querySelector(".rs-hits");
    const now = () => hits(o.roles, s.q, { picked: picked(), field: o.field ? o.field() : null, titles: s.titlesFor === s.q ? s.titles : null });
    // the index of the first hit at or after i (going `step`) that can be picked, wrapping; -1 when none can
    const pickable = (h, i, step) => { for (let k = 0; k < h.length; k++) { const j = ((i + k * step) % h.length + h.length) % h.length; if (!reason(h[j])) return j; } return -1; };
    let shown = [];
    const draw = () => {
      shown = now();
      const typed = !!s.q.trim();
      if (s.hi >= shown.length || s.hi < 0 || (shown[s.hi] && reason(shown[s.hi]))) s.hi = pickable(shown, Math.max(0, Math.min(s.hi, shown.length - 1)), 1);
      box.innerHTML = !typed ? "" : shown.length
        ? `<ul class="rs-list" id="${esc(lid)}" role="listbox"${o.label ? ` aria-label="${esc(o.label)}"` : ""}>${shown.map((r, i) => {
          const why = reason(r), name = r.name || r.label, on = i === s.hi;
          const hint = r.title ? fill(o.fromTitle || "{title}", { title: r.title }) : r.name && r.name !== r.label ? "" : r.fieldLabel || "";
          return `<li role="option" id="${esc(lid)}-${i}" data-add="${esc(r.id)}" aria-selected="${on}"${why ? ` aria-disabled="true" title="${esc(why)}"` : ""} class="rs-opt${on ? " active" : ""}">${esc(name)}${hint ? ` <span class="small muted">${esc(hint)}</span>` : ""}</li>`;
        }).join("")}</ul>`
        : `<p class="small muted rs-none" role="status">${esc(o.none || "")}</p>`;
      const has = typed && shown.length > 0;
      input.setAttribute("aria-expanded", String(has));
      if (has && s.hi >= 0) input.setAttribute("aria-activedescendant", `${lid}-${s.hi}`); else input.removeAttribute("aria-activedescendant");
      const on = has && s.hi >= 0 ? box.querySelector(`#${CSS.escape(lid)}-${s.hi}`) : null;
      if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
    };
    // the titles, asked only when the names leave places; a later question wins
    const askTitles = () => {
      const q = s.q; if (!o.titles || !q.trim() || s.titlesFor === q) return;
      if (hits(o.roles, q, { picked: picked(), field: o.field ? o.field() : null }).length >= MAX) return;
      const t = ++s.ask;
      Promise.resolve().then(() => o.titles(q)).then(c => { if (t !== s.ask || q !== s.q) return; s.titles = c || null; s.titlesFor = q; draw(); }).catch(e => { if (typeof console !== "undefined") console.error(e); });
    };
    const add = r => { if (!r || reason(r)) return; s.q = ""; input.value = ""; s.hi = 0; if (o.onInput) o.onInput(""); if (o.onPick) o.onPick(r.id); };
    input.addEventListener("input", () => { s.q = input.value; s.hi = 0; if (o.onInput) o.onInput(s.q); draw(); askTitles(); });
    input.addEventListener("keydown", e => {
      const h = s.q.trim() ? shown : [];
      if (e.key === "Enter") { e.preventDefault(); if (s.hi >= 0) add(h[s.hi]); }
      else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && h.length) {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1, j = pickable(h, (s.hi < 0 ? (step > 0 ? 0 : h.length - 1) : s.hi + step), step);
        if (j >= 0) { s.hi = j; draw(); }
      }
      else if (e.key === "Escape" && s.q) { e.preventDefault(); s.q = ""; input.value = ""; s.hi = 0; if (o.onInput) o.onInput(""); draw(); }
    });
    // a press on an option adds it; mousedown keeps the focus in the box
    box.addEventListener("mousedown", e => { if (e.target.closest("li[data-add]")) e.preventDefault(); });
    box.addEventListener("click", e => { const li = e.target.closest("li[data-add]"); if (!li) return; add(shown.find(r => r.id === li.dataset.add)); });
    draw(); askTitles();
    return { focus() { input.focus({ preventScroll: true }); }, destroy() { el.innerHTML = ""; } };
  }
  return { hits, mount, norm, MAX, TITLE_MIN };
});
