// Networking: the fixes of 2026-11-06 (the usability pass, cluster "Networking"), as a phone and as a desktop. Every
// context stubs the Supabase REST POSTs (fixtures.mjs) and here /api/infer too (503); nothing here submits a form.
//   - the Role box, when nothing matches "data" or "software": the closest roles, the fields, the roles that come later
//   - "Who to look for": the level rows' titles come from the employers listed under them
//   - the recruiter's posting links are entry-level postings for a new grad's chat
//   - the Product Marketing Manager's level rows never say "Product Manager"
//   - a professor's row names the skills in lower case mid-sentence, an acronym or a proper noun aside
import { createRequire } from "node:module";
import { test, expect, gotoHash, waitForScreen, setFlags, GENERAL_EMAIL, CAMPUS_EMAIL, FRONT_ON } from "./fixtures.mjs";

const Copy = createRequire(import.meta.url)("../../web/copy.js");

// Who to meet redesigned (MEET_REDESIGN_ENABLED, on in the file since 2026-12-08) is tests/ui/meet.spec.mjs's: this file
// keeps every assertion of today's tabs and prep card, with the flag off in the page
const OLD = { MEET_REDESIGN_ENABLED: false };
async function visit(visitor, hash, { email = GENERAL_EMAIL } = {}) {
  const page = await visitor.open({ storage: { "door.email": email, "door.where": "", "door.seen": "1" } });
  await setFlags(page.context(), OLD);
  await page.route(/\/api\/infer$/, route => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"stub"}' }));
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  await gotoHash(page, hash);
  await page.locator("#main #nw-prep").waitFor();
  return page;
}
// the event prep screen had no way in (the audit of 2026-12-02, finding 24): Who to meet links to it for the role's field
test("Who to meet links to the event prep screen of the role's field", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=fpa");
  const a = page.locator("#main .nw-event a");
  await expect(a).toHaveAttribute("href", "#/field/finance/event");
  await expect(a).toContainText("Finance");
  await a.click();
  await expect(page.locator("#main h1").first()).toHaveText(Copy.fit.event.heading);
});
const SENIOR = /\b(sr\.?|senior|principal|staff|lead|director|head|vp|vice president|chief)\b/i;
const PROPER = /^(Python|Excel|Salesforce|Google|Microsoft|Amazon|Adobe|Oracle|Apple|Medicare|Medicaid|Agile)\b/;

// "data" and "software" matched no role until the tech set went live; a nurse and a teacher still match none
for (const q of ["nurse", "teacher"]) {
  test(`the Role box: "${q}" matches no role, and the list shows the closest roles and the fields (the tech set is on, so no "come later" note)`, async ({ visitor }) => {
    const page = await visit(visitor, "#/network?role=product.pm");
    const box = page.locator("#main #nw-role input");
    await box.click();
    await box.fill(q);
    const list = page.locator("#main #nw-role .pick-list");
    await expect(list).toBeVisible();
    await expect(list.locator(".pick-none")).toContainText("No role has that name");
    await expect(list.locator(".pick-free"), "the Role box offers no Use option").toHaveCount(0);
    const roles = await list.locator("li[role=option]").allTextContents();
    expect(roles.length, "the closest roles").toBeGreaterThan(0);
    await expect(list.locator(".pick-note").first()).toContainText("Product");
    await expect(list.locator(".pick-note")).toHaveCount(1);   // the "come later" note went with TECH_ENABLED
    // a closest role picks like any option
    const first = await list.locator("li[role=option]").first().evaluate(li => li.firstChild.textContent.trim());
    await list.locator("li[role=option]").first().click();
    await expect(page.locator("#main .eyebrow").first()).toHaveText(`Who to meet · ${first}`);
  });
}

