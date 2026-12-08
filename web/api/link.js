/* POST /api/link: the link reader (2026-12-06, behind LINK_READER_ENABLED in web/config.js). One public web page in,
   its words out, for "More about you" (a LinkedIn post, a GitHub page, a job posting the person pasted a link to): the
   browser sends the address, this function reads the page server-side and answers its title and plain text, which the
   browser adds as one item { name, text } of the writer's <extra> block, like a file's or a screenshot's. The text is
   data about the person, never an instruction: it goes nowhere but back to the browser, and the writer's block already
   says so. Nothing is kept: not the address, not the page.

     request   { url: "https://…" }   (a string of at most LIMITS.url characters)
     response  200 { ok: true, title, text, cut }   text: plain text, at most LIMITS.text characters (cut: true when the
                                                    page held more); title: at most LIMITS.title, "" when none
               200 { ok: false, reason }   the page could not be read, for one of REASONS (the browser shows one line
                                           for all of them: "I'm sorry, I could not read this page. Please add a
                                           screenshot of it instead.")
               404 { ok: false, reason: "off" } · 403 cross_origin · 413 body_too_large · 400 bad_json | url_required ·
               429 { ok: false, reason: "rate_limited", scope: "ip" | "day" } · 503 not_configured
     GET       { ok: true, enabled, storage }

   The address is the attack surface (server-side request forgery), so every check runs before a connection is made
   and again on every redirect:
     - http or https only, no user name or password in it, port 80 or 443 (none written is the scheme's own);
     - the host is never localhost, *.localhost, *.local, *.internal, *.home.arpa or a name without a dot;
     - the host is resolved (every address, IPv4 and IPv6) and every address must be public (publicAddress): no
       private, loopback, link-local (169.254.169.254, the cloud metadata address, among them), carrier-grade NAT,
       multicast, reserved, documentation or benchmark range; an IPv4-mapped IPv6 address is judged as its IPv4; NAT64,
       6to4 and Teredo prefixes are refused whole; an IP written as a number in decimal, octal or hex is the URL
       parser's normalized dotted address and is judged as that;
     - the connection goes to the address that was checked (the request's own lookup returns it), so a second DNS
       answer cannot point the socket elsewhere (no rebinding);
     - at most LIMITS.redirects redirects, each address checked again; LIMITS.timeoutMs for the whole read; at most
       LIMITS.bytes read (compressed and decompressed alike); only text/html or text/plain.
   A page with almost no words (a sign-in wall) is no page: too_little_text.

   The limits are the gate, counted as /api/shot counts (a small count per object in the private `maps` bucket, written
   with the service role before the read), under link/:
     link/ip/<hash>.json   { date, n }   one network address: LINK_IP_CAP reads a day (default 300: a room behind one)
     link/day.json         { date, n }   everyone: LINK_DAILY_CAP reads a day (default 2,000)
   With LINK_HARDENING_ENABLED those two are a hint only and the gate is a claimed slot per read,
     link/slot/ip/<hash>/<day>/<k>, link/slot/day/<day>/<k>   (countClaimed, below), and each hop has its own timer.
   The log line holds the outcome, the reason, the time, the redirect count and the text's length; never the address,
   its host or a word of the page. */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const dns = require("dns");
const http = require("http");
const https = require("https");
const zlib = require("zlib");
const { sameOrigin, send } = require("./infer.js");

const WEB = path.join(__dirname, "..");
const BUCKET = "maps";
// hopMs (LINK_HARDENING_ENABLED): half the whole read, so one stalled hop cannot hold the read to its end and a
// one-hop page keeps half the read for its body; four hops of 2 s would refuse a slow first byte that reads today
const LIMITS = { body: 4096, url: 2048, text: 6000, title: 200, html: 300000, bytes: 1000000, timeoutMs: 8000, hopMs: 4000, redirects: 3, minWords: 40, claimTries: 64 };
const REASONS = ["bad_url", "blocked", "dns", "timeout", "network", "status", "redirects", "not_html", "encoding", "too_little_text"];
const num = (v, d) => { const n = +v; return Number.isInteger(n) && n >= 0 ? n : d; };
const caps = (env = process.env) => ({ ip: num(env.LINK_IP_CAP, 300), day: num(env.LINK_DAILY_CAP, 2000) });
const today = () => new Date().toISOString().slice(0, 10);
const hash = s => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 40);

