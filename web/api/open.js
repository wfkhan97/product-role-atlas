/* POST /api/open: the open flow's project writer (2026-11-11; the portfolio flow, 2026-11-27; behind
   CONFIG.OPEN_QUESTS_ENABLED with OPEN_TREE_ENABLED). A visitor with no session sends an email, their résumé text, the
   roles they picked (one field: the product, MBA or tech set) and the answers of the flow's steps; the function builds
   the map the way /api/tree does (web/apprentice.js over the bundled atlas; nothing is written), asks Claude Opus 5.5
   for three portfolio projects (two beginner, one intermediate) with the request and the rules of /api/quests
   (web/quests.js request and validate, web/api/quests.js write: one retry when nothing passed) and returns the ones
   that pass. "None of these" sends the same request again with `feedback` and `avoid`. The field the kit is read for
   is the built map's, never the request's. The browser keeps the projects (localStorage); nothing here stores a
   project, the résumé, the extra text about the person, the feedback or the email. The posting and the sample jobs go to the writer with the résumé
   (Quests.personBlock <jobs> and <posting>), so a project's why_role can speak to the job; nothing keeps them.

   No one is signed in, so the limits are the gate. Each is a small count in the private `maps` bucket under open/,
   a folder no person's policy reaches (pipeline/sql/2026-11-03_maps.sql: a person reads their own <uid>/ folder),
   written with the service role and counted before the call, since the call is the cost:
     open/email/<hash>.json   { date, n }   one address: OPEN_QUESTS_EMAIL_CAP writes a day (default 4: a first write
                                            and "none of these" rewrites)
     open/ip/<hash>.json      { date, n }   one network address: OPEN_QUESTS_IP_CAP a day (default 8)
     open/day.json            { date, n }   everyone: OPEN_QUESTS_DAILY_CAP a day (default 150)
   The hash is SHA-256, cut; the address is the email as typed, lowercased, never verified. Two requests at once can
   both pass a count: the caps bound the spend to the order of the cap, not to the unit. The key's own spend cap is
   the hard stop (PLAN.md).
   A write that gives the person nothing (422, 502, 504) gives back the address's and the network's count, so a
   failure never spends one of a person's four or a room's share (2026-11-29). The day's count stays: the call may
   have cost, and that count is the one that bounds the spend.

   Accounts for everyone (2026-12-02, CONFIG.ACCOUNTS_ENABLED, read from web/config.js): on, the flow sits behind the
   sign-in and so does this function. It answers 401 no_session without the bearer token of a session GoTrue knows
   (web/api/tree.js userOf), takes the address from the session (the body's email is not needed), and counts per
   person instead of per email and per network address:
     open/user/<hash of the uid>.json   { date, n }   one person: OPEN_QUESTS_USER_CAP writes a day (default: the email
                                                      cap's value, so the room's OPEN_QUESTS_EMAIL_CAP still holds)
     open/day.json                      { date, n }   everyone, as before
   A failed write gives the person's count back, as it gave the email's. Off, everything above is as it was.

     request   { email, text, roles: [role ids of one field, the first is the main role: "pmm", "product.pm",
                 "tech.software_engineer"], posting?: text (at most 20,000 characters: the sample jobs' text and a
                 pasted posting, web/jobs.js combinePosting),
                 jobs?: [{ title, company, role }] (the sample jobs picked, at most three, each role one of `roles`;
                 Quests.checkJobs: any other shape is 400 bad_jobs),
                 answers?: { tech, tools, own_tools, try_new, places, own_places, portfolio } (Quests.cleanAnswers),
                 feedback?: text (at most 600 characters), avoid?: [titles already shown, at most 6],
                 extras?: text (more about the person, typed or pasted under the resume on the front door's question
                 2, 2026-12-05; cleaned and held to Quests.LIMITS.extras as /api/quests holds its own, then the
                 writer's <extra>; absent or not text, "" as before) }
               The browser sends `extras` only while CONFIG.OPEN_EXTRAS_ENABLED is on and the box holds text; this
               function takes it whatever the flag says (the browser's flag is the switch).
                 target?: { company, n?, above? } (the front door's target, 2026-12-05, CONFIG.OPEN_TARGET_ENABLED:
                 the company aimed at, as plain text held to Quests.LIMITS.jobCompany; n, 0 to 3, how many of its
                 postings in reach the browser attached; above, only true, a job the person picked is above Senior.
                 Anything else in it is dropped, and an empty company drops the whole target; then the writer's
                 <target>, Quests.personBlock). Sent and taken as `extras` is: the browser's flag is the switch.
                 With OPEN_COMPANIES_ENABLED (2026-12-06): target.companies?: [{ company, n? }] (or names), up to three
                 with target.company first, cleaned alike, the same name once; the cleaned target keeps `companies`
                 only with two or more, so one company in either shape is the request of before.
                 With COMPANY_LOOKUP_ENABLED (2026-12-06): a target company with n 0 gets a web lookup here
                 (web/api/company.js factsFor: cached, 20 s at most), whose facts go to the writer as <company_facts>;
                 none found, a failure or the time running out is no block. Nothing new in the request.
                 role_label?: text (2026-12-06, OPEN_ROLE_LABEL_ENABLED: the person's own name for a role the atlas
                 lacks, the roles being the closest it has; free text of at most 80 characters with a letter in it;
                 the writer's <role_name> names the role so while the skills and postings stay the roles'). Off, or
                 the same as a role's label: nothing changes.
                 focus?: text (2026-12-08, OPEN_FOCUS_ENABLED: the person's own words on what they want, kept in the
                 browser from "These don't suit me" or the answers' sidebar and sent with every write and adjust until
                 changed; free text of at most 600 characters, the writer's first block, Quests.focusBlock). Off, or
                 none: nothing changes.
               A bare `tech` (a Quests.TECH id, the request before 2026-11-12) is still taken when `answers` has none.
                 mode?: "adjust", adjust?: { cards: [the cards held, 1 to 3: a project as returned here, or the map card
                 Quests.cardOf made of it], index: 0..cards.length-1, ask: the person's sentence (at most 600 characters,
                 free text) } ("Adjust this project", 2026-12-06, OPEN_ADJUST_ENABLED; off: 404 off). Everything else is
                 a write's body; feedback and avoid are not read. The writer gets the <adjust> block (Quests.adjustBlock)
                 and writes one project at the card's level; counted, capped and given back as a write.
     response  { ok: true, projects: [...], model, dropped }   (a project's shape: web/api/quests.js)
               adjust: { ok: true, project: { ...a project, id: "p<index + 1>" }, index, model, dropped } · 400
               bad_adjust | adjust_ask_required
               404 off · 403 cross_origin · 400 email_required | text_required | text_too_short | roles_required |
               too_many_roles | dup_role | unknown_role | mixed_fields | bad_jobs · 413 · 429 rate_limited { scope: "email" |
               "ip" | "day", or with accounts "user" | "day" } · 401 no_session (accounts on) · 422 no_valid ·
               503 not_configured · 502 upstream · 504 timeout
     GET       { ok: true, enabled, key, storage }

   The log line holds the model, the stop reasons, the token usage and the rule counts; never the request, the email,
   the feedback, the extra text, the target or a word of the answer. A request refused before any write (every 4xx above
   but 422, and 503) logs one line of its code and status alone (refuse: {"fn":"open","refused":"text_too_long","status":413}). */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Quests = require("../quests.js");
