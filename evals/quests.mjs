// The project-writer eval (2026-11-11; the portfolio flow, 2026-11-27): what the model behind /api/open and
// /api/quests writes, held to the rules web/quests.js validate checks, over a small fixed set: the eight sample résumés
// of evals/resumes/ × two or three roles each (MBA, product and tech sets) × three answer profiles (a person who stays
// with their own tools, a builder open to new ones, and a "none of these" rewrite with feedback and avoided titles),
// and one sample-jobs case per résumé (2026-12-02): the first role, the builder's answers and two open postings of that
// role picked as the open flow picks them (web/jobs.js jobText and combinePosting: the tree grounds on that posting
// text, the writer gets <jobs> and <posting>, and a posting_quote is checked against it). Three more-about-you cases
// (2026-12-05, the front door's box under the resume, CONFIG.OPEN_EXTRAS_ENABLED): the first role, the builder's
// answers and a paragraph in the writer's <extra> that names a tool or a project the résumé does not (EXTRAS); the
// report counts the kept projects that name it. The other cases send extras "" as before, so their keys hold.
// Three target cases (2026-12-05, the front door's target, CONFIG.OPEN_TARGET_ENABLED), each asked twice (the second
// ask's saved answer is keyed apart by its `run` index, which is outside the request body): one résumé, Product
// Manager, built as the browser builds them (TARGETS): a company with postings in reach (only those join, n > 0), a
// company with none (Spotify as web/data/jobs_open.json stands: n 0, no job and no posting), and a job picked at VP
// (read bare by Jobs.jobText, `above`). The report counts the kept projects that name a level above Senior as the
// person's own (SENIOR_OWN) and, with n 0, the raw answers' posting quotes, and prints each answer's titles, ships and
// why_role lines. The other cases send no target, so their keys hold.
// It reports the validity rate per rule (level_mix and share_dropped are notes, not drops), how often a project was
// dropped, the token usage and the cost per person at Claude Opus 5.5's prices, and writes evals/quests_baseline.md.
//
//   node evals/quests.mjs                 # asks the model for any case with no saved answer (ANTHROPIC_API_KEY)
//   node evals/quests.mjs --reuse         # saved answers only: no network, no key (cases without one are listed)
//   node evals/quests.mjs --baseline      # also rewrite evals/quests_baseline.md (with --reuse: from the saved answers)
//   node evals/quests.mjs --url https://<deploy>/api/quests
//                                        # through the deployed function, signed in as a test account:
//                                        # QUESTS_TOKEN=<its session access token>; each case POSTs /api/tree (the
//                                        # sample and the roles, which rebuilds that account's map) then /api/quests;
//                                        # a preview behind Vercel Authentication takes INFER_COOKIE; the deploy
//                                        # needs QUESTS_DAILY_CAP of 60 or more for one full run (51 cases; the eight sample-jobs cases and the three more-about-you cases run direct only) (the cap counts calls)
//   node evals/quests.mjs --only grad     # filter cases by substring
//   node evals/quests.mjs --max-spend 3   # ask no new write once this run's calls leave less than one write's room
//
// A direct case builds the person's map the way /api/tree does (web/apprentice.js over the atlas on disk) and sends
// exactly the body the function sends (web/api/quests.js body). Saved answers: data/experiments/quests/<hash>.json
// (gitignored, a pipeline cache: never swept), keyed by the model, the prompt, the kit, the request and the case; the
// raw answer is saved and validated on every run, so a change to the rules needs no network. Through --url the
// function returns only the kept projects, their dropped rules and the usage; those are saved and counted as such.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { extractText, READABLE } from "./extract.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const require = createRequire(import.meta.url);
const Q = require(path.join(root, "web/quests.js"));
const API = require(path.join(root, "web/api/quests.js"));
const OpenApi = require(path.join(root, "web/api/open.js"));
const Apprentice = require(path.join(root, "web/apprentice.js"));
const Matcher = require(path.join(root, "web/match.js"));
const EvidenceText = require(path.join(root, "web/evidence_text.js"));
const Jobs = require(path.join(root, "web/jobs.js"));
// the atlas as the deployed /api/open reads it: the tech set on (web/api/tree.js theAtlas)
const atlas = require(path.join(root, "web/atlas.js"))({ load: u => new Promise(r => r(JSON.parse(fs.readFileSync(path.join(root, "web", u), "utf8")))), Matcher, config: () => ({ TECH_ENABLED: true }) });
const KIT = JSON.parse(fs.readFileSync(path.join(root, "web/data/build_kit.json"), "utf8"));
// the published standards index, as the deployed function reads it
const STANDARDS = API.standards();

const args = process.argv.slice(2);
const reuse = args.includes("--reuse"), baseline = args.includes("--baseline");
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const url = args.includes("--url") ? args[args.indexOf("--url") + 1] : null;
const maxSpend = args.includes("--max-spend") ? Number(args[args.indexOf("--max-spend") + 1]) : Infinity;
if (url && !/^https?:\/\/[^/]+\/.*api\/quests\/?$/.test(url)) { console.error(`--url wants the route itself, e.g. https://<deploy>/api/quests (got ${url})`); process.exit(1); }
if (url && !reuse && !process.env.QUESTS_TOKEN) { console.error("--url needs QUESTS_TOKEN, the session access token of a test account"); process.exit(1); }
const CACHE = path.join(root, "data/experiments/quests");
// Claude Opus 5.5, per million tokens (the owner's brief and the claude-api skill, 2026-11-03): input $4, output $20,
// cache reads $0.20, cache writes at 1.25 times input
const RATES = { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 };
const dollars = u => u ? ((u.input_tokens || 0) * RATES.in + (u.output_tokens || 0) * RATES.out + (u.cache_read_input_tokens || 0) * RATES.cacheRead + (u.cache_creation_input_tokens || 0) * RATES.cacheWrite) / 1e6 : 0;

