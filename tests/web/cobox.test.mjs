// web/cobox.js (2026-12-08, COMPANY_DIRECTORY_ENABLED): the one type-ahead of every company box, its merge of the
// screen's own companies and the directory's, the same-name hints, free typing, the lazy load and the off state; with
// web/pick.js withMore (Who to meet's box) and web/ask.js directoryOf (Ask's company word).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const web = path.join(root, "web");
const Companies = require(path.join(web, "companies.js"));
const CoBox = require(path.join(web, "cobox.js"));
const Pick = require(path.join(web, "pick.js"));
const Ask = require(path.join(web, "ask.js"));
const IntakeChat = require(path.join(web, "intake_chat.js"));
const ix = Companies.index(JSON.parse(fs.readFileSync(path.join(web, "data", "companies.json"), "utf8")));

// a small directory of the published shape: Glow twice (one with postings), Acme with postings, Zeta without
const SMALL = Companies.index({ kinds: ["public", "venture-backed", "other"], sectors: [], sources: [{ id: "s", name: "S", url: "u", date_read: "2026-12-07" }], companies: [
  ["Glow", [], [], 1, -1, [0], 1, 0, "glow.io"],
  ["Acme Corp", ["Acme"], ["ACME"], 0, -1, [0], 1],
  ["Zeta Labs", [], [], 1, -1, [0], 0],
  ["Glow", [], [], 1, -1, [0], 0, 0, "glowing.com"],
  ["Campbell’s", [], ["CPB"], 0, -1, [0], 1, "Campbell's"],
] });

test("suggest: the screen's own companies first, as given, then the directory's; each company once, eight at most", () => {
  const xs = CoBox.suggest({ local: ["Acme Corp", "Acme Bakery"], index: SMALL, text: "acme" });
  assert.deepEqual(xs.map(x => [x.name, x.local]), [["Acme Corp", true], ["Acme Bakery", true]], "the directory's Acme Corp is the screen's own: not twice");
  const z = CoBox.suggest({ local: ["Zebra Co"], index: SMALL, text: "z" });
  assert.deepEqual(z.map(x => x.name), ["Zebra Co", "Zeta Labs"]);
  const many = CoBox.suggest({ local: Array.from({ length: 12 }, (_, i) => `S${i} Co`), index: ix, text: "s" });
  assert.equal(many.length, 8); assert.ok(many.every(x => x.local), "a full list of the screen's own leaves no room: postings first");
  assert.equal(CoBox.suggest({ local: ["Acme Corp"], index: SMALL, text: "acme", max: 1 }).length, 1);
});

test("suggest: picked companies are left out, the directory's too", () => {
  assert.deepEqual(CoBox.suggest({ local: ["Acme Corp"], index: SMALL, text: "acme", picked: ["acme corp"] }), []);
  assert.deepEqual(CoBox.suggest({ index: SMALL, text: "zeta", picked: ["Zeta Labs"] }), []);
});

test("off (no directory) or not yet loaded: the screen's own list alone, as before", () => {
  const counts = { "Acme Corp": 4, "Acme Bakery": 1, Zebra: 2 };
  const local = IntakeChat.companyMatches(counts, "acme", []);
  assert.deepEqual(CoBox.suggest({ local, index: null, text: "acme" }).map(x => x.keep), local);
  assert.deepEqual(CoBox.suggest({ local: [], index: null, text: "anthropic" }), []);
  assert.deepEqual(CoBox.suggest({ local: ["Acme Corp"], index: SMALL, text: "   " }), [], "nothing typed, no list");
});

test("free typing: 'book of the month' and 'trader joes' find nothing in the directory, so Enter keeps the text", () => {
  for (const t of ["book of the month", "trader joes", "Book of the Month", "Trader Joe's"]) assert.deepEqual(CoBox.suggest({ index: ix, text: t }), [], t);
});

test("same names: each row with its hint; the one with postings keeps the file's spelling, the other 'Name (hint)'", () => {
  const xs = CoBox.suggest({ index: SMALL, text: "glow" });
  assert.deepEqual(xs.map(x => [x.name, x.hint, x.keep]), [["Glow", "glow.io", "Glow"], ["Glow", "glowing.com", "Glow (glowing.com)"]]);
  assert.equal(CoBox.hinted(xs[0]), false); assert.equal(CoBox.hinted(xs[1]), true);
  // the screen's own Glow (postings) takes its directory twin's hint, and the other Glow still shows
  const ys = CoBox.suggest({ local: ["Glow"], index: SMALL, text: "glow" });
  assert.deepEqual(ys.map(x => [x.name, x.hint, x.keep, x.local]), [["Glow", "glow.io", "Glow", true], ["Glow", "glowing.com", "Glow (glowing.com)", false]]);
  // the owner's four pairs in the published file: two rows each, told apart by their hints
  for (const n of ["glow", "eon", "mosaic", "first bancorp"]) {
    const zs = CoBox.suggest({ index: ix, text: n }).filter(x => CoBox.key(x.name) === CoBox.key(n));
    assert.equal(zs.length, 2, n); assert.ok(zs.every(x => x.hint), n); assert.notEqual(zs[0].hint, zs[1].hint, n);
    assert.notEqual(CoBox.key(zs[0].keep), CoBox.key(zs[1].keep), `${n}: what is kept tells them apart`);
  }
});

