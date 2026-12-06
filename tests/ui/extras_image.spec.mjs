// Screenshots under More about you (2026-12-05, CONFIG.EXTRAS_IMAGE_ENABLED with OPEN_EXTRAS_ENABLED): both flags set
// in the page with setFlags. /api/shot and /api/open are stubbed by route interception, so no model is called; the
// stub records what the page posted, and the posted JPEG is decoded in the page to check its size. With the image flag
// off the button, its types and the words are as before, an image picked gets the cannot-read line and nothing goes to
// /api/shot; the real function (the local server, the file's flag off) answers 404.
import fs from "fs";
import path from "path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test, expect, unexpected, setFlags } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const SHOT_API = require("../../web/api/shot.js");
const Copy = require("../../web/copy.js"), FD = Copy.map.front, X = FD.extras, AB = Copy.about;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEXT = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "apprentice", "pmm-nyc", "profile.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const RESUME = JSON.stringify({ name: "resume.pdf", text: TEXT, words: TEXT.split(/\s+/).length, inferred: [], aiRead: false });
const EMAIL = "ui-harness@gmail.com";
const BASE = { OPEN_TREE_ENABLED: true, OPEN_QUESTS_ENABLED: true, SKILL_TREE_ENABLED: false, PROJECT_PARTS_ENABLED: false, PROJECT_CARD_LIGHT_ENABLED: false, PROJECT_ASKS_ENABLED: false, PROJECT_CHECKS_ENABLED: false, PROJECT_EXAMPLES_ENABLED: true, SESSION_URL: null, BOOKING_TALLY: null, SIDE_MENU_ENABLED: false, ASK_ENABLED: false, FRONT_DOOR_ENABLED: true, OPEN_EXTRAS_ENABLED: true };
const ON = { ...BASE, EXTRAS_IMAGE_ENABLED: true }, OFF = { ...BASE, EXTRAS_IMAGE_ENABLED: false };
// a tall phone screenshot (1170 x 1800), larger than the reader takes, so the scaling has work to do
const SHOT = fs.readFileSync(path.join(ROOT, "evals", "shots", "linkedin.png"));
const png = name => ({ name, mimeType: "image/png", buffer: SHOT });
const txt = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text, "utf8") });
// words found nowhere else on the path, so a leak into an event, a console line or storage is plain
const READ = "Vesperine budgeting app for international students, tested with 12 classmates in Figma.";
const TYPED = "Zorblat tutoring marketplace I built in Airtable.";
const NOTES = "Plimsoll notes on a campus repair cafe.";
const project = (i, title) => ({
  id: `p${i}`, level: "beginner", title, ship: "A public page that compares how three apps pitch their product.",
  atlas_skills: ["positioning_messaging"], steps: ["Pick three apps.", "Copy each headline.", "Compare them.", "Publish the page."],
  prompt: "Help me write a positioning teardown.", build_with: { kind: "research", examples: [], tools: [] }, live_on: { place: "linkedin" },
  share: { place: "linkedin", how: "Post the page.", post: "I compared three apps." },
  why_role: { text: "The role owns positioning.", posting_quote: null }, why_person: { text: "You sold software.", resume_quote: null },
});
const SET = [project(1, "A positioning teardown"), project(2, "A launch brief"), project(3, "A pricing test plan")];

