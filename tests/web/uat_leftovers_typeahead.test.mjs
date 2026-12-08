// COMPANY_TYPEAHEAD_ENABLED (2026-12-07): the companies step's type-ahead matcher (IntakeChat.companyMatches), a pure
// function over the step's own counts ({ company: postings in reach }, the jobs file's names for the role).
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web } from "./_load.mjs";

const { companyMatches: M } = require(path.join(web, "intake_chat.js"));
const C = { "JPMorgan Chase": 40, "Chase Bank": 2, "Purchase Co": 9, "Harvey": 3, "Book of the Month": 0, "AT&T": 5, "Nestlé USA": 4, "Google": 30, "Alphabet (Google)": 1 };

test("a word of the name that starts with the typed letters comes first, then the letters anywhere; more postings first within each", () => {
  assert.deepEqual(M(C, "chase"), ["JPMorgan Chase", "Chase Bank", "Purchase Co"]);
  assert.deepEqual(M(C, "goo"), ["Google", "Alphabet (Google)"]);
});

test("case and punctuation do not count", () => {
  assert.deepEqual(M(C, "CHASE"), M(C, "chase"));
  assert.deepEqual(M(C, "at&t"), ["AT&T"]);
  assert.deepEqual(M(C, "att"), ["AT&T"]);
  assert.deepEqual(M(C, "jp morgan"), ["JPMorgan Chase"]);
  assert.deepEqual(M(C, "nestle"), ["Nestlé USA"], "an accent too");
  assert.deepEqual(M(C, "book of"), ["Book of the Month"], "a company with none in reach is still the role's company");
});

test("nothing typed, nothing that matches, or no counts yet: no list", () => {
  assert.deepEqual(M(C, ""), []);
  assert.deepEqual(M(C, "  ,. "), []);
  assert.deepEqual(M(C, "zebracorn"), []);
  assert.deepEqual(M(null, "chase"), []);
});

test("the companies already added are left out (as the step compares names), and the list holds eight at most", () => {
  assert.deepEqual(M(C, "chase", ["jpmorgan chase."]), ["Chase Bank", "Purchase Co"]);
  const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Acme ${i}`, i]));
  const xs = M(many, "acme");
  assert.equal(xs.length, 8);
  assert.equal(xs[0], "Acme 19");
  assert.equal(M(many, "acme", [], 3).length, 3);
});
