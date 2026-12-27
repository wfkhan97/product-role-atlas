// web/unread.js (2026-12-27, UNREAD_EMPLOYERS_ENABLED): the employers we cannot read now. With the flag off nothing is
// fetched; on, the role sets' files merge into one list; the Company filter or the search words name an employer;
// the note and the closed list link to its own board in a new tab. The flag's own state is in capture.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { web, require } from "./_load.mjs";

const U = require(path.join(web, "unread.js"));
const Copy = require(path.join(web, "copy.js"));
const W = Copy.jobs.unread;
const ON = { UNREAD_EMPLOYERS_ENABLED: true }, OFF = { UNREAD_EMPLOYERS_ENABLED: false };
const file = (...employers) => ({ reference: "2026-12-26", days: 14, employers });
const e = (company, url = `https://${company.toLowerCase().replace(/\W+/g, "")}.wd1.myworkdayjobs.com/External`, last_read = "2026-11-15") => ({ company, url, last_read });
const LIST = U.merge([file(e("Guidehouse"), e("GE Vernova"), e("General Mills"), e("TD"), e("The Clorox Company"), e("Datadog"))]);
const names = xs => xs.map(x => x.company);

test("off: load fetches nothing and gives an empty list; a config without the flag is off", async () => {
  for (const config of [OFF, {}, null, undefined]) {
    const asked = [];
    const got = await U.load({ config, tech: true, getJson: u => { asked.push(u); return file(e("Guidehouse")); } });
    assert.deepEqual(got, []);
    assert.deepEqual(asked, [], "no request with the flag off");
    assert.equal(U.on(config), false);
  }
});

test("on: the product and MBA files, and the tech file only while the tech set is shown", async () => {
  const asked = [];
  const getJson = u => { asked.push(u); return { [U.FILES.product]: file(), [U.FILES.mba]: file(e("TD")), [U.FILES.tech]: file(e("Leidos Holdings")) }[u]; };
  assert.deepEqual(names(await U.load({ config: ON, tech: false, getJson })), ["TD"]);
  assert.deepEqual(asked, ["data/unread_employers.json", "data/unread_employers_mba.json"]);
  asked.length = 0;
  assert.deepEqual(names(await U.load({ config: ON, tech: true, getJson })), ["Leidos Holdings", "TD"]);
  assert.deepEqual(asked, ["data/unread_employers.json", "data/unread_employers_mba.json", "data/unread_employers_tech.json"]);
});

test("on: a file that fails to load gives nothing and the others still count", async () => {
  const getJson = u => u === U.FILES.mba ? Promise.reject(new Error("404")) : u === U.FILES.product ? (() => { throw new Error("bad json"); })() : file(e("Leidos Holdings"));
  assert.deepEqual(names(await U.load({ config: ON, tech: true, getJson })), ["Leidos Holdings"]);
});

test("merge: one row per employer (the first file that names it, the newest last read, any case, legal words off), sorted by name, rows with no board dropped", () => {
  const got = U.merge([file(e("TD", "https://first")), file(e("td", "https://second"), e("Clorox Co", ""), e("acme"))]);
  assert.deepEqual(got.map(x => [x.company, x.url]), [["acme", "https://acme.wd1.myworkdayjobs.com/External"], ["TD", "https://first"]]);
  assert.equal(U.merge([null, {}, file()]).length, 0);
  const both = U.merge([file(e("AIG", "https://aig.example/", "2026-11-06")), file(e("AIG", "https://other/", "2026-12-02")), file(e("AIG", "https://third/", null))]);
  assert.deepEqual(both, [{ company: "AIG", url: "https://aig.example/", last_read: "2026-12-02" }], "the newest day any set read it");
});

test("matches: the Company filter names an employer by its whole name, in any case and without legal words", () => {
  assert.deepEqual(names(U.matches(LIST, { company: "guidehouse" })), ["Guidehouse"]);
  assert.deepEqual(names(U.matches(LIST, { company: "Clorox" })), ["The Clorox Company"]);
  assert.deepEqual(names(U.matches(LIST, { company: "Guide" })), [], "never a part of a name");
  assert.deepEqual(names(U.matches(LIST, { company: "Stripe" })), []);
});

