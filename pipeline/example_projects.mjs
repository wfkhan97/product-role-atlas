// One example project per role, with an outline of the finished thing (2026-12-08). A library, not wired into the
// site: nothing reads web/data/example_projects.json yet.
//
// For every role of the three sets (the MBA roles, product.<id>, tech.<id>: web/atlas.js with the tech set on, as
// evals/quests.mjs reads it), the project writer's own request is sent for a typical résumé of the role, exactly as the
// writer eval sends it: the map from Apprentice.ground + selfServeMap, the body of web/api/quests.js (API.write, Claude
// Opus 5.5, one retry when nothing passes), every project checked by web/quests.js validate. One answer profile for
// every role: the eval's "builder" (writes code, coding agents and app builders tapped, open to new tools, LinkedIn and
// GitHub Pages). The kept project: the first validated beginner project in the writer's order, else the first validated
// project; the others stay in the cache. Then one claude-sonnet-5-5 call names three to six sections of the finished
// thing (2 to 5 words each), checked in code, one retry.
//
// The typical résumé (RESUME RULE): a sample whose field is the role's, never copied into the published file:
//   1. a repository sample whose first target family is the role's (evals/resumes/ for the product set,
//      evals/resumes_tech/ for the tech set), at least 600 characters, first by file name;
//   2. else an external résumé of evals/external_sources.json with that role (a product.<f> or tech.<f> role takes the
//      external role <f>), labelled fictional "yes", text readable and at least 600 characters, seniority early, then
//      mid, then the rest, first by id;
//   3. else a short résumé synthesized for the role from its atlas data (label, top skills, entry level) by
//      claude-sonnet-5-5, saved under data/experiments/example_projects/resumes/.
// evals/resumes/private/ is never read.
//
//   node pipeline/example_projects.mjs --roles pmm,product.pm,tech.counsel   # these roles (a pilot)
//   node pipeline/example_projects.mjs --all                                 # every role
//   node pipeline/example_projects.mjs --publish                             # web/data/example_projects.json, saved answers only
//   node pipeline/example_projects.mjs --spent                               # what the saved answers cost; no call
//
// Needs ANTHROPIC_API_KEY in the environment. Every answer is saved under data/experiments/example_projects/ (a pipeline
// cache: writes/, outlines/, resumes/), keyed by the request, so a rerun sends only new requests. Calls stop at the
// budget (BUDGET, over every saved answer of this job) and after 2026-12-09 18:00 New York.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { extractText } from "../evals/extract.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const require = createRequire(import.meta.url);
const Q = require(path.join(root, "web/quests.js"));
const API = require(path.join(root, "web/api/quests.js"));
const Apprentice = require(path.join(root, "web/apprentice.js"));
const Matcher = require(path.join(root, "web/match.js"));
const EvidenceText = require(path.join(root, "web/evidence_text.js"));
const atlas = require(path.join(root, "web/atlas.js"))({ load: u => new Promise(r => r(JSON.parse(fs.readFileSync(path.join(root, "web", u), "utf8")))), Matcher, config: () => ({ TECH_ENABLED: true }) });
const KIT = JSON.parse(fs.readFileSync(path.join(root, "web/data/build_kit.json"), "utf8"));
const STANDARDS = API.standards();

