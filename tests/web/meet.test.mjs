// web/meet.js: Who to meet, redesigned (2026-12-08, the owner's Part 2B; MEET_REDESIGN_ENABLED). On a small synthetic
// role in the shape Atlas gives (the one tests/web/network.test.mjs reads): the choices from a goal of one, three and no
// companies, the three cards equal to what web/network.js builds for today's tabs, the alum and faculty rule, the
// no-postings line, the picked project's line present and absent, the folded list, and the flag's state.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const Meet = require(path.join(web, "meet.js"));
const N = require(path.join(web, "network.js"));
const Copy = require(path.join(web, "copy.js")), M = Copy.network.meet;

const sk = (id, name, kind, cluster) => [id, { id, name, kind, cluster: cluster || "craft" }];
const IX = {
  M: { level_labels: { associate: "Analyst / associate", mid: "Manager", senior: "Senior manager", staff: "Lead / principal", director: "Director" } },
  skillById: Object.fromEntries([sk("a", "Forecasting", "method"), sk("b", "Budgeting & planning", "method"), sk("e", "Variance analysis", "method")]),
  groups: [{ id: "finance", label: "Finance & accounting", roles: ["fpa"] }],
  roles: { fpa: { id: "fpa", label: "FP&A Manager", group: "finance", nOpen: 5, definingList: [{ id: "a", share: 0.9 }], asks: [{ id: "b", share: 0.7 }, { id: "e", share: 0.6 }] } },
};
const job = (id, company, title, level, extra) => ({ id, company, title, level, ladder: "corporate", family: "fpa", open: true, url: `https://example.com/${id}`, skills: [], sub: [], ...extra });
const R = {
  role: IX.roles.fpa, set: "mba", levelLabels: IX.M.level_labels, ladders: { corporate: { levels: IX.M.level_labels } },
  jobs: [job(1, "Acme", "FP&A Manager", "mid", { skills: ["b", "e"] }), job(2, "Acme", "Director, FP&A", "director", { skills: ["b"] }), job(3, "Globex", "Senior FP&A Manager", "senior", { skills: ["a"] }), job(4, "Globex", "Lead FP&A Analyst", "staff"), job(5, "Initech", "FP&A Analyst", "associate"), job(6, "Hooli", "FP&A Analyst", "associate")],
};
const K = N.ctx(IX, R, null, { core: 0.5 });
const KC = N.ctx(IX, R, null, { core: 0.5, flag: "cornell", roster: true, profs: [{ slug: "pat", name: "Pat Example", title: "Professor", codes: ["TEST 1010"], gaps: [{ id: "b", name: "Budgeting & planning" }] }] });