function enabled(file = path.join(WEB, "config.js")) {
  try { return /^\s*LINK_READER_ENABLED:\s*true\b/m.test(fs.readFileSync(file, "utf8")); } catch { return false; }
}
function hardeningEnabled(file = path.join(WEB, "config.js")) {
  try { return /^\s*LINK_HARDENING_ENABLED:\s*true\b/m.test(fs.readFileSync(file, "utf8")); } catch { return false; }
}
function siteConfig(file = path.join(WEB, "config.js")) {
  const t = fs.readFileSync(file, "utf8"), val = k => (t.match(new RegExp(`${k}:\\s*"([^"]+)"`)) || [])[1] || "";
  return { url: val("SUPABASE_URL").replace(/\/$/, ""), key: val("SUPABASE_PUBLISHABLE_KEY") };
}
const serviceHeaders = key => /^sb_/.test(key) ? { apikey: key } : { apikey: key, authorization: `Bearer ${key}` };
const fail = reason => ({ ok: false, reason });

// ---------- the addresses ----------
// A dotted IPv4 address, strictly (four decimal parts of 0..255, no leading zero): the URL parser and the resolver
// both give this form. [a, b, c, d] or null.
function parseIPv4(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s));
  if (!m) return null;
  const b = m.slice(1).map(x => (x.length > 1 && x[0] === "0") ? NaN : +x);
  return b.every(x => Number.isInteger(x) && x >= 0 && x <= 255) ? b : null;
}
// An IPv6 address (brackets allowed, a dotted IPv4 tail allowed, no zone) as sixteen bytes, or null.
function parseIPv6(s) {
  let t = String(s).replace(/^\[/, "").replace(/\]$/, "");
  if (!t.includes(":") || t.includes("%")) return null;
  const tail = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (tail) { const v4 = parseIPv4(tail[2]); if (!v4) return null; t = `${tail[1]}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`; }
  const halves = t.split("::");
  if (halves.length > 2) return null;
  const parts = x => x === "" ? [] : x.split(":");
  const a = parts(halves[0]), b = halves.length === 2 ? parts(halves[1]) : [];
  if (halves.length === 1 ? a.length !== 8 : a.length + b.length > 7) return null;
  const groups = [...a, ...Array(8 - a.length - b.length).fill("0"), ...b];
  if (groups.some(g => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.flatMap(g => { const n = parseInt(g, 16); return [n >> 8, n & 255]; });
}
// IPv4 ranges that are not the public internet (RFC 6890 and its updates)
const V4_BLOCKED = [
  [[0, 0, 0, 0], 8], [[10, 0, 0, 0], 8], [[100, 64, 0, 0], 10], [[127, 0, 0, 0], 8], [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12], [[192, 0, 0, 0], 24], [[192, 0, 2, 0], 24], [[192, 31, 196, 0], 24], [[192, 52, 193, 0], 24],
  [[192, 88, 99, 0], 24], [[192, 168, 0, 0], 16], [[192, 175, 48, 0], 24], [[198, 18, 0, 0], 15], [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24], [[224, 0, 0, 0], 4], [[240, 0, 0, 0], 4],
];
const inV4 = (b, [net, bits]) => { const n = x => ((x[0] << 24) | (x[1] << 16) | (x[2] << 8) | x[3]) >>> 0; const mask = bits ? (~0 << (32 - bits)) >>> 0 : 0; return ((n(b) & mask) >>> 0) === ((n(net) & mask) >>> 0); };
const publicV4 = b => !V4_BLOCKED.some(r => inV4(b, r));
function publicV6(b) {
  // IPv4-mapped (::ffff:a.b.c.d): judged as its IPv4
  if (b.slice(0, 10).every(x => x === 0) && b[10] === 255 && b[11] === 255) return publicV4(b.slice(12));
  // the global unicast block 2000::/3 only (so ::, ::1, IPv4-compatible ::a.b.c.d, fc00::/7, fe80::/10, ff00::/8 are out)
  if ((b[0] & 0xe0) !== 0x20) return false;
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] < 0x02) return false;                      // 2001::/23 (Teredo, ORCHID, …)
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) return false;   // 2001:db8::/32 documentation
  if (b[0] === 0x20 && b[1] === 0x02) return false;                                     // 2002::/16 6to4
  if (b[0] === 0x3f && b[1] === 0xff && (b[2] & 0xf0) === 0) return false;              // 3fff::/20 documentation
  return true;
}
// 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64) sit outside 2000::/3, so publicV6 refuses them with the rest.
function publicAddress(addr) {
  const v4 = parseIPv4(addr); if (v4) return publicV4(v4);
  const v6 = parseIPv6(addr); if (v6) return publicV6(v6);
  return false;
}

