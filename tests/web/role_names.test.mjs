// The MBA roles named by their function (2026-12-02, experience audit finding 3): "FP&A", not "FP&A Manager", at the
// source (pipeline/roles_mba.py FAMILY_LABELS). The title people hold comes as the index's `title` (FAMILY_TITLES)
// and stays on each role as label0; ids never change, and every role search still finds the old name.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web, readJson, realAtlas } from "./_load.mjs";

const Pick = require(path.join(web, "pick.js"));
const L = require(path.join(web, "launcher.js"));
const { OpenFlow } = require(path.join(web, "app.js"));
const M = readJson("graph_mba.json");
const R = readJson("roles_mba.json");
const norm = s => String(s).toLowerCase().trim();
const titled = Object.entries(M.roles).filter(([, r]) => r.title);

test("every title belongs to a real MBA role, is not empty and differs from the role's name; the rules file says the same", () => {
  assert.equal(titled.length, 47, "47 of the 64 roles are named by their function");
  for (const [id, r] of titled) {
    assert.ok(typeof r.label === "string" && r.label.trim(), `${id} has a name`);
    assert.notEqual(r.title, r.label, `${id}: a title differs from the name`);
  }
  for (const f of R.families) {
    assert.equal(f.label, M.roles[f.id].label, `${f.id}: the rules and the index name the role alike`);
    assert.equal(f.title, M.roles[f.id].title, `${f.id}: the rules and the index give the same title`);
  }
});

test("no two MBA roles read the same, nor the same as a field or another set's role of another job", async () => {
  const A = realAtlas(), ix = await A.index(); await A.product();
  const by = {};
  for (const [id, r] of Object.entries(M.roles)) (by[norm(r.label)] ||= []).push(id);
  for (const [n, ids] of Object.entries(by)) assert.equal(ids.length, 1, `"${n}" names ${ids.join(", ")}`);
  // a function name is never the same as a field's name, which the pickers show beside a role as its hint
  for (const g of M.groups) for (const [id, r] of titled) assert.notEqual(norm(r.label), norm(g.label), `${id} reads as the field ${g.label}`);
  // the product set's roles share a label with the MBA role of the same job only (Jobs.roleKey files them as one)
  for (const p of Object.values(ix.roles).filter(r => r.set === "product")) for (const [id, r] of titled) assert.notEqual(norm(r.label), norm(p.label), `${id} reads as ${p.id}`);
});

test("the index shows the name with the title kept as label0, ids unchanged", async () => {
  const A = realAtlas(), ix = await A.index(); await A.product();
  for (const id of Object.keys(ix.roles).filter(id => ix.roles[id].set === "mba")) assert.ok(M.roles[id], `${id}: an MBA role of the index keeps its id`);
  // (product_strategy is shown in the Product field with the product set's roles, not as an MBA role)
  for (const [id] of titled.filter(([id, r]) => r.n && id !== "product_strategy")) assert.ok(ix.roles[id], `${id}: a renamed role is still in the index under its id`);
  assert.equal(ix.roles.fpa.label, "FP&A"); assert.equal(ix.roles.fpa.label0, "FP&A Manager"); assert.equal(ix.roles.fpa.id, "fpa");
  assert.equal(ix.roles.ib_associate.label, "Investment Banking");
  assert.equal(ix.roles.chief_of_staff.label, "Chief of Staff", "a title at every level stays");
  assert.equal(ix.roles.chief_of_staff.label0, "Chief of Staff");
  for (const r of Object.values(ix.roles).filter(r => r.set === "mba")) {
    assert.equal(r.label, M.roles[r.id].label, `${r.id}: the label is the source's`);
    assert.equal(r.label0, M.roles[r.id].title || M.roles[r.id].label, `${r.id}: label0 is the title, else the label`);
  }
  assert.equal(ix.roles["product.pmm"].label0, ix.roles["product.pmm"].label, "the product set has no titles");
});

test("the old name still finds the role: the pickers, the launcher and the open flow", async () => {
  const ix = await realAtlas().index();
  const opts = ix.groups.flatMap(g => g.roles.map(id => ix.roles[id]).filter(Boolean).map(r => ({ value: r.id, label: r.label, hint: g.label, alias: r.label0 !== r.label ? r.label0 : "" })));
  for (const q of ["FP&A Manager", "treasury manager", "Investment Banking Associate", "FP&A", "Treasury"]) {
    const want = /fp/i.test(q) ? "fpa" : /treasury/i.test(q) ? "treasury" : "ib_associate";
    assert.equal(Pick.filter(opts, q)[0].value, want, `Pick: "${q}"`);
    assert.ok(L.searchRoles(ix, q).some(r => r.id === want), `launcher: "${q}"`);
  }
  // Pick.closest reads the alias as it reads the label when nothing matches
  assert.equal(Pick.closest([{ value: "fpa", label: "FP&A", alias: "FP&A Manager" }, { value: "x", label: "Other" }], "mana", 1)[0].value, "fpa");
  const roles = OpenFlow.named(ix.groups.flatMap(g => g.roles.map(id => ix.roles[id]).filter(Boolean).map(r => ({ id: r.id, label: r.label, alias: r.label0 !== r.label ? r.label0 : "", field: g.id, fieldLabel: g.label }))));
  assert.equal(OpenFlow.hits(roles, [], "Strategic Finance Manager", null)[0].id, "strategic_finance");
  assert.equal(OpenFlow.hits(roles, [], "strategic finance", null)[0].id, "strategic_finance");
});
