// Explore roles and skills, redesigned (CONFIG.EXPLORE_ROLES_ENABLED, 2026-12-08; web/explore.js): the three lists from
// a matcher result (five at most, craft skills only, the rest left to the fold), the share in words, GradBuddy's
// sentence in the band's words, the no-résumé list, the tech gate, the quoted posting line, "What it means" with and
// without web/data/skill_sentences.json, and the flag: on in config.js, its off path the screens of before.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, root, atlasFactory, Matcher } from "./_load.mjs";

const Copy = require(path.join(web, "copy.js"));
const Network = require(path.join(web, "network.js"));
const Explore = require(path.join(web, "explore.js"));
const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const EP = Copy.explore.page, ES = Copy.explore.skill;

// ---------- the flag ----------
test("EXPLORE_ROLES_ENABLED ships on; SKILL_MEANING_ENABLED ships off (its file is not on main); ROLE_SKILLS_PANEL_ENABLED stays off", () => {
  assert.match(cfg, /\n  EXPLORE_ROLES_ENABLED: true,/);
  assert.match(cfg, /\n  SKILL_MEANING_ENABLED: false,/);
  assert.match(cfg, /\n  ROLE_SKILLS_PANEL_ENABLED: false,/);
  assert.equal(Explore.on({ EXPLORE_ROLES_ENABLED: true }), true);
  assert.equal(Explore.on({}), false);
  assert.equal(Explore.on(null), false);
  assert.ok(fs.readFileSync(path.join(web, "index.html"), "utf8").indexOf('<script src="explore.js"></script>') > fs.readFileSync(path.join(web, "index.html"), "utf8").indexOf('<script src="network.js"></script>'), "explore.js loads after network.js");
});