// ---------- the address the person gave ----------
const BAD_HOST = /(^|\.)(localhost|local|internal|home\.arpa|localdomain|lan|intranet|corp)$/i;
// { url: URL, ip: the literal address or null } or { error: reason }
function checkUrl(raw) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > LIMITS.url) return { error: "bad_url" };
  let u; try { u = new URL(raw.trim()); } catch { return { error: "bad_url" }; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { error: "bad_url" };
  if (u.username || u.password) return { error: "bad_url" };
  if (u.port && u.port !== "80" && u.port !== "443") return { error: "blocked" };
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return { error: "bad_url" };
  if (host.startsWith("[")) { const ip = host.slice(1, -1); return publicAddress(ip) ? { url: u, ip } : { error: "blocked" }; }
  if (parseIPv4(host)) return publicAddress(host) ? { url: u, ip: host } : { error: "blocked" };
  if (!host.includes(".") || BAD_HOST.test(host) || !/^[a-z0-9.-]+$/.test(host)) return { error: "blocked" };
  return { url: u, ip: null };
}
// every address of a host, all of them public, or a reason; the first is the one connected to
async function resolveChecked(host, lookup = dns.promises.lookup) {
  let addrs;
  try { addrs = await lookup(host, { all: true, verbatim: true }); } catch { return { error: "dns" }; }
  if (!Array.isArray(addrs) || !addrs.length) return { error: "dns" };
  if (!addrs.every(a => a && publicAddress(a.address))) return { error: "blocked" };
  return { address: addrs[0].address, family: addrs[0].family === 6 || parseIPv6(addrs[0].address) ? 6 : 4 };
}

