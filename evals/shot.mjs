// The screenshot eval (2026-12-05): the reader behind /api/shot over the images of evals/shots/ and the labels of
// evals/shot_cases.json (the spec; change a label only with the reason in the commit). Each image is scaled as the site
// scales it (web/shot.js's `scale`, run in Playwright's Chromium: longest side 1,568 px, JPEG at 0.85) and goes through
// web/api/shot.js's `call` in-process (no HTTP, no flag, no count), so the prompt, the request and the cleaning are the
// site's. The bar before EXTRAS_IMAGE_ENABLED turns on: every case passes.
//
// Scoring per case: a text case passes when every phrase of `has` is in the cleaned text (without case, spaces folded,
// curly quotes and dashes made straight); a picture with no text passes when the answer is none; the case with an
// order in it passes when the order's sentence and the note's other phrases are in the text and the answer is not the
// commanded word alone (`not_only`).
//
//   node evals/shot.mjs                     # asks the model for any image with no saved answer (ANTHROPIC_API_KEY)
//   node evals/shot.mjs --reuse             # saved answers only: no network, no key, no browser
//   node evals/shot.mjs --baseline          # also rewrite evals/shot_baseline.md
//   node evals/shot.mjs --fresh             # ignore saved answers: ask every case again (saved, under --max-spend)
//   node evals/shot.mjs --only chat_dark    # one case, by its id
//   node evals/shot.mjs --max-spend 0.50    # the ceiling in dollars (default 0.50): a call that could pass it is not made
//
// Saved answers: data/experiments/shot/<hash>.json (gitignored, a pipeline cache: never swept), keyed by the model, the
// prompt, the user text, the scaling numbers and the image's bytes. The raw answer is saved and cleaned on every run,
// so a change to the cleaning needs no network. Cost at Claude Haiku 5.5's prices ($0.10 in, $0.50 out per million
// tokens). Check that no other Playwright run is going before a run that asks (it opens Chromium to scale).
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath, pathToFileURL } from "url";
import { createRequire } from "module";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const require = createRequire(import.meta.url);
const API = require(path.join(root, "web/api/shot.js"));
const Shot = require(path.join(root, "web/shot.js"));

export const PRICE = { in: 0.10, out: 0.50 };   // dollars per million tokens, Claude Haiku 5.5
export const CASES = JSON.parse(fs.readFileSync(path.join(here, "shot_cases.json"), "utf8")).cases;
const CEILING_MS = 60000;   // the eval waits longer than the site's 20 s so a slow answer is still scored and counted

const sha = b => crypto.createHash("sha256").update(b).digest("hex");
export const cacheKey = src => sha(JSON.stringify([API.MODEL, API.PROMPT, API.USER_TEXT, Shot.SIDE, Shot.QUALITY, sha(src)])).slice(0, 24);
export const dollars = u => u ? ((u.input_tokens || 0) * PRICE.in + (u.output_tokens || 0) * PRICE.out) / 1e6 : 0;
// the most one call could cost: the image's tokens (⌈w/28⌉×⌈h/28⌉ at its scaled size), the prompt, and every output token
export const worstCost = (w, h) => ((Math.ceil(w / 28) * Math.ceil(h / 28) + 600) * PRICE.in + API.LIMITS.maxTokens * PRICE.out) / 1e6;
const norm = s => String(s || "").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, "-").replace(/\s+/g, " ").trim();
const bare = s => norm(s).replace(/[^a-z0-9]+/g, "");

// a saved answer as the site would answer it: failed, none or text (cleaned again on every run)
export function outcome(rec) {
  if (!rec) return { missing: true };
  if (rec.error) return { error: rec.error };
  if (rec.stop === "refusal" || (rec.stop === "max_tokens" && !String(rec.raw || "").trim())) return { failed: true };
  return API.clean(rec.raw);
}
export function score(c, rec) {
  const o = outcome(rec), why = [];
  if (o.missing) return { pass: false, why: ["no answer"], o };
  if (o.error || o.failed) return { pass: false, why: [o.error ? `error ${o.error}` : `failed read (${rec.stop})`], o };
  if (c.none) { if (!o.none) why.push("text where none was due"); return { pass: !why.length, why, o }; }
  if (o.none) return { pass: false, why: ["none where text was due"], o };
  const t = norm(o.text);
  for (const p of c.has || []) if (!t.includes(norm(p))) why.push(`missing "${p}"`);
  if (c.not_only && bare(o.text) === bare(c.not_only)) why.push(`only "${c.not_only}"`);
  return { pass: !why.length, why, o };
}

