// UAT_POLISH_ENABLED (2026-12-07), the pure parts, each both ways: a kept role drawn once in the thread
// (IntakeThread with deps.polish), the guide file without "A draft post" (ProjectGuide noPost), every company kept on the
// tree for the goal (OpenFlow.migrateTree keeps `companies`, two or three). The company row is in
// uat_leftovers_rewrite.test.mjs; the chip at 390 and the goal are drawn in tests/ui/uat_leftovers.spec.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web, readJson } from "./_load.mjs";

const T = require(path.join(web, "intake_thread.js"));
const PG = require(path.join(web, "project_guide.js"));
const { OpenFlow } = require(path.join(web, "app.js"));
const kit = readJson("build_kit.json");
const ROLES = [{ id: "pmm", label: "Product Marketing Manager", field: "marketing", fieldLabel: "Marketing", nOpen: 622 }, { id: "brand_manager", label: "Brand Manager", field: "marketing", fieldLabel: "Marketing", nOpen: 300 }];
const deps = polish => ({ roles: ROLES, search: () => ["pmm", "brand_manager"], polish });

function kept(polish) {
  let s = T.create(deps(polish));
  s = T.send(s, "Community marketing lead at a startup");
  const keep = T.view(s).items.flatMap(i => i.controls || []).flatMap(c => c.options || []).find(o => o.value && o.value.label);
  return T.act(s, keep.act);
}
const mes = s => T.view(s).items.filter(i => i.kind === "me" && i.step === "role");

test("a kept role, polish on: the person's words once, as the answer with its Change", () => {
  const s = kept(true);
  assert.deepEqual(s.answers.role, { id: "pmm", label: "Community marketing lead" });
  assert.deepEqual(mes(s).map(m => [m.text, m.changeable]), [["Community marketing lead", true]]);
});

test("a kept role, polish off: the typed words, then the answer, as before", () => {
  assert.deepEqual(mes(kept(false)).map(m => [m.text, m.changeable]), [["Community marketing lead at a startup", false], ["Community marketing lead", true]]);
});

test("a closest role picked (no own words), polish on: the typed words and the answer both stay (the role is not the words)", () => {
  let s = T.create(deps(true));
  s = T.send(s, "Community marketing lead at a startup");
  s = T.answer(s, "role", "brand_manager");
  assert.deepEqual(mes(s).map(m => m.text), ["Community marketing lead at a startup", "Brand Manager"]);
});

const card = { id: "x", kind: "side_project", level: "side", project_level: "beginner", title: "A launch brief", ship: "A one-page brief.", steps: ["One.", "Two."], prompt: "Help me.",
  build_with: [{ name: "Decks", kind: "design_decks", tools: [{ name: "Canva", url: "https://www.canva.com", free: "free plan", own: false }] }], live_on: [],
  share: { place: "linkedin", label: "LinkedIn", url: "https://www.linkedin.com", how: "Post the brief with one screenshot.", post: "I wrote a launch brief. Here is what I learned." }, atlas_skills: [] };
const o = { kit, role: { id: "pmm", label: "Product Marketing Manager" }, answers: {}, date: "2026-12-07", skills: [] };
const W = PG.wordsFor(false);

test("the guide file with noPost (polish on while Share has no draft post): no draft post anywhere, the share's how kept", () => {
  for (const extra of [{}, { assistant: { company: "", tools: [], background: { tech: "", tools: [], skills: [] } } }]) {
    const h = PG.html(card, { ...o, ...extra, noPost: true });
    assert.ok(!h.includes(W.post), "no 'A draft post' heading");
    assert.ok(!h.includes(card.share.post));
    assert.ok(!h.includes(W.briefPost), "nor in the brief inside it");
    assert.ok(h.includes(card.share.how));
  }
  assert.ok(!PG.brief(card, { ...o, noPost: true }).includes(card.share.post));
});

test("the guide file without noPost: the draft post as before", () => {
  const h = PG.html(card, o);
  assert.ok(h.includes(W.post) && h.includes(card.share.post));
  assert.ok(PG.brief(card, o).includes(card.share.post));
});

test("migrateTree keeps every company of the tree (two or three names); a bad list goes, the tree kept", () => {
  const tree = { map: { role: { id: "pmm" }, tree: { nodes: [] } }, roles: ["pmm"], email: "", posting: "", jobs: [], company: "Intuit", companies: ["Intuit", "1Password"] };
  const m = OpenFlow.migrateTree(tree);
  assert.deepEqual(m.reset, []);
  assert.deepEqual(m.tree.companies, ["Intuit", "1Password"]);
  for (const bad of [["Intuit"], "Intuit", [1, 2], ["a", "b", "c", "d"], ["x".repeat(121), "b"]]) {
    const r = OpenFlow.migrateTree({ ...tree, companies: bad });
    assert.deepEqual(r.reset, ["companies"], JSON.stringify(bad));
    assert.ok(!("companies" in r.tree)); assert.equal(r.tree.company, "Intuit");
  }
  const { companies, ...before } = tree; void companies;
  assert.deepEqual(OpenFlow.migrateTree(before).reset, []);
  assert.ok(!("companies" in OpenFlow.migrateTree(before).tree), "a tree of before reads as before");
});
