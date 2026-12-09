// web/data/example_projects.json (pipeline/example_projects.mjs): every role of the three sets (the tech set on) has an
// example project or a line under "missing"; each outline has three to six names of two to five words; "reviewed" is
// null or a date; the file names no résumé id of the external set and carries no why_person. The outline check is
// tested on inline cases.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { root } from "./_load.mjs";

const FILE = path.join(root, "web/data/example_projects.json");
const have = fs.existsSync(FILE);
const doc = have ? JSON.parse(fs.readFileSync(FILE, "utf8")) : null;
const EP = await import(path.join(root, "pipeline/example_projects.mjs"));

test("every role of the three sets is present or listed as missing", { skip: !have && "not published yet" }, async () => {
  const roles = await EP.allRoles();
  const listed = new Set([...Object.keys(doc.roles), ...doc.missing.map(m => m.role)]);
  assert.deepEqual(roles.map(r => r.id).filter(id => !listed.has(id)), []);
  assert.deepEqual([...listed].filter(id => !roles.some(r => r.id === id)), [], "no unknown role");
  for (const r of roles) if (doc.roles[r.id]) assert.equal(doc.roles[r.id].set, r.set, r.id);
});

test("each outline has three to six names of two to five words", { skip: !have && "not published yet" }, () => {
  for (const [id, r] of Object.entries(doc.roles)) {
    assert.ok(r.outline.length >= 3 && r.outline.length <= 6, id);
    for (const s of r.outline) { const w = s.trim().split(/\s+/).length; assert.ok(w >= 2 && w <= 5, `${id}: ${s}`); }
    assert.ok(["sample", "synthesized"].includes(r.resume_kind), id);
    assert.ok(r.project && r.project.title && Array.isArray(r.project.steps), id);
  }
});

test("reviewed is null or a date", { skip: !have && "not published yet" }, () => {
  assert.ok(doc.reviewed === null || /^\d{4}-\d{2}-\d{2}$/.test(doc.reviewed));
});

test("the file names no résumé id of the external set and keeps no why_person", { skip: !have && "not published yet" }, () => {
  const text = fs.readFileSync(FILE, "utf8");
  for (const id of EP.externalIds()) assert.ok(!text.includes(id), id);
  assert.ok(!/why_person|resume_quote|resume_ref|evals\/resumes/.test(text));
});

test("the outline check holds its rules", () => {
  assert.deepEqual(EP.outlineProblems(["The problem", "Three options compared", "What I recommend"]), []);
  assert.ok(EP.outlineProblems(["Problem", "Options compared", "Recommendation here"]).length);   // a one-word name
  assert.ok(EP.outlineProblems(["The problem", "The options"]).length);                          // two names
  assert.ok(EP.outlineProblems(["A", "B", "C", "D", "E", "F", "G"].map(x => `Part ${x}`)).length); // seven
  assert.ok(EP.outlineProblems(["The problem", "The problem", "What next"]).length);             // a name twice
});

test("the kept project is the first beginner one, else the first", () => {
  assert.equal(EP.keep([{ level: "intermediate", t: 1 }, { level: "beginner", t: 2 }, { level: "beginner", t: 3 }]).t, 2);
  assert.equal(EP.keep([{ level: "intermediate", t: 1 }]).t, 1);
  assert.equal(EP.keep([]), null);
});

test("a published project drops why_person and any field repeating six résumé words", () => {
  const resume = "Led the migration of forty payroll clients to a new cloud platform in two quarters";
  const p = { id: "p1", title: "T", steps: ["a"], prompt: "Write about how you led the migration of forty payroll clients to a new tool", why_person: { text: "x" }, why_role: { text: "ok", posting_quote: null }, share: null, brief: null };
  const { project, cut } = EP.publicProject(p, resume);
  assert.equal(project.why_person, undefined);
  assert.equal(project.id, undefined);
  assert.equal(project.prompt, null);
  assert.deepEqual(cut, ["prompt"]);
});
