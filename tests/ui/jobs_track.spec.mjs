// Find jobs remembers (2026-12-02): CONFIG.ACCOUNTS_ENABLED and CONFIG.JOBS_TRACK_ENABLED forced on in the page (an
// init script, whatever web/config.js ships: both off), with a session kept in localStorage. PostgREST is stubbed with
// page.route (an in-memory store of the person's rows, merged the way an upsert with merge-duplicates merges, paged as
// PostgREST pages), GoTrue too, /api/* too (no model call), and every other host is refused, so the "Open role" links
// open nothing. Each test runs with the worker flag off and on (JOBS_WORKER_ENABLED): the marks, the filter and the
// counts come from the store on either path. What runs here: each state change and its write (the panel opened: Seen;
// Open role: Visited and "Did you apply?" on the card and the panel; Applied; Undo back to Visited), the card's words,
// the filter's three values and the link, New against a stored last visit and the visit written after it is read, the
// count line, the "Listings updated" line, Forget deleting both tables' rows, and the flag off: no new line, no request.
import { test, expect as baseExpect, FRONT_ON, HELD_TREE, pageCopy } from "./fixtures.mjs";

// an answer over the whole file takes a few seconds on a loaded machine (each filter here asks for one)
const expect = baseExpect.configure({ timeout: 30_000 });
// the copy as the page has it with accounts on: a fresh table with the overlay (tests/ui/accounts.spec.mjs does the same)
// (pageCopy: and the front door's spelling with FRONT_ON)
const Copy = pageCopy(c => c.withAccounts(c));

const UID = "11111111-aaaa-4aaa-8aaa-111111111111";
const SESSION = JSON.stringify({ access_token: "tok-one", refresh_token: "r-one", expires_at: Math.floor(Date.now() / 1000) + 86400, uid: UID, email: "one@cornell.edu" });
const UID2 = "22222222-bbbb-4bbb-8bbb-222222222222";
const SESSION2 = JSON.stringify({ access_token: "tok-two", refresh_token: "r-two", expires_at: Math.floor(Date.now() / 1000) + 86400, uid: UID2, email: "two@cornell.edu" });
const GUIDE_SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));
const flags = ([track, worker, accounts]) => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) { c.ACCOUNTS_ENABLED = accounts; c.JOBS_TRACK_ENABLED = track; c.JOBS_WORKER_ENABLED = worker; c.GUIDE_ENABLED = false; c.FEEDBACK_ENABLED = false; } } }); };

