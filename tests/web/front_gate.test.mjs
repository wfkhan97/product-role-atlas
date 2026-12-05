// web/app.js Routes.FrontGate (the guided front door, step 2, 2026-12-04; the spec's 3.5): which addresses wait for the
// three questions, which stay open, and the one address question 3 comes back to (a gated same-site hash only, as
// web/auth.js Gate.nextOf passes it). Then the strings the door, home and the gate draw (Copy.map.front.door, home,
// gate, bar): "resume" with no accents, the spec's own words, and the writing rule.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";
import { checkAll, strings } from "../../evals/copy_lib.mjs";

const { FrontGate, parseRoute } = require(path.join(web, "app.js"));
const Copy = require(path.join(web, "copy.js"));
const { Gate } = require(path.join(web, "auth.js"))({ fetch: async () => ({}), config: () => ({}), storage: () => null, now: () => 0 });
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");

test("open before the intake: the door, home, Browse jobs, a job, Explore and its pages, a course, a game, About, About you, the sign-in and the intake", () => {
  for (const h of ["#/", "#/home", "#/jobs", "#/jobs?role=product.pm", "#/explore", "#/field/marketing", "#/field/marketing/event", "#/role/pmm", "#/role/pmm/course", "#/play/know-the-role", "#/about", "#/you", "#/you?step=2", "#/signin", "#/map", "#/map/find", "#/map/find/resume", "#/map?role=pmm", "#/nowhere"])
    assert.equal(FrontGate.shut(h, false), null, h);
});

test("gated before the intake: the projects, Who to meet, Classes and a professor, Recommended for you, the fit screen", () => {
  assert.equal(FrontGate.shut("#/map/projects", false), "projects");
  assert.equal(FrontGate.shut("#/map/projects/p1/build", false), "projects");
  assert.equal(FrontGate.shut("#/network", false), "network");
  assert.equal(FrontGate.shut("#/network?role=pmm&type=hm&target=Acme", false), "network");
  assert.equal(FrontGate.shut("#/classes", false), "classes");
  assert.equal(FrontGate.shut("#/professor/jane-doe", false), "classes");
  assert.equal(FrontGate.shut("#/skills", false), "skills");
  assert.equal(FrontGate.shut("#/role/pmm/fit", false), "fit");
});

test("after the intake nothing is gated", () => {
  for (const h of ["#/map/projects", "#/network", "#/classes", "#/professor/x", "#/skills", "#/role/pmm/fit"]) assert.equal(FrontGate.shut(h, true), null, h);
});

test("the table covers every screen once, and every gated section names what it needs in the copy", () => {
  const screens = new Set(["door", "home", "jobs", "skills", "network", "you", "explore", "field", "event", "role", "fit", "course", "play", "about", "classes", "professor", "signin", "map", "job"]);
  const named = [...FrontGate.OPEN, ...Object.keys(FrontGate.SHUT)];
  assert.deepEqual([...new Set(named)].sort(), [...screens].sort());
  assert.equal(named.length, new Set(named).size, "no screen is both open and gated");
  const G = Copy.map.front.gate;
  for (const [key, need] of Object.entries(FrontGate.NEEDS)) {
    assert.equal(typeof G.screens[key], "string", key);
    assert.equal(typeof G.needs[need], "string", `${key}: ${need}`);
  }
  for (const key of new Set(Object.values(FrontGate.SHUT))) assert.ok(Object.hasOwn(FrontGate.NEEDS, key), key);
});

test("back: a gated same-site address is kept for the line after question 3; an open one, a token, another site or the sign-in do not", () => {
  const n = Gate.nextOf;
  assert.equal(FrontGate.back("#/network?role=pmm&type=hm&target=Acme%20Corp", n), "#/network?role=pmm&type=hm&target=Acme%20Corp");
  assert.equal(FrontGate.back("#/classes", n), "#/classes");
  assert.equal(FrontGate.back("#/map/projects", n), "#/map/projects");
  assert.equal(FrontGate.back("#/role/pmm/fit", n), "#/role/pmm/fit");
  for (const h of ["#/jobs", "#/home", "#/", "#/signin?next=%23%2Fnetwork", "#/network#access_token=x", "https://evil.example/#/network", "javascript:alert(1)//#/network", "#/network?x=<b>", "#//evil.example", null, ""])
    assert.equal(FrontGate.back(h, n), null, String(h));
  assert.equal(FrontGate.back("#/network", null), null, "no validator: nothing kept");
  assert.equal(parseRoute(FrontGate.back("#/professor/jane", n)).name, "professor");
});