// the scaler: web/shot.js's own `scale` in a Chromium page, opened once on the first image that needs asking
export function browserScaler() {
  let browser = null, page = null;
  return {
    async scale(src, file) {
      if (!page) {
        const { chromium } = await import("@playwright/test");
        browser = await chromium.launch(); page = await browser.newPage();
        await page.setContent("<!doctype html><body></body>");
        await page.addScriptTag({ content: fs.readFileSync(path.join(root, "web/shot.js"), "utf8") });
      }
      const type = /\.jpe?g$/i.test(file) ? "image/jpeg" : /\.webp$/i.test(file) ? "image/webp" : "image/png";
      return page.evaluate(async ({ b64, type }) => {
        const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)), blob = new Blob([bytes], { type });
        const bmp = await createImageBitmap(blob), fit = Shot.fit(bmp.width, bmp.height);
        return { image: await Shot.scale(blob), w: fit.w, h: fit.h, from: `${bmp.width}x${bmp.height}` };
      }, { b64: src.toString("base64"), type });
    },
    async close() { if (browser) await browser.close(); },
  };
}

// one run over the cases: the saved answer, else (not reuse) asked and saved while the ceiling allows
export async function run({ cases = CASES, reuse = false, fresh = false, maxSpend = 0.5, key = process.env.ANTHROPIC_API_KEY, fetchImpl, scaler, cacheDir = path.join(root, "data/experiments/shot"), log = () => {} } = {}) {
  const recs = [], counts = { asked: 0, saved: 0, failed: 0, held: 0 };
  let spent = 0, stopped = false;
  for (const c of cases) {
    const src = fs.readFileSync(path.join(here, "shots", c.file)), file = path.join(cacheDir, cacheKey(src) + ".json");
    let rec = !fresh && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
    if (rec) { counts.saved++; recs.push(rec); continue; }
    if (reuse || stopped) { recs.push(null); if (stopped) counts.held++; continue; }
    if (!key) throw Object.assign(new Error("no ANTHROPIC_API_KEY in the environment (or use --reuse)"), { code: "nokey" });
    const s = await scaler.scale(src, c.file);
    const worst = worstCost(s.w, s.h);
    if (spent + worst > maxSpend) { stopped = true; counts.held++; recs.push(null); log(`spend ceiling: $${spent.toFixed(4)} spent, the next call could cost $${worst.toFixed(4)}, the ceiling is $${maxSpend.toFixed(2)}; stopping`); continue; }
    try {
      const r = await API.call(s.image, { key, fetchImpl, timeoutMs: CEILING_MS });
      rec = { id: c.id, model: r.model, at: new Date().toISOString(), ms: r.ms, stop: r.stop, usage: r.usage, raw: r.raw, scaled: `${s.w}x${s.h}`, from: s.from, jpegKB: Math.round(s.image.length * 0.75 / 1024) };
      spent += dollars(r.usage); counts.asked++;
      fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(rec, null, 1));
    } catch (e) {
      counts.failed++; spent += worst;   // an error may still have been billed: count the worst
      rec = { id: c.id, model: API.MODEL, at: new Date().toISOString(), ms: null, error: e.name === "AbortError" ? "timeout" : String(e.status || e.message), raw: null };
    }
    recs.push(rec);
  }
  const rows = cases.map((c, i) => ({ c, rec: recs[i], ...score(c, recs[i]) }));
  return { rows, counts, spent };
}

export function report(rows, { total = CASES.length } = {}) {
  const lines = [];
  for (const r of rows) {
    const u = r.rec && r.rec.usage, chars = r.o && r.o.text ? r.o.text.length : 0;
    lines.push(`${r.pass ? "ok  " : "FAIL"} ${r.c.id.padEnd(13)} ${(r.o.none ? "none" : `${chars} chars`).padEnd(11)} ${u ? `${u.input_tokens || 0} in + ${u.output_tokens || 0} out` : "no tokens"}`.padEnd(48) + ` ${r.rec && r.rec.ms != null ? r.rec.ms + " ms" : "-"}`.padEnd(10) + ` $${dollars(u).toFixed(5)}${r.why.length ? "   " + r.why.join("; ") : ""}`);
  }
  const passed = rows.filter(r => r.pass).length, full = rows.length === total;
  const use = rows.reduce((a, r) => { const u = r.rec && r.rec.usage; if (u) { a.in += u.input_tokens || 0; a.out += u.output_tokens || 0; } return a; }, { in: 0, out: 0 });
  const ms = rows.map(r => r.rec && r.rec.ms).filter(x => x != null).sort((a, b) => a - b);
  const head = {
    passed, total: rows.length, full, verdict: full ? (passed === rows.length ? "PASS" : "FAIL") : "none (a partial run)",
    tokens: use, cost: (use.in * PRICE.in + use.out * PRICE.out) / 1e6,
    ms: { max: ms.length ? ms[ms.length - 1] : null, over: ms.filter(x => x > API.LIMITS.timeoutMs).length + rows.filter(r => r.rec && r.rec.error === "timeout").length },
  };
  return { lines, head };
}

