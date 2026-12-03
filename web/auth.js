/* Auth: the sign-in and the private store for the apprentice maps (the build plan's B2). A classic script like
   capture.js, loaded after it; it makes no request until a screen calls it (#/signin, #/map and #/skills with a
   session on file). No Supabase library: GoTrue and Storage are plain fetch calls against CONFIG.SUPABASE_URL with the
   publishable key, and the session's own token where a policy needs the person (storage.objects, owner's migration
   pipeline/sql/2026-11-03_maps.sql).
     Auth.sendLink(email)                     the email to an invited address only ({ create_user: false }); resolves
                                              { ok: true } or { ok: false, message } (the refused copy or the plain
                                              failure copy), never rejects
     Auth.sendCode(email)                     the visitor journey's sign-in (step 2, 2026-11-05): a six-digit code by
                                              email to any address ({ create_user: true }; GoTrue's email OTP, the
                                              template carrying {{ .Token }}); the same answers as sendLink
                                              Both send redirect_to=<this origin and directory>/signin.html (redirectTo,
                                              2026-12-02): the template's link is {{ .RedirectTo }}?token_hash=…, so the
                                              email opens the link page of the site that asked (a preview's, too)
     Auth.verifyCode(email, code)             the code typed on the page (/auth/v1/verify, type "email"): keeps the
                                              session and resolves { ok: true, session }, or { ok: false, message }
     Auth.takeHash(hash)                      an old link's landing (#access_token=…, the implicit flow of the template
                                              before 2026-12-02, which sent {{ .ConfirmationURL }} to #/map): stores the
                                              session and says "session"; an expired or used link says "error"; anything
                                              else null. route() calls it before it parses the hash. No email sent after
                                              the new template lands here; kept for a link already in an inbox
     Auth.stored()                            the session on file (localStorage maps.session), no request
     Auth.session()                           the same, refreshed first when it ends within five minutes; null when none
     Auth.readMap(session)                    maps/<uid>/map.json, or null when there is none yet; rejects on any other error
     Auth.readFeedback(session, cardId)       maps/<uid>/feedback/<card>.json, or null
     Auth.writeFeedback(session, cardId, obj) writes it (x-upsert); resolves true, rejects on an error
     Auth.signOut()                           forgets the session here and tells GoTrue, best effort
     Auth.verifyLink(tokenHash)               the email's link (2026-12-02, web/signin.html): POST /auth/v1/verify with
                                              { type: "email", token_hash }, only when the person presses the button
                                              there, never on load (a mail scanner opens the link first). { ok: true,
                                              session }, or { ok: false, used: true, message } for a spent or expired
                                              link (403 otp_expired), or { ok: false, message }
     Auth.rememberNext(hash) / takeNext()     the address a sign-in returns to, kept in this browser when the email goes
                                              out (signin.next, an hour), since the email's link is the same for everyone
   Accounts for everyone (2026-12-02, CONFIG.ACCOUNTS_ENABLED): Gate is the rule of the sign-in in front of every route.
     Gate.nextOf(hash)      an in-app hash a sign-in may return to (#/…, at most 512 characters, never the sign-in, the
                            door, a hash carrying tokens or another site), else null
     Gate.signinHash(from)  #/signin?next=<from> when `from` is such a hash, else #/signin
     Gate.landing(next)     where the sign-in goes after it: `next` when it is such a hash, else Gate.FIRST (#/jobs: an
                            email, then jobs; the owner, 2026-12-02)
     Gate.open(name)        the routes that need no session: the sign-in and About (its privacy text)
   A failed email (sendLink, sendCode) calls deps.onEmailFailure(kind) with "limit" (GoTrue's rate answers) or "send"
   (a 5xx: the SMTP sender or GoTrue failed), never with the address; the browser logs it as a capture event.
   The pure parts load in node (tests/web/map_gate.test.mjs, tests/web/accounts.test.mjs): sessionFromHash,
   errorFromHash, redirectTo, feedbackPath, cleanLink, feedbackObject, refusedMessage, codeMessage, emailFailure,
   MapGate.next, MapGate.signinHash, MapGate.landing and Gate. Nothing a person types leaves the browser but the email
   on #/signin and a feedback file: the card id, the choice, the link to the live thing (shipped only), the date. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = deps => factory(Object.assign({ copy: () => require("./copy.js") }, deps || {}));   // node: require("web/auth.js")({ fetch, config, storage, now })
  else { root.Auth = factory({ fetch: (...a) => root.fetch(...a), config: () => root.CONFIG || {}, storage: () => root.localStorage, now: () => Date.now(), copy: () => root.Copy, onEmailFailure: kind => { if (root.Capture && (root.CONFIG || {}).ACCOUNTS_ENABLED) root.Capture.event("signin_email_" + kind, { screen: "signin" }); } }); root.MapGate = root.Auth.MapGate; root.Gate = root.Auth.Gate; }
})(typeof self !== "undefined" ? self : this, function (deps) {
  "use strict";
  deps = deps || {};
  const cfg = () => { try { return (deps.config && deps.config()) || {}; } catch { return {}; } };
  const copy = () => { try { return (deps.copy && deps.copy()) || {}; } catch { return {}; } };
  const now = () => (deps.now ? deps.now() : Date.now());
  const KEY = "maps.session";
  const BUCKET = "maps";
  const REFRESH_S = 5 * 60;   // refresh when the token ends within five minutes
  // a card id: lower-case letters, digits, hyphens and underscores (a story card is s1-<skill id>, and skill ids carry
  // underscores). The bucket's policy takes [a-z0-9-] in a file name, so the name writes each underscore as a hyphen;
  // the object's own `card` keeps the id, and a read checks it.
  const CARD_RE = /^[a-z0-9_-]+$/;
  const UID_RE = /^[0-9a-f-]{8,64}$/i;
  // the person's own mark on a quest (2026-11-10): start, shipped (with the link to the live thing), skip, and open,
  // the undo (the bucket lets a person write and overwrite, never delete)
  const CHOICES = ["start", "shipped", "skip", "open"];
  const LINK_MAX = 500;

  // ---------- the pure parts ----------
  // the payload of a JWT, or {} when it is not one
  function jwtPayload(token) {
    try {
      const part = String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const bin = typeof atob === "function" ? atob(part + "===".slice((part.length + 3) % 4)) : Buffer.from(part, "base64").toString("binary");
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    } catch { return {}; }
  }
  // The parameters of the fragment that carries `key`: GoTrue appends "#access_token=…" to the redirect URL, so a
  // redirect of <site>/#/map lands on "#/map#access_token=…"; a bare "#access_token=…" reads the same.
  function fragmentWith(hash, key) {
    const part = String(hash || "").split("#").find(p => new RegExp(`(^|[?&/])${key}=`).test(p));
    if (part == null) return null;
    const q = part.includes("?") ? part.slice(part.indexOf("?") + 1) : part.replace(/^\/+/, "");
    return new URLSearchParams(q);
  }
  // the session a magic link lands with: { access_token, refresh_token, expires_at (seconds), uid, email }, or null
  function sessionFromHash(hash, nowMs) {
    const p = fragmentWith(hash, "access_token");
    if (!p || !p.get("access_token")) return null;
    const access_token = p.get("access_token"), jwt = jwtPayload(access_token);
    const t = nowMs == null ? now() : nowMs;
    const at = Number(p.get("expires_at")), inS = Number(p.get("expires_in"));
    const expires_at = at > 0 ? at : inS > 0 ? Math.floor(t / 1000) + inS : Number(jwt.exp) || Math.floor(t / 1000) + 3600;
    const uid = typeof jwt.sub === "string" ? jwt.sub : null;
    if (!uid) return null;
    return { access_token, refresh_token: p.get("refresh_token") || "", expires_at, uid, email: typeof jwt.email === "string" ? jwt.email : "" };
  }
  // an expired or used link lands with "#error=…&error_code=otp_expired…": { error, code, description }, or null
  function errorFromHash(hash) {
    const p = fragmentWith(hash, "error");
    if (!p || !p.get("error")) return null;
    return { error: p.get("error"), code: p.get("error_code") || "", description: p.get("error_description") || "" };
  }
  // where the link lands: the site's own address, its query and hash dropped, then #/map
  // (2026-12-02) The email's link page on the origin that asked: <origin><the page's directory>signin.html, no query
  // and no hash. sendCode and sendLink send it as redirect_to on /auth/v1/otp, and the template's link is
  // {{ .RedirectTo }}?token_hash={{ .TokenHash }}, so a preview's email opens the preview's own page. GoTrue keeps it
  // only when it is allowed (same host as the Site URL, or the Redirect URLs list); otherwise {{ .RedirectTo }} is the
  // request's Referer when allowed, else the Site URL, and index.html forwards ?token_hash= to signin.html. It carries
  // no query or hash: the template appends "?token_hash=…", and the list is matched with the hash cut off.
  const redirectTo = loc => `${loc.origin}${String(loc.pathname || "/").replace(/[^/]*$/, "")}signin.html`;
  // the object path of one card's feedback
  function feedbackPath(uid, cardId) {
    if (!UID_RE.test(String(uid || ""))) throw new Error("No user id");
    if (!CARD_RE.test(String(cardId || ""))) throw new Error(`Not a card id: ${cardId}`);
    return `${uid}/feedback/${String(cardId).replace(/_/g, "-")}.json`;
  }
  // a link to a live thing: http(s), a host with a dot, no space, at most 500 characters; a bare host gets https://.
  // The cleaned link, or null.
  function cleanLink(text) {
    let t = String(text == null ? "" : text).trim();
    if (!t || /\s/.test(t)) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = "https://" + t;
    if (!/^https?:\/\/[^/?#\s]+\.[^/?#\s.]{2,}([/?#]\S*)?$/i.test(t) || t.length > LINK_MAX) return null;
    return t;
  }
  // the one object a quest's controls write: { card, choice, link (shipped only, required), date }
  function feedbackObject(cardId, choice, link, date) {
    if (!CARD_RE.test(String(cardId || ""))) throw new Error(`Not a card id: ${cardId}`);
    if (!CHOICES.includes(choice)) throw new Error(`Not a choice: ${choice}`);
    const d = date instanceof Date ? date.toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? String(date) : new Date(now()).toISOString().slice(0, 10);
    if (choice !== "shipped") return { card: cardId, choice, date: d };
    const url = cleanLink(link);
    if (!url) throw new Error("Not a link");
    return { card: cardId, choice, link: url, date: d };
  }
  // What #/signin says when GoTrue answers no (2026-11-06: the connection line is for a network failure alone, which
  // sendLink and sendCode catch themselves). The answer's text, any shape, read three ways:
  //   too many emails (429, error_code over_email_send_rate_limit, "rate limit", "only request this after N seconds"):
  //     the wait, in seconds when GoTrue names them, else the hour the email limit counts
  //   an address with no invite ("Signups not allowed for otp", error_code otp_disabled, "User not found"): the refused copy
  //   anything else GoTrue says: the service line
  const answerText = b => { try { return typeof b === "string" ? b : JSON.stringify(b == null ? "" : b); } catch { return ""; } };
  function limitLine(text) {
    const S = copy().signin || {}, fill = copy().fill || ((t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)));
    if (!/over_email_send_rate_limit|over_request_rate_limit|rate limit|only request this after/i.test(text)) return null;
    const m = /after (\d+) seconds?/i.exec(text);
    return m ? fill(S.rateWait, { n: m[1] }) : S.rateLimited;
  }
  // a failed send as the owner's log names it: "limit" for GoTrue's rate answers (429, over_email_send_rate_limit,
  // "only request this after N seconds"), "send" for a 5xx (the SMTP sender refused, or GoTrue failed), else null (a
  // refusal such as sign-ups off, or a bad address)
  function emailFailure(status, errorBody) {
    const text = answerText(errorBody);
    if (status === 429 || /over_email_send_rate_limit|over_request_rate_limit|rate limit|only request this after/i.test(text)) return "limit";
    if (status >= 500 || /error sending|smtp/i.test(text)) return "send";
    return null;
  }
  // the line for a 5xx on a send: with accounts on, "We can't send sign-in emails right now" (copy.js signin.sendDown,
  // the accounts overlay); off, the service line's words
  const sendDown = () => { const S = copy().signin || {}; return S.sendDown || S.serviceFailed; };
  function refusedMessage(errorBody) {
    const S = copy().signin || {}, text = answerText(errorBody);
    return limitLine(text) || (/signups not allowed|otp_disabled|user not found/i.test(text) ? S.refused : S.serviceFailed);
  }
  // what #/signin says when GoTrue refuses a code: the same wait for too many emails; sign-ups off reads as the refused
  // copy for codes; a wrong or expired code as its own line; anything else as the service line
  function codeMessage(errorBody, verifying) {
    const S = copy().signin || {}, text = answerText(errorBody);
    const limit = limitLine(text); if (limit) return limit;
    if (verifying) return /invalid|expired|not found|otp/i.test(text) ? S.codeWrong : S.serviceFailed;
    return /signups not allowed|not allowed|otp_disabled/i.test(text) ? S.codeRefused : S.serviceFailed;
  }
  // Where Build skills (#/map, the top bar's own section since decision K of 2026-11-10) leads. Off: the launcher. No
  // session: the sign-in. A session and a map: the map. A session and no map file yet: "waiting" (the tree form when
  // TREE_ENABLED is on, else the waiting line).
  // signinHash(from) and landing(next) (2026-11-06): the map's own address goes to the sign-in as `next` and comes back
  // after it, so #/map?build=1&role=<id> keeps its form and its role, and #/map/quests and #/map/tree their page; the
  // plain #/map goes too, since the code sign-in returns to `next` alone; anything but a #/map hash is dropped
  const MAP_HASH = /^#\/map(\/(quests|tree|start(\/[a-z]+)?))?(\?[a-z0-9_=&.%+-]*)?$/i;   // the side-project flow too (2026-11-11)
  const MapGate = {
    next({ enabled, session, hasMap } = {}) {
      if (!enabled) return "launcher";
      if (!session) return "signin";
      return hasMap ? "map" : "waiting";
    },
    signinHash: from => MAP_HASH.test(String(from || "")) ? "#/signin?next=" + encodeURIComponent(String(from)) : "#/signin",
    landing: next => MAP_HASH.test(String(next || "")) ? String(next) : "#/map",
  };
  // Accounts for everyone (2026-12-02): MapGate's `next`, for any route of the app. An in-app hash only: "#/" and a
  // route of letters, digits, "_", "-", ".", "%" and "/" (a role id is product.pm), then an optional query of the URL's
  // own punctuation, at most 512 characters; never the sign-in (a loop), the door (the sign-in replaces it), a hash
  // that carries tokens, or anything that is not a hash of this site (another origin, javascript:, a second "#").
  const NEXT_MAX = 512;
  const NEXT_RE = /^#\/[a-z][a-z0-9_.%\-/]*(\?[a-z0-9_=&.%+\-]*)?$/i;
  const Gate = {
    NEXT_MAX,
    FIRST: "#/jobs",   // where a sign-in with no address to return to lands: Find jobs, not home (the owner, 2026-12-02)
    nextOf(hash) {
      const h = String(hash == null ? "" : hash);
      if (!h || h.length > NEXT_MAX || !NEXT_RE.test(h) || /^#\/signin\b/i.test(h) || /access_token|refresh_token|token_hash/i.test(h) || /\/\//.test(h)) return null;
      return h;
    },
    signinHash: from => { const n = Gate.nextOf(from); return n ? "#/signin?next=" + encodeURIComponent(n) : "#/signin"; },
    landing: next => Gate.nextOf(next) || Gate.FIRST,
    open: name => name === "signin" || name === "about",
  };

  // ---------- the session, kept in localStorage ----------
  const store = () => { try { return deps.storage && deps.storage(); } catch { return null; } };
  function stored() {
    try {
      const s = store(); const v = s && JSON.parse(s.getItem(KEY));
      return v && v.access_token && v.uid ? v : null;
    } catch { return null; }
  }
  function keep(session) { try { const s = store(); if (!s) return; if (session) s.setItem(KEY, JSON.stringify(session)); else s.removeItem(KEY); } catch { } }
  function takeHash(hash) {
    const session = sessionFromHash(hash);
    if (session) { keep(session); return "session"; }
    return errorFromHash(hash) ? "error" : null;
  }

  // ---------- the requests ----------
  const base = () => String(cfg().SUPABASE_URL || "").replace(/\/$/, "");
  const pk = () => cfg().SUPABASE_PUBLISHABLE_KEY || "";
  const headers = (token, extra) => Object.assign({ apikey: pk(), Authorization: "Bearer " + (token || pk()) }, extra || {});
  const bodyOf = r => Promise.resolve().then(() => r.text()).then(t => { try { return JSON.parse(t); } catch { return t; } }).catch(() => "");
  async function sendLink(email) {
    const S = copy().signin || {};
    const e = String(email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 320) return { ok: false, message: S.invalid };
    try {
      const loc = deps.location ? deps.location() : (typeof location !== "undefined" ? location : null);
      const q = loc ? "?redirect_to=" + encodeURIComponent(redirectTo(loc)) : "";
      const r = await deps.fetch(`${base()}/auth/v1/otp${q}`, { method: "POST", headers: headers(null, { "Content-Type": "application/json" }), body: JSON.stringify({ email: e, create_user: false }) });
      if (r && r.ok) return { ok: true };
      const b = r ? await bodyOf(r) : "", kind = emailFailure(r && r.status, b);
      if (kind) failed(kind);
      return { ok: false, message: kind === "send" && !limitLine(answerText(b)) ? sendDown() : refusedMessage(b) };
    } catch { return { ok: false, message: S.failed }; }
  }
  const failed = kind => { try { if (deps.onEmailFailure) deps.onEmailFailure(kind); } catch { } };
  const CODE_RE = /^\d{6}$/;
  // the code flow (2026-11-05): a six-digit code to any address, then the code typed on the page becomes the session
  async function sendCode(email) {
    const S = copy().signin || {};
    const e = String(email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 320) return { ok: false, message: S.invalid };
    try {
      const loc = deps.location ? deps.location() : (typeof location !== "undefined" ? location : null);
      const q = loc ? "?redirect_to=" + encodeURIComponent(redirectTo(loc)) : "";   // the email's link (redirectTo above)
      const r = await deps.fetch(`${base()}/auth/v1/otp${q}`, { method: "POST", headers: headers(null, { "Content-Type": "application/json" }), body: JSON.stringify({ email: e, create_user: true }) });
      if (r && r.ok) return { ok: true };
      const b = r ? await bodyOf(r) : "", kind = emailFailure(r && r.status, b);
      if (kind) failed(kind);
      return { ok: false, message: kind === "send" && !limitLine(answerText(b)) ? sendDown() : codeMessage(b, false) };
    } catch { return { ok: false, message: S.failed }; }
  }
  // The email's link (2026-12-02): the token's hash, verified when the person presses "Sign me in" on web/signin.html.
  // The same single-use token as the code: GoTrue's type "email" finds it as the signup confirmation or the magic link.
  const TOKEN_HASH_RE = /^[A-Za-z0-9_-]{16,256}$/;
  async function verifyLink(tokenHash) {
    const S = copy().signin || {};
    const t = String(tokenHash || "").trim();
    if (!TOKEN_HASH_RE.test(t)) return { ok: false, used: true, message: S.linkUsed };
    try {
      const r = await deps.fetch(`${base()}/auth/v1/verify`, { method: "POST", headers: headers(null, { "Content-Type": "application/json" }), body: JSON.stringify({ type: "email", token_hash: t }) });
      const b = r ? await bodyOf(r) : "";
      if (!r || !r.ok || !b || !b.access_token) {
        const text = answerText(b);
        if ((r && (r.status === 403 || r.status === 404 || r.status === 410)) || /otp_expired|expired|invalid/i.test(text)) return { ok: false, used: true, message: S.linkUsed };
        return { ok: false, message: limitLine(text) || S.serviceFailed };
      }
      const jwt = jwtPayload(b.access_token), uid = (b.user && b.user.id) || jwt.sub;
      if (!uid) return { ok: false, message: S.failed };
      const session = { access_token: b.access_token, refresh_token: b.refresh_token || "", expires_at: Number(b.expires_at) || Math.floor(now() / 1000) + (Number(b.expires_in) || 3600), uid, email: (b.user && b.user.email) || jwt.email || "" };
      keep(session);
      return { ok: true, session };
    } catch { return { ok: false, message: S.failed }; }
  }
  // where the sign-in returns to, kept when the email goes out: the email's link opens a page that knows no `next`
  const NEXT_KEY = "signin.next", NEXT_TTL_MS = 60 * 60 * 1000;
  function rememberNext(hash) {
    try { const s = store(); if (!s) return; const n = Gate.nextOf(hash); if (n) s.setItem(NEXT_KEY, JSON.stringify({ next: n, at: now() })); else s.removeItem(NEXT_KEY); } catch { }
  }
  // the hash kept within the hour, once (it is removed), else null: a link opened on another browser or device lands home
  function takeNext() {
    try {
      const s = store(); if (!s) return null;
      const v = JSON.parse(s.getItem(NEXT_KEY)); s.removeItem(NEXT_KEY);
      return v && typeof v.at === "number" && now() - v.at <= NEXT_TTL_MS ? Gate.nextOf(v.next) : null;
    } catch { return null; }
  }
  async function verifyCode(email, code) {
    const S = copy().signin || {};
    const e = String(email || "").trim(), c = String(code || "").replace(/\s+/g, "");
    if (!CODE_RE.test(c)) return { ok: false, message: S.codeWrong };
    try {
      const r = await deps.fetch(`${base()}/auth/v1/verify`, { method: "POST", headers: headers(null, { "Content-Type": "application/json" }), body: JSON.stringify({ type: "email", email: e, token: c }) });
      const b = r ? await bodyOf(r) : "";
      if (!r || !r.ok || !b || !b.access_token) return { ok: false, message: codeMessage(b, true) };
      const jwt = jwtPayload(b.access_token);
      const uid = (b.user && b.user.id) || jwt.sub;
      if (!uid) return { ok: false, message: S.failed };
      const session = { access_token: b.access_token, refresh_token: b.refresh_token || "", expires_at: Number(b.expires_at) || Math.floor(now() / 1000) + (Number(b.expires_in) || 3600), uid, email: (b.user && b.user.email) || jwt.email || e };
      keep(session);
      return { ok: true, session };
    } catch { return { ok: false, message: S.failed }; }
  }
  // the session on file, refreshed when it ends within five minutes; a refused refresh forgets it, a network failure
  // keeps it while it still works
  async function session() {
    const s = stored(); if (!s) return null;
    const left = s.expires_at - Math.floor(now() / 1000);
    if (left > REFRESH_S) return s;
    try {
      const r = await deps.fetch(`${base()}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: headers(null, { "Content-Type": "application/json" }), body: JSON.stringify({ refresh_token: s.refresh_token }) });
      if (!r || !r.ok) {
        if (r && r.status >= 400 && r.status < 500) { keep(null); return null; }   // the refresh token is spent or revoked
        return left > 0 ? s : null;
      }
      const b = await r.json(), jwt = jwtPayload(b.access_token);
      const next = { access_token: b.access_token, refresh_token: b.refresh_token || s.refresh_token, expires_at: Number(b.expires_at) || Math.floor(now() / 1000) + (Number(b.expires_in) || 3600), uid: (b.user && b.user.id) || jwt.sub || s.uid, email: (b.user && b.user.email) || jwt.email || s.email };
      keep(next); return next;
    } catch { return left > 0 ? s : null; }
  }
  // one object of the person's own folder, read with their token: the parsed JSON, or null when it is not there
  // (Storage answers 404, or 400 with "not found", for a missing object)
  async function readObject(sess, path) {
    if (!sess || !UID_RE.test(String(sess.uid || ""))) throw new Error("No session");
    const r = await deps.fetch(`${base()}/storage/v1/object/authenticated/${BUCKET}/${path}`, { headers: headers(sess.access_token) });
    if (r.ok) return r.json();
    const b = await bodyOf(r);
    if (r.status === 404 || (r.status === 400 && /not.?found/i.test(typeof b === "string" ? b : JSON.stringify(b)))) return null;
    throw new Error(`Storage answered ${r.status}`);
  }
  const readMap = sess => readObject(sess, `${sess && sess.uid}/map.json`);
  // the object, or null when there is none or it names another card (two ids that differ only by _ and - share a name)
  const readFeedback = (sess, cardId) => Promise.resolve().then(() => readObject(sess, feedbackPath(sess && sess.uid, cardId))).then(o => o && (o.card == null || o.card === cardId) ? o : null);
  async function writeFeedback(sess, cardId, obj) {
    if (!sess) throw new Error("No session");
    const path = feedbackPath(sess.uid, cardId);
    const r = await deps.fetch(`${base()}/storage/v1/object/${BUCKET}/${path}`, { method: "POST", headers: headers(sess.access_token, { "Content-Type": "application/json", "x-upsert": "true" }), body: JSON.stringify(obj) });
    if (!r.ok) throw new Error(`Storage answered ${r.status}`);
    return true;
  }
  async function signOut() {
    const s = stored(); keep(null);
    if (!s) return;
    try { await deps.fetch(`${base()}/auth/v1/logout`, { method: "POST", headers: headers(s.access_token) }); } catch { }
  }

  return { KEY, BUCKET, CHOICES, LINK_MAX, NEXT_KEY, sessionFromHash, errorFromHash, redirectTo, feedbackPath, cleanLink, feedbackObject, refusedMessage, codeMessage, emailFailure, MapGate, Gate,
    takeHash, stored, session, sendLink, sendCode, verifyCode, verifyLink, rememberNext, takeNext, readMap, readFeedback, writeFeedback, signOut };
});
