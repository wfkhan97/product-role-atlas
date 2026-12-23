// web/app.js OpenFlow: the pure part of the open form (#/map/find/<step>, 2026-11-12), one question per screen for a
// visitor with no session. The steps with the build quests on and off, the answers as a reload reads them back, what a
// step lacks (so Next says it instead of staying grey), the step a reload may land on, the role the fit screen's link
// names; and the form's words: it finds projects for a portfolio, never "Build my tree".
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web, readJson } from "./_load.mjs";

const { OpenFlow } = require(path.join(web, "app.js"));
const Copy = require(path.join(web, "copy.js"));
const src = fs.readFileSync(path.join(web, "app.js"), "utf8");

test("the steps: roles, résumé, how technical, tools, share, email with the build quests on; roles, résumé, email with them off", () => {
  assert.deepEqual(OpenFlow.steps(true), ["roles", "resume", "tech", "tools", "share", "email"]);
  assert.deepEqual(OpenFlow.steps(false), ["roles", "resume", "email"], "c to e only steer the model");
  assert.equal(OpenFlow.steps(true).at(-1), "email", "the email comes last");
  assert.equal(OpenFlow.step("accounts"), "share", "the old step's address lands on the share step");
  assert.equal(OpenFlow.step("tools"), "tools");
});

test("clean: a stored value as the form reads it; anything else is dropped", () => {
  const empty = { roles: [], tech: null, tools: {}, own_tools: "", try_new: null, places: null, own_places: "", portfolio: { has: null, host: null, note: "" }, email: "", posting: "", jobs: [] };
  for (const v of [null, undefined, "x", 3, [], { roles: "pmm" }]) assert.deepEqual(OpenFlow.clean(v), empty, JSON.stringify(v));
  const c = OpenFlow.clean({ roles: ["pmm", "pmm", "", 4, "bd", "cs", "x", "y"], tech: "no_code", tools: { design_decks: "use", research: "learn", x: 1 }, accounts: { github: "have" }, email: "a@b.co", posting: 7,
    own_tools: "PowerPoint", try_new: "yes", places: ["linkedin", "linkedin", 3, "x"], own_places: "Substack", portfolio: { has: true, host: "notion", note: "me.com" } });
  assert.deepEqual(c.roles, ["pmm", "bd", "cs", "x"], "no repeat, no blank, four at most");
  assert.equal(c.tech, "no_code");
  assert.deepEqual(c.tools, { design_decks: "use" }, "a kind is tapped or not: only `use` stays");
  assert.ok(!("accounts" in c), "the accounts answer is gone");
  assert.deepEqual([c.email, c.posting, c.own_tools, c.try_new, c.places, c.own_places], ["a@b.co", "", "PowerPoint", null, ["linkedin", "x"], "Substack"]);
  assert.deepEqual(c.portfolio, { has: true, host: "notion", note: "me.com" });
  assert.equal(OpenFlow.clean({ tech: "hacker" }).tech, null, "a tech outside the four answers");
  assert.deepEqual(Object.keys(Copy.map.flow.tech.options), ["no_code", "ai_tools", "read_code", "write_code"]);
  assert.equal(OpenFlow.clean({ posting: "x".repeat(30000) }).posting.length, 20000);
  assert.equal(OpenFlow.clean({ own_tools: "x".repeat(400), own_places: "y".repeat(400), portfolio: { note: "z".repeat(400) } }).own_tools.length, 300);
  assert.equal(OpenFlow.clean({ own_places: "y".repeat(400) }).own_places.length, 200);
  assert.equal(OpenFlow.clean({ portfolio: { note: "z".repeat(400) } }).portfolio.note.length, 120);
  assert.deepEqual(OpenFlow.clean({ places: [] }).places, [], "a person who untapped every place");
});