const { sameOrigin, send, readBody } = require("./infer.js");
const Tree = require("./tree.js");
const QuestsApi = require("./quests.js");
const Company = require("./company.js");

const WEB = path.join(__dirname, "..");
const BUCKET = "maps";
const LIMITS = { body: 200000, timeoutMs: 140000 };
const num = (v, d) => { const n = +v; return Number.isInteger(n) && n >= 0 ? n : d; };
const caps = (env = process.env) => ({ email: num(env.OPEN_QUESTS_EMAIL_CAP, 4), ip: num(env.OPEN_QUESTS_IP_CAP, 8), day: num(env.OPEN_QUESTS_DAILY_CAP, 150) });
// one person's writes a day with accounts on: its own variable, else the email cap's value (the room's setting holds)
const userCap = (env = process.env) => num(env.OPEN_QUESTS_USER_CAP, num(env.OPEN_QUESTS_EMAIL_CAP, 4));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const today = () => new Date().toISOString().slice(0, 10);
const hash = s => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 40);

// both flags, read from web/config.js like the project's address (one source: the browser reads the same file)
function enabled(file = path.join(WEB, "config.js")) {
  try { const t = fs.readFileSync(file, "utf8"); return /\bOPEN_TREE_ENABLED:\s*true\b/.test(t) && /\bOPEN_QUESTS_ENABLED:\s*true\b/.test(t); } catch { return false; }
}