// page.shots: what /api/shot received (the parsed bodies); page.asked: /api/open's bodies; page.events: the events
// POSTs; page.lines: every console line. `shot(n)` answers the n-th read: { status, body }.
async function open(visitor, hash, { storage = {}, flags = ON, shot = () => ({ status: 200, body: { text: READ } }) } = {}) {
  const page = await visitor.open({ storage: { "door.email": EMAIL, "door.where": "", "door.seen": "1", ...storage }, intake: false });
  page.shots = []; page.asked = []; page.events = []; page.lines = [];
  page.on("console", m => page.lines.push(m.text()));
  const ctx = page.context();
  await setFlags(ctx, flags);
  await ctx.route("**/api/**", async r => {
    const p = new URL(r.request().url()).pathname;
    if (p === "/api/shot") {
      page.shots.push(r.request().postDataJSON());
      const a = shot(page.shots.length);
      if (a.hold) await a.hold;
      return r.fulfill({ status: a.status, contentType: "application/json", body: JSON.stringify(a.body) });
    }
    if (p === "/api/open") { page.asked.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, projects: SET, model: "claude-opus-5-5", dropped: [] }) }); }
    return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  });
  await ctx.route(/\.supabase\.co\//, r => {
    const post = r.request().method() === "POST";
    if (post) page.events.push(r.request().postData() || "");
    return r.fulfill({ status: post ? 201 : 200, contentType: "application/json", body: post ? "" : "[]" });
  });
  await page.goto("/" + hash);
  await page.locator("#main h1").first().waitFor({ state: "visible" });
  return page;
}
const hashOf = page => page.evaluate(() => location.hash);
const step = page => hashOf(page).then(h => (/^#\/map\/find\/(\w+)/.exec(h) || [])[1] || null);
const at = async (page, name) => { await expect.poll(() => step(page)).toBe(name); await page.locator(".sp-ask").first().waitFor(); };
const ctas = page => page.events.map(e => { try { return JSON.parse(e); } catch { return null; } }).flat().filter(e => e && /^cta_/.test(e.name)).map(e => `${e.cta}:${e.name.slice(4)}`);
const itemsHeld = page => page.evaluate(() => JSON.parse(localStorage.getItem("open.extras.items") || "null"));
const allStorage = page => page.evaluate(() => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n") + Object.keys(sessionStorage).map(k => sessionStorage.getItem(k)).join("\n"));
async function toResume(page) {
  await at(page, "roles");
  await page.click(`[data-fdrole="pmm"]`);
  await page.click("#sp-go"); await at(page, "resume");
}
// the posted image, decoded in the page: its first bytes and its size
const decode = (page, b64) => page.evaluate(async b64 => {
  const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
  return { head: [...bytes.slice(0, 3)].map(b => b.toString(16)).join(" "), w: bmp.width, h: bmp.height };
}, b64);

test("screenshots on: a PNG is scaled to a JPEG no larger than 1,568 px and read; its row is the name and the count; the write sends the text after the typed text; nothing of the image or the text leaks", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  const pick = page.locator("#fd-xpick");
  await expect(pick).toHaveText(X.addFilesShots);
  await expect(page.locator("#fd-extras-lead")).toHaveText(X.leadShots);
  const accept = await page.locator("#fd-xfile").getAttribute("accept");
  for (const t of [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp", "image/png", "image/jpeg", "image/webp"]) expect(accept.split(",")).toContain(t);
  await page.fill("#fd-extras", TYPED);
  await page.setInputFiles("#fd-xfile", [png("Screenshot 2026-12-05.png")]);
  await expect(page.locator("#fd-xlist li")).toHaveCount(1);
  await expect(page.locator("#fd-xlist li").first()).toContainText(Copy.fill(X.added, { name: "Screenshot 2026-12-05.png", chars: READ.length.toLocaleString("en-US") }));
  // the request: the image alone, a JPEG, scaled down with its shape kept (1170 x 1800 is 1019 x 1568)
  expect(page.shots).toHaveLength(1);
  expect(Object.keys(page.shots[0])).toEqual(["image"]);
  const img = await decode(page, page.shots[0].image);
  expect(img.head).toBe("ff d8 ff");
  expect(Math.max(img.w, img.h)).toBeLessThanOrEqual(1568);
  expect([img.w, img.h]).toEqual([1019, 1568]);
  expect(await itemsHeld(page)).toEqual([{ name: "Screenshot 2026-12-05.png", text: READ }]);
  // nothing of the image is kept in the browser
  const kept = await allStorage(page);
  expect(kept).not.toContain(page.shots[0].image.slice(0, 200));
  expect(kept).not.toMatch(/data:image|base64/);
  await expect.poll(() => ctas(page).filter(c => c === "extras_shot:done").length).toBe(1);
  // the write: the typed text first, then the screenshot's text, one string
  await page.click("#sp-go"); await at(page, "tech");
  await page.click(`[data-tech="no_code"]`); await page.click("#sp-go");
  await expect.poll(() => page.asked.length).toBe(1);
  expect(page.asked[0].extras).toBe([TYPED, READ].join("\n\n---\n\n"));
  for (const e of page.events) { expect(e).not.toMatch(/Vesperine|Zorblat|Screenshot 2026/); expect(e).not.toContain(page.shots[0].image.slice(0, 100)); }
  for (const l of page.lines) { expect(l).not.toMatch(/Vesperine|Zorblat|Screenshot 2026/); expect(l).not.toContain(page.shots[0].image.slice(0, 100)); }
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("screenshots on: a failed read (500), the daily limit (429) and no text (none) are one line each; a file after them still adds", async ({ visitor }) => {
  const answers = [{ status: 500, body: { error: "upstream" } }, { status: 429, body: { error: "rate_limited", scope: "ip" } }, { status: 200, body: { none: true } }];
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, shot: n => answers[n - 1] });
  await toResume(page);
  const st = page.locator("#fd-xstatus");
  await page.setInputFiles("#fd-xfile", [png("a.png")]);
  await expect(st).toHaveText(Copy.fill(X.cantRead, { name: "a.png" }));
  await page.setInputFiles("#fd-xfile", [png("b.png")]);
  await expect(st).toHaveText(X.shotLimit);
  // none, then a text file in the same pick: the line stays, the file adds
  await page.setInputFiles("#fd-xfile", [png("c.png"), txt("notes.txt", NOTES)]);
  await expect(page.locator("#fd-xlist li")).toHaveCount(1);
  await expect(st).toHaveText(`${Copy.fill(X.addedOne, { name: "notes.txt" })} ${Copy.fill(X.empty, { name: "c.png" })}`);
  expect((await itemsHeld(page)).map(x => x.name)).toEqual(["notes.txt"]);
  expect(page.shots).toHaveLength(3);
  await expect.poll(() => ctas(page).filter(c => c === "extras_fail:shown").length).toBe(3);
  expect(ctas(page).filter(c => c === "extras_shot:done")).toHaveLength(0);
  // never an alert; the step still goes on
  await page.click("#sp-go"); await at(page, "tech");
  expect(unexpected(page.consoleErrors).filter(e => !/status of (500|429)/.test(e.text))).toEqual([]);
});

test("screenshots on: they count toward the five; past five nothing more is read", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  await page.setInputFiles("#fd-xfile", [1, 2, 3, 4].map(i => txt(`n${i}.txt`, `Note ${i}.`)));
  await expect(page.locator("#fd-xlist li")).toHaveCount(4);
  await page.setInputFiles("#fd-xfile", [png("s1.png"), png("s2.png")]);
  await expect(page.locator("#fd-xlist li")).toHaveCount(5);
  await expect(page.locator("#fd-xpick")).toBeDisabled();
  await expect(page.locator("#fd-xfull")).toHaveText(Copy.fill(X.full, { max: "5" }));
  await expect(page.locator("#fd-xstatus")).toHaveText(`${Copy.fill(X.addedOne, { name: "s1.png" })} ${Copy.fill(X.full, { max: "5" })}`);
  expect(page.shots).toHaveLength(1);
  // with the list full a screenshot picked anyway (the button is disabled) is never posted
  await page.setInputFiles("#fd-xfile", [png("s3.png")]);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.full, { max: "5" }));
  expect(page.shots).toHaveLength(1);
  expect((await itemsHeld(page)).map(x => x.name)).toEqual(["n1.txt", "n2.txt", "n3.txt", "n4.txt", "s1.png"]);
});

// a read /api/shot holds until the test lets it go: { hold, release }
const held = () => { let release; const hold = new Promise(r => { release = r; }); return { hold, release }; };

test("review A: Forget on About you while a screenshot is read: the answer comes back to nothing kept, counted or drawn", async ({ visitor }) => {
  const h = held();
  const page = await open(visitor, "#/map", { storage: { resume: RESUME }, shot: () => ({ status: 200, body: { text: READ }, hold: h.hold }) });
  await toResume(page);
  await page.setInputFiles("#fd-xfile", [png("late.png")]);
  await expect.poll(() => page.shots.length).toBe(1);
  await page.evaluate(() => { location.hash = "#/you"; });
  await page.click("#fd-you-forget"); await page.click("#fd-forget-yes");
  await expect(page.locator("#fd-you-out")).toHaveText(FD.you.forgotten);
  h.release();
  await page.waitForTimeout(500);
  expect(await itemsHeld(page)).toBeNull();
  expect(ctas(page).filter(c => c === "extras_shot:done")).toEqual([]);
  expect(await allStorage(page)).not.toContain("Vesperine");
  await page.evaluate(() => { location.hash = "#/map"; }); await toResume(page);
  await expect(page.locator("#fd-xlist")).toHaveCount(0);
  await expect(page.locator("#fd-xpick")).toBeEnabled();
  expect(unexpected(page.consoleErrors)).toEqual([]);
});

test("review B: while a screenshot is read the button is disabled and the block busy; a second pick posts nothing; the fifth place taken meanwhile leaves the read out and the next screenshot unposted", async ({ visitor }) => {
  const h = held(), four = [1, 2, 3, 4].map(i => ({ name: `n${i}.txt`, text: `Note ${i}.` }));
  const page = await open(visitor, "#/map", { storage: { resume: RESUME, "open.extras.items": JSON.stringify(four) }, shot: n => ({ status: 200, body: { text: READ }, hold: n === 1 ? h.hold : null }) });
  await toResume(page);
  await page.locator("#fd-xpick").focus();
  await page.setInputFiles("#fd-xfile", [png("s1.png"), png("s2.png")]);
  await expect.poll(() => page.shots.length).toBe(1);
  await expect(page.locator("#fd-xpick")).toBeDisabled();
  await expect(page.locator(".fd-xfiles")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.reading, { name: "s1.png" }));
  // a second pick while the first is read is not taken
  await page.setInputFiles("#fd-xfile", [png("other.png")]);
  // the fifth place goes elsewhere (another tab) while s1 is read
  await page.evaluate(xs => localStorage.setItem("open.extras.items", JSON.stringify(xs)), [...four, { name: "tab.txt", text: "Other tab." }]);
  h.release();
  await expect(page.locator(".fd-xfiles")).not.toHaveAttribute("aria-busy", "true");
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.full, { max: "5" }));
  expect(page.shots, "s2 and the second pick never posted").toHaveLength(1);
  expect((await itemsHeld(page)).map(x => x.name)).toEqual(["n1.txt", "n2.txt", "n3.txt", "n4.txt", "tab.txt"]);
  expect(ctas(page).filter(c => c === "extras_shot:done")).toEqual([]);
  await expect(page.locator("#fd-xrows [data-xremove]").last()).toBeFocused();
});