test("clean and migrate: the sample jobs are posting ids (three at most, no repeat), never their text", () => {
  assert.deepEqual(OpenFlow.clean({ jobs: ["p12", "p12", "m7", "t3", "p9"] }).jobs, ["p12", "m7", "t3"], "no repeat, three at most");
  assert.deepEqual(OpenFlow.clean({ jobs: ["x12", "", 4, { id: "p1" }, "p1 ", "p1"] }).jobs, ["p1"], "only an id of the postings file");
  assert.deepEqual(OpenFlow.clean({ jobs: "p1" }).jobs, []);
  assert.deepEqual(OpenFlow.migrate({ roles: ["pmm"], jobs: ["p1", "m2"] }).reset, [], "a good list is kept");
  for (const bad of [["p1", "p1"], ["p1", "p2", "p3", "p4"], ["Stripe PM"], "p1", [{ title: "PM" }]]) {
    const m = OpenFlow.migrate({ roles: ["pmm"], jobs: bad });
    assert.ok(m.reset.includes("jobs"), JSON.stringify(bad));
    assert.ok(Array.isArray(m.flow.jobs) && m.flow.jobs.length <= 3 && m.flow.jobs.every(x => /^[pmt]\d+$/.test(x)));
  }
});

test("migrateTree: the jobs a tree was built for are { id, title, company, role } each; any other shape is reset, the tree kept", () => {
  const tree = { map: { role: { id: "pmm" }, tree: { nodes: [] } }, roles: ["pmm"], email: "", posting: "Job 1: PM at Acme", pasted: "", jobs: [{ id: "p1", title: "PM", company: "Acme", role: "pmm" }] };
  assert.deepEqual(OpenFlow.migrateTree(tree).reset, []);
  assert.deepEqual(OpenFlow.migrateTree(tree).tree.jobs, tree.jobs);
  for (const jobs of [[{ id: "p1", title: "", company: "Acme", role: "pmm" }], [{ id: "x", title: "PM", company: "A", role: "pmm" }], "p1", [1, 2, 3, 4]]) {
    const m = OpenFlow.migrateTree({ ...tree, jobs });
    assert.ok(m.reset.includes("jobs"), JSON.stringify(jobs));
    assert.deepEqual(m.tree.jobs, []);
    assert.ok(m.tree.map, "the tree stays");
  }
  assert.ok(OpenFlow.migrateTree({ ...tree, pasted: 5 }).reset.includes("pasted"));
  assert.ok(!("jobs" in OpenFlow.migrateTree({ ...tree, flow: { tech: "no_code", jobs: ["p1"] } }).tree.flow), "the tree keeps its own jobs, not the flow's");
});

test("missing: what a step lacks, or null; tools and share can always be skipped", () => {
  const none = { roles: [], resume: false, tech: null, email: "" };
  assert.deepEqual(OpenFlow.STEPS.map(s => OpenFlow.missing(s, none)), ["roles", "resume", "tech", null, null, "email"]);
  const all = { roles: ["pmm"], resume: true, tech: "write_code", email: " someone@school.edu " };
  assert.deepEqual(OpenFlow.STEPS.map(s => OpenFlow.missing(s, all)), [null, null, null, null, null, null]);
  for (const e of ["nope", "a@b", "a b@c.d", "@c.d", "x".repeat(320) + "@b.co"]) assert.equal(OpenFlow.missing("email", { email: e }), "email", e);
});

test("firstMissing: the first step that lacks something, or only those before a step (where a reload may land)", () => {
  const steps = OpenFlow.steps(true);
  assert.equal(OpenFlow.firstMissing(steps, { roles: [], resume: true, tech: "no_code", email: "a@b.co" }), "roles");
  assert.equal(OpenFlow.firstMissing(steps, { roles: ["pmm"], resume: false, tech: null, email: "" }), "resume");
  assert.equal(OpenFlow.firstMissing(steps, { roles: ["pmm"], resume: true, tech: null, email: "" }, "tools"), "tech", "a reload on tools without a tech answer goes back to it");
  assert.equal(OpenFlow.firstMissing(steps, { roles: ["pmm"], resume: true, tech: "no_code", email: "" }, "email"), null, "the email step itself is reachable");
  assert.equal(OpenFlow.firstMissing(steps, { roles: ["pmm"], resume: true, tech: "no_code", email: "" }), "email");
  assert.equal(OpenFlow.firstMissing(OpenFlow.steps(false), { roles: ["pmm"], resume: true, tech: null, email: "a@b.co" }), null, "flag off: no tech asked");
});