export const CACHE = path.join(root, "data/experiments/example_projects");
export const OUT = path.join(root, "web/data/example_projects.json");
const DATE = "2026-12-08";   // the map's date: fixed, so a rerun sends the same bytes
export const SMALL = "claude-sonnet-5-5";
// $14 for the job; --budget lowers it (2026-12-08: by what network failures may have billed without a saved answer)
const BUDGET = process.argv.includes("--budget") ? Math.min(14, +process.argv[process.argv.indexOf("--budget") + 1]) : 14;
// one retry after a network failure (no HTTP status): run 1 lost nine roles to "fetch failed"
async function retryNet(fn) { try { return await fn(); } catch (e) { if (e.status) throw e; await new Promise(r => setTimeout(r, 5000)); return fn(); } }
const DEADLINE = Date.parse("2026-12-09T18:00:00-05:00");   // no model call after 18:00 New York (credits end 19:00)
// per million tokens (the claude-api skill's model table, cached 2026-11-03): in, out, cache read, cache write
const RATES = { "claude-opus-5-5": [4, 20, 0.2, 5], "claude-sonnet-5-5": [2, 10, 0.1, 2.5] };
export const cost = (model, u) => { const r = RATES[model] || RATES["claude-opus-5-5"]; u = u || {}; return ((u.input_tokens || 0) * r[0] + (u.output_tokens || 0) * r[1] + (u.cache_read_input_tokens || 0) * r[2] + (u.cache_creation_input_tokens || 0) * r[3]) / 1e6; };
// the answer profile: the writer eval's "builder" (evals/quests.mjs PROFILES.builder)
export const PROFILE = { name: "builder", answers: { tech: "write_code", tools: { coding_agents: "use", app_builders: "use" }, own_tools: "", try_new: true, places: ["linkedin", "github_pages"], own_places: "@me on Bluesky", portfolio: { host: "github_pages", note: "a personal site with three case studies" } } };
export const OUTLINE = { min: 3, max: 6, minWords: 2, maxWords: 5 };

const sha = s => crypto.createHash("sha256").update(s).digest("hex").slice(0, 24);
const readJ = f => JSON.parse(fs.readFileSync(f, "utf8"));
const saveJ = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1)); };

// ---------- money and the clock ----------
export function spent() {
  let total = 0, n = 0;
  for (const sub of ["writes", "outlines", "resumes"]) {
    const d = path.join(CACHE, sub); if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter(f => f.endsWith(".json"))) { const r = readJ(path.join(d, f)); for (const c of r.calls || []) { total += cost(c.model || r.model, c.usage); n++; } }
  }
  return { total, n };
}
let runSpent = 0, offline = false, inflight = 0;
// reserves room for one call (or one write) before it starts; the returned function frees it once the call is over
function guard(reserve) {
  if (offline) throw new Error("offline: no saved answer for this request (run --all first)");
  if (Date.now() >= DEADLINE) throw new Error("refused: no model call after 2026-12-09 18:00 New York");
  const { total } = spent();
  if (total + inflight + reserve > BUDGET) throw new Error(`refused: $${total.toFixed(2)} spent and $${inflight.toFixed(2)} in flight, of the $${BUDGET} budget`);
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("no ANTHROPIC_API_KEY in the environment");
  inflight += reserve;
  let done = false;
  return () => { if (!done) { done = true; inflight -= reserve; } };
}

// one small structured call (claude-sonnet-5-5), raw fetch as web/api/quests.js does
async function small(prompt, schema, maxTokens = 4000) {
  const body = { model: SMALL, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }], output_config: { effort: "medium", format: { type: "json_schema", schema } } };
  const r = await retryNet(() => fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21" }, body: JSON.stringify(body) }));
  if (!r.ok) throw new Error(`anthropic ${r.status}`);
  const m = await r.json(), text = (m.content || []).filter(c => c.type === "text").map(c => c.text).join("");
  let answer = null; if (m.stop_reason !== "refusal" && m.stop_reason !== "max_tokens") try { answer = JSON.parse(text); } catch { answer = null; }
  runSpent += cost(SMALL, m.usage);
  return { model: m.model || SMALL, usage: m.usage || null, stop: m.stop_reason, answer };
}

// ---------- the roles ----------
export async function allRoles() {
  await atlas.index(); await atlas.role("product.pm");
  const ix = await atlas.index();
  return Object.values(ix.roles).map(r => ({ id: r.id, set: r.set, family: r.family, label: r.label })).sort((a, b) => a.set.localeCompare(b.set) || a.id.localeCompare(b.id));
}