test("review C: the status line after a screenshot added, two added, and a Remove", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(page);
  const st = page.locator("#fd-xstatus");
  await page.locator("#fd-xpick").focus();
  await page.setInputFiles("#fd-xfile", [png("one.png")]);
  await expect(st).toHaveText(Copy.fill(X.addedOne, { name: "one.png" }));
  await expect(page.locator("#fd-xpick")).toBeFocused();
  await page.setInputFiles("#fd-xfile", [png("two.png"), txt("notes.txt", NOTES)]);
  await expect(st).toHaveText(Copy.fill(X.addedMany, { n: "2" }));
  await page.locator('[data-xremove="0"]').click();
  await expect(st).toHaveText(Copy.fill(X.removed, { name: "one.png" }));
  await expect(page.locator("#fd-xpick")).toBeFocused();
});

test("review D: a GIF, a HEIC and a BMP get the cannot-read line, flag on and off; none is read, posted or kept", async ({ visitor }) => {
  const pic = (name, mimeType) => ({ name, mimeType, buffer: Buffer.from("GIF89a\u0000\u0001binary junk", "binary") });
  for (const flags of [ON, OFF]) {
    const page = await open(visitor, "#/map", { flags, storage: { resume: RESUME } });
    await toResume(page);
    for (const [name, type] of [["a.gif", "image/gif"], ["b.heic", "image/heic"], ["c.bmp", "image/bmp"]]) {
      await page.setInputFiles("#fd-xfile", [pic(name, type)]);
      await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.cantRead, { name }));
    }
    expect(await itemsHeld(page)).toBeNull();
    await expect(page.locator("#fd-xlist")).toHaveCount(0);
    expect(page.shots).toHaveLength(0);
    await expect.poll(() => ctas(page).filter(c => c === "extras_fail:shown").length).toBe(3);
  }
});