// ---------- the goal and the choices ----------
test("goalOf: the goal's role and its companies (the target's, else the tree's list with polish, else the one), each once", () => {
  const map = { role: { id: "pm" } };
  assert.equal(Meet.goalOf(null), null);
  assert.equal(Meet.goalOf({ roles: ["pm"] }), null, "no map, no goal");
  assert.deepEqual(Meet.goalOf({ map, roles: ["pmm"], company: "Stripe" }), { role: "pmm", companies: ["Stripe"] });
  assert.deepEqual(Meet.goalOf({ map, company: "Stripe", target: { companies: [{ company: "Stripe" }, { company: "American Express" }, { company: " stripe " }, { company: "PayPal" }] } }), { role: "pm", companies: ["Stripe", "American Express", "PayPal"] });
  assert.deepEqual(Meet.goalOf({ map, company: "Stripe", companies: ["Stripe", "Amex"] }).companies, ["Stripe"], "the tree's list only with polish");
  assert.deepEqual(Meet.goalOf({ map, company: "Stripe", companies: ["Stripe", "Amex"] }, { polish: true }).companies, ["Stripe", "Amex"]);
  assert.deepEqual(Meet.goalOf({ map }).companies, [], "a goal with no company");
});
test("choices: a goal of three companies, the first on; one company; none: the three employers with the most open postings", () => {
  const three = Meet.choices({ goal: ["Stripe", "American Express", "PayPal"], employers: K.employers });
  assert.deepEqual(three.chips.map(c => [c.name, c.on, c.kept]), [["Stripe", true, false], ["American Express", false, false], ["PayPal", false, false]]);
  assert.equal(three.from, "goal"); assert.equal(three.on, "Stripe");
  const one = Meet.choices({ goal: ["Acme"], employers: K.employers });
  assert.deepEqual(one.chips.map(c => c.name), ["Acme"]); assert.equal(one.on, "Acme");
  const none = Meet.choices({ goal: [], employers: K.employers });
  assert.equal(none.from, "top");
  assert.deepEqual(none.chips.map(c => c.name), K.employers.slice(0, 3).map(e => e.company));
  assert.equal(none.on, K.employers[0].company);
  assert.deepEqual(Meet.choices({ goal: [], employers: [] }), { chips: [], on: null, from: "top" });
});
test("choices: a company asked for stays the company: a chip of the goal (case aside), else one more chip, kept, last; never swapped", () => {
  const a = Meet.choices({ goal: ["Stripe", "PayPal"], employers: K.employers, key: "paypal" });
  assert.equal(a.on, "paypal"); assert.deepEqual(a.chips.map(c => c.on), [false, true]); assert.ok(!a.chips.some(c => c.kept));
  const b = Meet.choices({ goal: ["Stripe", "PayPal"], employers: K.employers, key: "trader joes" });
  assert.deepEqual(b.chips.map(c => [c.name, c.on, c.kept]), [["Stripe", false, false], ["PayPal", false, false], ["trader joes", true, true]]);
  assert.equal(b.on, "trader joes");
  const c = Meet.choices({ goal: [], employers: K.employers, key: "Book of the Month" });
  assert.equal(c.chips.at(-1).name, "Book of the Month"); assert.equal(c.on, "Book of the Month");
});

