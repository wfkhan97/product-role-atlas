/* "Build Your Portfolio with AI" (web/portfolio.html, 2026-12-07): the page's copy buttons, its one script.
   A classic script; node requires it for tests/web/portfolio.test.mjs.
     Portfolio.start(win)   wires each button[data-copy="<id>"] to the text of #<id>, saying the result in the
                            [data-said="<id>"] beside it, with a select-and-copy fallback
   The page sends nothing and reads nothing a person typed. */
(function (root, factory) {
  const Portfolio = factory();
  if (typeof module === "object" && module.exports) module.exports = Portfolio;
  else { root.Portfolio = Portfolio; if (root.document) Portfolio.start(root); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const SAID = { ok: "Copied. Paste it into your AI chat.", failed: "Couldn't copy. Select the text below and copy it by hand." };

  function start(win) {
    const doc = win.document;
    const run = () => {
      for (const btn of doc.querySelectorAll("button[data-copy]")) {
        const id = btn.getAttribute("data-copy"), pre = doc.getElementById(id);
        const said = doc.querySelector(`[data-said="${id}"]`);
        if (!pre) continue;
        btn.addEventListener("click", () => {
          const done = ok => {
            for (const s of doc.querySelectorAll("[data-said]")) s.textContent = "";
            if (said) said.textContent = ok ? SAID.ok : SAID.failed;
          };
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
      }
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run); else run();
  }

  return { start, SAID };
});