// one browser: the flags, the session, the stubs; db[table] are the person's rows
async function world(visitor, { worker, track = true, accounts = true, db = {}, session = true } = {}) {
  const page = await visitor.open({ storage: { "guide.seen": GUIDE_SEEN, "door.email": "one@cornell.edu", "door.where": "", "door.seen": "1", ...(session ? { "maps.session": SESSION, "account.uid": UID } : {}) } });
  page.calls = []; page.db = db;
  // the account holds what this browser's cache holds, so the sync on load changes nothing and draws nothing again
  // the account's copy wins at sign-in: with the front door it holds the finished intake, as this browser's does
  db.user_state ||= [{ guide_seen: JSON.parse(GUIDE_SEEN), project_steps: {}, prefs: {}, open_flow: null, open_tree: FRONT_ON ? JSON.parse(HELD_TREE) : null }];
  const ctx = page.context();
  // every host but this one and Supabase is refused: an "Open role" link opens a tab that loads nothing
  await ctx.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/\.supabase\.co$/.test(u.hostname), r => r.abort());
  await ctx.addInitScript(flags, [track, worker, accounts]);
  await page.route("**/api/**", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ inferred: [] }) }));
  await page.route(/\.supabase\.co\/auth\/v1\//, r => r.fulfill({ status: 204, body: "" }));
  await page.route(/\.supabase\.co\/rest\/v1\//, async r => {
    const req = r.request(), url = new URL(req.url()), table = url.pathname.split("/").pop(), m = req.method();
    if (["events", "waitlist", "feedback"].includes(table)) return r.fulfill({ status: 201, body: "" });
    page.calls.push(`${m} ${table}`);
    // tok-one is the person of `db`; tok-two a second person with rows of their own (page.db2)
    const auth = req.headers()["authorization"] || "", mine = auth === "Bearer tok-one" ? db : auth === "Bearer tok-two" ? (page.db2 ||= {}) : null;
    if (!mine) return r.fulfill({ status: 401, contentType: "application/json", body: "{}" });
    if (mine !== db) page.calls.push(`two: ${m} ${table}`);
    const rows = (mine[table] ||= []);
    if (m === "GET") {
      const off = Number(url.searchParams.get("offset") || 0), lim = Number(url.searchParams.get("limit") || 1000);
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows.slice(off, off + Math.min(lim, 1000))) });
    }
    if (m === "DELETE") { mine[table] = []; return r.fulfill({ status: 204, body: "" }); }
    const body = req.postDataJSON(), list = Array.isArray(body) ? body : [body];
    page.calls.push(`POST ${table} ${JSON.stringify(list.map(x => Object.keys(x).filter(k => /_at$|last_visit/.test(k)).map(k => k + "=" + (x[k] === null ? "null" : "set")).join(",")))}`);
    for (const row of list) {
      const at = rows.findIndex(x => table === "job_marks" ? x.job_key === row.job_key : true);
      if (at >= 0) rows[at] = { ...rows[at], ...row }; else rows.push({ seen_at: null, visited_at: null, applied_at: null, ...row });
    }
    return r.fulfill({ status: 201, body: "" });
  });
  return page;
}
// a cold load of the 14 MB file takes a while when every spec of the suite runs at once
const open = async (page, hash = "#/jobs") => { await page.goto("/" + hash); await page.locator("#jlist .jcard").first().waitFor({ timeout: 60_000 }); return page; };
const reopen = async page => { await page.reload(); await page.locator("#jlist .jcard").first().waitFor({ timeout: 60_000 }); };
const mark = (page, key) => (page.db.job_marks || []).find(x => x.job_key === key) || null;
const levelOf = row => !row ? 0 : row.applied_at ? 3 : row.visited_at ? 2 : row.seen_at ? 1 : 0;
// the key of a card's posting, worked out in the page from the file with the same function the store uses; the
// file's own store, opened once per page by these helpers (not the screen's)
const keysOf = page => page.evaluate(async () => {
  const st = await (window.__trackStore ||= fetch("data/jobs_open.json").then(r => r.json()).then(f => window.Jobs.openStore(f, !!(window.CONFIG || {}).TECH_ENABLED)));
  return Object.fromEntries([...document.querySelectorAll("#jlist .jcard")].map(c => [c.dataset.id, window.Jobs.jobKey(st.byId.get(c.dataset.id).url)]));
});
// what the store gives for a question, worked out in the page from the file (Jobs.answer over a store of its own); with
// the front door Newest mixes companies inside a day (`mix`), as the screen asks it
const expected = (page, marks, since, view, filter = {}) => page.evaluate(async ([marks, since, view, mix, filter]) => {
  const J = window.Jobs, st = await (window.__trackStore ||= fetch("data/jobs_open.json").then(r => r.json()).then(f => J.openStore(f, !!(window.CONFIG || {}).TECH_ENABLED)));
  st.marks = J.marksOf(marks);
  const a = J.answer(st, { q: "", filter, sort: "newest", page: 1, open: "", track: { since, view }, mix });
  return { total: a.total, nNew: a.nNew, nApplied: a.nApplied, ids: a.rows.map(r => r.id), isNew: Object.fromEntries(a.rows.map(r => [r.id, J.isNew(r, since)])) };
}, [marks, since, view, FRONT_ON, filter]);
// the newest day a posting of the file was first seen, and a role whose first page under Newest holds postings first
// seen that day beside older ones. The whole list's first page may hold none: the product set's rows carry no
// firstSeen and are never New (Jobs.isNew), and after a product refresh they fill it.
const newest = page => page.evaluate(async mix => {
  const J = window.Jobs, st = await (window.__trackStore ||= fetch("data/jobs_open.json").then(r => r.json()).then(f => J.openStore(f, !!(window.CONFIG || {}).TECH_ENABLED)));
  const day = st.rows.reduce((d, r) => r.first_seen && r.first_seen > d ? r.first_seen : d, "");
  for (const role of new Set(st.rows.filter(r => r.first_seen === day).map(r => r.role))) {
    const a = J.answer(st, { q: "", filter: { role }, sort: "newest", page: 1, open: "", track: { since: day, view: "all" }, mix }), n = a.rows.filter(r => J.isNew(r, day)).length;
    if (n && n < a.rows.length) return { day, role };
  }
  return { day, role: null };
}, FRONT_ON);
const num = n => n.toLocaleString("en-US");
// home drawn: its page, or with the front door the goal over the projects
const HOME = FRONT_ON ? "#main #fd-goal" : "#main .home-page";

