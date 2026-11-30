// The host's build step (vercel.json, buildCommand): stamps a hash of each static file's bytes into the address it
// is asked for at, so the browser can keep the file for a year and still get new bytes the moment they change.
// Does nothing unless web/config.js has ASSET_STAMP_ENABLED: true (or --force, for the tests). Runs in place on the
// build's own checkout; nothing it writes is committed. Node only, no dependencies.
//   node build_stamp.mjs [dir] [--force]
// What it rewrites, in this order (a file is hashed only after everything it names has been stamped into it):
//   1. tokens/styles.css: each @import "./x.css" gets ?v=<hash of x.css>
//   2. jobs_worker.js: each script it imports gets ?v=<hash>
//   3. assets.js: the table assetUrl() reads, the hashes of data/**/*.json and of jobs_worker.js
//   4. index.html: every local <script src>, <link href> (stylesheets and preload hints) gets ?v=<hash>
// Running it twice changes nothing more: an address that already carries ?v= is left alone.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2), force = args.includes("--force");
const dir = path.resolve(args.find(a => !a.startsWith("--")) || path.dirname(fileURLToPath(import.meta.url)));
const read = f => fs.readFileSync(path.join(dir, f));
const text = f => read(f).toString("utf8");
const write = (f, s) => fs.writeFileSync(path.join(dir, f), s);
const hash = f => crypto.createHash("sha256").update(read(f)).digest("hex").slice(0, 12);
const MARK = /^(\s*)const HASHES = \{[^\n]*\}; \/\/ stamp:hashes[^\n]*$/m;

export function enabled(config) { return /^\s*ASSET_STAMP_ENABLED:\s*true\b/m.test(config); }
function walk(rel) {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = path.posix.join(rel, e.name);
    if (e.isDirectory()) out.push(...walk(r)); else out.push(r);
  }
  return out;
}

function main() {
  if (!force && !enabled(text("config.js"))) { console.log("build_stamp: ASSET_STAMP_ENABLED is off, nothing stamped"); return; }
  if (!MARK.test(text("assets.js"))) throw new Error("build_stamp: assets.js has no `const HASHES = {…}; // stamp:hashes` line");

  // 1. the token stylesheet's imports
  let n = 0;
  const styles = text("tokens/styles.css").replace(/@import\s+"\.\/([^"?]+\.css)"/g, (m, f) => { n++; return `@import "./${f}?v=${hash("tokens/" + f)}"`; });
  write("tokens/styles.css", styles);

  // 2. the worker's own imports (a worker's importScripts are asked for by the worker, not by a tag of the page)
  let w = 0;
  const WORKERS = ["jobs_worker.js"].filter(f => fs.existsSync(path.join(dir, f)));
  for (const f of WORKERS) write(f, text(f).replace(/importScripts\(([^)]*)\)/g, (m, list) => `importScripts(${list.replace(/"([^"?]+\.js)"/g, (q, js) => { w++; return `"${js}?v=${hash(js)}"`; })})`));

  // 3. the table: every data file, and the workers (app.js starts one by its address)
  const data = walk("data").filter(f => f.endsWith(".json")).sort();
  const table = Object.fromEntries([...data, ...WORKERS].map(f => [f, hash(f)]));
  write("assets.js", text("assets.js").replace(MARK, (m, pad) => `${pad}const HASHES = ${JSON.stringify(table)}; // stamp:hashes`));

  // 4. the page's own tags
  let tags = 0;
  const html = text("index.html").replace(/\b(src|href)="([^":?#]+\.(?:js|css|json))"/g, (m, attr, f) => {
    if (!fs.existsSync(path.join(dir, f))) return m;
    tags++; return `${attr}="${f}?v=${hash(f)}"`;
  });
  write("index.html", html);
  console.log(`build_stamp: ${n} stylesheet imports, ${w} worker imports, ${data.length} data files, ${tags} tags in index.html`);
}

// run as a script (the real paths, since a temp or build folder is often reached through a link), not when imported
const real = f => { try { return fs.realpathSync(f); } catch { return path.resolve(f); } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) main();
