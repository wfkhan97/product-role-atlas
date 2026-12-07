/* The workshop's attendee guide (web/workshop.html, 2026-12-07): the one button on the page that needs a script.
   A classic script; node requires it for tests/web/workshop.test.mjs.
     Workshop.start(win)   wires "Copy the scoping prompt" to the text of #ws-prompt, with a select-and-copy fallback
   The page sends nothing and reads nothing a person typed. */
(function (root, factory) {
  const Workshop = factory();
  if (typeof module === "object" && module.exports) module.exports = Workshop;
  else { root.Workshop = Workshop; if (root.document) Workshop.start(root); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const SAID = { ok: "Copied. Paste it in your AI assistant, in the same message as the guide file.", failed: "Couldn't copy. Select the prompt below and copy it by hand." };

  function start(win) {
    const doc = win.document, $ = id => doc.getElementById(id);
    const run = () => {
      const btn = $("ws-copy"), pre = $("ws-prompt"), said = $("ws-copied");
      if (!btn || !pre) return;
      btn.addEventListener("click", () => {
        const done = ok => { if (said) said.textContent = ok ? SAID.ok : SAID.failed; };
        const fallback = () => {
          try {
            const range = doc.createRange(); range.selectNodeContents(pre);
            const sel = win.getSelection(); sel.removeAllRanges(); sel.addRange(range);
            done(doc.execCommand("copy"));
          } catch { done(false); }
        };
        if (win.navigator.clipboard && win.navigator.clipboard.writeText) win.navigator.clipboard.writeText(pre.textContent).then(() => done(true), fallback);
        else fallback();
      });
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run); else run();
  }

  return { start, SAID };
});
