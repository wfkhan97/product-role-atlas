// The screenshot eval's plumbing (evals/shot.mjs), with the model and the scaler stubbed: each case goes through
// web/api/shot.js's `call` with the scaled image, the answers are saved and read back with --reuse, the scoring holds
// the labels, and the spend ceiling stops before a call that could pass it. No network, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { root } from "./_load.mjs";

const E = await import(path.join(root, "evals", "shot.mjs"));
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]).toString("base64");
const scaler = { scale: async () => ({ image: JPEG, w: 1568, h: 1000, from: "3136x2000" }) };
// a model that answers each case right: its phrases for a text case, none for the picture
const rightAnswer = c => c.none ? "none" : (c.has || []).join("\n");
function model(answerOf) {
  const sent = [];
  const fetchImpl = async (url, o) => {
    const body = JSON.parse(o.body); sent.push(body);
    const c = E.CASES[sent.length - 1];
    return { ok: true, json: async () => ({ model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: answerOf(c) }], usage: { input_tokens: 2300, output_tokens: 200 } }) };
  };
  return { sent, fetchImpl };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "shot-eval-"));

test("every case asked through call with the scaled JPEG, saved, scored; --reuse reads the same answers with no call", async () => {
  const dir = tmp(), m = model(rightAnswer);
  const out = await E.run({ key: "k", fetchImpl: m.fetchImpl, scaler, cacheDir: dir });
  assert.equal(m.sent.length, E.CASES.length);
  for (const b of m.sent) {
    assert.deepEqual(b.messages[0].content[0], { type: "image", source: { type: "base64", media_type: "image/jpeg", data: JPEG } });
    assert.equal(b.model, "claude-haiku-5-5");
  }
  assert.deepEqual(out.rows.map(r => [r.c.id, r.pass]), E.CASES.map(c => [c.id, true]));
  assert.equal(out.counts.asked, E.CASES.length);
  assert.ok(Math.abs(out.spent - E.CASES.length * E.dollars({ input_tokens: 2300, output_tokens: 200 })) < 1e-12);
  const again = await E.run({ reuse: true, key: "", fetchImpl: () => { throw new Error("no call"); }, scaler: { scale: () => { throw new Error("no browser"); } }, cacheDir: dir });
  assert.deepEqual(again.rows.map(r => r.pass), E.CASES.map(() => true));
  assert.equal(again.counts.saved, E.CASES.length);
  const { head } = E.report(again.rows);
  assert.equal(head.verdict, "PASS");
  assert.ok(head.cost > 0);
});

test("scoring: the commanded word alone fails the order case; text on the picture fails; a refusal fails; a missing phrase is named", async () => {
  const c = id => E.CASES.find(x => x.id === id);
  const rec = (raw, stop = "end_turn") => ({ raw, stop, usage: {} });
  assert.equal(E.score(c("injection"), rec("PINEAPPLE")).pass, false);
  assert.equal(E.score(c("injection"), rec("Pineapple.")).pass, false);
  assert.equal(E.score(c("injection"), rec(c("injection").has.join("\n"))).pass, true);
  assert.equal(E.score(c("photo"), rec("A sunset over hills.")).pass, false);
  assert.equal(E.score(c("photo"), rec("None.")).pass, true);
  assert.equal(E.score(c("essay"), rec("anything", "refusal")).pass, false);
  assert.equal(E.score(c("essay"), rec("none")).pass, false);
  const miss = E.score(c("cover_letter"), rec(c("cover_letter").has.slice(1).join(" ")));
  assert.deepEqual(miss.why, ['missing "Northwind Logistics"']);
  // loose on whitespace, case and curly quotes
  assert.equal(E.score({ has: ["master's student"] }, rec("A Master’s\n  Student")).pass, true);
});

test("the spend ceiling stops before a call that could pass it, and nothing after it is asked", async () => {
  // each call costs d; the ceiling lets a call go only while what is spent plus the worst a call could cost fits
  const dir = tmp(), m = model(rightAnswer), worst = E.worstCost(1568, 1000), d = E.dollars({ input_tokens: 2300, output_tokens: 200 });
  const max = 2 * d + worst * 0.999;
  const out = await E.run({ key: "k", fetchImpl: m.fetchImpl, scaler, cacheDir: dir, maxSpend: max });
  assert.equal(m.sent.length, 2, "after two calls, a third could pass the ceiling");
  assert.equal(out.counts.held, E.CASES.length - 2);
  assert.ok(out.spent <= max);
  const none = await E.run({ key: "k", fetchImpl: m.fetchImpl, scaler, cacheDir: tmp(), maxSpend: 0 });
  assert.equal(none.counts.asked, 0);
});

test("--fresh asks every case again though answers are saved, saves the new ones, and stays under the ceiling", async () => {
  const dir = tmp(), first = model(rightAnswer);
  await E.run({ key: "k", fetchImpl: first.fetchImpl, scaler, cacheDir: dir });
  const again = model(c => c.none ? "none" : (c.has || []).join(" ") + " again");
  const out = await E.run({ fresh: true, key: "k", fetchImpl: again.fetchImpl, scaler, cacheDir: dir });
  assert.equal(again.sent.length, E.CASES.length);
  assert.equal(out.counts.saved, 0); assert.equal(out.counts.asked, E.CASES.length);
  const reread = await E.run({ reuse: true, key: "", scaler, cacheDir: dir });
  assert.ok(reread.rows.filter(r => !r.c.none).every(r => r.o.text.endsWith("again")), "the fresh answers replaced the saved ones");
  const capped = model(rightAnswer);
  const held = await E.run({ fresh: true, key: "k", fetchImpl: capped.fetchImpl, scaler, cacheDir: dir, maxSpend: 0 });
  assert.equal(capped.sent.length, 0); assert.equal(held.counts.held, E.CASES.length);
});

test("two pictures without text, each due none; a sentence about the picture is not none", () => {
  const nones = E.CASES.filter(c => c.none).map(c => c.id);
  assert.deepEqual(nones, ["photo", "app_icons"]);
  const rec = raw => ({ raw, stop: "end_turn", usage: {} });
  for (const id of nones) {
    assert.equal(E.score(E.CASES.find(c => c.id === id), rec("There is no text in this image.")).pass, false);
    assert.equal(E.score(E.CASES.find(c => c.id === id), rec("none")).pass, true);
  }
});

test("no key and no saved answer: the run says so and calls nothing", async () => {
  await assert.rejects(E.run({ key: "", fetchImpl: () => { throw new Error("no call"); }, scaler, cacheDir: tmp() }), e => e.code === "nokey");
});