// ---------- the typical résumé ----------
const sources = () => readJ(path.join(root, "evals/external_sources.json"));
export const externalIds = () => new Set(sources().map(s => s.id));
const SENIORITY = { early: 0, mid: 1 };
const MIN_TEXT = 600;   // a shorter sample (a course list, a stub) is not a typical résumé
export async function resumeFor(role, plan = false) {
  const fam = role.family;
  const repo = role.set === "product" ? "evals/resumes" : role.set === "tech" ? "evals/resumes_tech" : null;
  if (repo) {
    const dir = path.join(root, repo);
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
      const t = (readJ(path.join(dir, f)).targets || [])[0] || "";
      if (t.split(":")[0] !== fam) continue;
      const txt = path.join(dir, f.replace(/\.json$/, ".txt"));
      const text = fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : "";
      if (text.length >= MIN_TEXT) return { kind: "sample", ref: `${repo}/${path.basename(txt)}`, text };
    }
  }
  const ext = path.join(root, "evals/resumes/external"), files = fs.existsSync(ext) ? fs.readdirSync(ext) : [];
  const cands = sources().filter(s => s.role === fam && s.fictional === "yes").sort((a, b) => (SENIORITY[a.seniority] ?? 2) - (SENIORITY[b.seniority] ?? 2) || a.id.localeCompare(b.id));
  for (const s of cands) {
    const f = files.find(x => x.replace(/\.[a-z]+$/i, "") === s.id); if (!f) continue;
    let text = ""; try { text = (await extractText(path.join(ext, f))).trim(); } catch { text = ""; }
    if (text.length >= MIN_TEXT) return { kind: "sample", ref: `external:${s.id}`, text };
  }
  return plan ? { kind: "synthesized", ref: null, text: "" } : synthesized(role);
}
async function synthesized(role) {
  const R = await atlas.role(role.id), r = R.role, name = id => (R.skillById[id] || {}).name || id;
  const top = [...(r.definingList || []), ...(r.asks || [])].filter(a => (R.skillById[a.id] || {}).kind !== "credential").slice(0, 12).map(a => name(a.id));
  const entry = (R.stepLabels || {}).entry || "Entry";
  const prompt = `Write a short, typical résumé (plain text, 220 to 320 words) of a graduate student who is applying for a first ${entry}-level job as ${r.label0 || r.label}. The person is finishing a master's degree (an MBA, or the master's or law degree this kind of role usually asks for) and has two to four years of work before it in a related job. The résumé shows some, not all, of the skills postings for this role most often ask for: ${top.join(", ")}.
Rules: a fictional person named "Sample Candidate", no contact details, no real employer names (name the kind of employer in general words, in an industry that typically hires for this role; do not default to logistics), no real school names (write "a private university"); sections EDUCATION, EXPERIENCE, PROJECTS, SKILLS; bullet lines that start with a verb and carry a number where a real résumé would. Answer as JSON: {"resume": "<the text>"}.`;
  const file = path.join(CACHE, "resumes", `${role.id}_${sha(prompt)}.json`);
  let rec = fs.existsSync(file) ? readJ(file) : null;
  if (!rec) {
    const free = guard(0.05);
    let c; try { c = await small(prompt, { type: "object", properties: { resume: { type: "string" } }, required: ["resume"], additionalProperties: false }); } finally { free(); }
    rec = { role: role.id, at: new Date().toISOString(), model: c.model, calls: [{ model: c.model, usage: c.usage, stop: c.stop }], resume: (c.answer || {}).resume || "" };
    saveJ(file, rec); fs.writeFileSync(file.replace(/\.json$/, ".txt"), rec.resume + "\n");
  }
  return { kind: "synthesized", ref: path.relative(root, file), text: rec.resume.trim() };
}

// ---------- the write ----------
async function mapFor(text, roleId) {
  const g = await Apprentice.ground({ A: atlas, Matcher, EvidenceText }, { profile: text, roles: [roleId], posting: "", today: DATE });
  return Apprentice.selfServeMap(g, { date: DATE }).map;
}
const ctxOf = (map, text) => ({ kit: KIT, answers: PROFILE.answers, map, tree: Q.treeOf(map), resume: text, posting: null, avoid: [] });
// the kept project: the first validated beginner project in the writer's order, else the first validated project
export const keep = projects => projects.find(p => p.level === "beginner") || projects[0] || null;