test("matches: the search words name an employer by whole words, a start that ends at a word, or four letters of its first word", () => {
  assert.deepEqual(names(U.matches(LIST, { q: "Guidehouse" })), ["Guidehouse"]);
  assert.deepEqual(names(U.matches(LIST, { q: "product manager guidehouse" })), ["Guidehouse"], "the name among other words");
  assert.deepEqual(names(U.matches(LIST, { q: "guideh" })), ["Guidehouse"]);
  assert.deepEqual(names(U.matches(LIST, { q: "td" })), ["TD"]);
  assert.deepEqual(names(U.matches(LIST, { q: "ge" })), ["GE Vernova"], "a word's start, never General Mills");
  assert.deepEqual(names(U.matches(LIST, { q: "gen" })), [], "three letters are not enough inside a word");
  assert.deepEqual(names(U.matches(LIST, { q: "product manager" })), []);
  assert.deepEqual(names(U.matches(LIST, { q: "data" })), ["Datadog"]);
  assert.deepEqual(names(U.matches(LIST, {})), [], "nothing set, nothing named");
  assert.deepEqual(names(U.matches([], { q: "td" })), []);
});

test("matches: at most three, in the list's order; the Company filter wins over the search", () => {
  const many = U.merge([file(e("Acme One"), e("Acme Two"), e("Acme Three"), e("Acme Four"))]);
  assert.equal(U.matches(many, { q: "acme" }).length, U.MAX);
  assert.equal(U.MAX, 3);
  assert.deepEqual(names(U.matches(LIST, { q: "td", company: "Guidehouse" })), ["Guidehouse"]);
});

test("noteHtml: the sentence and a link to the board that opens in a new tab with rel=noopener; the name is escaped", () => {
  const h = U.noteHtml(e("A&B <x>", "https://a.example/jobs?x=1&y=2"));
  assert.ok(h.includes(Copy.fill(W.note, { employer: "A&amp;B &lt;x&gt;" })), h);
  assert.match(h, /<a class="link" href="https:\/\/a\.example\/jobs\?x=1&amp;y=2" target="_blank" rel="noopener" data-unread="A&amp;B &lt;x&gt;">/);
  assert.ok(h.includes(Copy.fill(W.link, { employer: "A&amp;B &lt;x&gt;" })));
  assert.doesNotMatch(h, /<x>/);
});

test("listHtml: one closed line with the count that opens the list, each employer a link to its board, the last read day when known", () => {
  assert.equal(U.listHtml([]), "");
  assert.equal(U.listHtml(null), "");
  const one = U.listHtml([e("TD")]);
  assert.match(one, new RegExp(`<details class="disc junread" id="junread"><summary>${W.listOne}</summary>`));
  assert.doesNotMatch(one, /<details[^>]* open/, "closed");
  const h = U.listHtml([e("TD"), e("New", "https://new.example/", null)], { day: d => `day ${d}` });
  assert.ok(h.includes(`<summary>${Copy.fill(W.list, { n: 2 })}</summary>`));
  assert.equal((h.match(/target="_blank" rel="noopener"/g) || []).length, 2);
  assert.ok(h.includes(Copy.fill(W.lastRead, { date: "day 2026-11-15" })));
  assert.equal((h.match(/Last read/g) || []).length, 1, "no date for an employer never read");
});

test("the words: plain short sentences, no privacy line, the strings live in Copy.jobs.unread", () => {
  for (const s of Object.values(W)) {
    assert.ok(s.split(/(?<=\.)\s/).every(x => x.split(/\s+/).length <= 20), s);
    assert.doesNotMatch(s, /privacy|we keep|we store|stored|sent to/i);
  }
  const src = fs.readFileSync(path.join(web, "unread.js"), "utf8");
  assert.doesNotMatch(src, /"We cannot|"Open the/, "no screen words in the module");
});
