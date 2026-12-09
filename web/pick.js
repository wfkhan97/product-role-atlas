/* Pick: one searchable select for every screen that lets a person choose a role, a company, a professor or a field.
   A text box that filters a list as you type, with the whole list a click away (the ▾ button or a click in the box;
   focus alone never opens it), so it works both as a drop-down and as a search. Keyboard: ↓ ↑ move, Enter picks, Esc closes; typing the
   full label and leaving the box also picks. A classic script (window.Pick) loaded before the screens; the pure
   part `filter` loads in node for tests/web/pick.test.mjs.
   Pick.mount(el, { options: [{ value, label, hint?, alias?, group? }], value, placeholder, label (aria-label), allowEmpty,
   onChange(value, option) }) draws into el and returns { get(), set(value), focus(), destroy() }; focus() puts the
   caret in the box (a screen hands focus back after a redraw). The list is a named listbox (the label, else the
   input's own name) wired to the box by aria-controls and aria-activedescendant; rows that are not options are
   presentation. Two options with the same
   label are told apart in the label itself by their hint ("Product Marketing Manager (Marketing)"; `distinct`).
   opts.help (optional) fills the empty list when nothing matches: the closest options (`closest`) and a few notes.
   opts.free (optional, 2026-12-05, Who to meet's Company box): { label: text => string, pick(text), max } lets a text
   that matches no option be picked as it is: the list leads with one option, label(text) ("Use “Trader Joes”"),
   active, so Enter picks it; a click picks it too, and pick(text) gets the text (`freeText`). The box then shows the
   text; the screen redraws. Without opts.free a mount behaves as before.
   opts.more (optional, 2026-12-08, COMPANY_DIRECTORY_ENABLED: Who to meet's Company box, with opts.free):
   text => [{ label, hint, text }] adds rows after the list's own while something is typed (the company directory's,
   web/cobox.js); a row whose label the list already shows is left out unless its hint tells it apart (`withMore`).
   Such a row is taken only when the person marks it with the arrows or presses it, and is taken as a free text
   (opts.free.pick(text)): Enter with nothing marked, "the one option" and "the label typed in full" read the list's
   own rows alone, as before. handle.refresh() draws an open list again (the directory landed), the marked row kept
   marked where it now stands (`remark`), or none marked when it is gone.
   Styles: `.pick` in style.css. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Pick = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim();
  // the options whose label (or hint, or alias: a name the option is also known by and never shows, such as a role's
  // source label "FP&A Manager" for "FP&A") holds every word typed; "" gives every option. The order: the label (or
  // alias) typed in full first, then a label that starts with all that was typed ("product manager" puts Product
  // Manager before Product Marketing Manager), then one that starts with the first word, then the rest; ties keep the
  // list's order.
  // A group option (`group: true`, such as a sector in Who to meet's Company box) stands for many options: it is never
  // in the list until something is typed, it is found only when each word typed starts a word of its label or alias
  // (two letters at least in all: "pe" finds Private equity, "f" finds none), and the groups found lead the list.
  function filter(options, q) {
    const words = norm(q).split(" ").filter(Boolean);
    if (!words.length) return options.filter(o => !o.group);
    const typed = words.join(" ");
    const hit = o => { const l = norm(o.label), h = norm(o.hint), a = norm(o.alias); return words.every(w => l.includes(w) || h.includes(w) || a.includes(w)); };
    const groupHit = o => { const ws = (norm(o.label) + " " + norm(o.alias)).split(" "); return typed.length >= 2 && words.every(w => ws.some(t => t.startsWith(w))); };
    const rank = o => { const l = norm(o.label), a = norm(o.alias); return l === typed || a === typed ? 0 : l.startsWith(typed) || (a && a.startsWith(typed)) ? 1 : l.startsWith(words[0]) ? 2 : 3; };
    return options.filter(o => o.group ? groupHit(o) : hit(o)).map((o, i) => [o, rank(o), i]).sort((a, b) => !!b[0].group - !!a[0].group || a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  }
  // two or more options with the same label: each says its hint in the label ("Product Marketing Manager (Marketing)")
  // and drops the hint, so the list never shows two rows that read the same; a label used once stays as it is
  function distinct(options) {
    const n = {};
    for (const o of options) { const k = norm(o.label); n[k] = (n[k] || 0) + 1; }
    return options.map(o => n[norm(o.label)] > 1 && o.hint ? { ...o, label: `${o.label} (${o.hint})`, hint: "" } : o);
  }
  // When nothing matches: the options closest to what was typed (the usability pass of 2026-11-06: "data" and "software"
  // found no role and said nothing more). A typed word of three letters or more hits a text when a word of the text
  // starts with it ("data" hits "data-driven"); the label (or alias) counts 3, the hint (the field) 2, each `about` line (a blurb,
  // a skill the option asks for) 1 divided by the number of options whose about lists that line, so a line every
  // option has ("Data-driven decision making") counts next to nothing. The best n with a score, ties in list order;
  // with none, the n options with the highest `lean` (a number the screen gives, e.g. how technical a role's asks
  // are), else [].
  function closest(options, q, n) {
    n = n || 3;
    const words = norm(q).split(" ").filter(w => w.length >= 3);
    const hits = (text, w) => norm(text).split(" ").some(t => t.startsWith(w));
    const lines = o => (o.about || []).map(norm).filter(Boolean);
    const count = {};
    for (const o of options) for (const l of new Set(lines(o))) count[l] = (count[l] || 0) + 1;
    const score = o => words.reduce((sum, w) => sum + (hits(o.label, w) || hits(o.alias, w) ? 3 : 0) + (hits(o.hint, w) ? 2 : 0) + [...new Set(lines(o))].filter(l => hits(l, w)).reduce((a, l) => a + 1 / count[l], 0), 0);
    const scored = options.map((o, i) => [o, words.length ? score(o) : 0, i]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
    if (scored.length) return scored.slice(0, n).map(x => x[0]);
    return options.map((o, i) => [o, Number(o.lean) || 0, i]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, n).map(x => x[0]);
  }
  // the text a free pick keeps: inner whitespace collapsed, trimmed, at most `max` characters (80); "" when nothing is
  // left or the text has no letter or digit (norm leaves nothing), which Pick never offers
  function freeText(t, max) {
    const s = String(t || "").replace(/\s+/g, " ").trim().slice(0, max || 80).trim();
    return norm(s) ? s : "";
  }
  // the rows opts.more adds after the shown ones, each { more: true, free: true } so it picks as a free text: a label
  // the shown rows hold is left out unless the row's hint (a same-named company's domain or ticker) tells it apart
  function withMore(shown, more) {
    const seen = new Set((shown || []).map(o => norm(o.label)));
    const out = [];
    for (const m of more || []) {
      if (!m || !m.text || !norm(m.label)) continue;
      const k = norm(m.label), kh = k + "|" + norm(m.hint);
      if ((!m.hint && seen.has(k)) || seen.has(kh)) continue;
      seen.add(k); seen.add(kh);
      out.push({ value: null, label: String(m.label), hint: m.hint || "", text: String(m.text), free: true, more: true });
    }
    return out;
  }
  // the marked row after the list was drawn again (refresh: the directory landed): the same row's new place, else -1, so
  // Enter never takes a row the person did not mark (a free row is the same by its text, a listed one by its value)
  function remark(was, shown) {
    if (!was) return -1;
    return (shown || []).findIndex(o => o === was || (!!o.free === !!was.free && !!o.more === !!was.more && (o.free ? o.text === was.text && o.label === was.label : o.value === was.value)));
  }
  const MAX = 60;
  let mounts = 0;
  function mount(el, opts) {
    opts = opts || {};
    const options = distinct((opts.options || []).map(o => typeof o === "string" ? { value: o, label: o } : o));
    const byValue = v => options.find(o => o.value === v) || null;
    let value = opts.value != null && byValue(opts.value) ? opts.value : "", open = false, active = -1, shown = [];
    const lid = `pick-${++mounts}`;
    el.classList.add("pick");
    el.innerHTML = `<input type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${lid}" autocomplete="off" spellcheck="false" placeholder="${esc(opts.placeholder || "")}"${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}><button type="button" class="pick-toggle" aria-label="Show the list" tabindex="-1">▾</button><ul class="pick-list" id="${lid}" role="listbox" tabindex="-1" hidden></ul>`;
    const input = el.querySelector("input"), list = el.querySelector("ul"), toggle = el.querySelector(".pick-toggle");
    // the listbox's name: the picker's label, else what names the input (a <label for>, an aria-label set by the screen)
    const name = opts.label || input.getAttribute("aria-label") || (input.labels && input.labels[0] ? input.labels[0].textContent.trim() : "") || opts.placeholder || "";
    if (name) list.setAttribute("aria-label", name);
    const labelOf = v => { const o = byValue(v); return o ? o.label : ""; };
    // the text in the box is the option's label, or its alias, in full
    const same = (o, t) => { const n = norm(t); return norm(o.label) === n || (!!o.alias && norm(o.alias) === n); };
    // help: { closest: n, lead, notes: [strings] } turns "No match." into a way on: the lead, the n closest options
    // (Pick.closest; they pick like any option) and the notes (what the list covers, what comes later)
    let suggesting = false;
    const F = opts.free && typeof opts.free.pick === "function" && typeof opts.free.label === "function" ? opts.free : null;
    const row = (o, i) => `<li role="option" id="${lid}-${i}" data-i="${i}" aria-selected="${!o.free && o.value === value}" class="${i === active ? "active" : ""}${!o.free && o.value === value ? " picked" : ""}${o.group ? " pick-group" : ""}${o.free && !o.more ? " pick-free" : ""}${o.more ? " pick-more" : ""}">${esc(o.label)}${o.hint ? ` <span class="pick-hint">${esc(o.hint)}</span>` : ""}</li>`;
    const draw = () => {
      shown = filter(options, open ? input.value : "").slice(0, MAX);
      if (opts.allowEmpty && !input.value) shown = [{ value: "", label: opts.emptyLabel || "—" }, ...shown];
      const H = opts.help;
      // a free text (opts.free): nothing matches, so the one option is the text itself, first and active; the closest
      // options (opts.help) follow under the lead, without the "No match." line
      const text = F && open && !shown.length ? freeText(input.value, F.max) : "";
      const moreOf = base => F && open && opts.more && input.value.trim() ? withMore(base, opts.more(input.value)).slice(0, 8) : [];
      if (text) {
        const near = H ? closest(options, input.value, H.closest || 3) : [];
        const more = moreOf(near);
        shown = [{ value: null, label: F.label(text), free: true, text }, ...more, ...near];
        suggesting = false;
        if (active < 0) active = 0;
        list.innerHTML = row(shown[0], 0) + more.map((o, i) => row(o, i + 1)).join("") + (near.length ? `<li class="pick-none" role="presentation">${esc(H.lead || "")}</li>${near.map((o, i) => row(o, i + 1 + more.length)).join("")}` : "");
        list.hidden = false; input.setAttribute("aria-expanded", "true");
        const li = list.querySelector(`li[data-i="${active}"]`);
        if (li) { input.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); }
        return;
      }
      suggesting = !shown.length && !!H;
      if (suggesting) shown = closest(options, input.value, H.closest || 3);
      else shown = [...shown, ...moreOf(shown)];
      // the "No match." row is presentation beside options; alone it is a disabled option, so the listbox is never empty
      const none = shown.length ? `role="presentation"` : `role="option" aria-disabled="true" aria-selected="false"`;
      list.innerHTML = suggesting
        ? `<li class="pick-none" ${none}>${esc(opts.noMatch || "No match.")}${shown.length && H.lead ? " " + esc(H.lead) : ""}</li>${shown.map(row).join("")}${(H.notes || []).map(t => `<li class="pick-note" role="presentation">${esc(t)}</li>`).join("")}`
        : shown.length ? shown.map(row).join("") : `<li class="pick-none" ${none}>${esc(opts.noMatch || "No match.")}</li>`;
      list.hidden = !open; input.setAttribute("aria-expanded", String(open));
      const li = open && active >= 0 ? list.querySelector(`li[data-i="${active}"]`) : null;
      if (li) { input.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
    };
    const show = () => { if (open) return; open = true; active = -1; draw(); };
    const hide = () => { if (!open) return; open = false; active = -1; input.value = labelOf(value); draw(); };
    const pick = v => { const o = byValue(v) || (v === "" && opts.allowEmpty ? { value: "", label: "" } : null); if (!o) { hide(); return; } const changed = o.value !== value; value = o.value; open = false; active = -1; input.value = o.label; draw(); if (changed && opts.onChange) opts.onChange(o.value, byValue(o.value)); };
    // the free option picked: the box keeps the text, the list closes, the screen hears it (and redraws)
    const pickFree = o => { open = false; active = -1; input.value = o.text; draw(); F.pick(o.text); };
    const choose = o => { if (o.free) pickFree(o); else pick(o.value); };
    // focus selects the text and nothing more: a screen or the guide handing focus back must not open the list
    input.addEventListener("focus", () => input.select());
    input.addEventListener("click", show);
    input.addEventListener("input", () => { open = true; active = -1; draw(); });
    input.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { e.preventDefault(); if (!open) show(); active = Math.min(active + 1, shown.length - 1); draw(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); draw(); }
      else if (e.key === "Enter") { e.preventDefault(); const own = shown.filter(x => !x.more); const o = active >= 0 ? shown[active] : suggesting ? null : own.length === 1 ? own[0] : own.find(x => same(x, input.value)); if (o) choose(o); else if (!suggesting) hide(); }
      else if (e.key === "Escape") { hide(); input.blur(); }
    });
    input.addEventListener("blur", () => setTimeout(() => { if (!el.contains(document.activeElement)) { const o = shown.find(x => !x.more && same(x, input.value)); if (o && o.value !== value) pick(o.value); else if (opts.allowEmpty && !input.value.trim() && value) pick(""); else hide(); } }, 120));
    list.addEventListener("mousedown", e => { const li = e.target.closest("li[data-i]"); if (!li) return; e.preventDefault(); choose(shown[+li.dataset.i]); input.blur(); });
    toggle.addEventListener("mousedown", e => { e.preventDefault(); if (open) { hide(); input.blur(); } else { input.value = ""; input.focus(); show(); } });
    const onDoc = e => { if (!el.contains(e.target)) hide(); };
    document.addEventListener("mousedown", onDoc);
    input.value = labelOf(value); draw();
    return { get: () => value, set(v) { value = byValue(v) ? v : ""; input.value = labelOf(value); draw(); }, focus() { input.focus({ preventScroll: true }); }, refresh() { if (!open) return; const was = active >= 0 ? shown[active] : null; draw(); if (was) { active = remark(was, shown); draw(); } }, input, destroy() { document.removeEventListener("mousedown", onDoc); el.innerHTML = ""; el.classList.remove("pick"); } };
  }
  return { filter, distinct, closest, freeText, withMore, remark, mount, norm };
});