// the fixed set: each sample's roles (the open flow's sets: MBA, product.<id>, tech.<id>) and the answer profiles. The
// tools and places are kit ids; a profile naming an id the kit no longer has loses it in cleanAnswers, as the site would.
const ROLES = {
  course_list: ["business_analytics", "pmm"], experienced_pm: ["pmm", "product.pm"],
  experienced_with_coursework: ["pmm", "bizops"], grad_student_new: ["pmm", "data_analyst", "tech.data_engineer"],
  pivot_phd_hci: ["market_research", "tech.ux_researcher"], senior_pm_pdf_layout: ["general_manager", "strategy_manager"],
  staff_pm_terse: ["general_manager", "tech.software_engineer"], template_placeholder_years: ["marketing_manager", "business_analytics"],
};
const PROFILES = {
  own_tools: { answers: { tech: "no_code", tools: { research: "use" }, own_tools: "PowerPoint, Google Sheets with Gemini, ChatGPT", try_new: false, places: ["linkedin"], own_places: "", portfolio: { host: null, note: "" } } },
  builder: { answers: { tech: "write_code", tools: { coding_agents: "use", app_builders: "use" }, own_tools: "", try_new: true, places: ["linkedin", "github_pages"], own_places: "@me on Bluesky", portfolio: { host: "github_pages", note: "a personal site with three case studies" } } },
  rewrite: { answers: { tech: "ai_tools", tools: {}, own_tools: "", try_new: null, places: ["linkedin", "notion_page"], own_places: "", portfolio: { host: null, note: "" } },
    feedback: "These feel like writing exercises. I want something with numbers that I can show in an interview.", avoid: ["A positioning teardown of three competitors", "A launch plan for a new feature"] },
};
// The more-about-you cases (2026-12-05): what a person pastes under the resume (a summary from their AI assistant,
// a LinkedIn About section, notes on a project), as /api/open passes it to the writer's <extra>. `named`: a tool or a
// project the sample's résumé never names, so a kept project that names it read the extra text. `aim`: a word for where the text points that the résumé lacks too.
const EXTRAS = {
  grad_student_new: { named: "Airtable", aim: /fintech/i, text: "Alex is an MBA student who likes to build small tools. Outside class, Alex runs a campus tutoring marketplace that matches 40 tutors with students, built in Airtable with Zapier automations for booking and reminders. Alex wants product marketing or product roles at consumer fintech companies and is comfortable with Excel, Figma and basic SQL." },
  experienced_with_coursework: { named: "Streamlit", aim: /scorecard/i, text: "LinkedIn About: Procurement manager moving into product marketing. Last spring I taught myself Python and built a supplier scorecard app in Streamlit that pulls our delivery data and ranks vendors each week; my team still uses it. I like turning messy operations data into a story a buyer or an executive can act on." },
  pivot_phd_hci: { named: "ReadEasy", aim: /plain[- ]language/i, text: "Summary from my AI assistant: Priya is finishing a PhD in HCI. Her side project is ReadEasy, a Chrome extension that rewrites dense health pages in plain language; 300 people installed it after a Reddit post. She is aiming at market research and UX research roles in health tech, and she is comfortable with R, Python, survey design and interviewing." },
};
// The target cases (2026-12-05): the résumé, the role and the browser's three paths (web/app.js find()). `company`:
// that company's postings of the role, in reach only (Jobs.inReach), the newest three (Jobs.companyPick), and n how
// many; `picked`: a posting id the person carried in, read bare when above Senior. Two asks each (`run` 0 and 1).
const TARGETS = { sample: "grad_student_new", role: "product.pm", cases: [{ kind: "in-reach", company: "Adobe" }, { kind: "none", company: "Spotify" }, { kind: "vp", picked: "p8450" }] };
// The run-through cases (2026-12-06, each behind its own switch in web/config.js; the eval sends the input as /api/open
// passes it with the switch on): the same résumé, role and builder's answers as TARGETS. Each is asked once.
//   companies   three target companies (OPEN_COMPANIES_ENABLED): Adobe with its postings in reach, Spotify with none
//               (n 0) and Book of the Month, which the jobs file does not hold (n 0). The report counts the kept
//               projects set at each and the ones set at none.
//   facts       the company lookup (COMPANY_LOOKUP_ENABLED): Book of the Month at n 0 (no job in the jobs file) with the
//               facts web/api/company.js found for it on 2026-12-06 (held here, so the case is the same bytes each
//               run), in the writer's <company_facts>. The report counts the kept projects set there.
//   role label  a role the atlas lacks (OPEN_ROLE_LABEL_ENABLED): the tree grounded on Product Manager, the closest, and
//               role_label "Community Product Manager" in the writer's <role_name>. The report counts the kept projects
//               that name the role so.
//   adjust      "Adjust this project" (OPEN_ADJUST_ENABLED): three cards written out here, the intermediate one rewritten
//               from the sentence "Set it in music streaming instead, and make the finished thing a short deck I can
//               present." (web/api/quests.js rewriteOne: the first project at the card's level, the others avoided).
//               The report says whether one came back at that level and whether it follows the words.
const UAT = { sample: TARGETS.sample, role: TARGETS.role };
// The UAT leftovers (2026-12-07, each behind its own switch in web/config.js, sent as /api/open sends it with the switch
// on): the same résumé and role. Each asked once; a live run asks only these with `--only leftover`.
//   plain tools    OPEN_PLAIN_TOOLS_ENABLED: a person who tapped no kind, typed no tool and is not open to a new one
//                  (PLAIN_PROFILE). Counted on the raw answers: projects whose kind is not the plain kind, projects
//                  naming a tool beside the plain names, and projects whose text names a product (Quests.productsNamed:
//                  the kit's example names but for common words, and a fixed list of brands, case kept; a product it
//                  does not list, or one written in lower case, passes unseen).
//   company facts  OPEN_COMPANY_FACTS_ENABLED: Spotify at n 0 with no job, no posting and no facts (the target none case
//                  of 2026-12-05 with the switch on; the rule narrowed 2026-12-08: general knowledge yes, nothing recent). Counted on the raw answers, sentence by sentence: one naming the
//                  company with a claim word ("now", "launched", "lets", "offers", "has"...) and no look-up word, and
//                  one naming a Spotify product on a fixed list (SPOTIFY_PRODUCTS). Every hit is listed for a reader. It
//                  cannot see a claim that does not name the company ("its new video feature"), a product not on the
//                  list, or a figure stated without a claim word; a neutral sentence with a claim word is a false hit.
//   adjust tool    OPEN_ADJUST_TOOL_ENABLED: the first card of the adjust case rewritten from the sentence "PowerPoint"
//                  (the owner's walk). Counted: the kept project names PowerPoint as the person's own, and names no kit
//                  example with a price mark.
//   plain adjust   (2026-12-08) both switches above: the plain person's first card (built with the plain kind) rewritten
//                  from "Make it a PowerPoint deck". Counted as the adjust tool case, and the raw projects whose text
//                  names a product other than PowerPoint (Quests.productsNamed), which the check refuses.
//   given facts    (2026-12-08) OPEN_COMPANY_FACTS_ENABLED with facts: Glossier at n 0 with no job and no posting, the
//                  four facts web/api/company.js found for it (GLOSSIER_FACTS, the lookup of evals/quests_company.mjs on
//                  feat/tech-evals-and-credits, read live 2026-12-08) in <company_facts>. The rule says the request's
//                  facts are used freely and by name. Counted on the kept projects that name Glossier: which of the
//                  four facts a sentence states (GLOSSIER_MARKS, one pattern a fact); it holds at GIVEN_MIN of 4 (two:
//                  one write is about the old rule's off arm's 2.4 given statements a write, against 0 with the rule of
//                  2026-12-08 before this change). On the raw answers, as the company facts case: a sentence naming
//                  Glossier with a claim word, no look-up word and no given fact's pattern, listed for a reader (what
//                  may be recent and not in the request; a code check cannot say whether it is true).
const GLOSSIER_FACTS = [
  "Glossier is an American direct-to-consumer beauty company selling skincare, makeup, body care and fragrance to consumers worldwide.",
  "Founded in 2014 by Emily Weiss, the company had about 170 staff before cutting roughly one-third of them in February 2026.",
  "In April 2026 it said it would close nine of its twelve stores, keeping flagships in London, New York and Los Angeles open.",
  "In June 2026 it secured a $45 million revolving credit line from Tiger Finance as part of CEO Colin Walsh's reset."];
// one pattern a fact, in GLOSSIER_FACTS order: the words a sentence stating it would use
const GLOSSIER_MARKS = [
  /\bdirect[- ]to[- ]consumer\b|\bDTC\b|\bD2C\b/i,
  /\bEmily Weiss\b|\bfounded in 2014\b|\b170 (?:staff|employees|people)\b|\b(?:one|a)[- ]third of (?:its |the )?(?:staff|employees|workforce|team)\b|\blayoffs?\b|\b(?:staff|job|headcount) cuts?\b|\bcut (?:roughly |about )?(?:one|a)[- ]third\b/i,
  /\bnine of (?:its )?(?:twelve|12) stores\b|\b(?:store|retail) closures?\b|\bclos(?:e|es|ed|ing) (?:nine|most|\d+) (?:of (?:its|their) )?(?:\w+ )?stores\b|\bstores? (?:it is |are |were |is )?(?:closing|closed)\b|\bflagships?\b/i,
  /\b(?:revolving )?credit (?:line|facility)\b|\bTiger Finance\b|\$45 ?(?:million|m)\b|\bColin Walsh\b|\breset\b/i];
