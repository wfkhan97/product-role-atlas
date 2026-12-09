// Find jobs: the fixes of 2026-11-06 (the usability pass, cluster "Find jobs: the Fit sort and the card facts"). Every
// context stubs the Supabase REST POSTs (fixtures.mjs); nothing here submits a form. The Fit order itself is a unit
// test (tests/web/jobs.test.mjs); this spec checks what the page draws.
//   - every card's facts line names a field, the MBA set's Product Manager postings too (B-32: they had none)
//   - the Product field filter lists them as well
//   - the Filters link is for a phone: a desktop does not show it
//   - the sort a person starts on: Newest without a résumé, Fit with one, Newest second in the menu (2026-11-08)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { test, expect, gotoHash, waitForScreen, GENERAL_EMAIL, FRONT_ON } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "evals", "resumes", "grad_student_new.txt"), "utf8");
const RESUME = JSON.stringify({ text: TEXT, name: "grad_student_new.txt", words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });

async function general(visitor) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1" } });
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  return page;
}
const factsLines = page => page.$$eval("#jlist .jcard .facts", ps => ps.map(p => p.textContent.trim()));

test("every card's facts line has three parts: field, role and location", async ({ visitor }) => {
  const page = await general(visitor);
  await gotoHash(page, "#/jobs?sort=company");
  await page.locator(".jcard").first().waitFor();
  const lines = await factsLines(page);
  expect(lines.length).toBeGreaterThan(0);
  for (const l of lines) expect(l.split(" · ").length, l).toBeGreaterThanOrEqual(3);
});

test("the MBA set's Product Manager postings name the Product field", async ({ visitor }) => {
  const page = await general(visitor);
  // product_manager is the MBA set's role (the product set's is product.pm); the index gives it no field
  await gotoHash(page, "#/jobs?role=product_manager");
  await page.locator(".jcard").first().waitFor();
  const lines = await factsLines(page);
  expect(lines.length).toBeGreaterThan(0);
  for (const l of lines) expect(l, "the field comes first").toMatch(/^Product · Product Manager · /);
});

// the Product filter keeps the MBA set's Product Manager postings (2026-11-08: the filter gave them no field, so it
// dropped them while their cards said Product). One such posting, found in the file, is listed under the filter.
test("the Product field filter lists the MBA set's Product Manager postings", async ({ visitor }) => {
  const page = await general(visitor);
  await gotoHash(page, "#/jobs");
  await page.locator(".jcard").first().waitFor();
  const r = await page.evaluate(async () => {
    const rows = window.Jobs.rowsOf(await (await fetch("data/jobs_open.json")).json());
    const r = window.Jobs.dedupe(rows).rows.find(x => x.role === "product_manager");
    return { id: r.id, company: r.company };
  });
  await gotoHash(page, `#/jobs?field=product&company=${encodeURIComponent(r.company)}`);
  await page.locator(".jcard").first().waitFor();
  let card = page.locator(`.jcard[data-id="${r.id}"]`);
  // a company with more than a page of product postings: step through the pages until the posting shows
  for (let i = 0; i < 40 && !(await card.count()); i++) {
    const next = page.locator('#jpager [data-page="1"]:not([disabled])');
    if (!(await next.count())) break;
    await next.click();
  }
  await expect(card).toHaveCount(1);
  await expect(card.locator(".facts")).toHaveText(/^Product · Product Manager · /);
});

const sortMenu = page => page.$eval("#jsort", el => ({ value: el.value, options: [...el.options].map(o => o.value) }));
// with the front door Best match is offered only while the search box has words (front_jobs.spec.mjs)
const BEST = FRONT_ON ? [] : ["best"];

test("without a résumé the list opens on Newest, the first choice of the sort", async ({ visitor }) => {
  const page = await general(visitor);
  await gotoHash(page, "#/jobs");
  await page.locator(".jcard").first().waitFor();
  expect(await sortMenu(page)).toEqual({ value: "newest", options: ["newest", ...BEST, "company"] });
  expect(await page.evaluate(() => location.hash), "the default sort stays out of the link").toBe("#/jobs");
  // the cards run newest first: no dated card sits under an older one
  const days = await page.evaluate(async () => {
    const rows = window.Jobs.rowsOf(await (await fetch("data/jobs_open.json")).json()), by = new Map(rows.map(r => [r.id, r]));
    return [...document.querySelectorAll("#jlist .jcard")].map(c => (window.Jobs.dateOf(by.get(c.dataset.id)) || {}).date || "");
  });
  expect(days.length).toBeGreaterThan(1);
  expect(days.filter(Boolean)).toEqual([...days.filter(Boolean)].sort().reverse());
});

