// web/fly.js (the paper-plane page, 2026-12-06): the one feedback row's text, the links it will draw, and the page's
// promises: kept out of search, served at /fly, the feedback tagged "fly" within the feedback table's limits.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const Fly = require(path.join(web, "fly.js"));

test("the text puts the rating first and the comment after it", () => {
  assert.equal(Fly.text("4", "  loved the prompt part "), "Rating 4/5 · loved the prompt part");
  assert.equal(Fly.text(5, ""), "Rating 5/5");
  assert.equal(Fly.text(null, "no rating, just words"), "no rating, just words");
  assert.equal(Fly.text(null, "   "), "", "nothing to send: the page asks for a rating or a line");
});

test("a rating outside 1 to 5 is dropped, never sent as a number", () => {
  assert.equal(Fly.text("0", "x"), "x");
  assert.equal(Fly.text("6", ""), "");
  assert.equal(Fly.text("3.5", ""), "");
});

test("the text fits the feedback table's 500 characters", () => {
  assert.equal(Fly.text(5, "a".repeat(800)).length, 500);
});

test("a button is drawn only for an http(s) address", () => {
  assert.equal(Fly.link("https://www.linkedin.com/in/x/"), "https://www.linkedin.com/in/x/");
  assert.equal(Fly.link(null), null);
  assert.equal(Fly.link("javascript:alert(1)"), null);
  assert.equal(Fly.link("www.linkedin.com/in/x/"), null);
});

test("the page is kept out of search and sends with screen \"fly\", a name the feedback table accepts", () => {
  const html = fs.readFileSync(path.join(web, "fly.html"), "utf8");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  const js = fs.readFileSync(path.join(web, "fly.js"), "utf8");
  assert.match(js, /screen: "fly"/);
  assert.match("fly", /^[a-z][a-z_]{1,23}$/, "pipeline/sql/2026-11-05_feedback.sql's check on screen");
});

test("the host serves the page at /fly, the address written to the chips", () => {
  const v = JSON.parse(fs.readFileSync(path.join(web, "vercel.json"), "utf8"));
  assert.ok((v.rewrites || []).some(r => r.source === "/fly" && r.destination === "/fly.html"));
});