test("preselect: the fit screen's role goes first, beside roles of its field, or alone", () => {
  const field = { pmm: "marketing", brand: "marketing", bd: "bizdev" };
  const of = id => field[id];
  assert.deepEqual(OpenFlow.preselect([], "pmm", of), ["pmm"]);
  assert.deepEqual(OpenFlow.preselect(["brand"], "pmm", of), ["pmm", "brand"]);
  assert.deepEqual(OpenFlow.preselect(["brand", "pmm"], "pmm", of), ["pmm", "brand"], "already picked: moved to the front");
  assert.deepEqual(OpenFlow.preselect(["bd"], "pmm", of), ["pmm"], "another field: the named role alone");
  assert.deepEqual(OpenFlow.preselect(["a1", "a2", "a3", "a4"].map(x => x), "a5", () => "f"), ["a5", "a1", "a2", "a3"], "four at most");
  assert.deepEqual(OpenFlow.preselect(["brand"], null, of), ["brand"]);
});

test("the words: the open form finds projects for a portfolio; the skill tree is what they come from, not the goal", () => {
  const O = Copy.map.open;
  assert.equal(O.heading, "Find projects for your portfolio");
  assert.equal(O.find, "Find my projects");
  assert.equal(O.finding, "Finding your projects…");
  const words = JSON.stringify(O);
  for (const old of ["Build my tree", "Get your skill tree", "Building your tree", "Sign in", "sign in"]) assert.ok(!words.includes(old), old);
  const form = src.slice(src.indexOf("async function openForm("), src.indexOf("async function drawOpenNext"));
  assert.ok(!/T\.build\b|T\.building\b|signin/.test(form), "the form draws none of the signed-in form's build words and no sign-in");
  assert.equal(Copy.map.tree.build, "Compare my skills", "the signed-in form keeps its own words");
});

test("the roles' type-ahead ranks the label typed in full first, leaves other fields out once one is set, and tells two roles of one label apart", () => {
  const roles = OpenFlow.named([
    { id: "pmm", label: "Product Marketing Manager", field: "marketing", fieldLabel: "Marketing" },
    { id: "brand", label: "Brand Manager", field: "marketing", fieldLabel: "Marketing" },
    { id: "product.pmm", label: "Product Marketing Manager", field: "product", fieldLabel: "Product" },
    { id: "product.pm", label: "Product Manager", field: "product", fieldLabel: "Product" },
    { id: "product.gpm", label: "Group Product Manager", field: "product", fieldLabel: "Product" },
  ]);
  assert.equal(OpenFlow.hits(roles, [], "product manager")[0].id, "product.pm", "the audit's bug: Enter on \"product manager\" added Product Marketing Manager");
  assert.deepEqual(OpenFlow.hits(roles, [], "product man").map(r => r.id).slice(0, 2), ["product.pm", "pmm"], "a label that starts with what was typed comes next");
  assert.deepEqual(OpenFlow.hits(roles, [], "manager", "product").map(r => r.id), ["product.pmm", "product.pm", "product.gpm"], "a field set: its roles alone");
  assert.deepEqual(OpenFlow.hits(roles, ["product.pm"], "product manager", "product").map(r => r.id), ["product.pmm", "product.gpm"], "a picked role is not offered again");
  assert.deepEqual(OpenFlow.hits(roles, [], "  "), []);
  assert.ok(OpenFlow.hits(roles, [], "a").length <= 6);
  assert.deepEqual(roles.filter(r => r.label === "Product Marketing Manager").map(r => r.name), ["Product Marketing Manager (Marketing)", "Product Marketing Manager (Product)"]);
  assert.equal(roles.find(r => r.id === "brand").name, "Brand Manager", "a label used once stays as it is");
});