test("with a résumé the list opens on Fit and Newest is the second choice", async ({ visitor }) => {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", resume: RESUME } });
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  await gotoHash(page, "#/jobs");
  await page.locator(".jcard").first().waitFor();
  expect(await sortMenu(page)).toEqual({ value: "fit", options: ["fit", "newest", ...BEST, "company"] });
  await page.locator("#jsort").selectOption("newest");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/jobs?sort=newest");
});

test("desktop: the Filters link is not shown; the filters sit beside the postings", async ({ visitor }, info) => {
  test.skip(info.project.name !== "desktop", "the desktop project");
  const page = await general(visitor);
  await gotoHash(page, "#/jobs");
  await page.locator(".jcard").first().waitFor();
  await expect(page.locator(".jfilters-link")).toBeHidden();
  await expect(page.locator("#jfilters")).toBeVisible();
});

// ---------- the ways onward and the visa flag (the audit of 2026-12-02, findings 1 and 2) ----------
const Copy = createRequire(import.meta.url)("../../web/copy.js"), JB = Copy.jobs;
const SEEN = JSON.stringify(Object.fromEntries(["home", "jobs", "role", "fit", "network", "skills", "map"].map(k => [k, 99])));
async function seen(visitor, extra = {}) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": SEEN, ...extra } });
  page.rows = [];
  await page.context().route(/\.supabase\.co\/rest\/v1\/events/, r => { if (r.request().method() === "POST") { try { for (const x of [].concat(r.request().postDataJSON())) page.rows.push(x); } catch { } } return r.fulfill({ status: 201, body: "" }); });
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  return page;
}

test("a posting's panel leads onward: the job's own page, the fit for its role, a project for it, who to meet there; the card links to the page", async ({ visitor }) => {
  const page = await seen(visitor);
  await gotoHash(page, "#/jobs?role=product.pm");
  const first = page.locator("#jlist .jcard").first();
  await first.waitFor();
  const id = await first.getAttribute("data-id");
  const row = await page.evaluate(async id => { const rows = window.Jobs.rowsOf(await (await fetch("data/jobs_open.json")).json()); const r = rows.find(x => String(x.id) === id); return { role: r.role, company: r.company, key: window.Jobs.jobKey(r.url) }; }, id);
  // the fit and the project carry the posting by id and key (2026-12-02, the job in hand: job_in_hand.spec.mjs)
  const carry = `job=${id}&key=${row.key}`;
  // Jobs first (on since 2026-12-03): the card's one link is the job's own page (its "Your fit" with the flag off:
  // tests/ui/jobs_first.spec.mjs), and the panel puts that page first
  const pageHref = `#/job/${id}?key=${row.key}`;
  await expect(first.locator("a.jpage-link")).toHaveText(JB.toPage);
  await expect(first.locator("a.jpage-link")).toHaveAttribute("href", pageHref);
  await expect(first.locator("a.jfit-link")).toHaveCount(0);
  await first.locator("[data-open]").click();
  const next = page.locator("#jdetail .jnext a");
  await expect(next).toHaveText([JB.toPage, JB.onward.fit, JB.onward.project, JB.onward.people]);
  await expect(next.nth(0)).toHaveAttribute("href", pageHref);
  await expect(next.nth(1)).toHaveAttribute("href", `#/role/${row.role}/fit?${carry}`);
  await expect(next.nth(2)).toHaveAttribute("href", `#/map?role=${row.role}&${carry}`);
  await expect(next.nth(3)).toHaveAttribute("href", "#/network?" + new URLSearchParams({ role: row.role, type: "hm", target: row.company }));
  // a press goes there and tells the funnel which link, with the role
  await next.nth(3).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#\/network\?role=/);
  await page.locator("#main #meet-cards").waitFor();
  await expect.poll(() => page.rows.filter(r => r.name === "cta_click" && r.cta === "job_people").map(r => r.role_id)).toEqual([row.role]);
  await expect.poll(() => page.evaluate(() => new URLSearchParams(location.hash.split("?")[1]).get("target"))).toBe(row.company);
});