// The server's own switches for the changes of 2026-12-06, read from web/config.js like the two above (one source: the
// browser mirrors the same names). A name the file does not hold is off, and off is the request of before, byte for byte:
//   OPEN_COMPANIES_ENABLED    target.companies (up to three) is read; off, only target.company
//   OPEN_ADJUST_ENABLED       mode "adjust" (rewrite one card) is served; off, 404 off
//   COMPANY_LOOKUP_ENABLED    a target company with n 0 gets a web lookup (web/api/company.js); off, none
//   OPEN_ROLE_LABEL_ENABLED   role_label (the person's own name for the role) is read; off, dropped
// and of 2026-12-07, each a switch the writer's request reads (Quests.personBlock, Quests.checkProject):
//   OPEN_PLAIN_TOOLS_ENABLED    a person who tapped no kind, typed no tool and is not open to a new one gets the plain
//                               kind alone (a browser, a document, a spreadsheet, pen and paper); off, any kind
//   OPEN_COMPANY_FACTS_ENABLED  a company named in <target> carries the rule: the request's facts used freely and by
//                               name, nothing recent about it that the request does not give
//   OPEN_ADJUST_TOOL_ENABLED    a tool named in an adjust's sentence is kept as the person wrote it
// and of 2026-12-08 (the room's findings):
//   OPEN_TOOLS_NO_ANSWER_ENABLED  a person who named or tapped tools and left "open to a new tool" unanswered is held
//                                 to those tools, as a "no" is (Quests.noAnswerIsNo); off, an unanswered question
//   OPEN_FOCUS_ENABLED            `focus` (the person's own words on what they want, at most 600 characters) is read and
//                                 goes first in the writer's request (Quests.focusBlock); off, or none, dropped
//   OPEN_COMPANY_NAMED_ENABLED    with a target company, <target> ends on the rule that every project names it (or one
//                                 of them) in its title or ship line, which states nothing about it; off, as before
// and of 2026-12-08 (the focus's parts, shipped off):
//   OPEN_FOCUS_PARTS_ENABLED      with a focus, its block carries one more line (Quests.FOCUS_PARTS_LINE): a tool, a test
//                                 with real people or a kind of thing the words name applies to every project, and a
//                                 project that cannot meet one says so in "why_person"; off, or no focus, as before
const FLAG_NAMES = { companies: "OPEN_COMPANIES_ENABLED", adjust: "OPEN_ADJUST_ENABLED", lookup: "COMPANY_LOOKUP_ENABLED", roleLabel: "OPEN_ROLE_LABEL_ENABLED",
  plain: "OPEN_PLAIN_TOOLS_ENABLED", companyFacts: "OPEN_COMPANY_FACTS_ENABLED", adjustTool: "OPEN_ADJUST_TOOL_ENABLED", toolsNo: "OPEN_TOOLS_NO_ANSWER_ENABLED", focus: "OPEN_FOCUS_ENABLED", companyNamed: "OPEN_COMPANY_NAMED_ENABLED", focusParts: "OPEN_FOCUS_PARTS_ENABLED" };
