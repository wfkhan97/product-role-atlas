// The UI harness's test object: `test` with a `visitor` fixture that puts a page in one of four states, and the
// helpers gotoHash, waitForScreen and axe. Specs import { test, expect } from here.
//
// The keys the site keeps in localStorage, and where web/app.js sets them:
//   door.email, door.where, door.seen   keepDoor(), app.js line 546-547; home() calls it for the Tally return
//                                       #/home?email=…&where=… (app.js line 607-610), the native Continue and Skip
//                                       call it too (line 583, 587). doorKept() reads them (line 366).
//   maps.session                        web/auth.js KEY (line 37), written by keep() after the magic link lands
//                                       (Auth.takeHash, called by route(), app.js line 495-497) or after a code
//                                       (verifyCode). The code sign-in then sets door.email and door.seen (app.js line 799).
//
// Writes the site would send to production are stubbed: every POST to the Supabase REST API (/rest/v1/: the funnel
// events, the waitlist, feedback, the saved state) answers 201 here and never leaves the machine. Reads, GoTrue,
// Storage and the third-party scripts (Tally, cdnjs, Google Fonts) go through as they are.
import { test as base, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const FRONT_FLAGS = ["FRONT_DOOR_ENABLED", "SIDE_MENU_ENABLED", "ASK_ENABLED"];
const FRONT_MODE = process.env.FRONT_FLAGS === "on" || process.env.FRONT_FLAGS === "file" ? process.env.FRONT_FLAGS : "off";
const CONFIG_FILE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "config.js"), "utf8");
export const FRONT = Object.fromEntries(FRONT_FLAGS.map(k => [k, FRONT_MODE === "on" || (FRONT_MODE === "file" && new RegExp(`^\\s*${k}:\\s*true,`, "m").test(CONFIG_FILE))]));
export const FRONT_ON = FRONT.FRONT_DOOR_ENABLED;
export const SESSION_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), ".session.json");
export const CAMPUS_EMAIL = "ui-harness@cornell.edu";
export const GENERAL_EMAIL = "ui-harness@gmail.com";

// The screen a route draws, read from what it puts on the page: the router sets no data-screen attribute, so each
// screen has a selector it draws only when it is done (the default: the page's h1 inside #main).
const SCREEN_READY = {
  door: "#main section.door",
  home: FRONT_ON ? "#main #fd-goal, #main #fd-gate" : "#main .home-page .verbs a.verb",
  signin: "#main #si",
};
export async function waitForScreen(page, name) {
  await page.locator(SCREEN_READY[name] || "#main .page h1").first().waitFor({ state: "visible" });
  return page;
}
export async function gotoHash(page, hash) {
  const h = hash.startsWith("#") ? hash : "#" + hash;
  if (page.url().startsWith("http") && new URL(page.url()).pathname === "/") await page.evaluate(x => { location.hash = x; }, h);
  else await page.goto("/" + h);
  return page;
}
// WCAG 2.1 A and AA: the violations, never a failure (the audit decides what to fix)
export async function axe(page, name) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  if (name) base.info().annotations.push({ type: "axe", description: `${name}: ${r.violations.length} violations (${r.violations.map(v => v.id).join(", ") || "none"})` });
  return r.violations;
}

// console errors that are expected locally: the functions without their keys (503, 404 from /api/*), and loads a
// third party refused or the sandbox blocked
export const EXPECTED_CONSOLE = [/\/api\/(infer|tree)/, /status of (503|404)/, /net::ERR_(BLOCKED|FAILED|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|CONNECTION)/, /tally\.so|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/];
export const unexpected = errors => errors.filter(e => !EXPECTED_CONSOLE.some(re => re.test(e.text) || re.test(e.url)));

