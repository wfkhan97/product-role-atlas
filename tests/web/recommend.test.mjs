// Recommended for you (#/skills, 2026-12-02) on the real data: the ten roles an early-career résumé gets (web/launcher.js
// recommend over Atlas.roughFit), and Find jobs' Fit order at the person's level (web/jobs.js sortJobs' opts.me, the
// experience audit's finding 9: a "Lead or principal" posting first for an early-career résumé). The résumés are the
// fixtures in evals/resumes/, never a real person's.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, root, web, realAtlas } from "./_load.mjs";

const L = require(path.join(web, "launcher.js"));
const Jobs = require(path.join(web, "jobs.js"));
const resume = name => fs.readFileSync(path.join(root, "evals", "resumes", name + ".txt"), "utf8");
const Atlas = realAtlas();

test("an early-career résumé gets ten roles from three fields or more, half outside its own, each with postings at its level", async () => {
  const ix = await Atlas.index(); await Atlas.product();
  for (const name of ["grad_student_new", "experienced_pm", "template_placeholder_years"]) {
    const rg = await Atlas.roughFit(resume(name), { inferred: [] });
    const level = L.levelFromResume(rg), r = L.recommend(ix, rg, { level }), all = [...r.near, ...r.far];
    assert.equal(all.length, 10, name);
    assert.ok(new Set(all.map(x => x.field.id)).size >= 3, `${name}: three fields or more`);
    assert.ok(r.far.length >= 5, `${name}: half the list outside the résumé's own fields`);
    assert.ok(all.every(x => x.score > 0 && x.nOpen > 0 && L.atLevel(ix.roles[x.id], L.FOUR_OF[level]) !== 0), `${name}: each read, open and at the level`);
  }
});

test("the Fit order: a posting two level words above the person's goes after the rest", () => {
  const row = (id, level) => ({ id, set: "mba", level, company: id, title: id });
  const rows = [row("lead", "staff"), row("dir", "director"), row("mgr", "mid"), row("an", "associate"), row("none", undefined)];
  // the audit's case: the long lead posting shares the most
  const fits = { lead: { n: 30, m: 40 }, dir: { n: 20, m: 30 }, mgr: { n: 9, m: 20 }, an: { n: 6, m: 15 }, none: { n: 5, m: 15 } };
  const ids = xs => xs.map(r => r.id);
  assert.deepEqual(ids(Jobs.sortJobs(rows, "fit", fits)), ["lead", "dir", "mgr", "an", "none"], "without a level: the share alone");
  assert.deepEqual(ids(Jobs.sortJobs(rows, "fit", fits, { me: "associate" })), ["mgr", "an", "none", "lead", "dir"], "an analyst: a manager posting is one word up and stays; lead and director go last");
  assert.deepEqual(ids(Jobs.sortJobs(rows, "fit", fits, { me: "mid" })), ["lead", "mgr", "an", "none", "dir"], "a manager: a lead posting is one word up; a director goes last");
  assert.deepEqual(ids(Jobs.sortJobs(rows, "fit", fits, { me: "senior" })), ["lead", "mgr", "an", "none", "dir"], "a senior manager reads as a manager");
  assert.deepEqual(ids(Jobs.sortJobs(rows, "best", fits, { me: "associate" })), ids(Jobs.sortJobs(rows, "best", fits)), "only the Fit order reads the level");
  assert.equal(Jobs.farAbove(row("x", "vp"), "mid"), true); assert.equal(Jobs.farAbove(row("x", "staff"), "mid"), false); assert.equal(Jobs.farAbove(row("x", "staff"), null), false);
});

test("an early-career résumé's Fit order over every open posting: no Lead or Director first, and none before a posting at its level", async () => {
  const store = Jobs.openStore(JSON.parse(fs.readFileSync(path.join(web, "data", "jobs_open.json"), "utf8")), false);
  // the audit's résumé read as early-career (placeholder dates, so no years) and the new graduate's
  for (const name of ["template_placeholder_years", "grad_student_new"]) {
    const rg = await Atlas.roughFit(resume(name), { inferred: [] });
    const me = L.levelFromResume(rg);
    assert.equal(me, "associate", `${name} reads as an analyst or associate`);
    const have = [...rg.shown];
    const ans = Jobs.answer(store, { q: "", filter: {}, sort: "fit", page: 1, have, me });
    const words = ans.rows.map(r => Jobs.levelWord(r));
    assert.ok(!["staff", "director"].includes(words[0]), `${name}: the first posting is ${words[0]}`);
    assert.ok(words.every(w => !["staff", "director"].includes(w)), `${name}: no Lead or Director on the first page (${words.join(",")})`);
    // the whole order: every posting far above the level after every other one
    const all = Jobs.sortJobs(Jobs.dedupe(store.rows).rows, "fit", new Map(store.rows.map(r => [r.id, Jobs.fitOf(r, new Set(have), store.meta.skill_ids)])), { me });
    const firstFar = all.findIndex(r => Jobs.farAbove(r, me)), lastNear = all.length - 1 - [...all].reverse().findIndex(r => !Jobs.farAbove(r, me));
    assert.ok(firstFar > lastNear, `${name}: the far postings come last`);
  }
});