function flags(file = path.join(WEB, "config.js")) {
  let t = ""; try { t = fs.readFileSync(file, "utf8"); } catch { t = ""; }
  return Object.fromEntries(Object.entries(FLAG_NAMES).map(([k, name]) => [k, new RegExp(`^\\s*${name}:\\s*true\\b`, "m").test(t)]));
}
const OFF = Object.freeze({ companies: false, adjust: false, lookup: false, roleLabel: false, plain: false, companyFacts: false, adjustTool: false, toolsNo: false, focus: false, companyNamed: false, focusParts: false });
// the writer's switches of 2026-12-07 as the request's input carries them: only those on, so all off adds no key
const writerSwitches = fl => ({ ...(fl.plain ? { plain_tools: true } : {}), ...(fl.companyFacts ? { company_facts_only: true } : {}), ...(fl.adjustTool ? { adjust_tool: true } : {}), ...(fl.companyNamed ? { company_named: true } : {}), ...(fl.focusParts ? { focus_parts: true } : {}) });

// ---------- the request ----------
// the answers of the open flow's steps, cleaned as /api/quests cleans them; `tech` alone from an older page
function answersOf(b, kit) {
  const a = b.answers && typeof b.answers === "object" && !Array.isArray(b.answers) ? { ...b.answers } : {};
  if (a.tech == null) a.tech = b.tech;
  return Quests.cleanAnswers(a, kit);
}
// `sessionEmail`: with accounts on, the session's address stands in for the body's (none is required)
function checkInput(body, kit, sessionEmail, fl = OFF) {
  const b = body && typeof body === "object" ? body : null;
  const email = sessionEmail != null ? String(sessionEmail).trim().toLowerCase() : b && typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (sessionEmail == null && (!EMAIL_RE.test(email) || email.length > 320)) return { error: "email_required", status: 400 };
  const t = Tree.checkInput(b); if (t.error) return t;
  const j = Quests.checkJobs(b.jobs, t.roles); if (j.error) return { error: j.error, status: 400 };
  // more about the person (2026-12-05): cleaned exactly as /api/quests cleans its extras; none is ""
  const extras = Quests.clipExtras([typeof b.extras === "string" ? b.extras : ""], Quests.LIMITS.extras).text;
  // the target (2026-12-05): kept only when it names a company; absent, the input is as before
  const target = targetOf(b.target, fl);
  // the person's own name for the role (2026-12-06, OPEN_ROLE_LABEL_ENABLED): kept only with the switch on and a name
  const roleLabel = fl.roleLabel ? Quests.roleLabelOf(b.role_label) : "";
  // no answer to "open to a new tool" is a no for a person who picked tools (OPEN_TOOLS_NO_ANSWER_ENABLED, 2026-12-08)
  const answers = fl.toolsNo ? Quests.noAnswerIsNo(answersOf(b, kit)) : answersOf(b, kit);
  // the person's focus (OPEN_FOCUS_ENABLED, 2026-12-08): kept only with the switch on and words in it
  const focus = fl.focus ? Quests.freeText(b.focus, Quests.LIMITS.feedback) : "";
  return { email, text: t.text, roles: t.roles, posting: t.posting, jobs: j.jobs, answers, ...Quests.cleanAsk(b), extras, ...(target ? { target } : {}), ...(roleLabel ? { role_label: roleLabel } : {}), ...(focus ? { focus } : {}) };
}
// the target as the writer reads it: the company cleaned as a job's company is (Quests.checkJobs), n a whole number
// 0..3, above only true; any other key or value dropped; null without a company.
// With `companies` on (2026-12-06): target.companies, an array of { company, n? } (or names), is read too; the list is
// the company first, then the others, cleaned alike, the same name once, three at most. The first is `company` (and
// its n); `companies` is kept only with two or more, so one company in either shape is the target of before.
const nOf = v => Number.isInteger(v) && v >= 0 && v <= 3 ? v : undefined;
function targetOf(x, { companies = false } = {}) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const cap = Quests.LIMITS.jobCompany, all = [];
  const add = (name, n) => { const company = Quests.freeText(name, cap); if (company && all.length < Quests.LIMITS.companies && !all.some(c => Quests.norm(c.company) === Quests.norm(company))) all.push({ company, n }); };
  add(x.company, nOf(x.n));
  if (companies && Array.isArray(x.companies)) for (const c of x.companies.slice(0, 10)) {
    if (typeof c === "string") add(c, undefined);
    else if (c && typeof c === "object" && !Array.isArray(c)) add(c.company, nOf(c.n));
  }
  if (!all.length) return null;
  const one = c => ({ company: c.company, ...(c.n !== undefined ? { n: c.n } : {}) });
  return { ...one(all[0]), ...(x.above === true ? { above: true } : {}), ...(all.length > 1 ? { companies: all.map(one) } : {}) };
}
// the target's companies, one or more: [{ company, n? }]
const companiesOf = t => !t ? [] : Array.isArray(t.companies) && t.companies.length ? t.companies : [{ company: t.company, ...(t.n !== undefined ? { n: t.n } : {}) }];
// the caller's network address as the platform reports it (Vercel sets both headers); "unknown" shares one count
function ipOf(req) {
  const h = req.headers || {};
  return String(h["x-real-ip"] || String(h["x-forwarded-for"] || "").split(",")[0] || "").trim() || "unknown";
}

