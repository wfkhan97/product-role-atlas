// The plain kind on the browser side (2026-12-07; the writer sends build_with.kind "plain_tools" with
// OPEN_PLAIN_TOOLS_ENABLED, a kind the kit file lacks): the guide file names it by its label and asks about no plugin;
// a card of a kit kind keeps its plugin line. The screens are held by tests/ui/uat_leftovers.spec.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { require, web, readJson } from "./_load.mjs";

const PG = require(path.join(web, "project_guide.js"));
const Quests = require(path.join(web, "quests.js"));
const kit = readJson("build_kit.json");
const TOOLS = [{ name: "A spreadsheet", url: null, free: null, own: false }, { name: "A web browser", url: null, free: null, own: false }];
const card = kind => ({ id: "x", kind: "side_project", level: "side", project_level: "beginner", title: "A market map", ship: "A one-page map.", steps: ["One.", "Two."], prompt: "Help me.",
  build_with: [{ name: (Quests.kindOf(kit, kind) || { label: kind }).label, note: "", kind, tools: kind === "plain_tools" ? TOOLS : [{ name: "Canva", url: "https://www.canva.com", free: "free plan", own: false }] }],
  live_on: [], share: null, atlas_skills: [] });
const assistant = tools => ({ company: "", tools, background: { tech: "", tools: [], skills: [] } });
const o = { kit, role: { id: "pmm", label: "Product Marketing Manager" }, answers: {}, date: "2026-12-07", skills: [] };

test("the plain kind's label is the kind's words, never its id", () => {
  assert.equal(Quests.kindOf(kit, "plain_tools").label, "Tools you already have");
  const h = PG.html(card("plain_tools"), { ...o, assistant: assistant(TOOLS.map(t => t.name)) });
  assert.ok(h.includes("Tools you already have"));
  assert.ok(h.includes("A spreadsheet") && h.includes("A web browser"));
  assert.ok(!h.includes("plain_tools"));
});

test("the guide's assistant part asks about no plugin for the plain kind, and still does for a kit kind", () => {
  const plain = PG.html(card("plain_tools"), { ...o, assistant: assistant(TOOLS.map(t => t.name)) });
  assert.ok(!/plugin or connector/.test(plain));
  const kitKind = PG.html(card("design_decks"), { ...o, assistant: assistant(["Canva"]) });
  assert.ok(/plugin or connector for Canva/.test(kitKind));
});
