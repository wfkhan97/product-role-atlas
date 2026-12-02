// The preload hints in web/index.html (2026-11-29): each one must be the address the stylesheet or the script asks
// for, to the letter, or the browser fetches the file twice. Large files are never preloaded: asked for beside the
// scripts they hold the door back on a slow line.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../web");
const read = f => fs.readFileSync(path.join(web, f), "utf8");
const html = read("index.html");
const unescape = s => s.replace(/&amp;/g, "&");
const hints = [...html.matchAll(/<link rel="preload" as="(style|fetch)"( crossorigin)? href="([^"]+)">/g)].map(m => ({ as: m[1], cors: !!m[2], href: unescape(m[3]) }));

test("every token stylesheet that tokens/styles.css imports is preloaded, and nothing else under tokens/", () => {
  const imported = [...read("tokens/styles.css").matchAll(/@import\s+"\.\/([^"]+)"/g)].map(m => "tokens/" + m[1]).sort();
  assert.ok(imported.length >= 6);
  assert.deepEqual(hints.filter(h => h.as === "style" && h.href.startsWith("tokens/")).map(h => h.href).sort(), imported);
});

test("the Google Fonts sheet is preloaded at the address tokens/fonts.css imports", () => {
  const url = read("tokens/fonts.css").match(/@import url\("([^"]+)"\)/)[1];
  assert.deepEqual(hints.filter(h => h.as === "style" && /^https:/.test(h.href)).map(h => h.href), [url]);
});

test("the preloaded data files exist, are small, are asked for by a script, and carry crossorigin", () => {
  const data = hints.filter(h => h.as === "fetch");
  assert.deepEqual(data.map(h => h.href).sort(), ["data/jobs_meta.json", "data/sp27_campus.json"]);
  const scripts = ["app.js", "catalog.js"].map(read).join("\n");
  for (const h of data) {
    assert.ok(h.cors, `${h.href}: fetch() asks in cors mode, so the hint needs crossorigin to be reused`);
    assert.ok(fs.statSync(path.join(web, h.href)).size < 20000, `${h.href} is small`);
    assert.ok(scripts.includes(`"${h.href}"`), `${h.href} is asked for by a script at this address`);
  }
});

test("the hints come before the stylesheet that starts the chain", () => {
  assert.ok(html.lastIndexOf('rel="preload"') < html.indexOf('<link rel="stylesheet" href="tokens/styles.css">'));
});