// Every spec states the accounts flag it tests (2026-12-02): web/config.js is served to the page with
// ACCOUNTS_ENABLED false, whatever the file holds, so the flip of that one line changes no spec written for the open
// site; a spec of the signed-in site sets it on in the page (tests/ui/accounts.spec.mjs: an init script, which runs
// after config.js assigns CONFIG and wins over this). The functions behind /api/* still read the real file.
// The front door's three flags (FRONT_DOOR_ENABLED, SIDE_MENU_ENABLED, ASK_ENABLED) by the env FRONT_FLAGS: unset,
// served false whatever the file holds; `on`, served true whatever it holds; `file`, as the file holds them. FRONT_ON
// says which site the run serves (with `file`, the file's FRONT_DOOR_ENABLED), so a spec of a screen the front door
// replaces skips itself and a spec of one it keeps states both expectations. A front spec turns its flags on in the
// page (setFlags, an init script, which wins) and runs the same either way.
// config.js's text with the front door's three flags as FRONT_FLAGS says (stamped.spec.mjs writes its copy with it)
export const frontConfig = text => FRONT_MODE === "file" ? text : FRONT_FLAGS.reduce((t, k) => t.replace(new RegExp(`^(\\s*)${k}:\\s*(true|false),`, "m"), `$1${k}: ${FRONT_MODE === "on"},`), text);
// Milestone 3 of 2026-12-06 (the door of the Main mock, the intake as one thread, Ask's setup chat): served off to every
// spec, whatever the file holds, so the specs of the three questions and the old door keep testing what the flags' off
// state draws; the specs of the shipped flow (uat_dec6, uat_m2, uat_m3) open with `shipped` and get the file as it is
export const M3_FLAGS = ["FRONT_DOOR_CHAT_ENABLED", "CHAT_INTAKE_ENABLED", "ASK_THREAD_ENABLED", "MEET_REDESIGN_ENABLED", "EXPLORE_ROLES_ENABLED"];
const m3Off = text => M3_FLAGS.reduce((t, k) => t.replace(new RegExp(`^(\\s*)${k}:\\s*(true|false),`, "m"), "$1" + k + ": false,"), text);
// `shipped` (2026-12-06, the workshop of 2026-12-07): web/config.js served exactly as the file holds it, every flag as it
// ships (the specs of the flow the students use: uat_dec6, uat_m2, uat_m3), with only ACCOUNTS_ENABLED held off as above
// (the file has it off too; a flip of it changes no spec)
export async function accountsOff(context, { shipped = false } = {}) {
  await context.route(/\/config\.js(\?[^#]*)?$/, async route => {
    const r = await route.fetch();
    const text = (await r.text()).replace(/^(\s*)ACCOUNTS_ENABLED:\s*true,/m, "$1ACCOUNTS_ENABLED: false,");
    return route.fulfill({ response: r, body: shipped ? text : m3Off(frontConfig(text)) });
  });
}

// A finished intake, with the front door on: the goal and three projects held in this browser (open.tree as web/app.js
// openTree() reads it, the cards as Quests.cardOf makes them from /api/open's answer), so Routes.FrontGate opens every
// screen and home draws the cards without asking the writer. visitor.open seeds it when FRONT_ON unless the storage
// names open.tree itself; `intake: false` leaves it out.
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAP = JSON.parse(fs.readFileSync(path.join(HERE, "..", "fixtures", "apprentice", "pmm-nyc", "map.json"), "utf8"));
const KIT = JSON.parse(fs.readFileSync(path.join(HERE, "..", "..", "web", "data", "build_kit.json"), "utf8"));
const heldCard = (i, title, kind, level) => require("../../web/quests.js").cardOf({
  id: `p${i}`, level, title, ship: "A public page that compares how three apps pitch their product.", atlas_skills: ["positioning_messaging", "gtm"],
  steps: ["Pick three apps.", "Compare them in a table.", "Publish the page."], prompt: "Help me write a positioning teardown.",
  build_with: { kind, examples: [], tools: KIT.kinds.find(k => k.id === kind).examples.slice(0, 2).map(e => ({ name: e.name, url: e.url, free: e.free, own: false })) },
  live_on: { place: "linkedin" }, share: { place: "linkedin", how: "Post the page.", post: "I compared three apps." },
  why_role: { text: "The role owns positioning.", posting_quote: null }, why_person: { text: "You sold software.", resume_quote: null },
}, { ...MAP, cards: [], worlds: [] }, { kit: KIT, date: "2026-12-01", model: "claude-opus-5-5" });
export const HELD_TREE = JSON.stringify({ email: "", map: MAP, roles: ["pmm"], tech: "no_code",
  cards: [heldCard(1, "A positioning teardown of three apps", "design_decks", "beginner"), heldCard(2, "A launch brief for a partner program", "research", "beginner"), heldCard(3, "A pricing page test plan", "dashboards", "intermediate")] });

// The copy table as the page holds it: a fresh web/copy.js (the shared one in the require cache stays as it is), each
// of `over` applied to it (as c => c.withAccounts(c)), then the front door's spelling when FRONT_ON (Copy.withFront, as
// the browser's loader applies it: "resume", "practice"), so a spec reads the strings the screen shows either way.
export function pageCopy(...over) {
  const p = require.resolve("../../web/copy.js"), held = require.cache[p];
  delete require.cache[p]; const c = require(p);
  if (held) require.cache[p] = held; else delete require.cache[p];
  for (const f of over) f(c);
  return FRONT_ON ? c.withFront(c) : c;
}

// CONFIG flags set in the page only, never in the file (2026-12-03): an init script makes the page's own assignment of
// CONFIG (web/config.js) take these values, so a spec can keep a case for a flag's other state. Call before page.goto.
export async function setFlags(context, flags) {
  await context.addInitScript(f => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) Object.assign(c, f); } }); }, flags);
}

