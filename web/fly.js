/* The paper-plane page (web/fly.html, 2026-12-06): what a session attendee sees when they tap the plane's NFC chip.
   A classic script loaded after config.js and feedback.js; node requires it for tests/web/fly.test.mjs.
     Fly.text(rating, comment)   pure: the one feedback row's text, "Rating 4/5 · the comment" (either part may be
                                 missing; "" when both are), at most Feedback's 500 characters
     Fly.link(value)             pure: the address when it is http(s), else null (the button stays hidden)
   The feedback goes through Feedback.send with screen "fly", into the same `feedback` table as the site's box, so it
   is read the same way (the SQL editor, pipeline.funnel). Nothing is sent until the person presses Send. */
(function (root, factory) {
  const Fly = factory();
  if (typeof module === "object" && module.exports) module.exports = Fly;
  else { root.Fly = Fly; if (root.document) Fly.start(root); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MAX = 500;

  function text(rating, comment) {
    const r = Number(rating), c = String(comment == null ? "" : comment).trim();
    const head = Number.isInteger(r) && r >= 1 && r <= 5 ? `Rating ${r}/5` : "";
    return (head && c ? `${head} · ${c}` : head || c).slice(0, MAX);
  }
  function link(value) {
    const v = String(value == null ? "" : value).trim();
    return /^https?:\/\/\S+$/i.test(v) ? v : null;
  }

  function start(win) {
    const doc = win.document, cfg = win.CONFIG || {}, $ = id => doc.getElementById(id);
    const run = () => {
      // the two ways to stay in touch, each drawn only when config.js holds its address
      for (const [id, url] of [["fly-book", cfg.SESSION_URL], ["fly-linkedin", cfg.LINKEDIN_URL]]) {
        const a = $(id), u = link(url);
        if (a && u) { a.href = u; a.hidden = false; }
      }
      wireFeedback(win, $);
      wireCopy(win, $);
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run); else run();
  }

  function wireFeedback(win, $) {
    const FB = win.Feedback, form = $("fly-form"), sec = $("fly-feedback");
    if (!FB || !FB.enabled || !FB.enabled() || !form || !sec) return;   // CONFIG.FEEDBACK_ENABLED off: no form
    sec.hidden = false;
    const out = $("fly-out"), send = $("fly-send");
    form.addEventListener("submit", ev => {
      ev.preventDefault();
      const picked = form.querySelector('input[name="rating"]:checked');
      const body = text(picked ? picked.value : null, $("fly-text").value), email = $("fly-email").value.trim();
      if (!body) { out.textContent = "Pick a rating or write a line first."; return; }
      if (!FB.emailOk(email)) { out.textContent = "That email doesn't look right. Fix it or leave it empty."; return; }
      send.disabled = true; out.textContent = "Sending…";
      FB.send({ text: body, email, screen: "fly" }).then(ok => {
        if (ok) { form.reset(); out.textContent = "Thank you. Got it."; }
        else out.textContent = "That didn't go through. Try again, or tell me on LinkedIn.";
        send.disabled = false;
      });
    });
  }

  function wireCopy(win, $) {
    const btn = $("fly-copy"), pre = $("fly-prompt"), said = $("fly-copied");
    if (!btn || !pre) return;
    btn.addEventListener("click", () => {
      const done = ok => { said.textContent = ok ? "Copied. Paste it into your AI assistant." : "Couldn't copy. Open \"Read the prompt\" and copy it by hand."; };
      const fallback = () => {
        try {
          const d = pre.closest("details"); if (d) d.open = true;
          const range = win.document.createRange(); range.selectNodeContents(pre);
          const sel = win.getSelection(); sel.removeAllRanges(); sel.addRange(range);
          done(win.document.execCommand("copy"));
        } catch { done(false); }
      };
      if (win.navigator.clipboard && win.navigator.clipboard.writeText) win.navigator.clipboard.writeText(pre.textContent).then(() => done(true), fallback);
      else fallback();
    });
  }

  return { text, link, start, MAX };
});