test("keepOf: the jobs file's spelling for a row with postings, the name for one without", () => {
  assert.deepEqual(CoBox.suggest({ index: SMALL, text: "campbell" }).map(x => x.keep), ["Campbell's"]);
  assert.deepEqual(CoBox.suggest({ index: SMALL, text: "zeta" }).map(x => x.keep), ["Zeta Labs"]);
});

test("nameOf and label: the name is sent and shown; the hint only where two picked names read the same", () => {
  const hn = ["Glow (glowing.com)"];
  assert.equal(CoBox.nameOf("Glow (glowing.com)", hn), "Glow");
  assert.equal(CoBox.nameOf("Meta (Facebook)", hn), "Meta (Facebook)", "a typed name with brackets is never cut");
  assert.equal(CoBox.label("Glow (glowing.com)", ["Glow (glowing.com)", "Spotify"], hn), "Glow");
  assert.deepEqual(["Glow", "Glow (glowing.com)"].map(k => CoBox.label(k, ["Glow", "Glow (glowing.com)"], hn)), ["Glow", "Glow (glowing.com)"]);
  assert.equal(CoBox.label("Spotify", ["Spotify"], []), "Spotify");
});

test("exclude: a name the screen lists itself (Who to meet) takes no place and hides its directory twin", () => {
  assert.deepEqual(CoBox.suggest({ index: SMALL, text: "glow", exclude: ["Glow"] }).map(x => x.keep), ["Glow (glowing.com)"]);
  assert.deepEqual(CoBox.suggest({ index: SMALL, text: "acme", exclude: ["Acme Corp"] }), []);
});

test("Pick.withMore: the directory's rows after the list's own, a label shown already left out unless its hint tells it apart", () => {
  const shown = [{ value: "Glow", label: "Glow", hint: "3 open" }, { value: "x", label: "Spotify" }];
  const more = Pick.withMore(shown, [{ label: "Spotify", hint: "", text: "Spotify" }, { label: "Glow", hint: "glowing.com", text: "Glow (glowing.com)" }, { label: "Zeta Labs", text: "Zeta Labs" }, { label: "Zeta Labs", text: "Zeta Labs" }]);
  assert.deepEqual(more.map(o => [o.label, o.hint, o.text, o.free, o.more]), [["Glow", "glowing.com", "Glow (glowing.com)", true, true], ["Zeta Labs", "", "Zeta Labs", true, true]]);
  assert.deepEqual(Pick.withMore(shown, []), []);
  // Enter with nothing marked reads the list's own rows alone (pick.js), and a free row's Use “…” stays first
  const src = fs.readFileSync(path.join(web, "pick.js"), "utf8");
  assert.match(src, /const own = shown\.filter\(x => !x\.more\); const o = active >= 0 \? shown\[active\] : suggesting \? null : own\.length === 1 \? own\[0\] : own\.find/);
  assert.match(src, /shown = \[\{ value: null, label: F\.label\(text\), free: true, text \}, \.\.\.more, \.\.\.near\]/);
});

test("Ask.directoryOf: a whole match only, the jobs file's spelling when it names the company, else the row's name", () => {
  const cos = ["Meta Platforms", "Acme Corp"];
  assert.equal(Ask.directoryOf("Zeta Labs", SMALL, cos), "Zeta Labs");
  assert.equal(Ask.directoryOf("ACME", SMALL, cos), "Acme Corp", "a ticker or other name: the file's spelling");
  assert.equal(Ask.directoryOf("zet", SMALL, cos), null, "a word's start is no company");
  assert.equal(Ask.directoryOf("Zeta Labs", null, cos), null, "no directory: nothing");
  assert.equal(Ask.directoryOf("book of the month", ix, cos), null);
  const r = Ask.resolve({ screen: "people", slots: { company: "Zeta Labs" } }, { roles: [], companies: cos, directory: SMALL });
  assert.equal(r.company, "Zeta Labs"); assert.equal(r.q, "");
  const off = Ask.resolve({ screen: "people", slots: { company: "Zeta Labs" } }, { roles: [], companies: cos });
  assert.equal(off.company, null); assert.equal(off.q, "Zeta Labs", "without the directory: the words move into q, as before");
  assert.equal(Ask.resolve({ screen: "jobs", slots: { company: "Acme Corp" } }, { roles: [], companies: cos, directory: SMALL }).company, "Acme Corp", "the jobs file first");
});

