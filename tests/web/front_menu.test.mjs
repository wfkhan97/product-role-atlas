// web/app.js Routes.FrontMenu (the guided front door, step 3, 2026-12-04; the spec's 3.6, the side menu that folds):
// the items and their locks before and after the intake, the screens that have the menu, and whether it is open for a
// width, a screen and the choices kept in this browser (one for Browse jobs, one for the rest). Then the strings the
// menu draws (Copy.map.front.side): the writing rule, no accents on "resume".
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web } from "./_load.mjs";
import { checkAll, strings } from "../../evals/copy_lib.mjs";

const { FrontMenu, FrontGate } = require(path.join(web, "app.js"));
const Copy = require(path.join(web, "copy.js"));

test("the items: three, then Classes and Explore roles under More, with the bar's addresses", () => {
  const items = FrontMenu.items(false, null);
  assert.deepEqual(items.map(i => i.key), ["projects", "jobs", "network", "classes", "explore"]);
  assert.deepEqual(items.filter(i => i.more).map(i => i.key), ["classes", "explore"]);
  assert.deepEqual(items.map(i => i.href), ["#/home", "#/jobs", "#/network", "#/classes", "#/explore"]);
  for (const i of items) assert.ok(Copy.map.front.bar[i.key], i.key);
});

test("people: Who to meet's address for the goal held, one helper for home's See people, the bar and the menu", () => {
  assert.equal(FrontMenu.people("pmm", "Acme Corp"), "#/network?" + new URLSearchParams({ role: "pmm", type: "hm", target: "Acme Corp" }));
  assert.equal(FrontMenu.people("pmm", ""), "#/network?role=pmm");
  assert.equal(FrontMenu.people("pmm", "  "), "#/network?role=pmm");
  assert.equal(FrontMenu.people(null, null), "#/network");
  // the gate reads the address as Who to meet, and question 3's kept address passes it
  assert.equal(FrontGate.shut(FrontMenu.people("pmm", "Acme & Co"), false), "network");
  assert.equal(FrontGate.shut(FrontMenu.people("pmm", "Acme & Co"), true), null);
});

test("before the intake Your projects, Who to meet and Classes are locked, as the gate keeps them; after it none is", () => {
  assert.deepEqual(FrontMenu.items(false, null).filter(i => i.locked).map(i => i.key), ["projects", "network", "classes"]);
  assert.deepEqual(FrontMenu.items(true, null).filter(i => i.locked), []);
  // a locked item's address is one the gate shuts before the intake (Your projects is home, which is the gate card)
  for (const i of FrontMenu.items(false, null).filter(i => i.locked && i.key !== "projects")) assert.ok(FrontGate.shut(i.href, false), i.href);
  for (const i of FrontMenu.items(false, null).filter(i => !i.locked)) assert.equal(FrontGate.shut(i.href, false), null, i.href);
});

test("the current item is the one named, and only it", () => {
  assert.deepEqual(FrontMenu.items(true, "jobs").filter(i => i.current).map(i => i.key), ["jobs"]);
  assert.deepEqual(FrontMenu.items(true, "explore").filter(i => i.current).map(i => i.key), ["explore"]);
  assert.deepEqual(FrontMenu.items(true, null).filter(i => i.current), []);
});

test("every screen but the door has the menu", () => {
  assert.equal(FrontMenu.shown("door"), false);
  for (const n of ["home", "jobs", "job", "network", "classes", "explore", "role", "map", "about", "you"]) assert.equal(FrontMenu.shown(n), true, n);
});

test("at 1024 px and wider: open by default, folded on Browse jobs", () => {
  for (const w of [1024, 1280, 1440]) {
    assert.equal(FrontMenu.open(w, "home", {}), true, w);
    assert.equal(FrontMenu.open(w, "explore", {}), true, w);
    assert.equal(FrontMenu.open(w, "job", {}), true, "a job's page is not Browse jobs");
    assert.equal(FrontMenu.open(w, "jobs", {}), false, w);
  }
});

test("under 1024 px it is closed, whatever was kept", () => {
  for (const w of [375, 768, 1023]) for (const n of ["home", "jobs"]) assert.equal(FrontMenu.open(w, n, { jobs: true, rest: true }), false, `${w} ${n}`);
});

test("a choice made on Browse jobs is kept for Browse jobs, one made elsewhere for the rest", () => {
  let raw = FrontMenu.keep(null, "jobs", true);
  assert.deepEqual(FrontMenu.read(raw), { jobs: true });
  assert.equal(FrontMenu.open(1280, "jobs", FrontMenu.read(raw)), true);
  assert.equal(FrontMenu.open(1280, "home", FrontMenu.read(raw)), true, "the rest keeps its default");
  raw = FrontMenu.keep(raw, "home", false);
  assert.deepEqual(FrontMenu.read(raw), { jobs: true, rest: false });
  assert.equal(FrontMenu.open(1280, "home", FrontMenu.read(raw)), false);
  assert.equal(FrontMenu.open(1280, "network", FrontMenu.read(raw)), false);
  assert.equal(FrontMenu.open(1280, "jobs", FrontMenu.read(raw)), true);
  raw = FrontMenu.keep(raw, "jobs", false);
  assert.deepEqual(FrontMenu.read(raw), { jobs: false, rest: false });
});

test("an unreadable or odd kept value counts as none", () => {
  for (const raw of [null, "", "nope", "[]", "3", '"open"', '{"jobs":"yes","rest":1}']) assert.deepEqual(FrontMenu.read(raw), {}, String(raw));
  assert.deepEqual(FrontMenu.read('{"rest":false,"other":true}'), { rest: false });
  assert.equal(FrontMenu.open(1280, "home", FrontMenu.read("nope")), true);
});

test("the menu's strings: the writing rule, and no accented resume", () => {
  const S = Copy.map.front.side;
  const offenders = checkAll(strings({ side: S }));
  assert.deepEqual(offenders, []);
  for (const s of Object.values(S)) assert.doesNotMatch(s, /résumé|résume|resumé/i);
});