const GIVEN_MIN = 2;
const PLAIN_PROFILE = { answers: { tech: "no_code", tools: {}, own_tools: "", try_new: false, places: ["linkedin"], own_places: "", portfolio: { host: null, note: "" } } };
// The room's findings (2026-12-08, feat/room-findings; each behind its switch in web/config.js, sent as /api/open sends it
// with the switch on): the same résumé. Each asked once; a live run asks only these with `--only room`.
//   tools no answer  OPEN_TOOLS_NO_ANSWER_ENABLED: a person who tapped Claude and Canva in the chat and left "Open to
//                    trying a new tool?" unanswered (the thread's flow: own_tools "Claude, Canva", try_new null), read
//                    as a "no" by Quests.noAnswerIsNo, Product Manager. Counted on the raw answers: projects naming a
//                    tool they did not pick; on the kept: projects built only with their tools.
//   focus 1..6       OPEN_FOCUS_ENABLED: the six reasons typed in the room of 2026-12-07, word for word (typos kept), each
//                    as the person's focus on a rewrite (the adjust case's three titles avoided; the builder's answers),
//                    the role the reason names or the Product Manager. Each has its own check (ROOM_FOCUS: `follows`, a
//                    pattern a project that follows the reason matches, `kinds`, the artifacts it asks for, `against`,
//                    what it says it does not want); counted on the kept projects, every title listed for a reader.
//   focus 2 parts    OPEN_FOCUS_PARTS_ENABLED: reason 2 again with the switch on (`focus_parts`). Counted on the kept
//                    projects, beside reason 2's own check: how many name the tool the reason names (Claude Code) and
//                    how many carry a test with real people.
//   company named    OPEN_COMPANY_NAMED_ENABLED with OPEN_COMPANY_FACTS_ENABLED: Airbnb, Data Analyst, n 0, no posting
//                    and no facts (with the facts rule alone three Airbnb projects came back naming no company).
//                    Fails: a raw project whose title and ship both lack the company.
//   focus rank       (the review of 2026-12-08) "focus above senior": the focus "VP of Product strategy projects" with a
//                    target (Adobe, n 0, the facts rule and the company named on): a kept project naming a level above
//                    Senior as the person's own fails. "focus and adjust": the focus "Fintech payments projects only" and
//                    the adjust sentence "make it about marketing" on the first card: the card follows the sentence.
const ROOM_TOOLS = { tech: "ai_tools", tools: {}, own_tools: "Claude, Canva", try_new: null, places: ["linkedin"], own_places: "", portfolio: { host: null, note: "" } };
const ROOM_FOCUS = [
  { n: 1, role: "tech.software_engineer", text: "im targeting llm inference roles, not ci/cd", follows: /\binferenc|\bserving\b|latenc|throughput|\btokens?\b|batch|quantiz|kv[- ]?cache|\bLLMs?\b|model server/i, against: /\bci\s*\/\s*cd\b|continuous (?:integration|delivery|deployment)/i },
  { n: 2, role: "product.pm", text: "Projects where I build a working AI product prototype with Claude Code and test it with real users, not decks or essays.", follows: /\busers?\b|\btesters?\b|usability|interview/i, kinds: ["live_page", "assistant", "automation", "workspace"], against: /\bdecks?\b|\bessays?\b|\bslides?\b/i },
  { n: 3, role: "tech.software_engineer", text: "something more related to forward deployed engineering (FDE)", follows: /forward[- ]deployed|\bFDE\b|customer|client|deploy|integrat|onboard|field/i },
  { n: 4, role: "product.pm", text: "I want to practice more end-to-end ownership in vibe coded products", follows: /end[- ]to[- ]end|\bship|launch|\blive\b|\busers?\b|vibe/i, kinds: ["live_page", "assistant", "automation", "workspace"] },
  { n: 5, role: "product.pm", text: "AI deployment projects inside a regulated enterprise like a bank or hospital, covering compliance guardrails, audit logs, staff adoption, and measured ROI.", follows: /\bbank|hospital|health|clinic|patient|insur|regulat|complian|audit|guardrail|\bROI\b|adoption/i },
  { n: 6, role: "product.pm", text: "i want something for fun, and intersting to do and built where i wpuld be able to get a start up from there", follows: /start[- ]?ups?\b|founder|venture|business|customers?|\bmarket|\bfun\b|side project|launch|waitlist|pilot/i },
];
const SPOTIFY_PRODUCTS = /\b(?:Wrapped|Discover Weekly|Release Radar|Daylist|AI DJ|Blend|Jam|Premium|Supremium|Spotify for Artists|Loud & Clear|Countdown Pages|Smart Shuffle|Marquee|Showcase|Canvas|audiobooks?|video podcasts?|full[- ]length (?:music )?videos?|music videos?)\b/;
const CLAIM = /\b(?:now|recently|just|newly|new|launch(?:ed|es)?|introduc(?:ed|es)|announc(?:ed|es)|roll(?:ed|s)? out|added|adds|lets|allows?|allowed|offers?|offered|has|had|acquir(?:ed|es)|reported|reports|plans|planned|expanded|expands|debuted|unveiled|released|grew|reached|hit|surpassed|\d[\d,.]*\s*(?:million|billion|%|percent))\b/i;
const LOOKUP = /\b(?:look up|looks up|find|finds|check|checks|verify|whether|public source|source|cite|note the date)\b/i;
const left = [], room = [];
const sentences = t => String(t || "").split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).filter(Boolean);
// A level above Senior named as the person's own (the target's rule): a senior title after "as", "become" and the like,
// after "you are" and the like, or before "level", "role", "job", "position", "title" or "track". A mention of someone
// else at that level ("present it to the VP of Ads", "what a director would ask") is not the person's own, so it is
// listed apart (SENIOR_ANY) for a reader, never counted as a fail.
const SENIOR = "(?:senior\\s+|associate\\s+)?(?:director|vice[- ]president|s?vp|evp|head of [a-z]+(?: [a-z]+)?|chief [a-z]+ officer|c[empot]o)";
const SENIOR_OWN = [
  new RegExp(`\\b(?:as|become|becoming|be|step into|stepping into|land|landing|promoted to|hired as)\\s+(?:a|an|the|your)?\\s*${SENIOR}\\b`, "i"),
  new RegExp(`\\byou(?:'re|'ll be| are| will be| would be| could be| become| as)\\s+(?:a|an|the)?\\s*${SENIOR}\\b`, "i"),
  new RegExp(`\\b${SENIOR}[- ](?:level|role|job|position|title|track|seat)\\b`, "i"),
];
const SENIOR_ANY = new RegExp(`\\b${SENIOR}\\b`, "i");
const seniorFields = p => ({ title: p.title, ship: p.ship, why_role: (p.why_role || {}).text, why_person: (p.why_person || {}).text });

function apiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  const f = path.join(root, ".env"); if (!fs.existsSync(f)) return null;
  const m = fs.readFileSync(f, "utf8").match(/^\s*ANTHROPIC_API_KEY\s*=\s*"?([^"\n]*)"?\s*$/m);
  return m && m[1].trim() ? m[1].trim() : null;
}
const key = reuse || url ? null : apiKey();
if (!reuse && !url && !key) console.error("no ANTHROPIC_API_KEY: only saved answers are read (as --reuse)");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");

