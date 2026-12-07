// "Build Your Portfolio with AI" (web/portfolio.html, 2026-12-07): the Cornell Tech AI Society's guide, adapted for
// one person working alone. The page's promises: open to search, served at /portfolio, credited, every copy button
// pointing at a prompt that exists, nothing left from the live event, and the handout without the shared document.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const html = fs.readFileSync(path.join(web, "portfolio.html"), "utf8");
const Portfolio = require(path.join(web, "portfolio.js"));

test("the host serves the guide at /portfolio, the address /fly links to", () => {
  const v = JSON.parse(fs.readFileSync(path.join(web, "vercel.json"), "utf8"));
  assert.ok((v.rewrites || []).some(r => r.source === "/portfolio" && r.destination === "/portfolio.html"));
  assert.match(fs.readFileSync(path.join(web, "fly.html"), "utf8"), /<a class="btn" href="portfolio">/);
});

test("the guide is open to search, unlike /fly and /workshop", () => {
  assert.doesNotMatch(html, /name="robots"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/gradbuddy\.dev\/portfolio">/);
  assert.match(html, /<meta name="description" content="[^"]{60,}">/);
});

test("the Cornell Tech AI Society is credited at the top and at the foot", () => {
  const top = html.slice(html.indexOf("<h1>") - 200, html.indexOf("<h1>") + 800);
  assert.match(top, /Cornell Tech AI Society/);
  assert.match(html.slice(-800), /Guide by the Cornell Tech AI Society/);
});

test("every copy button names a prompt on the page and a place to say it was copied", () => {
  const ids = [...html.matchAll(/data-copy="([^"]+)"/g)].map(m => m[1]);
  assert.ok(ids.length >= 8, `${ids.length} copy buttons`);
  assert.equal(new Set(ids).size, ids.length, "one button per prompt");
  for (const id of ids) {
    assert.match(html, new RegExp(`<pre class="pf-prompt" id="${id}"`), id);
    assert.match(html, new RegExp(`data-said="${id}"`), id);
  }
  assert.equal(typeof Portfolio.start, "function");
});

test("nothing from the live event is left: no room logistics, group chat or shared document", () => {
  assert.doesNotMatch(html, /docs\.google\.com|WhatsApp|As soon as you arrive|4–6 PM|review-animations|mobile-native/);
});

test("every outside link is https and opens in a new tab", () => {
  const links = [...html.matchAll(/<a ([^>]*)href="(https?:[^"]+)"([^>]*)>/g)];
  assert.ok(links.length > 30);
  for (const [, before, url, after] of links) {
    assert.match(url, /^https:\/\//, url);
    assert.match(before + after, /target="_blank" rel="noopener"/, url);
  }
});

test("the handout PDF and the Connect wireframes are there, and the PDF names no shared document", () => {
  const pdf = fs.readFileSync(path.join(web, "portfolio-guide.pdf"));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(!pdf.includes("docs.google.com"), "the shared sign-up document's link was removed");
  assert.ok(fs.existsSync(path.join(web, "img", "portfolio-connect.png")));
  assert.match(html, /href="portfolio-guide\.pdf" download/);
});