for (const worker of [false, true]) {
  const W = worker ? "worker" : "on the page";

  test(`${W}: the panel opened is Seen; Open role is Visited and asks "Did you apply?" on the card and the panel; Applied; Undo`, async ({ visitor }) => {
    test.setTimeout(180_000);
    const page = await open(await world(visitor, { worker }));
    const keys = await keysOf(page), cards = page.locator("#jlist .jcard");
    // the card: Open role, then Did you apply?, then Undo
    const c1 = cards.nth(0), id1 = await c1.getAttribute("data-id"), k1 = keys[id1];
    await expect(c1.locator(".jtrack [data-visit]")).toHaveText("Open role ↗");
    await expect(c1.locator(".jtrack [data-visit]")).toHaveAttribute("target", "_blank");
    await expect(c1.locator(".jmark")).toHaveCount(0);
    const tab = page.context().waitForEvent("page");
    await c1.locator(".jtrack [data-visit]").click();
    await (await tab).close();   // the link opened as a link does
    await expect.poll(() => levelOf(mark(page, k1))).toBe(2);
    expect(mark(page, k1).seen_at, "a visit writes its own column only").toBeNull();
    await expect(c1.locator(".jmark")).toHaveText("Your mark: Visited");
    await expect(page.locator("dialog.jdlg"), "the link opened no panel").toHaveCount(0);
    await c1.locator("[data-apply]").click();
    await expect.poll(() => levelOf(mark(page, k1))).toBe(3);
    await expect(c1.locator(".jmark")).toHaveText("Your mark: Applied");
    await expect(c1.locator("[data-unapply]")).toBeFocused();
    await expect(c1.locator("[data-apply]")).toHaveCount(0);
    await c1.locator("[data-unapply]").click();
    await expect.poll(() => levelOf(mark(page, k1))).toBe(2);
    expect(mark(page, k1).applied_at).toBeNull(); expect(mark(page, k1).visited_at).toBeTruthy();
    await expect(c1.locator(".jmark")).toHaveText("Your mark: Visited");
    await expect(c1.locator("[data-apply]")).toBeFocused();
    // the panel: opening it is Seen
    const c2 = cards.nth(1), id2 = await c2.getAttribute("data-id"), k2 = keys[id2];
    await c2.locator("[data-open]").click();
    const dlg = page.locator("dialog.jdlg");
    await expect(dlg).toHaveJSProperty("open", true);
    await expect.poll(() => levelOf(mark(page, k2))).toBe(1);
    await expect(c2.locator(".jmark")).toHaveText("Your mark: Seen");
    await expect(dlg.locator(".jmark")).toHaveText("Your mark: Seen");
    await expect(dlg.locator("[data-apply]")).toHaveCount(0);
    // the panel's Open role: Visited, and "Did you apply?" beside it, in the panel and on the card
    const tab2 = page.context().waitForEvent("page");
    await dlg.locator(".jacts a[data-visit]").click();
    await (await tab2).close();
    await expect.poll(() => levelOf(mark(page, k2))).toBe(2);
    // the panel's own link is the click-through, and "Did you apply?" sits beside it in the same row
    await expect(dlg.locator(".jacts > *").nth(0)).toHaveText(/^Open the posting at /);
    await expect(dlg.locator(".jacts > *").nth(1)).toHaveText("Did you apply?");
    await expect(dlg.locator("[data-apply]")).toHaveText("Did you apply?");
    await expect(c2.locator("[data-apply]")).toHaveCount(1);
    await dlg.locator("[data-apply]").click();
    await expect.poll(() => levelOf(mark(page, k2))).toBe(3);
    await expect(dlg.locator(".jmark")).toHaveText("Your mark: Applied");
    await expect(c2.locator(".jmark")).toHaveText("Your mark: Applied");
    await dlg.locator("[data-unapply]").click();
    await expect.poll(() => levelOf(mark(page, k2))).toBe(2);
    await expect(dlg.locator(".jmark")).toHaveText("Your mark: Visited");
    // the writes: one column each, the seen one never after the visit
    expect(page.calls.filter(c => c.startsWith("POST job_marks ["))).toEqual([
      'POST job_marks ["visited_at=set,updated_at=set"]', 'POST job_marks ["applied_at=set,updated_at=set"]', 'POST job_marks ["applied_at=null,updated_at=set"]',
      'POST job_marks ["seen_at=set,updated_at=set"]', 'POST job_marks ["visited_at=set,updated_at=set"]', 'POST job_marks ["applied_at=set,updated_at=set"]', 'POST job_marks ["applied_at=null,updated_at=set"]',
    ]);
    // a reload reads the marks back from the account
    await dlg.locator(".close").click();
    await reopen(page);
    await expect(page.locator(`.jcard[data-id="${id1}"] .jmark`)).toHaveText("Your mark: Visited");
    await expect(page.locator(`.jcard[data-id="${id2}"] [data-apply]`)).toHaveCount(1);
  });

  test(`${W}: the filter All, Not seen, Applied over the stored marks; the link keeps it; the count line counts applied`, async ({ visitor }) => {
    test.setTimeout(180_000);
    const db = { job_marks: [] }, page = await open(await world(visitor, { worker, db }));
    const keys = await keysOf(page), ids = Object.keys(keys);
    // three postings of the first page: one applied, one seen, one visited (written to the store, then the page reloaded)
    const T = "2026-12-01T10:00:00Z";
    db.job_marks.push({ job_key: keys[ids[0]], seen_at: T, visited_at: T, applied_at: T }, { job_key: keys[ids[1]], seen_at: T, visited_at: null, applied_at: null }, { job_key: keys[ids[2]], seen_at: null, visited_at: T, applied_at: null });
    await reopen(page);
    const marks = { [keys[ids[0]]]: 3, [keys[ids[1]]]: 1, [keys[ids[2]]]: 2 };
    await expect(page.locator(`.jcard[data-id="${ids[0]}"] .jmark`)).toHaveText("Your mark: Applied");
    await expect(page.locator(`.jcard[data-id="${ids[1]}"] .jmark`)).toHaveText("Your mark: Seen");
    await expect(page.locator(`.jcard[data-id="${ids[2]}"] .jmark`)).toHaveText("Your mark: Visited");
    // (the first load wrote a visit, so this one has New too: the count line reads "… postings · N new · 1 applied")
    const all = await expected(page, marks, null, "all");
    expect(all.nApplied).toBe(1);
    await expect(page.locator("#jcount")).toContainText(new RegExp(`^Showing 1–50 of ${num(all.total)} postings · [\\d,]+ new · 1 applied`));
    // the control: All pressed
    const view = page.locator("#jview");
    await expect(view.locator("button")).toHaveText(["All", "Not seen", "Applied"]);
    await expect(view.locator('[data-view="all"]')).toHaveAttribute("aria-pressed", "true");
    // Applied
    await view.locator('[data-view="applied"]').click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/jobs?view=applied");
    await expect(page.locator("#jlist .jcard")).toHaveCount(1);
    await expect(page.locator(`#jlist .jcard[data-id="${ids[0]}"]`)).toHaveCount(1);
    await expect(page.locator("#jcount")).toContainText(/^1 posting · [\d,]+ new · 1 applied/);
    await expect(view.locator('[data-view="applied"]')).toHaveAttribute("aria-pressed", "true");
    // Not seen: none of the three, and no card with a mark
    await view.locator('[data-view="unseen"]').click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/jobs?view=unseen");
    const unseen = await expected(page, marks, null, "unseen");
    await expect.poll(() => page.$$eval("#jlist .jcard", cs => cs.map(c => c.dataset.id))).toEqual(unseen.ids);
    expect(unseen.total).toBe(all.total - 3);
    await expect(page.locator("#jlist .jmark")).toHaveCount(0);
    await expect(page.locator("#jcount")).toContainText(new RegExp(`of ${num(unseen.total)} postings · [\\d,]+ new · 0 applied`));
    // a link that names the view opens on it; Clear filters goes back to All
    await page.goto("/#/jobs?view=applied"); await reopen(page);
    await expect(page.locator("#jlist .jcard")).toHaveCount(1);
    // (the whole list's answer takes seconds on a loaded machine: the address is written when it lands)
    await page.locator("#jcount [data-clear]").click();
    await expect.poll(() => page.evaluate(() => location.hash), { timeout: 60_000 }).toBe("#/jobs");
    await expect(view.locator('[data-view="all"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#jlist .jcard")).toHaveCount(50);
  });

  test(`${W}: New against the stored last visit, the visit written after it is read, the count line and the "Listings updated" line`, async ({ visitor }) => {
    test.setTimeout(180_000);
    // the last visit: noon here on the newest day the file's postings were first seen, so that day's are New
    const db = {}, page = await world(visitor, { worker, db });
    await page.goto("/#/about");   // the file read on a screen that reads no visit
    const { day, role } = await newest(page);
    expect(role, `a role whose first page mixes postings first seen on ${day} with older ones`).toBeTruthy();
    const [y, m, d] = day.split("-").map(Number);
    db.job_visits = [{ user_id: UID, last_visit: new Date(y, m - 1, d, 12, 0).toISOString() }];
    page.calls.length = 0;
    const before = Date.now();
    await open(page);
    const want = await expected(page, {}, day, "all");
    expect(want.nNew).toBeGreaterThan(0); expect(want.nNew).toBeLessThan(want.total);
    await expect(page.locator("#jcount")).toContainText(`of ${num(want.total)} postings · ${num(want.nNew)} new · 0 applied`);
    // each card says New exactly when it is: on the whole list, then on a role's list, whose page holds both kinds
    const badges = async w => {
      await expect.poll(() => page.$$eval("#jlist .jcard", cs => cs.map(c => c.dataset.id))).toEqual(w.ids);
      const shown = await page.$$eval("#jlist .jcard", cs => cs.map(c => [c.dataset.id, !!c.querySelector(".jnew")]));
      for (const [id, isNew] of shown) expect(isNew, id).toBe(w.isNew[id]);
      return shown.map(([, n]) => n);
    };
    await badges(want);
    await page.evaluate(r => { location.hash = `#/jobs?role=${r}`; }, role);
    const seen = await badges(await expected(page, {}, day, "all", { role }));
    expect(seen).toContain(true); expect(seen).toContain(false);
    await expect(page.locator("#jlist .jnew").first()).toHaveText("New since your last visit");
    // read first, then this visit written
    const reads = page.calls.indexOf("GET job_visits"), writes = page.calls.findIndex(c => c.startsWith("POST job_visits"));
    expect(reads).toBeGreaterThanOrEqual(0); expect(writes).toBeGreaterThan(reads);
    expect(new Date(db.job_visits[0].last_visit).getTime()).toBeGreaterThanOrEqual(before - 1000);
    // the badges hold for the rest of this page load: a role and back reads no visit again
    await page.evaluate(() => { location.hash = "#/home"; }); await page.locator(HOME).waitFor();
    await page.evaluate(() => { location.hash = "#/jobs"; }); await page.locator("#jlist .jcard").first().waitFor();
    await expect(page.locator("#jcount")).toContainText(`${num(want.nNew)} new`);
    expect(page.calls.filter(c => c === "GET job_visits")).toHaveLength(1);
    // the date of the data, never a promise of the next
    const date = await page.evaluate(async () => window.Jobs.dayLabel((await (await fetch("data/jobs_meta.json")).json()).generated));
    await expect(page.locator(".jupdated")).toHaveText(`Listings updated ${date}.`);
    // the next page load: the visit just written is the previous one now, today's day: only today's postings are New
    await reopen(page);
    const today = await page.evaluate(() => window.Jobs.visitDay(new Date().toISOString()));
    const next = await expected(page, {}, today, "all");
    await expect(page.locator("#jcount")).toContainText(next.nNew ? `${num(next.nNew)} new` : "0 new");
  });

  test(`${W}: the first visit says nothing is New; Forget deletes the marks and the visit`, async ({ visitor }) => {
    test.setTimeout(180_000);
    // About you answered on the account, so #/you opens on the answers and their Forget button
    const db = { profiles: [{ you: { where: "business", stage: "looking", fields: ["marketing"] }, campus: null, resume_hash: null }] };
    const page = await open(await world(visitor, { worker, db }));
    await expect(page.locator("#jlist .jnew")).toHaveCount(0);
    await expect(page.locator("#jcount")).not.toContainText("new");
    await expect(page.locator("#jcount")).toContainText("· 0 applied");
    await expect.poll(() => (db.job_visits || []).length).toBe(1);
    await page.locator("#jlist .jcard").first().locator("[data-open]").click();
    await expect.poll(() => (db.job_marks || []).length).toBe(1);
    await page.goto("/#/you");
    if (FRONT_ON) await page.locator("#fd-you-forget").click();   // the front door's Forget asks once first (2026-12-04)
    await page.locator("#you-forget").click();
    await expect(page.locator("#you-forget-out")).toHaveText(Copy.you.forgotten, { timeout: 15_000 });
    expect(page.calls).toContain("DELETE job_marks"); expect(page.calls).toContain("DELETE job_visits");
    expect(db.job_marks).toEqual([]); expect(db.job_visits).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("jobs.marks.pending"))).toBeNull();
  });
}