test("the field's kinds and places: file order, a code kind only for a person who reads code, social and page places of the field, LinkedIn before any tap", () => {
  const kit = readJson("build_kit.json"), Quests = require(path.join(web, "quests.js"));
  for (const f of ["marketing", "software", "finance", "legal", "data_ai"]) for (const t of [null, "no_code", "read_code", "write_code"]) assert.deepEqual(OpenFlow.fieldKinds(kit, f, t), Quests.fieldKinds(kit, f, t), `${f} ${t}: the same rule as web/quests.js`);
  assert.ok(!OpenFlow.fieldKinds(kit, "software", "no_code").includes("coding_agents"));
  assert.ok(OpenFlow.fieldKinds(kit, "software", "write_code").includes("coding_agents"));
  const ids = OpenFlow.fieldPlaces(kit, "marketing").map(p => p.id);
  assert.equal(ids[0], "linkedin");
  assert.ok(!ids.includes("portfolio"), "the portfolio is the share step's own question");
  assert.ok(!ids.includes("kaggle"), "a place of another field");
  assert.deepEqual(OpenFlow.shownPlaces({ places: null }, kit, "marketing"), ["linkedin"], "nothing tapped yet: LinkedIn");
  assert.deepEqual(OpenFlow.shownPlaces({ places: [] }, kit, "marketing"), [], "untapped stays untapped");
  assert.deepEqual(OpenFlow.shownPlaces({ places: ["kaggle", "x"] }, kit, "marketing"), ["x"], "a place of another field is dropped");
});

test("answers: what /api/open and /api/quests take, cleaned the same way the server cleans them", () => {
  const kit = readJson("build_kit.json"), Quests = require(path.join(web, "quests.js"));
  const flow = { roles: ["pmm"], tech: "no_code", tools: { design_decks: "use", coding_agents: "use", research: "use" }, own_tools: " PowerPoint, Canva ", try_new: false, places: ["linkedin", "substack"], own_places: " my newsletter ", portfolio: { has: true, host: "squarespace", note: " me.com " }, email: "a@b.co" };
  const a = OpenFlow.answers(flow, kit, "marketing");
  assert.deepEqual(a, { tech: "no_code", tools: { design_decks: "use", research: "use" }, own_tools: "PowerPoint, Canva", try_new: false, places: ["linkedin", "substack"], own_places: "my newsletter", portfolio: { host: "squarespace", note: "me.com" } });
  assert.deepEqual(Quests.cleanAnswers(a, kit), a, "nothing the server would drop");
  assert.deepEqual(OpenFlow.answers({ ...flow, portfolio: { has: false, host: "squarespace", note: "me.com" } }, kit, "marketing").portfolio, { host: null, note: "" }, "No: no host goes");
  assert.deepEqual(OpenFlow.answers({}, kit, "marketing").places, ["linkedin"], "LinkedIn when nothing was tapped");
});

test("the answers leave with the résumé: the form keeps OpenFlow.answers on the tree and writeOpen sends them, with feedback and avoid on None of these", () => {
  // the body is openBody's since 2026-12-06 (an adjust sends the same body), right above writeOpen
  const w = src.slice(src.indexOf("function openBody(held, ask)"), src.indexOf("const loadApprentice"));
  assert.match(w, /const body = openBody\(held, ask\)/, "writeOpen sends openBody's body");
  assert.match(w, /answers: heldAnswers\(held\)/);
  assert.match(w, /body\.feedback = .*body\.avoid = /);
  assert.match(src, /answers: quests \? OF\.answers\(flow, kit, field0\(\)\) : null/);
  assert.match(src, /const OPEN_FLOW_KEY = "open\.flow";/, "the form's own key");
});