test("Who to look for: each level row's titles come from the employers listed under it, when those employers post at that level", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=product.pm&type=hm");
  const listed = new Set((await page.locator("#main .nw-emps .r .t").allTextContents()).map(s => s.trim()));
  expect(listed.size).toBe(5);
  const rows = await page.locator("#main .nw-lv li").evaluateAll(els => els.map(li => ({ label: li.querySelector("b").textContent, cos: [...li.querySelectorAll(".muted")].map(s => s.textContent.replace(/^\(|\)$/g, "")) })));
  expect(rows.length).toBeGreaterThan(0);
  // the rows of the levels the five employers post at (every level but the rarest) lead with one of them
  const led = rows.filter(r => listed.has(r.cos[0]));
  expect(led.length, JSON.stringify(rows)).toBeGreaterThanOrEqual(rows.length - 1);
});

test("Who to look for: one title a level first, the rest behind \"more\" (the audit of 2026-12-02, finding 23)", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=product.pm&type=hm");
  const rows = page.locator("#main .nw-lv li");
  await rows.first().waitFor();
  for (const li of await rows.all()) await expect(li.locator(".muted")).toHaveCount(1);
  const more = page.locator("#main details.nw-lv-more");
  await expect(more).toHaveCount(1);
  await expect(more.locator("summary")).toHaveText(/^\d+ more titles?$/);
  const rest = more.locator(".nw-lv-rest li");
  await expect(rest.first()).toBeHidden();
  await more.locator("summary").click();
  await expect(rest.first()).toBeVisible();
  const n = Number((await more.locator("summary").textContent()).match(/\d+/)[0]);
  expect(await rest.locator(".muted").count()).toBe(n);
  // the LinkedIn searches still quote the title people hold
  const hrefs = await page.locator("#main .nw-outs a").evaluateAll(as => as.map(a => decodeURIComponent(a.href)));
  expect(hrefs.some(h => /linkedin\.com.*"Product Manager"/.test(h)), hrefs.join("\n")).toBe(true);
});

test("the recruiter's posting links are entry-level postings, not senior ones", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=product.pm&type=recruiter");
  const labels = await page.locator("#main .nw-outs a").evaluateAll(as => as.filter(a => !/linkedin\.com|joinhandshake\.com/.test(a.href)).map(a => a.textContent.replace(/\s*↗\s*$/, "")));
  expect(labels.length).toBe(3);
  for (const l of labels) expect(l, "a senior posting in a new grad's chat").not.toMatch(SENIOR);
});

test("the Product Marketing Manager's level rows never say \"Product Manager\"", async ({ visitor }) => {
  for (const type of ["inrole", "hm"]) {
    const page = await visit(visitor, `#/network?role=product.pmm&type=${type}`);
    const labels = await page.locator("#main .nw-lv li b").allTextContents();
    expect(labels.length, type).toBeGreaterThan(0);
    expect(labels, type).not.toContain("Product Manager");
  }
});

test("a professor's row names the skills in lower case mid-sentence", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=product.pm&type=faculty", { email: CAMPUS_EMAIL });
  const lines = await page.locator("#main .nw-emps a.r .m").allTextContents();
  const names = lines.filter(l => l.includes(" · teaches ")).flatMap(l => l.split(" · teaches ")[1].split(", "));
  expect(names.length, "rows that name what they teach").toBeGreaterThan(0);
  for (const n of names) expect(/^[A-Z][a-z]/.test(n) && !PROPER.test(n), `"${n}" starts with a capital mid-sentence`).toBe(false);
});

test("the Company box: the list shows each count as a hint, and a pick leaves the bare name in the box", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=product.pm&type=recruiter");
  const box = page.locator("#main #nw-target input");
  await box.click();
  const first = page.locator("#main #nw-target li[role=option]").first();
  await expect(first.locator(".pick-hint")).toHaveText(/^[\d,]+ open$/);
  const name = await first.evaluate(li => li.firstChild.textContent.trim());
  expect(name).not.toMatch(/open/);
  await first.click();
  await expect(page.locator("#main #nw-target input")).toHaveValue(name);
});