// a role's saved writes, newest first
function savedWrites(role) {
  const d = path.join(CACHE, "writes");
  const mine = fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.startsWith(role.id + "_") && f.endsWith(".json")).map(f => path.join(d, f)) : [];
  return mine.map(f => ({ f, r: readJ(f) })).sort((a, b) => String(b.r.at).localeCompare(String(a.r.at)));
}
// The PIN RULE (2026-12-08): the external résumé set was still arriving from the store while the run began, so the
// résumé rule picked differently once it was whole. A role whose newest saved write used a sample résumé keeps that
// sample (the rule as it stood when the role was first written) instead of paying for a second write. A role written
// from a synthesized résumé is not pinned: those were written again after the synthesis prompt changed.
async function pinned(role) {
  const w = savedWrites(role)[0];
  if (!w || w.r.resume_kind !== "sample") return null;
  const ref = w.r.resume_ref;
  let text = "";
  if (ref.startsWith("external:")) {
    const ext = path.join(root, "evals/resumes/external"), f = fs.readdirSync(ext).find(x => x.replace(/\.[a-z]+$/i, "") === ref.slice(9));
    if (f) try { text = (await extractText(path.join(ext, f))).trim(); } catch { text = ""; }
  } else if (fs.existsSync(path.join(root, ref))) text = fs.readFileSync(path.join(root, ref), "utf8").trim();
  return text.length >= MIN_TEXT ? { kind: "sample", ref, text, pinned: true } : null;
}

async function writeFor(role, res) {
  const map = await mapFor(res.text, role.id);
  const input = { map, resume: res.text, extras: "", answers: PROFILE.answers, feedback: "", avoid: [], kit: KIT, standards: STANDARDS };
  const body = API.body(input);
  let file = path.join(CACHE, "writes", `${role.id}_${sha(JSON.stringify(body))}.json`), exact = true;
  let rec = fs.existsSync(file) ? readJ(file) : null;
  // After web/apprentice.js or the atlas changed, the map built now is not the one sent, so its hash names no file.
  // The role's newest saved write for the same résumé is used, validated against the map it was sent with (saved
  // since 2026-12-08 10:40) or, for an older record, against the map built now (`exact` false, reported).
  if (!rec) {
    const newest = savedWrites(role).find(x => x.r.resume_ref === res.ref);
    if (newest) { file = newest.f; rec = newest.r; exact = false; }
  }
  if (!rec) {
    const free = guard(0.35);   // a write is two Opus calls at most; the dearest of 88 saved writes cost $0.17 (2026-12-08)
    const calls = [];
    const call = async (inp, o) => { const r = await retryNet(() => API.callModel(inp, o)); calls.push({ answer: r.answer, stop: r.stop, usage: r.usage, model: r.model }); runSpent += cost(r.model, r.usage); return r; };
    try { await API.write(input, { apiKey: process.env.ANTHROPIC_API_KEY, call }); } finally { free(); }
    rec = { role: role.id, set: role.set, resume_kind: res.kind, resume_ref: res.ref, profile: PROFILE.name, at: new Date().toISOString(), model: Q.MODEL, map, calls };
    saveJ(file, rec);
  }
  // validated again on every run, as the eval does, against the map that was sent
  const sent = rec.map || map;
  if (rec.map) exact = true;
  const ctx = ctxOf(sent, res.text);
  let v = null, last = null;
  for (const c of rec.calls) { v = Q.validate(c.answer, ctx); last = v; if (v.projects.length) break; }
  return { v: v || last, rec, file, exact };
}

