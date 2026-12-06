/* Sidebar: what the right panel drawn by UI.sidebar does (2026-12-06). app.js has its own focus code for the side menu,
   the Ask panel and the feedback sheet (trapTab, sideOpen, askOpen), each tied to its own element and not callable from
   outside app.js; this is the one helper a new panel uses. A classic script (window.Sidebar) loaded after ui.js; the
   pure part loads in node for tests/web/sidebar.test.mjs.

   Beside the page (wider than 640 px) the panel is a non-modal dialog: the page stays usable, Tab leaves the panel as
   it leaves any region. At 640 px and under it covers the screen, so it is modal: aria-modal="true", a scrim behind
   it, Tab and Shift+Tab go round its own controls, and a press on the scrim closes it. A change of width while open
   switches between the two. Escape and its × (any [data-sidebar-close] inside) close it in both, and focus goes back
   to the control that opened it. Escape closes it with the focus back in the page too (a listener on the document while
   it is open), unless something else took that press first: another dialog's own Escape (the Ask panel stops it, the
   side menu and the bar's More prevent its default), an open <dialog> (the feedback sheet), or the focus inside
   another dialog. One press closes one thing. One panel is open at a time. The slide is a class (.open) on a transition that
   prefers-reduced-motion turns off (style.css).

     Sidebar.open(el, opener, opts)   show el (the <aside>), focus its [data-autofocus] or its heading. opener gets
                                      aria-expanded="true" when it has aria-controls. opts.onClose() runs once on close.
     Sidebar.close(opts)              close the open panel; opts.back false keeps focus where it is (a link that leaves).
     Sidebar.current()                the open panel's element, or null.
     Sidebar.nextFocus(list, at, shift)  pure: where Tab goes in a modal panel, or null to let the browser move.
     Sidebar.pageEscape(e, panel, active, modalOpen)  pure: whether an Escape that reached the document is the panel's.
     Sidebar.NARROW                   the media query under which the panel is modal. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Sidebar = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const NARROW = "(max-width: 640px)";
  const SLIDE_MS = 220;   // a little over --duration-base, then the panel is hidden
  const TAB_STOPS = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

  // the element Tab (or Shift+Tab) should land on, given the panel's tab stops in order and the focused element;
  // null where the browser's own move stays inside
  function nextFocus(list, at, shift) {
    if (!list || !list.length) return null;
    const first = list[0], last = list[list.length - 1];
    if (list.indexOf(at) < 0) return shift ? last : first;
    if (shift && at === first) return last;
    if (!shift && at === last) return first;
    return null;
  }

  // an Escape that bubbled to the document closes the open panel unless another dialog handled it (its default
  // prevented), a <dialog> is open, or the focus is inside another dialog
  function pageEscape(e, panel, active, modalOpen) {
    if (!e || e.key !== "Escape" || e.defaultPrevented || modalOpen) return false;
    const other = active && active.closest ? active.closest('[role="dialog"], dialog, [aria-modal="true"]') : null;
    return !other || other === panel;
  }

  const mq = q => { try { return typeof window !== "undefined" && window.matchMedia ? window.matchMedia(q) : null; } catch { return null; } };
  const narrow = () => { const m = mq(NARROW); return !!(m && m.matches); };
  const calm = () => { const m = mq("(prefers-reduced-motion: reduce)"); return !!(m && m.matches); };
  const shown = el => !el.disabled && !el.hidden && (!el.getClientRects || el.getClientRects().length > 0);

  let cur = null;   // { el, opener, opts, onKey, onDocKey, onClick, m, onMq }

  function scrim() {
    let s = document.getElementById("sidebar-scrim");
    if (!s) { s = document.createElement("div"); s.id = "sidebar-scrim"; s.className = "sidebar-scrim"; s.hidden = true; document.body.append(s); }
    return s;
  }
  // modal or not, for the width now
  function sync() {
    if (!cur) return;
    const n = narrow();
    cur.el.setAttribute("aria-modal", String(n));
    scrim().hidden = !n;
    document.documentElement.classList.toggle("sidebar-lock", n);
  }
  function focusIn(el) {
    const t = el.querySelector("[data-autofocus]") || el.querySelector(".sidebar-title") || el;
    if (t && t.focus) t.focus();
  }

  function open(el, opener, opts) {
    if (!el) return;
    if (cur && cur.el === el) { focusIn(el); return; }
    if (cur) close({ back: false });
    const o = opts || {};
    cur = { el, opener: opener || document.activeElement || null, opts: o };
    cur.onKey = e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== "Tab" || el.getAttribute("aria-modal") !== "true") return;
      const to = nextFocus([...el.querySelectorAll(TAB_STOPS)].filter(shown), document.activeElement, e.shiftKey);
      if (to) { e.preventDefault(); to.focus(); }
    };
    cur.onDocKey = e => {
      if (!cur || cur.el !== el) return;
      const modal = !!(document.querySelector && document.querySelector("dialog[open]"));
      if (pageEscape(e, el, document.activeElement, modal)) { e.preventDefault(); close(); }
    };
    cur.onClick = e => { if (e.target && e.target.closest && e.target.closest("[data-sidebar-close]")) close(); };
    el.addEventListener("keydown", cur.onKey);
    el.addEventListener("click", cur.onClick);
    if (document.addEventListener) document.addEventListener("keydown", cur.onDocKey);
    scrim().onclick = () => close();
    cur.m = mq(NARROW);
    if (cur.m && cur.m.addEventListener) { cur.onMq = () => sync(); cur.m.addEventListener("change", cur.onMq); }
    if (cur.opener && cur.opener.setAttribute && cur.opener.hasAttribute && cur.opener.hasAttribute("aria-controls")) cur.opener.setAttribute("aria-expanded", "true");
    el.hidden = false;
    sync();
    // one frame with the panel shown off to the right, then it slides in
    const slide = () => { if (cur && cur.el === el) el.classList.add("open"); };
    if (calm() || typeof requestAnimationFrame !== "function") slide(); else requestAnimationFrame(slide);
    focusIn(el);
  }

  function close(opts) {
    if (!cur) return;
    const { el, opener, opts: o, onKey, onDocKey, onClick, m, onMq } = cur, back = !opts || opts.back !== false;
    cur = null;
    el.removeEventListener("keydown", onKey);
    if (document.removeEventListener) document.removeEventListener("keydown", onDocKey);
    el.removeEventListener("click", onClick);
    if (m && onMq && m.removeEventListener) m.removeEventListener("change", onMq);
    el.setAttribute("aria-modal", "false");
    const s = document.getElementById("sidebar-scrim"); if (s) { s.hidden = true; s.onclick = null; }
    document.documentElement.classList.remove("sidebar-lock");
    el.classList.remove("open");
    const hide = () => { if (!el.classList.contains("open")) el.hidden = true; };
    if (calm()) hide(); else setTimeout(hide, SLIDE_MS);
    if (opener && opener.setAttribute && opener.hasAttribute && opener.hasAttribute("aria-controls")) opener.setAttribute("aria-expanded", "false");
    if (back && opener && opener.focus && opener.isConnected !== false) opener.focus();
    if (o.onClose) o.onClose();
  }

  const current = () => (cur ? cur.el : null);

  return { NARROW, SLIDE_MS, nextFocus, pageEscape, open, close, current };
});