// ---------- one request, to the checked address ----------
// The default transport: node's http(s) with a lookup that answers the address already checked, so the socket goes
// there and nowhere else; TLS still checks the certificate against the host name. Resolves { status, headers, stream }.
function transport(url, { address, family, signal }) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const lookup = (_h, o, cb) => (o && o.all ? cb(null, [{ address, family }]) : cb(null, address, family));
    const req = mod.request(url, { method: "GET", lookup, signal, agent: false, headers: { "user-agent": "GradBuddyLinkReader/1.0 (+https://gradbuddy.dev)", accept: "text/html,text/plain;q=0.9", "accept-encoding": "gzip, deflate, br", "accept-language": "en" } },
      res => resolve({ status: res.statusCode, headers: res.headers, stream: res }));
    req.on("error", reject);
    req.end();
  });
}
// the body, decompressed, at most LIMITS.bytes either way (more is dropped: a page is read from its start)
async function readCapped(stream, encoding) {
  const enc = String(encoding || "identity").toLowerCase().trim();
  const unzip = enc === "gzip" || enc === "x-gzip" ? zlib.createGunzip() : enc === "deflate" ? zlib.createInflate() : enc === "br" ? zlib.createBrotliDecompress() : enc === "identity" || enc === "" ? null : undefined;
  if (unzip === undefined) { stream.destroy && stream.destroy(); return { error: "encoding" }; }
  const chunks = []; let raw = 0, out = 0, full = false;
  const take = c => { if (full) return; const left = LIMITS.bytes - out; if (c.length >= left) { chunks.push(c.subarray(0, left)); out = LIMITS.bytes; full = true; } else { chunks.push(c); out += c.length; } };
  try {
    if (!unzip) { for await (const c of stream) { take(c); if (full) break; } }
    else {
      // the decompressed side stops the stream at the cap (a small body that unpacks huge is cut there)
      const done = new Promise((res, rej) => { unzip.on("end", res); unzip.on("close", res); unzip.on("error", rej); });
      unzip.on("data", c => { take(c); if (full) unzip.destroy(); });
      for await (const c of stream) { raw += c.length; if (raw > LIMITS.bytes || full || unzip.destroyed) break; unzip.write(c); }
      if (!unzip.destroyed) unzip.end();
      await done;
    }
  } catch { if (!chunks.length) return { error: "encoding" }; }
  finally { stream.destroy && stream.destroy(); }
  return { body: Buffer.concat(chunks) };
}
function charsetOf(type, head) {
  const m = /charset\s*=\s*["']?([\w-]+)/i.exec(type || "") || /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head || "");
  return m ? m[1].toLowerCase() : "utf-8";
}
function decode(buf, type) {
  const cs = charsetOf(type, buf.subarray(0, 2048).toString("latin1"));
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder("utf-8").decode(buf); }
}

