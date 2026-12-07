// web/build_stamp.mjs and web/assets.js (2026-11-29): the host's build stamps a hash of each static file into the
// address it is asked for at. The tests stamp a copy of web/ (never web/ itself) and check that every address the
// page asks for carries the hash of the bytes it gets, that the repository's own copy stays unstamped, and that the
// switch and the host's rule are what the script and the page expect.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { root } from "./_load.mjs";

const web = path.join(root, "web");
const require = createRequire(import.meta.url);
const sha = f => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 12);
const run = (dir, ...args) => execFileSync("node", [path.join(dir, "build_stamp.mjs"), ...args], { encoding: "utf8" });
// a copy of web/ without the two largest data files' weight mattering: everything is copied, it is 30 MB once
let copy = null;
const stamped = () => {
  if (copy) return copy;
  copy = fs.mkdtempSync(path.join(os.tmpdir(), "stamp-"));
  fs.cpSync(web, copy, { recursive: true });
  return copy;
};
test.after(() => { if (copy) fs.rmSync(copy, { recursive: true, force: true }); });

test("the repository's copy is unstamped: assetUrl returns the path, and no address carries ?v=", () => {
  const A = require(path.join(web, "assets.js"));
  assert.deepEqual(A.HASHES, {});
  assert.equal(A.assetUrl("data/graph_mba.json"), "data/graph_mba.json");
  for (const f of ["index.html", "tokens/styles.css"]) assert.ok(!/\?v=/.test(fs.readFileSync(path.join(web, f), "utf8")), `${f} is stamped in the repository`);
});

test("with the switch off (as committed, or read from config.js) the script changes nothing", () => {
  const dir = stamped(), before = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  const config = fs.readFileSync(path.join(web, "config.js"), "utf8");
  if (/^\s*ASSET_STAMP_ENABLED:\s*false\b/m.test(config)) {
    assert.match(run(dir), /off, nothing stamped/);
    assert.equal(fs.readFileSync(path.join(dir, "index.html"), "utf8"), before);
  }
  assert.match(config, /^\s*ASSET_STAMP_ENABLED:\s*(true|false),/m, "config.js names the switch the script reads");
});

test("stamped: every local tag in index.html carries the hash of the file it names", () => {
  const dir = stamped(); run(dir, "--force");
  const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  const tags = [...html.matchAll(/\b(?:src|href)="([^":#]+\.(?:js|css|json))(\?v=([0-9a-f]+))?"/g)];
  assert.ok(tags.length >= 30, `found ${tags.length} local tags`);
  for (const [, file, , v] of tags) assert.equal(v, sha(path.join(dir, file)), `${file} is stamped with the hash of its bytes`);
  assert.ok(!/cdnjs[^"]*\?v=|googleapis[^"]*\?v=/.test(html), "a file on another host is never stamped");
});

test("stamped: the token stylesheet's imports carry their files' hashes, and its own tag the hash of the rewritten sheet", () => {
  const dir = stamped();
  const css = fs.readFileSync(path.join(dir, "tokens/styles.css"), "utf8");
  const imports = [...css.matchAll(/@import\s+"\.\/([^"?]+)\?v=([0-9a-f]+)"/g)];
  assert.equal(imports.length, 6);
  for (const [, f, v] of imports) assert.equal(v, sha(path.join(dir, "tokens", f)));
  assert.ok(fs.readFileSync(path.join(dir, "index.html"), "utf8").includes(`tokens/styles.css?v=${sha(path.join(dir, "tokens/styles.css"))}`));
});

test("stamped: assetUrl gives every data file its hash, and leaves anything else alone", () => {
  const dir = stamped();
  delete require.cache[require.resolve(path.join(dir, "assets.js"))];
  const A = require(path.join(dir, "assets.js"));
  const data = [];
  (function walk(rel) { for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) { const r = path.posix.join(rel, e.name); if (e.isDirectory()) walk(r); else if (r.endsWith(".json")) data.push(r); } })("data");
  assert.deepEqual(Object.keys(A.HASHES).sort(), [...data, "jobs_worker.js"].sort());
  for (const f of [...data, "jobs_worker.js"]) assert.equal(A.assetUrl(f), `${f}?v=${sha(path.join(dir, f))}`);
  assert.equal(A.assetUrl("data/missing.json"), "data/missing.json");
  assert.equal(A.assetUrl("toString"), "toString", "a name on Object.prototype is not a file");
  assert.equal(A.assetUrl("api/open"), "api/open");
});

test("stamped: the worker's imports carry their files' hashes, and app.js starts it and names the postings through assetUrl", () => {
  const dir = stamped();
  const w = fs.readFileSync(path.join(dir, "jobs_worker.js"), "utf8");
  const call = w.match(/importScripts\(([^)]*)\)/)[1];
  const imports = [...call.matchAll(/"([^"?]+\.js)\?v=([0-9a-f]+)"/g)];
  assert.deepEqual(imports.map(m => m[1]), ["copy.js", "jobs.js"]);
  for (const [, f, v] of imports) assert.equal(v, sha(path.join(dir, f)));
  assert.ok(!/importScripts\([^)]*"[^"?]+\.js"/.test(w), "no import is left unstamped");
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.ok(app.includes('new Worker(assetUrl("jobs_worker.js"))') && app.includes('url: assetUrl("data/jobs_open.json")'));
  assert.ok(!/\?v=/.test(fs.readFileSync(path.join(web, "jobs_worker.js"), "utf8")), "the repository's worker is unstamped");
});

