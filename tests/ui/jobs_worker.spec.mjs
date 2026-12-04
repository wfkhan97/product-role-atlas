// Find jobs off the main thread (2026-11-28; web/jobs_worker.js, Jobs.client): the screen shows postings, filters,
// sorts and opens a posting the same way on every path the search can take. Each test sets CONFIG.JOBS_WORKER_ENABLED
// in the page (an init script, as config.js assigns CONFIG), whatever web/config.js holds:
//   worker        the flag on: a Web Worker holds the file; the page never fetches it
//   flag off      the search runs on the page, as before there was a worker
//   no Worker     the flag on in a browser without window.Worker
//   worker 404    the flag on, the worker's script missing: the client falls back to the page
//   worker throws the flag on, the worker's script throws as it starts: the same fallback
// Then the two rules a slow answer needs, with a worker made slow here: grey cards (UI.skel) while an answer is on
// its way, and a later question's answer wins. The messages themselves are unit tests (tests/web/jobs_worker.test.mjs).
// Every context stubs the Supabase REST POSTs (fixtures.mjs); nothing here submits an email.
import { test, expect, gotoHash, waitForScreen, unexpected, GENERAL_EMAIL, FRONT_ON } from "./fixtures.mjs";

// every guide screen read as seen: the guide's card takes focus a moment after a screen draws (tests/ui/guide.spec.mjs covers the guide)
const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));
const STORAGE = { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": GUIDE_SEEN };
const flag = on => [x => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) c.JOBS_WORKER_ENABLED = x; } }); }, on];
const PATHS = [
  { name: "worker", on: true, worker: true },
  { name: "flag off", on: false, worker: false },
  { name: "no Worker", on: true, worker: false, init: () => { delete window.Worker; } },
  { name: "worker 404", on: true, worker: false, failed: true, route: r => r.fulfill({ status: 404, contentType: "text/plain", body: "not found" }) },
  { name: "worker throws", on: true, worker: false, failed: true, route: r => r.fulfill({ status: 200, contentType: "text/javascript", body: 'throw new Error("the worker broke");' }) },
];
async function openJobs(visitor, p, hash = "#/jobs") {
  const page = await visitor.open({ storage: STORAGE });
  await page.addInitScript(...flag(p.on));
  if (p.init) await page.addInitScript(p.init);
  if (p.route) await page.route("**/jobs_worker.js", p.route);
  page.warnings = []; page.on("console", m => { if (m.type() === "warning") page.warnings.push(m.text()); });
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  await gotoHash(page, hash);
  await page.locator(".jcard").first().waitFor();
  return page;
}
const hash = page => page.evaluate(() => decodeURIComponent(location.hash));
const total = async page => Number(((await page.locator("#jcount").textContent()).match(/of ([\d,]+)|^([\d,]+) posting/) || []).slice(1).find(Boolean).replace(/,/g, ""));
const fetchedByPage = page => page.evaluate(() => performance.getEntriesByType("resource").some(e => /data\/jobs_open\.json/.test(e.name)));
// what the page would show, worked out in the page from the file with the pure functions the screen used before it
// asked a store: the names a search reads (a role's, a skill's) come from the graph index, as the screen takes them;
// with the front door Newest mixes companies inside a day (sortJobs' opts.mix), as the screen asks it
const expected = (page, q, sort) => page.evaluate(async ([q, sort, mix]) => {
  const J = window.Jobs, file = await (await fetch("data/jobs_open.json")).json(), rows = J.rowsOf(file), ix = await window.Atlas.index();
  const skill = i => { const id = file.skill_ids[i], sk = ix.skillById[id] || ix.techSkillById[id]; return sk ? sk.name : id; };
  const ctx = { roleName: r => window.Atlas.us((file.role_labels || {})[r.role] || (ix.roles[r.role] || {}).label || r.role), skillNames: r => r.skills.map(skill) };
  const d = J.dedupe(J.searchJobsRelaxed(rows, q, ctx).rows), pg = J.pageOf(J.sortJobs(d.rows, sort, undefined, { mix }), 1);
  return { total: pg.total, ids: pg.rows.map(r => r.id) };
}, [q, sort, FRONT_ON]);
// with the front door the rail shows Level and Company, the rest behind "More filters"
const moreFilters = async page => { if (FRONT_ON && (await page.locator("[data-more-filters]").getAttribute("aria-expanded")) !== "true") await page.locator("[data-more-filters]").click(); };