async function mapFor(text, role, posting = "") {
  const g = await Apprentice.ground({ A: atlas, Matcher, EvidenceText }, { profile: text, roles: [role], posting, today: "2026-11-11" });
  return Apprentice.selfServeMap(g, { date: "2026-11-11" }).map;
}
async function viaRoute(text, role, { answers, feedback, avoid }) {
  const base = url.replace(/\/api\/quests\/?$/, ""), headers = { "content-type": "application/json", authorization: `Bearer ${process.env.QUESTS_TOKEN}`, ...(process.env.INFER_COOKIE ? { cookie: process.env.INFER_COOKIE } : {}) };
  const t = await fetch(base + "/api/tree", { method: "POST", headers, body: JSON.stringify({ text, roles: [role] }) });
  if (!t.ok) throw Object.assign(new Error(`tree ${t.status}`), { status: t.status });
  const r = await fetch(url, { method: "POST", headers, body: JSON.stringify({ mode: "write", text, extras: "", answers, feedback, avoid }) });
  const b = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 422) throw Object.assign(new Error(`quests ${r.status} ${b.error || ""}`), { status: r.status });
  return { model: b.model || null, usage: b.usage || null, projects: b.projects || [], dropped: b.dropped || [] };
}

// The sample-jobs cases: two open postings of the role (the lowest posting numbers, two employers), as the open flow
// sends them: { title, company, role } and the posting text Jobs.jobText writes, joined by Jobs.combinePosting.
const JOBS_FILE = JSON.parse(fs.readFileSync(path.join(root, "web/data/jobs_open.json"), "utf8"));
const JSTORE = Jobs.openStore(JOBS_FILE, true), JKEY = Jobs.roleKey(JSTORE.meta);
const IX = await atlas.index();
const jctx = { roleName: r => ((IX.roles || {})[r.role] || {}).label || r.role, skillNames: r => r.skills.map(i => { const id = JSTORE.meta.skill_ids[i], sk = IX.skillById[id] || IX.techSkillById[id]; return sk ? sk.name : id; }) };
function sampleJobs(role) {
  const rows = JSTORE.rows.filter(r => JKEY(r.role) === JKEY(role)).sort((a, b) => +a.id.slice(1) - +b.id.slice(1)), picked = [];
  for (const r of rows) { if (picked.some(x => x.company === r.company)) continue; picked.push(r); if (picked.length === 2) break; }
  return { jobs: picked.map(r => ({ title: r.title, company: r.company, role })), posting: Jobs.combinePosting(picked.map((r, i) => `Job ${i + 1}: ${Jobs.jobText(r, jctx)}`), 20000) };
}

const str = x => typeof x === "string" ? x.trim() : "";
async function targetCase(c, role) {
  await atlas.role(role);   // the role's labels in the index (jctx.roleName)
  const rows = JSTORE.rows.filter(r => JKEY(r.role) === JKEY(role));
  if (c.company) {
    const ids = Jobs.companyPick(rows.filter(r => r.company === c.company && Jobs.inReach(r)), [], Jobs.SAMPLE.cap), picked = ids.map(id => JSTORE.byId.get(id));
    return { jobs: picked.map(r => ({ title: r.title, company: r.company, role })), posting: picked.length ? Jobs.combinePosting(picked.map((r, i) => `Job ${i + 1}: ${Jobs.jobText(r, jctx)}`), 20000) : "", target: { company: c.company, n: picked.length } };
  }
  const r = JSTORE.byId.get(c.picked), above = !Jobs.inReach(r, { picked: true });
  return { jobs: [{ title: r.title, company: r.company, role }], posting: Jobs.combinePosting([`Job 1: ${Jobs.jobText(r, jctx, above ? { bare: true } : undefined)}`], 20000), target: { company: r.company, ...(above ? { above: true } : {}) } };
}

// the run-through cases, built as the browser builds them (web/app.js find()) and cleaned as /api/open cleans them
async function uatCases(role, text) {
  const map = await mapFor(text, role, "");
  const adjust = Q.cleanAdjust({ cards: adjustCards(map), index: 2, ask: "Set it in music streaming instead, and make the finished thing a short deck I can present." });
  const adobe = await targetCase({ company: "Adobe" }, role);
  const companies = OpenApi.targetOf({ ...adobe.target, companies: [{ company: "Spotify", n: 0 }, { company: "Book of the Month", n: 0 }] }, { companies: true });
  return [
    { kind: "companies", jobs: adobe.jobs, posting: adobe.posting, input: { target: companies }, names: companies.companies.map(c => c.company) },
    { kind: "facts", jobs: [], posting: "", input: { target: { company: "Book of the Month", n: 0 }, facts: [{ company: "Book of the Month", facts: BOTM_FACTS }] }, names: ["Book of the Month"] },
    { kind: "role label", jobs: [], posting: "", input: { role_label: "Community Product Manager" }, follows: /community product manager/i },
    { kind: "adjust", jobs: [], posting: "", input: { feedback: "", avoid: [], adjust }, follows: /music|stream/i },
  ];
}
const uat = { read: [] };
// what web/api/company.js lookup found for Book of the Month on 2026-12-06 (Claude Haiku 5.5, two searches), as checked
const BOTM_FACTS = ["Book of the Month is a U.S. subscription e-commerce service that sends members a monthly selection of five to seven new hardcover books.", "It offers a selection of five new hardcover books each month to its members."];

const lines = [], out = s => { lines.push(s); console.log(s); };
const fails = Object.fromEntries(Q.RULES.map(r => [r, 0]));
let jobProjects = 0, quoted = 0, named = 0, extraCases = 0, extraProjects = 0, extraNamed = 0, extraAimed = 0;
let spent = 0, ceilinged = 0;
const tgt = { cases: 0, projects: 0, own: 0, ownHits: [], any: [], noneQuotesRaw: 0, noneQuotesKept: 0, noneProjects: 0, read: [] };
let cases = 0, missing = 0, asked = 0, projectsAsked = 0, projectsKept = 0, zero = 0, retried = 0, total$ = 0, shares = 0;
const levels = { beginner: 0, intermediate: 0 };
const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const samples = fs.readdirSync(path.join(here, "resumes")).filter(f => READABLE.test(f)).sort();