test("a write that fails stays marked here and goes up at the next load; Applied is never lost", async ({ visitor }) => {
  test.setTimeout(180_000);
  const db = {}, page = await open(await world(visitor, { worker: false, db }));
  const keys = await keysOf(page), c = page.locator("#jlist .jcard").first(), id = await c.getAttribute("data-id");
  // offline for the marks
  await page.route(/\.supabase\.co\/rest\/v1\/job_marks/, r => r.request().method() === "POST" ? r.abort("internetdisconnected") : r.fallback());
  const tab = page.context().waitForEvent("page");
  await c.locator("[data-visit]").click(); await (await tab).close();
  await c.locator("[data-apply]").click();
  await expect(c.locator(".jmark")).toHaveText("Your mark: Applied");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("jobs.marks.pending") || "null"))).toEqual({ uid: UID, ops: { [keys[id]]: { v: 1, a: true } } });
  expect(db.job_marks || []).toEqual([]);
  // back online: the next load sends what was kept, and shows it in the meantime
  await page.unroute(/\.supabase\.co\/rest\/v1\/job_marks/);
  await reopen(page);
  await expect(page.locator(`.jcard[data-id="${id}"] .jmark`)).toHaveText("Your mark: Applied");
  await expect.poll(() => levelOf(mark(page, keys[id]))).toBe(3);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("jobs.marks.pending"))).toBeNull();
});