for (const p of PATHS) {
  test(`${p.name}: postings show, with the count of the whole file`, async ({ visitor }) => {
    const page = await openJobs(visitor, p);
    await expect(page.locator("#jlist .jcard")).toHaveCount(50);
    await expect(page.locator("#jlist .skel-card")).toHaveCount(0);
    await expect(page.locator("#jlist")).not.toHaveAttribute("aria-busy", "true");
    const lead = await page.locator(".jobs-page .lead").textContent();
    const meta = await page.evaluate(async () => (await fetch("data/jobs_meta.json")).json());
    expect(lead).toContain(meta.n_open.toLocaleString("en-US")); expect(lead).toContain(meta.n_companies.toLocaleString("en-US"));
    expect(await hash(page), "the default sort stays out of the link").toBe("#/jobs");
    // which thread held the file: a worker's own fetch is not in the page's resource list
    expect(page.workers().filter(w => /jobs_worker\.js/.test(w.url())).length, "a worker runs").toBe(p.worker ? 1 : 0);
    expect(await fetchedByPage(page), "the page fetched the file itself").toBe(!p.worker);
    expect(page.warnings.some(w => /the worker failed/.test(w)), "the fallback says so in the console").toBe(!!p.failed);
    if (!p.failed) expect(unexpected(page.consoleErrors)).toEqual([]);
    // the rail's counts came with the answer: Field is open and its rows carry numbers
    await expect(page.locator('#jrail details[data-group="field"] .frow .n').first()).toHaveText(/^[\d,]+$/);
    await expect(page.locator("#jquick .chip")).toHaveCount(3);
  });

  test(`${p.name}: a search, a sort and a filter each redraw the list, and the link keeps them`, async ({ visitor }) => {
    const page = await openJobs(visitor, p);
    const all = await total(page);
    // a search: the same postings, in the same order, as the pure functions give for the file
    await page.locator("#jsearch input[name=q]").fill("chief of staff");
    await page.locator("#jsearch input[name=q]").press("Enter");
    await expect.poll(() => hash(page)).toBe("#/jobs?q=chief+of+staff");
    const want = await expected(page, "chief of staff", "newest");
    await expect.poll(() => total(page)).toBe(want.total);
    expect(want.total).toBeGreaterThan(0); expect(want.total).toBeLessThan(all);
    expect(await page.$$eval("#jlist .jcard", cs => cs.map(c => c.dataset.id))).toEqual(want.ids);
    // a sort: company A to Z
    await page.locator("#jsort").selectOption("company");
    await expect.poll(() => hash(page)).toBe("#/jobs?q=chief+of+staff&sort=company");
    const byCompany = await expected(page, "chief of staff", "company");
    await expect.poll(() => page.$$eval("#jlist .jcard", cs => cs.map(c => c.dataset.id))).toEqual(byCompany.ids);
    const names = await page.$$eval("#jlist .jcard .eyebrow", es => es.map(e => e.textContent.split(" · ")[0]));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })));
    // a filter from the strip: the chip's own number is at least the list's (the list folds copies)
    const remote = page.locator('#jquick [data-key="remote"]'), n = Number((await remote.locator(".n").textContent()).replace(/,/g, ""));
    await remote.click();
    await expect(page.locator('#jquick [data-key="remote"]')).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => hash(page)).toBe("#/jobs?q=chief+of+staff&remote=1&sort=company");
    const left = await total(page); expect(left).toBeGreaterThan(0); expect(left).toBeLessThanOrEqual(n); expect(left).toBeLessThan(want.total);
    await expect(page.locator('#jactive [data-remove="remote"]')).toHaveCount(1);
    // the chip's × takes the filter off again
    await page.locator('#jactive [data-remove="remote"]').click();
    await expect.poll(() => total(page)).toBe(want.total);
    // "Clear filters" goes back to every posting
    await page.locator("#jcount [data-clear]").click();
    await expect.poll(() => total(page)).toBe(all);
    await expect(page.locator("#jsearch input[name=q]")).toHaveValue("");
  });

  test(`${p.name}: the field, the role and the location narrow the list; the pager turns the page`, async ({ visitor }) => {
    const page = await openJobs(visitor, p);
    const all = await total(page);
    await moreFilters(page);
    await page.locator('#jrail details[data-group="field"] .frow[data-val="product"]').click();
    await expect.poll(() => hash(page)).toBe("#/jobs?field=product");
    await expect(page.locator('#jrail .frow[data-key="field"][data-val="product"]')).toHaveAttribute("aria-pressed", "true");
    const inField = await total(page); expect(inField).toBeGreaterThan(0); expect(inField).toBeLessThan(all);
    for (const l of await page.$$eval("#jlist .jcard .facts", ps => ps.map(x => x.textContent))) expect(l).toMatch(/^Product · /);
    // the pager
    await page.locator('#jpager [data-page="1"]').click();
    await expect.poll(() => hash(page)).toBe("#/jobs?field=product&page=2");
    await expect(page.locator("#jcount")).toContainText("51");
    // a role of the field: opening the facet is the person's, the click filters
    await page.locator('#jrail details[data-group="role"] > summary').click();
    const role = page.locator('#jrail details[data-group="role"] .frow:not(.dead)').first(), roleName = (await role.textContent()).replace(/[\d,]+$/, "");
    await role.click();
    await expect.poll(() => hash(page)).toMatch(/^#\/jobs\?field=product&role=[\w.]+$/);
    const inRole = await total(page); expect(inRole).toBeGreaterThan(0); expect(inRole).toBeLessThanOrEqual(inField);
    for (const l of await page.$$eval("#jlist .jcard .facts", ps => ps.map(x => x.textContent))) expect(l).toContain(` · ${roleName} · `);
    await expect(page.locator('#jrail details[data-group="role"]'), "the facet a person opened stays open").toHaveAttribute("open", "");
    // the location box
    await page.locator("#jsearch input[name=loc]").fill("new york");
    await page.locator("#jsearch input[name=loc]").press("Enter");
    await expect.poll(() => hash(page)).toMatch(/&loc=new\+york$/);
    await expect.poll(() => total(page)).toBeLessThan(inRole);
    for (const id of await page.$$eval("#jlist .jcard", cs => cs.map(c => c.dataset.id))) expect(id).toBeTruthy();
    const where = await page.evaluate(async () => {
      const J = window.Jobs, by = new Map(J.rowsOf(await (await fetch("data/jobs_open.json")).json()).map(r => [r.id, r]));
      return [...document.querySelectorAll("#jlist .jcard")].map(c => by.get(c.dataset.id).location);
    });
    expect(where.length).toBeGreaterThan(0);
    for (const l of where) expect(l).toMatch(/\bnew\b.*\byork|\byork\b.*\bnew/i);
  });

  test(`${p.name}: a card opens the posting panel, a dialog; closing it puts focus back on the card`, async ({ visitor }, info) => {
    const page = await openJobs(visitor, p);
    const card = page.locator("#jlist .jcard").nth(2), id = await card.getAttribute("data-id"), title = (await card.locator(".jt").textContent()).trim();
    await card.locator("[data-open]").click();
    const dlg = page.locator("dialog.jdlg");
    await expect(dlg).toHaveJSProperty("open", true);
    await expect(dlg.locator("#jdetail-h")).toHaveText(title);
    await expect(dlg.locator("#jdetail-h")).toBeFocused();
    await expect(dlg.locator(".jacts a.btn")).toHaveAttribute("href", /^https?:\/\//);
    expect(await hash(page)).toBe(`#/jobs?open=${id}`);
    await expect(card).toHaveClass(/\bon\b/);
    // a filter change keeps the panel and its posting, though the list is asked again (a desktop: on a phone the
    // panel is modal and covers the filters)
    if (info.project.name === "desktop") {
      await page.locator('#jquick [data-key="remote"]').click();
      await expect.poll(() => hash(page)).toBe(`#/jobs?remote=1&open=${id}`);
      await expect(dlg.locator("#jdetail-h")).toHaveText(title);
      await expect(dlg).toHaveJSProperty("open", true);
      await page.locator('#jquick [data-key="remote"]').click();
      await expect.poll(() => hash(page)).toBe(`#/jobs?open=${id}`);
      await page.locator(`.jcard[data-id="${id}"]`).waitFor();
    }
    await dlg.locator(".close").click();
    await expect(page.locator("dialog.jdlg")).toHaveCount(0);
    expect(await hash(page)).toBe("#/jobs");
    await expect(page.locator(`.jcard[data-id="${id}"] [data-open]`)).toBeFocused();
  });

  test(`${p.name}: a link that names a posting opens it, off the first page too; one that names none opens no panel`, async ({ visitor }) => {
    const page = await openJobs(visitor, p);
    // a posting the first page does not hold: the last row of the file
    const r = await page.evaluate(async () => { const rows = window.Jobs.rowsOf(await (await fetch("data/jobs_open.json")).json()); const x = rows[rows.length - 1]; return { id: x.id, title: x.title }; });
    await expect(page.locator(`.jcard[data-id="${r.id}"]`)).toHaveCount(0);
    await page.goto(`/#/jobs?open=${r.id}`); await page.reload();
    await page.locator(".jcard").first().waitFor();
    await expect(page.locator("dialog.jdlg #jdetail-h")).toHaveText(r.title);
    await page.goto("/#/jobs?open=p0nothing"); await page.reload();
    await page.locator(".jcard").first().waitFor();
    await expect(page.locator("dialog.jdlg")).toHaveCount(0);
    await expect.poll(() => hash(page)).toBe("#/jobs");
  });
}

test("a search with no match shows the empty state on both paths", async ({ visitor }) => {
  for (const p of [PATHS[0], PATHS[1]]) {
    const page = await openJobs(visitor, p);
    await page.locator("#jsearch input[name=q]").fill("zanzibarxyz");
    await page.locator("#jsearch input[name=q]").press("Enter");
    await expect(page.locator("#jlist .jempty")).toBeVisible();
    await expect(page.locator("#jlist .jcard")).toHaveCount(0);
    await expect(page.locator('#jlist .jempty [data-remove="q"]')).toHaveCount(1);
    await page.locator('#jlist .jempty [data-remove="q"]').click();
    await expect(page.locator("#jlist .jcard")).toHaveCount(50);
  }
});

// ---------- a slow answer: a worker that is the real one, with every query's answer held back ----------
const SLOW = ms => `importScripts("copy.js", "jobs.js");
const onMessage = self.Jobs.host(url => fetch(url).then(r => r.json()), m => m.answer ? setTimeout(() => self.postMessage(m), self.hold == null ? ${ms} : self.hold) : self.postMessage(m));
self.onmessage = e => { if (e.data && e.data.type === "query" && e.data.query.q === "analyst") self.hold = 0; onMessage(e.data); };`;
const slow = ms => ({ name: "slow worker", on: true, worker: true, route: r => r.fulfill({ status: 200, contentType: "text/javascript", body: SLOW(ms) }) });

test("while an answer is on its way the list is busy and grey cards stand in; the list keeps its height", async ({ visitor }) => {
  const page = await openJobs(visitor, slow(1200));
  const before = await page.locator("#jcount").textContent(), height = await page.locator("#jlist").evaluate(el => el.offsetHeight);
  await page.locator('#jquick [data-key="remote"]').click();
  await expect(page.locator("#jlist")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("#jlist .skel-card")).toHaveCount(4);
  await expect(page.locator("#jlist .jcard")).toHaveCount(0);
  expect(await page.locator("#jcount").textContent(), "the count waits for the answer").toBe(before);
  expect(await page.locator("#jlist").evaluate(el => el.offsetHeight), "nothing under the list jumps").toBeGreaterThanOrEqual(height);
  await page.locator(".jcard").first().waitFor();
  await expect(page.locator("#jlist .skel-card")).toHaveCount(0);
  await expect(page.locator("#jlist")).not.toHaveAttribute("aria-busy", "true");
  expect(await page.locator("#jlist").evaluate(el => el.style.minHeight)).toBe("");
  expect(await page.locator("#jcount").textContent()).not.toBe(before);
});

test("the first load shows the page's grey layout until the postings land", async ({ visitor }) => {
  const page = await visitor.open({ storage: STORAGE });
  await page.addInitScript(...flag(true));
  await page.route("**/data/jobs_open.json", async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue(); });
  await page.goto("/#/jobs");
  await expect(page.locator(".jobs-page .skel-card").first()).toBeVisible();
  await expect(page.locator(".jobs-page .lead")).toHaveAttribute("role", "status");
  await expect(page.locator(".jcard")).toHaveCount(0);
  await page.locator(".jcard").first().waitFor();
  await expect(page.locator(".skel-card")).toHaveCount(0);
});

