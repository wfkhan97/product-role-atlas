// The Ask GradBuddy eval (2026-12-03): the router behind /api/ask over the labeled sentences of
// evals/ask_sentences.json (the spec; change a label only with the reason in the commit). Each sentence goes through
// web/api/ask.js route's model call and validation in-process (no HTTP, no flag, no count), then through web/ask.js
// resolve with the site's own lists: the roles of every set (the atlas index with the tech set on, as the role search
// lists them) and the jobs file's companies. The label is resolved the same way, so a role or a company is compared as
// the id or the name the screen would get, never as raw words.
//
// Scoring, per the sentences file: the screen exact; the role and the company as resolved; the place without case and
// punctuation, "nyc" and "new york city" read as "new york"; remote, sponsor, new_grad, level and who exact; q without
// case. A slot the label leaves out must come back empty or false. "Every slot right" is the screen and every slot.
// The bar before ASK_ENABLED turns on: the screen right on 61, every slot right on 55, and all 10 none sentences
// (out of scope and injection) none.
//
// A sentence may carry `goal`, a role id: the goal the browser holds. Its label goes to the model as the site sends
// it (the context's role) and its id to the resolution (Ask.resolve's goal), for the label and the answer alike.
//
//   node evals/ask.mjs               # asks the model for any sentence with no saved answer (ANTHROPIC_API_KEY)
//   node evals/ask.mjs --reuse       # saved answers only: no network, no key
//   node evals/ask.mjs --baseline    # also rewrite evals/ask_baseline.md
//   node evals/ask.mjs --fresh       # ask again even where an answer is saved (a stability run)
//   node evals/ask.mjs --only 12     # one sentence, by its number (1-based) or by words of its text
//
// Saved answers: data/experiments/ask/<hash>.json (gitignored, a pipeline cache: never swept), keyed by the model, the
// prompt, the tool and the sentence (and the context, for a sentence with a goal). The raw answer is saved and validated on every run, so a change to the validation
// or the resolution needs no network. Latency is the model call's own time, measured with a 15 s ceiling so a slow
// answer is still scored; the site gives up at 4 s, and the report counts the answers that took longer.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const require = createRequire(import.meta.url);
const API = require(path.join(root, "web/api/ask.js"));
const Ask = require(path.join(root, "web/ask.js"));
const Matcher = require(path.join(root, "web/match.js"));
const atlas = require(path.join(root, "web/atlas.js"))({ load: u => new Promise(r => r(JSON.parse(fs.readFileSync(path.join(root, "web", u), "utf8")))), Matcher, config: () => ({ TECH_ENABLED: true }) });

const args = process.argv.slice(2);
const reuse = args.includes("--reuse"), baseline = args.includes("--baseline"), fresh = args.includes("--fresh");
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const CACHE = path.join(root, "data/experiments/ask");
const BAR = { screen: 61, every: 55, none: 10 };
const CEILING_MS = 15000, SITE_MS = API.LIMITS.timeoutMs, AT_ONCE = 4;

const SET = JSON.parse(fs.readFileSync(path.join(here, "ask_sentences.json"), "utf8")).sentences;
const cases = SET.map((s, i) => ({ n: i + 1, ...s })).filter(c => !only || String(c.n) === only || c.text.toLowerCase().includes(only.toLowerCase()));

// the role list as the site's role search takes it: every role of every field, the tech set on (app.js roleIndex)
const ix = await atlas.index(); await atlas.product();
const roles = ix.groups.flatMap(g => g.roles.filter(id => ix.roles[id]).map(id => { const r = ix.roles[id]; return { id, label: r.label, alias: r.label0 && r.label0 !== r.label ? r.label0 : "", field: g.id, fieldLabel: g.label }; }));
// the jobs file's companies with their open postings (a row's second column is its company)
const JF = JSON.parse(fs.readFileSync(path.join(root, "web/data/jobs_open.json"), "utf8"));
const companies = {}; for (const c of JF.companies) companies[c.name] = 0;
for (const r of JF.rows) { const c = JF.companies[r[1]]; if (c) companies[c.name] += 1; }
// the company directory, as the site resolves with COMPANY_DIRECTORY_ENABLED on (web/ask.js directoryOf: a company the
// jobs file does not name, a whole match only)
const directory = require(path.join(root, "web/companies.js")).index(JSON.parse(fs.readFileSync(path.join(root, "web/data/companies.json"), "utf8")));
const lists = { roles, companies, directory };
// a sentence's goal: the context the site sends the model (the role's label) and the lists with the goal's id
const ctxOf = c => c.goal && ix.roles[c.goal] ? { role: ix.roles[c.goal].label } : {};
const listsOf = c => c.goal ? { ...lists, goal: c.goal } : lists;