// ---------- Applied is never lost: sign-out and Forget follow the dirty list's rule (accounts for everyone) ----------
const pending = page => page.evaluate(() => JSON.parse(localStorage.getItem("jobs.marks.pending") || "null"));
// a card visited and applied to while the marks cannot be written; the key of that card
async function appliedOffline(page) {
  const keys = await keysOf(page), c = page.locator("#jlist .jcard").first(), id = await c.getAttribute("data-id");
  await page.route(/\.supabase\.co\/rest\/v1\/job_marks/, r => r.request().method() === "POST" ? r.abort("internetdisconnected") : r.fallback());
  const tab = page.context().waitForEvent("page");
  await c.locator("[data-visit]").click(); await (await tab).close();
  await c.locator("[data-apply]").click();
  await expect.poll(() => pending(page)).toEqual({ uid: UID, ops: { [keys[id]]: { v: 1, a: true } } });
  return { key: keys[id], id };
}
const signOut = async page => {
  await page.locator("[data-signout]").click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("maps.session"))).toBeNull();
};
// a session kept on this browser again (the code sign-in itself is tests/ui/accounts.spec.mjs), then a load of home
const signInAgain = async (page, session) => {
  await page.evaluate(s => localStorage.setItem("maps.session", s), session);
  await page.goto("/#/home"); await page.reload();
  await page.locator(HOME).waitFor({ timeout: 60_000 });
};