test("the skill tree flag ships off, with the owner's LinkedIn address; off, #/map is the open flow for a session too", () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /\n  SKILL_TREE_ENABLED: false,/);
  assert.match(cfg, /\n  LINKEDIN_URL: "https:\/\/www\.linkedin\.com\/in\/[a-z0-9-]+\/",/);
  assert.match(src, /id="fb-connect"/);
  assert.equal(Copy.feedback.connect, "Connect with Wally on LinkedIn");
  const ms = src.slice(src.indexOf("async function mapScreen()"), src.indexOf("const treeOn = "));
  assert.ok(ms.indexOf("if (!skillTreeOn() && openOn()) { await openScreen(); return; }") < ms.indexOf("await mapGate()"), "before the session's map is read");
  assert.match(src, /const treeCta = buildOn\(\) && skillTreeOn\(\) \?/);
});

// The owner's two calendars are deleted (2026-12-22): no page, script or printed guide offers a session with him.
test("nothing on the site books a session: no calendar link, no booking form, no setting for one", () => {
  const files = fs.readdirSync(web).filter(f => /\.(html|js|css)$/.test(f));
  assert.ok(files.includes("fly.html") && files.includes("workshop.html") && files.includes("app.js"));
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(web, f), "utf8"),
    /calendar\.app\.google|calendar\.google\.com|calendly\.com|6Djx8o|SESSION_URL|BOOKING_TALLY|bookingHref|\bbook (a|an|30|90)\b/i, f);
});

// ---------- migrate (2026-12-02): every shape open.flow and open.tree have had, through one pure function ----------
// A person on a call could not get past the tools step in a browser that had used the site before. No saved shape
// reproduced it (data/experiments, the bug's notes in PLAN.md), but the saved state now carries a version and goes
// through migrate, which keeps what is valid and names what it resets; the accounts PR runs server copies through it.
const V = OpenFlow.VERSION;
const SHAPE_1112 = { roles: ["pmm"], tech: "no_code", tools: { design_decks: "learn", research: "use" }, accounts: { linkedin: "have" }, email: "a@b.co", posting: "" };
const SHAPE_1127 = { roles: ["pmm", "bd"], tech: "ai_tools", tools: { research: "use" }, own_tools: "Excel", try_new: true, places: ["linkedin"], own_places: "Substack", portfolio: { has: true, host: "notion", note: "me.com" }, email: "a@b.co", posting: "A posting" };
test("migrate: nothing saved is a fresh flow with nothing reset; a version is stamped", () => {
  for (const raw of [null, undefined]) assert.deepEqual(OpenFlow.migrate(raw), { flow: { ...OpenFlow.clean(null), v: V }, reset: [] });
  assert.equal(V, 1);
});
test("migrate: the shape of 2026-11-27 (no version) is kept whole", () => {
  const m = OpenFlow.migrate(SHAPE_1127);
  assert.deepEqual(m.reset, []);
  assert.deepEqual(m.flow, { ...OpenFlow.clean(SHAPE_1127), v: V });
  assert.deepEqual(OpenFlow.migrate(m.flow), m, "a migrated flow migrates to itself");
  assert.deepEqual(OpenFlow.migrate(JSON.stringify(SHAPE_1127)), m, "the stored string reads the same");
});
test("migrate: the shape of 2026-11-12 keeps roles, tech, email; the `learn` tools and the accounts answer are reset and named", () => {
  const m = OpenFlow.migrate(SHAPE_1112);
  assert.deepEqual(m.reset, ["tools", "accounts"]);
  assert.deepEqual(m.flow.roles, ["pmm"]); assert.equal(m.flow.tech, "no_code"); assert.equal(m.flow.email, "a@b.co");
  assert.deepEqual(m.flow.tools, { research: "use" }, "the tool in use stays");
  assert.ok(!("accounts" in m.flow));
  assert.equal(m.flow.v, V);
});
test("migrate: each bad answer is reset alone, the good ones kept", () => {
  const cases = [
    [{ roles: "pmm" }, ["roles"]], [{ roles: ["pmm", 3] }, ["roles"]], [{ roles: ["a", "b", "c", "d", "e"] }, ["roles"]],
    [{ tech: "hacker" }, ["tech"]], [{ tools: ["research"] }, ["tools"]], [{ tools: "x" }, ["tools"]],
    [{ own_tools: 4 }, ["own_tools"]], [{ own_places: {} }, ["own_places"]], [{ email: 4 }, ["email"]], [{ posting: {} }, ["posting"]],
    [{ try_new: "yes" }, ["try_new"]], [{ places: "linkedin" }, ["places"]], [{ places: ["linkedin", null] }, ["places"]],
    [{ portfolio: "notion" }, ["portfolio"]], [{ portfolio: { has: "yes" } }, ["portfolio"]], [{ portfolio: { host: 3 } }, ["portfolio"]],
  ];
  for (const [bad, want] of cases) {
    const m = OpenFlow.migrate({ ...SHAPE_1127, ...bad });
    assert.deepEqual(m.reset, want, JSON.stringify(bad));
    assert.equal(m.flow.email === "a@b.co" || want.includes("email"), true);
    assert.equal(m.flow.own_tools === "Excel" || want.includes("own_tools"), true, "the answers around it stay");
  }
});
test("migrate: a value that is not an object at all is reset whole", () => {
  for (const raw of ["not json", "[1,2]", 3, [1, 2], true]) {
    const m = OpenFlow.migrate(raw);
    assert.deepEqual(m.reset, ["all"], JSON.stringify(raw));
    assert.deepEqual(m.flow, { ...OpenFlow.clean(null), v: V });
  }
});

