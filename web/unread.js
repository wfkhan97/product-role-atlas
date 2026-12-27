/* The employers we cannot read now (2026-12-27, CONFIG.UNREAD_EMPLOYERS_ENABLED): Find jobs links to their own boards.
   An employer whose board we did not read for 14 days and that has no open posting here is in a role set's file,
   data/unread_employers{,_mba,_tech}.json (pipeline.unread_employers: { reference, days, employers: [{ company, url,
   last_read }] }). Pure logic and HTML strings, no DOM: window.Unread in the browser, require("web/unread.js") in node
   (tests/web/unread.test.mjs).

   on(config)                       the flag. Off: load asks for nothing and the screen draws as before.
   load({ config, tech, getJson })  -> a promise of the merged list: the product and MBA files, and the tech file when
                                    tech is on (CONFIG.TECH_ENABLED); one { company, url, last_read } per employer
                                    (the name and board of the first file that names it, by Companies.norm and bare;
                                    the newest last_read of them all), sorted by name. A file
                                    that fails to load gives nothing; off, [] and getJson is never called.
   matches(list, { q, company }, o) -> the employers the Company filter or the search words name, at most o.max (3):
                                    the filter by the whole name (any case, legal words off); the search when its words
                                    hold the name's words in a run, or start the name at a word's end, or (four letters
                                    or more) start its first word. Postings of the employer from another role set may
                                    show beside the note: the file says this set's postings are not here.
   noteHtml(e, o)                   one sentence and the link to the board (a new tab, rel="noopener").
   listHtml(list, o)                the closed line under the results, "N employers we cannot read now", that opens
                                    the whole list (the existing details.disc component); "" for an empty list.
   o.day(iso) formats a day (the screen passes Jobs.dayLabel). The words are Copy.jobs.unread. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./copy.js"), require("./ui.js"), require("./companies.js"));
  else root.Unread = factory(root.Copy, root.UI, root.Companies);
})(typeof self !== "undefined" ? self : this, function (Copy, UI, Companies) {
  "use strict";
  const W = Copy.jobs.unread, fill = Copy.fill, esc = UI.esc;
  const FILES = { product: "data/unread_employers.json", mba: "data/unread_employers_mba.json", tech: "data/unread_employers_tech.json" };
  const MAX = 3, PREFIX_MIN = 4;
  const on = config => !!(config && config.UNREAD_EMPLOYERS_ENABLED);
  const key = name => Companies.bare(Companies.norm(name));
  const sets = tech => tech ? ["product", "mba", "tech"] : ["product", "mba"];

  function merge(files) {
    const by = new Map();
    for (const f of files) for (const e of (f && f.employers) || []) {
      const k = key(e && e.company);
      if (!k || !e.url) continue;
      const had = by.get(k);
      if (had) { if (e.last_read && (!had.last_read || e.last_read > had.last_read)) had.last_read = e.last_read; continue; }
      by.set(k, { company: e.company, url: e.url, last_read: e.last_read || null });
    }
    return [...by.values()].sort((a, b) => a.company.localeCompare(b.company, "en", { sensitivity: "base" }) || (a.company < b.company ? -1 : a.company > b.company ? 1 : 0));
  }

  function load(o) {
    if (!on(o && o.config)) return Promise.resolve([]);
    return Promise.all(sets(o.tech).map(s => Promise.resolve().then(() => o.getJson(FILES[s])).catch(() => null))).then(merge);
  }

  // the search's words name the employer: its name's words in a run inside them, the words start its name and end at
  // a word's end ("ge" for "GE Vernova", never "General Mills"), or four letters or more start its first word
  function named(q, e) {
    const qn = Companies.norm(q); if (!qn) return false;
    const n = key(e.company), qb = Companies.bare(qn);
    if (!n) return false;
    if (qn === n || qb === n || (" " + qn + " ").includes(" " + n + " ")) return true;
    if (n.startsWith(qb) && (n.length === qb.length || n[qb.length] === " ")) return true;
    return qb.length >= PREFIX_MIN && !qb.includes(" ") && n.split(" ")[0].startsWith(qb);
  }

  function matches(list, s, o) {
    const max = (o && o.max) || MAX, out = [];
    const c = s && s.company ? key(s.company) : "", q = s && s.q ? String(s.q).trim() : "";
    if (!c && !q) return out;
    for (const e of list || []) {
      if (out.length >= max) break;
      if (c ? key(e.company) === c : named(q, e)) out.push(e);
    }
    return out;
  }

  const link = (e, text, cls) => `<a${cls ? ` class="${cls}"` : ""} href="${esc(e.url)}" target="_blank" rel="noopener" data-unread="${esc(e.company)}">${esc(text)}</a>`;
  const noteHtml = e => `<p class="small junread-note">${esc(fill(W.note, { employer: e.company }))} ${link(e, fill(W.link, { employer: e.company }), "link")}</p>`;

  function listHtml(list, o) {
    if (!list || !list.length) return "";
    const day = (o && o.day) || (d => d);
    const rows = list.map(e => `<li>${link(e, e.company, "link")}${e.last_read ? ` <span class="small muted">${esc(fill(W.lastRead, { date: day(e.last_read) }))}</span>` : ""}</li>`).join("");
    return `<details class="disc junread" id="junread"><summary>${esc(list.length === 1 ? W.listOne : fill(W.list, { n: list.length }))}</summary><p class="small muted">${esc(W.listLead)}</p><ul class="junread-list">${rows}</ul></details>`;
  }

  return { FILES, MAX, on, key, load, merge, matches, named, noteHtml, listHtml };
});
