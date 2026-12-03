// The job in hand (2026-12-02): a job carried from Browse jobs into the fit screen and the project flow (by its id and
// key in the link, never its text), and home's block of what the person has in hand. The Supabase REST calls are
// stubbed (fixtures.mjs; here also an in-memory job_marks for the marks-on case), /api/* answers without a model call,
// and no project is asked for: the flow's first step is only read.
//   - a posting's "Your fit" link (the panel's, and the job page's) opens the fit screen for that job: its title, employer, the way back to it in Browse
//     jobs, its own skills marked first, and a project link that carries it on
//   - a link to a posting today's file does not hold says so in one line and the screen is the role's
//   - the project flow's first step names the job, picks its role, keeps the job out of the answers, and forgets it
//     on "Not for this job"
//   - home: nothing kept, no block; a résumé or a saved role draws it; the marks' line only with the marks on
import { createRequire } from "node:module";
import { test, expect as baseExpect, gotoHash, waitForScreen, GENERAL_EMAIL } from "./fixtures.mjs";

// the 14 MB file loads cold in these tests
const expect = baseExpect.configure({ timeout: 30_000 });
const Copy = createRequire(import.meta.url)("../../web/copy.js"), JB = Copy.jobs, FT = Copy.fit, OJ = Copy.map.open.job, H = Copy.home.hand;
const TEXT = "Product Manager, Acme, 2021 – 2024. Led the roadmap for a payments product; ran A/B tests, wrote SQL for product analytics, interviewed customers and wrote requirements.";
const RESUME = JSON.stringify({ text: TEXT, name: "my_resume.txt", words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const SEEN = JSON.stringify(Object.fromEntries(["home", "you", "jobs", "skills", "role", "fit", "network", "explore", "field", "classes", "map"].map(k => [k, 99])));

async function visit(visitor, { resume = false, extra = {}, hash = "#/home" } = {}) {
  const page = await visitor.open({ storage: { "door.email": GENERAL_EMAIL, "door.where": "", "door.seen": "1", "guide.seen": SEEN, ...(resume ? { resume: RESUME } : {}), ...extra } });
  await page.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"stub"}' }));
  await page.goto("/#/home");
  await waitForScreen(page, "home");
  if (hash !== "#/home") await gotoHash(page, hash);
  return page;
}
// the first posting of Browse jobs on a role, and its row as the file has it
async function firstJob(page, role = "product.pm") {
  await gotoHash(page, `#/jobs?role=${role}`);
  const card = page.locator("#jlist .jcard").first();
  await card.waitFor({ timeout: 60_000 });
  const id = await card.getAttribute("data-id");
  const row = await page.evaluate(async id => { const st = window.Jobs.openStore(await (await fetch("data/jobs_open.json")).json(), !!(window.CONFIG || {}).TECH_ENABLED); const r = st.byId.get(id); return { id: r.id, role: r.role, title: r.title, company: r.company, key: window.Jobs.jobKey(r.url), skills: r.skills.length }; }, id);
  return { card, row };
}

test("a posting's fit link carries the job: the fit screen names it, marks its skills first and links back to it", async ({ visitor }) => {
  const page = await visit(visitor, { resume: true });
  const { card, row } = await firstJob(page);
  const fitHref = `#/role/${row.role}/fit?job=${row.id}&key=${row.key}`;
  // Jobs first (on since 2026-12-03): the card links to the job's own page; the panel and the job page carry the job
  // to the fit screen (the card's own fit link with the flag off: tests/ui/jobs_first.spec.mjs)
  await expect(card.locator("a.jpage-link")).toHaveAttribute("href", `#/job/${row.id}?key=${row.key}`);
  await gotoHash(page, `#/job/${row.id}?key=${row.key}`);
  await expect(page.locator("#main [data-next-fit]")).toHaveAttribute("href", fitHref, { timeout: 60_000 });
  await gotoHash(page, `#/jobs?role=${row.role}`);
  await card.locator("[data-open]").click();
  const fit = page.locator("#jdetail .jnext a[data-onward='job_fit']");
  await expect(fit).toHaveText(JB.onward.fit);
  await expect(fit).toHaveAttribute("href", fitHref);
  await expect(page.locator("#jdetail .jnext a[data-onward='job_project']")).toHaveAttribute("href", `#/map?role=${row.role}&job=${row.id}&key=${row.key}`);
  await fit.click();
  const box = page.locator(`#main [data-fit-job="${row.id}"]`);
  await expect(box).toBeVisible();
  await expect(box.locator("h2")).toHaveText(row.title);
  await expect(box).toContainText(row.company);
  await expect(box.locator("[data-fit-job-back]")).toHaveAttribute("href", `#/jobs?role=${row.role}&open=${row.id}`);
  await expect(box.locator("[data-fit-job-role]")).toHaveAttribute("href", `#/role/${row.role}/fit`);
  await page.locator("#main .fitcols").waitFor();
  // the job's own skills come first, marked; no paste box while a job is carried
  if (await box.getByText(/This job asks for \d+ skill/).count()) await expect(page.locator("#main .fitcols .ptag").first()).toHaveText(FT.job.tag);
  await expect(page.locator("#main #posting-disc")).toHaveCount(0);
  // the project link carries the job on
  await expect(page.locator("#main #fit-project")).toHaveAttribute("href", `#/map?role=${row.role}&job=${row.id}&key=${row.key}`);
  // the way back opens the posting's panel in Browse jobs
  await box.locator("[data-fit-job-back]").click();
  await expect(page.locator("#jdetail h2")).toHaveText(row.title);
});

test("a link to a posting today's file does not hold says so, and the fit is the role's; a bare fit link draws no job", async ({ visitor }) => {
  const page = await visit(visitor, { resume: true, hash: "#/role/product.pm/fit?job=p9999999&key=ffffffffffffffff" });
  await expect(page.locator('#main [data-fit-job="gone"]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#main .fit-job")).toHaveCount(0);
  await expect(page.locator("#main #posting-disc")).toHaveCount(1);
  await gotoHash(page, "#/role/product.pm/fit");
  await page.locator("#main .fitcols").waitFor();
  await expect(page.locator("#main [data-fit-job]")).toHaveCount(0);
  await expect(page.locator("#main #fit-project")).toHaveAttribute("href", "#/map?role=product.pm");
});

test("the project flow's first step names the carried job and picks its role; the job stays out of the answers; Not for this job forgets it", async ({ visitor }) => {
  const page = await visit(visitor, { resume: true });
  const { row } = await firstJob(page);
  await gotoHash(page, `#/map?role=${row.role}&job=${row.id}&key=${row.key}`);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/map/find/roles");
  const line = page.locator(`#main #sp-job[data-job="${row.id}"]`);
  await expect(line).toContainText(row.title, { timeout: 60_000 });
  await expect(line).toContainText(row.company);
  await expect(line.locator("a")).toHaveAttribute("href", `#/jobs?role=${row.role}&open=${row.id}`);
  const stored = await page.evaluate(() => ({ flow: localStorage.getItem("open.flow"), job: JSON.parse(localStorage.getItem("open.job")) }));
  expect(JSON.parse(stored.flow).roles[0]).toBe(row.role);
  expect(stored.flow).not.toContain(row.id);
  expect(stored.flow).not.toContain(row.title);
  expect(stored.job).toEqual({ job: row.id, key: row.key, role: row.role });
  // a reload keeps it; the next step does not repeat it
  await page.reload(); await expect(page.locator("#main #sp-job")).toContainText(row.title, { timeout: 60_000 });
  await page.locator("#main #sp-job-drop").click();
  await expect(page.locator("#main #sp-job")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("open.job"))).toBeNull();
  // a link that names a role and no job forgets a job kept before
  await page.evaluate(([r]) => localStorage.setItem("open.job", JSON.stringify(r)), [{ job: row.id, key: row.key, role: row.role }]);
  await gotoHash(page, `#/map?role=${row.role}`);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/map/find/roles");
  await expect(page.locator("#main #sp-job")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("open.job"))).toBeNull();
  expect(OJ.drop).toBe("Not for this job");
});

test("home: nothing kept draws no block; a résumé and a saved role draw it, each line a link; with the marks off no jobs line", async ({ visitor }) => {
  const bare = await visit(visitor);
  await expect(bare.locator("#main .verbs")).toBeVisible();
  await expect(bare.locator("#home-hand")).toHaveCount(0);
  await bare.close();
  const page = await visit(visitor, { resume: true, extra: { hearts: JSON.stringify(["fpa", "treasury"]) } });
  const hand = page.locator("#home-hand");
  await expect(hand.locator("h2")).toHaveText(H.heading);
  await expect(hand.locator('[data-hand="resume"]')).toContainText("my_resume.txt is on file");
  await expect(hand.locator('[data-hand="roles"]')).toHaveAttribute("href", "#/you");
  await expect(hand.locator('[data-hand="roles"]')).toContainText(H.roles);
  await expect(hand.locator('[data-hand="jobs"]')).toHaveCount(0);
  // the block sits over the cards
  expect(await page.evaluate(() => { const h = document.querySelector("#home-hand"), v = document.querySelector("#main .verbs"); return !!(h.compareDocumentPosition(v) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
  const one = await visit(visitor, { extra: { hearts: JSON.stringify(["fpa"]) } });
  await expect(one.locator('#home-hand [data-hand="roles"]')).toHaveAttribute("href", "#/role/fpa");
  await expect(one.locator('#home-hand [data-hand="resume"]')).toContainText(H.resumeOff);
});

// ---------- with the marks on (CONFIG.ACCOUNTS_ENABLED and JOBS_TRACK_ENABLED forced on, a session kept) ----------
const UID = "11111111-aaaa-4aaa-8aaa-111111111111";
const SESSION = JSON.stringify({ access_token: "tok-one", refresh_token: "r-one", expires_at: Math.floor(Date.now() / 1000) + 86400, uid: UID, email: "one@cornell.edu" });
const flags = () => { let v; Object.defineProperty(window, "CONFIG", { configurable: true, get: () => v, set: c => { v = c; if (c) { c.ACCOUNTS_ENABLED = true; c.JOBS_TRACK_ENABLED = true; c.GUIDE_ENABLED = false; c.FEEDBACK_ENABLED = false; } } }); };
test("home with the marks on: the jobs line counts applied and opened and links to the Applied view; the visit is not written", async ({ visitor }) => {
  const at = new Date().toISOString();
  const db = {
    user_state: [{ guide_seen: JSON.parse(SEEN), project_steps: {}, prefs: {}, open_flow: null, open_tree: null }],
    job_marks: [{ job_key: "0123456789abcdef", seen_at: at, visited_at: at, applied_at: at }, { job_key: "00000000000000aa", seen_at: at, visited_at: at, applied_at: null }, { job_key: "00000000000000bb", seen_at: at, visited_at: null, applied_at: null }],
  };
  const page = await visitor.open({ storage: { "guide.seen": SEEN, "door.email": "one@cornell.edu", "door.where": "", "door.seen": "1", "maps.session": SESSION, "account.uid": UID } });
  const calls = [];
  const ctx = page.context();
  await ctx.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/\.supabase\.co$/.test(u.hostname), r => r.abort());
  await ctx.addInitScript(flags);
  await page.route("**/api/**", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ inferred: [] }) }));
  await page.route(/\.supabase\.co\/auth\/v1\//, r => r.fulfill({ status: 204, body: "" }));
  await page.route(/\.supabase\.co\/rest\/v1\//, r => {
    const req = r.request(), table = new URL(req.url()).pathname.split("/").pop(), m = req.method();
    if (["events", "waitlist", "feedback"].includes(table)) return r.fulfill({ status: 201, body: "" });
    calls.push(`${m} ${table}`);
    if (m === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(db[table] || []) });
    return r.fulfill({ status: 201, body: "" });
  });
  await page.goto("/#/home");
  const jobs = page.locator('#home-hand [data-hand="jobs"]');
  await expect(jobs).toContainText(`${H.appliedOne} · ${H.openedOne}`);
  await expect(jobs).toHaveAttribute("href", "#/jobs?view=applied");
  expect(calls.filter(c => /job_visits/.test(c))).toEqual([]);
});
