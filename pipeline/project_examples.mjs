// The example shelf of the open flow's first question (web/data/project_examples.json; CONFIG.PROJECT_EXAMPLES_ENABLED).
// Reads the writer eval's saved answers (data/experiments/quests/, written by `node evals/quests.mjs`), validates each
// the way the eval does (web/quests.js validate over the case's own map) and keeps, per field, up to three projects
// that carry every part of 2026-11-29, a different kind of artifact each where the answers allow it. The samples are
// the eval's résumés (evals/resumes/), so no person's material is here; the lines written about the person (the why,
// the quote, the prompt, the post) are left out all the same. No model is called.
//
//   node pipeline/project_examples.mjs            # writes web/data/project_examples.json
//   node pipeline/project_examples.mjs --check    # exits 1 when the file on disk differs
//
// A person has not read these unless `reviewed` in the file says who and when; set it by hand after a read.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { extractText, READABLE } from "../evals/extract.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const require = createRequire(import.meta.url);
const Q = require(path.join(root, "web/quests.js"));
const Apprentice = require(path.join(root, "web/apprentice.js"));
const Matcher = require(path.join(root, "web/match.js"));
const EvidenceText = require(path.join(root, "web/evidence_text.js"));
const atlas = require(path.join(root, "web/atlas.js"))({ load: u => new Promise(r => r(JSON.parse(fs.readFileSync(path.join(root, "web", u), "utf8")))), Matcher, config: () => ({ TECH_ENABLED: true }) });
const KIT = JSON.parse(fs.readFileSync(path.join(root, "web/data/build_kit.json"), "utf8"));
const CACHE = path.join(root, "data/experiments/quests"), OUT = path.join(root, "web/data/project_examples.json");
const PER_FIELD = 3;

const texts = {};
for (const f of fs.readdirSync(path.join(root, "evals/resumes")).filter(f => READABLE.test(f))) texts[f.replace(READABLE, "")] = (await extractText(path.join(root, "evals/resumes", f))).trim();
const recs = fs.readdirSync(CACHE).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(CACHE, f), "utf8")))
  .filter(r => r.via === "direct" && typeof r.case === "string" && Array.isArray(r.calls)).sort((a, b) => a.case.localeCompare(b.case) || String(a.at).localeCompare(String(b.at)));
const whole = p => p.artifact && p.brief && p.done_when && p.checks && p.own_step !== null && p.reflect;
const byField = {};
const seenCase = new Set();
for (const r of recs.reverse()) {   // the newest answer of a case
  if (seenCase.has(r.case)) continue; seenCase.add(r.case);
  const [name, role, profile] = r.case.split(" · ");
  if (!texts[name] || profile === "rewrite") continue;
  const g = await Apprentice.ground({ A: atlas, Matcher, EvidenceText }, { profile: texts[name], roles: [role], posting: "", today: "2026-11-11" });
  const map = Apprentice.selfServeMap(g, { date: "2026-11-11" }).map, T = Q.treeOf(map);
  const answers = { own_tools: { tech: "no_code", tools: { research: "use" }, own_tools: "PowerPoint, Google Sheets with Gemini, ChatGPT", try_new: false, places: ["linkedin"] }, builder: { tech: "write_code", tools: { coding_agents: "use", app_builders: "use" }, try_new: true, places: ["linkedin", "github_pages"], portfolio: { host: "github_pages", note: "" } } }[profile];
  if (!answers || !T.field) continue;
  for (const c of r.calls) {
    const v = Q.validate(c.answer, { kit: KIT, answers, map, tree: T, resume: texts[name], posting: null, avoid: [] });
    for (const p of v.projects.filter(whole)) (byField[T.field] ||= []).push({ case: r.case, p });
    if (v.projects.length) break;
  }
}
const fields = {};
for (const f of Object.keys(byField).sort()) {
  const pool = byField[f].sort((a, b) => a.case.localeCompare(b.case) || a.p.title.localeCompare(b.p.title)), pick = [], kinds = new Set(), titles = new Set(), heads = new Set();
  const head = t => t.toLowerCase().split(/\s+/).slice(0, 2).join(" ");   // two projects opening on the same two words are one idea twice
  // a beginner project first, then a different kind of artifact each, then whatever is left
  for (const want of [x => x.p.level === "beginner" && !kinds.has(x.p.artifact), x => !kinds.has(x.p.artifact), () => true]) for (const x of pool) {
    if (pick.length >= PER_FIELD || titles.has(x.p.title) || heads.has(head(x.p.title))) continue;
    if (!want(x)) continue;
    pick.push(x.p); kinds.add(x.p.artifact); titles.add(x.p.title); heads.add(head(x.p.title));
  }
  fields[f] = pick.map(p => ({ title: p.title, ship: p.ship, level: p.level, artifact: p.artifact, brief: p.brief, done_when: p.done_when, steps: p.steps, checks: p.checks, own_step: p.own_step }));
}
const before = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : null;
const file = {
  _note: "Written by pipeline/project_examples.mjs from the writer eval's saved answers for the sample résumés of evals/resumes/. Model-written; `reviewed` names the person who read them and when, or null.",
  model: Q.MODEL, reviewed: (before && before.reviewed) || null, fields,
};
const text = JSON.stringify(file, null, 1) + "\n";
if (process.argv.includes("--check")) { if (!before || JSON.stringify(before) !== JSON.stringify(file)) { console.error("web/data/project_examples.json differs from the saved answers"); process.exit(1); } console.log("project_examples.json is current"); }
else { fs.writeFileSync(OUT, text); console.log(Object.entries(fields).map(([f, xs]) => `${f}: ${xs.length} (${xs.map(x => x.artifact).join(", ")})`).join("\n")); }
