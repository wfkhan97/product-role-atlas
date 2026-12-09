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
  assert.ok(!/Pat Example/.test(Meet.cardsHtml({ co: "Acme", note: null, cards: Meet.cards(KC, t), closer: both })), "no person named on the page");
});

// ---------- the lines ----------
test("the no-postings line: a company not on the employers' list; none for a listed one (case aside) or none", () => {
  assert.equal(Meet.noPostings(K, "Book of the Month"), Copy.fill(M.noPostings, { company: "Book of the Month", role: "FP&A Manager" }));
  assert.equal(Meet.noPostings(K, "Acme"), null);
  assert.equal(Meet.noPostings(K, "acme"), null);
  assert.equal(Meet.noPostings(K, null), null);
  // the questions about the role in general: say() reads the company with no postings
  const S = N.say("recruiter", K, { company: "Book of the Month" });
  assert.equal(S.questions[0], Copy.fill(Copy.network.approach.q.recruiter.countRole, { role: "FP&A Manager" }));
});
test("the picked project's line: present with a title, absent without; the copy text puts it after Lead with", () => {
  assert.equal(Meet.projectLine("A pricing page test plan"), "Or lead with the project you built: A pricing page test plan.");
  assert.equal(Meet.projectLine("Ends with a period."), "Or lead with the project you built: Ends with a period.");
  assert.equal(Meet.projectLine(""), ""); assert.equal(Meet.projectLine(null), "");
  const S = N.say("hm", K, { company: "Acme" });
  assert.equal(Meet.paste(S.pasteText, ""), S.pasteText, "no project: network.js's text, byte for byte");
  const t = Meet.paste(S.pasteText, Meet.projectLine("X"));
  assert.ok(t.includes(`${Copy.network.approach.leadWith}: ${S.leadWith} Or lead with the project you built: X.`));
  assert.equal(t.replace(" Or lead with the project you built: X.", ""), S.pasteText);
  const side = p => Meet.sideHtml({ type: "hm", card: Meet.cards(K, { company: "Acme" })[0], S, titles: null, source: "", project: p, addResume: "", profs: [], prof: null });
  assert.ok(side(Meet.projectLine("X")).includes("meet-project"));
  assert.ok(!side("").includes("meet-project"));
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
test("MEET_REDESIGN_ENABLED is on, its comment says what it turns on and that it needs no migration; meet.js loads after network.js and before app.js", () => {
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*MEET_REDESIGN_ENABLED: true,/m);
  assert.match(cfg, /Who to meet, redesigned \(2026-12-08[^]*?Off: the five tabs and the prep card, as before\. Needs no migration\s*\/\/\s*and no key\.\n\s*MEET_REDESIGN_ENABLED: true,/);
  const html = fs.readFileSync(path.join(web, "index.html"), "utf8"), at = f => html.indexOf(`<script src="${f}"></script>`);
  assert.ok(at("network.js") > 0 && at("network.js") < at("meet.js") && at("meet.js") < at("app.js"));
  // off, the screen is today's: app.js draws the redesign only behind meetOn()
  const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
  assert.match(app, /const meetOn = \(\) => cfgOn\("MEET_REDESIGN_ENABLED"\) && !!window\.Meet;/);
  assert.match(app, /const draw = \(\) => \{\n\s*if \(meet\) return drawMeet\(\);/);
});
