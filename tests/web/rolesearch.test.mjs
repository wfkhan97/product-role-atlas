// web/rolesearch.js (2026-12-02): the one role search of Recommended for you's "Roles you're aiming for", the open
// flow's roles step and the start screen's first step. The order of the hits by name, the picks and the field left
// out, and the roles found by their postings' titles (web/jobs.js titleIndex, titleCounts, the store's `titles`
// message): "financial analyst" finds FP&A, which no role is named. The screens are tests/ui/aim.spec.mjs and the
// open flow's and start screen's specs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { web, require, readJson } from "./_load.mjs";

const RS = require(path.join(web, "rolesearch.js"));
const J = require(path.join(web, "jobs.js"));
const ROLES = [
  { id: "product.pm", label: "Product Manager", field: "product", fieldLabel: "Product" },
  { id: "pmm", label: "Product Marketing Manager", field: "marketing", fieldLabel: "Marketing" },
  { id: "fpa", label: "FP&A", alias: "FP&A Manager", field: "finance", fieldLabel: "Finance" },
  { id: "financial_manager", label: "Corporate Finance", alias: "Financial Manager", field: "finance", fieldLabel: "Finance" },
  { id: "treasury", label: "Treasury", alias: "Treasury Manager", field: "finance", fieldLabel: "Finance" },
  { id: "data_analyst", label: "Data or Business Analyst", field: "analytics", fieldLabel: "Analytics" },
];
const ids = hs => hs.map(h => h.id);

test("by name: the name typed in full first, then a name that starts with it; the old name (label0) finds a role too", () => {
  assert.deepEqual(ids(RS.hits(ROLES, "product manager")).slice(0, 2), ["product.pm", "pmm"]);
  assert.equal(RS.hits(ROLES, "treasury manager")[0].id, "treasury", "the old name, typed in full");
  assert.equal(RS.hits(ROLES, "fp&a")[0].id, "fpa");
  assert.deepEqual(ids(RS.hits(ROLES, "finance")), ["financial_manager", "fpa", "treasury"], "a field's name finds its roles; a name holding the word comes first");
  assert.deepEqual(RS.hits(ROLES, "  "), [], "nothing typed, nothing offered");
  assert.ok(RS.hits(ROLES, "a").length <= RS.MAX);
  assert.ok(RS.hits(ROLES, "product").every(h => h.title === null), "a role found by name carries no title");
});

test("the picks are never offered again; a field set leaves the other fields out", () => {
  assert.deepEqual(ids(RS.hits(ROLES, "product manager", { picked: ["product.pm"] })), ["pmm"]);
  assert.deepEqual(ids(RS.hits(ROLES, "manager", { field: "finance" })), ["fpa", "financial_manager", "treasury"]);
});

test("by the postings' titles: only when the names leave places, most postings first, at least TITLE_MIN of them", () => {
  const titles = { fpa: { n: 56, title: "Senior Financial Analyst, FP&A" }, financial_manager: { n: 601, title: "Financial Analyst" }, data_analyst: { n: 2, title: "Financial Data Analyst" }, treasury: { n: 4, title: "Treasury Financial Analyst" } };
  const h = RS.hits(ROLES, "financial analyst", { titles });
  assert.deepEqual(ids(h), ["financial_manager", "fpa", "treasury"], "two postings are not enough to offer a role");
  assert.equal(h[0].title, "Financial Analyst");
  assert.deepEqual(ids(RS.hits(ROLES, "financial analyst", { titles, picked: ["fpa"] })), ["financial_manager", "treasury"]);
  assert.deepEqual(ids(RS.hits(ROLES, "financial analyst", { titles, field: "finance", max: 1 })), ["financial_manager"]);
  // the names come first: a role found by name is never pushed down by one found by its titles
  const named = RS.hits(ROLES, "analyst", { titles: { fpa: { n: 999, title: "FP&A Analyst" } } });
  assert.deepEqual(ids(named), ["data_analyst", "fpa"]);
  assert.equal(named[1].title, "FP&A Analyst");
});

test("two roles that read the same are offered once by their titles: the one with more postings", () => {
  const roles = [...ROLES, { id: "product_manager", label: "Product Manager", field: "product", fieldLabel: "Product" }];
  const h = RS.hits(roles, "roadmap owner", { titles: { "product.pm": { n: 40, title: "Roadmap Owner" }, product_manager: { n: 9, title: "Roadmap Owner" } } });
  assert.deepEqual(ids(h), ["product.pm"]);
});

