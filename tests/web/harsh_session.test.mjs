// web/app.js Routes.OpenFlow after Harsh's session (2026-12-05, the front door): a new set needs a reason of
// MIN_REASON characters, the jobs a tree was built for carry `picked` (the person's own picks, never the company's
// postings), a tree built before has no mark and names no job, and question 1 gets back only the marked ids.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web } from "./_load.mjs";

const { OpenFlow } = require(path.join(web, "app.js"));
const Copy = require(path.join(web, "copy.js"));
const H = Copy.map.front.home;

test("reasonShort: ten characters after trimming, held in one constant", () => {
  assert.equal(OpenFlow.MIN_REASON, 10);
  assert.equal(OpenFlow.reasonShort(""), 10);
  assert.equal(OpenFlow.reasonShort(null), 10);
  assert.equal(OpenFlow.reasonShort("   less   "), 6, "spaces do not count");
  assert.equal(OpenFlow.reasonShort("more data!"), 0);
  assert.equal(OpenFlow.reasonShort("Less writing and more data"), 0);
});

const job = (id, title, company, picked) => ({ id, title, company, role: "pmm", ...(picked === undefined ? {} : { picked }) });

test("pickedJobs and flowJobIds: marked trees give the person's picks only; an old tree names none and gives every id back", () => {
  const marked = [job("p1", "PMM", "Acme", true), job("p2", "Senior PMM", "Globex", false), job("p3", "PMM II", "Globex", false)];
  assert.deepEqual(OpenFlow.pickedJobs(marked).map(j => j.id), ["p1"]);
  assert.deepEqual(OpenFlow.flowJobIds(marked), ["p1"], "the company's postings never come back as picks");
  const companyOnly = [job("p2", "Senior PMM", "Globex", false)];
  assert.deepEqual(OpenFlow.pickedJobs(companyOnly), []);
  assert.deepEqual(OpenFlow.flowJobIds(companyOnly), [], "a new tree with only company postings gives none back");
  const old = [job("p1", "PMM", "Acme"), job("p2", "Senior PMM", "Globex")];
  assert.deepEqual(OpenFlow.pickedJobs(old), [], "a tree built before the mark shows no chip");
  assert.deepEqual(OpenFlow.flowJobIds(old), ["p1", "p2"], "an old tree behaves as before");
  for (const x of [null, undefined, "x", {}]) { assert.deepEqual(OpenFlow.pickedJobs(x), []); assert.deepEqual(OpenFlow.flowJobIds(x), []); }
});

test("migrateTree keeps the mark and checks the jobs as before", () => {
  const tree = { map: { role: { id: "pmm" }, tree: { nodes: [] } }, roles: ["pmm"], jobs: [job("p1", "PMM", "Acme", true), job("p2", "Senior PMM", "Globex", false)] };
  const m = OpenFlow.migrateTree(tree);
  assert.deepEqual(m.reset, []);
  assert.deepEqual(m.tree.jobs, tree.jobs);
});

test("jobsLine: one job with or without its company, more as a count, none as nothing", () => {
  assert.equal(OpenFlow.jobsLine([{ title: "Product Marketing Manager", company: "Acme" }]), Copy.fill(H.forJob, { title: "Product Marketing Manager", company: "Acme" }));
  assert.equal(OpenFlow.jobsLine([{ title: "Product Marketing Manager", company: "Acme" }]), "For: Product Marketing Manager at Acme");
  assert.equal(OpenFlow.jobsLine([{ title: "Product Marketing Manager", company: "" }]), "For: Product Marketing Manager");
  assert.equal(OpenFlow.jobsLine([{ title: "A", company: "X" }, { title: "B", company: "Y" }]), "For 2 jobs you picked");
  assert.equal(OpenFlow.jobsLine([]), "");
  assert.equal(OpenFlow.jobsLine(null), "");
  assert.equal(OpenFlow.jobsLine([{ title: "", company: "X" }]), "", "a job with no title is not named");
});

test("the heading counts the cards in words, and Your projects stays the crumb's and the menu's name", () => {
  assert.deepEqual(H.cardsHeading, { 1: "One project for you to build", 2: "Two projects for you to build", 3: "Three projects for you to build" });
  assert.equal(Copy.map.open.projects.heading, "Your projects");
  assert.equal(Copy.map.front.bar.projects, Copy.map.open.projects.heading);
  assert.equal(H.reason, "Tell me what to change, so the next three fit you better.");
});

test("listHref: with the front door the one list of projects is home; without it, the projects page", () => {
  assert.equal(OpenFlow.listHref(true), "#/home");
  assert.equal(OpenFlow.listHref(false), "#/map/projects");
});

test("Forget them asks one question, in the voice of About you's, and says nothing about what is kept", () => {
  assert.equal(H.forgetAsk, "Forget these projects and your answers?");
  assert.match(H.forgetAsk, /^Forget .+\?$/);
  assert.doesNotMatch(H.forgetAsk, /keep|kept|browser|stay/i);
});