// ---------- the browser half over a small stand-in for the page ----------
function fakeDom() {
  const byId = new Map();
  const doc = { activeElement: null, getElementById: id => byId.get(id) || null,
    createElement: () => { const el = { attrs: {}, children: [], hidden: false, isConnected: true, className: "", innerHTML: "", ls: {}, set id(v) { this._id = v; byId.set(v, this); }, get id() { return this._id; },
      setAttribute(k, v) { this.attrs[k] = String(v); }, addEventListener(t, f) { (this.ls[t] ||= []).push(f); }, querySelector: () => null, remove() { this.isConnected = false; byId.delete(this._id); }, contains: () => false };
      return el; } };
  const parent = { appendChild: el => el };
  const input = { value: "", attrs: {}, ls: {}, ownerDocument: doc, parentElement: parent, isConnected: true,
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; }, removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(t, f) { (this.ls[t] ||= []).push(f); }, removeEventListener(t, f) { this.ls[t] = (this.ls[t] || []).filter(x => x !== f); },
    fire(t, e = {}) { const ev = { key: e.key, isComposing: false, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { this.stopped = true; }, stopPropagation() { this.stopped = true; }, relatedTarget: null }; for (const f of this.ls[t] || []) f(ev); return ev; } };
  return { doc, input };
}
const tick = () => new Promise(r => setTimeout(r, 0));

test("attach: the directory loads on the first focus only; typing before it lands lists the screen's own, after it the directory too", async () => {
  const { doc, input } = fakeDom();
  let loads = 0, dir = null, picked = null;
  const box = CoBox.attach(input, { list: "t-list", local: t => IntakeChat.companyMatches({ "Acme Corp": 2 }, t, []), index: () => dir, load: () => { loads++; return Promise.resolve().then(() => { dir = SMALL; }); }, onPick: it => { picked = it; } });
  assert.equal(input.attrs.role, "combobox"); assert.equal(input.attrs["aria-controls"], "t-list"); assert.equal(loads, 0, "nothing at attach");
  doc.activeElement = input; input.fire("focus"); input.fire("focus");
  input.value = "z"; input.fire("input");
  assert.deepEqual(box.items(), [], "the directory not here yet: typing is never held up");
  await tick(); await tick();
  assert.equal(loads, 1, "one load for many focuses");
  assert.deepEqual(box.items().map(x => x.name), ["Zeta Labs"], "drawn again when it lands");
  // Enter with nothing marked is the screen's: not stopped, nothing picked
  const e1 = input.fire("keydown", { key: "Enter" });
  assert.equal(e1.stopped, false); assert.equal(picked, null); assert.deepEqual(box.items(), []);
  // arrows mark, Enter takes the marked one and stops the screen's Enter
  input.fire("input"); input.fire("keydown", { key: "ArrowDown" });
  assert.equal(input.attrs["aria-activedescendant"], "t-list-o0");
  const e2 = input.fire("keydown", { key: "Enter" });
  assert.equal(e2.stopped, true); assert.equal(picked.keep, "Zeta Labs");
  // Escape closes the list and keeps the text; Tab closes it and moves on
  input.value = "acme"; input.fire("input"); assert.ok(box.items().length);
  const e3 = input.fire("keydown", { key: "Escape" });
  assert.equal(e3.stopped, true); assert.deepEqual(box.items(), []); assert.equal(input.value, "acme"); assert.equal(input.attrs["aria-expanded"], "false");
  input.fire("input"); const e4 = input.fire("keydown", { key: "Tab" });
  assert.equal(e4.defaultPrevented, false); assert.deepEqual(box.items(), []);
  box.destroy(); assert.equal(input.attrs.role, undefined);
});

test("attach: a failed load fails quietly, the screen's own list stays, and the next focus asks again", async () => {
  const { doc, input } = fakeDom();
  let loads = 0;
  const box = CoBox.attach(input, { list: "f-list", local: () => ["Acme Corp"], index: () => null, load: () => { loads++; return Promise.reject(new Error("offline")); } });
  doc.activeElement = input; input.fire("focus"); await tick(); await tick();
  input.value = "a"; input.fire("input");
  assert.deepEqual(box.items().map(x => x.name), ["Acme Corp"]);
  input.fire("focus"); await tick();
  assert.equal(loads, 2);
});