// ---------- the cards: network.js's searches, nothing removed ----------
test("the three cards are today's first three tabs: label, why, the first search network.js builds as the button, the rest one tap away", () => {
  for (const co of ["Acme", "Book of the Month"]) {
    const t = { company: co }, cs = Meet.cards(K, t);
    assert.deepEqual(cs.map(c => c.id), ["hm", "inrole", "recruiter"]);
    for (const c of cs) {
      const outs = N.where(c.id, K, t);
      assert.equal(c.label, Copy.network.types[c.id].label);
      assert.equal(c.why, M.why[c.id]);
      assert.deepEqual([c.search, ...c.rest], outs, `${co} ${c.id}: every row of today's "where", in order`);
      assert.match(c.search.href, /^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=/);
    }
  }
  const html = Meet.cardsHtml({ co: "Acme", note: null, cards: Meet.cards(K, { company: "Acme" }), closer: [] });
  for (const c of Meet.cards(K, { company: "Acme" })) {
    assert.ok(html.includes(`href="${c.search.href.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`), `${c.id}: the button opens network.js's search`);
    assert.ok(html.includes(Copy.fill(M.searches, { what: c.search.label }).replace(/&/g, "&amp;")), `${c.id}: the line says what it searches`);
  }
  assert.equal((html.match(/data-say="/g) || []).length, 3, "What to say on each card");
  assert.ok(!/draft|Hi |Dear /i.test(html), "no drafted outreach message");
});
test("the sidebar holds network.js's say(): Lead with, the ask, three questions, the paste text; the search again and the rest of the rows", () => {
  const t = { company: "Acme" };
  for (const c of Meet.cards(K, t)) {
    const S = N.say(c.id, K, t), html = Meet.sideHtml({ type: c.id, card: c, S, titles: Meet.titles(c.id, K), source: Meet.source(c.id, K, "Acme"), project: "", addResume: "", profs: [], prof: null });
    const e = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    for (const s of [S.leadWith, S.ask, ...S.questions]) assert.ok(html.includes(e(s)), `${c.id}: "${s}"`);
    for (const o of [c.search, ...c.rest]) assert.ok(html.includes(e(o.href)), `${c.id}: ${o.label}`);
    assert.ok(html.includes(M.copy) && html.includes('id="nw-copy"'));
    assert.ok(html.includes(`<summary>${M.where}</summary>`));
    if (c.id !== "recruiter") assert.ok(html.includes(`<summary>${M.titles}</summary>`), `${c.id}: the titles folded`);
  }
});
test("titles: Network.who's level rows and lead, as today's \"Who to look for\"", () => {
  for (const type of ["hm", "inrole", "recruiter"]) {
    const W = N.who(type, K), T = Meet.titles(type, K);
    assert.equal(T.lead, W.lead);
    assert.deepEqual(T.rows.map(r => r.label), W.levels.map(l => l.label));
    assert.deepEqual(T.rows.flatMap(r => r.titles), W.levels.flatMap(l => l.titles.map(x => `${x.title} (${x.company})`)));
  }
});

// ---------- the alum and faculty cards: today's rule ----------
test("closer: no card with no campus flag; the alum for a flag; faculty only when the roster is loaded (Network.types)", () => {
  const t = { company: "Acme" }, ids = (flag, roster) => N.types(flag, roster).map(x => x.id);
  assert.deepEqual(Meet.closer(K, t, ids(null, false)), []);
  assert.deepEqual(Meet.closer(KC, t, ids("ienyc", false)).map(c => c.id), ["alum"]);
  const both = Meet.closer(KC, t, ids("cornell", true));
  assert.deepEqual(both.map(c => c.id), ["alum", "faculty"]);
  const alum = both[0], outs = N.where("alum", KC, t);
  assert.deepEqual(alum.search, outs[1], "the alum's button: the search at the company, with the school filter");
  assert.match(decodeURIComponent(alum.search.href), /schoolFilter/);
  assert.deepEqual([alum.search, ...alum.rest].sort((a, b) => a.href.localeCompare(b.href)), outs.slice().sort((a, b) => a.href.localeCompare(b.href)), "every alum search kept");
  assert.equal(alum.line, Copy.fill(M.alumLine, { aRole: "an FP&A Manager", company: "Acme" }));
  assert.equal(both[1].search, null, "faculty: no search; the professors are the roster's");
  assert.equal(both[1].line, Copy.fill(M.facultyLine, { role: "FP&A Manager" }), "a professor shown teaches an ask: the line says so");
  assert.ok(!/Pat Example/.test(Meet.cardsHtml({ co: "Acme", note: null, cards: Meet.cards(KC, t), closer: both })), "no person named on the page");
});

// ---------- the lines ----------
test("the no-postings line: none of ours names the company (the owner's words), or ours name it in another role only (the role named); none for a listed one (case aside) or none", () => {
  assert.equal(Meet.noPostings(K, "Book of the Month", { known: false }), "I hold no open postings for Book of the Month. The searches work the same, and the questions are about the FP&A Manager role in general.");
  assert.equal(Meet.noPostings(K, "Netflix", { known: "Netflix" }), "I hold no open FP&A Manager postings for Netflix. The searches work the same, and the questions are about the role in general.");
  assert.equal(Meet.noPostings(K, "Netflix"), Copy.fill(M.noPostingsRole, { company: "Netflix", role: "FP&A Manager" }), "not known to be absent: the line names the role, as companyNote's noOpen");
  assert.equal(Meet.noPostings(K, "Acme"), null);
  assert.equal(Meet.noPostings(K, "acme"), null);
  assert.equal(Meet.noPostings(K, null), null);
  // the questions about the role in general: say() reads the company with no postings
  const S = N.say("recruiter", K, { company: "Book of the Month" });
  assert.equal(S.questions[0], Copy.fill(Copy.network.approach.q.recruiter.countRole, { role: "FP&A Manager" }));
});
test("the picked project's line: present with a title, absent without; no project leaves say()'s text and markup as they were", () => {
  assert.equal(Meet.projectLine("A pricing page test plan"), 'The project you built: "A pricing page test plan".');
  assert.equal(Meet.projectLine("Ends with a period."), 'The project you built: "Ends with a period".');
  assert.equal(Meet.projectLine(""), ""); assert.equal(Meet.projectLine(null), "");
  const S = N.say("hm", K, { company: "Acme" });
  assert.equal(Meet.paste(S.pasteText, ""), S.pasteText, "no project: network.js's text, byte for byte");
  assert.equal(Meet.paste(S.pasteText, "", "ignored"), S.pasteText, "no project: an ask is never put in");
  const side = (p, ask) => Meet.sideHtml({ type: "hm", card: Meet.cards(K, { company: "Acme" })[0], S, titles: null, source: "", project: p, ask, addResume: "", profs: [], prof: null });
  assert.ok(!side("").includes("meet-project"));
  assert.equal(side("", "ignored"), side(""), "no project: the markup as before");
  assert.ok(side("").includes(`<h3>${Copy.network.approach.leadWith}</h3><p>${S.leadWith.replace(/&/g, "&amp;")}</p>`), "Lead with: the résumé line alone");
  assert.ok(side("").includes(`<p>${S.ask.replace(/&/g, "&amp;")}</p>`), "The ask: say()'s");
});

// with a picked project (owner, 2026-12-08, for the demo): Lead with names it first, the résumé line second, and The
// ask names it on the hiring manager, in-role, recruiter and alum cards; faculty keeps say()'s ask
test("with a picked project: The ask of each card, the same with a company and with none; faculty unchanged", () => {
  const T = "A pricing page test plan", co = { company: "Acme" }, none = { ...K, employers: [] };
  assert.equal(Meet.projectAsk("hm", K, co, T), 'I built "A pricing page test plan". Could I have 20 minutes to hear what you think of it?');
  assert.equal(Meet.projectAsk("hm", K, co, "Ends with a period."), 'I built "Ends with a period". Could I have 20 minutes to hear what you think of it?');
  // a title that ends in ? or ! takes no second mark
  assert.equal(Meet.projectLine("Why churn?"), 'The project you built: "Why churn?"');
  assert.equal(Meet.projectAsk("hm", K, co, "Ship it!"), 'I built "Ship it!" Could I have 20 minutes to hear what you think of it?');
  assert.equal(Meet.projectAsk("inrole", K, co, T), 'I built "A pricing page test plan". Could I have 20 minutes to hear what you think of it?');
  assert.equal(Meet.projectAsk("recruiter", K, co, T), 'I built "A pricing page test plan". Could I have 15 minutes to hear what you think of it?');
  assert.equal(Meet.projectAsk("alum", K, co, T), 'I built "A pricing page test plan". Could I have 20 minutes to hear what you think of it?');
  for (const type of ["hm", "inrole", "recruiter", "alum"]) {
    assert.equal(Meet.projectAsk(type, none, null, T), Meet.projectAsk(type, K, co, T), `${type}: no company, the same ask`);
    assert.ok(!Meet.projectAsk(type, K, co, T).includes("Acme"), `${type}: no company named`);
  }
  assert.equal(Meet.projectAsk("faculty", KC, null, T), null, "faculty: say()'s ask");
  assert.equal(Meet.projectAsk("hm", K, co, ""), null, "no project: say()'s ask");
  // the time and the request are the card's own: each ask's question opens as today's does
  for (const type of ["hm", "inrole", "recruiter", "alum"]) {
    const was = N.say(type, K, co).ask, now = Meet.projectAsk(type, K, co, T);
    assert.ok(now.startsWith(`I built "${T}". `), type);
    assert.equal(now.split(". ")[1].split(" to hear ")[0], was.split(" to hear ")[0], `${type}: today's time and request`);
  }
});
test("with a picked project: the sidebar and the copied text lead with the project, then the résumé line; The ask names it; a title is escaped on the page, plain in the text", () => {
  const T = "Q&A <deck>", S = N.say("hm", K, { company: "Acme" }), line = Meet.projectLine(T), ask = Meet.projectAsk("hm", K, { company: "Acme" }, T);
  const html = Meet.sideHtml({ type: "hm", card: Meet.cards(K, { company: "Acme" })[0], S, titles: null, source: "", project: line, ask, addResume: "", profs: [], prof: null });
  const lead = html.indexOf("meet-project"), resume = html.indexOf(`<p>${S.leadWith.replace(/&/g, "&amp;")}</p>`);
  assert.ok(lead > 0 && resume > lead, "the project line first, the résumé line second");
  assert.ok(html.includes(`<p class="meet-project">The project you built: &quot;Q&amp;A &lt;deck&gt;&quot;.</p>`));
  assert.ok(html.includes(`<p>I built &quot;Q&amp;A &lt;deck&gt;&quot;. Could I have 20 minutes to hear what you think of it?</p>`));
  assert.ok(!html.includes(S.ask.replace(/&/g, "&amp;")), "say()'s ask is not drawn");
  assert.ok(!html.includes("<deck>"), "never raw");
  const t = Meet.paste(S.pasteText, line, ask).split("\n");
  assert.ok(t.includes(`${Copy.network.approach.leadWith}: The project you built: "Q&A <deck>". ${S.leadWith}`));
  assert.ok(t.includes(`${Copy.network.approach.ask}: I built "Q&A <deck>". Could I have 20 minutes to hear what you think of it?`));
  assert.ok(!t.includes(`${Copy.network.approach.ask}: ${S.ask}`));
  // the rest of say()'s text as it was, line for line
  const was = S.pasteText.split("\n");
  assert.equal(t.length, was.length);
  t.forEach((l, i) => { if (!l.startsWith(`${Copy.network.approach.leadWith}: `) && !l.startsWith(`${Copy.network.approach.ask}: `)) assert.equal(l, was[i]); });
  // faculty with a project: the line first, its own ask
  const SF = N.say("faculty", KC, null);
  const tf = Meet.paste(SF.pasteText, line, Meet.projectAsk("faculty", KC, null, T));
  assert.ok(tf.includes(`${Copy.network.approach.ask}: ${SF.ask}`));
});
test("the folded list: every employer hiring the role, a button each, closed unless opened; the label by the role's name", () => {
  const html = Meet.moreHtml({ role: "FP&A Manager", employers: K.employers, jobsHref: N.jobsHref(K), event: null, open: false });
  assert.match(html, /^<details class="meet-more" id="meet-more">/);
  assert.equal((html.match(/data-co-pick=/g) || []).length, K.employers.length);
  assert.ok(html.includes("More companies hiring FP&amp;A Managers"));
  assert.match(Meet.moreHtml({ role: "x", employers: [], jobsHref: "#/jobs", event: null, open: true }), /<details class="meet-more" id="meet-more" open>/);
  assert.equal(Meet.moreLabel("Product Manager"), "More companies hiring Product Managers");
  assert.equal(Meet.moreLabel("Treasury"), "More companies hiring for Treasury");
  assert.equal(Meet.moreLabel("Software Engineer"), "More companies hiring Software Engineers");
  assert.ok(html.includes(">2 open postings<") && html.includes(">1 open posting<"), "the count says what it counts");
  assert.ok(html.includes("how many open FP&amp;A Manager postings each has"));
});
// the plural is guessed for no label: every role label of the three sets, the person's title plural, any other "for"
test("More companies hiring: over every role label of the product, MBA and tech sets, a plural only for a plain title of a person", () => {
  const labels = new Set();
  for (const g of ["graph.json", "graph_mba.json", "graph_tech.json"]) {
    const j = JSON.parse(fs.readFileSync(path.join(web, "data", g), "utf8")), rs = j.roles || {};
    for (const r of Array.isArray(rs) ? rs : Object.values(rs)) { if (r.label) labels.add(r.label); if (r.label0) labels.add(r.label0); }
  }
  assert.ok(labels.size > 50, `${labels.size} labels`);
  const PEOPLE = /^(.* )?(Manager|Engineer|Analyst|Designer|Scientist|Associate|Consultant|Developer|Specialist|Lead|Director|Researcher|Recruiter|Executive|Officer|Strategist|Architect|Accountant|Controller|Banker|Planner|Partner|Coordinator|Administrator)$/;
  const wrong = [];
  for (const l of labels) {
    const plural = !/\s(or|and)\s|\//i.test(l) && PEOPLE.test(l);
    const want = plural ? `More companies hiring ${l}s` : `More companies hiring for ${l}`;
    if (Meet.moreLabel(l) !== want) wrong.push(`${l} → ${Meet.moreLabel(l)}`);
    if (/(ments|nts|SDRs|ESGs|ings)$/.test(Meet.moreLabel(l)) && !plural) wrong.push(`${l} → ${Meet.moreLabel(l)}`);
  }
  assert.deepEqual(wrong, []);
  for (const l of ["Corporate Development", "Business Development", "Real Estate Development", "Organizational Development", "Investment Management", "Procurement", "Account Executive or SDR", "Data or Business Analyst", "Product / UX Designer", "In-house Counsel", "Chief of Staff"]) assert.equal(Meet.moreLabel(l), `More companies hiring for ${l}`);
  for (const l of ["Product Manager", "Data Scientist", "Recruiter", "Management Consultant", "UX Researcher"]) assert.equal(Meet.moreLabel(l), `More companies hiring ${l}s`);
});
test("the question: the goal's role, or the role looked at; the line under the chips", () => {
  assert.equal(Meet.question("Product Manager", true), "You are aiming for Product Manager. Who do you want to reach?");
  assert.equal(Meet.question("Product Manager", false), Copy.fill(M.looking, { role: "Product Manager" }));
  const html = Meet.reachHtml({ role: "Product Manager", isGoal: true, from: "goal", chips: Meet.choices({ goal: ["Stripe", "PayPal"] }).chips, roleOpen: false });
  assert.ok(html.includes(M.fromGoal) && html.includes(M.changeRole) && html.includes('id="nw-target"'));
  assert.ok(!html.includes('id="nw-role"'), "Change the role is a link; the Role box only once it is pressed");
  assert.match(html, /<button[^>]*class="chip on"[^>]*aria-pressed="true"[^>]*>Stripe/);
  const kept = Meet.reachHtml({ role: "Product Manager", isGoal: true, from: "goal", chips: Meet.choices({ goal: ["Stripe"], key: "trader joes" }).chips, roleOpen: true });
  assert.ok(!kept.includes('id="nw-target"'), "a kept company replaces the box, its × gives it back");
  assert.ok(kept.includes('aria-label="Remove trader joes"') && kept.includes('id="nw-role"'));
  assert.match(kept, /<button[^>]*class="chip on"[^>]*aria-pressed="true"[^>]*data-co="trader joes"[^>]*>trader joes<\/button>/, "the kept chip is a pressed toggle, as a goal chip on");
  // the words shown are the chip's label (CoBox.label's), the key stays in data-co
  const hinted = Meet.reachHtml({ role: "x", isGoal: false, from: "top", chips: [{ name: "First Bancorp (FBNC)", label: "First Bancorp", on: true, kept: true }], roleOpen: false });
  assert.match(hinted, /data-co="First Bancorp \(FBNC\)"[^>]*>First Bancorp<\/button>/);
});
test("Where this comes from: the company's open postings of the role, else the role's; the résumé only when one was read", () => {
  assert.equal(Meet.source("hm", K, "Acme"), "Acme's 2 open FP&A Manager postings. I name no person; you run the search.");
  assert.equal(Meet.source("hm", K, "Globex"), "Globex's 2 open FP&A Manager postings. I name no person; you run the search.");
  assert.equal(Meet.source("hm", K, "Hooli"), "Hooli's one open FP&A Manager posting. I name no person; you run the search.");
  assert.equal(Meet.source("hm", K, "Book of the Month"), "The open FP&A Manager postings I hold. I name no person; you run the search.");
  const read = N.ctx(IX, R, null, { core: 0.5, shown: ["a"] });
  assert.equal(Meet.source("recruiter", read, "Acme"), "Acme's 2 open FP&A Manager postings and your résumé. I name no person; you run the search.");
  assert.equal(Meet.source("faculty", KC, null), "The classes on your campus roster this term. I name no person outside the roster.");
});
test("no time estimate, no line on what is kept or sent, in the redesign's words", () => {
  const all = JSON.stringify(M);
  assert.ok(!/\b(minute|hour|day|week)s?\b/i.test(all), "no duration");
  assert.ok(!/\b(store|stored|kept|saved|sent|send|privacy)\b/i.test(all));
});

// ---------- the flag ----------
// off until its own one-line PR flips it (CLAUDE.md: a feature ships behind its flag and flips in a one-line PR)
test("MEET_REDESIGN_ENABLED is on, its comment says what it turns on, that it needs no migration and that the flip is its own PR; meet.js loads after network.js and before app.js", () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*MEET_REDESIGN_ENABLED: true,/m);
  assert.match(cfg, /Who to meet, redesigned \(2026-12-08[^]*?Off: the five tabs and the prep card, as before\. Needs no migration\s*\/\/\s*and no key; the flip is its own one-line PR\.\n\s*MEET_REDESIGN_ENABLED: true,/);
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8"), at = f => html.indexOf(`<script src="${f}"></script>`);
  assert.ok(at("network.js") > 0 && at("network.js") < at("meet.js") && at("meet.js") < at("app.js"));
  // off, the screen is today's: app.js draws the redesign only behind meetOn()
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(app, /const meetOn = \(\) => cfgOn\("MEET_REDESIGN_ENABLED"\) && !!window\.Meet;/);
  assert.match(app, /const draw = \(\) => \{\n\s*if \(meet\) return drawMeet\(\);/);
});

// ---------- the review of 2026-12-08 ----------
// a role with no open posting and no company: where("recruiter")'s first row is Handshake, never "Find them on LinkedIn"
test("a card whose first place is not LinkedIn shows that place's own label; hm and in-role show noWhere", () => {
  const empty = N.ctx(IX, { ...R, jobs: [] }, null, { core: 0.5 });
  const cs = Meet.cards(empty, null);
  assert.deepEqual(cs.map(c => [c.id, !!c.search, c.linkedin]), [["hm", false, false], ["inrole", false, false], ["recruiter", true, false]]);
  assert.equal(cs[2].search.label, Copy.network.whereLines.handshake);
  const html = Meet.cardsHtml({ co: null, note: null, cards: cs, closer: [] });
  const rec = html.slice(html.indexOf('data-card="recruiter"'));
  assert.ok(!rec.includes(M.find), "no LinkedIn words on a Handshake link");
  assert.match(rec, /href="https:\/\/app\.joinhandshake\.com\/"[^>]*>Handshake<\/a>/);
  assert.ok(!rec.includes("Searches:"));
  assert.equal((html.match(new RegExp(Copy.network.noWhere, "g")) || []).length, 2);
  const side = Meet.sideHtml({ type: "recruiter", card: cs[2], S: N.say("recruiter", empty, null), titles: null, source: "", project: "", addResume: "", profs: [] });
  assert.ok(!side.includes(M.find) && side.includes(">Handshake</a>"));
});
// the faculty sidebar: today's rows (Network.who("faculty")) in today's order, eight then "n more", each with its count,
// its line and what it covers, and the old Professor box's hint when it says more
test("faculty: today's professor rows, in today's order, eight then the rest folded; the faculty line only when the roster says something true", () => {
  const many = Array.from({ length: 11 }, (_, i) => ({ slug: `p${i}`, name: `Prof ${String.fromCharCode(75 - i)}`, title: "Professor", codes: [`TEST ${i}`], gaps: i % 2 ? [{ id: "b", name: "Budgeting & planning" }] : [] }));
  const KM = N.ctx(IX, R, null, { core: 0.5, flag: "cornell", roster: true, profs: many });
  const rows = Meet.profRows(KM), W = N.who("faculty", KM).profs;
  assert.deepEqual(rows.map(r => r.slug), W.map(p => p.slug), "today's order");
  const taught = rows.find(r => r.slug === "p1");
  assert.equal(taught.n, Copy.fill(Copy.network.teachesOf, { n: 1, m: KM.asks.length }));
  assert.match(taught.m, /^Professor · teaches budgeting & planning$/);
  const html = Meet.sideHtml({ type: "faculty", card: null, S: N.say("faculty", KM, null), titles: null, source: "", project: "", addResume: "", profs: rows, prof: rows[0].slug, faculty: Meet.facultyState(KM, false) });
  const top = html.slice(0, html.indexOf("meet-profs-more"));
  assert.equal((top.match(/data-prof=/g) || []).length, Meet.PROFS_SHOWN);
  assert.ok(html.includes(`<summary>${Copy.fill(M.moreProfs, { n: 3 })}</summary>`));
  assert.equal((html.match(/data-prof=/g) || []).length, 11, "every professor one tap away");
  assert.match(html, new RegExp(`data-prof="${rows[0].slug}" aria-pressed="true"`), "the first professor on");
  assert.ok(html.includes(Copy.fill(Copy.network.teachesOf, { n: 1, m: KM.asks.length })));
  assert.ok(html.includes(`href="#/professor/${rows[0].slug}"`), "the card of the professor on");
  // the line: what is true in each case
  assert.equal(Meet.facultyState(KM, false).ok, true);
  assert.deepEqual(Meet.facultyState(KM, true), { ok: false, line: M.noRoster });
  const none = N.ctx(IX, R, null, { core: 0.5, flag: "cornell", roster: true, profs: [many[0]] });
  assert.deepEqual(Meet.facultyState(none, false), { ok: false, line: Copy.fill(M.noProfs, { role: "FP&A Manager" }) });
  assert.equal(Meet.closer(none, null, ["faculty"], false)[0].line, Copy.fill(M.noProfs, { role: "FP&A Manager" }));
  assert.equal(Meet.closer(KM, null, ["faculty"], true)[0].line, M.noRoster);
});
// the card's "What to say" while its sidebar is open (app.js openSay): the words of the mock
test("the open card's words: \"Open on the right\" while the sidebar is open, restored on close", () => {
  assert.equal(M.openRight, "Open on the right");
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(app, /const words = opener\.textContent; opener\.textContent = MT\.openRight;/);
  assert.match(app, /if \(opener\.isConnected\) opener\.textContent = words;/);
});
// a same-named directory pick (feat/directory-wiring): the searches and the talking points use the plain name over
// the role's postings without the namesake's; the key keeps the hint (app.js drawMeet: hk, tx, Kx)
test("a hinted pick: drawMeet reads Kx and tx for every where, say, who and source, and shows CoBox.label's words", () => {
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8"), d = app.slice(app.indexOf("const drawMeet = () =>"), app.indexOf("const redraw = () => keepScroll(draw);"));
  assert.match(d, /const hk = !!s\.key && coName\(s\.key\) !== s\.key, plain = hk \? coName\(s\.key\) : s\.key;/);
  assert.match(d, /const Kx = hk \? \{ \.\.\.K, postings: K\.postings\.filter\(p => p\.company !== plain\), employers: K\.employers\.filter\(e => e\.company !== plain\) \} : K;/);
  assert.match(d, /Meet\.cards\(Kx, tx\)/); assert.match(d, /Meet\.closer\(Kx, tx,/);
  assert.match(d, /Network\.say\(type, KK, sayTarget\)/); assert.match(d, /Meet\.titles\(type, Kx\)/); assert.match(d, /Meet\.source\(type, Kx, plain\)/);
  assert.ok(!/Network\.(where|say|who)\(\w+, K,/.test(d.replace(/Network\.who\("faculty", K\)/g, "")), "no employer search or talking point reads K with the key");
  // with Kx and the plain name, the searches never carry the hint
  const Kh = { ...K, postings: K.postings.filter(p => p.company !== "Acme"), employers: K.employers.filter(e => e.company !== "Acme") };
  for (const c of Meet.cards(Kh, { company: "Acme" })) for (const o of [c.search, ...c.rest].filter(Boolean)) assert.ok(!/ACME/.test(decodeURIComponent(o.href)), o.href);
  assert.equal(N.say("hm", Kh, { company: "Acme" }).questions[0].includes("Your"), false, "no posting of the namesake read");
});
