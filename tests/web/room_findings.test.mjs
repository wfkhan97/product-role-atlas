// The room's findings (2026-12-08, feat/room-findings; PLAN.md "The room's findings"). Each change behind its own flag
// in web/config.js, each flag's state held here, and each off path the screen or the request of before.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const { OpenFlow } = require(path.join(web, "app.js"));
const T = require(path.join(web, "intake_thread.js"));
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
const flagOn = name => new RegExp(`^\\s*${name}: true,`, "m").test(cfg);

// ---------- item 8: the resume cut ends at a whole word (RESUME_CUT_WORD_ENABLED) ----------
test("RESUME_CUT_WORD_ENABLED is on, under the room's comment", () => {
  assert.ok(flagOn("RESUME_CUT_WORD_ENABLED"));
  assert.match(cfg, /feat\/room-findings[\s\S]*RESUME_CUT_WORD_ENABLED: true,/);
});

test("wordCut: back to the end of the last whole word; within the cap, or no space, the plain cut", () => {
  assert.equal(OpenFlow.wordCut("short", 10), "short");
  assert.equal(OpenFlow.wordCut("alpha beta gamma", 8), "alpha", "\"alpha be\" loses the half word and its space");
  assert.equal(OpenFlow.wordCut("alpha beta gamma", 10), "alpha beta", "the cap falls on a space: the whole word stays");
  assert.equal(OpenFlow.wordCut("alpha beta gamma", 11), "alpha beta", "the cap's last character is the space");
  assert.equal(OpenFlow.wordCut("supercalifragilistic", 5), "super", "one long word: the plain cut");
  assert.equal(OpenFlow.wordCut("alpha\nbeta gamma", 8), "alpha", "a line end is a space too");
  // the thread's copy of the rule is the same
  for (const [t, n] of [["alpha beta gamma", 8], ["alpha beta gamma", 10], ["supercalifragilistic", 5], ["a b c d e f", 4], ["x".repeat(50) + " y", 51]]) assert.equal(T.wordCut(t, n), OpenFlow.wordCut(t, n), `${t} ${n}`);
});

test("cutResume with word: never ends in a half word; off (no o.word), the 40,000th character as before", () => {
  const words = Array.from({ length: 9000 }, (_, i) => "word" + i).join(" ");   // words of varied length
  const on = OpenFlow.cutResume(words, { word: true }), off = OpenFlow.cutResume(words);
  assert.equal(off.text, words.slice(0, OpenFlow.MAX_TEXT), "off: the plain cut");
  assert.ok(on.text.length <= OpenFlow.MAX_TEXT);
  assert.ok(words.startsWith(on.text) && /\s/.test(words[on.text.length]), "on: the next character in the full text is a space");
  assert.ok(words.split(" ").includes(on.text.split(" ").pop()), "the last word read is a whole word of the resume");
  assert.equal(on.words, on.text.split(" ").length);
  const short = "a resume within the cap";
  assert.equal(OpenFlow.cutResume(short, { word: true }).text, short, "within the cap: the same bytes");
  assert.match(app, /const cutWord = \(\) => \(\{ word: cfgOn\("RESUME_CUT_WORD_ENABLED"\) \}\);/);
});

test("the thread keeps a long resume to its last whole word with deps.resumeWord, and at the cap without", () => {
  const roles = [{ id: "product.pm", label: "Product Manager", field: "product" }];
  const text = Array.from({ length: 9000 }, (_, i) => "skill" + i).join(" ");
  const keep = deps => { let s = T.create({ roles, ...deps }); s = T.answer(s, "role", "product.pm"); s = T.skip(s, "companies"); return T.answer(s, "resume", { kind: "paste", text }).answers.resume; };
  const on = keep({ resumeWord: true }), off = keep({});
  assert.equal(off.text, text.slice(0, T.LIMITS.text));
  assert.equal(on.text, OpenFlow.wordCut(text, T.LIMITS.text));
  assert.ok(/\s/.test(text[on.text.length]));
  assert.equal(on.total, text.length, "the length in all is kept for the line");
  // read again (a reload): the same text
  const s2 = T.restore({ v: T.VERSION, kind: "intake_thread", answers: { resume: { kind: "paste", text } }, status: { resume: "done" } }, { roles, resumeWord: true });
  assert.equal(s2.answers.resume.text, on.text);
});