test("the visa flag: Sponsors a visa or Does not sponsor as the posting says, nothing when it is silent", async ({ visitor }) => {
  const page = await seen(visitor);
  await gotoHash(page, "#/jobs?sponsor=yes");
  await page.locator("#jlist .jcard").first().waitFor();
  const n = await page.locator("#jlist .jcard").count();
  await expect(page.locator("#jlist .jcard .tag.visa.yes")).toHaveCount(n);
  await expect(page.locator("#jlist .tag.visa.yes").first()).toHaveText(JB.visa.yes);
  // every card on a page of the whole list: the flag matches the posting's own word, and a silent one has none
  await gotoHash(page, "#/jobs?sort=company");
  await page.locator("#jlist .jcard").first().waitFor();
  const bad = await page.evaluate(async () => {
    const rows = window.Jobs.rowsOf(await (await fetch("data/jobs_open.json")).json()), by = new Map(rows.map(r => [String(r.id), r]));
    return [...document.querySelectorAll("#jlist .jcard")].filter(c => { const s = by.get(c.dataset.id).sponsorship, t = c.querySelector(".tag.visa"); return s === "yes" ? !(t && t.classList.contains("yes")) : s === "no" ? !(t && t.classList.contains("no")) : !!t; }).map(c => c.dataset.id);
  });
  expect(bad).toEqual([]);
  await expect(page.locator("#jquick")).not.toContainText("rule out");
});

// at 0 it reads as every other count does, "Sponsors 0" (owner, 2026-12-04; it read "0 say they sponsor a visa")
test("the strict visa filter at 0 reads Sponsors 0, not as a greyed button", async ({ visitor }) => {
  const page = await seen(visitor);
  await gotoHash(page, "#/jobs");
  await page.locator("#jlist .jcard").first().waitFor();
  // a company with open postings, none of which says it sponsors a visa
  const company = await page.evaluate(async () => {
    const rows = window.Jobs.rowsOf(await (await fetch("data/jobs_open.json")).json()), by = {};
    for (const r of rows) (by[r.company] ||= []).push(r);
    return Object.entries(by).filter(([, rs]) => rs.length >= 3 && rs.every(r => r.sponsorship !== "yes")).map(([c]) => c)[0];
  });
  await gotoHash(page, `#/jobs?company=${encodeURIComponent(company)}`);
  await page.locator("#jlist .jcard").first().waitFor();
  const none = page.locator("#jquick .chip.none");
  await expect(none).toHaveText(new RegExp(`^${JB.quick.sponsor}\\s*0$`));
  await expect(none.locator(".n")).toHaveText("0");
  expect(await none.evaluate(el => el.innerText.replace(/\s+/g, " ").trim())).not.toMatch(/say they/);
  // the other quick filters at 0 read the same way: the label, then 0
  for (const chip of await page.locator("#jquick .chip.dead").all()) await expect(chip).toHaveText(/^\D+\s*0$/);
  await expect(page.locator("#jquick [data-key='sponsor'], #jquick [aria-disabled='true'][data-key]")).toHaveCount(0);
});