test("stamped: a second run changes nothing", () => {
  const dir = stamped(), files = ["index.html", "tokens/styles.css", "assets.js", "jobs_worker.js"];
  const before = files.map(f => fs.readFileSync(path.join(dir, f), "utf8"));
  run(dir, "--force");
  files.forEach((f, i) => assert.equal(fs.readFileSync(path.join(dir, f), "utf8"), before[i], f));
});

test("stamped: a changed data file gets a new address, and nothing else that names no changed file does", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stamp2-"));
  try {
    for (const f of ["index.html", "assets.js", "build_stamp.mjs", "config.js", "app.js", "style.css"]) fs.copyFileSync(path.join(web, f), path.join(dir, f));
    fs.cpSync(path.join(web, "tokens"), path.join(dir, "tokens"), { recursive: true });
    fs.mkdirSync(path.join(dir, "data")); fs.writeFileSync(path.join(dir, "data/a.json"), '{"n":1}'); fs.writeFileSync(path.join(dir, "data/b.json"), '{"n":2}');
    const pristine = Object.fromEntries(["index.html", "assets.js", "tokens/styles.css"].map(f => [f, fs.readFileSync(path.join(dir, f))]));
    const stamp = () => { for (const [f, b] of Object.entries(pristine)) fs.writeFileSync(path.join(dir, f), b); run(dir, "--force"); delete require.cache[require.resolve(path.join(dir, "assets.js"))]; return { A: require(path.join(dir, "assets.js")), html: fs.readFileSync(path.join(dir, "index.html"), "utf8") }; };
    const one = stamp(); const app1 = one.html.match(/app\.js\?v=([0-9a-f]+)/)[1], a1 = one.A.assetUrl("data/a.json"), b1 = one.A.assetUrl("data/b.json"), as1 = one.html.match(/assets\.js\?v=([0-9a-f]+)/)[1];
    fs.writeFileSync(path.join(dir, "data/a.json"), '{"n":3}');
    const two = stamp();
    assert.notEqual(two.A.assetUrl("data/a.json"), a1, "the changed file has a new address");
    assert.equal(two.A.assetUrl("data/b.json"), b1, "an unchanged file keeps its address, so the browser keeps its copy");
    assert.equal(two.html.match(/app\.js\?v=([0-9a-f]+)/)[1], app1, "a script that did not change keeps its address");
    assert.notEqual(two.html.match(/assets\.js\?v=([0-9a-f]+)/)[1], as1, "the table changed, so assets.js has a new address");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the page asks for its data through assetUrl, and assets.js loads before the scripts that ask", () => {
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8");
  const order = [...html.matchAll(/<script src="([a-z_]+\.js)"/g)].map(m => m[1]);
  assert.ok(order.indexOf("assets.js") > -1 && order.indexOf("assets.js") < order.indexOf("catalog.js") && order.indexOf("assets.js") < order.indexOf("atlas.js") && order.indexOf("assets.js") < order.indexOf("app.js"));
  for (const f of ["atlas.js", "catalog.js"]) assert.match(fs.readFileSync(path.join(web, f), "utf8"), /load: url => fetch\(root\.assetUrl \? root\.assetUrl\(url\) : url\)/, `${f}'s loader asks through assetUrl`);
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.ok(!/fetch\(["'`]data\//.test(app), "app.js fetches no data file by a bare path");
});

test("vercel.json runs the stamp at build and keeps only stamped addresses for a year", () => {
  const v = JSON.parse(fs.readFileSync(path.join(web, "vercel.json"), "utf8"));
  assert.equal(v.buildCommand, "node build_stamp.mjs");
  assert.equal(v.outputDirectory, ".", "with a build command the host looks for public/ unless told the files are served where they are");
  assert.equal(v.headers.length, 1);
  const h = v.headers[0];
  assert.deepEqual(h.has, [{ type: "query", key: "v" }], "the rule applies only to an address that carries ?v=");
  assert.ok(new RegExp("^" + h.source.replace("/(", "/(") + "$").test("/data/graph.json") && !new RegExp("^" + h.source + "$").test("/api/open"), "never a function's answer");
  assert.deepEqual(h.headers, [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }]);
});

// 2026-12-02: the old vercel.app name answers 308 to the domain, path and query kept; nothing else redirects
test("vercel.json sends the old host, and only it, to gradbuddy.dev with the path kept", () => {
  const v = JSON.parse(fs.readFileSync(path.join(web, "vercel.json"), "utf8"));
  assert.equal(v.redirects.length, 1);
  for (const r of v.redirects) assert.ok((r.has || []).some(c => c.type === "host"), "every redirect is scoped to a host: previews and the domain are never redirected");
  const r = v.redirects[0];
  assert.deepEqual(r.has, [{ type: "host", value: "gradbuddy-atlas\\.vercel\\.app" }]);
  const host = new RegExp("^" + r.has[0].value + "$");
  assert.ok(host.test("gradbuddy-atlas.vercel.app"));
  for (const h of ["gradbuddy.dev", "www.gradbuddy.dev", "gradbuddy-atlas-git-chore-x-wk332.vercel.app", "gradbuddy-atlas-abc123-wk332.vercel.app"]) assert.ok(!host.test(h), h);
  assert.equal(r.source, "/:path*", "the root and every deeper path, /api/* included");
  assert.equal(r.destination, "https://gradbuddy.dev/:path*", "the path is kept (the host carries the query string over on its own)");
  assert.equal(r.permanent, true, "308");
  assert.equal(r.statusCode, undefined);
  // the three rewrites: the paper-plane chips' short address, /fly, serves fly.html (2026-12-06; tests/web/fly.test.mjs),
  // the workshop guide's, /workshop, serves workshop.html (2026-12-07; tests/web/workshop.test.mjs), and the AI
  // Society's portfolio guide, /portfolio, serves portfolio.html (2026-12-07; tests/web/portfolio.test.mjs)
  assert.deepEqual(v.rewrites, [{ source: "/fly", destination: "/fly.html" }, { source: "/workshop", destination: "/workshop.html" },
    { source: "/portfolio", destination: "/portfolio.html" }]);
  assert.equal(v.routes, undefined, "routes cannot sit beside redirects");
});
