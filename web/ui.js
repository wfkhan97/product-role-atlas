/* UI: the site's shared components as render helpers. Each returns an HTML string for a template literal, the way
   every screen draws, and each has one set of classes in style.css (the "components" rules). A screen that needs a
   button, a chip, a callout or a field asks here instead of writing the markup and a rule of its own, so the same
   thing looks and answers the same on every screen. A classic script (window.UI) loaded before the screens; the
   whole file is pure and loads in node for tests/web/ui.test.mjs.

   UI.cx(...parts)                  class names joined: strings, arrays, and { name: condition } objects; falsy parts drop.
   UI.attrs({ name: value })        attributes escaped; true gives the bare name, false / null / undefined drop it.
   UI.btn(label, opts)              .btn. opts: kind "primary" | "quiet" (default the outline), size "sm" | "lg",
                                    href (draws an <a>), id, type (default "button"), disabled, cls, attrs, html (label is HTML).
   UI.linkBtn(label, opts)          a sentence's link that is a button: .linkish.link. opts: id, muted, cls, attrs.
   UI.close(label, opts)            the × of a panel, a drawer, a dialog. label is its aria-label. opts: id, cls, attrs.
   UI.chip(label, opts)             .chip. opts: on, pressed (true | false: a toggle with aria-pressed), count, href,
                                    remove (the aria-label of its ×: a picked thing that can be dropped), id, cls, attrs.
   UI.pill(label, tone)             a small rounded label: tone "green" (default) | "blue" | "amber" | "neutral".
   UI.eyebrow(label, tag)           the small mono label over a group. tag default "p".
   UI.spinner()                     the one turning ring.
   UI.skel(...kinds)                a grey placeholder where content is on its way: a line, or with "box" a control.
                                    kinds: "w30" | "w50" | "w70" | "w90" (a line's width), "tall", "box", "btnw".
   UI.callout(opts)                 a tinted box that says something is happening or asks for one thing.
                                    opts: title, body (HTML), tone "green" (default) | "amber" | "plain", spinner, id, role, cls.
   UI.status(text, opts)            one line of outcome under a control. opts: tone "error" | "done" | "muted" (default),
                                    id, live (default "polite"; an error is role=alert), cls.
   UI.field(opts)                   a label over an input, a textarea or a select. opts: label, id, type (default "text";
                                    "textarea" | "select"), value, placeholder, options ([{ value, label }] for a select),
                                    size "lg", hint, attrs (on the control), cls.

   The chat family (the intake thread, the Ask panel's saved thread; mocks of 2026-12-06). Who speaks never rests on
   colour alone: GradBuddy's message is on the left with the robot's head, the person's on the right, and each opens
   with a visually hidden "GradBuddy:" / "You:" for a screen reader. Copy passes the words; the defaults are English.
   UI.bot(size, opts)               the robot's head (the same drawing as app.js robot(size, { head: true }), .fd-bot
                                    .fd-bot-sm), default 32. Decoration (aria-hidden); opts.label makes it an image with a name.
   UI.bubble(html, opts)            one message: .msg.bot (the robot, a card, the 6/12/12/12 corner) or .msg.me (right,
                                    tinted, 12/6/12/12). html is HTML: escape the person's own words with UI.esc.
                                    opts: from "bot" (default) | "me", title (bot: the question, a .msg-title line over html),
                                    who (the hidden prefix, default "GradBuddy:" / "You:"), change ({ label, aria, id, attrs }:
                                    the .msg-change button under a person's answer; aria must start with label), id, cls.
   UI.module(opts)                  a block of controls in a bot message: .msg-mod (a quiet box on the page's colour), or
                                    with fold a <details class="msg-mod fold"> whose summary is the link-coloured line with
                                    a ▸ / ▾ (the résumé's "Don't have it on this device?", the writing message's steps).
                                    opts: title, body (HTML), fold ({ summary, open }), id (a titled box is a group
                                    labelled by its title), cls.
   UI.steps(items, opts)            the steps of a long job: <ol class="steplines">, one .stepline per { text, state, label }.
                                    state "done" (✓, "Done") | "running" (a turning arc, "Now", aria-current="step") |
                                    "waiting" (an empty ring, "Next"): a glyph and a word, the colour only a third cue.
                                    label overrides the word. opts: id, cls, label (the list's aria-label).
   UI.thread(opts)                  the column of messages and the box under it: .thread > .thread-log (role="log",
                                    aria-live="polite", aria-label opts.label) and form.composer. opts: items (HTML strings),
                                    id (default "thread"; the log is {id}-log), label, cls, composer (null: no box) =
                                    { id (the form; default {id}-form), label (a real <label>), hideLabel, placeholder, value,
                                    send (default "Send"), disabled, hint, multiline (a textarea that grows with its text),
                                    maxlength, attrs (on the box) }. The box is {form id}-q, the button {form id}-send, the
                                    hint {form id}-hint. The screen wires the submit.
   UI.sidebar(opts)                 the panel that slides in from the right (a project's steps, Ask): <aside class="sidebar"
                                    role="dialog" aria-modal="false" aria-labelledby="{id}-h" hidden>, a head with UI.close
                                    (.sidebar-x, data-sidebar-close), .sidebar-body and .sidebar-foot pinned at the bottom.
                                    Beside the page it is non-modal; at 640 px and under it covers the screen and
                                    web/sidebar.js (window.Sidebar) makes it modal. opts: id (default "sidebar"), title,
                                    eyebrow (HTML over the title, beside the ×), bot (the robot before the title), body
                                    (HTML), foot (HTML), closeLabel (default "Close"), open (drawn open), cls. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.UI = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function cx(...parts) {
    const out = [];
    const take = p => {
      if (!p) return;
      if (typeof p === "string") out.push(p);
      else if (Array.isArray(p)) p.forEach(take);
      else if (typeof p === "object") for (const k of Object.keys(p)) if (p[k]) out.push(k);
    };
    parts.forEach(take);
    return out.join(" ");
  }
  function attrs(o) {
    let s = "";
    for (const k of Object.keys(o || {})) {
      const v = o[k];
      if (v === false || v == null) continue;
      s += v === true ? ` ${k}` : ` ${k}="${esc(v)}"`;
    }
    return s;
  }

  function btn(label, o = {}) {
    const cls = cx("btn", o.kind === "primary" && "primary", o.kind === "quiet" && "quiet", o.size === "sm" && "sm", o.size === "lg" && "lg", o.cls);
    const inner = o.html ? label : esc(label);
    if (o.href != null) return `<a class="${cls}"${attrs({ id: o.id, href: o.href, ...o.attrs })}>${inner}</a>`;
    return `<button${attrs({ type: o.type || "button", class: cls, id: o.id, disabled: !!o.disabled, ...o.attrs })}>${inner}</button>`;
  }
  const linkBtn = (label, o = {}) => `<button${attrs({ type: "button", class: cx("linkish", "link", o.muted && "muted", o.cls), id: o.id, ...o.attrs })}>${esc(label)}</button>`;
  const close = (label, o = {}) => `<button${attrs({ type: "button", class: cx("close", o.cls), id: o.id, "aria-label": label, ...o.attrs })}>×</button>`;

  function chip(label, o = {}) {
    const toggle = o.pressed === true || o.pressed === false;
    const cls = cx("chip", (o.on || o.pressed === true) && "on", o.cls);
    const n = o.count == null ? "" : `<span class="n">${esc(o.count)}</span>`;
    if (o.remove) return `<span class="${cx(cls, "chip-pick")}"${attrs({ id: o.id })}>${esc(label)}<button${attrs({ type: "button", class: "chip-x", "aria-label": o.remove, ...o.attrs })}>×</button></span>`;
    if (o.href != null) return `<a class="${cls}"${attrs({ id: o.id, href: o.href, "aria-current": o.on ? "page" : null, ...o.attrs })}>${esc(label)}${n}</a>`;
    if (toggle || o.attrs || o.id) return `<button${attrs({ type: "button", class: cls, id: o.id, "aria-pressed": toggle ? String(o.pressed) : null, ...o.attrs })}>${esc(label)}${n}</button>`;
    return `<span class="${cls}">${esc(label)}${n}</span>`;
  }
  const TONES = { green: "", blue: " blue", amber: " amber", neutral: " neutral" };
  const pill = (label, tone) => `<span class="pill${TONES[tone] || ""}">${esc(label)}</span>`;
  const eyebrow = (label, tag) => { const t = /^(p|h[1-6]|span|div|dt)$/.test(tag || "") ? tag : "p"; return `<${t} class="eyebrow">${esc(label)}</${t}>`; };
  const spinner = () => `<span class="spinner" aria-hidden="true"></span>`;
  const SKEL = new Set(["w30", "w50", "w70", "w90", "tall", "box", "btnw"]);
  const skel = (...kinds) => `<span class="${cx("skel", kinds.filter(k => SKEL.has(k)))}"></span>`;

  function callout(o = {}) {
    const cls = cx("callout", o.tone === "amber" && "amber", o.tone === "plain" && "plain", o.spinner && "busy", o.cls);
    const text = `${o.title ? `<b>${esc(o.title)}</b>` : ""}${o.body || ""}`;
    return `<div${attrs({ class: cls, id: o.id, role: o.role })}>${o.spinner ? `${spinner()}<div>${text}</div>` : text}</div>`;
  }
  function status(text, o = {}) {
    const error = o.tone === "error";
    return `<p${attrs({ class: cx("status", error && "error", o.tone === "done" && "done", o.cls), id: o.id, role: error ? "alert" : null, "aria-live": error ? null : o.live || "polite" })}>${esc(text)}</p>`;
  }
  function field(o = {}) {
    const a = { id: o.id, ...o.attrs };
    let control;
    if (o.type === "textarea") control = `<textarea${attrs({ placeholder: o.placeholder, ...a })}>${esc(o.value)}</textarea>`;
    else if (o.type === "select") control = `<select${attrs(a)}>${(o.options || []).map(x => `<option${attrs({ value: x.value, selected: String(x.value) === String(o.value ?? "") })}>${esc(x.label)}</option>`).join("")}</select>`;
    else control = `<input${attrs({ type: o.type || "text", value: o.value ?? null, placeholder: o.placeholder, ...a })}>`;
    return `<label class="${cx("field", o.size === "lg" && "lg", o.cls)}">${o.label ? `<span class="field-label">${esc(o.label)}</span>` : ""}${control}${o.hint ? `<span class="field-hint">${esc(o.hint)}</span>` : ""}</label>`;
  }

  // ---------- the chat family ----------
  function bot(size, o = {}) {
    const n = Number(size) > 0 ? Number(size) : 32;
    const a11y = o.label ? ` role="img" aria-label="${esc(o.label)}"` : ` aria-hidden="true"`;
    return `<svg class="fd-bot fd-bot-sm" width="${n}" height="${n}" viewBox="0 0 40 40"${a11y} focusable="false"><path class="fd-bot-ant fd-bot-ant-sm" d="M20 3v6"/><circle class="fd-bot-tip" cx="20" cy="3" r="3"/><rect class="fd-bot-head" x="4" y="9" width="32" height="26" rx="9"/><rect class="fd-bot-visor" x="9" y="15" width="22" height="11" rx="5.5"/><circle class="fd-bot-eye" cx="16" cy="20.5" r="2.2"/><circle class="fd-bot-eye" cx="24" cy="20.5" r="2.2"/></svg>`;
  }
  function bubble(html, o = {}) {
    const me = o.from === "me";
    const who = `<span class="sr-only">${esc(o.who || (me ? "You:" : "GradBuddy:"))} </span>`;
    const title = !me && o.title ? `<p class="msg-title">${esc(o.title)}</p>` : "";
    const body = `<div class="msg-body">${who}${title}${html || ""}</div>`;
    const c = me && o.change ? o.change : null;
    const change = c ? `<button${attrs({ type: "button", class: "linkish link msg-change", id: c.id, "aria-label": c.aria || null, ...c.attrs })}>${esc(c.label || "Change")}</button>` : "";
    return `<div${attrs({ class: cx("msg", me ? "me" : "bot", o.cls), id: o.id })}>${me ? "" : bot(32)}${body}${change}</div>`;
  }
  function mod(o = {}) {
    const tid = o.id && o.title ? `${o.id}-t` : null;
    const title = o.title ? `<p${attrs({ class: "msg-mod-title", id: tid })}>${esc(o.title)}</p>` : "";
    const body = `<div class="msg-mod-body">${o.body || ""}</div>`;
    if (o.fold) return `<details${attrs({ class: cx("msg-mod", "fold", o.cls), id: o.id, open: !!o.fold.open })}><summary class="msg-mod-sum">${esc(o.fold.summary)}</summary>${title}${body}</details>`;
    return `<div${attrs({ class: cx("msg-mod", o.cls), id: o.id, role: tid ? "group" : null, "aria-labelledby": tid })}>${title}${body}</div>`;
  }
  const STEP = {
    done: { word: "Done", glyph: `<path d="M3 8.5l3.2 3L13 4.5"/>` },
    running: { word: "Now", glyph: `<path d="M8 2a6 6 0 1 0 6 6"/>` },
    waiting: { word: "Next", glyph: `<circle cx="8" cy="8" r="5.5"/>` },
  };
  function steps(items, o = {}) {
    const li = (items || []).map(x => {
      const state = STEP[x.state] ? x.state : "waiting", S = STEP[state];
      return `<li${attrs({ class: cx("stepline", state), "aria-current": state === "running" ? "step" : null })}><svg class="stepline-g" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${S.glyph}</svg><span class="stepline-t">${esc(x.text)}</span><span class="stepline-s">${esc(x.label || S.word)}</span></li>`;
    }).join("");
    return `<ol${attrs({ class: cx("steplines", o.cls), id: o.id, "aria-label": o.label })}>${li}</ol>`;
  }
  function composer(c, tid) {
    const fid = c.id || `${tid}-form`, q = `${fid}-q`, hint = c.hint ? `${fid}-hint` : null;
    const a = { id: q, name: "q", placeholder: c.placeholder, maxlength: c.maxlength, disabled: !!c.disabled, autocomplete: "off", "aria-describedby": hint, ...c.attrs };
    const box = c.multiline ? `<textarea${attrs({ rows: 1, ...a })}>${esc(c.value)}</textarea>` : `<input${attrs({ type: "text", value: c.value ?? null, ...a })}>`;
    return `<form class="composer" id="${esc(fid)}" novalidate><label${attrs({ class: cx("composer-lab", c.hideLabel && "sr-only"), for: q })}>${esc(c.label)}</label><div class="composer-row">${box}${btn(c.send || "Send", { kind: "primary", type: "submit", id: `${fid}-send`, disabled: !!c.disabled, cls: "composer-send" })}</div>${hint ? `<p class="composer-hint" id="${esc(hint)}">${esc(c.hint)}</p>` : ""}</form>`;
  }
  function thread(o = {}) {
    const id = o.id || "thread";
    const log = `<div${attrs({ class: "thread-log", id: `${id}-log`, role: "log", "aria-live": "polite", "aria-label": o.label })}>${(o.items || []).join("")}</div>`;
    return `<div${attrs({ class: cx("thread", o.cls), id })}>${log}${o.composer ? composer(o.composer, id) : ""}</div>`;
  }
  function sidebar(o = {}) {
    const id = o.id || "sidebar", hid = `${id}-h`;
    const h = `<h2 class="sidebar-title" id="${esc(hid)}" tabindex="-1">${o.bot ? bot(24) : ""}<span>${esc(o.title)}</span></h2>`;
    const x = close(o.closeLabel || "Close", { cls: "sidebar-x", attrs: { "data-sidebar-close": true } });
    const head = o.eyebrow ? `<div class="sidebar-head"><div class="sidebar-eyebrow">${o.eyebrow}</div>${x}</div>${h}` : `<div class="sidebar-head">${h}${x}</div>`;
    return `<aside${attrs({ class: cx("sidebar", o.open && "open", o.cls), id, role: "dialog", "aria-modal": "false", "aria-labelledby": hid, hidden: !o.open })}>${head}<div class="sidebar-body">${o.body || ""}</div>${o.foot ? `<div class="sidebar-foot">${o.foot}</div>` : ""}</aside>`;
  }

  return { esc, cx, attrs, btn, linkBtn, close, chip, pill, eyebrow, spinner, skel, callout, status, field, bot, bubble, module: mod, steps, thread, sidebar };
});