// ---------- the counts (service role, open/) ----------
async function readCount(name, { fetchImpl = fetch, cfg, key, signal } = {}) {
  const r = await fetchImpl(`${cfg.url}/storage/v1/object/${BUCKET}/open/${name}`, { headers: Tree.serviceHeaders(key), signal });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw Object.assign(new Error(`storage ${r.status}`), { status: r.status });
  try { return await r.json(); } catch { return null; }
}
async function writeCount(name, obj, { fetchImpl = fetch, cfg, key, signal } = {}) {
  const r = await fetchImpl(`${cfg.url}/storage/v1/object/${BUCKET}/open/${name}`, { method: "POST", signal, headers: { ...Tree.serviceHeaders(key), "content-type": "application/json", "x-upsert": "true" }, body: JSON.stringify(obj) });
  if (!r.ok) throw Object.assign(new Error(`storage ${r.status}`), { status: r.status });
  return true;
}
// The counts one request is held to, as [scope, object name]: the person's and the day's with accounts on (`uid`),
// else the email's, the network address's and the day's. The day's is always last.
function scopes({ email, ip, uid }) {
  if (uid) return [["user", `user/${hash(uid)}.json`], ["day", "day.json"]];
  return [["email", `email/${hash(email)}.json`], ["ip", `ip/${hash(ip)}.json`], ["day", "day.json"]];
}
// The counts for one request: the first that is full names its scope; none full, every one goes up by one.
async function count(who, day, cap, io) {
  const names = scopes(who);
  const held = await Promise.all(names.map(([, n]) => readCount(n, io)));
  const full = names.findIndex(([scope], i) => Quests.dayCount(held[i], day) >= cap[scope]);
  if (full >= 0) return { limited: names[full][0] };
  await Promise.all(names.map(([, n], i) => writeCount(n, Quests.bump(held[i], day), io)));
  return { limited: null };
}