test("a later search wins: the answer of an earlier one, arriving after it, is dropped", async ({ visitor }) => {
  const page = await openJobs(visitor, slow(1500));
  const q = page.locator("#jsearch input[name=q]");
  // the first search's answer is held 1.5 s; the second ("analyst") is answered at once, and from then on so is the first
  await q.fill("zanzibarxyz"); await q.press("Enter");
  await expect(page.locator("#jlist")).toHaveAttribute("aria-busy", "true");
  await q.fill("analyst"); await q.press("Enter");
  await page.locator(".jcard").first().waitFor();
  await expect.poll(() => hash(page)).toBe("#/jobs?q=analyst");
  const want = await expected(page, "analyst", "newest"), ids = () => page.$$eval("#jlist .jcard", cs => cs.map(c => c.dataset.id));
  expect(await ids()).toEqual(want.ids);
  await page.waitForTimeout(2000);   // past the time the first answer would have come
  expect(await ids(), "the list is still the later search's").toEqual(want.ids);
  await expect(page.locator("#jlist .jempty")).toHaveCount(0);
  expect(await total(page)).toBe(want.total);
});

test("a posting opened while an answer is on its way stays open when the answer lands", async ({ visitor }) => {
  const page = await openJobs(visitor, slow(1000));
  // in one turn of the page: the sort is asked (its answer is 1 s away) and a card of the list still shown is opened
  const { id, title } = await page.evaluate(() => {
    const sel = document.querySelector("#jsort"); sel.value = "company"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    const card = document.querySelector("#jlist .jcard"); card.querySelector("[data-open]").click();
    return { id: card.dataset.id, title: card.querySelector(".jt").textContent.trim() };
  });
  await expect(page.locator("dialog.jdlg #jdetail-h")).toHaveText(title);
  await expect(page.locator("#jlist")).toHaveAttribute("aria-busy", "true");
  await expect.poll(() => hash(page), { timeout: 5000 }).toBe(`#/jobs?sort=company&open=${id}`);
  await expect(page.locator("dialog.jdlg #jdetail-h")).toHaveText(title);
  await expect(page.locator("dialog.jdlg")).toHaveJSProperty("open", true);
});

