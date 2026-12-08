/* Ask GradBuddy, the browser's half (2026-12-03, behind CONFIG.ASK_ENABLED): what /api/ask answered ({ screen, slots },
   words only) turned into ids and an address. Pure, no DOM, no fetch: a classic script (window.Ask) loaded after
   rolesearch.js and jobs.js, and in node (require("web/ask.js")) for tests/web/ask.test.mjs and evals/ask.mjs.

     Ask.resolve(answer, { roles, companies, goal, directory })
         roles: the role list the screen's role search takes ([{ id, label, alias?, field, fieldLabel }]);
         companies: the jobs file's company names, as an array or as { name: open postings };
         goal: the id of the goal's role, or nothing;
         directory: the company directory's index (web/companies.js; CONFIG.COMPANY_DIRECTORY_ENABLED), or nothing.
         The role words go through RoleSearch.hits (its first hit; when the words match more than one role and the
         goal's role is one of them, the goal's role); the company words through companyOf below, then, when the jobs
         file names no such company, directoryOf (a whole match in the directory only). A word that
         matches nothing moves into q, so nothing the person said is lost and no id is made up.
         -> { screen, role: { id, label } | null, company: name | null, place, remote, sponsor, new_grad, level, who, q }
     Ask.href(resolved)   the address of the screen with the query parameters that screen reads (null for none)
     Ask.slotNames(resolved)   the names of the filled slots, for the funnel events (never a value)

   The addresses, and the parameters each screen reads:
     jobs      #/jobs?<Jobs.stateQuery>: role, company, loc (the place's words), remote=1, sponsor=yes, entry=grads
               (new_grad), level (entry -> associate, manager and senior -> mid, director -> director: the jobs file
               folds a senior title into its Manager level, web/jobs.js FOUR), q
     projects  #/home
     people    #/network?role=<id>&type=<who>&target=<company>   (target only for the employer types, not faculty)
     classes   #/classes?role=<id>   (the screen has no search words: q is not carried)
     roles     #/role/<id> when a role resolved, else #/explore
     about     #/you */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(() => require("./rolesearch.js"), () => require("./jobs.js"), () => require("./companies.js"));
  else root.Ask = factory(() => root.RoleSearch, () => root.Jobs, () => root.Companies);
})(typeof self !== "undefined" ? self : this, function (RS, J, Dir) {
  "use strict";
  const SCREENS = ["jobs", "projects", "people", "classes", "roles", "about", "none"];
  const LEVELS = ["entry", "manager", "senior", "director"];
  const WHO = ["hm", "inrole", "recruiter", "alum", "faculty"];
  // the four level words of Browse jobs (web/jobs.js LEVEL_WORDS) for the four levels a sentence names
  const JOBS_LEVEL = { entry: "associate", manager: "mid", senior: "mid", director: "director" };
  const str = v => typeof v === "string" ? v.trim() : "";

  // ---------- the company: the jobs file's own name for the words ----------
  // The words as Browse jobs cuts them (Jobs.words: "AT&T" is "att", every other mark splits). A name the words are
  // whole comes first, then a name that starts with them ("capital one" is Capital One Financial), then a name that
  // holds them as whole words in a row ("disney" is Walt Disney); among names that tie, the one with more postings.
  // A few short forms people type are read as the name they stand for.
  const SHORT = { amex: "american express", jpm: "jpmorgan chase", "jp morgan": "jpmorgan", chase: "jpmorgan chase", facebook: "meta", gs: "goldman sachs", "goldman": "goldman sachs", "bofa": "bank of america", "mckinsey and company": "mckinsey" };
  const toks = s => J().words(s).filter(w => !["inc", "corp", "corporation", "llc", "ltd", "plc", "the"].includes(w));
  function companyOf(word, companies) {
    const typed = toks(word); if (!typed.join("").length || typed.join("").length < 2) return null;
    const counts = Array.isArray(companies) ? Object.fromEntries(companies.map(n => [n, 0])) : companies || {};
    const names = Object.keys(counts);
    const look = t => {
      const run = t.join(" "), best = test => names.filter(n => test(toks(n))).sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || a.localeCompare(b))[0] || null;
      return best(ws => ws.join(" ") === run)
        || best(ws => ws.join(" ").startsWith(run + " "))
        || best(ws => ws.join("").startsWith(t.join("")) && t.join("").length >= 4)
        || best(ws => ` ${ws.join(" ")} `.includes(` ${run} `));
    };
    const short = SHORT[typed.join(" ")];
    return (short && look(toks(short))) || look(typed);
  }

  // ---------- the company the jobs file does not name: the company directory (COMPANY_DIRECTORY_ENABLED) ----------
  // Only a whole match (web/companies.js order (a): the words are a name, an other name or a ticker, "&" as "and", a
  // leading "the" and trailing legal words aside), never a word's start, so a stray word is never made a company. The
  // jobs file's own spelling when the file names the row's company (an other name: "Facebook" is Meta), else the row's
  // name: Find jobs then shows its empty state and Who to meet keeps the company. Without the directory: null.
  function directoryOf(word, ix, companies) {
    const D = Dir(); if (!ix || !D) return null;
    const forms = s => { const n = D.norm(s); return n ? [n, D.bare(n)] : []; };
    const typed = forms(word); if (!typed.length || typed[0].replace(/ /g, "").length < 2) return null;
    const whole = r => [r.name, ...r.others].some(n => forms(n).some(f => typed.includes(f))) || r.tickers.some(t => typed.includes(D.norm(t)));
    const r = D.search(ix, word, { limit: D.MAX }).find(whole); if (!r) return null;
    const names = Array.isArray(companies) ? companies : Object.keys(companies || {});
    return names.find(n => D.norm(n) === D.norm(r.jobsName) || D.norm(n) === D.norm(r.name)) || r.name;
  }

  // ---------- the role: the site's role search, its first hit ----------
  // With a goal (2026-12-05): a word that matches more than one role ("analyst", "analytics") is the goal's role when
  // the goal's role is among them, unless the word is another role's whole name; a word that does not match the goal's
  // role reads as before.
  function roleOf(word, roles, goal) {
    if (!str(word)) return null;
    const all = roles || [];
    if (goal) {
      // a role's name typed in full is that role, whatever the goal ("product manager" under a Product Marketing
      // Manager goal)
      const nm = x => String(x || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim(), typed = nm(word);
      const h = RS().hits(all, word, { max: all.length || 1 }), full = h.length && (nm(h[0].label) === typed || nm(h[0].alias) === typed);
      const mine = h.length > 1 && !full ? h.find(r => r.id === goal) : null;
      if (mine) return { id: mine.id, label: mine.label };
    }
    const h = RS().hits(all, word, { max: 1 });
    return h.length ? { id: h[0].id, label: h[0].label } : null;
  }

  function resolve(answer, ctx) {
    const a = answer && typeof answer === "object" ? answer : {}, c = ctx || {};
    const screen = SCREENS.includes(a.screen) ? a.screen : "none";
    const s = screen === "none" || !a.slots || typeof a.slots !== "object" ? {} : a.slots;
    const left = [];
    const roleWord = str(s.role), coWord = str(s.company);
    const role = roleWord ? roleOf(roleWord, c.roles, str(c.goal)) : null;
    if (roleWord && !role) left.push(roleWord);
    const company = coWord ? companyOf(coWord, c.companies) || directoryOf(coWord, c.directory, c.companies) : null;
    if (coWord && !company) left.push(coWord);
    if (str(s.q)) left.push(str(s.q));
    return {
      screen, role, company, place: str(s.place),
      remote: s.remote === true, sponsor: s.sponsor === true, new_grad: s.new_grad === true,
      level: LEVELS.includes(s.level) ? s.level : null, who: WHO.includes(s.who) ? s.who : null,
      q: left.join(" ").replace(/\s+/g, " ").trim(),
    };
  }

  function href(r) {
    if (!r || !SCREENS.includes(r.screen) || r.screen === "none") return null;
    const roleId = r.role && r.role.id;
    if (r.screen === "jobs") {
      const qs = J().stateQuery({ role: roleId || "", company: r.company || "", loc: r.place || "", remote: !!r.remote, sponsor: r.sponsor ? "yes" : "", entry: r.new_grad ? "grads" : "", level: r.level ? JOBS_LEVEL[r.level] : "", q: r.q || "" });
      return "#/jobs" + (qs ? "?" + qs : "");
    }
    if (r.screen === "projects") return "#/home";
    if (r.screen === "people") {
      const p = new URLSearchParams();
      if (roleId) p.set("role", roleId);
      if (r.who) p.set("type", r.who);
      if (r.company && r.who !== "faculty") p.set("target", r.company);
      const qs = p.toString();
      return "#/network" + (qs ? "?" + qs : "");
    }
    if (r.screen === "classes") return "#/classes" + (roleId ? "?" + new URLSearchParams({ role: roleId }) : "");
    if (r.screen === "roles") return roleId ? "#/role/" + encodeURIComponent(roleId) : "#/explore";
    if (r.screen === "about") return "#/you";
    return null;
  }

  // the filled slots by name, in a fixed order
  function slotNames(r) {
    if (!r) return [];
    const has = { role: !!r.role, company: !!r.company, place: !!r.place, remote: !!r.remote, sponsor: !!r.sponsor, new_grad: !!r.new_grad, level: !!r.level, who: !!r.who, q: !!r.q };
    return Object.keys(has).filter(k => has[k]);
  }

  return { SCREENS, LEVELS, WHO, JOBS_LEVEL, companyOf, directoryOf, roleOf, resolve, href, slotNames };
});
