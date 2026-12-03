/* The sign-in email's link (accounts for everyone, 2026-12-02): web/signin.html?token_hash=<GoTrue's TokenHash>.
   The email carries a six-digit code and this link; both are the same single-use token. Outlook's Safe Links (and
   other scanners) open a link before the person does, and some run its scripts, so nothing here calls GoTrue on load:
   the page draws one button, and Auth.verifyLink posts /auth/v1/verify only when it is pressed. Signed in, the page
   goes to the address the sign-in was asked from (Auth.takeNext: kept in this browser when the email went out, for an
   hour), else home; with accounts off, the invited map's own address (maps.next) or #/map, as the old link did. A
   used or expired link says so and offers a new email: the app's sign-in, which sends one. Needs config.js, copy.js
   and auth.js before it; reads no other script. */
(function () {
  "use strict";
  const S = (window.Copy || {}).signin || {}, $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const accounts = !!(window.CONFIG || {}).ACCOUNTS_ENABLED;
  const token = new URLSearchParams(location.search).get("token_hash") || "";
  const set = (id, text) => { const el = $(id); if (el && text) el.textContent = text; };
  document.title = S.linkTitle || document.title;
  set("sl-h", S.linkHeading); set("sl-lead", S.linkLead); set("sl-go", S.linkButton); set("sl-why", S.linkWhy);
  const btn = $("sl-go"), out = $("sl-out");
  // where the sign-in goes after it: the page it was asked from, else Find jobs (accounts, Gate.FIRST) or the invited map
  function landing() {
    const kept = window.Auth ? Auth.takeNext() : null;
    let map = null;
    try { map = localStorage.getItem("maps.next"); localStorage.removeItem("maps.next"); } catch { }
    if (kept) return kept;
    return accounts ? Auth.Gate.landing(null) : Auth.MapGate.landing(map);
  }
  const usedHtml = () => `<p class="si-no">${esc(S.linkUsed)}</p><p><a class="btn" href="./#/signin" id="sl-new">${esc(S.linkNew)}</a></p>`;
  if (!token || !window.Auth) { btn.hidden = true; out.innerHTML = usedHtml(); return; }
  btn.onclick = async () => {
    btn.disabled = true; out.innerHTML = `<p class="small muted">${esc(S.linkWorking)}</p>`;
    const r = await Auth.verifyLink(token);
    if (r.ok) {
      out.innerHTML = `<p class="small">${esc(S.linkDone)}</p>`;
      location.replace("./" + landing());   // replaced, so Back never returns to a spent link
      return;
    }
    if (r.used) { btn.hidden = true; out.innerHTML = usedHtml(); return; }
    btn.disabled = false;
    out.innerHTML = `<p class="si-no">${esc(r.message || S.failed)}</p>`;
  };
})();