test("route() asks the gate once, right after Door.reach, and the front door bounces no address", () => {
  const r = app.slice(app.indexOf("  function route() {"), app.indexOf("window.addEventListener(\"hashchange\", route);"));
  assert.match(r, /if \(name !== name0\) \{ bouncedFrom = name0; toHash\("#\/home"\); return; \}\n    if \(frontGate\(location\.hash\)\) return;/);
  assert.match(r, /const name0 = !invited && !frontDoorOn\(\) && Door\.bounce\(/);
  assert.equal((r.match(/frontGate\(/g) || []).length, 1);
  assert.match(app, /async function door\(\) \{\n    if \(frontDoorOn\(\)\) return frontDoor\(\);/);
  assert.match(app, /async function home\(\) \{\n    if \(frontDoorOn\(\)\) return frontHome\(\);/);
  // question 3 lands on home always (Cowork's review, 2026-12-04: the wait and the cards first); a gated address kept is
  // a line over the cards (frontBack), dropped once home is left after the intake
  assert.match(app, /const next = skillTreeOn\(\) \? "#\/map\/tree" : front \? "#\/home" : "#\/map\/projects";/);
  assert.ok(!/frontNext\(/.test(app), "no landing on the kept address");
  assert.match(r, /if \(frontGate\(location\.hash\)\) return;[^\n]*\n    if \(name !== "home" && frontDoorOn\(\) && frontDone\(\)\) frontBackDrop\(\);/);
});

test("onward: the line over home's cards names a gated section kept before the intake; none for the projects, an open address or a bad one", () => {
  const n = Gate.nextOf;
  assert.deepEqual(FrontGate.onward("#/network?role=pmm&type=hm&target=Acme%20Corp", n), { href: "#/network?role=pmm&type=hm&target=Acme%20Corp", key: "network" });
  assert.deepEqual(FrontGate.onward("#/classes", n), { href: "#/classes", key: "classes" });
  assert.deepEqual(FrontGate.onward("#/professor/jane", n), { href: "#/professor/jane", key: "classes" });
  assert.deepEqual(FrontGate.onward("#/skills", n), { href: "#/skills", key: "skills" });
  assert.deepEqual(FrontGate.onward("#/role/pmm/fit", n), { href: "#/role/pmm/fit", key: "fit" });
  for (const h of ["#/map/projects", "#/map/projects/p1", "#/jobs", "#/home", "#/network#access_token=x", "https://evil.example/#/network", null, ""])
    assert.equal(FrontGate.onward(h, n), null, String(h));
  assert.equal(FrontGate.onward("#/network", null), null, "no validator: nothing");
  // every section the line can name has a name: the bar's, else the gate's
  const F = Copy.map.front;
  for (const key of new Set(Object.values(FrontGate.SHUT))) assert.equal(typeof (F.bar[key] || F.gate.screens[key]), "string", key);
  assert.equal(Copy.fill(F.home.onward, { screen: F.bar.network }), "Go on to Who to meet");
});

test("the door's, home's and the gate's strings: resume with no accents, the spec's words, the writing rule", () => {
  const F = Copy.map.front, D = F.door, part = { door: F.door, home: F.home, gate: F.gate, bar: F.bar, you: F.you };
  assert.ok(!/résumé/i.test(JSON.stringify(part)));
  assert.equal(D.headline, "Three portfolio projects, written for the job you want.");
  assert.equal(D.lead, "Tell me the role you want and show me your resume. I write three projects that close the gap between the two.");
  assert.equal(D.start, "Get my three projects");
  assert.equal(D.browse, "Just browse jobs");
  assert.equal(D.time, "Three questions. About two minutes.");
  assert.equal(D.tag, "Example");
  assert.equal(D.sample, "written for a sample resume");
  assert.equal(F.gate.title, "You have not told me your goal yet.");
  assert.equal(F.gate.openNow, "Open now");
  assert.equal(F.gate.later, "Opens after the three questions");
  assert.equal(F.home.resumeOn, "Resume on file");
  assert.equal(F.home.typedOn, "Two lines on file");
  assert.equal(F.home.jobs.title, "Jobs that fit you");
  assert.equal(F.home.people.title, "Who to meet");
  assert.deepEqual(checkAll(strings(part)), []);
});