test("screenshots off: the button and its types as before, an image gets the cannot-read line, nothing goes to /api/shot, and the function answers 404", async ({ visitor }) => {
  const page = await open(visitor, "#/map", { flags: OFF, storage: { resume: RESUME } });
  await toResume(page);
  await expect(page.locator("#fd-xpick")).toHaveText(X.addFiles);
  await expect(page.locator("#fd-xfile")).toHaveAttribute("accept", ".pdf,.docx,.txt,.md");
  await expect(page.locator("#fd-extras-lead")).toHaveText(X.lead);
  await page.setInputFiles("#fd-xfile", [png("shot.png"), { name: "photo.jpg", mimeType: "image/jpeg", buffer: SHOT }]);
  await expect(page.locator("#fd-xstatus")).toHaveText(Copy.fill(X.cantRead, { name: "photo.jpg" }));
  await expect(page.locator("#fd-xlist")).toHaveCount(0);
  expect(await itemsHeld(page)).toBeNull();
  expect(page.shots).toHaveLength(0);
  for (const line of await page.locator(".fd-extras label, .fd-extras p, .fd-extras button").allTextContents()) expect(line).not.toMatch(/screenshot/i);
  // the real function, on the local server: off (404) while web/config.js's own line is off; with the file's line on
  // it is not off, whatever this page's flags say (the page's override never reaches the function)
  const r = await page.request.post("/api/shot", { data: { image: "/9j/4AAQ" } });
  if (!SHOT_API.enabled()) { expect(r.status()).toBe(404); expect(await r.json()).toEqual({ error: "off" }); }
  else expect((await r.json()).error).not.toBe("off");
});

