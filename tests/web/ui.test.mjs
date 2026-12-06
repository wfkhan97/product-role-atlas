// web/ui.js: the shared components' render helpers, and the shell and stylesheet that go with them. Each helper
// returns the markup its rule in style.css draws; a screen never writes that markup itself.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { web, require } from "./_load.mjs";

const UI = require(path.join(web, "ui.js"));
const css = fs.readFileSync(path.join(web, "style.css"), "utf8");
const html = fs.readFileSync(path.join(web, "index.html"), "utf8");

test("cx joins strings, arrays and { name: condition }, and drops what is falsy", () => {
  assert.equal(UI.cx("a", null, ["b", false, "c"], { d: true, e: 0 }), "a b c d");
  assert.equal(UI.cx(), "");
});

test("attrs escapes values, writes a bare name for true and drops false, null and undefined", () => {
  assert.equal(UI.attrs({ id: "x", title: 'a "b" <c>', disabled: true, hidden: false, "data-x": null }), ' id="x" title="a &quot;b&quot; &lt;c&gt;" disabled');
});

test("btn: a button by default, a link with href, its kind and size as classes, the label escaped", () => {
  assert.equal(UI.btn("Next"), '<button type="button" class="btn">Next</button>');
  assert.equal(UI.btn("Go <on>", { kind: "primary", size: "lg", id: "go", disabled: true }), '<button type="button" class="btn primary lg" id="go" disabled>Go &lt;on&gt;</button>');
  assert.equal(UI.btn("Back", { kind: "quiet", href: "#/home" }), '<a class="btn quiet" href="#/home">Back</a>');
  assert.match(UI.btn("<b>x</b>", { html: true, size: "sm" }), /class="btn sm"><b>x<\/b></);
});

test("close is the one × with its name; the string a screen can find and replace", () => {
  assert.equal(UI.close("Close"), '<button type="button" class="close" aria-label="Close">×</button>');
  assert.equal(UI.close("Close", { id: "fb-close" }), '<button type="button" class="close" id="fb-close" aria-label="Close">×</button>');
});

test("chip: a span that names, a button that toggles with aria-pressed, a link, a pick with its ×", () => {
  assert.equal(UI.chip("SQL"), '<span class="chip">SQL</span>');
  assert.equal(UI.chip("Remote", { pressed: true, count: "4,988" }), '<button type="button" class="chip on" aria-pressed="true">Remote<span class="n">4,988</span></button>');
  assert.equal(UI.chip("Remote", { pressed: false }), '<button type="button" class="chip" aria-pressed="false">Remote</button>');
  assert.match(UI.chip("Roundtable", { href: "#/x", on: true }), /^<a class="chip on" href="#\/x" aria-current="page">/);
  assert.match(UI.chip("PMM", { on: true, remove: "Remove PMM" }), /<span class="chip on chip-pick">PMM<button type="button" class="chip-x" aria-label="Remove PMM">×<\/button><\/span>/);
});

test("pill, eyebrow, spinner, callout, status and field draw their classes", () => {
  assert.equal(UI.pill("Beginner"), '<span class="pill">Beginner</span>');
  assert.equal(UI.pill("Intermediate", "blue"), '<span class="pill blue">Intermediate</span>');
  assert.equal(UI.eyebrow("Skills", "h3"), '<h3 class="eyebrow">Skills</h3>');
  assert.equal(UI.eyebrow("Skills", "script"), '<p class="eyebrow">Skills</p>');
  assert.equal(UI.spinner(), '<span class="spinner" aria-hidden="true"></span>');
  assert.equal(UI.callout({ title: "Writing", body: "<p>Keep this open.</p>", spinner: true, role: "status" }), '<div class="callout busy" role="status"><span class="spinner" aria-hidden="true"></span><div><b>Writing</b><p>Keep this open.</p></div></div>');
  assert.equal(UI.status("Add a role", { tone: "error", id: "e" }), '<p class="status error" id="e" role="alert">Add a role</p>');
  assert.equal(UI.status("Copied."), '<p class="status" aria-live="polite">Copied.</p>');
  assert.equal(UI.field({ label: "Email", id: "em", type: "email", placeholder: "you@school.edu" }), '<label class="field"><span class="field-label">Email</span><input type="email" placeholder="you@school.edu" id="em"></label>');
  assert.match(UI.field({ type: "select", value: "b", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] }), /<option value="b" selected>B<\/option>/);
});

