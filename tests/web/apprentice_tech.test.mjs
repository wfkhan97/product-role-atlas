// The map grounding for the tech set ("Evals to build", item 12): the open flow builds maps for tech roles
// (tech.<family>) with web/apprentice.js, and nothing held a tech map's trunk, gaps and nodes to what
// apprentice.test.mjs and check.mjs hold the MBA example to. The tech example (tests/fixtures/apprentice/de-tech/) is
// a fictional person (the hand-written sample evals/resumes_tech/analyst_to_data_engineer.txt) against a real posting
// (Garner Health's Data Engineer II, from evals/golden_tech.json), on the class Data Engineer + ML / AI Engineer.
// The live grounding is held to the MBA test's rules and to the tech taxonomy; the frozen grounding's map (the one
// /api/open and /api/tree build: the tree, the read, the story cards) goes through check.mjs, which fails only on the
// parts the owner writes (company, gap sentence, build cards).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { root, web, require, Matcher, atlasFactory } from "./_load.mjs";

const { checkMap } = await import(path.join(root, "pipeline/apprentice/check.mjs"));
const Apprentice = require(path.join(web, "apprentice.js"));
const EvidenceText = require(path.join(web, "evidence_text.js"));

const EXAMPLE = path.join(root, "tests/fixtures/apprentice/de-tech");
const ROLES = ["tech.data_engineer", "tech.ml_engineer"];
const read = f => fs.readFileSync(path.join(EXAMPLE, f), "utf8");
// the atlas with the tech set on, as web/api/tree.js builds it when graph_tech.json is there
const techAtlas = () => atlasFactory({ load: url => JSON.parse(fs.readFileSync(path.join(web, url), "utf8")), Matcher, config: () => ({ TECH_ENABLED: true }) });
const deps = () => ({ A: techAtlas(), Matcher, EvidenceText });
const TAX = JSON.parse(fs.readFileSync(path.join(web, "data/taxonomy_tech.json"), "utf8"));
const techIds = new Set(TAX.skills.map(s => s.id));
const techOnly = new Set(TAX.skills.filter(s => (s.only || []).length === 1 && s.only[0] === "tech").map(s => s.id));
const STATES = ["shows", "shows in other words", "must evidence better", "must build"];

test("ground, tech class: the tree from the roles' core skills, every id in the tech taxonomy, the read and the posting's names", async () => {
  const g = await Apprentice.ground(deps(), { profile: read("profile.md"), roles: ROLES, posting: read("posting.md"), today: "2026-12-08" });
  assert.equal(g.role.id, "tech.data_engineer"); assert.equal(g.role.set, "tech"); assert.equal(g.role_class.field, "data_ai");
  assert.deepEqual(g.role_class.roles.map(r => [r.id, r.first]), [["tech.data_engineer", true], ["tech.ml_engineer", false]]);
  const core = r => new Set(g.role_class.roles.find(x => x.id === r).core.map(s => s.id));
  for (const n of [...g.tree.nodes, ...g.tree.behaviours]) {
    const asks = ROLES.filter(r => core(r).has(n.id));
    assert.deepEqual(n.roles, asks, `${n.id} sits under the roles whose core asks for it`);
    assert.equal(n.place, asks.length === 2 ? "trunk" : "own");
    assert.ok(STATES.includes(n.state), `${n.id}: ${n.state}`);
  }
  assert.ok(g.tree.nodes.some(n => n.place === "trunk"), "the two Data & AI roles share a trunk");
  assert.ok(g.tree.behaviours.length && g.tree.behaviours.every(n => !g.tree.nodes.some(x => x.id === n.id)), "behaviours leave the nodes");
  for (const id of [...g.tree.nodes, ...g.tree.behaviours, ...g.tree.more].map(n => n.id).concat(g.read.brings.map(b => b.id), g.read.marked_gaps, g.posting.names))
    assert.ok(techIds.has(id), `${id} is in the tech taxonomy`);
  assert.ok(g.read.marked_gaps.length <= 8 && g.read.marked_gaps.every(id => g.tree.nodes.some(n => n.id === id && n.posting_names && !["shows", "shows in other words"].includes(n.state))));
  assert.ok(g.read.brings.every(b => ["shows", "shows in other words"].includes(b.state)));
  assert.ok(g.skills.every(s => s.shown_by && Array.isArray(s.shown_by.verbs)), "every skill carries its slots");
  assert.ok(g.tracks.length >= 4 && g.tracks.length <= 6);
  // the résumé's own work: dbt on Snowflake, Airflow, Kafka, SQL and Python
  for (const id of ["sql", "python_r", "data_modeling"]) assert.equal(g.tree.nodes.find(n => n.id === id).state, "shows", id);
  // the posting is read with the tech set's taxonomy: the tech-only skills the labels say it asks for (golden_tech.json)
  for (const id of ["databases", "data_orchestration", "lakehouse", "infra_as_code", "observability_tools"]) assert.ok(g.posting.names.includes(id), `the posting names ${id}`);
  assert.ok(g.posting.names.some(id => techOnly.has(id)));
  // a class holds one field: two tech fields, or a tech and an MBA role, are refused
  for (const roles of [["tech.data_engineer", "tech.software_engineer"], ["tech.counsel", "compliance"]])
    await assert.rejects(Apprentice.ground(deps(), { profile: read("profile.md"), roles }), e => e.code === "mixed_fields", roles.join("+"));
  await assert.rejects(Apprentice.ground(deps(), { profile: read("profile.md"), roles: ["tech.astronaut"] }), e => e.code === "unknown_role");
});