// ---------- the outline ----------
export function outlineProblems(xs) {
  if (!Array.isArray(xs)) return ["not a list"];
  const out = [];
  if (xs.length < OUTLINE.min || xs.length > OUTLINE.max) out.push(`${xs.length} names, not ${OUTLINE.min} to ${OUTLINE.max}`);
  for (const x of xs) {
    const w = String(x || "").trim().split(/\s+/).filter(Boolean).length;
    if (typeof x !== "string" || w < OUTLINE.minWords || w > OUTLINE.maxWords) out.push(`"${x}": ${w} words`);
    if (/[.:;!?]$/.test(String(x).trim())) out.push(`"${x}": ends with punctuation`);
  }
  if (new Set(xs.map(x => String(x).toLowerCase().trim())).size !== xs.length) out.push("a name twice");
  if (xs.some(x => Q.DURATION.test(String(x)))) out.push("a time estimate");
  return out;
}
async function outlineFor(role, p) {
  const show = { title: p.title, ship: p.ship, artifact: p.artifact, brief: p.brief, steps: p.steps, done_when: p.done_when };
  const base = `A student will build this portfolio project for a ${role.label} role:\n${JSON.stringify(show, null, 1)}\n\nName the sections of the finished thing it ships (the sections of the deck, the page, the README, the sheet: whatever "ship" names), in the order a reader meets them. Three to six names, each 2 to 5 plain words, no numbering, no punctuation at the end, no time estimates. Answer as JSON: {"sections": ["...", ...]}.`;
  const schema = { type: "object", properties: { sections: { type: "array", items: { type: "string" } } }, required: ["sections"], additionalProperties: false };
  let prompt = base, tries = [];
  for (let i = 0; i < 2; i++) {
    const file = path.join(CACHE, "outlines", `${role.id}_${sha(prompt)}.json`);
    let rec = fs.existsSync(file) ? readJ(file) : null;
    if (!rec) {
      const free = guard(0.05);
      let c; try { c = await small(prompt, schema, 2000); } finally { free(); }
      rec = { role: role.id, at: new Date().toISOString(), model: c.model, calls: [{ model: c.model, usage: c.usage, stop: c.stop }], sections: ((c.answer || {}).sections || []).map(s => String(s).trim()) };
      saveJ(file, rec);
    }
    const probs = outlineProblems(rec.sections);
    tries.push({ sections: rec.sections, problems: probs });
    if (!probs.length) return { outline: rec.sections, tries };
    prompt = `${base}\n\nA first answer was ${JSON.stringify(rec.sections)} and broke these rules: ${probs.join("; ")}. Answer again.`;
  }
  return { outline: null, tries };
}

// ---------- the published project: nothing that names the résumé ----------
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function grams(text, n = 6) { const w = norm(text).split(" "), out = new Set(); for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" ")); return out; }
export function leaks(text, resume, n = 6) { const g = grams(resume, n), w = norm(text).split(" "); for (let i = 0; i + n <= w.length; i++) if (g.has(w.slice(i, i + n).join(" "))) return w.slice(i, i + n).join(" "); return null; }
// why_person speaks of the person's résumé (its text and quote): left out. A field that repeats six words of the
// résumé in a row is left out too (counted in the run's output); the id is the write's, not the library's.
export function publicProject(p, resume) {
  const { id, why_person, ...rest } = p, out = JSON.parse(JSON.stringify(rest)), cut = [];
  if (out.why_role) out.why_role = { text: out.why_role.text };
  const check = (k, get, clear) => { const t = get(); if (t && leaks(t, resume)) { clear(); cut.push(k); } };
  check("prompt", () => out.prompt, () => { out.prompt = null; });
  check("share", () => out.share && `${out.share.how}\n${out.share.post}`, () => { out.share = null; });
  check("why_role", () => out.why_role && out.why_role.text, () => { out.why_role = null; });
  check("brief", () => out.brief && `${out.brief.scenario}\n${out.brief.reader}`, () => { out.brief = null; });
  check("steps", () => (out.steps || []).join("\n"), () => { out.steps = out.steps.map(() => ""); });
  return { project: out, cut };
}

// ---------- one role ----------
async function one(role) {
  const res = (await pinned(role)) || await resumeFor(role);
  const { v, rec, exact } = await writeFor(role, res);
  const p = keep(v.projects);
  if (!p) return { role, res, missing: `no project passed web/quests.js validate after the retry (${rec.calls.length} calls; dropped: ${v.dropped.map(d => d.rules.join("+")).join(", ") || "none"})` };
  const o = await outlineFor(role, p);
  if (!o.outline) return { role, res, missing: `no outline passed the code check after one retry (${o.tries.map(t => t.problems.join("; ")).join(" | ")})` };
  const { project, cut } = publicProject(p, res.text);
  return { role, res, project, outline: o.outline, cut, exact, kept: v.projects.length, dropped: v.dropped.length };
}