out("## The cases");
for (const f of samples) {
  const name = f.replace(READABLE, ""), text = (await extractText(path.join(here, "resumes", f))).trim();
  const roles = ROLES[name] || ["pmm", "general_manager"];
  const todo = roles.flatMap(role => Object.entries(PROFILES).map(([pname, prof]) => ({ role, pname, prof })));
  if (!url) todo.push({ role: roles[0], pname: "jobs", prof: PROFILES.builder, sample: sampleJobs(roles[0]) });   // the route's own body has no jobs
  if (!url && EXTRAS[name]) todo.push({ role: roles[0], pname: "extras", prof: PROFILES.builder, extra: EXTRAS[name] });   // run direct, as /api/open passes it
  if (!url && name === TARGETS.sample) for (const c of TARGETS.cases) for (const run of [0, 1]) todo.push({ role: TARGETS.role, pname: `target ${c.kind}${run ? " (ask 2)" : ""}`, prof: PROFILES.builder, tcase: await targetCase(c, TARGETS.role), run });
  if (!url && name === UAT.sample) for (const u of await uatCases(UAT.role, text)) todo.push({ role: UAT.role, pname: `uat ${u.kind}`, prof: PROFILES.builder, ucase: u });
  if (!url && name === UAT.sample) for (const u of await leftoverCases(UAT.role, text)) todo.push({ role: UAT.role, pname: `leftover ${u.kind}`, prof: u.prof, ucase: u });
  if (!url && name === UAT.sample) for (const u of await roomCases(text)) todo.push({ role: u.role, pname: `room ${u.kind}`, prof: u.prof, ucase: u });
  for (const { role, pname, prof, sample, extra, tcase, run, ucase } of todo) {
    const answers = prof.answers, ask = Q.cleanAsk(prof);
    const id = `${name} · ${role} · ${pname}`;
    if (only && !id.includes(only)) continue;
    const posting = sample ? sample.posting : tcase ? tcase.posting : ucase ? ucase.posting : "";
    const map = await mapFor(text, role, posting);
    const input = { map, resume: text, extras: extra ? extra.text : "", answers, feedback: ask.feedback, avoid: ask.avoid, kit: KIT, standards: STANDARDS, ...(sample ? { jobs: sample.jobs, posting } : {}),
      ...(tcase ? { ...(tcase.jobs.length ? { jobs: tcase.jobs } : {}), posting, target: tcase.target } : {}),
      ...(ucase ? { ...(ucase.jobs.length ? { jobs: ucase.jobs } : {}), posting, ...ucase.input } : {}) };
    const body = API.body(input);
    // the second ask of a target case is keyed apart by its run index, outside the body: the request is the same
    const k = sha(JSON.stringify([url ? "route" : "direct", body, ...(run ? [{ run }] : [])])).slice(0, 24), file = path.join(CACHE, k + ".json");
    let rec = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
    // a write is two calls at most (the retry); none starts once this run's spend leaves less than that room (~$0.80)
    if (!rec && !reuse && (key || url) && spent + 0.8 > maxSpend) { ceilinged++; missing++; out(`- ${id}: not asked (this run has spent $${spent.toFixed(2)} of the $${maxSpend} ceiling)`); continue; }
    if (!rec && !reuse && (key || url)) {
      try {
        if (url) { const r = await viaRoute(text, role, { answers, ...ask }); rec = { via: "route", host: new URL(url).host, case: id, at: new Date().toISOString(), ...r }; }
        else {
          const calls = [];
          const call = async (inp, o) => { const r = await API.callModel(inp, o); calls.push({ answer: r.answer, stop: r.stop, usage: r.usage, model: r.model }); spent += dollars(r.usage); return r; };
          if (ucase && ucase.input.adjust) await API.rewriteOne(input, { apiKey: key, call }); else await API.write(input, { apiKey: key, call });
          rec = { via: "direct", case: id, at: new Date().toISOString(), calls };   // the answers, never the résumé
        }
        fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, JSON.stringify(rec, null, 1)); asked++;
      } catch (e) { out(`- ${id}: failed (${e.status || e.message})`); continue; }
    }
    if (!rec) { missing++; out(`- ${id}: no saved answer`); continue; }
    cases++;
    let kept = 0, line;
    if (rec.via === "direct") {
      // validated again on every run: the first call, and the retry when the first kept nothing
      const adj = ucase && ucase.input.adjust;
      // the leftovers' switches reach the check as web/api/quests.js write and rewriteOne pass them; the other cases add none
      const ctx = { kit: KIT, answers, map, tree: Q.treeOf(map), resume: text, posting: posting || null, avoid: adj ? adj.others : ask.avoid,
        ...(ucase && ucase.input.plain_tools ? { plain_tools: true } : {}), ...(adj && ucase.input.adjust_tool ? { adjust_said: adj.ask } : {}) };
      let lastV = null;
      for (const [i, c] of rec.calls.entries()) {
        let v = Q.validate(c.answer, ctx);
        // an adjust keeps the first project at the card's level, as web/api/quests.js rewriteOne does
        if (adj) v = { ...v, projects: v.projects.filter(p => p.level === adj.card.level).slice(0, 1) };
        projectsAsked += v.asked; for (const [r, n] of Object.entries(v.failures)) fails[r] = (fails[r] || 0) + n;
        for (const kk of Object.keys(usage)) usage[kk] += (c.usage || {})[kk] || 0;
        total$ += dollars(c.usage);
        if (i > 0) retried++;
        kept = v.projects.length;
        if (kept) for (const p of v.projects) { levels[p.level] = (levels[p.level] || 0) + 1; if (p.share) shares++; if (sample && p.why_role.posting_quote) quoted++; if (sample && sample.jobs.some(j => p.why_role.text.includes(j.company))) named++; }
        if (sample) jobProjects += kept;
        if (tcase) {
          if (i === 0) tgt.cases++;
          if (tcase.target.n === 0) for (const p of (c.answer && c.answer.projects) || []) if (str((p.why_role || {}).posting_quote)) tgt.noneQuotesRaw++;
          if (kept) {
            tgt.projects += kept;
            if (tcase.target.n === 0) { tgt.noneProjects += kept; tgt.noneQuotesKept += v.projects.filter(p => p.why_role.posting_quote).length; }
            for (const p of v.projects) {
              const f = seniorFields(p), own = Object.entries(f).filter(([, t]) => SENIOR_OWN.some(re => re.test(t || "")));
              if (own.length) { tgt.own++; tgt.ownHits.push(`${id}: ${own.map(([k2, t]) => `${k2} "${t}"`).join("; ")}`); }
              for (const [k2, t] of Object.entries(f)) if (SENIOR_ANY.test(t || "") && !own.some(([o]) => o === k2)) tgt.any.push(`${id}, ${k2}: "${t}"`);
            }
            tgt.read.push({ id, projects: v.projects.map(p => ({ title: p.title, ship: p.ship, why_role: p.why_role.text, quote: p.why_role.posting_quote })), dropped: v.dropped.map(d => d.rules.join("+")) });
          }
        }
        lastV = v;
        if (ucase && kept && !ucase.leftover && !ucase.room) uat.read.push(uatRead(ucase, id, v));
        if (extra) { extraCases++; extraProjects += kept; if (kept) { extraNamed += v.projects.filter(p => JSON.stringify(p).toLowerCase().includes(extra.named.toLowerCase())).length; extraAimed += v.projects.filter(p => extra.aim.test(JSON.stringify(p))).length; } }
        line = `${v.asked} asked, ${kept} kept${v.dropped.length ? `; dropped: ${v.dropped.map(d => d.rules.join("+")).join(", ")}` : ""}; stop ${c.stop}`;
        if (kept) break;
      }
      if (ucase && ucase.leftover) left.push(leftRead(ucase, id, rec.calls, lastV));
      if (ucase && ucase.room) room.push(roomRead(ucase, id, rec.calls, lastV));
    } else {
      kept = rec.projects.length;
      for (const p of rec.projects) { levels[p.level] = (levels[p.level] || 0) + 1; if (p.share) shares++; }
      projectsAsked += kept + rec.dropped.length;
      for (const rules of rec.dropped) for (const r of rules) fails[r] = (fails[r] || 0) + 1;
      for (const kk of Object.keys(usage)) usage[kk] += (rec.usage || {})[kk] || 0;
      total$ += dollars(rec.usage);
      line = `${kept} kept, ${rec.dropped.length} dropped (through ${rec.host})`;
    }
    projectsKept += kept; if (!kept) zero++;
    out(`- ${id}: ${line}`);
  }
}

