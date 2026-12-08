// ROLE_SKILLS_PANEL_ENABLED (2026-12-07): a tech field's page draws its skills panel (the field chart) from the tech
// index. The owner saw an empty half on Software engineering and Security: the field page drew no chart for a field of
// the tech set (the chart read the MBA index's shares and skills only). SkillMap.chartRows gives the rows the chart
// draws without drawing; it is run here on the real web/data/ files with the tech set on.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, atlasFactory, Matcher } from "./_load.mjs";

globalThis.window = { addEventListener() { } };
globalThis.Copy = require(path.join(web, "copy.js"));
globalThis.Atlas = atlasFactory({ load: url => JSON.parse(fs.readFileSync(path.join(web, url), "utf8")), Matcher, config: () => ({ TECH_ENABLED: true }) });
delete require.cache[require.resolve(path.join(web, "skillmap.js"))];
require(path.join(web, "skillmap.js"));
const SM = window.SkillMap, ix = await Atlas.index();
const rolesOf = gid => ix.groups.find(g => g.id === gid).roles.map(id => ix.roles[id]);
const opts = (gid, set) => ({ field: gid, label: ix.groups.find(g => g.id === gid).label, roles: rolesOf(gid), shown: null, set });

for (const gid of ["software", "security", "data_ai", "design", "legal"]) {
  test(`${gid}: the tech chart has its skills, every one a skill of the tech index with its name and a lane, no credential`, async () => {
    const rows = await SM.chartRows(opts(gid, "tech"));
    assert.ok(rows && rows.length >= 10, `${gid} draws ${rows && rows.length} skills`);
    assert.ok(rows.length <= 20, "at most twenty, as every field chart");
    for (const r of rows) {
      const s = ix.techSkillById[r.id];
      assert.ok(s, `${r.id} is a tech skill`);
      assert.equal(r.name, s.name);
      assert.ok(s.cluster !== "credentials" && s.kind !== "credential", `${r.id} is no credential`);
      assert.ok(["craft", "people", "every"].includes(r.lane), r.lane);
      assert.ok(r.share > 0 && r.share <= 1);
    }
  });
}

test("the tech chart's shares are the field's mean share over its roles (Data & AI: ML and data engineers)", async () => {
  const rows = await SM.chartRows(opts("data_ai", "tech"));
  const fams = ix.T.groups.find(g => g.id === "data_ai").families;
  for (const r of rows) {
    const s = ix.T.skills.find(x => x.id === r.id);
    assert.ok(Math.abs(r.share - fams.reduce((a, f) => a + (s.by_family[f] || 0), 0) / fams.length) < 1e-9, r.id);
  }
});

test("Software engineering asks for its own craft (backend services, databases) in the tech chart", async () => {
  const ids = (await SM.chartRows(opts("software", "tech"))).map(r => r.id);
  assert.ok(ids.includes("backend_services") && ids.includes("databases"), ids.join(","));
});

test("with a resume the lanes are have and todo, read against the tech read's shown skills", async () => {
  const first = (await SM.chartRows(opts("security", "tech")))[0];
  const rows = await SM.chartRows({ ...opts("security", "tech"), shown: new Set([first.id]) });
  assert.equal(rows.find(r => r.id === first.id).lane, "have");
  assert.ok(rows.filter(r => r.id !== first.id).every(r => r.lane === "todo"));
});

test("off (no set: the field page of before) a tech field has no shares in the map's source, so nothing is drawn", async () => {
  assert.equal(await SM.chartRows(opts("software")), null);
  assert.equal(await SM.chartRows(opts("security")), null);
});

test("an MBA field's chart is the same with or without the switch's argument (its set is not tech)", async () => {
  const a = await SM.chartRows(opts("finance")), b = await SM.chartRows(opts("finance", "mba"));
  assert.ok(a.length > 0);
  assert.deepEqual(a, b);
});

test("a tech skill's card names it, its share over the tech roles and the tech roles that ask for it most", () => {
  const html = SM.techCard("threat_modeling");
  assert.ok(html.includes(ix.techSkillById.threat_modeling.name));
  assert.ok(html.includes("tech roles"));
  assert.ok(html.includes('href="#/role/tech.security_engineer"'));
  assert.equal(SM.techCard("no_such_skill"), "");
});

// the flag ships off (owner, 2026-12-08): the code above is kept and the field page reads the flag
test("ROLE_SKILLS_PANEL_ENABLED is off in config.js, and the field page still reads it", () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8"), app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(cfg, /\n  ROLE_SKILLS_PANEL_ENABLED: false,/);
  assert.match(app, /cfgOn\("ROLE_SKILLS_PANEL_ENABLED"\)/);
});