export const test = base.extend({
  visitor: async ({ browser, baseURL }, use, info) => {
    const contexts = [];
    const open = async ({ storage = {}, intake = true, shipped = false } = {}) => {
      if (FRONT_ON && intake && !("open.tree" in storage)) storage = { ...storage, "open.tree": HELD_TREE };
      const context = await browser.newContext({ ...info.project.use, baseURL });
      contexts.push(context);
      await accountsOff(context, { shipped });
      await context.route(/\.supabase\.co\/rest\/v1\//, route => route.request().method() === "POST" ? route.fulfill({ status: 201, body: "" }) : route.continue());
      await context.addInitScript(kv => {
        if (sessionStorage.getItem("ui-harness.seeded")) return;   // once per tab: a reload keeps what the site wrote
        localStorage.clear();
        for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
        sessionStorage.setItem("ui-harness.seeded", "1");
      }, storage);
      const page = await context.newPage();
      page.consoleErrors = [];
      page.on("console", m => { if (m.type() === "error") page.consoleErrors.push({ text: m.text(), url: (m.location() || {}).url || "" }); });
      page.on("pageerror", e => page.consoleErrors.push({ text: "pageerror: " + e.message, url: "" }));
      return page;
    };
    // the door passed the way the site passes it after Tally: the return #/home?email=…&where= (home() keeps it); with
    // the front door, which has no such door, the email as question 3 keeps it and the intake finished
    const passDoor = async email => {
      const page = await open(FRONT_ON ? { storage: { "door.email": email, "door.where": "", "door.seen": "1" } } : undefined);
      await page.goto(FRONT_ON ? "/#/home" : `/#/home?email=${encodeURIComponent(email)}&where=`);
      await waitForScreen(page, "home");
      return page;
    };
    await use({
      // nothing stored: #/ draws the door (the front door's, with it on)
      fresh: async () => { const page = await open({ intake: false }); await page.goto("/#/"); await waitForScreen(page, "door"); return page; },
      // the door passed with a campus address: Find classes opens (Door.opens, web/config.js CAMPUS_DOMAINS)
      campus: () => passDoor(CAMPUS_EMAIL),
      // the door passed with an address of no campus: three verbs
      general: () => passDoor(GENERAL_EMAIL),
      // a session captured once from a real sign-in (tests/README.md); the door keys as the code sign-in sets them
      signedIn: async () => {
        if (!fs.existsSync(SESSION_FILE)) base.skip(true, "no tests/ui/.session.json: capture one (tests/README.md, \"The UI harness\")");
        const raw = fs.readFileSync(SESSION_FILE, "utf8").trim(), s = JSON.parse(raw);
        const page = await open({ storage: { "maps.session": raw, "door.email": s.email || "", "door.seen": "1" } });
        await page.goto("/#/home");
        await waitForScreen(page, "home");
        return page;
      },
      open,
    });
    for (const c of contexts) await c.close();
  },
});
// The postings as the site reads them (web/data/jobs_open.json through web/jobs.js), read once per worker and only when
// asked. web/jobs.js is a classic script whose wrapper reads `this`: it runs in a context of its own.
let atlas = null;
export function atlasJobs() {
  if (atlas) return atlas;
  const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "web"), m = { exports: {} };
  const read = f => fs.readFileSync(path.join(web, f), "utf8");
  vm.runInNewContext(read("jobs.js"), { module: m, Copy: createRequire(import.meta.url)("../../web/copy.js"), URL, URLSearchParams, setTimeout });
  const store = m.exports.openStore(JSON.parse(read("data/jobs_open.json")), true);
  return atlas = { Jobs: m.exports, store };
}
// Two companies with open postings in Product Marketing Manager, picked from the data so that a refresh breaks no test:
// `reach` has the most postings a student can aim for (Jobs.inReach); `above` has postings, every one above that level,
// so the chat says "I will research this one". One plain word each, and no name two companies of the directory share.
export function pmmCompanies() {
  const { Jobs, store } = atlasJobs(), key = Jobs.roleKey(store.meta), by = new Map();
  const dir = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "data", "companies.json"), "utf8"));
  const shared = new Set(dir.companies.filter(c => c[8]).map(c => c[0].toLowerCase()));   // c[8]: the hint of a same-named company
  for (const r of store.rows) {
    if (key(r.role) !== key("pmm") || !/^[A-Za-z0-9]{4,}$/.test(r.company) || shared.has(r.company.toLowerCase())) continue;
    const c = by.get(r.company) || { name: r.company, n: 0, reach: 0 };
    c.n += 1; if (Jobs.inReach(r)) c.reach += 1;
    by.set(r.company, c);
  }
  const top = (xs, k) => xs.sort((a, b) => b[k] - a[k] || (a.name < b.name ? -1 : 1))[0], all = [...by.values()];
  const reach = top(all.filter(c => c.reach), "reach"), above = top(all.filter(c => !c.reach), "n");
  if (!reach || !above) throw new Error("web/data/jobs_open.json: no company with PMM postings in reach, or none with all of them above it");
  return { reach: reach.name, above: above.name };
}
export { expect };
