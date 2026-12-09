// OPEN_FOCUS_PARTS_ENABLED (2026-12-08, shipped off): with a focus, the <focus> block carries one more line
// (Quests.FOCUS_PARTS_LINE): a tool, a test with real people or a kind of thing to build that the person's words name
// applies to every project, and a project that cannot meet one says so in a "why_person" sentence. Off, or on with no
// focus, the request is the bytes of before; /api/open reads the line from web/config.js and passes `focus_parts`.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { require, web } from "./_load.mjs";

const Q = require(path.join(web, "quests.js"));
const OpenApi = require(path.join(web, "api", "open.js"));
const KIT = { kinds: [{ id: "writing", label: "Docs", fields: "all", examples: [{ name: "Google Docs" }] }], places: [{ id: "linkedin", label: "LinkedIn", type: "social", fields: "all", default: true }], portfolio_hosts: [] };
const MAP = { role: { id: "product.pm", label: "Product Manager", field: "product" }, role_class: { field: "product", roles: [{ id: "product.pm", label: "Product Manager" }] }, tree: { nodes: [{ id: "roadmap", name: "Roadmapping", state: "must build" }] } };
const input = { map: MAP, resume: "r", answers: {}, kit: KIT };
const req = x => JSON.stringify(Q.request({ ...input, ...x }));
const FOCUS = "a focus the person typed";

test("off: the request is the bytes of before, with a focus and without", () => {
  assert.equal(req({ focus_parts: false, focus: FOCUS }), req({ focus: FOCUS }));
  assert.equal(req({ focus_parts: false }), req({}));
});

test("on with no focus is off: no focus, an empty one or spaces give the bytes of before", () => {
  for (const focus of [undefined, "", "   "]) assert.equal(req({ focus_parts: true, focus }), req({}), JSON.stringify(focus));
});

test("on with a focus: the line sits once inside <focus>, after its instruction and before the person's words", () => {
  const msg = Q.request({ ...input, focus: FOCUS, focus_parts: true }).messages[0].content;
  assert.equal(msg.split(Q.FOCUS_PARTS_LINE.trim()).length - 1, 1, "once");
  assert.ok(msg.startsWith("<focus>\n# What the person said they want"));
  assert.ok(msg.includes(`${Q.FOCUS_PARTS_LINE}\n${FOCUS}\n</focus>`), "the last instruction line, then the words");
  assert.equal(msg.replace(Q.FOCUS_PARTS_LINE, ""), Q.request({ ...input, focus: FOCUS }).messages[0].content, "the only change");
  assert.match(Q.FOCUS_PARTS_LINE, /every project/);
  assert.match(Q.FOCUS_PARTS_LINE, /"why_person"/, "says so on a part the card already shows (Why you)");
  assert.equal(Q.focusBlock(FOCUS), Q.focusBlock(FOCUS, { parts: false }));
});

test("the answer needs no new field: why_person is in the schema and required, and no new key was added", () => {
  const item = Q.SCHEMA.properties.projects.items;
  assert.ok(item.properties.why_person && item.required.includes("why_person"));
  assert.deepEqual(Object.keys(item.properties).filter(k => /part|cannot|miss/.test(k)), [], "no new key");
});

test("the flag: named for /api/open, off in OFF, off in web/config.js, and passed as the writer switch focus_parts", () => {
  assert.equal(OpenApi.FLAG_NAMES.focusParts, "OPEN_FOCUS_PARTS_ENABLED");
  assert.equal(OpenApi.OFF.focusParts, false);
  const cfg = fs.readFileSync(path.join(web, "config.js"), "utf8");
  assert.match(cfg, /^\s*OPEN_FOCUS_PARTS_ENABLED: false,/m, "shipped off");
  assert.equal(OpenApi.flags(path.join(web, "config.js")).focusParts, false);
  assert.deepEqual(OpenApi.writerSwitches({ ...OpenApi.OFF, focusParts: true }), { focus_parts: true });
  assert.deepEqual(OpenApi.writerSwitches(OpenApi.OFF), {}, "off adds no key");
});