// An answer that lands after the person left must not draw, nor write #/jobs back over the address they went to.
// The case that broke (2026-11-28): the address has changed but the router has not run yet, so this screen's page is
// still in the document when the answer comes. Made here by keeping the page's thread busy until the worker's answer
// is waiting, then changing the address at the end of the same turn: the answer is handled first, the router second.
test("leaving as an answer lands: the address stays the next screen's, and that screen draws", async ({ visitor }) => {
  const page = await openJobs(visitor, slow(300));
  await page.evaluate(() => {
    document.querySelector('#jquick [data-key="remote"]').click();   // asked: the answer is about 0.4 s away
    const until = performance.now() + 1500; while (performance.now() < until) { /* busy */ }
    location.hash = "#/home";
  });
  await waitForScreen(page, "home");
  await page.waitForTimeout(500);
  expect(await hash(page)).toBe("#/home");
  await expect(page.locator("#jsearch")).toHaveCount(0);
  // and back: Find jobs works again, with no filter kept from the answer that was dropped
  await gotoHash(page, "#/jobs");
  await expect(page.locator("#jlist .jcard")).toHaveCount(50);
  expect(await hash(page)).toBe("#/jobs");
});

test("the load failing says so, on the worker's path as on the page's", async ({ visitor }) => {
  for (const on of [true, false]) {
    const page = await visitor.open({ storage: STORAGE });
    await page.addInitScript(...flag(on));
    await page.route("**/data/jobs_open.json", r => r.fulfill({ status: 503, body: "" }));
    await page.goto("/#/jobs");
    await expect(page.locator(".page .lead")).toHaveText("The postings did not load. Reload the page to try again.");
    await expect(page.locator(".skel-card")).toHaveCount(0);
  }
});
