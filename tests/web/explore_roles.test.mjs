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
test("EXPLORE_ROLES_ENABLED ships off (the flip is its own PR); SKILL_MEANING_ENABLED off (its file is not on main); ROLE_SKILLS_PANEL_ENABLED off", () => {
  assert.match(cfg, /\n  EXPLORE_ROLES_ENABLED: false,/);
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

test("lists: craft first, by share, five at most each; the overflow goes to `more`", () => {
  const L = Explore.lists(ROWS, { skillById: byId, generic: GENERIC });
  assert.deepEqual(L.show.map(x => x.id), ["roadmap", "strategy", "metrics", "prd", "launch"], "the five craft skills with the highest share, by share");
  for (const k of Explore.KINDS) { assert.ok(L[k].length <= 5, k); assert.ok(L[k].every(x => x.kind === k)); }
  const more = L.more.map(x => x.id).sort();
  assert.deepEqual(more, ["research", "sql"], "the sixth and seventh shown wait in `more`");
  assert.ok(!more.includes("fintech") && !more.includes("x_diff"), "the industry slot and the differentiators are out");
  assert.equal(Explore.lists(ROWS, { skillById: byId, generic: GENERIC, cap: 2 }).show.length, 2);
});

test("lists: the matcher's statuses fall into the three lists by one table; thin and presumed are To build (the review of 2026-12-08)", () => {
  assert.deepEqual(Explore.STATE_OF, { evidenced: "show", transferable: "close", through: "close", inferred: "close", thin: "build", presumed: "build", gap: "build" });
  const L = Explore.lists([row("roadmap", "transferable", 0.5), row("prd", "inferred", 0.4), row("strategy", "thin", 0.3), row("launch", "presumed", 0.2)], { skillById: byId });
  assert.deepEqual(L.close.map(x => x.id), ["roadmap", "prd"]);
  assert.deepEqual(L.build.map(x => x.id), ["strategy", "launch"]);
});

// what the sidebar says of a skill, by list: You already show says it shows it; You are close, another way; To build, not
// (the sentence "Your résumé shows the work, not the words" sits only over skills the résumé shows)
const LEADS = { show: ["evidenced"], close: ["transferable", "through", "inferred"], build: ["gap", "thin", "presumed"] };
const SHOWN = new Set(["evidenced", "transferable", "through", "inferred"]);   // the fit's own rule (app.js computeFit's matched)
for (const file of ["experienced_with_coursework.txt", "senior_pm_pdf_layout.txt", "grad_student_new.txt"]) {
  test(`every skill's list agrees with its sidebar sentence and with the fit's gap rule (product.pm, ${file})`, async () => {
    const generic = await atlas.genericSkills();
    const f = await fitOn("product.pm", file);
    const L = Explore.lists(f.r.rows, { skillById: f.R.skillById, generic });
    for (const k of Explore.KINDS) for (const x of L[k]) {
      const r = Explore.rowFor(f.r, x.id, f.R.skillById[x.id]), said = Explore.resumeLine(r).lead;
      assert.ok(LEADS[k].some(st => said === (st === "through" ? said : ES.status[st])) && LEADS[k].includes(r.status), `${x.id} in ${k}: "${said}"`);
      assert.equal(SHOWN.has(r.status), k !== "build", `${x.id}: To build exactly when the fit counts it a gap`);
    }
  });
}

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
  test(`a real fit (${id}, ${file}): three lists, craft first, five at most, each a row the matcher gave with that status`, async () => {
    const generic = await atlas.genericSkills();
    const f = await fitOn(id, file);
    const L = Explore.lists(f.r.rows, { skillById: f.R.skillById, generic });
    let n = 0;
    for (const k of Explore.KINDS) {
      const c = L[k].map(x => Explore.isCraft(f.R.skillById, x.id, generic));
      assert.ok(c.every((v, i) => i === 0 || v <= c[i - 1]), `${k}: craft skills before the others`);
    }
    for (const k of Explore.KINDS) for (const x of L[k]) {
      n++;
      assert.ok(L[k].length <= 5);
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
  assert.equal(Explore.shareWords(1), "all", "every posting: all");
  assert.equal(Explore.oftenLine({ share: 0.56, n: 120, k: 67, role: "Product Manager", level: "Entry" }), "About 6 in 10 Product Manager postings at the Entry level ask for it.");
  assert.equal(Explore.oftenLine({ share: 0.56, n: 120, k: 67, role: "Product Manager" }), "About 6 in 10 Product Manager postings ask for it.");
  for (const v of [0, 0.01, 0.15, 0.5, 0.95, 1]) assert.ok(!/%/.test(Explore.shareWords(v)));
});

test("small views: under ten postings the count, not a share in words; one posting reads as one", () => {
  assert.equal(Explore.shareText(0.75, 4, 3), "3 of 4");
  assert.equal(Explore.shareText(0.75, 40, 30), "about 8 in 10");
  assert.equal(Explore.oftenLine({ share: 0.75, n: 4, k: 3, role: "Product Manager", level: "Senior" }), "3 of the 4 Product Manager postings at the Senior level ask for it.");
  assert.equal(Explore.oftenLine({ share: 1, n: 1, k: 1, role: "Chief of Staff" }), "1 of the 1 Chief of Staff posting asks for it.");
  const html = Explore.everything([{ label: "Craft", skills: [{ id: "roadmap", name: "Roadmapping", share: 0.75, count: 3 }] }], { n: 4 });
  assert.ok(html.includes("3 of 4") && !html.includes("in 10"));
  assert.ok(Explore.mostCard([{ id: "roadmap", name: "Roadmapping", share: 0.5, count: 2 }], 4).includes("2 of 4"));
});

// the matcher's what-if three: [gap rows by weight]; the drawn To build list holds the same three, or not
const wf = (id, w, weight, extra = {}) => ({ id, slot: id, name: byId[id] ? byId[id].name : id, status: "gap", tier: "core", w, weight, ...extra });
test("standing: the band's words; a next band only for the three drawn under To build when they are the matcher's what-if, from ten postings or more", () => {
  const rows = [wf("pricing", 0.6, 0.9), wf("launch", 0.5, 0.8), wf("research", 0.4, 0.7)];
  const build = [{ id: "pricing", slot: "pricing", name: "Pricing" }, { id: "launch", slot: "launch", name: "Product launches" }, { id: "research", slot: "research", name: "User research" }];
  const fit = { band: "related", bandNext: "in_range", r: { rows }, core: [1, 2, 3], coreHave: [1] };
  const st = Explore.standing(fit, "Product Manager", { build, n: 200 });
  assert.equal(st.title, "Here is where you stand for Product Manager.");
  assert.equal(st.body, "Your résumé reads as a relevant foundation. If you show pricing, product launches and user research, it reads as qualified for the role.");
  assert.deepEqual(st.named.map(x => x.id), ["pricing", "launch", "research"]);
  // the what-if credits a skill the page does not draw (industry fit, a behaviour, a generic skill): no promise, no name
  const odd = Explore.standing({ ...fit, r: { rows: [wf("__domain", 0.6, 0.95, { slot: "__domain", name: "Industry fit" }), ...rows.slice(0, 2)] } }, "PM", { build, n: 200 });
  assert.equal(odd.body, `Your résumé reads as a relevant foundation. ${EP.standBuild}`);
  assert.deepEqual(odd.named, []);
  assert.ok(!/industry fit/i.test(odd.body));
  assert.equal(Explore.standing(fit, "PM", { build, n: 6 }).body, `Your résumé reads as a relevant foundation. ${EP.standBuild}`, "a view of six postings promises no band");
  assert.equal(Explore.standing({ ...fit, bandNext: "related" }, "PM", { build, n: 200 }).body, `Your résumé reads as a relevant foundation. ${EP.standBuild}`);
  assert.equal(Explore.standing({ ...fit, bandNext: "related" }, "PM", { build: [], n: 200 }).body, "Your résumé reads as a relevant foundation.");
  assert.equal(Explore.standing({ ...fit, band: null }, "PM", { build: [], n: 200 }).body, "You show 1 of the 3 skills most PM postings ask for.");
  assert.deepEqual(Explore.standing(null, "PM"), { title: "Here is where you stand for PM.", body: EP.standReading, ready: false, named: [] });
  for (const k of Object.keys(Copy.common.bands)) assert.ok(EP.bandWords[k], `the sentence has words for ${k}`);
});

// every fit of three roles (product, MBA, tech) and the eight résumés at every level with postings: the sentence names
// only skills drawn under To build, and promises a band only for the matcher's own three
test("the sentence over every fit of three roles, eight résumés and five views: what it names is drawn under To build", async () => {
  const generic = await atlas.genericSkills(), files = fs.readdirSync(path.join(root, "evals", "resumes")).filter(f => f.endsWith(".txt"));
  let fits = 0, promised = 0;
  for (const id of ["product.pm", "management_consultant", "tech.software_engineer"]) {
    const R = await atlas.role(id), { M, bands, group } = await atlas.matcher(R);
    for (const file of files) for (const lvl of ["all", ...atlas.STEPS]) {
      const slice = lvl === "all" ? R.jobs : R.jobs.filter(j => atlas.stepOf(j) === lvl); if (!slice.length) continue;
      const r = M.match(resume(file), { jobs: slice, familyJobs: R.jobs, label: R.role.label }, { ladder: R.role.ladder });
      const fit = { r, band: Matcher.bandOf(r.overall, bands, group), bandNext: Matcher.bandOf(r.whatIf, bands, group), core: r.rows.filter(x => x.tier === "core"), coreHave: [] };
      const L = Explore.lists(r.rows, { skillById: R.skillById, generic }), st = Explore.standing(fit, R.role.label, { build: L.build, n: slice.length });
      fits++;
      assert.ok(!/industry fit/i.test(st.body), `${id} ${file} ${lvl}: ${st.body}`);
      for (const x of st.named) assert.ok(L.build.slice(0, 3).some(b => b.id === x.id), `${id} ${file} ${lvl}: ${x.name} is drawn under To build`);
      if (st.named.length) {
        promised++;
        assert.ok(slice.length >= Explore.SMALL);
        assert.deepEqual(new Set(st.named.map(x => x.id)), new Set(Explore.whatIfRows(r.rows).map(x => x.id)), "the matcher's own three");
      } else assert.ok(!/If you show/.test(st.body));
    }
  }
  assert.ok(fits >= 100, `${fits} fits`);
}, { timeout: 240_000 });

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
  // the fallback for a skill the matcher does not score keeps its rules: an inferred one is inferred, a behaviour named
  // and shown through no carrier is thin, never evidenced
  const inf = { rows: [], evidence: { research: { strength: 0, inferred: 0.75, lines: [{ text: "Ran ten customer calls", kind: "inferred", strength: 0 }] }, comms: { strength: 2, lines: [{ text: "Strong communicator", strength: 2 }] } } };
  assert.equal(Explore.rowFor(inf, "research", byId.research).status, "inferred");
  assert.equal(Explore.resumeLine(Explore.rowFor(inf, "research", byId.research)).quote, "Ran ten customer calls");
  assert.equal(Explore.rowFor(inf, "comms", byId.comms).status, "thin");
  assert.equal(Explore.rowFor({ rows: [], evidence: {} }, "comms", byId.comms).status, "gap");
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
  const ev = { early: [{ text: "Not this role's roadmap posting", company: "Elsewhere", url: "https://z.example/9" }, { text: "Own the roadmap for the payments team", company: "Acme", url: "https://a.example/1" }], senior: [{ text: "Set the roadmap and the strategy", company: "Beta", url: "https://b.example/2" }] };
  const T = Explore.quoteTerms(byId.roadmap);
  assert.deepEqual(Explore.pickQuote(ev, jobs, "early", T), { text: "Own the roadmap for the payments team", company: "Acme" });
  assert.deepEqual(Explore.pickQuote(ev, jobs, "senior", T), { text: "Set the roadmap and the strategy", company: "Beta" });
  assert.equal(Explore.pickQuote({ early: [ev.early[0]] }, jobs, "early", T), null, "a posting of another role is never quoted");
  // a line must name the skill, and never carry an address, an email or a money figure
  const one = text => Explore.pickQuote({ early: [{ text, company: "Acme", url: "https://a.example/1" }] }, jobs, "early", T);
  assert.equal(one("Join a team that values ownership"), null, "it does not name the skill");
  assert.equal(one("Own the roadmap; apply at https://acme.example/jobs"), null);
  assert.equal(one("Own the roadmap; questions to jobs@acme.example"), null);
  assert.equal(one("Own the roadmap. Pay range $140,000 to $180,000"), null);
  assert.equal(one("Own the roadmap. Salary up to 150k"), null);
  assert.deepEqual(Explore.quoteTerms({ name: "SQL", how_shown: {} }), ["sql"]);
  assert.ok(Explore.quoteOk("Write SQL queries daily", ["sql"]) && !Explore.quoteOk("Write sqlite tools", ["sql"]), "a short name whole");
  assert.equal(Explore.pickQuote({}, jobs), null);
  assert.equal(Explore.pickQuote(null, jobs), null);
  assert.equal(Explore.quoteHtml(null), "", "no line, no heading");
  assert.ok(Explore.quoteHtml({ text: "Own the roadmap", company: "Acme" }).includes("Acme"));
});

test("a real quote: product.pm's quotes come from its own postings in the graph the browser loads", async () => {
  const R = await atlas.role("product.pm");
  const q = Explore.pickQuote(await R.evidence("roadmap"), R.jobs, "early", Explore.quoteTerms(R.skillById.roadmap));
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
  const html = Explore.everything([{ label: "Product craft", skills: [{ id: "roadmap", name: "Roadmapping", share: 0.73, kind: "show" }, { id: "prd", name: "PRDs", share: 0.46, kind: "build" }] }, { label: "Credentials", skills: [] }, { label: "Tools", skills: [{ id: "sql", name: "SQL", share: 0.04 }] }]);
  assert.match(html, /^<details class="er-all" id="er-all">/);
  assert.ok(html.includes("Product craft and Tools, each with how often postings ask for it."), "the summary names the groups");
  assert.ok(html.includes(Explore.mark("show") + `<span>${EP.lists.show}</span>`) && html.includes(Explore.mark("build") + `<span>${EP.lists.build}</span>`), "each skill's mark and word with a résumé");
  const four = Explore.everything(["A", "B", "C", "D", "E"].map(l => ({ label: l, skills: [{ id: l, name: l, share: 0.5 }] })));
  assert.ok(four.includes("A, B, C and 2 more groups"));
  assert.ok(html.includes("Everything the postings ask for · 3 skills in 2 groups"));
  for (const s of ["Product craft", "Tools", "Roadmapping", "PRDs", "SQL", "About 7 in 10", "About 5 in 10", "Fewer than 1 in 10"]) assert.ok(html.includes(s), s);
  assert.ok(!html.includes("Credentials"), "an empty group is left out");
  assert.ok(!/%/.test(html));
  assert.match(Explore.everything([], { open: true }), /<details class="er-all" id="er-all" open>/);
});

test("closestLine: up to two craft skills a close role asks for that the rough read shows with a line of work in its own words", () => {
  const role = { definingList: [{ id: "roadmap", share: 0.8 }], asks: [{ id: "comms", share: 0.9 }, { id: "sql", share: 0.3 }, { id: "metrics", share: 0.5 }] };
  const ev = ids => Object.fromEntries(ids.map(id => [id, { strength: 2 }]));
  assert.equal(Explore.closestLine(role, ev(["roadmap", "comms", "metrics", "sql"]), byId, GENERIC), "You already show roadmapping and metrics & KPIs.");
  assert.equal(Explore.closestLine(role, ev(["comms"]), byId, GENERIC), "", "a behaviour alone says nothing");
  assert.equal(Explore.closestLine(role, { roadmap: { strength: 2, transfer: true }, metrics: { strength: 1 }, sql: { strength: 0, inferred: 0.75 } }, byId, GENERIC), "", "in other words, a mention, an inference: not \"already show\"");
});

test("the review of 2026-12-08 in app.js: no fit for a gated tech role, the filters of the old page reset, the ways onward, the twin, the focus", () => {
  assert.match(app, /const fit = listsOk && state\.resume \? fitFor\(\) : null, slice = sliceOf\(\)/);
  assert.match(app, /if \(listsOk && state\.resume && !fit\) ensureFit\(\);/);
  assert.match(app, /const fit = listsOk && state\.resume \? fitFor\(\) : null, row = fit \? Explore\.rowFor\(fit\.r, id, s\) : null;/);
  assert.match(app, /if \(RoleFilters\.active\(state\)\) \{ const l = state\.level; RoleFilters\.reset\(state, l\); state\.fit = null; \}/);
  for (const re of [/heartHtml\(role\.id, \{ label: role\.label, save: true \}\)/, /`#\/play\/\$\{PRACTISE\}\?role=/, /\/course`, M\.course/, /\/fit`, M\.fit/]) assert.match(app, re);
  assert.match(app, /String\(\(ix\.roles\[id\] \|\| \{\}\)\.label\)\.toLowerCase\(\) === String\(goal\.label\)\.toLowerCase\(\)/, "the goal's twin left out");
  assert.match(app, /: !state\.resume && !roughFailed \?/, "a failed read says nothing false");
  assert.match(app, /exploreGenericP = null; return null;/, "a failed read of the generic skills is asked again");
  assert.match(app, /state\.erAllOpen = fold\.open/);
  assert.match(app, /const keep = exploreFocusKey\(\);/);
  assert.match(app, /\|\| \$\("#er-h1"\)/);
  assert.match(app, /<h1 class="msg-title er-ask-h">/, "the question is the page's h1");
  assert.match(app, /const notBuilt = /);
  assert.match(fs.readFileSync(path.join(web, "style.css"), "utf8"), /\.er-skill \{ min-height: 44px;/);
});

test("the copy: no percentage and no duration in the new screens' words", () => {
  const all = JSON.stringify([Copy.explore.start, Copy.explore.page, Copy.explore.skill]);
  assert.ok(!/%/.test(all));
  assert.ok(!/\b(minutes?|hours?|days?|weeks?|months?)\b/i.test(all));
});

// ---------- the preview walk of 2026-12-08 ----------
test("lists: craft first, then the other skills of that status; the AI slot with no skill of its own is not drawn", () => {
  const L = Explore.lists(ROWS, { skillById: byId, generic: GENERIC });
  assert.deepEqual(L.close.map(x => x.id), ["comms"], "a way of working shown through a skill fills an empty list");
  assert.deepEqual(L.build.map(x => x.id), ["pricing", "stake"], "craft first, then the generic skill");
  assert.ok(!L.build.some(x => x.id === "__ai"), "no AI literacy row: the fold has no such skill");
  assert.deepEqual(L.show.map(x => x.id), ["roadmap", "strategy", "metrics", "prd", "launch"], "five craft fill the list; the rest wait");
});

test("over every fit of three roles, eight résumés and five views: a list is empty only when no skill has its status, and every listed skill is in the fold under its name and status", async () => {
  const generic = await atlas.genericSkills(), files = fs.readdirSync(path.join(root, "evals", "resumes")).filter(f => f.endsWith(".txt"));
  let fits = 0;
  for (const id of ["product.pm", "management_consultant", "tech.software_engineer"]) {
    const R = await atlas.role(id), { M } = await atlas.matcher(R);
    for (const file of files) for (const lvl of ["all", ...atlas.STEPS]) {
      const slice = lvl === "all" ? R.jobs : R.jobs.filter(j => atlas.stepOf(j) === lvl); if (!slice.length) continue;
      const r = M.match(resume(file), { jobs: slice, familyJobs: R.jobs, label: R.role.label }, { ladder: R.role.ladder });
      const L = Explore.lists(r.rows, { skillById: R.skillById, generic }); fits++;
      const fold = new Map(atlas.areas(R, slice).areas.flatMap(a => a.skills).map(s => [s.id, s.name]));
      for (const k of Explore.KINDS) {
        const any = r.rows.some(x => x.tier !== "diff" && x.slot !== "__domain" && R.skillById[x.id] && Explore.STATE_OF[x.status] === k);
        if (!L[k].length) assert.ok(!any, `${id} ${file} ${lvl}: ${k} empty while a skill has that status`);
        for (const x of L[k]) {
          assert.equal(fold.get(x.id), x.name, `${id} ${file} ${lvl}: ${x.name} is in the fold under that name`);
          assert.equal(Explore.stateOf(Explore.rowFor(r, x.id, R.skillById[x.id]).status), k, `${x.name}: the fold marks it ${k}`);
        }
      }
    }
  }
  assert.ok(fits >= 100);
}, { timeout: 240_000 });

test("the fit screen's link shows only where the front door's gate opens it, and never on a tech role whose lists wait", () => {
  assert.match(app, /\.\.\.\(listsOk && !\(frontDoorOn\(\) && Routes\.FrontGate\.shut\(`#\/role\/\$\{encodeURIComponent\(role\.id\)\}\/fit`, frontDone\(\)\)\) \? \[\[`#\/role\/\$\{encodeURIComponent\(role\.id\)\}\/fit`, M\.fit\]\] : \[\]\)/);
});