test("sign-out with an Applied unsent keeps it, with its uid, and the same person's next sign-in sends it", async ({ visitor }) => {
  test.setTimeout(180_000);
  const db = {}, page = await open(await world(visitor, { worker: false, db }));
  const { key } = await appliedOffline(page);
  await signOut(page);
  expect(await pending(page)).toEqual({ uid: UID, ops: { [key]: { v: 1, a: true } } });
  expect(await page.evaluate(() => localStorage.getItem("account.uid")), "the uid mark stays with it").toBe(UID);
  expect(db.job_marks || []).toEqual([]);
  // back online, the same person: sent at the load, Find jobs not even opened
  await page.unroute(/\.supabase\.co\/rest\/v1\/job_marks/);
  await signInAgain(page, SESSION);
  await expect.poll(() => levelOf(mark(page, key))).toBe(3);
  await expect.poll(() => pending(page)).toBeNull();
});

test("an Applied left unsent at sign-out never reaches, nor shows to, the next person who signs in here", async ({ visitor }) => {
  test.setTimeout(180_000);
  const db = {}, page = await open(await world(visitor, { worker: false, db }));
  await appliedOffline(page);
  await signOut(page);
  await page.unroute(/\.supabase\.co\/rest\/v1\/job_marks/);
  await signInAgain(page, SESSION2);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("account.uid"))).toBe(UID2);
  expect(await pending(page)).toBeNull();
  await page.evaluate(() => { location.hash = "#/jobs"; }); await page.locator("#jlist .jcard").first().waitFor({ timeout: 60_000 });
  await expect(page.locator("#jlist .jmark")).toHaveCount(0);
  expect((page.db2 || {}).job_marks || []).toEqual([]); expect(db.job_marks || []).toEqual([]);
});