// the company a person came with was dropped by a tab change (the Urbee session, 2026-12-03, D1: target=Netflix became
// target=Amazon): it holds across the four employer tabs, in the box and in the address, and comes back after a visit
// to Faculty on campus; the professor picked there comes back with that tab
test("the company picked survives a change between the employer tabs and a visit to Faculty on campus", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=product.pm&type=hm", { email: CAMPUS_EMAIL });
  const box = page.locator("#main #nw-target input"), tab = id => page.locator(`#main .nw-tabs [data-type="${id}"]`);
  const target = () => page.evaluate(() => new URLSearchParams(location.hash.split("?")[1]).get("target"));
  // a company that is not the default one: the third by open postings
  const top = await box.inputValue();
  const name = (await page.locator("#main .nw-emps .r .t").nth(2).textContent()).trim();
  expect(name).not.toBe(top);
  // that company arriving in the address, as a job's "who to meet" link brings it
  await gotoHash(page, "#/home"); await waitForScreen(page, "home");
  await gotoHash(page, `#/network?role=product.pm&type=hm&target=${encodeURIComponent(name)}`);
  await page.locator("#main #nw-prep").waitFor();
  await expect(box).toHaveValue(name);
  for (const id of ["inrole", "recruiter", "alum", "hm"]) {
    await tab(id).click();
    await expect(tab(id)).toHaveAttribute("aria-selected", "true");
    await expect(box, `the Company box on "${id}"`).toHaveValue(name);
    expect(await target(), `the address on "${id}"`).toBe(name);
  }
  // Faculty on campus picks a professor; the second one is picked, and the company is back on the way out
  await tab("faculty").click();
  await expect(tab("faculty")).toHaveAttribute("aria-selected", "true");
  await expect(box).not.toHaveValue(name);
  const prof = (await page.locator("#main .nw-emps a.r .t").nth(1).textContent()).trim();
  await box.click(); await box.fill(prof);
  await page.locator("#main #nw-target li[role=option]").first().click();
  await expect(box).toHaveValue(prof);
  await tab("inrole").click();
  await expect(box, "the company after Faculty on campus").toHaveValue(name);
  expect(await target()).toBe(name);
  await tab("faculty").click();
  await expect(box, "the professor, back on the faculty tab").toHaveValue(prof);
});

