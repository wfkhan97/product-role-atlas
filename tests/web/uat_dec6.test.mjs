// The owner's run-through of 2026-12-06, milestone 1: three flags in web/config.js, each with today's screen as its
// fallback. UAT_COPY_ENABLED (the words he asked for, with the front door), FEEDBACK_PROMPT_ENABLED (the prompt that
// asks on its own; a config without the key asks as before), UAT_LAYOUT_ENABLED (body.uat-layout centers the flow's
// screens; question 1's company is the shared chip). Most of the switches sit inside app.js's screens, which node does
// not draw, so those are held by their source; the pure parts (Feedback.promptOn, ProjectGuide's level words, UI.chip,
// the copy) are called in both states.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";
import { checkAll } from "../../evals/copy_lib.mjs";

const Copy = require(path.join(web, "copy.js"));
const UI = require(path.join(web, "ui.js"));
const PG = require(path.join(web, "project_guide.js"));
const feedback = require(path.join(web, "feedback.js"));
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const css = fs.readFileSync(path.join(web, "style.css"), "utf8");
const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");

test("config.js: the three flags are plain booleans, on, off and on on this branch, each under its comment", () => {
  assert.match(cfg, /^\s*UAT_COPY_ENABLED: true,/m);
  assert.match(cfg, /^\s*FEEDBACK_PROMPT_ENABLED: false,/m);
  assert.match(cfg, /^\s*UAT_LAYOUT_ENABLED: true,/m);
  assert.match(cfg, /A missing key reads as on/);
});

test("FEEDBACK_PROMPT_ENABLED: only false stops the prompt; a missing key and true ask as before; the box is enabled()'s alone", () => {
  const C = { SUPABASE_URL: "https://x.supabase.co/", SUPABASE_PUBLISHABLE_KEY: "pk", FEEDBACK_ENABLED: true };
  const F = config => feedback({ config: () => config });
  assert.equal(F(C).promptOn(), true, "no key: as before 2026-12-06");
  assert.equal(F({ ...C, FEEDBACK_PROMPT_ENABLED: true }).promptOn(), true);
  assert.equal(F({ ...C, FEEDBACK_PROMPT_ENABLED: false }).promptOn(), false);
  assert.equal(F({ ...C, FEEDBACK_PROMPT_ENABLED: false }).enabled(), true, "the footer's box stays on");
  assert.equal(feedback({}).promptOn(), true, "no config at all: as before");
  // app.js: the guard sits before the rule and before any mark, so an off prompt is never counted as asked
  const fn = app.slice(app.indexOf("function maybePrompt("), app.indexOf("setInterval(() => { if (document.visibilityState"));
  const guard = fn.indexOf("if (Feedback.promptOn && !Feedback.promptOn()) return false;");
  assert.ok(guard > 0, "maybePrompt reads promptOn");
  assert.ok(guard < fn.indexOf("Feedback.due(") && guard < fn.indexOf("markAsked"), "before the rule and the marks");
  assert.match(app, /ff\.onclick = \(\) => openFeedback\(\{ prompted: false \}\)/, "the footer's link opens the box whatever the prompt flag");
});

test("UAT_COPY_ENABLED: the owner's words, kept beside the old ones (off draws the old), under the copy rule", () => {
  const P = Copy.map.open.projects, K = Copy.map.open.picked, W = Copy.map.front.wait;
  assert.deepEqual(P.levelsUat, { beginner: "Quick win", intermediate: "Stretch" });
  assert.deepEqual(P.levelsPlain, { beginner: "No experience needed", intermediate: "A step further" }, "off: as before");
  assert.equal(P.noneUat, "These don't suit me"); assert.equal(P.none, "None of these");
  assert.equal(K.backUat, "See generated projects"); assert.equal(K.back, "See the other two");
  assert.equal(K.promptUat, "Your starter prompt for the tool you will build with"); assert.equal(K.prompt, "Your starter prompt");
  assert.equal(W.leadUat, "This takes a couple of minutes. Please keep this tab open."); assert.equal(W.lead, "This takes about one minute. Keep this tab open.");
  assert.deepEqual(checkAll([P.levelsUat.beginner, P.levelsUat.intermediate, P.noneUat, K.backUat, K.promptUat, W.leadUat].map((text, i) => ({ path: String(i), text }))), []);
});