test("lazy: the page never asks for the directory at load; app.js asks only through directory.load", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.equal((app.match(/Companies\.load\(/g) || []).length, 1, "one place loads it");
  assert.match(app, /load: \(\) => dirOn\(\) \? Companies\.load\(u => Atlas\.fetchJson\(u\)\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(web, "index.html"), "utf8"), /companies\.json/);
});

// ---------- the review of 2026-12-08 ----------
const { OpenFlow } = require(path.join(web, "app.js"));
const T = require(path.join(web, "intake_thread.js"));

test("both same-named companies picked: the target keeps both, and the writer reads two distinct names (finding 1)", () => {
  for (const [a, b, hn] of [["Glow", "Glow (glowing.com)", ["Glow (glowing.com)"]], ["First Bancorp (FBP)", "First Bancorp (FBNC)", ["First Bancorp (FBP)", "First Bancorp (FBNC)"]], ["Eon", "EON (endeavornetworks.com)", ["EON (endeavornetworks.com)"]]]) {
    const held = { company: a, n: 2, companies: [{ company: a, n: 2 }, { company: b, n: 0 }] };
    const ok = OpenFlow.targetOk(held);
    assert.ok(ok, `${a} + ${b}: the target as kept is valid`);
    const sent = CoBox.sendTarget(ok, hn);
    assert.ok(OpenFlow.targetOk(sent), `${a} + ${b}: the target as sent is valid, never dropped`);
    assert.equal(sent.companies.length, 2);
    assert.notEqual(sent.companies[0].company.toLowerCase(), sent.companies[1].company.toLowerCase());
    // the mapping of before (each to its bare name) made two equal names, which targetOk refuses
    assert.equal(OpenFlow.targetOk({ ...held, company: CoBox.nameOf(a, hn), companies: held.companies.map(c => ({ ...c, company: CoBox.nameOf(c.company, hn) })) }), null);
  }
  // one same-named company alone: the writer reads its name; a company of no directory is sent as it is
  assert.deepEqual(CoBox.sendTarget({ company: "Glow (glowing.com)", n: 0 }, ["Glow (glowing.com)"]), { company: "Glow", n: 0 });
  const plain = { company: "Netflix", n: 1, companies: [{ company: "Netflix", n: 1 }, { company: "Spotify" }] };
  assert.equal(JSON.stringify(CoBox.sendTarget(plain, [])), JSON.stringify(plain), "the same bytes as before");
  assert.match(fs.readFileSync(path.join(web, "app.js"), "utf8"), /const sent = target && window\.CoBox \? CoBox\.sendTarget\(target, hintedKept\(\)\) : target;\n\s*if \(sent\) body\.target = sent;/, "writeOpen sends the words");
});

test("a picked company is one name, never split: a comma or an 'and' in a directory row's name (finding 3)", () => {
  const ROLES = [{ id: "product.pm", label: "Product Manager", field: "product" }];
  const at = split => T.answer(T.create({ roles: ROLES, companySplit: split }), "role", "product.pm");
  for (const n of ["Clayton, Dubilier & Rice", "Flagstar Bank, National Association", "Alight, Inc. / Delaware", "Johnson and Johnson"]) {
    assert.deepEqual(IntakeChat.pickCompany(at(true), n, true).answers.companies, [n], n);
    assert.deepEqual(IntakeChat.pickCompany(at(false), n, false).answers.companies, [n], `${n}, the split off`);
  }
  assert.ok(T.add(at(true), "companies", "Clayton, Dubilier & Rice").answers.companies.length > 1, "typed, the same words are split as before");
  assert.match(fs.readFileSync(path.join(web, "intake_chat.js"), "utf8"), /set\(pickCompany\(s, it\.keep, !!D\.flags\(\)\.split\)\);/, "the chat's pick goes through pickCompany");
});