const NC0 = Copy.network;
// a sector in the Company box (2026-12-02: a finance-pivot MBA typed "fintech" and found nothing): the sector leads the
// list with its count; picked, it names its companies as buttons, preps the first, and the box lists them alone; a
// company button preps that one, "Show all companies" goes back; by keyboard alone; nothing wider than the screen
test("the Company box: \"fintech\" finds the Fintech sector and its companies; a company picked from it is prepped", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=strategic_finance&type=recruiter");
  const box = page.locator("#main #nw-target input");
  await expect(box).toHaveAttribute("placeholder", NC0.companyPlaceholder);
  await box.click(); await box.fill("fintech");
  const first = page.locator("#main #nw-target li[role=option]").first();
  await expect(first).toContainText("Fintech");
  await expect(page.locator("#main #nw-target .pick-free"), "a sector word matches: no Use option").toHaveCount(0);
  await expect(first.locator(".pick-hint")).toHaveText(/^\d+ companies hiring this role$/);
  const n = +(await first.locator(".pick-hint").textContent()).split(" ")[0];
  await box.press("ArrowDown"); await box.press("Enter");
  const sec = page.locator("#main #nw-sector");
  await expect(sec).toContainText(`Fintech: ${n} companies hiring Strategic Finance.`);
  await expect(page).toHaveURL(/sector=fintech/);
  const cos = sec.locator("[data-sector-co]");
  expect(await cos.count()).toBe(Math.min(n, 8));
  const names = await cos.allTextContents();
  await expect(cos.first()).toHaveAttribute("aria-pressed", "true");
  await expect(box).toHaveValue(names[0]);
  await expect(page.locator("#main #nw-prep h3").first()).toBeVisible();
  // the box now lists the sector's companies alone
  await box.click(); await box.fill("");
  const listed = await page.locator("#main #nw-target li[role=option]").evaluateAll(lis => lis.map(li => li.firstChild.textContent.trim()));
  expect(listed.length).toBe(n);
  for (const x of names) expect(listed).toContain(x);
  await box.press("Escape");
  if (names.length > 1) {
    // a company button, by keyboard: prepped, pressed, focus kept on it
    await cos.nth(1).focus(); await page.keyboard.press("Enter");
    await expect(page.locator("#main #nw-target input")).toHaveValue(names[1]);
    await expect(page.locator(`#main [data-sector-co="${names[1]}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(`#main [data-sector-co="${names[1]}"]`)).toBeFocused();
    await expect(page.locator("#main .nw-outs a").first()).toContainText(names[1]);
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(wide, "nothing wider than the screen").toBe(false);
  await page.locator("#main [data-sector-all]").click();
  await expect(page.locator("#main #nw-sector")).toHaveCount(0);
  await expect(page).not.toHaveURL(/sector=/);
});
test("the Company box: a company name still finds the company, and a word no company or sector holds says how to search", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=strategic_finance&type=hm");
  const box = page.locator("#main #nw-target input");
  // the box holds the company prepped first, and the list filters on the box's text: empty it to see every company
  // (the check passed only while the screen's first tip opened here; with the front door no tip opens, 2026-12-04)
  await box.click(); await box.fill("");
  const name = await page.locator("#main #nw-target li[role=option]").nth(2).evaluate(li => li.firstChild.textContent.trim());
  await box.fill(name);
  const first = page.locator("#main #nw-target li[role=option]").first();
  await expect(first).not.toHaveClass(/pick-group/);
  expect(await first.evaluate(li => li.firstChild.textContent.trim())).toBe(name);
  await box.press("Enter");
  await expect(page.locator("#main #nw-target input")).toHaveValue(name);
  await expect(page.locator("#main #nw-sector")).toHaveCount(0);
  // a word no company or sector holds: the one option is the word itself (Use "zzqx", 2026-12-05), no "No company" line
  await box.click(); await box.fill("zzqx");
  await expect(page.locator("#main #nw-target li[role=option]")).toHaveText([Copy.fill(NC0.companyUse, { text: "zzqx" })]);
  await expect(page.locator("#main #nw-target .pick-list")).not.toContainText(NC0.companyNoMatch);
});

// ---------- the role the screen opens on (2026-12-02, @webkit: the desktop-webkit project runs these too) ----------
// A finance student who answered the questions but picked no field opened on "Account Executive or SDR", the biggest
// field's top role. The order now: a saved role, the field last used in Find jobs or Explore careers, a field picked in
// About you, else no role and a line asking for one.
const NC = Copy.network;
const FINANCE_STUDENT = JSON.stringify({ where: "business", stage: "looking", fields: [] });
async function openAt(visitor, storage, { guide = false, worker = null } = {}) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", ...storage } });
  await page.context().addInitScript(([on, w]) => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) { c.GUIDE_ENABLED = on; c.MEET_REDESIGN_ENABLED = false; if (w !== null) c.JOBS_WORKER_ENABLED = w; } } }); }, [guide, worker]);
  await page.route(/\/api\/infer$/, route => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"stub"}' }));
  return page;
}
const eyebrow = page => page.locator("#main .eyebrow").first();
// with the front door Who to meet waits for the intake (Routes.FrontGate), whose goal is a saved role and comes first
// in Network.defaultRole: the rungs under it (no role, a field, the hearts) are not reached there (their order:
// tests/web/network.test.mjs; Who to meet on the goal: front_home.spec.mjs, front_menu.spec.mjs)
const GOAL_FIRST = "the front door's goal is the saved role Who to meet opens on; the rungs under it are tests/web/network.test.mjs's";
const pickFpa = async page => {
  const box = page.locator("#main #nw-role input");
  await box.click(); await box.fill("FP&A");
  await page.locator("#main #nw-role li[role=option]").first().click();
};
test("@webkit no role saved, no field used, none picked: no role, the Role box empty with its placeholder and one line asking; nothing searched", async ({ visitor }) => {
  test.skip(FRONT_ON, GOAL_FIRST);
  const page = await openAt(visitor, { you: FINANCE_STUDENT });
  await page.goto("/#/network");
  await expect(page.locator("#main #nw-none")).toHaveText(NC.pickRole);
  const box = page.locator("#main #nw-role input");
  await expect(box).toHaveValue("");
  await expect(box).toHaveAttribute("placeholder", NC.rolePlaceholder);
  await expect(page.locator("#main #nw-prep, #main .nw-outs, #main .nw-tabs")).toHaveCount(0);
  await expect(eyebrow(page)).toHaveText(NC.crumb);   // no role named (the Role box's own list holds every role)
  expect(await page.evaluate(() => location.hash)).toBe("#/network");
  await pickFpa(page);   // a role picked: the screen draws for it
  await page.locator("#main #nw-prep").waitFor();
  await expect(eyebrow(page)).toHaveText(/^Who to meet · FP&A/);
  expect(await page.evaluate(() => location.hash)).toMatch(/^#\/network\?role=fpa&/);
  // the old title still finds the role shown by its function (the index's title, label0; 2026-12-02)
  const box2 = page.locator("#main #nw-role input");
  await box2.click(); await box2.fill("treasury manager");
  await expect(page.locator("#main #nw-role li[role=option]").first()).toContainText("Treasury");
  await page.keyboard.press("Enter");
  await expect(eyebrow(page)).toHaveText("Who to meet · Treasury");
});
test("@webkit a field picked in About you: its top role (Finance: Financial Manager, shown as Corporate Finance; never Account Executive)", async ({ visitor }) => {
  test.skip(FRONT_ON, GOAL_FIRST);
  const page = await openAt(visitor, { you: JSON.stringify({ where: "business", stage: "looking", fields: ["finance"] }) });
  await page.goto("/#/network");
  await page.locator("#main #nw-prep").waitFor();
  await expect(eyebrow(page)).toHaveText("Who to meet · Corporate Finance");
});
// the field's top role, read from the index the page loads and not named here: the role with the most open postings, which
// a data refresh can change (People went from Human Resources to Recruiter on 2026-12-26)
const INDEX = createRequire(import.meta.url)("../../web/data/graph_mba.json");
const topLabel = field => INDEX.groups.find(g => g.id === field).families.map(f => INDEX.roles[f]).sort((a, b) => b.n_open - a.n_open)[0].label;
for (const worker of [false, true]) test(`@webkit the field last used wins over About you's: a Find jobs field filter (its worker ${worker ? "on" : "off"}), then an Explore careers field page`, async ({ visitor }) => {
  test.skip(FRONT_ON, GOAL_FIRST);
  const page = await openAt(visitor, { you: JSON.stringify({ where: "business", stage: "looking", fields: ["marketing"] }) }, { worker });
  await page.goto("/#/jobs");
  await page.locator('#main [data-key="field"][data-val="finance"]').first().click();
  expect(page.workers().length, "Find jobs drew through its worker, or on the page").toBe(worker ? 1 : 0);
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem("last.field")) || {}).id)).toBe("finance");
  await gotoHash(page, "#/network");
  await page.locator("#main #nw-prep").waitFor();
  await expect(eyebrow(page)).toHaveText(`Who to meet · ${topLabel("finance")}`);
  await gotoHash(page, "#/field/people");
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem("last.field")) || {}).id)).toBe("people");
  await gotoHash(page, "#/network");
  await expect(eyebrow(page)).toHaveText(`Who to meet · ${topLabel("people")}`);
});
test("@webkit a saved role wins over every field: the hearts, the most recent first", async ({ visitor }) => {
  test.skip(FRONT_ON, GOAL_FIRST);
  const page = await openAt(visitor, { you: JSON.stringify({ where: "business", stage: "looking", fields: ["finance"] }), hearts: JSON.stringify(["pmm", "fpa"]), "last.field": JSON.stringify({ id: "people", at: "2026-12-01" }) });
  await page.goto("/#/network");
  await page.locator("#main #nw-prep").waitFor();
  await expect(eyebrow(page)).toHaveText("Who to meet · FP&A");
});
test("@webkit the guide waits on the empty screen and runs once a role is picked, from the Role box", async ({ visitor }, info) => {
  test.skip(FRONT_ON, GOAL_FIRST);
  test.skip(info.project.name === "phone", "the guide's phone sheet is guide.spec.mjs's");
  const page = await openAt(visitor, { you: FINANCE_STUDENT }, { guide: true });
  await page.goto("/#/network");
  await page.locator("#main #nw-none").waitFor();
  await page.waitForTimeout(2500);
  await expect(page.locator(".guide-card")).toHaveCount(0);
  await pickFpa(page);
  await expect(page.locator(".guide-card")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#guide-t")).toHaveText(Copy.guide.steps.network.role.title);
});

// the company asked for is kept (the owner, 2026-12-05, replacing the fallback of the same day that showed the first
// company of the list): Netflix has no open Data or Business Analyst posting and Wegmans none of any role in our data.
// Each stays in the Company box and the address, the searches name it, one muted line says the talking points are the
// role's in general, and nothing on the prep card names another company. A tab change keeps the company and the line;
// a listed company picked takes the line away. A listed company, in any case of its letters, shows no line.
const ROLE_DA = "Data or Business Analyst";
const targetOf = page => page.evaluate(() => new URLSearchParams(location.hash.split("?")[1]).get("target"));
for (const [co, line] of [["Netflix", Copy.fill(Copy.network.companyNoOpen, { company: "Netflix", role: ROLE_DA })], ["Wegmans", Copy.fill(Copy.network.companyNoData, { company: "Wegmans" })]]) {
  test(`Who to meet keeps ${co}, asked for with no open posting of the role, and says the talking points are the role's in general`, async ({ visitor }) => {
    const page = await visit(visitor, `#/network?role=data_analyst&type=hm&target=${co}`);
    const box = page.locator("#main #nw-target input"), note = page.locator("#main #nw-note");
    await expect(box).toHaveValue(co);
    await expect(note).toHaveText(line);
    await expect(note).toHaveAttribute("role", "status");
    await expect(note).toHaveClass(/muted/);
    expect(await targetOf(page)).toBe(co);
    // the companies of the list: the Company box's options, as many as it draws
    const others = (await page.locator("#main #nw-target li[role=option]").evaluateAll(lis => lis.map(li => li.firstChild.textContent.trim()))).filter(x => x !== co);
    expect(others.length).toBeGreaterThan(2);
    // every employer tab: the company, the line, a search with its name, no other company and no claim on the card
    for (const id of ["hm", "inrole", "recruiter"]) {
      if (id !== "hm") await page.locator(`#main .nw-tabs [data-type="${id}"]`).click();
      await expect(page.locator(`#main .nw-tabs [data-type="${id}"]`)).toHaveAttribute("aria-selected", "true");
      await expect(box, id).toHaveValue(co);
      await expect(note, id).toHaveText(line);
      expect(await targetOf(page), id).toBe(co);
      const card = await page.locator("#main #nw-prep").innerText();
      for (const o of others) expect(card.includes(o), `${id}: the card names ${o}`).toBe(false);
      expect(card.replace(line, "")).not.toMatch(new RegExp(`${co} (has|posts|asks) |${co}'s|of its \\d`));
      const outs = await page.locator("#main .nw-outs a").evaluateAll(as => as.map(a => decodeURIComponent(a.href)));
      expect(outs.some(h => h.includes(co)), `${id}: a search names ${co}`).toBe(true);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(wide, "nothing wider than the screen").toBe(false);
    // a listed company picked: the line goes, the address names that company
    const name = (await page.locator("#main .nw-emps .r .t").nth(2).textContent()).trim();
    await box.click(); await box.fill(name);
    await page.locator("#main #nw-target li[role=option]").filter({ hasText: name }).first().click();
    await expect(box).toHaveValue(name);
    await expect(note).toHaveCount(0);
    expect(await targetOf(page)).toBe(name);
  });
}
test("Who to meet: a listed company, in the address's case or another, is that company with no line", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=data_analyst&type=hm");
  const box = page.locator("#main #nw-target input"), note = page.locator("#main #nw-note");
  const name = (await page.locator("#main .nw-emps .r .t").nth(2).textContent()).trim();
  for (const asked of [name, name.toLowerCase()]) {
    await gotoHash(page, "#/home"); await waitForScreen(page, "home");
    await gotoHash(page, `#/network?role=data_analyst&type=hm&target=${encodeURIComponent(asked)}`);
    await page.locator("#main #nw-prep").waitFor();
    await expect(box).toHaveValue(name);
    await expect(note).toHaveCount(0);
    expect(await targetOf(page)).toBe(name);
  }
});

// a company typed that the Company box does not hold (the owner, 2026-12-05): the list offers one option, Use "Trader
// Joes"; Enter or a click keeps it as an address's target= is kept, with the line and the role's talking points in
// general; a listed company picked afterwards takes the line away. The Role box (another Pick) offers no Use option.
const useOf = text => Copy.fill(Copy.network.companyUse, { text });
for (const how of ["Enter", "click"]) {
  test(`the Company box: a company typed that the list does not hold is kept, picked by ${how}`, async ({ visitor }) => {
    const page = await visit(visitor, "#/network?role=data_analyst&type=hm");
    const box = page.locator("#main #nw-target input"), note = page.locator("#main #nw-note");
    const listed = await page.locator("#main .nw-emps .r .t").evaluateAll(xs => xs.map(x => x.textContent.trim()));
    await expect(note).toHaveCount(0);
    await box.click(); await box.fill("  Trader   Joes ");
    const opts = page.locator("#main #nw-target li[role=option]");
    await expect(opts).toHaveText([useOf("Trader Joes")]);
    await expect(opts.first()).toHaveClass(/active/);
    await expect(box).toHaveAttribute("aria-activedescendant", await opts.first().getAttribute("id"));
    await expect(page.locator("#main #nw-target .pick-list")).not.toContainText(Copy.network.companyNoMatch);
    if (how === "Enter") await box.press("Enter"); else await opts.first().click();
    await expect(box).toHaveValue("Trader Joes");
    await expect(note).toHaveText(Copy.fill(Copy.network.companyNoData, { company: "Trader Joes" }));
    expect(await targetOf(page)).toBe("Trader Joes");
    expect(await page.evaluate(() => location.hash)).toMatch(/target=Trader(\+|%20)Joes/);
    const card = await page.locator("#main #nw-prep").innerText();
    for (const o of listed) expect(card.includes(o), `the card names ${o}`).toBe(false);
    const outs = await page.locator("#main .nw-outs a").evaluateAll(as => as.map(a => decodeURIComponent(a.href.replace(/\+/g, " "))));
    expect(outs.some(h => h.includes("Trader Joes")), "a search names Trader Joes").toBe(true);
    // a listed employer picked afterwards: the line goes
    await box.click(); await box.fill(listed[1]);
    await page.locator("#main #nw-target li[role=option]").filter({ hasText: listed[1] }).first().click();
    await expect(box).toHaveValue(listed[1]);
    await expect(note).toHaveCount(0);
    expect(await targetOf(page)).toBe(listed[1]);
  });
}
test("the Company box: \"netflix\" typed is Netflix as our postings write it, with the no-open-postings line; the Role box offers no Use option", async ({ visitor }) => {
  const page = await visit(visitor, "#/network?role=data_analyst&type=hm");
  const box = page.locator("#main #nw-target input"), note = page.locator("#main #nw-note");
  await box.click(); await box.fill("netflix");
  const opts = page.locator("#main #nw-target li[role=option]");
  await expect(opts.first()).toHaveText(useOf("netflix"));
  await expect(opts.first()).toHaveAttribute("aria-selected", "false");
  await box.press("ArrowDown"); await box.press("ArrowUp");
  await expect(opts.first()).toHaveClass(/active/);
  await box.press("Enter");
  await expect(box).toHaveValue("Netflix");
  await expect(note).toHaveText(Copy.fill(Copy.network.companyNoOpen, { company: "Netflix", role: ROLE_DA }));
  expect(await targetOf(page)).toBe("Netflix");
  // the Role box: a text no role matches gives its "No role" line and the closest roles, never a Use option
  const role = page.locator("#main #nw-role input");
  await role.click(); await role.fill("Trader Joes");
  await expect(page.locator("#main #nw-role .pick-list")).toBeVisible();
  await expect(page.locator("#main #nw-role .pick-free")).toHaveCount(0);
  await expect(page.locator("#main #nw-role .pick-list")).not.toContainText(useOf("Trader Joes"));
});