test("Forget whose delete fails puts the unsent marks back; one that goes through drops them", async ({ visitor }) => {
  test.setTimeout(180_000);
  const db = { profiles: [{ you: { where: "business", stage: "looking", fields: ["marketing"] }, campus: null, resume_hash: null }] };
  const page = await open(await world(visitor, { worker: false, db }));
  const { key } = await appliedOffline(page);
  await page.route(/\.supabase\.co\/rest\/v1\/job_marks/, r => r.request().method() === "DELETE" ? r.fulfill({ status: 500, body: "" }) : r.fallback());
  await page.goto("/#/you");
  if (FRONT_ON) await page.locator("#fd-you-forget").click();   // the front door's Forget asks once first (2026-12-04)
  await page.locator("#you-forget").click();
  await expect(page.locator("#you-forget-out")).toHaveText(Copy.you.forgetFailed, { timeout: 30_000 });
  expect(await pending(page)).toEqual({ uid: UID, ops: { [key]: { v: 1, a: true } } });
  await page.unroute(/\.supabase\.co\/rest\/v1\/job_marks/);
  await page.locator("#you-forget").click();
  await expect(page.locator("#you-forget-out")).toHaveText(Copy.you.forgotten, { timeout: 30_000 });
  expect(await pending(page)).toBeNull();
  expect(db.job_marks || []).toEqual([]);
});

for (const [what, opts] of [["the flag off", { track: false }], ["accounts off", { accounts: false, session: false }]]) {
  test(`${what}: Find jobs is as before, with no mark, no filter, no line and no request for the marks`, async ({ visitor }) => {
    test.setTimeout(120_000);
    const page = await open(await world(visitor, { worker: false, ...opts }));
    await expect(page.locator("#jlist .jcard")).toHaveCount(50);
    for (const sel of [".jtrack", "#jview", ".jupdated", ".jmark", ".jnew", "[data-visit]", "[data-apply]"]) await expect(page.locator(sel), sel).toHaveCount(0);
    await expect(page.locator("#jcount")).not.toContainText("applied");
    await page.locator("#jlist .jcard").first().locator("[data-open]").click();
    await expect(page.locator("dialog.jdlg .jacts a.btn")).toHaveText(/^Open the posting at /);
    await expect(page.locator("dialog.jdlg .jacts [data-apply], dialog.jdlg .jacts .jmark")).toHaveCount(0);
    await page.goto("/#/jobs?view=applied"); await reopen(page);
    await expect(page.locator("#jlist .jcard")).toHaveCount(50);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/jobs");
    await page.waitForTimeout(500);
    expect(page.calls.filter(c => /job_marks|job_visits/.test(c))).toEqual([]);
  });
}