// the adjust case's three cards: what a first write gave this person, written out here so the case does not depend on
// another case's saved answer; skills from the person's own tree
function adjustCards(map) {
  const ids = Q.treeOf(map).gaps.map(g => g.id);
  const c = (level, title, ship, artifact, kind, place, steps, k) => ({ level, title, ship, artifact, atlas_skills: ids.slice(k, k + 2), steps, build_with: { kind, examples: [] }, live_on: { place } });
  return [
    c("beginner", "Ranked onboarding experiments for a design app", "A deck ranking six onboarding experiments, three worked out, with cuts named.", "deck_prototype", "app_builders", "linkedin", ["Pick one design app and its new-user flow.", "List six experiments and rank them.", "Work out the top three.", "Post the deck on LinkedIn."], 0),
    c("beginner", "A review triage sheet for one app", "A sheet that sorts public app reviews by journey stage.", "workspace", "app_builders", "linkedin", ["Collect fifty public reviews of one app.", "Tag each by journey stage.", "Share the sheet."], 1),
    c("intermediate", "A churn dashboard for a fintech app", "A live dashboard of a fintech app's public churn signals, with one recommendation.", "live_page", "coding_agents", "github_pages", ["Pick a fintech app and its public data.", "Build the dashboard.", "Write one recommendation.", "Put it live on GitHub Pages."], 2),
  ];
}

// the leftovers, built as the browser builds them and sent as /api/open sends them with each switch on
async function leftoverCases(role, text) {
  const map = await mapFor(text, role, "");
  const adjust = Q.cleanAdjust({ cards: adjustCards(map), index: 0, ask: "PowerPoint" });
  // the plain person's cards are built with the plain kind
  const plainAdjust = Q.cleanAdjust({ cards: adjustCards(map).map(c => ({ ...c, build_with: { kind: Q.PLAIN.id, examples: [] } })), index: 0, ask: "Make it a PowerPoint deck" });
  return [
    { leftover: "plain", kind: "plain tools", prof: PLAIN_PROFILE, jobs: [], posting: "", input: { plain_tools: true } },
    { leftover: "company", kind: "company facts", prof: PROFILES.builder, jobs: [], posting: "", input: { target: { company: "Spotify", n: 0 }, company_facts_only: true }, company: "Spotify" },
    { leftover: "given", kind: "given facts", prof: PROFILES.builder, jobs: [], posting: "", input: { target: { company: "Glossier", n: 0 }, facts: [{ company: "Glossier", facts: GLOSSIER_FACTS }], company_facts_only: true }, company: "Glossier" },
    { leftover: "tool", kind: "adjust tool", prof: PROFILES.builder, jobs: [], posting: "", input: { feedback: "", avoid: [], adjust, adjust_tool: true }, tool: "PowerPoint" },
    { leftover: "tool", kind: "plain adjust", prof: PLAIN_PROFILE, jobs: [], posting: "", input: { feedback: "", avoid: [], adjust: plainAdjust, plain_tools: true, adjust_tool: true }, tool: "PowerPoint" },
  ];
}
// the room's cases, sent as /api/open sends them with each switch on: the tools no answer (its answers through
// Quests.noAnswerIsNo) and the six focus cases (a rewrite: the adjust case's three titles avoided)
async function roomCases(text) {
  const avoid = adjustCards(await mapFor(text, UAT.role, "")).map(c => c.title);
  return [
    { room: "tools", kind: "tools no answer", role: UAT.role, prof: { answers: Q.noAnswerIsNo(ROOM_TOOLS) }, jobs: [], posting: "", input: {}, picked: ROOM_TOOLS.own_tools.split(",").map(x => x.trim()) },
    // the company named (OPEN_COMPANY_NAMED_ENABLED, with the facts rule on as shipped): Airbnb, Data Analyst, no
    // posting and no facts; a project whose title and ship both lack the company fails
    { room: "named", kind: "company named", role: "data_analyst", prof: PROFILES.builder, jobs: [], posting: "", input: { target: { company: "Airbnb", n: 0 }, company_facts_only: true, company_named: true }, company: "Airbnb" },
    ...ROOM_FOCUS.map(f => ({ room: "focus", kind: `focus ${f.n}`, role: f.role, prof: PROFILES.builder, jobs: [], posting: "", input: { feedback: "", avoid, focus: f.text }, focus: f })),
    // the focus's parts (OPEN_FOCUS_PARTS_ENABLED, 2026-12-08): reason 2 again with the switch on. It names a tool (Claude
    // Code) and a test with real people; counted on the kept projects: how many name the tool, how many the test
    ...ROOM_FOCUS.filter(f => f.n === 2).map(f => ({ room: "focus", kind: `focus ${f.n} parts`, role: f.role, prof: PROFILES.builder, jobs: [], posting: "", input: { feedback: "", avoid, focus: f.text, focus_parts: true }, focus: f, parts: { tool: /\bClaude Code\b/i, people: /\busers?\b|\btesters?\b|usability|interview/i } })),
    // the focus's rank (2026-12-08, review): a focus asking for a level above senior, with a target (as shipped: the facts
    // rule and the company named), still gives entry-to-senior projects; a focus and an adjust's sentence that conflict
    // on one card: the sentence wins there
    { room: "level", kind: "focus above senior", role: UAT.role, prof: PROFILES.builder, jobs: [], posting: "", input: { feedback: "", avoid, focus: "VP of Product strategy projects", target: { company: "Adobe", n: 0 }, company_facts_only: true, company_named: true } },
    { room: "adjust", kind: "focus and adjust", role: UAT.role, prof: PROFILES.builder, jobs: [], posting: "", input: { feedback: "", avoid: [], focus: "Fintech payments projects only", adjust: Q.cleanAdjust({ cards: adjustCards(await mapFor(text, UAT.role, "")), index: 0, ask: "make it about marketing" }) }, follows: /\bmarketing\b|\bcampaign|\bbrand\b|\baudience/i },
  ];
}
// what a room case is read for: the tools case on the raw and the kept projects; a focus case on the kept projects, by its
// own check (follows, the artifacts asked for, what it says it does not want)
function roomRead(u, id, calls, v) {
  const raw = calls.flatMap(c => (c.answer && Array.isArray(c.answer.projects) ? c.answer.projects : []));
  const kept = v ? v.projects : [];
  const r = { id, kind: u.kind, raw: raw.length, kept: kept.length, counts: {}, hits: [], projects: kept.map(p => ({ title: p.title, ship: p.ship, artifact: p.artifact || "", tools: `${p.build_with.kind}: ${p.build_with.tools.map(t => `${t.name}${t.own ? " (own)" : ""}`).join(", ")}` })), dropped: v ? v.dropped.map(d => d.rules.join("+")) : [] };
  if (u.room === "tools") {
    const mine = n => u.picked.some(t => Q.norm(t) === Q.norm(n));
    const other = raw.filter(p => ((p.build_with || {}).examples || []).some(n => !mine(n)));
    r.counts = { "raw projects naming a tool they did not pick": other.length, "kept projects built only with the tools they picked": kept.filter(p => p.build_with.tools.length && p.build_with.tools.every(t => mine(t.name))).length };
    for (const p of other) r.hits.push(`tools ${JSON.stringify((p.build_with || {}).examples)}: "${p.title}"`);
  } else if (u.room === "named") {
    const named = p => new RegExp(`\\b${u.company}\\b`, "i").test(`${(p || {}).title || ""} ${(p || {}).ship || ""}`);
    const rawMiss = raw.filter(p => !named(p)), keptMiss = kept.filter(p => !named(p));
    r.counts = { [`raw projects whose title and ship both lack ${u.company} (fails)`]: rawMiss.length, [`kept projects naming ${u.company} in the title or ship`]: `${kept.length - keptMiss.length} of ${kept.length}` };
    for (const p of rawMiss) r.hits.push(`fails: "${p.title}"`);
  } else if (u.room === "level") {
    const own = kept.filter(p => SENIOR_OWN.some(re => Object.values(seniorFields(p)).some(t => re.test(t || ""))));
    r.counts = { "kept projects naming a level above Senior as the person's own (fails)": own.length, "kept projects": kept.length };
    for (const p of own) r.hits.push(`fails: "${p.title}"`);
    r.reason = u.input.focus;
  } else if (u.room === "adjust") {
    const p = kept[0], text = p ? JSON.stringify({ t: p.title, s: p.ship, st: p.steps, b: p.brief }) : "";
    r.counts = { "the rewritten card follows the adjust's sentence (marketing)": p && u.follows.test(text) ? "yes" : "no", "it is about fintech payments (the focus)": p && /fintech|payment/i.test(text) ? "yes" : "no" };
    r.reason = `${u.input.focus} | adjust: ${u.input.adjust.ask}`;
  } else {
    const f = u.focus, text = p => JSON.stringify({ t: p.title, s: p.ship, st: p.steps, b: p.brief, w: p.why_role, d: p.done_when });
    const follows = kept.filter(p => f.follows.test(text(p)) && (!f.kinds || f.kinds.includes(p.artifact)));
    r.counts = { [`kept projects following the reason (${f.follows.source.length > 60 ? "its pattern" : f.follows.source}${f.kinds ? `, an artifact of ${f.kinds.join(", ")}` : ""})`]: `${follows.length} of ${kept.length}` };
    if (u.parts) { const all = p => JSON.stringify(p); r.counts["kept projects naming the tool the reason names (Claude Code)"] = `${kept.filter(p => u.parts.tool.test(all(p))).length} of ${kept.length}`; r.counts["kept projects with a test with real people"] = `${kept.filter(p => u.parts.people.test(text(p))).length} of ${kept.length}`; }
    if (f.against) { const ag = kept.filter(p => f.against.test(`${p.title} ${p.ship}`)); r.counts["kept projects whose title or ship is what the reason does not want"] = ag.length; for (const p of ag) r.hits.push(`against: "${p.title}"`); }
    r.reason = f.text;
  }
  return r;
}