test("titleIndex and titleCounts: per role the postings whose title holds every typed word, and the title most carry", () => {
  const rows = [
    { role: "fpa", title: "Senior Financial Analyst - FP&A" }, { role: "fpa", title: "Senior Financial Analyst - FP&A" }, { role: "fpa", title: "FP&A Manager" },
    { role: "financial_manager", title: "Financial Analyst" }, { role: "financial_manager", title: "Financial Analyst II" }, { role: "financial_manager", title: "Financial Analyst" },
    { role: "data_analyst", title: "Data Analyst" }, { role: "", title: "No role" }, { role: "fpa", title: "" },
  ];
  const ix = J.titleIndex(rows);
  assert.equal(ix.get("fpa").length, 2, "one entry per title");
  assert.deepEqual(J.titleCounts(ix, "financial analyst"), { fpa: { n: 2, title: "Senior Financial Analyst - FP&A" }, financial_manager: { n: 3, title: "Financial Analyst" } });
  assert.deepEqual(J.titleCounts(ix, "fp&a"), { fpa: { n: 3, title: "Senior Financial Analyst - FP&A" } }, "FP&A reads as fpa, as Find jobs reads it");
  assert.deepEqual(J.titleCounts(ix, "fin anal"), J.titleCounts(ix, "financial analyst"), "a word is the start of a title's word");
  assert.deepEqual(J.titleCounts(ix, ""), {});
  assert.deepEqual(J.titleCounts(null, "analyst"), {});
});

test("the real postings: \"financial analyst\" finds FP&A and Corporate Finance, which no role is named", () => {
  const store = J.openStore(readJson("jobs_open.json"), true);
  const counts = J.titleCounts(J.titleIndex(store.rows), "financial analyst");
  const labels = store.meta.role_labels;
  const roles = store.meta.roles.map(id => ({ id, label: labels[id], field: "", fieldLabel: "" }));
  assert.deepEqual(RS.hits(roles, "financial analyst"), [], "by name alone, nothing");
  const h = RS.hits(roles, "financial analyst", { titles: counts });
  assert.ok(ids(h).includes("fpa"), ids(h).join(", "));
  assert.ok(ids(h).includes("financial_manager"), ids(h).join(", "));
  assert.ok(h.length <= RS.MAX);
});

test("the store answers the titles message; the client asks it and gets the counts", async () => {
  const file = { roles: ["fpa", "data_analyst"], titles: ["Financial Analyst", "Data Analyst"], companies: [{ name: "Co" }], locations: ["NY"], levels: { mba: ["associate"] }, flags: {}, skill_ids: [],
    rows: [[1, 0, 0, 0, 0, 0, 1, [], "u1"], [2, 0, 0, 0, 0, 0, 1, [], "u2"], [3, 0, 1, 1, 0, 0, 1, [], "u3"]] };
  const out = [], on = J.host(async () => file, m => out.push(m));
  on({ type: "titles", id: 1, q: "analyst" });
  assert.deepEqual(out[0], { id: 1, ok: false, error: "the postings are not loaded" });
  await on({ type: "load", id: 2, url: "u", tech: true });
  on({ type: "titles", id: 3, q: "financial analyst" });
  assert.deepEqual(out[2], { id: 3, ok: true, counts: { fpa: { n: 2, title: "Financial Analyst" } } });
  const client = J.client({ url: "u", tech: true, load: async () => file, spawn: () => null });
  await client.load();
  assert.deepEqual(await client.titles("analyst"), { fpa: { n: 2, title: "Financial Analyst" }, data_analyst: { n: 1, title: "Data Analyst" } });
});

test("two screens draw the one search: the start screen and Recommended for you; the open flow picks roles by clicking (2026-12-02)", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  // three since 2026-12-04: the front door's question 1 (FRONT_DOOR_ENABLED) searches roles; the old open flow still does not
  assert.equal((app.match(/roleSearch\(box, \{/g) || []).length, 3, "three mounts");
  assert.match(app, /roleSearch\(box, \{ id: "fd-q", roles, picked: \(\) => flow\.roles,/, "the front door's question 1");
  assert.doesNotMatch(app, /roleSearch\(box, \{ id: "sp-q", roles, picked: \(\) => flow\.roles, field: field0,/, "the open flow has no role search: its box searches jobs");
  assert.match(app, /roleSearch\(box, \{ id: "lf-aim-q", roles: aimRoles, picked: aimIds,/, "Recommended for you: the roles aimed at");
  assert.doesNotMatch(app, /id="sp-hits"/, "no screen keeps its own list");
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8");
  assert.ok(html.indexOf('src="rolesearch.js"') > 0 && html.indexOf('src="rolesearch.js"') < html.indexOf('src="app.js"'), "loaded before app.js");
});