test("the AI group is read skill by skill on the tree: generative AI shows on an LLM résumé, and is a gap on one without it", async () => {
  // The matcher scores AI / machine learning, generative AI and AI tools as one slot; ML / AI Engineer's top core ask is
  // generative AI (most of its postings). Before 2026-12-08 the tree read it as a gap on the ML master's sample.
  const ml = fs.readFileSync(path.join(root, "evals/resumes_tech/ml_masters_paper.txt"), "utf8");
  const g = await Apprentice.ground(deps(), { profile: ml, roles: ["tech.ml_engineer"], today: "2026-12-08" });
  const node = g.tree.nodes.find(n => n.id === "genai_llm");
  assert.ok(node, "generative AI is a core node of ML / AI Engineer");
  assert.equal(node.state, "shows");
  assert.equal(g.tree.nodes.find(n => n.id === "ai_ml").state, "shows");
  assert.ok(g.read.brings.some(b => b.id === "genai_llm"), "the read brings it");
  const de = await Apprentice.ground(deps(), { profile: read("profile.md"), roles: ["tech.ml_engineer"], today: "2026-12-08" });
  assert.equal(de.tree.nodes.find(n => n.id === "genai_llm").state, "must build", "nothing on the analyst's résumé shows it");
});

test("the tech example's map, as the open flow builds it, passes check.mjs on everything but the owner's parts", () => {
  const g = JSON.parse(read("grounding.json"));
  const { map, stories } = Apprentice.selfServeMap(g, { campus: "Cornell Tech", program: "MEng Computer Science", date: "2026-12-08" });
  assert.ok(stories >= 1, "a story card from a half-shown skill's work line");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "apprentice-tech-"));
  try {
    const f = path.join(tmp, "map.json");
    fs.writeFileSync(f, JSON.stringify(map));
    const { fails, summary } = checkMap("de-tech", EXAMPLE, f);
    // what a self-serve map leaves to the owner: no company, gap sentence, posting URL, name, slug or build cards
    const OWNER = [
      'map: missing "company"', 'map: missing "gap_sentence"', 'student: missing "slug"', 'student: missing "name_on_page"',
      "posting: missing url", "gap_sentence: missing or too short to be an argument",
      "level 1: 0 cards; one to six", "level 2: 0 cards; exactly three", "level 3: 0 cards; exactly one",
      "worlds: the worlds read 1; the map needs 1, 2, 3. Run assemble.mjs.",
    ];
    assert.deepEqual(fails, OWNER);
    assert.match(summary, /^\d+ cards \(\d+ story, L1 0, L2 0, L3 0, Reach 0\), \d+ tree nodes$/);
    // broken copies: a skill of another set on the tree, a tech role that does not exist
    const broken = edit => { const m = JSON.parse(JSON.stringify(map)); edit(m); fs.writeFileSync(f, JSON.stringify(m)); return checkMap("de-tech", EXAMPLE, f).fails.filter(x => !OWNER.includes(x)); };
    assert.deepEqual(broken(m => { m.tree.nodes[0].id = "brand_strategy"; }), ['tree: "brand_strategy" is not in the tech taxonomy']);
    assert.deepEqual(broken(m => { m.role.id = "tech.astronaut"; m.role_class.roles[0].id = "tech.astronaut"; }), ['role: "tech.astronaut" is not a role of the tech set']);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
