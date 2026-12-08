/* Sketch (2026-12-08, CONFIG.PROJECT_SKETCH_ENABLED; the owner's Room-kinds mock): what a finished project could look
   like, as one fixed drawing per kind of project (the writer's `artifact`: Quests.ARTIFACTS), filled with that kind's
   standard section names (Copy.map.open.projects.sketch.sections). No model draws it and the writer is unchanged, so
   it appears at once and cannot invent anything; the second version (the writer adds each project's own outline) is a
   plan in PLAN.md, not this. A classic script (window.Sketch) loaded after ui.js; pure, it loads in node for
   tests/web/room_findings.test.mjs.

     Sketch.KINDS                      the kinds with a drawing (every one of Quests.ARTIFACTS)
     Sketch.card(kind)                 the small drawing on a project's card: decoration (aria-hidden), no words; "" for
                                       a kind with none
     Sketch.side(kind, opts)           the larger drawing in the Explore panel under "What it could look like": the
                                       section names drawn in it, one image to a screen reader (role="img") named with
                                       every section (opts.label, else Copy's aria line), and a caption under it; ""
                                       for a kind with none

   Only boxes and bars in the site's tokens (style.css .sk rules): nothing rests on colour, and both themes draw it. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./ui.js"), require("./copy.js"));
  else root.Sketch = factory(root.UI, root.Copy);
})(typeof self !== "undefined" ? self : this, function (UI, Copy) {
  "use strict";
  const esc = UI.esc;
  const K = () => Copy.map.open.projects.sketch;
  const KINDS = ["deck_prototype", "finding", "live_page", "sourced_list", "assistant", "automation", "workspace"];
  const bar = (w, cls) => `<i class="${UI.cx("sk-bar", cls)}"${w ? ` style="width:${w}%"` : ""}></i>`;
  const lab = t => `<span class="sk-lab">${esc(t)}</span>`;
  const box = (inner, cls) => `<span class="${UI.cx("sk-box", cls)}">${inner}</span>`;

  // the small drawings (Room-kinds: the deck, the one-page finding, the live page, the sourced list; the three the mock
  // lacks drawn in its manner)
  const CARD = {
    deck_prototype: () => `<span class="sk-row">${Array.from({ length: 5 }, () => box(bar(70, "sk-head") + bar(90) + bar(55), "sk-slide")).join("")}</span>`,
    finding: () => `<span class="sk-page">${bar(80, "sk-head sk-tall")}${bar()}${bar(92)}<span class="sk-row">${bar(0, "sk-block")}${bar(0, "sk-block")}${bar(0, "sk-block")}</span>${bar(40)}</span>`,
    live_page: () => `<span class="sk-col"><span class="sk-row sk-chrome">${bar(0, "sk-dot")}${bar(0, "sk-dot")}${bar(0, "sk-dot")}${bar(0, "sk-url")}</span><span class="sk-row sk-fill">${box(bar(60, "sk-head") + bar(0, "sk-block") + bar(36, "sk-go"), "sk-pane")}${box(bar(50, "sk-head") + bar() + bar(85) + bar(70), "sk-pane sk-wide")}</span></span>`,
    sourced_list: () => `<span class="sk-col sk-center">${Array.from({ length: 5 }, () => `<span class="sk-row sk-mid">${bar(22, "sk-head")}${bar(0, "sk-grow")}${bar(14, "sk-tag")}</span>`).join("")}</span>`,
    assistant: () => `<span class="sk-col">${box(bar(70, "sk-head") + bar(90), "sk-pane")}<span class="sk-row sk-end">${bar(45, "sk-say")}</span><span class="sk-row">${bar(65, "sk-reply")}</span><span class="sk-row sk-end">${bar(35, "sk-say")}</span><span class="sk-row">${bar(55, "sk-reply")}</span></span>`,
    automation: () => `<span class="sk-row sk-mid sk-fill">${box(bar(70, "sk-head") + bar(50), "sk-step")}<i class="sk-arrow"></i>${box(bar(70, "sk-head") + bar(90) + bar(60), "sk-step")}<i class="sk-arrow"></i>${box(bar(70, "sk-head") + bar(40), "sk-step")}</span>`,
    workspace: () => `<span class="sk-col sk-grid">${Array.from({ length: 5 }, (_, i) => `<span class="sk-row sk-mid">${bar(28, i ? "" : "sk-head")}${bar(28, i ? "sk-link" : "sk-head")}${bar(20, i ? "sk-tag" : "sk-head")}</span>`).join("")}</span>`,
  };
  function card(kind) {
    const f = CARD[kind]; if (!f) return "";
    return `<div class="sk sk-card sk-${esc(kind)}" aria-hidden="true">${f()}</div>`;
  }

  // the larger drawings, with the section names in them
  const SIDE = {
    deck_prototype: s => `<span class="sk-slides">${s.map((t, i) => box(lab(`${i + 1} · ${t}`) + bar(80) + bar(50), "sk-slide")).join("")}</span>`,
    finding: s => `<span class="sk-page sk-page-lg">${box(lab(s[0]) + bar(90) + bar(70), "sk-sec")}<span class="sk-row">${s.slice(1, 4).map(t => box(lab(t) + bar(80) + bar(55), "sk-sec sk-grow")).join("")}</span>${box(lab(s[4]) + bar(60), "sk-sec")}${box(lab(s[5]) + bar(40), "sk-sec")}</span>`,
    live_page: s => `<span class="sk-col"><span class="sk-row sk-chrome">${bar(0, "sk-dot")}${bar(0, "sk-dot")}${bar(0, "sk-dot")}${box(lab(s[0]), "sk-url sk-url-lab")}</span><span class="sk-row">${box(lab(s[1]) + bar(0, "sk-block") + bar(36, "sk-go"), "sk-pane")}${box(lab(s[2]) + bar() + bar(85) + bar(70), "sk-pane sk-wide")}</span></span>`,
    sourced_list: s => `<span class="sk-col"><span class="sk-row sk-mid sk-heads">${s.map((t, i) => box(lab(t), i === 1 ? "sk-cell sk-grow" : "sk-cell")).join("")}</span>${Array.from({ length: 4 }, () => `<span class="sk-row sk-mid">${bar(0, "sk-cell sk-head")}${bar(0, "sk-cell sk-grow")}${bar(0, "sk-cell sk-tag")}</span>`).join("")}</span>`,
    assistant: s => `<span class="sk-col">${box(lab(s[0]) + bar(90) + bar(60), "sk-pane")}<span class="sk-row sk-end">${box(lab(s[1]), "sk-say")}</span><span class="sk-row">${box(lab(s[2]) + bar(80), "sk-reply")}</span><span class="sk-row sk-end">${box(lab(s[3]), "sk-say")}</span><span class="sk-row">${box(lab(s[4]) + bar(70), "sk-reply")}</span></span>`,
    automation: s => `<span class="sk-row sk-mid">${s.map((t, i) => `${i ? `<i class="sk-arrow"></i>` : ""}${box(lab(t) + bar(80) + bar(50), "sk-step")}`).join("")}</span>`,
    workspace: s => `<span class="sk-col"><span class="sk-row sk-mid sk-heads">${s.map(t => box(lab(t), "sk-cell sk-grow")).join("")}</span>${Array.from({ length: 4 }, () => `<span class="sk-row sk-mid">${bar(0, "sk-cell sk-grow")}${bar(0, "sk-cell sk-grow sk-link")}${bar(0, "sk-cell sk-grow sk-tag")}</span>`).join("")}</span>`,
  };
  const sectionsOf = kind => { const s = (K().sections || {})[kind]; return Array.isArray(s) ? s : []; };
  // the one name a screen reader hears: what it is and every section in it
  const lower = t => t ? t[0].toLowerCase() + t.slice(1) : t;   // "A deck or prototype" inside a sentence
  const labelOf = kind => Copy.fill(K().aria, { what: lower(((Copy.map.open.examples || {}).artifacts || {})[kind] || ""), sections: sectionsOf(kind).join(", ") });
  function side(kind, o = {}) {
    const f = SIDE[kind], s = sectionsOf(kind); if (!f || !s.length) return "";
    return `<figure class="sk-fig"><div class="sk sk-side sk-${esc(kind)}" role="img" aria-label="${esc(o.label || labelOf(kind))}">${f(s)}</div><figcaption class="small muted">${esc(K().caption)}</figcaption></figure>`;
  }

  return { KINDS, card, side, sectionsOf, labelOf };
});