test("the off path: renderRole and explore() reach the new screens only behind exploreOn(), and draw as before otherwise", () => {
  assert.match(app, /const exploreOn = \(\) => !!window\.Explore && Explore\.on\(window\.CONFIG \|\| \{\}\);/);
  assert.match(app, /function renderRole\(\) \{\n    if \(exploreOn\(\)\) return renderExplore\(\);/);
  assert.match(app, /if \(exploreOn\(\) && !focus && hq\.get\("view"\) !== "map"\) return exploreStart\(ix\);/);
  // every call of the new screens sits behind the flag: renderExplore from renderRole, exploreStart from explore(),
  // exploreSkill from the page renderExplore drew
  const calls = name => [...app.matchAll(new RegExp(`\\b${name}\\(`, "g"))].length;
  assert.equal(calls("renderExplore"), 2, "declared once, called once (renderRole)");
  assert.equal(calls("exploreStart"), 2, "declared once, called once (explore)");
  assert.equal(calls("exploreSkill"), 2, "declared once, called once (a skill's button on the page)");
  // the skill map stays reachable by name: a field (?field=) and the launcher's ?view=map open the screen of before
  assert.match(app, /href="#\/explore\?view=map"/);
});

// ---------- the three lists ----------
const byId = {
  roadmap: { id: "roadmap", name: "Roadmapping", kind: "method", cluster: "craft" },
  prd: { id: "prd", name: "PRDs", kind: "method", cluster: "craft" },
  strategy: { id: "strategy", name: "Product strategy", kind: "method", cluster: "craft" },
  sql: { id: "sql", name: "SQL", kind: "tool", cluster: "tools" },
  metrics: { id: "metrics", name: "Metrics & KPIs", kind: "method", cluster: "analytics" },
  research: { id: "research", name: "User research", kind: "method", cluster: "discovery" },
  launch: { id: "launch", name: "Product launches", kind: "method", cluster: "craft" },
  pricing: { id: "pricing", name: "Pricing", kind: "method", cluster: "gtm" },
  comms: { id: "comms", name: "Written & verbal communication", kind: "behaviour", cluster: "leadership" },
  stake: { id: "stake", name: "Stakeholder management", kind: "practice", cluster: "leadership" },
  mba: { id: "mba", name: "MBA", kind: "credential", cluster: "credentials" },
  fintech: { id: "fintech", name: "Fintech", kind: "knowledge", cluster: "domain" },
};
const row = (id, status, w, extra = {}) => ({ id, slot: id, name: byId[id] ? byId[id].name : id, slotName: byId[id] ? byId[id].name : id, status, w, tier: w >= 0.5 ? "core" : "common", ...extra });
const ROWS = [
  row("roadmap", "evidenced", 0.73), row("prd", "evidenced", 0.46), row("strategy", "evidenced", 0.62), row("sql", "evidenced", 0.3),
  row("metrics", "evidenced", 0.55), row("research", "evidenced", 0.28), row("launch", "evidenced", 0.35),   // seven shown: five kept
  row("comms", "through", 0.75, { throughName: "Roadmapping", lines: [{ text: "Led the roadmap review with four teams", strength: 2 }] }),
  row("stake", "gap", 0.69),   // generic to the role set below: not craft
  row("pricing", "gap", 0.4), row("pricing", "gap", 0.4),   // one row per skill
  row("fintech", "evidenced", 0.31, { slot: "__domain" }),   // the industry slot: never in a list
  row("research", "gap", 0.2, { tier: "diff", id: "x_diff", slot: "x_diff" }),   // a differentiator: never in a list
  row("__ai", "gap", 0.56, { name: "AI literacy", slotName: "AI literacy", slot: "__ai" }),
];
const GENERIC = new Set(["stake"]);

test("lists: craft skills only, by share, five at most each; behaviours, generic skills and the overflow go to `more`", () => {
  const L = Explore.lists(ROWS, { skillById: byId, generic: GENERIC });
  assert.deepEqual(L.show.map(x => x.id), ["roadmap", "strategy", "metrics", "prd", "launch"], "the five shown with the highest share, by share");
  for (const k of Explore.KINDS) { assert.ok(L[k].length <= 5, k); assert.ok(L[k].every(x => x.craft && x.kind === k)); }
  assert.deepEqual(L.build.map(x => x.id), ["__ai", "pricing"], "AI literacy (the matcher's slot) is craft; one row per skill");
  assert.deepEqual(L.close.map(x => x.id), [], "a behaviour shown through a carrier is not in the lists");
  const more = L.more.map(x => x.id).sort();
  assert.deepEqual(more, ["comms", "research", "sql", "stake"].sort(), "the sixth and seventh shown, the behaviour and the generic skill wait in `more`");
  assert.ok(!more.includes("fintech") && !more.includes("x_diff"), "the industry slot and the differentiators are out");
  assert.equal(Explore.lists(ROWS, { skillById: byId, generic: GENERIC, cap: 2 }).show.length, 2);
});

test("lists: the matcher's statuses fall into the three lists by one table", () => {
  assert.deepEqual(Explore.STATE_OF, { evidenced: "show", transferable: "close", through: "close", inferred: "close", thin: "close", presumed: "close", gap: "build" });
  const L = Explore.lists([row("roadmap", "transferable", 0.5), row("prd", "inferred", 0.4), row("strategy", "thin", 0.3), row("launch", "presumed", 0.2)], { skillById: byId });
  assert.deepEqual(L.close.map(x => x.id), ["roadmap", "prd", "strategy", "launch"]);
});

test("craft follows network.js's rule for its questions (Network.askable): no behaviour, no credential, nothing generic", () => {
  for (const id of Object.keys(byId)) assert.equal(Explore.isCraft(byId, id, GENERIC), Network.askable({ skillById: byId }, id, GENERIC), id);
  assert.equal(Explore.isCraft(byId, "comms"), false);
  assert.equal(Explore.isCraft(byId, "mba"), false);
  assert.equal(Explore.isCraft(byId, "stake", GENERIC), false);
  assert.equal(Explore.isCraft(byId, "stake", new Set()), true);
});

// a real résumé on a real role, through the matcher as the page calls it (computeFit's call: the role's postings)
const atlas = atlasFactory({ load: url => JSON.parse(fs.readFileSync(path.join(web, url), "utf8")), Matcher, config: () => ({ TECH_ENABLED: true }) });
const resume = f => fs.readFileSync(path.join(root, "evals", "resumes", f), "utf8");
async function fitOn(id, file) {
  const R = await atlas.role(id), { M, bands, group } = await atlas.matcher(R);
  const r = M.match(resume(file), { jobs: R.jobs, familyJobs: R.jobs, label: R.role.label }, { ladder: R.role.ladder });
  return { R, r, band: Matcher.bandOf(r.overall, bands, group), bandNext: Matcher.bandOf(r.whatIf, bands, group), core: r.rows.filter(x => x.tier === "core"), coreHave: r.rows.filter(x => x.tier === "core" && ["evidenced", "transferable", "through", "inferred"].includes(x.status)) };
}

for (const [id, file] of [["product.pm", "grad_student_new.txt"], ["management_consultant", "experienced_with_coursework.txt"], ["tech.software_engineer", "experienced_with_coursework.txt"]]) {
  test(`a real fit (${id}, ${file}): three lists of craft skills, five at most, each a row the matcher gave with that status`, async () => {
    const generic = await atlas.genericSkills();
    const f = await fitOn(id, file);
    const L = Explore.lists(f.r.rows, { skillById: f.R.skillById, generic });
    let n = 0;
    for (const k of Explore.KINDS) for (const x of L[k]) {
      n++;
      assert.ok(L[k].length <= 5);
      assert.ok(Explore.isCraft(f.R.skillById, x.id, generic), `${x.id} is craft`);
      const rows = f.r.rows.filter(y => y.id === x.id);
      assert.ok(rows.some(y => Explore.STATE_OF[y.status] === k && y.tier !== "diff"), `${x.id} sits in ${k} as the matcher says`);
    }
    assert.ok(n > 0, "something to show");
    const st = Explore.standing(f, f.R.role.label);
    assert.ok(!/%|\d+\.\d/.test(st.body), "no percentage, no score");
    if (f.band) assert.ok(st.body.includes(EP.bandWords[f.band]), "the band's words in the sentence");
  });
}

// ---------- words ----------
test("shareWords: a share in tenths, never a percentage", () => {
  assert.equal(Explore.shareWords(0.56), "about 6 in 10");
  assert.equal(Explore.shareWords(0.64), "about 6 in 10");
  assert.equal(Explore.shareWords(0.06), "about 1 in 10");
  assert.equal(Explore.shareWords(0.04), "fewer than 1 in 10");
  assert.equal(Explore.shareWords(0.96), "nearly all");
  assert.equal(Explore.shareWords(1), "nearly all");
  assert.equal(Explore.oftenLine(0.56, "Product Manager", "Entry"), "About 6 in 10 Product Manager postings at the Entry level ask for it.");
  assert.equal(Explore.oftenLine(0.56, "Product Manager", null), "About 6 in 10 Product Manager postings ask for it.");
  for (const v of [0, 0.01, 0.15, 0.5, 0.95, 1]) assert.ok(!/%/.test(Explore.shareWords(v)));
});

test("standing: the band's own words in one sentence, the band a showing would reach, N of M with no band, a line while it reads", () => {
  const fit = { band: "related", bandNext: "in_range", r: { whatIfSkills: ["Prioritization & trade-offs", "AI literacy"] }, core: [1, 2, 3], coreHave: [1] };
  const st = Explore.standing(fit, "Product Manager");
  assert.equal(st.title, "Here is where you stand for Product Manager.");
  assert.equal(st.body, "Your résumé reads as a relevant foundation. If you show prioritization & trade-offs and AI literacy, it reads as qualified for the role.");
  assert.equal(Explore.standing({ ...fit, bandNext: "related" }, "PM").body, "Your résumé reads as a relevant foundation.", "no next band, no second sentence");
  assert.equal(Explore.standing({ ...fit, band: null }, "PM").body, "You show 1 of the 3 skills most PM postings ask for.");
  assert.deepEqual(Explore.standing(null, "PM"), { title: "Here is where you stand for PM.", body: EP.standReading, ready: false });
  for (const k of Object.keys(Copy.common.bands)) assert.ok(EP.bandWords[k], `the sentence has words for ${k}`);
});

test("the no-résumé list: the craft skills the postings ask for most, five at most, by share, no credential or industry", () => {
  const share = { roadmap: 0.7, prd: 0.4, strategy: 0.6, sql: 0.2, metrics: 0.5, research: 0.3, launch: 0.35, comms: 0.9, stake: 0.8, mba: 0.6, fintech: 0.5, pricing: 0 };
  const most = Explore.mostAsked(Object.values(byId), id => share[id], { skillById: byId, generic: GENERIC });
  assert.deepEqual(most.map(x => x.id), ["roadmap", "strategy", "metrics", "prd", "launch"]);
  assert.ok(Explore.mostCard(most).includes(EP.most));
  assert.ok(!/%/.test(Explore.mostCard(most)));
});

test("the tech gate: a tech role's lists wait on ROLE_SKILLS_PANEL_ENABLED, as its field's chart does; product and MBA always", () => {
  assert.equal(Explore.listsShown("tech", { ROLE_SKILLS_PANEL_ENABLED: false }), false);
  assert.equal(Explore.listsShown("tech", {}), false);
  assert.equal(Explore.listsShown("tech", { ROLE_SKILLS_PANEL_ENABLED: true }), true);
  assert.equal(Explore.listsShown("product", {}), true);
  assert.equal(Explore.listsShown("mba", {}), true);
  // the page and the sidebar both ask it: no lists, no sentence, no résumé part for a gated role
  assert.match(app, /const listsOk = Explore\.listsShown\(R\.set, cfg\)/);
  assert.match(app, /if \(!R \|\| !Explore\.listsShown\(R\.set, window\.CONFIG \|\| \{\}\)\) return "";/);
});

// ---------- the sidebar ----------
test("rowFor and resumeLine: what the résumé shows, said for each status; a skill the matcher does not score read from its evidence", () => {
  const r = { rows: ROWS, evidence: { pricing: { strength: 2, lines: [{ text: "Set the price of two plans", strength: 2 }] }, launch: { strength: 1, lines: [] } } };
  assert.equal(Explore.resumeLine(Explore.rowFor(r, "comms")).lead, "Your résumé shows it through roadmapping:");
  assert.equal(Explore.resumeLine(Explore.rowFor(r, "comms")).quote, "Led the roadmap review with four teams");
  assert.deepEqual(Explore.resumeLine(Explore.rowFor(r, "stake")), { lead: ES.status.gap, quote: null });
  const off = { rows: [], evidence: r.evidence };
  assert.equal(Explore.rowFor(off, "pricing").status, "evidenced");
  assert.equal(Explore.resumeLine(Explore.rowFor(off, "pricing")).quote, "Set the price of two plans");
  assert.equal(Explore.rowFor(off, "launch").status, "thin");
  assert.equal(Explore.rowFor(off, "nothing").status, "gap");
  for (const s of Object.keys(Explore.STATE_OF)) assert.ok(ES.status[s], `words for ${s}`);
  assert.ok(Explore.resumeHtml(null, { none: true }).includes(ES.noResume));
});

test("cutQuote: at a whole word, never inside one", () => {
  const t = "Drive impact via ruthless prioritization by clearly defining problems, solution options forward, clarity on both business and technical tradeoffs";
  const c = Explore.cutQuote(t, 60);
  assert.ok(c.endsWith("…"));
  assert.ok(t.startsWith(c.slice(0, -1)), "a head of the line");
  assert.ok(/\s/.test(t[c.length - 1]) || /[,;]/.test(t[c.length - 1]), "the next character is a space: the last word is whole");
  assert.ok(c.length <= 61);
  assert.equal(Explore.cutQuote("short line", 60), "short line");
  assert.equal(Explore.cutQuote("a  line\nwith  spaces", 60), "a line with spaces");
});

test("pickQuote: a line from one of the role's own postings with its employer, the level's group first; none, no line", () => {
  const jobs = [{ url: "https://a.example/1" }, { url: "https://b.example/2" }];
  const ev = { early: [{ text: "Not this role's posting", company: "Elsewhere", url: "https://z.example/9" }, { text: "Own the roadmap for the payments team", company: "Acme", url: "https://a.example/1" }], senior: [{ text: "Set the strategy", company: "Beta", url: "https://b.example/2" }] };
  assert.deepEqual(Explore.pickQuote(ev, jobs, "early"), { text: "Own the roadmap for the payments team", company: "Acme" });
  assert.deepEqual(Explore.pickQuote(ev, jobs, "senior"), { text: "Set the strategy", company: "Beta" });
  assert.equal(Explore.pickQuote({ early: [ev.early[0]] }, jobs, "early"), null, "a posting of another role is never quoted");
  assert.equal(Explore.pickQuote({}, jobs), null);
  assert.equal(Explore.pickQuote(null, jobs), null);
  assert.equal(Explore.quoteHtml(null), "", "no line, no heading");
  assert.ok(Explore.quoteHtml({ text: "Own the roadmap", company: "Acme" }).includes("Acme"));
});

test("a real quote: product.pm's quotes come from its own postings in the graph the browser loads", async () => {
  const R = await atlas.role("product.pm");
  const q = Explore.pickQuote(await R.evidence("roadmap"), R.jobs, "early");
  assert.ok(q && q.company && q.text, "a line");
  const urls = new Set(R.jobs.map(j => j.url)), ev = await R.evidence("roadmap");
  assert.ok(Object.values(ev).flat().some(x => urls.has(x.url) && x.company === q.company && Explore.cutQuote(x.text) === q.text));
});

test("What it means: off, or with no file, or a skill the file lacks, no line and no heading; with the file, its sentence", () => {
  assert.equal(Explore.meaningOn({ EXPLORE_ROLES_ENABLED: true }), false, "SKILL_MEANING_ENABLED off (as shipped): the file is never asked for");
  assert.equal(Explore.meaningOn({ EXPLORE_ROLES_ENABLED: true, SKILL_MEANING_ENABLED: true }), true);
  assert.equal(Explore.meaningOn({ SKILL_MEANING_ENABLED: true }), false, "only with the redesign");
  assert.equal(Explore.meaningOf(null, "roadmap"), null, "no file (the fetch failed)");
  assert.equal(Explore.meaningHtml(Explore.meaningOf(null, "roadmap")), "", "no empty heading");
  // the file's shape on feat/tech-evals-and-credits: { skills: { id: { sentence, sets } } }
  const file = { skills: { roadmap: { sentence: "You plan what a product builds next and in what order.", sets: ["product"] }, blank: { sentence: " " } } };
  assert.equal(Explore.meaningOf(file, "roadmap"), "You plan what a product builds next and in what order.");
  assert.equal(Explore.meaningOf(file, "blank"), null);
  assert.equal(Explore.meaningOf(file, "toString"), null, "an id the file lacks, even an Object key");
  assert.equal(Explore.meaningHtml(Explore.meaningOf(file, "roadmap")), `<h3>${ES.meaning}</h3><p>You plan what a product builds next and in what order.</p>`);
  // the browser asks for the file only with the switch, once, and a missing file is no error of the page's
  assert.match(app, /if \(Explore\.meaningOn\(cfg\)\) \{\n      skillSentencesP \|\|= Atlas\.fetchJson\("data\/skill_sentences\.json"\)\.catch\(\(\) => null\);/);
  assert.equal([...app.matchAll(/skill_sentences\.json/g)].length, 2, "the fetch and its comment, nowhere else");
});

// ---------- the markup ----------
test("each list has its own shape of mark beside its name, hidden from a screen reader; the words carry the state", () => {
  const shapes = Explore.KINDS.map(k => Explore.mark(k));
  assert.equal(new Set(shapes).size, 3, "three shapes");
  for (const [i, k] of Explore.KINDS.entries()) {
    assert.match(shapes[i], /aria-hidden="true"/);
    const card = Explore.listCard(k, [{ id: "roadmap", name: "Roadmapping" }]);
    assert.ok(card.includes(EP.lists[k]), "the list's name in words");
    assert.ok(card.includes(shapes[i]));
    assert.match(card, /data-er-skill="roadmap" aria-controls="er-skill" aria-expanded="false"/);
    assert.ok(Explore.listCard(k, []).includes(EP.empty[k]));
  }
});

test("everything the postings ask for, folded: every group, every skill, every share in words", () => {
  const html = Explore.everything([{ label: "Product craft", skills: [{ id: "roadmap", name: "Roadmapping", share: 0.73 }, { id: "prd", name: "PRDs", share: 0.46 }] }, { label: "Credentials", skills: [] }, { label: "Tools", skills: [{ id: "sql", name: "SQL", share: 0.04 }] }]);
  assert.match(html, /^<details class="er-all" id="er-all">/);
  assert.ok(html.includes("Everything the postings ask for · 3 skills in 2 groups"));
  for (const s of ["Product craft", "Tools", "Roadmapping", "PRDs", "SQL", "About 7 in 10", "About 5 in 10", "Fewer than 1 in 10"]) assert.ok(html.includes(s), s);
  assert.ok(!html.includes("Credentials"), "an empty group is left out");
  assert.ok(!/%/.test(html));
  assert.match(Explore.everything([], { open: true }), /<details class="er-all" id="er-all" open>/);
});

test("closestLine: up to two craft skills a close role asks for that the rough read shows", () => {
  const role = { definingList: [{ id: "roadmap", share: 0.8 }], asks: [{ id: "comms", share: 0.9 }, { id: "sql", share: 0.3 }, { id: "metrics", share: 0.5 }] };
  assert.equal(Explore.closestLine(role, new Set(["roadmap", "comms", "metrics", "sql"]), byId, GENERIC), "You already show roadmapping and metrics & KPIs.");
  assert.equal(Explore.closestLine(role, new Set(["comms"]), byId, GENERIC), "", "a behaviour alone says nothing");
});

test("the copy: no percentage and no duration in the new screens' words", () => {
  const all = JSON.stringify([Copy.explore.start, Copy.explore.page, Copy.explore.skill]);
  assert.ok(!/%/.test(all));
  assert.ok(!/\b(minutes?|hours?|days?|weeks?|months?)\b/i.test(all));
});