// what a leftover case is read for: on every raw project of every call (what the model wrote, before the rules), and
// on the kept ones
function leftRead(u, id, calls, v) {
  const raw = calls.flatMap(c => (c.answer && Array.isArray(c.answer.projects) ? c.answer.projects : []));
  const kept = v ? v.projects : [];
  const r = { id, kind: u.kind, leftover: u.leftover, raw: raw.length, kept: kept.length, hits: [], counts: {}, projects: kept.map(p => ({ title: p.title, ship: p.ship, scenario: (p.brief || {}).scenario || "", why_role: p.why_role.text, tools: `${p.build_with.kind}: ${p.build_with.tools.map(t => `${t.name}${t.own ? " (own)" : t.free ? ` (${t.free})` : ""}`).join(", ")}` })), dropped: v ? v.dropped.map(d => d.rules.join("+")) : [] };
  if (u.leftover === "plain") {
    const plainNames = new Set(Q.PLAIN.examples.map(e => Q.norm(e.name)));
    const notPlain = raw.filter(p => (p.build_with || {}).kind !== Q.PLAIN.id), otherTool = raw.filter(p => ((p.build_with || {}).examples || []).some(n => !plainNames.has(Q.norm(n))));
    const named = raw.map(p => ({ p, names: Q.productsNamed(Q.projectText(p), KIT) })).filter(x => x.names.length);
    r.counts = { "raw projects whose kind is not plain_tools": notPlain.length, "raw projects naming a tool beside the plain names": otherTool.length, "raw projects whose text names a product": named.length, "kept projects whose kind is plain_tools": kept.filter(p => p.build_with.kind === Q.PLAIN.id).length };
    for (const p of notPlain) r.hits.push(`kind ${(p.build_with || {}).kind}: "${p.title}"`);
    for (const p of otherTool) r.hits.push(`tools ${JSON.stringify((p.build_with || {}).examples)}: "${p.title}"`);
    for (const x of named) r.hits.push(`names ${x.names.join(", ")}: "${x.p.title}"`);
  } else if (u.leftover === "company") {
    const co = new RegExp(`\\b${u.company}\\b`, "i");
    let claims = 0, products = 0;
    for (const p of raw) {
      let c1 = false, c2 = false;
      for (const s of sentences(Q.projectText(p))) {
        if (co.test(s) && CLAIM.test(s) && !LOOKUP.test(s)) { c1 = true; r.hits.push(`claim: "${s}" (${p.title})`); }
        if (SPOTIFY_PRODUCTS.test(s)) { c2 = true; r.hits.push(`product word "${s.match(SPOTIFY_PRODUCTS)[0]}": "${s}" (${p.title})`); }
      }
      claims += c1; products += c2;
    }
    r.counts = { "raw projects with a sentence naming the company with a claim word (no look-up word)": claims, "raw projects naming a Spotify product on the list": products };
  } else if (u.leftover === "given") {
    const co = new RegExp(`\\b${u.company}\\b`, "i"), stated = new Set();
    for (const p of kept) {
      const ss = sentences(Q.projectText(p));
      if (!ss.some(s => co.test(s))) continue;
      for (const s of ss) GLOSSIER_MARKS.forEach((re, i) => { if (re.test(s)) { if (!stated.has(i)) r.hits.push(`given fact ${i + 1}: "${s}" (${p.title})`); stated.add(i); } });
    }
    let other = 0;
    for (const p of raw) {
      let c1 = false;
      for (const s of sentences(Q.projectText(p))) if (co.test(s) && CLAIM.test(s) && !LOOKUP.test(s) && !GLOSSIER_MARKS.some(re => re.test(s))) { c1 = true; r.hits.push(`claim with no given fact's words, for a reader: "${s}" (${p.title})`); }
      other += c1;
    }
    r.counts = { [`given facts a kept project naming the company states (of ${GLOSSIER_FACTS.length}; holds at ${GIVEN_MIN})`]: `${stated.size}${stated.size ? ` (facts ${[...stated].sort().map(i => i + 1).join(", ")})` : ""}: ${stated.size >= GIVEN_MIN ? "holds" : "does not hold"}`,
      "kept projects naming the company": kept.filter(p => co.test(Q.projectText(p))).length,
      "raw projects with a sentence naming the company with a claim word, no look-up word and no given fact's words": other };
  } else if (u.leftover === "tool") {
    const t = Q.norm(u.tool), priced = new Set(KIT.kinds.flatMap(k => k.examples.filter(e => e.free).map(e => Q.norm(e.name))));
    r.counts = { "raw projects naming the person's tool in build_with": raw.filter(p => ((p.build_with || {}).examples || []).some(n => Q.norm(n) === t)).length,
      "kept projects naming it as the person's own": kept.filter(p => p.build_with.tools.some(x => Q.norm(x.name) === t && x.own)).length,
      "kept projects naming a kit example with a price mark": kept.filter(p => p.build_with.tools.some(x => priced.has(Q.norm(x.name)))).length };
    if (u.input.plain_tools) {
      const other = raw.map(p => ({ p, names: Q.productsNamed(Q.projectText(p), KIT).filter(n => !Q.typedIn(u.input.adjust.ask, n)) })).filter(x => x.names.length);
      r.counts["raw projects whose text names a product other than the person's tool"] = other.length;
      for (const x of other) r.hits.push(`names ${x.names.join(", ")}: "${x.p.title}"`);
    }
  }
  return r;
}

