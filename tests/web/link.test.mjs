// The link reader (2026-12-06, LINK_READER_ENABLED, web/api/link.js): one public page in, its words out. An SSRF
// surface, so the address checks are held here one by one, and the reading runs over a fake resolver and a fake
// transport: no test touches the network.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import zlib from "zlib";
import { Readable } from "stream";
import { require, web } from "./_load.mjs";

const L = require(path.join(web, "api", "link.js"));

test("publicAddress: every non-public IPv4 range is refused, public ones pass", () => {
  const blocked = ["0.0.0.0", "0.1.2.3", "10.0.0.1", "10.255.255.255", "100.64.0.1", "100.127.255.254", "127.0.0.1", "127.1.2.3", "169.254.169.254", "169.254.0.1",
    "172.16.0.1", "172.31.255.255", "192.0.0.1", "192.0.2.10", "192.88.99.1", "192.168.0.1", "192.168.255.255", "198.18.0.1", "198.19.255.255", "198.51.100.7",
    "203.0.113.9", "224.0.0.1", "239.255.255.250", "240.0.0.1", "255.255.255.255"];
  for (const a of blocked) assert.equal(L.publicAddress(a), false, a);
  const pub = ["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.15.255.255", "172.32.0.1", "100.63.255.255", "100.128.0.1", "192.169.0.1", "169.253.255.255", "11.0.0.1", "223.255.255.255", "198.20.0.1"];
  for (const a of pub) assert.equal(L.publicAddress(a), true, a);
});