test("the copy button's line: with screenshots on, the owner's line that names a screenshot; off, as before", async ({ visitor }) => {
  for (const [flags, want] of [[ON, X.copiedShots], [OFF, X.copied]]) {
    const page = await open(visitor, "#/map", { flags, storage: { resume: RESUME } });
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await toResume(page);
    await page.click("#fd-extras-copy");
    await expect(page.locator("#fd-extras-out")).toHaveText(want);
  }
});

test("About: with screenshots on, the owner's three sentences; off, the paragraph as before; the rest of Privacy the same", async ({ visitor }) => {
  const privacy = async flags => {
    const page = await open(visitor, "#/about", { flags });
    await page.locator("#about-privacy").waitFor();
    return { page, html: await page.locator("#about-privacy").evaluate(e => e.outerHTML) };
  };
  const on = await privacy(ON), off = await privacy(OFF);
  const para = p => p.page.locator('#about-privacy p[data-privacy="privacyExtras"]');
  await expect(para(on)).toHaveText("What you add under “Add more about you” goes to our project writer too. A screenshot goes to our AI reader first, to read its text. We do not store either.");
  await expect(para(off)).toHaveText("What you add under “Add more about you” goes to our project writer too. We do not store it.");
  const drop = h => h.replace(/<p class="small" data-privacy="privacyExtras">[^<]*<\/p>/, "");
  expect(drop(on.html)).toBe(drop(off.html));
  // the box itself says nothing about what is kept
  const box = await open(visitor, "#/map", { storage: { resume: RESUME } });
  await toResume(box);
  for (const line of await box.locator(".fd-extras label, .fd-extras p").allTextContents()) expect(line).not.toMatch(/private|keep|kept|browser|store/i);
});
