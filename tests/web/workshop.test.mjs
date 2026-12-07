// web/workshop.html (the workshop's attendee guide, 2026-12-07): the page's promises. Kept out of search and served at
// /workshop; every word it quotes from the app is still a word the app shows; its timetable is six parts by length that add to the 90 minutes; the
// exit form is its one outside link; and workshop.pdf was printed from the page as it stands.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const html = fs.readFileSync(path.join(web, "workshop.html"), "utf8");
const body = html.slice(html.indexOf("<body>"));
const unescape = s => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');

test("the page is kept out of search and the host serves it at /workshop", () => {
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  const v = JSON.parse(fs.readFileSync(path.join(web, "vercel.json"), "utf8"));
  assert.ok((v.rewrites || []).some(r => r.source === "/workshop" && r.destination === "/workshop.html"));
});

test("every screen and button the guide names is one the app still shows", () => {
  const app = fs.readFileSync(path.join(web, "copy.js"), "utf8") + fs.readFileSync(path.join(web, "project_guide.js"), "utf8");
  const named = [...body.matchAll(/<(b|span) class="ui">([^<]+)<\/\1>/g)].map(m => unescape(m[2]));
  assert.ok(named.length >= 30, `the guide names ${named.length} things`);
  const gone = [...new Set(named)].filter(t => !app.includes(JSON.stringify(t).slice(1, -1)) && !app.includes(t));
  assert.deepEqual(gone, [], "rename these in web/workshop.html, then print the PDF again");
});

// The flags of the owner's run-through (2026-12-06, PLAN.md "UAT 2026-12-06") took these off the screens the room uses;
// copy.js keeps them as the flags' off state, so the test above cannot tell. The guide names none of them.
test("the guide names no button or heading the run-through's flags took off the screen", () => {
  const named = new Set([...body.matchAll(/<(b|span) class="ui">([^<]+)<\/\1>/g)].map(m => unescape(m[2])));
  const gone = ["Pick this one", "See the other two", "None of these", "Copy the brief for your assistant", "Download the brief (.md)",
    "What role do you want most?", "I am writing your three projects.", "Tune these projects", "A draft post", "Add more about you (optional)",
    "Your starter prompt"];
  assert.deepEqual(gone.filter(t => named.has(t)), []);
  // the chat, the cards, Build and Share as they ship
  for (const t of ["Get my three projects", "See my projects", "Explore", "Start building", "Adjust this project", "These don't suit me",
    "Download your project guide", "Put it where people can see it", "Copy the portfolio prompt", "Copy the post prompt"]) assert.ok(named.has(t), t);
});

test("the timetable has six parts by length that add to 90 minutes, and the page shows no clock", () => {
  const run = body.slice(body.indexOf('id="ws-run"'), body.indexOf('id="ws-know"'));
  const rows = [...run.matchAll(/<tr><td class="ws-min">(\d+)<\/td><td>[^<]+<\/td><td>[^<]+<\/td><\/tr>/g)].map(m => +m[1]);
  assert.equal(rows.length, 6);
  assert.equal(rows.reduce((n, m) => n + m, 0), 90);
  // the owner's run of show (2026-12-07): lengths only. No step carries a clock time or its own minutes.
  assert.ok(!/class="ws-clock"/.test(body));
  assert.deepEqual([...body.matchAll(/<h2 id="ws-s\d-h">[^<]*<span class="ws-time">/g)], []);
  assert.ok(!/\b[45]:[0-5]0\b(?! (to|PM))/.test(body.replace(/4:00 to 5:30 PM/, "")), "a clock time is left on the page");
});

test("the exit form is the one outside link, and the page asks for feedback nowhere else", () => {
  const out = [...body.matchAll(/href="(https?:[^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(out, ["https://tally.so/r/q5dGa8"]);
  assert.ok(!/\/fly\b/.test(body), "the plane's page is not on the guide");
});

test("the PDF was printed from the page as it stands (node tests/ui/workshop_pdf.mjs)", () => {
  const pdf = fs.readFileSync(path.join(web, "workshop.pdf"));
  assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-");
  // tests/ui/workshop_pdf.mjs's stamp: the first 16 hex digits of the page file's SHA-256, on a comment line after %%EOF
  const want = crypto.createHash("sha256").update(html).digest("hex").slice(0, 16);
  const tail = pdf.subarray(-80).toString("latin1");
  assert.match(tail, /%%EOF\s+% workshop-guide [0-9a-f]{16}\s*$/);
  assert.equal(/% workshop-guide ([0-9a-f]{16})/.exec(tail)[1], want, "the page changed after the PDF was printed: run node tests/ui/workshop_pdf.mjs");
  assert.match(body, /<a class="btn" id="ws-pdf" href="workshop\.pdf" download="[^"]+\.pdf">/);
});

test("the script loads without a page and holds the two lines the copy button says", () => {
  const Workshop = require(path.join(web, "workshop.js"));
  assert.equal(typeof Workshop.start, "function");
  assert.match(Workshop.SAID.ok, /^Copied\./);
  assert.match(Workshop.SAID.ok, /guide file/, "the prompt goes with the uploaded guide (the brief buttons are gone)");
  assert.match(Workshop.SAID.failed, /^Couldn't copy\./);
});
