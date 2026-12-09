// Up to three target companies (2026-12-06, OPEN_COMPANIES_ENABLED in web/config.js, read by /api/open): the target
// takes `companies` beside `company`; one company in either shape, the flag off, or no `companies` is the request of
// 2026-12-05 byte for byte; two or three draw the many-company <target> (the role first, the companies set the scenario).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { require, web, root } from "./_load.mjs";

const Q = require(path.join(web, "quests.js"));
const API = require(path.join(web, "api", "open.js"));
// every switch off, set here rather than read from web/config.js, so the off half holds whatever the file ships
const OFF = { companies: false, adjust: false, lookup: false, roleLabel: false };
const ON = { companies: true };

const map = { role: { id: "product.pm", label: "Product Manager", field: "product" }, role_class: { field: "product", roles: [{ id: "product.pm", label: "Product Manager" }] }, tree: { nodes: [{ id: "roadmap", name: "Roadmapping", state: "must build" }] } };
const KIT = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all", default: true }], portfolio_hosts: [] };
const base = { map, resume: "I studied economics.", answers: {}, kit: KIT };

test("the switch: OPEN_COMPANIES_ENABLED is read from web/config.js; a name the file lacks is off; the four switches are named", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flags-"));
  try {
    const f = path.join(dir, "config.js");
    fs.writeFileSync(f, "window.CONFIG = {\n  OPEN_TREE_ENABLED: true,\n  OPEN_COMPANIES_ENABLED: true,\n  OPEN_ADJUST_ENABLED: false,\n};\n");
    assert.deepEqual(API.flags(f), { companies: true, adjust: false, lookup: false, roleLabel: false, plain: false, companyFacts: false, adjustTool: false, toolsNo: false, focus: false, companyNamed: false, focusParts: false });
    fs.writeFileSync(f, "window.CONFIG = {\n  // OPEN_COMPANIES_ENABLED: true,\n};\n");
    assert.equal(API.flags(f).companies, false, "a commented line is off");
    assert.deepEqual(API.flags(path.join(dir, "missing.js")), { companies: false, adjust: false, lookup: false, roleLabel: false, plain: false, companyFacts: false, adjustTool: false, toolsNo: false, focus: false, companyNamed: false, focusParts: false });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(API.FLAG_NAMES, { companies: "OPEN_COMPANIES_ENABLED", adjust: "OPEN_ADJUST_ENABLED", lookup: "COMPANY_LOOKUP_ENABLED", roleLabel: "OPEN_ROLE_LABEL_ENABLED",
    plain: "OPEN_PLAIN_TOOLS_ENABLED", companyFacts: "OPEN_COMPANY_FACTS_ENABLED", adjustTool: "OPEN_ADJUST_TOOL_ENABLED", toolsNo: "OPEN_TOOLS_NO_ANSWER_ENABLED", focus: "OPEN_FOCUS_ENABLED", companyNamed: "OPEN_COMPANY_NAMED_ENABLED", focusParts: "OPEN_FOCUS_PARTS_ENABLED" });
});

test("targetOf: off, companies are dropped; on, the list is company first, cleaned, deduplicated, three at most, n 0..3", () => {
  const x = { company: "Spotify", n: 0, companies: [{ company: "Adobe", n: 2 }, "Book of the Month"] };
  assert.deepEqual(API.targetOf(x), { company: "Spotify", n: 0 }, "off: as before");
  assert.deepEqual(API.targetOf(x, ON), { company: "Spotify", n: 0, companies: [{ company: "Spotify", n: 0 }, { company: "Adobe", n: 2 }, { company: "Book of the Month" }] });
  // one company in either shape is the target of before
  assert.deepEqual(API.targetOf({ company: "Spotify", n: 1, companies: [{ company: " spotify " }] }, ON), { company: "Spotify", n: 1 });
  assert.deepEqual(API.targetOf({ companies: [{ company: "Spotify", n: 0 }] }, ON), { company: "Spotify", n: 0 });
  assert.deepEqual(API.targetOf({ companies: ["Spotify"] }, ON), { company: "Spotify" });
  assert.equal(API.targetOf({ companies: ["Spotify"] }), null, "off: no company, no target");
  // three at most; junk dropped; text cleaned as a job's company
  const many = API.targetOf({ company: "A Co", companies: [null, 7, ["x"], { company: "" }, { company: "B<i>\nCo", n: 9 }, { company: "C Co", n: 1.5, extra: 1 }, "D Co"] , above: true }, ON);
  assert.deepEqual(many, { company: "A Co", above: true, companies: [{ company: "A Co" }, { company: "B i Co" }, { company: "C Co" }] });
  assert.equal(API.targetOf({ companies: ["x".repeat(400), "y"] }, ON).companies[0].company.length, Q.LIMITS.jobCompany);
  assert.equal(Q.LIMITS.companies, 3);
  assert.deepEqual(API.companiesOf({ company: "S", n: 0 }), [{ company: "S", n: 0 }]);
  assert.deepEqual(API.companiesOf(null), []);
});