const MAP = JSON.parse(fs.readFileSync(path.join(path.dirname(web), "tests", "fixtures", "apprentice", "pmm-nyc", "map.json"), "utf8"));
const card = (id, title) => ({ id, title, steps: [] });
test("migrateTree: nothing kept is no tree and nothing reset; a tree without a map of nodes is reset whole", () => {
  assert.deepEqual(OpenFlow.migrateTree(null), { tree: null, reset: [] });
  for (const raw of ["x", [], { email: "a@b.co" }, { map: { role: "pmm" } }, { map: { role: { id: "pmm" }, tree: {} } }])
    assert.deepEqual(OpenFlow.migrateTree(raw), { tree: null, reset: ["tree"] }, JSON.stringify(raw).slice(0, 60));
});
test("migrateTree: the tree of 2026-11-11 (email and map alone) is kept, its roles from the map", () => {
  const m = OpenFlow.migrateTree({ email: "a@b.co", map: MAP });
  assert.deepEqual(m.reset, []);
  assert.deepEqual(m.tree.roles, [MAP.role.id]); assert.equal(m.tree.email, "a@b.co"); assert.equal(m.tree.map, MAP); assert.equal(m.tree.v, V);
});
test("migrateTree: the tree of 2026-11-12 moves tech and the tools in use into flow; the `learn` tools and accounts are reset", () => {
  const m = OpenFlow.migrateTree({ email: "a@b.co", map: MAP, roles: ["pmm"], tech: "no_code", tools: { research: "learn", dashboards: "use" }, accounts: { linkedin: "have" }, posting: "", cards: null, mine: {}, asked: null, why: null });
  assert.deepEqual(m.reset, ["flow.tools", "accounts"]);
  assert.equal(m.tree.flow.tech, "no_code"); assert.deepEqual(m.tree.flow.tools, { dashboards: "use" });
  assert.ok(!("accounts" in m.tree) && !("tools" in m.tree));
  assert.equal(m.tree.tech, "no_code", "the old answers' tech stays for heldAnswers");
});
test("migrateTree: the tree of 2026-11-27 is kept whole; bad cards, a pick of no card and bad marks are reset alone", () => {
  const good = { email: "a@b.co", map: MAP, roles: ["pmm"], posting: "", flow: { tech: "no_code", tools: {}, own_tools: "", try_new: null, places: null, own_places: "", portfolio: { has: null, host: null, note: "" } }, answers: { tech: "no_code" }, cards: [card("p1", "One"), card("p2", "Two")], mine: { p1: { started: "2026-11-28" } }, asked: "2026-11-27", why: null, pick: "p1", seen: ["Old"] };
  const m = OpenFlow.migrateTree(good);
  assert.deepEqual(m.reset, []);
  assert.deepEqual(m.tree, { ...good, v: V });
  const b = OpenFlow.migrateTree({ ...good, cards: [card("p1", "One"), "x"], pick: "p2", mine: [], seen: "x", why: "boom", answers: "x" });
  assert.deepEqual(b.reset, ["answers", "cards", "pick", "mine", "seen", "why"]);
  assert.deepEqual(b.tree.cards, [card("p1", "One")]); assert.equal(b.tree.pick, null); assert.deepEqual(b.tree.mine, {});
  assert.equal(b.tree.map, MAP, "the map stays");
});
test("the open form reads open.flow and open.tree through migrate, says a reset in one line, and saves the version", () => {
  assert.match(src, /OF\.migrate\(saved != null \? saved/);
  assert.match(src, /Routes\.OpenFlow\.migrateTree\(store\.get\(OPEN_KEY\), setsOn\(\) \? store\.get\(OPEN_SETS_KEY\) : null\)/, "with the sets on, a pick from an earlier set is found there (2026-12-06)");
  assert.match(src, /id="sp-reset" role="status">\$\{esc\(O\.reset\)\}/);
  assert.equal(typeof Copy.map.open.reset, "string");
});
test("a Next held back always says what it waits for, beside it and as its description", () => {
  assert.match(src, /const held = !nextOk && !err;\n\s*need = need \|\| S\.need;/);
  assert.match(src, /aria-describedby="sp-need"/);
  for (const k of ["aim", "bring", "tech"]) assert.match(src, new RegExp(`${k}: Copy\\.map\\.open\\.`), k);
  assert.equal(typeof Copy.map.flow.need, "string");
});

// a field whose work is files (2026-12-02): the tech and share steps ask in its words; the values stay the request's
test("codeField: a field a code kind of the kit serves is code; finance, consulting and marketing are files; no field keeps the code wording", () => {
  const kit = readJson("build_kit.json");
  for (const f of ["software", "data_ai", "security", "analytics", "product"]) assert.equal(OpenFlow.codeField(kit, f), true, f);
  for (const f of ["finance", "banking_investing", "consulting_strategy", "marketing", "operations", "people", "risk"]) assert.equal(OpenFlow.codeField(kit, f), false, f);
  assert.equal(OpenFlow.codeField(kit, null), true); assert.equal(OpenFlow.codeField(null, "finance"), true);
});
test("the files wording keeps the answers' values: the same four tech answers, the same request", () => {
  const T = Copy.map.flow.tech, S = Copy.map.flow.share;
  assert.deepEqual(Object.keys(T.files.options), Object.keys(T.options), "a new word for each value, no new value");
  assert.match(T.files.lead, /\{role\}/); assert.match(T.files.lead, /\{work\}/); assert.match(S.files.where, /\{work\}/);
  for (const t of [T.files.title, T.files.lead, S.files.where, S.files.lead, S.files.portfolio]) assert.ok(!/github|repo|deploy|demo|code your/i.test(t.replace(/use code/, "")), t);
  assert.ok(!/\d/.test(S.files.where + S.files.wherePlain + S.files.portfolioLead), "no figure, no duration");
  // the request is built from the same answers whatever the wording (OpenFlow.answers takes no wording)
  const kit = readJson("build_kit.json");
  const a = OpenFlow.answers({ tech: "no_code", places: ["linkedin"], portfolio: { has: false } }, kit, "finance");
  assert.deepEqual(Object.keys(a), ["tech", "tools", "own_tools", "try_new", "places", "own_places", "portfolio"]);
  assert.equal(a.tech, "no_code"); assert.deepEqual(a.places, ["linkedin"]); assert.deepEqual(a.portfolio, { host: null, note: "" });
});