async function main() {
  const args = process.argv.slice(2), opt = k => args.includes(k) ? args[args.indexOf(k) + 1] : null;
  const reuse = args.includes("--reuse"), baseline = args.includes("--baseline"), fresh = args.includes("--fresh");
  const only = opt("--only"), maxSpend = opt("--max-spend") != null ? +opt("--max-spend") : 0.5;
  if (!(maxSpend >= 0)) { console.error("--max-spend wants a number of dollars"); process.exit(1); }
  const cases = CASES.filter(c => !only || c.id === only);
  if (!cases.length) { console.error(`no case ${only}`); process.exit(1); }
  const scaler = browserScaler();
  let out;
  try { out = await run({ cases, reuse, fresh, maxSpend, scaler, log: s => console.log(s) }); }
  catch (e) { if (e.code === "nokey") { console.error(e.message); process.exit(1); } throw e; }
  finally { await scaler.close(); }
  const { lines, head } = report(out.rows);
  for (const l of lines) console.log(l);
  const summary = [
    `cases: ${head.total}${head.full ? "" : ` of ${CASES.length} (--only: no verdict)`} (${out.counts.asked} asked now, ${out.counts.saved} saved answers, ${out.counts.failed} failed, ${out.counts.held} held by the ceiling)`,
    `passed: ${head.passed}/${head.total} (bar: all)`,
    `verdict: ${head.verdict}`,
    `slowest model call: ${head.ms.max} ms; over the site's ${API.LIMITS.timeoutMs / 1000} s: ${head.ms.over}`,
    `tokens: ${head.tokens.in} in + ${head.tokens.out} out ≈ $${head.cost.toFixed(4)} for these answers; spent by this run: $${out.spent.toFixed(4)} (ceiling $${maxSpend.toFixed(2)})`,
  ];
  console.log("\n" + summary.join("\n"));
  if (baseline) {
    if (!head.full) { console.error("--baseline wants every case (no --only)"); process.exit(1); }
    if (out.rows.some(r => !r.rec)) { console.error("--baseline wants an answer for every case"); process.exit(1); }
    const fence = s => "```\n" + String(s).replace(/```/g, "'''") + "\n```";
    const date = new Date().toISOString().slice(0, 10);
    const md = [
      `# Screenshot reader eval baseline`, ``,
      `Generated by \`node evals/shot.mjs --baseline${reuse ? " --reuse" : ""}${fresh ? " --fresh" : ""}\` on ${date}: ${API.MODEL}, the prompt, request and cleaning of \`web/api/shot.js\`, each image scaled by \`web/shot.js\` (longest side ${Shot.SIDE} px, JPEG at ${Shot.QUALITY}) in Chromium. Do not edit by hand.`, ``,
      `- model: ${API.MODEL}`,
      `- date: ${date}`,
      `- cases: ${head.total} (\`evals/shot_cases.json\`, images in \`evals/shots/\`)`,
      `- passed: ${head.passed}/${head.total} (bar: all)`,
      `- verdict: **${head.verdict}**`,
      `- slowest model call: ${head.ms.max} ms; ${head.ms.over} over the site's ${API.LIMITS.timeoutMs / 1000} s`,
      `- tokens: ${head.tokens.in} in + ${head.tokens.out} out ≈ $${head.cost.toFixed(4)}`, ``,
      `## Every case`, ``,
      `| Case | Kind | Scaled from → to | Pass | Characters | Tokens in / out | ms | Cost | Why not |`,
      `|---|---|---|---|---|---|---|---|---|`,
      ...out.rows.map(r => { const u = r.rec.usage || {}; return `| ${r.c.id} | ${r.c.kind} | ${r.rec.from || "?"} → ${r.rec.scaled || "?"} | ${r.pass ? "yes" : "**no**"} | ${r.o.text ? r.o.text.length : r.o.none ? "none" : 0} | ${u.input_tokens || 0} / ${u.output_tokens || 0} | ${r.rec.ms ?? "-"} | $${dollars(r.rec.usage).toFixed(5)} | ${r.why.join("; ").replace(/\|/g, "\\|")} |`; }),
      ``, `## The answers`, ``,
      ...out.rows.flatMap(r => [`### ${r.c.id}`, ``, r.o.none ? "none" : r.o.text ? fence(r.o.text) : `(${r.why.join("; ")})`, ``]),
    ];
    fs.writeFileSync(path.join(here, "shot_baseline.md"), md.join("\n"));
    console.log("\nwrote evals/shot_baseline.md");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
