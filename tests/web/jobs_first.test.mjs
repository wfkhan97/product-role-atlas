// Jobs first (2026-12-02, CONFIG.JOBS_FIRST_ENABLED): the job page's route, its address, the top bar of three items,
// the fit split the block of ways onward draws, and its words. The screens themselves are tests/ui/jobs_first.spec.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const { parseRoute, Crumbs, Door, JobsFirst } = require(path.join(web, "app.js"));
const J = require(path.join(web, "jobs.js"));
const Copy = require(path.join(web, "copy.js"));
const KEY = "0123456789abcdef";

// parseRoute reads the flag from the page's CONFIG (self.CONFIG); node has none unless a test sets it
const withFlag = (on, fn) => { const had = Object.hasOwn(globalThis, "self"), was = globalThis.self; globalThis.self = { CONFIG: { JOBS_FIRST_ENABLED: on } }; try { return fn(); } finally { if (had) globalThis.self = was; else delete globalThis.self; } };

test("web/config.js ships the flag on (turned on 2026-12-03), as a plain boolean", () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*JOBS_FIRST_ENABLED: true,$/m);
});

test("#/job/<id> is the job page only with the flag on; off (or in node with no CONFIG) it is home, as before", () => {
  const h = `#/job/m42?key=${KEY}`;
  assert.equal(parseRoute(h).name, "home", "no CONFIG");
  withFlag(false, () => assert.deepEqual([parseRoute(h).name, parseRoute(h).params], ["home", {}]));
  withFlag(true, () => {
    const r = parseRoute(h);
    assert.equal(r.name, "job");
    assert.deepEqual(r.params, { id: "m42" });
    assert.equal(r.query.key, KEY);
    assert.deepEqual(J.jobRef({ job: r.params.id, key: r.query.key }), { job: "m42", key: KEY });
    assert.equal(parseRoute("#/jobs").name, "jobs", "Browse jobs is unchanged");
  });
});

test("the job page sits under Browse jobs in the crumbs, its first crumb back to the posting's card", () => {
  const t = Crumbs.trail("job", [[Copy.jobs.heading, "#/jobs?role=product.pm&open=m42"], ["Product Manager", null]]);
  assert.equal(t.section, "jobs");
  assert.deepEqual(t.items, [[Copy.common.bar.jobs, "#/jobs?role=product.pm&open=m42"], ["Product Manager", null]]);
});

test("Jobs.pageHref: the id in the path and the key in the query; a row with no file id has none", () => {
  const row = { id: "m42", role: "product.pm", url: "https://boards.greenhouse.io/toast/jobs/123" };
  assert.equal(J.pageHref(row), `#/job/m42?key=${J.jobKey(row.url)}`);
  assert.equal(J.pageHref(row, KEY), `#/job/m42?key=${KEY}`, "the screen's own key when it holds one");
  assert.equal(J.pageHref(row, ""), "#/job/m42", "no key: the id alone");
  assert.equal(J.pageHref({ id: "x9", url: row.url }), null);
  assert.equal(J.pageHref(null), null);
  assert.ok(!/toast|greenhouse/i.test(J.pageHref(row)), "never the URL or the employer");
});

test("JobsFirst.bar: Browse jobs, Recommended for you and Classes, in that order; Projects and Who to meet go", () => {
  const all = Door.withBuild(Door.verbs("x@cornell.edu", {}, { cornell: ["cornell.edu"] }, [{ flag: "cornell", catalog: true }]).filter(v => v.open), true);
  assert.deepEqual(all.map(v => v.key), ["jobs", "skills", "build", "classes", "network"]);
  assert.deepEqual(JobsFirst.bar(all).map(v => v.key), ["jobs", "skills", "classes"]);
  // an address that opens no roster has no Classes: two items
  const general = Door.withBuild(Door.verbs("x@gmail.com", {}, { cornell: ["cornell.edu"] }, [{ flag: "cornell", catalog: true }]).filter(v => v.open), true);
  assert.deepEqual(JobsFirst.bar(general).map(v => v.key), ["jobs", "skills"]);
  assert.deepEqual(JobsFirst.bar([]), []);
  assert.deepEqual(JobsFirst.bar(null), []);
});

test("JobsFirst.split: the job's skills only, on the résumé or still to show as the fit screen's columns read, by weight", () => {
  const row = (id, status, w) => ({ id, slotName: id.toUpperCase(), status, w });
  const fit = {
    evid: [row("sql", "evidenced", 0.6)], trans: [row("ab", "transferable", 0.4)], through: [], inferred: [row("road", "inferred", 0.7)],
    presumed: [row("lead", "presumed", 0.2)], gaps: [row("py", "gap", 0.5), row("ml", "gap", 0.9)], thin: [row("viz", "thin", 0.3)],
  };
  const s = JobsFirst.split(new Set(["sql", "road", "lead", "ml", "viz", "none"]), fit);
  assert.deepEqual(s.have.map(x => x.id), ["road", "sql", "lead"]);
  assert.deepEqual(s.still.map(x => x.id), ["ml", "viz"]);
  assert.ok(!s.have.some(x => x.id === "ab") && !s.still.some(x => x.id === "py"), "a skill the job does not ask is left out");
  // one row per skill even when two slots carry it; an array of ids works as a set
  const twice = JobsFirst.split(["sql"], { ...fit, gaps: [...fit.gaps, row("sql", "gap", 0.1)] });
  assert.deepEqual([twice.have.length, twice.still.length], [1, 0]);
  assert.deepEqual(JobsFirst.split(new Set(), fit), { have: [], still: [] });
  assert.deepEqual(JobsFirst.split(new Set(["sql"]), null), { have: [], still: [] });
});

test("the words: plain, no durations, no sign-in, the project link finds projects, the visa flag strict", () => {
  const N = Copy.next, all = JSON.stringify(N);
  assert.ok(!/\b(minutes?|hours?|days?|weeks?)\b/i.test(all), "no durations or estimates");
  assert.ok(!/sign in|log in|\bflip/i.test(all));
  assert.match(N.project.button, /^Find projects/);
  assert.match(N.project.buttonRole, /^Find projects/);
  assert.equal(Copy.jobs.toPage, "See everything for this job →");
  assert.deepEqual(Copy.jobs.visa, { yes: "Sponsors a visa", no: "Does not sponsor" });
  for (const k of ["heading", "have", "still", "reading", "noResume"]) assert.ok(N.fit[k], k);
});