test("the shell loads ui.js before every screen's script, and sets a chosen theme before the stylesheet", () => {
  const at = f => html.indexOf(`<script src="${f}"></script>`);
  assert.ok(at("ui.js") > 0 && at("ui.js") < at("pick.js") && at("ui.js") < at("app.js"));
  assert.ok(html.indexOf('localStorage.getItem("theme")') > 0 && html.indexOf('localStorage.getItem("theme")') < html.indexOf('href="style.css"'));
});

test("style.css has one rule set per component, on the tokens, and no second copy", () => {
  for (const sel of [".btn {", ".btn.sm {", ".btn.lg {", "button.close {", ".chip {", ".seg {", ".sr-only {", ".status {"]) {
    assert.equal(css.split("\n" + sel).length - 1, 1, `${sel} is defined once`);
  }
  assert.match(css, /\.btn:disabled, \.btn\[aria-disabled="true"\] \{ opacity: 0\.5;/);
  assert.match(css, /\.chip\.on, \.chip\[aria-pressed="true"\] \{/);
  // a screen sizes a button with .sm or .lg, never with a rule of its own
  assert.ok(!/\.(wait|guide-f|sm-plan|sp-next|q-actions) \.btn(\.big)? \{[^}]*(padding|min-height)/.test(css), "a screen resizes .btn with its own rule");
  // depth and motion come from the tokens: no literal black shadow or scrim
  assert.ok(!/rgba\(0, 0, 0/.test(css), "a literal black shadow or scrim in style.css");
  // the open flow's step frame is scoped to its page: the Skill path game's page carries the same class name
  assert.ok(!/^\.sp (\{|h1)/m.test(css), "a bare .sp rule in style.css");
});

test("skel: a grey placeholder, its known kinds as classes and nothing else", () => {
  assert.equal(UI.skel(), '<span class="skel"></span>');
  assert.equal(UI.skel("w70", "tall", "x\" onload=\""), '<span class="skel w70 tall"></span>');
  assert.match(css, /^\.skel \{/m);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.skel \{ animation: none; \} \}/);
});

// ---------- the chat family (2026-12-06) ----------
test("bot: the robot's head, decoration unless it is given a name", () => {
  assert.match(UI.bot(), /^<svg class="fd-bot fd-bot-sm" width="32" height="32" viewBox="0 0 40 40" aria-hidden="true" focusable="false">/);
  assert.match(UI.bot(24, { label: 'Ask "GradBuddy"' }), /width="24" height="24" viewBox="0 0 40 40" role="img" aria-label="Ask &quot;GradBuddy&quot;"/);
  assert.match(UI.bot("x"), /width="32"/);
});

test("bubble: who speaks is told by side, the robot and a hidden prefix, never by colour alone", () => {
  const b = UI.bubble("<p>Pick a role.</p>", { title: "What role?", id: "m1" });
  assert.match(b, /^<div class="msg bot" id="m1"><svg class="fd-bot fd-bot-sm"/);
  assert.match(b, /<div class="msg-body"><span class="sr-only">GradBuddy: <\/span><p class="msg-title">What role\?<\/p><p>Pick a role\.<\/p><\/div><\/div>$/);
  const me = UI.bubble(UI.esc("PMM <x>"), { from: "me" });
  assert.equal(me, '<div class="msg me"><div class="msg-body"><span class="sr-only">You: </span>PMM &lt;x&gt;</div></div>');
  assert.ok(!/fd-bot/.test(me), "the person's message has no robot");
  assert.match(UI.bubble("x", { from: "me", who: "Du:" }), /<span class="sr-only">Du: <\/span>/);
  // a title belongs to GradBuddy's question; a person's answer has none
  assert.ok(!/msg-title/.test(UI.bubble("x", { from: "me", title: "T" })));
});

test("bubble: an earlier answer carries its Change, a button that names what it changes", () => {
  const b = UI.bubble("Product Marketing Manager", { from: "me", change: { label: "Change", aria: "Change your role", id: "ch-role", attrs: { "data-step": "role" } } });
  assert.match(b, /<\/div><button type="button" class="linkish link msg-change" id="ch-role" aria-label="Change your role" data-step="role">Change<\/button><\/div>$/);
  assert.match(UI.bubble("x", { from: "me", change: {} }), /class="linkish link msg-change">Change<\/button>/);
  assert.ok(!/msg-change/.test(UI.bubble("x", { change: { label: "Change" } })), "GradBuddy's message has no Change");
});

test("module: a quiet box of controls, a group named by its title, or a fold", () => {
  assert.equal(UI.module({ body: "<p>x</p>" }), '<div class="msg-mod"><div class="msg-mod-body"><p>x</p></div></div>');
  assert.equal(UI.module({ title: "Copy a prompt", id: "ai", body: "b", cls: "wide" }), '<div class="msg-mod wide" id="ai" role="group" aria-labelledby="ai-t"><p class="msg-mod-title" id="ai-t">Copy a prompt</p><div class="msg-mod-body">b</div></div>');
  assert.equal(UI.module({ fold: { summary: "Don't have your resume on this device?" }, body: "b", id: "paste" }), '<details class="msg-mod fold" id="paste"><summary class="msg-mod-sum">Don\'t have your resume on this device?</summary><div class="msg-mod-body">b</div></details>');
  assert.match(UI.module({ fold: { summary: "What I'm doing", open: true }, body: "" }), /^<details class="msg-mod fold" open><summary/);
  assert.match(UI.module({ fold: { summary: "<b>" } }), /<summary class="msg-mod-sum">&lt;b&gt;<\/summary>/);
});

test("steps: each state is a glyph and a word, the running one is the current step", () => {
  const s = UI.steps([{ text: "Read your resume", state: "done" }, { text: "Writing", state: "running" }, { text: "Check", state: "waiting" }, { text: "Odd", state: "x" }], { label: "What I'm doing" });
  assert.match(s, /^<ol class="steplines" aria-label="What I'm doing">/);
  const li = s.match(/<li[^>]*>.*?<\/li>/g);
  assert.equal(li.length, 4);
  assert.match(li[0], /^<li class="stepline done"><svg class="stepline-g"[^>]*aria-hidden="true"[^>]*><path d="M3 8.5l3.2 3L13 4.5"\/><\/svg><span class="stepline-t">Read your resume<\/span><span class="stepline-s">Done<\/span><\/li>$/);
  assert.match(li[1], /^<li class="stepline running" aria-current="step">.*<span class="stepline-s">Now<\/span>/);
  assert.match(li[2], /^<li class="stepline waiting">.*<circle cx="8" cy="8" r="5.5"\/>.*<span class="stepline-s">Next<\/span>/);
  assert.match(li[3], /^<li class="stepline waiting">/, "an unknown state is waiting");
  assert.match(UI.steps([{ text: "a", state: "done", label: "Fertig" }]), /<span class="stepline-s">Fertig<\/span>/);
  assert.equal(UI.steps(), '<ol class="steplines"></ol>');
});

test("thread: a polite log of the messages and a composer with a real label, 44 px targets in style.css", () => {
  const t = UI.thread({ id: "intake", label: "Your setup chat", items: ["<div>a</div>", "<div>b</div>"], composer: { label: "Type a company name", hideLabel: true, placeholder: "Type a company", send: "Next", hint: "Up to three." } });
  assert.match(t, /^<div class="thread" id="intake"><div class="thread-log" id="intake-log" role="log" aria-live="polite" aria-label="Your setup chat"><div>a<\/div><div>b<\/div><\/div>/);
  assert.match(t, /<form class="composer" id="intake-form" novalidate><label class="composer-lab sr-only" for="intake-form-q">Type a company name<\/label>/);
  assert.match(t, /<div class="composer-row"><input type="text" id="intake-form-q" name="q" placeholder="Type a company" autocomplete="off" aria-describedby="intake-form-hint"><button type="submit" class="btn primary composer-send" id="intake-form-send">Next<\/button><\/div><p class="composer-hint" id="intake-form-hint">Up to three\.<\/p><\/form><\/div>$/);
  // a textarea, a value, a disabled box and button; no composer at all
  const c = UI.thread({ composer: { id: "ask-c", label: "Message GradBuddy", multiline: true, value: "hi <b>", disabled: true, maxlength: 200 } });
  assert.match(c, /<label class="composer-lab" for="ask-c-q">Message GradBuddy<\/label>/);
  assert.match(c, /<textarea rows="1" id="ask-c-q" name="q" maxlength="200" disabled autocomplete="off">hi &lt;b&gt;<\/textarea><button type="submit" class="btn primary composer-send" id="ask-c-send" disabled>Send<\/button>/);
  assert.equal(UI.thread({ composer: null }), '<div class="thread" id="thread"><div class="thread-log" id="thread-log" role="log" aria-live="polite"></div></div>');
  assert.match(css, /\.composer-row > input, \.composer-row > textarea \{[^}]*min-height: 44px/);
  assert.match(css, /\.composer-send \{[^}]*min-height: 44px/);
  assert.match(css, /\.msg-mod-sum \{[^}]*min-height: 44px/);
  assert.match(css, /\.msg-change \{[^}]*min-height: 44px/);
});

test("sidebar: a labelled dialog, non-modal as drawn, hidden until opened, with its × and a pinned foot", () => {
  const s = UI.sidebar({ id: "steps", title: "A metrics case", eyebrow: "<span>Example · A sourced list</span>", body: "<p>b</p>", foot: '<a class="btn primary" href="#">Start building</a>', closeLabel: "Close the steps" });
  assert.match(s, /^<aside class="sidebar" id="steps" role="dialog" aria-modal="false" aria-labelledby="steps-h" hidden>/);
  assert.match(s, /<div class="sidebar-head"><div class="sidebar-eyebrow"><span>Example · A sourced list<\/span><\/div><button type="button" class="close sidebar-x" aria-label="Close the steps" data-sidebar-close>×<\/button><\/div><h2 class="sidebar-title" id="steps-h" tabindex="-1"><span>A metrics case<\/span><\/h2>/);
  assert.match(s, /<div class="sidebar-body"><p>b<\/p><\/div><div class="sidebar-foot"><a class="btn primary" href="#">Start building<\/a><\/div><\/aside>$/);
  const ask = UI.sidebar({ title: "Ask GradBuddy", bot: true, open: true });
  assert.match(ask, /^<aside class="sidebar open" id="sidebar" role="dialog" aria-modal="false" aria-labelledby="sidebar-h">/);
  assert.match(ask, /<div class="sidebar-head"><h2 class="sidebar-title" id="sidebar-h" tabindex="-1"><svg class="fd-bot fd-bot-sm" width="24"[^]*<\/svg><span>Ask GradBuddy<\/span><\/h2><button type="button" class="close sidebar-x" aria-label="Close" data-sidebar-close>×<\/button><\/div>/);
  assert.ok(!/sidebar-foot/.test(ask), "no foot when none is given");
  // covers the screen on a phone, slides only for a person who did not ask for less motion
  assert.match(css, /@media \(max-width: 640px\) \{\n  \.sidebar \{ top: 0; z-index: var\(--z-dialog\); width: 100vw;/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.sidebar \{ transition: none; \} \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.stepline\.running \.stepline-g \{ animation: none; \} \}/);
});

test("the chat family's rules use the tokens: no literal colour", () => {
  const a = css.indexOf("/* ---------- the chat family"), b = css.indexOf("/* ---------- end of the chat family");
  assert.ok(a > 0 && b > a);
  const block = css.slice(a, b);
  assert.ok(!/#[0-9a-f]{3,6}\b|rgba?\(|oklch\(|hsl\(/i.test(block), "a literal colour in the chat family's rules");
  for (const sel of [".msg {", ".msg.me {", ".msg-mod {", ".stepline {", ".thread-log {", ".composer {", ".sidebar {", ".sidebar-scrim {"])
    assert.equal(css.split("\n" + sel).length - 1, 1, `${sel} is defined once`);
});

test("spacing on one element is a class on the token scale, never a fixed style attribute", () => {
  const games = fs.readdirSync(path.join(web, "games")).filter(f => f.endsWith(".js")).map(f => path.join("games", f));
  for (const f of ["app.js", "classes.js", "skillmap.js", "gameshell.js", "guide.js", "launcher.js", "map.js", ...games]) {
    const src = fs.readFileSync(path.join(web, f), "utf8");
    const fixed = src.match(/ style="[^"$]*"/g) || [];
    assert.deepEqual(fixed, [], `${f}: a style attribute with a fixed value`);
  }
});