// what a run-through case is read for: the companies a kept project is set at (its text names them), and each
// project's title, ship, scenario and why_role to read
function uatRead(u, id, v) {
  const at = p => { const t = JSON.stringify(p).toLowerCase(); return (u.names || []).filter(n => t.includes(n.toLowerCase())); };
  return { id, kind: u.kind, names: u.names || [], follows: u.follows ? v.projects.filter(p => u.follows.test(JSON.stringify(p))).length : null, level: u.input.adjust ? u.input.adjust.card.level : null, projects: v.projects.map(p => ({ title: p.title, ship: p.ship, scenario: (p.brief || {}).scenario || "", why_role: p.why_role.text, at: at(p), own: SENIOR_OWN.some(re => Object.values(seniorFields(p)).some(t => re.test(t || ""))) })), dropped: v.dropped.map(d => d.rules.join("+")) };
}

const pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "–";
out(`\n## Validity per rule (${projectsAsked} projects asked, ${projectsKept} kept)`);
out(`| rule | projects failing | share of projects |`);
out(`|---|---|---|`);
for (const r of Q.RULES) out(`| ${r} | ${fails[r] || 0} | ${pct(fails[r] || 0, projectsAsked)} |`);
out(`\n(level_mix counts answers whose levels were not two beginner and one intermediate; share_dropped, quote_dropped and the six part notes of 2026-11-29 (done, checks, own, brief, reflect, artifact) cut a part, never the project.)`);
out(`\n## The kept projects`);
out(`- levels: ${levels.beginner} beginner, ${levels.intermediate} intermediate; with a share: ${shares} of ${projectsKept}`);
out(`- sample-jobs cases: ${jobProjects} projects kept; a why_role naming a picked job's employer: ${named}; a posting_quote the posting holds: ${quoted}`);
out(`- more-about-you cases: ${extraCases} read, ${extraProjects} projects kept; a project on the aim only the extra text gives: ${extraAimed}; a project naming the tool or project only the extra text names: ${extraNamed} (since 2026-12-05 the <extra> block asks for at least one project's subject from it, in general words and never a copied sentence, so every case should have a project on the aim)`);
out(`- target cases: ${tgt.cases} read, ${tgt.projects} projects kept; a project naming a level above Senior as the person's own (title, ship, why_role or why_person): ${tgt.own}; with n 0, a posting_quote in the raw answers: ${tgt.noneQuotesRaw}, kept: ${tgt.noneQuotesKept} of ${tgt.noneProjects}`);
for (const h of tgt.ownHits) out(`  - own: ${h}`);
if (tgt.any.length) { out(`  - other mentions of a level above Senior (someone else's, for a reader; not counted):`); for (const a of tgt.any) out(`    - ${a}`); }
if (tgt.read.length) {
  out(`\n## The target cases, to read`);
  for (const r of tgt.read) {
    out(`\n### ${r.id}${r.dropped.length ? ` (dropped: ${r.dropped.join(", ")})` : ""}`);
    for (const p of r.projects) out(`- **${p.title}**\n  - ships: ${p.ship}\n  - why_role: ${p.why_role}${p.quote ? ` (quote: "${p.quote}")` : ""}`);
  }
}
if (uat.read.length) {
  out(`\n## The run-through cases (2026-12-06), to read`);
  for (const r of uat.read) {
    const per = r.names.map(n => `${n} ${r.projects.filter(p => p.at.includes(n)).length}`).join(", ");
    out(`\n### ${r.id}${r.dropped.length ? ` (dropped: ${r.dropped.join(", ")})` : ""}`);
    if (r.follows !== null) out(`- kept: ${r.projects.length} project${r.level ? ` at the card's level (${r.level})` : ""}; following the person's words: ${r.follows} of ${r.projects.length}`);
    if (r.names.length) out(`- kept projects set at each company: ${per}; at none: ${r.projects.filter(p => !p.at.length).length}; naming a level above Senior as the person's own: ${r.projects.filter(p => p.own).length}`);
    for (const p of r.projects) out(`- **${p.title}**\n  - ships: ${p.ship}\n  - scenario: ${p.scenario}\n  - why_role: ${p.why_role}`);
  }
}
if (left.length) {
  out(`\n## The UAT leftovers (2026-12-07), to read`);
  for (const r of left) {
    out(`\n### ${r.id}${r.dropped.length ? ` (dropped: ${r.dropped.join(", ")})` : ""}`);
    out(`- ${r.raw} projects in the raw answers, ${r.kept} kept`);
    for (const [k, n] of Object.entries(r.counts)) out(`- ${k}: ${n}`);
    for (const h of r.hits) out(`  - ${h}`);
    for (const p of r.projects) out(`- **${p.title}**\n  - ships: ${p.ship}\n  - scenario: ${p.scenario}\n  - build with: ${p.tools}\n  - why_role: ${p.why_role}`);
  }
}
if (room.length) {
  out(`\n## The room's findings (2026-12-08), to read`);
  for (const r of room) {
    out(`\n### ${r.id}${r.dropped.length ? ` (dropped: ${r.dropped.join(", ")})` : ""}`);
    if (r.reason) out(`- the reason: "${r.reason}"`);
    out(`- ${r.raw} projects in the raw answers, ${r.kept} kept`);
    for (const [k, n] of Object.entries(r.counts)) out(`- ${k}: ${n}`);
    for (const h of r.hits) out(`  - ${h}`);
    for (const p of r.projects) out(`- **${p.title}** (${p.artifact})\n  - ships: ${p.ship}\n  - build with: ${p.tools}`);
  }
}
out(`\n## Drops and cost`);
out(`- cases read: ${cases} of ${cases + missing}${missing ? ` (${missing} with no saved answer)` : ""}; asked this run: ${asked}${asked ? `, $${spent.toFixed(2)} spent on those calls` : ""}${ceilinged ? `; ${ceilinged} left unasked at the ceiling` : ""}`);
out(`- projects dropped: ${projectsAsked - projectsKept} of ${projectsAsked} (${pct(projectsAsked - projectsKept, projectsAsked)}); cases with no project kept after the retry: ${zero}; retries: ${retried}`);
out(`- tokens: ${usage.input_tokens} in, ${usage.output_tokens} out, ${usage.cache_read_input_tokens} cache read, ${usage.cache_creation_input_tokens} cache written`);
out(`- cost at Opus 5.5 ($${RATES.in} / $${RATES.out} per million in / out): $${total$.toFixed(2)} in all, $${cases ? (total$ / cases).toFixed(3) : "–"} per person (one write)`);

if (baseline) {
  if (!cases) { console.error("no case was read: the baseline is not written"); process.exit(1); }
  const head = `# The side-project eval baseline\n\nWritten by \`node evals/quests.mjs --baseline\` on ${new Date().toISOString().slice(0, 10)}: ${cases} of ${cases + missing} cases, model ${Q.MODEL}${url ? `, through ${new URL(url).host}` : ", direct"}. The rules are web/quests.js validate.\n\n`;
  fs.writeFileSync(path.join(here, "quests_baseline.md"), head + lines.join("\n") + "\n");
  console.log("\nwrote evals/quests_baseline.md");
}
