// web/atlas.js ROLE_NAMES_MBA (2026-12-02, experience audit finding 3): the MBA roles on screen by their function
// ("FP&A", not "FP&A Manager"), applied in index() when the factory is asked for display names (the browser is); the
// source label stays as label0, ids never change, and every role search still finds the old name.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, readJson, atlasFactory, Matcher, realAtlas } from "./_load.mjs";

const Pick = require(path.join(web, "pick.js"));
const L = require(path.join(web, "launcher.js"));
const { OpenFlow } = require(path.join(web, "app.js"));
const shown = () => atlasFactory({ load: url => JSON.parse(fs.readFileSync(path.join(web, url), "utf8")), Matcher, displayNames: true });
const M = readJson("graph_mba.json");
const norm = s => String(s).toLowerCase().trim();

test("every key of the map is a real MBA role id, and every name is new and not empty", () => {
  const A = shown();
  for (const [id, name] of Object.entries(A.ROLE_NAMES_MBA)) {
    assert.ok(M.roles[id], `${id} is an MBA role`);
    assert.ok(typeof name === "string" && name.trim(), `${id} has a name`);
    assert.notEqual(name, M.roles[id].label, `${id}: a name in the table changes the label`);
  }
});

test("no two MBA roles read the same on screen, nor the same as another set's role of another job", async () => {
  const A = shown(), ix = await A.index(); await A.product();
  const by = {};
  for (const id of Object.keys(M.roles)) { const n = norm(A.roleName(id, M.roles[id].label)); (by[n] ||= []).push(id); }
  for (const [n, ids] of Object.entries(by)) assert.equal(ids.length, 1, `"${n}" names ${ids.join(", ")}`);
  // a display name is never the same as a field's name, which the pickers show beside a role as its hint
  for (const g of M.groups) for (const id of Object.keys(A.ROLE_NAMES_MBA)) assert.notEqual(norm(A.ROLE_NAMES_MBA[id]), norm(g.label), `${id} reads as the field ${g.label}`);
  // the product set's roles share a label with the MBA role of the same job only (Jobs.roleKey files them as one)
  for (const r of Object.values(ix.roles).filter(r => r.set === "product")) for (const id of Object.keys(A.ROLE_NAMES_MBA)) assert.notEqual(norm(A.ROLE_NAMES_MBA[id]), norm(r.label), `${id} reads as ${r.id}`);
});

test("the index shows the display name with the source label kept, ids unchanged; node without the option keeps the source", async () => {
  const ix = await shown().index(), plain = await realAtlas().index();
  assert.deepEqual(Object.keys(ix.roles), Object.keys(plain.roles), "the same role ids");
  assert.equal(ix.roles.fpa.label, "FP&A"); assert.equal(ix.roles.fpa.label0, "FP&A Manager"); assert.equal(ix.roles.fpa.id, "fpa");
  assert.equal(ix.roles.ib_associate.label, "Investment Banking");
  assert.equal(ix.roles.chief_of_staff.label, "Chief of Staff", "a title at every level stays");
  assert.equal(ix.roles.chief_of_staff.label0, "Chief of Staff");
  for (const r of Object.values(plain.roles)) assert.equal(r.label, r.set === "mba" ? M.roles[r.id].label : r.label, `${r.id}: node keeps the source`);
  for (const r of Object.values(ix.roles)) assert.equal(r.label0, plain.roles[r.id].label, `${r.id}: label0 is the source label`);
  assert.equal(shown().roleName("product.pmm", "Product Marketing Manager"), "Product Marketing Manager", "only bare MBA ids map");
  assert.equal(realAtlas().roleName("fpa", "FP&A Manager"), "FP&A Manager", "without the option nothing maps");
});

test("the old name still finds the role: the pickers, the launcher and the open flow", async () => {
  const A = shown(), ix = await A.index();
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