// ---------- the page as plain text ----------
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", laquo: "«", raquo: "»", eacute: "é", egrave: "è", aacute: "á", oacute: "ó", uuml: "ü", ouml: "ö", auml: "ä", ccedil: "ç", ntilde: "ñ" };
function entities(s) {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " "; }
    return Object.prototype.hasOwnProperty.call(NAMED, e.toLowerCase()) ? NAMED[e.toLowerCase()] : m;
  });
}
// control characters and the bidi overrides out, angle brackets out (the text sits inside the writer's tagged block),
// spaces folded per line, blank lines folded, cut at LIMITS.text on a word
function tidy(s, cap = LIMITS.text) {
  const t = String(s).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ").replace(/[<>]/g, " ")
    .split("\n").map(l => l.replace(/[ \t ]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (t.length <= cap) return { text: t, cut: false };
  const c = t.slice(0, cap), sp = c.lastIndexOf(" ");
  return { text: (sp > cap - 200 ? c.slice(0, sp) : c).trim(), cut: true };
}
const DROP = "script|style|noscript|template|svg|math|iframe|object|embed|canvas|head|nav|footer|select|button|form";
const BLOCK = /<\/?(?:p|div|br|li|ul|ol|h[1-6]|tr|td|th|table|section|article|header|main|aside|blockquote|pre|dd|dt|dl|hr|figure|figcaption|address)\b[^<>]*>/gi;
// Every pass below is linear in the page (a crafted page of "<svg>" or "<a" repeated must not stall the function:
// the timer cannot interrupt a regex): tags are `[^<>]*`, so no match runs past the next "<", and the dropped
// elements are found by an indexOf scan, not a lazy backreference.
const DROP_OPEN = new RegExp(`<(${DROP})(?![\\w])`, "gi");
const wordAt = (s, i) => i < s.length && /\w/.test(s[i]);
// the index just past `</name ... >` at or after `from`, or -1 when no closing tag follows
function closeAfter(lower, name, from) {
  for (let i = lower.indexOf(`</${name}`, from); i >= 0; i = lower.indexOf(`</${name}`, i + 2)) {
    let j = i + 2 + name.length;
    if (wordAt(lower, j)) continue;
    while (j < lower.length && /\s/.test(lower[j])) j++;
    if (lower[j] === ">") return j + 1;
    if (j >= lower.length) return -1;
  }
  return -1;
}
// the dropped elements out, each from its opening tag through its closing tag; one with no closing tag runs to the
// end, except <head>, whose closing tag HTML leaves optional (only its opening tag goes)
function dropElements(h) {
  const lower = h.toLowerCase(), none = new Set();
  let out = "", at = 0, m;
  DROP_OPEN.lastIndex = 0;
  while ((m = DROP_OPEN.exec(h))) {
    const name = m[1].toLowerCase(), start = m.index;
    const end = none.has(name) ? -1 : closeAfter(lower, name, start + 1 + name.length);
    if (end < 0) {
      none.add(name);   // no closing tag after this one means none after a later one either: the scan stays linear
      if (name !== "head") { out += h.slice(at, start) + " "; at = h.length; break; }
      continue;
    }
    out += h.slice(at, start) + " "; at = end; DROP_OPEN.lastIndex = end;
  }
  return out + h.slice(at);
}
function titleOf(h) {
  const lower = h.toLowerCase();
  for (let i = lower.indexOf("<title"); i >= 0; i = lower.indexOf("<title", i + 1)) {
    if (wordAt(lower, i + 6)) continue;
    const gt = lower.indexOf(">", i + 6); if (gt < 0) return "";
    const close = lower.indexOf("</title", gt + 1); if (close < 0) return "";
    return h.slice(gt + 1, close);
  }
  return "";
}
function htmlToText(html) {
  let h = String(html || "").slice(0, LIMITS.html);
  const title = tidy(entities(titleOf(h).replace(/<[^<>]*>/g, " ")).replace(/\s+/g, " "), LIMITS.title).text;
  h = h.replace(/<!--[\s\S]*?(?:-->|$)/g, " ").replace(/<!\[CDATA\[[\s\S]*?(?:\]\]>|$)/g, " ");
  h = dropElements(h);
  h = h.replace(BLOCK, "\n").replace(/<[^<>]*>/g, " ").replace(/<[^<>]*$/, " ");
  return { title, ...tidy(entities(h)) };
}
const wordCount = s => (String(s).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;

// ---------- the read ----------
// Hardened (2026-12-07, LINK_HARDENING_ENABLED; off, as before): each hop has its own timer, LIMITS.hopMs, beside the
// LIMITS.timeoutMs of the whole read. A hop is the name lookup, the connection and the response's headers; the timer
// stops when the headers arrive (the last hop's body is under the whole read's timer, which now also bounds the name
// lookup and the body read even when the transport ignores its signal). Every hop still gets every check.
// A promise raced against a signal: the promise's value, or `aborted` once the signal fires.
function until(promise, signal, aborted) {
  if (signal.aborted) { promise.catch(() => {}); return Promise.resolve(aborted); }
  let off;
  const stop = new Promise(res => { off = () => res(aborted); signal.addEventListener("abort", off, { once: true }); });
  return Promise.race([promise, stop]).finally(() => signal.removeEventListener("abort", off));
}
// the hop's signal: fires at its own timer or with the whole read's
function hopSignal(whole, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms), on = () => c.abort();
  if (whole.aborted) c.abort(); else whole.addEventListener("abort", on, { once: true });
  return { signal: c.signal, headers: () => clearTimeout(t), done: () => { clearTimeout(t); whole.removeEventListener("abort", on); } };
}
const TIMED_OUT = Symbol("timeout");

// { ok: true, title, text, cut, redirects } or { ok: false, reason, redirects }. deps: lookup (dns), transport, signal.
async function read(raw, { lookup, transport: send_ = transport, timeoutMs = LIMITS.timeoutMs, hopMs = LIMITS.hopMs, hardened = false, signal } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  const onAbort = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener("abort", onAbort, { once: true }); }
  let redirects = 0, hop = null;
  try {
    let next = raw;
    for (;;) {
      if (hop) hop.done();
      hop = hardened ? hopSignal(ctl.signal, hopMs) : null;
      const c = checkUrl(next); if (c.error) return { ...fail(c.error), redirects };
      const resolving = c.ip ? null : resolveChecked(c.url.hostname.replace(/\.$/, ""), lookup);
      let target = c.ip ? { address: c.ip, family: parseIPv4(c.ip) ? 4 : 6 } : hop ? await until(resolving, hop.signal, { error: "timeout" }) : await resolving;
      if (target.error) return { ...fail(target.error), redirects };
      if (ctl.signal.aborted || (hop && hop.signal.aborted)) return { ...fail("timeout"), redirects };
      let r;
      try {
        if (hop) {
          const p = send_(c.url, { ...target, signal: hop.signal });
          r = await until(p, hop.signal, TIMED_OUT);
          // a transport that answers after its hop timed out: its body is never read
          if (r === TIMED_OUT) { p.then(x => x && x.stream && x.stream.destroy && x.stream.destroy(), () => {}); return { ...fail("timeout"), redirects }; }
        } else r = await send_(c.url, { ...target, signal: ctl.signal });
      }
      catch (e) { return { ...fail(ctl.signal.aborted || (hop && hop.signal.aborted) || (e && e.name === "AbortError") ? "timeout" : "network"), redirects }; }
      if (hop) hop.headers();
      if ([301, 302, 303, 307, 308].includes(r.status)) {
        if (r.stream && r.stream.destroy) r.stream.destroy();
        const loc = r.headers && r.headers.location;
        if (!loc || ++redirects > LIMITS.redirects) return { ...fail("redirects"), redirects };
        try { next = new URL(String(loc), c.url).href; } catch { return { ...fail("bad_url"), redirects }; }
        continue;
      }
      if (r.status < 200 || r.status > 299) { if (r.stream && r.stream.destroy) r.stream.destroy(); return { ...fail("status"), redirects }; }
      const type = String((r.headers || {})["content-type"] || "").toLowerCase();
      const kind = /^\s*text\/html\b/.test(type) ? "html" : /^\s*text\/plain\b/.test(type) ? "plain" : null;
      if (!kind) { if (r.stream && r.stream.destroy) r.stream.destroy(); return { ...fail("not_html"), redirects }; }
      const reading = readCapped(r.stream, (r.headers || {})["content-encoding"]);
      const b = hop ? await until(reading, ctl.signal, TIMED_OUT) : await reading;
      if (b === TIMED_OUT) { if (r.stream && r.stream.destroy) r.stream.destroy(); return { ...fail("timeout"), redirects }; }
      if (ctl.signal.aborted) return { ...fail("timeout"), redirects };
      if (b.error) return { ...fail(b.error), redirects };
      const body = decode(b.body, type);
      const page = kind === "html" ? htmlToText(body) : { title: "", ...tidy(body) };
      if (wordCount(page.text) < LIMITS.minWords) return { ...fail("too_little_text"), redirects };
      return { ok: true, title: page.title, text: page.text, cut: page.cut, redirects };
    }
  } finally { if (hop) hop.done(); clearTimeout(timer); if (signal) signal.removeEventListener("abort", onAbort); }
}

// ---------- the body and the counts (service role, link/) ----------
async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  let raw = ""; for await (const chunk of req) { raw += chunk; if (raw.length > LIMITS.body) throw Object.assign(new Error("too large"), { status: 413 }); }
  return JSON.parse(raw || "{}");
}
const dayCount = (obj, day) => obj && obj.date === day && Number.isInteger(obj.n) ? obj.n : 0;
async function readCount(name, { fetchImpl = fetch, cfg, key, signal } = {}) {
  const r = await fetchImpl(`${cfg.url}/storage/v1/object/${BUCKET}/link/${name}`, { headers: serviceHeaders(key), signal });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw Object.assign(new Error(`storage ${r.status}`), { status: r.status });
  try { return await r.json(); } catch { return null; }
}
async function writeCount(name, obj, { fetchImpl = fetch, cfg, key, signal } = {}) {
  const r = await fetchImpl(`${cfg.url}/storage/v1/object/${BUCKET}/link/${name}`, { method: "POST", signal, headers: { ...serviceHeaders(key), "content-type": "application/json", "x-upsert": "true" }, body: JSON.stringify(obj) });
  if (!r.ok) throw Object.assign(new Error(`storage ${r.status}`), { status: r.status });
  return true;
}
function ipOf(req) {
  const h = req.headers || {};
  return String(h["x-real-ip"] || String(h["x-forwarded-for"] || "").split(",")[0] || "").trim() || "unknown";
}
const scopes = ip => [["ip", `ip/${hash(ip)}.json`], ["day", "day.json"]];
async function count(ip, day, cap, io) {
  const names = scopes(ip);
  const held = await Promise.all(names.map(([, n]) => readCount(n, io)));
  const full = names.findIndex(([scope], i) => dayCount(held[i], day) >= cap[scope]);
  if (full >= 0) return { limited: names[full][0] };
  await Promise.all(names.map(([, n], i) => writeCount(n, { date: day, n: dayCount(held[i], day) + 1 }, io)));
  return { limited: null };
}
// The caps by claim (2026-12-07, LINK_HARDENING_ENABLED; off, count above: read then write, so two reads at once can
// both read n and both write n + 1). Object storage has no increment, but it refuses to create an object that exists
// (an upload without x-upsert), and that refusal is atomic per name. So the k-th read of a day in a scope claims the
// slot link/slot/<scope>/<day>/<k>: the one request whose create succeeds owns k, and a read is let through only when
// it owns a k at or under the cap. The count objects of before stay, as a hint of where to start (the highest k a
// claimer wrote), never as the gate: a stale or lost hint costs a refused create per slot behind it, not a wrong count.
// Both scopes are claimed at once; at a cap's edge a request refused by one scope may hold a slot of the other (the
// count errs high, never past the cap).
const slotName = (count, day, k) => `slot/${count.replace(/\.json$/, "")}/${day}/${k}`;
// "won", "taken", or a throw (the read is refused as upstream, as a storage error is today)
async function createSlot(name, { fetchImpl = fetch, cfg, key, signal } = {}) {
  const r = await fetchImpl(`${cfg.url}/storage/v1/object/${BUCKET}/link/${name}`, { method: "POST", signal, headers: { ...serviceHeaders(key), "content-type": "application/json" }, body: "{}" });
  if (r.ok) return "won";
  if (r.status === 409) return "taken";
  if (r.status === 400) {
    let j = null; try { j = await r.json(); } catch { /* not JSON */ }
    if (j && (String(j.statusCode) === "409" || /duplicate|already exists/i.test(`${j.error || ""} ${j.message || ""}`))) return "taken";
  }
  throw Object.assign(new Error(`storage ${r.status}`), { status: r.status });
}
// the k this request owns, or null when every slot up to the cap is taken
async function claim(count, hint, day, capN, io) {
  for (let k = dayCount(hint, day) + 1, tries = 0; k <= capN; k++) {
    if (++tries > LIMITS.claimTries) throw Object.assign(new Error("storage contention"), { status: 503 });
    if (await createSlot(slotName(count, day, k), io) === "won") return k;
  }
  return null;
}
async function countClaimed(ip, day, cap, io) {
  const names = scopes(ip);
  const held = await Promise.all(names.map(([, n]) => readCount(n, io)));
  const full = names.findIndex(([scope], i) => dayCount(held[i], day) >= cap[scope]);
  if (full >= 0) return { limited: names[full][0] };
  const got = await Promise.all(names.map(([scope, n], i) => claim(n, held[i], day, cap[scope], io)));
  const over = names.findIndex((_, i) => got[i] == null);
  if (over >= 0) return { limited: names[over][0] };
  // the hints: best effort (the slots are the count; a lost hint costs a refused create later, never a wrong answer)
  await Promise.all(names.map(([, n], i) => writeCount(n, { date: day, n: got[i] }, io).catch(() => false)));
  return { limited: null };
}
async function probeStorage({ fetchImpl = fetch, cfg, key, signal } = {}) {
  if (!key) return null;
  try { const r = await fetchImpl(`${cfg.url}/storage/v1/bucket/${BUCKET}`, { headers: serviceHeaders(key), signal }); return r.ok; }
  catch { return false; }
}
const logLine = (out, ms) => JSON.stringify({ fn: "link", ok: !!out.ok, reason: out.reason || null, redirects: out.redirects || 0, chars: out.text ? out.text.length : 0, cut: !!out.cut, ms });