// Back landed at the top of Browse jobs (the Urbee session, 2026-12-03, D2): Back and Forward come back to where the
// person was; an address opened anew starts at the top
test("Back to Browse jobs and to a role page restores the scroll; a fresh visit starts at the top", async ({ visitor }) => {
  const page = await general(visitor);
  const y = () => page.evaluate(() => Math.round(window.scrollY));
  // a first visit opens the screen's tip, and the tip scrolls to its target: the person scrolls after that (the
  // check scrolled before it and then read whatever the tip left, 2026-12-04). With the front door no tip opens by
  // itself (owner, 2026-12-04): the page's own draw is waited for alone
  const tip = page.locator(".guide-card");
  const tipFirst = async () => { if (FRONT_ON) { await page.waitForTimeout(1200); await expect(tip).toHaveCount(0); } else await tip.waitFor(); };
  await gotoHash(page, "#/jobs");
  await page.locator(".jcard").first().waitFor();
  await tipFirst();
  await page.waitForTimeout(800);   // the tip's own scroll has ended
  await page.evaluate(() => window.scrollTo({ top: 700, behavior: "instant" }));
  await expect.poll(y).toBe(700);
  await gotoHash(page, "#/role/product.pm");
  await waitForScreen(page, "role");
  await tipFirst();
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
  await expect.poll(y).toBe(400);
  await page.goBack();
  await page.locator(".jcard").first().waitFor();
  await expect.poll(y, "Back to Browse jobs").toBe(700);
  // and it stays: the screen's tip is still due here (nobody closed it), and a tip that opened after the draw
  // scrolled the page to its target (2026-12-04). An arrival that puts a place back opens no tip
  await page.waitForTimeout(1200);
  expect(await y(), "Back to Browse jobs, after the tip's delay").toBe(700);
  await expect(page.locator(".guide-card")).toHaveCount(0);
  await page.goForward();
  await waitForScreen(page, "role");
  await expect.poll(y, "Forward to the role page").toBe(400);
  await page.waitForTimeout(1200);
  expect(await y(), "Forward to the role page, after the tip's delay").toBe(400);
  // the same address opened anew is a new history entry: the top
  await gotoHash(page, "#/jobs");
  await page.locator(".jcard").first().waitFor();
  await expect.poll(y, "a fresh visit to Browse jobs").toBe(0);
});

// the Urbee session's quick fixes (2026-12-03, Q4, Q5, Q8) and the tab's title (D4)
test("Browse jobs: the quick filters carry their label, the visa one says Sponsors, the count line names no copies, the title is the screen's", async ({ visitor }) => {
  const page = await general(visitor);
  await gotoHash(page, "#/jobs");
  await page.locator(".jcard").first().waitFor();
  await expect(page.locator("#jquick > :first-child")).toHaveText("Quick filters:");
  await expect(page.locator("#jquick .chip").first()).toContainText(/^Sponsors/);
  await expect(page.locator("#jcount")).not.toContainText("cop");
  await expect(page).toHaveTitle("Browse jobs · GradBuddy");
});

// The owner's list, item 7 (2026-12-04): with Product Manager picked, Level's counts added up to 7,540 under a count
// line of 3,933 postings. Most Product Manager postings are held by two role sets (product.pm and the MBA set's
// product_manager), and the rail counted both copies while the list folds them into one. Now every number beside the
// list counts postings as the list shows them: the role's own count is the count line, each Level count is what its
// click shows, and the four add up to the line (a posting the two sets read at two levels is at the level of the
// copy the list shows).
test("Level's counts with Product Manager picked add up to the count line; each is what its click shows; the role's count is the line", async ({ visitor }) => {
  test.setTimeout(90_000);
  const page = await seen(visitor);
  const total = async () => { const t = await page.locator("#jcount").textContent(); return +((/of ([\d,]+) postings/.exec(t) || /([\d,]+) postings/.exec(t))[1].replace(/,/g, "")); };
  const num = loc => loc.textContent().then(t => +t.replace(/[^\d]/g, ""));
  await gotoHash(page, "#/jobs?role=product.pm");
  await page.locator("#jlist .jcard").first().waitFor();
  const line = await total();
  const rows = page.locator('#jrail details[data-group="level"] .frow[data-val]');
  await expect.poll(() => rows.count()).toBe(4);
  const counts = {};
  for (const r of await rows.all()) counts[await r.getAttribute("data-val")] = await num(r.locator(".n"));
  expect(Object.values(counts).reduce((a, b) => a + b, 0), `the levels (${JSON.stringify(counts)}) add up to the line`).toBe(line);
  expect(await num(page.locator('#jrail details[data-group="role"] .frow[data-val="product.pm"] .n')), "the role's own count is the line").toBe(line);
  for (const v of ["mid", "director"]) {
    await gotoHash(page, `#/jobs?role=product.pm&level=${v}`);
    await expect.poll(total, `Level ${v}: the count is what the click shows`).toBe(counts[v]);
  }
});