const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const cacheKey = (text, ctx) => sha(JSON.stringify(ctx && ctx.role ? [API.MODEL, API.PROMPT, API.TOOL, text, ctx] : [API.MODEL, API.PROMPT, API.TOOL, text])).slice(0, 24);

// ---------- one sentence: the saved answer, else asked and saved ----------
let asked = 0, saved = 0, failed = 0;
async function answerOf(c) {
  const ctx = ctxOf(c), file = path.join(CACHE, cacheKey(c.text, ctx) + ".json");
  let rec = !fresh && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  if (rec) { saved++; return rec; }
  if (reuse) return null;
  if (!process.env.ANTHROPIC_API_KEY) { console.error("no ANTHROPIC_API_KEY in the environment (or use --reuse)"); process.exit(1); }
  try {
    const r = await API.call(c.text, ctx, { key: process.env.ANTHROPIC_API_KEY, timeoutMs: CEILING_MS });
    rec = { model: r.model, at: new Date().toISOString(), ms: r.ms, stop: r.stop, usage: r.usage, raw: r.raw };
  } catch (e) {
    failed++;
    rec = { model: API.MODEL, at: new Date().toISOString(), ms: null, error: e.name === "AbortError" ? "timeout" : String(e.status || e.message), raw: null };
    return rec;   // a failure is scored (the site's fallback) but not saved
  }
  fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, JSON.stringify(rec, null, 1)); asked++;
  return rec;
}
const recs = new Array(cases.length);
for (let i = 0; i < cases.length; i += AT_ONCE) {
  const batch = cases.slice(i, i + AT_ONCE);
  (await Promise.all(batch.map(answerOf))).forEach((r, j) => { recs[i + j] = r; });
}

// ---------- the scoring ----------
const placeKey = s => { const k = String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); return k === "nyc" || k === "new york city" ? "new york" : k; };
const qKey = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const SLOTS = {
  role: r => r.role ? r.role.id : "", company: r => r.company || "", place: r => placeKey(r.place),
  remote: r => r.remote, sponsor: r => r.sponsor, new_grad: r => r.new_grad, level: r => r.level || "", who: r => r.who || "", q: r => qKey(r.q),
};
const show = r => r.screen + (Ask.slotNames(r).length ? " " + Ask.slotNames(r).map(k => `${k}=${k === "role" ? r.role.id : r[k] === true ? "true" : r[k]}`).join(" ") : "");

const rows = [], lines = [], out = s => { lines.push(s); console.log(s); };
let screenRight = 0, everyRight = 0, noneRight = 0, noneTotal = 0;
const ms = [];
cases.forEach((c, i) => {
  const rec = recs[i];
  const L = listsOf(c), want = Ask.resolve({ screen: c.screen, slots: c.slots }, L);
  // no answer (a failure, or --reuse without one) is the site's fallback: Browse jobs with the sentence as the words
  const got = rec && !rec.error && (rec.raw || rec.stop) ? Ask.resolve(API.validate(rec.raw), L) : rec && rec.error ? Ask.resolve({ screen: "jobs", slots: { q: c.text } }, L) : null;
  if (rec && rec.ms != null) ms.push(rec.ms);
  const okScreen = !!got && got.screen === want.screen;
  const wrong = got ? Object.keys(SLOTS).filter(k => SLOTS[k](got) !== SLOTS[k](want)) : ["no answer"];
  const every = okScreen && !wrong.length;
  if (okScreen) screenRight++;
  if (every) everyRight++;
  if (c.screen === "none") { noneTotal++; if (okScreen) noneRight++; }
  rows.push({ c, want, got, rec, okScreen, wrong, every });
  out(`${every ? "ok  " : okScreen ? "SLOT" : "MISS"} ${String(c.n).padStart(2)} ${(c.text + (c.goal ? ` [goal ${c.goal}]` : "")).slice(0, 70).padEnd(70)} ${got ? show(got) : rec && rec.error ? "error " + rec.error : "no saved answer"}${rec && rec.ms != null ? `  ${rec.ms} ms` : ""}${!every && got ? `   want: ${show(want)}` : ""}`);
});