// A write that failed: every count but the day's goes back down by one (the person's, or the email's and the network
// address's). Its own short timeout (the request's signal may be the one that ran out) and never an error of its own.
async function refund(who, day, io) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000), o = { ...io, signal: ctl.signal };
  try {
    await Promise.all(scopes(who).filter(([scope]) => scope !== "day").map(([, n]) => n).map(async n => {
      const held = await readCount(n, o), k = Quests.dayCount(held, day);
      if (k > 0) await writeCount(n, { date: day, n: k - 1 }, o);
    }));
    return true;
  } catch (e) { console.error("open refund failed:", e.status || e.name); return false; }
  finally { clearTimeout(t); }
}

// A request refused before any write (2026-12-08): one log line of the code and the status alone, never the request,
// the email, the scope or any text, so a run of refusals shows in the function's log (the workshop of 2026-12-07 saw 31
// failure screens and no line). `extra` goes to the answer only (the 429's scope).
function refuse(res, status, error, extra) {
  console.log(JSON.stringify({ fn: "open", refused: String(error), status }));
  return send(res, status, { error, ...(extra || {}) });
}

async function handler(req, res, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch, cfg = deps.cfg || Tree.siteConfig();
  const key = deps.key != null ? deps.key : process.env.CATALOG_SERVICE_ROLE_KEY || "";
  const apiKey = deps.apiKey != null ? deps.apiKey : process.env.ANTHROPIC_API_KEY || "";
  const on = deps.enabled != null ? deps.enabled : enabled();
  const kit = deps.kit || QuestsApi.theKit(), cap = { user: userCap(), ...(deps.caps || caps()) };
  const accounts = deps.accounts != null ? deps.accounts : Tree.accountsOn();
  const fl = { ...OFF, ...(deps.flags || flags()) };
  if (req.method === "GET") {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
    try { return send(res, 200, { ok: true, enabled: on, key: !!apiKey, storage: await Tree.probeStorage({ fetchImpl, cfg, key, signal: ctl.signal }) }); } finally { clearTimeout(t); }
  }
  if (req.method !== "POST") { res.setHeader("allow", "GET, POST"); return refuse(res, 405, "method_not_allowed"); }
  if (!on) return refuse(res, 404, "off");
  if (!sameOrigin(req)) return refuse(res, 403, "cross_origin");
  if (+((req.headers || {})["content-length"] || 0) > LIMITS.body) return refuse(res, 413, "body_too_large");
  if (!key || !apiKey) return refuse(res, 503, "not_configured");
  // with accounts on, the caller is a session GoTrue knows, or nothing runs and nothing counts
  let user = null;
  if (accounts) {
    const ctl0 = new AbortController(), t0 = setTimeout(() => ctl0.abort(), 8000);
    try { user = await Tree.sessionUser(req, { fetchImpl, cfg, signal: ctl0.signal }); }
    catch (e) { console.error("open session check failed:", e.name === "AbortError" ? "timeout" : e.status || e.message); return send(res, 502, { error: "upstream" }); }
    finally { clearTimeout(t0); }
    if (!user) return refuse(res, 401, "no_session");
  }
  let raw; try { raw = await readBody(req); } catch (e) { return refuse(res, e.status || 400, e.status === 413 ? "body_too_large" : "bad_json"); }
  // "Adjust this project" (2026-12-06): mode "adjust", served only with OPEN_ADJUST_ENABLED; any other mode is a write
  const adjusting = !!raw && typeof raw === "object" && raw.mode === "adjust";
  if (adjusting && !fl.adjust) return refuse(res, 404, "off");
  const input = checkInput(raw, kit, user ? user.email || "" : null, fl); if (input.error) return refuse(res, input.status, input.error);
  const adjust = adjusting ? Quests.cleanAdjust(raw.adjust) : null;
  if (adjust && adjust.error) return refuse(res, 400, adjust.error);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), LIMITS.timeoutMs);
  const io = { fetchImpl, cfg, key, signal: ctl.signal };
  const t0 = Date.now();
  let counted = null;
  try {
    // the map first: a request the atlas refuses (an unknown role, two fields) costs nothing and counts for nothing
    let built;
    try { built = await Tree.buildMap(input, { A: deps.A }); }
    catch (e) { if (e.code) return refuse(res, 400, e.code); throw e; }
    const who = user ? { uid: user.uid } : { email: input.email, ip: ipOf(req) }, day = today();
    const c = await count(who, day, cap, io);
    if (c.limited) return refuse(res, 429, "rate_limited", { scope: c.limited });
    counted = { who, day };
    // the company lookup (2026-12-06, COMPANY_LOOKUP_ENABLED): the target's companies with n 0 (the browser read their
    // postings and none was in reach), after the count and before the writer, 20 s at most, cached for everyone;
    // nothing found, a failure or the time running out is no facts and the write goes ahead as before
    let facts = [];
    if (fl.lookup && input.target) {
      const want = companiesOf(input.target).filter(c => c.n === 0).map(c => c.company);
      if (want.length) {
        const lk = await (deps.lookup || Company.factsFor)(want, { apiKey, fetchImpl, cfg, key, signal: ctl.signal, timeoutMs: deps.lookupMs });
        facts = lk.facts || [];
        console.log(JSON.stringify({ fn: "company", ...lk.stats, kept: facts.length }));
      }
    }
    const writeIn = { map: built.map, resume: input.text, extras: input.extras, answers: input.answers, feedback: input.feedback, avoid: input.avoid, jobs: input.jobs, posting: input.posting, ...(input.target ? { target: input.target } : {}), ...(facts.length ? { facts } : {}), ...(input.role_label ? { role_label: input.role_label } : {}), ...(input.focus ? { focus: input.focus } : {}), ...writerSwitches(fl), kit, standards: deps.standards !== undefined ? deps.standards : QuestsApi.standards() };
    if (adjust) {
      // one card: no "none of these" parts (the other cards' titles ride in <adjust>), the same caps and refund
      const one = await QuestsApi.rewriteOne({ ...writeIn, feedback: "", avoid: [], adjust }, { apiKey, fetchImpl, signal: ctl.signal, call: deps.call });
      console.log(JSON.stringify({ fn: "open", mode: "adjust", model: one.model, stops: one.stops, calls: one.calls, usage: one.usage, kept: one.project ? 1 : 0, dropped: one.dropped.map(d => d.rules), ms: Date.now() - t0 }));
      if (!one.project) { await refund(counted.who, counted.day, io); return send(res, 422, { error: "no_valid" }); }
      return send(res, 200, { ok: true, project: { ...one.project, id: `p${adjust.index + 1}` }, index: adjust.index, model: one.model, dropped: one.dropped.map(d => d.rules) });
    }
    const out = await QuestsApi.write(writeIn, { apiKey, fetchImpl, signal: ctl.signal, call: deps.call });
    console.log(JSON.stringify({ fn: "open", model: out.model, stops: out.stops, calls: out.calls, usage: out.usage, kept: out.projects.length, dropped: out.dropped.map(d => d.rules), ms: Date.now() - t0 }));
    if (!out.projects.length) { await refund(counted.who, counted.day, io); return send(res, 422, { error: "no_valid" }); }
    return send(res, 200, { ok: true, projects: out.projects, model: out.model, dropped: out.dropped.map(d => d.rules) });
  } catch (e) {
    console.error("open failed:", e.name === "AbortError" ? "timeout" : e.status || e.message);   // never the request
    if (counted) await refund(counted.who, counted.day, io);
    return send(res, e.name === "AbortError" ? 504 : 502, { error: e.name === "AbortError" ? "timeout" : "upstream" });
  } finally { clearTimeout(timer); }
}

module.exports = handler;
Object.assign(module.exports, { LIMITS, FLAG_NAMES, refuse, OFF, writerSwitches, flags, caps, userCap, enabled, answersOf, checkInput, targetOf, companiesOf, ipOf, hash, scopes, readCount, writeCount, count, refund, handler });
