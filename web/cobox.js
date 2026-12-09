/* CoBox (2026-12-08, CONFIG.COMPANY_DIRECTORY_ENABLED): the one type-ahead of every box where a person types a company,
   the companies step's type-ahead of 2026-12-07 (COMPANY_TYPEAHEAD_ENABLED, once inside intake_chat.js) made shared.
   A classic script (window.CoBox) loaded after companies.js and ui.js; the pure part loads in node for
   tests/web/cobox.test.mjs.

   The box is a combobox over a listbox: ↓ ↑ move the mark, Enter takes the marked company, Escape closes the list and
   keeps the text, Tab leaves the list closed; a press (a click, a tap) on an option takes it. A suggestion is taken
   only when the person picks it: with nothing marked, Enter is the screen's own (the text as typed: free typing always
   wins, "book of the month" and "trader joes" are kept as typed). The box keeps the focus while an option is pressed.

   The suggestions: the screen's own companies first (`local`: the role's postings, Find jobs' file), as the screen
   orders them, then the company directory's rows (web/companies.js; data/companies.json, loaded on the box's first
   focus, never at page load, never blocking a keystroke; a failed load leaves the screen's own list, as before), each
   company once, eight at most. A directory row that is the same company as a screen's own (its name or its jobs
   file's spelling) is not shown twice.

   Same-named companies (Glow, Eon, Mosaic, First Bancorp): the directory's rows whose bare names collide carry a hint
   (a domain or a ticker), shown beside the name in the list (on the screen's own row too, when its directory twin has
   one). What a pick keeps (`keep`) tells them apart: the jobs file's spelling for a row with postings (what every
   lookup of postings keys on), the bare name for any other row, and "Name (hint)" for a same-named row with no
   postings, so it is never read as its namesake. A screen sends a company's name (`nameOf`, with the list of such
   kept strings the screen holds) and shows the name on a chip (`label`), with the hint only where two picked
   companies would read the same.

     CoBox.suggest({ local, index, text, picked, max, exclude })  -> [{ name, keep, hint, local, postings }]
                                             exclude: names a screen lists itself (Who to meet's Company box): a
                                             directory row that is one of them is left out, and they take no place
     CoBox.keepOf(row)                       what a picked directory row keeps (see above)
     CoBox.hinted(item)                      true when the kept string carries the hint ("Name (hint)")
     CoBox.nameOf(kept, hinted)              the name a kept string stands for (`hinted`: the screen's "Name (hint)" list)
     CoBox.label(kept, all, hinted)          a chip's words: the name, or the kept string where two names clash
     CoBox.spell(text, names)                the name of names the text is, whole (any case), else null
     CoBox.sendTarget(target, hinted)        the target with each company by the words the writer reads (label)
     CoBox.key(s)                            a company's name as one key (Companies.bare(Companies.norm(s)))
     CoBox.attach(input, opts)               the browser half: the box as a combobox; returns { update, close, destroy, items }
       opts: list (the listbox's id), optId (an option's id prefix; default `${list}-o`), listCls, optCls (classes of
       the screen's own beside cobox-list / cobox-opt), label (the listbox's name), mount (where the listbox goes;
       default the input's parent), local(text) -> [names], picked() -> [kept], index() -> the directory or null,
       load() -> a promise (the directory's load, asked on the first focus), busy() -> true while the screen takes
       no pick, onPick(item, how: "key" | "press"), max (8). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./companies.js"));
  else root.CoBox = factory(root.Companies);
})(typeof self !== "undefined" ? self : this, function (Companies) {
  "use strict";
  const MAX = 8;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const key = s => Companies.bare(Companies.norm(s));
  const keepOf = r => r.hint && !r.postings ? `${r.name} (${r.hint})` : r.postings && r.jobsName ? r.jobsName : r.name;
  const hinted = it => !!(it && it.hint && it.keep !== it.name && it.keep === `${it.name} (${it.hint})`);
  const nameOf = (k, list) => (list || []).includes(k) ? String(k).replace(/ \([^()]*\)$/, "") : String(k == null ? "" : k);
  function label(k, all, list) {
    const n = nameOf(k, list);
    return (all || []).some(x => x !== k && key(nameOf(x, list)) === key(n)) ? String(k) : n;
  }

  // the spelling in names of the company typed whole (CoBox.key: case, marks, a leading "the" and trailing legal words
  // aside), else null: never a part of a name, never a same-named company kept with its hint ("Glow (glowing.com)")
  function spell(text, names) {
    const k = key(text); if (!k) return null;
    return (names || []).find(n => key(n) === k) || null;
  }
  // the target as the writer reads it (writeOpen): each company by its words (label: the name, or the kept string where
  // two companies sent would read the same), so a same-named pair stays two and the target is never dropped; a copy
  function sendTarget(t, list) {
    if (!t || typeof t !== "object") return t;
    const all = (Array.isArray(t.companies) && t.companies.length ? t.companies : [t]).map(c => c.company);
    const out = { ...t, company: label(t.company, all, list) };
    if (Array.isArray(t.companies)) out.companies = t.companies.map(c => ({ ...c, company: label(c.company, all, list) }));
    return out;
  }
  function suggest(o) {
    const opt = o || {}, max = Math.max(0, Math.min(MAX, opt.max == null ? MAX : Number(opt.max) || 0));
    const text = String(opt.text == null ? "" : opt.text);
    if (!text.trim() || !max) return [];
    const have = new Set((opt.picked || []).map(key));
    const exclude = (opt.exclude || []).map(String);
    const out = [];
    for (const n of opt.local || []) {
      const k = key(n);
      if (!k || have.has(k) || out.some(x => key(x.keep) === k)) continue;
      if (out.length >= max) break;
      out.push({ name: String(n), keep: String(n), hint: null, local: true, postings: true });
    }
    if (opt.index) {
      for (const r of Companies.search(opt.index, text, { limit: MAX })) {
        const k = keepOf(r);
        if (have.has(key(k))) continue;
        // the same company as one of the screen's own: its jobs file's spelling, or the bare name of a row that no
        // other company shares; a same-named twin with postings lends its hint to the screen's row
        const same = n => (r.postings && key(n) === key(r.jobsName)) || (!r.hint && key(n) === key(r.name));
        const twin = out.find(x => x.local && same(x.name));
        if (twin) { if (r.hint && r.postings && !twin.hint) twin.hint = r.hint; continue; }
        if (exclude.some(same)) continue;
        if (out.some(x => key(x.keep) === key(k))) continue;
        if (out.length >= max) continue;
        out.push({ name: r.name, keep: k, hint: r.hint || null, local: false, postings: !!r.postings });
      }
    }
    return out;
  }

  // ---------- the browser half ----------
  function attach(input, o) {
    if (!input) return null;
    if (input._cobox) return input._cobox;
    const opts = o || {}, doc = input.ownerDocument, lid = opts.list || "cobox-list", oid = opts.optId || `${lid}-o`;
    let items = [], active = -1, lb = null, asked = false;
    const list = () => {
      if (lb && lb.isConnected) return lb;
      const old = doc.getElementById(lid); if (old) old.remove();   // a box drawn anew leaves no list of the old one
      lb = doc.createElement("ul");
      lb.id = lid; lb.className = ["cobox-list", opts.listCls].filter(Boolean).join(" ");
      lb.setAttribute("role", "listbox"); if (opts.label) lb.setAttribute("aria-label", opts.label);
      lb.hidden = true;
      lb.addEventListener("mousedown", e => e.preventDefault());   // the box keeps the focus
      lb.addEventListener("click", e => { const li = e.target.closest("[data-i]"); if (li) take(+li.dataset.i, "press"); });
      (opts.mount || input.parentElement).appendChild(lb);
      return lb;
    };
    input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list");
    list();   // the listbox exists (hidden) before the box points at it
    input.setAttribute("aria-controls", lid); input.setAttribute("aria-expanded", "false");
    function render() {
      const l = list();
      l.innerHTML = items.map((it, i) => `<li role="option" id="${esc(oid + i)}" class="${["cobox-opt", opts.optCls, i === active ? "active" : ""].filter(Boolean).join(" ")}" aria-selected="${i === active}" data-i="${i}" data-co="${esc(it.keep)}">${esc(it.name)}${it.hint ? ` <span class="cobox-hint">${esc(it.hint)}</span>` : ""}</li>`).join("");
      l.hidden = !items.length;
      input.setAttribute("aria-expanded", String(items.length > 0));
      if (items.length && active >= 0) {
        input.setAttribute("aria-activedescendant", oid + active);
        const a = l.querySelector(".active"); if (a && a.scrollIntoView) a.scrollIntoView({ block: "nearest" });
      } else input.removeAttribute("aria-activedescendant");
    }
    function update() {
      const t = input.value;
      items = t.trim() ? suggest({ local: opts.local ? opts.local(t) || [] : [], index: opts.index ? opts.index() : null, text: t, picked: opts.picked ? opts.picked() : [], max: opts.max }) : [];
      active = -1; render();
    }
    function close() { if (items.length || active >= 0) { items = []; active = -1; render(); } }
    function take(i, how) {
      const it = items[i]; if (!it || (opts.busy && opts.busy())) return;
      items = []; active = -1; render();
      if (opts.onPick) opts.onPick(it, how);
    }
    const onInput = () => update();
    // the directory on the first focus: the list is drawn again when it lands, unless a mark is being moved
    const onFocus = () => {
      if (asked || !opts.load) return;
      asked = true;
      Promise.resolve().then(opts.load).then(() => { if (input.isConnected && doc.activeElement === input && input.value.trim() && active < 0) update(); }, () => { asked = false; });
    };
    const onKey = e => {
      if (e.isComposing) return;
      const arrow = e.key === "ArrowDown" || e.key === "ArrowUp";
      if (arrow && !items.length && input.value.trim()) update();
      const m = items.length;
      if (m && arrow) { e.preventDefault(); active = e.key === "ArrowDown" ? (active + 1) % m : active <= 0 ? m - 1 : active - 1; render(); return; }
      if (m && e.key === "Enter" && active >= 0) { e.preventDefault(); e.stopImmediatePropagation(); take(active, "key"); return; }
      if (m && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
      if (e.key === "Tab" || e.key === "Enter") close();   // Enter with nothing marked: the screen takes the text as typed
    };
    const onOut = e => { if (!(e.relatedTarget && lb && lb.contains(e.relatedTarget))) close(); };
    input.addEventListener("input", onInput); input.addEventListener("focus", onFocus); input.addEventListener("keydown", onKey); input.addEventListener("focusout", onOut);
    if (doc.activeElement === input) onFocus();
    const api = {
      update, close, items: () => items.slice(),
      destroy() {
        input.removeEventListener("input", onInput); input.removeEventListener("focus", onFocus); input.removeEventListener("keydown", onKey); input.removeEventListener("focusout", onOut);
        for (const a of ["role", "aria-autocomplete", "aria-expanded", "aria-controls", "aria-activedescendant"]) input.removeAttribute(a);
        if (lb) lb.remove();
        lb = null; delete input._cobox;
      },
    };
    input._cobox = api;
    return api;
  }

  return { MAX, suggest, spell, sendTarget, keepOf, hinted, nameOf, label, key, attach };
});