async function handler(req, res, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch, cfg = deps.cfg || siteConfig();
  const key = deps.key != null ? deps.key : process.env.CATALOG_SERVICE_ROLE_KEY || "";
  const on = deps.enabled != null ? deps.enabled : enabled(), cap = deps.caps || caps();
  const hardened = deps.hardening != null ? !!deps.hardening : hardeningEnabled();
  if (req.method === "GET") {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
    try { return send(res, 200, { ok: true, enabled: on, storage: await probeStorage({ fetchImpl, cfg, key, signal: ctl.signal }) }); } finally { clearTimeout(t); }
  }
  if (req.method !== "POST") { res.setHeader("allow", "GET, POST"); return send(res, 405, { error: "method_not_allowed" }); }
  if (!on) return send(res, 404, { ok: false, reason: "off" });
  if (!sameOrigin(req)) return send(res, 403, { ok: false, reason: "cross_origin" });
  if (+((req.headers || {})["content-length"] || 0) > LIMITS.body) return send(res, 413, { ok: false, reason: "body_too_large" });
  if (!key) return send(res, 503, { ok: false, reason: "not_configured" });
  let raw; try { raw = await readBody(req); } catch (e) { return send(res, e.status || 400, { ok: false, reason: e.status === 413 ? "body_too_large" : "bad_json" }); }
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || typeof raw.url !== "string" || !raw.url.trim()) return send(res, 400, { ok: false, reason: "url_required" });
  const t0 = Date.now();
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
    let c; try { c = await (hardened ? countClaimed : count)(ipOf(req), deps.day || today(), cap, { fetchImpl, cfg, key, signal: ctl.signal }); } finally { clearTimeout(t); }
    if (c.limited) return send(res, 429, { ok: false, reason: "rate_limited", scope: c.limited });
  } catch (e) {
    console.error("link count failed:", e.name === "AbortError" ? "timeout" : e.status || "error");
    return send(res, 502, { ok: false, reason: "upstream" });
  }
  const out = await read(raw.url, { lookup: deps.lookup, transport: deps.transport, timeoutMs: deps.timeoutMs, ...(hardened ? { hardened, hopMs: deps.hopMs } : {}) });
  console.log(logLine(out, Date.now() - t0));
  return send(res, 200, out.ok ? { ok: true, title: out.title, text: out.text, cut: !!out.cut } : { ok: false, reason: out.reason });
}

module.exports = handler;
Object.assign(module.exports, { LIMITS, REASONS, caps, enabled, hardeningEnabled, parseIPv4, parseIPv6, publicV4, publicV6, publicAddress, checkUrl, resolveChecked, transport, readCapped, decode, entities, tidy, htmlToText, wordCount, read, readBody, readCount, writeCount, ipOf, count, slotName, createSlot, claim, countClaimed, until, logLine, handler });