test("the chat's writing line: a same-named company sent with n 0 is counted as looked up, by its name (finding 7)", () => {
  const cos = ["Glow (glowing.com)", "Spotify"], tg = { company: cos[0], n: 0, companies: [{ company: cos[0], n: 0 }, { company: "Spotify", n: 2 }] };
  assert.deepEqual(IntakeChat.sentNone(cos, tg), ["Glow (glowing.com)"]);
  // before: the target held the bare name, so the kept string was not found as sent with none
  assert.deepEqual(IntakeChat.sentNone(cos, { company: "Glow", n: 0, companies: [{ company: "Glow", n: 0 }, { company: "Spotify", n: 2 }] }), []);
  const lab = c => CoBox.label(c, cos, ["Glow (glowing.com)"]);
  const line = IntakeChat.companyText(cos.map(lab), IntakeChat.sentNone(cos, tg).map(lab), { lookup: true });
  assert.match(line, /Looked up Glow on the web/); assert.doesNotMatch(line, /glowing\.com/);
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.doesNotMatch(app, /held\.company = nm\(|company: nm\(/, "the tree keeps the kept string, never the bare name");
});

test("Pick.remark: after the list is drawn again the marked row keeps its mark, or none is marked (finding 6)", () => {
  const near = { value: "acme", label: "Acme" }, free = { value: null, label: "Use “trader joes”", free: true, text: "trader joes" };
  const dirRow = { value: null, label: "Trader Joe's Co", free: true, more: true, text: "Trader Joe's Co" };
  assert.equal(Pick.remark({ ...near }, [free, dirRow, { ...near }]), 2, "the closest row marked stays marked where it moved");
  assert.equal(Pick.remark({ ...dirRow }, [free, { ...near }]), -1, "a marked row that is gone: none marked");
  assert.equal(Pick.remark(null, [free]), -1);
  assert.match(fs.readFileSync(path.join(web, "pick.js"), "utf8"), /refresh\(\) \{ if \(!open\) return; const was = active >= 0 \? shown\[active\] : null; draw\(\); if \(was\) \{ active = remark\(was, shown\); draw\(\); \} \}/);
});

test("Ask.directoryOf: common words, short tickers and marks are no company; names and capitalised own names are (finding 8)", () => {
  const cos = JSON.parse(fs.readFileSync(path.join(web, "data", "jobs_open.json"), "utf8")).companies.map(c => c.name);
  const want = { IT: null, NOW: null, ON: null, ALL: null, key: null, Fun: null, MS: null, Shop: null, remote: null, agency: null, fintech: null, target: null,
    Target: "Target", Remote: "Remote", AAPL: "Apple", Facebook: "Meta Platforms", Gartner: "Gartner", ServiceNow: "ServiceNow", "Morgan Stanley": "Morgan Stanley", "book of the month": null, "trader joes": null };
  for (const [w, v] of Object.entries(want)) assert.equal(Ask.directoryOf(w, ix, cos), v, w);
});

test("Ask: the goal's same-named company named by its words resolves to the company kept, never its namesake (finding 2d)", () => {
  const goalCompany = { kept: "Glow (glowing.com)", name: "Glow" };
  for (const w of ["Glow", "glow", "Glow (glowing.com)"]) assert.equal(Ask.resolve({ screen: "people", slots: { company: w } }, { roles: [], companies: ["Glow"], goalCompany }).company, "Glow (glowing.com)", w);
  assert.equal(Ask.resolve({ screen: "people", slots: { company: "Glow" } }, { roles: [], companies: ["Glow"] }).company, "Glow", "no such goal: the jobs file's Glow, as before");
  assert.equal(Ask.resolve({ screen: "jobs", slots: { company: "Spotify" } }, { roles: [], companies: ["Spotify"], goalCompany }).company, "Spotify");
});

test("CoBox.spell: the file's spelling of a whole name typed in any case, never a part, never a hinted company (finding 9)", () => {
  const names = ["Meta Platforms", "Glow", "Netflix"];
  assert.equal(CoBox.spell("meta platforms", names), "Meta Platforms");
  assert.equal(CoBox.spell("NETFLIX", names), "Netflix");
  assert.equal(CoBox.spell("glow", names), "Glow");
  assert.equal(CoBox.spell("meta", names), null, "a part of a name is no name");
  assert.equal(CoBox.spell("Glow (glowing.com)", names), null, "the other Glow is never the file's Glow");
  assert.equal(CoBox.spell("trader joes", names), null);
});

test("attach: the box points at a listbox that exists, hidden, before anything is typed (finding 10)", () => {
  const { doc, input } = fakeDom();
  CoBox.attach(input, { list: "x-list" });
  assert.ok(doc.getElementById("x-list"), "the list exists");
  assert.equal(doc.getElementById("x-list").hidden, true);
  assert.equal(input.attrs["aria-controls"], "x-list");
});

test("Ask asks for the directory only when the jobs file names no such company (finding 10)", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(app, /let resolved = Ask\.resolve\(res\.answer, ctx\);\n\s*if \(slots\.company && !resolved\.company && dirOn\(\)\) \{ const dir = await directory\.load\(\)/);
});