test("UAT_COPY_ENABLED in app.js: every switch reads uatCopyOn(), which needs the front door; off, each draws what it drew", () => {
  assert.match(app, /const uatCopyOn = \(\) => frontDoorOn\(\) && !!\(window\.CONFIG \|\| \{\}\)\.UAT_COPY_ENABLED;/);
  // the door: no lead, "Example · <kind>", no Ask box
  assert.match(app, /uatCopyOn\(\) \? \{ heading: D\.examples, lead: "", tag: D\.tag, plain: true \} : \{ heading: D\.examples, lead: D\.examplesLead, tag: D\.tag, sample: D\.sample \}/);
  assert.match(app, /if \(!slot \|\| !askOn\(\) \|\| uatCopyOn\(\)\) return;/);
  // home: no "Go on to …", no Jobs that fit you and Who to meet
  assert.match(app, /if \(uatCopyOn\(\)\) return "";   \/\/ the owner, 2026-12-06/);
  assert.match(app, /\$\{home && !uatCopyOn\(\) \? frontOnward\(held\) : ""\}/);
  assert.match(app, /uatCopyOn\(\) \? P\.noneUat : P\.none/);
  // the picked project: Back (two parts pages and the one-page foot), the prompt's heading (two), the guide's levels
  assert.equal(app.split("uatCopyOn() ? K.backUat : K.back").length - 1, 3);
  // (three since milestone 2: the Build part of BUILD_GUIDE_ENABLED draws the prompt's heading too)
  assert.equal(app.split("uatCopyOn() ? K.promptUat : K.prompt").length - 1, 3);
  assert.match(app, /\.\.\.\(uatCopyOn\(\) \? \{ levels: P\.levelsUat \} : \{\}\)/, "off: the guide's options as before");
  assert.match(app, /uatCopyOn\(\) \? W\.leadUat : W\.lead/);
  assert.doesNotMatch(app, /P\.levelsPlain\[/, "the level words go through uatLevels()");
});

test("the guide and the brief print the screen's level words when given, WORDS.levels otherwise", () => {
  const c = { title: "A launch brief", ship: "A brief.", project_level: "beginner", steps: ["One."], prompt: "Go." };
  const lv = Copy.map.open.projects.levelsUat;
  assert.ok(PG.html(c, {}).includes(">Beginner<"), "off: as before");
  assert.ok(PG.html(c, { levels: lv }).includes(">Quick win<"));
  assert.ok(!PG.html(c, { levels: lv }).includes("Beginner"), "the embedded brief too");
  assert.match(PG.brief({ ...c, project_level: "intermediate" }, { levels: lv }), /Stretch/);
  assert.match(PG.brief({ ...c, project_level: "intermediate" }, {}), /Intermediate/);
  assert.ok(PG.html({ ...c, project_level: "other" }, { levels: lv }).length > 0, "a level with no words prints none");
});

test("UAT_LAYOUT_ENABLED: body.uat-layout only with the flag and the front door; every layout rule scoped under it", () => {
  assert.match(app, /const uatLayoutOn = \(\) => frontDoorOn\(\) && !!\(window\.CONFIG \|\| \{\}\)\.UAT_LAYOUT_ENABLED;/);
  assert.match(app, /b\.toggle\("uat-layout", uatLayoutOn\(\) && FRONT_LOOK\.has\(name\)\);/);
  const block = css.slice(css.indexOf("the UAT layout pass"));
  const rules = block.split("\n").filter(l => /\{/.test(l) && !l.trim().startsWith("/*"));
  assert.ok(rules.length >= 6);
  for (const r of rules) for (const sel of r.slice(0, r.indexOf("{")).split(",")) assert.match(sel.trim(), /^body\.uat-layout /, sel);
  // the mocks' widths
  assert.match(block, /:has\(> \.fd-door\)[^{]*\{ max-width: 1080px; margin-inline: auto; \}/);
  assert.match(block, /body\.uat-layout \.pj-one \{ max-width: 820px; \}/);
  assert.match(block, /body\.uat-layout \.main > \.page\.pj-page \{ max-width: none; \}/);
});

test("the company chip: UI.chip's × apart from the name with no box of its own, behind the flag; a pick by pointer leaves no focus ring", () => {
  const h = UI.chip("Harvey", { on: true, id: "fd-co-on", remove: "Remove Harvey", attrs: { id: "fd-co-drop" } });
  assert.equal(h, '<span class="chip on chip-pick" id="fd-co-on">Harvey<button type="button" class="chip-x" aria-label="Remove Harvey" id="fd-co-drop">×</button></span>');
  assert.match(css, /\n\.chip-pick \{ gap: var\(--space-2\);/, "space between the name and the ×");
  assert.match(css, /\n\.chip-pick \.chip-x \{[^}]*border: 0;[^}]*background: transparent;/, "no button box");
  assert.match(app, /uatLayoutOn\(\) \? UI\.chip\(flow\.company, \{ on: true, id: "fd-co-on", remove: fill\(C\.remove, \{ company: flow\.company \}\), attrs: \{ id: "fd-co-drop" \} \}\) : `<span class="chip on" id="fd-co-on">/);
  assert.match(app, /pickCo\(h\[s\.cohi\]\.name, true\)/, "Enter still lands on the ×");
  assert.match(app, /if \(d && \(kb \|\| !uatLayoutOn\(\)\)\) d\.focus\(\);/);
  // no other screen draws .chip-x, so the shared rule changes nothing with the flag off
  // (web/intake_chat.js draws the same picked chip, with its research note inside, behind CONFIG.CHAT_INTAKE_ENABLED)
  for (const f of fs.readdirSync(web).filter(f => f.endsWith(".js") && f !== "ui.js" && f !== "intake_chat.js")) assert.ok(!fs.readFileSync(path.join(web, f), "utf8").includes("chip-x"), f);
});