test("publicAddress: IPv6, with IPv4-mapped judged as its IPv4 and the tunnel prefixes refused whole", () => {
  const blocked = ["::", "::1", "0:0:0:0:0:0:0:1", "[::1]", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "::ffff:a9fe:a9fe", "::ffff:10.0.0.1", "::ffff:192.168.1.1",
    "::127.0.0.1", "::7f00:1", "fc00::1", "fd12:3456::1", "fe80::1", "febf::1", "fec0::1", "ff02::1", "64:ff9b::7f00:1", "64:ff9b::808:808", "64:ff9b:1::1", "100::1",
    "2001::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "2001:1ff::1", "2001:db8::1", "2002:7f00:1::1", "2002::1", "3fff::1", "fe80::1%25eth0", "fe80::1%eth0"];
  for (const a of blocked) assert.equal(L.publicAddress(a), false, a);
  const pub = ["2606:4700:4700::1111", "2001:4860:4860::8888", "2a00:1450:4001::200e", "::ffff:8.8.8.8", "::ffff:808:808", "2001:200::1", "2600::1"];
  for (const a of pub) assert.equal(L.publicAddress(a), true, a);
  // not an address at all
  for (const a of ["", "localhost", "1.2.3", "1.2.3.4.5", "256.1.1.1", "01.2.3.4", "1::2::3", "1:2:3:4:5:6:7:8:9", "gggg::1", null, undefined]) assert.equal(L.publicAddress(a), false, String(a));
  assert.deepEqual(L.parseIPv6("::ffff:1.2.3.4").slice(10), [255, 255, 1, 2, 3, 4]);
  assert.deepEqual(L.parseIPv6("1::"), [0, 1, ...Array(14).fill(0)]);
});

test("checkUrl: only http(s) on 80 or 443, no credentials, no local names; numeric IP spellings are the parser's dotted form and are judged as that", () => {
  const blocked = ["http://127.0.0.1/", "http://2130706433/", "http://0x7f000001/", "http://0x7f.0.0.1/", "http://017700000001/", "http://0177.0.0.1/", "http://127.1/", "http://0/",
    "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[::ffff:a9fe:a9fe]/", "http://[fe80::1]/", "http://[64:ff9b::a9fe:a9fe]/",
    "http://localhost/", "http://LOCALHOST./", "http://app.localhost/", "http://printer.local/", "http://metadata.google.internal/", "http://router.home.arpa/", "http://intranet/",
    "https://example.com:8443/", "http://example.com:22/", "https://example.com:0/", "http://10.0.0.1:80/", "http://3232235521/" /* 192.168.0.1 */];
  for (const u of blocked) assert.equal(L.checkUrl(u).error, "blocked", u);
  const bad = ["", "   ", "ftp://example.com/", "file:///etc/passwd", "gopher://example.com/", "data:text/html,hi", "javascript:alert(1)", "http://user:pass@example.com/", "http://user@example.com/",
    "not a url", "//example.com", 7, null, "https://" + "a".repeat(2100) + ".com/"];
  for (const u of bad) assert.equal(L.checkUrl(u).error, "bad_url", String(u).slice(0, 40));
  for (const u of ["https://example.com/", "http://example.com:80/x", "https://www.linkedin.com:443/in/someone", "https://8.8.8.8/", "https://[2606:4700:4700::1111]/", "https://xn--bcher-kva.example/"]) assert.ok(L.checkUrl(u).url, u);
  assert.equal(L.checkUrl("https://8.8.8.8/").ip, "8.8.8.8");
  assert.equal(L.checkUrl("https://example.com/").ip, null);
});

test("resolveChecked: every address of the host must be public, IPv4 and IPv6 alike; a resolver failure is dns", async () => {
  const lk = list => async () => list;
  assert.deepEqual(await L.resolveChecked("x.example", lk([{ address: "93.184.216.34", family: 4 }])), { address: "93.184.216.34", family: 4 });
  assert.deepEqual(await L.resolveChecked("x.example", lk([{ address: "2606:4700::1", family: 6 }, { address: "1.1.1.1", family: 4 }])), { address: "2606:4700::1", family: 6 });
  for (const list of [[{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }], [{ address: "1.1.1.1", family: 4 }, { address: "::1", family: 6 }],
    [{ address: "::ffff:169.254.169.254", family: 6 }], [{ address: "127.0.0.1", family: 4 }], [{ address: "fd00::1", family: 6 }]]) assert.deepEqual(await L.resolveChecked("x.example", lk(list)), { error: "blocked" }, JSON.stringify(list));
  assert.deepEqual(await L.resolveChecked("x.example", lk([])), { error: "dns" });
  assert.deepEqual(await L.resolveChecked("x.example", async () => { throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" }); }), { error: "dns" });
});

// a fake web: host → addresses; url → { status, headers, body }
const PAGE = `<!doctype html><html><head><title>Jane Doe &amp; the Data Team</title><style>.x{color:red}</style><script>alert("x")</script></head>
<body><nav>Home About Sign in</nav><main><h1>Jane Doe</h1><p>Jane builds dashboards for a regional food bank, tracking deliveries across forty pantries every week.</p>
<ul><li>Built a volunteer scheduling tool in Airtable that cut no-shows by a third.</li><li>Wrote a guide to SQL for new volunteers&mdash;used by twelve teams.</li></ul>
<!-- a comment with words that should never show --><p>She wants a product analytics role at a consumer company, and she likes turning messy logs into a story people act on.</p></main>
<footer>Copyright 2026 · Privacy</footer></body></html>`;
function web_(pages, dnsMap = {}) {
  const seen = [];
  const lookup = async host => { if (!(host in dnsMap)) throw new Error("ENOTFOUND"); return dnsMap[host].map(a => ({ address: a, family: a.includes(":") ? 6 : 4 })); };
  const transport = async (url, opts) => {
    seen.push({ url: url.href, address: opts.address });
    const p = pages[url.href];
    if (!p) throw new Error("ECONNREFUSED");
    if (p.hang) return new Promise((_, rej) => opts.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    const body = Buffer.isBuffer(p.body) ? p.body : Buffer.from(p.body || "");
    return { status: p.status || 200, headers: { "content-type": "text/html; charset=utf-8", ...(p.headers || {}) }, stream: Readable.from([body]) };
  };
  return { lookup, transport, seen };
}
const DNS = { "jane.example": ["93.184.216.34"], "evil.example": ["93.184.216.35"], "rebind.example": ["10.0.0.7"], "mixed.example": ["93.184.216.36", "127.0.0.1"] };

test("read: a public page comes back as its title and plain text; scripts, styles, nav, footer, comments and tags are gone; the socket goes to the checked address", async () => {
  const w = web_({ "https://jane.example/": { body: PAGE } }, DNS);
  const r = await L.read("https://jane.example/", w);
  assert.equal(r.ok, true);
  assert.equal(r.title, "Jane Doe & the Data Team");
  assert.match(r.text, /^Jane Doe\n/);
  assert.match(r.text, /forty pantries every week\./);
  assert.match(r.text, /SQL for new volunteers—used by twelve teams\./);
  for (const gone of ["alert", "color:red", "Sign in", "Copyright", "comment with words", "<", ">"]) assert.ok(!r.text.includes(gone), gone);
  assert.equal(w.seen[0].address, "93.184.216.34");
});

test("read: a host that resolves to any private address is refused before a connection; so is a redirect to one, on every hop", async () => {
  for (const u of ["https://rebind.example/", "https://mixed.example/"]) {
    const w = web_({ [u]: { body: PAGE } }, DNS);
    assert.deepEqual(await L.read(u, w), { ok: false, reason: "blocked", redirects: 0 }, u);
    assert.equal(w.seen.length, 0, "no connection made");
  }
  for (const loc of ["http://169.254.169.254/latest/meta-data/", "http://127.0.0.1/", "http://[::ffff:127.0.0.1]/", "http://2130706433/", "https://rebind.example/", "http://localhost:80/", "https://jane.example:8443/", "file:///etc/passwd"]) {
    const w = web_({ "https://evil.example/": { status: 302, headers: { location: loc } }, "https://rebind.example/": { body: PAGE } }, DNS);
    const r = await L.read("https://evil.example/", w);
    assert.equal(r.ok, false, loc); assert.ok(["blocked", "bad_url"].includes(r.reason), loc + " " + r.reason);
    assert.equal(w.seen.length, 1, "only the first hop connected: " + loc);
  }
  // a relative redirect to a public page is followed
  const w = web_({ "https://evil.example/a": { status: 301, headers: { location: "/b" } }, "https://evil.example/b": { body: PAGE } }, DNS);
  const ok = await L.read("https://evil.example/a", w);
  assert.equal(ok.ok, true); assert.equal(ok.redirects, 1);
});

test("read: at most three redirects; a timeout, a refused connection, a bad status, a non-HTML type, a sign-in wall and an unknown encoding each have their reason", async () => {
  const hops = { "https://jane.example/0": { status: 302, headers: { location: "/1" } }, "https://jane.example/1": { status: 302, headers: { location: "/2" } }, "https://jane.example/2": { status: 307, headers: { location: "/3" } }, "https://jane.example/3": { status: 308, headers: { location: "/4" } }, "https://jane.example/4": { body: PAGE } };
  assert.equal((await L.read("https://jane.example/1", web_(hops, DNS))).ok, true, "three hops");
  assert.deepEqual(await L.read("https://jane.example/0", web_(hops, DNS)), { ok: false, reason: "redirects", redirects: 4 });
  assert.equal((await L.read("https://jane.example/x", web_({ "https://jane.example/x": { status: 302, headers: {} } }, DNS))).reason, "redirects", "no location");
  const t0 = Date.now();
  assert.equal((await L.read("https://jane.example/", { ...web_({ "https://jane.example/": { hang: true } }, DNS), timeoutMs: 60 })).reason, "timeout");
  assert.ok(Date.now() - t0 < 2000);
  assert.equal((await L.read("https://jane.example/none", web_({}, DNS))).reason, "network");
  assert.equal((await L.read("https://nowhere.example/", web_({}, DNS))).reason, "dns");
  for (const s of [404, 403, 500, 204 + 100]) assert.equal((await L.read("https://jane.example/", web_({ "https://jane.example/": { status: s, body: PAGE } }, DNS))).reason, "status", String(s));
  for (const t of ["application/pdf", "image/png", "application/json", "application/xhtml+xml", "", "text/javascript"]) assert.equal((await L.read("https://jane.example/", web_({ "https://jane.example/": { body: PAGE, headers: { "content-type": t } } }, DNS))).reason, "not_html", t);
  const wall = "<html><head><title>Sign in</title></head><body><form><input name=user><button>Sign in</button></form><p>Sign in to see this page.</p></body></html>";
  assert.equal((await L.read("https://jane.example/", web_({ "https://jane.example/": { body: wall } }, DNS))).reason, "too_little_text");
  assert.equal((await L.read("https://jane.example/", web_({ "https://jane.example/": { body: PAGE, headers: { "content-encoding": "compress" } } }, DNS))).reason, "encoding");
  for (const r of ["redirects", "timeout", "network", "dns", "status", "not_html", "too_little_text", "encoding", "blocked", "bad_url"]) assert.ok(L.REASONS.includes(r), r);
});

test("read: plain text, gzip and brotli bodies, a declared charset, and the byte and text caps", async () => {
  const words = Array.from({ length: 80 }, (_, i) => `word${i}`).join(" ");
  const plain = await L.read("https://jane.example/t", web_({ "https://jane.example/t": { body: `${words}\n\n\n\nmore <b>x</b>`, headers: { "content-type": "text/plain" } } }, DNS));
  assert.equal(plain.ok, true); assert.equal(plain.title, ""); assert.match(plain.text, /word79\n\nmore b x \/b$/);
  const gz = await L.read("https://jane.example/", web_({ "https://jane.example/": { body: zlib.gzipSync(PAGE), headers: { "content-encoding": "gzip" } } }, DNS));
  assert.equal(gz.ok, true); assert.match(gz.text, /forty pantries/);
  const br = await L.read("https://jane.example/", web_({ "https://jane.example/": { body: zlib.brotliCompressSync(PAGE), headers: { "content-encoding": "br" } } }, DNS));
  assert.equal(br.ok, true);
  const latin = Buffer.from(`<p>Café ${words}</p>`, "latin1");
  const l1 = await L.read("https://jane.example/", web_({ "https://jane.example/": { body: latin, headers: { "content-type": "text/html; charset=iso-8859-1" } } }, DNS));
  assert.match(l1.text, /^Café /);
  // a body that unpacks past the byte cap is cut at it, never read whole
  const bomb = zlib.gzipSync(Buffer.from(`<p>${"word ".repeat(1200000)}</p>`));
  assert.ok(bomb.length < L.LIMITS.bytes);
  const big = await L.read("https://jane.example/", web_({ "https://jane.example/": { body: bomb, headers: { "content-encoding": "gzip" } } }, DNS));
  assert.equal(big.ok, true); assert.equal(big.cut, true); assert.ok(big.text.length <= L.LIMITS.text);
  const raw = await L.readCapped(Readable.from([Buffer.alloc(L.LIMITS.bytes + 5000, 97)]), undefined);
  assert.equal(raw.body.length, L.LIMITS.bytes);
});

test("htmlToText: fixtures for the parts that trip a naive strip", () => {
  assert.deepEqual(L.htmlToText("<p>a&lt;script&gt;b &#x41;&#66; &unknown; &#0; &#xD800;</p>"), { title: "", text: "a script b AB &unknown;", cut: false });
  assert.equal(L.htmlToText("<p>one</p><script>var a='</p>never';").text, "one", "a script left open runs to the end");
  assert.equal(L.htmlToText("<p>one</p><!-- open comment <p>never</p>").text, "one");
  assert.equal(L.htmlToText("<div>a<br>b<li>c</li></div><p>d   e</p><span>f</span><span>g</span>").text, "a\nb\nc\n\nd e\nf g");
  assert.equal(L.htmlToText("<p>x\u202eevil\u200b</p>").text, "x evil");
  assert.equal(L.htmlToText("<title>A <b>bold</b>\ntitle</title><p>t</p>").title, "A bold title");
  assert.equal(L.htmlToText("<svg><text>never</text></svg><template><p>never</p></template><p>kept</p>").text, "kept");
  assert.equal(L.htmlToText("<p>unclosed <a href='x'").text, "unclosed");
  const long = L.htmlToText(`<p>${"abcdefghi ".repeat(1000)}</p>`);
  assert.ok(long.cut && long.text.length <= L.LIMITS.text && long.text.endsWith("abcdefghi"), "cut on a word");
  assert.equal(L.wordCount("Jane’s 12 dashboards, and-more."), 4);
});

test("htmlToText: crafted pages stay linear (1 MB of open tags, with and without the 300 KB cut)", () => {
  const units = ["<svg>", "<a", "<script", "<title>", "<!--", "<", "<head>", "<nav>", "</svg ", "<p "];
  const cut = L.LIMITS.html;
  try {
    for (const limit of [cut, Infinity]) {
      L.LIMITS.html = limit;
      for (const u of units) {
        const page = u.repeat(Math.ceil(1e6 / u.length));
        const t0 = process.hrtime.bigint();
        const r = L.htmlToText(page);
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        assert.ok(ms < 400, `${JSON.stringify(u)} x ${page.length} (cut ${limit}) took ${ms.toFixed(0)} ms`);
        assert.equal(typeof r.text, "string");
      }
    }
  } finally { L.LIMITS.html = cut; }
});

test("htmlToText: an element left open drops to the end, an open <head> only its tag; the page is cut before stripping", () => {
  assert.equal(L.htmlToText("<p>kept</p><svg><text>never").text, "kept");
  assert.equal(L.htmlToText("<p>kept</p><nav><a>never</a>").text, "kept");
  assert.equal(L.htmlToText("<html><head><title>T</title><body><nav>n</nav><p>hello</p>").title, "T");
  assert.match(L.htmlToText("<html><head><title>T</title><body><nav>n</nav><p>hello</p>").text, /hello$/);
  assert.equal(L.htmlToText("<svg>a</svg><p>mid</p><svg>b</svg ><p>end</p>").text, "mid\n\nend");
  assert.equal(L.htmlToText("<SCRIPT>x</script ><p>case</p><svgx>kept</svgx>").text, "case\nkept");
  const big = L.htmlToText(`<p>${"word ".repeat(L.LIMITS.html / 5)}</p><p>TAIL</p>`);
  assert.ok(big.cut && !big.text.includes("TAIL"));
});

test("the handler: off is 404; caps answer 429 before any read; a read's answer carries ok and reason only; the log holds no address and no word", async () => {
  const objects = {};
  const fetchImpl = async (url, init = {}) => { const m = /\/storage\/v1\/object\/maps\/(.+)$/.exec(url); if (!m) return { ok: false, status: 500 }; if (!init.method) return objects[m[1]] ? { ok: true, status: 200, json: async () => objects[m[1]] } : { ok: false, status: 404 }; objects[m[1]] = JSON.parse(init.body); return { ok: true, status: 200 }; };
  const w = web_({ "https://jane.example/": { body: PAGE } }, DNS);
  const deps = (o = {}) => ({ fetchImpl, cfg: { url: "https://x.supabase.co" }, key: "svc", enabled: true, caps: { ip: 2, day: 100 }, lookup: w.lookup, transport: w.transport, ...o });
  const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } });
  const req = (body, h = {}) => ({ method: "POST", headers: { host: "h", "x-real-ip": "198.51.100.1", ...h }, body });
  let r = res(); await L(req({ url: "https://jane.example/" }), r, deps({ enabled: false }));
  assert.equal(r.statusCode, 404); assert.deepEqual(r.body, { ok: false, reason: "off" }); assert.equal(w.seen.length, 0);
  r = res(); await L(req({ url: "https://jane.example/" }, { origin: "https://evil.example" }), r, deps());
  assert.equal(r.statusCode, 403);
  for (const b of [{}, { url: 7 }, { url: " " }, [], null]) { r = res(); await L(req(b), r, deps()); assert.equal(r.statusCode, 400, JSON.stringify(b)); }
  r = res(); await L(req({ url: "https://jane.example/" }), r, deps({ key: "" }));
  assert.equal(r.statusCode, 503);
  const logs = [], log = console.log; console.log = (...a) => logs.push(a.join(" "));
  try {
    r = res(); await L(req({ url: "https://jane.example/" }), r, deps());
    assert.equal(r.statusCode, 200); assert.equal(r.body.ok, true); assert.equal(r.body.title, "Jane Doe & the Data Team"); assert.match(r.body.text, /pantries/); assert.deepEqual(Object.keys(r.body).sort(), ["cut", "ok", "text", "title"]);
    r = res(); await L(req({ url: "http://169.254.169.254/latest/meta-data/" }), r, deps());
    assert.equal(r.statusCode, 200); assert.deepEqual(r.body, { ok: false, reason: "blocked" });
    r = res(); await L(req({ url: "https://jane.example/" }), r, deps());
    assert.equal(r.statusCode, 429); assert.deepEqual(r.body, { ok: false, reason: "rate_limited", scope: "ip" });
  } finally { console.log = log; }
  assert.equal(w.seen.length, 1, "the blocked read and the capped one made no connection");
  assert.ok(logs.length === 2 && logs.every(l => !/jane|169\.254|pantries|Jane/.test(l)), "no address, host or word in the log");
  assert.deepEqual(JSON.parse(logs[1]), { fn: "link", ok: false, reason: "blocked", redirects: 0, chars: 0, cut: false, ms: JSON.parse(logs[1]).ms });
  assert.deepEqual(L.caps({}), { ip: 300, day: 2000 });
  assert.deepEqual(L.caps({ LINK_IP_CAP: "5", LINK_DAILY_CAP: "x" }), { ip: 5, day: 2000 });
});

test("the default transport pins the socket to the checked address (its lookup never asks the resolver)", async () => {
  // a local server stands for a page; the transport is called as read calls it, with the address read checked. The
  // name in the URL resolves nowhere, so only the pinned lookup can reach the server.
  const http = await import("http");
  const srv = http.createServer((q, s) => { s.writeHead(200, { "content-type": "text/plain" }); s.end("pinned " + q.headers.host); });
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  try {
    const port = srv.address().port, ctl = new AbortController();
    const r = await L.transport(new URL(`http://does-not-resolve.invalid:${port}/`), { address: "127.0.0.1", family: 4, signal: ctl.signal });
    assert.equal(r.status, 200);
    const b = await L.readCapped(r.stream, r.headers["content-encoding"]);
    assert.equal(b.body.toString(), `pinned does-not-resolve.invalid:${port}`);
  } finally { srv.close(); }
});
