// REWRITE_THREAD_WAIT_ENABLED and UAT_POLISH_ENABLED's company row (2026-12-07): the rewrite's wait drawn as the thread's
// writing message (IntakeThread.rewriting, writingItems; IntakeChat.writingHtml), and the company row of the writing
// steps (IntakeChat.companyText) that, with the polish on and the lookup off, never says it looked at the postings of a
// company sent with none.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web } from "./_load.mjs";

const T = require(path.join(web, "intake_thread.js"));
const IC = require(path.join(web, "intake_chat.js"));
const Copy = require(path.join(web, "copy.js"));
const L = Copy.map.front.intake;
const ROLES = [{ id: "pmm", label: "Product Marketing Manager", field: "marketing", fieldLabel: "Marketing", nOpen: 622 }];
const deps = { roles: ROLES, search: () => [] };
const TEXT = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
function readyThread(companies = ["Harvey"]) {
  let s = T.create(deps);
  s = T.answer(s, "role", "pmm");
  for (const c of companies) s = T.add(s, "companies", c);
  s = T.answer(s, "companies");
  s = T.answer(s, "resume", { kind: "file", name: "cv.pdf", text: TEXT });
  s = T.skip(s, "extras"); s = T.answer(s, "code", "ai_tools"); s = T.skip(s, "tools"); s = T.answer(s, "share", "linkedin"); s = T.answer(s, "email", "you@cornell.edu");
  s = T.writing(s, { stage: "write" });
  return T.ready(s, { cards: [{ title: "One", level: "beginner" }, { title: "Two", level: "beginner" }, { title: "Three", level: "intermediate" }], seconds: 60 });
}
const html = (t, o) => IC.writingHtml(t, { flags: {}, hrefs: { browseRoles: "#/jobs", whoToMeet: "#/network" }, ...o });
const text = h => h.replace(/<[^>]+>/g, " ").replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ");

test("rewriting: a ready thread reads as writing again, the kept thread untouched; a thread not ready gives null", () => {
  const s = readyThread(), before = JSON.stringify(T.serialize(s));
  const w = T.rewriting(s, { stage: "write" });
  assert.equal(w.phase, "writing");
  assert.equal(w.writing.stage, "write");
  assert.equal(w.ready, null);
  assert.equal(JSON.stringify(T.serialize(s)), before, "the kept thread stays ready");
  assert.equal(T.rewriting(T.create(deps), {}), null);
  assert.equal(T.rewriting(null), null);
});

test("writingItems: the writing message alone (no question, no answer), with its steps, then its card once facts are given", () => {
  const w = T.rewriting(readyThread(), { stage: "write" });
  let items = T.writingItems(w);
  assert.deepEqual(items.map(i => i.kind), ["bot"]);
  assert.equal(items[0].lines[0].text, L.writing.title);
  const steps = items[0].controls.find(c => c.type === "steps");
  assert.deepEqual(steps.rows.map(r => [r.key, r.status]), [["read", "done"], ["company", "done"], ["write", "now"], ["check", "next"]]);
  items = T.writingItems(T.rewriting(readyThread(), { stage: "write", facts: { open: 622, employers: 428, top: ["Positioning"] } }));
  assert.deepEqual(items.map(i => i.kind), ["bot", "module"]);
  assert.equal(items[1].title, L.wait.title);
  assert.deepEqual(T.writingItems(readyThread()), [], "a ready thread has no writing message");
});

test("the stages follow the write: queued and read hold the first row, check the last; no company, no company row", () => {
  const rows = (cos, stage) => T.writingItems(T.rewriting(readyThread(cos), { stage }))[0].controls[0].rows.map(r => r.status);
  assert.deepEqual(rows([], "read"), ["now", "next", "next"]);
  assert.deepEqual(rows([], "check"), ["done", "done", "now"]);
  assert.deepEqual(rows(["Harvey"], "check"), ["done", "done", "done", "now"]);
});

test("a failure is the first write's line for its key, with Try again ({ ext: retry }) and no card", () => {
  for (const k of ["failed", "timeout", "limited", "limitedIp", "limitedDay"]) {
    const w = T.rewriting(readyThread(), { stage: "write", fail: k, facts: { open: 5, employers: 2, top: [] } });
    const out = html(w);
    assert.ok(text(out.html).includes(L.writing[k]), k);
    assert.ok(out.html.includes('role="alert"'));
    assert.ok(!out.html.includes("ic-wait"), "no While you wait card on a failure");
    assert.deepEqual(out.acts.filter(a => a.ext === "retry").length, 1);
  }
});

test("writingHtml draws the thread's message (its title, steps and the card's links), every control live", () => {
  const w = T.rewriting(readyThread(), { stage: "write", facts: { open: 622, employers: 428, top: ["Positioning"] } });
  const out = html(w), t = text(out.html);
  assert.ok(t.includes(L.writing.title) && t.includes(L.writing.doing) && t.includes(L.writing.write) && t.includes(L.wait.title));
  assert.ok(out.html.includes('href="#/jobs"') && out.html.includes('href="#/network"'));
  assert.ok(!/disabled/.test(out.html));
});

test("companyText: none sent with no posting, the row's own words (null) whatever the switches", () => {
  for (const f of [{}, { lookup: true }, { polish: true }, { lookup: true, polish: true }]) assert.equal(IC.companyText(["Harvey"], [], f), null);
});

test("companyText, the lookup on: the known ones looked at, the others looked up on the web (as before, polish or not)", () => {
  for (const polish of [false, true]) {
    assert.equal(IC.companyText(["Harvey", "Book of the Month"], ["Book of the Month"], { lookup: true, polish }), `${Copy.fill(L.writing.company, { companies: "Harvey" })}. ${Copy.fill(L.writing.research, { companies: "Book of the Month" })}`);
    assert.equal(IC.companyText(["Book of the Month"], ["Book of the Month"], { lookup: true, polish }), Copy.fill(L.writing.research, { companies: "Book of the Month" }));
  }
});

test("companyText, the lookup off: polish on names only the companies with postings and drops the row with none; off, as before (null)", () => {
  assert.equal(IC.companyText(["Harvey", "Book of the Month"], ["Book of the Month"], { polish: true }), Copy.fill(L.writing.company, { companies: "Harvey" }));
  assert.equal(IC.companyText(["Book of the Month"], ["Book of the Month"], { polish: true }), "");
  assert.equal(IC.companyText(["Book of the Month"], ["Book of the Month"], {}), null);
});

test("the steps drop a company row whose text is empty, and keep it otherwise", () => {
  const w = T.rewriting(readyThread(["Book of the Month"]), { stage: "write" });
  const on = html(w, { flags: { polish: true }, res: ["Book of the Month"] }), off = html(w, { flags: {}, res: ["Book of the Month"] });
  const looked = Copy.fill(L.writing.company, { companies: "Book of the Month" });
  assert.ok(!text(on.html).includes(looked));
  assert.ok(text(off.html).includes(looked), "off: the line of before");
  assert.equal((on.html.match(/<li/g) || []).length, (off.html.match(/<li/g) || []).length - 1);
});

test("sentNone: the companies the target sends with n 0, in either shape", () => {
  assert.deepEqual(IC.sentNone(["Harvey", "Book of the Month"], { company: "Harvey", n: 2, companies: [{ company: "Harvey", n: 2 }, { company: "book of the month", n: 0 }] }), ["Book of the Month"]);
  assert.deepEqual(IC.sentNone(["Harvey"], { company: "Harvey", n: 0 }), ["Harvey"]);
  assert.deepEqual(IC.sentNone(["Harvey"], null), []);
});