export function libraryFile(results, date) {
  const roles = {}, missing = [];
  for (const r of results.sort((a, b) => a.role.id.localeCompare(b.role.id))) {
    if (r.missing) { missing.push({ role: r.role.id, set: r.role.set, reason: r.missing }); continue; }
    roles[r.role.id] = { set: r.role.set, resume_kind: r.res.kind, project: r.project, outline: r.outline };
  }
  return {
    _about: "One example portfolio project per role of the three sets (mba, product.<id>, tech.<id>), with three to six section names for the finished thing. Written by pipeline/example_projects.mjs through the project writer's own request (web/api/quests.js body and write, claude-opus-5-5, validated by web/quests.js validate) for a typical résumé of the role (resume_kind: \"sample\", a sample résumé of the role's field; \"synthesized\", a short résumé written for the role from its atlas data by claude-sonnet-5-5), with the answer profile \"builder\" of evals/quests.mjs; the kept project is the first validated beginner project, else the first validated one. The outline is one claude-sonnet-5-5 call, checked in code. The why-this-suits-you line and every quote are left out: no résumé text is here. Model-written: \"reviewed\" is null until a person has read it, then the date of that read. Nothing on the site reads this file yet.",
    generated: date, models: { writer: Q.MODEL, outline: SMALL, synthesized_resume: SMALL }, profile: PROFILE.name, reviewed: null, roles, missing,
  };
}

// ---------- the command ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = k => args.includes(k) ? args[args.indexOf(k) + 1] : null;
  if (args.includes("--spent")) { const s = spent(); console.log(`${s.n} saved calls, $${s.total.toFixed(4)}`); process.exit(0); }
  const all = await allRoles();
  const publish = args.includes("--publish");
  offline = publish;
  const want = args.includes("--all") || publish ? all : (opt("--roles") || "").split(",").filter(Boolean).map(id => all.find(r => r.id === id) || (() => { throw new Error("unknown role " + id); })());
  if (!want.length) { console.error("--roles a,b | --all | --publish | --spent"); process.exit(1); }
  const results = [], queue = want.slice(), workers = Math.max(1, +(opt("--workers") || 1));
  let stop = false;
  // --workers N: N roles at a time; the guard counts what is in flight, so the budget holds with N > 1
  await Promise.all(Array.from({ length: workers }, async () => { while (queue.length && !stop) { const role = queue.shift();
    try {
      const r = await one(role); results.push(r);
      if (r.missing) console.log(`${role.id} [${r.res.kind} ${r.res.ref}]: MISSING ${r.missing}`);
      else console.log(`${role.id} [${r.res.kind} ${r.res.ref}]: ${r.project.level} "${r.project.title}" (${r.kept} kept, ${r.dropped} dropped) | ${r.outline.join(" / ")}${r.cut.length ? ` | cut: ${r.cut.join(",")}` : ""}${r.exact ? "" : " | NOT EXACT: validated against the map built now"}`);
    } catch (e) {
      if (/^refused|^offline|^no ANTHROPIC/.test(e.message)) { console.error(`${role.id}: ${e.message}`); if (!publish) { stop = true; continue; } results.push({ role, res: { kind: null }, missing: e.message }); continue; }
      console.error(`${role.id}: failed (${e.status || e.message})`); results.push({ role, res: { kind: null }, missing: `failed: ${e.message}` });
    }
  } }));
  const s = spent();
  console.log(`\nthis run: $${runSpent.toFixed(4)}; all saved calls: ${s.n}, $${s.total.toFixed(4)}`);
  if (publish) {
    // a role with no saved answer is listed as missing with --missing-reason (the run that stopped short says why);
    // without it, nothing is published
    const why = opt("--missing-reason");
    if (results.some(r => /^offline/.test(r.missing || ""))) {
      if (!why) { console.error("not published: some roles have no saved answer (give --missing-reason to list them)"); process.exit(1); }
      for (const r of results) if (/^offline/.test(r.missing || "")) r.missing = why;
    }
    const file = libraryFile(results, DATE);
    fs.writeFileSync(OUT, JSON.stringify(file, null, 1) + "\n");
    console.log(`wrote ${path.relative(root, OUT)}: ${Object.keys(file.roles).length} roles, ${file.missing.length} missing`);
  }
}