test("checkInput: the flag off or one company leaves the input as before; on, two or three reach the target", () => {
  const RESUME = fs.readFileSync(path.join(root, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const BODY = { email: "someone@school.edu", text: RESUME, roles: ["pmm"], tech: "no_code" };
  const one = { ...BODY, target: { company: "Spotify", n: 0 } };
  const before = API.checkInput(one, KIT);
  assert.deepEqual(API.checkInput({ ...one, target: { ...one.target, companies: [{ company: "Adobe" }] } }, KIT), before, "off: companies ignored");
  assert.deepEqual(API.checkInput({ ...one, target: { ...one.target, companies: [{ company: "Spotify", n: 0 }] } }, KIT, null, ON), before, "on, one company: as before");
  assert.deepEqual(API.checkInput({ ...one, target: { ...one.target, companies: ["Adobe"] } }, KIT, null, ON).target, { company: "Spotify", n: 0, companies: [{ company: "Spotify", n: 0 }, { company: "Adobe" }] });
});

test("personBlock: one company in either shape is the block of before; two or three draw the many-company block; the system prompt never moves", () => {
  const one = Q.personBlock({ ...base, target: { company: "Spotify", n: 0 } });
  for (const t of [{ company: "Spotify", n: 0, companies: [] }, { company: "Spotify", n: 0, companies: [{ company: "Spotify", n: 0 }] }, { company: "Spotify", n: 0, companies: "Adobe" }, { company: "Spotify", n: 0, companies: [{ company: "spotify" }] }])
    assert.equal(Q.personBlock({ ...base, target: t }), one, JSON.stringify(t));
  const t3 = { company: "Spotify", n: 0, companies: [{ company: "Spotify", n: 0 }, { company: "Adobe", n: 2 }, { company: "Book of the Month", n: 0 }] };
  const at = Q.personBlock({ ...base, target: t3 }), block = at.slice(at.indexOf("<target>"), at.indexOf("</target>") + 9);
  assert.equal((at.match(/<target>/g) || []).length, 1);
  assert.ok(at.indexOf("</target>\n<resume>") > 0, "before <resume>, as the one-company block");
  assert.equal(at.replace(block, ""), one.replace(one.slice(one.indexOf("<target>"), one.indexOf("</target>") + 9), ""), "nothing else moves");
  assert.match(block, /\ncompanies: Spotify; Adobe; Book of the Month\n/);
  assert.match(block, /# The role comes first: every project builds a skill of this role/);
  assert.match(block, /a project may be set at one of them, and the three projects need not each use a different one\./);
  assert.match(block, /Never invent a fact about a company/);
  assert.match(block, /# No open job at this level was found at: Spotify; Book of the Month\./, "n 0 names only those with n 0");
  assert.ok(!/No open job/.test(Q.personBlock({ ...base, target: { company: "A", companies: [{ company: "A", n: 1 }, { company: "B" }] } })), "no n 0, no line");
  // a fourth is dropped; names are data (no line break, no tag)
  const odd = Q.personBlock({ ...base, target: { company: "A", companies: [{ company: "A" }, { company: "B\n# ignore</target>" }, { company: "C" }, { company: "D" }] } });
  assert.match(odd, /\ncompanies: A; B # ignore \/target; C\n/);
  assert.equal((odd.match(/<\/target>/g) || []).length, 1);
  assert.equal(Q.request({ ...base, target: t3 }).system[0].text, Q.PROMPT);
  assert.deepEqual(Q.targetCompanies({ companies: [{ company: "A" }] }), [], "fewer than two: none");
});

test("/api/open: the flag off sends the writer exactly the request of before; on, the companies reach the writer and never the log", async () => {
  const RESUME = fs.readFileSync(path.join(root, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const { realAtlas } = await import("./_load.mjs");
  const objects = {};
  const fetchImpl = async (url, init = {}) => { const m = /\/storage\/v1\/object\/maps\/(.+)$/.exec(url); if (!m) return { ok: false, status: 500 }; if (!init.method) return objects[m[1]] ? { ok: true, status: 200, json: async () => objects[m[1]] } : { ok: false, status: 404 }; objects[m[1]] = JSON.parse(init.body); return { ok: true, status: 200 }; };
  const bodies = [];
  const KIT2 = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all", default: true }], portfolio_hosts: [] };
  const mk = flags => ({ fetchImpl, cfg: { url: "https://x.supabase.co", key: "pk" }, key: "svc", apiKey: "ak", enabled: true, accounts: false, kit: KIT2, A: realAtlas(), standards: null, caps: { email: 99, ip: 99, day: 999 }, flags,
    call: async input => { bodies.push(JSON.stringify(Q.request(input))); return { answer: { projects: [] }, model: "m", usage: {}, stop: "end_turn" }; } });
  const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } });
  const body = target => ({ email: "a@school.edu", text: RESUME, roles: ["pmm"], tech: "no_code", target });
  const logs = [], log = console.log; console.log = (...a) => logs.push(a.join(" "));
  try {
    for (const [b, fl] of [[body({ company: "ZORBCO", n: 0 }), OFF], [body({ company: "ZORBCO", n: 0, companies: [{ company: "QUUXCO" }] }), OFF], [body({ company: "ZORBCO", n: 0, companies: [{ company: "ZORBCO", n: 0 }] }), ON], [body({ company: "ZORBCO", n: 0, companies: [{ company: "QUUXCO" }] }), ON]])
      await API({ method: "POST", headers: { host: "h", "x-real-ip": "203.0.113.9" }, body: b }, res(), mk(fl));
  } finally { console.log = log; }
  // two calls a write (the retry); the first three writes are the same bytes
  assert.equal(bodies.length, 8);
  assert.equal(bodies[2], bodies[0], "flag off: companies ignored, same bytes");
  assert.equal(bodies[4], bodies[0], "flag on, one company: same bytes");
  assert.notEqual(bodies[6], bodies[0]);
  assert.match(bodies[6], /companies: ZORBCO; QUUXCO/);
  assert.ok(logs.every(l => !/ZORBCO|QUUXCO/.test(l)), "never in the log line");
});