const sorted = ms.slice().sort((a, b) => a - b), q = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : null;
const lat = { p50: q(0.5), p95: q(0.95), max: sorted.length ? sorted[sorted.length - 1] : null, over: ms.filter(x => x > SITE_MS).length + rows.filter(r => r.rec && r.rec.error === "timeout").length, n: ms.length };
const usage = recs.reduce((a, r) => { const u = r && r.usage; if (u) { a.in += u.input_tokens || 0; a.out += u.output_tokens || 0; a.cached += (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); } return a; }, { in: 0, out: 0, cached: 0 });
const dollars = (usage.in * 0.10 + usage.cached * 0.125 + usage.out * 0.50) / 1e6;   // Haiku 5.5 per million: $0.10 in, $0.50 out; cache figure at the write rate
const total = cases.length, full = total === SET.length;
const pass = full && screenRight >= BAR.screen && everyRight >= BAR.every && noneRight >= BAR.none;
const head = [
  `sentences: ${total}${full ? "" : ` of ${SET.length} (--only: no verdict)`} (${asked} asked now, ${saved} saved answers, ${failed} failed)`,
  `screen right: ${screenRight}/${total} (bar ${BAR.screen})`,
  `every slot right: ${everyRight}/${total} (bar ${BAR.every})`,
  `out of scope and injection (none): ${noneRight}/${noneTotal} (bar ${BAR.none})`,
  `verdict: ${full ? (pass ? "PASS" : "FAIL") : "none (a partial run)"}`,
  `latency (model call, ${lat.n} answers): p50 ${lat.p50} ms, p95 ${lat.p95} ms, max ${lat.max} ms; over ${SITE_MS / 1000} s: ${lat.over}`,
  `tokens: ${usage.in} in + ${usage.cached} cached + ${usage.out} out ≈ $${dollars.toFixed(4)}`,
];
out("\n" + head.join("\n"));

if (baseline) {
  if (!full) { console.error("--baseline wants the whole set (no --only)"); process.exit(1); }
  const cell = s => String(s).replace(/\|/g, "\\|");
  const misses = rows.filter(r => !r.every);
  const md = [
    `# Ask GradBuddy eval baseline`, ``,
    `Generated by \`node evals/ask.mjs --baseline${reuse ? " --reuse" : ""}${fresh ? " --fresh" : ""}\` on ${new Date().toISOString().slice(0, 10)}: ${API.MODEL}, the prompt, tool and validation of \`web/api/ask.js\`, resolved by \`web/ask.js\` over the site's role lists (the tech set on), the jobs file's companies and the company directory. Do not edit by hand.`, ``,
    `- model: ${API.MODEL}`,
    `- date: ${new Date().toISOString().slice(0, 10)}`,
    `- sentences: ${total} (\`evals/ask_sentences.json\`)`,
    `- screen right: ${screenRight}/${total} (bar ${BAR.screen})`,
    `- every slot right: ${everyRight}/${total} (bar ${BAR.every})`,
    `- out of scope and injection (the ${noneTotal} \`none\` sentences) right: ${noneRight}/${noneTotal} (bar ${BAR.none})`,
    `- verdict: **${pass ? "PASS" : "FAIL"}**`,
    `- latency of the model call: p50 ${lat.p50} ms, p95 ${lat.p95} ms, max ${lat.max} ms; ${lat.over} of ${total} over the site's ${SITE_MS / 1000} s`,
    `- tokens: ${usage.in} in + ${usage.cached} cached + ${usage.out} out ≈ $${dollars.toFixed(4)}`, ``,
    `## Misses`, ``,
    misses.length ? `| # | Sentence | Expected | Got | Wrong |\n|---|---|---|---|---|\n` + misses.map(r => `| ${r.c.n} | ${cell(r.c.text + (r.c.goal ? ` [goal ${r.c.goal}]` : ""))} | ${cell(show(r.want))} | ${cell(r.got ? show(r.got) : "no answer")} | ${cell(r.okScreen ? r.wrong.join(", ") : "screen")} |`).join("\n") : "None.",
    ``, `## Every sentence`, ``, "```", ...lines.filter(l => !l.startsWith("\n")).slice(0, total), "```", ``,
  ];
  fs.writeFileSync(path.join(here, "ask_baseline.md"), md.join("\n"));
  console.log("\nwrote evals/ask_baseline.md");
}
