/* Role atlas — the screens. Routes (hash): #/ the door (welcome, an email, what you study; everyone can skip) · #/home (the four verbs) ·
   #/jobs (Find jobs: one search over every open posting, v19 B4) · #/skills (the launcher: every role by field with the résumé beside it, v19 B5) ·
   #/network (Who to meet: the people types for one role and a prep card, v19 B5) · #/play/<game> ·
   #/you · #/explore · #/field/<group> · #/role/<role> · #/about · #/classes, #/professor/<slug> (classes.js) ·
   #/signin (the magic link for an invited address when CONFIG.MAPS_ENABLED, else classes.js's one line) · #/map (the
   apprentice map, read from the private bucket with the person's session; web/auth.js).
   Data comes from atlas.js; the side panel (owner's choice 8B) shows a skill or a posting. */
// The route: the hash read into the screen to show, its path parts and its query. Pure, no DOM; UMD like atlas.js,
// so node loads it alone (tests/web/routes.test.mjs): require("web/app.js").parseRoute.
// Every string a screen owns is web/copy.js (Copy, loaded first; required here in node): the pure tables Intake and
// Door.COPY below are views over it.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root.Copy || require("./copy.js"), root.RoleSearch || require("./rolesearch.js"));
  else { root.Routes = factory(root.Copy, root.RoleSearch); root.Stage = root.Routes.Stage; root.Intake = root.Routes.Intake; root.Door = root.Routes.Door; root.You = root.Routes.You; }
})(typeof self !== "undefined" ? self : this, function (Copy, RoleSearch) {
  "use strict";
  const SCREENS = { "": "door", home: "home", jobs: "jobs", skills: "skills", network: "network", you: "you", explore: "explore", field: "field", role: "role", play: "play", about: "about", classes: "classes", professor: "professor", signin: "signin", map: "map", job: "job" };
  // #/job/<id> is a screen only while CONFIG.JOBS_FIRST_ENABLED is on (read from the page's CONFIG, none in node unless
  // a test sets self.CONFIG); off, it is an unknown first part and shows home
  const jobsFirst = () => !!(typeof self !== "undefined" && self.CONFIG && self.CONFIG.JOBS_FIRST_ENABLED);
  // "#/role/pm/fit?x=1" -> { name: "fit", params: { id: "pm" }, query: { x: "1" }, parts: ["role", "pm", "fit"], search: "x=1" }.
  // An empty hash is the door. An unknown first part, or a part that cannot be decoded ("%E0"), shows home. `search`
  // is the text between the first and a second "?", as the screens read it.
  function parseRoute(hash) {
    const h = String(hash || "");
    let parts;
    try { parts = h.split("?")[0].replace(/^#\/?/, "").split("/").map(decodeURIComponent); }
    catch { return { name: "home", params: {}, query: {}, parts: [], search: "" }; }
    const [a, b, c] = parts;
    const search = h.split("?")[1] || "";
    const query = Object.fromEntries(new URLSearchParams(search));
    let name = Object.hasOwn(SCREENS, a || "") ? SCREENS[a || ""] : "home";
    if (name === "job" && !jobsFirst()) name = "home";   // the job page is Jobs first's: off, #/job/… is home as before
    if (name === "field" && c === "event") name = "event";
    if (name === "role" && (c === "fit" || c === "course")) name = c;
    const params = name === "play" || name === "professor" ? { slug: b } : ["field", "event", "role", "fit", "course", "job"].includes(name) ? { id: b } : {};
    return { name, params, query, parts, search };
  }
  // The stage answer (v15: you.stage) decided what About you and the role rail lead with (v16 step 2). Since 2026-12-02
  // (owner: "Where are you in your search?" is dropped) no screen asks it and no screen reads it: an old profile's
  // value is ignored. The table stays, pure, for evals/stage.mjs (which checks that nothing asks the stage any more)
  // and for the rail's block order, the same for everyone (owner, 2026-11-01): the drop, then the one link to the
  // class picker; with a résumé, the band, the gaps and the fit link first.
  const STAGES = ["looking", "targeting", "curious"];
  const Stage = {
    STAGES,
    // what the About you summary leads with
    youLead: stage => stage === "targeting" ? "role-search" : "answers",
    // the rail's blocks in order, for a person with answers (and, when `resume`, a resume read): sentences and actions;
    // ACTIONS says which keys are something to do. "drop" is the resume drop zone; "gaps" the gap rows; "classes" the
    // rail's one closing link, "Find classes relevant for this role"
    railBlocks: (stage, resume) => resume ? ["band", "line", "gaps", "fit-link", "classes"] : ["drop", "classes"],
    ACTIONS: new Set(["drop", "gaps", "fit-link", "classes", "role-search", "explore", "fields"]),
    // the first action a screen offers for a stage: "you" is About you, anything else the rail
    firstAction(stage, screen, resume) {
      if (screen === "you") return this.youLead(stage) === "role-search" ? "role-search" : resume || stage === "curious" ? "fields" : "drop";   // curious: the fields and Explore, no resume asked
      return this.railBlocks(stage, resume).find(k => this.ACTIONS.has(k)) || null;
    },
    // the first call to action a screen ends in, for a stage: the intake box, the same for every stage and every
    // screen (v18 step 1 put one box everywhere; v19 B5 made it the intake); its heading, so the eval can read it
    cta: (stage, screen) => Intake.heading,
  };
  // The intake box (v19 B5, 2026-10-31): the one call to action the rail, the fit screen, the launcher's foot, the
  // networking screen and the class picker end in. It replaced the cohort application box of v18 step 1 (that program
  // and its dates are gone from every screen). One heading, one line per surface (what GradBuddy will do for that
  // verb), an email, Notify me. No free-text field. Pure, so evals/stage.mjs and tests/web/intake.test.mjs can read
  // every string: none says a cohort, a price, a date or "apply", and no sentence runs over 20 words.
  const Intake = {
    heading: Copy.intake.heading,
    headings: Copy.intake.headings,
    line: Copy.intake.line,
    email: Copy.intake.email,
    button: Copy.intake.button,
    done: Copy.intake.done,
    // the one data-built line over the picker's box, when a role is chosen and the person's fit leaves gaps
    gapsLine: label => Copy.fill(Copy.intake.gapsLine, { label }),
    // the surface a click comes from, for the line: the gap rows' "Help me build this skill" and the fit screen's foot
    // are the skills verb; the gap rows' "Help me improve my positioning" its own (2026-11-01); the picker's foot the
    // classes verb; the networking screen its own
    surfaceOf: what => what === "classes" || what === "network" || what === "positioning" ? what : "skills",
    // the form a box is (v19 B7): `intake_<surface>`, the kind web/doors.js mounts and the source its row carries
    kindOf: what => "intake_" + Intake.surfaceOf(what),
    // the box's heading: what comes next for its surface (2026-11-06), never "GradBuddy is coming soon" on GradBuddy
    headingOf: what => Copy.intake.headings[Intake.surfaceOf(what)] || Copy.intake.heading,
    // the sources the database accepts (the same list as web/capture.js SOURCES): the six of v18 (the rail's three
    // placeholders, the fit screen's foot, the start screen's box, gone with v19 B2, the class picker's foot) and the
    // four of v19 B7, which every box sends from now: `door` and `intake_<surface>`; `intake_positioning` since
    // 2026-11-01 (pipeline/sql/2026-11-01_positioning.sql)
    SOURCES: ["show", "build", "ways", "fit", "start", "classes", "door", "intake_skills", "intake_classes", "intake_network", "intake_positioning"],
  };
  // The door (#/) and home (#/home), v19 B2. The door is a welcome screen, not a gate: everyone can skip it, and the
  // email is capture and routing, never a credential (nothing behind it is private, no screen says "sign in"). Pure:
  // every string on the two screens is in web/copy.js (Copy.door, Copy.home, the bar Copy.common.bar) and COPY is a
  // view over them with the shape tests/web/door.test.mjs reads; the four functions touch no DOM and no storage. The screens store the answers (door.email, door.where,
  // door.seen) in localStorage. The form is Tally's when CONFIG.TALLY.door is set (web/doors.js, B7), else the native
  // one; the native Continue sends the email with the source `door`. Tally's return is the one time the email rides in
  // the URL (#/home?email=…&where=…): home reads it once and cleans the hash.
  // The campus flags (2026-11-04): the door's email read by its domain against web/config.js CAMPUS_DOMAINS
  // ({ flag: [domains] }), and the flag linked to a roster by the `flag` of a campus entry (data/sp27_campus.json).
  // `domains` defaults to the config's table in the browser and to none in node; `campuses` is Catalog.campuses()'s
  // list, which honors `enabled_by`, so a switched-off campus opens nothing.
  const domainTable = domains => domains || (typeof self !== "undefined" && self.CONFIG && self.CONFIG.CAMPUS_DOMAINS) || {};
  // the screens a flag with no roster does not reach: they go home (not grayed, not shown)
  const ROSTER_SCREENS = new Set(["classes", "professor"]);
  const Door = {
    COPY: { ...Copy.door, home: Copy.home.heading, bar: Copy.common.bar },
    // the flag whose domain list holds the address's domain, else null: the whole domain after the last "@", any case,
    // spaces around the address ignored (wk332@cornell.edu and john.smith@cornell.edu are cornell;
    // wk332@alumni.cornell.edu, a gmail address and anything without an "@" are no campus)
    campus(email, domains) {
      const e = String(email || "").trim().toLowerCase(), at = e.lastIndexOf("@");
      if (at < 1 || at === e.length - 1 || e.indexOf("@") !== at || /\s/.test(e)) return null;
      const d = e.slice(at + 1);
      for (const [flag, list] of Object.entries(domainTable(domains))) if ((list || []).some(x => String(x || "").trim().toLowerCase() === d)) return flag;
      return null;
    },
    // the listed campus with a loaded roster (catalog: true) for a flag, else null
    rosterOf: (flag, campuses) => (flag && (campuses || []).find(c => c.flag === flag && c.catalog)) || null,
    // the address belongs to a campus with a loaded roster: Find classes, its routes and the Faculty tab open
    // (owner, 2026-11-04: any @cornell.edu address, no longer a NetID alone)
    opens: (email, domains, campuses) => !!Door.rosterOf(Door.campus(email, domains), campuses),
    // the screen a route draws for a visitor: #/classes and #/professor/<slug> go home when the address opens no roster
    reach: (name, open) => ROSTER_SCREENS.has(name) && !open ? "home" : name,
    // the route after the door: the deep link the person arrived on, unless that is the door itself
    next: target => { const t = String(target || ""); return t && parseRoute(t).name !== "door" ? t : "#/home"; },
    // a deep link goes to the door first, once: any route but the door while door.seen is not set
    bounce: (hash, seen) => !seen && parseRoute(hash).name !== "door",
    // a link of the door's own chrome (the top bar's verbs, the brand, the footer's About) passes the door as "Skip for
    // now" does (owner, 2026-11-06): the hash it lands on, the door itself read as home; null for a link off the site's
    // hashes, which the browser follows as it is
    pass: href => { const h = String(href || ""); return /^#\//.test(h) ? Door.next(h) : null; },
    // the door's line under the email (2026-11-06: only a campus with a loaded roster opens anything, so the line names
    // those campuses, from the same list Door.opens reads); "" when none has a roster, and the line is not drawn
    schoolLine: campuses => {
      const names = [...new Set((campuses || []).filter(c => c && c.catalog && c.flag).map(c => Copy.network.schools[c.flag]).filter(Boolean))];
      return names.length ? Copy.fill(Copy.door.school, { schools: names.join(" or ") }) : "";
    },
    // the line home shows after a roster screen sent the visitor there: the campuses whose address opens Find classes,
    // from the same list as schoolLine; with none, that Find classes is not open
    bounceLine: campuses => {
      const names = [...new Set((campuses || []).filter(c => c && c.catalog && c.flag).map(c => Copy.network.schools[c.flag]).filter(Boolean))];
      return names.length ? Copy.fill(Copy.home.classesOnly, { schools: names.join(" or ") }) : Copy.home.classesClosed;
    },
    // a count in words, rounded down so the sentence stays true until the next refresh: 25,950 -> "25 thousand",
    // 1,502 -> "1,500"
    thousands: n => n >= 1000 ? `${Math.floor(n / 1000)} thousand` : Door.hundreds(n),
    hundreds: n => (Math.floor(n / 100) * 100).toLocaleString("en-US"),
    // the four home cards in order, with the line each one builds from the counts ({ nOpen, nCompanies, nRoles }: open
    // US postings of every role set the site shows, the employers behind them, the roles in the index, exact, or 0 while
    // the product set's are not counted yet, when the line names no number); Find classes is open only when
    // the email opens a roster (Door.opens), and the screens draw the open cards alone (2026-11-04: no grayed card)
    verbs(email, counts, domains, campuses) {
      const c = counts || {}, V = Copy.home.verbs, fill = Copy.fill;
      return [
        { key: "jobs", href: "#/jobs", title: V.jobs.title, line: fill(V.jobs.line, { jobs: Door.thousands(c.nOpen || 0), companies: Door.hundreds(c.nCompanies || 0) }), open: true },
        { key: "skills", href: "#/skills", title: V.skills.title, line: c.nRoles ? fill(V.skills.line, { roles: c.nRoles }) : V.skills.lineAll, open: true },
        { key: "classes", href: "#/classes", title: V.classes.title, line: V.classes.line, open: Door.opens(email, domains, campuses) },
        { key: "network", href: "#/network", title: V.network.title, line: V.network.line, open: true },
      ];
    },
    // Build skills (#/map) put after Explore careers, in the top bar and on home (owner, 2026-11-11), when `on`; with
    // `invite` the card's line ends by saying the section opens by invite. The list itself is not changed.
    withBuild(verbs, on, invite) {
      const out = [...(verbs || [])]; if (!on) return out;
      const B = Copy.home.verbs.build;
      out.splice(out.findIndex(v => v.key === "skills") + 1, 0, { key: "build", href: "#/map", title: B.title, line: invite ? `${B.line} ${B.invite}` : B.line, open: true });
      return out;
    },
  };
  // The role page's filters (the level control, the Says-it-sponsors chip and the drawer: employer type, graduates and
  // interns, industry, employer, location, remote): their defaults in one place, so a new role and "Reset filters" set
  // the same values. Before 2026-11-01 the drawer's "Clear all" cleared the industry, employer and location sets alone
  // while it showed for any filter on, so with only an employer type, graduates or sponsors on it did nothing. reset()
  // writes fresh values (new Sets) onto the state it is given; tests/web/role_filters.test.mjs checks every filter.
  const RoleFilters = {
    defaults: level => ({ level, employer: "all", grads: false, sponsor: false, sector: new Set(), company: new Set(), country: new Set(), remote: false, companyQuery: "" }),
    reset: (state, level) => Object.assign(state, RoleFilters.defaults(level)),
    // every filter but the level that is on: what the Filters button counts
    active: st => (st.employer === "all" ? 0 : 1) + (st.grads ? 1 : 0) + (st.sponsor ? 1 : 0) + st.sector.size + st.company.size + st.country.size + (st.remote ? 1 : 0),
    // the drawer offers the reset when anything is off its default, the level included
    changed: (st, level) => RoleFilters.active(st) > 0 || st.level !== level,
  };
  // About you's answers as home, Networking and the door read them (owner's feedback 2026-11-01): the pure rules behind
  // youAnswered, youInline and keepDoor below. `y` is state.you ({ where, fields, whereFrom }; a profile from before 2026-12-02 may carry an unread `stage`), `resume` the
  // résumé on file or null. A program the door filled in (whereFrom "door") pre-fills About you's first question, so
  // home's inline questions skip it, but it does not count as having answered About you: the screens still ask the rest.
  const You = {
    // a program answered in About you, a field or a résumé on file (an old profile's stage no longer counts: the
    // question went on 2026-12-02)
    answered: (y, resume) => { const v = y || {}; return !!((v.where && v.whereFrom !== "door") || (v.fields || []).length || resume); },
    // the step to open on: the first of the questions (their keys, in order) not answered yet, else the résumé step
    // (index = keys.length); a door-filled program counts as answered here, so the program question is skipped
    firstStep: (y, keys) => { const v = y || {}; const i = keys.findIndex(k => k === "fields" ? !(v.fields || []).length : !v[k]); return i < 0 ? keys.length : i; },
    // the door's program answer folded into About you: it lands only when About you has no program of its own (none,
    // or one the door filled earlier). The new answers object, or null when nothing changes.
    // the inline wizard's bar and its label (2026-11-06): one bar per question and one for the résumé, and the label
    // counts the same steps, so "Step 2 of 4" sits over four bars with two filled. `i` is the step (0-based), `n` the
    // number of questions; the résumé step is i === n.
    steps: (i, n) => { const total = n + 1, I = Copy.you.inline; return { bars: total, done: i + 1, label: Copy.fill(i < n ? I.step : I.lastStep, { i: i + 1, n: total }) }; },
    // where a link that carries `next` goes back to (the sign-in, and the résumé step since 2026-11-06): a hash of this
    // site, never the sign-in; null for anything else (another origin, a script, an empty value)
    back: q => { const n = String(q || ""); return /^#\/(?!signin)[a-z][a-z0-9_/?=&.%+-]*$/i.test(n) ? n : null; },
    // the "Add your résumé" link of a screen that should get its place back (Find jobs, Networking): the résumé step
    // alone (index n, after the n questions) with the screen's own hash as `next`; About you itself carries none
    resumeHref: (n, hash) => { const h = You.returnTo(hash); return `#/you?step=${n}` + (h ? `&next=${encodeURIComponent(h)}` : ""); },
    // the wizard's way out: the `next` it was opened with when it is a safe hash (and not About you again), else the
    // old ending (the summary after an edit, Explore after the whole wizard)
    returnTo: next => { const n = You.back(next); return n && !/^#\/you\b/.test(n) ? n : null; },
    after: (next, editing) => You.returnTo(next) || (editing ? "#/you" : "#/explore"),
    // the model read answered for this résumé (2026-11-06): only then does its line name the AI reader. `aiRead` is
    // set by inferResume; a résumé kept from before it counts as read when the read found something
    aiRead: r => !!r && (r.aiRead === true || (r.aiRead == null && Array.isArray(r.inferred) && r.inferred.length > 0)),
    fromDoor: (y, where) => { const v = y || {}; if (!where || (v.where && v.whereFrom !== "door") || v.where === where) return null; const { stage, ...rest } = v; return { fields: [], ...rest, where, whereFrom: "door" }; },
  };
  // The fit's counts as the rail and the fit screen say them (2026-11-06): the rail's "N of M" counts the skills most
  // postings ask for (tier core) alone, the fit screen's two lists count every skill. `f` is computeFit's result.
  // core: M; coreHave: N; have: the "Already on your résumé" list; still: the "Needs more evidence" list (gaps of every
  // tier but the differentiators, and the skills named without the work that shows them).
  const FitCounts = {
    of: f => ({ core: f.core.length, coreHave: f.coreHave.length, have: f.evid.length + f.trans.length + (f.through || []).length + (f.inferred || []).length + f.presumed.length, still: f.gaps.length + f.thin.length }),
    // the rail's two sentences under "N of M": what the count takes (`level` the step label, or null at all levels) and
    // how many skills in all still need evidence
    railLines: (c, level) => {
      const RR = Copy.role.rail, fill = Copy.fill;
      return {
        what: fill(RR.whatCounts, { m: c.core, where: level ? fill(RR.atLevel, { level }) : RR.atAll }),
        still: c.still === 0 ? RR.stillNone : c.still === 1 ? RR.stillOne : fill(RR.stillMany, { n: c.still }),
      };
    },
  };
  // The course screen's count (2026-11-06): the skills most postings ask for at the level on screen that a course can
  // show; when no such skill leads at that level (Product Manager at Entry: every leading skill is a way of working),
  // the count takes all levels and says so. `atLevel` and `atAll` are the core rows ({ id }) of the two slices,
  // `showable(x)` says a course can show it. Returns { core, all: true when the count took all levels }.
  const CourseCore = {
    pick: (atLevel, atAll, showable, level) => {
      const here = atLevel.filter(showable);
      return here.length || level === "all" ? { core: here, all: level === "all" } : { core: atAll.filter(showable), all: true, fellBack: true };
    },
  };
  // The breadcrumbs (2026-11-06): one rule for every route, section then screen. The section is the top bar's verb the
  // screen sits under, named as the top bar names it; a section's own screen is the section alone; a screen under no
  // verb (About, About you, the sign-in) is the screen alone; the door and home have none (the brand is home). The
  // section is where the person came from when the screen's first crumb links to another section's screen (a professor
  // opened from Networking): that crumb keeps its own hash, so the tab and the role come back. The top bar's current
  // mark is the same section. `items` are the screen's own crumbs ([label, href or null]); a leading Home is dropped. A
  // screen with no crumbs of its own under a section shows the section alone. Build skills (2026-11-10, decision K) is
  // the map's own section: its key is `build`, its address #/map (SECTION_HREF).
  const SECTION_OF = { jobs: "jobs", skills: "skills", map: "build", explore: "skills", field: "skills", role: "skills", fit: "skills", course: "skills", play: "skills", network: "network", event: "network", classes: "classes", professor: "classes", job: "jobs" };
  const SECTIONS = new Set(["jobs", "skills", "build", "network", "classes"]);
  const SECTION_HREF = { build: "#/map" };
  const Crumbs = {
    SECTION_OF,
    SECTION_HREF,
    trail(name, items) {
      if (name === "door" || name === "home") return { section: null, items: [] };
      let rest = (items || []).filter(it => it && it[0] !== Copy.common.home);
      const from = rest[0] && rest[0][1] ? parseRoute(rest[0][1]).name : null;
      const section = SECTIONS.has(from) ? from : SECTION_OF[name] || null;
      if (!section) return { section: null, items: rest };
      const label = Copy.common.bar[section];
      if (name === section || !rest.length) return { section, items: [[label, null]] };
      let href = SECTION_HREF[section] || "#/" + section;
      if (SECTIONS.has(from)) { href = rest[0][1]; rest = rest.slice(1); }
      return { section, items: [[label, href], ...rest] };
    },
  };
  // The theme button: a press always changes what is on screen. From the device's theme it goes to the other one, and
  // the next press goes back to following the device (2026-11-08; before, light and dark took turns and the device's
  // theme never came back but by clearing the site's storage). Its name says what a press does. `dark`: the device is dark.
  const Theme = {
    STATES: ["system", "light", "dark"],
    next: (now, dark) => now === "system" ? (dark ? "light" : "dark") : "system",
    label: (now, dark) => { const to = Theme.next(now, dark), C = Copy.common; return to === "system" ? C.themeToDevice : Copy.fill(C.themeTo, { theme: C.themeNames[to] }); },
  };
  // The open form's steps (#/map/find/<step>, 2026-11-12; the portfolio flow, 2026-11-27): one question per screen for
  // a visitor with no session (and, with SKILL_TREE_ENABLED off, for everyone). The answers kept in this browser
  // (open.flow), what each step still lacks, the role the fit screen's link names, the roles' type-ahead, the places a
  // field shows work on and the answers as POST /api/open takes them (web/quests.js cleanAnswers).
  //   steps(quests, signedIn)  the steps in order; without the build quests, tech, tools and share are left out; signed
  //                            in (accounts on), no email step
  //   step(id)                 a step's id from an address: the old "accounts" is "share"
  //   clean(v)                 a stored value as the form reads it (anything else dropped)
  //   VERSION, migrate(raw)    the saved answers of any older shape: { flow (with v), reset: [names of what was reset] }
  //   migrateTree(raw)         the same for open.tree: { tree (null when no map is left), reset }
  //   missing(step, c)         what the step lacks for c = { roles, resume, tech, email }, or null; tools and share
  //                            can be skipped
  //   firstMissing(steps, c, before)  the first step that lacks something (only those before `before` when given)
  //   preselect(roles, id, fieldOf)   the roles with `id` first: kept beside roles of its field, else alone
  //   named(roles)             the roles with `name`: the label, and its field beside it when two roles share a label
  //   hits(roles, picked, q, field)   the type-ahead by name (web/rolesearch.js hits, without the posting titles): the
  //                            label typed in full first, then a label starting with what was typed, then one starting
  //                            with its first word, then the rest; roles of another field than `field` left out; six at most
  //   codeField(kit, field)    whether the field's work is code (a kit kind marked code serves it); true with no field
  //   fieldPlaces(kit, field)  the kit's places of type social or page for the field, in file order
  //   shownPlaces(flow, kit, field)  the places tapped, or the kit's default ones (LinkedIn) before any tap
  //   fieldKinds(kit, field, tech)   the kit's kinds for the field (web/quests.js fieldKinds)
  //   answers(flow, kit, field)      { tech, tools, own_tools, try_new, places, own_places, portfolio: { host, note } }
  const LIM = { ownTools: 300, ownPlaces: 200, note: 120, company: 120 };
  const JOB_RE = /^[pmt]\d{1,9}$/;
  const normWords = s => String(s || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim();
  const OpenFlow = {
    STEPS: ["roles", "resume", "tech", "tools", "share", "email"],
    LIM,
    // `signedIn` (accounts for everyone, 2026-12-02): the session's address stands in, so the email step goes and the
    // step before it ends the flow
    // `front` (the guided front door, 2026-12-04, CONFIG.FRONT_DOOR_ENABLED): three questions, the email on the third
    steps: (quests, signedIn, front) => front && quests ? [...OpenFlow.FRONT] : (quests ? [...OpenFlow.STEPS] : ["roles", "resume", "email"]).filter(s => !(signedIn && s === "email")),
    // The guided front door's intake (2026-12-04, spec 3.2): the goal, the resume and how technical, each "Question n
    // of 3"; tools and share are not asked (the flow's untouched values go), and "Tune these projects" opens them
    // (TUNE) after the first set. ROLE_CHIPS: the common roles under the role search, ids of the three role sets (a
    // chip whose role the index lacks, as the tech set with TECH_ENABLED off, is not drawn). MIN_TEXT: the writer's
    // floor on the resume text, in characters after trimming (web/api/tree.js LIMITS.minText, which /api/open applies
    // through Tree.checkInput; tests/web/front_door.test.mjs holds the two equal).
    FRONT: ["roles", "resume", "tech"],
    TUNE: ["tools", "share"],
    ROLE_CHIPS: ["product.pm", "tech.software_engineer", "data_scientist", "management_consultant", "pmm", "strategy_manager", "data_analyst"],
    MIN_TEXT: 80,
    // the characters typed lines still lack to reach MIN_TEXT (0 when they reach it)
    typedShort: text => Math.max(0, OpenFlow.MIN_TEXT - String(text == null ? "" : text).trim().length),
    // A long resume (2026-12-08, CONFIG.RESUME_CUT_ENABLED): MAX_TEXT is the functions' cap on the resume text, in
    // characters after the NULs go and the ends are trimmed (web/api/tree.js LIMITS.text, which /api/open applies
    // through Tree.checkInput; /api/quests and /api/infer hold the same number; tests/web/resume_cut.test.mjs holds them
    // equal). cutResume: the text a request sends ({ text }, the text as given when it is within the cap, so a request
    // under it is the same bytes as before) and what was read when it was cut ({ cut, words, totalWords, chars, total }:
    // the words and characters read and in all, for the one line the screens show)
    MAX_TEXT: 40000,
    // `o.word` (CONFIG.RESUME_CUT_WORD_ENABLED, 2026-12-08): the cut ends at a whole word (wordCut); off, at the cap
    cutResume(text, o) {
      const given = String(text == null ? "" : text), full = given.replace(/\u0000/g, "").trim();
      if (full.length <= OpenFlow.MAX_TEXT) return { text: given, cut: false };
      const kept = o && o.word ? OpenFlow.wordCut(full, OpenFlow.MAX_TEXT) : full.slice(0, OpenFlow.MAX_TEXT), words = t => { const x = t.trim(); return x ? x.split(/\s+/).length : 0; };
      return { text: kept, cut: true, chars: kept.trim().length, total: full.length, words: words(kept), totalWords: words(full) };
    },
    // the person's focus as its chip over the cards shows it (CONFIG.OPEN_FOCUS_ENABLED, 2026-12-08): spaces made one, and
    // a long one cut at a whole word with "…" (the answers' sidebar shows it whole)
    FOCUS_CHIP: 60,
    focusShort(text) {
      const t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
      return t.length <= OpenFlow.FOCUS_CHIP ? t : OpenFlow.wordCut(t, OpenFlow.FOCUS_CHIP - 1).replace(/[\s,.;:]+$/, "") + "…";
    },
    // The answers' sidebar (CONFIG.ANSWERS_SIDEBAR_ENABLED, 2026-12-08): which answers differ between two sets of the
    // thread's answers ({ role, companies, resume, extras, code, tools, share } and the tree's `focus`), read as a person
    // reads them: the same companies in another order or case, a role picked again, notes with other spaces are no
    // change. answersWrite: the ones that need a new set (all but where to show the work, which applies at once).
    ANSWER_KEYS: ["role", "companies", "resume", "extras", "code", "tools", "share", "focus"],
    answersDiff(a, b) {
      const A = a || {}, B = b || {};
      const w = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim(), n = s => normWords(s);
      const set = xs => (Array.isArray(xs) ? xs : []).map(n).filter(Boolean).sort().join("|");
      const key = {
        role: x => x ? `${x.id || ""}|${w(x.label)}` : "",
        companies: set,
        resume: x => x ? w(x.text) : "",
        extras: x => x ? `${w(x.notes)}|${(x.items || []).map(i => `${i.kind}:${w(i.name || i.url)}:${w(i.text).length}`).join(",")}` : "",
        code: x => x || "",
        tools: x => x ? `${set(x.picked)}|${set(x.own)}|${x.try_new === true ? "y" : x.try_new === false ? "n" : "-"}` : "",
        share: x => x || "",
        focus: w,
      };
      return OpenFlow.ANSWER_KEYS.filter(k => key[k](A[k]) !== key[k](B[k]));
    },
    answersWrite: keys => (keys || []).filter(k => k !== "share"),
    // the first `max` characters of a text, back to the end of the last whole word in them (a word cut in two is left out,
    // and the space before it); a text within `max`, or one with no space in its first `max`, is the plain cut
    wordCut(text, max) {
      const t = String(text == null ? "" : text);
      if (t.length <= max) return t;
      const k = t.slice(0, max);
      if (/\s/.test(t[max])) return k.trimEnd();
      const at = k.search(/\s\S*$/);
      return at > 0 ? k.slice(0, at).trimEnd() : /[\uD800-\uDBFF]$/.test(k) ? k.slice(0, -1) : k;   // never half a surrogate pair
    },
    // A write the function refuses (2026-12-08, CONFIG.RESUME_CUT_ENABLED): a 4xx that is not 401 (the sign-in), 422 (the
    // writer's checks: Try again can work) or 429 (a limit), or 503 not_configured. Its code (web/api/open.js) names one
    // of five lines (Copy.map.front.refused): short, long, email, role, other. A code the table lacks counts as "other"
    // (a 413 with none, the host's own, as body_too_large). refusal(status, error): null, or { code, kind }.
    REFUSED: { text_required: "short", text_too_short: "short", text_too_long: "long", body_too_large: "long", email_required: "email",
      roles_required: "role", unknown_role: "role", too_many_roles: "role", dup_role: "role", mixed_fields: "role",
      bad_jobs: "other", bad_adjust: "other", adjust_ask_required: "other", bad_json: "other", cross_origin: "other", off: "other",
      method_not_allowed: "other", not_configured: "other", other: "other" },
    refusal(status, error) {
      const st = +status, e = typeof error === "string" ? error : "";
      if (!((st >= 400 && st < 500 && ![401, 422, 429].includes(st)) || (st === 503 && e === "not_configured"))) return null;
      const code = Object.hasOwn(OpenFlow.REFUSED, e) ? e : st === 413 ? "body_too_large" : "other";
      return { code, kind: OpenFlow.REFUSED[code] };
    },
    refusedKind: code => Object.hasOwn(OpenFlow.REFUSED, code) ? OpenFlow.REFUSED[code] : "other",
    // the funnel's id of a refusal (Capture.cta, at most 32 characters: "open_refused_" and the longest code fit)
    refusedCta: code => "open_refused_" + (Object.hasOwn(OpenFlow.REFUSED, code) ? code : "other"),
    // "None of these" with the front door (2026-12-05, Harsh's session): a new set needs a reason of MIN_REASON
    // characters after trimming; reasonShort is what the box still lacks (0 when it is enough)
    MIN_REASON: 10,
    reasonShort: text => Math.max(0, OpenFlow.MIN_REASON - String(text == null ? "" : text).trim().length),
    // the one list of projects (2026-12-05): with the front door it is home (the goal chips and the ways onward over
    // and under the cards), so every way back to the list goes there; without it, the projects page as before
    listHref: front => front ? "#/home" : "#/map/projects",
    // The jobs a tree was built for are of two kinds (2026-12-05): the ones the person carried in or picked (`picked:
    // true`) and the postings the company target added by itself (`picked: false`). A tree built before that date has
    // no mark on any job. pickedJobs: the marked ones (none for an old tree, so it names no job). flowJobIds: the ids
    // question 1 gets back from a tree when no answers are kept (openForm): the marked ones, or every id for an old tree.
    marked: jobs => (Array.isArray(jobs) ? jobs : []).some(j => j && typeof j === "object" && typeof j.picked === "boolean"),
    pickedJobs: jobs => (Array.isArray(jobs) ? jobs : []).filter(j => j && typeof j === "object" && j.picked === true),
    flowJobIds: jobs => { const js = (Array.isArray(jobs) ? jobs : []).filter(j => j && typeof j === "object"); return (OpenFlow.marked(js) ? js.filter(j => j.picked === true) : js).map(j => j.id); },
    // the words that name the picked jobs (home's chip and the wait's line): "For: <title> at <company>" for one,
    // "For <n> jobs you picked" for more, "" for none; `jobs` is [{ title, company }]
    jobsLine(jobs) {
      const js = (Array.isArray(jobs) ? jobs : []).filter(j => j && typeof j.title === "string" && j.title.trim()), H = Copy.map.front.home;
      if (!js.length) return "";
      if (js.length > 1) return Copy.fill(H.forJobs, { n: js.length });
      const co = typeof js[0].company === "string" ? js[0].company.trim() : "";
      return co ? Copy.fill(H.forJob, { title: js[0].title.trim(), company: co }) : Copy.fill(H.forJobBare, { title: js[0].title.trim() });
    },
    // where a person lands in the intake: on the step the address names, unless an earlier one lacks an answer; with
    // no step named (#/map, #/map/find), on the first step that lacks one, else the last (its button writes)
    land(steps, c, at, front) {
      if (at) return OpenFlow.firstMissing(steps, c, at, front) || at;
      return OpenFlow.firstMissing(steps, c, undefined, front) || steps[steps.length - 1];
    },
    // the company box's hits: the companies with open postings in the picked roles ({ name: n }) whose words each
    // start with a typed word, the name that starts with what was typed first, then the most postings, then the name
    // "Who asks for this", the open postings, with the front door (owner 2026-12-04): of a role's open postings that
    // name a skill the project builds, the target company's own first (`max` at most), then the rest, one per employer
    // (`max` at most): the ones asking for more of the skills first, then the newest, then an order that follows no
    // name (a hash of the posting's address), so the list never reads as A to Z. The counts stay Quests.whoAsks's.
    // [{ company, title, url }]
    // `reach` (the target, 2026-12-05): when given, the company's own group takes only the postings it passes, and the
    // company's others are left out (never moved among the rest), so an out-of-reach posting is never listed first
    asksLive(jobs, skillIds, company, max = 3, reach = null) {
      const want = new Set((Array.isArray(skillIds) ? skillIds : []).flatMap(id => { const t = String(id || ""); return [t, t.replace(/^[a-z]+\./, "")]; }).filter(Boolean));
      const hits = j => (Array.isArray(j.skills) ? j.skills : []).filter(k => want.has(k) || want.has(String(k).replace(/^[a-z]+\./, ""))).length;
      const open = (Array.isArray(jobs) ? jobs : []).map(j => ({ j, k: hits(j) })).filter(x => x.k > 0 && x.j.open && /^https?:\/\/[^\s"'<>]+$/i.test(String(x.j.url || "")) && x.j.company && x.j.title);
      const day = j => String(j.first_seen || j.posted || ""), hash = j => { let h = 5381; for (const ch of String(j.url)) h = (h * 33 ^ ch.charCodeAt(0)) >>> 0; return h; };
      const order = (a, b) => b.k - a.k || day(b.j).localeCompare(day(a.j)) || hash(a.j) - hash(b.j);
      const co = String(company || "").trim().toLowerCase(), own = x => !!co && String(x.j.company).trim().toLowerCase() === co;
      const row = j => ({ company: String(j.company), title: String(j.title), url: String(j.url) });
      const seen = new Set(), rest = [];
      for (const { j } of open.filter(x => !own(x)).sort(order)) { if (seen.has(j.company)) continue; seen.add(j.company); rest.push(row(j)); if (rest.length >= max) break; }
      return [...open.filter(x => own(x) && (!reach || reach(x.j))).sort(order).slice(0, max).map(x => row(x.j)), ...rest];
    },
    companyHits(counts, q, max = 6) {
      const typed = normWords(q); if (!typed) return [];
      const ws = typed.split(" ");
      return Object.entries(counts || {}).filter(([name, n]) => n > 0 && ws.every(w => normWords(name).split(" ").some(x => x.startsWith(w))))
        .map(([name, n]) => ({ name, n, starts: normWords(name).startsWith(typed) }))
        .sort((a, b) => (b.starts ? 1 : 0) - (a.starts ? 1 : 0) || b.n - a.n || a.name.localeCompare(b.name)).slice(0, max).map(({ name, n }) => ({ name, n }));
    },
    // the wait's facts for the picked role, from its own file (Atlas.role): the open postings and the employers as the
    // role page counts them (nOpen, nCompanies), and the two skills its open postings ask for most (by the postings'
    // weight, as Atlas.shares counts; a credential such as a degree is not a skill). A number the file lacks is left
    // out; nothing at all is null.
    roleFacts(R) {
      if (!R || !R.role) return null;
      const num = x => Number.isFinite(x) && x > 0 ? x : null;
      const cnt = {};
      for (const j of (R.jobs || []).filter(j => j && j.open !== false)) for (const k of j.skills || []) cnt[k] = (cnt[k] || 0) + (Number.isFinite(j.w) ? j.w : 1);
      const byId = R.skillById || {};
      const top = Object.entries(cnt).filter(([id]) => byId[id] && byId[id].name && byId[id].cluster !== "credentials").sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map(([id]) => byId[id].name);
      const out = { open: num(R.role.nOpen), employers: num(R.role.nCompanies), top };
      return out.open || out.employers || top.length ? out : null;
    },
    // the resume on file is the typed lines of question 2 (takeTyped marks it; one kept before the mark has their name)
    typedResume: r => !!r && typeof r === "object" && (r.typed === true || r.name === Copy.map.front.resume.typedName),
    step: id => id === "accounts" ? "share" : id,
    emailOk: e => { const t = String(e == null ? "" : e).trim(); return t.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t); },
    clean(v) {
      const o = v && typeof v === "object" && !Array.isArray(v) ? v : {};
      const text = (x, n) => typeof x === "string" ? x.slice(0, n) : "";
      const roles = Array.isArray(o.roles) ? [...new Set(o.roles.filter(x => typeof x === "string" && x))].slice(0, 4) : [];
      const tech = Object.hasOwn(Copy.map.flow.tech.options, o.tech) ? o.tech : null;
      const tools = {};
      if (o.tools && typeof o.tools === "object" && !Array.isArray(o.tools)) for (const [k, x] of Object.entries(o.tools)) if (x === "use" && k) tools[k] = "use";
      const places = Array.isArray(o.places) ? [...new Set(o.places.filter(x => typeof x === "string" && x))].slice(0, 20) : null;
      const pf = o.portfolio && typeof o.portfolio === "object" && !Array.isArray(o.portfolio) ? o.portfolio : {};
      const portfolio = { has: pf.has === true || pf.has === false ? pf.has : null, host: typeof pf.host === "string" && pf.host ? pf.host : null, note: text(pf.note, LIM.note) };
      const try_new = o.try_new === true || o.try_new === false ? o.try_new : null;
      // jobs (2026-12-02): the sample jobs picked on the roles step, as posting ids (web/jobs.js JOB_ID), never their text
      const jobs = Array.isArray(o.jobs) ? [...new Set(o.jobs.filter(x => typeof x === "string" && JOB_RE.test(x)))].slice(0, 3) : [];
      const out = { roles, tech, tools, own_tools: text(o.own_tools, LIM.ownTools), try_new, places, own_places: text(o.own_places, LIM.ownPlaces), portfolio,
        email: typeof o.email === "string" ? o.email.slice(0, 320) : "", posting: typeof o.posting === "string" ? o.posting.slice(0, 20000) : "", jobs };
      // company (the front door, 2026-12-04): the target company on question 1, its name as the jobs file spells it;
      // kept only when there is one, so a flow without it reads as before
      if (OpenFlow.companyOk(o.company)) out.company = o.company.trim();
      return out;
    },
    companyOk: x => typeof x === "string" && !!x.trim() && x.trim().length <= LIM.company,
    // the target a tree keeps and a write sends (CONFIG.OPEN_TARGET_ENABLED, 2026-12-05): { company, n?, above? } with a
    // company as companyOk takes it, n a whole number 0..3, above only true, no other key; a copy in that order, or null
    // `companies` (CONFIG.OPEN_COMPANIES_ENABLED, 2026-12-06): two or three { company, n? } with the first the company
    // above, each as the company is, no name twice; one or none is no `companies` (web/api/open.js targetOf's rule)
    targetOk(x) {
      if (!x || typeof x !== "object" || Array.isArray(x) || Object.keys(x).some(k => !["company", "n", "above", "companies"].includes(k))) return null;
      const nOk = n => n === undefined || (Number.isInteger(n) && n >= 0 && n <= 3);
      if (!OpenFlow.companyOk(x.company) || !nOk(x.n) || (x.above !== undefined && x.above !== true)) return null;
      let cos = null;
      if (x.companies !== undefined) {
        const xs = x.companies, one = c => !!c && typeof c === "object" && !Array.isArray(c) && !Object.keys(c).some(k => !["company", "n"].includes(k)) && OpenFlow.companyOk(c.company) && nOk(c.n);
        if (!Array.isArray(xs) || xs.length < 2 || xs.length > 3 || !xs.every(one)) return null;
        const names = xs.map(c => normWords(c.company));
        if (new Set(names).size !== names.length || names[0] !== normWords(x.company)) return null;
        cos = xs.map(c => ({ company: c.company.trim(), ...(c.n !== undefined ? { n: c.n } : {}) }));
      }
      return { company: x.company.trim(), ...(x.n !== undefined ? { n: x.n } : {}), ...(x.above ? { above: true } : {}), ...(cos ? { companies: cos } : {}) };
    },
    // home's one line under the goal (2026-12-05): "above" when a picked job was above Senior, else "none" when the
    // company had no posting in reach (n 0), else null
    targetLine: x => { const g = OpenFlow.targetOk(x); return !g ? null : g.above ? "above" : g.n === 0 ? "none" : null; },
    // The saved state's version (2026-12-02). Stored answers carry `v`; none before this date did. Two shapes came
    // before it: the one of 2026-11-12 (tools "use" or "learn", an `accounts` step) and the one of 2026-11-27 (tools
    // "use", try_new, places, own_places, portfolio). migrate keeps what is valid and resets only what is not, naming
    // each reset answer; it is pure, so a copy kept on a server goes through the same function.
    VERSION: 1,
    migrate(raw) {
      let o = raw;
      if (typeof o === "string") { try { o = JSON.parse(o); } catch { o = undefined; } }
      if (o == null) return { flow: { ...OpenFlow.clean(null), v: OpenFlow.VERSION }, reset: raw == null ? [] : ["all"] };
      if (typeof o !== "object" || Array.isArray(o)) return { flow: { ...OpenFlow.clean(null), v: OpenFlow.VERSION }, reset: ["all"] };
      const f = OpenFlow.clean(o), reset = [], has = k => Object.hasOwn(o, k) && o[k] != null;
      const isStr = x => typeof x === "string", arrOk = (x, n) => Array.isArray(x) && x.every(y => isStr(y) && y) && new Set(x).size === x.length && x.length <= n;
      if (has("roles") && !arrOk(o.roles, 4)) reset.push("roles");
      if (has("tech") && f.tech !== o.tech) reset.push("tech");
      if (has("tools") && (typeof o.tools !== "object" || Array.isArray(o.tools) || Object.keys(o.tools).length !== Object.keys(f.tools).length)) reset.push("tools");
      if (has("accounts")) reset.push("accounts");   // the step of 2026-11-12; "share" asks it now
      for (const k of ["own_tools", "own_places", "email", "posting"]) if (has(k) && !isStr(o[k])) reset.push(k);
      if (has("try_new") && typeof o.try_new !== "boolean") reset.push("try_new");
      if (has("places") && !arrOk(o.places, 20)) reset.push("places");
      if (has("jobs") && !(arrOk(o.jobs, 3) && o.jobs.every(x => JOB_RE.test(x)))) reset.push("jobs");
      if (has("company") && !OpenFlow.companyOk(o.company)) reset.push("company");
      if (has("portfolio")) {
        const p = o.portfolio, ok = typeof p === "object" && !Array.isArray(p)
          && (p.has == null || typeof p.has === "boolean") && (p.host == null || (isStr(p.host) && p.host)) && (p.note == null || isStr(p.note));
        if (!ok) reset.push("portfolio");
      }
      return { flow: { ...f, v: OpenFlow.VERSION }, reset };
    },
    // the tree kept in this browser (open.tree): kept when its map has a role and a tree of nodes, else reset whole;
    // within it, the parts the screens read are checked and the bad ones reset. Older trees kept tech, tools and
    // accounts beside the map (2026-11-11, 2026-11-12): tech and the "use" tools move into `flow`, accounts goes.
    migrateTree(raw, sets) {
      let o = raw;
      if (typeof o === "string") { try { o = JSON.parse(o); } catch { o = undefined; } }
      if (o == null && raw == null) return { tree: null, reset: [] };
      const obj = x => !!x && typeof x === "object" && !Array.isArray(x);
      if (!obj(o) || !obj(o.map) || !obj(o.map.role) || !o.map.role.id || !obj(o.map.tree) || !Array.isArray(o.map.tree.nodes)) return { tree: null, reset: ["tree"] };
      const t = { ...o }, reset = [], isStr = x => typeof x === "string";
      if (!isStr(t.email)) { if (t.email != null) reset.push("email"); t.email = ""; }
      if (!(Array.isArray(t.roles) && t.roles.length && t.roles.every(x => isStr(x) && x))) { if (t.roles != null) reset.push("roles"); t.roles = [t.map.role.id]; }
      if (!isStr(t.posting)) { if (t.posting != null) reset.push("posting"); t.posting = ""; }
      // the sample jobs the tree was built for (2026-12-02): { id, title, company, role } each, three at most; `pasted`
      // the posting as typed (t.posting is it joined with the jobs' text)
      if (t.jobs != null && !(Array.isArray(t.jobs) && t.jobs.length <= 3 && t.jobs.every(j => obj(j) && JOB_RE.test(j.id) && isStr(j.title) && j.title && isStr(j.company) && isStr(j.role) && j.role))) { reset.push("jobs"); t.jobs = []; }
      if (t.pasted != null && !isStr(t.pasted)) { reset.push("pasted"); t.pasted = null; }
      // the target company the tree was built for (the front door, 2026-12-04)
      if (t.company != null && !OpenFlow.companyOk(t.company)) { reset.push("company"); delete t.company; }
      // every company of the thread, two or three (UAT_POLISH_ENABLED with OPEN_TARGET_ENABLED off, 2026-12-07), else gone
      if (t.companies != null && !(Array.isArray(t.companies) && t.companies.length >= 2 && t.companies.length <= 3 && t.companies.every(c => OpenFlow.companyOk(c)))) { reset.push("companies"); delete t.companies; }
      // whether the last write carried more about the person (2026-12-05): a boolean, never the text
      if (t.extras != null && typeof t.extras !== "boolean") { reset.push("extras"); delete t.extras; }
      // the person's focus (2026-12-08, OPEN_FOCUS_ENABLED): words, at most the feedback's 600 characters, else gone
      if (t.focus != null && !(isStr(t.focus) && t.focus.trim() && t.focus.length <= 600)) { reset.push("focus"); delete t.focus; }
      // the target the tree was built for (2026-12-05): { company, n?, above? } and nothing else, else gone
      if (t.target != null && !OpenFlow.targetOk(t.target)) { reset.push("target"); delete t.target; }
      const old = {};
      if (t.tech != null) old.tech = t.tech;
      if (t.tools != null) old.tools = t.tools;
      if (t.flow != null || Object.keys(old).length) {
        const m = OpenFlow.migrate(obj(t.flow) ? { ...old, ...t.flow } : t.flow != null ? t.flow : old);
        for (const k of m.reset) if (k !== "accounts") reset.push("flow." + k);
        t.flow = { ...m.flow }; for (const k of ["roles", "email", "posting", "jobs", "company", "v"]) delete t.flow[k];   // the tree keeps its own
      }
      if (t.accounts != null) reset.push("accounts");
      delete t.tools; delete t.accounts;
      if (t.answers != null && !obj(t.answers)) { reset.push("answers"); t.answers = null; }
      if (t.cards != null) {
        const ok = Array.isArray(t.cards) ? t.cards.filter(c => obj(c) && isStr(c.id) && c.id && isStr(c.title)) : [];
        if (!Array.isArray(t.cards) || ok.length !== t.cards.length) reset.push("cards");
        t.cards = ok.length ? ok : null;
      }
      // `sets` (open.sets, with PROJECT_SETS_ENABLED): a project picked from an earlier set is found there and kept
      const inSets = id => Array.isArray(sets) && sets.some(x => x && Array.isArray(x.cards) && x.cards.some(c => c && c.id === id));
      if (t.pick != null && !(t.cards || []).some(c => c.id === t.pick) && !inSets(t.pick)) { reset.push("pick"); t.pick = null; }
      if (t.mine != null && !obj(t.mine)) { reset.push("mine"); t.mine = {}; }
      if (t.seen != null && !(Array.isArray(t.seen) && t.seen.every(isStr))) { reset.push("seen"); t.seen = []; }
      if (t.why != null && !["limited", "failed", "refused"].includes(t.why)) { reset.push("why"); t.why = null; }
      // a refusal's code (2026-12-08): one of OpenFlow.REFUSED's, with why "refused" alone; else gone without a word
      if (t.whyCode != null && !(t.why === "refused" && Object.hasOwn(OpenFlow.REFUSED, t.whyCode))) delete t.whyCode;
      if (t.asked != null && !isStr(t.asked)) { reset.push("asked"); t.asked = null; }
      // the count of projects the last write dropped (2026-12-04): a count, else gone without a word (not an answer)
      if (t.dropped != null && !(Number.isInteger(t.dropped) && t.dropped >= 0 && t.dropped <= 3)) delete t.dropped;
      t.v = OpenFlow.VERSION;
      return { tree: t, reset };
    },
    // `front`: the tech step also holds the email (question 3), so it lacks "email" once it has its answer
    missing(step, c, front) {
      const x = c || {};
      if (front && step === "tech") return !x.tech ? "tech" : OpenFlow.emailOk(x.email) ? null : "email";
      if (step === "roles") return (x.roles || []).length ? null : "roles";
      if (step === "resume") return x.resume ? null : "resume";
      if (step === "tech") return x.tech ? null : "tech";
      if (step === "email") return OpenFlow.emailOk(x.email) ? null : "email";
      return null;
    },
    firstMissing(steps, c, before, front) {
      for (const s of steps) { if (s === before) return null; if (OpenFlow.missing(s, c, front)) return s; }
      return null;
    },
    preselect(roles, id, fieldOf) {
      const rs = (roles || []).filter(r => r !== id);
      if (!id) return [...(roles || [])];
      return rs.length && fieldOf(rs[0]) === fieldOf(id) ? [id, ...rs].slice(0, 4) : [id];
    },
    named(roles) {
      const n = {};
      for (const r of roles || []) { const k = normWords(r.label); n[k] = (n[k] || 0) + 1; }
      return (roles || []).map(r => ({ ...r, name: n[normWords(r.label)] > 1 && r.fieldLabel ? `${r.label} (${r.fieldLabel})` : r.label }));
    },
    // r.alias: the source label of an MBA role shown by its display name ("Treasury Manager" finds Treasury); the
    // posting titles join in the screen (RoleSearch.mount), not here
    hits: (roles, picked, q, field) => RoleSearch.hits(roles, q, { picked, field }).map(({ title, ...r }) => r),
    // the kit's kinds for the field, in file order; a code kind only for a person who reads or writes code (the same
    // rule as web/quests.js fieldKinds, which the browser uses; repeated here so this table loads in node alone)
    fieldKinds: (kit, field, tech) => ((kit && kit.kinds) || []).filter(k => (k.fields === "all" || (Array.isArray(k.fields) && k.fields.includes(field))) && (!k.code || tech === "read_code" || tech === "write_code")).map(k => k.id),
    // whether a field's work is code (2026-12-02): a kit kind marked `code` serves it (software, data and AI, security,
    // analytics, product). The tech and share steps and the project's Share part word the rest for work made as files.
    // No field or no kit: true, the wording of before.
    codeField: (kit, field) => !field || !kit || ((kit.kinds) || []).some(k => k.code && (k.fields === "all" || (Array.isArray(k.fields) && k.fields.includes(field)))),
    fieldPlaces: (kit, field) => ((kit && kit.places) || []).filter(p => (p.type === "social" || p.type === "page") && (p.fields === "all" || (Array.isArray(p.fields) && p.fields.includes(field)))),
    shownPlaces(flow, kit, field) {
      const ids = OpenFlow.fieldPlaces(kit, field).map(p => p.id);
      if (Array.isArray(flow && flow.places)) return flow.places.filter(id => ids.includes(id));
      return ((kit && kit.places) || []).filter(p => p.default && ids.includes(p.id)).map(p => p.id);
    },
    answers(flow, kit, field) {
      const f = OpenFlow.clean(flow), hosts = ((kit && kit.portfolio_hosts) || []).map(h => h.id);
      const has = f.portfolio.has === true, kinds = new Set(OpenFlow.fieldKinds(kit, field, f.tech));
      const tools = Object.fromEntries(Object.keys(f.tools).filter(k => kinds.has(k)).map(k => [k, "use"]));
      return { tech: f.tech, tools, own_tools: f.own_tools.trim(), try_new: f.try_new, places: OpenFlow.shownPlaces(f, kit, field), own_places: f.own_places.trim(),
        portfolio: { host: has && hosts.includes(f.portfolio.host) ? f.portfolio.host : null, note: has ? f.portfolio.note.trim() : "" } };
    },
  };
  // Jobs first (2026-12-02, CONFIG.JOBS_FIRST_ENABLED): the pure parts of the job page (#/job/<id>), of the block of three
  // ways onward it shares with the role page, and of the top bar of three items. With the flag off none of this is read.
  //   BAR            the top bar's sections, in order: Browse jobs, Recommended for you, Classes (the last only for an
  //                  address that opens a roster: Door.verbs leaves it closed otherwise)
  //   bar(verbs)     the open verbs the bar would draw, kept to BAR in that order (Projects and Who to meet go; home
  //                  keeps their cards, and the job and role pages link to them)
  //   split(asks, f) the fit read (app.js computeFit's result) on a set of skill ids, as the fit screen's two columns
  //                  read it: { have: on the résumé (shown, said in other words, through a carrier, inferred, presumed),
  //                  still: to show (gaps and thin) }, each by weight, one row per skill id
  //   SHOWN          the statuses `have` takes
  const JF_SHOWN = ["evidenced", "transferable", "through", "inferred", "presumed"];
  const JobsFirst = {
    BAR: ["jobs", "skills", "classes"],
    SHOWN: JF_SHOWN,
    bar: verbs => JobsFirst.BAR.map(k => (verbs || []).find(v => v && v.key === k)).filter(Boolean),
    split(asks, f) {
      const a = asks instanceof Set ? asks : new Set(asks || []), fit = f || {}, seen = new Set();
      const rows = [...(fit.evid || []), ...(fit.trans || []), ...(fit.through || []), ...(fit.inferred || []), ...(fit.presumed || []), ...(fit.gaps || []), ...(fit.thin || [])]
        .filter(x => x && a.has(x.id) && !seen.has(x.id) && !!seen.add(x.id));
      const byW = (p, q) => (q.w || 0) - (p.w || 0);
      return { have: rows.filter(x => JF_SHOWN.includes(x.status)).sort(byW), still: rows.filter(x => !JF_SHOWN.includes(x.status)).sort(byW) };
    },
  };
  // The guided front door's gate (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; the spec's 3.5). Open to everyone: the door,
  // home (which is the gate itself before the intake), Browse jobs and a job's page, Explore roles and its field, event
  // and role pages, a course read and the games a role page links to, About, About you (it asks the program and the
  // fields, which the intake does not, and Browse jobs' resume links lead there), the sign-in and the intake itself
  // (#/map, #/map/find/…). Needs the finished intake: the projects (#/map/projects…), Who to meet, Classes and a
  // professor, Recommended for you and the fit screen. Pure; tests/web/front_gate.test.mjs.
  //   shut(hash, done)     the gated section an address names (a key of NEEDS), or null when it is open or `done`
  //   back(hash, nextOf)   the address home's line leads back to after question 3: a gated one only, as `nextOf`
  //                        (web/auth.js Gate.nextOf: a same-site hash, no token, no sign-in) passes it; else null
  //   onward(hash, nextOf) that line's address and section ({ href, key }), none for the projects
  //   NEEDS                what each gated section needs, a key of Copy.map.front.gate.needs
  const FrontGate = {
    OPEN: ["door", "home", "jobs", "job", "explore", "field", "event", "role", "course", "play", "about", "you", "signin", "map"],
    SHUT: { network: "network", classes: "classes", professor: "classes", skills: "skills", fit: "fit" },
    NEEDS: { projects: "goalResume", network: "goal", classes: "goal", skills: "goalResume", fit: "goalResume" },
    shut(hash, done) {
      if (done) return null;
      const R = parseRoute(hash);
      if (R.name === "map") return R.parts[1] === "projects" ? "projects" : null;
      return Object.hasOwn(FrontGate.SHUT, R.name) ? FrontGate.SHUT[R.name] : null;
    },
    back(hash, nextOf) {
      const h = typeof nextOf === "function" ? nextOf(hash) : null;
      return h && FrontGate.shut(h, false) ? h : null;
    },
    // the line over home's cards after question 3, for a person a gated address sent through the intake (Cowork's
    // review, 2026-12-04: the wait and the cards come first): { href: the address kept, key: its section }, or null;
    // none for the projects, which home itself holds
    onward(hash, nextOf) {
      const h = FrontGate.back(hash, nextOf), key = h ? FrontGate.shut(h, false) : null;
      return key && key !== "projects" ? { href: h, key } : null;
    },
  };
  // The front door's side menu (2026-12-04, CONFIG.SIDE_MENU_ENABLED with FRONT_DOOR_ENABLED; the spec's 3.6, "Home C":
  // a side menu that folds). Pure; tests/web/front_menu.test.mjs.
  //   WIDE                  the width (px) from which the menu sits beside the page; under it, it is closed and opens
  //                         over the page, and no choice made there is kept
  //   ITEMS                 the sections in order: three, then two under More (`more`); `key` is the bar's and
  //                         FRONT_SECTION's, `href` the bar's own (frontBar)
  //   items(done, on)       ITEMS with `locked` (a section Routes.FrontGate keeps for the finished intake: before it,
  //                         the menu shows the lock, and the link goes where the bar's goes) and `current` (`on`)
  //   shown(name)           whether a screen has the menu: every one but the door
  //   place(name)           which kept choice a screen reads: "jobs" on Browse jobs, "rest" anywhere else
  //   read(raw)             the kept choices from localStorage[KEY] (JSON { jobs, rest }, each true for open, false for
  //                         folded): a value that is not a boolean is dropped, unreadable text is none
  //   keep(raw, name, open) the text to store after a press of the menu button at WIDE or wider on screen `name`
  //   open(width, name, kept) whether the menu is open: under WIDE, never (closed until the button opens it); at WIDE
  //                         and wider, the choice kept for the screen's place, else open, except on Browse jobs, where
  //                         it starts folded (the filter rail needs the room)
  const FrontMenu = {
    KEY: "front.menu",
    WIDE: 1024,
    ITEMS: [{ key: "projects", href: "#/home" }, { key: "jobs", href: "#/jobs" }, { key: "network", href: "#/network" }, { key: "classes", href: "#/classes", more: true }, { key: "explore", href: "#/explore", more: true }],
    items: (done, on) => FrontMenu.ITEMS.map(i => ({ ...i, more: !!i.more, locked: !done && Object.hasOwn(FrontGate.NEEDS, i.key), current: i.key === on })),
    shown: name => name !== "door",
    place: name => name === "jobs" ? "jobs" : "rest",
    read(raw) {
      let o = null; try { o = JSON.parse(raw || "null"); } catch { return {}; }
      if (!o || typeof o !== "object" || Array.isArray(o)) return {};
      return Object.fromEntries(["jobs", "rest"].filter(k => typeof o[k] === "boolean").map(k => [k, o[k]]));
    },
    keep: (raw, name, open) => JSON.stringify({ ...FrontMenu.read(raw), [FrontMenu.place(name)]: !!open }),
    // Who to meet's address for the goal (home's "See people", the bar's and the menu's Who to meet): the role, and
    // the hiring managers at the company when there is one; nothing held, the bare section
    people(roleId, company) {
      const role = typeof roleId === "string" ? roleId.trim() : "", co = typeof company === "string" ? company.trim() : "";
      const p = new URLSearchParams({ ...(role ? { role } : {}), ...(co ? { type: "hm", target: co } : {}) });
      return "#/network" + (p.toString() ? "?" + p : "");
    },
    open(width, name, kept) {
      if (!(width >= FrontMenu.WIDE)) return false;
      const k = (kept || {})[FrontMenu.place(name)];
      return typeof k === "boolean" ? k : FrontMenu.place(name) !== "jobs";
    },
  };
  return { parseRoute, Stage, Intake, Door, RoleFilters, You, FitCounts, CourseCore, Crumbs, Theme, OpenFlow, JobsFirst, FrontGate, FrontMenu };
});
(function () {
  "use strict";
  if (typeof document === "undefined") return;   // node loads this file for parseRoute alone
  const $ = s => document.querySelector(s);
  const fill = Copy.fill, CM = Copy.common, RF = Copy.common.resume;   // the strings: web/copy.js
  const RoleFilters = Routes.RoleFilters;   // the role page's filter defaults (pure, above)
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pct = v => Math.round(v * 100) + "%";
  const fmt = n => Number(n).toLocaleString();
  const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
  const join = xs => xs.length > 1 ? xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1] : xs[0] || "";
  const cap = t => t.replace(/^./, c => c.toUpperCase()), low = t => t.replace(/^./, c => c.toLowerCase());
  const inWords = v => { const S = Copy.role.shareWords; return v >= 0.9 ? S.nearlyAll : v >= 0.66 ? S.twoThirds : v >= 0.45 ? S.half : v >= 0.3 ? S.third : v >= 0.2 ? S.quarter : v >= 0.12 ? S.seventh : S.few; };
  const EV_GROUPS = Object.entries(Copy.role.evGroups);
  const LADDER_KEYS = Object.entries(Copy.role.ladderKeys);
  const STEP_TO_EV = { entry: "early", mid: "early", senior: "senior", lead: "staff" };
  // A skill's build steps are a flat list of strings (product skills) or keyed by industry ladder, each step with its
  // source ({bank: [{kind, text, source_title, url, grounding, ...}]}: MBA skills). Keyed steps are read on the role's
  // own ladder; with `other`, another industry's steps stand in, named as such. Consulting is on hold (no source agreed,
  // data/raw/build_sources.json), so nothing stands in for it. Sources are named and linked, never quoted.
  function buildSteps(s, ladder, other) {
    const B = s && s.build;
    if (!B) return { steps: [], ind: null };
    if (Array.isArray(B)) return { steps: B, ind: null };
    if ((B[ladder] || []).length) return { steps: B[ladder], ind: ladder };
    const ind = other && ladder !== "consulting" ? ["corporate", "bank"].find(k => (B[k] || []).length) : null;
    return { steps: ind ? B[ind] : [], ind };
  }
  const practise = steps => steps.find(b => typeof b === "string" ? /^project/i.test(b) : b.kind === "practise") || steps[0];
  // Every sentence about a skill comes from the data files through web/evidence_text.js (PLAN.md v14, decision 2): the
  // builder is created once over the index's kinds table. `skillText(R, row)` gives a fit row its skill node and field.
  let TXT = null;
  const textOf = kinds => TXT ||= EvidenceText.create({ kinds: kinds || {} });
  const nodeOf = (R, id) => R.skillById[id] || null;
  function gapText(R, x, fit) {
    const T = textOf(R.kinds), s = nodeOf(R, x.id); if (!s) return null;
    const shown = fit && fit.r ? fit.r.covered : new Set(); const nameOf = id => (R.skillById[id] || {}).name || id;
    return { line: T.line(s, Atlas.fieldKeys(R)), gap: T.gap(x, s, { shown, nameOf }), reads: T.reads(s, Atlas.fieldKeys(R)), thin: T.thin(s) };
  }
  function stepHtml(b) {
    if (typeof b === "string") return esc(b);
    const title = b.source_title || b.source || "";
    const src = b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(title)}</a>` : esc(title);
    return esc(b.text) + (title ? ` <span class="small muted">${esc(Copy.role.source)}${src}${b.grounding === "input only" ? esc(Copy.role.inputOnly) : ""}.</span>` : "");
  }

  // ---------- theme: the device decides until the person presses the button (Routes.Theme) ----------
  const GLYPH = { system: "◐", dark: "●", light: "○" };
  let theme = "system"; try { theme = localStorage.getItem("theme") || "system"; } catch { }
  const deviceDark = () => { try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch { return false; } };
  function applyTheme(t) { theme = Routes.Theme.STATES.includes(t) ? t : "system"; if (theme === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme; const b = $("#theme"), name = Routes.Theme.label(theme, deviceDark()); b.textContent = GLYPH[theme]; b.title = name; b.setAttribute("aria-label", name); }
  applyTheme(theme);
  // the name says what a press does, which turns on the device's theme: it is said again when the device changes
  try { window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(theme)); } catch { }
  $("#theme").onclick = () => { applyTheme(Routes.Theme.next(theme, deviceDark())); try { localStorage.setItem("theme", theme); } catch { } remountForms(); };

  // ---------- shell helpers ----------
  const main = $("#main"), aside = $("#aside"), shell = $("#shell");
  // every screen's crumbs go through Routes.Crumbs (one rule: section, then screen), and the top bar marks that section.
  // With the front door the section crumb is named and linked as the menu names it (frontCrumbs).
  // The tab's title is the last crumb; a section's own screen keeps its own name there ("Browse jobs", where the menu
  // says "Jobs"), the projects section apart, which is "Your projects" in both.
  function crumbs(given) { const t = Routes.Crumbs.trail(screenNow, given); const items = frontDoorOn() ? frontCrumbs(t) : t.items; markVerb(t.section); $("#crumbs").innerHTML = items.map((it, i) => (i ? '<span class="sep">/</span>' : "") + (it[1] ? `<a href="${esc(it[1])}">${esc(it[0])}</a>` : `<span class="here">${esc(it[0])}</span>`)).join(""); const named = items.length === 1 && t.items.length === 1 && t.section !== "build" ? t.items : items; document.title = (named.length ? named[named.length - 1][0] + " · " : "") + CM.title; }
  // The front door's crumbs (2026-12-04): the section crumb takes the menu's name for that section (Copy.map.front.bar)
  // and, where it linked to the section's own address, the menu item's address (Routes.FrontMenu.ITEMS). The menu
  // item is the one the menu marks for the screen (FRONT_SECTION), or, when the trail's section is another one (a
  // professor opened from Who to meet), the one it marks for that section's screen; a section the menu has no item for
  // (#/skills) keeps the bar's name. A screen whose own first crumb says the same name shows it once.
  function frontCrumbs(t) {
    const items = t.items;
    if (!t.section || !items.length) return items;
    const key = FRONT_SECTION[Routes.Crumbs.SECTION_OF[screenNow] === t.section ? screenNow : t.section];
    const m = Routes.FrontMenu.ITEMS.find(i => i.key === key);
    if (!m) return items;
    const label = Copy.map.front.bar[key];
    if (items.length > 1 && items[1][0] === label) return items.slice(1);
    const own = Routes.Crumbs.SECTION_HREF[t.section] || "#/" + t.section;
    return [[label, items[0][1] === own ? m.href : items[0][1]], ...items.slice(1)];
  }
  // The side column has two modes. Elsewhere it is an overlay that opens on a selection (owner's choice 8B). On a
  // role screen it is the rail (owner's decision 2026-10-24): always there, holding the legend, the person's fit and
  // the things to do with the role; a skill or posting card draws over it with "← Back". Under the breakpoint in
  // style.css the rail collapses to an edge tab and opens as the overlay.
  let railBase = null;   // a function that draws the rail's own content, so a toggle inside it redraws from the current state
  const railTab = document.createElement("button"); railTab.type = "button"; railTab.className = "rail-tab"; railTab.textContent = CM.railTab; railTab.setAttribute("aria-controls", "aside"); railTab.setAttribute("aria-expanded", "false"); railTab.onclick = () => railTab.setAttribute("aria-expanded", String(shell.classList.toggle("rail-open"))); shell.appendChild(railTab);
  function showRail(base) { railBase = base; shell.classList.add("with-rail"); aside.classList.add("rail"); }
  function leaveRail() { railBase = null; shell.classList.remove("with-rail", "rail-open"); railTab.setAttribute("aria-expanded", "false"); aside.classList.remove("rail"); }
  // asideEsc: the close of a screen's own panel (Find jobs' posting), run by Esc; any showAside(null) clears it
  let asideEsc = null;
  // a phone (640 px and under, style.css): the side panel covers the screen there, so a posting's panel is modal
  const phoneMq = (() => { try { return window.matchMedia ? window.matchMedia("(max-width: 640px)") : null; } catch { return null; } })();
  const onPhone = () => !!(phoneMq && phoneMq.matches);
  // Tab and Shift+Tab go round a modal box's own controls (enabled and shown) and never reach the page behind it;
  // focus outside the box goes to its first control. The feedback sheet and a posting's panel on a phone use it.
  const TAB_STOPS = 'button, textarea, input, select, a[href], [tabindex]:not([tabindex="-1"])';
  function trapTab(box, e) {
    const els = [...box.querySelectorAll(TAB_STOPS)].filter(el => !el.disabled && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1], at = document.activeElement;
    if (!box.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  }
  // a posting's panel is a native <dialog> inside the aside (drawPanel draws it): shown modal on a phone, where it covers
  // the screen (the browser makes the page behind inert and draws the backdrop), non-modal beside the list on a desktop.
  // A non-modal show() moves focus into the dialog; the panel never took focus by being drawn, so focus goes back.
  const postingDialog = () => aside.querySelector("dialog.jdlg");
  const isModal = d => { try { return !!d && d.matches(":modal"); } catch { return false; } };
  function showPanelDialog(d) {
    const modal = onPhone();
    if (d.open) { if (isModal(d) === modal) return; d.close(); }
    if (modal && d.showModal) { d.showModal(); return; }
    const prev = document.activeElement;
    if (d.show) d.show(); else d.setAttribute("open", "");
    if (prev && prev !== document.body && prev.isConnected) prev.focus({ preventScroll: true });
    else if (d.contains(document.activeElement)) document.activeElement.blur();
  }
  // a window that crosses 640 px while a posting is open: the panel opens again, modal or not
  try { if (phoneMq) { const sync = () => { const d = postingDialog(); if (d && d.open) showPanelDialog(d); }; if (phoneMq.addEventListener) phoneMq.addEventListener("change", sync); else if (phoneMq.addListener) phoneMq.addListener(sync); } } catch { }
  function showAside(html) {
    if (html == null) { asideEsc = null; if (railBase) { const y = aside.hidden ? 0 : aside.scrollTop; aside.hidden = false; aside.innerHTML = railBase(); aside.scrollTop = y; wireRail(); return; } aside.hidden = true; shell.classList.remove("with-aside"); aside.innerHTML = ""; return; }
    aside.hidden = false; if (!railBase) shell.classList.add("with-aside"); aside.innerHTML = html; aside.scrollTop = 0;
    // a card drawn into the rail: at 1180px and under the rail is off the canvas until its tab opens it, so it opens here
    if (railBase && !shell.classList.contains("rail-open")) { shell.classList.add("rail-open"); railTab.setAttribute("aria-expanded", "true"); }
  }
  function page(html, narrow) { main.innerHTML = `<div class="page${narrow ? " narrow" : ""}">${html}</div>`; window.scrollTo(0, 0); }
  function fail(e) { console.error(e); page(`<h1>${esc(CM.failHeading)}</h1><p class="lead">${esc(fill(CM.failLine, { message: e.message }))}</p>`, true); showAside(null); }

  // ---------- tooltips (owner's choices X1 and X2, 2026-10-19) ----------
  // One box for the whole app. An ⓘ (`tip(text)`, a button with data-tip) opens it on click and never on hover;
  // Escape, a second click or a click elsewhere closes it. A visual measure (a bar, a mark: any element with
  // data-measure) explains what it shows and what that means while the pointer is over it.
  const tipBox = document.createElement("div"); tipBox.className = "tipbox"; tipBox.setAttribute("role", "tooltip"); tipBox.hidden = true; document.body.appendChild(tipBox);
  let tipFor = null, tipPinned = false;
  const tip = text => `<button type="button" class="tip" aria-label="${esc(CM.tipLabel)}" aria-expanded="false" data-tip="${esc(text)}">i</button>`;
  function showTip(el, text, pinned) {
    if (tipPinned && !pinned) return;   // a clicked ⓘ stays while the pointer wanders over bars
    if (tipFor && tipFor !== el && tipFor.hasAttribute("data-tip")) tipFor.setAttribute("aria-expanded", "false");
    tipFor = el; tipPinned = !!pinned; tipBox.textContent = text; tipBox.hidden = false;
    if (pinned) el.setAttribute("aria-expanded", "true");
    const r = el.getBoundingClientRect(), w = tipBox.offsetWidth, h = tipBox.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)), top = r.bottom + 6 + h > window.innerHeight ? r.top - h - 6 : r.bottom + 6;
    tipBox.style.left = left + "px"; tipBox.style.top = top + "px";
  }
  function hideTip() { if (tipFor && tipFor.hasAttribute("data-tip")) tipFor.setAttribute("aria-expanded", "false"); tipFor = null; tipPinned = false; tipBox.hidden = true; }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-tip]");
    if (b) { e.preventDefault(); e.stopPropagation(); if (tipFor === b && tipPinned) hideTip(); else showTip(b, b.dataset.tip, true); return; }
    if (tipPinned && !e.target.closest(".tipbox")) hideTip();
  });
  document.addEventListener("mouseover", e => { const m = e.target.closest("[data-measure]"); if (m && m !== tipFor) showTip(m, m.dataset.measure, false); });
  document.addEventListener("mouseout", e => { const m = e.target.closest("[data-measure]"); if (m && tipFor === m && !tipPinned && !m.contains(e.relatedTarget)) hideTip(); });
  window.addEventListener("scroll", () => { if (tipFor && !tipPinned) hideTip(); }, { passive: true });
  document.addEventListener("keydown", e => {
    // a posting's panel is modal on a phone: Tab goes round its own controls, never out to the browser's bar (a modal
    // dialog alone lets it out); the feedback sheet over it keeps its own
    if (e.key === "Tab" && !fbOpen) { const pd = postingDialog(); if (isModal(pd)) { trapTab(pd, e); return; } }
    if (e.key !== "Escape") return;
    if (fbOpen) return;   // the feedback dialog is on top and closes itself; what is under it stays
    // each press that closes something prevents its default, so the right panel (web/sidebar.js) leaves it alone
    if (tipFor) { e.preventDefault(); hideTip(); return; }
    if (state.more && $("#drawer")) { e.preventDefault(); state.more = false; keepScroll(renderRole); return; }
    if (asideEsc && !aside.hidden) { e.preventDefault(); asideEsc(); return; }
    if (state.selected && !aside.hidden) select(null, Routes.parseRoute(location.hash).name !== "role");
  });

  // ---------- router ----------
  const state = { roleId: null, R: null, level: "all", employer: "all", selected: null, query: "", shown: 40, evTab: null, open: new Set(), you: null, resume: null, rough: null, match: null, fitLevel: null, course: null, paint: null, sector: new Set(), company: new Set(), country: new Set(), remote: false, more: false, companyQuery: "", grads: false, areaOpen: null, areaMore: new Set(), tab: "skills", fitTab: "show", empOpen: new Set(), cardTab: null, cardMore: false, fitMore: new Set(), group: null, fit: null, gapOpen: null, wait: null, sponsor: false, posting: null, postingOpen: false };
  const PAGE = 8;   // employers shown in the postings tab before "Show more"
  // Owner's choice 2026-10-23: the postings stay in the data and behind every number, but the interface stays high
  // level for now: no postings tab, no link out to a posting, no list of postings on a skill card, no filter by
  // employer name. Flip this to bring them back.
  const POSTINGS = false;
  // what the person told us and the resume they dropped stay in this browser; the resume text alone leaves it, once
  // per upload, for the model read (inferResume below, web/infer.js), and the route stores nothing
  // With accounts on (2026-12-02) a write of a key the account keeps (ACCOUNT_ITEM) also goes up, a moment later
  // (accountChanged, below); with the flag off the hook does nothing.
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } if (ACCOUNT_ITEM[k]) accountChanged(ACCOUNT_ITEM[k]); } };
  // the browser's keys the account keeps, by the item web/state.js names (hearts go up one by one, State.heart; the
  // step ticks, map.steps.<card>, are the item "steps")
  const PREFS_KEY = "account.prefs", ACCOUNT_UID_KEY = "account.uid";
  const ACCOUNT_ITEM = { you: "you", resume: "resume", "open.flow": "flow", "open.tree": "tree", "guide.seen": "guide", [PREFS_KEY]: "prefs" };
  const SYNCED_KEYS = ["you", "resume", "hearts", "open.flow", "open.tree", "guide.seen", PREFS_KEY];
  // what else of a person's this browser holds and the account does not keep: cleared at sign-out and when another
  // person signs in here, so nobody sees the previous person's (the theme, the campus picked and the capture ids stay)
  // (Find jobs' unsent marks, jobs.marks.pending, are not here: they go with the dirty list, clearLocal)
  const PERSONAL_KEYS = ["infer.answers", "posting", "open.job", "open.extras", "open.extras.items", "open.sets", "open.thread", "course", "classes.role", "classes.roles", "classes.own", "quests.flow", "quests.options", "games", "waitlist", "door.email", "door.where", "maps.next", "signin.next", "capture.linked"];
  // the reads of "Add more about you" (wireXfiles): `gen` goes up whenever its items are cleared (forgetExtras, and
  // sign-out's clearLocal), so a read that returns under an older one is dropped; `busy` is the pick being read
  // ({ line }, the status line it shows), null when none is. Here, before clearLocal, so a sign-out at boot finds them.
  const xread = { gen: 0, busy: null };
  const dropExtrasReads = () => { xread.gen++; xread.busy = null; };
  state.you = store.get("you"); state.resume = store.get("resume");
  if (state.resume) Atlas.useInferred(state.resume.text, state.resume.inferred || []);
  // Funnel counts (web/capture.js): an event name, the session id, the program group, a role or field id (the stage, null).
  // Never text, a skill id or a file name. Everything is a no-op when CONFIG.CAPTURE_ENABLED is off.
  const track = (name, ctx) => { if (window.Capture) { Capture.event(name, { program: (state.you || {}).where, ...(ctx || {}) }); if (ACTIONS.has(name)) Capture.action(); } };
  // the meaningful actions the feedback prompt counts (web/capture.js Capture.action): a thing opened or read, never a screen drawn
  const ACTIONS = new Set(["role", "fit", "course_read", "event_prep", "classes", "play", "posting_link", "resume_read", "you_done", "home_jobs", "home_skills", "home_classes", "home_network"]);
  if (window.Capture) Capture.watch();   // the heartbeat: visible, active time per screen
  // The identity link (2026-12-05, CONFIG.IDENTITY_LINK_ENABLED; web/capture.js link): an email accepted in this browser
  // (keepDoor: the door, its Tally return, question 3; Capture.waitlist: question 3, the native door and intake boxes;
  // a sign-in) is linked to the capture visitor id, one row per pair; Capture.link keeps the marker (capture.linked)
  // and posts nothing while the flag is off. Once on load, the email this browser already holds, if not linked yet.
  const linkEmail = email => { if (email && window.Capture && Capture.linkOn && Capture.linkOn()) Capture.link(email); };
  setTimeout(() => { try { linkEmail(doorKept().email); } catch { } }, 0);
  // The saved state (the visitor journey, step 3, 2026-11-05; web/state.js): with accounts on and a session, the
  // About-you answers, the hearts and each read go up to the person's own rows; at sign-in and at every page load
  // the server's copy fills what this browser lacks and the browser's answers go up. Nothing here runs otherwise.
  const stateOn = () => accountsOn() && !!window.State && !!Auth.stored();
  const hearts = () => { const h = store.get("hearts"); return Array.isArray(h) ? h : []; };
  const keepHearts = list => store.set("hearts", [...new Set(list)]);
  // The hearts' control (step 5, 2026-11-05): one list, the card's heart and the open role's the same. A press keeps
  // the role in this browser at once and, with a session, in the person's own row (State.heart; a failed call is
  // mended by the next restore's merge). With accounts on and no session, the open role says to sign in to keep it,
  // without leaving the page: the first personal act of decision 1. Capture.cta("heart"): shown once per screen that
  // draws a heart, click on a press, done when it turned on. Off accounts, the heart still works, in this browser.
  const hearted = id => hearts().includes(id);
  const HT = Copy.heart;
  function heartHtml(id, opts) {
    const o = opts || {}, on = hearted(id), role = o.label || id, aria = fill(on ? HT.unsaveAria : HT.saveAria, { role });
    // with words on it (the open role's Save), the name starts with those words (B-24); the title keeps the sentence
    const name = o.save ? fill(on ? HT.savedRoleAria : HT.saveRoleAria, { role }) : aria;
    const icon = `<span class="hi" aria-hidden="true">${on ? "♥" : "♡"}</span>`;
    return `<button type="button" class="heart${on ? " on" : ""}${o.save ? " heart-save" : ""}" data-heart="${esc(id)}" data-label="${esc(role)}" aria-pressed="${on}" aria-label="${esc(name)}" title="${esc(aria)}">${icon}${o.save ? ` ${esc(on ? HT.saved : HT.save)}` : ""}</button>`;
  }
  // the line under the open role's Save: kept here, sign in to keep it on your account (accounts on, no session)
  const heartNote = id => hearted(id) && accountsOn() && !Auth.stored() ? `<a href="${esc(signinHref())}" data-heart-signin>${esc(HT.signIn)}</a>` : "";
  function toggleHeart(id) {
    const on = !hearted(id);
    if (window.Capture) Capture.cta("heart", "click", { role_id: id });
    keepHearts(on ? [...hearts(), id] : hearts().filter(x => x !== id));
    if (on && window.Capture) Capture.cta("heart", "done", { role_id: id });
    // with a fresh token (pushAccount asks Auth.session()), and in the dirty list until the account took it: a heart
    // whose save failed is kept here and sent again, never dropped by the next load
    if (stateOn()) accountChanged("heart:" + id, true);
    paintHearts(document);
  }
  // every heart of that id on the page follows the list; the note under the open role too
  function paintHearts(root) {
    root.querySelectorAll("[data-heart]").forEach(b => { const had = b === document.activeElement, fresh = document.createElement("span"); fresh.innerHTML = heartHtml(b.dataset.heart, { label: b.dataset.label, save: b.classList.contains("heart-save") }); const nb = fresh.firstElementChild; b.replaceWith(nb); if (had) nb.focus(); });
    root.querySelectorAll("[data-heart-note]").forEach(p => { p.innerHTML = heartNote(p.dataset.heartNote); p.hidden = !p.innerHTML; });
    wireHearts(root, true);
  }
  function wireHearts(root, repaint) {
    root.querySelectorAll("[data-heart]").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); toggleHeart(b.dataset.heart); });
    if (!repaint && root.querySelector("[data-heart]") && window.Capture) Capture.cta("heart", "shown", { role_id: state.roleId });
  }
  // a role row with its heart beside it (the heart is no part of the row's link)
  const heartRow = (id, label, rowHtml) => `<div class="rw">${rowHtml}${heartHtml(id, { label })}</div>`;
  const hashOf = r => r.hash ? Promise.resolve(r.hash) : State.hash(r.text).then(h => { if (h && state.resume === r) { r.hash = h; store.set("resume", r); } return h; });
  const syncProfile = () => { if (stateOn()) accountChanged("you"); };   // the answers and the résumé's hash, a moment later
  async function saveReadFor(m, r) {
    if (!stateOn() || !m || !m.r || !r) return;
    try {
      const h = await hashOf(r); if (!h || state.resume !== r) return;
      const { skills, gaps } = State.readRows(m.r);
      const s = await Auth.session(); if (!s) return;
      await State.saveRead(s, { resume_hash: h, role_id: m.roleId, band: m.band, skills, gaps, inferred: r.inferred || [] });
      syncProfile();
    } catch (e) { console.error(e); }
  }
  // ---------- the account (accounts for everyone, 2026-12-02; web/state.js, pipeline/sql/2026-12-02_accounts.sql) ----------
  // With CONFIG.ACCOUNTS_ENABLED on, the account keeps what a person does (About you, the hearts, the reads, the
  // résumé's text, the open flow's answers and projects, the step ticks, the guide's seen screens, the preferences),
  // and this browser's copy is a cache of it, marked with the uid it belongs to (account.uid).
  //   The first sign-in on a browser that holds anything (no account.uid): State.merge carries this browser's copy up
  //   (its items win where set; hearts, guide.seen and prefs are unions), and only once every upload went through are
  //   the anonymous copies cleared and the merged copy written back as this account's cache. A failed upload leaves
  //   everything as it was, and the next page load tries again.
  //   A browser that holds this account's cache: the account wins whole (another device may have changed it); an item
  //   changed here while the load was in flight keeps this browser's value and goes up after.
  //   Another person's cache (account.uid differs), and every sign-out: the account's keys and the other personal ones
  //   (PERSONAL_KEYS) are cleared first, so nobody sees the previous person's.
  //   An offline or refused load changes nothing here. Every change after goes up a moment later (accountChanged).
  const rawGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const rawPut = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  const rawDrop = k => { try { localStorage.removeItem(k); } catch { } };
  const STEPS_PREFIX = "map.steps.";
  const stepKeys = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(STEPS_PREFIX)) out.push(k); } } catch { } return out; };
  const accountOwner = () => { try { return localStorage.getItem(ACCOUNT_UID_KEY); } catch { return null; } };
  // An item as the account hands it back, through the same reader the browser's own copy goes through: the flow and
  // the tree pass through Routes.OpenFlow.migrate and migrateTree, exactly as the localStorage copies do where they are
  // read, so an account's copy in an older shape keeps what is valid.
  const accountItem = (item, v) => item === "flow" ? (v && typeof v === "object" ? Routes.OpenFlow.migrate(v).flow : null) : item === "tree" ? (v && typeof v === "object" ? Routes.OpenFlow.migrateTree(v).tree : null) : v;
  function localCopy() {
    const steps = {};
    for (const k of stepKeys()) { const v = rawGet(k); if (Array.isArray(v)) steps[k.slice(STEPS_PREFIX.length)] = v; }
    return { you: rawGet("you"), hearts: hearts(), resume: rawGet("resume"), flow: rawGet("open.flow"), tree: rawGet("open.tree"), guide: rawGet("guide.seen") || {}, steps, prefs: rawGet(PREFS_KEY) || {} };
  }
  function writeLocal(m) {
    rawPut("you", m.you); rawPut("hearts", m.hearts && m.hearts.length ? m.hearts : null); rawPut("resume", m.resume);
    rawPut("open.flow", accountItem("flow", m.flow)); rawPut("open.tree", accountItem("tree", m.tree));
    rawPut("guide.seen", m.guide && Object.keys(m.guide).length ? m.guide : null); rawPut(PREFS_KEY, m.prefs && Object.keys(m.prefs).length ? m.prefs : null);
    for (const k of stepKeys()) rawDrop(k);
    for (const [id, v] of Object.entries(m.steps || {})) rawPut(STEPS_PREFIX + id, v);
  }
  // The dirty list (account.dirty): the items changed here that the account has not taken yet, kept across a reload so
  // a change made on bad Wi-Fi is never lost to the next load. An item is "you", "resume", "flow", "tree", "guide",
  // "steps", "prefs" or "heart:<role id>" (that heart as this browser holds it, on or off). Written when an item
  // changes, cleared item by item when its save answers true; `dirtySeq` holds the change count so a change made while
  // its save was in flight stays dirty.
  const DIRTY_KEY = "account.dirty";
  const dirtyList = () => { const v = rawGet(DIRTY_KEY); return Array.isArray(v) ? v.filter(x => typeof x === "string") : []; };
  const dirtySeq = {};
  function markDirty(item) { dirtySeq[item] = (dirtySeq[item] || 0) + 1; const d = dirtyList(); if (!d.includes(item)) rawPut(DIRTY_KEY, [...d, item]); }
  function cleanDirty(item) { const d = dirtyList().filter(x => x !== item); rawPut(DIRTY_KEY, d.length ? d : null); }
  // Find jobs' marks not yet through (2026-12-02, jobsScreen): { uid, ops }, kept like the dirty list. A sign-out with
  // some still unsent keeps them (clearLocal's keepUnsent) for the same uid's next sign-in; another uid's sign-in
  // clears them (clearLocal(true) in syncAccount), and no other uid ever reads them (pendingOps checks the uid).
  const TRACK_PENDING_KEY = "jobs.marks.pending";
  const trackUnsent = () => { const p = rawGet(TRACK_PENDING_KEY); return !!(p && p.ops && typeof p.ops === "object" && Object.keys(p.ops).length); };
  // this browser's value of every dirty item laid over `m` (the account's copy in cache mode)
  function keepDirty(m) {
    const here = localCopy();
    for (const k of dirtyList()) {
      if (k.startsWith("heart:")) { const id = k.slice(6), on = here.hearts.includes(id); m.hearts = on ? [...new Set([...(m.hearts || []), id])] : (m.hearts || []).filter(x => x !== id); }
      else if (k in here) m[k] = here[k];
    }
    return m;
  }
  // the copies the account keeps (after their upload, or at sign-out), and with `all` every personal key too. A
  // sign-out with unsent changes passes `keepUnsent`: the account's copy, its uid mark and the dirty list stay (the same
  // uid's next sign-in sends them; another uid's clears them first), the other personal keys go.
  function clearLocal(all, keepUnsent) {
    if (!keepUnsent) {
      for (const k of SYNCED_KEYS) rawDrop(k);
      for (const k of stepKeys()) rawDrop(k);
    }
    if (!all) return;
    for (const k of PERSONAL_KEYS) rawDrop(k);
    openGen++;   // a thread's build under way stores nothing after this
    if (chatCtl) chatCtl.forget();   // open.thread went with them: the thread in memory too
    dropExtrasReads();   // open.extras.items went with them: a read still running adds nothing back
    if (!keepUnsent) { rawDrop(ACCOUNT_UID_KEY); rawDrop(DIRTY_KEY); rawDrop(TRACK_PENDING_KEY); }
    try { sessionStorage.removeItem("quests.extras"); } catch { }
    if (window.Infer) Infer.forget();
  }
  // what the screens hold in memory, read again from this browser's copy
  function reloadMemory() {
    state.you = store.get("you"); state.resume = store.get("resume");
    Atlas.useInferred(state.resume ? state.resume.text : null, (state.resume && state.resume.inferred) || []);
    state.rough = null; state.match = null; state.fit = null; matchCache.clear(); for (const k of Object.keys(gapsCache)) delete gapsCache[k];
    openHeld = null; wiz = null; mapHeld = null; mapUi = null;   // (trackHeld is the uid's own: trackOpen checks it)
  }
  let syncing = null, syncedUid = null, pushTimer = null;
  // Find jobs' marks held for this page load and person (trackOpen, by the Find jobs screen): { uid, marks, since, visitP }
  let trackHeld = null;
  // one sync at a time; resolves true when the copy here changed (the screen draws again), false otherwise
  function syncAccount() {
    if (!accountsOn() || !window.State) return Promise.resolve(false);
    return syncing ||= (async () => {
      const s = await Auth.session(); if (!s) return false;
      let owner = accountOwner();
      if (owner && owner !== s.uid) { clearLocal(true); reloadMemory(); owner = null; }   // another person's copy
      const remote = await State.load(s);
      if (!remote) return false;   // offline or refused: this browser's copy stays as it is
      const cache = owner === s.uid, before = JSON.stringify(localCopy());
      const m = State.merge(cache ? {} : localCopy(), remote, { cache });
      if (cache) keepDirty(m);   // what changed here and has not reached the account keeps this browser's value
      else {
        const up = m.up, hash = ((m.resume || {}).hash) || null;
        const ups = [];
        if (up.you) ups.push(State.saveProfile(s, up.you, { resume_hash: hash }));
        for (const id of up.hearts) ups.push(State.heart(s, id, true));
        if (up.resume) ups.push(State.saveResume(s, up.resume));
        for (const k of ["flow", "tree", "guide", "steps", "prefs"]) if (up[k]) ups.push(State.saveItem(s, k, up[k]));
        const done = await Promise.all(ups);
        if (!done.every(Boolean)) return false;   // the anonymous copy stays; the next load carries it up again
        clearLocal(false);   // the anonymous copies, now that the account holds them
        rawDrop(DIRTY_KEY);   // all of it went up with the merge
      }
      writeLocal(m);
      try { localStorage.setItem(ACCOUNT_UID_KEY, s.uid); } catch { }
      syncedUid = s.uid;
      const changed = JSON.stringify(localCopy()) !== before;
      if (changed) reloadMemory();   // a screen mid-draw keeps its objects when nothing changed
      if (dirtyList().length) { clearTimeout(pushTimer); pushTimer = setTimeout(pushAccount, 50); }
      if (trackOn() && trackUnsent()) trackResume().catch(e => console.error(e));   // Find jobs' marks left unsent last time
      return changed;
    })().catch(e => { console.error(e); return false; }).finally(() => { syncing = null; });
  }
  // a key the account keeps changed here: it is marked dirty at once and goes up a moment later (several changes, one
  // request per item); `now` sends without the wait (a heart)
  function accountChanged(item, now) {
    try { if (!accountsOn() || !window.State || !Auth.stored()) return; } catch { return; }
    markDirty(item); clearTimeout(pushTimer); pushTimer = setTimeout(pushAccount, now ? 0 : 600);
  }
  // Every dirty item, with a fresh token; an item leaves the list only when its save answered true and it did not
  // change again meanwhile. Resolves true when nothing is left dirty.
  async function pushAccount() {
    clearTimeout(pushTimer);
    if (syncing) { await syncing; }
    const s = await Auth.session(); if (!s) return false;
    if (syncedUid !== s.uid) { await syncAccount(); return !dirtyList().length; }   // the first sync carries this browser's copy up whole
    const items = dirtyList(); if (!items.length) return true;
    const seq = Object.fromEntries(items.map(i => [i, dirtySeq[i] || 0])), c = localCopy();
    const save = i => i === "you" ? State.saveProfile(s, c.you, { resume_hash: (c.resume || {}).hash || null })
      : i === "resume" ? State.saveResume(s, c.resume)
      : i.startsWith("heart:") ? State.heart(s, i.slice(6), c.hearts.includes(i.slice(6)))
      : State.saveItem(s, i, c[i]);
    const done = await Promise.all(items.map(i => Promise.resolve().then(() => save(i)).catch(e => { console.error(e); return false; })));
    items.forEach((i, n) => { if (done[n] === true && (dirtySeq[i] || 0) === seq[i]) cleanDirty(i); });
    return !dirtyList().length;
  }
  window.addEventListener("gradbuddy:stored", e => { if (e.detail === "guide.seen") accountChanged("guide"); });
  // A small preference kept with the account (for "the Explore careers level choice" and the like): this browser's copy
  // at once, the account's with a session. Keys as web/state.js PREF_RE takes them ("explore.level").
  const pref = key => { const p = store.get(PREFS_KEY); return p && typeof p === "object" && Object.hasOwn(p, key) ? p[key] : null; };
  function setPref(key, value) {
    if (!window.State || !State.PREF_RE.test(String(key || ""))) return false;
    const p = { ...(store.get(PREFS_KEY) || {}) };
    if (value == null) delete p[key]; else p[key] = value;
    store.set(PREFS_KEY, Object.keys(p).length ? p : null);
    return true;
  }
  window.Prefs = { get: pref, set: setPref };
  // Sign out, from the top bar or the map: the session goes, and with accounts on every copy of the person's too
  // With accounts on it first sends what is still dirty (one push, at most three seconds). If something is left unsent
  // the person still signs out, but this browser keeps the account's copy, its uid mark and the dirty list, so the same
  // person's next sign-in sends them; another person's sign-in clears them first (syncAccount). Every screen is the
  // sign-in meanwhile, so nothing of it shows.
  const FLUSH_MS = 3000;
  async function signOutAll() {
    mapHeld = null; mapUi = null;
    clearTimeout(pushTimer);
    // Find jobs' marks not yet through (jobs.marks.pending) count as unsent too: they go up in the same three seconds,
    // and what is left stays with its uid for that person's next sign-in (trackResume), as the dirty list does
    const flushes = [];
    if (accountsOn() && dirtyList().length) flushes.push(pushAccount().catch(() => false));
    if (trackOn() && trackUnsent()) flushes.push(trackResume().catch(() => false));
    if (flushes.length) await Promise.race([Promise.all(flushes), new Promise(r => setTimeout(() => r(false), FLUSH_MS))]);
    clearTimeout(pushTimer);
    const unsent = dirtyList().length > 0 || trackUnsent();
    trackHeld = null;
    await Auth.signOut();
    if (accountsOn()) { clearLocal(true, unsent); syncedUid = null; reloadMemory(); }
  }
  let restoredOnce = false;   // the page load's restore runs from route(), once every definition below exists
  const waitCtx = () => ({ role_id: state.roleId, program: (state.you || {}).where, fields: (state.you || {}).fields || [] });
  // a posting link (decision 8 of the pass: visible on the fit screen and the rail's gap rows for a person with a resume)
  document.addEventListener("click", e => { const a = e.target.closest("[data-posting]"); if (a) track("posting_link", { role_id: a.dataset.posting }); });
  // the ways onward (the audit of 2026-12-02): one call to action per link, its click (job_fit, job_project, job_people
  // from a posting; role_jobs from a role page), with the role and no text, so the jobs-first decision has numbers
  document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[data-onward]"); if (a && window.Capture) Capture.cta(a.dataset.onward, "click", { role_id: a.dataset.role || null }); });
  const LEVEL_OPT = { entry: "associate", mid: "mid", senior: "senior", lead: "lead" };
  // what the Spring 2027 screens (classes.js) draw with; gapsFor hands them the person's gaps for a role (step 3 of the
  // demand-gen pass): the fit on screen when it is this role's, else the matcher at the default level, cached per role;
  // applyBox, applyLine and wireApply draw the intake box at the picker's foot (v18 step 1, the intake since v19 B5);
  // resumeForm, wireResume and hasResume let the picker hold the shell's resume form when none is on file (v19 B3, C1)
  const shellCtx = { crumbs, page, showAside, gapsFor: roleId => gapsFor(roleId), applyBox: (what, opts) => applyBox(what, opts), applyLine: label => Intake.gapsLine(label), wireApply: (el, redraw) => wireWait(el, redraw), resumeForm: () => resumeForm(), wireResume: after => wireResumeForm(after), hasResume: () => !!state.resume, flag: () => campusGate().flag };
  // what the door kept, in this browser only: the email, the program group, and that the door was seen once
  // the door's answers; with a session (the code sign-in, 2026-11-05) the verified address wins over the typed one
  const doorKept = () => { try { const s = accountsOn() ? Auth.stored() : null; return { email: (s && s.email) || localStorage.getItem("door.email") || "", where: localStorage.getItem("door.where") || "", seen: localStorage.getItem("door.seen") === "1" }; } catch { return { email: "", where: "", seen: false }; } };
  // The campus gate (2026-11-04): the door's email read for its flag (Door.campus, web/config.js CAMPUS_DOMAINS) and
  // whether that flag has a listed campus with a loaded roster (Door.opens over Catalog.campuses(), which honors
  // `enabled_by`). The campus list loads once before the first route draws (route() waits for it), so the top bar,
  // home, the routes and Networking read it synchronously. { flag, open, campus: the roster's campus entry or null }
  let CAMPUSES = null;
  const campusesP = Promise.resolve(window.Catalog ? Catalog.campuses() : []).catch(e => { console.error(e); return []; }).then(l => (CAMPUSES = l || []));
  const campusGate = () => { const email = doorKept().email, flag = Door.campus(email), campus = Door.rosterOf(flag, CAMPUSES || []); return { flag, open: !!campus, campus }; };
  // The four verbs in the top bar (v19 B2), drawn on every route: the current one marked, Find classes only when the
  // email on file opens a roster (Door.opens); for any other visitor it is not there at all. The brand goes home. A screen the verbs will absorb (Explore, a field, a role,
  // its fit and course screens) marks Explore careers; an event screen marks Networking; the classes screens Find classes.
  // (Routes.Crumbs.SECTION_OF; the crumbs move the mark when the screen came from another section, markVerb)
  // Build skills (#/map, decision K of 2026-11-10) follows Explore careers for every visitor (buildBar, 2026-11-11: an
  // invited person with no session saw no door at all); a click with no session lands on the sign-in, which says the
  // section opens by invite and how to ask for one. Home draws the same entry as a card (Door.withBuild).
  function topBar(name) {
    const el = $("#verbs"); if (!el) return;
    frontLook(name); askChrome(name);
    // the front door (CONFIG.FRONT_DOOR_ENABLED, 2026-12-04): its own items and More (frontBar); with SIDE_MENU_ENABLED
    // the side menu holds them instead (frontSide), on every screen but the door, which keeps the bar
    if (frontDoorOn()) {
      const none = accountsOn() && !Auth.stored(), side = sideMenuOn() && !none && Routes.FrontMenu.shown(name);
      el.innerHTML = (none || side ? "" : frontBar()) + whoHtml(name);   // no section yet with accounts on and no session, as below
      frontSide(side, name); markVerb(null); topFoot(name); return;
    }
    // with accounts on and no session (the sign-in, About) no section is open yet, so the bar names none
    const verbs0 = accountsOn() && !Auth.stored() ? [] : Door.withBuild(Door.verbs(doorKept().email, {}, null, CAMPUSES || []).filter(v => v.open), buildBar());
    // Jobs first (CONFIG.JOBS_FIRST_ENABLED): three items, Browse jobs, Recommended for you and Classes; Projects and
    // Who to meet stay on home, the job page and the role page (Routes.JobsFirst.bar)
    const verbs = jobsFirstOn() ? Routes.JobsFirst.bar(verbs0) : verbs0;
    // a label with a short form (Copy.common.barShort) keeps the long one as its text and its name, and carries the short
    // one in data-short, which a narrow bar shows in its place (style.css). Feedback and Show me around left the bar for
    // the footer (owner, 2026-12-02: not destinations)
    const short = k => (Copy.common.barShort || {})[k];
    el.innerHTML = verbs.map(v => { const long = Door.COPY.bar[v.key] || v.title, s = short(v.key); return s ? `<a class="toplink" href="${esc(v.href)}" data-verb="${esc(v.key)}" data-short="${esc(s)}" aria-label="${esc(long)}"><span class="bar-long">${esc(long)}</span></a>` : `<a class="toplink" href="${esc(v.href)}" data-verb="${esc(v.key)}">${esc(long)}</a>`; }).join("") + whoHtml(name);
    markVerb(Routes.Crumbs.SECTION_OF[name] || null);
    topFoot(name);
  }
  // The front door's look (step 4, 2026-12-04; the spec's 3.9), per route: body.fd-on whenever the front door is on
  // (the bar's robot head in place of the square mark, on every screen), body.fd-look on the front door's own screens
  // (FRONT_LOOK: the door, home and its gate card, the questions, the wait and the projects, About you), where links
  // are blue and Back is quiet (style.css, "the front door's color roles"). The flag off: neither class, nothing drawn.
  const FRONT_LOOK = new Set(["door", "home", "map", "you"]);
  function frontLook(name) {
    const on = frontDoorOn(), b = document.body.classList;
    b.toggle("fd-on", on); b.toggle("fd-look", on && FRONT_LOOK.has(name));
    b.toggle("uat-layout", uatLayoutOn() && FRONT_LOOK.has(name));   // the UAT layout pass (2026-12-06), on these screens only
    const brand = $("header.top .brand");
    if (on && brand && !brand.querySelector(".fd-brand-bot")) { const bot = document.createElement("span"); bot.className = "fd-brand-bot"; bot.innerHTML = robot(28, { head: true }); brand.prepend(bot); }
  }
  // what every bar shares: Sign out, and the footer's Feedback and Show me around
  function topFoot(name) {
    const el = $("#verbs"), out = el.querySelector("[data-signout]"); if (out) out.onclick = () => signOutNow();
    // Feedback shows on every screen, the door too (owner, 2026-12-05: the way to ask for one's data to be removed)
    const ff = $("#foot-feedback"); if (ff) ff.hidden = !feedbackOn();
    // with the side menu, "Show me around" is its item under More, not the footer's link (owner, 2026-12-04)
    const fg = $("#foot-guide"); if (fg) fg.hidden = !guideShown(name) || sideMenuOn();
  }
  // The front door's bar: Your projects (home), Jobs, Who to meet, and More (a <details>: Classes, Explore roles). The
  // mark follows the screen (FRONT_SECTION), not the crumbs' section. Escape or a press outside closes More.
  const FRONT_SECTION = { home: "projects", map: "projects", jobs: "jobs", job: "jobs", network: "network", event: "network", classes: "classes", professor: "classes", explore: "explore", field: "explore", role: "explore", fit: "explore", course: "explore", play: "explore" };
  function frontBar() {
    const B = Copy.map.front.bar, a = (k, href) => `<a class="toplink" href="${esc(href)}" data-verb="${k}">${esc(B[k])}</a>`;
    return `${a("projects", "#/home")}${a("jobs", "#/jobs")}${a("network", peopleHref(openTree()))}<details class="fd-more" id="fd-more"><summary class="toplink">${esc(B.more)}</summary><div class="fd-more-list">${a("classes", "#/classes")}${a("explore", "#/explore")}</div></details>`;
  }
  // Who to meet on the goal held here (Routes.FrontMenu.people): the role, and the company when question 1 named one;
  // home's "See people", the bar and the side menu all link to it
  const peopleHref = held => held ? Routes.FrontMenu.people((held.roles || [])[0] || held.map.role.id, held.company || "") : "#/network";
  document.addEventListener("click", e => { const m = document.querySelector("#fd-more[open]"); if (m && !m.contains(e.target)) m.open = false; });
  document.addEventListener("keydown", e => { const m = document.querySelector("#fd-more[open]"); if (e.key === "Escape" && m) { e.preventDefault(); m.open = false; m.querySelector("summary").focus(); } });
  // The side menu that folds (2026-12-04, CONFIG.SIDE_MENU_ENABLED with the front door; the spec's 3.6, "Home C"). The
  // bar's items (Routes.FrontMenu.ITEMS: three, then Classes and Explore roles under More) with an icon each, the
  // current one marked (FRONT_SECTION), a lock on a section that waits for the intake (the link goes where the bar's
  // goes: the gate catches it), and at the foot the goal with Change (frontGoal, as home shows it). The thin top bar
  // holds the menu button and the robot's head beside the name. At 1024 px and wider the menu sits beside the page,
  // open or folded to its icons (Routes.FrontMenu.open: open, folded on Browse jobs; a press of the button is kept in
  // this browser, localStorage "front.menu", one choice for Browse jobs and one for the rest). Under 1024 px it is
  // closed and the button opens it over the page, with a scrim: Escape, the scrim, its × or an item close it, and
  // focus goes back to the button. Nothing of it is drawn on the door, or with the flag off.
  const sideMenuOn = () => frontDoorOn() && !!(window.CONFIG || {}).SIDE_MENU_ENABLED;
  const SIDE_ICON = {
    projects: `<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>`,
    jobs: `<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>`,
    network: `<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>`,
    classes: `<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/>`,
    explore: `<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>`,
    menu: `<path d="M4 7h16M4 12h16M4 17h16"/>`,
    tips: `<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.2-2.4 3.8"/><path d="M12 17h.01"/>`,
  };
  const sideIcon = k => `<svg class="fd-side-i" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SIDE_ICON[k]}</svg>`;
  let side = null, sideName = null, sideOverlay = false;   // side: the menu's elements once built; sideOverlay: open over the page (under 1024 px)
  // the intake as one thread (CONFIG.CHAT_INTAKE_ENABLED): from the door's press until the projects are ready the menu is
  // folded (a press of its button opens it for this screen, kept nowhere) and Ask's button is hidden (chatSetHold)
  let chatHold = false, chatHoldOpen = false;
  const sideWide = () => window.innerWidth >= Routes.FrontMenu.WIDE;
  const sideKept = () => { try { return localStorage.getItem(Routes.FrontMenu.KEY); } catch { return null; } };
  function sideBuild() {
    if (side) return side;
    const S = Copy.map.front.side, brand = $("header.top .brand"), shell = $("#shell");
    const btn = document.createElement("button");
    btn.type = "button"; btn.id = "fd-menu-btn"; btn.className = "icon fd-menu-btn"; btn.setAttribute("aria-controls", "fd-side"); btn.innerHTML = sideIcon("menu");
    brand.before(btn);   // (the robot's head beside the name: frontLook, with the bar's)
    const nav = document.createElement("nav"); nav.id = "fd-side"; nav.className = "fd-side"; nav.setAttribute("aria-label", S.aria);
    shell.prepend(nav);
    const scrim = document.createElement("div"); scrim.className = "fd-side-scrim"; scrim.id = "fd-side-scrim"; scrim.hidden = true;
    document.body.append(scrim);
    btn.onclick = () => {
      if (!sideWide()) { if (sideOverlay) sideClose(); else sideOpen(); return; }
      const open = !document.body.classList.contains("fd-folded");
      if (chatHold) { chatHoldOpen = !open; sideApply(); return; }
      try { localStorage.setItem(Routes.FrontMenu.KEY, Routes.FrontMenu.keep(sideKept(), sideName, !open)); } catch { }
      sideApply();
    };
    scrim.onclick = () => sideClose();
    nav.addEventListener("click", e => { if (!sideOverlay) return; if (e.target.closest("a[href], .fd-side-x")) sideClose(); });
    // Escape closes the menu over the page; Tab stays inside it while it is open (it covers the page)
    nav.addEventListener("keydown", e => {
      if (!sideOverlay) return;
      if (e.key === "Escape") { e.preventDefault(); sideClose(); return; }
      if (e.key !== "Tab") return;
      const f = [...nav.querySelectorAll("a[href], button")].filter(x => x.offsetParent !== null); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    window.matchMedia(`(min-width: ${Routes.FrontMenu.WIDE}px)`).addEventListener("change", () => { sideOverlay = false; sideApply(); });
    return (side = { btn, nav, scrim });
  }
  function sideOpen() { sideOverlay = true; sideApply(); const a = side.nav.querySelector("a[href]"); if (a) a.focus(); }
  function sideClose() { if (!sideOverlay) return; sideOverlay = false; sideApply(); side.btn.focus(); }
  // the classes and the button's state for the width, the screen and the kept choice
  function sideApply() {
    if (!side) return;
    const S = Copy.map.front.side, wide = sideWide(), b = document.body.classList, on = b.contains("fd-sm");
    const open = on && (wide ? (chatHold ? chatHoldOpen : Routes.FrontMenu.open(window.innerWidth, sideName, Routes.FrontMenu.read(sideKept()))) : sideOverlay);
    if (wide || !on) sideOverlay = false;
    b.toggle("fd-folded", on && wide && !open);
    b.toggle("fd-side-open", on && !wide && sideOverlay);
    side.scrim.hidden = !(on && !wide && sideOverlay);
    side.btn.hidden = !on; side.nav.hidden = !on;
    side.btn.setAttribute("aria-expanded", String(!!open));
    side.btn.setAttribute("aria-label", wide ? (open ? S.fold : S.open) : (open ? S.close : S.open));
  }
  // per route: built once, drawn for the screen (its mark, its locks, the goal), or put away on the door
  function frontSide(show, name) {
    if (!show && !side) return;   // the flag off, or the door before any other screen: nothing is built
    sideBuild();
    sideName = name; sideOverlay = false;
    document.body.classList.toggle("fd-sm", show);
    if (show) {
      const S = Copy.map.front.side, B = Copy.map.front.bar, H = Copy.map.front.home, D = Copy.map.front.door;
      const held = openTree();
      const items = Routes.FrontMenu.items(frontDone(), FRONT_SECTION[name] || null).map(i => i.key === "network" ? { ...i, href: peopleHref(held) } : i);
      const link = i => `<a class="fd-side-link${i.current ? " on" : ""}" href="${esc(i.href)}" data-side="${i.key}" title="${esc(B[i.key])}"${i.current ? ' aria-current="page"' : ""}${i.locked ? " data-locked" : ""}>${sideIcon(i.key)}<span class="fd-side-t">${esc(B[i.key])}</span>${i.locked ? `${lockIcon}<span class="sr-only">${esc(chatIntakeOn() ? S.lockedChat : S.locked)}</span>` : ""}</a>`;
      // "Show me around" under More (owner, 2026-12-04: with the front door no tip opens by itself): the screen's tips,
      // on a screen that has them (guideShown); on one without, the item is not drawn
      const tips = guideShown(name) ? `<button type="button" class="fd-side-link fd-side-tips" id="fd-side-guide" title="${esc(Copy.guide.relaunchAria)}">${sideIcon("tips")}<span class="fd-side-t">${esc(Copy.guide.relaunch)}</span></button>` : "";
      side.nav.innerHTML = `<div class="fd-side-head"><button type="button" class="close fd-side-x" aria-label="${esc(S.close)}">×</button></div>
        <div class="fd-side-list">${items.filter(i => !i.more).map(link).join("")}</div>
        <div class="fd-side-list fd-side-more"><span class="fd-side-h small muted">${esc(B.more)}</span>${items.filter(i => i.more).map(link).join("")}${tips}</div>
        <div class="fd-side-goal"><span class="small muted">${esc(H.goalAria)}</span><div id="fd-side-goal-body"></div></div>`;
      sideGoal();
      const g = side.nav.querySelector("#fd-side-guide");
      if (g) g.onclick = () => { if (sideOverlay) sideClose(); Guide.relaunch(screenNow, guideCtx()); };
    }
    sideApply();
  }
  // the menu's foot: the goal as home shows it once the intake is done; during it, the role picked on question 1 and
  // the company, from the answers kept so far (open.flow; owner, 2026-12-04: not "You have not picked a goal yet" once
  // a role is picked), with Change; before a role, that line and the way in. The role's own name comes from the index
  // (the product set's roles once its file is read), so the foot is filled when the index answers. openForm calls this
  // after each answer it keeps, so a pick on question 1 shows at once.
  function sideGoal() {
    const el = side && side.nav.querySelector("#fd-side-goal-body"); if (!el) return;
    const S = Copy.map.front.side, H = Copy.map.front.home, D = Copy.map.front.door, held = openTree();
    if (held) { el.innerHTML = frontGoal(held, "fd-side-goal"); return; }
    const flow = store.get(OPEN_FLOW_KEY), roleId = flow && Array.isArray(flow.roles) && typeof flow.roles[0] === "string" ? flow.roles[0] : "";
    const none = () => { el.innerHTML = `<p class="small m-0">${esc(S.noGoal)}</p><a class="small" href="#/map" id="fd-side-start">${esc(D.start)}</a>`; };
    if (!roleId) { none(); return; }
    const company = typeof flow.company === "string" ? flow.company : "";
    const put = label => {
      if (!label || el !== (side && side.nav.querySelector("#fd-side-goal-body"))) return;
      el.innerHTML = `<p class="fd-goal" id="fd-side-goal" role="group" aria-label="${esc(H.goalAria)}">${[label, company].filter(Boolean).map(c => `<span class="fd-chip">${esc(c)}</span>`).join("")}<a href="#/map/find/roles" id="fd-side-goal-change"${answersOn() ? ` data-answers=""` : ""}>${esc(H.change)}</a></p>`;
    };
    const labelIn = ix => ((ix && ix.roles && ix.roles[roleId]) || {}).label || "";
    el.dataset.role = roleId;
    Atlas.index().then(ix => labelIn(ix) || (roleId.startsWith(Atlas.productKey("")) ? Atlas.product().then(() => labelIn(ix)) : "")).then(l => { if (el.dataset.role === roleId) { if (l) put(l); else none(); } }).catch(e => { console.error(e); none(); });
  }
  function markVerb(on) {
    if (frontDoorOn()) on = FRONT_SECTION[screenNow] || null;
    for (const a of document.querySelectorAll("#verbs a.toplink[data-verb]")) { const is = a.dataset.verb === on; a.classList.toggle("on", is); if (is) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  }
  // the signed-in address and Sign out at the bar's end, or Sign in; nothing when accounts are off (the map's own
  // sign-in stays on its screens)
  function whoHtml(name) {
    if (!accountsOn()) return "";
    const S = Copy.signin, s = Auth.stored();
    if (s) return `<span class="who" title="${esc(s.email || "")}">${esc(s.email || S.signedIn)}<button type="button" class="linkish link" data-signout>${esc(S.signOut)}</button></span>`;
    return name === "signin" || name === "door" ? "" : `<span class="who"><a class="toplink" href="${esc(Gate.signinHash(location.hash))}">${esc(S.signIn)}</a></span>`;
  }
  async function signOutNow() { await signOutAll(); if (Routes.parseRoute(location.hash).name === "map") location.hash = "#/skills"; else route(); }
  // the Tally forms on screen (web/doors.js handles): dropped when the route changes, so no clock or listener outlives
  // its screen
  const mounts = new Set();
  const unmount = all => { for (const h of mounts) if (all || !(h.el && h.el.isConnected)) { h.destroy(); mounts.delete(h); } };
  // The theme the Tally forms take (2026-11-01): the page's override, else the device's (Doors.themeOf). CONFIG.TALLY
  // holds a light and a dark form per kind, since a Tally theme is per form; mountForm mounts the one for the theme in
  // effect and keeps its options, and a theme change (the toggle, or the device's while the toggle says system) mounts
  // every form on screen again when the new theme has another form. A box that fell back to the native form stays:
  // the native form follows the theme by CSS.
  const formTheme = () => window.Doors ? Doors.themeOf() : "light";
  function mountForm(slot, kind, opts) {
    const h = Doors.mount(slot, kind, { ...opts, theme: formTheme() });
    mounts.add(Object.assign(h, { el: slot, opts }));
    return h;
  }
  function remountForms() {
    if (!window.Doors) return;
    const t = formTheme();
    for (const h of [...mounts]) {
      if (h.native || !h.opts || !(h.el && h.el.isConnected) || h.theme === t || Doors.formIdFor(h.kind, null, t) === h.formId) continue;
      h.destroy(); mounts.delete(h); mountForm(h.el, h.kind, h.opts);
    }
  }
  try { const mq = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)"); if (mq) { if (mq.addEventListener) mq.addEventListener("change", remountForms); else if (mq.addListener) mq.addListener(remountForms); } } catch { }
  // the door's Tally return (#/home?email=…&where=…) passes the door: it is the door's own answer coming back
  const returned = hash => !!(window.Doors && Routes.parseRoute(hash).name === "home" && (Doors.returnQuery(hash).email || Doors.returnQuery(hash).where));
  // the apprentice maps (CONFIG.MAPS_ENABLED, web/auth.js): the one private thing on the site
  const mapsOn = () => !!((window.CONFIG || {}).MAPS_ENABLED && window.Auth);
  // the visitor journey's sign-in for everyone (step 2, 2026-11-05): email plus a six-digit code, asked at the first
  // personal act (the résumé read), the door's own form instead of Tally's
  const accountsOn = () => !!((window.CONFIG || {}).ACCOUNTS_ENABLED && window.Auth);
  // Jobs first (2026-12-02): a job's own page, the role page's block of three ways onward, the top bar of three items
  const jobsFirstOn = () => !!(window.CONFIG || {}).JOBS_FIRST_ENABLED;
  // ---------- feedback (the visitor journey, step 6, 2026-11-05; web/feedback.js, pipeline/sql/2026-11-05_feedback.sql) ----------
  // A persistent Feedback link in the footer (the top bar's went on 2026-12-02) opens a small sheet: the sentence (at most 500
  // characters), an email only if wanted (empty; the address of the session or the door is one press away, "Use …",
  // owner's decision 4a of 2026-11-06), Send; no privacy line (About says what we keep, 2026-12-05); an address that is not an email stops
  // Send with one line. The prompt opens the same
  // sheet once per browser after twelve meaningful actions or six minutes of visible time, never on the door or the
  // sign-in nor within a minute of signing in; shown counts as asked; again after thirty days with new actions; and
  // once more at the first tree opened (Feedback.due is the rule, pure and tested). The funnel reads the link as the
  // call to action `feedback` and the prompt as `feedback_prompt`. Nothing draws with CONFIG.FEEDBACK_ENABLED off.
  const feedbackOn = () => !!((window.CONFIG || {}).FEEDBACK_ENABLED && window.Feedback);
  const FB = Copy.feedback;
  let fbOpen = false;
  function openFeedback(opts) {
    if (!feedbackOn() || fbOpen) return;
    const o = opts || {}, prompted = !!o.prompted, id = prompted ? "feedback_prompt" : "feedback";
    const screen = Routes.parseRoute(location.hash).name, sess = window.Auth ? Auth.stored() : null;
    const onFile = Feedback.offer("", o.email || (sess && sess.email) || doorKept().email || "");
    const lead = o.lead || (o.why === "tree" ? FB.treeLead : prompted ? FB.promptLead : FB.lead);
    fbOpen = true;
    // the control that opened the sheet gets focus back when it closes, whatever closes it (C-10); a prompt opened by
    // the timer has none, so focus goes to the Feedback link in the footer
    const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    // a native <dialog>, shown modal: the browser makes the page behind it inert, draws the scrim (::backdrop) and
    // closes it on Escape
    const wrap = document.createElement("div");
    wrap.innerHTML = `<dialog class="fb-box" aria-labelledby="fb-h" id="fb-box">
      <div class="fb-h"><h2 id="fb-h">${esc(FB.heading)}</h2>${UI.close(FB.close, { id: "fb-close" })}</div>
      <p class="m-0 small muted">${esc(lead)}</p>
      <label class="fb-lab"><textarea id="fb-text" maxlength="${Feedback.LIMITS.text}" placeholder="${esc(FB.placeholder)}" aria-label="${esc(FB.heading)}"></textarea><span id="fb-count">${esc(fill(FB.count, { n: 0, max: Feedback.LIMITS.text }))}</span></label>
      <label class="fb-lab">${esc(FB.emailLabel)}<input type="email" id="fb-email" maxlength="${Feedback.LIMITS.email}" value="" autocomplete="email"></label>
      ${onFile ? `<p class="fb-use"><button type="button" class="linkish link" id="fb-use">${esc(fill(FB.useEmail, { email: onFile }))}</button></p>` : ""}
      ${linkedinUrl() ? `<p class="m-0 small fb-connect"><a href="${esc(linkedinUrl())}" target="_blank" rel="noopener" id="fb-connect">${esc(FB.connect)}</a></p>` : ""}
      <div class="fb-f"><button type="button" class="btn quiet" id="fb-later">${esc(FB.notNow)}</button><button type="button" class="btn primary" id="fb-send">${esc(FB.send)}</button></div>
      <p class="small fb-out" id="fb-out" aria-live="polite"></p>
    </dialog>`;
    document.body.appendChild(wrap);
    const box = wrap.querySelector("#fb-box");
    const close = () => {
      if (!fbOpen) return;
      fbOpen = false; wrap.remove();
      const back = opener && opener.isConnected ? opener : document.querySelector("#foot-feedback");
      if (back) back.focus();
    };
    // Tab and Shift+Tab go round the sheet's own controls (a modal dialog alone lets Tab out to the browser's bar);
    // Escape is the dialog's own (its close event); a press on the scrim, outside the box, closes it too
    box.addEventListener("keydown", e => { if (e.key === "Tab") trapTab(box, e); });
    box.addEventListener("close", close);
    box.addEventListener("click", e => { if (e.target !== box) return; const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); });
    for (const sel of ["#fb-close", "#fb-later"]) wrap.querySelector(sel).onclick = close;
    if (box.showModal) box.showModal(); else box.setAttribute("open", "");
    const ta = wrap.querySelector("#fb-text"), out = wrap.querySelector("#fb-out"), btn = wrap.querySelector("#fb-send"), em = wrap.querySelector("#fb-email");
    const use = wrap.querySelector("#fb-use");
    // a bad address marks the field invalid and points it at the line that says why; typing or "Use …" clears both
    const emailFine = () => { em.removeAttribute("aria-invalid"); em.removeAttribute("aria-describedby"); };
    em.addEventListener("input", emailFine);
    if (use) use.onclick = () => { em.value = onFile; use.parentElement.hidden = true; out.textContent = ""; emailFine(); em.focus(); };
    ta.oninput = () => { wrap.querySelector("#fb-count").textContent = fill(FB.count, { n: ta.value.length, max: Feedback.LIMITS.text }); };
    btn.onclick = async () => {
      const text = ta.value.trim();
      if (!text) { out.textContent = FB.empty; ta.focus(); return; }
      if (!Feedback.emailOk(em.value)) { out.textContent = FB.badEmail; em.setAttribute("aria-invalid", "true"); em.setAttribute("aria-describedby", "fb-out"); em.focus(); return; }
      if (window.Capture) Capture.cta(id, "click", { role_id: state.roleId });
      btn.disabled = true; out.textContent = FB.sending;
      const ok = await Feedback.send({ text, email: em.value, screen, prompted, session: window.Capture ? Capture.session() : null, visitor: window.Capture ? Capture.visitor() : null, user_id: sess ? sess.uid : null });
      if (!ok) { out.textContent = FB.failed; btn.disabled = false; return; }
      if (window.Capture) Capture.cta(id, "done", { role_id: state.roleId });
      out.textContent = FB.thanks; ta.value = ""; ta.disabled = true; btn.hidden = true; const later = wrap.querySelector("#fb-later"); later.textContent = FB.close; later.focus();
      setTimeout(() => { if (fbOpen) close(); }, 2500);
    };
    ta.focus();
    if (window.Capture) Capture.cta(id, "shown", { role_id: state.roleId });
  }
  // the resume on file in one line: the typed lines of question 2 say so in their own words, a file by its name
  const onFileLine = (tpl, r) => Routes.OpenFlow.typedResume(r) ? Copy.map.front.resume.onFileTyped : fill(tpl, { name: r.name });
  // the prompt: checked when a screen draws and every thirty seconds while the page is visible; the tree's own at the
  // first self-serve map drawn (treeOpened). A check held back (the questions or Tune, the wait, the focus in a text
  // field: Feedback.due) is not asked; a held tree check stays pending while the map is on screen.
  let treePending = false;
  function maybePrompt(name, opts) {
    if (!feedbackOn() || fbOpen || !window.Capture) return false;
    if (Feedback.promptOn && !Feedback.promptOn()) return false;   // CONFIG.FEEDBACK_PROMPT_ENABLED off: never on its own, never marked
    if (window.Guide && Guide.isOpen()) return false;   // the prompt never lands on a tip
    const o = opts || {}, now = Date.now();
    if (o.treeOpened) treePending = true;
    const d = Feedback.due({ now, screen: name, hash: location.hash, waiting: !!document.querySelector("#fd-wait, #pj-rw"), typing: Feedback.typingIn(document.activeElement), actions: Capture.actions(), visibleMs: Capture.visible(), signedInAt: Feedback.signedInAt(), asked: Feedback.asked(), treeOpened: treePending && name === "map", treeAsked: Feedback.treeAsked() });
    if (!d.due) return false;
    if (d.why === "tree") { Feedback.markTreeAsked(); treePending = false; } else Feedback.markAsked(now, Capture.actions());
    openFeedback({ prompted: true, why: d.why });
    return true;
  }
  setInterval(() => { if (document.visibilityState === "visible") maybePrompt(Routes.parseRoute(location.hash).name); }, 30000);
  // ---------- the guide (the usability pass of 2026-11-06; web/guide.js) ----------
  // A screen's tips on its first visit (route() calls Guide.after once the screen has drawn; while a run is due or open
  // the feedback prompt waits), and "Show me around" beside Feedback in the footer (out of the top bar, 2026-12-02), which replays the
  // screen's tips. Shown only with CONFIG.GUIDE_ENABLED and on a screen with tips (never the door).
  const guideOn = () => !!((window.CONFIG || {}).GUIDE_ENABLED && window.Guide);
  const guideShown = name => guideOn() && name !== "door" && Guide.has(name) && !(frontDoorOn() && name === "home");   // the front door's home: no tips
  // with the front door no tip opens by itself, on any screen, at a first visit or a new version (owner, 2026-12-04;
  // the door and home first, spec 3.1 and the session of 2026-12-03): busy, so Guide.after starts nothing. "Show me
  // around" (Guide.relaunch, which busy does not stop) opens a screen's tips: the side menu's item under More, else
  // the footer's link
  const guideCtx = () => ({ campus: campusGate().open, resume: !!state.resume, signedIn: !!(window.Auth && Auth.stored()), config: window.CONFIG, busy: fbOpen || askIsOpen() || !!document.querySelector("#drawer") || frontDoorOn() });
  const noteSignedIn = () => { if (window.Feedback) Feedback.signedIn(Date.now()); linkEmail((window.Auth && Auth.stored() || {}).email); };
  const signinHref = () => accountsOn() ? Gate.signinHash(location.hash) : `#/signin?next=${encodeURIComponent(location.hash || "#/home")}`;
  const toHash = h => location.replace(location.pathname + location.search + h);   // replaced, not pushed: Back leaves as it came
  let screenNow = null;   // the screen route() drew last (the door's chrome reads it)
  let bouncedFrom = null; // the roster screen route() just sent home (Door.reach): home says why, once
  // Back and Forward come back to where the person was (2026-12-03: page() starts every draw at the top, so Back from
  // a posting's role landed at the top of Browse jobs). Each history entry is stamped once (history.state.sk; a new
  // entry has none), the window's scroll is kept per stamp, and route() puts it back once the screen has drawn, on
  // the screens of RESTORES. An entry met for the first time starts at the top, as before; so does a reloaded page
  // (the stamps carry the load's own prefix, and the positions are not stored). The screens write their state into
  // the address with replaceState(null, …): the wrapper keeps the entry's stamp through that.
  const RESTORES = new Set(["jobs", "field", "role"]);
  const scrollAt = new Map(), loadId = Date.now().toString(36);
  let entryNow = null, entrySeq = 0, restoreY = null;   // restoreY: the position a draw under way will go back to
  const rawReplace = history.replaceState.bind(history);
  history.replaceState = (st, t, u) => rawReplace(st == null && history.state && history.state.sk ? { sk: history.state.sk } : st, t, u);
  try { history.scrollRestoration = "manual"; } catch { }
  window.addEventListener("scroll", () => { if (entryNow && restoreY == null) scrollAt.set(entryNow, window.scrollY); }, { passive: true });
  function route() {
    if (!CAMPUSES) { campusesP.then(route); return; }   // the campus gate reads the campus list: once, before the first draw
    // a magic link lands with its tokens in the hash (#access_token=…, or #/map#access_token=…): web/auth.js keeps the
    // session and the hash becomes #/map before anything parses it; a spent or expired link lands on the sign-in
    const landed = window.Auth && mapsOn() ? Auth.takeHash(location.hash) : null;
    // the map's own address the sign-in was asked from (maps.next, kept by signinScreen) comes back after the link
    if (landed) { let back = "#/map"; if (landed === "session") { try { back = MapGate.landing(localStorage.getItem("maps.next")); localStorage.removeItem("maps.next"); } catch { } } history.replaceState(null, "", location.pathname + location.search + (landed === "session" ? back : "#/signin?expired=1")); if (landed === "session") noteSignedIn(); }
    const parsed = Routes.parseRoute(location.hash);
    // Accounts for everyone (2026-12-02): with no session on file every route but the sign-in and About is the
    // sign-in, which comes back to this exact address (Gate.signinHash validates it; Gate.landing after the code or the
    // link). A session on file is enough to pass, so a returning person is never sent away while its refresh is in
    // flight or the network is down; a refresh GoTrue refuses forgets it (web/auth.js session), and the page goes to
    // the sign-in then (below). With a session the door is home: the sign-in replaced it.
    if (accountsOn() && !Auth.stored() && !Gate.open(parsed.name)) { unmount(true); toHash(Gate.signinHash(location.hash)); return; }
    if (accountsOn() && parsed.name === "door") { toHash("#/home"); return; }
    if (!restoredOnce) {   // the account's copy, once per page (step 3; 2026-12-02 the whole account)
      restoredOnce = true;
      if (stateOn()) syncAccount().then(changed => {
        if (!Auth.stored()) { if (!Gate.open(Routes.parseRoute(location.hash).name)) toHash(Gate.signinHash(location.hash)); return; }   // the refresh was refused
        if (changed && !document.querySelector("#main input:focus, #main textarea:focus")) route();   // the account's copy differs: draw again
      });
    }
    unmount(true);
    // a deep link bounces to the door once (v19 B2): the hash stays, the door draws over it, and Continue or Skip
    // (Door.next) lands on the hash. The sign-in and the map never bounce: an invited person comes from the email.
    // With accounts on there is no door to bounce to.
    const invited = accountsOn() || (mapsOn() && (parsed.name === "signin" || parsed.name === "map"));
    // #/classes and #/professor/<slug> are home for a visitor whose address opens no roster (Door.reach, 2026-11-04):
    // the URL is rewritten too, so the address bar never says a screen the person cannot reach
    // The front door (CONFIG.FRONT_DOOR_ENABLED) bounces no address: an open screen draws, a gated one shows the gate
    const name0 = !invited && !frontDoorOn() && Door.bounce(location.hash, doorKept().seen || returned(location.hash)) ? "door" : parsed.name;
    // a roster screen before the intake, with the front door: kept as the gate keeps an address, so the line over
    // home's cards can lead back to it once question 3's email opens it
    if (frontDoorOn() && !frontDone() && Door.reach(name0, campusGate().open) !== name0) frontKeep(location.hash);
    const name = Door.reach(name0, campusGate().open), { id, slug } = parsed.params;
    // home then says why, once (bouncedFrom: home() reads it and clears it)
    if (name !== name0) { bouncedFrom = name0; toHash("#/home"); return; }
    if (frontGate(location.hash)) return;   // the front door's gate: a gated address before the intake is home's gate card
    if (name !== "home" && frontDoorOn() && frontDone()) frontBackDrop();   // home's line back to it shows for that return only
    // #/jobs, #/skills and #/network exist so the hrefs never change: #/jobs is Find jobs (B4), #/skills the launcher
    // and #/network Who to meet (B5); #/explore, a field and the event screen stay at their routes
    const go = { door, home, jobs: jobsScreen, skills: skillsScreen, network: networkScreen, you, explore, field: () => field(id), event: () => eventScreen(id), role: () => roleScreen(id), fit: () => fitScreen(id), course: () => courseScreen(id), play: () => play(slug), about, classes: () => ClassScreens.classes(shellCtx), professor: () => ClassScreens.professor(slug, shellCtx), signin: () => mapsOn() ? signinScreen() : ClassScreens.signin(shellCtx), map: mapScreen, job: () => jobScreen(id) }[name];
    if (!(history.state && history.state.sk)) rawReplace({ sk: loadId + ":" + (++entrySeq) }, "", location.href);
    const entry = entryNow = history.state.sk;
    restoreY = RESTORES.has(name) && scrollAt.has(entry) ? scrollAt.get(entry) : null;
    // a tip still due on the screen opened a moment after the draw and scrolled to its target, so the place put back
    // was lost again (2026-12-04; the spec's check passed only when it read the scroll before the tip): an arrival
    // that puts a place back opens no tip. The screen stays due, and a fresh visit shows it
    const placed = !!restoreY;
    const arrive = () => { if (entryNow !== entry) return; const y = restoreY; restoreY = null; if (y) window.scrollTo(0, y); };
    screenNow = name; SkillMap.leave(); leaveRail(); chatSetHold(chatHoldFor(parsed), true); topBar(name);
    // every route is a screen event (2026-11-05, web/capture.js SCREENS; the drop-off report counts them): the launcher
    // sends the same event Explore sends, since it is the screen that picks a role; the door sends `door` (v19 B7) and
    // `door_passed` itself when Continue or Skip goes through; the rest carry the id on screen
    const ctx = { door: { surface: "door" }, field: { field_id: id }, event: { field_id: id }, role: { role_id: id }, play: { role_id: slug } }[name] || {};
    const ev = window.Capture ? Capture.screen(name) : null;
    if (ev) track(ev, ctx);
    go().then(() => { arrive(); if (Routes.parseRoute(location.hash).name !== name) return; if (!(guideOn() && Guide.after(name, placed ? { ...guideCtx(), busy: true } : guideCtx()))) maybePrompt(name); }).catch(e => { arrive(); fail(e); });
  }
  window.addEventListener("hashchange", route);
  { const ff = $("#foot-feedback"); if (ff) { ff.textContent = FB.link; ff.hidden = !feedbackOn(); ff.onclick = () => openFeedback({ prompted: false }); } }
  { const fg = $("#foot-guide"); if (fg) { fg.textContent = Copy.guide.relaunch; fg.title = Copy.guide.relaunchAria; fg.onclick = () => Guide.relaunch(screenNow, guideCtx()); } }
  { const fa = document.querySelector("footer.foot a[href='#/about']"); if (fa) fa.textContent = Copy.about.heading; }   // the page's own name

  // ---------- 1. the door and home (v19 B2) ----------
  // the games list, for a game's own screen (web/data/games.json)
  let gamesP = null;
  const games = () => gamesP ||= Atlas.fetchJson("data/games.json").catch(() => []);
  // the role count every screen says (2026-11-06): the roles the index lists, the product set's among them once its
  // file is loaded (the launcher, Explore and the skill card count the same). Home says the exact number too
  // (2026-11-08; it said "over 60", rounded down, while the launcher said 69): until the product file is in
  // (productCounted) its line names no number, and it draws the line again when the file arrives, so no smaller
  // number shows first
  const roleCount = ix => Object.keys(ix.roles).length;
  const productCounted = ix => ix.groups.some(g => g.set === "product" && g.roles.length > 0);
  // The one count of open postings every screen says (owner's feedback 2026-11-01: home said "over 31 thousand" while
  // the footer said 25,950, the MBA set alone): the open US postings of every role set the site shows that Find jobs
  // searches, and the employers behind them. data/jobs_meta.json carries the numbers beside the Find jobs file (B4;
  // pipeline.jobs_open asserts n_open is the row count of jobs_open.json and tests/web/jobs.test.mjs checks it), so
  // home, #/about and the Find jobs lead (rows.length, nCompanies) agree. With the tech set switched off
  // (CONFIG.TECH_ENABLED) the counts are the meta's without_tech, the same rows jobsData keeps. When the meta file is
  // missing the Find jobs file itself is counted, never another index's number. Home says it in words, rounded down.
  let jobsMetaP = null;
  const jobsMeta = () => jobsMetaP ||= Atlas.fetchJson("data/jobs_meta.json").catch(() => null);
  const techShown = () => !!(window.CONFIG || {}).TECH_ENABLED;
  const openCounts = () => jobsMeta().then(jm => { const c = jm && (techShown() || !jm.by_set || !jm.by_set.tech ? jm : jm.without_tech); return c && c.n_open > 0 && c.n_companies > 0 ? { nOpen: c.n_open, nCompanies: c.n_companies }
    : jobsData().then(J => ({ nOpen: J.nRows, nCompanies: J.nCompanies })).catch(() => ({ nOpen: 0, nCompanies: 0 })); });
  const homeCounts = (ix, n) => ({ nOpen: n.nOpen, nCompanies: n.nCompanies, nRoles: productCounted(ix) ? roleCount(ix) : 0 });
  // what the door keeps, in this browser only (door.email, door.where, door.seen); a program answer also fills About
  // you's first question when About you has no program of its own (You.fromDoor: marked whereFrom "door", so home's
  // inline questions skip it and still ask the rest). The door's two buttons and the Tally return (home) go through here.
  function keepDoor(email, where) {
    try { localStorage.setItem("door.email", email); localStorage.setItem("door.where", where); localStorage.setItem("door.seen", "1"); } catch { }
    linkEmail(email);
    const next = WHERE[where] ? Routes.You.fromDoor(state.you, where) : null;
    if (next) { state.you = next; store.set("you", next); wiz = null; }
  }
  // the context the door's events and row carry: the session (capture.js adds it) and the program group
  const doorCtx = where => ({ surface: "door", ...(where ? { program: where } : {}) });
  // "Skip for now" with nothing typed (the Tally door's own Skip, and the door's chrome): what the door kept stays,
  // the door counts as seen, and door_passed goes out as the native Skip sends it
  function skipDoor() { const k = doorKept(); keepDoor(k.email, k.where); track("door_passed", doorCtx(k.where)); }
  // On the door, the top bar's verbs, the brand and the footer's About pass the door as "Skip for now" does and land
  // where they point (owner, 2026-11-06; before, the hash changed and the door drew again). A cold deep link still
  // meets the door once (Door.bounce): only a click from the door's own chrome passes it.
  document.addEventListener("click", e => {
    if (screenNow !== "door" || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest("#verbs a[href], header a.brand[href], footer.foot a[href]");
    const to = a && Door.pass(a.getAttribute("href")); if (!to) return;
    e.preventDefault(); skipDoor();
    if (location.hash === to) route(); else location.hash = to;
  });
  // The door: what GradBuddy is, what is inside, then the form: Tally's when CONFIG.TALLY.door is set (web/doors.js
  // mounts it, with the native form as the fallback after three seconds), else the native one: an email and the program
  // question, Continue, Skip for now. Both buttons keep what was typed (keepDoor) and go where the person was headed
  // (Door.next); Continue with an address also sends it with the source `door` (Doors.nativeSubmit), Skip sends
  // nothing. `door_passed` goes out when either button goes through, or when Tally reports the form submitted.
  async function door() {
    if (frontDoorOn()) return frontDoor();   // the guided front door (1a below): the robot, no form
    crumbs([]); showAside(null);
    const kept = doorKept();
    const C = Door.COPY, school = Door.schoolLine(CAMPUSES || []);
    const nativeForm = () => `<form class="door-form" id="door-form" novalidate="">
          <label class="dlabel">${esc(C.email)}<input type="email" name="email" placeholder="${esc(C.emailPlaceholder)}" autocomplete="email" value="${esc(kept.email)}"></label>
          <label class="dlabel">${esc(C.where)}<select name="where"><option value="">${esc(C.pick)}</option>${Q[0].options.map(([id, label]) => `<option value="${esc(id)}"${kept.where === id ? " selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
          ${school ? `<p class="m-0 small muted">${esc(school)}</p>` : ""}
          <p class="door-acts"><button type="submit" class="btn primary">${esc(C.button)}</button><a class="door-skip" href="${esc(Door.next(location.hash))}" id="door-skip">${esc(C.skip)}</a></p>
        </form>`;
    const tally = !accountsOn() && !!(window.Doors && Doors.formIdFor("door", null, formTheme()));   // with accounts, the door is its own form
    page(`<section class="door">
        <h1>${esc(C.heading)}</h1>
        ${C.intro.map(t => `<p class="lead">${esc(t)}</p>`).join("")}
        <p class="lead">${esc(C.inside)}</p>
        <div class="door-slot" id="door-slot">${tally ? "" : nativeForm()}</div>${tally ? `<p class="small muted door-loading" id="door-loading">${esc(CM.loadingForm)}</p>
        <p class="door-acts door-tally-acts" id="door-tally-acts"><a class="door-skip" href="${esc(Door.next(location.hash))}" id="door-tally-skip">${esc(C.skip)}</a></p>` : ""}
      </section>`, true);
    const go = () => { const next = Door.next(location.hash); if (location.hash === next) route(); else location.hash = next; };
    const passed = where => track("door_passed", doorCtx(where));
    // the site's own Skip under the Tally slot (2026-11-06): the native Skip with no form to read, so what the door kept
    // stays and the door counts as seen; the native fallback brings its own Skip, and this one goes
    const tallySkip = $("#door-tally-skip");
    if (tallySkip) tallySkip.onclick = e => { e.preventDefault(); skipDoor(); go(); };
    const wireNative = () => {
      const form = $("#door-form"); if (!form) return;
      form.onsubmit = e => {
        e.preventDefault(); const em = form.email; if (em.value.trim() && !em.checkValidity()) { em.reportValidity(); return; }
        const email = em.value.trim(), where = form.where.value;
        keepDoor(email, where);
        if (email && window.Doors) Doors.nativeSubmit("door", { email, where, ctx: { ...doorCtx(where) } });
        passed(where); go();
      };
      $("#door-skip").onclick = e => { e.preventDefault(); const where = form.where.value; keepDoor(form.email.value.trim(), where); passed(where); go(); };
    };
    if (!tally) { wireNative(); return; }
    const slot = $("#door-slot"), dropLoading = () => { const p = $("#door-loading"); if (p) p.remove(); };
    mountForm(slot, "door", {
      hidden: { surface: "door", source: "door", email: kept.email },
      native: nativeForm,
      onLoaded: dropLoading,
      onFallback: () => { dropLoading(); const acts = $("#door-tally-acts"); if (acts) acts.remove(); wireNative(); },
      // Tally keeps the answers; the door counts as seen, and the return (#/home?email=…&where=…) fills the rest
      onSubmitted: () => { try { localStorage.setItem("door.seen", "1"); } catch { } passed(""); },
    });
  }
  // Home: the verbs as a grid, one data-built line each: four for an address that opens a roster, else three (Find
  // classes is not drawn at all, 2026-11-04; the grid's n3 class lays three in one row from 1280 px). Under them, About you (owner's feedback 2026-11-01): the three questions and the résumé drop inline
  // (youInline) until any is answered, then the one-line summary with Edit to #/you (youLine). The door's Tally form
  // comes back here with its answers in the query (#/home?email=…&where=…): read once, kept as the door keeps them,
  // and the hash cleaned before anything draws. A card click sends home_<verb> before the screen changes.
  // What the person has in hand (2026-12-02, "the job in hand"; the audit's finding 14), over the cards: the résumé (on
  // file or not), the jobs Find jobs' marks say they applied to or opened (only with the marks on: CONFIG.
  // JOBS_TRACK_ENABLED, accounts and a session), the roles they saved (the hearts), the projects found or the one
  // picked. Each line is one link to its screen. With none of these kept the block is not drawn and home is as before;
  // a résumé alone draws it, so it can say what is still missing. `marks` is a Map ({ key: level }) or null.
  function inHand(ix, marks) {
    const H = Copy.home.hand, r = state.resume;
    const saved = hearts().filter(id => ix.roles[id]);
    const held = openOn() ? openTree() : null, cards = held && Array.isArray(held.cards) ? held.cards : [];
    const picked = held && held.pick ? cardById(held, held.pick) : null;   // with the sets on, a pick from an earlier set too
    let applied = 0, opened = 0;
    if (marks) for (const l of marks.values()) { if (l === Jobs.MARK.applied) applied += 1; else if (l === Jobs.MARK.visited) opened += 1; }
    if (!r && !saved.length && !cards.length && !applied && !opened) return "";
    const row = (key, href, t, m) => `<a class="r" href="${esc(href)}" data-hand="${key}"><span class="t">${esc(t)}</span><span class="m">${esc(m)}</span></a>`;
    const rows = [row("resume", resumeHref(), H.resume, r ? fill(H.resumeOn, { name: r.name }) : H.resumeOff)];
    if (applied || opened) rows.push(row("jobs", applied ? "#/jobs?view=applied" : "#/jobs", H.jobs, [applied ? fill(applied === 1 ? H.appliedOne : H.applied, { n: fmt(applied) }) : "", opened ? fill(opened === 1 ? H.openedOne : H.opened, { n: fmt(opened) }) : ""].filter(Boolean).join(" · ")));
    if (saved.length) {
      const names = saved.slice(-3).reverse().map(id => ix.roles[id].label), more = saved.length - names.length;
      rows.push(row("roles", saved.length === 1 ? "#/role/" + saved[0] : "#/you", saved.length === 1 ? H.roleOne : H.roles, names.join(", ") + (more ? " " + fill(H.moreRoles, { n: more }) : "")));
    }
    if (picked) rows.push(row("project", skillTreeOn() ? "#/map" : partHref(picked.id), H.project, picked.title));
    else if (cards.length) rows.push(row("project", skillTreeOn() ? "#/map" : "#/map/projects", H.projects, fill(cards.length === 1 ? H.projectsOne : H.projectsN, { n: cards.length })));
    return `<section class="home-hand" id="home-hand" aria-labelledby="home-hand-h"><h2 id="home-hand-h">${esc(H.heading)}</h2><div class="list">${rows.join("")}</div></section>`;
  }
  async function home() {
    if (frontDoorOn()) return frontHome();   // the guided front door (1a below): the projects, or the gate card
    crumbs([]); showAside(null);
    if (window.Doors) {
      const ret = Doors.returnQuery(location.hash);
      // Tally returns the option's label, not its id: map it back (whereId) before keeping it
      // the top bar drew before the return was kept: draw it again, so a campus address shows Find classes at once
      if (ret.email || ret.where) { keepDoor(ret.email, whereId(ret.where)); history.replaceState(null, "", location.pathname + location.search + Doors.clearQuery(location.hash)); topBar("home"); }
    }
    // after a bounce from Find classes or a professor (Door.reach), one line says who the screen is for and links to
    // the door (#/), where the email can change; a visit to home without a bounce draws no line
    const bounced = bouncedFrom; bouncedFrom = null;
    const [ix, n] = await Promise.all([Atlas.index(), openCounts()]);
    const C = Door.COPY;
    const bounceLine = bounced ? Door.bounceLine(CAMPUSES || []) : "";
    let doneHere = false;   // finished or skipped the inline questions on this visit: the summary, even with nothing answered
    // the block of what is in hand, drawn again in place (the marks came, a résumé was added below)
    const redrawHand = () => {
      const html = inHand(ix, handMarks), was = $("#home-hand");
      if (was) was.outerHTML = html; else { const v = main.querySelector(".home-page .verbs"); if (v && html) v.insertAdjacentHTML("beforebegin", html); }
    };
    const drawYou = () => {
      const body = $("#home-you-body"); if (!body) return;
      if (doneHere || youAnswered()) { body.innerHTML = youLine(ix); redrawHand(); }
      else youInline(body, { onDone: () => { doneHere = true; drawYou(); } }).catch(console.error);
    };
    const render = () => {
      // Build skills is a card too (owner, 2026-11-11); a visitor who cannot sign in yet reads that it opens by invite
      const cards = Door.withBuild(Door.verbs(doorKept().email, homeCounts(ix, n), null, CAMPUSES || []).filter(v => v.open), buildBar(), !accountsOn() && !Auth.stored() && !openOn())
        .map(v => `<a class="verb" href="${esc(v.href)}" data-verb="${esc(v.key)}"><span class="t">${esc(v.title)}</span><span class="d">${esc(v.line)}</span></a>`);
      page(`<h1>${esc(C.home)}</h1>${bounceLine ? `<p class="notice home-bounce" role="status">${esc(bounceLine)} <a href="#/">${esc(Copy.home.changeEmail)}</a></p>` : ""}${inHand(ix, handMarks)}<div class="verbs n${cards.length}">${cards.join("")}</div>
        <section class="home-you" aria-labelledby="home-you-h"><h2 id="home-you-h">${esc(YOU.inline.heading)}</h2><div id="home-you-body"></div></section>`);
      main.firstElementChild.classList.add("home-page");
      main.querySelectorAll("a.verb[data-verb]").forEach(a => a.onclick = () => a.dataset.verb === "build" ? (window.Capture && Capture.cta("home_build", "click")) : track("home_" + a.dataset.verb, { surface: a.dataset.verb }));
      drawYou();
    };
    let handMarks = null;
    render();
    // the marks, with the flag on and a session: the block is drawn again in place once they come (a person whose only
    // thing in hand is an applied job gets the block then)
    marksInHand().then(m => {
      if (!m || !m.size || Routes.parseRoute(location.hash).name !== "home") return;
      handMarks = m; redrawHand();
    }).catch(e => console.error(e));
    // the role count with the product set's roles: only the card's line changes, so the questions below stay as they are
    Atlas.product().then(() => {
      if (Routes.parseRoute(location.hash).name !== "home") return;
      const v = Door.verbs(doorKept().email, homeCounts(ix, n), null, CAMPUSES || []).find(x => x.key === "skills"), d = main.querySelector('a.verb[data-verb="skills"] .d');
      if (v && d) d.textContent = v.line;
    }).catch(() => { });
  }
  // ---------- 1a. the guided front door (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; the spec's 3.1, 3.4 and 3.5) ----------
  // The robot (mascot C, "the small robot" of the canvas): plain shapes, filled through the classes of style.css
  // (.fd-bot-*) from the color tokens, so the dark theme takes it too. Two drawings, as the canvas has them (spec 3.9):
  // the whole robot (antenna, ears, head, visor, mouth, body; 96 × 96) for the door and the gate card, and `head`, the
  // canvas's small head (antenna, head, visor and eyes; 40 × 40, no ears, mouth or body) for the bar, the Ask button and
  // anything under 40 px. Decoration beside the name: aria-hidden, no title. `label` only where the robot is the whole
  // content of a control: then it is an image with that name.
  function robot(size, { head = false, label = "" } = {}) {
    const a11y = label ? `role="img" aria-label="${esc(label)}"` : `aria-hidden="true"`;
    if (head) return `<svg class="fd-bot fd-bot-sm" width="${size}" height="${size}" viewBox="0 0 40 40" ${a11y} focusable="false"><path class="fd-bot-ant fd-bot-ant-sm" d="M20 3v6"/><circle class="fd-bot-tip" cx="20" cy="3" r="3"/><rect class="fd-bot-head" x="4" y="9" width="32" height="26" rx="9"/><rect class="fd-bot-visor" x="9" y="15" width="22" height="11" rx="5.5"/><circle class="fd-bot-eye" cx="16" cy="20.5" r="2.2"/><circle class="fd-bot-eye" cx="24" cy="20.5" r="2.2"/></svg>`;
    return `<svg class="fd-bot fd-bot-whole" width="${size}" height="${size}" viewBox="0 0 96 96" ${a11y} focusable="false"><path class="fd-bot-ant" d="M48 12v10"/><circle class="fd-bot-tip" cx="48" cy="9" r="5"/><rect class="fd-bot-dark" x="10" y="38" width="8" height="14" rx="3"/><rect class="fd-bot-dark" x="78" y="38" width="8" height="14" rx="3"/><rect class="fd-bot-head" x="18" y="22" width="60" height="46" rx="14"/><rect class="fd-bot-visor" x="26" y="34" width="44" height="20" rx="10"/><circle class="fd-bot-eye" cx="40" cy="44" r="4"/><circle class="fd-bot-eye" cx="56" cy="44" r="4"/><path class="fd-bot-mouth" d="M40 61h16"/><rect class="fd-bot-dark" x="30" y="72" width="36" height="16" rx="6"/></svg>`;
  }
  // what a locked section needs: a lock beside the words (amber, the color of locked: spec 3.9)
  const lockIcon = `<svg class="fd-lock" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
  // The gate (route() calls frontGate once per route, after Door.reach): an address Routes.FrontGate shuts before the
  // intake is finished goes to home, whose green card names the section (gatedFrom, once), and the address is kept in
  // this tab (sessionStorage, a same-site hash only: Gate.nextOf). Question 3 lands on home as every finish does (the
  // wait, then the cards); over the cards one line links back to the section asked for (frontBack). The address is
  // dropped when that link is used or home is left after the intake (route()).
  const FRONT_NEXT = "front.next";
  let gatedFrom = null;
  function frontGate(hash) {
    if (!frontDoorOn()) return false;
    const key = Routes.FrontGate.shut(hash, frontDone()); if (!key) return false;
    frontKeep(hash);
    if (window.Capture) Capture.cta("front_gate", "shown");
    gatedFrom = key; toHash("#/home");
    return true;
  }
  // the gated address kept for the line back (a same-site hash only: Routes.FrontGate.back)
  const frontKeep = hash => { const back = window.Gate ? Routes.FrontGate.back(hash, Gate.nextOf) : null; try { if (back) sessionStorage.setItem(FRONT_NEXT, back); } catch { } };
  const frontBackDrop = () => { try { sessionStorage.removeItem(FRONT_NEXT); } catch { } };
  // the line over home's cards: "Go on to <section>" with the address kept (Routes.FrontGate.onward), or ""
  function frontBack() {
    let h = null;
    try { h = sessionStorage.getItem(FRONT_NEXT); } catch { }
    const o = h && window.Gate ? Routes.FrontGate.onward(h, Gate.nextOf) : null;
    if (!o || (o.key === "classes" && !campusGate().open)) return "";   // Classes only for an address that opens it (Door.reach)
    if (uatCopyOn()) return "";   // the owner, 2026-12-06: premature over the cards; the side menu holds the section
    const F = Copy.map.front, screen = F.bar[o.key] || F.gate.screens[o.key];
    return `<p class="fd-back" id="fd-back"><a href="${esc(o.href)}" id="fd-back-go">${esc(fill(F.home.onward, { screen }))}</a></p>`;
  }
  // the door's and the gate card's two buttons: a press counts as the door passed (the door's own; door.seen and
  // door_passed, as Skip for now) and tells the funnel which way the person went
  const wireFront = door => main.querySelectorAll("a[data-front]").forEach(a => a.onclick = () => { if (door) skipDoor(); if (window.Capture) Capture.cta(a.dataset.front, "click"); });
  // The door (#/, spec 3.1): the robot and one bubble, the two ways in and the one line under them, the mount Ask fills
  // with ASK_ENABLED (#fd-ask-door, hidden until then), and three example projects, each labeled as one. No form, no
  // email (question 3 asks it) and no tip. A person who finished the intake goes home.
  async function frontDoor() {
    crumbs([]); showAside(null);
    if (frontDone()) { toHash("#/home"); return; }
    if (chatDoorOn()) return chatDoor();
    const D = Copy.map.front.door;
    page(`<section class="door fd-door" aria-labelledby="fd-door-h">
        <div class="fd-greet">${robot(72)}<div class="fd-bubble"><h1 id="fd-door-h">${esc(D.headline)}</h1><p class="lead">${esc(D.lead)}</p>
          <p class="fd-acts"><a class="btn primary lg" href="#/map" id="fd-start" data-front="front_projects">${esc(D.start)}</a><a class="btn lg" href="#/jobs" id="fd-browse" data-front="front_browse">${esc(D.browse)}</a></p>
          <p class="small muted fd-time">${esc(D.time)}</p>
          <div id="fd-ask-door" hidden></div></div></div>
        <div id="fd-shelf"></div>
      </section>`);
    wireFront(true);
    askDoor();
    const examples = await (examplesP ||= Atlas.fetchJson("data/project_examples.json")).catch(e => { console.error(e); examplesP = null; return null; });
    const slot = $("#fd-shelf"); if (!slot || Routes.parseRoute(location.hash).name !== "door") return;
    // UAT_COPY_ENABLED (owner, 2026-12-06): no lead under the heading, and each card's label "Example · <its kind>"
    slot.outerHTML = shelfHtml(examples, null, null, null, uatCopyOn() ? { heading: D.examples, lead: "", tag: D.tag, plain: true } : { heading: D.examples, lead: D.examplesLead, tag: D.tag, sample: D.sample });
  }
  // The door of the owner's Main mock (CONFIG.FRONT_DOOR_CHAT_ENABLED, 2026-12-06): centered, the robot, the headline,
  // the new intro, "Get my three projects" (the thread) and "Just browse jobs", the line under them and the examples.
  // "Just browse jobs" is a toggle (aria-pressed, a check mark and weight when chosen): it opens GradBuddy's greeting on
  // the door (the Door-browse mock) with three example sentences and one box, read by Ask's router as the door's old box
  // was (askMount); with ASK_ENABLED off the box opens Browse jobs on its words (AskPanel.fallbackHref). While it is
  // open the intro, the line and the examples step aside, as the mock has it. Leaving by it passes the door.
  async function chatDoor() {
    const D = Copy.map.front.door, K = Copy.map.front.chat, B = K.browse;
    page(`<section class="door fd-door fdc-door" id="fdc-door" aria-labelledby="fd-door-h">
        <div class="fdc-hero"><span class="fdc-bot">${robot(72)}</span><h1 id="fd-door-h">${esc(D.headline)}</h1><p class="lead fdc-lead">${esc(K.lead)}</p>
          <p class="fd-acts fdc-acts"><a class="btn primary lg" href="#/map" id="fd-start" data-front="front_projects">${esc(D.start)}</a><button type="button" class="btn lg fdc-browse-btn" id="fd-browse" aria-pressed="false" aria-controls="fdc-browse"><span class="fdc-mark" aria-hidden="true">✓</span>${esc(D.browse)}</button></p>
          <p class="small muted fdc-time">${esc(K.time)}</p></div>
        <section class="card fdc-browse" id="fdc-browse" aria-label="${esc(B.aria)}" hidden>
          <div class="fdc-hi">${UI.bot(32)}<div class="fdc-hi-t"><p class="fdc-hi-h">${esc(B.hi)}</p><p>${esc(B.line)}</p></div></div>
          <div id="fdc-ask" class="fdc-ask"></div>
          <p class="m-0"><a href="#/jobs" id="fdc-all" class="fdc-all">${esc(B.all)}</a></p></section>
        <div id="fd-shelf"></div>
      </section>`);
    wireFront(true);
    const sec = $("#fdc-door"), bt = $("#fd-browse"), box = $("#fdc-browse"), slot = $("#fdc-ask");
    const copy = { ...Copy.map.front.ask, examplesLabel: B.tryThese, examples: B.examples, placeholder: B.label, label: B.label };
    if (askOn()) askMount(slot, "fdc-ask", { copy, label: B.label, send: B.find, examples: true, go: () => skipDoor() });
    else {
      // Ask off: the same box and examples, and the words open Browse jobs (the fallback Ask's own card offers)
      slot.innerHTML = `<div class="ask-ex"><p class="small muted m-0" id="fdc-ask-ex-h">${esc(B.tryThese)}</p><div class="ask-ex-list" role="group" aria-labelledby="fdc-ask-ex-h">${B.examples.map((t, i) => `<button type="button" class="chip ask-ex-b" data-fdc-ex="${i}">${esc(t)}</button>`).join("")}</div></div>
        <form class="ask-form" id="fdc-ask-form" novalidate><label class="ask-lab" for="fdc-ask-q">${esc(B.label)}</label><div class="ask-row"><input type="text" id="fdc-ask-q" maxlength="${AskPanel.LIMIT}" autocomplete="off" enterkeyhint="go" placeholder="${esc(B.label)}"><button type="submit" class="btn ask-send" id="fdc-ask-send">${esc(B.find)}</button></div></form>`;
      const go = text => { skipDoor(); location.hash = AskPanel.fallbackHref(text); };
      $("#fdc-ask-form").onsubmit = e => { e.preventDefault(); go($("#fdc-ask-q").value); };
      slot.querySelectorAll("[data-fdc-ex]").forEach(b => b.onclick = () => go(B.examples[+b.dataset.fdcEx]));
    }
    $("#fdc-all").onclick = () => skipDoor();
    bt.onclick = () => {
      const on = bt.getAttribute("aria-pressed") !== "true";
      bt.setAttribute("aria-pressed", String(on)); box.hidden = !on; sec.classList.toggle("fdc-browsing", on);
      if (on) { if (window.Capture) Capture.cta("front_browse", "click"); const q = slot.querySelector("input"); if (q) q.focus(); }
    };
    const examples = await (examplesP ||= Atlas.fetchJson("data/project_examples.json")).catch(e => { console.error(e); examplesP = null; return null; });
    const shelf = $("#fd-shelf"); if (!shelf || Routes.parseRoute(location.hash).name !== "door") return;
    shelf.outerHTML = shelfHtml(examples, null, null, null, uatCopyOn() ? { heading: D.examples, lead: "", tag: D.tag, plain: true } : { heading: D.examples, lead: D.examplesLead, tag: D.tag, sample: D.sample });
  }
  // ---------- 1b. Ask GradBuddy (step 5, 2026-12-04, CONFIG.ASK_ENABLED with the front door; the spec's section 4) ----------
  // Route only. A floating button, bottom right, on every screen but the door (the robot's head, blue: Ask's color),
  // opens a panel beside the page: a non-modal dialog, labelled by its heading, focus in on open, Escape or its × close
  // it and focus goes back to the button. On the door the same body is a box under the two buttons (#fd-ask-door).
  // The body is web/askpanel.js: the sentence goes to /api/ask with the goal held here (the role's label and the
  // company, words only), web/ask.js resolves the answer's words with the role search's own list (every role set the
  // site shows) and the jobs file's companies (loaded only when the answer names a company), and the card draws the
  // page's own labels. "Go there" is a link to the screen's address: a gated one goes through the gate as any gated
  // address does (frontGate). The funnel gets three events with the screen and the slot names (Capture.ask). Nothing
  // of it is built with the flag off, or with the front door off.
  const askOn = () => frontDoorOn() && !!(window.CONFIG || {}).ASK_ENABLED && !!(window.Ask && window.AskPanel);
  let askRolesP = null, askCosP = null, askEls = null;
  // the address a "Go there" to Browse jobs opened, held in memory and nowhere else (no sentence: the address only);
  // Browse jobs reads it once on arrival and shows the note of what Ask set (spec 3.8). A reload has none.
  let askLanding = null;
  const askRoles = () => askRolesP ||= Promise.all([Atlas.index(), Atlas.product().catch(() => null)]).then(([ix]) => roleIndex(treeRoles(ix, true), ix)).catch(e => { askRolesP = null; throw e; });
  // The company directory (CONFIG.COMPANY_DIRECTORY_ENABLED, web/companies.js, web/cobox.js): data/companies.json, asked
  // on the first focus of a company box (or when Ask reads a company), never at page load; Companies.load keeps one
  // promise and forgets a failed one. Off, or while it loads, or when it failed: null, and every box is as before.
  const dirOn = () => cfgOn("COMPANY_DIRECTORY_ENABLED") && !!window.Companies && !!window.CoBox;
  let dirIx = null;
  const directory = {
    index: () => dirOn() ? dirIx : null,
    load: () => dirOn() ? Companies.load(u => Atlas.fetchJson(u)).then(ix => (dirIx = ix)) : Promise.resolve(null),
  };
  // A same-named directory company with no postings is kept everywhere as "Name (hint)" (CoBox.keepOf): the thread,
  // the tree (held.company, held.companies, held.target), the addresses; every lookup of postings uses that string, so
  // the namesake's postings are never read for it. The kept strings that carry a hint: picked in this page, the chat's
  // (open.thread hn) and the tree's (held.hinted). coName: the name (Who to meet's searches); coShown: a chip's words
  // and what the writer reads, the name unless two companies of `all` would read the same, then the kept strings.
  const dirPicked = new Set();
  const hintedKept = () => [...new Set([...dirPicked, ...(((chatKept() || {}).hn) || []), ...(((openTree() || {}).hinted) || [])])];
  const coName = k => window.CoBox ? CoBox.nameOf(k, hintedKept()) : k;
  const coShown = (k, all) => window.CoBox ? CoBox.label(k, all || [k], hintedKept()) : k;
  const askCompanies = () => askCosP ||= jobsData().then(J => J.search.query(Jobs.sampleQuery("", ""))).then(a => (a && a.companies) || {}).catch(e => { askCosP = null; throw e; });
  // the goal's role id: the first role of the goal this browser holds
  const askGoalId = () => { const held = openTree(); return held ? (held.roles || [])[0] || (held.map && held.map.role && held.map.role.id) || "" : ""; };
  // the goal this browser holds, as words: the first role's label and the company question 1 named
  async function askCtx() {
    const held = openTree(); if (!held) return {};
    const ix = await Atlas.index(), id = askGoalId();
    return { role: id && ix.roles[id] ? ix.roles[id].label : "", company: coShown(held.company || "") };
  }
  // the goal's role id goes to the resolution too: a role word that matches several roles is the goal's when it is one
  async function askRead(text) {
    const res = await AskPanel.request(text, await askCtx().catch(() => ({})));
    if (!res.ok) return res;
    const slots = res.answer.slots || {};
    // a company named: the jobs file's companies, and the company directory (COMPANY_DIRECTORY_ENABLED) for one the
    // file does not name; a directory that fails to load leaves the file alone, as before
    // the directory is asked only when the jobs file names no such company
    const [roles, companies] = await Promise.all([askRoles(), slots.company ? askCompanies().catch(() => ({})) : {}]);
    const held = openTree(), gc = held && held.company && coName(held.company) !== held.company ? { kept: held.company, name: coName(held.company) } : null;
    const ctx = { roles, companies, goal: askGoalId(), ...(gc ? { goalCompany: gc } : {}) };
    let resolved = Ask.resolve(res.answer, ctx);
    if (slots.company && !resolved.company && dirOn()) { const dir = await directory.load().catch(() => null); if (dir) resolved = Ask.resolve(res.answer, { ...ctx, directory: dir }); }
    return { ok: true, resolved };
  }
  const askEvent = (step, r) => { if (window.Capture && r) Capture.ask(step, r.screen, Ask.slotNames(r)); };
  // The Ask log (2026-12-05, CONFIG.ASK_LOG_ENABLED; web/capture.js askLog): on, and with capture able to write, each
  // step of a sentence is one row under one id: the outcome (shown, none or error) and then go or not_meant after a
  // card. `ms` is the time from the press that sent the sentence (before the request) to the step. Off: no row. No line
  // under the box says so: what is kept is said on the About page alone (owner, 2026-12-05).
  const askLogOn = () => !!(window.Capture && Capture.askLogOn && Capture.askLogOn());
  const askNow = () => (window.performance && performance.now ? performance.now() : Date.now());
  // the resolved answer's slots as words: the role's id for the role, every other slot as it stands
  const askSlotsOf = r => r ? { ...r, role: r.role && r.role.id } : {};
  // the body in `el` (the panel's, or the door's box); `go` runs when the person leaves by Go there or the fallback
  function askMount(el, id, extra) {
    const leave = href => { if (extra.go) extra.go(); if (location.hash === href) setTimeout(route, 0); };   // the same address draws again
    let sent = null;   // the sentence on screen: { id, text, at }, made once per sentence sent
    const log = (event, r) => { if (sent && askLogOn()) Capture.askLog({ id: sent.id, event, text: sent.text, screen: event === "error" ? null : r ? r.screen : "none", slots: event === "error" ? {} : askSlotsOf(r), ms: askNow() - sent.at }); };
    const read = text => { sent = askLogOn() ? { id: Capture.askId(), text, at: askNow() } : null; return askRead(text); };
    return AskPanel.mount(el, { id, copy: Copy.map.front.ask, Copy, ask: read, ...extra,
      onShown: r => { askEvent("shown", r); log("shown", r); }, onRedo: r => { askEvent("not_meant", r); log("not_meant", r); },
      onNone: r => log("none", r), onError: () => log("error", null),
      onGo: (r, href) => { askEvent("go", r); log("go", r); askLanding = r && r.screen === "jobs" ? href : null; leave(href); }, onFallback: href => { askLanding = null; leave(href); } });
  }
  function askBuild() {
    if (askEls) return askEls;
    const K = Copy.map.front.ask;
    const btn = document.createElement("button");
    btn.type = "button"; btn.id = "ask-btn"; btn.className = "ask-btn"; btn.hidden = true;
    btn.setAttribute("aria-controls", "ask-panel"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-haspopup", "dialog");
    btn.innerHTML = robot(34, { head: true, label: K.button });
    const panel = document.createElement("section");
    panel.id = "ask-panel"; panel.className = "ask-panel"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-labelledby", "ask-h"); panel.setAttribute("aria-describedby", "ask-lead");
    panel.innerHTML = `<div class="ask-head"><h2 id="ask-h">${robot(24, { head: true })}<span>${esc(K.heading)}</span></h2>${UI.close(K.close, { id: "ask-x" })}</div>
      <p class="small muted m-0" id="ask-lead">${esc(K.lead)}</p><div class="ask-thread" id="ask-thread" hidden></div><div class="ask-body" id="ask-body"></div>`;
    document.body.append(panel, btn);
    btn.onclick = () => panel.hidden ? askOpen() : askClose(true);
    panel.querySelector("#ask-x").onclick = () => askClose(true);
    panel.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); askClose(true); } });
    const body = askMount(panel.querySelector("#ask-body"), "ask", { go: () => askClose(false) });
    return (askEls = { btn, panel, body });
  }
  function askOpen() { const A = askBuild(); A.panel.hidden = false; A.btn.setAttribute("aria-expanded", "true"); askThread(); A.body.focus(); }
  function askClose(back) { if (!askEls || askEls.panel.hidden) return; askEls.panel.hidden = true; askEls.btn.setAttribute("aria-expanded", "false"); if (back) askEls.btn.focus(); }
  const askIsOpen = () => !!(askEls && !askEls.panel.hidden);
  // per route (topBar): the button on every screen but the door; the panel put away on the door or with the flag off
  function askChrome(name) {
    const on = askOn() && name !== "door" && !chatHold;
    document.body.classList.toggle("ask-on", on);
    if (!on && !askEls) return;
    const A = askBuild();
    A.btn.hidden = !on;
    if (!on) askClose(false);
  }
  // the door's box (#fd-ask-door, under the two buttons): the label, the box and Go; the answer draws under it. Leaving
  // by it passes the door as the door's own buttons do
  function askDoor() {
    const slot = $("#fd-ask-door"); if (!slot || !askOn() || uatCopyOn()) return;   // UAT_COPY_ENABLED: not on the door (owner, 2026-12-06)
    const K = Copy.map.front.ask;
    slot.hidden = false; slot.classList.add("ask-door");
    askMount(slot, "ask-door", { label: K.doorLabel, send: K.doorSend, examples: false, go: () => skipDoor() });
  }
  // Home (#/home, spec 3.4): after the intake, the projects page's body (projectsScreen with `home`: its wait, its
  // failure and its cards) under the goal; before it, the gate card (spec 3.5): the robot, the section a gated address
  // named and what it needs, the one main action, then what is open now and what opens after the three questions.
  async function frontHome() {
    crumbs([]); showAside(null);
    const bounced = bouncedFrom; bouncedFrom = null;
    const gated = gatedFrom; gatedFrom = null;
    const held = openTree();
    if (held) { await projectsScreen(held, null, null, { notice: bounced ? Door.bounceLine(CAMPUSES || []) : "" }); return; }
    const G = Copy.map.front.gate, D = Copy.map.front.door, L = G.locked, OP = G.open;
    // a roster screen Door.reach sent here before the intake is Classes, gated
    const key = gated || (bounced === "classes" || bounced === "professor" ? "classes" : null);
    const schools = [...new Set((CAMPUSES || []).filter(c => c && c.catalog && c.flag).map(c => Copy.network.schools[c.flag]).filter(Boolean))];
    const classesNeeds = campusGate().open || !schools.length ? L.classes.needs : fill(L.classes.needsSchool, { schools: schools.join(" or ") });
    const tile = (k, o, href) => `<div class="fd-tile" data-fd-open="${k}"><h3>${esc(o.title)}</h3><p class="small muted">${esc(o.line)}</p><a href="${href}">${esc(o.link)}</a></div>`;
    const locked = (k, o, needs) => `<div class="fd-tile fd-locked" data-fd-locked="${k}"><h3>${esc(o.title)}</h3><p class="small muted">${esc(o.line)}</p><p class="small fd-needs">${lockIcon}<span>${esc(needs)}</span></p></div>`;
    page(`<div class="fd-home fd-gate" id="fd-gate">
        <section class="fd-card" aria-labelledby="fd-gate-h">${robot(64)}<div class="fd-card-text"><h1 id="fd-gate-h">${esc(key ? fill(G.named, { screen: G.screens[key] }) : G.title)}</h1>${key ? `<p class="fd-needs" id="fd-gate-needs">${lockIcon}<span>${esc(G.needs[Routes.FrontGate.NEEDS[key]])}</span></p>` : ""}<p>${esc(G.lead)}</p><p class="small fd-time">${esc(D.time)}</p></div><a class="btn primary lg" href="#/map" id="fd-start" data-front="front_projects">${esc(D.start)}</a></section>
        <section class="fd-group" aria-labelledby="fd-open-h"><h2 id="fd-open-h">${esc(G.openNow)}</h2><div class="fd-tiles">${tile("jobs", OP.jobs, "#/jobs")}${tile("examples", OP.examples, "#/")}${tile("explore", OP.explore, "#/explore")}</div></section>
        <section class="fd-group" aria-labelledby="fd-later-h"><h2 id="fd-later-h">${esc(G.later)}</h2><div class="fd-tiles">${locked("fit", L.fit, L.fit.needs)}${locked("network", L.people, L.people.needs)}${locked("classes", L.classes, classesNeeds)}</div></section>
      </div>`);
    main.firstElementChild.classList.add("fd-page");
    wireFront(false);
  }
  // home's goal over the cards: the role, the company when there is one, the job or jobs the person carried in or
  // picked (2026-12-05: marked on the tree, never the company's own postings; a tree built before has no mark and no
  // chip), the resume, more about you when the last write carried some (2026-12-05), the tech answer in the words
  // question 3 showed, and Change (question 1)
  // (`id`: the side menu's foot draws the same goal under its own ids, fd-side-goal)
  function frontGoal(held, id = "fd-goal") {
    const H = Copy.map.front.home, tech = (held.answers && held.answers.tech) || (held.flow && held.flow.tech) || null;
    const job = Routes.OpenFlow.jobsLine(Routes.OpenFlow.pickedJobs(held.jobs));
    // every company of the goal (up to three, as the thread's ready message names them), else the one of before; a resume
    // pasted into the thread is a resume on file, as a file is (the two typed lines are the questions of before)
    // with OPEN_TARGET_ENABLED off no target names them: UAT_POLISH_ENABLED reads the tree's own list (held.companies)
    const cos = held.target && Array.isArray(held.target.companies) && held.target.companies.length ? held.target.companies.map(c => c.company) : polishOn() && Array.isArray(held.companies) && held.companies.length ? held.companies.slice() : [held.company || ""];
    const chips = [(cfgOn("OPEN_ROLE_LABEL_ENABLED") && held.role_label) || held.map.role.label || "", ...cos.map(c => coShown(c, cos)), job, state.resume ? (Routes.OpenFlow.typedResume(state.resume) && !chatIntakeOn() ? H.typedOn : H.resumeOn) : "", openExtrasOn() && held.extras === true ? H.extrasOn : "", tech ? Copy.map.flow.tech.options[tech] || "" : ""].filter(Boolean);
    // the person's focus (OPEN_FOCUS_ENABLED): its own chip, named "Focus:" in words (its edge is a second cue, never the only one)
    // its own × (a name in words), which removes the focus with no write: the next write simply goes without it
    const focus = focusOn() && held.focus ? `<span class="fd-chip fd-chip-focus" id="${id}-focus">${esc(fill(H.focusTag, { focus: Routes.OpenFlow.focusShort(held.focus) }))}<button type="button" class="fd-focus-x" data-focus-off aria-label="${esc(H.focusRemove)}">×</button></span>` : "";
    // "Change" opens the answers' sidebar where it can (ANSWERS_SIDEBAR_ENABLED, answersGo); the address stays for the rest
    return `<p class="fd-goal" id="${id}" role="group" aria-label="${esc(H.goalAria)}">${chips.map(c => `<span class="fd-chip"${c === job ? ` id="${id}-job"` : ""}>${esc(c)}</span>`).join("")}${focus}<a href="#/map/find/roles" id="${id}-change"${answersOn() ? ` data-answers=""` : ""}>${esc(H.change)}</a></p>`;
  }
  // home's one line under the goal when the target changed the projects' aim (CONFIG.OPEN_TARGET_ENABLED, 2026-12-05):
  // a job picked above Senior, else a company with nothing in reach; nothing else, and nothing on what the site keeps
  function frontTarget(held) {
    const k = openTargetOn() ? Routes.OpenFlow.targetLine(held.target) : null; if (!k) return "";
    const H = Copy.map.front.home, role = held.map.role.label || "";
    const text = k === "above" ? fill(H.targetAbove, { a: /^[aeiou]/i.test(role) ? "an" : "a", role }) : fill(H.targetNone, { company: coShown(held.target.company.trim()), role });
    return `<p class="fd-target small muted" id="fd-target">${esc(text)}</p>`;
  }
  // home's two ways onward under the cards: Browse jobs on the role with the Fit sort, and Who to meet on the role (the
  // hiring managers at the company, when there is one)
  function frontOnward(held) {
    const H = Copy.map.front.home, roleId = (held.roles || [])[0] || held.map.role.id, role = held.map.role.label || "", co = coShown(held.company || "");
    const jobs = "#/jobs?" + Jobs.stateQuery({ role: roleId, sort: "fit" }, "newest");
    const people = peopleHref(held);
    return `<section class="fd-next" aria-label="${esc(H.nextAria)}"><div class="fd-next-item"><h2>${esc(H.jobs.title)}</h2><p class="small muted">${esc(fill(H.jobs.line, { role }))}</p><a href="${esc(jobs)}" id="fd-jobs">${esc(H.jobs.link)}</a></div>
      <div class="fd-next-item"><h2>${esc(H.people.title)}</h2><p class="small muted">${esc(co ? fill(H.people.lineAt, { company: co }) : fill(H.people.line, { role }))}</p><a href="${esc(people)}" id="fd-people">${esc(H.people.link)}</a></div></section>`;
  }
  // ---------- 1b. Recommended for you (#/skills; "Explore careers" until 2026-12-02, v19 B5 before that) ----------
  // The résumé first, full width: its box, then the person's level as four chips (you.level, else the guess:
  // levelGuess), then up to ten roles that fit (Launcher.recommend over the rough read, Atlas.roughFit) in two groups,
  // "Closest to your background" and "A step away", and about ten open postings that fit at that level (Find jobs'
  // search and Fit order, Jobs.answer through jobsData(), with its worker or without). Each role row fills its band as
  // the matcher reads the role at the level (matchRole, two at a time) and its open postings at the level once the
  // postings answer (the all-levels count until then). Under all of it, every role by field as before: the prefix search
  // over every role, the field tiles, a field's roles. The pure parts are web/launcher.js. The hash keeps the field open
  // and the query (#/skills?field=…&q=…), written with replaceState.
  const matchCache = new Map();   // roleId|step|résumé text -> one matcher run per role per level per résumé: { roleId, label, n, m, band, r, R }
  // step: the role page's level (entry, mid, senior, lead or all); without one, defaultLevel(). A step the role has no
  // posting at, asked for by Recommended for you, reads the role at every level instead.
  async function matchRole(id, step) {
    const level = step || defaultLevel(), key = id + "|" + level + "|" + state.resume.text;
    if (matchCache.has(key)) return matchCache.get(key);
    const R = await Atlas.role(id); const { M, bands, group } = await Atlas.matcher(R);
    let slice = level === "all" ? R.jobs : R.jobs.filter(j => Atlas.stepOf(j) === level);
    if (step && !slice.length) slice = R.jobs;
    const r = M.match(state.resume.text, { jobs: slice, familyJobs: R.jobs, label: R.role.label }, { level: LEVEL_OPT[level], ladder: R.role.ladder });
    const c = Launcher.coreOf(r.rows);
    const out = { roleId: R.role.id, label: R.role.label, n: c.n, m: c.m, band: Matcher.bandOf(r.overall, bands, group) || null, r, R };
    matchCache.set(key, out);
    saveReadFor(out, state.resume);   // the read goes up once per résumé and role (step 3); nothing waits on it
    return out;
  }
  // a match result's gap rows in the shape gapRows reads (what gapsFor builds for the picker)
  const rowsOf = r => { const rows = r.rows, by = st => rows.filter(x => x.status === st && x.tier !== "diff"); return { coreGaps: rows.filter(x => x.tier === "core" && (x.status === "gap" || x.status === "thin")).sort((a, b) => b.w - a.w), gaps: by("gap"), thin: by("thin") }; };
  async function skillsScreen() {
    const C = Launcher.COPY, RC = C.rec;
    crumbs([[CM.home, "#/home"], [CM.bar.skills, null]]); showAside(null);
    page(`<h1>${esc(C.heading)}</h1><p class="lead">${esc(CM.loadingRoles)}</p>`);
    const here = () => Routes.parseRoute(location.hash).name === "skills";
    // The launcher opens for everyone; the map has its own section, Build skills (decision K, 2026-11-10, revising
    // E1). No sign-in line here since 2026-11-12: the sign-in opens by its own address (#/signin) only.
    const ix = await Atlas.index(); await Atlas.product().catch(console.error);   // the Product tile carries its roles
    if (!here()) return;
    const ch = levelsOn() ? await levelChoice() : null;   // the level filter on the role lists (3a' below)
    if (!here()) return;
    const F = Launcher.fields(ix), q0 = Routes.parseRoute(location.hash).query;
    const s = { q: q0.q || "", field: F.some(f => f.id === q0.field) ? q0.field : null, change: false };
    const writeHash = () => { const p = new URLSearchParams(); if (s.q.trim()) p.set("q", s.q.trim()); if (s.field) p.set("field", s.field); const next = "#/skills" + (p.toString() ? "?" + p : ""); if (location.hash !== next) history.replaceState(null, "", location.pathname + location.search + next); };
    // ---- under the résumé: the search, the tiles, a field's roles ----
    // a row carries its role's postings by level (the index's role) for the level line and the filter
    const ixr = r => { const x = ix.roles[r.id] || {}; return { ...r, set: x.set, byLevel: x.byLevel, ladderKey: x.ladderKey, ladderLevels: x.ladderLevels }; };
    const row = (r, withField) => `<a class="r" href="#/role/${esc(r.id)}"><span class="t">${esc(r.label)}</span><span class="n">${esc(Launcher.fill(C.open, { open: fmt(r.nOpen) }))}</span>${levelLine(ixr(r), ch)}<span class="m">${withField && r.field ? esc(r.field.label) + " · " : ""}${r.asks.length ? esc(Launcher.fill(C.asks, { asks: r.asks.join(", ") })) : ""}</span></a>`;
    const tiles = on => `<div class="fcards lf-tiles">${F.map(f => `<button type="button" class="fcard${on === f.id ? " on" : ""}" data-field="${esc(f.id)}" aria-pressed="${on === f.id}"><span class="t">${esc(f.label)}</span><span class="n">${esc(Launcher.fill(f.roles.length === 1 ? C.tileOne : C.tile, { roles: f.roles.length, open: fmt(f.nOpen) }))}</span></button>`).join("")}</div>`;
    // the rows a list shows: every one, or with the level filter those with postings at a checked level (3a')
    const byOpen = (a, b) => b.nOpen - a.nOpen;
    let listed = null;   // { rows, withField } of the list on screen, for a change of box
    const rowsHtml = () => { const f = levelRoles(listed.rows.map(ixr), ch, byOpen); return { html: f.shown.map(r => row(r, listed.withField)).join(""), f }; };
    const list = (rows, withField) => {
      listed = { rows, withField };
      if (!ch) return `<div class="list">${rows.map(r => row(r, withField)).join("")}</div>`;
      return `${levelBox(rows.map(ixr), ch)}<div class="list" id="lf-list"></div>`;   // drawList fills it
    };
    const left = () => {
      listed = null;
      if (s.q.trim()) { const hits = Launcher.searchRoles(ix, s.q); return hits.length ? `<p class="lf-lab">${esc(Launcher.hitsLine(hits.length))}</p>${list(hits, true)}` : `<p class="lf-lab">${esc(C.noHit)}</p>${tiles(null)}`; }
      // a picked field's roles take the tiles' place (owner, 2026-11-01), with the way back to the tiles above them
      const f = F.find(x => x.id === s.field);
      if (f) return `<p class="lf-lab"><button type="button" class="linkish link lf-back" id="lf-back">${esc(C.backToFields)}</button></p><section class="lf-field"><h2>${esc(f.label)}</h2><p class="small muted">${esc(Launcher.fill(f.roles.length === 1 ? C.fieldLineOne : C.fieldLine, { roles: f.roles.length, open: fmt(f.nOpen) }))}</p>${list(f.roles, false)}</section>`;
      return `<p class="lf-lab">${esc(C.pickField)}</p>${tiles(null)}`;
    };
    // a change of box draws the rows and the note again; the boxes stay, and the focus with them
    const drawList = () => { if (!listed || !$("#lf-list")) return; const { html, f } = rowsHtml(); $("#lf-list").innerHTML = html; $("#lvf-note").innerHTML = levelNote(ch, f); };
    // ---- the top: the résumé, the level it assumed, the roles and the jobs that fit ----
    // rec: what the résumé on file gives at the level: the roles (Launcher.recommend), each role's read ({ band, n, m },
    // or null when the read failed; absent while it runs), the open postings per role key at the level (null until the
    // postings answer), the jobs that fit and their fits. ticket: a later level or résumé wins over an earlier read.
    const rec = { text: null, level: null, roles: null, failed: false, reads: new Map(), counts: null, keyOf: id => id, jobs: null, fits: {}, total: 0, jobsFailed: false, ticket: 0 };
    const four = l => Launcher.FOUR_OF[l] || "associate";
    const levelWord = l => Copy.jobs.levels[four(l)] || "";
    const you = `<p class="small muted lf-you"><a href="#/you">${esc(C.you)}</a></p>`;
    const resumeBox = () => {
      if (!state.resume || s.change) return `<section class="lf-step"><h2>${esc(C.resume.heading)}</h2>${state.resume ? "" : `<div class="chips lf-assume" role="group" aria-label="${esc(RC.assumeAria)}"><button type="button" class="chip" id="lf-add">${esc(RC.noResume)}</button></div>`}${resumeForm()}</section>`;
      return `<section class="lf-step"><h2>${esc(C.resume.heading)}</h2><p class="small muted">${esc(state.resume.name)} · ${esc(Routes.You.aiRead(state.resume) ? C.resume.onFile : C.resume.onFileLocal)} · <button type="button" class="linkish link" id="lf-change">${esc(C.resume.change)}</button></p></section>`;
    };
    // what the results assume, as chips over them: the level, one tap to change (the chip pressed is the level used)
    const assume = () => {
      if (!state.resume || s.change || !rec.level) return "";
      const g = levelGuess(), from = g && four(g.level) === four(rec.level) ? g.from : "you";
      return `<div class="lf-assume" id="lf-assume" role="group" aria-label="${esc(RC.assumeAria)}"><p class="lf-lab">${esc(RC.levelLab)}</p><div class="chips">${Launcher.LEVEL_CHOICES.map(l => `<button type="button" class="chip${four(rec.level) === l ? " on" : ""}" data-level="${l}" aria-pressed="${four(rec.level) === l}">${esc(Copy.jobs.levels[l])}</button>`).join("")}</div><p class="small muted">${esc(RC.from[from] || RC.from.you)}</p></div>`;
    };
    // the roles the person aims at (you.aim, State.AIM_MAX at most): optional. A role search adds one, a chip's ×
    // removes it; each change is kept (and goes with the account) and the roles below are drawn again, the aimed ones
    // first in their group (Launcher.recommend). The search is every role of every field (Routes.OpenFlow.named).
    const aimRoles = Routes.OpenFlow.named(roleIndex(treeRoles(ix, true), ix));
    const aimName = id => (aimRoles.find(r => r.id === id) || {}).name || (ix.roles[id] || {}).label || id;
    const aimIds = () => ((state.you || {}).aim || []).filter(id => ix.roles[id]);
    const aimMax = (window.State && State.AIM_MAX) || 3;
    const aimBox = () => {
      if (!state.resume || s.change) return "";
      const ids = aimIds(), full = ids.length >= aimMax;
      const chips = ids.length ? `<div class="sp-picked">${ids.map(id => `<span class="chip on sp-role">${esc(aimName(id))}<button type="button" data-aim-drop="${esc(id)}" aria-label="${esc(fill(RC.aimRemove, { role: aimName(id) }))}">×</button></span>`).join("")}</div>` : "";
      return `<section class="lf-aim" id="lf-aim" aria-labelledby="lf-aim-h"><p class="lf-lab" id="lf-aim-h">${esc(RC.aimHead)}</p><p class="small muted">${esc(RC.aimLead)}</p>${chips}<div class="sp-ta" id="lf-aim-search"></div>${full ? `<p class="small muted">${esc(RC.aimFull)}</p>` : ""}</section>`;
    };
    const setAim = ids => {
      const y = { ...(state.you || {}) };
      if (ids.length) y.aim = ids.slice(0, aimMax); else delete y.aim;
      state.you = y; store.set("you", state.you); syncProfile();
      drawSide(); const q = $("#lf-aim-q"), back = q && !q.disabled ? q : main.querySelector("#lf-aim [data-aim-drop]"); if (back) back.focus({ preventScroll: true });
      if (rec.roles) compute();
    };
    const readOf = id => rec.reads.get(id);
    const countLine = r => { const c = rec.counts && rec.counts[rec.keyOf(r.id)]; return c != null ? fill(RC.openAt, { n: fmt(c), level: levelWord(rec.level) }) : fill(RC.openAll, { n: fmt(r.nOpen) }); };
    const fitWord = f => f === undefined ? RC.reading : !f ? "" : f.band ? Launcher.BAND_LABEL[f.band] || "" : fill(RC.nOfM, { n: f.n, m: f.m });
    const roleRow = r => `<a class="r" href="#/role/${esc(r.id)}/fit" data-rec-role="${esc(r.id)}"${r.aimed ? " data-aimed" : ""}><span class="t">${esc(r.label)}</span><span class="n">${esc(fitWord(readOf(r.id)))}</span><span class="m">${r.aimed ? esc(RC.aimed) + " · " : ""}${esc(r.field.label)} · ${esc(countLine(r))}</span></a>`;
    const group = (key, h, note, rows) => rows.length ? `<section class="lf-group" data-group="${key}"><h3>${esc(h)}</h3><p class="small muted">${esc(note)}</p><div class="list">${rows.map(roleRow).join("")}</div></section>` : "";
    const jobsHref = extra => "#/jobs?" + Jobs.stateQuery({ level: four(rec.level), sort: "fit", ...extra }, "newest");
    const jobRow = j => { const f = rec.fits[j.id]; return `<a class="r" href="${esc(jobsHref({ open: j.id }))}" data-rec-job="${esc(j.id)}"><span class="t">${esc(j.title)}</span><span class="n">${esc(j.company)}</span><span class="m">${esc([Jobs.levelLabel(j), j.location.length > 48 ? j.location.slice(0, 45).replace(/[\s;,]+[^\s;,]*$/, "") + "…" : j.location, f ? fill(RC.jobFit, { n: f.n, m: f.m }) : ""].filter(Boolean).join(" · "))}</span></a>`; };
    const results = () => {
      if (!state.resume || s.change) return "";
      if (!rec.roles) return `<p class="small muted">${esc(rec.failed ? C.resume.failed : C.resume.reading)}</p>`;
      const { near, far } = rec.roles;
      const roles = near.length + far.length
        ? `<h2 class="lf-rh">${esc(fill(RC.rolesHead, { level: levelWord(rec.level) }))}</h2><div class="lf-groups">${group("near", RC.near, RC.nearNote, near)}${group("far", RC.far, RC.farNote, far)}</div><p class="small muted">${esc(RC.ranked)}</p>`
        : `<p>${esc(RC.rolesNone)}</p>`;
      const list = rec.jobsFailed ? `<p class="small muted">${esc(RC.jobsFailed)}</p>`
        : !rec.jobs ? `<p class="small muted">${esc(RC.jobsLoading)}</p>`
        : rec.jobs.length ? `<div class="list">${rec.jobs.map(jobRow).join("")}</div><p><a class="btn" href="${esc(jobsHref({}))}" id="lf-alljobs">${esc(fill(RC.jobsAll, { n: fmt(rec.total) }))}</a></p>`
        : `<p class="small muted">${esc(RC.jobsNone)}</p>`;
      return `<section class="lf-roles">${roles}</section><section class="lf-jobs"><h2 class="lf-rh">${esc(RC.jobsHead)}</h2><p class="small muted">${esc(fill(RC.jobsLead, { level: levelWord(rec.level) }))}</p>${list}</section>`;
    };
    // the read of everything at the level: the roles at once, then their reads two at a time in the order shown, and
    // the postings (one question: the level's postings in the Fit order, with the count per role)
    async function compute() {
      const t = ++rec.ticket, text = state.resume.text, live = () => t === rec.ticket && here() && state.resume && state.resume.text === text;
      let rg;
      try { rg = await rough(); } catch (e) { console.error(e); if (live()) { rec.failed = true; drawRec(); } return; }
      if (!live()) return;
      if (!rec.level) { const g = levelGuess(); rec.level = g ? g.level : "associate"; }
      rec.roles = Launcher.recommend(ix, rg, { level: rec.level, aim: (state.you || {}).aim });
      rec.failed = false; rec.reads = new Map(); rec.counts = null; rec.jobs = null; rec.fits = {}; rec.jobsFailed = false;
      drawSide();
      const ids = [...rec.roles.near, ...rec.roles.far].map(r => r.id), step = Launcher.STEP_OF[rec.level];
      let i = 0;
      const next = async () => {
        while (i < ids.length) {
          const id = ids[i++]; let f = null;
          try { f = await matchRole(id, step); } catch (e) { console.error(e); }
          if (!live()) return;
          rec.reads.set(id, f ? { band: f.band, n: f.n, m: f.m } : null); drawRec();
        }
      };
      next(); next();
      try {
        const J = await jobsData(); if (!live()) return;
        const keys = [...new Set(ids.map(id => J.ctx.roleKey(id)))];
        const ans = await J.search.query({ q: "", filter: Jobs.filterOf({ level: four(rec.level) }), sort: "fit", page: 1, open: "", have: rg.shown ? [...rg.shown] : null, me: rec.level, facets: { role: keys }, quick: [] });
        if (!ans || !live()) return;
        rec.keyOf = J.ctx.roleKey; rec.counts = ans.counts.role || {}; rec.fits = ans.fits || {}; rec.total = ans.total;
        rec.jobs = ans.rows.filter(r => (rec.fits[r.id] || {}).n > 0).slice(0, 10);
      } catch (e) { console.error(e); if (!live()) return; rec.jobsFailed = true; }
      drawRec();
    }
    const start = () => { if (state.resume && !s.change && rec.text !== state.resume.text) { rec.text = state.resume.text; rec.roles = null; rec.level = null; compute(); } };
    const drawRec = () => { const el = $("#lf-rec"); if (el) el.innerHTML = results(); };
    const wireSide = () => {
      if ($("#drop")) wireResumeForm(() => { s.change = false; drawSide(); start(); });
      const chg = $("#lf-change"); if (chg) chg.onclick = () => { s.change = true; drawSide(); const p = $("#file-pick"); if (p) p.focus(); };
      const add = $("#lf-add"); if (add) add.onclick = () => { const p = $("#file-pick"); if (p) p.focus(); };
      // a level chip: kept as the person's level (you.level, every screen's default), and everything here redrawn at it
      main.querySelectorAll("#lf-assume [data-level]").forEach(b => b.onclick = () => {
        const l = b.dataset.level; if (four(rec.level) === l) return;
        setLevel(l); rec.level = l;
        // the level picked, as one event (2026-12-02), behind its flag until the events table has the level column
        if (levelEventOn()) track("level_set", { surface: "skills", level: l });
        b.focus(); compute();
      });
      // the roles aimed at: the search adds one, a chip's × removes it
      const box = $("#lf-aim-search");
      if (box) roleSearch(box, { id: "lf-aim-q", roles: aimRoles, picked: aimIds, value: s.aimQ || "", placeholder: RC.aimSearch, label: RC.aimLabel, none: RC.aimNone, full: aimIds().length >= aimMax,
        onInput: q => { s.aimQ = q; }, onPick: id => setAim([...aimIds(), id]) });
      main.querySelectorAll("#lf-aim [data-aim-drop]").forEach(b => b.onclick = () => setAim(aimIds().filter(id => id !== b.dataset.aimDrop)));
    };
    // a redraw keeps the focus on the level chip the person used (B-12), or in the aim search: both are drawn anew
    // with the rest
    const drawSide = () => {
      const a = document.activeElement, lvl = a && a.closest && a.closest("#lf-assume [data-level]") ? a.dataset.level : null, inAim = !!(a && a.id === "lf-aim-q");
      $("#lf-side").innerHTML = resumeBox() + assume() + aimBox() + `<div id="lf-rec" aria-live="polite">${results()}</div>` + you; wireSide();
      const again = lvl ? main.querySelector(`#lf-assume [data-level="${lvl}"]`) : inAim ? $("#lf-aim-q") : null; if (again) again.focus({ preventScroll: true });
    };
    // focus follows the person (B-12): a tile hands it to the field's first role, the way back to the tile it came from
    const wireLeft = () => {
      main.querySelectorAll("[data-field]").forEach(b => b.onclick = () => { s.field = b.dataset.field; s.q = ""; $("#lf-q").value = ""; drawLeft(); const r = main.querySelector("#lf-body .lf-field a.r"); if (r) r.focus(); });
      const back = $("#lf-back"); if (back) back.onclick = () => { const was = s.field; s.field = null; drawLeft(); const t = was && main.querySelector(`#lf-body [data-field="${CSS.escape(was)}"]`); if (t) t.focus(); };
    };
    const drawLeft = () => { $("#lf-body").innerHTML = left(); wireLeft(); if (ch && listed) { drawList(); wireLevelBox($("#lf-body"), ch, drawList); } writeHash(); };
    page(`<h1>${esc(C.heading)}</h1><p class="lead lf-lead">${esc(Launcher.lead(ix))} <a href="#/explore?view=map" class="lf-map">${esc(C.mapLink)}</a></p>
      <div class="lf lf-one"><div class="lf-side" id="lf-side"></div><section class="lf-main" aria-labelledby="lf-browse-h"><h2 class="lf-rh" id="lf-browse-h">${esc(C.browse)}</h2><input type="search" class="lf-q" id="lf-q" value="${esc(s.q)}" placeholder="${esc(C.search)}" aria-label="${esc(C.searchLabel)}" autocomplete="off"><div id="lf-body"></div></section></div>`);
    main.firstElementChild.classList.add("wide", "lf-page");
    let timer = null;
    $("#lf-q").oninput = e => { clearTimeout(timer); timer = setTimeout(() => { s.q = e.target.value; drawLeft(); }, 150); };
    drawLeft(); drawSide(); start();
  }

  // ---------- 1b'. The apprentice map: the sign-in and #/map (the build plan's B2; web/auth.js) ----------
  // The map is read once per page and per person; a missing file is not kept, so the next visit reads again.
  let mapHeld = null;   // { uid, map }
  // where the person stands: MapGate's answer ("signin", "map", "waiting"), or "failed" when the read failed
  async function mapGate() {
    const session = await Auth.session();
    if (!session) return { gate: MapGate.next({ enabled: true, session: null }), map: null };
    let map = mapHeld && mapHeld.uid === session.uid ? mapHeld.map : null;
    if (!map) {
      try { map = await Auth.readMap(session); if (map) mapHeld = { uid: session.uid, map }; }
      catch (e) { console.error(e); return { gate: "failed", map: null }; }
    }
    return { gate: MapGate.next({ enabled: true, session, hasMap: !!map }), map };
  }
  // #/signin, invited mode: what Build skills is, an email, Email me a code, then the sent state with the code box (the
  // email's link works too), the refused line (with a way
  // to ask for an invite and the way back to Explore careers) or the failure. A session already on file goes to the
  // map, or to the map's own address the sign-in came from (?next=, MapGate.landing). GoTrue sends the link to an
  // existing user only (web/auth.js), and always to #/map: the next hash waits in maps.next until the link lands.
  async function signinScreen() {
    const S = Copy.signin;
    crumbs([[S.crumb, null]]); showAside(null);
    if (accountsOn()) { codeSignin(); return; }
    const q = Routes.parseRoute(location.hash).query, next = MapGate.landing(q.next);
    if (Auth.stored()) { toHash(next); return; }
    const expired = q.expired === "1";
    page(`<h1>${esc(S.heading)}</h1><p class="lead">${esc(S.mapLine)}</p><p>${esc(S.lead)}</p>${expired ? `<p class="si-no">${esc(S.expired)}</p>` : ""}
      <form class="si" id="si" novalidate><input type="email" id="si-email" required autocomplete="email" placeholder="${esc(S.emailPlaceholder)}" aria-label="${esc(S.email)}"><button class="btn primary" type="submit" id="si-send">${esc(S.button)}</button></form>
      <div class="si-out" id="si-out" aria-live="polite"></div>
      <p class="small muted si-note">${esc(S.note)} <a href="#/skills" id="si-explore">${esc(S.explore)}</a></p>`, true);
    const out = $("#si-out"), send = $("#si-send");
    $("#si").onsubmit = async e => {
      e.preventDefault();
      const email = $("#si-email").value.trim();
      send.disabled = true; out.innerHTML = `<p class="small muted">${esc(S.sending)}</p>`;
      try { if (next !== "#/map") localStorage.setItem("maps.next", next); else localStorage.removeItem("maps.next"); } catch { }   // no stale page from an earlier send
      const r = await Auth.sendLink(email);
      send.disabled = false;
      if (Routes.parseRoute(location.hash).name !== "signin") return;
      const refused = !r.ok && r.message === S.refused;
      const ask = refused && feedbackOn() ? `<button type="button" class="linkish link" id="si-ask">${esc(S.askInvite)}</button> · ` : "";
      // sent: the email carries a code and a link, so the page takes the code here (the link lands on #/map as before)
      out.innerHTML = r.ok ? `<div class="wait"><b>${esc(S.sent)}</b><p class="small muted">${esc(fill(S.sentTo, { email }))} ${esc(S.sentLink)}</p></div>
          <form class="si" id="si-codeform" novalidate><input type="text" id="si-code" class="si-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" placeholder="${esc(S.codePlaceholder)}" aria-label="${esc(S.code)}"><button class="btn primary" type="submit" id="si-verify">${esc(S.verify)}</button></form>
          <div class="si-out" id="si-codeout" aria-live="polite"></div>`
        : `<p class="si-no">${esc(r.message || S.failed)}</p>${refused ? `<p class="small si-ask">${ask}<a href="#/skills">${esc(S.explore)}</a></p>` : ""}`;
      const ex = $("#si-explore"); if (ex) ex.hidden = refused;   // the way back once: under the refused line when it shows
      const b = $("#si-ask"); if (b) b.onclick = () => openFeedback({ prompted: false, lead: FB.inviteLead, email });
      const cf = $("#si-codeform");
      if (cf) {
        const cout = $("#si-codeout"), vb = $("#si-verify");
        cf.onsubmit = async ev => {
          ev.preventDefault();
          vb.disabled = true; cout.innerHTML = `<p class="small muted">${esc(S.verifying)}</p>`;
          const v = await Auth.verifyCode(email, $("#si-code").value);
          if (Routes.parseRoute(location.hash).name !== "signin") return;
          if (!v.ok) { vb.disabled = false; cout.innerHTML = `<p class="si-no">${esc(v.message || S.codeWrong)}</p>`; return; }
          linkEmail(email);
          try { localStorage.removeItem("maps.next"); } catch { }   // the code lands here; no link will read it
          toHash(next); if (location.hash === next) route();
        };
        setTimeout(() => { const i = $("#si-code"); if (i) i.focus(); }, 0);
      }
    };
  }
  // the code flow (step 2): the email, then the six-digit code, then back to where the person came from (?next=);
  // a session on file goes there at once. The verified address is kept as the door's, so the campus rule reads it.
  // With accounts for everyone (2026-12-02) the page is the way into every route: `next` is the address asked for
  // (Gate.landing: an in-app hash, else Find jobs), kept in this browser as the email goes out (Auth.rememberNext), so the
  // email's link (web/signin.html) comes back to it too. A failed send says why; web/auth.js logs it (capture).
  function codeSignin() {
    const S = Copy.signin, next = Gate.landing(Routes.parseRoute(location.hash).query.next);
    if (Auth.stored()) { toHash(next); return; }
    if (window.Capture) Capture.cta("signin", "shown");
    let email = doorKept().email || "";
    const draw = (step, msg) => {
      page(`<h1>${esc(S.heading)}</h1><p class="lead">${esc(S.codeLead)}</p>${msg ? `<p class="si-no">${esc(msg)}</p>` : ""}
        ${step === "email" ? `<form class="si" id="si" novalidate><input type="email" id="si-email" required autocomplete="email" placeholder="${esc(S.codeEmailPlaceholder)}" aria-label="${esc(S.email)}" value="${esc(email)}"><button class="btn primary" type="submit" id="si-send">${esc(S.codeButton)}</button></form>`
          : `<div class="wait"><b>${esc(fill(S.codeSent, { email }))}</b></div>
             <form class="si" id="si" novalidate><input type="text" id="si-code" class="si-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" placeholder="${esc(S.codePlaceholder)}" aria-label="${esc(S.code)}"><button class="btn primary" type="submit" id="si-send">${esc(S.verify)}</button></form>
             <p class="si-again"><button type="button" class="linkish link" id="si-again">${esc(S.another)}</button><button type="button" class="linkish link" id="si-change">${esc(S.changeEmail)}</button></p>`}
        <div class="si-out" id="si-out" aria-live="polite"></div>
        <p class="small muted si-note">${esc(S.codeNote)}</p>`, true);   // no "without one" link: every route needs the session
      const here = () => Routes.parseRoute(location.hash).name === "signin";
      const send = $("#si-send"), out = $("#si-out");
      if (step === "email") {
        $("#si").onsubmit = async e => {
          e.preventDefault(); email = $("#si-email").value.trim();
          send.disabled = true; out.innerHTML = `<p class="small muted">${esc(S.sending)}</p>`;
          Auth.rememberNext(next);
          const r = await Auth.sendCode(email);
          if (!here()) return;
          if (r.ok) { if (window.Capture) Capture.cta("signin", "click"); draw("code"); } else draw("email", r.message || S.failed);
        };
        setTimeout(() => { const i = $("#si-email"); if (i) i.focus(); }, 0);
      } else {
        $("#si").onsubmit = async e => {
          e.preventDefault(); const code = $("#si-code").value;
          send.disabled = true; out.innerHTML = `<p class="small muted">${esc(S.verifying)}</p>`;
          const r = await Auth.verifyCode(email, code);
          if (!here()) return;
          if (!r.ok) { draw("code", r.message || S.codeWrong); return; }
          try { localStorage.setItem("door.email", r.session.email || email); localStorage.setItem("door.seen", "1"); } catch { }
          if (window.Capture) Capture.cta("signin", "done");
          noteSignedIn();
          try { localStorage.removeItem(Auth.NEXT_KEY); } catch { }   // the code lands here; no link will read it
          await syncAccount();   // this browser's copy goes up at a first sign-in, else the account's comes down
          out.innerHTML = `<p class="small">${esc(fill(S.done, { email: r.session.email || email }))}</p>`;
          toHash(next); if (location.hash === next) route();
        };
        $("#si-again").onclick = async () => { const r = await Auth.sendCode(email); if (here()) draw("code", r.ok ? null : (r.message || S.failed)); };
        $("#si-change").onclick = () => draw("email");
        setTimeout(() => { const i = $("#si-code"); if (i) i.focus(); }, 0);
      }
    };
    draw("email");
  }
  // #/map, the Build skills section (decision K, 2026-11-10): it walks a person through what is missing, in order.
  // Without a session, the sign-in, which comes back to the same address (MapGate.signinHash); with a session and no
  // map file, the tree form as the section's first step (with TREE_ENABLED off, the waiting line); with a map, its two
  // pages (below; #/map and the old #/map?tab=tree become #/map/quests and #/map/tree in place). MAPS_ENABLED off: the
  // launcher. The top bar holds the way to the other sections, so no screen here repeats it.
  async function mapScreen() {
    const MC = Copy.map;
    crumbs([]); showAside(null);
    if (!mapsOn()) { toHash("#/skills"); return; }
    // the skill tree off (CONFIG.SKILL_TREE_ENABLED, 2026-11-27): #/map is the open flow for everyone, a session
    // included; no map file is read and no tree, Quests page or #/map/start draws
    if (!skillTreeOn() && openOn()) { await openScreen(); return; }
    page(`<h1>${esc(MC.heading)}</h1><p class="lead">${esc(MC.loading)}</p>`, true);
    const g = await mapGate();
    if (Routes.parseRoute(location.hash).name !== "map") return;
    // no session: the open tree when its flag is on (2026-11-11; below), else the sign-in with the map's own address
    if (g.gate === "signin") { if (openOn()) { await openScreen(); return; } toHash(MapGate.signinHash(location.hash)); return; }
    const out = `<button type="button" class="linkish link" id="map-out">${esc(MC.signOut)}</button>`;
    const build = Routes.parseRoute(location.hash).query.build === "1";
    // "Start a side project" (2026-11-11): #/map/start with the flag on, and the first step for a person with no map
    // yet; with the flag off #/map/start lands on the Quests page below (or the tree form when there is no map)
    const startAsked = Routes.parseRoute(location.hash).parts[1] === "start";
    if (questsOn() && (g.gate === "map" || g.gate === "waiting") && (startAsked || (g.gate === "waiting" && !build))) {
      if (!startAsked) history.replaceState(null, "", location.pathname + location.search + "#/map/start");
      await startScreen(g.map, out);
      return;
    }
    if (g.gate === "map" && !(build && treeOn() && selfServe(g.map))) {
      const ix = await Atlas.index().catch(e => { console.error(e); return null; });   // what a skill is, its area, the co-asked pairs
      const R0 = Routes.parseRoute(location.hash);
      if (R0.name !== "map") return;
      const sub = R0.parts[1] === "tree" || (R0.parts[1] !== "quests" && R0.query.tab === "tree") ? "tree" : "quests";
      const p = new URLSearchParams(R0.search); p.delete("tab");
      const want = `#/map/${sub}` + (p.toString() ? "?" + p : "");
      if (location.hash !== want) history.replaceState(null, "", location.pathname + location.search + want);
      drawMap(g.map, ix, out);
      if (selfServe(g.map)) setTimeout(() => { if (Routes.parseRoute(location.hash).name === "map") maybePrompt("map", { treeOpened: true }); }, 1500);
    } else if (treeOn() && (g.gate === "waiting" || g.gate === "map")) {
      await treeForm(out, !g.map);
      if (Routes.parseRoute(location.hash).name !== "map") return;
    } else {
      page(`<h1>${esc(MC.heading)}</h1><p class="lead">${esc(g.gate === "failed" ? MC.failed : MC.waiting)}</p><p class="small muted">${out}</p>`, true);
      main.firstElementChild.classList.add("roomy");
    }
    $("#map-out").onclick = async () => { await signOutAll(); location.hash = "#/skills"; };
  }
  // ---------- the self-serve tree (the visitor journey, step 4, 2026-11-05) ----------
  // A signed-in person with no map builds one here: the résumé on file (or the drop zone), a field, the role the tree
  // builds on, up to three more roles of the field, a posting to paste if they have one. POST /api/tree grounds the
  // class with the atlas's own modules and writes maps/<uid>/map.json; the map screen then reads it as any map. A map
  // the owner wrote by hand is never overwritten (409): the form says so. The site's own map carries
  // student.self_serve, and its screen gets the line "Built from your résumé on …" with the way back here (?build=1).
  const treeOn = () => mapsOn() && !!(window.CONFIG || {}).TREE_ENABLED;
  // who sees a door into the map: the top bar's Build skills and the fit screen's "Get your tree" (decision K,
  // 2026-11-10). The tree must be on, and the person must be able to sign in: anyone with accounts on, else only a
  // session on this browser (the invited map users). A visitor who cannot sign in never sees a door that refuses them.
  const buildOn = () => treeOn() && (accountsOn() || !!Auth.stored() || openOn());
  // The open tree (2026-11-11, CONFIG.OPEN_TREE_ENABLED): a visitor with no session gives an email, a résumé and the
  // roles, and the tree is grounded in this browser (web/apprentice.js, loaded then) and kept in localStorage under
  // open.tree; nothing is written to the maps bucket and no function is called. The email goes to the waitlist table
  // under its `build` source. Under the tree: two projects from the tree and the standards file (web/preview.js, no
  // model) and the booking card (CONFIG.BOOKING_TALLY). The quest pages and #/map/start stay a session's.
  const openOn = () => treeOn() && !!(window.CONFIG || {}).OPEN_TREE_ENABLED;
  const OPEN_KEY = "open.tree";
  // The open tree's build quests (2026-11-11, CONFIG.OPEN_QUESTS_ENABLED): once the tree is built, POST /api/open asks
  // Claude Opus 5.5 for three portfolio projects (the generator of /api/quests, no session; web/api/open.js holds the
  // caps). They become cards of the map held in this browser (Quests.cardOf). With SKILL_TREE_ENABLED on they are the
  // Quests page a signed-in person has, with Start, Mark shipped and Skip kept in open.tree; off, they are the three
  // cards of #/map/projects and the one picked (projectsScreen). When the function refuses or fails, the two projects
  // of web/preview.js show instead.
  const openQuestsOn = () => openOn() && !!(window.CONFIG || {}).OPEN_QUESTS_ENABLED;
  // The skill tree and its pages (CONFIG.SKILL_TREE_ENABLED, 2026-11-27, owner): off, #/map is the open flow for
  // everyone, a session included (mapScreen): the questions, then #/map/projects. The tree is still grounded here,
  // since the projects aim at its gaps; no page draws it.
  const skillTreeOn = () => !!(window.CONFIG || {}).SKILL_TREE_ENABLED;
  // The guided front door (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; the spec's 3.2 and 3.3): the open flow asks three
  // questions (Routes.OpenFlow.FRONT, the email on the third), the wait says what is happening, and the projects page
  // offers "Tune these projects" (OpenFlow.TUNE). It needs the build quests on and the skill tree off. Off: as before.
  // The intake is finished when the tree is held here (openTree() returns it: the three answers were taken and the
  // resume read against the postings); frontDone() says so for the screens that wait on it.
  const frontDoorOn = () => !!(window.CONFIG || {}).FRONT_DOOR_ENABLED && openQuestsOn() && !skillTreeOn();
  const frontDone = () => !!openTree();
  // The owner's run-through (2026-12-06), with the front door. UAT_COPY_ENABLED: the words he asked for (the door's
  // examples say "Example" and their kind, no Ask box on the door, no "Go on to …" and no Jobs that fit you and Who to
  // meet under home's cards, "These don't suit me", the levels as uatLevels says, "See generated projects", the
  // prompt's heading, the wait's couple of minutes); words only, nothing stored, sent or counted changes.
  // UAT_LAYOUT_ENABLED: body.uat-layout (frontLook) centers the flow's screens (style.css "the UAT layout pass") and
  // question 1's company is the shared chip with nothing left over after a pick. Off: every screen as before.
  const uatCopyOn = () => frontDoorOn() && !!(window.CONFIG || {}).UAT_COPY_ENABLED;
  const uatLayoutOn = () => frontDoorOn() && !!(window.CONFIG || {}).UAT_LAYOUT_ENABLED;
  // Milestone 3 of the run-through (2026-12-06), with the front door: FRONT_DOOR_CHAT_ENABLED the door of the Main mock
  // (chatDoor), CHAT_INTAKE_ENABLED the intake as one thread (web/intake_chat.js; chatScreen), ASK_THREAD_ENABLED the
  // setup chat in Ask's panel (askThread). The writer's switches (OPEN_COMPANIES_ENABLED, LINK_READER_ENABLED,
  // OPEN_ROLE_LABEL_ENABLED, COMPANY_LOOKUP_ENABLED) are read by web/api/open.js too. Off: every screen as before.
  const cfgOn = k => !!(window.CONFIG || {})[k];
  // A long resume and a refused write (CONFIG.RESUME_CUT_ENABLED, 2026-12-08; Routes.OpenFlow.cutResume and refusal):
  // sentText is the resume text a request sends (cut to the functions' cap with the flag on; as kept, off), and
  // resumeCutHtml the one line under "<name> is on file" when it was cut (none off, or within the cap)
  const resumeCutOn = () => cfgOn("RESUME_CUT_ENABLED");
  // The room's findings (2026-12-08; PLAN.md "The room's findings"), each with the front door's projects; off, as before:
  // OPEN_FOCUS_ENABLED the reason typed under "These don't suit me" kept as the person's focus (held.focus: a tag over the
  // cards, `focus` in every later write and adjust); ANSWERS_SIDEBAR_ENABLED "Change" opens every answer in the right
  // sidebar (answersSide); CARD_ADJUST_ENABLED "Make adjustments" on each card (the Explore panel, the cursor in Adjust);
  // PROJECT_SKETCH_ENABLED a fixed drawing per kind of project on each card and in the panel (web/sketch.js)
  const focusOn = () => frontDoorOn() && cfgOn("OPEN_FOCUS_ENABLED");
  const answersOn = () => frontDoorOn() && chatIntakeOn() && cfgOn("ANSWERS_SIDEBAR_ENABLED") && !!window.Sidebar && cfgOn("RIGHT_SIDEBAR_ENABLED");
  const cardAdjustOn = () => frontDoorOn() && cfgOn("CARD_ADJUST_ENABLED");
  const sketchOn = () => frontDoorOn() && cfgOn("PROJECT_SKETCH_ENABLED") && !!window.Sketch;
  // with RESUME_CUT_WORD_ENABLED (2026-12-08) the cut ends at a whole word (Routes.OpenFlow.wordCut)
  const cutWord = () => ({ word: cfgOn("RESUME_CUT_WORD_ENABLED") });
  const sentText = text => resumeCutOn() ? Routes.OpenFlow.cutResume(text, cutWord()).text : text;
  const resumeCutHtml = r => {
    if (!resumeCutOn() || !r) return "";
    const c = Routes.OpenFlow.cutResume(r.text, cutWord());
    return c.cut ? `<p class="small muted" id="resume-cut">${esc(fill(Copy.map.front.resume.cut, { read: fmt(c.words), total: fmt(c.totalWords) }))}</p>` : "";
  };
  // the one line of a refused write (Copy.map.front.refused, by the code's kind)
  const refusedLine = code => Copy.map.front.refused[Routes.OpenFlow.refusedKind(code)];
  const chatDoorOn = () => frontDoorOn() && cfgOn("FRONT_DOOR_CHAT_ENABLED");
  const chatIntakeOn = () => frontDoorOn() && cfgOn("CHAT_INTAKE_ENABLED") && !!(window.IntakeChat && window.IntakeThread);
  // the level words on screen: "Quick win" and "Stretch" with UAT_COPY_ENABLED, else the plain words of 2026-11-29
  const uatLevels = () => { const P = Copy.map.open.projects; return uatCopyOn() ? P.levelsUat : P.levelsPlain; };
  // Milestone 2 of the run-through (2026-12-06), each with the front door; off, each draws what it drew:
  // RIGHT_SIDEBAR_ENABLED the door's examples and home's Explore open in the right panel (UI.sidebar, web/sidebar.js);
  // PROJECT_SETS_ENABLED every write is a set kept in this browser (open.sets); BUILD_GUIDE_ENABLED and
  // SHARE_PROMPTS_ENABLED the picked project's Build and Share parts as the mocks; OPEN_ADJUST_ENABLED "Adjust this
  // project" in the Explore panel (the function reads the same line).
  const sidebarOn = () => frontDoorOn() && cfgOn("RIGHT_SIDEBAR_ENABLED") && !!window.Sidebar;
  const setsOn = () => frontDoorOn() && cfgOn("PROJECT_SETS_ENABLED");
  const buildGuideOn = () => frontDoorOn() && partsOn() && cfgOn("BUILD_GUIDE_ENABLED");
  const sharePromptsOn = () => frontDoorOn() && partsOn() && cfgOn("SHARE_PROMPTS_ENABLED");
  const adjustOn = () => sidebarOn() && cfgOn("OPEN_ADJUST_ENABLED");
  // the sets (PROJECT_SETS_ENABLED): newest first, in this browser only (never ACCOUNT_ITEM, cleared with PERSONAL_KEYS
  // and by forgetOpen); Quests.syncSets adds the held cards as a set when they are not the newest already
  const OPEN_SETS_KEY = "open.sets";
  const setsHeld = () => Quests.cleanSets(store.get(OPEN_SETS_KEY));
  // `fresh` (a write or an adjust just arrived): a new set whatever its ids, so a card rewritten under the same title
  // still leaves the set before it as it was
  const keepSet = (held, fresh) => {
    if (!setsOn() || !held || openHeld !== held) return setsHeld();
    const before = setsHeld(), now = new Date().toISOString();
    const s = fresh ? Quests.addSet(before, Quests.setOf(held, now)) : Quests.syncSets(before, held, now);
    if (fresh) setShown = null;   // a new set: home shows it, not an earlier one left open
    if (JSON.stringify(s) !== JSON.stringify(before)) store.set(OPEN_SETS_KEY, s);
    return s;
  };
  // a card by id: the held cards, then (with the sets on) every set's
  const cardById = (held, id) => setsOn() ? Quests.findCard(held, setsHeld(), id) : ((held.cards || []).find(x => x.id === id) || null);
  // More about you (2026-12-05, CONFIG.OPEN_EXTRAS_ENABLED, with the front door): an optional box under the resume on
  // question 2. The text is kept as typed in this browser only (open.extras: never in open.flow or open.tree, which the
  // account keeps; cleared by Forget, Start over and sign-out), and so are the files added under it (open.extras.items);
  // both are read at each write's send (writeOpen, one `extras` string); the tree keeps only whether a write carried
  // some (held.extras, home's chip). Never in an event, a log line or the Ask log.
  const openExtrasOn = () => frontDoorOn() && !!(window.CONFIG || {}).OPEN_EXTRAS_ENABLED;
  // screenshots under the box (2026-12-05, CONFIG.EXTRAS_IMAGE_ENABLED, with the box): the same button takes PNG, JPEG
  // and WebP, each scaled in this browser and read to text by /api/shot (web/shot.js); only the text becomes an item
  const extrasImageOn = () => openExtrasOn() && !!(window.CONFIG || {}).EXTRAS_IMAGE_ENABLED && !!window.Shot;
  const OPEN_EXTRAS_KEY = "open.extras", EXTRAS_MAX = 4000;
  const extrasTyped = () => { const v = store.get(OPEN_EXTRAS_KEY); return typeof v === "string" ? v : ""; };
  // The target (2026-12-05, CONFIG.OPEN_TARGET_ENABLED, with the front door): a student's target is a role, a level
  // and a company, and a posting is evidence about the company, never the target. find() adds only the company's
  // postings in reach (Jobs.inReach), reads a picked job above Senior by its title, company, role and place alone, and
  // keeps on the tree only what home's line and the request need (held.target: { company, n?, above? }); writeOpen sends
  // it as `target`. Off: no target on the tree, none in the request, and find() reads the jobs as before.
  const openTargetOn = () => frontDoorOn() && !!(window.CONFIG || {}).OPEN_TARGET_ENABLED;
  // the files added above the box (2026-12-05): items { name, text } whatever read them, at most EXTRAS_ITEMS in all,
  // each text bound to the writer's cap, in this browser only (open.extras.items, beside open.extras and cleared with it)
  const OPEN_EXTRAS_ITEMS_KEY = "open.extras.items", EXTRAS_ITEMS = 5;
  const extrasItems = () => { const v = store.get(OPEN_EXTRAS_ITEMS_KEY); return Array.isArray(v) ? v.filter(x => x && typeof x.name === "string" && typeof x.text === "string" && x.text.trim()).slice(0, EXTRAS_ITEMS) : []; };
  const keepExtrasItems = xs => store.set(OPEN_EXTRAS_ITEMS_KEY, xs.length ? xs.slice(0, EXTRAS_ITEMS).map(x => ({ name: x.name, text: x.text.slice(0, Quests.LIMITS.extras) })) : null);
  // what a write sends as `extras`: the typed text first, then each item's, joined and cut to the writer's cap
  const extrasJoin = () => Quests.clipExtras([extrasTyped().trim().slice(0, EXTRAS_MAX), ...extrasItems().map(x => x.text)]);
  const extrasHeld = () => !!(extrasTyped() || extrasItems().length);
  function forgetExtras() { store.set(OPEN_EXTRAS_KEY, null); store.set(OPEN_EXTRAS_ITEMS_KEY, null); dropExtrasReads(); }
  // the files "Add files" reads (fileText): the four document kinds by their extension, or a plain-text or Markdown
  // type on a name with no extension. Anything else (a picture, a binary) is never read as text.
  const isExtrasDoc = f => /\.(pdf|docx|txt|md)$/i.test(f.name || "") || (!/\.[a-z0-9]+$/i.test(f.name || "") && /^text\/(plain|markdown)$/i.test(f.type || ""));
  // the Projects flow with a role picked (the fit screen, the role rail; Jobs.onward builds the same address for a
  // posting): the open form reads ?role=; with the tree on it opens on ?build=1. `ref` is a carried job's { job, key }
  // (the fit screen of a job passes it on)
  const projectHref = (id, ref) => `#/map?${skillTreeOn() ? "build=1&" : ""}role=${encodeURIComponent(id)}${ref ? "&" + new URLSearchParams(ref) : ""}`;
  // The picked project in three parts (CONFIG.PROJECT_PARTS_ENABLED, 2026-11-28): Overview, Build and Share, each its
  // own address (#/map/projects/<id>, .../build, .../share). Off: the one page of 2026-11-27.
  const partsOn = () => !!(window.CONFIG || {}).PROJECT_PARTS_ENABLED;
  const PROJECT_PARTS = ["overview", "build", "share"];
  const partOf = p => PROJECT_PARTS.includes(p) ? p : "overview";
  const cardLightOn = () => partsOn() && !!(window.CONFIG || {}).PROJECT_CARD_LIGHT_ENABLED;
  // the parts the writer adds since 2026-11-29 (what done looks like, a check under each step, the brief, the step in
  // the person's own words, the question at the end): drawn where a project carries them
  const checksOn = () => partsOn() && !!(window.CONFIG || {}).PROJECT_CHECKS_ENABLED;
  // the example shelf under the open flow's first question (CONFIG.PROJECT_EXAMPLES_ENABLED; web/data/project_examples.json)
  const examplesOn = () => openQuestsOn() && !!(window.CONFIG || {}).PROJECT_EXAMPLES_ENABLED;
  let examplesP = null;
  const asksOn = () => partsOn() && !!(window.CONFIG || {}).PROJECT_ASKS_ENABLED;
  const partHref = (id, p) => "#/map/projects/" + encodeURIComponent(id) + (p && p !== "overview" ? "/" + p : "");
  // the owner's booking page for a free session (CONFIG.SESSION_URL): an http(s) address, else null and no line
  const linkedinUrl = () => { const u = (window.CONFIG || {}).LINKEDIN_URL; return typeof u === "string" && /^https?:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : null; };
  // the help line under the projects: the free session and, with a booking form, the paid one (the form's own page)
  const helpLine = held => {
    const P = Copy.map.open.projects, u = sessionUrl(); if (!u) return "";
    const paid = Preview.bookingHref((window.CONFIG || {}).BOOKING_TALLY, { email: (held || {}).email || "", role: (((held || {}).map || {}).role || {}).id || "" });
    const a = (href, id, text) => `<a href="${esc(href)}" target="_blank" rel="noopener" id="${id}">${esc(text)}</a>`;
    return `<p class="pj-help">${fill(esc(paid ? P.session : P.sessionOne), { free: a(u, "pj-session", P.sessionFree), paid: paid ? a(paid, "pj-session-paid", P.sessionPaid) : "" })}</p>`;
  };
  const sessionUrl = () => { const u = (window.CONFIG || {}).SESSION_URL; return typeof u === "string" && /^https?:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : null; };
  let openHeld = null, apprenticeP = null, standardsP = null, openWriting = null;
  // The wait's real events (the front door, 2026-12-04): `sent` when the request to /api/open starts, `arrived` when
  // its answer comes, for the write under way; the screen that shows the wait sets the hook to draw again on each
  let openStage = { sent: false, arrived: false }, openStageHook = null;
  const openStageSet = k => { openStage[k] = true; if (openStageHook) { try { openStageHook(); } catch (e) { console.error(e); } } };
  // the open flow's sample jobs (2026-12-02): the postings read so far by id, and Browse jobs' data once loaded
  // (jobsData); both outlive one draw of the form, so a step's Back and Next do not ask again
  const openJobRows = new Map();
  let openJobsData = null;
  // the standards index as published (web/data/standards.json), once per page; null when it fails
  const standardsFile = () => (standardsP ||= fetch(assetUrl("data/standards.json")).then(r => r.ok ? r.json() : null)).catch(e => { console.error(e); standardsP = null; return null; });
  const openKeep = held => { if (openHeld === held) store.set(OPEN_KEY, held); };   // never a tree the visitor forgot
  const openMap = held => { let m = { ...held.map, cards: [], worlds: [] }; for (const c of (openQuestsOn() && held.cards) || []) m = Quests.addSide(m, c); return m; };
  // the answers as /api/open takes them: the ones kept with the tree (2026-11-27), else a tree kept before (tech alone)
  const heldAnswers = held => held.answers || { tech: held.tech || null };
  // One write: the first one, or "None of these" (`ask`: { feedback, avoid }) with what should be different and the
  // titles already shown. The new cards replace the old ones and the pick; a failure keeps the old cards.
  const OPEN_WRITE_MS = 155000;
  // the body of a write to /api/open, in the order of before (an adjust adds its mode and its cards after it)
  function openBody(held, ask) {
    // the resume text cut to the function's cap with RESUME_CUT_ENABLED (sentText; within the cap, the same bytes)
    const body = { email: held.email, text: sentText(state.resume.text), roles: held.roles || [held.map.role.id], posting: held.posting || "", answers: heldAnswers(held) };
    // the sample jobs the tree was built for (2026-12-02): title, company and role, so a project can speak to them
    const roles = body.roles, jobs = (held.jobs || []).filter(j => j.title && roles.includes(j.role)).slice(0, 3).map(j => ({ title: j.title, company: j.company, role: j.role }));
    if (jobs.length) body.jobs = jobs;
    if (ask) { body.feedback = String(ask.feedback || "").slice(0, Quests.LIMITS.feedback); body.avoid = (ask.avoid || []).slice(-Quests.LIMITS.avoid); }
    // more about the person (2026-12-05): read from this browser at the send, so every write of the tree (the first,
    // "None of these", Try again, Tune) carries it; the typed text, then each file's, joined and cut to the writer's
    // cap (extrasJoin); the key last and only with text, so a write without any is the same bytes as before. One
    // count that a write carried some (writeOpen), never the text.
    const extras = openExtrasOn() ? extrasJoin().text : "";
    if (extras) body.extras = extras;
    // the target (2026-12-05): after every other key and only with the flag on and a target on the tree, so a write
    // without one is the same bytes as before
    const target = openTargetOn() ? Routes.OpenFlow.targetOk(held.target) : null;
    if (target && target.companies && !cfgOn("OPEN_COMPANIES_ENABLED")) delete target.companies;   // off: one company, as before
    // a same-named directory company: its name, or "Name (hint)" when two companies sent would read the same (coShown);
    // web/api/open.js takes either as a company. Every other company is sent as kept, as before
    const sent = target && window.CoBox ? CoBox.sendTarget(target, hintedKept()) : target;
    if (sent) body.target = sent;
    // the person's own words for a role the atlas lacks (OPEN_ROLE_LABEL_ENABLED, 2026-12-06): kept on the tree, so a
    // rewrite sends it again; off, or none, the request is the same bytes as before
    if (cfgOn("OPEN_ROLE_LABEL_ENABLED") && typeof held.role_label === "string" && held.role_label.trim()) body.role_label = held.role_label.trim().slice(0, 80);
    // the person's focus (OPEN_FOCUS_ENABLED, 2026-12-08): last, and only with words in it, so none is the same bytes
    if (focusOn() && typeof held.focus === "string" && held.focus.trim()) body.focus = held.focus.trim().slice(0, Quests.LIMITS.feedback);
    return body;
  }
  // the error of an answer that is not OK: `limited` with the 429's scope, as before; with RESUME_CUT_ENABLED, `refused`
  // ({ code, kind }: Routes.OpenFlow.refusal) for a request the function refused, which Try again could never mend
  async function openError(r, what) {
    const j = r.status === 429 || resumeCutOn() ? (await r.json().catch(() => ({}))) || {} : {};
    const refused = resumeCutOn() ? Routes.OpenFlow.refusal(r.status, j.error) : null;
    return Object.assign(new Error(`${what} ${r.status}`), { limited: r.status === 429, scope: r.status === 429 ? j.scope || null : null, ...(refused ? { refused } : {}) });
  }
  function writeOpen(held, ask) {
    return openWriting ||= (async () => {
      const cta = ask ? "open_none" : "open_quests";
      held.asked = todayIso(); held.why = null; delete held.whyCode; held.ask = ask ? { feedback: ask.feedback || "" } : null; openKeep(held);
      openStage = { sent: false, arrived: false };
      if (window.Capture) Capture.cta(cta, "click");
      try {
        const body = openBody(held, ask), extras = body.extras || "";
        if (extras && window.Capture) Capture.cta("open_extras", "click");
        // the function stops at 140 s; a request still open after OPEN_WRITE_MS is given up here, and Try again is offered
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), OPEN_WRITE_MS);
        // with accounts on (2026-12-02) the function wants the session's token and counts the writes per person
        const sess = accountsOn() ? await Auth.session() : null;
        const headers = sess ? { "content-type": "application/json", authorization: "Bearer " + sess.access_token } : { "content-type": "application/json" };
        // the rewrite log (2026-12-05, CONFIG.REWRITE_LOG_ENABLED; web/capture.js rewriteLog): the reason of a "Write
        // three new ones" press, once, as its request goes (`ask.log`, set by that press alone and never kept on the
        // tree, so Try again after a failed rewrite does not log the same press again; Tune sends no reason)
        // (with OPEN_FOCUS_ENABLED the press's reason rides in `focus`, so the log takes it from there: the same words)
        const said = body.feedback || (ask && ask.log && ask.log.focus ? body.focus || "" : "");
        if (ask && ask.log && said && window.Capture && Capture.rewriteLogOn && Capture.rewriteLogOn()) Capture.rewriteLog({ text: said, role: body.roles[0], cards: ask.log.cards });
        let r, kit;
        openStageSet("sent");
        try { [r, kit] = await Promise.all([fetch("api/open", { method: "POST", headers, body: JSON.stringify(body), signal: stop.signal }), buildKit()]); }
        finally { clearTimeout(timer); }
        openStageSet("arrived");
        // a token GoTrue no longer takes: this browser's session goes (its copy stays the account's cache) and the
        // sign-in comes back here
        if (r.status === 401 && accountsOn()) { await Auth.signOut(); setTimeout(() => toHash(Gate.signinHash(location.hash)), 0); }
        if (!r.ok) throw await openError(r, "open");
        const j = await r.json(), cards = [];
        let m = { ...held.map, cards: [], worlds: [] };
        const taken = setsOn() ? Quests.takenIds(held, setsHeld()) : null;   // ids no card held or in a set has (PROJECT_SETS_ENABLED)
        for (const p of j.projects || []) { const c = Quests.cardOf(p, m, { kit, date: todayIso(), model: j.model, taken }); cards.push(c); m = Quests.addSide(m, c); }
        if (!cards.length) throw new Error("open: no project");
        keepSet(held);   // the sets (PROJECT_SETS_ENABLED): the cards held before this write are a set first, if not one yet
        held.seen = [...new Set([...(held.seen || []), ...(held.cards || []).map(c => c.title)])].slice(-Quests.LIMITS.avoid);
        // how many projects the writer's checks dropped from this write (the answer's `dropped`, one list of rules per
        // project): the front door says so over two cards (2026-12-04); the answer values themselves are untouched
        held.cards = cards; held.dropped = Array.isArray(j.dropped) ? j.dropped.length : 0; held.pick = null; held.ask = null;
        if (openExtrasOn()) held.extras = !!extras;   // whether these cards were written with more about the person (home's chip)
        openKeep(held);
        keepSet(held, true);   // and this write is the newest set
        answersFail = null;   // a set written: an earlier failed Update's line goes (ANSWERS_SIDEBAR_ENABLED)
        // the menu's goal draws from the tree kept: drawn again here, so "More about you added" shows when the write
        // arrives, not at the next screen (2026-12-05; the other chips do not change with a write)
        if (openExtrasOn()) sideGoal();
        if (window.Capture) Capture.cta(cta, "done");
        return "ok";
      } catch (e) {
        console.error(e); held.why = e.limited ? "limited" : e.refused ? "refused" : "failed"; held.whyScope = e.limited ? e.scope || null : e.name === "AbortError" ? "timeout" : null;
        if (e.refused) held.whyCode = e.refused.code;
        openKeep(held);
        // the funnel (2026-12-05, the front door only): one count per failed write, by kind; never the scope or the text.
        // A refusal (RESUME_CUT_ENABLED) counts by its code alone (open_refused_<code>); open_fail_other stays a real failure
        if (frontDoorOn() && window.Capture) Capture.cta(e.refused ? Routes.OpenFlow.refusedCta(e.refused.code) : held.why === "limited" ? "open_fail_limit" : held.whyScope === "timeout" ? "open_fail_timeout" : "open_fail_other", "shown");
        return held.why;
      }
    })().finally(() => { openWriting = null; });
  }
  // "Adjust this project" (OPEN_ADJUST_ENABLED, 2026-12-06): one card rewritten from the person's sentence. The body of a
  // write (openBody), then mode "adjust" and the cards as held with the index and the sentence (web/api/open.js). The
  // answer's one project becomes a card as a write's do (Quests.cardOf, its id kept apart from the other two and, with the sets on, from every card held or in a set) and takes
  // that card's place; the other two stay. With the sets on, the set before is kept and the new three are the newest.
  // The same timeout, the same 401 and 429 handling as a write; a failure keeps the old card. { ok, card } or { why, scope }.
  let openAdjusting = null;
  function adjustOpen(held, index, ask) {
    return openAdjusting ||= (async () => {
      if (window.Capture) Capture.cta("open_adjust", "click");
      const cards = (held.cards || []).slice();
      try {
        const body = { ...openBody(held, null), mode: "adjust", adjust: { cards, index, ask: String(ask || "").slice(0, Quests.LIMITS.adjustAsk) } };
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), OPEN_WRITE_MS);
        const sess = accountsOn() ? await Auth.session() : null;
        const headers = sess ? { "content-type": "application/json", authorization: "Bearer " + sess.access_token } : { "content-type": "application/json" };
        let r, kit;
        try { [r, kit] = await Promise.all([fetch("api/open", { method: "POST", headers, body: JSON.stringify(body), signal: stop.signal }), buildKit()]); }
        finally { clearTimeout(timer); }
        if (r.status === 401 && accountsOn()) { await Auth.signOut(); setTimeout(() => toHash(Gate.signinHash(location.hash)), 0); }
        if (!r.ok) throw await openError(r, "adjust");
        const j = await r.json();
        if (!j || !j.ok || !j.project) throw new Error("adjust: no project");
        // the cards changed under it (a write, another adjust, Forget): the answer is dropped
        if (openHeld !== held || (held.cards || []).map(c => c.id).join("|") !== cards.map(c => c.id).join("|")) throw new Error("adjust: the cards changed");
        let m = { ...held.map, cards: [], worlds: [] };
        cards.forEach((c, k) => { if (k !== index) m = Quests.addSide(m, c); });
        const card = Quests.cardOf(j.project, m, { kit, date: todayIso(), model: j.model, taken: setsOn() ? Quests.takenIds(held, setsHeld()) : null });
        keepSet(held);   // the three before the adjust are a set, if not one yet
        held.cards = cards.map((c, k) => k === index ? card : c); openKeep(held);
        keepSet(held, true);
        if (window.Capture) Capture.cta("open_adjust", "done");
        return { ok: true, card };
      } catch (e) {
        console.error(e);
        if (frontDoorOn() && window.Capture) Capture.cta(e.refused ? Routes.OpenFlow.refusedCta(e.refused.code) : e.limited ? "open_fail_limit" : e.name === "AbortError" ? "open_fail_timeout" : "open_fail_other", "shown");
        return { ok: false, why: e.limited ? "limited" : e.refused ? "refused" : "failed", scope: e.limited ? e.scope || null : e.name === "AbortError" ? "timeout" : null, ...(e.refused ? { code: e.refused.code } : {}) };
      }
    })().finally(() => { openAdjusting = null; });
  }
  let setShown = null;   // the earlier set open on home (PROJECT_SETS_ENABLED), its id; null: the latest
  const loadApprentice = () => window.Apprentice ? Promise.resolve() : (apprenticeP ||= new Promise((res, rej) => {
    const el = document.createElement("script"); el.src = "apprentice.js"; el.onload = () => res();
    el.onerror = () => { apprenticeP = null; el.remove(); rej(new Error("apprentice.js did not load")); };
    document.head.appendChild(el);
  }));
  // the tree kept here, through Routes.OpenFlow.migrateTree once per page: an older or broken copy is mended and saved
  // back, and what was reset is noted for the flow's one line (openResetNote)
  let openResetNote = false;
  const openTree = () => {
    if (!openHeld) {
      const m = Routes.OpenFlow.migrateTree(store.get(OPEN_KEY), setsOn() ? store.get(OPEN_SETS_KEY) : null);
      if (m.reset.length) { openResetNote = true; store.set(OPEN_KEY, m.tree); }
      // a refusal no answer can mend (its line says to reload the page): this page load forgets it, so the write goes again
      if (m.tree && m.tree.why === "refused" && Routes.OpenFlow.refusedKind(m.tree.whyCode) === "other") { m.tree.why = null; delete m.tree.whyCode; m.tree.asked = null; store.set(OPEN_KEY, m.tree); }
      openHeld = m.tree;
    }
    const h = openHeld;
    return h && h.map && h.map.role && h.map.tree && Array.isArray(h.map.tree.nodes) ? h : null;
  };
  // Forget on the projects (and on About you with the front door): the tree, its cards and the answers kept in this
  // browser (open.tree, open.flow, open.extras and its files), the typed lines not yet kept, and a gated address waiting for question 3
  // bumped by every Forget (forgetOpen, clearLocal with `all`): a thread's build begun before it stores nothing after it
  let openGen = 0;
  function forgetOpen() {
    openGen++;
    openHeld = null; store.set(OPEN_KEY, null); store.set(OPEN_FLOW_KEY, null); forgetExtras(); mapUi = null;
    store.set(OPEN_SETS_KEY, null); setShown = null;   // the sets of projects go with the projects (PROJECT_SETS_ENABLED)
    store.set(CHAT_KEY, null); if (chatCtl) chatCtl.forget();
    fdTyped = ""; frontBackDrop();
  }
  // #/map in the open flow. The form (#/map/find/<step>) whenever the address names a step. With the skill tree off
  // (2026-11-27): #/map/projects and #/map/projects/<id> while projects are held here; every other address of the map
  // (#/map, #/map/tree, #/map/quests, #/map/start, ?build=1) lands on them, a bare #/map on the one picked; with
  // nothing held, or a role named in the address (the fit screen's link), the first question. With the tree on, as
  // before: the form while there is no tree, on ?build=1 and on a step, else the tree held in this browser.
  async function openScreen() {
    const R0 = Routes.parseRoute(location.hash), held = openTree(), sub = R0.parts[1];
    // the intake as one thread (CONFIG.CHAT_INTAKE_ENABLED): every address today's questions answer to opens it
    const form = h => chatIntakeOn() ? chatScreen() : openForm(h);
    // with projects ready and the answers' sidebar on (ANSWERS_SIDEBAR_ENABLED), today's addresses into the thread (a
    // step, a link naming another role, a job's "A project for this job") open the sidebar over the cards instead, so no
    // answer starts a write by itself; a job the link carries goes into the write the press starts (before, the chat kept
    // it for its next write). While a write or an adjust runs: home, and nothing opens later unasked
    const projectsHeld = answersOn() && !!held && (held.cards || []).length > 0 && !!answersSeed();
    if (projectsHeld && (sub === "find" || (!sub && R0.query.role))) {
      const cur = ((chatKept() || {}).answers || {}).role || (held.map && held.map.role) || {};
      const jobs = !sub && /^[pmt]\d{1,9}$/.test(R0.query.job || "") ? [R0.query.job] : [];
      const busy = !!openWriting || !!openAdjusting;
      answersPending = !busy && (sub === "find" || R0.query.role !== cur.id || jobs.length) ? { step: sub === "find" ? IntakeChat.STEP_OF[R0.parts[2]] || null : null, role: R0.query.role || null, jobs } : null;
      history.replaceState(null, "", location.pathname + location.search + "#/home"); route(); return;
    }
    if (sub === "find") { await form(held); return; }
    if (!skillTreeOn()) {
      if (!held || R0.query.role) { await form(held); return; }
      const has = id => !!cardById(held, id);   // with the sets on, a pick from an earlier set too
      const id = sub === "projects" ? R0.parts[2] || null : !sub && !R0.query.build && held.pick && has(held.pick) ? held.pick : null;
      const part = id && partsOn() && sub === "projects" ? partOf(R0.parts[3]) : null;
      const want = id ? partHref(id, part) : Routes.OpenFlow.listHref(frontDoorOn());
      if (location.hash !== want) history.replaceState(null, "", location.pathname + location.search + want);
      // the front door (2026-12-05): one list of projects, home's; #/map/projects (and a bare #/map with none picked)
      // lands there, the address replaced, never a new history entry
      if (!id && frontDoorOn()) { route(); return; }
      await projectsScreen(held, id, part);
      return;
    }
    if (!held || R0.query.build === "1") { await openForm(held); return; }
    const ix = await Atlas.index().catch(e => { console.error(e); return null; });
    if (Routes.parseRoute(location.hash).name !== "map") return;
    // The tree, and the Quests page once the build quests are written (their marks live in this browser). The
    // side-project flow needs a session, so #/map/start comes to the tree, as the Quests page does with no quest.
    const map = openMap(held), page_ = map.cards.length && sub === "quests" ? "quests" : "tree";
    const p = new URLSearchParams(R0.search); p.delete("tab"); if (page_ === "tree") p.delete("q");
    const want = `#/map/${page_}` + (p.toString() ? "?" + p : "");
    if (location.hash !== want) history.replaceState(null, "", location.pathname + location.search + want);
    drawMap(map, ix, "", true);
    drawOpenNext(held, ix);
  }
  // ---------- the intake as one thread (CONFIG.CHAT_INTAKE_ENABLED, milestone 3 of 2026-12-06; web/intake_chat.js) ----------
  // #/map/find (and #/map with nothing held, a link that names a role, and each of today's steps, #/map/find/<step>,
  // which opens the thread on that step) is the thread; the address becomes #/map/find. The thread is kept in this
  // browser only (CHAT_KEY, in PERSONAL_KEYS, never the account). What the old questions sent still goes, field for
  // field: the answers become open.flow, more about you open.extras and its items, the tree is grounded here
  // (chatBuild, as question 3's Find grounds it) and writeOpen writes, unchanged.
  const CHAT_KEY = "open.thread";
  let chatCtl = null, chatRoles = null, chatRolesPr = null;
  const chatKept = () => { const v = store.get(CHAT_KEY); return v && typeof v === "object" && !Array.isArray(v) ? v : null; };
  const chatRolesLoad = () => chatRolesPr ||= Promise.all([askRoles(), Atlas.index()]).then(([rs, ix]) => (chatRoles = rs.map(r => ({ ...r, nOpen: (ix.roles[r.id] || {}).nOpen || 0 })))).catch(e => { chatRolesPr = null; throw e; });
  // the chrome while the thread is not ready: the side menu folded and Ask's button hidden (`quiet`: topBar follows)
  function chatSetHold(on, quiet) {
    if (chatHold !== on) chatHoldOpen = false;
    chatHold = !!on; document.body.classList.toggle("fd-chat-hold", chatHold);
    if (!quiet) { sideApply(); askChrome(screenNow); }
  }
  const chatHoldFor = R => chatIntakeOn() && R.name === "map" && (R.parts[1] === "find" || (!R.parts[1] && (!openTree() || !!R.query.role))) && (chatKept() || {}).phase !== "ready";
  // a tree held from the questions of before (no thread kept): the thread starts from what it holds, so Change on the
  // projects asks again only what it lacks
  function chatSeed() {
    const held = openTree(); if (!held) return null;
    const a = held.answers || {}, r = state.resume, OF = Routes.OpenFlow;
    const names = String(a.own_tools || "").split(",").map(x => x.trim()).filter(Boolean), TL = IntakeThread.TOOLS;
    const picked = TL.filter(([, l]) => names.includes(l)).map(([id]) => id), own = names.filter(n => !TL.some(([, l]) => l === n));
    const places = Array.isArray(a.places) ? a.places : [], share = places.includes("linkedin") ? "linkedin" : places.includes("github_pages") ? "github" : null;
    const cos = held.target && Array.isArray(held.target.companies) ? held.target.companies.map(c => c.company) : held.company ? [held.company] : [];
    const tech = a.tech || (held.flow || {}).tech || null, items = extrasItems();
    return { v: IntakeThread.VERSION, kind: "intake_thread", phase: (held.cards || []).length ? "ready" : "intake",
      answers: { role: { id: (held.roles || [])[0] || held.map.role.id, ...(held.role_label ? { label: held.role_label } : {}) }, companies: cos, resume: r ? { kind: OF.typedResume(r) ? "paste" : "file", name: r.name || "", text: r.text } : null,
        extras: { notes: extrasTyped(), items: items.map((x, i) => ({ id: i + 1, kind: "file", name: x.name, text: x.text })) }, code: tech, tools: { picked, own, try_new: a.try_new === true || a.try_new === false ? a.try_new : null }, share, email: held.email || "" },
      status: { role: "done", companies: cos.length ? "done" : "skipped", ...(r ? { resume: "done" } : {}), extras: extrasHeld() ? "done" : "skipped", ...(tech ? { code: "done" } : {}), tools: picked.length || own.length ? "done" : "skipped", share: share ? "done" : "skipped", ...(held.email ? { email: "done" } : {}) },
      ready: { cards: (held.cards || []).map(c => ({ title: c.title, level: c.project_level })), seconds: null }, seq: items.length, ...(Array.isArray(held.hinted) && held.hinted.length ? { hn: held.hinted.slice() } : {}) };
  }
  // every company with an open posting in the role, each with its postings at a level in reach (Jobs.REACH: the Level
  // filter's "associate" and "mid", which holds senior), 0 when all are above: the count chatBuild's n reads, so "I will
  // research this one" goes with exactly the companies sent with n 0 (the server looks those up)
  async function reachCounts(id) {
    openJobsData = await jobsData();
    // one at a time: a newer query makes the one before it stale (Jobs.client), and a stale answer is no count
    const q = level => { const x = Jobs.sampleQuery("", id); x.filter.level = level; return openJobsData.search.query(x).then(a => { if (!a) throw new Error("stale"); return a.companies || {}; }); };
    const all = await q(""), as = await q("associate"), mid = await q("mid");
    return Object.fromEntries(Object.keys(all).map(k => [k, (as[k] || 0) + (mid[k] || 0)]));
  }
  // the thread's switches (intake_chat.js reads them; `polish`: UAT_POLISH_ENABLED, `typeahead`: COMPANY_TYPEAHEAD_ENABLED)
  const chatFlags = () => ({ companies: cfgOn("OPEN_COMPANIES_ENABLED"), link: cfgOn("LINK_READER_ENABLED"), roleLabel: cfgOn("OPEN_ROLE_LABEL_ENABLED"), lookup: cfgOn("COMPANY_LOOKUP_ENABLED"), shots: extrasImageOn(), polish: polishOn(), typeahead: cfgOn("COMPANY_TYPEAHEAD_ENABLED"), resumeCut: resumeCutOn(), resumeWord: cfgOn("RESUME_CUT_WORD_ENABLED"), split: cfgOn("COMPANY_SPLIT_ENABLED"), readLine: cfgOn("RESUME_READ_LINE_ENABLED"), directory: dirOn() });
  // The rewrite's wait (CONFIG.REWRITE_THREAD_WAIT_ENABLED, 2026-12-07, with the thread): the wait after "These don't
  // suit me" is the thread's writing message with its steps (IntakeChat.writingHtml over IntakeThread.rewriting), as the
  // first write shows it; a failure says the first write's line (chatWhy) with its Try again. Off, or no thread kept
  // ready, the wait screen of before (waitPage).
  // UAT_POLISH_ENABLED (2026-12-07): five small fixes, each as before when off (the thread's kept role, the research
  // chip at 390, the guide file's draft post, the company row with the lookup off, every company on the goal)
  const polishOn = () => cfgOn("UAT_POLISH_ENABLED");
  const rewriteWaitOn = () => chatIntakeOn() && cfgOn("REWRITE_THREAD_WAIT_ENABLED");
  const rewriteThread = () => { if (!rewriteWaitOn() || !chatRoles || (chatKept() || {}).phase !== "ready") return null; const t = chat().state(); return t && t.phase === "ready" ? t : null; };
  // a refusal (RESUME_CUT_ENABLED): the thread's refused_<kind>, which says what to change and offers no Try again
  const chatWhy = held => held.why === "refused" ? "refused_" + Routes.OpenFlow.refusedKind(held.whyCode) : held.why === "limited" ? (held.whyScope === "ip" ? "limitedIp" : held.whyScope === "day" ? "limitedDay" : "limited") : held.whyScope === "timeout" ? "timeout" : "failed";
  async function chatShot(f) {
    const X = Copy.map.front.extras, r = await Shot.read(f);
    if (r.ok && r.none) return { line: X.empty };
    if (r.ok) { const text = String(r.text || "").replace(/\u0000/g, "").trim(); return text ? { text } : { line: X.empty }; }
    return { line: r.status === 429 ? X.shotLimit : X.cantRead };
  }
  async function chatLink(url) {
    if (!cfgOn("LINK_READER_ENABLED")) return { ok: false };
    try {
      const r = await fetch("api/link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
      const j = r.ok ? await r.json().catch(() => null) : null;
      return j && j.ok === true && typeof j.text === "string" && j.text.trim() ? { ok: true, title: typeof j.title === "string" ? j.title : "", text: j.text } : { ok: false };
    } catch { return { ok: false }; }
  }
  const chat = () => chatCtl ||= IntakeChat.create({
    roles: () => chatRoles || undefined,
    email: () => { const s = accountsOn() ? Auth.stored() : null; return s && s.email ? s.email : null; },
    search: q => RoleSearch.hits(chatRoles || [], q, {}),
    titles: q => roleTitles(q).then(t => RoleSearch.hits(chatRoles || [], q, { titles: t }).map(r => r.id)),
    // "Recommend roles from my resume": the site's own recommender (Launcher.recommend over the rough read), as
    // Recommended for you names roles
    recommend: async () => { const [ix, rg] = await Promise.all([Atlas.index(), rough()]); const r = Launcher.recommend(ix, rg, {}); return [...r.near, ...r.far].sort((x, y) => y.score - x.score).map(x => x.id); },
    readFile: f => fileText(f), isImage: f => !!(window.Shot && Shot.isImage(f)), isDoc: f => isExtrasDoc(f), readShot: chatShot,
    shotAccept: () => (window.Shot && Shot.ACCEPT) || "image/png,image/jpeg,image/webp",
    takeResume: r => takeResume(r), takeTyped: t => takeTyped(t), readLink: chatLink,
    copyPrompt: async () => { const X = Copy.map.front.extras; if (window.Capture) Capture.cta("extras_prompt", "click"); const out = document.createElement("span"); const ok = await copyText(X.prompt, out, { copied: Copy.map.front.intake.extras.copied, stay: true }); return { ok, line: out.textContent }; },
    companyCounts: id => reachCounts(id), directory,
    build: (t, o) => chatBuild(t, o), write: held => writeOpen(held), why: chatWhy,
    facts: id => id ? Atlas.role(id).then(R => Routes.OpenFlow.roleFacts(R)).catch(() => null) : null,
    held: () => openTree(),
    hrefs: t => { const id = (t.answers.role || {}).id || ""; return { browseRoles: "#/jobs?" + Jobs.stateQuery({ role: id }, "newest"), whoToMeet: Routes.FrontMenu.people(id, t.answers.companies[0] || ""), seeProjects: Routes.OpenFlow.listHref(true) }; },
    hold: on => chatSetHold(on && Routes.parseRoute(location.hash).name === "map"),
    flags: () => chatFlags(),
    stored: () => chatKept(), store: v => store.set(CHAT_KEY, v), seed: () => chatSeed(),
  });
  async function chatScreen() {
    const R0 = Routes.parseRoute(location.hash), L = Copy.map.front.intake;
    crumbs([[L.title, null]]); showAside(null);
    page(`<h1>${esc(L.title)}</h1><p class="lead">${esc(Copy.map.loading)}</p>`, true);
    await chatRolesLoad().catch(e => console.error(e));
    if (Routes.parseRoute(location.hash).name !== "map") return;
    const role = R0.query.role && (chatRoles || []).some(r => r.id === R0.query.role) ? R0.query.role : null;
    const jobs = role && /^[pmt]\d{1,9}$/.test(R0.query.job || "") ? [R0.query.job] : [];
    if (location.hash !== "#/map/find") history.replaceState(null, "", location.pathname + location.search + "#/map/find");
    page(`<div class="ic-page" id="ic-page"></div>`);
    main.firstElementChild.classList.add("ic-shell");
    chat().mount($("#ic-page"), { at: R0.parts[1] === "find" ? R0.parts[2] || null : null, role, jobs });
    if (!openShown && window.Capture) { openShown = true; Capture.cta("open_tree", "shown"); }
  }
  // the tree for the thread's answers, grounded here as question 3's Find grounds it: the jobs a link carried in, each
  // company's newest postings in reach (one at a time, three in all at most; one company: as question 1 added them), the
  // target with each company's n (0 when it has none in reach and no page left unread), the person's words for the role
  async function chatBuild(t, { at, jobs: carried, stage }) {
    const OF = Routes.OpenFlow, A = t.answers, gen = openGen;
    const h0 = openTree();
    if (h0 && h0.threadAt === at && !(h0.cards || []).length) return h0;   // Try again: the tree this write grounded
    const sess = accountsOn() ? Auth.stored() : null, signed = !!(sess && sess.email);
    // one name per company as targetOk reads them ("Google" and "Google." are one), so the target is never dropped
    const key = c => String(c || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim();   // OpenFlow.targetOk's normWords
    const cos = A.companies.filter((c, i, xs) => xs.findIndex(x => key(x) === key(c)) === i).slice(0, cfgOn("OPEN_COMPANIES_ENABLED") ? 3 : 1);
    // a same-named directory company with no postings stays "Name (hint)" here and on the tree (see hintedKept): no
    // posting of its namesake is read for it, and two same-named companies stay two; writeOpen sends the words (coShown)
    const flow = OF.clean({ ...IntakeThread.flow(t), jobs: carried || [], ...(cos.length ? { company: cos[0] } : {}) });
    if (signed) flow.email = sess.email;
    store.set(OPEN_FLOW_KEY, { ...flow, v: OF.VERSION });
    // more about you where every write reads it (writeOpen's extrasJoin): the notes, then each item with text
    if (openExtrasOn()) { store.set(OPEN_EXTRAS_KEY, A.extras.notes || null); keepExtrasItems(A.extras.items.filter(i => i.text).map(i => ({ name: i.name || i.url || "", text: i.text }))); }
    if (!state.resume && A.resume) { state.resume = { text: A.resume.text, name: A.resume.name || Copy.map.front.resume.typedName, words: A.resume.text.split(/\s+/).length, ...(A.resume.kind === "paste" ? { typed: true } : {}) }; store.set("resume", state.resume); }
    const email = flow.email.trim();
    if (!signed) keepDoor(email, doorKept().where);
    if (window.Capture) Capture.cta("open_tree", "click");
    const [kit, roles] = await Promise.all([buildKit(), askRoles(), loadApprentice()]);
    const field = (roles.find(r => r.id === flow.roles[0]) || {}).field || null;
    const aim = openTargetOn(), jk = id => openJobsData ? openJobsData.ctx.roleKey(id) : id, rowOf = id => openJobRows.get(id) || null;
    let picks = [];
    if (flow.jobs.length) {
      try {
        openJobsData = await jobsData();
        for (const id of flow.jobs) if (!openJobRows.has(id)) { const a = await openJobsData.search.query(Jobs.sampleQuery("", flow.roles[0], { open: id })); if (a && a.open) openJobRows.set(id, a.open); }
        picks = Jobs.resolvePicks(flow.jobs, rowOf, flow.roles, jk).kept;
      } catch (e) { console.error(e); }
    }
    const own = new Set(picks.map(p => p.id)), per = {};
    if (cos.length) {
      try {
        openJobsData = await jobsData();
        const pools = [];
        for (const c of cos) {
          const rows = []; let more = false;
          for (const role of flow.roles) { const a = await openJobsData.search.query(Jobs.sampleQuery("", role, { company: c })); if (a) { if (a.pages > 1) more = true; rows.push(...a.rows.filter(r => r.company === c)); } }
          for (const r of rows) if (!openJobRows.has(r.id)) openJobRows.set(r.id, r);
          const pool = aim ? rows.filter(r => Jobs.inReach(r)) : rows;
          per[c] = { inPool: pool.length, more }; pools.push(pool);
        }
        // a company whose first page holds none in reach and more pages: none in reach at all is n 0 (looked up), as
        // its "I will research this one" said (reachCounts)
        if (aim && cos.some(c => !per[c].inPool && per[c].more)) {
          const rc = {}; for (const role of flow.roles) for (const [k, n] of Object.entries(await reachCounts(role))) rc[k] = (rc[k] || 0) + n;
          for (const c of cos) if (!per[c].inPool && per[c].more && !rc[c]) per[c].more = false;
        }
        let ids = picks.map(p => p.id);
        if (pools.length === 1) ids = [...ids, ...Jobs.companyPick(pools[0], ids, Jobs.SAMPLE.cap)];
        else for (let round = 0; round < Jobs.SAMPLE.cap; round++) for (const pool of pools) if (ids.length < Jobs.SAMPLE.cap) ids = [...ids, ...Jobs.companyPick(pool, ids, ids.length + 1)];
        picks = Jobs.resolvePicks(ids, rowOf, flow.roles, jk).kept;
      } catch (e) { console.error(e); }
    }
    const above = aim ? picks.filter(p => own.has(p.id) && !Jobs.inReach(p.row, { picked: true })) : [];
    const bare = new Set(above.map(p => p.id)), pasted = (flow.posting || "").slice(0, 20000);
    const posting = picks.length ? Jobs.combinePosting([...picks.map((p, i) => `Job ${i + 1}: ${Jobs.jobText(p.row, openJobsData && openJobsData.ctx, bare.has(p.id) ? { bare: true } : undefined)}`), pasted.trim() ? `A posting the person pasted:\n${pasted}` : ""], 20000) : pasted;
    const g = await Apprentice.ground({ A: Atlas, Matcher, EvidenceText }, { profile: state.resume.text, roles: [...flow.roles], posting, today: todayIso() });
    const { map } = Apprentice.selfServeMap(g, { campus: (campusGate().campus || {}).label || null, date: todayIso() });
    const keep = { tech: flow.tech, tools: { ...flow.tools }, own_tools: flow.own_tools, try_new: flow.try_new, places: flow.places, own_places: flow.own_places, portfolio: { ...flow.portfolio } };
    const jobs = picks.map(p => ({ id: p.id, title: p.row.title || "", company: p.row.company || "", role: p.role, picked: own.has(p.id) }));
    const held = { email, map, roles: [...flow.roles], posting, pasted, jobs, flow: keep, answers: OF.answers(flow, kit, field), cards: null, mine: {}, asked: null, why: null, pick: null, seen: [], threadAt: at };
    if (cos.length) held.company = cos[0];
    { const hk = hintedKept(), hs = cos.filter(c => hk.includes(c)); if (hs.length) held.hinted = hs; }
    // every company, for the goal's chips when no target names them (UAT_POLISH_ENABLED; off, the first alone as before)
    if (polishOn() && cos.length > 1) held.companies = cos.slice();
    if (cfgOn("OPEN_ROLE_LABEL_ENABLED") && A.role.label) held.role_label = A.role.label;
    if (aim) {
      const nOf = c => { const p = per[c]; if (!p) return undefined; const n = picks.filter(x => x.row.company === c && Jobs.inReach(x.row, { picked: own.has(x.id) }) && !bare.has(x.id)).length; return n > 0 || (!p.inPool && !p.more) ? Math.min(3, n) : undefined; };
      const one = c => { const n = nOf(c); return { company: c, ...(n !== undefined ? { n } : {}) }; };
      const co = cos[0] || (above.find(p => p.row.company) || { row: {} }).row.company || "";
      if (co) held.target = { ...one(co), ...(above.length ? { above: true } : {}), ...(cos.length > 1 ? { companies: cos.map(one) } : {}) };
    }
    if (gen !== openGen) return null;   // forgotten while it was grounded: nothing comes back
    openHeld = held; store.set(OPEN_KEY, held);
    if (window.Capture) { Capture.waitlist(email, "build", { role_id: flow.roles[0] }); Capture.cta("open_tree", "done"); }
    if (cos.length) stage("company");
    if (side && document.body.classList.contains("fd-sm")) frontSide(true, screenNow);   // the goal, and the locks gone with the tree held
    return held;
  }
  // Ask's panel with the setup chat (CONFIG.ASK_THREAD_ENABLED, the Projects-ask mock): once the projects are ready, the
  // thread folded ("Your setup chat · N messages", each question and answer, read only) and GradBuddy's line over the
  // box, in place of the panel's lead. Ask still routes only: the box under it is the router's.
  const askThreadOn = () => askOn() && cfgOn("ASK_THREAD_ENABLED") && chatIntakeOn();
  async function askThread() {
    const el = askEls && askEls.panel.querySelector("#ask-thread"), lead = askEls && askEls.panel.querySelector("#ask-lead"); if (!el) return;
    const show = items => {
      el.hidden = !items; if (lead) lead.hidden = !!items;
      askEls.panel.setAttribute("aria-describedby", items ? "ask-ready" : "ask-lead");
      if (!items) { el.innerHTML = ""; return; }
      const K = Copy.map.front.chat;
      el.innerHTML = `<details class="msg-mod fold ask-setup" id="ask-setup"><summary class="msg-mod-sum">${esc(items.length === 1 ? K.setupOne : fill(K.setup, { n: items.length }))}</summary><div class="msg-mod-body ask-setup-log">${items.map(x => UI.bubble(esc(x.text), { from: x.from })).join("")}</div></details>${UI.bubble(`<p id="ask-ready">${esc(K.ready)}</p>`)}`;
    };
    if (!askThreadOn() || (chatKept() || {}).phase !== "ready") { show(null); return; }
    await chatRolesLoad().catch(e => console.error(e));
    const t = chat().state();
    show(t.phase === "ready" ? IntakeChat.setup(t) : null);
  }
  // ---------- the answers' sidebar (CONFIG.ANSWERS_SIDEBAR_ENABLED, 2026-12-08; the owner's Room-answers mock) ----------
  // Once projects exist, "Change" (over the cards, on the menu's "Your goal", under the cards) opens every answer in the
  // right sidebar, each editable in place under its own Change. Nothing is written while the person edits: × and Escape
  // close it with nothing changed; "Update my projects" writes one new set when an answer that needs one changed (the
  // last set stays under "Previously generated"), and none when nothing did (Routes.OpenFlow.answersDiff: the same role
  // picked again is no change). Where to show the work needs no write: it applies at once (the thread's answer and the
  // tree's places). Today's addresses into the thread (#/map/find/<step>, a link naming a role) come here once projects
  // are ready, so no answer in the chat starts a write either.
  let answersPending = null;   // { step, role, jobs } for the projects page to open once drawn (answersGo from another screen)
  let answersFail = null;      // a failed or refused Update ({ why, scope, code }): one line over the cards held, until the next open
  // The thread the sidebar edits: the one kept when it is ready, else one made from the projects held (chatSeed): a tree
  // made by the questions of before, a second browser (open.thread is this browser's only), or a thread left in the
  // chat mid-change. Readiness is the projects existing, never the kept thread's phase alone, so "Change" never falls
  // through to the chat, where an answer writes at once. null when no ready thread can be made (no resume here).
  const answersSeed = () => {
    const k = chatKept(); if (k && k.phase === "ready") return k;
    const sd = chatSeed(); if (!sd || sd.phase !== "ready") return null;
    // a tree with no email of its own takes the one this browser kept at the door (the email the write was sent with)
    const e = (sd.answers.email || (doorKept() || {}).email || "").trim();
    if (e && !sd.answers.email) { sd.answers.email = e; sd.status.email = "done"; }
    return IntakeThread.restore(sd, {}).phase === "ready" ? sd : null;
  };
  const answersReady = () => { const h = openTree(); return answersOn() && !openWriting && !openAdjusting && !!h && (h.cards || []).length > 0 && !!answersSeed(); };
  function answersGo(opener, step, role, jobs) {
    const R = Routes.parseRoute(location.hash);
    if (R.name === "home" && main.querySelector(".pj")) { answersSide(opener, step, role, jobs); return; }
    answersPending = { step: step || null, role: role || null, jobs: jobs || [] };
    toHash("#/home"); route();
  }
  // a click on any [data-answers] (the goal's Change, the menu's, "Change my answers") opens the sidebar while it can;
  // otherwise the link goes where it goes
  document.addEventListener("click", e => {
    const a = e.target && e.target.closest ? e.target.closest("[data-answers]") : null;
    if (!a || !answersReady() || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); answersGo(a, a.dataset.answers || null);
  });
  // the focus tag's × (OPEN_FOCUS_ENABLED): the focus goes from the tree, nothing is written; the page draws again
  document.addEventListener("click", e => {
    const b = e.target && e.target.closest ? e.target.closest("[data-focus-off]") : null;
    if (!b || !focusOn()) return;
    const h = openTree(); if (!h || !h.focus) return;
    delete h.focus; openKeep(h);
    route();
    setTimeout(() => { const c = document.querySelector("#fd-goal-change"); if (c) c.focus(); }, 0);
  });
  async function answersSide(opener, at, presetRole, presetJobs) {
    if (!answersReady()) return false;
    await chatRolesLoad().catch(e => console.error(e));
    answersFail = null;
    // a thread that is not ready (see answersSeed) gives way to one made from the projects held: nothing is written
    if ((chatKept() || {}).phase !== "ready") { const sd = answersSeed(); if (!sd || !chat().adopt(sd)) return false; }
    const held = openTree(), t0 = chat().state();
    if (!held || !t0 || t0.phase !== "ready") return false;
    const AN = Copy.map.front.answers, IN = Copy.map.front.intake, TH = IntakeThread, OF = Routes.OpenFlow;
    const copy = x => JSON.parse(JSON.stringify(x));
    const nw = s => String(s || "").toLowerCase().replace(/[^a-z0-9&+ ]+/g, " ").replace(/\s+/g, " ").trim();   // a name, case and punctuation aside
    // the answers as they stand (`was`) and the draft edited here (`d`); share moves both at once
    const was = { ...copy(t0.answers), focus: focusOn() ? held.focus || "" : "" }, d = copy(was);
    if (presetRole && presetRole !== (d.role || {}).id && (chatRoles || []).some(r => r.id === presetRole)) d.role = { id: presetRole };
    const ui = { open: new Set(at ? [at] : []), co: "", tool: "", msg: "", line: {}, busy: false, undo: null, applied: false };
    // a job a link carried in (#/map?role=…&job=…, as the chat kept it before): it goes into the new set with the press
    const held0 = (held.jobs || []).filter(j => j.picked).map(j => j.id);
    const jobsIn = (presetJobs || []).filter(id => /^[pmt]\d{1,9}$/.test(id) && !held0.includes(id)).slice(0, 3);
    const maxCos = cfgOn("OPEN_COMPANIES_ENABLED") ? TH.LIMITS.companies : 1;   // as the chat's step takes them
    const roles = chatRoles || [];
    const roleName = r => r ? r.label || ((roles.find(x => x.id === r.id) || {}).name || (roles.find(x => x.id === r.id) || {}).label || r.id) : "";
    const toolLabel = id => (TH.TOOLS.find(x => x[0] === id) || [])[1] || id;
    const none = IN.thread.none;
    // a company's words: its name, with the directory's hint only where two read the same (CoBox.label)
    const coLabel = c => window.CoBox ? CoBox.label(c, d.companies, hintedKept()) : c;
    const value = k => {
      if (k === "role") return roleName(d.role);
      if (k === "companies") return d.companies.length ? d.companies.map(coLabel).join(", ") : none;
      if (k === "resume") return d.resume ? (d.resume.kind === "paste" ? IN.resume.pasted : (!was.resume || d.resume.text !== was.resume.text) && d.resume.name ? fill(AN.resumeNew, { name: d.resume.name }) : d.resume.name || IN.resume.pasted) : none;
      if (k === "extras") { const xs = d.extras.items.filter(i => i.kind !== "link" || i.status === "read").map(i => i.name || i.url); if (d.extras.notes.trim()) xs.push(IN.extras.notes); return xs.length ? xs.join(", ") : none; }
      if (k === "code") return d.code ? IN.code.options[d.code] : none;
      if (k === "tools") { const names = [...d.tools.picked.map(toolLabel), ...d.tools.own], tn = d.tools.try_new; if (!names.length) return tn === true ? IN.tools.meYesOnly : tn === false ? IN.tools.meNoOnly : none; return tn === true ? fill(IN.tools.meYes, { names: names.join(", ") }) : tn === false ? fill(IN.tools.meNo, { names: names.join(", ") }) : names.join(", "); }
      if (k === "share") return d.share ? IN.share.options[d.share] : none;
      if (k === "focus") return d.focus.trim() || none;
      return "";
    };
    const radio = (name, opts, cur, legend) => `<fieldset><legend class="sr-only">${esc(legend)}</legend>${opts.map(([v, l]) => `<label class="ans-opt"><input type="radio" name="${name}" value="${esc(v)}"${cur === v ? " checked" : ""}>${esc(l)}</label>`).join("")}</fieldset>`;
    const line = k => `<p class="small" id="ans-${k}-line" role="status">${esc(ui.line[k] || "")}</p>`;
    const editor = k => {
      const L = AN.labels;
      if (k === "role") {
        const by = new Map(); for (const r of roles) { const f = r.fieldLabel || r.field || ""; if (!by.has(f)) by.set(f, []); by.get(f).push(r); }
        return `<label class="sr-only" for="ans-role-sel">${esc(AN.roleAria)}</label><select id="ans-role-sel">${[...by.entries()].map(([f, rs]) => `<optgroup label="${esc(f)}">${rs.map(r => `<option value="${esc(r.id)}"${(d.role || {}).id === r.id ? " selected" : ""}>${esc(r.name || r.label)}</option>`).join("")}</optgroup>`).join("")}</select>`;
      }
      if (k === "companies") return `${d.companies.length ? `<div class="chips">${d.companies.map(c => UI.chip(coLabel(c), { on: true, remove: fill(IN.companies.remove, { company: c }), attrs: { "data-rm-co": c } })).join("")}</div>` : ""}
        ${d.companies.length < maxCos ? `<div class="ans-add${dirOn() && cfgOn("COMPANY_TYPEAHEAD_ENABLED") ? " cobox" : ""}"><label class="sr-only" for="ans-co-in">${esc(AN.addCompany)}</label><input type="text" id="ans-co-in" maxlength="${TH.LIMITS.company}" placeholder="${esc(AN.addCompany)}" value="${esc(ui.co)}" autocomplete="off">${UI.btn(AN.add, { id: "ans-co-add" })}</div>` : `<p class="small muted">${esc(fill(IN.companies.full, { max: maxCos }))}</p>`}${line("companies")}${ui.undo ? `<p>${UI.linkBtn(fill(IN.companies.keepOne, { text: ui.undo.whole }), { id: "ans-co-keep" })}</p>` : ""}`;
      if (k === "resume") return `<p>${UI.btn(IN.resume.choose, { id: "ans-res-pick" })}</p><input type="file" id="ans-res-file" accept=".pdf,.docx,.txt,.md" hidden tabindex="-1">${line("resume")}`;
      if (k === "extras") return `<label class="field"><span class="field-label">${esc(AN.notes)}</span><textarea id="ans-x-notes" maxlength="${TH.LIMITS.notes}">${esc(d.extras.notes)}</textarea></label>
        ${d.extras.items.length ? `<ul class="ic-list">${d.extras.items.map(i => `<li class="ic-item"><span>${esc(i.name || i.url)}</span>${UI.close(fill(IN.extras.removeAria, { name: i.name || i.url }), { cls: "ic-x", attrs: { "data-rm-x": String(i.id) } })}</li>`).join("")}</ul>` : ""}
        ${d.extras.items.length < TH.LIMITS.items ? `<p>${UI.btn(AN.addFiles, { id: "ans-x-pick" })}</p><input type="file" id="ans-x-file" accept=".pdf,.docx,.txt,.md" multiple hidden tabindex="-1">` : ""}${line("extras")}`;
      if (k === "code") return radio("ans-code", TH.TECH.map(id => [id, IN.code.options[id]]), d.code, L.code);
      if (k === "tools") return `<div class="chips" role="group" aria-label="${esc(L.tools)}">${TH.TOOLS.map(([id, l]) => UI.chip(l, { pressed: d.tools.picked.includes(id), attrs: { "data-tool": id } })).join("")}${d.tools.own.map(o => UI.chip(o, { on: true, remove: fill(IN.tools.remove, { name: o }), attrs: { "data-rm-tool": o } })).join("")}</div>
        <div class="ans-add"><label class="sr-only" for="ans-tool-in">${esc(AN.addTool)}</label><input type="text" id="ans-tool-in" maxlength="${TH.LIMITS.tool}" placeholder="${esc(AN.addTool)}" value="${esc(ui.tool)}" autocomplete="off">${UI.btn(AN.add, { id: "ans-tool-add" })}</div>
        <p class="small muted" id="ans-try-l">${esc(IN.tools.tryNew)}</p>${radio("ans-try", [["yes", IN.tools.yes], ["no", IN.tools.no]], d.tools.try_new === true ? "yes" : d.tools.try_new === false ? "no" : "", IN.tools.tryNew)}`;
      if (k === "share") return `${radio("ans-share", TH.SHARE.map(id => [id, IN.share.options[id]]), d.share, L.share)}${line("share")}`;
      if (k === "focus") return `<label class="field"><span class="field-label">${esc(AN.focusLabel)}</span><textarea id="ans-focus-in" maxlength="${Quests.LIMITS.feedback}">${esc(d.focus)}</textarea></label>`;
      return "";
    };
    const KEYS = ["role", "companies", "resume", "extras", "code", "tools", "share", ...(focusOn() ? ["focus"] : [])];
    const row = k => {
      const open = ui.open.has(k), btn = k === "resume" ? AN.replace : AN.change;
      const clear = k === "focus" && d.focus.trim() ? UI.btn(AN.clear, { size: "sm", id: "ans-focus-clear" }) : "";
      return `<div class="ans-row" id="ans-${k}"><div class="ans-head"><div><p class="small muted" id="ans-${k}-l">${esc(AN.labels[k])}</p><p class="ans-value" id="ans-${k}-v">${esc(value(k))}</p></div><span class="ans-btns">${clear}${UI.btn(btn, { size: "sm", id: `ans-${k}-btn`, attrs: { "aria-expanded": String(open), "aria-controls": `ans-${k}-ed`, "aria-label": fill(AN.changeAria, { what: AN.labels[k] }).replace(AN.change, btn), "data-open": k } })}</span></div>
        <div class="ans-edit" id="ans-${k}-ed" role="group" aria-labelledby="ans-${k}-l"${open ? "" : " hidden"}>${open ? editor(k) : ""}</div></div>`;
    };
    const foot = () => `<div class="ans-foot">${jobsIn.length ? `<p class="small" id="ans-job">${esc(AN.job)}</p>` : ""}${UI.btn(ui.busy ? AN.updating : AN.update, { kind: "primary", id: "ans-update", attrs: { "aria-describedby": "ans-lead ans-msg", ...(ui.busy ? { "aria-busy": "true", disabled: true } : {}) } })}<p class="small muted" id="ans-lead">${esc(AN.updateLead)}</p><p class="small" id="ans-msg" role="status">${esc(ui.msg)}</p>${UI.btn(AN.close, { id: "ans-close", attrs: { "data-sidebar-close": true } })}</div>`;
    const el = sideMount("pj-answers", UI.sidebar({ id: "pj-answers", title: AN.title, body: `<div id="ans-rows"></div>`, foot: `<div id="ans-foot"></div>`, closeLabel: AN.close }));
    const rows = el.querySelector("#ans-rows"), footEl = el.querySelector("#ans-foot");
    // drawn again on every change: the focus goes back to the control that had it (by id, else its row's button)
    function paint(keep) {
      const a = document.activeElement, id = keep || (a && el.contains(a) ? a.id : null), pos = a && typeof a.selectionStart === "number" ? a.selectionStart : null;
      const radioName = a && a.type === "radio" ? a.name : null, radioVal = radioName ? a.value : null;
      rows.innerHTML = KEYS.map(row).join(""); footEl.innerHTML = foot(); wireCoBox();
      let f = radioName ? el.querySelector(`input[name="${radioName}"][value="${CSS.escape(radioVal)}"]`) : id ? el.querySelector("#" + CSS.escape(id)) : null;
      if (f) { f.focus({ preventScroll: true }); if (pos != null && typeof f.setSelectionRange === "function" && f.type !== "file") try { f.setSelectionRange(pos, pos); } catch { } }
    }
    // the add box's type-ahead (COMPANY_DIRECTORY_ENABLED, web/cobox.js): the chat's, over the role's companies the chat
    // read, then the directory; a pick is one name as kept (never split), Enter with nothing marked adds the text as typed
    function wireCoBox() {
      const i = el.querySelector("#ans-co-in"); if (!i || !dirOn() || !cfgOn("COMPANY_TYPEAHEAD_ENABLED")) return;
      const k = chatKept(), co = k && k.co && typeof k.co === "object" ? Object.fromEntries(Object.entries(k.co).filter(([x]) => !x.startsWith("__"))) : null;
      CoBox.attach(i, {
        list: "ans-co-list", label: Copy.map.front.company.listAriaAll,
        local: text => IntakeChat.companyMatches(co, text, d.companies),
        picked: () => d.companies, index: directory.index, load: directory.load, busy: () => ui.busy,
        onPick: it => {
          ui.co = ""; ui.undo = null;
          if (d.companies.some(x => CoBox.key(x) === CoBox.key(it.keep))) ui.line.companies = fill(IN.companies.dupe, { company: it.name });
          else if (d.companies.length < maxCos) { d.companies.push(it.keep.slice(0, TH.LIMITS.company)); ui.line.companies = ""; if (CoBox.hinted(it)) { dirPicked.add(it.keep); chat().hint(it.keep); } }
          paint(d.companies.length < maxCos ? "ans-co-in" : "ans-companies-btn");
        },
      });
    }
    const setLine = (k, text) => { ui.line[k] = text; const p = el.querySelector(`#ans-${k}-line`); if (p) p.textContent = text; };
    const addCompany = () => {
      const v = ui.co.replace(/\s+/g, " ").trim(); if (!v) return;
      // the chat's rule (IntakeChat.typedCompanies over the role's companies the chat read, when it read them): a name the
      // postings hold whole is never split, and every split can be put back as one name (ans-co-keep)
      const k = chatKept(), co = k && k.co && typeof k.co === "object" ? Object.fromEntries(Object.entries(k.co).filter(([x]) => !x.startsWith("__"))) : null;
      const xs = cfgOn("COMPANY_SPLIT_ENABLED") ? IntakeChat.typedCompanies(v, co, true) : [v];
      const fresh = xs.filter((c, i) => !d.companies.some(x => nw(x) === nw(c)) && xs.findIndex(y => nw(y) === nw(c)) === i);
      const room = maxCos - d.companies.length, take = fresh.slice(0, room).map(c => c.slice(0, TH.LIMITS.company)), left = fresh.slice(room);
      d.companies.push(...take); ui.co = "";
      ui.undo = xs.length > 1 && take.length && v.length <= TH.LIMITS.company ? { whole: v, parts: take } : null;
      const C = IN.companies;
      ui.line.companies = !fresh.length ? fill(C.dupe, { company: v }) : left.length ? fill(maxCos === 1 ? C.overOne : C.over, { names: join(left) }) : xs.length === 2 ? C.splitTwo : xs.length >= 3 ? C.splitThree : "";
      paint(d.companies.length < maxCos ? "ans-co-in" : "ans-companies-btn");
    };
    async function readFiles(files) {
      const out = [];
      for (const f of files) {
        try { const text = String(await fileText(f) || "").replace(/\u0000/g, "").trim(); out.push({ f, text }); }
        catch (e) { console.error(e); out.push({ f, text: "" }); }
      }
      return out;
    }
    el.addEventListener("click", async e => {
      const b = e.target.closest("button"); if (!b || ui.busy) return;
      if (b.dataset.open) { const k = b.dataset.open; if (ui.open.has(k)) ui.open.delete(k); else ui.open.add(k); paint(b.id); if (ui.open.has(k)) { const f = el.querySelector(`#ans-${k}-ed select, #ans-${k}-ed input:not([type="file"]):not([type="radio"]), #ans-${k}-ed textarea, #ans-${k}-ed input[type="radio"]:checked, #ans-${k}-ed input[type="radio"], #ans-${k}-ed button`); if (f && k !== "resume") f.focus(); } return; }
      if (b.id === "ans-co-add") { addCompany(); return; }
      if (b.dataset.rmCo != null) { d.companies = d.companies.filter(c => c !== b.dataset.rmCo); ui.line.companies = ""; ui.undo = null; paint("ans-co-in"); return; }
      if (b.id === "ans-co-keep" && ui.undo) { const u = ui.undo; d.companies = d.companies.filter(c => !u.parts.some(p => nw(p) === nw(c))); if (!d.companies.some(c => nw(c) === nw(u.whole)) && d.companies.length < maxCos) d.companies.push(u.whole); ui.undo = null; ui.line.companies = ""; paint("ans-companies-btn"); return; }
      if (b.dataset.tool) { const id = b.dataset.tool; d.tools.picked = d.tools.picked.includes(id) ? d.tools.picked.filter(x => x !== id) : TH.TOOLS.map(x => x[0]).filter(x => x === id || d.tools.picked.includes(x)); paint(b.id || null); const again = el.querySelector(`[data-tool="${CSS.escape(id)}"]`); if (again) again.focus(); return; }
      if (b.dataset.rmTool != null) { d.tools.own = d.tools.own.filter(x => x !== b.dataset.rmTool); paint("ans-tool-in"); return; }
      if (b.id === "ans-tool-add") { const v = ui.tool.replace(/\s+/g, " ").trim().slice(0, TH.LIMITS.tool); const chip = TH.TOOLS.find(([, l]) => nw(l) === nw(v)); if (chip) { if (!d.tools.picked.includes(chip[0])) d.tools.picked.push(chip[0]); } else if (v && !d.tools.own.some(o => nw(o) === nw(v))) d.tools.own.push(v); ui.tool = ""; paint("ans-tool-in"); return; }
      if (b.dataset.rmX != null) { d.extras.items = d.extras.items.filter(i => String(i.id) !== b.dataset.rmX); paint("ans-x-notes"); return; }
      if (b.id === "ans-focus-clear") { d.focus = ""; paint("ans-focus-btn"); return; }
      if (b.id === "ans-res-pick") { const f = el.querySelector("#ans-res-file"); if (f) f.click(); return; }
      if (b.id === "ans-x-pick") { const f = el.querySelector("#ans-x-file"); if (f) f.click(); return; }
      if (b.id === "ans-update") { update(); return; }
    });
    el.addEventListener("input", e => {
      const x = e.target;
      if (x.id === "ans-co-in") ui.co = x.value;
      else if (x.id === "ans-tool-in") ui.tool = x.value;
      else if (x.id === "ans-x-notes") { d.extras.notes = x.value.slice(0, TH.LIMITS.notes); const v = el.querySelector("#ans-extras-v"); if (v) v.textContent = value("extras"); }
      else if (x.id === "ans-focus-in") { d.focus = x.value.slice(0, Quests.LIMITS.feedback); const v = el.querySelector("#ans-focus-v"); if (v) v.textContent = value("focus"); }
    });
    el.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      if (e.target.id === "ans-co-in") { e.preventDefault(); addCompany(); }
      else if (e.target.id === "ans-tool-in") { e.preventDefault(); el.querySelector("#ans-tool-add").click(); }
    });
    el.addEventListener("change", async e => {
      const x = e.target;
      if (x.id === "ans-role-sel") { d.role = x.value === (was.role || {}).id ? copy(was.role) : { id: x.value }; const v = el.querySelector("#ans-role-v"); if (v) v.textContent = value("role"); return; }
      if (x.name === "ans-code") { d.code = x.value; paint(); return; }
      if (x.name === "ans-try") { d.tools.try_new = x.value === "yes"; paint(); return; }
      if (x.name === "ans-share") { await shareNow(x.value); return; }
      if (x.id === "ans-res-file") {
        const f = x.files[0]; x.value = ""; if (!f) return;
        setLine("resume", fill(IN.resume.reading, { name: f.name }));
        const [r] = await readFiles([f]);
        const bad = TH.validate("resume", r.text, "file");
        if (!r.text) { setLine("resume", fill(IN.resume.cantRead, { name: f.name })); return; }
        if (bad) { setLine("resume", fill(IN.resume.fewWords, { name: f.name, words: (bad.vars || {}).words || 0 })); return; }
        d.resume = { kind: "file", name: f.name.slice(0, TH.LIMITS.name), text: r.text };
        ui.line.resume = ""; paint("ans-resume-btn");
        return;
      }
      if (x.id === "ans-x-file") {
        const fs = [...x.files].slice(0, TH.LIMITS.items - d.extras.items.length); x.value = "";
        for (const { f, text } of await readFiles(fs)) {
          if (!text) { setLine("extras", fill(Copy.map.front.extras.cantRead, { name: f.name })); continue; }
          const id = Math.max(0, ...d.extras.items.map(i => i.id)) + 1;
          d.extras.items.push({ id, kind: "file", name: f.name.slice(0, TH.LIMITS.name), text: text.slice(0, TH.LIMITS.itemText) });
        }
        paint("ans-x-notes");
      }
    });
    // where to show the work: the thread's answer and the tree's places now, with no write (it changes no project)
    async function shareNow(v) {
      if (!TH.SHARE.includes(v)) return;
      d.share = v;
      const t = TH.amend(chat().state(), { share: v });
      if (t.answers.share === v && chat().replace(t)) {
        was.share = v;
        try {
          const h = openTree(), [kit, rs] = await Promise.all([buildKit(), askRoles()]);
          const field = (rs.find(r => r.id === (h.roles || [])[0]) || {}).field || null, a = OF.answers(OF.clean(TH.flow(t)), kit, field);
          if (h) { h.answers = { ...(h.answers || {}), places: a.places, own_places: a.own_places, portfolio: a.portfolio }; if (h.flow) { h.flow.places = TH.flow(t).places; h.flow.own_places = TH.flow(t).own_places; } openKeep(h); }
        } catch (e) { console.error(e); }
        ui.line.share = AN.shareSaved;
        if (window.Capture) Capture.cta("answers_share", "click");
      }
      paint();
    }
    // "Update my projects": the answers that changed and need a new set, or a line and no write
    // "Update my projects": the answers that changed and need a new set, or a line and no write. Every answer is checked
    // before anything is kept (the resume too); what this browser held is saved first, and a write that fails or is
    // refused, or a build that throws, puts it all back: the three before stay the current set with the answers they were
    // written for, one line says the update did not go through, and the sidebar opens again from "Change"
    async function update() {
      if (ui.busy || openWriting) return;
      const changed = OF.answersWrite(OF.answersDiff(was, d));
      if (!changed.length && !jobsIn.length) { ui.msg = ""; paint("ans-update"); requestAnimationFrame(() => { const m = el.querySelector("#ans-msg"); if (m) m.textContent = AN.nothing; ui.msg = AN.nothing; }); return; }
      const answers = {}; for (const k of changed) if (k !== "focus") answers[k] = copy(d[k]);
      // an answer the thread does not take (amend gives the same thread back): nothing is kept, nothing is written
      const tb = chat().state(), t1 = Object.keys(answers).length ? TH.amend(tb, answers) : tb;
      if (Object.keys(answers).length && t1 === tb) { ui.msg = Copy.map.open.projects.failed; paint("ans-update"); return; }
      ui.busy = true; ui.msg = AN.updating; paint("ans-update");
      const old = openTree(); keepSet(old);   // the set on screen is kept, if not yet, under "Previously generated"
      const keep = { thread: TH.serialize(tb), resume: state.resume, tree: store.get(OPEN_KEY), flow: store.get(OPEN_FLOW_KEY), extras: store.get(OPEN_EXTRAS_KEY), items: store.get(OPEN_EXTRAS_ITEMS_KEY) };
      const back = (why) => {
        openHeld = old; store.set(OPEN_KEY, keep.tree); store.set(OPEN_FLOW_KEY, keep.flow); store.set(OPEN_EXTRAS_KEY, keep.extras); store.set(OPEN_EXTRAS_ITEMS_KEY, keep.items);
        if (state.resume !== keep.resume) { state.resume = keep.resume; store.set("resume", keep.resume); state.match = null; state.rough = null; state.fit = null; if (keep.resume) Atlas.useInferred(keep.resume.text, keep.resume.inferred || []); }
        chat().adopt(keep.thread);
        answersFail = why || { why: "failed" };
        toHash("#/home"); route();
      };
      // a new resume is the resume on file for the write, read as the chat reads one (put back if the update fails)
      if (answers.resume) {
        const ok = await takeResume({ text: answers.resume.text, name: answers.resume.name, words: wordsOf(answers.resume.text) }).catch(e => { console.error(e); return false; });
        if (!ok) { if (state.resume !== keep.resume) { state.resume = keep.resume; store.set("resume", keep.resume); } ui.busy = false; ui.msg = fill(IN.resume.cantRead, { name: answers.resume.name }); paint("ans-update"); return; }
      }
      const carried = [...((old && old.jobs) || []).filter(j => j.picked).map(j => j.id), ...jobsIn].slice(0, 3);
      if (window.Capture) Capture.cta("answers_update", "click");
      Sidebar.close({ back: false }); sideShift(false);
      let h = null;
      try { h = await chatBuild(t1, { at: Date.now(), jobs: carried, stage: () => { } }); } catch (e) { console.error(e); }
      if (!h) { back(); return; }
      // the titles already seen go on (so the new set repeats none), and the focus as the sidebar left it
      h.seen = [...new Set([...((old && old.seen) || []), ...((old && old.cards) || []).map(c => c.title)])].slice(-Quests.LIMITS.avoid);
      if (focusOn()) { const f = d.focus.replace(/\s+/g, " ").trim().slice(0, Quests.LIMITS.feedback); if (f) h.focus = f; else delete h.focus; }
      openKeep(h);
      chat().replace(t1);   // the answers are kept once the write is under way, and put back if it does not go through
      const p = writeOpen(h, { feedback: "", avoid: h.seen });   // the titles seen, avoided
      toHash("#/home"); route();
      const r = await p;
      if (r === "ok" && openTree() === h) { chat().replace(TH.amend(chat().state(), null, { cards: (h.cards || []).map(c => ({ title: c.title, level: c.project_level })), seconds: null })); return; }
      if (openTree() === h) back({ why: h.why, scope: h.whyScope || null, code: h.whyCode || null });
    }
    paint();
    sideShift(true);
    if (window.Capture) Capture.cta("answers_open", "click");
    el.dataset.hash = location.hash;
    Sidebar.open(el, opener, { onClose: () => { sideShift(false); } });
    if (at) { const f = el.querySelector(`#ans-${at}-ed select, #ans-${at}-ed input:not([type="file"]), #ans-${at}-ed textarea, #ans-${at}-btn`); if (f) f.focus(); }
    return true;
  }
  // ---------- the open form (#/map/find/<step>, 2026-11-12; the portfolio flow, 2026-11-27; the pure parts are Routes.OpenFlow) ----------
  // One question per screen, the side-project flow's look and its steps (stepFrame, techStep, toolsStep, shareStep):
  // the roles (the main role first, then up to three more of its field), the résumé with a posting tucked away, how
  // technical, the tools (what they use, the kit's kinds for the field, open to a new tool), where they would show the
  // work (the three only with the build quests on; they only steer the model), then the email and "Find my projects".
  // The answers stay in this browser (open.flow) and each step is an address, so Back and a reload keep the place.
  // Next is never a dead button: pressed with something missing, it says what beside it. The tree is grounded here as
  // before (web/apprentice.js); the answers go with the résumé to POST /api/open (writeOpen).
  const OPEN_FLOW_KEY = "open.flow";
  // the job a link carried into the flow ({ job, key, role }; this browser only, cleared at sign-out with PERSONAL_KEYS)
  const OPEN_JOB_KEY = "open.job";
  let openShown = false, openStepAt = null;
  let fdTyped = "";   // the front door's typed lines while they are short: kept across Back and Next on this page
  // The example shelf: three projects the writer wrote for sample résumés (pipeline/project_examples.mjs), the
  // field's once a field is set or browsed, else one each of the first three fields that have any. Each opens to
  // what done looks like and its steps with their checks. Something to read before any question is answered.
  function shelfHtml(examples, kit, F, fieldId, door) {
    const O = Copy.map.open, E = O.examples, by = (examples && examples.fields) || {};
    // a field with no examples of its own (finance, 2026-12-02) gets those of fields whose work is of its kind first
    // (Routes.OpenFlow.codeField: files or code), so a finance visitor is not shown a Python notebook first
    const kindOf = k => Routes.OpenFlow.codeField(kit, k), same = fieldId && kit ? Object.keys(by).filter(k => kindOf(k) === kindOf(fieldId)) : [];
    const order = [...same, ...Object.keys(by).filter(k => !same.includes(k))];
    const own = by[fieldId] || [], xs = own.length ? own : order.slice(0, 3).map(k => by[k][0]).filter(Boolean);
    if (!xs.length) return "";
    const f = own.length ? (F || []).find(x => x.id === fieldId) : null;
    // the door's shelf (the front door, 2026-12-04; `door`: its heading, lead and each card's label): every card says
    // it is an example written for a sample resume, so no one reads it as their own result
    // `door.plain` (CONFIG.UAT_COPY_ENABLED, 2026-12-06): the label is "Example · <its kind>" on one line, the kind's
    // own line gone, as the owner's Main mock has it
    const artOf = x => E.artifacts[x.artifact] || "";
    const tag = x => !door ? "" : door.plain ? `<span class="pj-ex-label small"><b class="fd-tag">${esc(door.tag)}</b>${artOf(x) ? ` · <span class="pj-ex-kind">${esc(artOf(x))}</span>` : ""}</span>` : `<span class="pj-ex-label small"><b class="fd-tag">${esc(door.tag)}</b> · ${esc(door.sample)}</span>`;
    const card = x => `<details class="pj-ex"><summary>${tag(x)}${door && door.plain ? "" : `<span class="pj-ex-kind">${esc(artOf(x))}</span>`}<b>${esc(x.title)}</b><span class="pj-ex-ship">${esc(x.ship)}</span><span class="pj-ex-more linkish">${esc(E.open)}</span></summary>
          ${x.brief ? `<p>${esc(x.brief.scenario)} ${esc(fill(O.picked.briefFor, { reader: x.brief.reader }))}</p>` : ""}
          <h3>${esc(O.picked.doneWhen)}</h3><ul>${(x.done_when || []).map(d => `<li>${esc(d)}</li>`).join("")}</ul>
          <h3>${esc(O.picked.steps)}</h3><ol>${(x.steps || []).map((st, i) => `<li>${esc(st)}${(x.checks || [])[i] ? `<small class="pj-check"><b>${esc(O.picked.check)}</b> ${esc(x.checks[i])}</small>` : ""}</li>`).join("")}</ol></details>`;
    // the door's examples in the right sidebar (RIGHT_SIDEBAR_ENABLED, 2026-12-06): each card a plain card with a "See the
    // steps" button that opens the panel (exampleSide); the <details> above is the fallback
    const side = !!door && sidebarOn();
    if (side) exShown = xs;
    const sideCard = (x, i) => `<article class="pj-ex pj-ex-card" data-ex="${i}">${tag(x)}<h3 class="pj-ex-title">${esc(x.title)}</h3><p class="pj-ex-ship">${esc(x.ship)}</p>
          <p class="pj-ex-go"><button type="button" class="linkish link" data-ex-steps="${i}" aria-controls="ex-side" aria-expanded="false">${esc(E.open)}</button><span class="pj-ex-open small" hidden>${esc(E.openSide)}</span></p></article>`;
    return `<section class="pj-shelf${side ? " pj-shelf-side" : ""}" id="pj-shelf" aria-labelledby="pj-shelf-h"><h2 id="pj-shelf-h">${esc(door ? door.heading : f ? fill(E.headingField, { field: f.label }) : E.heading)}</h2>${door && !door.lead ? "" : `<p class="small muted">${esc(door ? door.lead : E.lead)}</p>`}${side ? `<div class="pj-ex-grid">${xs.map(sideCard).join("")}</div>` : xs.map(card).join("")}</section>`;
  }
  // The example open in the right sidebar (RIGHT_SIDEBAR_ENABLED): "Example · <kind>", the title, the scenario, who it
  // is for, Done when and the steps with their checks; its foot starts the questions as the door's main button does
  // (a press on #fd-start, so whatever that button does today, this does). The card says in words that it is open.
  let exShown = null;
  function exampleSide(i, opener) {
    const x = (exShown || [])[i]; if (!x) return;
    const O = Copy.map.open, E = O.examples, D = Copy.map.front.door, kind = E.artifacts[x.artifact] || "";
    const body = `${x.brief ? `<p>${esc(x.brief.scenario)}</p><p class="small muted">${esc(fill(O.picked.briefFor, { reader: x.brief.reader }))}</p>` : ""}
      <h3>${esc(O.picked.doneWhen)}</h3><ul class="side-list">${(x.done_when || []).map(d => `<li>${esc(d)}</li>`).join("")}</ul>
      <h3>${esc(O.picked.steps)}</h3><ol class="side-steps">${(x.steps || []).map((st, k) => `<li>${esc(st)}${(x.checks || [])[k] ? `<small class="pj-check"><b>${esc(O.picked.check)}</b> ${esc(x.checks[k])}</small>` : ""}</li>`).join("")}</ol>`;
    const foot = UI.btn(E.getThree, { kind: "primary", id: "ex-side-go" });
    let leaving = false;
    const mark = on => { const card = main.querySelector(`.pj-ex-card[data-ex="${i}"]`); if (!card) return; card.classList.toggle("open", on); const b = card.querySelector("[data-ex-steps]"), t = card.querySelector(".pj-ex-open"); if (b) b.hidden = on; if (t) t.hidden = !on; return b; };
    const el = sideMount("ex-side", UI.sidebar({ id: "ex-side", title: x.title, eyebrow: `${esc(D.tag)}${kind ? ` · ${esc(kind)}` : ""}`, body, foot, closeLabel: E.sideClose }));
    $("#ex-side-go").onclick = () => {
      leaving = true; Sidebar.close({ back: false });
      if (window.Capture) Capture.cta("front_example_start", "click");
      const go = $("#fd-start"); if (go) go.click(); else toHash("#/map");
    };
    mark(true);
    sideShift(true);
    Sidebar.open(el, opener, { onClose: () => { sideShift(false); const b = mark(false); if (!leaving && b) b.focus(); } });
  }
  // the right sidebar's element: one of each id at a time, on <body> (outside #main, so a redraw of the page keeps it)
  function sideMount(id, html) {
    const old = document.getElementById(id); if (old) { if (window.Sidebar && Sidebar.current() === old) Sidebar.close({ back: false }); old.remove(); }
    document.body.insertAdjacentHTML("beforeend", html);
    return document.getElementById(id);
  }
  // beside the page (wider than 640 px) the panel sits over the right edge: the page makes room while it is open
  const sideShift = on => document.body.classList.toggle("side-open", !!on);
  // a move to another address closes the panel without taking the focus back (the page it opened from is gone)
  // (the answers' sidebar opened by an address into the chat, #/map/find/<step>, is opened at the address it was replaced
  // with: that navigation's own late hashchange, which lands where it opened, does not close it)
  window.addEventListener("hashchange", () => { const c = window.Sidebar && Sidebar.current(); if (c && c.id === "pj-answers" && c.dataset.hash === location.hash) return; if (c && (c.id === "ex-side" || c.id === "pj-side" || c.id === "pj-answers")) Sidebar.close({ back: false }); });
  // the door's "See the steps" (a click anywhere in #main: the shelf is drawn after the door's own wiring)
  main.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-ex-steps]"); if (b && sidebarOn()) { e.preventDefault(); if (window.Capture) Capture.cta("front_example_steps", "click"); exampleSide(+b.dataset.exSteps, b); } });
  async function openForm(held) {
    const prevStep = openStepAt;
    const S = Copy.map.flow, O = Copy.map.open, OF = Routes.OpenFlow;
    const atFind = () => { const R = Routes.parseRoute(location.hash); return R.name === "map" && R.parts[1] === "find"; };
    const R0 = Routes.parseRoute(location.hash);
    // the front door (2026-12-04): three questions; `tune`, the tools and share steps after the first set of projects
    const front = frontDoorOn(), FD = Copy.map.front;
    const tune = front && R0.parts[1] === "find" && OF.TUNE.includes(OF.step(R0.parts[2])) && !!held && (held.cards || []).length > 0;
    const [ix, kit, examples, standards] = await Promise.all([Atlas.index(), openQuestsOn() ? buildKit() : null, examplesOn() ? (examplesP ||= Atlas.fetchJson("data/project_examples.json")).catch(e => { console.error(e); examplesP = null; return null; }) : null, openQuestsOn() ? standardsFile() : null]);
    if (Routes.parseRoute(location.hash).name !== "map") return;
    await Atlas.product().catch(e => console.error(e));   // the Product field's roles; without the file the field is left out
    if (Routes.parseRoute(location.hash).name !== "map") return;
    const F = treeRoles(ix, true), roles = OF.named(roleIndex(F, ix));
    const roleOf = id => roles.find(r => r.id === id) || null;
    // signed in with accounts on (2026-12-02): no email step; the session's address is the flow's (the waitlist row, the
    // held tree, the request)
    const sess = accountsOn() ? Auth.stored() : null, signed = !!(sess && sess.email);
    const steps = tune ? [...OF.TUNE] : OF.steps(openQuestsOn(), signed, front);
    // the answers: this browser's, else the tree held here (a rebuild starts from it); unknown roles dropped
    // through OF.migrate: an older shape keeps what is valid, and anything reset (or a role the site no longer has)
    // is said in one line above the question until the person moves on
    const saved = store.get(OPEN_FLOW_KEY);
    const mig = OF.migrate(saved != null ? saved : held ? { ...(held.flow || {}), roles: held.roles, email: held.email, posting: typeof held.pasted === "string" ? held.pasted : held.posting, jobs: OF.flowJobIds(held.jobs), company: held.company } : null);
    const flow = mig.flow;
    const known = flow.roles.filter(roleOf);
    if (known.length !== flow.roles.length) mig.reset.push("roles");
    flow.roles = known;
    if (mig.reset.length) openResetNote = true;
    if (signed) flow.email = sess.email;
    if (!flow.email) flow.email = (held || {}).email || doorKept().email || "";
    const lastStep = steps[steps.length - 1], ends = step => step === lastStep;   // the step whose Next finds the projects
    const picked = R0.query.role;   // the fit screen's link names the role
    if (picked && roleOf(picked)) flow.roles = OF.preselect(flow.roles, picked, id => (roleOf(id) || {}).field);
    // Browse jobs' "A project for this job" names the posting too (job=<id>): it arrives picked once the postings say
    // it is open and of a picked role; an unknown id is left out without a word
    let arrive = picked && roleOf(picked) && /^[pmt]\d{1,9}$/.test(R0.query.job || "") ? R0.query.job : null;
    // the funnel (2026-12-05): a link carried a job into the flow, counted once per arrival (the address is replaced
    // below, so a reload or a step's Back does not count it again)
    if (front && !tune && arrive && window.Capture) Capture.cta("front_carried", "shown");
    // each kept answer also redraws the side menu's foot (the role and company picked so far), with the front door
    const save = () => { store.set(OPEN_FLOW_KEY, flow); if (front) sideGoal(); };
    save();
    // the funnel's counts on the front door's questions (2026-12-05): a question passed by its Next; with question 1,
    // whether a company was named; with question 2, whether the resume on file is a file or typed lines. Counts only:
    // never the role beyond what events carry, the company's name or a word typed. Off, or on the tune steps: none.
    const passed = step => {
      if (!front || tune || !window.Capture) return;
      if (step === "roles") { Capture.cta("front_q1", "done"); if (flow.company) Capture.cta("front_company", "done"); }
      else if (step === "resume") { Capture.cta("front_q2", "done"); Capture.cta(OF.typedResume(state.resume) ? "front_resume_typed" : "front_resume_file", "done"); }
    };
    const s = { q: "", err: "", errStep: null, browse: null, change: false, busy: false, jq: "", jhi: 0, jres: null, jwait: false, jfail: false, jsay: "", jgone: false, coq: "", cohi: 0, fail: false };
    const ctx = () => ({ roles: flow.roles, resume: !!state.resume, tech: flow.tech, email: flow.email });
    const stepNow = () => { const p = OF.step(Routes.parseRoute(location.hash).parts[2]); return steps.includes(p) ? p : steps[0]; };
    const to = step => location.pathname + location.search + "#/map/find/" + step;
    // into the form from #/map, ?build=1, an old address (accounts) or a step it cannot reach yet: the address becomes
    // the step, replaced
    // With the front door, #/map and #/map/find (no step) land on the first question without an answer (OF.land), so
    // a person who left in the middle comes back where they stopped; a link that names a role (?role=, from a job or
    // the fit screen, maybe with its job) opens on question 1 as before, where the carried job is listed
    { const named = OF.step(Routes.parseRoute(location.hash).parts[2]);
      const want = atFind() ? stepNow() : steps[0], reach = front && !tune && !picked ? OF.land(steps, ctx(), atFind() && steps.includes(named) ? named : null, true) : OF.firstMissing(steps, ctx(), want) || want;
      if (!atFind() || location.hash !== "#/map/find/" + reach) history.replaceState(null, "", to(reach)); }
    const focusAsk = () => { const h = main.querySelector(".sp-ask"); if (h) h.focus({ preventScroll: true }); };
    const go = step => { history.pushState(null, "", to(step)); s.err = ""; s.errStep = null; openResetNote = false; draw(); window.scrollTo(0, 0); focusAsk(); };
    const missLine = k => ({ roles: O.roles.noRole, resume: front ? FD.resume.none : O.resume.noResume, tech: O.noTech, email: O.badEmail })[k];
    const head = step => `<h1 class="sp-kicker">${esc(tune ? FD.tune.link : front ? FD.door.start : O.heading)}</h1>${openResetNote ? `<p class="sp-reset small" id="sp-reset" role="status">${esc(O.reset)}</p>` : ""}${step === steps[0] ? `<p class="sp-intro">${esc(tune ? FD.tune.lead : front ? FD.lead : O.lead)}</p>${jobLine()}` : ""}`;
    const of = front && !tune ? FD.questionOf : null;
    // the front door's questions (step 4, spec 3.9): the main action first, then Back, quiet (stepFrame backLast)
    const frame = o => stepFrame(front ? { ...o, backLast: true } : o);
    // A job the link carries (Jobs.onward: ?role=…&job=…&key=…) arrives picked as a sample job (settleJobs), listed
    // with the other picks and removable there; the line that named it apart from the answers (open.job) is retired,
    // and a job kept that way before is forgotten.
    const jobLine = () => "", wireJob = () => {};
    if (store.get(OPEN_JOB_KEY)) store.set(OPEN_JOB_KEY, null);
    const ask = (text, lead) => `<h2 class="sp-ask" tabindex="-1">${esc(text)}</h2>${lead ? `<p class="sp-hint">${esc(lead)}</p>` : ""}`;
    const errHtml = () => s.err ? esc(s.err) + (s.errStep && s.errStep !== stepNow() ? ` <button type="button" class="linkish link" id="sp-fix">${esc(O.last.goThere)}</button>` : "") : "";
    const field0 = () => flow.roles.length ? roleOf(flow.roles[0]).field : null;
    const fieldLabel = id => (roles.find(r => r.field === id) || {}).fieldLabel || (F.find(f => f.id === id) || {}).label || "";
    const draw = () => {
      if (!atFind()) return;
      const step = stepNow();
      crumbs([[tune ? FD.tune.link : front ? FD.door.start : O.heading, null]]); showAside(null);
      // the front door's wait (spec 3.3) from the press of the last button: the resume read against the postings,
      // then #/map/projects takes over (projectsScreen); a failed read says so with Try again
      if (front && (s.busy || s.fail)) {
        const r0 = flow.roles[0] ? roleOf(flow.roles[0]) : null;
        // the job line from the flow's own picks whose postings are read (never the company's postings, added later)
        const job = OF.jobsLine(flow.jobs.map(id => openJobRows.get(id)).filter(Boolean));
        page(waitPage({ roleId: r0 ? r0.id : null, role: r0 ? r0.name : "", grounded: false, sent: false, arrived: false, fail: s.fail ? FD.wait.failed : null, job }));
        const rt = $("#fd-retry"); if (rt) rt.onclick = () => { s.fail = false; find(); };
        if (!s.fail && r0) fillFacts(r0.id, r0.name);   // the role's facts from the first moment of the wait
        return;
      }
      const f = field0(), fl = fieldLabel(f), w = kit ? workWords(kit, f, flow.roles, standards, id => (roleOf(id) || {}).name || "") : null;
      const tuneFoot = tune ? `<a href="#/home" id="fd-tune-back">${esc(FD.tune.back)}</a>` : "";
      const html = ({ roles: front ? fdRolesHtml : rolesHtml, resume: front ? fdResumeHtml : resumeHtml, tech: () => frame({ steps, step: "tech", of, live: front, nextLabel: front ? FD.tech.write : Copy.map.flow.next, inner: head("tech") + techStep(flow, "h2", w) + (front ? `<p class="small muted fd-later">${esc(FD.tech.later)}</p>` + fdEmailHtml() : ""), err: errHtml() }), tools: () => frame({ steps, step: "tools", foot: tuneFoot, inner: head("tools") + toolsStep(flow, kit, f, fl, "h2"), err: errHtml() }), share: () => frame({ steps, step: "share", foot: tuneFoot, nextLabel: tune ? FD.tune.write : Copy.map.flow.next, inner: head("share") + shareStep(flow, kit, f, "h2", w), err: errHtml() }), email: emailHtml })[step]();
      page(html, true);
      main.firstElementChild.classList.add("roomy", "sp-page", "of-page");
      openStepAt = step;
      wireJob();
      const back = $("#sp-back"); if (back) back.onclick = () => go(steps[steps.indexOf(step) - 1]);
      const fix = $("#sp-fix"); if (fix) fix.onclick = () => go(s.errStep);
      const nx = $("#sp-go");
      // with no email step, the last step's button is "Find my projects" and says where the search is
      if (nx && ends(step) && step !== "email") {
        nx.textContent = s.busy ? O.finding : tune ? FD.tune.write : front ? FD.tech.write : O.find; nx.disabled = s.busy;
        if (!$("#sp-status")) nx.insertAdjacentHTML("afterend", `<span class="small muted" id="sp-status" aria-live="polite"></span>`);
      }
      if (nx) nx.onclick = () => {
        if (tune && ends(step)) { tuneWrite(); return; }
        if (step === "email" || ends(step)) { find(); return; }
        if (front && step === "resume" && (!state.resume || s.change)) { typedNext(); return; }
        const m = OF.missing(step, ctx(), front);
        if (m) { s.err = missLine(m); s.errStep = step; draw(); const b = $("#sp-go"); if (b) b.focus(); return; }
        passed(step);
        go(steps[steps.indexOf(step) + 1]);
      };
      // the front door's tech step keeps the person on it (the email and the button are there too)
      const techPicked = front ? () => { save(); s.err = ""; s.errStep = null; draw(); const n = main.querySelector(`[data-tech="${CSS.escape(flow.tech || "")}"]`); if (n) n.focus(); } : () => { save(); go("tools"); };
      ({ roles: front ? wireFdRoles : wireRoles, resume: front ? wireFdResume : wireResume, tech: () => { wireTechStep(flow, techPicked); if (front) wireFdEmail(); }, tools: () => wireToolsStep(flow, save, () => { save(); draw(); }), share: () => wireShareStep(flow, kit, f, save, () => { save(); draw(); }), email: wireEmail })[step]();
    };

    // ---------- a. the roles: the main role (a search, or a field and its roles as chips), then more of its field ----------
    // the example shelf under the first question: shelfHtml, below openForm's caller (the door draws it too)
    function rolesHtml() { const f0 = field0(); return rolesFrame() + (examplesOn() ? shelfHtml(examples, kit, F, f0 || s.browse) : ""); }
    function rolesFrame() {
      const A = S.aim, R = O.roles, f0 = field0(), full = flow.roles.length >= 4;
      const chips = flow.roles.map(id => `<span class="chip on sp-role">${esc(roleOf(id).name)}<button type="button" data-drop="${esc(id)}" aria-label="${esc(fill(A.remove, { role: roleOf(id).name }))}">×</button></span>`).join("");
      if (!f0) {
        const f = F.find(x => x.id === s.browse);
        const fieldBtns = F.map(x => `<button type="button" class="chip" data-browse="${esc(x.id)}" aria-pressed="${s.browse === x.id}">${esc(x.label)}</button>`).join("");
        const list = f ? `<p class="sp-or" id="sp-browse-h">${esc(fill(R.fieldRoles, { field: f.label }))}</p><div class="sp-quick" role="group" aria-labelledby="sp-browse-h">${roles.filter(r => r.field === f.id).map(r => `<button type="button" class="chip" data-toggle="${esc(r.id)}" aria-pressed="false">${esc(r.label)}</button>`).join("")}</div>` : "";
        return frame({ steps, step: "roles", err: errHtml(), inner: `${head("roles")}${ask(R.title, R.lead)}
          <p class="sp-or" id="sp-fields-h">${esc(R.browse)}</p><div class="sp-quick sp-fields" role="group" aria-labelledby="sp-fields-h">${fieldBtns}</div>
          <div id="sp-browse">${list}</div>` });
      }
      const fl = fieldLabel(f0), more = roles.filter(r => r.field === f0 && r.id !== flow.roles[0]);
      return frame({ steps, step: "roles", err: errHtml(), inner: `${head("roles")}${ask(R.title)}
        <div class="sp-picked">${chips}</div>
        <p class="sp-or" id="sp-more-h">${esc(fill(R.more, { field: fl }))}</p>
        <div class="sp-quick" id="sp-browse" role="group" aria-labelledby="sp-more-h">${more.map(r => { const on = flow.roles.includes(r.id); return `<button type="button" class="chip" data-toggle="${esc(r.id)}" aria-pressed="${on}"${!on && full ? " disabled" : ""}>${esc(r.label)}</button>`; }).join("")}</div>
        ${full ? `<p class="small muted">${esc(A.full)}</p>` : ""}
        <p class="sp-one" id="sp-one">${esc(fill(R.oneField, { field: fl }))} <button type="button" class="linkish link" id="sp-over">${esc(R.startOver)}</button></p>
        ${jobsHtml()}` });
    }
    function add(id) {
      const r = roleOf(id), f0 = field0(); if (!r) return;
      if (flow.roles.includes(id)) return;
      if (flow.roles.length >= 4) { s.err = S.aim.full; s.errStep = "roles"; draw(); return; }
      if (f0 && r.field !== f0) { s.err = fill(S.aim.otherField, { field: fieldLabel(f0) }); s.errStep = "roles"; draw(); return; }
      flow.roles.push(id); save(); s.err = ""; s.errStep = null; s.browse = null; s.jres = null; draw();
    }
    // a role dropped takes its sample jobs with it (a job counts under the picked role its own role shares a key with)
    const drop = id => {
      flow.roles = flow.roles.filter(x => x !== id);
      flow.jobs = flow.jobs.filter(j => { const row = openJobRows.get(j); return !row || flow.roles.some(r => jobKey(r) === jobKey(row.role)); });
      save(); s.err = ""; s.errStep = null; s.jres = null; draw();
    };
    function wireRoles() {
      main.querySelectorAll("[data-drop]").forEach(b => b.onclick = () => { drop(b.dataset.drop); const q = main.querySelector("[data-drop]") || main.querySelector("[data-toggle]") || main.querySelector("[data-browse]"); if (q) q.focus(); });
      main.querySelectorAll("[data-browse]").forEach(b => b.onclick = () => { s.browse = s.browse === b.dataset.browse ? null : b.dataset.browse; draw(); const n = main.querySelector(`[data-browse="${CSS.escape(b.dataset.browse)}"]`); if (n) n.focus(); });
      main.querySelectorAll("[data-toggle]").forEach(b => b.onclick = () => {
        const id = b.dataset.toggle;
        if (flow.roles.includes(id)) drop(id); else add(id);
        const n = main.querySelector(`[data-toggle="${CSS.escape(id)}"]`) || main.querySelector(`[data-drop="${CSS.escape(id)}"]`);
        if (n) n.focus();
      });
      const over = $("#sp-over"); if (over) over.onclick = () => { flow.roles = []; flow.jobs = []; save(); s.err = ""; s.errStep = null; s.browse = null; s.jres = null; s.jq = ""; s.jsay = ""; draw(); const q = main.querySelector("[data-browse]"); if (q) q.focus(); };
      wireJobs();
    }

    // ---------- a2. sample jobs (2026-12-02): open postings of the picked roles, three at most ----------
    // One box over Browse jobs' search (web/jobs.js, through the same client, so with the worker flag on or off), asked
    // one picked role at a time, so a role's jobs are its own; with more than one role the hits are grouped by role. A
    // company the words name gets a row of its own first: "Any job at <Company> in these roles (n)", which picks its
    // newest postings (three, fewer when it has fewer, never past three in all). The box is a combobox: the arrow keys
    // move the mark, Enter picks, Escape empties it. The picks are kept as posting ids (flow.jobs) and read again
    // against the postings: an id that no longer names an open posting of a picked role goes, with a line. The
    // posting box is the fallback, under the search.
    const jobKey = id => openJobsData ? openJobsData.ctx.roleKey(id) : id;
    const loadJobs = () => jobsData().then(x => (openJobsData = x));
    // one question at a time: a later one never makes an earlier one's answer stale (Jobs.client's rule)
    let chain = Promise.resolve();
    const askJobs = query => { const p = chain.then(() => openJobsData.search.query(query)); chain = p.catch(() => null); return p; };
    // the picks read against the postings, the arriving job= first when it is an open posting of a picked role
    async function settleJobs() {
      if (!flow.jobs.length && !arrive) return;
      await loadJobs();
      const ids = [...new Set([arrive, ...flow.jobs].filter(Boolean))];
      for (const id of ids) if (!openJobRows.has(id)) { const a = await askJobs(Jobs.sampleQuery("", flow.roles[0] || "", { open: id })); if (a && a.open) openJobRows.set(id, a.open); }
      const rowOf = id => openJobRows.get(id) || null, before = flow.jobs.slice(), r = Jobs.resolvePicks(flow.jobs, rowOf, flow.roles, jobKey);
      let now = r.kept.map(x => x.id);
      if (arrive && !now.includes(arrive) && Jobs.resolvePicks([arrive], rowOf, flow.roles, jobKey).kept.length) now = [arrive, ...now].slice(0, Jobs.SAMPLE.cap);
      arrive = null;
      if (r.dropped.length) s.jgone = true;
      if (now.join() !== before.join()) { flow.jobs = now; save(); }
    }
    let settling = null;
    const settleThenDraw = () => settling || (settling = settleJobs().catch(e => { console.error(e); s.jfail = true; arrive = null; }).then(() => {
      settling = null;
      if (atFind() && stepNow() === "roles") { const had = document.activeElement && document.activeElement.id; draw(); const f = had && document.getElementById(had); if (f) f.focus(); }
    }));
    // the picked role a posting counts under, by its display name
    const roleShown = row => { const r = flow.roles.find(id => jobKey(id) === jobKey(row.role)); return r && roleOf(r) ? roleOf(r).name : ""; };
    function jobsHtml() {
      if (!flow.roles.length) return "";
      const J_ = O.jobs, full = flow.jobs.length >= Jobs.SAMPLE.cap, waiting = flow.jobs.some(id => !openJobRows.has(id));
      const rows = flow.jobs.map(id => openJobRows.get(id)).filter(Boolean);
      const picked = rows.length ? `<div class="sp-jpicked" id="sp-jpicked"><p class="sp-or" id="sp-jpicked-h">${esc(J_.picked)}</p>
          <ul class="sp-jrows" aria-labelledby="sp-jpicked-h">${rows.map(r => `<li class="sp-jrow"><span><b>${esc(r.title)}</b> <span class="small muted">${esc([r.company, roleShown(r)].filter(Boolean).join(" · "))}</span></span><button type="button" class="linkish link" data-jdrop="${esc(r.id)}" aria-label="${esc(fill(J_.removeAria, { title: r.title || "", company: r.company || "" }))}">${esc(J_.remove)}</button></li>`).join("")}</ul></div>`
        : waiting && !s.jfail ? `<p class="small muted" id="sp-jpicked">${esc(J_.loading)}</p>` : "";
      // the front door draws no search and no paste box here: only a job a link carried in, listed and removable
      if (front) return picked ? `<section class="sp-jobs" id="sp-jobs" aria-label="${esc(J_.picked)}">${picked}</section>` : "";
      return `<section class="sp-jobs" id="sp-jobs" aria-labelledby="sp-jobs-h"><h3 class="sp-jobs-h" id="sp-jobs-h">${esc(J_.title)}</h3><p class="sp-hint" id="sp-jobs-lead">${esc(J_.lead)}</p>
        ${s.jgone ? `<p class="small sp-reset" id="sp-jgone">${esc(J_.gone)}</p>` : ""}
        <div class="sp-ta"><input type="text" id="sp-jq" role="combobox" aria-expanded="false" aria-controls="sp-jlist" aria-autocomplete="list" aria-describedby="sp-jobs-lead" value="${esc(s.jq)}" placeholder="${esc(J_.hint)}" aria-label="${esc(J_.label)}" autocomplete="off"${full ? " disabled" : ""}><div id="sp-jhits"></div></div>
        ${full ? `<p class="small muted" id="sp-jfull">${esc(J_.full)}</p>` : ""}
        <p class="small sp-jsay" id="sp-jsay" role="status">${esc(s.jsay)}</p>
        ${picked}
        <details class="disc sp-posting" id="sp-posting"${flow.posting ? " open" : ""}><summary>${esc(J_.paste)}</summary><div class="disc-body"><textarea id="sp-posting-text" maxlength="20000" aria-label="${esc(J_.pasteLabel)}" placeholder="${esc(O.postingHint)}">${esc(flow.posting)}</textarea></div></details>
      </section>`;
    }
    // the options in the order the arrow keys walk them: the company row, then each role's postings
    const jobOptions = () => { const x = s.jres; if (!x) return []; return [...(x.company ? [{ company: x.company }] : []), ...x.groups.flatMap(g => g.rows.map(row => ({ row })))]; };
    function drawJobHits() {
      const box = $("#sp-jhits"), i = $("#sp-jq"); if (!box) return;
      const J_ = O.jobs, typed = !!s.jq.trim(), opts = jobOptions();
      s.jhi = opts.length ? Math.max(0, Math.min(s.jhi || 0, opts.length - 1)) : 0;
      let n = -1;
      const opt = (inner, data) => { n++; return `<li role="option" class="sp-jopt${n === s.jhi ? " active" : ""}" id="sp-job-${n}" aria-selected="${n === s.jhi}" ${data}>${inner}</li>`; };
      const x = s.jres, many = flow.roles.length > 1, nameOf = id => roleOf(id) ? roleOf(id).name : "";
      let html = "";
      if (typed && s.jfail) html = `<p class="small muted">${esc(J_.failed)}</p>`;
      else if (typed && (s.jwait || !x)) html = `<p class="small muted">${esc(J_.loading)}</p>`;
      else if (typed && !opts.length) html = `<p class="small muted">${esc(J_.none)}</p>`;
      else if (typed) {
        const any = x.company ? `<ul class="sp-hitlist sp-jgroup" role="group" aria-label="${esc(x.company.name)}">${opt(esc(fill(many ? J_.anyAt : J_.anyAtOne, { company: x.company.name, n: x.company.n })), `data-jco="${esc(x.company.name)}"`)}</ul>` : "";
        const groups = x.groups.map((g, k) => `<ul class="sp-hitlist sp-jgroup" role="group" ${many ? `aria-labelledby="sp-jg-${k}"` : `aria-label="${esc(nameOf(g.role))}"`}>${many ? `<li role="presentation" class="sp-jg-h small muted" id="sp-jg-${k}">${esc(nameOf(g.role))}</li>` : ""}${g.rows.map(r => opt(`<b>${esc(r.title)}</b> <span class="small muted">${esc([r.company, r.location].filter(Boolean).join(" · "))}</span>`, `data-job="${esc(r.id)}"`)).join("")}</ul>`).join("");
        html = `<div class="sp-jlist" id="sp-jlist" role="listbox" aria-label="${esc(J_.listAria)}">${any}${groups}</div>`;
      }
      box.innerHTML = html;
      box.querySelectorAll("[data-job]").forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => pickJob(b.dataset.job); });
      box.querySelectorAll("[data-jco]").forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => pickCompany(b.dataset.jco); });
      if (i) {
        const open = typed && opts.length > 0 && !s.jwait;
        i.setAttribute("aria-expanded", String(open));
        if (open) i.setAttribute("aria-activedescendant", "sp-job-" + s.jhi); else i.removeAttribute("aria-activedescendant");
      }
    }
    let jseq = 0, jtimer = null;
    async function searchJobs() {
      const q = s.jq.trim(), my = ++jseq;
      if (!q) { s.jres = null; s.jwait = false; drawJobHits(); return; }
      s.jwait = true; drawJobHits();
      try {
        await loadJobs();
        const per = [];
        for (const role of flow.roles.slice()) {
          const a = await askJobs(Jobs.sampleQuery(q, role));
          if (my !== jseq) return;
          per.push({ role, rows: a ? a.rows : [], companies: a ? a.companies : {} });
        }
        for (const g of per) for (const r of g.rows) if (!openJobRows.has(r.id)) openJobRows.set(r.id, r);
        s.jres = Jobs.sampleResults(per, { picked: flow.jobs, q, keyOf: jobKey });
        s.jfail = false;
      } catch (e) { console.error(e); if (my !== jseq) return; s.jfail = true; }
      s.jwait = false; s.jhi = 0; drawJobHits();
    }
    // after a pick or a removal: the step drawn again, the line said, the box (or, when full, the list) in focus
    const afterJobs = say => {
      s.jsay = say || ""; s.jq = ""; s.jres = null; s.jhi = 0; s.err = ""; s.errStep = null; s.jgone = false; draw();
      const f = $("#sp-jq:not(:disabled)") || main.querySelector("[data-jdrop]"); if (f) f.focus();
    };
    function pickJob(id) {
      const row = openJobRows.get(id); if (!row) return;
      const r = Jobs.addPick(flow.jobs, id, Jobs.SAMPLE.cap);
      if (r.full) { afterJobs(O.jobs.full); return; }
      flow.jobs = r.picks; save();
      afterJobs(fill(O.jobs.added, { title: row.title || "", company: row.company || "" }));
    }
    async function pickCompany(name) {
      if (flow.jobs.length >= Jobs.SAMPLE.cap) { afterJobs(O.jobs.full); return; }
      const my = ++jseq, rows = [];
      s.jwait = true; drawJobHits();
      try {
        for (const role of flow.roles.slice()) { const a = await askJobs(Jobs.sampleQuery("", role, { company: name })); if (a) rows.push(...a.rows.filter(r => r.company === name)); }
      } catch (e) { console.error(e); s.jwait = false; s.jfail = true; drawJobHits(); return; }
      if (my !== jseq) return;
      s.jwait = false;
      for (const r of rows) if (!openJobRows.has(r.id)) openJobRows.set(r.id, r);
      const ids = Jobs.companyPick(rows, flow.jobs, Jobs.SAMPLE.cap);
      if (!ids.length) { afterJobs(O.jobs.none); return; }
      flow.jobs = flow.jobs.concat(ids); save();
      afterJobs(ids.length > 1 ? fill(O.jobs.addedMany, { n: ids.length, company: name }) : fill(O.jobs.added, { title: openJobRows.get(ids[0]).title || "", company: name }));
    }
    function wireJobs() {
      const i = $("#sp-jq");
      if (i) {
        i.oninput = () => { s.jq = i.value; s.jhi = 0; s.jsay = ""; clearTimeout(jtimer); jtimer = setTimeout(searchJobs, 120); };
        i.onkeydown = e => {
          const opts = s.jq.trim() && !s.jwait ? jobOptions() : [];
          if (e.key === "Enter") { e.preventDefault(); const o = opts[s.jhi || 0]; if (o) { if (o.company) pickCompany(o.company.name); else pickJob(o.row.id); } }
          else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && opts.length) { e.preventDefault(); s.jhi = ((s.jhi || 0) + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length; drawJobHits(); const on = $("#sp-job-" + s.jhi); if (on) on.scrollIntoView({ block: "nearest" }); }
          else if (e.key === "Escape" && s.jq) { e.preventDefault(); s.jq = ""; i.value = ""; s.jres = null; s.jhi = 0; s.jwait = false; jseq++; drawJobHits(); }
        };
        // the postings load when the box is first used, not before (the file is large)
        i.onfocus = () => { loadJobs().catch(e => { console.error(e); s.jfail = true; }); };
        if (s.jq.trim()) drawJobHits();
      }
      main.querySelectorAll("[data-jdrop]").forEach(b => b.onclick = () => {
        const id = b.dataset.jdrop, row = openJobRows.get(id);
        flow.jobs = flow.jobs.filter(x => x !== id); save();
        afterJobs(row ? fill(O.jobs.removed, { title: row.title || "", company: row.company || "" }) : "");
      });
      const t = $("#sp-posting-text"); if (t) t.oninput = () => { flow.posting = t.value.slice(0, 20000); save(); };
      if ((flow.jobs.some(id => !openJobRows.has(id)) || arrive) && !s.jfail) settleThenDraw();
    }

    // ---------- b. the résumé ----------
    function resumeHtml() {
      const R = O.resume, T = Copy.map.tree, r = state.resume;
      const zone = r && !s.change ? `<p class="sp-file"><span>${esc(onFileLine(T.onFile, r))}</span> <button type="button" class="linkish link" id="sp-change">${esc(T.change)}</button></p>${resumeCutHtml(r)}` : resumeForm();
      return frame({ steps, step: "resume", err: errHtml(), inner: `${head("resume")}${ask(R.title, R.lead)}${zone}` });
    }
    function wireResume() {
      if ($("#drop")) wireResumeForm(() => { s.change = false; s.err = ""; s.errStep = null; draw(); });
      const ch = $("#sp-change"); if (ch) ch.onclick = () => { s.change = true; draw(); const p = $("#file-pick"); if (p) p.focus(); };
    }

    // ---------- the front door's three questions (2026-12-04, spec 3.2) ----------
    // 1. The goal: the role search (web/rolesearch.js) with chips for common roles (OF.ROLE_CHIPS); one role is
    // enough, Change starts over. Then a company, optional: a type-ahead over the companies with open postings in that
    // role (Browse jobs' file, loaded when the box is first focused, as the sample-jobs box loads it). The company is
    // kept on the flow (flow.company) and its newest postings become the sample jobs when the projects are asked for.
    // "Not sure yet?" goes to Explore roles. No sample-jobs search, no paste box and no example shelf here.
    // A chip and the picked role say the role's own name, its label as its page's heading and Ask's card say it
    // (owner, 2026-12-04: "Business Analyst" on the chip was "Data or Business Analyst" everywhere else)
    function fdRolesHtml() {
      const R = FD.roles, C = FD.company, chips = OF.ROLE_CHIPS.filter(roleOf);
      let body;
      if (!flow.roles.length) body = `<div class="sp-ta fd-search" id="fd-search"></div>
        <p class="sp-or" id="fd-chips-h">${esc(R.common)}</p><div class="sp-quick" role="group" aria-labelledby="fd-chips-h">${chips.map(id => `<button type="button" class="chip" data-fdrole="${esc(id)}">${esc(roleOf(id).label)}</button>`).join("")}</div>`;
      else body = `<div class="sp-picked fd-picked">${flow.roles.map(id => `<span class="chip on sp-role">${esc(roleOf(id).label)}</span>`).join("")} <button type="button" class="linkish link" id="fd-change">${esc(R.change)}</button></div>
        <section class="fd-co" aria-labelledby="fd-co-h"><h3 class="sp-sub" id="fd-co-h">${esc(C.label)}</h3><p class="sp-hint small" id="fd-co-lead">${esc(C.lead)}</p>
        ${flow.company ? `<div class="sp-picked">${uatLayoutOn() ? UI.chip(flow.company, { on: true, id: "fd-co-on", remove: fill(C.remove, { company: flow.company }), attrs: { id: "fd-co-drop" } }) : `<span class="chip on" id="fd-co-on">${esc(flow.company)}<button type="button" id="fd-co-drop" aria-label="${esc(fill(C.remove, { company: flow.company }))}">×</button></span>`}</div>`
          : `<div class="sp-ta"><input type="text" id="fd-co" role="combobox" aria-expanded="false" aria-controls="fd-co-list" aria-autocomplete="list" aria-describedby="fd-co-lead" autocomplete="off" value="${esc(s.coq)}" placeholder="${esc(C.hint)}" aria-label="${esc(C.aria)}"><div id="fd-co-hits"></div></div>`}</section>`;
      return frame({ steps, step: "roles", of, err: errHtml(), inner: `${head("roles")}${ask(R.title, R.lead)}${body}<p class="fd-explore"><a href="#/explore">${esc(R.explore)}</a></p>${jobsHtml()}` });
    }
    // one role (the first of the flow); another role takes the company and the jobs of the old one with it
    function pickRole(id) {
      if (!roleOf(id)) return;
      if (flow.roles[0] !== id || flow.roles.length > 1) {
        delete flow.company; s.coCounts = null; s.coq = "";
        flow.jobs = flow.jobs.filter(j => { const row = openJobRows.get(j); return !row || jobKey(row.role) === jobKey(id); });
      }
      flow.roles = [id]; save(); s.q = ""; s.err = ""; s.errStep = null; draw();
      const n = $("#fd-co") || $("#sp-go"); if (n) n.focus();
    }
    function wireFdRoles() {
      const box = $("#fd-search");   // the third mount of the one role search, with the flag on only
      if (box) roleSearch(box, { id: "fd-q", roles, picked: () => flow.roles, value: s.q, placeholder: S.aim.search, label: S.aim.searchLabel, none: S.aim.none, onInput: q => { s.q = q; }, onPick: pickRole });
      main.querySelectorAll("[data-fdrole]").forEach(b => b.onclick = () => pickRole(b.dataset.fdrole));
      const ch = $("#fd-change"); if (ch) ch.onclick = () => { flow.roles = []; flow.jobs = []; delete flow.company; s.coCounts = null; s.coq = ""; s.err = ""; s.errStep = null; save(); draw(); const q = $("#fd-q"); if (q) q.focus(); };
      const cd = $("#fd-co-drop"); if (cd) cd.onclick = () => { delete flow.company; save(); draw(); const i = $("#fd-co"); if (i) i.focus(); };
      wireCompany();
      wireJobs();   // a job a link carried in: settled against the postings, removable
    }
    // the companies with open postings in the picked role, { name: n }, asked once per role pick
    async function companyCounts() {
      if (s.coCounts) return s.coCounts;
      await loadJobs();
      const counts = {};
      for (const role of flow.roles.slice()) { const a = await askJobs(Jobs.sampleQuery("", role)); for (const [name, n] of Object.entries((a && a.companies) || {})) counts[name] = (counts[name] || 0) + n; }
      return (s.coCounts = counts);
    }
    // the company box's list, the combobox pattern of the sample-jobs box: ↓ ↑ move the mark, Enter picks, Escape empties
    function drawCompanies() {
      const box = $("#fd-co-hits"), i = $("#fd-co"); if (!box || !i) return;
      const C = FD.company, typed = !!s.coq.trim(), hits = typed && s.coCounts ? OF.companyHits(s.coCounts, s.coq) : [];
      s.cohi = hits.length ? Math.max(0, Math.min(s.cohi || 0, hits.length - 1)) : 0; s.cohits = hits;
      box.innerHTML = !typed ? "" : s.cofail ? `<p class="small muted" role="status">${esc(C.failed)}</p>` : !s.coCounts ? `<p class="small muted" role="status">${esc(C.loading)}</p>` : hits.length
        ? `<ul class="rs-list" id="fd-co-list" role="listbox" aria-label="${esc(C.listAria)}">${hits.map((h, k) => `<li role="option" id="fd-co-${k}" class="rs-opt${k === s.cohi ? " active" : ""}" aria-selected="${k === s.cohi}" data-co="${esc(h.name)}">${esc(h.name)} <span class="small muted">${esc(fill(C.open, { n: fmt(h.n) }))}</span></li>`).join("")}</ul>`
        : `<p class="small muted" role="status">${esc(C.none)}</p>`;
      i.setAttribute("aria-expanded", String(hits.length > 0));
      if (hits.length) i.setAttribute("aria-activedescendant", "fd-co-" + s.cohi); else i.removeAttribute("aria-activedescendant");
      box.querySelectorAll("[data-co]").forEach(li => { li.onmousedown = e => e.preventDefault(); li.onclick = () => pickCo(li.dataset.co); });
    }
    // `kb`: picked with Enter. With UAT_LAYOUT_ENABLED a pick by pointer leaves the focus where the page puts it, so no
    // focus ring stays around the × until a click elsewhere (owner, 2026-12-06); Enter still lands on the ×
    function pickCo(name, kb) { if (!OF.companyOk(name)) return; flow.company = name.trim(); s.coq = ""; s.cohi = 0; save(); draw(); const d = $("#fd-co-drop"); if (d && (kb || !uatLayoutOn())) d.focus(); }
    function wireCompany() {
      const i = $("#fd-co"); if (!i) return;
      const load = () => { if (s.coCounts || s.coLoading) return; s.coLoading = true; companyCounts().then(() => { s.cofail = false; }).catch(e => { console.error(e); s.cofail = true; }).finally(() => { s.coLoading = false; drawCompanies(); }); };
      i.onfocus = load;
      i.oninput = () => { s.coq = i.value; s.cohi = 0; load(); drawCompanies(); };
      i.onkeydown = e => {
        const h = s.cohits || [];
        if (e.key === "Enter") { e.preventDefault(); if (h[s.cohi]) pickCo(h[s.cohi].name, true); }
        else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && h.length) { e.preventDefault(); s.cohi = (s.cohi + (e.key === "ArrowDown" ? 1 : -1) + h.length) % h.length; drawCompanies(); }
        else if (e.key === "Escape" && s.coq) { e.preventDefault(); s.coq = ""; i.value = ""; drawCompanies(); }
      };
      if (s.coq.trim()) drawCompanies();
    }
    // 2. The resume: the file reader, and under it two typed lines for a person with no resume on this device. The
    // lines become the resume on file (takeTyped) once they reach the writer's floor (OF.MIN_TEXT characters); short,
    // the line under the box says how many characters are left. No skipping: the reason is in the step's lead.
    const typedLine = () => { const R = FD.resume, n = OF.typedShort(fdTyped); return !fdTyped.trim() ? fill(R.min, { n: OF.MIN_TEXT }) : n === 1 ? R.shortOne : n ? fill(R.short, { n }) : R.enough; };
    function fdResumeHtml() {
      const R = FD.resume, T = Copy.map.tree, r = state.resume;
      const zone = r && !s.change ? `<p class="sp-file"><span>${esc(onFileLine(T.onFile, r))}</span> <button type="button" class="linkish link" id="sp-change">${esc(T.change)}</button></p>${resumeCutHtml(r)}`
        : `${resumeForm()}<div class="fd-typed"><label class="tr-lab" for="fd-typed">${esc(R.typed)}</label><textarea id="fd-typed" class="sp-text" rows="3" maxlength="4000" aria-describedby="fd-typed-n" placeholder="${esc(R.typedHint)}">${esc(fdTyped)}</textarea><p class="small muted fd-need" id="fd-typed-n" aria-live="polite">${esc(typedLine())}</p></div>`;
      return frame({ steps, step: "resume", of, err: errHtml(), inner: `${head("resume")}${ask(R.title, R.lead)}${zone}${openExtrasOn() ? extrasHtml() : ""}` });
    }
    // More about you (CONFIG.OPEN_EXTRAS_ENABLED, 2026-12-05): under the resume zone with a file on file or not, apart
    // from the typed lines (it never stands in for the resume, so Next reads only those), and kept as typed
    // (open.extras). The copy button is a second action: Next stays the one main button on the screen.
    // Order (owner, 2026-12-06): the label and lead, Add files with its rows and status line, the box (three rows) and
    // its count, then the copy button and the prompt it reveals.
    const extrasCount = n => fill(FD.extras.count, { n: fmt(n), max: fmt(EXTRAS_MAX) });
    function extrasHtml() {
      const X = FD.extras, v = extrasTyped().slice(0, EXTRAS_MAX), shots = extrasImageOn();
      return `<div class="fd-extras"><label class="tr-lab" for="fd-extras">${esc(X.label)}</label><p class="small muted fd-extras-lead" id="fd-extras-lead">${esc(shots ? X.leadShots : X.lead)}</p>
        <div class="fd-xfiles"${xread.busy ? ` aria-busy="true"` : ""}><p class="fd-xpick"><button type="button" class="btn" id="fd-xpick" aria-describedby="fd-xstatus"${xread.busy || extrasItems().length >= EXTRAS_ITEMS ? " disabled" : ""}>${esc(shots ? X.addFilesShots : X.addFiles)}</button><input type="file" id="fd-xfile" accept=".pdf,.docx,.txt,.md${shots ? "," + Shot.ACCEPT : ""}" multiple hidden tabindex="-1"></p>
        <div id="fd-xrows">${xrowsHtml()}</div><p class="small muted" id="fd-xstatus" role="status">${xread.busy ? esc(xread.busy.line) : ""}</p></div>
        <textarea id="fd-extras" class="sp-text" rows="3" maxlength="${EXTRAS_MAX}" aria-describedby="fd-extras-lead fd-extras-n" placeholder="${esc(X.placeholder)}">${esc(v)}</textarea>
        <p class="small muted fd-need" id="fd-extras-n" aria-live="polite">${esc(extrasCount(v.length))}</p>
        <p class="fd-extras-copy"><button type="button" class="btn" id="fd-extras-copy">${esc(X.copy)}</button> <span class="small muted" id="fd-extras-out" role="status"></span></p>
        <textarea id="fd-extras-prompt" class="sp-text fd-extras-prompt" rows="9" readonly aria-label="${esc(X.promptAria)}" hidden>${esc(X.prompt)}</textarea></div>`;
    }
    // the files' rows (an item { name, text } each, open.extras.items), the line at the cap, and the line when what a
    // write sends is cut to the writer's cap (the typed text and every item, joined: extrasJoin)
    function xrowsHtml() {
      const X = FD.extras, xs = extrasItems();
      const rows = xs.length ? `<ul class="sp-xlist" id="fd-xlist" aria-label="${esc(X.listAria)}">${xs.map((x, i) => `<li>${esc(fill(X.added, { name: x.name, chars: fmt(x.text.length) }))} <button type="button" class="linkish link" data-xremove="${i}" aria-label="${esc(fill(X.removeAria, { name: x.name }))}">${esc(X.remove)}</button></li>`).join("")}</ul>` : "";
      const full = xs.length >= EXTRAS_ITEMS ? `<p class="small muted" id="fd-xfull">${esc(fill(X.full, { max: fmt(EXTRAS_ITEMS) }))}</p>` : "";
      const cut = extrasJoin().cut ? `<p class="small muted" id="fd-xcut">${esc(fill(X.cut, { cap: fmt(Quests.LIMITS.extras) }))}</p>` : "";
      return rows + full + cut;
    }
    // the one status line (#fd-xstatus, role=status): what happened last. Looked up each time, so a read that ends
    // after a redraw (or on another screen) writes to the line on screen now, or to none.
    const xstatus = t => { const st = $("#fd-xstatus"); if (st) st.textContent = t; };
    // the rows drawn again after an add or a Remove; the button and the status line stay, so a reader hears the line.
    // The button is disabled at the cap and while a pick is read (the block aria-busy then).
    function drawXrows() {
      const box = $("#fd-xrows"), pick = $("#fd-xpick"), block = $(".fd-xfiles"); if (!box) return;
      box.innerHTML = xrowsHtml();
      if (pick) pick.disabled = !!xread.busy || extrasItems().length >= EXTRAS_ITEMS;
      if (block) { if (xread.busy) block.setAttribute("aria-busy", "true"); else block.removeAttribute("aria-busy"); }
      box.querySelectorAll("[data-xremove]").forEach(b => b.onclick = () => {
        const xs = extrasItems(), [gone] = xs.splice(+b.dataset.xremove, 1); keepExtrasItems(xs);
        if (gone && !xread.busy) xstatus(fill(FD.extras.removed, { name: gone.name }));
        drawXrows();
        // the focus to the button, or while a pick is read (the button disabled) to the next row's Remove
        const p = $("#fd-xpick"), r = $("#fd-xrows [data-xremove]");
        if (p && !p.disabled) p.focus(); else if (r) r.focus();
      });
    }
    // Add files: each file read in this browser (fileText, as the resume's), one at a time; only the four document
    // kinds are read (isExtrasDoc). An image (PNG, JPEG, WebP): with the image flag on, read to text by /api/shot
    // (readShot); off, it is never read or sent. Any other file gets the cannot-read line. A file that cannot be read
    // or holds no text gets one line and the rest go on; files past the cap are left out (a screenshot is never posted
    // when the list is full) and the status says the cap. While a pick is read the button is disabled, so there is one
    // read at a time. A read that returns after the items were cleared (xread.gen: Forget, Start over, sign-out) is
    // dropped: nothing kept, counted or drawn.
    // Counts only: a file added, a screenshot read, a read that failed; never a name, a size or a word.
    function wireXfiles() {
      const pick = $("#fd-xpick"), input = $("#fd-xfile"); if (!pick || !input) return;
      const X = FD.extras;
      pick.onclick = () => { if (!xread.busy && extrasItems().length < EXTRAS_ITEMS) input.click(); };
      input.onchange = async () => {
        const files = [...input.files]; input.value = "";
        if (xread.busy || !files.length) return;
        const gen = xread.gen, me = { line: "" }, live = () => xread.gen === gen;
        const focused = document.activeElement === pick || document.activeElement === input;
        xread.busy = me; drawXrows();
        let line = "", capped = false; const added = [];
        const fail = (f, tpl) => { line = fill(tpl, { name: f.name }); if (window.Capture) Capture.cta("extras_fail", "shown"); };
        for (const f of files) {
          if (extrasItems().length >= EXTRAS_ITEMS) { capped = true; break; }
          me.line = fill(X.reading, { name: f.name }); xstatus(me.line);
          const shot = !!(window.Shot && Shot.isImage(f));
          if (shot ? !extrasImageOn() : !isExtrasDoc(f)) { fail(f, X.cantRead); continue; }
          let text = "";
          if (shot) {
            const r = await readShot(f);
            if (!live()) return;
            if (r.line) { fail(f, r.line); continue; }
            text = r.text;
          } else {
            try { text = String(await fileText(f) || "").replace(/\u0000/g, "").trim(); }
            catch (e) { if (!live()) return; console.error(e); fail(f, X.cantRead); continue; }
            if (!live()) return;
            if (!text) { fail(f, X.empty); continue; }
          }
          if (extrasItems().length >= EXTRAS_ITEMS) { capped = true; break; }
          keepExtrasItems([...extrasItems(), { name: f.name, text }]); added.push(f.name);
          if (window.Capture) Capture.cta(shot ? "extras_shot" : "extras_file", "done");
        }
        xread.busy = null;
        // what happened last: what was added, the last read that failed, and the cap when the pick reached it
        const full = extrasItems().length >= EXTRAS_ITEMS && (capped || added.length);
        xstatus([added.length === 1 ? fill(X.addedOne, { name: added[0] }) : added.length ? fill(X.addedMany, { n: fmt(added.length) }) : "", line, full ? fill(X.full, { max: fmt(EXTRAS_ITEMS) }) : ""].filter(Boolean).join(" "));
        drawXrows();
        // the focus was on the button when the pick began: back to it, or at the cap to the last row's Remove
        const p = $("#fd-xpick"), at = document.activeElement;
        if (focused && (!at || at === document.body || at === p)) {
          const rs = document.querySelectorAll("#fd-xrows [data-xremove]");
          if (p && !p.disabled) p.focus(); else if (rs.length) rs[rs.length - 1].focus();
        }
      };
      drawXrows();
    }
    // one screenshot: scaled and read by /api/shot (web/shot.js). { text } or { line } (the status line's template):
    // none is "no text", the daily limits their own line, anything else "could not read". Nothing of the image is kept.
    async function readShot(f) {
      const X = FD.extras, r = await Shot.read(f);
      if (r.ok && r.none) return { line: X.empty };
      if (r.ok) { const text = String(r.text).replace(/\u0000/g, "").trim(); return text ? { text } : { line: X.empty }; }
      return { line: r.status === 429 ? X.shotLimit : X.cantRead };
    }
    function wireExtras() {
      const t = $("#fd-extras"), n = $("#fd-extras-n"), b = $("#fd-extras-copy"); if (!t) return;
      wireXfiles();
      t.oninput = () => {
        store.set(OPEN_EXTRAS_KEY, t.value ? t.value.slice(0, EXTRAS_MAX) : null); if (n) n.textContent = extrasCount(t.value.length);
        // the cut line follows the typed text too
        const box = $("#fd-xrows"), cut = extrasJoin().cut; if (box && cut !== !!$("#fd-xcut")) drawXrows();
      };
      // the prompt for the person's own AI assistant; a copy the browser refuses keeps copyText's line and shows the
      // prompt to select by hand. One count of the press, never more.
      if (b) b.onclick = async () => {
        if (window.Capture) Capture.cta("extras_prompt", "click");
        const ok = await copyText(FD.extras.prompt, $("#fd-extras-out"), { copied: extrasImageOn() ? FD.extras.copiedShots : FD.extras.copied, stay: true });
        const box = $("#fd-extras-prompt"); if (box && !ok) { box.hidden = false; box.focus(); box.select(); }
      };
    }
    function wireFdResume() {
      if (openExtrasOn()) wireExtras();
      wireResume();   // the drop zone and "Use another", as on the old step
      // the line that asks for a resume or two lines goes as soon as either is under way: a file starts to read, or
      // the box holds enough
      const clear = () => { if (s.err && s.errStep === "resume") { s.err = ""; s.errStep = null; const e = $("#sp-err"); if (e) e.remove(); } };
      const t = $("#fd-typed"); if (t) t.oninput = () => { fdTyped = t.value; const n = $("#fd-typed-n"); if (n) n.textContent = typedLine(); if (!OF.typedShort(fdTyped)) clear(); };
      const pick = $("#file-pick"); if (pick) pick.addEventListener("change", clear);
      const drop = $("#drop"); if (drop) drop.addEventListener("drop", clear);
    }
    // Next on the resume step with no file kept: the typed lines, or what is missing
    async function typedNext() {
      if (s.typing) return;
      const R = FD.resume, n = OF.typedShort(fdTyped);
      if (!fdTyped.trim() && state.resume) { s.change = false; passed("resume"); go("tech"); return; }
      if (!fdTyped.trim() || n) { s.err = !fdTyped.trim() ? R.none : n === 1 ? R.shortOne : fill(R.short, { n }); s.errStep = "resume"; draw(); const b = $("#fd-typed"); if (b) b.focus(); return; }
      s.typing = true;
      const ok = await takeTyped(fdTyped).catch(e => { console.error(e); return false; });
      s.typing = false;
      if (!atFind() || stepNow() !== "resume") return;
      if (!ok) { s.err = R.none; s.errStep = "resume"; draw(); return; }
      fdTyped = ""; s.change = false; passed("resume"); go("tech");
    }
    // 3. How technical: the four answers of the tech step as they are, the line about what comes later under them
    // (owner, 2026-12-05: never under the email field), then the email (filled from the door's), and the button that
    // writes the projects
    function fdEmailHtml() {
      const T = FD.tech, bad = s.errStep === "tech" && !!flow.tech && !OF.emailOk(flow.email);
      return `${signed ? "" : `<label class="tr-lab fd-email">${esc(T.email)}<input type="email" id="sp-email" autocomplete="email" inputmode="email" maxlength="320" placeholder="${esc(O.emailHint)}" value="${esc(flow.email)}"${bad ? ` aria-invalid="true" aria-describedby="sp-err"` : ""}></label>`}`;
    }
    function wireFdEmail() { const em = $("#sp-email"); if (!em) return; em.oninput = () => { flow.email = em.value; save(); }; em.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); find(); } }; }
    // "Tune these projects" (after the first set): the tools and share answers go onto the tree held here and a new set
    // is asked the way "None of these" asks one (writeOpen with the titles shown to avoid); a failed try keeps the cards
    const tuneWrite = () => {
      // tune is the front door's only: home is its list of projects (Routes.OpenFlow.listHref)
      if (!held || openWriting) { toHash("#/home"); route(); return; }
      held.flow = { ...(held.flow || {}), tools: { ...flow.tools }, own_tools: flow.own_tools, try_new: flow.try_new, places: flow.places, own_places: flow.own_places, portfolio: { ...flow.portfolio } };
      held.answers = OF.answers(flow, kit, field0());
      save(); openKeep(held);
      writeOpen(held, { feedback: "", avoid: [...(held.seen || []), ...(held.cards || []).map(c => c.title)] });
      toHash("#/home"); if (location.hash === "#/home") route();
    };

    // ---------- f. the email, last, and "Find my projects" ----------
    function emailHtml() {
      return frame({ steps, step: "email", nextLabel: s.busy ? O.finding : O.find, err: errHtml(), live: true, inner: `${head("email")}${ask(O.last.title)}
        <label class="tr-lab">${esc(O.email)}<input type="email" id="sp-email" autocomplete="email" inputmode="email" maxlength="320" placeholder="${esc(O.emailHint)}" value="${esc(flow.email)}"${s.errStep === "email" ? ` aria-invalid="true" aria-describedby="sp-err"` : ""}></label>` });
    }
    function wireEmail() {
      const em = $("#sp-email");
      em.oninput = () => { flow.email = em.value; save(); };
      em.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); find(); } };
      if (s.busy) { const b = $("#sp-go"); b.disabled = true; }
    }
    // the build: every step checked in order, the tree grounded here and kept here; the email goes to the waitlist.
    // With the skill tree off the projects page is next, else the tree (the build quests above it).
    const find = async () => {
      if (s.busy) return;
      // the first step that lacks something, and what it lacks (the front door's tech step can lack the email)
      const at = OF.firstMissing(steps, ctx(), undefined, front), m = at ? OF.missing(at, ctx(), front) : null;
      if (m) { s.err = missLine(m); s.errStep = front ? at : m; draw(); const f = m === "email" ? $("#sp-email") : $("#sp-fix") || (front ? $("#sp-go") : null); if (f) f.focus(); return; }
      const email = flow.email.trim();
      // the front door's question 3 is the door's email (Cowork's review, 2026-12-04): kept in this browser as the old
      // door's Continue keeps it (keepDoor: door.email, the program kept as it was, door.seen), so the campus rule
      // (campusGate) reads it and a campus address opens Classes and Who to meet's alumni and faculty tabs. Nothing
      // more is sent: the waitlist row below is the flow's own.
      if (front && !signed) keepDoor(email, doorKept().where);
      if (window.Capture) Capture.cta("open_tree", "click");
      s.busy = true; s.err = ""; s.errStep = null; draw();
      const st = $("#sp-status"); if (st) st.textContent = O.finding;
      const quests = openQuestsOn();
      try {
        await loadApprentice();
        // the sample jobs, read again against the postings: their text and the pasted posting are the one posting the
        // tree grounds on and the writer reads (Jobs.combinePosting); with none picked, the pasted posting as before
        let picks = [];
        if (flow.jobs.length) {
          try { await settleJobs(); } catch (e) { console.error(e); }
          picks = Jobs.resolvePicks(flow.jobs, id => openJobRows.get(id) || null, flow.roles, jobKey).kept;
        }
        // the jobs the person carried in or picked, apart from the company's postings added below (2026-12-05): only
        // these are named on home and the wait (`picked` on each job of the tree; never sent: writeOpen sends title,
        // company and role). With the front door off no mark is written: the tree is as it was.
        const own = new Set(picks.map(p => p.id));
        // the target (CONFIG.OPEN_TARGET_ENABLED, 2026-12-05): `looked` says the company's postings were read, `inPool`
        // how many of them were in reach (so n is never 0 when some were left out only for want of room)
        const aim = front && openTargetOn();
        let looked = false, inPool = 0, more = false;   // `more`: the company has postings past the page read, so "none in reach" is not known
        // the front door's company (2026-12-04): its newest postings in the picked role join the picks, as "Any job
        // at <Company>" adds them (Jobs.companyPick, three in all at most); the jobs file failing leaves them out.
        // With the target on (2026-12-05) only the ones in reach join: a director's posting is not evidence for a student.
        if (front && flow.company) {
          try {
            await loadJobs();
            const rows = [];
            for (const role of flow.roles.slice()) { const a = await askJobs(Jobs.sampleQuery("", role, { company: flow.company })); if (a) { if (a.pages > 1) more = true; rows.push(...a.rows.filter(r => r.company === flow.company)); } }
            for (const r of rows) if (!openJobRows.has(r.id)) openJobRows.set(r.id, r);
            const pool = aim ? rows.filter(r => Jobs.inReach(r)) : rows;
            const ids = [...picks.map(p => p.id), ...Jobs.companyPick(pool, picks.map(p => p.id), Jobs.SAMPLE.cap)];
            picks = Jobs.resolvePicks(ids, id => openJobRows.get(id) || null, flow.roles, jobKey).kept;
            looked = true; inPool = pool.length;
          } catch (e) { console.error(e); }
        }
        // a job the person picked or carried in above Senior (the target on): kept and named, read bare (Jobs.jobText o.bare)
        const above = aim ? picks.filter(p => own.has(p.id) && !Jobs.inReach(p.row, { picked: true })) : [];
        const bare = new Set(above.map(p => p.id));
        const pasted = (flow.posting || "").slice(0, 20000);
        const posting = picks.length ? Jobs.combinePosting([...picks.map((p, i) => `Job ${i + 1}: ${Jobs.jobText(p.row, openJobsData && openJobsData.ctx, bare.has(p.id) ? { bare: true } : undefined)}`), pasted.trim() ? `A posting the person pasted:\n${pasted}` : ""], 20000) : pasted;
        const g = await Apprentice.ground({ A: Atlas, Matcher, EvidenceText }, { profile: state.resume.text, roles: [...flow.roles], posting, today: todayIso() });
        const { map } = Apprentice.selfServeMap(g, { campus: (campusGate().campus || {}).label || null, date: todayIso() });
        const keep = quests ? { tech: flow.tech, tools: { ...flow.tools }, own_tools: flow.own_tools, try_new: flow.try_new, places: flow.places, own_places: flow.own_places, portfolio: { ...flow.portfolio } } : {};
        const jobs = picks.map(p => ({ id: p.id, title: p.row.title || "", company: p.row.company || "", role: p.role, ...(front ? { picked: own.has(p.id) } : {}) }));
        openHeld = { email, map, roles: [...flow.roles], posting, pasted, jobs, flow: keep, answers: quests ? OF.answers(flow, kit, field0()) : null, cards: null, mine: {}, asked: null, why: null, pick: null, seen: [] };
        if (front && flow.company) openHeld.company = flow.company;
        // the target the writer reads and home's line (2026-12-05): with a company, n = its postings in reach attached
        // (left out when the jobs file failed, or when some were in reach but the picks left no room: never a false
        // "none"); a picked job above Senior adds above: true, and with no company names that job's employer, with no n
        if (aim) {
          const co = flow.company || (above.find(p => p.row.company) || { row: {} }).row.company || "";
          const n = picks.filter(p => p.row.company === flow.company && Jobs.inReach(p.row, { picked: own.has(p.id) }) && !bare.has(p.id)).length;
          if (co && (flow.company || above.length)) openHeld.target = { company: co, ...(flow.company && looked && (n > 0 || (!inPool && !more)) ? { n: Math.min(3, n) } : {}), ...(above.length ? { above: true } : {}) };
        }
        store.set(OPEN_KEY, openHeld);   // a browser that refuses storage keeps it for this page
      } catch (e) { console.error(e); s.busy = false; if (atFind()) { if (front) s.fail = true; else { s.err = O.failed; s.errStep = lastStep; } draw(); } return; }
      if (window.Capture) { Capture.waitlist(email, "build", { role_id: flow.roles[0] }); Capture.cta("open_tree", "done"); }
      s.busy = false;
      if (!atFind()) return;
      // the front door: home, its wait, then the cards; a gated address kept before the intake gets a line there
      // (frontBack), never the landing
      const next = skillTreeOn() ? "#/map/tree" : front ? "#/home" : "#/map/projects";
      toHash(next); if (location.hash === next) route();
    };

    draw();
    if (prevStep && prevStep !== stepNow()) focusAsk();   // Back or Forward between steps: the question takes focus
    if (!openShown && window.Capture) { openShown = true; Capture.cta("open_tree", "shown"); }
  }

  // ---------- the projects (#/map/projects and #/map/projects/<id>, SKILL_TREE_ENABLED off, 2026-11-27) ----------
  // The three cards the function wrote (a waiting state while it writes; it can take most of a minute), each with its
  // level, what you ship, the skills it builds, what to build with and where it shows, and "Pick this one". On a phone
  // the cards are one row that snaps, one card per screen width, with dots and Previous and Next; on a wide screen,
  // three columns. "None of these" asks what should be different and writes three new ones (writeOpen with feedback
  // and the titles shown). The function off or failing: the two projects of web/preview.js in the same frame, without
  // Pick. The picked project's page has the steps (ticks kept here), the starter prompt, the share suggestion and the
  // project guide to download (web/project_guide.js). Everything stays in open.tree.
  const atProjects = () => { const R = Routes.parseRoute(location.hash); return R.name === "map" && R.parts[1] === "projects"; };
  // the front door: the card's words on the project's page too (one word per level, owner 2026-12-04)
  const levelWord = c => { const P = Copy.map.open.projects; return (frontDoorOn() && uatLevels()[c.project_level]) || P.levels[c.project_level] || ""; };
  // a skill's name: the tree's, the atlas's, the product graph's; an id none of them knows is read as words, never shown raw
  const idWords = id => { const w = String(id || "").replace(/^[a-z]+\./, "").replace(/_/g, " ").trim(); return w ? w[0].toUpperCase() + w.slice(1) : ""; };
  const skillNames = (held, c, ix) => { const t = held.map.tree || {}, names = Object.fromEntries([...(t.nodes || []), ...(t.behaviours || []), ...(t.more || [])].map(n => [n.id, n.name])); return (c.atlas_skills || []).map(id => names[id] || ((ix && ix.skillById[id]) || {}).name || (productNames || {})[id] || idWords(id)); };
  const toolTag = t => t.own ? ` <span class="pj-tag">(${esc(Copy.map.open.projects.yours)})</span>` : t.free ? ` <span class="pj-tag">(${esc(t.free)})</span>` : "";
  const toolWords = t => `${esc(t.name)}${toolTag(t)}`;
  // copy a text to the clipboard; the line beside the button says it went, then clears; a copy the browser refused
  // says to copy by hand and stays. `say` (2026-12-05, more about you): { copied } in place of the plain "Copied.", and
  // `stay` keeps it on; the answer is whether the copy went, so a caller can offer the text to copy by hand
  const COPIED_MS = 4000;
  async function copyText(text, out, say = {}) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      try { const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove(); } catch { ok = false; }
    }
    if (!out) return ok;
    out.textContent = ok ? say.copied || Copy.map.open.picked.copied : Copy.map.open.picked.copyFailed;
    clearTimeout(out._t);
    if (ok && !say.stay) out._t = setTimeout(() => { out.textContent = ""; }, COPIED_MS);
    return ok;
  }
  // ---------- the wait (the front door, 2026-12-04; spec 3.3) ----------
  // One screen from the third question's button until the cards draw: what is happening, three lines that turn Done on
  // real events, never on a timer (`grounded`: the resume read against the postings returned, in openForm; `sent` and
  // `arrived`: openStage, which writeOpen sets), and facts for the picked role from its own file while it waits
  // (fillFacts; nothing when the file fails). A failure is one sentence and one button, Try again (#fd-retry, wired by
  // the caller), with a way back to the answers.
  function waitPage(o) {
    const W = Copy.map.front.wait;
    // `refused` (RESUME_CUT_ENABLED): the line says what to change, and no Try again (the same request is refused again)
    if (o.fail) return `<div class="fd-wait" id="fd-wait"><h1>${esc(Copy.map.open.projects.heading)}</h1><p class="fd-fail" id="fd-fail" role="alert">${esc(o.fail)}</p>${o.refused ? "" : `<p class="fd-go"><button type="button" class="btn primary lg" id="fd-retry">${esc(W.retry)}</button></p>`}<p class="small muted"><a href="#/map/find/roles">${esc(Copy.map.open.projects.change)}</a></p></div>`;
    const line = (text, st) => `<li class="fd-line ${st}"><span class="pm" aria-hidden="true">${st === "done" ? "✓" : st === "next" ? "·" : ""}</span><span class="fd-what">${esc(text)}</span><b class="fd-st">${esc(W[st])}</b></li>`;
    const g = o.grounded ? "done" : "now", sn = o.sent ? "done" : o.grounded ? "now" : "next", a = o.arrived ? "done" : o.sent ? "now" : "next";
    // `job` (2026-12-05): the words home's chip says for the jobs the person carried in or picked, on a line of its own
    return `<div class="fd-wait" id="fd-wait"><h1>${esc(W.title)}</h1><p class="lead">${esc(uatCopyOn() ? W.leadUat : W.lead)}</p>${o.job ? `<p class="fd-wait-job" id="fd-wait-job">${esc(o.job)}</p>` : ""}
      <div role="status" aria-live="polite"><ul class="fd-lines" id="fd-lines">${line(fill(Routes.OpenFlow.typedResume(state.resume) ? W.readTyped : W.read, { role: o.role }), g)}${line(W.send, sn)}${line(W.write, a)}</ul></div>
      <section class="fd-facts" id="fd-facts"></section></div>`;
  }
  // the one sentence a failed write gets: which limit ran out (the function's 429 names it), a timeout, or a failure
  const frontWhy = held => { const W = Copy.map.front.wait; return held.why === "refused" ? refusedLine(held.whyCode) : held.why === "limited" ? (held.whyScope === "ip" ? W.limitedIp : held.whyScope === "day" ? W.limitedDay : W.limited) : held.whyScope === "timeout" ? W.timeout : W.failed; };
  const factsByRole = new Map();   // role id -> its facts (Routes.OpenFlow.roleFacts), a promise while read, null when none
  function fillFacts(roleId, role) {
    if (!roleId) return;
    const put = f => {
      const el = $("#fd-facts"), W = Copy.map.front.wait; if (!el || !f) return;
      const num = (n, text) => n ? `<p class="fd-num"><b>${esc(fmt(n))}</b> <span>${esc(text)}</span></p>` : "";
      el.innerHTML = `<h2 class="fd-facts-h">${esc(fill(W.factsTitle, { role }))}</h2><div class="fd-nums">${num(f.open, fill(W.open, { role }))}${num(f.employers, W.employers)}</div>${f.top.length ? `<p class="small fd-most"><b>${esc(W.most)}</b> ${esc(f.top.join(". "))}.</p>` : ""}`;
    };
    const v = factsByRole.get(roleId);
    if (v && typeof v.then === "function") { v.then(put); return; }
    if (factsByRole.has(roleId)) { put(v); return; }
    const p = Atlas.role(roleId).then(R => Routes.OpenFlow.roleFacts(R)).catch(e => { console.error(e); return null; });
    factsByRole.set(roleId, p);
    p.then(f => { factsByRole.set(roleId, f); put(f); });
  }
  // `home` (the front door, 2026-12-04): the same body at #/home, framed as home ({ notice }: a line over it), with the
  // goal as chips over the cards and the two ways onward under them; else null, the projects page
  async function projectsScreen(held, id, part, home) {
    const O = Copy.map.open, P = O.projects;
    const here = home ? () => Routes.parseRoute(location.hash).name === "home" : atProjects;
    const [ix, kit] = await Promise.all([Atlas.index().catch(e => { console.error(e); return null; }), buildKit().catch(e => { console.error(e); return null; }), rewriteWaitOn() ? chatRolesLoad().catch(e => console.error(e)) : null]);
    if (!here()) return;
    if (id) { pickedScreen(held, id, ix, kit, part); return; }
    const role = held.map.role.label || "";
    const ui = { none: false, feedback: (held.ask && held.ask.feedback) || "", at: 0, short: false, forget: false, open: null, rwFail: null };
    // the Explore panel (RIGHT_SIDEBAR_ENABLED) needs the light card and the Start part it shows
    const side = sidebarOn() && cardLightOn();
    // the sets (PROJECT_SETS_ENABLED): the one on screen when it is not the latest (setShown, kept across draws of
    // this page), and the line over the cards; each set's time is read in this browser's own clock
    const sets = () => setsOn() ? setsHeld() : [];
    const shownSet = () => { const all = sets(); return setShown && all.length > 1 ? all.slice(1).find(x => x.id === setShown) || null : null; };
    const whenWords = at => { const w = Quests.setWhen(at), T = P.when; if (!w) return ""; return w.time ? fill(w.day ? T[w.day] : T.day, { time: w.time, date: w.date }) : fill(T.dateOnly, { date: w.day === "today" ? "today" : w.date }); };
    // the one line under "What should be different?" with the front door (Copy.map.front.home.reason, #pj-fb-lead):
    // no count of what is missing. `short` after a press that sent nothing: the line turns amber (.fd-need-err) and the
    // box is invalid until the reason is long enough. The line is a status (role="status"); `say` writes its words
    // again so a screen reader hears it on each press that sent nothing.
    const reasonShow = say => {
      if (!Routes.OpenFlow.reasonShort(ui.feedback)) ui.short = false;
      const el = $("#pj-fb-lead"), t = $("#pj-fb"); if (!el) return;
      el.classList.toggle("fd-need-err", ui.short); el.classList.toggle("muted", !ui.short);
      if (say) { const words = Copy.map.front.home.reason; el.textContent = ""; requestAnimationFrame(() => { el.textContent = words; }); }
      if (t) { if (ui.short) t.setAttribute("aria-invalid", "true"); else t.removeAttribute("aria-invalid"); }
    };
    const front = frontDoorOn();
    const writing = () => !!openWriting;
    const cardsNow = () => !openQuestsOn() ? [] : shownSet() ? shownSet().cards : held.cards || [];
    // a failed or refused "Update my projects" (answersFail): one line over the set held, with the way back to the
    // sidebar; no Try again here (a write only from the sidebar's press)
    const ansFailHtml = () => { const f = answersFail; if (!f || !answersOn()) return ""; const t = f.why === "refused" ? refusedLine(f.code) : f.why === "limited" ? (f.scope === "ip" ? P.limitedIp : f.scope === "day" ? P.limitedDay : P.limited) : P.failed;
      return `<p class="pj-why" id="ans-fail" role="status">${esc(t)} <a href="#/map/find/roles" data-answers="">${esc(P.change)}</a></p>`; };
    const whyHtml = () => !held.why ? "" :`<p class="pj-why" id="open-why" role="status">${esc(held.why === "refused" ? refusedLine(held.whyCode) : held.why === "limited" ? (held.whyScope === "ip" ? P.limitedIp : held.whyScope === "day" ? P.limitedDay : P.limited) : P.failed)}${held.why === "failed" && state.resume ? ` <button type="button" class="linkish link" id="open-retry">${esc(P.retry)}</button>` : ""}</p>`;
    // Forget them with the front door asks once (2026-12-05), as Forget on About you does (fdForgetAsk): the first
    // press opens the row, its yes forgets, Keep closes it and gives the focus back. Without it, one press forgets.
    // With the front door the foot says nothing of where the projects are kept: About alone says it (owner, 2026-12-05).
    const foot = () => {
      return `${helpLine(held)}
        <p class="small muted pj-kept">${front ? "" : `${esc(P.kept)} `}<a href="#/map/find/roles"${answersOn() ? ` data-answers=""` : ""}>${esc(P.change)}</a> · <button type="button" class="linkish link" id="open-forget"${front ? ` aria-expanded="${ui.forget}" aria-controls="fd-forget-ask"` : ""}>${esc(P.forget)}</button></p>${front ? fdForgetAsk(Copy.map.front.home.forgetAsk, "open-forget-yes", ui.forget) : ""}`;
    };
    const lightTools = c => ProjectGuide.showTools((c.build_with || []).flatMap(b => (b.tools || []).map(t => t.name)), P.toolPair);
    // PROJECT_SKETCH_ENABLED: the kind's small drawing over the card (decoration) and its words beside the level;
    // CARD_ADJUST_ENABLED: "Make adjustments" beside Explore (the latest set only, as the panel's box)
    const kindWords = c => sketchOn() && c.artifact ? (O.examples.artifacts || {})[c.artifact] || "" : "";
    const adjBtn = c => cardAdjustOn() && side && adjustOn() && !shownSet() ? `<button type="button" class="btn" data-adjust="${esc(c.id)}" aria-controls="pj-side" aria-expanded="false"${ui.open === c.id ? " hidden" : ""}>${esc(P.makeAdjust)}</button>` : "";
    const lightCard = (c, i, n) => `<article class="pj-card pj-light" role="group" aria-roledescription="slide" aria-label="${esc(fill(P.slideAria, { n: i + 1, m: n }))}" data-card="${esc(c.id)}">
        ${sketchOn() ? Sketch.card(c.artifact) : ""}${kindWords(c) ? `<p class="pj-levelrow">${uatLevels()[c.project_level] ? `<span class="pj-level lv-${esc(c.project_level)}">${esc(uatLevels()[c.project_level])}</span>` : ""}<span class="pj-kind small muted">${esc(kindWords(c))}</span></p>` : uatLevels()[c.project_level] ? `<p class="pj-level lv-${esc(c.project_level)}">${esc(uatLevels()[c.project_level])}</p>` : ""}<h2>${esc(c.title)}</h2>
        <p class="pj-ship">${esc(c.ship)}</p>
        ${lightTools(c).length ? `<p class="pj-with small muted">${esc(fill(P.withTools, { tools: lightTools(c).join(", ") }))}</p>` : ""}
        <p class="pj-go${adjBtn(c) ? " pj-go-two" : ""}">${side ? `<button type="button" class="btn primary" data-explore="${esc(c.id)}" aria-controls="pj-side" aria-expanded="false"${ui.open === c.id ? " hidden" : ""}>${esc(P.explore)}</button>${adjBtn(c)}<span class="pj-open-note small"${ui.open === c.id ? "" : " hidden"}>${esc(P.exploreOpen)}</span>` : `<button type="button" class="btn primary" data-pick="${esc(c.id)}">${esc(P.pick)}</button>`}</p></article>`;
    const card = (c, i, n) => cardLightOn() ? lightCard(c, i, n) : `<article class="pj-card" role="group" aria-roledescription="slide" aria-label="${esc(fill(P.slideAria, { n: i + 1, m: n }))}" data-card="${esc(c.id)}">
        ${levelWord(c) ? `<p class="pj-level lv-${esc(c.project_level)}">${esc(levelWord(c))}</p>` : ""}<h2>${esc(c.title)}</h2>
        <p class="pj-ship"><b>${esc(P.youShip)}</b> ${esc(c.ship)}</p>
        <p class="pj-skills"><b>${esc(P.builds)}</b> ${skillNames(held, c, ix).map(n => `<span class="chip">${esc(n)}</span>`).join(" ")}</p>
        <dl class="pj-recipe"><div><dt>${esc(P.buildWith)}</dt><dd>${(c.build_with || []).map(b => `${esc(b.name)}<small>${(b.tools || []).map(toolWords).join(", ")}</small>`).join("")}</dd></div>
          <div><dt>${esc(P.showOn)}</dt><dd>${(c.live_on || []).map(l => esc(l.name)).join(", ")}</dd></div></dl>
        <p class="pj-go"><button type="button" class="btn primary" data-pick="${esc(c.id)}">${esc(P.pick)}</button></p></article>`;
    const carousel = (inner, n) => `<div class="pj-car" role="region" aria-roledescription="carousel" aria-label="${esc(P.carouselAria)}">
        <div class="pj-row" id="pj-row">${inner}</div>
        ${n > 1 ? `<div class="pj-ctl"><button type="button" class="btn pj-arrow" id="pj-prev" aria-label="${esc(P.prev)}">←</button><span class="pj-dots">${Array.from({ length: n }, (_, i) => `<button type="button" class="pj-dot" data-dot="${i}" aria-label="${esc(fill(P.dotAria, { n: i + 1 }))}"${i === ui.at ? ` aria-current="true"` : ""}></button>`).join("")}</span><button type="button" class="btn pj-arrow" id="pj-next" aria-label="${esc(P.next)}">→</button></div>` : ""}</div>`;
    const draw = async () => {
      if (!here()) return;
      if (answersPending && (writing() || openAdjusting)) answersPending = null;   // a write under way: nothing opens later unasked
      // a redraw while the Explore panel is open: the panel stays and its card says so again (ui.open, drawn in
      // lightCard); a panel closed meanwhile leaves no card marked
      if (ui.open && !(window.Sidebar && Sidebar.current() && Sidebar.current().id === "pj-side")) { ui.open = null; sideShift(false); }
      crumbs(home ? [] : [[P.heading, null]]); showAside(null);
      const cards = cardsNow();
      // the rewrite's wait as the thread's writing message (REWRITE_THREAD_WAIT_ENABLED): a rewrite under way, or the
      // one that just failed (ui.rwFail: its key, until Try again or See my projects)
      const rt = front && held.ask && (writing() || ui.rwFail) ? rewriteThread() : null;
      if (rt) { rewriteWaitDraw(rt); return; }
      // the front door: the wait while writing, and a failed first write as one sentence and Try again
      if (front && (writing() || (!cards.length && held.why))) {
        const roleId = (held.roles || [])[0] || held.map.role.id;
        page(writing() ? waitPage({ roleId, role, grounded: true, sent: openStage.sent, arrived: openStage.arrived, job: Routes.OpenFlow.jobsLine(Routes.OpenFlow.pickedJobs(held.jobs)) }) : waitPage({ fail: frontWhy(held), refused: held.why === "refused" }));
        main.firstElementChild.classList.add("pj-page");
        if (writing()) fillFacts(roleId, role);
        const rt = $("#fd-retry"); if (rt) rt.onclick = () => held.ask ? rewrite({ feedback: held.ask.feedback || "" }) : first();
        return;
      }
      let body;
      if (setsOn() && (held.cards || []).length && !writing()) keepSet(held);   // cards held before the sets, or from another tab, become a set
      const earlier = shownSet();
      if (writing()) body = `<div class="wait pj-wait" id="open-writing" role="status">${UI.spinner()}<div><b>${esc(held.ask ? P.rewriting : P.writing)}</b><p class="small muted">${esc(P.keepOpen)}</p></div></div>`;
      else if (cards.length) {
        // the front door: two cards from a write whose checks dropped one say so, over the cards (owner, 2026-12-04)
        const two = front && cards.length === 2 && held.dropped > 0 ? `<p class="fd-two" id="fd-two">${esc(Copy.map.front.home.two)}</p>` : "";
        body = `<p class="lead">${esc(side ? P.leadSide : fill(front ? Copy.map.front.home.lead : P.lead, { role }))}</p>${setsOn() ? setLine(earlier) : ""}${earlier ? "" : two}${carousel(cards.map((c, i) => card(c, i, cards.length)).join(""), cards.length)}${earlier ? "" : whyHtml() + ansFailHtml()}
          ${front && !earlier && !chatIntakeOn() ? `<p class="fd-tune"><a href="#/map/find/tools" id="fd-tune">${esc(Copy.map.front.tune.link)}</a> <span class="small muted">${esc(Copy.map.front.tune.lead)}</span></p>` : ""}
          ${earlier ? "" : `<section class="pj-none" id="pj-none">${ui.none ? `<label class="tr-lab" for="pj-fb">${esc(P.noneTitle)}</label><textarea id="pj-fb" maxlength="${Quests.LIMITS.feedback}" placeholder="${esc(P.noneHint)}"${front ? ` aria-describedby="pj-fb-lead"${ui.short ? ` aria-invalid="true"` : ""}` : ""}>${esc(ui.feedback)}</textarea>
            ${front ? `<p class="small fd-reason${ui.short ? " fd-need-err" : " muted"}" id="pj-fb-lead" role="status">${esc(Copy.map.front.home.reason)}</p>` : ""}
            <p><button type="button" class="btn primary" id="pj-rewrite">${esc(P.rewrite)}</button></p>` : `<p><button type="button" class="btn" id="pj-none-open" aria-expanded="false">${esc(uatCopyOn() ? P.noneUat : P.none)}</button></p>`}</section>`}${setsOn() ? setsList(earlier) : ""}`;
      } else {
        let standards = null;
        standards = await standardsFile();
        if (!here()) return;
        const opts = Preview.pick(held.map, { standards, skillById: ix ? ix.skillById : null });
        const fb = o => `<article class="pj-card" role="group" aria-roledescription="slide" aria-label="${esc(fill(P.slideAria, { n: opts.indexOf(o) + 1, m: opts.length }))}"><h2>${esc(o.title)}</h2><p class="pj-ship">${esc(o.text)}</p>${o.skills.length ? `<p class="pj-skills"><b>${esc(P.builds)}</b> ${o.skills.map(n => `<span class="chip">${esc(n)}</span>`).join(" ")}</p>` : ""}</article>`;
        body = `<div id="open-preview"><h2 class="pj-sub">${esc(P.fallbackHeading)}</h2><p class="small muted">${esc(fill(P.fallbackLead, { role }))}</p>${opts.length ? carousel(opts.map(fb).join(""), opts.length) : ""}</div>${whyHtml()}`;
        if (window.Capture && opts.length) Capture.cta("open_preview", "shown");
      }
      // the front door (2026-12-05, Harsh's session): the heading counts the cards on screen ("Three projects for you to
      // build"); with none (the no-model projects) it stays P.heading, which the crumb, the menu and the tab title keep
      const h1 = front && cards.length && !writing() ? Copy.map.front.home.cardsHeading[cards.length] || P.heading : P.heading;
      page(`<div class="pj"><h1>${esc(h1)}</h1>${home ? `${home.notice ? `<p class="notice home-bounce" role="status">${esc(home.notice)}</p>` : ""}${frontGoal(held)}${cards.length && !writing() ? frontTarget(held) : ""}${front ? frontBack() : ""}` : ""}${body}${home && !uatCopyOn() ? frontOnward(held) : ""}${foot()}</div>`);
      main.firstElementChild.classList.add("pj-page");
      wire();
      // the answers' sidebar asked for from another screen or address (answersGo): opened over the cards now drawn
      if (answersPending && (writing() || openAdjusting)) answersPending = null;   // never opened later, unasked, over a write
      if (answersPending && home && cards.length && answersReady()) { const p = answersPending; answersPending = null; answersSide($("#fd-goal-change"), p.step, p.role, p.jobs); return; }
      // the focus left on the page's body (See my projects, a redraw): the heading, as the other screens do
      if (!document.activeElement || document.activeElement === document.body) { const h = main.querySelector(".pj h1"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } }
    };
    // the line over the cards (PROJECT_SETS_ENABLED): the latest's time, or that an earlier set is open and the way back
    function setLine(earlier) {
      const all = sets(); if (!all.length) return "";
      if (earlier) return `<p class="pj-when pj-earlier" id="pj-when" role="status"><b>${esc(fill(P.earlier, { when: whenWords(earlier.at) }))}</b> <button type="button" class="linkish link" id="pj-to-latest">${esc(P.toLatest)}</button></p>`;
      return `<p class="pj-when small muted" id="pj-when">${esc(fill(P.latest, { when: whenWords(all[0].at) }))}</p>`;
    }
    // "Previously generated · N sets" under the rewrite: every set but the latest, newest first, each openable
    function setsList(earlier) {
      const prev = sets().slice(1); if (!prev.length) return "";
      const row = x => { const n = (x.cards || []).length, open = earlier && earlier.id === x.id;
        const what = [x.role, x.company, n === 1 ? P.setProjectsOne : fill(P.setProjects, { n })].filter(Boolean).join(" · ");
        return `<li class="pj-set${open ? " open" : ""}" data-set="${esc(x.id)}"><span><b>${esc(whenWords(x.at))}</b> <span class="muted">· ${esc(what)}</span></span>${open ? `<span class="small pj-set-now">${esc(P.setOpen)}</span>` : `<button type="button" class="linkish link" data-open-set="${esc(x.id)}">${esc(P.openSet)}</button>`}</li>`; };
      return `<section class="pj-sets" id="pj-sets"><details${earlier ? " open" : ""}><summary>${esc(prev.length === 1 ? P.previousOne : fill(P.previous, { n: prev.length }))}</summary><ul class="pj-set-list">${prev.map(row).join("")}</ul></details></section>`;
    }
    // The Explore panel (RIGHT_SIDEBAR_ENABLED, the owner's Projects-explore mock): the project's Start part in the right
    // sidebar (the level, the title, what you make and for whom, what you practise, Done when, what you need: the Start
    // part's own fields, no time estimate), then "Start building", which picks it as "Pick this one" did and opens its
    // Build part, and, with OPEN_ADJUST_ENABLED and the latest set on screen, "Adjust this project". The card says in
    // words that it is open; closing gives the focus back to its Explore.
    const closeSide = () => { quiet = true; try { closeNow(); } finally { quiet = false; } };
    const closeNow = () => { const c = window.Sidebar && Sidebar.current(); if (c && c.id === "pj-side") Sidebar.close({ back: false }); };
    const sideCard = id => main.querySelector(`.pj-card[data-card="${CSS.escape(id)}"]`);
    // the card's buttons hide while its panel is open (Explore, and "Make adjustments" with CARD_ADJUST_ENABLED); closed,
    // the focus goes back to the one that opened it
    const markOpen = (id, on, by) => { const a = sideCard(id); if (!a) return null; a.classList.toggle("open", on); const b = a.querySelector("[data-explore]"), m = a.querySelector("[data-adjust]"), t = a.querySelector(".pj-open-note"); if (b) b.hidden = on; if (m) m.hidden = on; if (t) t.hidden = !on; return by === "adjust" && m ? m : b; };
    // `o.adjust` ("Make adjustments", CARD_ADJUST_ENABLED; the owner's Room-explore mock): the box first in the panel, its
    // label the mock's, the cursor in it. PROJECT_SKETCH_ENABLED: "What it could look like" and the kind's drawing first
    function explore(id, opener, said, o = {}) {
      const cards = cardsNow(), i = cards.findIndex(x => x.id === id), c = cards[i]; if (!c) return;
      const K = O.picked, A = P.adjust, files = !!ix && !Routes.OpenFlow.codeField(kit, ((ix.roles || {})[held.map.role.id] || {}).group), W = ProjectGuide.wordsFor(files);
      const link = (name, url) => /^https?:\/\//i.test(String(url || "")) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a>` : esc(name);
      const tools = (c.build_with || []).map(b => `<p><b>${esc(b.name)}</b></p><ul class="pj-tools">${(b.tools || []).map(t => `<li>${link(t.name, t.url)}${toolTag(t)}</li>`).join("")}</ul>`).join("");
      const done = checksOn() && Array.isArray(c.done_when) && c.done_when.length ? `<h3>${esc(K.doneWhen)}</h3><ul class="side-list">${c.done_when.map(d => `<li>${esc(d)}</li>`).join("")}</ul>` : "";
      const adjTop = !!o.adjust && cardAdjustOn();
      const sk = sketchOn() ? Sketch.side(c.artifact) : "";
      let body = `${sk ? `<h3>${esc(P.sketch.heading)}</h3>${sk}` : ""}<h3>${esc(P.make)}</h3><p>${esc(c.ship)}</p>${checksOn() && c.brief && c.brief.reader ? `<p class="small muted">${esc(fill(K.briefFor, { reader: c.brief.reader }))}</p>` : ""}
        <h3>${esc(P.practise)}</h3><p class="pj-pills">${skillNames(held, c, ix).map(x => UI.pill(x, "neutral")).join(" ")}</p>
        ${done}<h3>${esc(K.need)}</h3>${tools || `<p>${esc(W.noTools)}</p>`}`;
      const adj = adjustOn() && !shownSet() && i >= 0 ? `<div class="pj-adjust${adjTop ? " pj-adjust-top" : ""}" id="pj-adjust" role="group" aria-labelledby="pj-adj-l"><label class="tr-lab" id="pj-adj-l" for="pj-adj">${esc(cardAdjustOn() ? P.adjustAsk : A.label)}</label>
          <textarea id="pj-adj" maxlength="${Quests.LIMITS.adjustAsk}" placeholder="${esc(A.hint)}" aria-describedby="pj-adj-lead pj-adj-out"${adjTop ? " data-autofocus" : ""}></textarea>
          <p>${UI.btn(A.button, { id: "pj-adj-go" })}</p><p class="small muted" id="pj-adj-lead">${esc(A.lead)}</p><p class="small" id="pj-adj-out" role="status">${esc(said || "")}</p></div>` : "";
      const foot = UI.btn(K.start, { kind: "primary", id: "pj-side-start" }) + (adjTop ? "" : adj);
      if (adjTop) body = adj + body;
      let leaving = false;
      // another card's panel open: it closes quietly (its card's Explore does not take the focus back)
      if (window.Sidebar && Sidebar.current() && Sidebar.current().id === "pj-side") { quiet = true; Sidebar.close({ back: false }); quiet = false; }
      const lw = uatLevels()[c.project_level] || levelWord(c);
      const el = sideMount("pj-side", UI.sidebar({ id: "pj-side", title: c.title, eyebrow: lw ? UI.pill(lw, "neutral") : "", body, foot, closeLabel: P.sideClose }));
      $("#pj-side-start").onclick = () => {
        leaving = true;
        if (window.Capture) Capture.cta("open_pick", "click");
        held.pick = c.id; openKeep(held);
        Sidebar.close({ back: false });
        { const a = document.activeElement; if (a && a.id === "pj-side-start") a.blur(); }   // Build's heading takes the focus, not the panel that slides away
        location.hash = partHref(c.id, "build");
      };
      const go = $("#pj-adj-go"); if (go) go.onclick = () => adjust(c, i, go, adjTop);
      const by = adjTop ? "adjust" : "explore";
      ui.open = id; markOpen(id, true); sideShift(true);
      if (window.Capture) Capture.cta(adjTop ? "open_make_adjust" : "open_explore", "click");
      Sidebar.open(el, opener, { onClose: () => { if (ui.open === id) { ui.open = null; sideShift(false); } const b = markOpen(id, false, by); if (!leaving && !quiet && b) b.focus(); } });
    }
    let quiet = false;
    // "Adjust this project" (OPEN_ADJUST_ENABLED): the sentence is required; while it runs the button turns and says so;
    // the answer swaps that one card (adjustOpen) and the panel opens on the new one; a failure leaves the old card and says why
    async function adjust(c, i, go, top) {
      const A = P.adjust, t = $("#pj-adj"), out = $("#pj-adj-out"), ask = (t ? t.value : "").trim();
      if (!ask) { if (out) out.textContent = A.need; if (t) { t.setAttribute("aria-invalid", "true"); t.focus(); } return; }
      if (t) t.removeAttribute("aria-invalid");
      if (writing() || openAdjusting) return;
      go.disabled = true; go.innerHTML = `${UI.spinner()} ${esc(A.busy)}`; go.setAttribute("aria-busy", "true"); if (out) out.textContent = A.busy;
      const r = await adjustOpen(held, i, ask);
      if (!here() || openHeld !== held) return;
      if (r.ok) {
        const wasOpen = !!(window.Sidebar && Sidebar.current() && Sidebar.current().id === "pj-side");
        closeSide(); ui.open = null; await draw();
        const b = main.querySelector(top ? `[data-adjust="${CSS.escape(r.card.id)}"]` : `[data-explore="${CSS.escape(r.card.id)}"]`) || main.querySelector(`[data-explore="${CSS.escape(r.card.id)}"]`);
        if (wasOpen && b) explore(r.card.id, b, A.done, top ? { adjust: true } : {});
        return;
      }
      go.disabled = false; go.textContent = A.button; go.removeAttribute("aria-busy");
      if (out) out.textContent = r.why === "refused" ? refusedLine(r.code) : r.why === "limited" ? (r.scope === "ip" ? P.limitedIp : r.scope === "day" ? P.limitedDay : P.limited) : P.failed;
    }
    // the row's place: the card nearest the row's left edge sets the dots; the buttons scroll by one card
    function wireRow() {
      const row = $("#pj-row"); if (!row) return;
      const n = row.children.length;
      const at = () => Math.max(0, Math.min(n - 1, Math.round(row.scrollLeft / Math.max(1, row.clientWidth))));
      const show = i => { const c = row.children[i]; if (c) row.scrollTo({ left: c.offsetLeft - row.offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
      const mark = () => { ui.at = at(); main.querySelectorAll("[data-dot]").forEach(d => { if (+d.dataset.dot === ui.at) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); }); const p = $("#pj-prev"), x = $("#pj-next"); if (p) p.disabled = ui.at === 0; if (x) x.disabled = ui.at === n - 1; };
      row.addEventListener("scroll", () => { clearTimeout(row._t); row._t = setTimeout(mark, 60); }, { passive: true });
      main.querySelectorAll("[data-dot]").forEach(d => d.onclick = () => show(+d.dataset.dot));
      const p = $("#pj-prev"), x = $("#pj-next");
      if (p) p.onclick = () => show(Math.max(0, at() - 1));
      if (x) x.onclick = () => show(Math.min(n - 1, at() + 1));
      if (ui.at) show(ui.at);
      mark();
    }
    function wire() {
      wireRow();
      main.querySelectorAll("[data-explore]").forEach(b => b.onclick = () => explore(b.dataset.explore, b));
      main.querySelectorAll("[data-adjust]").forEach(b => b.onclick = () => explore(b.dataset.adjust, b, "", { adjust: true }));
      main.querySelectorAll("[data-open-set]").forEach(b => b.onclick = () => { setShown = b.dataset.openSet; ui.at = 0; closeSide(); if (window.Capture) Capture.cta("open_set", "click"); draw().then(() => { const w = $("#pj-when"); if (w) { w.setAttribute("tabindex", "-1"); w.focus(); } }); });
      const tl = $("#pj-to-latest"); if (tl) tl.onclick = () => { setShown = null; ui.at = 0; closeSide(); draw().then(() => { const h = main.querySelector(".pj h1"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } }); };
      main.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => {
        if (window.Capture) Capture.cta("open_pick", "click");
        held.pick = b.dataset.pick; openKeep(held);
        location.hash = "#/map/projects/" + encodeURIComponent(b.dataset.pick);
      });
      const no = $("#pj-none-open"); if (no) no.onclick = () => { ui.none = true; if (window.Capture) Capture.cta("open_none", "shown"); draw().then(() => { const t = $("#pj-fb"); if (t) t.focus(); }); };
      const fb = $("#pj-fb"); if (fb) fb.oninput = () => { ui.feedback = fb.value; if (front) reasonShow(); };
      // the front door (2026-12-05): a new set needs a reason (Routes.OpenFlow.MIN_REASON characters); short, nothing is
      // sent, the one line under the box turns amber and is said, and the focus goes back into the box
      const rw = $("#pj-rewrite"); if (rw) rw.onclick = () => {
        if (front && Routes.OpenFlow.reasonShort(ui.feedback)) { ui.short = true; reasonShow(true); const t = $("#pj-fb"); if (t) t.focus(); return; }
        ui.short = false; rewrite({ feedback: ui.feedback, log: true });
      };
      const retry = $("#open-retry"); if (retry) retry.onclick = () => held.ask || (held.cards || []).length ? rewrite({ feedback: (held.ask && held.ask.feedback) || (front && Routes.OpenFlow.reasonShort(ui.feedback) ? "" : ui.feedback) }) : first();   // a reason typed since, too short for a new set, is not sent with the retry
      const forgetNow = () => { forgetOpen(); toHash("#/map/find/roles"); route(); };
      const forget = $("#open-forget"), ask = $("#fd-forget-ask");
      if (forget && front && ask) {
        forget.onclick = () => { ui.forget = true; ask.hidden = false; forget.setAttribute("aria-expanded", "true"); $("#fd-forget-keep").focus(); };
        $("#fd-forget-keep").onclick = () => { ui.forget = false; ask.hidden = true; forget.setAttribute("aria-expanded", "false"); forget.focus(); };
        $("#open-forget-yes").onclick = forgetNow;
      } else if (forget) forget.onclick = forgetNow;
      const bk = $("#fd-back-go"); if (bk) bk.onclick = () => frontBackDrop();
      // the funnel (2026-12-05, the front door's links only): Tune these projects, and home's See jobs and See people
      if (front && window.Capture) for (const [sel, id] of [["#fd-tune", "front_tune"], ["#fd-jobs", "front_see_jobs"], ["#fd-people", "front_see_people"]]) { const a = $(sel); if (a) a.addEventListener("click", () => Capture.cta(id, "click")); }
    }
    // the rewrite's wait in the thread's words: its steps follow the write's own events (openStage) and the role's facts
    // fill its card once read; its failure is the first write's line, with Try again and the way back to the cards held
    const rewriteWaitDraw = t => {
      const roleId = (t.answers.role || {}).id, f = factsByRole.get(roleId);
      if (!factsByRole.has(roleId)) { const p = Atlas.role(roleId).then(R => Routes.OpenFlow.roleFacts(R)).catch(e => { console.error(e); return null; }); factsByRole.set(roleId, p); p.then(v => { factsByRole.set(roleId, v); if (here() && openHeld === held && writing()) draw(); }); }
      const facts = f && typeof f.then !== "function" ? f : null;
      const stage = !writing() ? "write" : openStage.arrived ? "check" : openStage.sent ? "write" : "read";
      const w = IntakeThread.rewriting(t, { stage, fail: writing() ? null : ui.rwFail, ...(facts ? { facts } : {}) });
      const tg = held.target || null, res = tg ? IntakeChat.sentNone(t.answers.companies, tg) : [];
      const id = (t.answers.role || {}).id || "", hrefs = { browseRoles: "#/jobs?" + Jobs.stateQuery({ role: id }, "newest"), whoToMeet: Routes.FrontMenu.people(id, t.answers.companies[0] || "") };
      const out = IntakeChat.writingHtml(w, { flags: chatFlags(), hrefs, res });
      const back = !writing() && (held.cards || []).length ? `<p class="pj-rw-back">${UI.btn(Copy.map.front.intake.ready.see, { attrs: { id: "pj-rw-back" } })}</p>` : "";
      const log = $("#pj-rw-log");
      if (log) { if (log.dataset.html !== out.html + back) { log.innerHTML = out.html + back; log.dataset.html = out.html + back; } }
      else {
        page(`<div class="ic pj-rw" id="pj-rw"><h1 class="sr-only">${esc(P.heading)}</h1><div class="thread ic-thread"><div class="thread-log" id="pj-rw-log" role="log" aria-live="polite">${out.html}${back}</div></div></div>`);
        main.firstElementChild.classList.add("pj-page", "ic-shell");
      }
      $("#pj-rw-log").onclick = e => {
        const b = e.target.closest("[data-a]"); if (b && !b.disabled && (out.acts[+b.dataset.a] || {}).ext === "retry") { e.preventDefault(); ui.rwFail = null; rewrite({ feedback: (held.ask && held.ask.feedback) || "" }); return; }
        if (e.target.closest("#pj-rw-back")) { ui.rwFail = null; draw().then(() => { const h = main.querySelector(".pj h1"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } }); }
      };
    };
    // with OPEN_FOCUS_ENABLED a written set empties the reason box (its words are the focus tag now): no old reason is
    // left in it for the next one to be typed onto
    const after = async p => { if (side) closeSide(); await draw(); const r = await p; if (!here() || openHeld !== held) return; ui.none = r !== "ok" && ui.none; if (r === "ok" && focusOn()) ui.feedback = ""; ui.rwFail = r !== "ok" && held.ask && rewriteThread() ? chatWhy(held) : null; await draw(); const h = main.querySelector(".pj h1"); if (r === "ok" && h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } };
    // `log` (the "Write three new ones" press alone): the rewrite log's row, with the cards on screen at the press.
    // OPEN_FOCUS_ENABLED: the press's reason becomes the person's focus (held.focus, kept and sent with every write until
    // changed) and rides in `focus`, the writer's first block, not in <feedback>; a retry sends the focus again
    const rewrite = ask => {
      const press = focusOn() && ask.log && String(ask.feedback || "").trim();
      if (press) { held.focus = String(ask.feedback).replace(/\s+/g, " ").trim().slice(0, Quests.LIMITS.feedback); openKeep(held); }
      return after(writeOpen(held, { feedback: focusOn() && (press || held.focus) ? "" : ask.feedback, avoid: [...(held.seen || []), ...(held.cards || []).map(c => c.title)], log: ask.log ? { cards: cardsNow().length, ...(press ? { focus: true } : {}) } : null }));
    };
    const first = () => after(writeOpen(held));
    // the first write: nothing written yet and no failure kept (a reload during a write asks again); a write already
    // under way is waited for
    // the front door's wait draws again on each of the write's events
    if (front) openStageHook = () => { if (here() && openHeld === held && writing()) draw(); };
    if (openWriting) after(openWriting);
    // the front door with no resume and nothing written: back to the question it lacks
    else if (front && !state.resume && !(held.cards || []).length) { toHash("#/map/find/resume"); if (location.hash === "#/map/find/resume") route(); }
    else if (openQuestsOn() && state.resume && !(held.cards || []).length && !held.why) first();
    else await draw();
  }
  // the Share part's place (SHARE_PROMPTS_ENABLED): the one picked on this page for the card, else the person's own
  // first place (the open flow's share answer) that is one of the five, else LinkedIn (ProjectGuide.placeFor)
  const sharePicked = new Map();
  const sharePlace = c => sharePicked.get(c.id) || ProjectGuide.placeFor(heldAnswers(openTree() || {}), chatIntakeOn() ? ((chatKept() || {}).answers || {}).share : null);
  // what the guide's part for an AI assistant says of the person (BUILD_GUIDE_ENABLED): the target, the tools to ask
  // about, and a background from what this browser already holds: the code answer in question 3's words, the tools they
  // use (the kinds tapped and the ones typed), and the skills the resume read showed (the tree's names, never its lines,
  // the resume's text or the email)
  function guideAssistant(held, c, kit) {
    const a = heldAnswers(held) || {}, techId = a.tech || (held.flow && held.flow.tech) || null;
    const kinds = ((kit || {}).kinds || []), used = [...Object.keys(a.tools || {}).filter(k => (a.tools || {})[k] === "use").map(k => (kinds.find(x => x.id === k) || {}).label).filter(Boolean), ...Quests.ownTools(a)];
    const shows = (((held.map || {}).read || {}).brings || []).map(b => b && b.name).filter(Boolean).slice(0, 8);
    const cos = ((held.target || {}).companies || []).map(x => x && typeof x === "object" ? x.company : x).filter(Boolean);
    return { company: cos.length ? cos.map(c => coShown(c, cos)).join(", ") : coShown(held.company || ""), tools: (c.build_with || []).flatMap(b => (b.tools || []).map(t => t.name)).filter(Boolean),
      background: { tech: techId ? Copy.map.flow.tech.options[techId] || "" : "", tools: [...new Set(used)].slice(0, 8), skills: shows } };
  }
  let partShown = null;   // "<id>/<part>" last drawn: a move between parts puts the focus on the heading
  function pickedScreen(held, id, ix, kit, part) {
    const O = Copy.map.open, P = O.projects, K = O.picked;
    // with the sets on (PROJECT_SETS_ENABLED) a project picked from an earlier set is found there too
    const c = cardById(held, id);
    // the list these pages go back to: home with the front door (Routes.OpenFlow.listHref), else the projects page
    const list = Routes.OpenFlow.listHref(frontDoorOn());
    if (!c || !openQuestsOn()) {
      crumbs([[P.heading, list]]); showAside(null);
      page(`<div class="pj"><h1>${esc(P.heading)}</h1><p class="lead">${esc(K.gone)}</p><p><a class="btn primary" href="${list}">${esc(K.toAll)}</a></p></div>`);
      return;
    }
    if (held.pick !== id) { held.pick = id; openKeep(held); }
    crumbs([[P.heading, list], [c.title, null]]); showAside(null);
    const ticks = ticksOf(c.id), role = held.map.role.label || "";
    // a role whose work is files (Routes.OpenFlow.codeField, 2026-12-02): the Share part and the guide say PDF, LinkedIn
    // and coffee chat where a code role reads "a public link"
    const files = !!ix && !Routes.OpenFlow.codeField(kit, ((ix.roles || {})[held.map.role.id] || {}).group);
    const link = (name, url) => /^https?:\/\//i.test(String(url || "")) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a>` : esc(name);
    const tools = (c.build_with || []).map(b => `<p><b>${esc(b.name)}</b></p><ul class="pj-tools">${(b.tools || []).map(t => `<li>${link(t.name, t.url)}${toolTag(t)}</li>`).join("")}</ul>`).join("");
    const live = (c.live_on || []).map(l => `<p><b>${link(l.name, l.url)}</b>${l.note ? `<br><span class="muted">${esc(l.note)}</span>` : ""}</p>`).join("");
    const sh = c.share;
    if (partsOn()) partsPage();
    else page(`<div class="pj pj-one">
      <p class="pj-backrow"><a href="${list}" id="pj-back">← ${esc(uatCopyOn() ? K.backUat : K.back)}</a></p>
      ${levelWord(c) ? `<p class="pj-level lv-${esc(c.project_level)}">${esc(levelWord(c))}</p>` : ""}<h1 tabindex="-1">${esc(c.title)}</h1>
      <p class="lead"><b>${esc(P.youShip)}</b> ${esc(c.ship)}</p>
      <p class="pj-skills"><b>${esc(P.builds)}</b> ${skillNames(held, c, ix).map(n => `<span class="chip">${esc(n)}</span>`).join(" ")}</p>
      <section class="pj-dl"><h2>${esc(K.guideHeading)}</h2><p>${esc(K.downloadLead)}</p><p><button type="button" class="btn primary" id="pj-download">${esc(K.download)}</button></p>
        <p>${esc(K.assistLead)}</p><p class="pj-dl-row"><button type="button" class="btn" id="pj-brief-copy">${esc(K.copyBrief)}</button> <button type="button" class="btn" id="pj-brief-dl">${esc(K.downloadBrief)}</button> <span class="small muted" aria-live="polite" id="pj-brief-out"></span></p></section>
      <div class="pj-two"><section><h2>${esc(K.whyRole)}</h2><p>${esc(c.why_role.text)}</p></section><section><h2>${esc(K.whyYou)}</h2><p>${esc(c.why_person.text)}</p></section></div>
      <section><h2>${esc(K.steps)}</h2><ol class="pj-steps">${c.steps.map((st, i) => `<li><label${ticks[i] ? ` class="done"` : ""}><input type="checkbox" data-step="${i}"${ticks[i] ? " checked" : ""}> <span>${esc(st)}</span></label></li>`).join("")}</ol></section>
      <section><h2>${esc(uatCopyOn() ? K.promptUat : K.prompt)}</h2><p class="small muted">${esc(K.promptLead)}</p><pre class="pj-pre" id="pj-prompt">${esc(c.prompt)}</pre>
        <p class="pj-copyrow"><button type="button" class="btn" data-copy="pj-prompt" aria-label="${esc(K.copyPrompt)}">${esc(K.copy)}</button> <span class="small muted" aria-live="polite" id="pj-prompt-out"></span></p></section>
      <div class="pj-two"><section><h2>${esc(P.buildWith)}</h2>${tools}</section><section><h2>${esc(P.showOn)}</h2>${live}</section></div>
      ${sh ? `<section><h2>${esc(K.share)}</h2><p><b>${link(sh.label, sh.url)}</b>: ${esc(sh.how)}</p>${sh.post ? `<h3>${esc(K.post)}</h3><pre class="pj-pre" id="pj-post">${esc(sh.post)}</pre>
        <p class="pj-copyrow"><button type="button" class="btn" data-copy="pj-post" aria-label="${esc(K.copyPost)}">${esc(K.copy)}</button> <span class="small muted" aria-live="polite" id="pj-post-out"></span></p>` : ""}</section>` : ""}
      <p class="pj-foot"><a href="${list}">${esc(uatCopyOn() ? K.backUat : K.back)}</a></p>
      ${helpLine(held)}
    </div>`);
    // The three parts, from the fields the function already writes. Overview: what you make, what you practise, what
    // you need, why. Build: the brief, the guide and the assistant brief, the steps with their ticks, the prompt.
    // Share: where it lives, the portfolio template (ProjectGuide.portfolio), the post, the checks before the link
    // goes out, and, once every step is ticked, what the project shows and the other two as what comes next.
    function partsPage() {
      const W = ProjectGuide.wordsFor(files), at = partOf(part), n = c.steps.length, done = () => { const t = ticksOf(c.id); return c.steps.filter((_, i) => t[i]).length; };
      const CK = checksOn(), checks = CK && Array.isArray(c.checks) && c.checks.length === n ? c.checks : null;
      const stepRow = (st, i, tk) => `<li><label${tk[i] ? ` class="done"` : ""}><input type="checkbox" data-step="${i}"${tk[i] ? " checked" : ""}> <span>${esc(st)}${CK && c.own_step === i ? ` <small class="pj-own">${esc(K.ownTag)}</small>` : ""}${checks ? ` <small class="pj-check"><b>${esc(K.check)}</b> ${esc(checks[i])}</small>` : ""}</span></label></li>`;
      const chips = skillNames(held, c, ix).map(x => `<span class="chip">${esc(x)}</span>`).join(" ");
      const nav = `<nav class="pj-parts" aria-label="${esc(K.partsAria)}"><ol>${PROJECT_PARTS.map((p, i) => `<li><a href="${esc(partHref(c.id, p))}" data-part="${p}"${p === at ? ` aria-current="page"` : ""}><span class="pj-num">${i + 1}</span> ${esc(K.parts[p])}${p === "build" ? ` <span class="pj-count" id="pj-count">${done()}/${n}</span>` : ""}</a></li>`).join("")}</ol></nav>`;
      const postHtml = sh && sh.post ? `<h3>${esc(K.post)}</h3><pre class="pj-pre" id="pj-post">${esc(sh.post)}</pre>
        <p class="pj-copyrow"><button type="button" class="btn" data-copy="pj-post" aria-label="${esc(K.copyPost)}">${esc(K.copy)}</button> <span class="small muted" aria-live="polite" id="pj-post-out"></span></p>` : "";
      let body;
      if (at === "overview") {
        const places = (c.live_on || []).map(l => l.name).filter(Boolean).join(", ");
        body = `<section><h2>${esc(K.make)}</h2><p>${esc(c.ship)}</p>${places ? `<p class="muted">${esc(fill(K.livesOn, { places }))}</p>` : ""}${CK && Array.isArray(c.done_when) && c.done_when.length ? `<h3>${esc(K.doneWhen)}</h3><ul class="pj-donewhen" id="pj-donewhen">${c.done_when.map(d => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}</section>
          <section><h2>${esc(K.practise)}</h2><p class="pj-skills">${chips}</p></section>
          <section><h2>${esc(K.need)}</h2>${tools || `<p>${esc(W.noTools)}</p>`}</section>
          ${asksOn() ? `<section id="pj-asks" hidden></section>` : ""}
          <div class="pj-two"><section><h2>${esc(K.whyRole)}</h2><p>${esc(c.why_role.text)}</p></section><section><h2>${esc(K.whyYou)}</h2><p>${esc(c.why_person.text)}</p></section></div>
          <p class="pj-next"><a class="btn primary" href="${esc(partHref(c.id, "build"))}" id="pj-start">${esc(done() ? K.resume : K.start)}</a></p>`;
      } else if (at === "build" && buildGuideOn()) {
        // the owner's Build mock (BUILD_GUIDE_ENABLED): "Take it with you" first (the guide alone: it carries the brief),
        // the starter prompt with its tool and the plugin question, then the steps
        const tn = ProjectGuide.showTools((c.build_with || []).flatMap(b => (b.tools || []).map(t => t.name)), P.toolPair);
        // the plain kind (Quests.PLAIN: a browser, a document, a spreadsheet, pen and paper) has no plugin to ask about
        const plain = (c.build_with || []).some(b => b.kind === Quests.PLAIN.id);
        body = `<section class="pj-dl pj-take" id="pj-take" aria-labelledby="pj-take-h"><h2 id="pj-take-h">${esc(K.guideHeading)}</h2><p>${esc(K.downloadLead)}</p><p><button type="button" class="btn primary" id="pj-download">${esc(K.download)}</button></p><p class="muted">${esc(K.takeAssist)}</p></section>
          <section class="pj-promptcard" aria-labelledby="pj-prompt-h"><h2 id="pj-prompt-h">${esc(uatCopyOn() ? K.promptUat : K.prompt)}</h2>${tn.length ? `<p class="small muted" id="pj-tool">${esc(fill(K.promptTool, { tool: tn.join(", ") }))}</p>` : ""}<pre class="pj-pre" id="pj-prompt">${esc(c.prompt)}</pre>
            <p class="pj-copyrow"><button type="button" class="btn" data-copy="pj-prompt">${esc(K.copyPromptBtn)}</button> <span class="small muted" aria-live="polite" id="pj-prompt-out"></span></p>
            ${plain ? "" : `<p class="muted" id="pj-plugin">${esc(tn.length ? fill(K.plugin, { tool: ProjectGuide.orList(tn, K.toolOr) }) : K.pluginNone)}</p>`}</section>
          <section aria-labelledby="pj-steps-h"><h2 id="pj-steps-h">${esc(K.steps)}</h2><p class="small muted"><span id="pj-done" aria-live="polite">${esc(fill(K.done, { n: done(), m: n }))}</span></p><ol class="pj-steps">${c.steps.map((st, i) => stepRow(st, i, ticks)).join("")}</ol></section>
          <p class="pj-next"><a class="btn primary" href="${esc(partHref(c.id, "share"))}" id="pj-to-share">${esc(K.toShare)}</a> <a href="${esc(partHref(c.id, "overview"))}">${esc(K.toOverview)}</a></p>`;
      } else if (at === "build") {
        body = `<section class="pj-brief"><h2>${esc(K.brief)}</h2>${CK && c.brief ? `<p id="pj-scenario">${esc(c.brief.scenario)}</p>` : ""}<p>${esc(c.ship)}</p>${CK && c.brief ? `<p id="pj-reader">${esc(fill(K.briefFor, { reader: c.brief.reader }))}</p>` : ""}<p class="small muted">${esc(P.buildWith)}: ${(c.build_with || []).flatMap(b => (b.tools || []).map(t => link(t.name, t.url))).join(", ") || esc(W.noTools)}</p></section>
          <section class="pj-dl"><h2>${esc(K.guideHeading)}</h2><p>${esc(K.downloadLead)}</p><p><button type="button" class="btn primary" id="pj-download">${esc(K.download)}</button></p>
            <p>${esc(K.assistLead)}</p><p class="pj-dl-row"><button type="button" class="btn" id="pj-brief-copy">${esc(K.copyBrief)}</button> <button type="button" class="btn" id="pj-brief-dl">${esc(K.downloadBrief)}</button> <span class="small muted" aria-live="polite" id="pj-brief-out"></span></p></section>
          <section><h2>${esc(K.steps)}</h2><p class="small muted"><span id="pj-done" aria-live="polite">${esc(fill(K.done, { n: done(), m: n }))}</span></p><ol class="pj-steps">${c.steps.map((st, i) => stepRow(st, i, ticks)).join("")}</ol></section>
          <section><h2>${esc(uatCopyOn() ? K.promptUat : K.prompt)}</h2><p class="small muted">${esc(K.promptLead)}</p><pre class="pj-pre" id="pj-prompt">${esc(c.prompt)}</pre>
            <p class="pj-copyrow"><button type="button" class="btn" data-copy="pj-prompt" aria-label="${esc(K.copyPrompt)}">${esc(K.copy)}</button> <span class="small muted" aria-live="polite" id="pj-prompt-out"></span></p></section>
          <p class="pj-next"><a class="btn primary" href="${esc(partHref(c.id, "share"))}" id="pj-to-share">${esc(K.toShare)}</a> <a href="${esc(partHref(c.id, "overview"))}">${esc(K.toOverview)}</a></p>`;
      } else if (sharePromptsOn()) {
        // the owner's Share mock (SHARE_PROMPTS_ENABLED): the place picker, the two prompts (fixed templates,
        // ProjectGuide.portfolioPrompt and postPrompt) and the place's tips; the post prompt asks the project's question.
        // The draft post, the one question and the checklist are not drawn; the finish stays once every step is ticked.
        const S = O.share, place = sharePlace(c);
        const PL = ProjectGuide.SHARE_PLACES.find(x => x.id === place) || ProjectGuide.SHARE_PLACES[0];
        const others = (held.cards || []).filter(x => x.id !== c.id);
        const finish = done() === n && n ? `<section class="pj-finish" id="pj-finish"><h2>${esc(K.finished)}</h2><p>${esc(K.finishedLead)}</p><p class="pj-skills">${chips}</p>${others.length ? `<h3>${esc(K.another)}</h3><ul class="pj-others">${others.map(o => `<li><a href="${esc(partHref(o.id))}">${esc(o.title)}</a>${levelWord(o) ? ` <span class="pj-tag">(${esc(levelWord(o))})</span>` : ""}</li>`).join("")}</ul>` : ""}</section>` : "";
        body = `<section class="pj-place" aria-labelledby="pj-place-h"><h2 id="pj-place-h">${esc(S.heading)}</h2><p class="muted">${esc(S.lead)}</p>
            <div class="pj-chips" role="group" aria-label="${esc(S.placesAria)}">${ProjectGuide.SHARE_PLACES.map(x => UI.chip(S.places[x.id], { pressed: x.id === place, attrs: { "data-place": x.id } })).join(" ")}</div></section>
          <div class="pj-share-cards">
            <section class="pj-sharecard" id="pj-share-pf" aria-labelledby="pj-pf-h"><h2 id="pj-pf-h">${esc(S.portfolio)}</h2><p>${esc(S.portfolioLead)}</p>
              <p class="pj-copyrow"><button type="button" class="btn primary" id="pj-copy-pf">${esc(S.copyPortfolio)}</button> <span class="small muted" aria-live="polite" id="pj-pf-out"></span></p></section>
            <section class="pj-sharecard" id="pj-share-post" aria-labelledby="pj-post-h"><h2 id="pj-post-h">${esc(S.post)}</h2><p>${esc(S.postLead)} ${esc(c.reflect ? fill(S.postAsks, { question: c.reflect }) : S.postAsksNone)}</p>
              <p class="pj-copyrow"><button type="button" class="btn primary" id="pj-copy-post">${esc(S.copyPost)}</button>${PL.url ? ` <a class="btn" id="pj-open-place" href="${esc(PL.url)}" target="_blank" rel="noopener">${esc(S.openPlace[place])}</a>` : ""} <span class="small muted" aria-live="polite" id="pj-post-out"></span></p></section>
          </div>
          <section class="pj-tips" id="pj-tips" aria-labelledby="pj-tips-h" aria-live="polite"><h2 id="pj-tips-h">${esc(S.tipsFor[place])}</h2><ul>${PL.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul><p class="small muted">${esc(S.before)}</p></section>
          ${finish}
          <p class="pj-next"><a href="${esc(partHref(c.id, "build"))}">${esc(K.toBuild)}</a></p>`;
      } else {
        const pf = ProjectGuide.portfolio(c, { kit, answers: heldAnswers(held), files }), note = String(((heldAnswers(held) || {}).portfolio || {}).note || "").trim();
        const ps = xs => (xs || []).map(x => `<p>${esc(x)}</p>`).join("");
        const ready = ticksOf(c.id + ":ready");
        const others = (held.cards || []).filter(x => x.id !== c.id);
        const finish = done() === n && n
          ? `<section class="pj-finish" id="pj-finish"><h2>${esc(K.finished)}</h2><p>${esc(K.finishedLead)}</p><p class="pj-skills">${chips}</p>${others.length ? `<h3>${esc(K.another)}</h3><ul class="pj-others">${others.map(o => `<li><a href="${esc(partHref(o.id))}">${esc(o.title)}</a>${levelWord(o) ? ` <span class="pj-tag">(${esc(levelWord(o))})</span>` : ""}</li>`).join("")}</ul>` : ""}</section>`
          : `<p class="pj-notyet muted" id="pj-notyet">${esc(fill(K.done, { n: done(), m: n }))} <a href="${esc(partHref(c.id, "build"))}">${esc(K.toBuild)}</a></p>`;
        body = `<section><h2>${esc(W.live)}</h2><p class="small muted">${esc(W.liveLead)}</p>${live}</section>
          <section id="pj-portfolio"><h2>${esc(W.portfolio)}</h2>${ps(pf.lines)}${pf.prompt ? `<pre class="pj-pre" id="pj-site">${esc(pf.prompt)}</pre>
            <p class="pj-copyrow"><button type="button" class="btn" data-copy="pj-site" aria-label="${esc(W.copyPortfolio)}">${esc(K.copy)}</button> <span class="small muted" aria-live="polite" id="pj-site-out"></span></p>${ps(pf.after)}` : ""}${pf.host && note ? `<p class="muted">${esc(fill(W.yourSite, { note }))}</p>` : ""}</section>
          <section><h2>${esc(K.share)}</h2>${sh ? `<p><b>${link(sh.label, sh.url)}</b>: ${esc(sh.how)}</p>${postHtml}` : `<p>${esc(W.noShare)}</p>`}${CK && c.reflect ? `<h3>${esc(K.reflect)}</h3><p id="pj-reflect"><b>${esc(c.reflect)}</b></p><p class="small muted">${esc(K.reflectLead)}</p>` : ""}</section>
          <section><h2>${esc(W.ready)}</h2><p class="small muted">${esc(W.readyLead)}</p><ul class="pj-steps pj-ready">${W.checks.map((t, i) => `<li><label${ready[i] ? ` class="done"` : ""}><input type="checkbox" data-ready="${i}"${ready[i] ? " checked" : ""}> <span>${esc(t)}</span></label></li>`).join("")}</ul></section>
          ${finish}
          <p class="pj-next"><a href="${esc(partHref(c.id, "build"))}">${esc(K.toBuild)}</a></p>`;
      }
      page(`<div class="pj pj-one pj-parted" data-part="${at}" data-card="${esc(c.id)}">
        <p class="pj-backrow"><a href="${list}" id="pj-back">← ${esc(uatCopyOn() ? K.backUat : K.back)}</a></p>
        ${levelWord(c) ? `<p class="pj-level lv-${esc(c.project_level)}">${esc(levelWord(c))}</p>` : ""}<h1 tabindex="-1">${esc(c.title)}</h1>
        ${nav}${body}
        ${helpLine(held)}
      </div>`);
      // "Who asks for this": the main role's postings, read here; the section stays hidden when none asks or the file fails
      if (at === "overview" && asksOn()) Atlas.role(held.map.role.id).then(R => {
        const el = $("#pj-asks"), A = Quests.whoAsks(R.jobs, c.atlas_skills); if (A && frontDoorOn()) A.live = Routes.OpenFlow.asksLive(R.jobs, c.atlas_skills, held.company, 3, openTargetOn() ? r => Jobs.inReach(r) : null); if (!el || !A || el.closest(".pj-one").dataset.card !== c.id) return;
        el.innerHTML = `<h2>${esc(K.asks)}</h2><p>${esc(fill(K.asksLine, { role: Copy.roleNoun(role) }))}</p>
          ${A.sectors.length ? `<p class="pj-skills">${A.sectors.map(s => `<span class="chip">${esc(s.name)}</span>`).join(" ")}</p>` : ""}
          ${A.live.length ? `<h3>${esc(K.asksLive)}</h3><ul class="pj-others">${A.live.map(j => `<li><a href="${esc(j.url)}" target="_blank" rel="noopener">${esc(fill(K.asksAt, { title: j.title, company: j.company }))}</a></li>`).join("")}</ul>` : ""}
          <p class="small muted">${esc(fill(K.asksMethod, { role }))}</p>`;
        el.hidden = false;
      }).catch(e => console.error(e));
      const key = c.id + "/" + at;
      // a move between parts, or an arrival with the focus on the body (Explore's "Start building"): the heading
      if ((partShown && partShown !== key && partShown.startsWith(c.id + "/")) || !document.activeElement || document.activeElement === document.body) { const h = main.querySelector(".pj-one h1"); if (h) h.focus({ preventScroll: true }); }
      partShown = key;
      if (at === "share" && sharePromptsOn()) {
        // a place picked: the chips, the tips and the Open link change in place (the focus stays on the chip)
        main.querySelectorAll("[data-place]").forEach(b => b.onclick = () => {
          const id = b.dataset.place, S = O.share, PL = ProjectGuide.SHARE_PLACES.find(x => x.id === id); if (!PL) return;
          sharePicked.set(c.id, id); if (window.Capture) Capture.cta("open_share_place", "click");
          main.querySelectorAll("[data-place]").forEach(k => { const on = k.dataset.place === id; k.setAttribute("aria-pressed", String(on)); k.classList.toggle("on", on); });
          $("#pj-tips-h").textContent = S.tipsFor[id];
          $("#pj-tips ul").innerHTML = PL.tips.map(t => `<li>${esc(t)}</li>`).join("");
          const a = $("#pj-open-place");
          if (PL.url && a) { a.href = PL.url; a.textContent = S.openPlace[id]; }
          else if (PL.url) $("#pj-copy-post").insertAdjacentHTML("afterend", ` <a class="btn" id="pj-open-place" href="${esc(PL.url)}" target="_blank" rel="noopener">${esc(S.openPlace[id])}</a>`);
          else if (a) a.remove();
        });
        const promptOpts = () => ({ role: { id: held.map.role.id, label: role }, skills: skillNames(held, c, ix), place: sharePlace(c) });
        $("#pj-copy-pf").onclick = () => { if (window.Capture) Capture.cta("open_share_portfolio", "click"); copyText(ProjectGuide.portfolioPrompt(c, promptOpts()), $("#pj-pf-out")); };
        $("#pj-copy-post").onclick = () => { if (window.Capture) Capture.cta("open_share_post", "click"); copyText(ProjectGuide.postPrompt(c, promptOpts()), $("#pj-post-out")); };
      }
      main.querySelectorAll(".pj-ready input[data-ready]").forEach(b => b.onchange = () => { const t = ticksOf(c.id + ":ready"); t[+b.dataset.ready] = b.checked; keepTicks(c.id + ":ready", t); b.closest("label").classList.toggle("done", b.checked); });
      if (window.Capture) Capture.cta("open_part_" + at, "shown");
    }
    main.firstElementChild.classList.add("pj-page");
    main.querySelectorAll(".pj-steps input[data-step]").forEach(b => b.onchange = () => { const t = ticksOf(c.id); t[+b.dataset.step] = b.checked; keepTicks(c.id, t); b.closest("label").classList.toggle("done", b.checked);
      // the parts: the count beside the steps and in the nav
      const n = c.steps.filter((_, i) => t[i]).length, d = $("#pj-done"), k = $("#pj-count"); if (d) d.textContent = fill(K.done, { n, m: c.steps.length }); if (k) k.textContent = `${n}/${c.steps.length}`; });
    main.querySelectorAll("[data-copy]").forEach(b => b.onclick = () => { const el = $("#" + b.dataset.copy); if (el) copyText(el.textContent, $(`#${b.dataset.copy}-out`)); });
    // the guide (one HTML file) and the brief for an AI assistant (Markdown): built here, saved by the browser
    const guideOpts = () => ({ kit, role: { id: held.map.role.id, label: role }, answers: heldAnswers(held), date: todayIso(), skills: skillNames(held, c, ix), files, ...(uatCopyOn() ? { levels: P.levelsUat } : {}), ...(buildGuideOn() ? { assistant: guideAssistant(held, c, kit) } : {}), ...(polishOn() && sharePromptsOn() ? { noPost: true } : {}) });
    const save = (text, type, name) => {
      const url = URL.createObjectURL(new Blob([text], { type }));
      const a = document.createElement("a"); a.href = url; a.download = name; a.hidden = true;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    if (!$("#pj-download")) return;   // the parts: the guide and the brief sit on Build only
    $("#pj-download").onclick = () => {
      if (window.Capture) Capture.cta("open_download", "click");
      save(ProjectGuide.html(c, guideOpts()), "text/html;charset=utf-8", ProjectGuide.filename(c));
      if (window.Capture) Capture.cta("open_download", "done");
    };
    if (!$("#pj-brief-dl")) return;   // BUILD_GUIDE_ENABLED: the guide carries the brief, and its two buttons are gone
    $("#pj-brief-dl").onclick = () => {
      if (window.Capture) Capture.cta("open_brief", "click");
      save(ProjectGuide.brief(c, guideOpts()), "text/markdown;charset=utf-8", ProjectGuide.filename(c, "md"));
    };
    $("#pj-brief-copy").onclick = () => { if (window.Capture) Capture.cta("open_brief", "click"); copyText(ProjectGuide.brief(c, guideOpts()), $("#pj-brief-out")); };
  }

  // above the open tree: the written projects or the two from web/preview.js, then the booking card (only with a form id)
  async function drawOpenNext(held, ix) {
    const O = Copy.map.open, el = $("#open-next"); if (!el) return;
    const bookHref = Preview.bookingHref((window.CONFIG || {}).BOOKING_TALLY, { email: held.email, role: held.map.role.id });
    const bookHtml = bookHref ? `<section class="op-book" id="open-book"><h2>${esc(O.book.heading)}</h2><p>${esc(O.book.line)}</p><p><a class="btn primary" id="open-book-link" href="${esc(bookHref)}" target="_blank" rel="noopener">${esc(O.book.button)}</a></p></section>` : "";
    const wireBook = () => { const b = $("#open-book-link"); if (b) { if (window.Capture) Capture.cta("open_book", "shown"); b.onclick = () => { if (window.Capture) Capture.cta("open_book", "click"); }; } };
    let note = "";
    if (openQuestsOn()) {
      const cards = held.cards || [];
      if (cards.length) {
        // the tree page lists the quests (each opens on the Quests page); the Quests page shows them itself
        const row = c => `<a class="op-card op-quest" href="${esc(questHref(c.id))}"><h3>${esc(c.title)}</h3><p>${esc(c.ship)}</p><p class="small muted">${esc(fill(O.builds, { skills: skillNames(held, c, ix).join(", ") }))}</p></a>`;
        el.innerHTML = (mapUi && mapUi.page === "tree" ? `<section class="op-prev" id="open-quests"><h2>${esc(O.questsHeading)}</h2><p class="small muted">${esc(O.questsLead)}</p><div class="op-grid">${cards.map(row).join("")}</div></section>` : "") + bookHtml;
        wireBook(); return;
      }
      if (state.resume && (openWriting || held.asked !== todayIso())) {
        el.innerHTML = `<section class="op-prev" id="open-writing" role="status"><h2>${esc(O.questsHeading)}</h2><p>${esc(O.writing)}</p></section>${bookHtml}`;
        wireBook();
        const r = await writeOpen(held);
        if (r === "ok") { if (Routes.parseRoute(location.hash).name === "map" && openHeld === held) route(); return; }
        if ($("#open-next") !== el) return;
      }
      if (held.why) note = `<p class="small muted" id="open-why">${esc(held.why === "refused" ? refusedLine(held.whyCode) : held.why === "limited" ? O.questsLimited : O.questsFailed)}${held.why === "failed" && state.resume ? ` <button type="button" class="linkish link" id="open-retry">${esc(O.retry)}</button>` : ""}</p>`;
    }
    let standards = null;
    standards = await standardsFile();
    if ($("#open-next") !== el) return;
    const opts = Preview.pick(held.map, { standards, skillById: ix ? ix.skillById : null });
    const card = o => `<article class="op-card"><h3>${esc(o.title)}</h3><p>${esc(o.text)}</p>${o.skills.length ? `<p class="small muted">${esc(fill(O.builds, { skills: o.skills.join(", ") }))}</p>` : ""}</article>`;
    el.innerHTML = (opts.length ? `<section class="op-prev" id="open-preview"><h2>${esc(opts.length > 1 ? O.previewHeading : O.previewOne)}</h2><p class="small muted">${esc(fill(O.previewLead, { role: held.map.role.label || "" }))}</p><div class="op-grid">${opts.map(card).join("")}</div>${note}</section>` : note)
      + bookHtml;
    if (window.Capture && opts.length) Capture.cta("open_preview", "shown");
    wireBook();
    const retry = $("#open-retry"); if (retry) retry.onclick = () => { held.asked = null; held.why = null; openKeep(held); drawOpenNext(held, ix); };
  }
  // the top bar's entry: shown to every visitor while the tree is on, so an invited person finds the way in
  const buildBar = () => treeOn();
  const selfServe = map => !!(map && map.student && map.student.self_serve);
  // the open flow offers every role set (`open`): the Product field (2026-11-12) and the tech set's fields
  // (2026-11-27), since its tree is grounded in this browser and /api/open grounds tech roles too ("tech.<family>",
  // one field per request); the signed-in form and the side-project flow stay on the MBA set, the one /api/tree bundles
  const treeRoles = (ix, open) => Launcher.fields(ix).map(f => ({ ...f, roles: f.roles.filter(r => open || !["product", "tech"].includes((ix.roles[r.id] || {}).set)) })).filter(f => f.roles.length);
  // `first`: the person has no map yet, so the form is Build skills' first step and says what comes after it; with a
  // map (?build=1), it builds the tree again. A visitor with no session gets the open form instead (openForm, below).
  async function treeForm(out, first) {
    const T = Copy.map.tree, here = () => Routes.parseRoute(location.hash).name === "map";
    const ix = await Atlas.index(); if (!here()) return;
    const F = treeRoles(ix);
    const picked = Routes.parseRoute(location.hash).query.role, pre = picked ? F.find(f => f.roles.some(r => r.id === picked)) : null;   // the fit screen's link names the role
    const s = { field: pre ? pre.id : null, role: pre ? picked : null, also: [], change: false };
    const draw = () => {
      const r = state.resume;
      const f = F.find(x => x.id === s.field);
      const resume = r && !s.change ? `<p class="small muted">${esc(onFileLine(T.onFile, r))} <button type="button" class="linkish link" id="tr-change">${esc(T.change)}</button></p>${resumeCutHtml(r)}`
        : resumeForm();
      const roles = f ? `<label class="tr-lab">${esc(T.role)}<select id="tr-role"><option value="">${esc(T.pickRole)}</option>${f.roles.map(x => `<option value="${esc(x.id)}"${s.role === x.id ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>
        ${s.role ? `<fieldset class="tr-also"><legend>${esc(T.also)}</legend>${f.roles.filter(x => x.id !== s.role).map(x => `<label><input type="checkbox" value="${esc(x.id)}"${s.also.includes(x.id) ? " checked" : ""}${!s.also.includes(x.id) && s.also.length >= 3 ? " disabled" : ""}> ${esc(x.label)}</label>`).join("")}</fieldset>` : ""}` : "";
      page(`<h1>${esc(first ? T.firstHeading : T.heading)}</h1><p class="lead">${esc(first ? T.firstLead : T.lead)}</p>
        <section class="tr-form">
          <h2>${esc(T.resume)}</h2>${resume}
          <label class="tr-lab">${esc(T.field)}<select id="tr-field"><option value="">${esc(T.pickField)}</option>${F.map(x => `<option value="${esc(x.id)}"${s.field === x.id ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>
          <div id="tr-roles">${roles}</div>
          <label class="tr-lab">${esc(T.posting)}<textarea id="tr-posting" maxlength="20000" placeholder="${esc(T.postingHint)}"></textarea></label>
          <p><button type="button" class="btn primary" id="tr-build" data-reads${state.resume && s.role ? "" : " disabled"}>${esc(T.build)}</button></p>
          <p class="small tr-out" id="tr-out" aria-live="polite"></p>
        </section>
        <p class="small muted">${out}</p>`, true);
      main.firstElementChild.classList.add("roomy");
      if ($("#drop")) wireResumeForm(() => { s.change = false; draw(); });
      const ch = $("#tr-change"); if (ch) ch.onclick = () => { s.change = true; draw(); };
      $("#tr-field").onchange = e => { s.field = e.target.value || null; s.role = null; s.also = []; draw(); };
      const role = $("#tr-role"); if (role) role.onchange = e => { s.role = e.target.value || null; s.also = s.also.filter(id => id !== s.role); draw(); };
      main.querySelectorAll("#tr-roles input[type=checkbox]").forEach(b => b.onchange = () => { s.also = b.checked ? [...s.also, b.value].slice(0, 3) : s.also.filter(id => id !== b.value); draw(); });
      $("#tr-build").onclick = buildTree;
    };
    const buildTree = async () => {
      if (!state.resume) { $("#tr-out").textContent = T.noResume; return; }
      const sess = await Auth.session(); if (!sess) { toHash(signinHref()); return; }
      if (window.Capture) Capture.cta("tree", "click");
      const btn = $("#tr-build"), outEl = $("#tr-out");
      btn.disabled = true; outEl.textContent = T.building;
      const body = { text: sentText(state.resume.text), roles: [s.role, ...s.also], posting: ($("#tr-posting") || {}).value || "", campus: (campusGate().campus || {}).label || undefined };
      let r;
      try { r = await fetch("api/tree", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${sess.access_token}` }, body: JSON.stringify(body) }); }
      catch (e) { console.error(e); r = null; }
      if (!here()) return;
      if (r && r.ok) {
        if (window.Capture) Capture.cta("tree", "done");
        mapHeld = null; outEl.textContent = T.built;
        toHash("#/map/quests"); if (location.hash === "#/map/quests") route();
        return;
      }
      outEl.textContent = r && r.status === 409 ? T.byHand : r && r.status === 401 ? T.signedOut : T.failed;
      btn.disabled = false;
    };
    draw();
    if (window.Capture) Capture.cta("tree", "shown");
  }

  // ---------- "Start a side project" (#/map/start/<step>, 2026-11-11; the pure parts are web/quests.js) ----------
  // One question per screen: the roles (a), what you bring (b: the résumé and its band in words, the extras), how
  // technical (c), the tools (d), where the work shows (e), then three side projects a model writes (f). A person
  // with no map gets the tree first (POST /api/tree, unchanged), from a and b; a self-serve map whose roles changed is
  // built again. The answers stay in this browser (quests.flow) so a reload keeps the place; the extras stay in this
  // page only. Nothing leaves the browser but the final request: the résumé text, the extras and the answers go once
  // to POST /api/quests, which keeps neither the résumé nor the extras. A pick adds the card to the map, and the person
  // lands on it as the now card, opened.
  const questsOn = () => treeOn() && !!(window.CONFIG || {}).QUESTS_ENABLED;
  const START_STEPS = ["aim", "bring", "tech", "tools", "share", "pick"];
  const FLOW_KEY = "quests.flow", OPTS_KEY = "quests.options";
  // the extras, [{ name, text }]: kept in this tab only (sessionStorage, so a reload keeps them and closing the tab
  // drops them), never in localStorage and never on a server
  const EXTRAS_KEY = "quests.extras";
  let startExtras = (() => { try { const v = JSON.parse(sessionStorage.getItem(EXTRAS_KEY)); return Array.isArray(v) ? v.filter(x => x && typeof x.text === "string") : []; } catch { return []; } })();
  const keepExtras = () => { try { sessionStorage.setItem(EXTRAS_KEY, JSON.stringify(startExtras)); } catch { } };
  let kitP = null;
  const buildKit = () => kitP ||= Atlas.fetchJson("data/build_kit.json");
  // the answers kept (quests.flow), as the open form reads its own (Routes.OpenFlow.clean); an old accounts answer is dropped
  const flowOf = () => { const f = Routes.OpenFlow.clean(store.get(FLOW_KEY)); delete f.email; delete f.posting; delete f.jobs; return f; };
  const byHandMap = map => !!map && (map.cards || []).some(c => c && c.kind !== "story" && c.kind !== "side_project");
  const mapRoles = map => ((map && map.role_class && map.role_class.roles) || []).map(r => r.id);
  // ---------- one question per screen: what "Start a side project" and the open form share (2026-11-12) ----------
  // stepFrame: the progress bar, Back and "Step n of m", the step's own html, Next with what is missing beside it (`err`,
  // html already escaped) and, under it, `foot` (the sign-out line of a session). techStep, toolsStep and shareStep
  // draw steps c to e from the answers `flow` (Routes.OpenFlow.clean); `h` is the question's heading tag (the open
  // form has its own h1 above it). Their wire functions set the answer and call back (`saved` for typed text, which
  // never redraws, `changed` for a tap, which does).
  // A Next held back (nextOk false) always says what it waits for (`need`, plain text) beside it, and names that line
  // as its description, so a screen reader hears it too (2026-12-02).
  // `of` (the front door, 2026-12-04): the place line's template, "Question {n} of {m}" there; "Step {n} of {m}" else
  // `backLast` (the front door, step 4, spec 3.9: main, second, quiet): Back leaves the line over the question and sits
  // after the main button, a quiet button, in the DOM and on screen
  function stepFrame({ steps, step, inner, nextOk = true, need = "", nextLabel = Copy.map.flow.next, err = "", foot = "", wide = false, noNext = false, live = false, of = null, backLast = false }) {
    const S = Copy.map.flow, i = steps.indexOf(step), m = steps.length;
    const quietBack = backLast && !noNext && i > 0 ? `<button type="button" class="btn quiet lg sp-back-quiet" id="sp-back">${esc(S.back)}</button>` : "";
    const back = i > 0 && !quietBack ? `<button type="button" class="linkish link" id="sp-back">${esc(S.back)}</button>` : "<span></span>";
    const held = !nextOk && !err;
    need = need || S.need;
    const next = noNext ? "" : `<div class="sp-next"><button type="button" class="btn primary lg" id="sp-go" data-reads${nextOk ? "" : " disabled"}${held ? ` aria-describedby="sp-need"` : ""}>${esc(nextLabel)}</button>${quietBack}${err ? `<span class="sp-err" id="sp-err" role="alert">${err}</span>` : ""}${held ? `<span class="small muted sp-need" id="sp-need">${esc(need)}</span>` : ""}${live ? `<span class="small muted" id="sp-status" aria-live="polite"></span>` : ""}</div>`;
    return `<div class="sp${wide ? " wide" : ""}"><div class="sp-prog" role="progressbar" aria-label="${esc(S.progressAria)}" aria-valuemin="1" aria-valuemax="${m}" aria-valuenow="${i + 1}"><i style="width:${Math.round((i + 1) / m * 100)}%"></i></div>
        <div class="sp-nav">${back}<span class="small muted">${esc(fill(of || S.stepOf, { n: i + 1, m }))}</span></div>${inner}${next}${foot ? `<p class="small muted sp-out">${foot}</p>` : ""}</div>`;
  }
  const askTag = (h, text, cls = "") => `<${h}${h === "h1" ? "" : ` class="sp-ask${cls}" tabindex="-1"`}>${esc(text)}</${h}>`;
  // `w` (the open form, 2026-12-02; workWords): { files, role, work } for a field whose work is files, so steps c and e
  // ask in its words; the answers' values stay the same (Quests.TECH, the kit's places, the site answer)
  function techStep(flow, h = "h1", w = null) {
    const T = Copy.map.flow.tech, C = w && w.files ? T.files : T;
    const lead = w && w.files ? `<p class="sp-hint" id="sp-tech-lead">${esc(w.work ? fill(C.lead, { role: w.role, work: w.work }) : C.leadPlain)}</p>` : "";
    return `${askTag(h, C.title)}${lead}<div class="sp-opts" role="radiogroup" aria-label="${esc(C.title)}">${Quests.TECH.map(t => `<button type="button" role="radio" class="sp-opt radio${flow.tech === t ? " on" : ""}" aria-checked="${flow.tech === t}" data-tech="${t}"><span class="box" aria-hidden="true"></span><b>${esc(C.options[t])}</b></button>`).join("")}</div>`;
  }
  // the words of `w` for the open form: the field's kind and what the picked roles' hiring asks to see (Preview.work:
  // `work`, two artifacts joined by ", or", for the tech step; `one`, the first, for the share step; the role named is
  // the first picked role with a standards entry)
  function workWords(kit, field, roleIds, standards, nameOf) {
    if (Routes.OpenFlow.codeField(kit, field)) return null;
    const got = Preview.work(standards, roleIds, 2);
    return { files: true, role: got ? nameOf(got.role) : "", work: got ? got.items.join(", or ") : "", one: got ? got.items[0] : "" };
  }
  const wireTechStep = (flow, picked) => main.querySelectorAll("[data-tech]").forEach(b => b.onclick = () => { flow.tech = b.dataset.tech; picked(); });
  // d. the tools (2026-11-27): what the person already uses, typed; the kit's kinds for the field as taps (a code kind
  // only for a person who reads code); open to a new tool. Nothing is required.
  function toolsStep(flow, kit, field, fieldLabel, h = "h1") {
    const T = Copy.map.flow.tools, kinds = Routes.OpenFlow.fieldKinds(kit, field, flow.tech).map(id => kit.kinds.find(k => k.id === id));
    const pressed = v => flow.try_new === v;
    return `${askTag(h, T.title)}<textarea class="sp-text" id="sp-own-tools" rows="2" maxlength="${Routes.OpenFlow.LIM.ownTools}" aria-label="${esc(T.title)}" placeholder="${esc(T.ownHint)}">${esc(flow.own_tools)}</textarea>
      <h3 class="sp-sub" id="sp-kinds-h">${esc(fieldLabel ? fill(T.kinds, { field: fieldLabel }) : T.kindsAll)}</h3><p class="sp-hint small">${esc(T.kindsLead)}</p>
      <ul class="sp-taps" aria-labelledby="sp-kinds-h">${kinds.map(k => { const on = flow.tools[k.id] === "use"; return `<li><button type="button" class="sp-tap${on ? " on" : ""}" data-kind="${esc(k.id)}" aria-pressed="${on}"><span class="box" aria-hidden="true"></span><span><b>${esc(k.label)}</b><small>${esc(k.examples.map(e => e.name).join(", "))}</small></span></button></li>`; }).join("")}</ul>
      <h3 class="sp-sub" id="sp-try-h">${esc(T.tryNew)}</h3>
      <div class="seg sp-seg sp-yn" role="group" aria-labelledby="sp-try-h">${[[true, T.yes], [false, T.no]].map(([v, l]) => `<button type="button" data-try="${v}" aria-pressed="${pressed(v)}"${pressed(v) ? ` class="on"` : ""}>${esc(l)}</button>`).join("")}</div>
      <p class="small muted sp-note">${esc(T.tryNewLine)}</p>`;
  }
  function wireToolsStep(flow, saved, changed) {
    const t = $("#sp-own-tools"); if (t) t.oninput = () => { flow.own_tools = t.value.slice(0, Routes.OpenFlow.LIM.ownTools); saved(); };
    main.querySelectorAll("[data-kind]").forEach(b => b.onclick = () => { const k = b.dataset.kind; if (flow.tools[k] === "use") delete flow.tools[k]; else flow.tools[k] = "use"; changed(); const n = main.querySelector(`[data-kind="${CSS.escape(k)}"]`); if (n) n.focus(); });
    main.querySelectorAll("[data-try]").forEach(b => b.onclick = () => { const v = b.dataset.try === "true"; flow.try_new = flow.try_new === v ? null : v; changed(); const n = main.querySelector(`[data-try="${v}"]`); if (n) n.focus(); });
  }
  // e. where the work shows (2026-11-27, in the accounts step's place): the kit's places for the field as taps, LinkedIn
  // tapped until the person taps something; other places typed; a portfolio site and where it lives, with a note
  function shareStep(flow, kit, field, h = "h1", w = null) {
    const C = Copy.map.flow.share, OF = Routes.OpenFlow, on = new Set(OF.shownPlaces(flow, kit, field)), pf = flow.portfolio || {};
    const Fw = w && w.files ? C.files : null;
    const yn = (attr, cur) => [[true, C.yes], [false, C.no]].map(([v, l]) => `<button type="button" data-${attr}="${v}" aria-pressed="${cur === v}"${cur === v ? ` class="on"` : ""}>${esc(l)}</button>`).join("");
    return `${askTag(h, C.title)}${Fw ? `<p class="sp-hint" id="sp-where">${esc(w.one ? fill(Fw.where, { work: w.one }) : Fw.wherePlain)}</p>` : ""}<p class="sp-hint">${esc(Fw ? Fw.lead : C.lead)}</p>
      <div class="sp-quick" role="group" aria-label="${esc(C.placesAria)}">${OF.fieldPlaces(kit, field).map(p => `<button type="button" class="chip" data-place="${esc(p.id)}" aria-pressed="${on.has(p.id)}" title="${esc(p.note || "")}">${esc(p.label)}</button>`).join("")}</div>
      <label class="tr-lab sp-lab">${esc(C.own)}<input type="text" id="sp-own-places" maxlength="${OF.LIM.ownPlaces}" placeholder="${esc(Fw ? Fw.ownHint : C.ownHint)}" value="${esc(flow.own_places)}"></label>
      <h3 class="sp-sub" id="sp-pf-h">${esc(Fw ? Fw.portfolio : C.portfolio)}</h3>${Fw ? `<p class="sp-hint small" id="sp-pf-lead">${esc(Fw.portfolioLead)}</p>` : ""}
      <div class="seg sp-seg sp-yn" role="group" aria-labelledby="sp-pf-h">${yn("pf", pf.has)}</div>
      ${pf.has === true ? `<p class="sp-or" id="sp-host-h">${esc(C.host)}</p><div class="sp-quick" role="group" aria-labelledby="sp-host-h">${(kit.portfolio_hosts || []).map(x => `<button type="button" class="chip" data-host="${esc(x.id)}" aria-pressed="${pf.host === x.id}">${esc(x.label)}</button>`).join("")}</div>
        <label class="tr-lab sp-lab">${esc(C.note)}<input type="text" id="sp-pf-note" maxlength="${OF.LIM.note}" placeholder="${esc(C.noteHint)}" value="${esc(pf.note || "")}"></label>` : ""}`;
  }
  function wireShareStep(flow, kit, field, saved, changed) {
    const OF = Routes.OpenFlow;
    flow.portfolio = flow.portfolio || { has: null, host: null, note: "" };
    main.querySelectorAll("[data-place]").forEach(b => b.onclick = () => {
      const id = b.dataset.place, now = OF.shownPlaces(flow, kit, field);
      flow.places = now.includes(id) ? now.filter(x => x !== id) : [...now, id];
      changed(); const n = main.querySelector(`[data-place="${CSS.escape(id)}"]`); if (n) n.focus();
    });
    const o = $("#sp-own-places"); if (o) o.oninput = () => { flow.own_places = o.value.slice(0, OF.LIM.ownPlaces); saved(); };
    main.querySelectorAll("[data-pf]").forEach(b => b.onclick = () => { const v = b.dataset.pf === "true"; flow.portfolio.has = flow.portfolio.has === v ? null : v; changed(); const n = main.querySelector(`[data-pf="${v}"]`); if (n) n.focus(); });
    main.querySelectorAll("[data-host]").forEach(b => b.onclick = () => { const id = b.dataset.host; flow.portfolio.host = flow.portfolio.host === id ? null : id; changed(); const n = main.querySelector(`[data-host="${CSS.escape(id)}"]`); if (n) n.focus(); });
    const nt = $("#sp-pf-note"); if (nt) nt.oninput = () => { flow.portfolio.note = nt.value.slice(0, OF.LIM.note); saved(); };
  }
  // every role of the fields `F` once, with its field (the role's group, as the atlas checks a class) and its label
  function roleIndex(F, ix) {
    const roles = [], seen = new Set();
    for (const f of F) for (const r of f.roles) if (!seen.has(r.id)) { seen.add(r.id); const g = (ix.roles[r.id] || {}).group || f.id; const l0 = (ix.roles[r.id] || {}).label0; roles.push({ id: r.id, label: r.label, alias: l0 && l0 !== r.label ? l0 : "", field: g, fieldLabel: ((ix.groups.find(x => x.id === g) || {}).label) || f.label }); }
    return roles;
  }
  // the one role search (web/rolesearch.js) on a screen, in `el`: by name at once, and by the titles of the roles'
  // postings (Find jobs' file, through the same client; asked only when the names leave places). Recommended for you,
  // the open flow and the start screen draw it; each passes its roles, its picks and what a pick does.
  const roleTitles = q => jobsSearch().load().then(() => jobsSearch().titles(q));
  const roleSearch = (el, opts) => RoleSearch.mount(el, { titles: roleTitles, fromTitle: Copy.map.flow.aim.fromTitle, ...opts });

  async function startScreen(map, out) {
    const S = Copy.map.flow, MC = Copy.map, here = () => Routes.parseRoute(location.hash).parts[1] === "start" && Routes.parseRoute(location.hash).name === "map";
    const [ix, kit] = await Promise.all([Atlas.index(), buildKit()]);
    if (!here()) return;
    const roles = roleIndex(treeRoles(ix), ix);
    const roleOf = id => roles.find(r => r.id === id) || { id, label: (ix.roles[id] || {}).label || id, field: (ix.roles[id] || {}).group || null, fieldLabel: "" };
    const flow = flowOf();
    const fixed = byHandMap(map);
    if (map && (fixed || !flow.roles.length)) flow.roles = mapRoles(map).slice(0, 4);
    const save = () => store.set(FLOW_KEY, flow);
    save();
    const s = { q: "", err: "", band: null, bandFor: null, busy: false, msg: "", change: false };
    const stepNow = () => { const p = Routes.OpenFlow.step(Routes.parseRoute(location.hash).parts[2]); return START_STEPS.includes(p) ? p : "aim"; };
    if (Routes.parseRoute(location.hash).parts[2] === "accounts") history.replaceState(null, "", location.pathname + location.search + "#/map/start/share");   // the old step's address
    const fieldNow = () => flow.roles[0] ? roleOf(flow.roles[0]).field : null;
    const go = step => { history.pushState(null, "", location.pathname + location.search + "#/map/start/" + step); s.err = ""; s.msg = ""; draw(); window.scrollTo(0, 0); };
    const canGo = step => step === "aim" || ((flow.roles.length > 0) && (step === "bring" || !!state.resume));
    // what a held Next waits for, said beside it (the open form's lines)
    const NEED = { aim: Copy.map.open.roles.noRole, bring: Copy.map.open.resume.noResume, tech: Copy.map.open.noTech };
    const frame = (step, inner, nextOk = true, nextLabel = S.next) => stepFrame({ steps: START_STEPS, step, inner, nextOk, need: NEED[step] || "", nextLabel, err: s.err ? esc(s.err) : "", foot: out, wide: step === "pick", noNext: step === "pick" });
    const draw = () => {
      if (!here()) return;
      let step = stepNow();
      if (!canGo(step)) { step = flow.roles.length ? "bring" : "aim"; history.replaceState(null, "", location.pathname + location.search + "#/map/start/" + step); }
      crumbs([[S.heading, null]]); showAside(null);
      const html = ({ aim: aimHtml, bring: bringHtml, tech: techHtml, tools: toolsHtml, share: shareHtml, pick: pickHtml })[step]();
      page(html, true);
      main.firstElementChild.classList.add("roomy", "sp-page");
      const o = $("#map-out"); if (o) o.onclick = async () => { await signOutAll(); location.hash = "#/skills"; };
      const back = $("#sp-back"); if (back) back.onclick = () => go(START_STEPS[START_STEPS.indexOf(step) - 1]);
      const nx = $("#sp-go"); if (nx) nx.onclick = () => { if (step === "bring" && !state.resume) { s.err = S.bring.noResume; draw(); return; } go(START_STEPS[START_STEPS.indexOf(step) + 1]); };
      ({ aim: wireAim, bring: wireBring, tech: wireTech, tools: wireTools, share: wireShare, pick: wirePick })[step]();
    };

    // ---------- a. the roles ----------
    const field0 = () => flow.roles.length ? roleOf(flow.roles[0]).field : null;
    const chip = id => `<span class="chip on sp-role">${esc(roleOf(id).label)}${fixed ? "" : `<button type="button" data-drop="${esc(id)}" aria-label="${esc(fill(S.aim.remove, { role: roleOf(id).label }))}">×</button>`}</span>`;
    function aimHtml() {
      const A = S.aim;
      if (fixed) return frame("aim", `<h1>${esc(A.title)}</h1><p class="sp-hint">${esc(A.fixed)}</p><div class="sp-picked">${flow.roles.map(chip).join("")}</div>`);
      const hearted = hearts().filter(id => roles.some(r => r.id === id) && !flow.roles.includes(id));
      const f0 = field0();
      const quick = hearted.length ? `<p class="sp-or">${esc(A.hearted)}</p><div class="sp-quick">${hearted.map(id => { const r = roleOf(id), off = (f0 && r.field !== f0) || flow.roles.length >= 4; return `<button type="button" class="chip" data-add="${esc(id)}"${off ? " disabled" : ""}>${esc(r.label)}</button>`; }).join("")}</div>` : "";
      // a seam: the person's saved jobs join the quick picks here once a saved-jobs store exists (PLAN.md, Later)
      return frame("aim", `<h1>${esc(A.title)}</h1><p class="sp-hint">${esc(A.lead)}</p>
        <div class="sp-ta" id="sp-search"></div>
        <div class="sp-picked">${flow.roles.map(chip).join("")}</div>${flow.roles.length >= 4 ? `<p class="small muted">${esc(A.full)}</p>` : ""}${quick}`, flow.roles.length > 0);
    }
    function add(id) {
      const r = roleOf(id), f0 = field0();
      if (flow.roles.includes(id) || flow.roles.length >= 4) return;
      if (f0 && r.field !== f0) { s.err = fill(S.aim.otherField, { field: roleOf(flow.roles[0]).fieldLabel }); draw(); return; }
      flow.roles.push(id); save(); s.q = ""; s.err = ""; s.band = null; store.set(OPTS_KEY, null); draw();
      const i = $("#sp-q"); if (i) i.focus();
    }
    function wireAim() {
      // the role search (web/rolesearch.js): every field's roles, another field's shown but not pickable, with why
      const A = S.aim, box = $("#sp-search");
      if (box) roleSearch(box, { id: "sp-q", roles, picked: () => flow.roles, value: s.q, placeholder: A.search, label: A.searchLabel, none: A.none, full: flow.roles.length >= 4,
        disabled: r => { const f0 = field0(); return f0 && r.field !== f0 ? fill(A.otherField, { field: roleOf(flow.roles[0]).fieldLabel }) : null; },
        onInput: q => { s.q = q; }, onPick: add });
      main.querySelectorAll(".sp-quick [data-add]").forEach(b => b.onclick = () => add(b.dataset.add));
      main.querySelectorAll("[data-drop]").forEach(b => b.onclick = () => { flow.roles = flow.roles.filter(x => x !== b.dataset.drop); save(); s.band = null; store.set(OPTS_KEY, null); draw(); });
    }

    // ---------- b. what you bring ----------
    const extrasClip = () => Quests.clipExtras(startExtras.map(x => x.text));
    function bringHtml() {
      const B = S.bring, r = state.resume, first = flow.roles[0] ? roleOf(flow.roles[0]) : null;
      const band = s.band && s.bandFor === (r ? r.text.length + ":" + flow.roles[0] : null) ? `<p class="sp-band">${fill(esc(B.band), { band: `<b>${esc(s.band)}</b>`, role: esc(first ? first.label : "") })}</p>` : "";
      const resume = r && !s.change ? `<p class="sp-file"><span>${esc(onFileLine(B.onFile, r))}</span> <button type="button" class="linkish link" id="sp-change">${esc(B.replace)}</button></p>${resumeCutHtml(r)}`
        : resumeForm();
      const ex = extrasClip();
      const extras = `<section class="sp-more"><h2>${esc(B.more)}</h2><p class="small muted">${esc(B.moreLead)}</p>
        <p><button type="button" class="btn" id="sp-xpick">${esc(B.choose)}</button><input type="file" id="sp-xfile" accept=".pdf,.docx,.txt,.md" multiple hidden tabindex="-1"></p>
        <ul class="sp-xlist">${startExtras.map((x, i) => `<li>${esc(fill(B.added, { name: x.name, chars: fmt(x.text.length) }))} <button type="button" class="linkish link" data-xdrop="${i}">${esc(B.drop)}</button></li>`).join("")}</ul>
        <p class="small sp-xstatus" id="sp-xstatus" aria-live="polite">${ex.cut ? esc(fill(B.cut, { cap: fmt(Quests.LIMITS.extras) })) : ""}</p></section>`;
      return frame("bring", `<h1>${esc(B.title)}</h1><h2 class="sp-sub">${esc(B.resume)}</h2>${band}${resume}${extras}`, !!state.resume);
    }
    async function readBand() {
      const r = state.resume, rid = flow.roles[0]; if (!r || !rid) return;
      const key = r.text.length + ":" + rid; if (s.bandFor === key) return;
      try {
        if (map && map.read && map.read.band_label && mapRoles(map)[0] === rid) s.band = map.read.band_label;
        else {
          const R = await Atlas.role(rid); const { M, bands, group } = await Atlas.matcher(R);
          const fit = M.match(r.text, { jobs: R.jobs, familyJobs: R.jobs, label: R.role.label }, { ladder: R.role.ladder });
          s.band = (CM.bands || {})[Matcher.bandOf(fit.overall, bands, group)] || null;
        }
        s.bandFor = key;
        if (here() && stepNow() === "bring" && s.band) draw();
      } catch (e) { console.error(e); }
    }
    function wireBring() {
      if ($("#drop")) wireResumeForm(() => { s.change = false; s.band = null; s.bandFor = null; store.set(OPTS_KEY, null); draw(); });
      const ch = $("#sp-change"); if (ch) ch.onclick = () => { s.change = true; draw(); };
      const pick = $("#sp-xpick"), input = $("#sp-xfile"), st = $("#sp-xstatus");
      pick.onclick = () => input.click();
      input.onchange = async () => {
        for (const f of [...input.files]) {
          st.textContent = fill(S.bring.reading, { name: f.name });
          try { const t = (await fileText(f)).trim(); if (t) { startExtras.push({ name: f.name, text: t }); keepExtras(); } else throw new Error("empty"); }
          catch (e) { console.error(e); st.textContent = fill(S.bring.cantRead, { name: f.name }); return; }
        }
        draw();
      };
      main.querySelectorAll("[data-xdrop]").forEach(b => b.onclick = () => { startExtras.splice(+b.dataset.xdrop, 1); keepExtras(); draw(); });
      readBand();
    }

    // ---------- c to e: how technical, the tools, where the work shows (shared with the open form) ----------
    const techHtml = () => frame("tech", techStep(flow), !!flow.tech);
    const wireTech = () => wireTechStep(flow, () => { save(); store.set(OPTS_KEY, null); go("tools"); });
    const toolsHtml = () => frame("tools", toolsStep(flow, kit, fieldNow(), flow.roles[0] ? roleOf(flow.roles[0]).fieldLabel : ""));
    const wireTools = () => wireToolsStep(flow, () => { save(); store.set(OPTS_KEY, null); }, () => { save(); store.set(OPTS_KEY, null); draw(); });
    const shareHtml = () => frame("share", shareStep(flow, kit, fieldNow()));
    const wireShare = () => wireShareStep(flow, kit, fieldNow(), () => { save(); store.set(OPTS_KEY, null); }, () => { save(); store.set(OPTS_KEY, null); draw(); });

    // ---------- f. the three side projects ----------
    const nodeOf = id => { const t = (map && map.tree) || {}; return [...(t.nodes || []), ...(t.behaviours || [])].find(n => n.id === id) || null; };
    const optionChip = id => { const n = nodeOf(id) || { name: id, state: "must build" }; return `<span class="chip q-skill" title="${esc(MC.states[n.state] || n.state)}"><span class="sdot ${stCls(n.state)}" aria-hidden="true"></span>${esc(n.name || id)}</span>`; };
    function pickHtml() {
      const P = S.pick, o = store.get(OPTS_KEY);
      const projects = o && Array.isArray(o.projects) ? o.projects : [];
      let inner = `<h1>${esc(P.title)}</h1>`;
      if (s.busy) inner += `<div class="wait sp-wait" role="status"><b>${esc(s.msg)}</b><p class="small muted">${esc(P.writingNote)}</p></div>`;
      else if (projects.length) {
        inner += `<p class="sp-hint">${esc(P.lead)}</p><div class="sp-choices">${projects.map(p => {
          const kind = Quests.kindOf(kit, p.build_with.kind) || { label: p.build_with.kind }, place = kit.places.find(x => x.id === p.live_on.place) || { label: p.live_on.place };
          const tools = (p.build_with.tools || p.build_with.examples.map(name => ({ name }))).map(t => `${esc(t.name)}${t.own ? ` (${esc(MC.open.projects.yours)})` : t.free ? ` (${esc(t.free)})` : ""}`).join(", ");
          return `<article class="sp-choice" data-project="${esc(p.id)}"><h2>${esc(p.title)}</h2><p class="q-ship"><b>${esc(MC.youShip)}</b>${esc(p.ship)}</p>
            <div class="q-chips">${p.atlas_skills.map(optionChip).join("")}</div>
            <dl class="sp-recipe"><div><dt>${esc(P.buildWith)}</dt><dd>${esc(kind.label)}<small>${tools}</small></dd></div><div><dt>${esc(P.liveOn)}</dt><dd>${esc(place.label)}</dd></div></dl>
            <p><button type="button" class="btn primary" data-pick="${esc(p.id)}">${esc(P.choose)}</button></p></article>`;
        }).join("")}</div>
        <p class="sp-again"><button type="button" class="btn" id="sp-more">${esc(P.more)}</button>${o.left != null ? ` <span class="small muted">${esc(fill(P.left, { left: o.left }))}</span>` : ""}</p>`;
      }
      if (s.msg && !s.busy) inner += `<p class="sp-err" role="alert">${esc(s.msg)}</p>${projects.length ? "" : `<p><button type="button" class="btn primary" id="sp-more">${esc(P.more)}</button></p>`}`;
      return frame("pick", inner);
    }
    const post = async (url, sess, payload) => { try { return await fetch(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${sess.access_token}` }, body: JSON.stringify(payload) }); } catch (e) { console.error(e); return null; } };
    async function writeProjects() {
      const P = S.pick;
      if (!state.resume) { s.msg = P.noResume; draw(); return; }
      if (!flow.roles.length) { s.msg = P.noRoles; draw(); return; }
      const sess = await Auth.session(); if (!sess) { toHash(signinHref()); return; }
      s.busy = true; s.msg = "";
      // the tree first: no map yet, or a self-serve map whose roles changed (POST /api/tree, unchanged)
      const same = map && mapRoles(map).join(",") === flow.roles.join(",");
      if (!map || (!fixed && !same)) {
        s.msg = P.building; draw();
        const r = await post("api/tree", sess, { text: sentText(state.resume.text), roles: flow.roles, campus: (campusGate().campus || {}).label || undefined });
        if (!here()) return;
        if (!r || !r.ok) { s.busy = false; s.msg = r && r.status === 409 ? P.byHand : r && r.status === 401 ? P.signedOut : P.failed; draw(); return; }
        mapHeld = null;
        try { map = await Auth.readMap(sess); if (map) mapHeld = { uid: sess.uid, map }; } catch (e) { console.error(e); }
        if (!here()) return;
        if (!map) { s.busy = false; s.msg = P.failed; draw(); return; }
      }
      s.msg = P.writing; draw();
      const r = await post("api/quests", sess, { mode: "write", text: sentText(state.resume.text), extras: extrasClip().text, answers: Routes.OpenFlow.answers(flow, kit, fieldNow()) });
      let j = null; try { j = r ? await r.json() : null; } catch { j = null; }
      if (!here()) return;
      s.busy = false;
      if (r && r.ok && j && Array.isArray(j.projects)) { store.set(OPTS_KEY, { projects: j.projects, left: j.left, date: todayIso() }); s.msg = ""; }
      else s.msg = !r ? P.failed : r.status === 429 ? fill(P.capped, { cap: (j && j.cap) || Quests.CAP }) : r.status === 422 ? P.noValid : r.status === 401 ? P.signedOut : P.failed;
      draw();
    }
    async function pickProject(id) {
      const P = S.pick, sess = await Auth.session(); if (!sess) { toHash(signinHref()); return; }
      main.querySelectorAll("[data-pick]").forEach(b => { b.disabled = true; if (b.dataset.pick === id) b.textContent = P.picking; });
      const r = await post("api/quests", sess, { mode: "pick", id });
      let j = null; try { j = r ? await r.json() : null; } catch { j = null; }
      if (!here()) return;
      if (r && r.ok && j && j.card) {
        mapHeld = null; mapUi = null; store.set(OPTS_KEY, null); startExtras = []; keepExtras();
        const h = `#/map/quests?q=${encodeURIComponent(j.card)}`;
        toHash(h); if (location.hash === h) route();
        return;
      }
      if (r && r.status === 410) store.set(OPTS_KEY, null);
      s.msg = !r ? P.failed : r.status === 410 ? P.expired : r.status === 409 ? P.full : r.status === 401 ? P.signedOut : P.failed;
      draw();
    }
    function wirePick() {
      const o = store.get(OPTS_KEY);
      main.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => pickProject(b.dataset.pick));
      const more = $("#sp-more"); if (more) more.onclick = () => { store.set(OPTS_KEY, null); writeProjects(); };
      if (!s.busy && !s.msg && !(o && Array.isArray(o.projects) && o.projects.length)) writeProjects();
    }
    draw();
  }

  // ---------- 1b''. The map screen (the pure parts are web/map.js), two pages since 2026-11-10 ----------
  // #/map/quests (the default; #/map and the old #/map?tab=tree come here or to the tree): one quest at a time in the
  // now card, which opens in place; the slim path (a line of numbered dots per level, nothing gated); up next. Its
  // controls are the person's own: Start, Mark shipped (with the link to the live thing), Skip with Undo, written to
  // maps/<uid>/feedback/<card>.json (web/auth.js), and they count at once (MapModel.worlds). #/map/tree: the legend
  // bar with How you work at its right end, Tree · List (the trunk and branches, or the read in words), the node
  // panel in the aside. No time estimate shows anywhere (the owner, 2026-11-10: the estimates are not verified). The
  // map file is the truth for the owner's marks (shipped, declined); the screen never rewrites it. Print draws the
  // one-page sheet (@media print).
  let mapUi = null;   // { map, M (the index as map.js reads it), tree, page, view, mine, now, open, shipping, skipped, … }
  const SVG_NS = "http://www.w3.org/2000/svg";
  const stCls = s => ({ "shows": "st-shows", "shows in other words": "st-other", "must evidence better": "st-half", "must build": "st-build" })[s] || "st-build";
  const lookCls = n => n.shipped ? "st-built" : stCls(n.state);
  const lookWords = n => n.shipped ? n.shipped.label : Copy.map.states[n.state] || n.state;
  const sdot = n => `<span class="sdot ${lookCls(n)}" aria-hidden="true"></span>`;
  const diamond = `<svg class="mk-p" width="9" height="9" viewBox="0 0 8 8" aria-hidden="true"><path d="M4 0 8 4 4 8 0 4Z"/></svg>`;
  const chevron = `<svg class="mk-s" width="11" height="8" viewBox="0 0 11 8" aria-hidden="true"><path d="M1.5 6.5 5.5 2.5 9.5 6.5"/></svg>`;
  const hostOf = url => { try { return new URL(url).host.replace(/^www\./, ""); } catch { return String(url || ""); } };
  const todayIso = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const safeUrl = u => /^https?:\/\//i.test(String(u || "")) ? String(u) : "#";
  function svgEl(tag, attrs, parent, text) {
    const e = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  // a name on at most two lines, cut at the space nearest the middle
  function wrap2(s) {
    if (s.length <= 24) return [s];
    let best = -1;
    for (let i = 0; i < s.length; i++) if (s[i] === " " && (best < 0 || Math.abs(i - s.length / 2) < Math.abs(best - s.length / 2))) best = i;
    return best < 0 ? [s] : [s.slice(0, best), s.slice(best + 1)];
  }
  const onMap = () => Routes.parseRoute(location.hash).name === "map" && mapUi && $("#map-body");
  const mapWorlds = () => MapModel.worlds(mapUi.map, mapUi.mine);
  const roleLabel = id => ((mapUi.tree.roles.find(r => r.id === id) || {}).label) || id;
  const trackLabel = id => { const t = (mapUi.map.tracks || []).find(x => x.id === id); return t ? t.label : ""; };
  const levelWords = w => w.label ? `${w.head} · ${w.label}` : w.head;
  const questHref = id => `#/map/quests?q=${encodeURIComponent(id)}`;
  // the quest the now card shows goes in the address (replaced, so Back leaves the map as it came)
  const keepNow = id => { const p = new URLSearchParams(Routes.parseRoute(location.hash).search); p.set("q", id); history.replaceState(null, "", location.pathname + location.search + "#/map/quests?" + p); };
  // the steps ticked on a card, kept in this browser only (a convenience; nothing goes up)
  const stepsKey = id => "map.steps." + id;
  const ticksOf = id => { try { const v = JSON.parse(localStorage.getItem(stepsKey(id))); return Array.isArray(v) ? v : []; } catch { return []; } };
  const keepTicks = (id, v) => { try { localStorage.setItem(stepsKey(id), JSON.stringify(v)); } catch { } accountChanged("steps"); };

  // The person's own marks, one feedback file per card, read once per page load and kept beside the map (mapHeld)
  async function readMine(map) {
    const s = await Auth.session(); if (!s) return {};
    const out = {};
    await Promise.all((map.cards || []).map(c => Auth.readFeedback(s, c.id).then(o => { if (o) out[c.id] = o; }).catch(e => console.error(e))));
    return out;
  }

  // `anon`: the open tree (openScreen): the Skill tree page alone, no quest page, no sign-out, and above the tree the
  // slot the projects (or the line that they are being written) and the booking card fill (drawOpenNext), so they
  // are the first thing after the last step (2026-11-12); on the Quests page the slot (the booking card) follows it
  function drawMap(map, ix, out, anon) {
    const MC = Copy.map, st = map.student || {}, role = (map.role || {}).label || "", company = (map.company || {}).name || "";
    const M = ix ? { skillById: ix.skillById, edges: ix.M.edges, clusters: ix.M.clusters, reads: (s, keys) => textOf(ix.M.meta.kinds).reads(s, keys) } : {};
    const R0 = Routes.parseRoute(location.hash), sub = R0.parts[1] === "tree" ? "tree" : "quests";
    const held = mapHeld && mapHeld.map === map ? mapHeld : null;
    if (held && !held.mine) held.mine = {};
    mapUi = { map, M, page: sub, view: R0.query.view === "list" ? "list" : "tree", anon: !!anon, mine: anon ? (openHeld.mine ||= {}) : held ? held.mine : {}, now: R0.query.q || null, open: !!R0.query.q, shipping: null, draft: "", linkErr: false, saveErr: null, busy: false, skipped: null, panel: null, catalog: null, why: {}, lines: {} };
    mapUi.tree = MapModel.classTree(map, mapUi.mine);
    crumbs([[MC.nav[sub], null]]);   // Build skills / Quests, or Build skills / Skill tree
    const name = st.name_on_page;
    const h1 = sub === "tree" ? (name ? fill(MC.treeTitle, { name }) : MC.treeHeading) : (name ? fill(MC.questsTitle, { name }) : MC.questsHeading);
    const lead = sub === "tree" ? (role ? fill(mapUi.tree.roles.length > 1 ? MC.treeSub : MC.treeSubOne, { role }) : "") : (role ? (company ? fill(MC.roleAt, { role, company }) : role + ".") : "");
    page(`<div class="map-head"><h1>${esc(h1)}</h1>${lead ? `<p class="map-lead">${esc(lead)}</p>` : ""}</div>
      <nav class="mapnav" aria-label="${esc(MC.navAria)}">${(anon && !(map.cards || []).length ? [] : ["quests", "tree"]).map(p => `<a href="#/map/${p}"${p === sub ? ` class="on" aria-current="page"` : ""}>${esc(MC.nav[p])}</a>`).join("")}<span class="sp"></span><span class="map-top">${questsOn() && !anon && sub === "quests" ? `<a class="btn primary map-start" href="#/map/start">${esc(MC.startSide)}</a>` : ""}<button type="button" class="btn sm map-print-btn" id="map-print">${esc(MC.print)}</button></span></nav>
      ${anon && sub === "tree" ? `<div id="open-next"></div>` : ""}<div id="map-body"></div>
      ${anon && sub !== "tree" ? `<div id="open-next"></div>` : ""}${anon ? `<p class="small muted map-only"><button type="button" class="linkish link" id="open-forget">${esc(MC.open.forget)}</button></p>` : `<p class="small muted map-only">${esc(MC.only)} ${out}</p>`}
      ${treeOn() && selfServe(map) ? `<p class="small muted map-self">${esc(fill(MC.tree.self, { date: MapModel.dateWords(map.published) }))} <a href="#/map?build=1">${esc(MC.tree.again)}</a></p>` : ""}
      <div id="map-print-sheet"></div>`);
    main.firstElementChild.classList.add("wide", "map-page");
    $("#map-print").onclick = () => window.print();
    const forget = $("#open-forget"); if (forget) forget.onclick = () => { openHeld = null; store.set(OPEN_KEY, null); store.set(OPEN_FLOW_KEY, null); forgetExtras(); mapUi = null; route(); };
    drawBody();
    if (held && !held.mineRead) {
      held.mineRead = true;
      readMine(map).then(mine => { for (const k in mine) if (!(k in held.mine)) held.mine[k] = mine[k]; if (onMap() && mapUi.map === map) { mapUi.tree = MapModel.classTree(map, mapUi.mine); drawBody(); } });
    }
  }
  function drawBody() {
    if (!onMap()) return;
    if (mapUi.page === "tree") drawTreePage(); else drawQuests();
    const sheet = $("#map-print-sheet"); if (sheet) sheet.innerHTML = printSheet();
  }

  // ---------- the Quests page: the now card, the slim path, up next ----------
  function drawQuests() {
    const MC = Copy.map, W = mapWorlds(), body = $("#map-body");
    const m = MapModel.nowQuest(W, mapUi.now);
    if (!m) {
      // a self-serve map with no story card has no quest yet; with the flag on, the box offers a side project
      body.innerHTML = questsOn() && !mapUi.anon ? `<section class="q-empty" id="q-empty"><p>${esc(MC.emptySide)}</p><p><a class="btn primary" href="#/map/start">${esc(MC.startSide)}</a></p><p><a href="#/map/tree">${esc(MC.emptyTree)}</a></p></section>`
        : `<section class="q-empty" id="q-empty"><p>${esc(MC.empty)}</p><p><a href="#/map/tree">${esc(MC.emptyTree)}</a></p></section>`;
      return;
    }
    mapUi.now = m.id;
    const w = MapModel.missionOf(W, m.id).world;
    const sk = mapUi.skipped && MapModel.cardsById(mapUi.map)[mapUi.skipped];
    const note = sk ? `<p class="q-note" aria-live="polite">${esc(fill(MC.skippedNote, { title: sk.title }))} <button type="button" class="linkish link" data-undo>${esc(MC.undo)}</button></p>` : "";
    body.innerHTML = note + nowCard(m, w, W) + `<div class="q-below">${pathHtml(W, m.id)}${upNextHtml(W, m.id)}</div>`;
    wireQuests(m, W);
  }
  function skillChip(id) {
    const s = MapModel.skillInfo(mapUi.map, mapUi.M, id, mapUi.mine);
    return `<span class="chip q-skill" title="${esc(lookWords(s))}">${sdot(s)}${esc(s.name)}</span>`;
  }
  function nowCard(m, w, W) {
    const MC = Copy.map, K = MC.card, c = m.card, st = m.state, story = MapModel.storyOf(c);
    const open = mapUi.open || st === "started" || mapUi.shipping === c.id;
    const one = MapModel.shipLine(c.ship);
    const tag = (st === "open" ? "" : `<span class="q-tag q-${st}">${esc(MC.questStates[st])}</span>`) + (c.kind === "side_project" ? `<span class="small muted q-by">${esc(MC.sideTag)}</span>` : "");
    let h = `<article class="q-now q-${st}${open ? " open" : ""}" aria-label="${esc(MC.nowAria)}" data-card="${esc(c.id)}">
      <div class="q-top"><span class="eyebrow">${esc(fill(MC.now, { level: levelWords(w) }))}</span>${tag}</div>
      <h2>${esc(c.title)}</h2>
      ${one ? `<p class="q-ship"><b>${esc(MC.youShip)}</b>${esc(one)}</p>` : ""}
      ${(c.atlas_skills || []).length ? `<div class="q-chips">${c.atlas_skills.slice(0, 3).map(skillChip).join("")}</div>` : ""}`;
    if (st === "shipped") {
      const when = m.shippedOn ? fill(MC.shippedOn, { date: MapModel.dateWords(m.shippedOn) }) : "";
      h += `<p class="q-live">${m.link ? `${esc(MC.liveAt)} <a href="${esc(safeUrl(m.link))}" target="_blank" rel="noopener">${esc(m.link.replace(/^https?:\/\//, ""))}</a> · ` : ""}${esc(when)}</p>`;
    }
    if (open) h += openedHtml(m, story, one);
    h += actionsHtml(m, W, open);
    return h + `</article>`;
  }
  // the opened quest: the full ship text when the line cut it; the new optional fields when the card has them (steps,
  // prompt, build_with, live_on); a story card's working parts; then one closed "Why this quest"
  function openedHtml(m, story, one) {
    const MC = Copy.map, K = MC.card, S = K.story, c = m.card, map = mapUi.map, company = (map.company || {}).name || "";
    const full = String(c.ship || "").trim();
    let h = `<div class="q-open">`;
    if (full && full !== one) h += `<p class="q-full">${esc(full)}</p>`;
    if (story) {
      h += `<div class="q-line"><p class="k">${esc(S.lineToday)}</p><q>${esc(story.line)}</q><p class="k">${esc(fill(S.todayState, { state: (MC.states[story.state] || story.state).toLowerCase() }))}</p></div>`;
      if (story.slots.length) h += `<section class="q-sect"><h3>${esc(S.shows)}</h3><ul class="slots">${story.slots.map(x => `<li><b>${esc(S.slots[x.key] || x.key)}</b> ${esc(x.items.join(", "))}</li>`).join("")}</ul></section>`;
      h += `<section class="q-sect q-try"><h3>${esc(S.tryIt)}</h3><p class="small muted">${esc(S.tryHint)}</p><textarea id="story-line" maxlength="400" aria-label="${esc(S.tryAria)}" placeholder="${esc(S.tryPlaceholder)}">${esc(mapUi.lines[c.id] || "")}</textarea><p class="story-read" id="story-read" aria-live="polite"></p></section>`;
    }
    if (Array.isArray(c.steps) && c.steps.length) {
      const t = ticksOf(c.id);
      h += `<section class="q-sect"><h3>${esc(K.steps)}</h3><ul class="q-checks">${c.steps.map((x, i) => `<li><label class="${t[i] ? "done" : ""}"><input type="checkbox" data-step="${i}"${t[i] ? " checked" : ""}><span>${esc(x)}</span></label></li>`).join("")}</ul></section>`;
    }
    const tools = (head, xs) => Array.isArray(xs) && xs.length ? `<section class="q-sect"><h3>${esc(head)}</h3><ul class="q-tools">${xs.map(x => `<li><b>${esc(x.name || "")}</b>${x.note ? ` <span class="muted">${esc(x.note)}</span>` : ""}</li>`).join("")}</ul></section>` : "";
    h += tools(K.buildWith, c.build_with) + tools(K.liveOn, c.live_on);
    if (typeof c.prompt === "string" && c.prompt) h += `<section class="q-sect"><h3>${esc(story ? S.practice : K.prompt)}</h3><pre class="prompt" id="q-prompt">${esc(c.prompt)}</pre><p class="q-copy"><button type="button" class="btn" id="q-copy">${esc(story ? S.copy : K.copy)}</button><span class="small muted" id="q-copied"></span></p></section>`;
    // the why, folded: each line cut to its first sentence, with its quote; then what the card cites
    const first = MapModel.firstSentence;
    const rows = [];
    if (story && (story.reads_as || story.what)) { const field = ((map.role_class || {}).label || "").replace(/ roles$/, ""); rows.push([field ? fill(S.means, { field }) : S.meansPlain, esc(first(story.reads_as || story.what))]); }
    if (c.why_role && c.why_role.text) rows.push([K.whyRole, esc(first(c.why_role.text)) + (c.why_role.posting_quote ? ` <q>${esc(c.why_role.posting_quote)}</q>` : "")]);
    if (c.why_company && c.why_company.text) rows.push([company || K.whyCompany, esc(first(c.why_company.text)) + (c.why_company.url ? ` <a href="${esc(safeUrl(c.why_company.url))}" target="_blank" rel="noopener">${esc(hostOf(c.why_company.url))}</a>` : "")]);
    if (c.why_person && c.why_person.text) rows.push([K.whyYou, esc(first(c.why_person.text)) + (c.why_person.profile_quote && !story ? ` <q>${esc(c.why_person.profile_quote)}</q>` : "")]);
    if ((c.classes || []).length) rows.push([K.classes, `<span id="map-classes">${classList(c)}</span>`]);
    if (c.users) rows.push([K.users, esc(c.users)]);
    if (story) rows.push([K.sources, `<a href="#/role/${esc((map.role || {}).id || "")}">${esc(fill(S.fromAtlas, { role: (map.role || {}).label || "" }))}</a>`]);
    else if ((c.sources || []).length) rows.push([K.sources, `<ul class="src">${c.sources.map(s => `<li><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.title)}</a>${s.read ? ` <span class="subtle">· ${esc(fill(K.read, { date: MapModel.dateWords(s.read) }))}</span>` : ""}</li>`).join("")}</ul>`]);
    if (rows.length) h += `<details class="q-why" id="q-why"${mapUi.why[c.id] ? " open" : ""}><summary>${esc(K.why)}</summary><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl></details>`;
    return h + `</div>`;
  }
  function actionsHtml(m, W, open) {
    const MC = Copy.map, c = m.card, st = m.state, next = MapModel.upNext(W, m.id, 1)[0];
    const busy = mapUi.busy ? " disabled" : "";
    const err = mapUi.saveErr === c.id ? `<p class="small q-err" role="alert">${esc(MC.saveFailed)}</p>` : "";
    const fold = st === "started" ? "" : `<button type="button" class="linkish link" data-act="fold">${esc(open ? MC.hide : MC.details)}</button>`;
    const nextBtn = cls => next ? `<button type="button" class="btn${cls}" data-q="${esc(next.id)}">${esc(MC.nextQuest)}</button>` : "";
    if (mapUi.shipping === c.id) {
      return `<form class="q-shipform" id="q-ship" novalidate><label for="q-link">${esc(m.kind === "story" ? MC.linkStory : MC.linkLabel)}</label>
        <div class="r"><input id="q-link" type="url" inputmode="url" autocomplete="url" maxlength="500" placeholder="${esc(MC.linkHint)}" value="${esc(mapUi.draft)}"${mapUi.linkErr ? ` aria-invalid="true" aria-describedby="q-linkerr"` : ""}>
        <button class="btn primary" type="submit"${busy}>${esc(mapUi.busy ? MC.saving : MC.markShipped)}</button><button type="button" class="linkish link" data-act="notyet">${esc(MC.notYet)}</button></div>
        ${mapUi.linkErr ? `<p class="small q-err" id="q-linkerr">${esc(MC.linkBad)}</p>` : ""}${err}</form>`;
    }
    let a;
    if (m.locked) a = nextBtn(" primary") + fold;
    else if (st === "open") a = `<button type="button" class="btn primary lg" data-act="start"${busy}>${esc(MC.start)}</button><button type="button" class="linkish link" data-act="skip"${busy}>${esc(MC.skip)}</button>${fold}`;
    else if (st === "started") a = `<button type="button" class="btn primary lg" data-act="ship"${busy}>${esc(MC.markShipped)}</button><button type="button" class="linkish link" data-act="skip"${busy}>${esc(MC.skip)}</button>`;
    else if (st === "shipped") a = nextBtn(" primary") + fold + `<button type="button" class="linkish link" data-act="unship"${busy}>${esc(MC.notShipped)}</button>`;
    else a = `<button type="button" class="btn primary" data-act="back"${busy}>${esc(MC.bringBack)}</button>${nextBtn("")}`;
    return `<div class="q-actions">${a}</div>${err}`;
  }
  function pathHtml(W, nowId) {
    const MC = Copy.map;
    return `<nav class="q-path" aria-label="${esc(MC.pathAria)}">${W.worlds.map(w => `<div class="lvl">
      <div class="lvl-name"><span class="nm">${w.optional || w.side ? "" : `<i>${esc(String(w.num))}</i>`}${esc(w.optional || w.side ? levelWords(w) : w.label)}</span></div>
      <div class="line${w.optional ? " reach" : ""}${w.missions.length < 3 ? " few" : ""}">${w.missions.map(m => `<button type="button" class="dot q-${m.state}${m.id === nowId ? " cur" : ""}${m.kind === "story" ? " story" : ""}" data-q="${esc(m.id)}" title="${esc(m.card.title)}" aria-label="${esc(m.card.title + ". " + MC.questStates[m.state] + ".")}"${m.id === nowId ? ` aria-current="step"` : ""}>${m.state === "shipped" ? `<span aria-hidden="true">✓</span>` : m.i}</button>`).join("")}</div>
    </div>`).join("")}</nav>`;
  }
  function upNextHtml(W, nowId) {
    const MC = Copy.map, next = MapModel.upNext(W, nowId, 3);
    return `<section class="q-next"><h3>${esc(MC.upNext)}</h3>${next.length ? `<ul>${next.map(m => `<li><button type="button" data-q="${esc(m.id)}">${esc(m.card.title)}</button></li>`).join("")}</ul>` : `<p class="small muted">${esc(MC.allDone)}</p>`}</section>`;
  }
  function wireQuests(m, W) {
    const body = $("#map-body"), c = m.card, story = MapModel.storyOf(c);
    const go = id => { mapUi.now = id; mapUi.open = false; mapUi.shipping = null; mapUi.linkErr = false; mapUi.saveErr = null; keepNow(id); drawQuests(); const card = main.querySelector(".q-now"); if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: "start" }); };
    body.querySelectorAll("[data-q]").forEach(b => b.onclick = () => go(b.dataset.q));
    const undo = body.querySelector("[data-undo]");
    if (undo) undo.onclick = async () => { const id = mapUi.skipped, prev = mapUi.skipPrev; mapUi.skipped = null; await mark(id, prev === "start" ? "start" : "open"); mapUi.now = id; keepNow(id); drawQuests(); };
    const act = (k, f) => { const b = body.querySelector(`[data-act="${k}"]`); if (b) b.onclick = f; };
    act("fold", () => { mapUi.open = !mapUi.open; drawQuests(); });
    act("start", async () => { mapUi.open = true; await mark(c.id, "start"); drawQuests(); });
    act("ship", () => { mapUi.shipping = c.id; mapUi.draft = ""; mapUi.linkErr = false; drawQuests(); const i = $("#q-link"); if (i) i.focus(); });
    act("notyet", () => { mapUi.shipping = null; mapUi.linkErr = false; drawQuests(); });
    act("unship", async () => { await mark(c.id, "start"); mapUi.open = true; drawQuests(); });
    act("back", async () => { await mark(c.id, "open"); drawQuests(); });
    act("skip", async () => {
      const prev = (MapModel.ownChoice(mapUi.mine[c.id]) || {}).choice || null;
      if (!(await mark(c.id, "skip"))) { drawQuests(); return; }
      mapUi.skipped = c.id; mapUi.skipPrev = prev; mapUi.open = false;
      const next = MapModel.upNext(mapWorlds(), c.id, 1)[0];
      if (next) { mapUi.now = next.id; keepNow(next.id); }
      drawQuests();
    });
    const form = $("#q-ship");
    if (form) {
      const input = $("#q-link");
      input.oninput = () => { mapUi.draft = input.value; };
      form.onsubmit = async e => {
        e.preventDefault();
        const link = Auth.cleanLink(input.value);
        if (!link) { mapUi.linkErr = true; drawQuests(); const i = $("#q-link"); if (i) i.focus(); return; }
        mapUi.linkErr = false;
        if (await mark(c.id, "shipped", link)) { mapUi.shipping = null; mapUi.open = false; }
        drawQuests();
      };
    }
    body.querySelectorAll(".q-checks input[data-step]").forEach(b => b.onchange = () => { const t = ticksOf(c.id); t[+b.dataset.step] = b.checked; keepTicks(c.id, t); b.closest("label").classList.toggle("done", b.checked); });
    const why = $("#q-why"); if (why) why.ontoggle = () => { mapUi.why[c.id] = why.open; };
    const copy = $("#q-copy"), pre = $("#q-prompt"), said = $("#q-copied");
    if (copy && pre) copy.onclick = async () => {
      try { await navigator.clipboard.writeText(pre.textContent); if (said) said.textContent = story ? Copy.map.card.story.copied : Copy.map.card.copied; }
      catch { const range = document.createRange(); range.selectNodeContents(pre); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); }
    };
    if (story) storyControls(c, story);
    // the class titles from the class roster (Catalog), once per page; the codes stand until they load
    if (!story && (c.classes || []).length && $("#map-classes") && window.Catalog) {
      if (!mapUi.catalog) mapUi.catalog = Catalog.loadCatalog().then(d => Object.fromEntries(d.classes.map(k => [k.code, k.title || ""]))).catch(e => { console.error(e); return {}; });
      mapUi.catalog.then(t => { mapUi.titles = t; const el = $("#map-classes"); if (el && mapUi.now === c.id) el.innerHTML = classList(c); });
    }
  }
  // one mark written to the person's own folder, then kept here; true when it went up
  async function mark(cardId, choice, link) {
    mapUi.busy = true; mapUi.saveErr = null;
    let ok = false;
    try {
      const obj = Auth.feedbackObject(cardId, choice, link, todayIso());
      // the open tree keeps a mark in this browser (open.tree); a session writes it to the person's folder
      if (mapUi.anon) { mapUi.mine[cardId] = obj; openKeep(openHeld); }
      else { const s = await Auth.session(); if (!s) throw new Error("No session"); await Auth.writeFeedback(s, cardId, obj); }
      mapUi.mine[cardId] = obj; ok = true;
      mapUi.tree = MapModel.classTree(mapUi.map, mapUi.mine);
    } catch (e) { console.error(e); mapUi.saveErr = cardId; }
    mapUi.busy = false;
    return ok;
  }
  // The story card's two controls. The box reads the new line with the matcher of the map's role, the way the fit
  // page read the résumé (Atlas.matcher), on its own: the row's status for the card's skill becomes one of the four
  // states (MapModel.lineState). Nothing is stored and nothing is sent.
  const storyMatcher = async () => { const R = await Atlas.role(mapUi.map.role.id); const { M } = await Atlas.matcher(R); return { R, M }; };
  function storyControls(c, story) {
    const S = Copy.map.card.story, box = $("#story-line"), out = $("#story-read");
    let timer = null, seq = 0;
    const show = (state, text) => { if (!out) return; out.innerHTML = state ? `<span class="sdot ${stCls(state)}" aria-hidden="true"></span><span>${esc(text)}</span>` : `<span>${esc(text)}</span>`; };
    const readLine = async text => {
      const my = ++seq;
      if (!text.trim()) { show(null, ""); return; }
      show(null, S.reading);
      try {
        const { R, M } = await storyMatcher();
        const r = M.match(text, { jobs: R.jobs, familyJobs: R.jobs, label: R.role.label }, { ladder: R.role.ladder });
        const row = (r.rows || []).find(x => x.id === story.skill);
        const state = MapModel.lineState(row ? row.status : "gap");
        if (my === seq && mapUi && mapUi.now === c.id && $("#story-read") === out) show(state, S.result[state] || "");
      } catch (e) { console.error(e); if (my === seq) show(null, ""); }
    };
    if (box) {
      box.oninput = () => { mapUi.lines[c.id] = box.value; clearTimeout(timer); timer = setTimeout(() => readLine(box.value), 450); };
      if (box.value) readLine(box.value);
    }
  }
  function classList(c) {
    const codes = c.classes || [], t = mapUi.titles || {};
    return codes.map(code => `<span class="q-class"><code>${esc(code)}</code> ${esc(t[code] || "")}</span>`).join("");
  }

  // ---------- the Skill tree page: the legend bar, How you work, Tree · List ----------
  function drawTreePage() {
    const MC = Copy.map, T = mapUi.tree, body = $("#map-body");
    const how = T.behaviours.slice().sort((a, b) => MapModel.rankOf(a.state) - MapModel.rankOf(b.state));
    const howRow = n => { const qs = MapModel.questsOf(mapUi.map, n.id), q = qs[0];
      return `<li>${sdot(n)}<span><button type="button" class="linkish" data-node="${esc(n.id)}">${esc(n.name)}</button><small>${esc(lookWords(n))}${q ? ` · <a href="${esc(questHref(q.id))}">${esc(q.title)}</a>` : n.state === "shows" ? "" : ` · ${esc(MC.howNone)}`}</small></span></li>`; };
    body.innerHTML = `<div class="lgwrap"><div class="legend-bar" role="note">${MapModel.STATES.map(s => `<span class="${stCls(s)}"><span class="sdot"></span>${esc(MC.states[s])}</span>`).join("")}<span class="st-built"><span class="sdot"></span>${esc(MC.shippedLegend)}</span><span>${diamond} ${esc(MC.postingNames)}</span><span>${chevron} ${esc(MC.senior)}</span>${how.length ? `<span class="sp"></span><button type="button" class="linkish link lb-how" id="map-how" aria-expanded="false" aria-controls="map-howpop">${esc(MC.how)}</button>` : ""}</div>
      ${how.length ? `<div class="how-pop" id="map-howpop" role="dialog" aria-label="${esc(MC.how)}" hidden><h3>${esc(MC.how)}</h3><p>${esc(MC.howLead)}</p><ul>${how.map(howRow).join("")}</ul></div>` : ""}</div>
      <div class="seg map-view" role="group" aria-label="${esc(MC.viewAria)}">${["tree", "list"].map(v => `<button type="button" data-view="${v}" aria-pressed="${mapUi.view === v}"${mapUi.view === v ? ` class="on"` : ""}>${esc(MC.view[v])}</button>`).join("")}</div>
      <div id="map-view"></div>`;
    const btn = $("#map-how"), pop = $("#map-howpop");
    if (btn && pop) {
      btn.onclick = e => { e.stopPropagation(); howOpen(pop.hidden); };
      pop.querySelectorAll("[data-node]").forEach(b => b.onclick = () => { howOpen(false); openNode(b.dataset.node); });
    }
    body.querySelectorAll("[data-view]").forEach(b => b.onclick = () => {
      mapUi.view = b.dataset.view; closePanel();
      const p = new URLSearchParams(Routes.parseRoute(location.hash).search); if (mapUi.view === "list") p.set("view", "list"); else p.delete("view");
      history.replaceState(null, "", location.pathname + location.search + "#/map/tree" + (p.toString() ? "?" + p : ""));
      drawTreePage();
    });
    if (mapUi.view === "list") drawList(); else drawTree();
  }
  function howOpen(on) {
    const btn = $("#map-how"), pop = $("#map-howpop"); if (!btn || !pop) return;
    pop.hidden = !on; btn.setAttribute("aria-expanded", String(on));
  }
  document.addEventListener("click", e => { const pop = $("#map-howpop"); if (pop && !pop.hidden && !pop.contains(e.target)) howOpen(false); });
  // List: the read in words (R31), the band as its headline, what you bring under its lines, the posting's gaps with
  // the quest that builds each; no gaps column when the posting named none
  function drawList() {
    const MC = Copy.map, role = (mapUi.map.role || {}).label || "", R = MapModel.readLines(mapUi.map, mapUi.M, mapUi.mine), view = $("#map-view");
    const skill = s => { const n = MapModel.skillInfo(mapUi.map, mapUi.M, s.id, mapUi.mine); return `<button type="button" class="linkish" data-node="${esc(s.id)}" title="${esc(lookWords(n))}">${sdot(n)}${esc(s.name)}</button>`; };
    const groups = R.groups.map(g => `<li>${g.line ? `<q class="rd-line">${esc(g.line)}</q>` : ""}<span class="rd-skills">${g.skills.map(skill).join("")}</span></li>`).join("");
    const gaps = R.gaps.map(g => `<li>${skill(g)}<small>${esc(MC.states[g.state] || "")} · ${g.mission ? `<a href="${esc(questHref(g.mission.id))}">${esc(g.mission.title)}</a>` : esc(g.none)}</small></li>`).join("");
    view.innerHTML = `<section class="rd">
      ${R.headline ? `<p class="rd-band">${fill(esc(MC.band), { band: `<b>${esc(R.band)}</b>`, role: esc(role) })}</p>` : ""}
      ${role ? `<p class="small muted rd-sub">${esc(fill(MC.readSub, { role }))}</p>` : ""}
      <div class="rd-cols${gaps ? "" : " one"}">
        <div><h2>${esc(MC.brings)}</h2><ul class="rd-list">${groups}</ul></div>
        ${gaps ? `<div><h2>${esc(MC.gaps)}</h2><p class="small muted rd-hint">${esc(MC.gapsHint)}</p><ul class="rd-list rd-gaps">${gaps}</ul></div>` : ""}
      </div></section>`;
    view.querySelectorAll("[data-node]").forEach(b => b.onclick = () => openNode(b.dataset.node));
  }

  // ---------- T4, the tree: the trunk and its branches ----------
  function drawTree() {
    const MC = Copy.map, T = mapUi.tree, L = MapModel.treeLayout(T, 816), view = $("#map-view");
    view.innerHTML = `<div class="t4-scroll"><div class="t4-host"></div></div><p class="t2-cap">${esc(MC.treeCap)}</p>
      <div class="t2-links"><button type="button" id="map-more">${esc(MC.more)}</button></div>`;
    const svg = svgEl("svg", { class: "t4", width: L.width, height: L.height, viewBox: `0 0 ${L.width} ${L.height}`, role: "group", "aria-label": fill(MC.treeAria, { label: T.label.toLowerCase() || "" }) }, view.querySelector(".t4-host"));
    svgEl("line", { class: "ground", x1: L.ground.x1, y1: L.ground.y, x2: L.ground.x2, y2: L.ground.y }, svg);
    for (const b of L.branches) {
      const cls = "branch" + (b.first ? " first" : "");
      svgEl("path", { class: cls, d: b.sweep }, svg);
      svgEl("line", { class: cls, x1: b.stem.x, y1: b.stem.y1, x2: b.stem.x, y2: b.stem.y2 }, svg);
      svgEl("text", { class: "role" + (b.first ? " first" : ""), x: b.text.x, y: b.text.y }, svg, b.label);
    }
    svgEl("rect", { class: "trunk", x: L.trunk.x, y: L.trunk.y, width: L.trunk.width, height: L.trunk.height, rx: 6 }, svg);
    for (const n of L.nodes) if (n.tick) svgEl("line", { class: "tick" + (n.tick.first ? " first" : ""), x1: n.tick.x1, y1: n.tick.y1, x2: n.tick.x2, y2: n.tick.y2 }, svg);
    svgEl("g", { class: "co-lines", id: "map-co" }, svg);   // "asked together with", drawn only while a node is open
    const byId = Object.fromEntries(T.nodes.map(n => [n.id, n]));
    for (const p of L.nodes) {
      const n = byId[p.id], r = p.r;
      const g = svgEl("g", { class: `node ${lookCls(n)}`, transform: `translate(${p.x},${p.y})`, tabindex: "0", role: "button", "data-node": n.id, "aria-label": `${n.name}. ${lookWords(n)}.` }, svg);
      svgEl("title", {}, g, `${n.name}. ${lookWords(n)}.`);
      svgEl("circle", { class: "halo", r: r + 4 }, g);
      if (n.shipped) svgEl("circle", { class: "ring", r: r + 3 }, g);
      svgEl("circle", { class: "disc", r }, g);
      if (!n.shipped && n.state === "must evidence better") svgEl("path", { class: "half", d: `M0,${-r} A${r},${r} 0 0 0 0,${r} Z` }, g);
      if (n.shipped) svgEl("path", { class: "check", d: `M${-r * 0.45},0 L${-r * 0.1},${r * 0.35} L${r * 0.5},${-r * 0.35}` }, g);
      const left = p.side === "l", tx = left ? -(r + 8) : r + 8, lines = wrap2(n.name), y0 = lines.length === 2 ? -3 : 5;
      const t = svgEl("text", { class: "nm", x: tx, y: y0, "text-anchor": left ? "end" : "start" }, g);
      let last = null; lines.forEach((ln, i) => { last = svgEl("tspan", { x: tx, dy: i ? 16 : 0 }, t, ln); });
      // the two marks after the name's last line: the posting names it (a diamond), senior roles ask more (a chevron)
      if (n.posting_names || n.grows) {
        let len = 0; try { len = last.getComputedTextLength(); } catch { len = lines[lines.length - 1].length * 7.5; }
        if (!len) len = lines[lines.length - 1].length * 7.5;
        const ly = y0 + (lines.length - 1) * 16 - 5, step = left ? -14 : 14;
        let mx = left ? tx - len - 8 : tx + len + 8;
        if (n.posting_names) { svgEl("path", { class: "mk-p", d: `M${mx},${ly - 4} l4,4 l-4,4 l-4,-4 Z` }, g); mx += step; }
        if (n.grows) svgEl("path", { class: "mk-s", d: `M${mx - 4},${ly + 2} L${mx},${ly - 2} L${mx + 4},${ly + 2}` }, g);
      }
      g.addEventListener("click", () => openNode(n.id));
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openNode(n.id); } });
    }
    $("#map-more").onclick = openMore;
    markTree();
  }
  // the open node, its co-asked nodes and the lines between them: on the tree only while the node panel is open
  function markTree() {
    const svg = main.querySelector("svg.t4"); if (!svg) return;
    const co = $("#map-co"); co.innerHTML = "";
    main.querySelectorAll(".t4 .node").forEach(x => x.classList.remove("sel", "co"));
    const id = mapUi.panel && mapUi.panel.kind === "node" ? mapUi.panel.id : null; if (!id) return;
    const L = MapModel.treeLayout(mapUi.tree, 816), at = Object.fromEntries(L.nodes.map(n => [n.id, n]));
    const self = main.querySelector(`.t4 [data-node="${CSS.escape(id)}"]`); if (self) self.classList.add("sel");
    for (const o of MapModel.coAsked(mapUi.map, mapUi.M, id)) {
      const el = main.querySelector(`.t4 [data-node="${CSS.escape(o)}"]`); if (el) el.classList.add("co");
      const a = at[id], b = at[o]; if (!a || !b) continue;
      // a gentle bow, so a line between two neighbors never hides under the tree's own strokes
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, k = Math.max(30, Math.min(60, len * 0.3));
      let px = -dy / len, py = dx / len; if (px < 0 || (px === 0 && py < 0)) { px = -px; py = -py; }
      svgEl("path", { d: `M${a.x},${a.y} Q${(a.x + b.x) / 2 + px * k},${(a.y + b.y) / 2 + py * k} ${b.x},${b.y}` }, co);
    }
  }

  // ---------- the side panel (the Skill tree page) ----------
  function panel(html, p) {
    mapUi.panel = p;
    showAside(`${UI.close(CM.close)}${html}`);
    aside.querySelector(".close").onclick = closePanel;
    markTree();
  }
  function closePanel() {
    if (!mapUi) return;
    const had = mapUi.panel; mapUi.panel = null; showAside(null);
    if (had && $("#map-body")) markTree();
  }
  // the node panel: name, state in words, the line that showed it, what it is, the roles that ask, "asked together
  // with" (three, drawn on the tree while open), the quests that build it (each a link to the Quests page)
  function openNode(id, fromMore) {
    if (!mapUi) return;
    const MC = Copy.map, N = MC.node, s = MapModel.skillInfo(mapUi.map, mapUi.M, id, mapUi.mine), company = (mapUi.map.company || {}).name || "";
    const co = MapModel.coAsked(mapUi.map, mapUi.M, id), cards = MapModel.questsOf(mapUi.map, id), W = mapWorlds();
    const lineHead = s.state === "must evidence better" ? N.lineHalf : s.state === "shows in other words" ? N.lineOther : N.lineShows;
    const mk = [s.posting_names && company ? `<span>${diamond} ${esc(fill(N.postingNames, { company }))}</span>` : "", s.grows ? `<span>${chevron} ${esc(N.senior)}</span>` : ""].join("");
    const roles = s.roles.map(roleLabel);
    const row = c => { const hit = MapModel.missionOf(W, c.id); return `<a class="r" href="${esc(questHref(c.id))}"><span class="t">${esc(c.title)}</span><span class="m">${esc(hit ? levelWords(hit.world) : "")}</span>${hit ? `<span class="n">${esc(MC.questStates[hit.mission.state])}</span>` : ""}</a>`; };
    panel((fromMore ? `<button type="button" class="backlink" data-back="more">${esc(MC.moreBack)}</button>` : "") +
      (s.area_label ? `<p class="eyebrow">${esc(s.area_label)}</p>` : "") +
      `<h2 class="t2p">${esc(s.name)}</h2><p class="t2-state ${lookCls(s)}"><span class="nd" aria-hidden="true"></span>${esc(lookWords(s))}</p>` +
      (mk ? `<div class="t2-mk">${mk}</div>` : "") +
      (s.shipped && s.shipped.date ? `<p class="t2-since">${esc(fill(N.since, { date: s.shipped.words, title: s.shipped.title }))}</p>` : "") +
      (s.line ? `<div class="rs"><h3 class="rh">${esc(lineHead)}</h3><q>${esc(s.line)}</q>${s.through ? `<p class="small muted">${esc(fill(N.through, { name: s.through }))}</p>` : ""}</div>` : "") +
      (s.what ? `<div class="rs"><h3 class="rh">${esc(N.what)}</h3><p class="what">${esc(s.what)}</p></div>` : "") +
      (roles.length ? `<div class="rs"><h3 class="rh">${esc(N.roles)}</h3><div class="chips">${roles.map(r => `<span class="chip">${esc(r)}</span>`).join("")}</div></div>` : "") +
      (co.length ? `<div class="rs"><h3 class="rh">${esc(N.together)}</h3><div class="co-l">${co.map(c => `<button type="button" data-node="${esc(c)}"><span class="ln" aria-hidden="true"></span>${esc(MapModel.skillInfo(mapUi.map, mapUi.M, c).name)}</button>`).join("")}</div></div>` : "") +
      `<div class="rs"><h3 class="rh">${esc(N.quests)}</h3>${cards.length ? `<div class="list">${cards.map(row).join("")}</div>` : `<p>${esc(MC.noQuest)}</p>`}</div>`,
      { kind: "node", id });
    aside.querySelectorAll("[data-node]").forEach(b => b.onclick = () => openNode(b.dataset.node));
    const back = aside.querySelector("[data-back]"); if (back) back.onclick = openMore;
  }
  function openMore() {
    const MC = Copy.map, list = mapUi.tree.more.map(m => MapModel.skillInfo(mapUi.map, mapUi.M, m.id, mapUi.mine)).sort((a, b) => MapModel.rankOf(a.state) - MapModel.rankOf(b.state));
    const first = mapUi.tree.roles[0];
    panel(`<h2 class="t2p">${esc(MC.more)}</h2>${first ? `<p class="empty">${esc(fill(MC.moreLead, { role: first.label }))}</p>` : ""}
      <div class="list more-l">${list.map(n => `<button class="r" type="button" data-node="${esc(n.id)}"><span class="t">${sdot(n)}${esc(n.name)}</span><span class="m">${esc(lookWords(n))}</span></button>`).join("")}</div>`, { kind: "more" });
    aside.querySelectorAll("[data-node]").forEach(b => b.onclick = () => openNode(b.dataset.node, true));
  }
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || !mapUi || Routes.parseRoute(location.hash).name !== "map") return;
    const pop = $("#map-howpop"); if (pop && !pop.hidden) { e.preventDefault(); howOpen(false); const b = $("#map-how"); if (b) b.focus(); return; }
    if (mapUi.panel && !aside.hidden) { e.preventDefault(); closePanel(); }
  });

  // ---------- the print page: one landscape sheet (@media print in style.css) ----------
  // The levels as columns, each quest's title, track, state and three lines of what ships (no time estimate); the
  // tree's states as a row of dots. On screen it stays hidden; it carries the light tokens so any printer reads it.
  function printSheet() {
    const MC = Copy.map, P = MC.printPage, map = mapUi.map, st = map.student || {}, role = (map.role || {}).label || "", company = (map.company || {}).name || "";
    const R = MapModel.readLines(map, mapUi.M, mapUi.mine), W = mapWorlds(), T = mapUi.tree;
    const cols = W.worlds.map(w => `<section><h2>${esc(levelWords(w))}</h2>
      ${w.missions.map(m => `<div class="pr-card q-${m.state}"><span class="t">${esc(m.card.title)}</span><span class="m">${esc([trackLabel(m.card.track), m.state === "open" ? "" : MC.questStates[m.state]].filter(Boolean).join(" · "))}</span><span class="ship">${esc(m.card.ship || "")}</span></div>`).join("")}</section>`).join("");
    const dots = (label, nodes) => nodes.length ? `<div class="pr-grp"><h3>${esc(label)}</h3>${nodes.map(n => `<span class="pr-node">${sdot(n)}${esc(n.name)}</span>`).join("")}</div>` : "";
    const tree = dots(P.trunk, T.trunk) + dots(P.shared, T.shared) + T.branches.map(b => dots(b.role.label, b.own)).join("") + dots(MC.how, T.behaviours);
    const who = role ? (company ? fill(P.role, { role, company }) : role) : "";
    return `<section class="map-print light" aria-hidden="true">
      <header><h1>${esc(st.name_on_page || MC.heading)}</h1><p>${esc(who)}${R.band ? (who ? " · " : "") + esc(fill(P.band, { band: R.band })) : ""}</p>${map.gap_sentence ? `<p class="pr-gap">${esc(map.gap_sentence)}</p>` : ""}</header>
      ${cols ? `<div class="pr-cols">${cols}</div>` : ""}
      <div class="pr-tree"><h2>${esc(P.tree)}</h2><div class="pr-row">${tree}</div>
      <p class="pr-note">${MapModel.STATES.map(s => `<span class="sdot ${stCls(s)}"></span>${esc(MC.states[s])}`).join(" ")} <span class="sdot st-built"></span>${esc(MC.shippedLegend)}. ${esc(P.note)} ${esc(fill(P.printed, { date: MapModel.dateWords(todayIso()) }))}</p></div>
    </section>`;
  }

  // ---------- 1c. Networking (v19 B5, owner's pick N6; reshaped by the owner's feedback of 2026-11-01) ----------
  // The pure parts are web/network.js. With nothing to go on (no About you answer, no résumé, no role chosen on the
  // site or in the link) the screen starts with the About you questions, drawn in place by the shell's
  // AtlasUI.youInline, then opens on the role the answers point to (defaultRole); a person who skips them all gets the
  // default role, never the questions twice. Then: the role (a searchable Pick over every role) and the people types
  // as tabs across the full width of the page (three for everyone; "An alum in the role" fourth for an address with a
  // campus flag; "Faculty on campus" fifth when that flag's roster is loaded, 2026-11-04), wrapping below the width they need, never scrolling. Left: who to look for, with no lead (titles
  // by level, the five employers with the most open postings of the role and a link to Find jobs with the role set, or
  // the professors, the most gaps covered first, each row a link to the professor card) and the intake box. Right,
  // wider and sticky: the prep card for the type on: the company or the professor (a Pick), where to find them (the
  // searches, narrowed to that company, as bare links; for faculty, the professor's name linked to the card), and the
  // suggested approach (what to lead with, the ask, three questions specific to the person, the role and the
  // company) with a Copy button for the plain text. A company asked for and not on the list stays the company (2026-12-05):
  // its name in the searches, the role in general in the talking points, one line under the box. The employers are the
  // role's own open postings; with a résumé the fit is the matcher's, as the rail reads it (matchRole). The hash keeps
  // role, type and target (replaceState). No event is sent from here, and nothing is stored but what #/you stores.
  // Network on campus, for an address whose flag opens a roster: the professors come from that campus's public roster
  // (Catalog.loadCatalog), each with the classes they teach this term and, with a résumé, the gaps of this role those
  // classes cover, read the way classes.js reads a card (Catalog.cardTags, gapsCovered, instructorGaps); with none,
  // the role's core asks they teach (Network.askRows), so the list sorts by that instead of by name.
  const fieldJobsCache = {};
  const fieldJobsOf = gid => fieldJobsCache[gid] ||= Atlas.fieldJobs(gid).catch(e => { delete fieldJobsCache[gid]; console.error(e); return []; });
  // one read per campus entry (the flag's roster: Cornell Tech for cornell, IE New York for ienyc once its switch is on
  // and its files exist), through the class picker's own Catalog.loadCatalog
  const rosterP = {};
  // reads: the MBA reading; readsTech: joined with the tech reading, for a tech role (Catalog.tagsFor)
  const roster = cm => rosterP[cm.id] ||= Promise.all([Catalog.loadCatalog(cm), Atlas.genericSkills().catch(() => new Set())]).then(([data, generic]) => { const cards = Catalog.collapse(data); const readsOf = t => Object.fromEntries(cards.map(c => [c.key, Catalog.cardTags(c, Catalog.tagsFor(data, t))])); return { data, generic, cards, reads: readsOf(false), readsTech: readsOf(true) }; }).catch(e => { delete rosterP[cm.id]; throw e; });
  async function campusProfs(cm, gaps, tech = false) {
    const { data, generic, cards, reads: mbaReads, readsTech } = await roster(cm); const reads = tech ? readsTech : mbaReads;
    const covered = gaps ? Object.fromEntries(cards.map(c => [c.key, Catalog.gapsCovered(reads[c.key].teaches, gaps, generic)])) : {};
    return data.professors.map(p => { const mine = Catalog.instructorCards(cards, { slug: p.slug, name: p.name }); return { slug: p.slug, name: p.name, title: p.title, affiliation: p.affiliation, codes: [...new Set(mine.flatMap(c => c.codes))], gaps: gaps ? Catalog.instructorGaps(mine, covered).map(g => ({ id: g.id, name: g.name })) : [] }; })
      .filter(p => p.codes.length).sort((a, b) => b.gaps.length - a.gaps.length || a.name.localeCompare(b.name));
  }
  // the role to open with when the address names none (Network.defaultRole, 2026-12-02): a role the person saved (the
  // Build skills plan's roles, the hearts, most recent first, the class picker's, the role opened last), else the top
  // role of the field last used in Find jobs or Explore careers, else of a field picked in About you, else none
  const savedRoleIds = () => {
    const plan = ((openTree() || {}).roles) || ((store.get(OPEN_FLOW_KEY) || {}).roles) || [];
    return [...(Array.isArray(plan) ? plan : []), ...hearts().slice().reverse(), ...(store.get("classes.roles") || []), state.roleId].filter(x => typeof x === "string" && x);
  };
  function defaultRole(ix) {
    const ok = id => !!(id && ix.roles[id]), norm = id => ok(id) ? id : Atlas.productKey(id);
    const topOf = f => { const g = ix.groups.find(x => x.id === f); const rs = g ? g.roles.map(id => ix.roles[id]).filter(Boolean).sort((a, b) => b.nOpen - a.nOpen) : []; return rs.length ? rs[0].id : null; };
    return Network.defaultRole({ saved: savedRoleIds().map(norm), lastField: Network.lastFieldOf(store.get(Network.LAST_FIELD_KEY)), youFields: (state.you || {}).fields || [], roleOk: ok, topOf });
  }
  // Find jobs' field filter and Explore careers' field page remember the field for the rung above
  const rememberField = id => { if (typeof id === "string" && id) store.set(Network.LAST_FIELD_KEY, { id, at: todayIso() }); };
  // whether any About you question has an answer: the shell's AtlasUI.youAnswered when it is there, else the same
  // read of state.you (where, stage or a field)
  const youAnsweredHere = () => window.AtlasUI && typeof AtlasUI.youAnswered === "function" ? !!AtlasUI.youAnswered() : (y => !!(y.where || (y.fields || []).length))(state.you || {});
  let nwGateDone = false;   // the questions were drawn once this visit: a person who skips them all is not asked again
  // the evidence sentences of some skills ({ id: groups }), for the hiring manager's posting question; a skill whose
  // sentences fail to load has none (the product set carries its own; the MBA set reads one cached file)
  const evidenceOf = (R, ids) => Promise.all(ids.map(id => R.evidence(id).then(e => [id, e || {}], () => [id, {}]))).then(Object.fromEntries);
  // Who to meet, redesigned (CONFIG.MEET_REDESIGN_ENABLED, web/meet.js; the owner's Part 2B of 2026-12-08): the same
  // context, searches and talking points, drawn from the goal with three cards and the right sidebar (drawMeet below)
  const meetOn = () => cfgOn("MEET_REDESIGN_ENABLED") && !!window.Meet;
  async function networkScreen() {
    const C = Network.COPY, AP = C.approach;
    crumbs([[CM.home, "#/home"], [C.crumb, null]]); showAside(null);
    page(`<h1>${esc(C.heading)}</h1><p class="lead">${esc(CM.loadingRoles)}</p>`);
    const ix = await Atlas.index(); await Atlas.product().catch(console.error);
    const here = () => Routes.parseRoute(location.hash).name === "network";
    if (!here()) return;
    const q = Routes.parseRoute(location.hash).query, roleOk = id => !!(id && ix.roles[id]);
    let chosen = chosenRole(); if (chosen && !roleOk(chosen)) chosen = Atlas.productKey(chosen);
    // the redesign: the goal this browser holds (its role and companies); with it, the screen starts from the goal and
    // the About you questions below are not asked
    const meet = meetOn(), goal = meet && openOn() ? Meet.goalOf(openTree(), { polish: polishOn() }) : null;
    const goalRole = goal && goal.role ? (roleOk(goal.role) ? goal.role : Atlas.productKey(goal.role)) : null;
    // the gate: nothing to go on, so the About you questions come first, right here; when they are done, this screen
    // again, for the role the answers point to
    if (!nwGateDone && !roleOk(q.role) && !roleOk(chosen) && !roleOk(goalRole) && !state.resume && !youAnsweredHere() && window.AtlasUI && typeof AtlasUI.youInline === "function") {
      nwGateDone = true;
      page(`<p class="eyebrow">${esc(C.crumb)}</p><h1>${esc(C.heading)}</h1><p class="lead">${esc(C.gateLead)}</p><div id="nw-you" class="nw-you"></div>`);
      AtlasUI.youInline($("#nw-you"), { onDone: () => { if (here()) networkScreen(); } });
      return;
    }
    // the campus gate: the alum type for any campus flag, Faculty on campus for a flag with a loaded roster; the
    // alumni searches carry the flag's school filter (Network.SCHOOLS)
    const gate = campusGate(), types = Network.types(gate.flag, gate.open);
    const s = { role: q.role, type: q.type, key: q.target || null, sector: q.sector || null };
    if (!roleOk(s.role)) s.role = defaultRole(ix).role;   // null: no role to go on, the screen asks (drawNone)
    // a bare address under the front door (2026-12-05): the goal's company, as the menu's link opens it, when the
    // role this screen lands on is the goal's own; an address that names a tab or a company keeps what it names
    if (frontDoorOn() && !q.type && !q.target) {
      const held = openTree(), hq = held && held.company ? Routes.parseRoute(peopleHref(held)).query : null;
      if (hq && hq.target && hq.role === s.role && types.some(t => t.id === hq.type)) { s.type = hq.type; s.key = hq.target; }
    }
    if (!types.some(t => t.id === s.type)) s.type = types[0].id;
    // the redesign: an address that names a professor (type=faculty) keeps them for the faculty sidebar
    if (meet && s.type === "faculty") { s.prof = s.key; s.key = null; s.type = types[0].id; }
    // the company asked for (the address's, Ask's "Go there", or the goal's on a bare address) is kept, never swapped
    // for another (the owner, 2026-12-05). Off the Company list (no open posting of the role there) it stays in the box
    // as one more option, the searches use its name, the talking points are the role's in general, and one line under
    // the box says so (Network.companyNote) until the person picks a listed company. `known`: lower-cased name → the
    // name as our postings write it, or false when none of them names it (learnCompany)
    const known = {};
    // the company and the professor picked last (2026-12-03: a tab change dropped the company, so a person who came
    // from a Netflix job read Amazon): the company holds across the employer tabs and comes back after Faculty on
    // campus, the professor comes back with that tab; another role starts both over
    const kept = { co: null, prof: null };
    // the Role choices: every role, field by field, the biggest roles first; the field is the hint the search reads too
    // about and lean: what Pick.closest reads when nothing matches (the usability pass of 2026-11-06: "data" and
    // "software" found nothing): the role's blurb and the craft skills its postings ask for at the core share; lean, how
    // much of its core asks is technical, for a word no role holds ("software")
    const coreSkills = r => [...(r.definingList || []), ...(r.asks || [])].filter(a => a.share >= Atlas.TIER.core).map(a => ix.skillById[a.id]).filter(Boolean);
    const roleOptions = ix.groups.flatMap(g => g.roles.map(id => ix.roles[id]).filter(Boolean).sort((a, b) => b.nOpen - a.nOpen).map(r => { const cs = coreSkills(r); return { value: r.id, label: r.label, hint: g.label, alias: r.label0 !== r.label ? r.label0 : "", about: [r.blurb || "", ...cs.filter(x => !["behaviour", "credential", "tool"].includes(x.kind) && x.cluster !== "credentials").map(x => x.name)], lean: cs.filter(x => x.kind === "technical").length }; }));
    // the note that the tech set comes later goes once the set is shown (TECH_ENABLED)
    const roleHelp = { closest: 3, lead: C.roleClosest, notes: [fill(C.roleFields, { fields: ix.groups.map(g => g.label).join(", ") }), ...(techShown() ? [] : [C.roleLater])] };
    const writeHash = () => { const p = new URLSearchParams({ role: s.role, type: s.type }); if (s.sector) p.set("sector", s.sector); if (s.key) p.set("target", s.key); const next = "#/network?" + p; if (location.hash !== next) history.replaceState(null, "", location.pathname + location.search + next); };
    let token = 0;
    // the context for the role on: the role file, the field's postings, the fit, the professors, the skills generic
    // to the role set (no question names one) and the evidence sentences of the skills the questions may name
    const load = async () => {
      const t = ++token;
      const R = await Atlas.role(s.role); const fieldJobs = await fieldJobsOf(R.role.group);
      const m = state.resume ? await matchRole(s.role).catch(e => { console.error(e); return null; }) : null;
      let profs = [], rosterFailed = false;
      if (gate.open) { try { profs = await campusProfs(gate.campus, m ? gapRows(rowsOf(m.r), m.R) : Network.askRows(ix, R, Atlas.TIER.core), R.set === "tech"); } catch (e) { console.error(e); rosterFailed = true; } }
      const rg = state.resume && !m ? await rough().catch(() => null) : null;
      const generic = await Atlas.genericSkills().catch(() => new Set());
      const o = { flag: gate.flag, roster: gate.open, shown: rg ? rg.shown : null, profs, fieldJobs, core: Atlas.TIER.core, generic };
      const K0 = Network.ctx(ix, R, m ? m.r : null, o);
      const evidence = await evidenceOf(R, [...new Set([...K0.craftGaps.slice(0, 6), ...K0.craft.slice(0, 10)].map(x => x.id))]);
      if (t !== token) return null;
      return { R, K: Network.ctx(ix, R, m ? m.r : null, { ...o, evidence }), rosterFailed, fieldJobs };
    };
    // whether our postings name the company kept off the list, read once per name before the draw: the role's own
    // postings (closed ones too), the field's, then the Find jobs file's companies (every role set the site shows,
    // the list Ask resolves a company against; loaded only when the first two miss). The file failing to load counts
    // as named: "no open postings right now" is true of every company off the list, "We have no postings" is not
    const learnCompany = async (co = s.key) => {
      if (!X || s.type === "faculty" || !co || Network.listedOf(X.K, co)) return;
      const k = String(co).toLowerCase(); if (k in known) return;
      const v = Network.postedAs(X.R.jobs, co) || Network.postedAs(X.fieldJobs, co)
        || await askCompanies().then(cos => Network.sameName(Object.keys(cos || {}), co), () => co) || false;
      if (!(k in known)) known[k] = v;
    };
    // a company typed in the Company box that matches nothing there (the owner, 2026-12-05: Use "Trader Joes"): kept as
    // an address's `target=` is, any sector dropped (the person asked for a company). learnCompany first; a pick, a tab
    // or a role changed meanwhile wins over the late answer
    let useTok = 0;
    const useCompany = async name => {
      const t = ++useTok, at = { role: s.role, type: s.type, key: s.key, sector: s.sector, X };
      await learnCompany(name).catch(console.error);
      if (t !== useTok || !here() || X !== at.X || s.role !== at.role || s.type !== at.type || s.key !== at.key || s.sector !== at.sector) return;
      s.key = name; s.sector = null; s.focusNext = "target"; redraw();
    };
    let X = null, picks = [];
    const draw = () => {
      if (meet) return drawMeet();
      picks.forEach(p => p.destroy()); picks = [];   // a Pick listens on the document; the old ones go with the old page
      const { R, K, rosterFailed } = X, role = R.role, type = Network.typeOf(s.type);
      // a sector (2026-12-02): typed in the Company box, it narrows the companies to its own; one the role has no
      // employer in is dropped. The prep card stays on one company: the sector's first, until another is picked
      const sectors = s.type === "faculty" ? [] : Network.sectorsOf(K), sector = sectors.find(x => x.id === s.sector) || null;
      if (!sector) s.sector = null;
      const listTargets = Network.targetsOf(s.type, K, s.sector), people = listTargets.filter(t => !t.group);
      // the company kept off the list (or outside the sector the address named): one more option, first, with its own
      // count of open postings; the line under the box says why (Network.companyNote)
      let kept1 = null, note = null;
      if (s.type !== "faculty" && s.key) {
        // the same company in another case is that company, as the list or our postings write it
        const listed = Network.listedOf(K, s.key), was = known[String(s.key).toLowerCase()];
        s.key = listed || (typeof was === "string" ? was : s.key);
        if (!people.some(t => t.key === s.key)) {
          const e = K.employers.find(x => x.company === s.key);
          kept1 = { key: s.key, label: s.key, hint: fill(C.openHint, { n: fmt(e ? e.nOpen : 0) }), row: { company: s.key } };
          note = Network.companyNote(K, s.key, { known: was, sector });
        }
      }
      // no company asked for: the first of the list; a professor the list does not hold: the first professor
      if (!kept1 && people.length && !people.some(t => t.key === s.key)) s.key = people[0].key;
      if (!kept1 && !people.length) s.key = null;
      const targets = kept1 ? [kept1, ...listTargets] : listTargets;
      const target = kept1 ? kept1.row : people.length ? people.find(t => t.key === s.key).row : null;
      if (s.key) kept[s.type === "faculty" ? "prof" : "co"] = s.key;
      writeHash();
      // a same-named directory company kept as "Name (hint)": the searches and the talking points use its name, over the
      // role's postings without its namesake's (no posting of its own is read); the box and the note keep the hint
      const hk = target && s.type !== "faculty" && coName(target.company) !== target.company, tx = hk ? { ...target, company: coName(target.company) } : target;
      const Kx = hk ? { ...K, postings: K.postings.filter(p => p.company !== tx.company), employers: K.employers.filter(e => e.company !== tx.company) } : K;
      const W = Network.who(s.type, K), outs = Network.where(s.type, Kx, tx), S = Network.say(s.type, Kx, tx);
      // the types are tabs (usability pass 2026-11-06, the Networking tabs): one Tab stop (the type chosen), the arrow
      // keys, Home and End move and choose; the page under them is the tab panel
      const tabs = `<div class="tabs nw-tabs" role="tablist" aria-label="${esc(C.typesAria)}">${types.map(t => `<button type="button" role="tab" id="nw-tab-${esc(t.id)}" aria-controls="nw-panel" tabindex="${t.id === s.type ? 0 : -1}" class="${t.id === s.type ? "on" : ""}" aria-selected="${t.id === s.type}" data-type="${esc(t.id)}">${esc(t.label)}</button>`).join("")}</div>`;
      // who to look for: one line per level with its first title, the other titles behind "more" (the audit of
      // 2026-12-02, finding 23: a wall of senior titles), the five employers with the most open postings of the role and
      // the way to the rest in Find jobs, or the professors
      const lvRow = (l, xs) => `<li><b>${esc(l.label)}</b> · ${xs.map(x => `${esc(x.title)} <span class="muted">(${esc(x.company)})</span>`).join(" · ")}</li>`;
      const rest = W.levels.filter(l => l.titles.length > 1), nRest = rest.reduce((n, l) => n + l.titles.length - 1, 0);
      const lvMore = nRest ? `<details class="nw-lv-more"${s.lvMore ? " open" : ""}><summary>${esc(fill(nRest === 1 ? C.moreTitle : C.moreTitles, { n: fmt(nRest) }))}</summary><ul class="plain nw-lv-rest">${rest.map(l => lvRow(l, l.titles.slice(1))).join("")}</ul></details>` : "";
      const lv = W.levels.length ? `<ul class="plain nw-lv">${W.levels.map(l => lvRow(l, l.titles.slice(0, 1))).join("")}</ul>${lvMore}` : "";
      const emps = W.employers.length ? `<div class="list nw-emps">${W.employers.map(e => `<div class="r"><span class="t">${esc(e.company)}</span><span class="n">${esc(fill(CM.nOpen, { n: fmt(e.nOpen) }))}</span><span class="m">${esc(e.roles.slice(0, 4).join(", "))}</span></div>`).join("")}</div><p class="nw-more"><a href="${esc(Network.jobsHref(K))}">${esc(C.moreJobs)}</a></p>` : "";
      // with a résumé, the gaps a professor's classes cover; without one, the role's core asks they teach
      // the skill names as the middle of a sentence says them (W.profs names: Network.inText, the usability pass of 2026-11-06)
      const profRow = p => { const xs = p.read ? p.covers : p.asks, n = xs.length ? esc(fill(p.read ? C.gapsOf : C.teachesOf, { n: xs.length, m: p.read ? p.nGaps : p.nAsks })) : esc(p.codes.slice(0, 2).join(", ")); return `<a class="r" href="#/professor/${encodeURIComponent(p.slug)}"><span class="t">${esc(p.name)}</span><span class="n">${n}</span><span class="m">${esc(p.line)}${xs.length ? esc(fill(p.read ? C.covers : C.teachesNames, { names: p.names.join(", ") })) : ""}</span></a>`; };
      const profs = !W.profs ? "" : W.profs.length ? `<div class="list nw-emps">${W.profs.slice(0, 8).map(profRow).join("")}</div>${W.profs.length > 8 ? `<p class="small muted">${esc(fill(C.moreProfs, { n: fmt(W.profs.length - 8) }))}</p>` : ""}` : rosterFailed ? `<p class="small muted">${esc(C.rosterFailed)}</p>` : "";
      // the event prep screen for the role's field (the audit of 2026-12-02, finding 24: no screen linked to it)
      const fieldG = ix.groups.find(g => g.id === role.group);
      const eventLink = fieldG ? `<p class="nw-more nw-event"><a href="#/field/${encodeURIComponent(fieldG.id)}/event">${esc(fill(C.eventPrep, { field: fieldG.label }))}</a></p>` : "";
      const who = `<section class="nw-sec"><h2>${esc(C.who)}</h2>${W.lead ? `<p>${esc(W.lead)}</p>` : ""}${lv}${emps}${profs}${eventLink}</section>`;
      // the prep card: the company or the professor, where to find them, the suggested approach and its Copy button
      // with a sector: one line with its count, its first companies as buttons (the one prepped pressed) and the way
      // back to every company; the rest of its companies are in the Company box
      const SHOWN_COS = 8;
      const sectorHtml = sector ? `<div class="nw-sector" id="nw-sector" role="group" aria-label="${esc(sector.label)}"><p class="small">${esc(fill(sector.n === 1 ? C.sectorLineOne : C.sectorLine, { sector: sector.label, n: fmt(sector.n), role: role.label }))}</p>
        <div class="nw-sector-cos">${sector.companies.slice(0, SHOWN_COS).map(co => `<button type="button" class="chip" data-sector-co="${esc(co)}" aria-pressed="${co === s.key}">${esc(co)}</button>`).join("")}</div>
        <p class="small">${sector.n > SHOWN_COS ? `${esc(fill(C.sectorMore, { n: fmt(sector.n - SHOWN_COS) }))} ` : ""}<button type="button" class="linkish link" data-sector-all>${esc(C.sectorAll)}</button></p></div>` : "";
      // the company kept off the list: no open posting of the role there (the employers are every company with one), or
      // outside the sector the address named
      const noteHtml = note ? `<p class="small muted nw-note" id="nw-note" role="status">${esc(note)}</p>` : "";
      const pickHtml = targets.length ? `<div class="dlabel nw-target"><span>${esc(s.type === "faculty" ? C.professor : C.company)}</span><div id="nw-target"></div></div>${noteHtml}${sectorHtml}` : "";
      // where to find them: the links alone (owner's feedback 2026-11-01); faculty have none, the professor's name
      // under the Pick links to the card
      const where = s.type === "faculty" ? (target ? `<p class="nw-prof"><a href="#/professor/${encodeURIComponent(target.slug)}">${esc(target.name)} →</a></p>` : "")
        : `<h3>${esc(C.where)}</h3>${outs.length ? `<ul class="nw-outs">${outs.map(o => `<li><a href="${esc(o.href)}" target="_blank" rel="noopener">${esc(o.label)} ↗</a></li>`).join("")}</ul>` : `<p class="small muted">${esc(C.noWhere)}</p>`}`;
      const addResume = state.resume ? "" : ` <a href="${esc(resumeHref())}" data-resume-link>${esc(AP.addResume)}</a> ${esc(AP.addResumeAfter)}`;
      const approach = `<h3>${esc(AP.heading)}</h3><p class="small muted">${esc(AP.note)}</p>
        <div class="nw-ap"><p class="nw-k">${esc(AP.leadWith)}</p><p>${esc(S.leadWith)}${addResume}</p><p class="nw-k">${esc(AP.ask)}</p><p>${esc(S.ask)}</p><p class="nw-k">${esc(AP.questions)}</p><ol class="qs">${S.questions.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div>
        <p class="acts-row"><button type="button" class="btn primary" id="nw-copy">${esc(AP.copy)}</button><span class="small muted" id="nw-copied" aria-live="polite"></span></p>`;
      const prep = `<section class="pcard" id="nw-prep"><p class="eyebrow">${esc(C.prep)} · ${esc(role.label)}</p><h2>${esc(type.label)}</h2>${pickHtml}${where}${approach}</section>`;
      page(`<p class="eyebrow">${esc(Network.fill(C.eyebrow, { role: role.label }))}</p><h1>${esc(C.heading)}</h1>
        <div class="nw-head"><div class="dlabel nw-role"><span>${esc(C.role)}</span><div id="nw-role"></div></div>${tabs}</div>
        <div class="nw" role="tabpanel" id="nw-panel" aria-labelledby="nw-tab-${esc(s.type)}"><aside class="nw-side" aria-label="${esc(C.sideAria)}">${prep}</aside><div class="nw-main">${who}<div class="fit-wait">${applyBox("network", { always: true, role_id: role.id })}</div></div></div>`);
      main.firstElementChild.classList.add("wide", "nw-page");
      // ---- the wiring ----
      wireWait(main, redraw);
      const lvd = main.querySelector(".nw-lv-more"); if (lvd) lvd.ontoggle = () => { s.lvMore = lvd.open; };
      const rolePick = Pick.mount($("#nw-role"), { options: roleOptions, value: role.id, placeholder: C.rolePlaceholder, label: C.role, noMatch: C.roleNoMatch, help: roleHelp, onChange: v => { if (roleOk(v)) { s.role = v; s.key = null; kept.co = kept.prof = null; s.focusNext = "role"; reload(); } } });
      picks.push(rolePick);
      // a sector option picked: the sector, its first company prepped; a company: that company
      const faculty = s.type === "faculty";
      const companyHelp = faculty ? null : { closest: 3, lead: C.companyClosest, notes: [C.companySectors] };
      // a company the box does not hold can be typed and kept (Use "Trader Joes"); professors stay a closed list
      const companyFree = faculty ? null : { label: text => fill(C.companyUse, { text }), max: 80, pick: useCompany };
      // the company directory's rows after the box's own (COMPANY_DIRECTORY_ENABLED, web/cobox.js): taken only when
      // marked or pressed, kept as a typed company is (useCompany: the company stays the company, never swapped)
      const listed = faculty ? [] : targets.filter(t => !t.group).map(t => t.label);
      const companyMore = !faculty && dirOn() ? text => CoBox.suggest({ text, index: directory.index(), exclude: listed }).map(x => { if (CoBox.hinted(x)) dirPicked.add(x.keep); return { label: x.name, hint: x.hint || "", text: x.keep }; }) : null;
      const targetPick = targets.length ? Pick.mount($("#nw-target"), { options: targets.map(t => ({ value: t.key, label: t.label, hint: t.hint, ...(t.group ? { group: true, alias: t.alias } : {}) })), value: s.key, placeholder: faculty ? C.professorPlaceholder : C.companyPlaceholder, label: faculty ? C.professor : C.company, ...(companyHelp ? { noMatch: C.companyNoMatch, help: companyHelp, free: companyFree, ...(companyMore ? { more: companyMore } : {}) } : {}), onChange: v => { if (!v) return; ++useTok; const sec = Network.sectorOfKey(v); if (sec) { s.sector = sec; s.key = null; } else s.key = v; s.focusNext = "target"; setTimeout(redraw, 0); } }) : null;
      if (targetPick) picks.push(targetPick);
      if (targetPick && companyMore) targetPick.input.addEventListener("focus", () => { directory.load().then(() => { if (targetPick.input.isConnected) targetPick.refresh(); }, () => { }); }, { once: true });
      main.querySelectorAll("[data-sector-co]").forEach(b => b.onclick = () => { s.key = b.dataset.sectorCo; s.focusNext = "sector"; redraw(); });
      const allCos = main.querySelector("[data-sector-all]");
      if (allCos) allCos.onclick = () => { s.sector = null; s.focusNext = "target"; redraw(); };
      const choose = id => { if (id === s.type) { const b = main.querySelector(`[data-type="${CSS.escape(id)}"]`); if (b) b.focus(); return; } s.type = id; s.key = (id === "faculty" ? kept.prof : kept.co) || null; s.focusNext = "type"; redraw(); };
      main.querySelectorAll("[data-type]").forEach(b => b.onclick = () => choose(b.dataset.type));
      main.querySelector(".nw-tabs").onkeydown = e => {
        const ids = types.map(t => t.id), i = ids.indexOf(e.target.dataset.type); if (i < 0) return;
        const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key]; if (j == null) return;
        e.preventDefault(); choose(ids[(j + ids.length) % ids.length]);
      };
      // focus after the draw (the Networking focus fix, 2026-11-06): the control the person used, drawn anew
      const next = s.focusNext; s.focusNext = null;
      if (next === "type") { const b = main.querySelector(`[data-type="${CSS.escape(s.type)}"]`); if (b) b.focus({ preventScroll: true }); }
      else if (next === "target") (targetPick || rolePick).focus();
      else if (next === "sector") { const b = main.querySelector(`[data-sector-co="${CSS.escape(s.key || "")}"]`); if (b) b.focus({ preventScroll: true }); else (targetPick || rolePick).focus(); }
      else if (next === "role") rolePick.focus();
      // Copy: the plain text of the approach (a head line, lead with, the ask, the questions), for an AI helper or notes
      const ok = $("#nw-copied");
      const said = m => { ok.textContent = m; setTimeout(() => { if (ok.isConnected) ok.textContent = ""; }, 2000); };
      const byHand = () => { const ta = document.createElement("textarea"); ta.value = S.pasteText; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); let done = false; try { done = document.execCommand("copy"); } catch { } ta.remove(); said(done ? AP.copied : AP.copyFailed); };
      $("#nw-copy").onclick = () => { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(S.pasteText).then(() => said(AP.copied), byHand); else byHand(); };
    };
    // ---- the redesign (MEET_REDESIGN_ENABLED): the question and the chips, three cards, the alum and faculty cards
    // under today's rule (types), the companies hiring the role folded, "What to say" in the right sidebar ----
    const MT = C.meet;
    const sayOpen = () => { const c = window.Sidebar && Sidebar.current(); return c && c.id === "nw-say" ? c : null; };
    const sayClose = () => { if (sayOpen()) Sidebar.close({ back: false }); };
    // the project picked on the projects page, first under Lead with and in The ask
    const pickedTitle = () => { const held = openOn() ? openTree() : null, c = held && held.pick ? cardById(held, held.pick) : null; return c && c.title ? c.title : ""; };
    const drawMeet = () => {
      picks.forEach(p => p.destroy()); picks = [];
      sayClose();
      const { R, K, rosterFailed } = X, role = R.role;
      const isGoal = !!(goal && goal.role && (goal.role === role.id || Atlas.productKey(goal.role) === role.id));
      // a sector typed in the box narrows the companies to its own, as before: its first company until another is picked
      const sectors = Network.sectorsOf(K), sector = sectors.find(x => x.id === s.sector) || null;
      if (!sector) s.sector = null;
      if (sector && !s.key) s.key = sector.companies[0] || null;
      // the same company in another case is that company, as the list or our postings write it (as before)
      const spell = co => { if (!co) return co; const was = known[String(co).toLowerCase()]; return Network.listedOf(K, co) || (typeof was === "string" ? was : co); };
      s.key = spell(s.key);
      const ch = Meet.choices({ goal: goal ? goal.companies : [], employers: K.employers, key: s.key });
      s.key = spell(ch.on);
      if (s.key) kept.co = s.key;
      writeHash();
      // a same-named directory company kept as "Name (hint)" (as the screen of before, feat/directory-wiring): the
      // searches, the talking points and the titles use its name over the role's postings without its namesake's (no
      // posting of its own is read); the chips and the heading show CoBox.label's words, never the key in parentheses
      const names = ch.chips.map(c => c.name), shown = k => coShown(k, names);
      const hk = !!s.key && coName(s.key) !== s.key, plain = hk ? coName(s.key) : s.key;
      const tx = plain ? { company: plain } : null;
      const Kx = hk ? { ...K, postings: K.postings.filter(p => p.company !== plain), employers: K.employers.filter(e => e.company !== plain) } : K;
      for (const c of ch.chips) c.label = shown(c.name);
      const listed = plain ? Network.listedOf(Kx, plain) : null;
      const note = sector && listed && !sector.companies.includes(listed) ? Network.companyNote(Kx, plain, { sector })
        : Meet.noPostings(Kx, plain, { known: hk ? false : known[String(s.key || "").toLowerCase()] });
      const cards = Meet.cards(Kx, tx), closer = Meet.closer(Kx, tx, types.map(t => t.id), rosterFailed);
      const SHOWN_COS = 8;
      const sectorHtml = sector ? `<div class="nw-sector meet-sector" id="nw-sector" role="group" aria-label="${esc(sector.label)}"><p class="small">${esc(fill(sector.n === 1 ? C.sectorLineOne : C.sectorLine, { sector: sector.label, n: fmt(sector.n), role: role.label }))}</p>
        <div class="nw-sector-cos">${sector.companies.slice(0, SHOWN_COS).map(co => UI.chip(co, { pressed: co === s.key, attrs: { "data-sector-co": co } })).join("")}</div>
        <p class="small">${sector.n > SHOWN_COS ? `${esc(fill(C.sectorMore, { n: fmt(sector.n - SHOWN_COS) }))} ` : ""}${UI.linkBtn(C.sectorAll, { attrs: { "data-sector-all": true } })}</p></div>` : "";
      const fieldG = ix.groups.find(g => g.id === role.group);
      const more = Meet.moreHtml({ role: role.label, employers: K.employers, jobsHref: Network.jobsHref(K), event: fieldG ? { href: `#/field/${encodeURIComponent(fieldG.id)}/event`, label: fill(C.eventPrep, { field: fieldG.label }) } : null, open: !!s.moreOpen });
      // the events box at the foot, after the fold, as today's screen has it under its list (intake_network)
      page(`${Meet.reachHtml({ role: role.label, isGoal, from: goal && goal.companies.length ? "goal" : "top", chips: ch.chips, roleOpen: !!s.roleOpen })}${sectorHtml}
        ${Meet.cardsHtml({ co: s.key ? shown(s.key) : null, note, cards, closer })}${more}<div class="fit-wait meet-wait">${applyBox("network", { always: true, role_id: role.id })}</div>`);
      main.firstElementChild.classList.add("wide", "nw-page", "meet-page");
      // ---- the wiring ----
      wireWait(main, redraw);
      const md = $("#meet-more"); if (md) md.ontoggle = () => { s.moreOpen = md.open; };
      const putCo = (co, focus) => { ++useTok; s.key = co; s.sector = null; s.focusNext = focus || "co"; redraw(); };
      main.querySelectorAll("[data-co]").forEach(b => b.onclick = () => { if (b.dataset.co.toLowerCase() === String(s.key || "").toLowerCase()) return; putCo(b.dataset.co); });
      main.querySelectorAll("[data-co-pick]").forEach(b => b.onclick = () => putCo(b.dataset.coPick));
      const rm = main.querySelector("[data-co-remove]"); if (rm) rm.onclick = () => { ++useTok; s.key = null; s.sector = null; s.focusNext = "target"; redraw(); };
      main.querySelectorAll("[data-sector-co]").forEach(b => b.onclick = () => { s.key = b.dataset.sectorCo; s.focusNext = "sector"; redraw(); });
      const allCos = main.querySelector("[data-sector-all]"); if (allCos) allCos.onclick = () => { s.sector = null; s.key = null; s.focusNext = "target"; redraw(); };
      $("#meet-change-role").onclick = () => { s.roleOpen = !s.roleOpen; s.focusNext = s.roleOpen ? "role" : "change"; redraw(); };
      let rolePick = null;
      if (s.roleOpen) {
        rolePick = Pick.mount($("#nw-role"), { options: roleOptions, value: role.id, placeholder: C.rolePlaceholder, label: C.role, noMatch: C.roleNoMatch, help: roleHelp, onChange: v => { if (roleOk(v) && v !== s.role) { s.role = v; s.key = null; s.sector = null; s.roleOpen = false; kept.co = kept.prof = null; s.prof = null; s.focusNext = "change"; reload(); } } });
        picks.push(rolePick);
      }
      // another company: the employers and the sectors as before, "Use …" for a name in no list, the directory's rows after
      // the box's own (COMPANY_DIRECTORY_ENABLED, web/cobox.js); a typed or picked company stays the company
      const box = $("#nw-target"); let targetPick = null;
      if (box) {
        const opts = Network.targetsOf("hm", K, s.sector);
        const own = opts.filter(t => !t.group).map(t => t.label);
        const companyMore = dirOn() ? text => CoBox.suggest({ text, index: directory.index(), exclude: own }).map(x => { if (CoBox.hinted(x)) dirPicked.add(x.keep); return { label: x.name, hint: x.hint || "", text: x.keep }; }) : null;
        targetPick = Pick.mount(box, { options: opts.map(t => ({ value: t.key, label: t.label, hint: t.hint, ...(t.group ? { group: true, alias: t.alias } : {}) })), value: null, placeholder: MT.another, label: MT.another, noMatch: C.companyNoMatch, help: { closest: 3, lead: C.companyClosest, notes: [C.companySectors] }, free: { label: text => fill(C.companyUse, { text }), max: 80, pick: useCompany }, ...(companyMore ? { more: companyMore } : {}),
          onChange: v => { if (!v) return; ++useTok; const sec = Network.sectorOfKey(v); if (sec) { s.sector = sec; s.key = null; } else { s.key = v; s.sector = null; } s.focusNext = "target"; setTimeout(redraw, 0); } });
        picks.push(targetPick);
        if (companyMore) targetPick.input.addEventListener("focus", () => { directory.load().then(() => { if (targetPick.input.isConnected) targetPick.refresh(); }, () => { }); }, { once: true });
      }
      main.querySelectorAll("[data-say]").forEach(b => b.onclick = () => openSay(b.dataset.say, b));
      // focus after the draw: the control the person used, drawn anew
      const next = s.focusNext; s.focusNext = null;
      const focusOn = el => { if (el) el.focus({ preventScroll: true }); };
      // a chip by its key, case aside (a goal company kept in another case is still its chip); in view after a press in
      // the list far below
      const chipOf = k => [...main.querySelectorAll("[data-co]")].find(b => b.dataset.co.toLowerCase() === String(k || "").toLowerCase()) || null;
      if (next === "co") { const b = chipOf(s.key); focusOn(b); if (b && b.scrollIntoView) setTimeout(() => { if (b.isConnected) b.scrollIntoView({ block: "nearest" }); }, 0); }   // after keepScroll puts the page back
      else if (next === "target") { if (targetPick) targetPick.focus(); else focusOn(main.querySelector("[data-co-remove]")); }
      else if (next === "sector") focusOn(main.querySelector(`[data-sector-co="${CSS.escape(s.key || "")}"]`) || (targetPick && targetPick.input));
      else if (next === "role" && rolePick) rolePick.focus();
      else if (next === "change") focusOn($("#meet-change-role"));
      // "What to say": the right sidebar for one type, with the company on (or the professor picked, for faculty)
      // while its sidebar is open the card's button reads "Open on the right" (the mock; words, not colour), back on close
      function openSay(type, opener) {
        const S0 = sayBody(type);
        const el = sideMount("nw-say", UI.sidebar({ id: "nw-say", title: MT.title, eyebrow: Meet.sideEyebrow(type, S0.who), body: S0.html, closeLabel: MT.close }));
        wireSay(el, type, S0);
        s.say = type; sideShift(true);
        const words = opener.textContent; opener.textContent = MT.openRight;
        Sidebar.open(el, opener, { onClose: () => { if (s.say === type) s.say = null; sideShift(false); if (opener.isConnected) opener.textContent = words; } });
      }
      function sayBody(type) {
        let profs = [], who = s.key ? shown(s.key) : "", sayTarget = tx;
        if (type === "faculty") {
          // today's faculty tab's rows and order (Network.who), the professor on the first until another is pressed
          profs = Meet.profRows(K);
          if (!profs.some(p => p.slug === s.prof)) s.prof = profs.length ? profs[0].slug : null;
          const t = s.prof ? Network.targetsOf("faculty", K).find(x => x.key === s.prof) : null;
          sayTarget = t ? t.row : null; who = t ? t.label : "";
        }
        const KK = type === "faculty" ? K : Kx, S = Network.say(type, KK, sayTarget), title = pickedTitle(), project = Meet.projectLine(title);
        // with a picked project The ask names it, at the company say() read (a same-named pick by its plain name)
        const ask = project ? Meet.projectAsk(type, KK, sayTarget, title) : null;
        const card = cards.find(c => c.id === type) || closer.find(c => c.id === type && c.search) || null;
        const addResume = state.resume ? "" : ` <a href="${esc(resumeHref())}" data-resume-link>${esc(C.approach.addResume)}</a> ${esc(C.approach.addResumeAfter)}`;
        const html = Meet.sideHtml({ type, card, S, titles: type === "faculty" ? null : Meet.titles(type, Kx), source: Meet.source(type, Kx, plain), project, ask, addResume, profs, prof: s.prof, faculty: type === "faculty" ? Meet.facultyState(K, rosterFailed) : null });
        return { html, who, text: Meet.paste(S.pasteText, project, ask) };
      }
      function wireSay(el, type, S0) {
        const ok = el.querySelector("#nw-copied"), copy = el.querySelector("#nw-copy");
        if (copy) {
          const said = m => { ok.textContent = m; setTimeout(() => { if (ok.isConnected) ok.textContent = ""; }, 2000); };
          const byHand = () => { const ta = document.createElement("textarea"); ta.value = S0.text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); let done = false; try { done = document.execCommand("copy"); } catch { } ta.remove(); said(done ? C.approach.copied : C.approach.copyFailed); };
          copy.onclick = () => { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(S0.text).then(() => said(C.approach.copied), byHand); else byHand(); };
        }
        // a professor picked in the faculty sidebar: its talking points in place, the focus on the professor pressed
        el.querySelectorAll("[data-prof]").forEach(b => b.onclick = () => {
          s.prof = b.dataset.prof; kept.prof = s.prof;
          const S1 = sayBody(type);
          el.querySelector(".sidebar-body").innerHTML = S1.html;
          const eb = el.querySelector(".sidebar-eyebrow"); if (eb) eb.innerHTML = Meet.sideEyebrow(type, S1.who);
          wireSay(el, type, S1);
          const pb = el.querySelector(`[data-prof="${CSS.escape(s.prof)}"]`); if (pb) pb.focus();
        });
      }
    };
    const redraw = () => keepScroll(draw);
    const reload = () => load().then(r => { if (r && here()) { X = r; redraw(); } }).catch(fail);
    // no role to go on: the Role box empty with its placeholder and one line asking for a role; nothing is searched
    // until one is picked, and the guide (ready on #nw-prep) waits for the prep card
    const drawNone = () => {
      if (location.hash !== "#/network") history.replaceState(null, "", location.pathname + location.search + "#/network");
      page(`<p class="eyebrow">${esc(C.crumb)}</p><h1>${esc(C.heading)}</h1>
        <div class="nw-head"><div class="dlabel nw-role"><span>${esc(C.role)}</span><div id="nw-role"></div></div></div>
        <p class="lead nw-none" id="nw-none">${esc(C.pickRole)}</p>`);
      main.firstElementChild.classList.add("wide", "nw-page");
      picks.push(Pick.mount($("#nw-role"), { options: roleOptions, value: null, placeholder: C.rolePlaceholder, label: C.role, noMatch: C.roleNoMatch, help: roleHelp, onChange: v => { if (roleOk(v)) { s.role = v; s.key = null; s.focusNext = "role"; reload(); } } }));
    };
    if (!s.role) { drawNone(); return; }
    X = await load(); if (!X) return;
    await learnCompany();
    if (here()) draw();
  }
  // a game: its own screen once built; until then, what it will be. A built game is web/games/<slug>.js, loaded
  // by index.html, which registers window.Games[slug] = { mount(el, ctx) } (contract in games/README.md)
  window.Games = window.Games || {};
  async function play(slug) {
    const gm = (await games()).find(g => g.slug === slug);
    if (!gm) return home();
    crumbs([[CM.home, "#/home"], [gm.title, null]]); showAside(null);
    const G = window.Games[slug];
    if (gm.status === "live" && G && G.mount) { main.innerHTML = ""; window.scrollTo(0, 0); return G.mount(main, { Atlas, game: gm, showAside, crumbs, esc }); }
    page(`<p class="eyebrow">${esc(Copy.games.comingSoon)}</p><h1>${esc(gm.title)}</h1><p class="lead">${esc(gm.tagline)}.</p>
      <div class="cover big"><img src="${esc(gm.cover)}" alt="${esc(fill(Copy.games.earlyDesign, { title: gm.title }))}" onerror="this.remove()"><span class="ph-t">${esc(gm.title)}</span></div>
      <div class="mt-4 row"><a class="btn" href="#/home">${esc(CM.backHome)}</a><a class="btn quiet" href="#/explore">${esc(Copy.games.exploreRoles)}</a></div>`, true);
  }
  // ---------- 2. tell us about you: three questions and an optional resume, then a summary of what we know (Y3) ----------
  // Owner's decisions (2026-10-24): the program options are the ones Cornell Tech and IE New York offer, folded to the
  // five groups the postings can say something about (the beachhead: no law, PhD or undergrad for now, no "working");
  // the second question, the person's stage in the search, went on 2026-12-02 (owner): it changed little on screen.
  // A profile kept from before still carries `stage`; it is read by nothing and dropped at the next save here.
  const YOU = Copy.you, Q = YOU.questions;   // the questions, in order (web/copy.js): key, title, options as [id, label, examples]
  const WHERE = Object.fromEntries(Q[0].options.map(o => [o[0], o[1]])), WHERE_SHORT = YOU.whereShort;
  // a program id from an id or a label (the door's Tally form returns the label); "" when neither
  const whereId = v => { const t = String(v || "").trim(); if (WHERE[t]) return t; const hit = Q[0].options.find(o => o[1].toLowerCase() === t.toLowerCase()); return hit ? hit[0] : ""; };
  // the answers About you keeps: the old `stage` is left out at every save (state.js still reads a profile that has it)
  const youKeep = (v, where, fields) => { const { stage, ...rest } = v || {}; return { ...rest, where: where || null, fields }; };
  let wiz = null;
  // "Add your résumé" on Find jobs and Networking (2026-11-06): the résumé step alone, and back to the same address
  // after the read. The href is set again at the click, since those screens rewrite their hash as the person types.
  const resumeHref = () => Routes.You.resumeHref(Q.length, location.hash);
  document.addEventListener("click", e => { const a = e.target && e.target.closest ? e.target.closest("a[data-resume-link]") : null; if (a) a.setAttribute("href", resumeHref()); }, true);
  // a door answer kept before About you read it (a visit from before 2026-11-01, or a door left by a reload) lands now,
  // under the same rule as keepDoor
  { const w = doorKept().where, next = WHERE[w] ? Routes.You.fromDoor(state.you, w) : null; if (next) { state.you = next; store.set("you", next); } }
  // a question's options as [id, label, examples]; the fields carry two example roles each (owner's choice Y1), so a
  // name like "Operations & general management" says what is inside
  function questionOpts(ix, q) {
    const examples = g => { const names = g.roles.map(r => (ix.roles[r] || {}).label).filter(Boolean).slice(0, 2); return names.length ? names.join(" · ") : g.id === "product" ? YOU.productExamples : ""; };
    return q.multi ? ix.groups.map(g => [g.id, g.label, examples(g)]) : q.options.map(([id, label, ex]) => [id, label, ex || ""]);
  }
  // About you answered: a program (not one the door filled in alone), a stage, a field, or a résumé on file (You.answered)
  const youAnswered = () => Routes.You.answered(state.you, state.resume);
  // About you in one line, for a screen that shows it beside its own content (home): what you study, your
  // fields, the résumé on file or not, and Edit to #/you
  function youLine(ix) {
    const y = state.you || {}, YI = YOU.inline;
    const fields = (y.fields || []).map(id => (ix.groups.find(g => g.id === id) || {}).label).filter(Boolean);
    const parts = [y.where ? esc(WHERE_SHORT[y.where] || WHERE[y.where]) : esc(YI.noWhere),
      fields.length ? `<b>${esc(join(fields))}</b>` : esc(YI.noFields), state.resume ? esc(fill(YI.resumeOn, { name: state.resume.name })) : esc(YI.noResume)];
    return `<div class="strip" aria-label="${esc(YI.summaryAria)}"><span class="dotg"></span><span>${parts.join(" · ")}</span><a href="#/you">${esc(CM.edit)}</a></div>`;
  }
  // About you drawn inside `el` (owner's feedback 2026-11-01; home, and Networking through window.AtlasUI): the two
  // questions of #/you (Copy.you.questions: where, fields), then the optional résumé drop, one step at a time,
  // saved to the same state.you and localStorage "you" as #/you after every answer, so leaving halfway keeps what was
  // answered. It opens on the first question not answered yet (You.firstStep: the door's program answer skips the first);
  // Back reaches the earlier ones. "Skip for now" on every step keeps what was answered and ends; on the résumé step
  // a chosen file is kept and ends it, and Done ends it with what is on file. Either way the door's mark on the
  // program goes (the person has seen it), you_done goes out as #/you sends it, and opts.onDone() runs. The résumé step
  // is the shell's form (ids #drop, #file, #file-status), so a page holds one of these, or one résumé form, at a time. Returns a promise (the index loads first).
  function youInline(el, opts) {
    const o = opts || {}, YI = YOU.inline;
    return Atlas.index().then(ix => {
      if (!el || !el.isConnected) return;
      const y0 = state.you || {};
      const a = { where: y0.where || null, fields: new Set(y0.fields || []) };
      let i = Routes.You.firstStep(y0, Q.map(q => q.key)), seen = false;   // seen: the person picked a program here, or ended
      const save = () => { state.you = youKeep(state.you, a.where, [...a.fields]); if (seen) delete state.you.whereFrom; store.set("you", state.you); wiz = null; syncProfile(); };
      let ended = false;   // Skip, Done and a chosen file each end it, once
      const finish = () => {
        if (ended) return; ended = true;
        seen = true; save(); track("you_done");
        if (o.onDone) o.onDone();
      };
      const draw = () => {
        if (!el.isConnected) return;
        const q = Q[i], last = i === Q.length;
        const S = Routes.You.steps(i, Q.length);
        const steps = `<div class="steps">${Array.from({ length: S.bars }, (_, k) => `<i class="${k < S.done ? "done" : ""}"></i>`).join("")}</div>`;
        const nav = `<div class="row between yi-nav"><span>${i > 0 ? `<button type="button" class="btn quiet" data-yi="back">${esc(CM.back)}</button>` : ""}</span><span class="row"><button type="button" class="btn" data-yi="skip">${esc(YI.skip)}</button><button type="button" class="btn primary" data-yi="next" data-reads>${esc(last ? YI.done : YOU.next)}</button></span></div>`;
        if (!last) {
          const on = id => q.multi ? a.fields.has(id) : a[q.key] === id;
          el.innerHTML = `<p class="small muted">${esc(YI.lead)}</p>${steps}<p class="eyebrow">${esc(S.label)}</p><h3>${esc(q.title)}</h3>${q.hint ? `<p class="small muted">${esc(q.hint)}</p>` : ""}
            <div class="opts${q.multi ? " two" : ""}">${questionOpts(ix, q).map(([id, label, ex]) => `<button type="button" class="opt${on(id) ? " on" : ""}" data-opt="${esc(id)}" aria-pressed="${on(id)}">${esc(label)}${ex ? `<small>${esc(ex)}</small>` : ""}</button>`).join("")}</div>${nav}`;
          el.querySelectorAll("[data-opt]").forEach(b => b.onclick = () => {
            const id = b.dataset.opt;
            if (q.multi) { a.fields.has(id) ? a.fields.delete(id) : a.fields.add(id); save(); draw(); return; }
            a[q.key] = id; if (q.key === "where") seen = true; save(); i++; draw();
          });
        } else {
          el.innerHTML = `<p class="small muted">${esc(YI.lead)}</p>${steps}<p class="eyebrow">${esc(S.label)}</p><h3>${esc(YOU.addResume)}</h3><p class="small muted">${esc(YOU.resumeLead)}</p>${resumeForm()}${nav}`;
          wireResumeForm(finish);   // a chosen file is kept and ends it, as Done did
        }
        const btn = k => el.querySelector(`[data-yi="${k}"]`);
        if (btn("back")) btn("back").onclick = () => { i--; draw(); };
        btn("skip").onclick = () => finish();
        btn("next").onclick = () => { if (last) { finish(); return; } if (!q.multi && !a[q.key]) return; i++; draw(); };
      };
      draw();
    });
  }
  // the About you pieces other screens draw with (Networking, agent E's #/network): plain functions on one object
  window.AtlasUI = Object.assign(window.AtlasUI || {}, { youInline, youAnswered, youLine });
  // "#/you" is the summary once anything is known; "#/you?step=N" opens the wizard at one question to change it
  async function you() {
    const ix = await Atlas.index();
    if (!ix.roles[Atlas.productKey("pm")]) Atlas.product().then(() => { if (wiz && location.hash.startsWith("#/you")) you(); }).catch(() => { });   // the product field's example roles
    crumbs([[YOU.crumb, null]]); showAside(null);
    const { query } = Routes.parseRoute(location.hash);
    const editing = query.step != null;
    // the front door: About you is the goal (frontYou); only the resume step stays, where the resume links lead
    if (frontDoorOn() && !(editing && Number(query.step) === Q.length)) { wiz = null; return frontYou(); }
    if (!editing && !wiz && (state.you || state.resume)) return youSummary(ix);
    if (wiz && wiz.hash !== location.hash && editing) wiz = null;   // a new link into the wizard starts it again
    if (!wiz) wiz = { hash: location.hash, step: editing ? Math.max(0, Math.min(Q.length, Number(query.step) || 0)) : 0, back: editing, after: Routes.You.after(query.next, editing), next: Routes.You.returnTo(query.next), answers: { ...(state.you || {}), fields: new Set((state.you || {}).fields || []) } };
    if (wiz.first == null) wiz.first = wiz.step;
    const forward = () => { wiz.step++; }, backward = () => { wiz.step--; };
    const render = () => {
      const i = wiz.step, S = Routes.You.steps(i, Q.length);   // the bar and its label count the same steps (You.steps)
      const steps = `<div class="steps">${Array.from({ length: S.bars }, (_, k) => `<i class="${k < S.done ? "done" : ""}"></i>`).join("")}</div>`;
      const after = wiz.after;
      // Back from the step a return link opened goes back to that screen
      const leave = () => { if (wiz.next && i === wiz.first) { const n = wiz.next; wiz = null; location.hash = n; return true; } return false; };
      const nav = (nextLabel, nextAction) => `<div class="mt-4 row between"><button type="button" class="btn quiet" id="back">${esc(CM.back)}</button><span class="row">${i === Q.length ? `<a class="btn" href="${after}" id="skip">${esc(YOU.skip)}</a>` : ""}<button type="button" class="btn primary" id="next" data-reads>${esc(nextLabel)}</button></span></div>`;
      if (i < Q.length) {
        const q = Q[i];
        // the options with their examples (questionOpts); all eleven fields sit above the fold in two columns
        const opts = questionOpts(ix, q);
        const on = id => q.multi ? wiz.answers.fields.has(id) : wiz.answers[q.key] === id;
        page(`${steps}<p class="eyebrow">${esc(S.label)}</p><h1>${esc(q.title)}</h1>${q.hint ? `<p class="lead">${esc(q.hint)}</p>` : ""}
          <div class="opts${q.multi ? " two" : ""}">${opts.map(([id, label, ex]) => `<button type="button" class="opt${on(id) ? " on" : ""}" data-opt="${esc(id)}" aria-pressed="${on(id)}">${esc(label)}${ex ? `<small>${esc(ex)}</small>` : ""}</button>`).join("")}</div>${nav(YOU.next)}`, true);
        if (q.multi) main.firstElementChild.classList.add("roomy");   // two columns of cards need more than the narrow column
        main.querySelectorAll("[data-opt]").forEach(b => b.onclick = () => { const id = b.dataset.opt; if (q.multi) { wiz.answers.fields.has(id) ? wiz.answers.fields.delete(id) : wiz.answers.fields.add(id); render(); } else { wiz.answers[q.key] = id; forward(); render(); } });
        $("#next").onclick = () => { if (!q.multi && !wiz.answers[q.key]) return; forward(); render(); };
        $("#back").onclick = () => { if (leave()) return; if (i === 0) { const b = wiz.back; wiz = null; location.hash = b ? "#/you" : "#/home"; } else { backward(); render(); } };
        return;
      }
      page(`${steps}<p class="eyebrow">${esc(S.label)}</p><h1>${esc(YOU.addResume)}</h1>
        <p class="lead">${esc(YOU.resumeLead)}</p>
        ${resumeForm()}${nav(wiz.next ? YOU.readBack : YOU.showRoles)}`, true);
      // a chosen file is kept and moves on as Next does; Next moves on with the résumé on file, or none
      const onward = () => { saveYou(); location.hash = after; if (location.hash === after) you(); };
      wireResumeForm(onward);
      $("#back").onclick = () => { if (leave()) return; if (frontDoorOn()) { wiz = null; location.hash = "#/you"; return; } backward(); render(); };   // the front door asks no program or fields
      $("#skip").onclick = () => saveYou();
      $("#next").onclick = onward;
    };
    const saveYou = () => { const { level, aim } = state.you || {}; state.you = { where: wiz.answers.where || null, fields: [...wiz.answers.fields], ...(level ? { level } : {}), ...(aim ? { aim } : {}) }; store.set("you", state.you); wiz = null; track("you_done"); syncProfile(); };
    render();
  }
  // the account's saved line and its Forget (accounts on): on About you's summary and, with the front door, on its
  // About you (frontYou), the one section and the one handler
  function accountForgetHtml() {
    return stateOn() ? `<section class="you-saved"><p><button type="button" class="linkish link" id="you-forget">${esc(YOU.forget)}</button> <span class="small muted">${esc(YOU.forgetLine)}</span></p><p class="small" id="you-forget-out" aria-live="polite"></p></section>` : "";
  }
  // the forget button (step 3): the person's rows in the three tables go; this browser keeps its own copy
  // 2026-12-02: every table's rows (State.TABLES, the résumé's text included), then this browser's copies of them
  // and the other personal keys; the session stays, so the account goes on, empty
  function wireAccountForget() {
    const fg = $("#you-forget"); if (fg) fg.onclick = async () => {
      const out = $("#you-forget-out"); fg.disabled = true; out.textContent = YOU.forgetting;
      const unsent = dirtyList();
      clearTimeout(pushTimer); rawDrop(DIRTY_KEY);   // nothing queued may put a row back
      const unsentMarks = await trackStop();   // nor a Find jobs mark on its way (2026-12-02); put back if the delete fails
      const s = await Auth.session(), done = s ? await State.forget(s) : false;
      if (!done) { if (unsent.length) rawPut(DIRTY_KEY, [...new Set([...unsent, ...dirtyList()])]); trackRestore(unsentMarks); out.textContent = YOU.forgetFailed; fg.disabled = false; return; }
      clearLocal(true); reloadMemory();
      try { localStorage.setItem(ACCOUNT_UID_KEY, s.uid); } catch { }   // the empty copy here is this account's
      syncedUid = s.uid;
      if (frontDoorOn()) topBar("you");   // the menu's foot showed the goal just forgotten
      await you();   // nothing answered now: About you opens on its first question, under the line that says it is done
      const was = $("#you-forget-out"); if (was) was.remove();   // the front door's About you draws the section again: one line says it
      const box = main.querySelector(".page") || main;
      box.insertAdjacentHTML("afterbegin", `<p class="notice" role="status" id="you-forget-out">${esc(YOU.forgotten)}</p>`);
    };
  }
  // What the system knows (owner's choice Y3, B and A): the answers with an edit link each, what the resume gave,
  // and the fields it all points to with the reason for each. "About you" in the top bar opens this, not question 1.
  async function youSummary(ix) {
    const y = state.you || {}, r = state.resume, rg = r ? await rough() : null;
    const { fields, why } = await fitFields();   // (the role search the "I know the role" stage led with went on 2026-12-02)
    // a row is one link: clicking anywhere on it opens the page (owner's choice 2026-10-24); the label at the right says where
    const row = (t, m, link) => link ? `<a class="r" href="${link[1]}"><span class="t">${t}</span><span class="n">${link[0]}</span><span class="m">${m}</span></a>` : `<div class="r"><span class="t">${t}</span><span class="m">${m}</span></div>`;
    const chosen = (y.fields || []).map(id => (ix.groups.find(g => g.id === id) || {}).label).filter(Boolean);
    const answers = `<div class="list">${row(esc(YOU.study), y.where ? esc(WHERE[y.where]) : esc(YOU.notAnswered), [esc(CM.editLower), "#/you?step=0"])}${row(esc(YOU.fields), chosen.length ? esc(chosen.join(", ")) : esc(YOU.noFields), [esc(CM.editLower), "#/you?step=1"])}</div>`;
    const closest = rg ? Object.entries(rg.scores).filter(([id, v]) => v > 0 && ix.roles[id]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => `<a href="#/role/${esc(id)}">${esc(ix.roles[id].label)}</a>`) : [];
    const resume = r ? `<div class="list">${row(esc(r.name), esc(fill(Routes.You.aiRead(r) ? YOU.resumeLine : YOU.resumeLineLocal, { words: fmt(r.words) })), [esc(YOU.replace), `#/you?step=${Q.length}`])}${row(esc(YOU.closest), closest.length ? closest.join(" · ") : esc(YOU.noRole), null)}</div>` : `<p class="mt-2 small muted">${esc(YOU.noResume)} <a class="link" href="#/you?step=${Q.length}">${esc(YOU.addOne)}</a> ${esc(YOU.addOneAfter)}</p>`;
    const fieldRows = [...fields].map(id => ix.groups.find(g => g.id === id)).filter(Boolean).sort((a, b) => (b.nOpen || 0) - (a.nOpen || 0)).map(g => row(esc(g.label), esc(why.get(g.id)), [esc(CM.openArrow), "#/field/" + g.id]));
    // what the games recorded, role by role (PLAN.md v12, decision 4)
    const GS = window.GameShell, roles = GS ? Object.entries(GS.record.read().roles) : [];
    let P = null; if (roles.some(([id]) => (ix.roles[id] || {}).set === "product" || id.startsWith("product."))) P = await Atlas.product().catch(() => null);
    const knowRows = roles.filter(([id]) => ix.roles[id]).map(([id, r]) => { const k = GS.record.summary(GS.record.read(), id, GS.record.asksOf(ix, P, id)); const parts = [k.total ? fill(YOU.asksKnown, { n: k.known.length, m: k.total }) : null, k.ladders.length ? fill(k.ladders.length === 1 ? YOU.ladderSorted : YOU.laddersSorted, { n: k.ladders.length }) : null, k.postings ? fill(k.postings === 1 ? YOU.postingRead : YOU.postingsRead, { n: k.postings }) : null, k.demand ? fill(k.demand === 1 ? YOU.pairSeen : YOU.pairsSeen, { n: k.demand }) : null].filter(Boolean); return { id, label: ix.roles[id].label, n: k.known.length, line: parts.join(" · ") || YOU.played, updated: r.updated || "" }; }).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map(x => row(esc(x.label), esc(x.line), [esc(CM.openLower), "#/role/" + x.id]));
    // the roles the person hearted (step 5), each with its heart so one can go from here
    const savedRows = hearts().filter(id => ix.roles[id]).map(id => heartRow(id, ix.roles[id].label, row(esc(ix.roles[id].label), esc((ix.groups.find(g => g.id === ix.roles[id].group) || {}).label || ""), [esc(CM.openLower), "#/role/" + id])));
    page(`<h1>${esc(YOU.heading)}</h1><p class="lead">${esc(YOU.lead)}</p>
      <div class="two"><div><h2>${esc(YOU.answers)}</h2>${answers}</div><div><h2>${esc(YOU.resume)}</h2>${resume}</div></div>
      <h2>${esc(YOU.savedRoles)}</h2>${savedRows.length ? `<div class="list">${savedRows.join("")}</div>` : `<p class="small muted">${esc(YOU.noSaved)}</p>`}
      <h2>${esc(YOU.fitFields)}</h2>${fieldRows.length ? `<div class="list">${fieldRows.join("")}</div>` : `<p class="small muted">${esc(YOU.noFitFields)}</p>`}
      ${knowRows.length ? `<h2>${esc(YOU.games)}</h2><p class="small muted">${esc(YOU.gamesLead)}</p><div class="list you-know">${knowRows.join("")}</div>` : ""}
      ${accountForgetHtml()}
      <div class="mt-5 row"><a class="btn primary" href="#/explore">${esc(YOU.exploreFields)}</a><button type="button" class="btn quiet" id="start-over" aria-expanded="false" aria-controls="so-ask">${esc(YOU.startOver)}</button></div>
      <div class="confirm-row" id="so-ask" role="group" aria-labelledby="so-q" hidden><p id="so-q">${esc(YOU.startOverAsk)}</p><button type="button" class="btn primary" id="so-yes">${esc(YOU.startOverYes)}</button><button type="button" class="btn quiet" id="so-keep">${esc(YOU.startOverKeep)}</button></div>`);
    wireHearts(main);
    wireAccountForget();
    // Start over asks once (2026-11-06): Keep changes nothing and gives focus back to the button
    const so = $("#start-over"), ask = $("#so-ask");
    so.onclick = () => { ask.hidden = false; so.setAttribute("aria-expanded", "true"); $("#so-keep").focus(); };
    $("#so-keep").onclick = () => { ask.hidden = true; so.setAttribute("aria-expanded", "false"); so.focus(); };
    $("#so-yes").onclick = () => { state.you = null; state.resume = null; state.rough = null; state.match = null; state.fit = null; store.set("you", null); store.set("resume", null); forgetExtras(); if (window.Infer) Infer.forget(); Atlas.useInferred(null, []); wiz = null; you(); };
  }
  // About you with the front door (Cowork's review, 2026-12-04): the goal as home shows it (role, company, resume, how
  // technical) with Change (question 1), and Forget, which clears what the open flow holds in this browser (forgetOpen:
  // open.tree, open.flow, open.extras and its files) and the resume on file (forgetResume). The program and fields questions are not
  // asked. With the account on, the account's Forget stands in for it: it deletes the account's rows and clears this
  // browser too.
  function frontYou(forgotten) {
    const F = Copy.map.front, Y = F.you, held = openTree();
    const kept = !!(held || state.resume || store.get(OPEN_FLOW_KEY) || (openExtrasOn() && extrasHeld()));
    page(`<div class="fd-you" id="fd-you"><h1>${esc(YOU.heading)}</h1><p class="lead">${esc(Y.lead)}</p>
      ${forgotten ? `<p class="notice" role="status" id="fd-you-out" tabindex="-1">${esc(Y.forgotten)}</p>` : ""}
      <section class="fd-you-goal" aria-labelledby="fd-you-h"><h2 id="fd-you-h">${esc(F.home.goalAria)}</h2>${held ? frontGoal(held, "fd-you-goal") : `<p class="m-0">${esc(F.side.noGoal)}</p><p><a class="btn primary" href="#/map" id="fd-you-start">${esc(F.door.start)}</a></p>`}</section>
      ${stateOn() ? fdAccountForgetHtml() : kept ? `<p class="fd-you-forget"><button type="button" class="btn" id="fd-you-forget" aria-expanded="false" aria-controls="fd-forget-ask">${esc(Y.forget)}</button></p>
      ${fdForgetAsk(Y.forgetAsk, "fd-forget-yes")}` : ""}</div>`);
    wireAccountForget();
    // Forget asks once (owner, 2026-12-04), as Start over does on the old About you: Keep changes nothing and gives the
    // focus back to Forget; the yes is the one that forgets (with the account on, the account's own, wireAccountForget)
    const fg = $("#fd-you-forget"), ask = $("#fd-forget-ask");
    if (fg && ask) {
      fg.onclick = () => { ask.hidden = false; fg.setAttribute("aria-expanded", "true"); $("#fd-forget-keep").focus(); };
      $("#fd-forget-keep").onclick = () => { ask.hidden = true; fg.setAttribute("aria-expanded", "false"); fg.focus(); };
    }
    const yes = $("#fd-forget-yes"); if (yes) yes.onclick = () => { forgetOpen(); forgetResume(); topBar("you"); frontYou(true); const o = $("#fd-you-out"); if (o) o.focus(); };
  }
  // the confirm row under the front door's Forget (About you, and Forget them under the cards): the question, the yes
  // (`yesId`) and Keep; `open` draws it shown (a redraw while it is open). The yes is neutral (`btn`, as Forget itself
  // is): removing things is never the main action (owner, 2026-12-05)
  const fdForgetAsk = (q, yesId, open = false) => { const Y = Copy.map.front.you; return `<div class="confirm-row" id="fd-forget-ask" role="group" aria-labelledby="fd-forget-q"${open ? "" : " hidden"}><p id="fd-forget-q">${esc(q)}</p><button type="button" class="btn" id="${yesId}">${esc(Y.forgetYes)}</button><button type="button" class="btn quiet" id="fd-forget-keep">${esc(Y.forgetKeep)}</button></div>`; };
  // the account's Forget on the front door's About you: the same words as accountForgetHtml, a line that the account
  // and its email stay (the delete takes the rows of State.TABLES, never the sign-in), and the confirm row whose yes is
  // the account's own button (#you-forget, wired by wireAccountForget)
  const fdAccountForgetHtml = () => { const Y = Copy.map.front.you; return `<section class="you-saved"><p><button type="button" class="btn" id="fd-you-forget" aria-expanded="false" aria-controls="fd-forget-ask">${esc(YOU.forget)}</button> <span class="small muted">${esc(YOU.forgetLine)}</span></p>
      <p class="small fd-you-kept" id="fd-you-kept">${esc(Y.accountKept)}</p>${fdForgetAsk(Y.accountAsk, "you-forget")}<p class="small" id="you-forget-out" aria-live="polite"></p></section>`; };
  // one line on Explore that says what we know and why each field is there (owner's choices Y3 A and E3)
  function profileStrip(ix, why) {
    const y = state.you || {}, label = id => (ix.groups.find(g => g.id === id) || {}).label || id;
    const chosen = [...why].filter(([, w]) => w === YOU.why.picked).map(([id]) => label(id));
    const fromResume = [...why].filter(([, w]) => w !== YOU.why.picked).map(([id]) => label(id));
    const parts = [y.where ? esc(WHERE_SHORT[y.where] || WHERE[y.where]) : null, chosen.length ? `<b>${esc(join(chosen))}</b> ${esc(YOU.strip.chosen)}` : null, fromResume.length ? `<b>${esc(join(fromResume))}</b> ${esc(YOU.strip.fromResume)}` : state.resume ? esc(YOU.strip.noField) : esc(YOU.strip.noResume)].filter(Boolean);
    return `<div class="strip"><span class="dotg"></span><span>${parts.join(" · ")}</span><a href="#/you">${esc(CM.edit)}</a></div>`;
  }
  // the resume: a drop zone and what was read. A file only: the paste box went on 2026-11-01 (owner's feedback) from
  // every screen that draws this form (About you, home's inline questions, the fit screen, #/skills, the class picker)
  // and from the rail's own drop; the posting and course forms keep theirs (wireFileDrop)
  // Choosing or dropping a file is the whole act (2026-11-12, the owner: "it takes an extra couple of clicks or it gets
  // lost"): a résumé of 40 words or more is kept at once (takeResume) and the screen's `after()` runs, the step its
  // "Read it" button used to take; under 40 words the status says so and nothing is kept. Nothing waits between the
  // pick and the keep, so no other screen can take a file this one read. While a file is read a redraw draws the zone
  // in its processing state (`reading`), and the line about a file it did not keep stays until the screen changes
  // (`note`): a redraw never shows an empty zone for a file the person just chose.
  let reading = null;   // { name, step } while a résumé file is read and kept
  let note = null;      // { at, text }: the last pick's line when nothing was kept
  const screenAt = () => location.hash.split("?")[0];
  const wordsOf = text => text.trim() ? text.trim().split(/\s+/).length : 0;
  const fileStatus = t => { const el = $("#file-status"); if (el) el.textContent = t; };
  function resumeForm() {
    const r = state.resume;
    // the first personal act (step 2): with accounts on and no session, the drop zone is the sign-in's door
    if (accountsOn() && !Auth.stored() && !r) { const S = Copy.signin; return `<div class="si-gate" id="drop-gate"><b>${esc(S.gateHeading)}</b><p class="small muted">${esc(S.gateLine)}</p><a class="btn primary" href="${esc(signinHref())}">${esc(S.gateButton)}</a></div>`; }
    return resumeZone(RF.drop, r ? `${esc(fill(RF.using, { name: r.name, words: fmt(r.words) }))} <button type="button" class="linkish link" id="forget">${esc(RF.forget)}</button>` : "");
  }
  // the résumé's drop zone as it stands: busy while a file is read, the last line about a file it did not keep
  function resumeZone(heading, status = "") {
    if (reading) return dropZone(heading, esc(fill(RF.reading, { name: reading.name })), reading.step);
    if (note && note.at === screenAt()) return dropZone(heading, esc(note.text));
    return dropZone(heading, status);
  }
  // The one drop zone (usability pass 2026-11-06, B-02): drag and drop, or "choose a file", a real button that opens the
  // file dialog on Enter and Space (the input stays hidden; a label is not a Tab stop). `status` is HTML, already escaped;
  // `busy`, a step of STEPS, draws it in the processing state.
  function dropZone(heading, status = "", busy = null) {
    return `<div class="drop${busy ? " busy" : ""}" id="drop"><p><b>${esc(heading)}</b> ${esc(RF.or)} <button type="button" class="linkish link" id="file-pick" aria-controls="file">${esc(RF.choose)}</button></p><input type="file" id="file" accept=".pdf,.docx,.txt,.md" hidden tabindex="-1"><p class="small muted" id="file-status">${status}</p>${busy ? `<div class="proc" role="status" aria-live="polite">${procHtml(busy)}</div>` : ""}</div>`;
  }
  // a file's text, read in the browser: a PDF with pdf.js, a .docx with mammoth, anything else as text. The résumé
  // form and the side-project flow's "Add more about you" both read files with it; nothing leaves the browser here.
  async function fileText(file) {
    if (/\.pdf$/i.test(file.name)) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; const t = [];
      for (let p = 1; p <= pdf.numPages; p++) { const pg = await pdf.getPage(p); const c = await pg.getTextContent(); t.push(c.items.map(i => i.str + (i.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+\n/g, "\n")); }
      return t.join("\n");
    }
    if (/\.docx$/i.test(file.name)) return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    return await file.text();
  }
  // the zone's hands: a drop, "choose a file" and the input; `onFile(file)` gets each file while the zone is not busy.
  // The input is emptied after each choice, so the same file chosen again is read again (a browser fires no change
  // for an unchanged value).
  function wireDrop(onFile) {
    const drop = $("#drop"); if (!drop) return false;   // the sign-in's door stands in its place
    const take = file => { if (file && !drop.classList.contains("busy")) onFile(file); };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); take(e.dataTransfer.files[0]); };
    const pick = $("#file-pick"); if (pick) pick.onclick = () => { if (!drop.classList.contains("busy")) $("#file").click(); };
    $("#file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; take(f); };
    return true;
  }
  // the résumé form: a chosen file is read and kept, then `after()` runs when the person is still on the same screen
  function wireResumeForm(after) {
    if (!wireDrop(async file => {
      const at = screenAt(); note = null;
      reading = { name: file.name, step: "file" };
      fileStatus(fill(RF.reading, { name: file.name })); processing("file");
      const end = line => { reading = null; processing(null); if (line) { note = { at, text: line }; fileStatus(line); } };
      let r;
      try { const text = await fileText(file); r = { text, name: file.name, words: wordsOf(text) }; }
      catch (e) { end(fill(RF.cantRead, { message: e.message })); return; }
      if (r.words < 40) { end(fill(RF.fewWords, { name: r.name, words: r.words })); return; }
      const ok = await takeResume(r).catch(e => { console.error(e); return false; });
      end(null);
      if (!ok) return;
      fileStatus(fill(RF.read, { name: r.name, words: fmt(r.words) }));
      if (after && screenAt() === at) after();
    })) return;
    if (reading) processing(reading.step);   // drawn again mid-read: the buttons wait too
    const forget = $("#forget"); if (forget) forget.onclick = () => { forgetResume(); note = null; fileStatus(RF.forgotten); };
  }
  // The processing state (owner, 2026-11-01: an upload that waits on the model read looked like it had not taken, so
  // people uploaded again). The drop zone turns into the list of steps with the one running marked, every button marked
  // `data-reads` (the one that acts on what was read: Next, Done, Build) is disabled, and the zone takes no second file
  // until the read is done; `step` null restores the zone and each button as it was. The steps: file (the reader),
  // match (the patterns' read), infer (the model read, up to 20 s).
  const STEPS = ["file", "match", "infer"];
  const procHtml = step => { const i = STEPS.indexOf(step), say = k => k === "file" && procTyped ? Copy.map.front.resume.reading : RF.steps[k]; return `<ul>${STEPS.map((k, j) => `<li class="${j < i ? "done" : j === i ? "now" : ""}"><span class="pm" aria-hidden="true">${j < i ? "✓" : j === i ? "" : "·"}</span>${esc(say(k))}</li>`).join("")}</ul><p class="small muted">${esc(RF.wait)}</p>`; };
  function processing(step) {
    if (reading && step) reading.step = step;
    const drop = $("#drop"), btns = document.querySelectorAll("[data-reads]");
    if (!step) {
      if (drop) { drop.classList.remove("busy", "typed-read"); const box = drop.querySelector(".proc"); if (box) box.remove(); }
      btns.forEach(b => { if (b.dataset.was) { b.disabled = b.dataset.was === "off"; delete b.dataset.was; } });
      return;
    }
    if (drop) {
      // typed lines read (no file given): the zone's "Drop a PDF…" line steps aside and the steps stand alone (step 4)
      drop.classList.add("busy"); drop.classList.toggle("typed-read", procTyped);
      let box = drop.querySelector(".proc");
      if (!box) { box = document.createElement("div"); box.className = "proc"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); drop.appendChild(box); }
      box.innerHTML = procHtml(step);
    }
    btns.forEach(b => { if (!b.dataset.was) { b.dataset.was = b.disabled ? "off" : "on"; b.disabled = true; } });
  }
  let taking = null;   // the read in flight: a second call joins it instead of starting over
  // keep `r` ({ text, name, words }, 40 words or more) as the résumé; false when nothing was kept. With accounts on and
  // no session, the read waits for the sign-in (the zone is the sign-in's door then; the rail's own zone lands here).
  function takeResume(r) {
    if (!r || r.words < 40) return Promise.resolve(false);
    if (accountsOn() && !Auth.stored() && !state.resume) { toHash(signinHref()); return Promise.resolve(false); }
    return taking || (taking = takeResumeNow(r).finally(() => { taking = null; }));
  }
  // the resume form's "Forget it" (and About you's Forget with the front door): the resume on file, what was read from
  // it and the model's read, in this browser
  function forgetResume() {
    state.resume = null; state.rough = null; state.match = null; state.fit = null; store.set("resume", null); if (window.Infer) Infer.forget(); Atlas.useInferred(null, []);
    // the intake thread's copy goes too (open.thread): its resume answer, its status and any unsent paste
    const th = chatKept();
    if (th && ((th.answers && th.answers.resume) || (th.status && th.status.resume) || (th.drafts && th.drafts.resume))) {
      const answers = { ...(th.answers || {}) }, status = { ...(th.status || {}) }, drafts = { ...(th.drafts || {}) };
      delete answers.resume; delete status.resume; delete drafts.resume;
      store.set(CHAT_KEY, { ...th, answers, status, drafts });
      if (chatCtl) chatCtl.forget();   // read again from what is kept
    }
  }
  // two typed lines in place of a file (the front door's question 2, 2026-12-04): kept as the resume on file the way a
  // file's text is, once they reach the writer's floor (Routes.OpenFlow.MIN_TEXT characters; a file's floor is 40 words).
  // Marked `typed`, so the steps while it is read say "Reading what you wrote" (procTyped) and the goal says "Two lines
  // on file" (Routes.OpenFlow.typedResume)
  let procTyped = false;
  function takeTyped(text) {
    const t = String(text == null ? "" : text).trim();
    if (Routes.OpenFlow.typedShort(t) > 0) return Promise.resolve(false);
    if (taking) return taking;
    procTyped = true;
    return (taking = takeResumeNow({ text: t, name: Copy.map.front.resume.typedName, words: wordsOf(t), typed: true }).finally(() => { taking = null; procTyped = false; }));
  }
  async function takeResumeNow(r) {
    processing("match");
    state.resume = r; store.set("resume", r); state.match = null; state.rough = null; state.fit = null;
    Atlas.useInferred(r.text, []);
    track("resume_read");
    try {
      await rough();
      processing("infer");
      await inferResume();
    } finally { processing(null); }
    return true;
  }
  // The model read (web/infer.js, 2026-11-01): the skills the resume shows without naming them, after the patterns'
  // read (its `shown` tells the route what is already credited). Saved on the stored resume as `inferred` and bound to
  // its text for every matcher Atlas hands out (Atlas.useInferred), so the fit, the rail, the launcher, Find jobs, the
  // classes and Who to meet all read it. Awaited by takeResume (the "reading" state covers it; Infer gives up after
  // 20 s); [] when it is off, has no route or fails. Returns true when the read changed what the screens show.
  async function inferResume() {
    const r = state.resume; if (!r || !window.Infer) return false;
    const rg = await rough().catch(() => null); if (!rg || state.resume !== r) return false;
    // with the tech set on, the read may also name its own skills ("all"), and what its patterns found is found too
    const all = !!(window.CONFIG || {}).TECH_ENABLED && !!rg.shownT;
    const set = all ? "all" : "both";
    // the text as /api/infer takes it (sentText: cut to its cap with RESUME_CUT_ENABLED; a longer one is refused there,
    // and the read comes back empty); every line the read quotes is in the first part, so it stands on the whole text
    const sent = sentText(r.text);
    const list = await Infer.read(sent, all ? [...new Set([...rg.shown, ...rg.shownT])] : [...rg.shown], set);
    if (state.resume !== r) return false;
    // Infer keeps an answer only when the route gave one, under the set it was asked for (an empty answer too)
    r.inferred = list; r.aiRead = list.length > 0 || !!Infer.cached(sent, set);
    store.set("resume", r); Atlas.useInferred(r.text, list);
    if (!list.length) return false;
    state.rough = null; state.match = null; state.fit = null; matchCache.clear(); for (const k of Object.keys(gapsCache)) delete gapsCache[k];
    await rough();
    return true;
  }
  // a resume stored before the model read (no `inferred` yet) is read once, in the background, and the screen redrawn
  if (state.resume && !Array.isArray(state.resume.inferred)) setTimeout(() => inferResume().then(changed => { if (changed) route(); }).catch(() => { }), 0);
  async function rough() { if (state.resume && !state.rough) state.rough = await Atlas.roughFit(state.resume.text); return state.rough; }
  // the fields that fit, each with its reason: the ones chosen, then those of the roles held and of the five roles
  // the resume reads closest to
  async function fitFields() {
    const ix = await Atlas.index(); const why = new Map();
    for (const id of (state.you || {}).fields || []) if (ix.groups.some(g => g.id === id)) why.set(id, YOU.why.picked);
    const rg = await rough();
    if (rg) {
      for (const h of rg.held) if (ix.roles[h] && !why.has(ix.roles[h].group)) why.set(ix.roles[h].group, fill(YOU.why.held, { role: ix.roles[h].label }));
      for (const [id] of Object.entries(rg.scores).sort((a, b) => b[1] - a[1]).slice(0, 5)) if (ix.roles[id] && rg.scores[id] > 0 && !why.has(ix.roles[id].group)) why.set(ix.roles[id].group, fill(YOU.why.close, { role: ix.roles[id].label }));
    }
    return { fields: new Set(why.keys()), why };
  }

  // ---------- 2b. Find jobs (v19 B4): one search over every open US posting of every role set the site shows ----------
  // The rows are web/data/jobs_open.json (pipeline.jobs_open; column-oriented, loaded once per page); the logic is
  // web/jobs.js (the owner's search_logic.md); the layout is the J4 mock. The hash is
  // the state (#/jobs?q=…&field=…&open=…), written with replaceState so Back is one step per screen, not per click.
  // With a résumé on file the rough read's skills (rough().shown) give each posting "N of the M skills this posting
  // asks for", never a percentage, and Fit is the default sort (at the person's level, levelGuess: a posting two level
  // words above it goes last, Jobs.sortJobs); without one the default is Newest. The only event sent is posting_link, through the
  // document-level [data-posting] handler above, the way the role screen sends it. With the tech set switched off
  // (CONFIG.TECH_ENABLED) its rows and roles leave the store, before anything counts them, so neither the lead nor a facet
  // names a set the site hides.
  // This screen never holds the file (2026-11-28): Jobs.client keeps it in a Web Worker (web/jobs_worker.js) when
  // CONFIG.JOBS_WORKER_ENABLED is on and the browser has one, else on the page, and answers each draw's question with
  // one page of rows and the counts around it. Every answer is awaited; a later question's answer wins.
  let jobsP = null, jobsC = null;
  const jobsSearch = () => jobsC ||= Jobs.client({
    // both addresses stamped (web/assets.js), so the browser keeps the worker's script and the postings between visits
    url: assetUrl("data/jobs_open.json"), tech: techShown, load: url => Atlas.fetchJson(url),
    spawn: () => (window.CONFIG || {}).JOBS_WORKER_ENABLED && typeof Worker === "function" ? new Worker(assetUrl("jobs_worker.js")) : null,
    onFallback: e => console.warn("Find jobs: the worker failed, searching on the page", (e && e.message) || ""),
  });
  // D is the file without its postings (Jobs.openStore's meta: the roles, the skill ids, the counts)
  const jobsData = () => jobsP ||= Promise.all([jobsSearch().load(), Atlas.index()]).then(async ([D, ix]) => {
    // the file's role label (the MBA roles by their function since 2026-12-02), as the index gives it to every other screen
    const roleLabel = id => Atlas.us((D.role_labels || {})[id] || (ix.roles[id] || {}).label || id);
    // one field per role for the filter, its counts, the rail and the card (Jobs.fieldLookup): the MBA set's
    // product_manager and product_strategy are in the Product field like the product set's roles
    const fieldOf = Jobs.fieldLookup(ix);
    // a skill's name from the MBA index, else the tech index's (a skill only tech postings ask for)
    const skillName = i => { const id = D.skill_ids[i], sk = ix.skillById[id] || ix.techSkillById[id]; return sk ? sk.name : id; };
    const fields = ix.groups.map(g => [g.id, Atlas.us(g.label)]);
    // the card's field (B-32, 2026-11-06), from the same lookup the filter reads
    const fieldName = r => { const f = fieldOf(r.role); return f ? labelIn(fields, f) : ""; };
    // the file's own year, which "Starts {year} or later" counts from (Jobs.ENTRIES)
    const year = Number(String(D.generated || "").slice(0, 4)) || new Date().getFullYear();
    // roles that share a label filter as one (Jobs.roleKey): product.pm and product_manager, product.pmm and pmm
    const ctx = { roleName: r => roleLabel(r.role), skillNames: r => r.skills.map(skillName), fieldOf, fieldName, year, roleKey: Jobs.roleKey(D), roleIds: D.roles };
    // the same names as tables, for the store: it searches a role's name and a skill's, and filters by a role's field
    await jobsSearch().setCtx({ roleNames: Object.fromEntries(D.rolesAll.map(id => [id, roleLabel(id)])), skillNames: D.skill_ids.map((_, i) => skillName(i)), fieldByRole: Object.fromEntries(D.rolesAll.map(id => [id, fieldOf(id)])), year });
    return { D, ix, ctx, roleLabel, fieldOf, skillName, fields, nRows: D.nRows, nCompanies: D.nCompanies, search: jobsSearch() };
  }).catch(e => { jobsP = null; throw e; });
  // ---------- the job a link carries (2026-12-02, "the job in hand") ----------
  // The fit screen and the project flow read { job, key } from their address (Jobs.onward writes it, Jobs.jobRef reads
  // it) and ask the store for the row (Jobs.findRow, the `find` message): the file loads once, as Find jobs loads it,
  // and a person who came from Find jobs has it loaded already. jobHeld(ref, done) is { row, skillIds } once the read
  // has come (row null when today's file has no such posting), else null: the read starts and done runs when it lands
  // (one done per screen, `who`: a screen drawn again while it waits replaces its own).
  const jobReads = new Map();
  function jobHeld(ref, who, done) {
    if (!ref) return null;
    const k = ref.job + "|" + (ref.key || "");
    let e = jobReads.get(k);
    if (!e) {
      e = { got: null, waiting: new Map() };
      jobReads.set(k, e);
      jobsData().then(J => J.search.find(ref).then(row => ({ row, skillIds: J.D.skill_ids })))
        .catch(err => { console.error(err); jobReads.delete(k); return { row: null, failed: true }; })
        .then(v => { e.got = v; const w = [...e.waiting.values()]; e.waiting.clear(); for (const fn of w) fn(v); });
    }
    if (e.got) return e.got;
    if (done) e.waiting.set(who, done);
    return null;
  }
  // a carried posting's way back to its card in Browse jobs (the panel open on it, the list on its role)
  const jobBackHref = row => "#/jobs?" + Jobs.stateQuery({ role: row.role || "", open: row.id });
  // the person's mark on a key, from the marks Find jobs read this page load (trackOpen), or 0: nothing is read for it
  const markHeld = key => { const T = trackHeld; return T && T.loaded && key ? T.marks.get(key) || 0 : 0; };
  const JB = Copy.jobs;
  const groupLabel = g => g === "startup" ? JB.groupStartup : g === "mba_employer" ? JB.groupMBA : /^fortune(\d+)$/.test(String(g || "")) ? fill(JB.groupFortune, { n: RegExp.$1 }) : String(g || "");
  const KIND_ORDER = ["method", "technical", "knowledge", "tool", "practice", "behaviour", "credential"];
  // a posting's parts that Browse jobs' panel and the job page (Jobs first) both draw. `J` is jobsData()'s answer, `have`
  // the skill ids the résumé shows (the rough read) or null. The visa flag: strict, nothing when the posting is silent.
  const visaTagOf = r => { const v = Jobs.visaFlag(r); return v ? `<span class="tag thin visa ${v}">${esc(JB.visa[v])}</span>` : ""; };
  const postingFacts = (J, r) => [J.roleLabel(r.role), Jobs.levelLabel(r), r.location, r.remote ? JB.remote : null, r.yoe ? fill(JB.yearsFact, { n: r.yoe }) : null, r.clearance ? JB.clearanceFact : null, Jobs.dateLine(r)].filter(Boolean);
  // the skills it asks for, by kind, a skill the résumé shows in green
  const postingKinds = (J, r, have) => {
    const { ix, D } = J, kindLabel = k => ((ix.M.meta.kinds || {})[k] || {}).label || k;
    const tagOf = i => `<span class="tag${have && have.has(D.skill_ids[i]) ? " good" : ""}">${esc(J.skillName(i))}</span>`;
    const byKind = {}; for (const i of r.skills) { const sk = ix.skillById[D.skill_ids[i]] || ix.techSkillById[D.skill_ids[i]]; (byKind[sk && KIND_ORDER.includes(sk.kind) ? sk.kind : "other"] ||= []).push(i); }
    return [...KIND_ORDER, "other"].filter(k => byKind[k]).map(k => `${k === "other" ? "" : `<p class="eyebrow kind">${esc(kindLabel(k))}</p>`}<div class="tags">${byKind[k].map(tagOf).join("")}</div>`).join("");
  };
  // the card's who line; a graduate title that names its start year says it ("A job for new graduates, starting 2027")
  const jobWho = r => {
    const kind = r.intern ? "intern" : r.entry === "mba" ? "mba" : (r.entry === "pre_mba" || r.entry === "grad" || r.grad) ? "grads" : null;
    return kind && kind !== "intern" && r.start ? fill(JB.who[kind + "_start"], { year: r.start }) : kind ? JB.who[kind] : null;
  };
  const labelIn = (pairs, id) => (pairs.find(([v]) => v === id) || [, id])[1];
  // the role chosen elsewhere, for the role filter when a person arrives with none set: the role screen's (state.R),
  // else the first the class picker keeps in this browser (classes.roles), the same id gapsFor is handed
  const chosenRole = () => state.roleId || (store.get("classes.roles") || [])[0] || null;
  // ---------- Find jobs remembers (2026-12-02; CONFIG.JOBS_TRACK_ENABLED, web/state.js, pipeline/sql/2026-12-02_jobs_tracking.sql) ----------
  // With the flag on and a session, the person's marks ({ key: level }: web/jobs.js jobKey, MARK) load once per screen
  // open (State.loadMarks, a page of 1000 rows at a time) and go whole to the store with each change (search.setMarks),
  // where the Not seen and Applied filter and the counts are worked out over every row. A change shows at once and is
  // kept in this browser (TRACK_PENDING_KEY, with the uid) until its write goes through: one that fails (offline) stays
  // and goes again at the next change, the next screen open or the next sign-in or load (trackResume, from
  // syncAccount), so no mark, Applied least of all, is lost to a dropped request. Sign-out tries them with the dirty
  // list and keeps what is left the same way (signOutAll, clearLocal's keepUnsent); Forget puts them back if its delete
  // fails. The previous visit (State.loadVisit) is read at the first open of a page load, and the time of that open written;
  // later opens of the same page load keep the day read, so a New badge does not vanish when the person goes to a role
  // and comes back. With the flag off or no session none of this runs and no request is made.
  const trackOn = () => !!((window.CONFIG || {}).JOBS_TRACK_ENABLED && accountsOn() && window.State && Auth.stored());
  // the writes not yet through: { uid, ops: { key: { s: 1 (seen), v: 1 (visited), a: true (applied) | false (undone) } } }
  const pendingOps = uid => { const p = rawGet(TRACK_PENDING_KEY); return p && p.uid === uid && p.ops && typeof p.ops === "object" ? p.ops : {}; };
  const keepOps = (uid, ops) => rawPut(TRACK_PENDING_KEY, Object.keys(ops).length ? { uid, ops } : null);
  // a level with the writes not yet through laid over it
  const withOps = (level, o) => { let l = level || 0; if (!o) return l; if (o.s) l = Math.max(l, 1); if (o.v) l = Math.max(l, 2); if (o.a === true) l = 3; else if (o.a === false && l === 3) l = 2; return l; };
  // the marks held for this uid (a fresh holder for another uid); pending writes of another uid are dropped, never read
  const trackHold = uid => {
    const p = rawGet(TRACK_PENDING_KEY); if (p && p.uid !== uid) rawPut(TRACK_PENDING_KEY, null);
    if (!trackHeld || trackHeld.uid !== uid) trackHeld = { uid, marks: new Map(), since: null, visitP: null };
    return trackHeld;
  };
  // the writes this uid left unsent (a sign-out offline, a closed tab), sent at its next sign-in or load, Find jobs
  // opened or not
  async function trackResume() {
    if (!trackUnsent()) return true;
    const s = await Auth.session(); if (!s) return false;
    trackHold(s.uid);
    await trackFlush();
    return !trackUnsent();
  }
  async function trackOpen() {
    const s = await Auth.session(); if (!s) return null;
    const T = trackHold(s.uid);
    // the previous visit, then this one written, once per page load (an open while the first is reading waits for it);
    // a failed read writes nothing, so the stored visit is not lost, and the next open reads again
    T.visitP ||= State.loadVisit(s).then(v => {
      if (!v) { T.visitP = null; return; }
      T.since = Jobs.visitDay(v.at);
      return State.saveVisit(s, new Date().toISOString());
    });
    const [marks] = await Promise.all([State.loadMarks(s), T.visitP]);
    if (trackHeld !== T) return null;   // signed out or another person while the reads ran
    if (marks) { T.marks = new Map(Object.entries(marks)); T.loaded = true; }   // offline: the marks this page load already had
    const ops = pendingOps(s.uid);
    for (const [k, o] of Object.entries(ops)) { const l = withOps(T.marks.get(k), o); if (l) T.marks.set(k, l); }
    if (Object.keys(ops).length) trackFlush();
    return T;
  }
  // the person's marks for home (2026-12-02, "the job in hand"): those Find jobs holds this page load, else read
  // (State.loadMarks) with the writes not yet through laid over them; the visit is neither read nor written, so New on
  // Find jobs still counts from the last time Find jobs was open. A Map, or null with the flag off, no session or a
  // read that failed.
  async function marksInHand() {
    if (!trackOn()) return null;
    const s = await Auth.session(); if (!s) return null;
    if (trackHeld && trackHeld.uid === s.uid && trackHeld.loaded) return trackHeld.marks;
    const got = await State.loadMarks(s).catch(() => null); if (!got) return null;
    const m = new Map(Object.entries(got));
    for (const [k, o] of Object.entries(pendingOps(s.uid))) { const l = withOps(m.get(k), o); if (l) m.set(k, l); }
    return m;
  }
  // one mark on one key: kind "seen", "visited", "applied" or "unapplied" (Undo); the level after it. A mark already
  // reached (a panel opened again) writes nothing.
  function trackMark(key, kind, opts) {
    const T = trackHeld; if (!T || !Jobs.KEY_RE.test(key)) return 0;
    const before = T.marks.get(key) || 0;
    const after = kind === "unapplied" ? (before === 3 ? 2 : before) : Math.max(before, Jobs.MARK[kind] || 0);
    if (after === before) return before;
    const ops = pendingOps(T.uid), o = ops[key] || {};
    if (kind === "seen") o.s = 1; else if (kind === "visited") o.v = 1; else o.a = kind === "applied";
    ops[key] = o; keepOps(T.uid, ops);
    T.marks.set(key, after);
    trackFlush(opts);
    return after;
  }
  // send what is pending, one kind of mark per request (State.saveMarks names only that kind's column), and drop each
  // write that went through unless it changed while it was on its way; one flush at a time, another after if asked
  let trackFlushing = null, trackAgain = false;
  function trackFlush(opts) {
    if (trackFlushing) { trackAgain = true; return trackFlushing; }
    return trackFlushing = (async () => {
      do {
        trackAgain = false;
        const T = trackHeld; if (!T) return;
        const s = await Auth.session(); if (!s || s.uid !== T.uid || trackHeld !== T) return;
        const ops = pendingOps(T.uid), keys = Object.keys(ops); if (!keys.length) return;
        const by = { seen: [], visited: [], applied: [], unapplied: [] };
        for (const k of keys) { const o = ops[k]; if (o.s) by.seen.push(k); if (o.v) by.visited.push(k); if (o.a === true) by.applied.push(k); else if (o.a === false) by.unapplied.push(k); }
        const done = {};
        for (const kind of ["seen", "visited", "applied", "unapplied"]) if (by[kind].length) done[kind] = await State.saveMarks(s, kind, by[kind], opts);
        if (trackHeld !== T) return;   // Forget or a sign-out while the writes ran: nothing of theirs is kept
        const now = pendingOps(T.uid);
        for (const k of keys) {
          const o = now[k], w = ops[k]; if (!o) continue;
          // only what this round sent: a mark made meanwhile on the same key waits for the next round
          if (o.s && w.s && done.seen) delete o.s;
          if (o.v && w.v && done.visited) delete o.v;
          if (o.a !== undefined && o.a === w.a && done[o.a ? "applied" : "unapplied"]) delete o.a;
          if (!o.s && !o.v && o.a === undefined) delete now[k];
        }
        keepOps(T.uid, now);
        if (Object.values(done).some(v => !v)) return;   // kept; the next change or load sends them again
      } while (trackAgain);
    })().catch(e => console.error(e)).finally(() => { trackFlushing = null; });
  }
  // before Forget deletes the rows: no write of this page may land after it. Resolves to the unsent writes taken out
  // ({ uid, ops } or null), which trackRestore puts back when the delete fails, as Forget does with the dirty list.
  async function trackStop() {
    const p = rawGet(TRACK_PENDING_KEY);
    trackHeld = null; rawPut(TRACK_PENDING_KEY, null);
    if (trackFlushing) await trackFlushing;
    return p && p.ops && typeof p.ops === "object" && Object.keys(p.ops).length ? p : null;
  }
  // the unsent writes back after a failed Forget, under any written since (a newer op on the same key wins)
  function trackRestore(p) {
    if (!p) return;
    const now = rawGet(TRACK_PENDING_KEY), ops = { ...p.ops, ...(now && now.uid === p.uid && now.ops ? now.ops : {}) };
    rawPut(TRACK_PENDING_KEY, { uid: p.uid, ops });
  }
  // the front door's Browse jobs (2026-12-04, spec 3.8): the card's skill chips hidden unless the person shows them,
  // kept in this browser under this key (true or false)
  const JOBS_SKILLS_KEY = "jobs.skills";
  async function jobsScreen() {
    crumbs([[CM.home, "#/home"], [JB.heading, null]]); showAside(null);
    // the front door thins this screen (spec 3.8); with it off, everything below is as before. fromAsk: this draw is the
    // arrival from Ask's "Go there" (askLanding, read once: the same address, compared as a state)
    const front = frontDoorOn(), FJ = Copy.jobs.front;
    const sameState = (a, b) => Jobs.stateQuery(Jobs.parseState(a)) === Jobs.stateQuery(Jobs.parseState(b));
    const fromAsk = front && askOn() && !!askLanding && sameState(askLanding, location.hash); askLanding = null;
    // while the file loads (14 MB before compression): the page's own layout in grey, so nothing jumps when the
    // postings land; the words are there for a screen reader. A grey card is not a .jcard: scripts wait for that class
    const K = UI.skel, bone = `<div class="surface skel-card" aria-hidden="true">${K("w30")}${K("w70", "tall")}${K("w50")}${K("w90")}</div>`;
    page(`<h1>${esc(JB.heading)}</h1><p class="lead" role="status">${esc(JB.loading)}</p>
      <div class="jsearch" aria-hidden="true">${K("box")}${K("box")}${K("box", "btnw")}</div>
      <div class="jobs-grid" aria-hidden="true"><div class="jmain"><div class="jlist">${bone.repeat(4)}</div></div><div class="jrail">${K("w50")}${K("w90")}${K("w70")}${K("w90")}${K("w50")}</div></div>`);
    main.querySelector(".page").classList.add("jobs-page");
    let J;
    // the person's marks and last visit, read while the file loads (trackOpen; nothing with the flag off)
    const tracking = trackOn(), tP = tracking ? trackOpen().catch(e => { console.error(e); return null; }) : null;
    try { J = await jobsData(); } catch (e) { console.error(e); page(`<h1>${esc(JB.heading)}</h1><p class="lead">${esc(JB.loadFailed)}</p>`); return; }
    const rg = state.resume ? await rough().catch(e => { console.error(e); return null; }) : null;
    const T = tP ? await tP : null, TR = JB.track;
    if (Routes.parseRoute(location.hash).name !== "jobs") return;   // the person moved on while the file loaded
    const { D, ix, ctx, roleLabel, fieldOf, skillName, fields, nRows, nCompanies, search } = J;
    // the store's marks are this person's, or none (a sign-out, a read that failed), before the first question
    if (tracking) await search.setMarks(T ? Object.fromEntries(T.marks) : {}).catch(e => console.error(e));
    const byId = new Map();   // the rows this screen holds: the page drawn and the posting open
    const have = rg ? rg.shown : null;   // the skill ids the résumé shows, or null without one
    const fieldLabel = id => labelIn(fields, id);
    const roleOk = id => !!id && D.roles.includes(id);
    // the state: the hash, with the chosen role when the person arrives with nothing set; a link that names no sort
    // opens on Fit with a résumé and on Newest without one
    // the front door (2026-12-04): the Fit sort waits for the intake (Routes.FrontGate), so it is not offered before it
    const sortHave = frontDoorOn() && !frontDone() ? null : have;
    const sort0 = Jobs.defaultSort(sortHave), s = Jobs.parseState(location.hash, sort0);
    if (!location.hash.includes("?")) { let r = chosenRole(); if (r && !roleOk(r)) r = Atlas.productKey(r); if (roleOk(r)) s.role = r; }
    if (s.role && !roleOk(s.role)) s.role = "";
    if (s.field && !fields.some(([id]) => id === s.field)) s.field = "";
    if (s.role && !s.field) s.field = fieldOf(s.role);   // the id's own field: a link to the MBA pmm opens Marketing
    if (s.role) s.role = ctx.roleKey(s.role);   // then the role's key: role=product_manager is product.pm's filter
    if (s.role && s.field && !Jobs.roleInField(s.role, s.field, ctx)) s.role = "";
    if (s.sort === "fit" && !sortHave) s.sort = sort0;
    // the front door: Best match only while there are search words (Jobs.sortChoices o.words); a sort the menu does not
    // offer falls back to the default, as Fit does before the intake
    const sortsOffered = () => Jobs.sortChoices(sortHave, front ? { words: !!s.q.trim() } : undefined);
    if (!sortsOffered().includes(s.sort)) s.sort = sort0;
    if (!T) s.view = "";   // the filter over the marks is a signed-in person's, with the flag on
    // the front door: the field the person picked on the rail (a choice with its own chip), not one a role set
    // (Jobs.chipShown); the skill chips on cards; the More filters part of the rail, closed at first
    let fieldMine = !!s.field && !s.role, moreOpen = false;
    let skillsOn = !front || rawGet(JOBS_SKILLS_KEY) === true;
    // the keys Ask's link set (Jobs.ASK_KEYS that the address holds), on the arrival from it only; null otherwise
    let askNote = fromAsk ? Jobs.ASK_KEYS.filter(k => !!(typeof s[k] === "string" ? s[k].trim() : s[k])) : null;
    const askNoteOff = () => { if (!askNote) return; askNote = null; const el = $("#jasknote"); if (el) el.replaceWith(Object.assign(document.createElement("div"), { id: "jasknote" })); };
    const writeHash = () => {
      const q = Jobs.stateQuery(s, sort0);   // the default sort stays out of the link; any other is a choice and stays in it
      const next = "#/jobs" + (q ? "?" + q : "");
      if (location.hash !== next) history.replaceState(null, "", location.pathname + location.search + next);
    };
    const note = have
      ? `${esc(JB.noteResume)} <a href="${esc(resumeHref())}" data-resume-link>${esc(JB.noteResumeLink)}</a>.`
      : `<a href="${esc(resumeHref())}" data-resume-link>${esc(JB.noteNoResume)}</a> ${esc(JB.noteNoResumeAfter)}`;
    const sortOptions = () => sortsOffered().map(v => `<option value="${v}"${s.sort === v ? " selected" : ""}>${esc(JB.sorts[v])}</option>`).join("");
    page(`<h1>${esc(JB.heading)}</h1>${front ? `<div id="jasknote"></div>` : ""}
      <p class="lead">${esc(fill(JB.lead, { n: fmt(nRows), m: fmt(nCompanies) }))}</p>${T && D.generated ? `
      <p class="small muted jupdated">${esc(fill(TR.updated, { date: Jobs.dayLabel(D.generated) }))}</p>` : ""}
      <form class="jsearch" id="jsearch" role="search"><input type="search" name="q" value="${esc(s.q)}" placeholder="${esc(JB.searchPlaceholder)}" aria-label="${esc(JB.searchAria)}"><input type="search" name="loc" value="${esc(s.loc)}" placeholder="${esc(JB.locPlaceholder)}" aria-label="${esc(JB.locAria)}"><button type="submit" class="btn primary">${esc(JB.search)}</button></form>
      <div class="chips jquick" id="jquick" role="group" aria-label="${esc(JB.quickAria)}"></div>
      <div class="jobs-grid">
        <section class="jmain" aria-label="${esc(JB.postingsAria)}"><button type="button" class="linkish link jfilters-link" data-to-filters="1">${esc(JB.filtersLink)}</button><div class="jhead"><p class="jcount" id="jcount"></p>${front ? `<label class="jskills"><input type="checkbox" id="jskills"${skillsOn ? " checked" : ""}> ${esc(FJ.showSkills)}</label>` : ""}<label class="jsort">${esc(JB.sort)} <select id="jsort" aria-label="${esc(JB.sort)}">${sortOptions()}</select></label></div>${T ? `<div class="seg jview" id="jview" role="group" aria-label="${esc(TR.viewAria)}">${Jobs.VIEWS.map(v => `<button type="button" data-view="${v}" aria-pressed="${(s.view || "all") === v}">${esc(TR.views[v])}</button>`).join("")}</div>` : ""}<div class="jnotes" id="jnotes"></div><div class="chips jactive" id="jactive"></div><div class="jlist" id="jlist"></div><div class="pager" id="jpager"></div></section>
        <div class="jrail" id="jfilters" role="region" aria-label="${esc(JB.filtersAria)}" tabindex="-1">${dirOn() ? `<div class="jco cobox" id="jco"><label class="jco-lab" for="jco-q">${esc(JB.coBox.label)}</label><input type="text" id="jco-q" maxlength="80" autocomplete="off" spellcheck="false" placeholder="${esc(JB.coBox.placeholder)}"></div>` : ""}<div class="facets" id="jrail"></div><p class="small muted jnote">${note}</p></div>
      </div>`);
    const pageEl = main.querySelector(".page"); pageEl.classList.add("jobs-page");
    const form = $("#jsearch"), railEl = $("#jrail");
    // ---- the fit, the cards and the panel ----
    const fitOf = r => Jobs.fitOf(r, have, D.skill_ids);
    const tagOf = i => `<span class="tag${have && have.has(D.skill_ids[i]) ? " good" : ""}">${esc(skillName(i))}</span>`;
    const chips = r => {
      if (!skillsOn) return "";
      const ids = r.skills, N = 6, sorted = have ? [...ids].sort((a, b) => (have.has(D.skill_ids[b]) ? 1 : 0) - (have.has(D.skill_ids[a]) ? 1 : 0)) : ids;
      return `<div class="tags jtags">${sorted.slice(0, N).map(tagOf).join("")}${ids.length > N ? `<span class="tag thin">${esc(fill(JB.moreSkills, { n: ids.length - N }))}</span>` : ""}</div>`;
    };
    let fits = null, dupes = {}, last = null, moreCompanies = false;
    const seenCos = new Set();   // every company an answer of this page named (the company box's Enter spells from it)   // last: the answer the page shows
    // the visa flag (strict: what the posting says, nothing when it says nothing) and the ways onward for a posting's
    // role (the audit of 2026-12-02, findings 1 and 2; Jobs.visaFlag, Jobs.onward). data-onward names the call to action
    // a click sends (Capture.cta, wired once on the document)
    const visaTag = visaTagOf;
    const onwardOf = r => Jobs.onward(r, { project: openOn(), tree: skillTreeOn(), key: keyById.get(r.id) });
    const onwardLink = (r, l, text, cls) => `<a${cls ? ` class="${cls}"` : ""} href="${esc(l.href)}" data-onward="job_${l.key}" data-role="${esc(r.role)}">${esc(text)}</a>`;
    // Jobs first (CONFIG.JOBS_FIRST_ENABLED): the job's own page, from the card (in place of its fit link) and first in
    // the panel's ways onward; cta job_page
    const pageLink = (r, cls) => { const h = jobsFirstOn() ? Jobs.pageHref(r, keyById.get(r.id)) : null; return h ? `<a${cls ? ` class="${cls}"` : ""} href="${esc(h)}" data-onward="job_page" data-role="${esc(r.role)}">${esc(JB.toPage)}</a>` : ""; };
    // a posting that lists many cities keeps its whole location in the panel; the card cuts it at a break
    const shortLoc = loc => loc.length > 64 ? loc.slice(0, 60).replace(/[\s;,]+[^\s;,]*$/, "") + "…" : loc;
    // ---- the person's marks on a card and in the panel (T: trackOpen, with the flag on and a session) ----
    // keyById: the key of each row the screen held (the answers' keys); a row with no key takes no mark and no button
    const keyById = new Map();
    const levelOf = id => { const k = keyById.get(id); return T && k ? T.marks.get(k) || 0 : 0; };
    // the mark in words (never a colour alone) and New, then "Open role" and, once visited, "Did you apply?" or Undo
    const markTags = r => {
      const l = levelOf(r.id), name = Jobs.MARKS[l];
      return (Jobs.isNew(r, T.since) ? `<span class="tag good jnew">${esc(TR.isNew)}<span class="sr-only"> ${esc(TR.isNewAria)}</span></span>` : "")
        + (l ? `<span class="tag jmark" data-mark="${name}"><span class="sr-only">${esc(TR.markAria)} </span>${esc(TR.marks[name])}</span>` : "");
    };
    const applyBtn = r => { const l = levelOf(r.id); return l === 2 ? `<button type="button" class="btn jask" data-apply="${esc(r.id)}">${esc(TR.didApply)}</button>` : l === 3 ? `<button type="button" class="linkish link" data-unapply="${esc(r.id)}" aria-label="${esc(TR.undoAria)}">${esc(TR.undo)}</button>` : ""; };
    const cardTrack = r => !keyById.get(r.id) ? markTags(r) : `${markTags(r)}<a class="link jvisit" href="${esc(r.url)}" target="_blank" rel="noopener" data-visit="${esc(r.id)}" data-posting="${esc(r.role)}">${esc(TR.openRole)}</a>${applyBtn(r)}`;
    const panelActs = r => `<a class="btn primary" href="${esc(r.url)}" target="_blank" rel="noopener" data-posting="${esc(r.role)}"${T && keyById.get(r.id) ? ` data-visit="${esc(r.id)}"` : ""}>${esc(fill(JB.openAt, { company: r.company }))}</a>${T ? applyBtn(r) + markTags(r) : ""}`;
    const card = r => {
      const w = jobWho(r), fit = fits && fits.get(r.id);
      return `<article class="jcard${s.open === r.id ? " on" : ""}" data-id="${esc(r.id)}">
        <div class="jtop"><div><p class="eyebrow">${esc(r.company)} · ${esc(groupLabel(r.group))}</p><h3 class="jt"><button type="button" class="linkish" data-open="${esc(r.id)}">${esc(r.title)}</button></h3></div><span class="tag thin lvl">${esc(Jobs.levelLabel(r))}</span></div>
        <p class="facts">${[...Jobs.cardFacts(r, ctx, shortLoc(r.location)), Jobs.dateLine(r)].filter(Boolean).map(esc).join(" · ")}</p>
        ${w ? `<p class="small jwho">${esc(w)}.</p>` : ""}
        ${fit ? `<p class="small jfit">${esc(Jobs.fitLine(fit))}</p>` : ""}
        ${chips(r)}
        ${(() => { const pg = pageLink(r, "jpage-link"), f = pg ? null : onwardOf(r).find(l => l.key === "fit"), v = visaTag(r); return f || v || pg ? `<p class="jfoot">${v}${pg || (f ? onwardLink(r, f, JB.cardFit, "jfit-link") : "")}</p>` : ""; })()}${T ? `
        <div class="jtrack" data-track="${esc(r.id)}">${cardTrack(r)}</div>` : ""}
      </article>`;
    };
    const panel = r => {
      const fit = have ? fitOf(r) : null, w = jobWho(r), n = dupes[r.id] || 0;
      const facts = postingFacts(J, r);
      const next = onwardOf(r), pg = pageLink(r);
      const kinds = postingKinds(J, r, have);
      return `<dialog class="jdlg" id="jdetail" aria-labelledby="jdetail-h">${UI.close(CM.close)}<div class="card jdetail">
        <p class="eyebrow">${esc(r.company)} · ${esc(groupLabel(r.group))}${r.sector ? " · " + esc(r.sector) : ""}</p><h2 id="jdetail-h" tabindex="-1">${esc(r.title)}</h2>
        <p class="facts">${facts.map(esc).join(" · ")}</p>${visaTag(r) ? `<p class="jvisa">${visaTag(r)}</p>` : ""}
        ${w ? `<p class="small jwho">${esc(w)}.</p>` : ""}
        ${fit ? `<p class="small">${esc(Jobs.fitLine(fit))}</p>` : `<p class="small muted"><a href="${esc(resumeHref())}" data-resume-link>${esc(JB.addResume)}</a> ${esc(JB.addResumeAfter)}</p>`}
        <p class="jacts"${T ? ` data-acts="${esc(r.id)}"` : ""}>${panelActs(r)}</p>
        ${next.length || pg ? `<nav class="jnext" aria-label="${esc(JB.onwardAria)}">${pg}${next.map(l => onwardLink(r, l, JB.onward[l.key])).join("")}</nav>` : ""}
        <h3>${esc(r.skills.length === 1 ? JB.skillAsks : fill(JB.skillsAsk, { n: fmt(r.skills.length) }))}</h3>${kinds}
        ${n ? `<p class="small muted">${esc(n === 1 ? JB.dupeOne : fill(JB.dupes, { n: fmt(n) }))} ${esc(fill(JB.dupeAfter, { company: r.company, where: r.location ? fill(JB.dupeWhere, { location: r.location }) : "" }))}</p>` : ""}
      </div></dialog>`;
    };
    const mark = () => pageEl.querySelectorAll(".jcard").forEach(c => c.classList.toggle("on", c.dataset.id === s.open));
    let panelFor = null;   // the posting the panel shows, so a filter change does not redraw it under the reader
    // The panel (usability pass 2026-11-06, B-12): opened from a card, it takes focus on its heading; × or Esc closes it
    // and focus goes back to the card's title
    const closePanel = () => {
      if (panelFor == null) return;   // closed already: × and Esc run this, then the dialog's own close event
      const d = postingDialog(); if (d && d.open) d.close();
      const id = s.open; s.open = ""; panelFor = null; mark(); showAside(null); writeHash();
      const back = id && pageEl.querySelector(`.jcard [data-open="${CSS.escape(id)}"]`); if (back) back.focus();
    };
    const drawPanel = () => {
      const r = s.open ? byId.get(s.open) : null;
      if (!r) { s.open = ""; panelFor = null; showAside(null); return; }
      if (panelFor === r.id && !aside.hidden) return;
      panelFor = r.id; showAside(panel(r)); asideEsc = closePanel;
      // a <dialog> named by its heading: modal on a phone, where it covers the screen; a close the browser makes (Esc on
      // the modal one) closes the panel too, never one reopened by a window crossing 640 px or already replaced
      const d = postingDialog();
      d.addEventListener("close", () => { if (d.isConnected && !d.open && panelFor === r.id) closePanel(); });
      showPanelDialog(d);
      aside.querySelector(".close").onclick = closePanel;
      // the marks: the panel's links and buttons, and Seen for the posting it shows (2026-12-02)
      if (T) { d.addEventListener("click", trackClick); d.addEventListener("auxclick", trackClick); markRow(r.id, "seen"); }
    };
    // ---- a mark set here: the store gets the marks, every card and panel of that key shows it, the count follows ----
    // The list is not asked again, so a card stays where it is under the Not seen or Applied filter until the next
    // search or filter; the count line's applied number follows at once when the posting is in the list (answer openIn).
    const inList = id => !!last && (last.rows.some(x => x.id === id) || (!!last.open && last.open.id === id && !!last.openIn));
    const repaintTrack = id => {
      const r = byId.get(id); if (!r) return;
      pageEl.querySelectorAll(`[data-track="${CSS.escape(id)}"]`).forEach(el => { el.innerHTML = cardTrack(r); });
      aside.querySelectorAll(`[data-acts="${CSS.escape(id)}"]`).forEach(el => { el.innerHTML = panelActs(r); });
    };
    const markRow = (id, kind, opts, el) => {
      const key = keyById.get(id); if (!T || !key || trackHeld !== T) return;
      const before = T.marks.get(key) || 0, after = trackMark(key, kind, opts);
      if (after === before) return;
      search.setMarks(Object.fromEntries(T.marks)).catch(e => console.error(e));
      if ((before === 3) !== (after === 3) && last && last.nApplied != null && inList(id)) { last.nApplied += after === 3 ? 1 : -1; paintCount(); }
      const box = el && el.closest("[data-track], [data-acts]");
      for (const [rid, k] of keyById) if (k === key) repaintTrack(rid);
      // focus goes to the button that took the pressed one's place: Undo after "Did you apply?", and back
      const next = box && box.querySelector(after === 3 ? "[data-unapply]" : "[data-apply]"); if (next) next.focus();
    };
    // a click (or a middle click on a link) on a card's or the panel's marks; true when it was one
    const trackClick = e => {
      if (!T || (e.type === "auxclick" && e.button !== 1)) return false;
      const t = e.target, v = t.closest("[data-visit]");
      // the link opens as it always does: the write goes on its own (keepalive), nothing waits for it
      if (v) { markRow(v.dataset.visit, "visited", { keepalive: true }); return true; }
      if (e.type !== "click") return false;
      const a = t.closest("[data-apply]"); if (a) { markRow(a.dataset.apply, "applied", null, a); return true; }
      const u = t.closest("[data-unapply]"); if (u) { markRow(u.dataset.unapply, "unapplied", null, u); return true; }
      return false;
    };
    const openPosting = id => { s.open = id; mark(); drawPanel(); writeHash(); const h = $("#jdetail-h"); if (h) h.focus(); };
    // ---- the rail: each facet with the count it would leave on; one that would leave none is plain ----
    // which facets are open: Field always, so a person starts by picking a field (owner's feedback 2026-11-01); every
    // other facet only when the person opens it (owner's feedback 2026-11-01, second pass: neither a picked field nor a
    // role page's preset role opens one; the chips over the list show what is on). A person's own open and close are
    // kept until "Clear filters", which sets these defaults again.
    // the front door (spec 3.8): Level and Company open, the rest behind "More filters", Field open inside it
    // the companies the rail lists before "More": twenty, or eighteen with the company box over the rail (the box finds
    // any company, and the rail keeps its height, so More filters stays where it was at 390)
    const TOP_COS = dirOn() ? 17 : 20;
    const openedFor = () => ({ field: true, role: false, level: front, entry: false, years: false, sector: false, group: false, sponsor: false, company: front, work: false });
    const opened = openedFor();
    railEl.addEventListener("toggle", e => { const d = e.target; if (d.dataset && d.dataset.group) opened[d.dataset.group] = d.open; }, true);
    const facetRow = (key, val, label, n, on) => {
      const dead = !on && !n;
      return `<button type="button" class="frow${on ? " on" : ""}${dead ? " dead" : ""}"${dead ? ` title="${esc(JB.dead)}" aria-disabled="true"` : ` data-key="${key}" data-val="${esc(String(val))}"`} aria-pressed="${on}">${esc(label)}<span class="n">${fmt(n)}</span></button>`;
    };
    const group = (key, label, pairs, counts, extra, lead) => `<details data-group="${key}"${opened[key] ? " open" : ""}><summary>${esc(label)}</summary>${lead || ""}${pairs.map(([v, l]) => facetRow(key, v, l, counts[v] || 0, key === "remote" ? !!s[key] : s[key] === v)).join("")}${extra || ""}</details>`;
    // one row per key: two ids with one label are one role, its count both ids' postings (in the field, when one is on)
    const railRoles = () => [...new Set((s.field ? D.roles.filter(id => fieldOf(id) === s.field) : D.roles).map(ctx.roleKey))].map(id => [id, roleLabel(id)]).sort((a, b) => a[1].localeCompare(b[1]));
    // the values each facet counts, sent with a draw's question (Jobs.answer counts them over the rows it searched)
    const facetValues = () => { const ids = pairs => pairs.map(([v]) => v); return { field: ids(fields), role: ids(railRoles()), level: ids(levelsOf()), entry: Jobs.ENTRY_IDS, years: ids(Jobs.YEARS), group: ids(Jobs.EMPLOYERS), sponsor: Jobs.SPONSOR, remote: [true], noclear: [true] }; };
    const rail = ans => {
      const roles = railRoles(), levels = levelsOf();
      const count = facet => ans.counts[facet] || {};
      // the companies over the rows the other filters keep (ans.companies): the twenty with the most postings, then all
      const cm = ans.companies;
      const all = Object.entries(cm).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const top = all.slice(0, TOP_COS); if (s.company && cm[s.company] && !top.some(([n]) => n === s.company)) top.push([s.company, cm[s.company]]);
      const shown = moreCompanies ? all : top;
      const more = all.length > shown.length ? `<button type="button" class="frow more" data-more-companies="1">${esc(JB.more)}<span class="n">${fmt(all.length)}</span></button>` : "";
      const work = `<details data-group="work"${opened.work ? " open" : ""}><summary>${esc(JB.facets.work)}</summary>${facetRow("remote", true, JB.remoteFacet, count("remote")[true], s.remote)}${facetRow("noclear", true, JB.noclearFacet, count("noclear")[true], s.noclear)}</details>`;
      // the employer's industry (companies[].sector), most postings first, over the rows the other filters keep
      const sm = ans.sectors;
      const sectors = Object.keys(sm).sort((a, b) => sm[b] - sm[a] || a.localeCompare(b)); if (s.sector && !sm[s.sector]) sectors.push(s.sector);
      // visa sponsorship (2026-11-08): its own group, two values of one key like Level
      const sponsors = Jobs.SPONSOR.map(v => [v, JB.sponsor[v]]), entries = Jobs.ENTRIES(ctx.year);
      const g = {
        field: () => group("field", JB.facets.field, fields, count("field")), role: () => group("role", JB.facets.role, roles, count("role")), level: () => group("level", JB.facets.level, levels, count("level")),
        entry: () => group("entry", JB.facets.entry, entries, count("entry")), years: () => group("years", JB.facets.years, Jobs.YEARS, count("years"), "", `<p class="small muted">${esc(JB.yearsNote)}</p>`),
        sector: () => group("sector", JB.facets.sector, sectors.map(v => [v, v]), sm), group: () => group("group", JB.facets.group, Jobs.EMPLOYERS, count("group")),
        sponsor: () => group("sponsor", JB.facets.sponsor, sponsors, count("sponsor")),
        company: () => group("company", JB.facets.company, shown.map(([n]) => [n, n]), cm, more), work: () => work,
      };
      const ORDER = ["field", "role", "level", "entry", "years", "sector", "group", "sponsor", "company", "work"];
      if (!front) return ORDER.map(k => g[k]()).join("");
      // the front door: Level and Company, then "More filters (n)", a button that opens the other groups; n counts the
      // groups behind it that hold a choice (Jobs.moreCount over the chips shown), so a closed group never hides one
      const n = Jobs.moreCount(chipsShown().map(([k]) => k));
      return Jobs.FRONT_OPEN.map(k => g[k]()).join("")
        + `<button type="button" class="frow jmore" data-more-filters="1" aria-expanded="${moreOpen}" aria-controls="jmore">${esc(n ? fill(FJ.moreN, { n }) : FJ.more)}</button>`
        + `<div class="jmore-body" id="jmore"${moreOpen ? "" : " hidden"}>${ORDER.filter(k => !Jobs.FRONT_OPEN.includes(k)).map(k => g[k]()).join("")}</div>`;
    };
    // ---- each filter that is on, as a chip an × removes: over the list (the facets but the search, which its box
    // shows), so a role page's preset role is plain while its facet is closed; and the empty state (all of them) ----
    const activeChips = () => {
      const out = [];
      if (s.q.trim()) out.push(["q", fill(JB.quoted, { q: s.q.trim() })]); if (s.loc.trim()) out.push(["loc", fill(JB.inLoc, { loc: s.loc.trim() })]);
      if (s.field) out.push(["field", fieldLabel(s.field)]); if (s.role) out.push(["role", roleLabel(s.role)]);
      if (s.level) out.push(["level", labelIn(levelsOf(), s.level)]); if (s.entry) out.push(["entry", labelIn(Jobs.ENTRIES(ctx.year), s.entry)]);
      if (s.years) out.push(["years", labelIn(Jobs.YEARS, s.years)]); if (s.sector) out.push(["sector", s.sector]);
      if (s.group) out.push(["group", labelIn(Jobs.EMPLOYERS, s.group)]); if (s.company) out.push(["company", s.company]);
      if (s.remote) out.push(["remote", JB.remoteFacet]); if (s.sponsor) out.push(["sponsor", JB.sponsorChip[s.sponsor] || s.sponsor]); if (s.noclear) out.push(["noclear", JB.noclearFacet]);
      if (T && s.view) out.push(["view", TR.views[s.view]]);   // the empty state's chips; over the list, the control shows it
      return out;
    };
    // the Level facet's words follow the picked field: the tech set's while a tech field is on, else the business ones
    const levelsOf = () => Jobs.levelLabels(s.field && (ix.groups.find(g => g.id === s.field) || {}).set === "tech" ? "tech" : "mba");
    // the chips shown: one per choice with the front door (Jobs.chipShown: a role's field is not a chip of its own)
    const chipsShown = () => front ? activeChips().filter(([k]) => Jobs.chipShown(k, s, fieldMine)) : activeChips();
    const chipHtml = ([k, l]) => `<button type="button" class="chip on" data-remove="${k}" aria-label="${esc(fill(JB.remove, { label: l }))}">${esc(l)} <span class="n">×</span></button>`;
    // ---- the quick filters under the search box (2026-11-08): the same state as their rail rows, with the same
    // data-key and data-val, so one click handler and toggleFacet serve both; each shows the count it would leave on ----
    const QUICK = [["sponsor", "yes", JB.quick.sponsor], ["entry", "grads", JB.quick.grads], ["remote", true, JB.quick.remote]];
    const quick = ans => `<span class="lbl">${esc(JB.quickLabel)}</span>` + QUICK.map(([key, val, label], i) => {
      const on = key === "remote" ? !!s.remote : s[key] === val, n = ans.quick[i] || 0, dead = !on && !n;
      // the strict visa filter at 0 is not a control (owner, 2026-12-02: never offer "Doesn't rule out a visa" here), so
      // it takes no Tab stop; its words read as every other count does, "Sponsors 0" (owner, 2026-12-04)
      if (dead && key === "sponsor") return `<span class="chip none" data-none="${key}">${esc(label)}<span class="n">${fmt(0)}</span></span>`;
      return `<button type="button" class="chip${on ? " on" : ""}${dead ? " dead" : ""}"${dead ? ` title="${esc(JB.dead)}" aria-disabled="true"` : ` data-key="${key}" data-val="${esc(String(val))}"`} aria-pressed="${on}">${esc(label)}<span class="n">${fmt(n)}</span></button>`;
    }).join("");
    // ---- the lines over the list (2026-11-08): that the list matches all but one of the search's words, and the
    // filters the search's words name, each a button that turns its filter on and takes those words out of the search.
    // A hint whose filter is on already is not shown ----
    let hints = [];
    const hintOn = h => h.key === "remote" ? !!s.remote : s[h.key] === h.val;
    const hintFilter = h => h.key === "remote" ? JB.quick.remote : h.key === "sponsor" ? JB.quick.sponsor : labelIn(Jobs.ENTRIES(ctx.year), h.val);
    const hintHtml = (h, i) => {
      const [a, b] = fill(JB.hint, { what: fill(JB.hintWhat[h.key === "entry" ? h.val : h.key], { year: ctx.year + 1 }), filter: "\u0000" }).split("\u0000");
      return `${esc(a)}<button type="button" class="linkish link" data-hint="${i}">${esc(hintFilter(h))}</button>${esc(b || "")}`;
    };
    const notes = relaxed => (relaxed ? `<p class="small muted">${esc(JB.relaxed)}</p>` : "") + (hints.length ? `<p class="small jhint">${hints.map(hintHtml).join(" ")}</p>` : "");
    const useHint = h => { askNoteOff(); if (h.key === "remote") s.remote = true; else s[h.key] = h.val; s.q = Jobs.dropWords(s.q, h.at); syncInputs(); change(); };
    // the count line: the postings (or the page of them), with the marks "6 new · 4 applied" (New only once there was a
    // visit before this one), and Clear filters while anything is on (the copies folded are not said: 2026-12-03)
    const paintCount = () => {
      const a = last; if (!a) return;
      const active = !!(s.q.trim() || s.loc.trim() || Jobs.isFiltered(Jobs.filterOf(s)) || s.view);
      const marks = T && a.nApplied != null ? [T.since ? fill(TR.newCount, { n: fmt(a.nNew) }) : null, fill(TR.appliedCount, { n: fmt(a.nApplied) })].filter(Boolean).map(x => " · " + esc(x)).join("") : "";
      $("#jcount").innerHTML = esc(a.total > Jobs.PAGE ? fill(JB.showing, { from: fmt(a.from), to: fmt(a.to), total: fmt(a.total) }) : a.total === 1 ? JB.posting : fill(JB.postings, { n: fmt(a.total) })) + marks + (active ? ` · <button type="button" class="linkish link" data-clear="1">${esc(JB.clearFilters)}</button>` : "");
    };
    const emptyState = () => `<div class="jempty"><p><b>${esc(JB.empty)}</b></p><p class="small muted">${esc(JB.removeOne)}</p><div class="chips">${chipsShown().map(chipHtml).join("")}</div></div>`;
    // ---- the draw: ask (search, filter, dedupe, sort, page: Jobs.answer, off this thread), then show the answer ----
    // Focus after a draw (B-12): the rail, the chips and the pager are drawn anew, so the control the person used is
    // found again by its key; one that is gone hands focus to its facet's heading, the first chip or the search box
    const focusKeyOf = el => {
      if (!el || !pageEl.contains(el)) return null;
      const d = el.dataset || {};
      // the same key and value sit in the strip and on the rail: the one found again is in the container the person used
      if (d.key) {
        const inQuick = !!el.closest("#jquick"), at = `[data-key="${CSS.escape(d.key)}"][data-val="${CSS.escape(d.val)}"]`;
        return inQuick ? { sel: `#jquick ${at}`, near: "#jquick .chip" } : { sel: `#jrail ${at}`, near: `details[data-group="${CSS.escape(d.key === "remote" || d.key === "noclear" ? "work" : d.key)}"] > summary` };
      }
      if (d.hint) return { sel: "#jnotes [data-hint]", near: "#jsearch input[name=q]" };
      if (d.remove) return { sel: `[data-remove="${CSS.escape(d.remove)}"]`, near: "#jactive [data-remove], #jsearch input[name=q]" };
      if (d.page) return { sel: `[data-page="${CSS.escape(d.page)}"]:not([disabled])`, near: "#jpager [data-page]:not([disabled])" };
      if (d.clear) return { sel: "#jsearch input[name=q]" };
      if (d.moreFilters) return { sel: "[data-more-filters]" };
      if (d.moreCompanies) return { sel: `details[data-group="company"] > button.frow:nth-of-type(${TOP_COS + 1})`, near: 'details[data-group="company"] > summary' };
      if (el.tagName === "SUMMARY" && el.parentElement.dataset.group) return { sel: `details[data-group="${CSS.escape(el.parentElement.dataset.group)}"] > summary` };
      return null;
    };
    const refocus = k => { if (!k) return; const el = pageEl.querySelector(k.sel) || (k.near && pageEl.querySelector(k.near)); if (el) el.focus({ preventScroll: true }); };
    // Each draw asks once and waits. A draw asked later wins: the answer of an earlier one is dropped (search.query
    // gives null for it, and `asked` covers a draw that came between). While an answer is on its way the list is
    // marked busy; grey cards (UI.skel) take its place at once on the first draw and after SKEL_AFTER ms on a later
    // one, so a quick answer does not flash them, and the list keeps its height so the filters under it on a phone stay put.
    const SKEL_AFTER = 200;
    let asked = 0, slow = null;
    // still this screen: its page is in the document and the address is still Find jobs. Another screen may be
    // loading its own data before it draws, so the page alone does not say the person has left; an answer shown then
    // would write #/jobs back over the address they went to.
    const here = () => pageEl.isConnected && Routes.parseRoute(location.hash).name === "jobs";
    const settle = () => { clearTimeout(slow); const l = $("#jlist"); if (l) { l.removeAttribute("aria-busy"); l.style.minHeight = ""; } };
    const draw = async () => {
      const ticket = ++asked, listEl = $("#jlist");
      // the front door: the sort menu follows the search words (Best match only with some)
      if (front) { if (!sortsOffered().includes(s.sort)) s.sort = sort0; const sel = $("#jsort"); if (sel) sel.innerHTML = sortOptions(); }
      const grey = () => { if (ticket !== asked || !listEl.isConnected) return; if (last) listEl.style.minHeight = listEl.offsetHeight + "px"; listEl.innerHTML = bone.repeat(4); };
      listEl.setAttribute("aria-busy", "true"); clearTimeout(slow);
      if (last) slow = setTimeout(grey, SKEL_AFTER); else grey();
      let ans;
      const question = { q: s.q, filter: Jobs.filterOf(s), sort: s.sort, page: s.page, open: s.open, have: have ? [...have] : null, me: have ? (levelGuess() || {}).level || null : null, facets: facetValues(), quick: QUICK.map(([key, val]) => [key, val]) };
      if (T) question.track = { since: T.since, view: s.view || "all" };   // the marks themselves are the store's (setMarks)
      if (front) question.mix = true;   // Newest mixes companies inside a day (Jobs.sortJobs opts.mix), in the worker as on the page
      try { ans = await search.query(question); }
      catch (e) { console.error(e); if (ticket === asked && here()) { settle(); listEl.innerHTML = `<p class="lead">${esc(JB.loadFailed)}</p>`; } return; }
      if (!ans || ticket !== asked || !here()) return;   // a later draw's answer wins, or the person moved on
      settle();
      const want = focusKeyOf(document.activeElement);
      const pg = ans;
      // the rows held: this page's, the open posting's, and one a person opened while this answer was on its way
      const kept = s.open ? byId.get(s.open) : null;
      byId.clear(); for (const r of pg.rows) byId.set(r.id, r); if (ans.open) byId.set(ans.open.id, ans.open); if (kept && !byId.has(kept.id)) byId.set(kept.id, kept);
      // the Company filter compares names exactly (web/jobs.js): a name typed in another case (or from an address) takes
      // the file's spelling once an answer holds that company whole (CoBox.spell), and is asked again; never a part of a
      // name, never a same-named company kept with its hint. Every company an answer named is kept for the box's Enter
      for (const n of Object.keys(ans.companies || {})) seenCos.add(n);
      { const fix = s.company && !(ans.companies || {})[s.company] ? CoBox.spell(s.company, Object.keys(ans.companies || {})) : null; if (fix && fix !== s.company) { s.company = fix; draw(); return; } }
      last = ans; dupes = ans.dupes; fits = ans.fits ? new Map(Object.entries(ans.fits)) : null; s.page = pg.page;
      if (ans.keys) for (const [id, k] of Object.entries(ans.keys)) keyById.set(id, k);
      paintCount();
      const jv = $("#jview"); if (jv) jv.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", String((s.view || "all") === b.dataset.view)));
      const on = pg.rows.length ? chipsShown().filter(([k]) => k !== "q" && k !== "loc" && k !== "view") : [];
      $("#jactive").innerHTML = on.map(chipHtml).join(""); $("#jactive").hidden = !on.length;
      hints = Jobs.queryHints(s.q, ctx.year).filter(h => !hintOn(h));
      const nt = $("#jnotes"); nt.innerHTML = notes(ans.relaxed && pg.rows.length > 0); nt.hidden = !nt.innerHTML;
      listEl.innerHTML = pg.rows.length ? pg.rows.map(card).join("") : emptyState();
      $("#jpager").innerHTML = pg.pages > 1 ? `<button type="button" class="btn" data-page="-1"${pg.page === 1 ? " disabled" : ""}>${esc(fill(JB.previous, { n: Jobs.PAGE }))}</button><span>${esc(fill(JB.pageOf, { p: fmt(pg.page), n: fmt(pg.pages) }))}</span><button type="button" class="btn" data-page="1"${pg.page === pg.pages ? " disabled" : ""}>${esc(fill(JB.next, { n: Jobs.PAGE }))}</button>` : "";
      railEl.innerHTML = rail(ans); $("#jquick").innerHTML = quick(ans);
      drawPanel(); writeHash(); refocus(want);
    };
    const syncInputs = () => { form.q.value = s.q; form.loc.value = s.loc; $("#jsort").value = s.sort; };
    const change = () => { s.page = 1; draw(); };
    const toggleFacet = (key, val) => {
      askNoteOff();
      const fieldWas = s.field;
      if (key === "remote" || key === "noclear") s[key] = !s[key];
      else if (key === "field") { s.field = s.field === val ? "" : val; if (s.role && s.field && !Jobs.roleInField(s.role, s.field, ctx)) s.role = ""; }
      else if (key === "role") { s.role = s.role === val ? "" : val; if (s.role && !(s.field && Jobs.roleInField(s.role, s.field, ctx))) s.field = fieldOf(s.role); }
      else s[key] = s[key] === val ? "" : val;
      // the front door: a field picked on the rail is the person's; one a role click set goes with the role
      if (front && key === "field") fieldMine = !!s.field;
      if (front && key === "role") { if (s.field !== fieldWas) fieldMine = false; if (!s.role && !fieldMine) s.field = ""; }
      if ((key === "field" || key === "role") && s.field) rememberField(s.field);   // Networking's default role (both draw paths: s is this page's)
      change();
    };
    // ---- the wiring: one listener on the page, gone with it ----
    let timer = null;
    const readForm = () => { const q = form.q.value, loc = form.loc.value; if (q === s.q && loc === s.loc) return; askNoteOff(); s.q = q; s.loc = loc; change(); };
    form.onsubmit = e => { e.preventDefault(); clearTimeout(timer); readForm(); };
    form.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(readForm, 300); });
    $("#jsort").onchange = e => { s.sort = e.target.value; change(); };
    if (T) pageEl.addEventListener("auxclick", trackClick);
    pageEl.addEventListener("click", e => {
      const t = e.target;
      if (trackClick(e)) return;   // a card's Open role, Did you apply? or Undo (the marks, 2026-12-02)
      const vb = T && t.closest("[data-view]"); if (vb) { const v = vb.dataset.view === "all" ? "" : vb.dataset.view; if (v !== s.view) { s.view = v; change(); } return; }
      // on a phone the filters sit after the postings (markup order): this link, shown only there, scrolls to them and moves focus there (usability pass 2026-11-06)
      if (t.closest("[data-to-filters]")) { const r = $("#jfilters"); r.scrollIntoView({ block: "start" }); r.focus({ preventScroll: true }); return; }
      if (t.closest("[data-clear]")) { const b = Jobs.blankState(); for (const k of Jobs.KEYS) if (k !== "sort" && k !== "open") s[k] = b[k]; Object.assign(opened, openedFor()); moreCompanies = false; fieldMine = false; moreOpen = false; askNoteOff(); syncInputs(); draw(); return; }
      const rm = t.closest("[data-remove]"); if (rm) {
        const k = rm.dataset.remove; s[k] = Jobs.blankState()[k];
        // the front door: the role's chip takes the field its click set with it (one chip per choice)
        if (front) { askNoteOff(); if (k === "role" && !fieldMine) s.field = ""; if (k === "field") fieldMine = false; }
        syncInputs(); change(); return;
      }
      // the front door's "More filters": open or close the rest of the rail, nothing asked again
      const mf = t.closest("[data-more-filters]"); if (mf) { moreOpen = !moreOpen; mf.setAttribute("aria-expanded", String(moreOpen)); $("#jmore").hidden = !moreOpen; return; }
      if (t.closest("[data-ask-change]")) { askOpen(); return; }
      if (t.closest("[data-ask-clear]")) { const b = Jobs.blankState(); for (const k of askNote || []) s[k] = b[k]; if (!s.role && !fieldMine) s.field = ""; askNoteOff(); syncInputs(); change(); form.q.focus(); return; }
      if (t.closest("[data-more-companies]")) { const want = focusKeyOf(document.activeElement); moreCompanies = true; opened.company = true; if (last) railEl.innerHTML = rail(last); refocus(want); return; }
      const hb = t.closest("[data-hint]"); if (hb) { const h = hints[Number(hb.dataset.hint)]; if (h) useHint(h); return; }
      const fb = t.closest("[data-key]"); if (fb) { toggleFacet(fb.dataset.key, fb.dataset.val); return; }
      const pb = t.closest("[data-page]"); if (pb) { if (pb.disabled) return; s.page += Number(pb.dataset.page); draw(); $("#jlist").scrollIntoView({ block: "start" }); return; }
      const ob = t.closest("[data-open]"); if (ob) { openPosting(ob.dataset.open); return; }
      const c = t.closest(".jcard"); if (c && !t.closest("a")) openPosting(c.dataset.id);
    });
    // the front door: the box that shows the skill chips on cards, kept in this browser
    const sk = $("#jskills"); if (sk) sk.onchange = () => { skillsOn = sk.checked; rawPut(JOBS_SKILLS_KEY, skillsOn); if (last && last.rows.length) $("#jlist").innerHTML = last.rows.map(card).join(""); };
    // the note of what Ask set (spec 3.8), on the arrival from its "Go there" only: the filters by the page's own labels
    // (the words Ask's card showed), with Change (Ask's panel, its box focused) and Clear (those filters off). It goes
    // when the person changes a filter. Blue, as everything of Ask.
    if (askNote) {
      const lab = { role: () => roleLabel(s.role), company: () => s.company, loc: () => s.loc, remote: () => JB.quick.remote, sponsor: () => s.sponsor === "yes" ? JB.quick.sponsor : JB.sponsorChip[s.sponsor] || s.sponsor,
        entry: () => s.entry === "grads" ? JB.quick.grads : labelIn(Jobs.ENTRIES(ctx.year), s.entry), level: () => JB.levels[s.level] || labelIn(levelsOf(), s.level), q: () => fill(JB.quoted, { q: s.q.trim() }) };
      const set = askNote.map(k => lab[k]()).filter(Boolean);
      const box = $("#jasknote");
      if (box && set.length) box.outerHTML = `<div class="jask-note" id="jasknote" role="status"><p class="m-0" id="jasknote-h">${esc(FJ.askSet)}</p>
        <ul class="ask-chips" aria-labelledby="jasknote-h">${set.map(t => `<li class="ask-chip">${esc(t)}</li>`).join("")}</ul>
        <p class="jask-acts m-0"><button type="button" class="linkish link" data-ask-change="1">${esc(FJ.askChange)}</button><button type="button" class="linkish link" data-ask-clear="1">${esc(FJ.askClear)}</button></p></div>`;
      else askNote = null;
    }
    // the company box over the filters (COMPANY_DIRECTORY_ENABLED, web/cobox.js): the companies of the postings the
    // other filters keep first, then the directory's. A pick sets the Company filter to what it keeps (the file's own
    // spelling for a company with postings); Enter with nothing marked sets it to the name as typed (the file's
    // spelling when the postings on screen or the directory's rows with postings hold that name). A company with no
    // posting here gives the empty state, never another. No query of its own: the search worker serves the page alone.
    const coIn = $("#jco-q");
    if (coIn) {
      const setCompany = v => { const n = String(v || "").replace(/\s+/g, " ").trim(); if (!n) return; askNoteOff(); s.company = n; coIn.value = ""; change(); };
      CoBox.attach(coIn, {
        list: "jco-list", label: JB.coBox.listAria,
        local: text => last ? IntakeChat.companyMatches(last.companies || {}, text, s.company ? [s.company] : []) : [],
        picked: () => s.company ? [s.company] : [], index: directory.index,
        load: directory.load,
        onPick: it => setCompany(it.keep),
      });
      coIn.addEventListener("keydown", e => {
        if (e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        const t = coIn.value.trim(), k = CoBox.key(t), ix = directory.index(), low = t.toLowerCase();
        // the file's spelling of the whole name typed (any case), from every company an answer named, else from the
        // directory's rows with postings (a name or an other name typed whole, never a same-named row); else as typed
        const own = !t ? null : CoBox.spell(t, [...seenCos])
          || (ix ? (Companies.search(ix, t, { limit: 8 }).find(r => r.postings && !r.hint && (CoBox.key(r.name) === k || CoBox.key(r.jobsName) === k || r.others.some(o => o.toLowerCase() === low))) || {}).jobsName : null);
        setCompany(own || t);
      });
    }
    await draw();   // the screen is drawn when its first answer is: route() starts the guide's tips after this
  }

  // ---------- Jobs first (2026-12-02, CONFIG.JOBS_FIRST_ENABLED): a job's own page and the block of three ways onward ----------
  // The block is the same on the job page and the role page: Your fit, A project, Who to meet. Nothing here forks the
  // matcher: the fit is computeFit's read of the role (the band and the counts the role's), and on a job page the job's
  // skills of this role are read off it first (Routes.JobsFirst.split), as the fit screen marks them for a carried job.
  // Who to meet is Networking's own searches (Network.where) for the role, at the job's company on a job page; the
  // links that plan what to say open Networking on the role (and the company). Every link onward sends its cta click
  // (data-onward: job_fit, job_project, job_people on a job page; role_fit, role_project, role_people on a role page).
  // o: { R: the role file (loadRole's), fit: computeFit's result or null (no résumé, or still read), job: the posting's
  // row or null (the role page), ref: its { job, key }, asks: the job's skill ids of this role (a Set), C: Network.ctx
  // for the role with no fit }
  const netCtxs = new WeakMap();
  const netCtxOf = (ix, R) => { const flag = campusGate().flag || null, k = netCtxs.get(R); if (k && k.flag === flag) return k.C; const C = Network.ctx(ix, R, null, { flag, roster: false, core: Atlas.TIER.core }); netCtxs.set(R, { flag, C }); return C; };
  function nextBlock(o) {
    const { R, fit, job, ref, asks, C } = o, role = R.role, N = Copy.next, NF = N.fit, on = job ? "job_" : "role_";
    const cta = k => `data-onward="${on}${k}" data-role="${esc(role.id)}"`;
    const tags = (xs, cls) => xs.length ? `<div class="tags">${xs.slice(0, 8).map(x => `<span class="tag${cls ? " " + cls : ""}">${esc(x.slotName || x.name)}</span>`).join("")}${xs.length > 8 ? `<span class="tag thin">${esc(fill(NF.more, { n: xs.length - 8 }))}</span>` : ""}</div>` : `<p class="small muted">${esc(NF.none)}</p>`;
    // Your fit: the résumé's way in, the read while it runs, else the band, the job's skills split (or the role's count)
    // and the fit screen, carrying the job
    let fitBody;
    if (!state.resume) fitBody = `<p class="small"><a href="${esc(resumeHref())}" data-resume-link>${esc(NF.noResume)}</a> ${esc(job ? NF.noResumeJob : NF.noResumeRole)}</p>`;
    else if (!fit) fitBody = `<p class="small muted" role="status">${esc(NF.reading)}</p>`;
    else {
      const sp = job && asks && asks.size ? Routes.JobsFirst.split(asks, fit) : null, m = sp ? sp.have.length + sp.still.length : 0;
      const band = fit.band ? `<p class="small next-band"><b>${esc(bandName(fit.band))}</b></p>` : "";
      fitBody = band + (m ? `<p class="small">${esc(m === 1 ? NF.jobAsksOne : fill(NF.jobAsks, { m }))}</p>
          <h3 class="next-h">${esc(NF.have)} <span class="n">${sp.have.length}</span></h3>${tags(sp.have, "good")}
          <h3 class="next-h">${esc(NF.still)} <span class="n">${sp.still.length}</span></h3>${tags(sp.still)}`
        : `${job ? `<p class="small">${esc(fill(NF.jobNone, { role: role.label }))}</p>` : ""}<p class="small">${esc(fill(NF.roleShows, { n: fit.coreHave.length, m: fit.core.length, role: role.label }))}</p>`);
      const fitHref = `#/role/${encodeURIComponent(role.id)}/fit${job && ref ? "?" + new URLSearchParams(ref) : ""}`;
      fitBody += `<p class="small next-more"><a href="${esc(fitHref)}" ${cta("fit")} data-next-fit>${esc(job ? NF.whole : NF.wholeRole)}</a></p>`;
    }
    // A project: the open flow with the role picked and the job carried (it says "find projects")
    const P = N.project;
    const project = openOn() ? `<section class="next-card" data-next="project"><h2 class="next-t">${esc(P.heading)}</h2><p class="small muted">${esc(job ? P.leadJob : fill(P.leadRole, { role: role.label }))}</p><p class="next-more"><a class="btn primary" href="${esc(projectHref(role.id, job ? ref : null))}" ${cta("project")} data-next-project>${esc(job ? P.button : P.buttonRole)}</a></p></section>` : "";
    // Who to meet: the hiring managers, a recruiter and (with a campus flag) alumni at the job's company; on a role page
    // the hiring managers at its three biggest employers and the alumni in the role
    const company = job && job.company ? job.company : null, at = company ? { company } : null;
    const links = !C ? [] : company
      ? [...Network.where("hm", C, at).slice(0, 1), ...Network.where("recruiter", C, at).slice(0, 1), ...(C.flag ? Network.where("alum", C, at).slice(1, 2) : [])]
      : [...Network.where("hm", C, null).slice(0, 3), ...(C.flag ? Network.where("alum", C, null).slice(0, 1) : [])];
    const prepHref = "#/network?" + new URLSearchParams({ role: role.id, ...(company ? { type: "hm", target: company } : {}) });
    const W = N.people;
    const people = `<section class="next-card" data-next="people"><h2 class="next-t">${esc(W.heading)}</h2><p class="small muted">${esc(company ? fill(W.leadJob, { company, role: role.label }) : fill(W.leadRole, { role: role.label }))}</p>${links.length ? `<ul class="plain next-links">${links.map(l => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a></li>`).join("")}</ul>` : ""}<p class="small next-more"><a href="${esc(prepHref)}" ${cta("people")} data-next-people>${esc(W.prep)}</a></p></section>`;
    return `<div class="next-block" role="group" aria-label="${esc(job ? N.aria : N.ariaRole)}" data-next-block="${job ? "job" : "role"}"><section class="next-card" data-next="fit"><h2 class="next-t">${esc(NF.heading)}</h2>${fitBody}</section>${project}${people}</div>`;
  }
  // #/job/<id>?key=<jobKey>: one posting, found the way the fit screen finds a carried job (Jobs.jobRef, the store's
  // `find`), with Browse jobs' panel's parts (the facts, the visa flag, the way to apply, the skills by kind) and the
  // block above. A posting today's file does not hold is one line and the way to Browse jobs.
  async function jobScreen(id) {
    const N = Copy.next, hash0 = location.hash, here = () => location.hash === hash0;
    const ref = Jobs.jobRef({ job: id, key: Routes.parseRoute(location.hash).query.key });
    crumbs([[JB.heading, "#/jobs"]]); showAside(null);
    page(`<h1 class="sr-only">${esc(JB.heading)}</h1><p class="lead" role="status">${esc(N.finding)}</p>`);
    let J = null, row = null;
    if (ref) { try { J = await jobsData(); row = await J.search.find(ref); } catch (e) { console.error(e); } }
    if (!here()) return;
    if (!row) { page(`<h1>${esc(JB.heading)}</h1><p class="lead" data-job-gone>${esc(N.gone)}</p><p><a class="btn primary" href="#/jobs">${esc(N.goneLink)}</a></p>`, true); return; }
    // the role: its file, the person's fit on it (the role page's filters as loadRole leaves them) and Networking's context
    let R = null, fit = null, C = null;
    try { await loadRole(row.role); R = state.R; } catch (e) { console.error(e); }
    const rg = state.resume ? await rough().catch(e => { console.error(e); return null; }) : null, have = rg ? rg.shown : null;
    if (R && state.resume) { try { fit = fitFor(state.level) || (state.fit = await computeFit(R, state.level)); } catch (e) { console.error(e); } }
    if (R) { try { C = netCtxOf(await Atlas.index(), R); } catch (e) { console.error(e); } }
    if (!here()) return;
    const asks = R ? new Set(row.skills.map(i => J.D.skill_ids[i]).filter(k => R.skillById[k] && R.skillById[k].cluster !== "credentials")) : null;
    // the skills list greens what Your fit counts on the résumé (the matcher's read) when there is one, so the two parts
    // of the page agree; the rough read (Browse jobs' panel's) for a skill the fit does not read
    const fitHave = fit ? new Set(Routes.JobsFirst.split(new Set(row.skills.map(i => J.D.skill_ids[i])), fit).have.map(x => x.id)) : null;
    const tagHave = fitHave ? new Set([...fitHave, ...[...(have || [])].filter(k => !(R && R.skillById[k]))]) : have;
    const w = jobWho(row), v = visaTagOf(row);
    crumbs([[JB.heading, jobBackHref(row)], [row.title, null]]);
    page(`<p class="eyebrow">${esc(row.company)} · ${esc(groupLabel(row.group))}${row.sector ? " · " + esc(row.sector) : ""}</p><h1 class="job-t">${esc(row.title)}</h1>
      <p class="facts">${postingFacts(J, row).map(esc).join(" · ")}</p>${v ? `<p class="jvisa">${v}</p>` : ""}
      ${w ? `<p class="small jwho">${esc(w)}.</p>` : ""}
      <p class="jacts">${row.url ? `<a class="btn primary" href="${esc(row.url)}" target="_blank" rel="noopener" data-posting="${esc(row.role)}">${esc(fill(JB.openAt, { company: row.company }))}</a>` : ""}${R ? `<a class="btn quiet" href="#/role/${encodeURIComponent(R.role.id)}" data-job-role>${esc(fill(N.roleLink, { role: R.role.label }))}</a>` : ""}</p>
      ${R ? nextBlock({ R, fit, job: row, ref, asks, C }) : ""}
      <h2 class="job-skills-h">${esc(row.skills.length === 1 ? JB.skillAsks : fill(JB.skillsAsk, { n: fmt(row.skills.length) }))}</h2>${postingKinds(J, row, tagHave)}`);
    main.querySelector(".page").classList.add("job-page");
  }

  // ---------- 3. explore: fields as circles ----------
  const sizeClass = n => n >= 4000 ? "s4" : n >= 1500 ? "s3" : n >= 600 ? "s2" : "s1";
  async function explore() {
    const ix = await Atlas.index(), EX = Copy.explore;
    crumbs([[EX.crumb, null]]); showAside(null);
    const hq = new URLSearchParams(location.hash.split("?")[1] || ""), focus = hq.get("field");
    // with EXPLORE_ROLES_ENABLED the screen starts from the person (exploreStart); a field or the map asked for by name
    // (the field page's map link, the launcher's ?view=map) still opens the skill map below
    if (exploreOn() && !focus && hq.get("view") !== "map") return exploreStart(ix);
    // a phone opens on the field cards (2026-11-08): the map has room for few field names there and drops the biggest
    // ones. An explicit ask still opens the map there: the launcher's ?view=map, a link to one field (?field=), or the
    // view toggle (remembered for the session, SkillMap.mode)
    if (focus || hq.get("view") === "map") SkillMap.setMode("map");   // the launcher's "See all fields on a skill map"
    const ff = (state.you || state.resume) ? await fitFields() : null, fit = ff ? ff.fields : null;
    // the map's colours (owner's decision 2026-10-24): the skills the roles of the fields that fit ask for, green when
    // the rough read of the resume shows them, blue when not; nothing without a resume
    const rg = state.resume ? await rough() : null;
    let overlay = null;
    if (rg && fit && fit.size) {
      const asked = new Set();
      for (const gid of fit) for (const rid of ((ix.groups.find(g => g.id === gid) || {}).roles || [])) { const r = ix.roles[rid]; if (!r) continue; for (const a of [...r.definingList, ...r.asks]) if (a.share >= Atlas.TIER.common && ix.skillById[a.id] && !["credentials", "domain"].includes(ix.skillById[a.id].cluster)) asked.add(a.id); }
      overlay = { have: new Set([...asked].filter(id => rg.shown.has(id))), todo: new Set([...asked].filter(id => !rg.shown.has(id))) };
    }
    const render = () => {
      // every field, the ones that fit first (owner's decision 2026-10-24: no "For you" filter)
      const all = [...ix.groups].sort((a, b) => ((fit && fit.has(b.id)) - (fit && fit.has(a.id))) || (b.nOpen || 0) - (a.nOpen || 0));
      const groups = all;
      const nRoles = all.reduce((a, g) => a + g.roles.length, 0);
      const chips = fit ? profileStrip(ix, ff.why) : "";
      const asMap = SkillMap.mode() === "map";
      const view = `<div class="filters explore-row">${asMap ? `<input class="sm-find" id="sm-find" type="search" placeholder="${esc(EX.findSkill)}" list="sm-names" aria-label="${esc(EX.findSkill)}"><datalist id="sm-names"></datalist>` : ""}<div class="seg views" role="group" aria-label="${esc(EX.viewAria)}"><button type="button" class="${asMap ? "" : "on"}" aria-pressed="${!asMap}" id="v-grid" aria-label="${esc(EX.gridView)}" title="${esc(EX.gridView)}">▦</button><button type="button" class="${asMap ? "on" : ""}" aria-pressed="${asMap}" id="v-map" aria-label="${esc(EX.mapView)}" title="${esc(EX.mapView)}">⊞</button></div></div>`;
      const pg = all.find(g => g.set === "product"), mg = all.find(g => g.set === "mba");
      const dates = tip(fill(EX.countsTip, { date: mg.generated, product: pg.generated ? fill(EX.countsTipProduct, { date: pg.generated, n: fmt(pg.nWorld) }) : "" }));
      const nOpen = g => g.nOpen == null ? EX.loading : fill(CM.nOpen, { n: fmt(g.nOpen) });
      const inner = g => `${esc(g.label)}<span class="n">${esc(nOpen(g))}</span>`;
      // a field card (owner's choice E2): the name, two or three of its roles marked as examples, one number; the ones
      // that fit carry their reason. The bar that compared the fields' counts went on 2026-11-01 (owner: it added nothing)
      const card = g => {
        const names = g.roles.map(r => (ix.roles[r] || {}).label).filter(Boolean), ex = names.slice(0, 3), more = names.length - ex.length, isFit = !!(fit && fit.has(g.id));
        return `<a class="fcard${isFit ? " you" : ""}" href="#/field/${esc(g.id)}"><span class="t">${esc(g.label)}</span><span class="m">${names.length ? `${esc(fill(EX.example, { names: ex.join(" · ") }))}${more > 0 ? esc(fill(more === 1 ? EX.moreRole : EX.moreRoles, { n: more })) : ""}` : esc(EX.loading)}</span><span class="n">${esc(nOpen(g))}${isFit ? ` · <span class="why">${esc(ff.why.get(g.id))}</span>` : ""}</span></a>`;
      };
      if (asMap) {
        // the fields on the skill map: a field's own skills beside it, the skills every field asks for in the middle
        const key = overlay ? `<span><i class="sw have"></i> ${esc(EX.key.have)}</span><span><i class="sw todo"></i> ${esc(EX.key.todo)}</span><span><i class="sw quiet"></i> ${esc(EX.key.quiet)}</span>` : `<span><i class="sw top"></i> ${esc(EX.key.top)}</span><span><i class="sw quiet"></i> ${esc(EX.key.rest)}</span>${fit && fit.size ? `<span><i class="sw you"></i> ${esc(EX.key.you)}</span>` : ""}`;
        page(`<h1>${esc(EX.heading)}</h1>
          <p class="lead">${esc(fill(EX.counts, { fields: all.length, roles: nRoles || roleCount(ix) }))} ${esc(EX.mapLead)} ${dates}</p>${chips}${view}
          <div id="sm-plan"></div>
          <div class="sm-stage" id="sm-stage"></div>
          <p class="key swkey">${key}<button type="button" class="linkish link" id="sm-all">${esc(SkillMap.allShown() ? EX.fieldsAlone : EX.allSkills)}</button></p>`);
        main.firstElementChild.classList.add("wide");
        $("#sm-all").onclick = () => { SkillMap.showAll(!SkillMap.allShown()); $("#sm-all").textContent = SkillMap.allShown() ? EX.fieldsAlone : EX.allSkills; };
        const SIZE = { s1: 0.66, s2: 0.76, s3: 0.88, s4: 1 };
        SkillMap.stage($("#sm-stage"), { groups: all.map(g => ({ id: g.id, cls: sizeClass(g.nOpen || 0), you: !!(fit && fit.has(g.id)), inner: inner(g) })), sizeOf: g => SIZE[g.cls], fit, onlyFit: false, focus, aside, showAside, overlay });
        // the route planner (PLAN.md v12, SP2-C) lives in skillmap.js; the role in the hash (?role=) is its target
        SkillMap.planner($("#sm-plan"), { role: new URLSearchParams(location.hash.split("?")[1] || "").get("role") }).catch(console.error);
        SkillMap.names().then(ns => { const dl = $("#sm-names"); if (dl) dl.innerHTML = ns.map(n => `<option value="${esc(n)}">`).join(""); });
        const f = $("#sm-find"); f.onchange = () => SkillMap.find(f.value);
        $("#v-grid").onclick = () => { SkillMap.setMode("grid"); SkillMap.leave(); showAside(null); render(); };
        $("#v-map").onclick = () => { };
        return;
      }
      const saved = hearts().filter(id => ix.roles[id]);   // the hearts (step 5): where to find them again
      const savedStrip = saved.length ? `<p class="small saved-strip"><span class="hi" aria-hidden="true">♥</span> ${esc(EX.saved)} ${saved.map(id => `<a href="#/role/${esc(id)}">${esc(ix.roles[id].label)}</a>`).join(" · ")}</p>` : "";
      page(`<h1>${esc(EX.heading)}</h1>
        <p class="lead">${esc(fill(EX.counts, { fields: all.length, roles: nRoles || roleCount(ix) }))} ${esc(EX.pickField)}${fit && fit.size ? " " + esc(EX.fitFirst) : ""} ${dates}</p>${chips}${savedStrip}${view}
        <div class="fcards">${groups.map(card).join("")}</div>`);
      $("#v-map").onclick = () => { SkillMap.setMode("map"); render(); };
      $("#v-grid").onclick = () => { };
    };
    render();
    if (ix.groups.find(g => g.id === "product").nOpen == null) Atlas.product().then(() => { if (location.hash.startsWith("#/explore")) render(); }).catch(console.error);
  }

  // ---------- 3a'. the level filter (web/levels.js; PLAN.md "Explore careers filters by level", 2026-12-02) ----------
  // On a field's roles (#/field/<id>) and on Explore careers' role lists (#/skills, a field picked or a search). Four
  // boxes, Find jobs' level words; the first choice is the résumé's (Levels.defaultLevels), else all four, and a
  // person's own choice wins from then on (Prefs "explore.level": this browser, and the account with a session). Every
  // role card shows the share of its postings at each level (levelLine), the unchecked levels muted.
  const levelsOn = () => (window.CONFIG || {}).EXPLORE_LEVELS_ENABLED !== false && !!window.Levels;
  // the level_set event (2026-12-02): Recommended for you's level chip, as { surface: skills, level }; off until the
  // events table has its level column (CONFIG.LEVEL_EVENT_ENABLED, pipeline/sql/2026-12-02_level_event.sql). Capture
  // refuses the name while the flag is off too.
  const levelEventOn = () => !!(window.CONFIG || {}).LEVEL_EVENT_ENABLED;
  // The person's level (you.level, Recommended for you's chips, 2026-12-02) is the first choice when they picked one;
  // the boxes are a per-screen override of it: once a box changes, Prefs "explore.level" wins here.
  async function levelChoice() {
    const saved = window.Prefs ? Prefs.get(Levels.PREF) : null, mine = (state.you || {}).level;
    if (Levels.clean(saved) == null && Launcher.isLevel(mine)) return { levels: [Launcher.FOUR_OF[mine]], why: "you" };
    const read = state.resume ? await rough().catch(e => { console.error(e); return null; }) : null;
    return Levels.choose({ saved, read, program: !!(state.you && WHERE[state.you.where]) });
  }
  // the boxes, in the words of the roles' one ladder when they share one, else the shared words (Levels.boxWords), and
  // the note under them
  const levelBox = (roles, ch) => {
    const { words: L, ladder } = Levels.boxWords(roles), LV = Copy.explore.levels;
    return `<fieldset class="lvf" id="lvf" data-ladder="${esc(ladder || "mixed")}"><legend>${esc(LV.legend)}</legend><div class="lvf-boxes">${Levels.IDS.map(id => `<label><input type="checkbox" name="lv" value="${esc(id)}"${ch.levels.includes(id) ? " checked" : ""}> ${esc(L[id])}</label>`).join("")}</div><p class="small muted lvf-note" id="lvf-note"></p></fieldset>`;
  };
  // the note: why these boxes are checked, how many roles they hide, or that none is checked, with the way back to all
  function levelNote(ch, f) {
    const LV = Copy.explore.levels, parts = [];
    if (f.none) parts.push(esc(LV.none));
    else if (!f.all) {
      if (ch.why === "resume") parts.push(esc(LV.fromResume));
      if (f.hidden.length) parts.push(esc(f.hidden.length === 1 ? LV.hiddenOne : fill(LV.hidden, { n: fmt(f.hidden.length) })));
      parts.push(esc(LV.sorted));
    }
    if (!f.all) parts.push(`<button type="button" class="linkish link" data-lv-all>${esc(LV.showAll)}</button>`);
    return `${parts.join(" ")} ${tip(LV.measure)}`;
  }
  // a role card's levels in its own ladder's words: each level it has postings at, with its share; muted when its box
  // is unchecked
  const levelLine = (r, ch) => {
    if (!levelsOn()) return "";
    const L = Levels.roleWords(r), xs = Levels.cardLevels(Levels.countsOf(r), ch ? ch.levels : Levels.IDS);
    return xs.length ? `<span class="lv">${xs.map(x => `<span${x.on ? "" : ` class="off"`}>${esc(L[x.id])} ${esc(x.share)}</span>`).join(" · ")}</span>` : "";
  };
  // the roles a choice shows, biggest at the checked levels first when not every level is checked (byOpen otherwise)
  function levelRoles(roles, ch, byOpen) {
    const f = Levels.filterRoles(roles, ch.levels);
    if (!f.all) f.shown = f.shown.slice().sort((a, b) => Levels.atLevels(Levels.countsOf(b), ch.levels) - Levels.atLevels(Levels.countsOf(a), ch.levels) || byOpen(a, b));
    return f;
  }
  // a change of box: the choice is the person's from now on and kept; Show all levels checks every box
  function wireLevelBox(root, ch, redraw) {
    const box = root.querySelector("#lvf"); if (!box) return;
    const keep = levels => { ch.levels = levels; ch.why = "saved"; if (window.Prefs) Prefs.set(Levels.PREF, levels); };
    box.addEventListener("change", e => { if (!e.target.matches('input[name="lv"]')) return; keep([...box.querySelectorAll('input[name="lv"]:checked')].map(i => i.value)); redraw(); });
    box.addEventListener("click", e => {   // the note, with its Show all levels, is in the fieldset
      if (!e.target.closest("[data-lv-all]")) return;
      box.querySelectorAll('input[name="lv"]').forEach(i => { i.checked = true; });
      keep(Levels.IDS.slice()); redraw(); box.querySelector('input[name="lv"]').focus();
    });
  }

  // ---------- 3b. a field: its roles ----------
  async function field(id) {
    const ix = await Atlas.index();
    const g = ix.groups.find(x => x.id === id);
    if (!g) return explore();
    rememberField(g.id);   // Explore careers' field page: Networking opens on its top role when nothing is saved
    if (g.set === "product") await Atlas.product();
    const FD = Copy.explore.field;
    crumbs([[exploreOn() ? Copy.explore.start.crumb : Copy.explore.crumb, "#/explore"], [g.label, null]]); showAside(null);
    const byOpen = (a, b) => b.nOpen - a.nOpen;
    const roles = g.roles.map(r => ix.roles[r]).sort(byOpen);
    const line = r => {
      const byId = r.set === "tech" ? ix.techSkillById : ix.skillById;   // the tech set's skills are in its own index
      const names = (r.definingList.length ? r.definingList : r.asks).slice(0, 2).map(x => (byId[x.id] || (state.R && state.R.skillById[x.id]) || { name: x.id }).name.replace(/\s*\(.*?\)/g, ""));
      return fill(r.definingList.length ? FD.standsOut : FD.asksMost, { names: join(names) });
    };
    const when = esc(fill(FD.when, { refreshed: g.generated ? fill(g.set === "product" ? FD.scraped : FD.refreshed, { date: g.generated }) : "", world: g.set === "product" ? fill(FD.world, { n: fmt(g.nWorld) }) : "" }));
    const rg = state.resume ? await rough() : null;
    const mark = r => !rg ? "" : rg.held.includes(r.id) ? ` · <span class="fg-primary">${esc(FD.held)}</span>` : rg.scores[r.id] >= 0.6 ? ` · <span class="fg-primary">${esc(FD.close)}</span>` : "";
    const anyMark = rg && roles.some(r => mark(r));
    // half and half (owner's decision 2026-10-24): the roles on the left, the field's skills on lanes on the right;
    // hovering a role lights its skills; a dot opens the skill card
    const closed = g.set !== "product" ? FD.recent : FD.open;
    // the skill map is the product and MBA sets' until its evals cover the tech set, so a tech field has no map link;
    // its chart (the skills panel beside the roles) is drawn from the tech index with ROLE_SKILLS_PANEL_ENABLED
    // (2026-12-07: the owner saw an empty half on Software engineering and Security); off, a tech field lists its roles
    const mapped = g.set !== "tech", charted = mapped || cfgOn("ROLE_SKILLS_PANEL_ENABLED");
    const ch = levelsOn() ? await levelChoice() : null;
    const card = r => heartRow(r.id, r.label, `<a class="r" href="#/role/${esc(r.id)}" data-role="${esc(r.id)}"><span class="t">${esc(r.label)}</span><span class="n">${esc(fill(CM.nOpen, { n: fmt(r.nOpen) }))}</span>${levelLine(r, ch)}<span class="m">${r.blurb ? esc(r.blurb) + " " : ""}${esc(productLine(g, r, line))}${mark(r)}</span></a>`);
    page(`<div class="field-split"><div>
      <h1>${esc(g.label)}</h1>
      <p class="lead">${esc(roles.length === 1 ? FD.role : fill(FD.roles, { n: fmt(roles.length) }))} · <span data-measure="${when}">${esc(fill(FD.openPostings, { n: fmt(roles.reduce((a, r) => a + r.nOpen, 0)) }))}</span>. ${esc(FD.biggestFirst)}${anyMark ? " " + esc(FD.green) : ""}${mapped ? ` <a href="#/explore?field=${esc(g.id)}" data-map>${esc(fill(FD.map, { field: g.label }))}</a>` : ""}</p>
      ${ch ? levelBox(roles, ch) : ""}<div class="list" id="fd-roles">${ch ? "" : roles.map(card).join("")}</div>
      ${charted ? `<p class="mt-3 small muted">${esc(FD.hover)}</p>` : ""}
      </div><div${charted ? "" : " hidden"}>
      <div class="chart-stage" id="chart"></div>
      <p class="small muted chart-x">${esc(fill(FD.axis, { field: g.label }))} <span class="mark" data-measure="${esc(fill(FD.axisMeasure, { postings: closed, field: g.label }))}">ⓘ</span>${rg ? ` · <span class="sw have"></span> ${esc(FD.have)} · <span class="sw todo"></span> ${esc(FD.todo)}` : ""}</p>
      </div></div>`);
    main.firstElementChild.classList.add("wide");
    // a pointer that hovers lights a role's skills while over its row; a tap (SkillMap.tapped) lights them on the first
    // tap and opens the role on the second, and a tap outside the rows and the chart puts the light out (2026-11-08)
    let tapLit = null, lit = false;   // lit: the chart is drawn, so the rows light it
    const lightRows = () => main.querySelectorAll("#fd-roles [data-role]").forEach(a => {
      a.onpointerenter = e => { if (e.pointerType !== "touch") SkillMap.chartLight(a.dataset.role); };
      a.onpointerleave = e => { if (e.pointerType !== "touch" && !tapLit) SkillMap.chartLight(null); };
      a.addEventListener("click", e => {
        if (!SkillMap.tapped() || tapLit === a.dataset.role) return;
        e.preventDefault(); tapLit = a.dataset.role; SkillMap.chartLight(tapLit);
      });
    });
    // the role cards at the checked levels (the level filter, above): drawn again on a change of box
    const drawRoles = () => {
      const list = $("#fd-roles"), f = levelRoles(roles, ch, byOpen);
      list.innerHTML = f.shown.map(card).join(""); $("#lvf-note").innerHTML = levelNote(ch, f);
      wireHearts(list, true); if (lit) { tapLit = null; SkillMap.chartLight(null); lightRows(); }
    };
    if (ch) { drawRoles(); wireLevelBox(main, ch, drawRoles); }
    wireHearts(main);
    if (!charted) return;
    SkillMap.chart($("#chart"), { field: g.id, label: g.label, roles, shown: rg ? (g.set === "tech" ? rg.shownT : rg.shown) : null, aside, showAside, set: g.set });
    lit = true; lightRows();
    main.firstElementChild.addEventListener("click", e => {
      if (tapLit && SkillMap.tapped() && !e.target.closest("[data-role]") && !e.target.closest("#chart")) { tapLit = null; SkillMap.chartLight(null); }
    });
  }
  function productLine(g, r, line) {
    if (g.set !== "product") return line(r);
    return fill(Copy.explore.field.asksMost, { names: join(r.asks.slice(0, 2).map(x => x.id).map(id => (state.R && state.R.skillById[id] ? state.R.skillById[id].name : nameFromProduct(id)).replace(/\s*\(.*?\)/g, ""))) });
  }
  let productNames = null;
  function nameFromProduct(id) { return (productNames && productNames[id]) || id; }
  // The product graph (data/graph.json, 10 MB) warms once the files the first screen waits on are in (2026-11-29).
  // Asked for at boot beside them, it held them back on a slow line: home drew only when the graph had finished,
  // because its counts file (data/jobs_meta.json, 480 bytes) was queued behind it. A screen that needs the product
  // set asks for it itself and does not wait for this.
  Promise.allSettled([Atlas.index(), openCounts()]).then(() => Atlas.product()).then(P => { productNames = Object.fromEntries(P.G.skills.map(s => [s.id, s.name])); }).catch(() => { });

  // ---------- 3c. Explore roles, redesigned (CONFIG.EXPLORE_ROLES_ENABLED, 2026-12-08; web/explore.js) ----------
  // #/explore starts from the person and a role's page is three short lists over the same fit (computeFit, the matcher
  // untouched). Off: explore() and renderRole() as on main. Everything here draws only behind exploreOn().
  const exploreOn = () => !!window.Explore && Explore.on(window.CONFIG || {});
  // Atlas.genericSkills(): the craft rule's "generic to the role set". A failed read is not kept: the next draw asks again
  let exploreGeneric = null, exploreGenericP = null;
  const exploreGenericLoad = () => exploreGenericP ||= Atlas.genericSkills().then(g => (exploreGeneric = g)).catch(e => { console.error(e); exploreGenericP = null; return null; });
  // the goal's role, as the side menu's goal reads it (sideGoal): the projects' role, else the intake's first role
  function exploreGoal() {
    const held = openTree();
    if (held && held.map && held.map.role && typeof held.map.role.id === "string") return held.map.role.id;
    const flow = store.get(OPEN_FLOW_KEY);
    return flow && Array.isArray(flow.roles) && typeof flow.roles[0] === "string" ? flow.roles[0] : null;
  }
  async function exploreStart(ix) {
    const ES = Copy.explore.start, here = () => Routes.parseRoute(location.hash).name === "explore";
    crumbs([[ES.crumb, null]]); showAside(null);
    const P = await Atlas.product().catch(e => { console.error(e); return null; });   // the product roles join ix.roles
    let roughFailed = false;
    const rg = state.resume ? await rough().catch(e => { console.error(e); roughFailed = true; return null; }) : null;
    const generic = await exploreGenericLoad();
    if (!here()) return;
    const gid = exploreGoal(), goal = gid && ix.roles[gid] ? ix.roles[gid] : null;
    // the three roles closest to the résumé: the site's own recommender over the rough read, as the intake's
    // "Recommend roles from my resume" (Launcher.recommend), the goal's role and a role of the same name left out (pmm and
    // product.pmm are both Product Marketing Manager)
    const same = id => goal && (id === goal.id || String((ix.roles[id] || {}).label).toLowerCase() === String(goal.label).toLowerCase());
    const recs = rg ? (r => [...r.near, ...r.far].sort((a, b) => b.score - a.score))(Launcher.recommend(ix, rg, {})).map(x => x.id).filter(id => ix.roles[id] && !same(id)).slice(0, 3) : [];
    const byIdOf = r => r.set === "tech" ? ix.techSkillById : r.set === "product" && P ? P.skillById : ix.skillById;
    const card = (r, o = {}) => `<article class="surface er-role${o.goal ? " er-goal" : ""}"><div class="er-role-t"><h3>${esc(r.label)}</h3>${r.blurb ? `<p class="muted">${esc(r.blurb)}</p>` : ""}${o.line ? `<p class="small er-shows">${Explore.mark("show")}<span>${esc(o.line)}</span></p>` : ""}</div>${UI.btn(ES.see, { href: `#/role/${encodeURIComponent(r.id)}`, kind: o.goal ? "primary" : null, cls: "er-see", attrs: { "aria-label": fill(ES.seeAria, { role: r.label }) } })}</article>`;
    // "You already show": only what the rough read finds with a line of work in its own words, and only with the craft rule read
    const closest = recs.map(id => { const r = ix.roles[id]; return card(r, { line: generic ? Explore.closestLine(r, r.set === "tech" ? rg.evT : rg.ev, byIdOf(r), generic) : "" }); });
    const groups = [...ix.groups].sort((a, b) => (b.nOpen || 0) - (a.nOpen || 0));
    const EX = Copy.explore;
    const fcard = g => { const names = g.roles.map(r => (ix.roles[r] || {}).label).filter(Boolean), ex = names.slice(0, 3), more = names.length - ex.length; return `<a class="fcard" href="#/field/${esc(g.id)}"><span class="t">${esc(g.label)}</span><span class="m">${esc(fill(EX.example, { names: ex.join(" · ") }))}${more > 0 ? esc(fill(more === 1 ? EX.moreRole : EX.moreRoles, { n: more })) : ""}</span><span class="n">${esc(g.nOpen == null ? EX.loading : fill(CM.nOpen, { n: fmt(g.nOpen) }))}</span></a>`; };
    // with nothing above them (no goal, no close roles) the fields start open: a closed fold would be all the page holds
    const bare = !goal && !closest.length;
    // a résumé read that failed says nothing (never "Add your résumé" to a person who has one)
    const near = closest.length ? `<section class="er-sec" id="er-closest" aria-labelledby="er-closest-h"><h2 class="er-sec-h" id="er-closest-h">${esc(ES.closest)}</h2><div class="er-cards">${closest.join("")}</div></section>`
      : !state.resume && !roughFailed ? `<p class="er-noresume">${esc(ES.noResume)} <a href="${esc(resumeHref())}">${esc(ES.addResume)}</a></p>` : "";
    page(`<div class="er-page">
      <div class="er-ask" id="er-ask">${UI.bubble(`<h1 class="msg-title er-ask-h">${esc(ES.ask)}</h1><div class="er-find"><div class="er-box" id="er-find"></div>${UI.btn(ES.look, { id: "er-look" })}</div><p class="small muted" id="er-look-note" role="status"></p><p class="small muted">${esc(ES.pickBelow)}</p>`)}</div>
      ${goal ? `<section class="er-sec" aria-labelledby="er-goal-h"><h2 class="er-sec-h" id="er-goal-h">${esc(ES.goal)}</h2>${card(goal, { goal: true })}</section>` : ""}
      ${near}
      <details class="er-fields" id="er-fields"${bare ? " open" : ""}><summary>${esc(fill(ES.browse, { n: groups.length }))}</summary><p class="small muted">${esc(ES.browseLead)} <a href="#/explore?view=map">${esc(ES.map)}</a></p><div class="fcards">${groups.map(fcard).join("")}</div></details>
    </div>`);
    const go = id => { location.hash = "#/role/" + encodeURIComponent(id); };
    const roles = await askRoles().catch(e => { console.error(e); return []; });
    if (!here() || !$("#er-find")) return;
    roleSearch($("#er-find"), { roles, picked: () => [], onPick: go, id: "er-q", placeholder: ES.placeholder, label: ES.boxLabel, none: ES.none });
    $("#er-look").onclick = () => {
      const q = ($("#er-q") || {}).value || "", h = RoleSearch.hits(roles, q, {});
      if (h.length) { go(h[0].id); return; }
      $("#er-look-note").textContent = q.trim() ? ES.none : ""; $("#er-q").focus();
    };
  }
  // the control that has the focus in the page, as a selector the next draw can find again (a level chip, a skill, an id)
  const exploreFocusKey = () => {
    const a = document.activeElement; if (!a || a === document.body || !main.contains(a)) return null;
    if (a.dataset.erLevel) return `[data-er-level="${CSS.escape(a.dataset.erLevel)}"]`;
    if (a.dataset.erSkill) return `[data-er-skill="${CSS.escape(a.dataset.erSkill)}"]`;
    return a.id ? "#" + CSS.escape(a.id) : null;
  };
  // the postings of the view that ask for a skill: counted, for a view too small for a share in words (the AI slot, which
  // stands for several skills, by its share)
  const exploreCount = slice => (id, share) => id === "__ai" ? Math.round((share || 0) * slice.length) : slice.filter(j => (j.skills || []).includes(id)).length;
  // a role's page (renderRole with the flag): the head, GradBuddy's sentence, three lists, the actions, the fold
  function renderExplore() {
    const R = state.R, role = R.role, cfg = window.CONFIG || {}, EP = Copy.explore.page;
    leaveRail(); showAside(null);
    // the old page's filters (employer, sector, country…) have no control here: a view set there is not read silently
    if (RoleFilters.active(state)) { const l = state.level; RoleFilters.reset(state, l); state.fit = null; }
    const listsOk = Explore.listsShown(R.set, cfg), generic = exploreGeneric;
    if (!generic) exploreGenericLoad().then(g => { if (g && state.R === R && exploreOn() && Routes.parseRoute(location.hash).name === "role") keepScroll(renderRole); });
    // a tech role whose lists wait (ROLE_SKILLS_PANEL_ENABLED off) reads no fit at all
    const fit = listsOk && state.resume ? fitFor() : null, slice = sliceOf(), n = slice.length, countOf = exploreCount(slice);
    const { areas, stats } = Atlas.areas(R, slice);
    const nOpen = R.set === "product" ? role.nOpen : R.jobs.filter(j => j.open).length;
    const facts = fill(EP.facts, { postings: nOpen === 1 ? EP.posting : fill(EP.postings, { n: fmt(nOpen) }), employers: role.nCompanies === 1 ? EP.employer : fill(EP.employers, { n: fmt(role.nCompanies) }) });
    const levelWord = state.level === "all" ? EP.levelAll : R.stepLabels[state.level];
    const atLevel = state.level === "all" ? "" : " · " + (n === 1 ? EP.levelPosting : fill(EP.levelPostings, { n: fmt(n) }));
    const levels = ["all", ...Atlas.STEPS].map(s => UI.chip(s === "all" ? EP.allLevels : R.stepLabels[s], { pressed: state.level === s, attrs: { "data-er-level": s } })).join("");
    const head = `<div class="er-head"><a class="er-back" href="#/explore">← ${esc(EP.back)}</a><div class="role-head"><h1 id="er-h1" tabindex="-1">${esc(role.label)}</h1>${heartHtml(role.id, { label: role.label, save: true })}</div>
      <p class="small muted heart-note" data-heart-note="${esc(role.id)}"${heartNote(role.id) ? "" : " hidden"}>${heartNote(role.id)}</p>${role.blurb ? `<p class="lead">${esc(role.blurb)}</p>` : ""}
      <p class="small muted er-facts" id="er-level">${esc(facts)} · ${esc(fill(EP.levelShown, { level: levelWord }))}${esc(atLevel)} · ${UI.linkBtn(EP.changeLevel, { id: "er-level-btn", attrs: { "aria-expanded": String(!!state.erLevels), "aria-controls": "er-levels" } })}</p>
      <div class="chips er-levels" id="er-levels" role="group" aria-label="${esc(EP.levelAria)}"${state.erLevels ? "" : " hidden"}>${levels}</div></div>`;
    // where the person stands, and the lists (a tech role's wait on ROLE_SKILLS_PANEL_ENABLED)
    const L = fit && generic ? Explore.lists(fit.r.rows, { skillById: R.skillById, generic, countOf }) : null;
    let stand = "", lists = "";
    if (listsOk && state.resume) {
      const st = Explore.standing(L ? fit : null, role.label, { build: L ? L.build : [], n });
      stand = `<div class="er-stand" id="er-stand">${UI.bubble(st.body ? `<p>${esc(st.body)}</p>` : "", { title: st.title })}</div>`;
      lists = L ? `<div class="er-lists" id="er-lists" aria-label="${esc(EP.listsAria)}" role="group">${Explore.KINDS.map(k => Explore.listCard(k, L[k])).join("")}</div><p class="small muted">${esc(EP.tapNote)}</p>`
        : `<div class="er-lists" id="er-lists" aria-busy="true">${Explore.KINDS.map(() => `<div class="surface er-list">${UI.skel("w50")}${UI.skel("w90")}${UI.skel("w70")}</div>`).join("")}</div>`;
    } else if (listsOk) {
      const most = generic ? Explore.mostAsked(R.skills, stats.share, { skillById: R.skillById, generic, countOf }) : [];
      lists = `<div class="er-lists er-one" id="er-lists">${Explore.mostCard(most, n)}</div><div class="er-ask-resume"><p>${esc(EP.askResume)}</p><div id="er-drop">${resumeForm()}</div></div>`;
    }
    // the one main action and the three beside it; the class only where Find classes opens (campusGate, as the rail)
    const classesOpen = !!window.ClassScreens && campusGate().open;
    const gc = classesOpen && fit ? gapClassesFor(fit, R, () => { if (state.R === R) keepScroll(renderRole); }) : null;
    const top = gc && gc.top && gc.top[0];
    const lead = `${esc(L && L.build.length ? EP.buildLead : EP.buildLeadRole)}${top && top.covered && top.covered.length ? " " + esc(fill(EP.classLine, { code: `${top.codes[0]} · ${top.title}`, names: join(top.covered.slice(0, 3).map(x => Network.inText(x.name))) })) : ""}`;
    const acts = [
      openOn() ? UI.btn(EP.project, { kind: "primary", href: projectHref(role.id), attrs: { "data-onward": "explore_project", "data-role": role.id } }) : "",
      classesOpen ? UI.btn(top ? EP.seeClass : EP.findClass, { href: top ? `#/classes?role=${encodeURIComponent(role.id)}&open=${encodeURIComponent(top.codes[0])}` : `#/classes?role=${encodeURIComponent(role.id)}`, attrs: { "data-onward": "explore_class", "data-role": role.id } }) : "",
      UI.btn(EP.meet, { href: `#/network?role=${encodeURIComponent(role.id)}`, attrs: { "data-onward": "explore_people", "data-role": role.id } }),
      UI.btn(EP.jobs, { href: Network.jobsHref({ role }, window.Levels ? Levels.wordOfStep(state.level) : null), attrs: { "data-onward": "role_jobs", "data-role": role.id } }),
    ].join("");
    // the old page's other ways onward, one tap away: the game, the course check, the fit screen
    const M = EP.more, more = [[`#/play/${PRACTISE}?role=${encodeURIComponent(role.id)}`, M.game], [`#/role/${encodeURIComponent(role.id)}/course`, M.course], ...(listsOk && !(frontDoorOn() && Routes.FrontGate.shut(`#/role/${encodeURIComponent(role.id)}/fit`, frontDone())) ? [[`#/role/${encodeURIComponent(role.id)}/fit`, M.fit]] : [])];
    const act = `<section class="surface er-act" id="er-act" aria-labelledby="er-act-h"><h2 id="er-act-h">${esc(EP.buildHeading)}</h2><p class="muted">${lead}</p><div class="er-acts">${acts}</div>
      <h3 class="er-more-h">${esc(M.heading)}</h3><ul class="er-more">${more.map(([h, t]) => `<li><a href="${esc(h)}">${esc(t)}</a></li>`).join("")}</ul></section>`;
    // everything the postings ask for, folded: every area, the credentials and the industries, each skill with its share
    // and, with a résumé read, its list's mark and word
    const kindOf = id => L ? Explore.stateOf((Explore.rowFor(fit.r, id, R.skillById[id]) || {}).status) : null;
    const item = s => ({ id: s.id, name: s.name, share: s.share, count: countOf(s.id, s.share), kind: kindOf(s.id) });
    const extra = cluster => R.skills.filter(s => s.cluster === cluster && stats.share(s.id) >= 0.1).map(s => item({ id: s.id, name: s.name, share: stats.share(s.id) })).sort((a, b) => b.share - a.share);
    if (state.erAllOpen == null || state.erAllFor !== role.id) { state.erAllOpen = !listsOk; state.erAllFor = role.id; }
    const all = Explore.everything([...areas.map(a => ({ label: a.label, skills: a.skills.map(item) })), { label: EP.credentials, skills: extra("credentials") }, { label: EP.industries, skills: extra("domain").filter(s => !areas.some(a => a.skills.some(x => x.id === s.id))) }], { open: state.erAllOpen, n });
    const keep = exploreFocusKey();
    page(`<div class="er-page er-role-page">${head}${stand}${lists}${act}${all}</div>`);
    if (keep) { const k = main.querySelector(keep); if (k) k.focus({ preventScroll: true }); }
    wireHearts(main);
    const fold = $("#er-all"); if (fold) fold.ontoggle = () => { state.erAllOpen = fold.open; };
    const lb = $("#er-level-btn"); if (lb) lb.onclick = () => { state.erLevels = !state.erLevels; lb.setAttribute("aria-expanded", String(state.erLevels)); $("#er-levels").hidden = !state.erLevels; if (state.erLevels) { const on = $("#er-levels [aria-pressed=\"true\"]"); if (on) on.focus(); } };
    main.querySelectorAll("[data-er-level]").forEach(b => b.onclick = () => { state.level = b.dataset.erLevel; state.fitLevel = null; state.shown = PAGE; b.focus(); keepScroll(renderRole); });
    main.querySelectorAll("[data-er-skill]").forEach(b => b.onclick = () => exploreSkill(b.dataset.erSkill, b));
    if ($("#er-drop #drop")) wireResumeForm(() => { state.fit = null; keepScroll(renderRole); });
    if (listsOk && state.resume && !fit) ensureFit();
    // a skill open in the sidebar while the page draws again (the fit arrived, a level changed): its résumé part follows
    const c = window.Sidebar && Sidebar.current();
    if (c && c.id === "er-skill") { const res = c.querySelector("#er-res"); if (res) res.innerHTML = exploreResume(c.dataset.skill); main.querySelectorAll(`[data-er-skill="${CSS.escape(c.dataset.skill)}"]`).forEach(b => b.setAttribute("aria-expanded", "true")); }
  }
  // the sidebar's "On your résumé": a tech role's waits with its lists; no résumé, the fit on its way, or what it shows
  function exploreResume(id) {
    const R = state.R; if (!R || !Explore.listsShown(R.set, window.CONFIG || {})) return "";
    if (!state.resume) return Explore.resumeHtml(null, { none: true });
    const fit = fitFor(); if (!fit) return Explore.resumeHtml(null, { reading: true });
    return Explore.resumeHtml(Explore.resumeLine(Explore.rowFor(fit.r, id, R.skillById[id])));
  }
  let skillSentencesP = null;   // web/data/skill_sentences.json, asked once and only with SKILL_MEANING_ENABLED
  function exploreSkill(id, opener) {
    const R = state.R; if (!R) return;
    const role = R.role, cfg = window.CONFIG || {}, EP = Copy.explore.page, ES = Copy.explore.skill;
    const listsOk = Explore.listsShown(R.set, cfg), s = R.skillById[id] || null;
    const fit = listsOk && state.resume ? fitFor() : null, row = fit ? Explore.rowFor(fit.r, id, s) : null;
    const kind = row ? Explore.stateOf(row.status) : null, slice = sliceOf();
    const share = row && row.w != null ? row.w : Atlas.shares(slice).share(id);
    const name = (s && s.name) || (row && (row.name || row.slotName)) || id;
    // a credential or an industry is not built by a project; a behaviour says it is a way of working
    const notBuilt = !!s && (s.cluster === "credentials" || s.kind === "credential" || s.cluster === "domain");
    const what = [kind ? EP.lists[kind] : ES.ask, s && s.kind === "behaviour" ? ES.way : null].filter(Boolean).join(" · ");
    const eyebrow = `${Explore.mark(kind)}<span>${esc(fill(ES.eyebrow, { state: what, role: role.label }))}</span>`;
    const classesOpen = !!window.ClassScreens && campusGate().open;
    const gc = classesOpen && fit ? gapClassesFor(fit, R, () => { }) : null, cls = gc && gc.byGap && (gc.byGap[id] || [])[0];
    const ways = [
      openOn() && !notBuilt ? UI.btn(ES.project, { kind: "primary", href: projectHref(role.id), attrs: { "data-onward": "explore_project", "data-role": role.id } }) : "",
      cls ? UI.btn(fill(ES.classOf, { code: cls.code }), { href: `#/classes?role=${encodeURIComponent(role.id)}&open=${encodeURIComponent(cls.code)}`, attrs: { "data-onward": "explore_class", "data-role": role.id } }) : "",
      UI.btn(ES.people, { href: `#/network?role=${encodeURIComponent(role.id)}`, attrs: { "data-onward": "explore_people", "data-role": role.id } }),
    ].join("");
    const level = state.level === "all" ? null : R.stepLabels[state.level];
    const often = Explore.oftenLine({ share, n: slice.length, k: exploreCount(slice)(id, share), role: role.label, level });
    const body = `<div id="er-meaning"></div><h3>${esc(ES.often)}</h3><p>${esc(often)}</p><div id="er-quote"></div><div id="er-res">${exploreResume(id)}</div><h3>${esc(ES.ways)}</h3><div class="er-ways">${ways}</div>`;
    const el = sideMount("er-skill", UI.sidebar({ id: "er-skill", title: name, eyebrow, body, closeLabel: ES.close, cls: "er-side" }));
    el.dataset.skill = id;
    main.querySelectorAll("[data-er-skill]").forEach(b => b.setAttribute("aria-expanded", String(b.dataset.erSkill === id)));
    sideShift(true);
    Sidebar.open(el, opener, { onClose: () => {
      sideShift(false);
      main.querySelectorAll("[data-er-skill]").forEach(b => b.setAttribute("aria-expanded", "false"));
      // the page drew again while it was open: the focus goes to the same skill's button in the new draw, else the heading
      if (!opener || !opener.isConnected) { const b = main.querySelector(`[data-er-skill="${CSS.escape(id)}"]`) || $("#er-h1"); const f = document.activeElement; if (b && b.isConnected && (!f || f === document.body || !f.isConnected || el.contains(f))) b.focus(); }
    } });
    const mine = () => Sidebar.current() === el && el.dataset.skill === id;
    // a line in a posting's own words: only from one of this role's postings and naming the skill (Explore.pickQuote)
    Promise.resolve(R.evidence(id)).then(ev => { const q = Explore.pickQuote(ev, R.jobs, STEP_TO_EV[state.level] || "early", Explore.quoteTerms(s)); const slot = el.querySelector("#er-quote"); if (q && slot && mine()) slot.innerHTML = Explore.quoteHtml(q); }).catch(console.error);
    // "What it means": only with SKILL_MEANING_ENABLED (the file is another thread's, not on main yet); a missing file or
    // skill draws nothing
    if (Explore.meaningOn(cfg)) {
      skillSentencesP ||= Atlas.fetchJson("data/skill_sentences.json").catch(() => null);
      skillSentencesP.then(f => { const t = Explore.meaningOf(f, id), slot = el.querySelector("#er-meaning"); if (t && slot && mine()) slot.innerHTML = Explore.meaningHtml(t); });
    }
  }
  // a move to another address closes the skill's panel without taking the focus back (the page it opened from is gone)
  window.addEventListener("hashchange", () => { const c = window.Sidebar && Sidebar.current(); if (c && c.id === "er-skill") Sidebar.close({ back: false }); });

  // ---------- 4. a role: the skill grid, the side panel, the postings ----------
  async function loadRole(id) {
    if (!state.ixGroups) state.ixGroups = (await Atlas.index()).groups;
    if (state.roleId !== id) { state.R = await Atlas.role(id); state.roleId = id; RoleFilters.reset(state, defaultLevel()); state.selected = null; state.query = ""; state.shown = PAGE; state.evTab = null; state.match = null; state.more = false; state.areaOpen = null; state.areaMore = new Set(); state.tab = "skills"; state.empOpen = new Set(); state.fit = null; state.gapOpen = null; state.wait = null; state.gapClasses = null; state.postingOpen = false; }
    const ix = await Atlas.index(); heldIx = ix; return ix.groups.find(x => x.id === state.R.role.group);
  }
  let heldIx = null;   // the index loadRole last read: the role page's block of ways onward reads it while it draws
  let gamesList = null;
  // The person's level (2026-12-02): you.level when they picked one (Recommended for you's chips), one of the eight
  // level ids. defaultLevel is the role page's step (entry, mid, senior, lead or all) for the role page, the fit screen,
  // Networking and the class gaps: the picked level first, then a student (a program answered) at the entry grade,
  // everyone else at every level. levelGuess adds what the résumé reads as (Launcher.levelFromResume, once the rough
  // read is in), for Recommended for you and Find jobs' Fit order: { level, from: "you" | "program" | "resume" } or null.
  const defaultLevel = () => { const l = (state.you || {}).level; return Launcher.isLevel(l) ? Launcher.STEP_OF[l] : (state.you && WHERE[state.you.where]) ? "entry" : "all"; };
  function levelGuess() {
    const y = state.you || {};
    if (Launcher.isLevel(y.level)) return { level: y.level, from: "you" };
    if (WHERE[y.where]) return { level: "associate", from: "program" };
    const l = state.resume ? Launcher.levelFromResume(state.rough) : null;
    return l ? { level: l, from: "resume" } : null;
  }
  function setLevel(l) {
    if (!Launcher.isLevel(l)) return;
    state.you = { ...(state.you || {}), level: l }; store.set("you", state.you); syncProfile();
    if (state.roleId) state.level = Launcher.STEP_OF[l];   // the role held open (role page, fit screen) at the new level too
  }
  async function roleScreen(id) {
    const g = await loadRole(id); const R = state.R;
    if (!gamesList) gamesList = await games();   // the game's title and minutes for the way in (cached, small)
    const { query } = Routes.parseRoute(location.hash);   // "#/role/fpa?tab=skills": the fit screen's link lands on the painted list
    if (["skills", "postings", "also"].includes(query.tab)) state.tab = query.tab;
    crumbs([[exploreOn() ? Copy.explore.start.crumb : Copy.explore.crumb, "#/explore"], [g.label, "#/field/" + g.id], [R.role.label, null]]);
    state.group = g;
    if (exploreOn()) await exploreGenericLoad();
    renderRole();
  }
  const DIMS = {
    level: j => state.level === "all" || Atlas.stepOf(j) === state.level,
    // visa sponsorship as the posting states it (PLAN.md v16, step 8): the chip keeps the postings that say they sponsor
    sponsor: j => !state.sponsor || j.sponsorship === "yes",
    grads: j => !state.grads || !!(j.entry || j.intern),
    employer: j => state.employer === "all" || Atlas.employerType(j) === state.employer,
    sector: j => state.sector.size === 0 || state.sector.has(j.sector),
    company: j => state.company.size === 0 || state.company.has(j.company),
    country: j => (state.country.size === 0 || state.country.has(j.country)) && (!state.remote || j.remote),
  };
  const jobsExcept = (dim, level) => state.R.jobs.filter(j => Object.entries(DIMS).every(([k, fn]) => k === dim || (k === "level" && level != null ? (level === "all" || Atlas.stepOf(j) === level) : fn(j))));
  const sliceOf = level => jobsExcept(null, level);
  // every filter but the level: what the Filters button counts and the drawer holds (RoleFilters, beside the routes)
  const activeCount = () => RoleFilters.active(state);
  const toggle = (set, v) => { set.has(v) ? set.delete(v) : set.add(v); state.shown = PAGE; };
  const keepScroll = fn => { const y = window.scrollY; fn(); window.scrollTo(0, y); };
  // the filters in the drawer show as removable chips beside the Filters button while the drawer is closed
  function activeChips(R) {
    const emp = state.employer === "all" ? [] : [[(R.employerTypes.find(e => e[0] === state.employer) || [])[1] || state.employer, 'data-emp="all"']];
    const grads = state.grads ? [[RL.grads, 'id="grads"']] : [];
    const extra = [...[...state.sector].map(v => [v, `data-sector="${esc(v)}"`]), ...[...state.company].map(v => [v, `data-company="${esc(v)}"`]), ...[...state.country].map(v => [v, `data-country="${esc(v)}"`]), ...(state.remote ? [[RL.remote, 'id="remote"']] : [])];
    return [...emp, ...grads, ...extra].map(([v, attr]) => `<button type="button" class="chip on" ${attr} aria-label="${esc(fill(RL.removeFilter, { name: v }))}">${esc(v)} <span aria-hidden="true">×</span></button>`).join("");
  }
  // The filters drawer (owner's choice R2, 2026-10-19): employers, who it is for, industry, employer name, location.
  // The level stays on the page as a segmented control. Every count reflects the other filters (owner's choice 7A).
  function drawerHtml(R, countBy) {
    const group = (label, inner) => `<div class="fgroup"><span class="lbl">${label}</span><div class="m-0 mt-1 chips">${inner}</div></div>`;
    const chipsOf = (items, set, attr, allLabel) => `${allLabel ? `<button type="button" class="chip${set.size ? "" : " on"}" data-${attr}="__all">${allLabel}</button>` : ""}${items.map(([v, n]) => `<button type="button" class="chip${set.has(v) ? " on" : ""}" data-${attr}="${esc(v)}">${esc(v)}<span class="n">${fmt(n)}</span></button>`).join("")}`;
    const empCounts = countBy(jobsExcept("employer"), Atlas.employerType), empAll = jobsExcept("employer").length;
    const emp = `<button type="button" class="chip${state.employer === "all" ? " on" : ""}" data-emp="all">${esc(CM.all)}<span class="n">${fmt(empAll)}</span></button>` + R.employerTypes.map(([id, label]) => `<button type="button" class="chip${state.employer === id ? " on" : ""}" data-emp="${id}">${esc(label)}<span class="n">${fmt(empCounts[id] || 0)}</span></button>`).join("");
    const grads = R.set !== "product" ? group(esc(RL.drawer.who), `<button type="button" class="chip${state.grads ? " on" : ""}" id="grads">${esc(RL.grads)}<span class="n">${fmt(jobsExcept("grads").filter(j => j.entry || j.intern).length)}</span></button>`) : "";
    const sec = Object.entries(countBy(jobsExcept("sector"), j => j.sector)).filter(([v]) => v && v !== "Startup (unclassified)").sort((a, b) => b[1] - a[1]).slice(0, 10);
    const cm = countBy(jobsExcept("company"), j => j.company); const q = state.companyQuery.trim().toLowerCase();
    const picked = [...state.company].map(v => [v, cm[v] || 0]);
    const options = q ? Object.entries(cm).filter(([c]) => c.toLowerCase().includes(q) && !state.company.has(c)).sort((a, b) => b[1] - a[1]).slice(0, 12) : [];
    const cn = Object.entries(countBy(jobsExcept("country"), j => j.country)).filter(([v]) => v).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const remoteN = jobsExcept("country").filter(j => j.remote && (state.country.size === 0 || state.country.has(j.country))).length;
    const remote = `<button type="button" class="chip${state.remote ? " on" : ""}" id="remote">${esc(RL.remote)}<span class="n">${fmt(remoteN)}</span></button>`;
    const D = RL.drawer;
    return `<div class="drawer-back" id="drawer-back"></div><div class="drawer" role="dialog" aria-label="${esc(RL.filters)}" id="drawer">
      <div class="drawer-h"><h2>${esc(RL.filters)}</h2>${UI.close(CM.close, { id: "drawer-close" })}</div>
      ${group(esc(D.employers), emp)}${grads}
      ${group(esc(D.industry), chipsOf(sec, state.sector, "sector", esc(D.allIndustries)))}
      ${POSTINGS ? `<div class="fgroup"><span class="lbl">${esc(D.employer)}</span><input type="search" id="company-q" placeholder="${esc(D.employerName)}" aria-label="${esc(D.employerName)}" value="${esc(state.companyQuery)}" autocomplete="off"><div class="m-0 mt-1 chips">${picked.map(([v, n]) => `<button type="button" class="chip on" data-company="${esc(v)}">${esc(v)}<span class="n">${fmt(n)}</span></button>`).join("")}${options.map(([v, n]) => `<button type="button" class="chip" data-company="${esc(v)}">${esc(v)}<span class="n">${fmt(n)}</span></button>`).join("")}${!picked.length && !q ? `<span class="small muted">${esc(D.typeName)}</span>` : ""}</div></div>` : ""}
      ${R.country ? group(esc(D.location), `<span class="small muted">${esc(fill(D.countryOnly, { country: R.country }))}</span>${remote}`) : group(esc(D.location), chipsOf(cn, state.country, "country", esc(D.anywhere)) + remote)}
      <div class="row between drawer-f">${RoleFilters.changed(state, defaultLevel()) ? `<button type="button" class="btn quiet" id="reset-filters">${esc(CM.resetFilters)}</button>` : "<span></span>"}<button type="button" class="btn primary" id="drawer-done">${esc(CM.done)}</button></div>
    </div>`;
  }
  // The skills a role asks for, by area (owner's choice R3, 2026-10-19): one panel per skill area, the skills most
  // postings ask for open in it, the rest behind "more"; every panel starts closed (owner's feedback 2026-11-01). "Expand
  // all" opens every panel and every fold, which lays the whole list out ranked; "Collapse all" takes it back.
  const RL = Copy.role, TIER_LABEL = RL.tiers;
  // the fit's two states as the skill map draws them (owner's feedback 2026-11-01): a green dot for a skill on the
  // resume, a blue one for a gap; the legend, the role's rows and the fit screen's rows share it
  const fitDot = k => k === "have" || k === "gap" ? `<i class="sw ${k === "have" ? "have" : "todo"}" aria-hidden="true"></i>` : "";
  function skillRow(R, s, n, m) {
    const on = state.selected && state.selected.kind === "skill" && state.selected.id === s.id;
    const paint = m ? (m.matched.has(s.id) ? " have" : m.presumed.has(s.id) ? "" : m.required.has(s.id) ? " gap" : "") : "";
    const marks = (s.defining ? `<span class="mark" data-measure="${esc(RL.defining)}">◆</span>` : "") + (s.grows ? `<span class="mark" data-measure="${esc(RL.grows)}">↗</span>` : "");
    const known = state.known && state.known.has(s.id) ? `<span class="known" data-measure="${esc(RL.known)}">✓</span>` : "";
    const through = s.carriers && s.carriers.length ? `<span class="m">${esc(fill(RL.through, { names: s.carriers.slice(0, 2).map(k => (R.skillById[k] || { name: k }).name).join(", ") }))}${s.carriersFallback ? " " + esc(RL.inField) : ""}</span>` : "";
    return `<button type="button" class="srow${on ? " on" : ""}${paint}" data-skill="${esc(s.id)}"><span class="nm">${fitDot(paint.trim())}${esc(s.name)}${marks}${known}${s.area ? `<span class="m">${esc(s.area)}</span>` : through}</span><span class="bar" data-measure="${esc(fill(RL.barMeasure, { share: pct(s.share), n: fmt(n), name: s.name }))}"><i style="width:${Math.round(s.share * 100)}%"></i></span></button>`;
  }
  function areaPanel(R, a, n, m, flat) {
    const core = a.skills.filter(s => s.tier === 0), first = core.length && !flat ? core : a.skills, folded = core.length && !flat ? a.skills.filter(s => s.tier > 0) : [];
    const more = state.areaMore.has(a.cluster);
    const rowsOf = (list, labelled) => { let last = -1, h = ""; for (const s of list) { if (labelled && s.tier !== last) { h += `<span class="tierlab">${TIER_LABEL[s.tier]}</span>`; last = s.tier; } h += skillRow(R, s, n, m); } return h; };
    const fold = folded.length ? (more ? rowsOf(folded, true) + `<button type="button" class="linkish link more" data-more="${esc(a.cluster)}">${esc(RL.showFewer)}</button>` : `<button type="button" class="linkish link more" data-more="${esc(a.cluster)}">${esc(fill(RL.showMoreFewer, { n: folded.length }))}</button>`) : "";
    const n2 = a.behaviours ? `<span class="n">${esc(waysLine(a.skills))}</span>` : `<span class="n">${esc(fill(a.skills.length === 1 ? RL.skill : RL.skills, { n: fmt(a.skills.length) }))}</span>`;
    return `<details class="areabox${a.behaviours ? " behaviours" : ""}" data-area="${esc(a.cluster)}"${flat || state.areaOpen.has(a.cluster) ? " open" : ""}><summary><span class="t">${esc(a.label)}</span>${n2}</summary><div class="srows">${rowsOf(first, flat || !core.length)}${fold}</div></details>`;
  }
  // the "How you work" row's summary (2026-11-06: two short sentences, from Copy.role.ways): the three ways of working
  // most postings in this view ask for, with their shares
  const waysLine = list => fill(RL.ways, { list: list.slice(0, 3).map(s => `${s.name.toLowerCase()} ${pct(s.share)}`).join(", ") + (list.length > 3 ? ", …" : "") });
  // the whole list laid out, painted: the course screen shows what a syllabus covers on it
  function flatSkills(R, slice, m) { const { areas, stats } = Atlas.areas(R, slice); return areas.length ? `<div class="areas">${areas.map(a => areaPanel(R, a, stats.n, m, true)).join("")}</div>` : `<p class="notice">${esc(RL.noMatch)}</p>`; }
  // the game a role's "Practise" opens (PLAN.md v12, entry points): Know the role
  const PRACTISE = "know-the-role";
  // the lead says what the data says: what sets the role apart, what leads the asks, which tools (owner's choice X1)
  function roleLead(areas) {
    const core = areas.flatMap(a => a.skills).filter(s => s.tier === 0).sort((a, b) => b.share - a.share);
    if (!core.length) return RL.fewMatch;
    const def = core.filter(s => s.defining).slice(0, 2), top = core.filter(s => !s.defining && s.kind !== "behaviour" && s.cluster !== "tools" && s.cluster !== "domain").slice(0, 3), tools = core.filter(s => s.cluster === "tools").slice(0, 2);
    const names = xs => join(xs.map(s => s.name.replace(/\s*\(.*?\)/g, "")));   // "Office suite (Excel, …)" reads as "Office suite" here
    const parts = [def.length ? fill(def.length === 1 ? RL.apartOne : RL.apart, { names: names(def) }) : "", top.length ? fill(RL.leadAsks, { names: names(top) }) : "", tools.length ? fill(tools.length === 1 ? RL.tool : RL.tools, { names: names(tools) }) : ""].filter(Boolean);
    return cap(parts.join("; ")) + ".";
  }
  const allExpanded = areas => areas.every(a => state.areaOpen.has(a.cluster) && (state.areaMore.has(a.cluster) || !a.skills.some(s => s.tier > 0) || !a.skills.some(s => s.tier === 0)));
  function renderRole() {
    if (exploreOn()) return renderExplore();   // Explore roles, redesigned (EXPLORE_ROLES_ENABLED): the same fit, arranged
    const R = state.R, role = R.role, slice = sliceOf();
    const { areas, stats } = Atlas.areas(R, slice);
    // the first area starts open, the rest closed; the person opens what they want, or "Expand all" (owner's feedback
    // 2026-11-01: closed; the audit of 2026-12-02, finding 16: a first view of headings alone, so the first opens)
    if (state.areaOpen == null) state.areaOpen = new Set(areas.length ? [areas[0].cluster] : []);
    const open = slice.filter(j => j.open);
    const nClosed = R.jobs.length - R.jobs.filter(j => j.open).length;
    const countBy = (jobs, fn) => { const m = {}; for (const j of jobs) { const k = fn(j); if (k != null) m[k] = (m[k] || 0) + 1; } return m; };
    const employers = esc(fill(role.nCompanies === 1 ? RL.employer : RL.employers, { n: fmt(role.nCompanies) }));
    // the count is a link to Browse jobs with this role picked (the audit of 2026-12-02, finding 10; cta role_jobs),
    // at the level step on screen as Find jobs words it (Levels.wordOfStep: lead and all carry no level)
    const toJobs = text => `<a href="${esc(Network.jobsHref({ role }, window.Levels ? Levels.wordOfStep(state.level) : null))}" data-onward="role_jobs" data-role="${esc(role.id)}" title="${esc(RL.jobsLink)}">${esc(text)}</a>`;
    const facts = R.set === "product" ? `<span data-measure="${esc(fill(RL.openUSMeasure, { n: fmt(role.nOpen), world: fmt(role.nWorld) }))}">${toJobs(fill(RL.openUS, { n: fmt(role.nOpen) }))}</span> · ${employers}` : `<span data-measure="${esc(fill(RL.openMeasure, { n: fmt(open.length), closed: nClosed ? fill(RL.closedMeasure, { n: fmt(nClosed) }) : "" }))}">${toJobs(fill(RL.open, { n: fmt(R.jobs.filter(j => j.open).length) }))}</span> · ${employers}`;
    const lead = roleLead(areas);
    // the Know-your-role record (PLAN.md v12, decision 4): the asks the player got right in a game, as ✓ on the list
    // and as a card beside the action row
    const GS = window.GameShell, asks = GS ? GS.record.asksOf({ roles: { [role.id]: role }, M: { skills: R.skills } }, { G: { skills: R.skills } }, role.id) : [];
    state.known = new Set(GS ? GS.record.knowledge(role.id, asks).known : []);
    // with no game record yet, the card is one line into the game (2026-11-06: a new visitor found no way in)
    const game = (gamesList || []).find(x => x.slug === PRACTISE);
    const know = GS ? GS.knowCard({ roleId: role.id, label: role.label, asks, nameOf: id => (R.skillById[id] || { name: id }).name, practise: ids => `#/play/${PRACTISE}?role=${encodeURIComponent(role.id)}&skills=${encodeURIComponent(ids.slice(0, 8).join(","))}`,
      first: game ? { href: `#/play/${PRACTISE}?role=${encodeURIComponent(role.id)}`, text: fill(RL.tryGame, { title: game.title, minutes: game.minutes }) } : null }) : "";
    // the fit paints the list whenever one is read for this view (no toggle: owner's decision 2026-10-24)
    const fit = fitFor(), m = fit ? state.match : null;
    const nAct = activeCount();
    const seg = `<div class="seg" role="group" aria-label="${esc(RL.levelAria)}"><button type="button" class="${state.level === "all" ? "on" : ""}" aria-pressed="${state.level === "all"}" data-level="all">${esc(RL.allLevels)}</button>${Atlas.STEPS.map(s => `<button type="button" class="${state.level === s ? "on" : ""}" aria-pressed="${state.level === s}" data-level="${s}">${esc(R.stepLabels[s])}</button>`).join("")}</div>`;
    // "Says it sponsors" (PLAN.md v16, step 8): postings that say they sponsor a visa; shown once the data carries the fact
    const hasSponsorship = R.jobs.some(j => j.sponsorship != null);
    const nSponsor = hasSponsorship ? jobsExcept("sponsor").filter(j => j.sponsorship === "yes").length : 0;
    const sponsorChip = hasSponsorship ? `<button type="button" class="chip${state.sponsor ? " on" : ""}" id="sponsor-chip" aria-pressed="${state.sponsor}" data-measure="${esc(fill(RL.sponsorsMeasure, { n: fmt(nSponsor), m: fmt(jobsExcept("sponsor").length), no: R.jobs.some(j => j.sponsorship === "no") ? fill(RL.sponsorsNo, { n: fmt(jobsExcept("sponsor").filter(j => j.sponsorship === "no").length) }) : "" }))}">${esc(RL.sponsors)}<span class="n">${fmt(nSponsor)}</span></button>` : "";
    const filters = `<div class="filters">${seg}${sponsorChip}<button type="button" class="btn sm filters-btn${nAct ? " on" : ""}" id="more-filters" aria-expanded="${state.more}">${esc(RL.filters)}${nAct ? `<span class="n">${nAct}</span>` : ""}</button>${!state.more ? activeChips(R) : ""}</div>${state.more ? drawerHtml(R, countBy) : ""}`;
    const expanded = allExpanded(areas);
    // the list's number beside the facts' open US count says what it counts (2026-11-06): the product set's open
    // postings worldwide (unless a country is picked), the business set's postings of the year, open and closed
    const inView = stats.n === 1 ? RL.oneInView : fill(R.set === "product" ? (state.country.size ? RL.inView : RL.inViewWorld) : nClosed ? RL.inViewYear : RL.inView, { n: fmt(stats.n) });
    const listHead = `<div class="listhead"><h2>${esc(RL.listHeading)} ${tip(RL.listTip)}</h2><span class="small muted">${esc(inView)}</span>${areas.length ? `<button type="button" class="linkish link" id="expand-all">${esc(expanded ? RL.collapseAll : RL.expandAll)}</button>` : ""}</div>`;
    const skillList = areas.length ? `<div class="areas">${areas.map(a => areaPanel(R, a, stats.n, m)).join("")}</div>` : `<p class="notice">${esc(RL.noMatch)}</p>`;

    const creds = R.skills.filter(s => s.cluster === "credentials" && stats.share(s.id) >= 0.1).map(s => ({ s, v: stats.share(s.id) })).sort((a, b) => b.v - a.v).slice(0, 6);
    const doms = R.skills.filter(s => s.cluster === "domain" && stats.share(s.id) >= 0.1).map(s => ({ s, v: stats.share(s.id) })).sort((a, b) => b.v - a.v).slice(0, 6);
    const credChip = x => `<span class="tag" data-measure="${esc(fill(RL.credMeasure, { share: pct(x.v), n: fmt(stats.n), name: x.s.name }))}">${esc(x.s.name)}</span>`;
    let summary = "";
    if (creds.length) { const w = inWords(creds[0].v), more = creds.slice(1, 3); summary = `${fill(esc(/posting$/.test(w) ? RL.credAskOne : RL.credAsk), { words: cap(esc(w)), name: low(esc(creds[0].s.name)) })}${more.length ? fill(esc(RL.credMore), { names: join(more.map(x => low(esc(x.s.name)))) }) : ""}.`; }
    if (doms.length) summary += " " + fill(esc(RL.industries), { names: join(doms.slice(0, 3).map(x => esc(x.s.name))) });
    const also = (creds.length || doms.length) ? `<p class="mt-3-5 lead">${summary}</p>${creds.length ? `<h3>${esc(RL.credentials)}</h3><div class="tags">${creds.map(credChip).join("")}</div>` : ""}${doms.length ? `<h3>${esc(RL.industriesHeading)}</h3><div class="tags">${doms.map(credChip).join("")}</div>` : ""}` : "";
    // postings (owner's choice R6): open only, grouped by employer; employers hiring graduates and interns first
    // (MBA set), then the employers with the most postings. One posting stands alone; several fold under the employer.
    const q = state.query.trim().toLowerCase();
    const rank = j => j.entry === "mba" ? 0 : j.intern ? 1 : (j.entry === "pre_mba" || j.entry === "grad") ? 2 : 3;
    const list = open.filter(j => !q || (j.company + " " + j.title + " " + (j.location || "")).toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
    const byEmp = new Map(); for (const j of list) { const e = byEmp.get(j.company) || { company: j.company, jobs: [], rank: 9 }; e.jobs.push(j); e.rank = Math.min(e.rank, rank(j)); byEmp.set(j.company, e); }
    const emps = [...byEmp.values()].sort((a, b) => a.rank - b.rank || b.jobs.length - a.jobs.length || a.company.localeCompare(b.company));
    const shownEmps = emps.slice(0, state.shown);
    const who = j => esc(j.intern ? RL.internship : j.entry === "mba" ? RL.forMBA : (j.entry === "pre_mba" || j.entry === "grad") ? RL.forGrads : "");
    const jobRow = (j, withCompany) => `<button type="button" class="r${state.selected && state.selected.kind === "posting" && state.selected.id === j.id ? " on" : ""}" data-job="${j.id}"><span class="t">${esc(j.title)}</span><span class="n">${esc(levelLabel(R, j))}</span><span class="m">${withCompany ? esc(j.company) + (j.location ? " · " : "") : ""}${j.location ? esc(j.location) : ""}${who(j)}</span></button>`;
    const empBox = e => e.jobs.length === 1 ? jobRow(e.jobs[0], true) : `<details class="empbox" data-emp-open="${esc(e.company)}"${state.empOpen.has(e.company) ? " open" : ""}><summary><span class="t">${esc(e.company)}</span><span class="n">${esc(fill(e.jobs.length === 1 ? Copy.jobs.posting : Copy.jobs.postings, { n: fmt(e.jobs.length) }))}</span><span class="m">${esc(e.jobs[0].title)}${e.jobs[0].location ? " · " + esc(e.jobs[0].location) : ""}${who(e.jobs[0])}${e.jobs.length > 1 ? " · …" : ""}</span></summary><div class="list">${e.jobs.map(j => jobRow(j, false)).join("")}</div></details>`;
    const postings = `<input type="search" id="q" placeholder="${esc(RL.searchPostings)}" aria-label="${esc(RL.searchAria)}" value="${esc(state.query)}" autocomplete="off">
      <div class="list" id="postings">${shownEmps.map(empBox).join("") || `<p class="py-2-5 small muted">${esc(RL.noOpenMatch)}</p>`}</div>
      <p class="mt-2 small muted">${esc(fill(RL.postingsFoot, { employers: fill(emps.length === 1 ? RL.employer : RL.employers, { n: fmt(emps.length) }), postings: fill(list.length === 1 ? RL.openPosting : RL.openPostings, { n: fmt(list.length) }), grads: R.set === "mba" ? RL.gradsFirst : "" }))} ${emps.length > shownEmps.length ? `<button type="button" class="linkish link" id="more">${esc(fill(RL.showMoreEmployers, { n: fmt(Math.min(20, emps.length - shownEmps.length)) }))}</button>` : ""}</p>`;
    const TABS = [["skills", RL.tabs.skills, null], ...(POSTINGS ? [["postings", RL.tabs.postings, open.length]] : []), ...(also ? [["also", RL.tabs.also, null]] : [])];
    if (!TABS.some(t => t[0] === state.tab)) state.tab = "skills";
    const tabs = `<div class="tabs" role="tablist">${TABS.map(([k, l, n]) => `<button type="button" role="tab" class="${state.tab === k ? "on" : ""}" aria-selected="${state.tab === k}" data-tab="${k}">${esc(l)}${n != null ? `<span class="n">${fmt(n)}</span>` : ""}</button>`).join("")}</div>`;
    const body = state.tab === "postings" ? postings : state.tab === "also" ? also : listHead + skillList;
    // the title, one sentence on what the job is (web/data/role_blurbs.json), the facts (open postings and employers
    // alone since 2026-11-01: the country and the entry grade went), the data's lead sentence
    page(`<div class="role-head"><h1>${esc(role.label)}</h1>${heartHtml(role.id, { label: role.label, save: true })}</div><p class="facts">${facts}</p>
      <p class="small muted heart-note" data-heart-note="${esc(role.id)}"${heartNote(role.id) ? "" : " hidden"}>${heartNote(role.id)}</p>
      <p class="lead">${role.blurb ? esc(role.blurb) + " " : ""}${lead}</p>${know}
      ${jobsFirstOn() && heldIx ? nextBlock({ R, fit, job: null, C: netCtxOf(heldIx, R) }) : ""}
      ${filters}${tabs}${body}`);
    wireHearts(main);
    main.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { state.tab = b.dataset.tab; keepScroll(renderRole); });
    main.querySelectorAll("details.empbox").forEach(d => d.ontoggle = () => { d.open ? state.empOpen.add(d.dataset.empOpen) : state.empOpen.delete(d.dataset.empOpen); });
    main.querySelectorAll("[data-level]").forEach(b => b.onclick = () => { state.level = b.dataset.level; state.fitLevel = null; state.shown = PAGE; keepScroll(renderRole); });
    main.querySelectorAll("[data-emp]").forEach(b => b.onclick = () => { state.employer = b.dataset.emp; state.shown = PAGE; keepScroll(renderRole); });
    $("#more-filters").onclick = () => { state.more = !state.more; keepScroll(renderRole); };
    const closeDrawer = () => { state.more = false; keepScroll(renderRole); };
    for (const id of ["#drawer-close", "#drawer-back", "#drawer-done"]) { const el = $(id); if (el) el.onclick = closeDrawer; }
    main.querySelectorAll("details.areabox").forEach(d => d.ontoggle = () => { d.open ? state.areaOpen.add(d.dataset.area) : state.areaOpen.delete(d.dataset.area); const b = $("#expand-all"); if (b) b.textContent = allExpanded(areas) ? RL.collapseAll : RL.expandAll; });
    main.querySelectorAll("[data-more]").forEach(b => b.onclick = () => { toggle(state.areaMore, b.dataset.more); keepScroll(renderRole); });
    main.querySelectorAll("details[data-k]").forEach(d => d.ontoggle = () => { d.open ? state.open.add(d.dataset.k) : state.open.delete(d.dataset.k); });
    const xa = $("#expand-all"); if (xa) xa.onclick = () => { const all = allExpanded(areas); state.areaOpen = new Set(all ? [] : areas.map(a => a.cluster)); state.areaMore = new Set(all ? [] : areas.map(a => a.cluster)); keepScroll(renderRole); };
    const gr = $("#grads"); if (gr) gr.onclick = () => { state.grads = !state.grads; state.shown = PAGE; keepScroll(renderRole); };
    const sp = $("#sponsor-chip"); if (sp) sp.onclick = () => { state.sponsor = !state.sponsor; state.shown = PAGE; keepScroll(renderRole); };
    main.querySelectorAll("[data-sector]").forEach(b => b.onclick = () => { b.dataset.sector === "__all" ? state.sector.clear() : toggle(state.sector, b.dataset.sector); keepScroll(renderRole); });
    main.querySelectorAll("[data-country]").forEach(b => b.onclick = () => { b.dataset.country === "__all" ? state.country.clear() : toggle(state.country, b.dataset.country); keepScroll(renderRole); });
    main.querySelectorAll("[data-company]").forEach(b => b.onclick = () => { toggle(state.company, b.dataset.company); state.companyQuery = ""; keepScroll(renderRole); });
    const rem = $("#remote"); if (rem) rem.onclick = () => { state.remote = !state.remote; keepScroll(renderRole); };
    const rst = $("#reset-filters"); if (rst) rst.onclick = () => { RoleFilters.reset(state, defaultLevel()); state.shown = PAGE; keepScroll(renderRole); };
    const cq = $("#company-q"); if (cq) cq.oninput = () => { state.companyQuery = cq.value; keepScroll(renderRole); const el = $("#company-q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
    main.querySelectorAll("[data-skill]").forEach(b => b.onclick = () => select({ kind: "skill", id: b.dataset.skill }));
    main.querySelectorAll("[data-job]").forEach(b => b.onclick = () => select({ kind: "posting", id: Number(b.dataset.job) }));
    const qi = $("#q"); if (qi) qi.oninput = () => { state.query = qi.value; state.shown = PAGE; const y = window.scrollY; renderRole(); window.scrollTo(0, y); $("#q").focus(); $("#q").setSelectionRange(qi.value.length, qi.value.length); };
    const more = $("#more"); if (more) more.onclick = () => { state.shown += 20; const y = window.scrollY; renderRole(); window.scrollTo(0, y); };
    showRail(() => railHtml(R, fitFor()));
    renderAside();
    if (state.resume && !fit) ensureFit();
  }
  function levelLabel(R, j) { const lad = R.ladders && R.ladders[j.ladder]; return (lad && lad.levels[j.level]) || R.levelLabels[j.level] || j.level; }

  function select(sel, onFit) {
    const same = state.selected && sel && state.selected.kind === sel.kind && state.selected.id === sel.id;
    state.selected = same ? null : sel; state.cardMore = false;
    const y = window.scrollY;
    if (onFit || Routes.parseRoute(location.hash).name === "fit") { main.querySelectorAll("[data-skill]").forEach(b => b.classList.toggle("on", !!(state.selected && b.dataset.skill === state.selected.id && b.classList.contains("skill")))); renderAside(); }
    else renderRole();
    window.scrollTo(0, y);
  }

  // ---------- the side panel ----------
  function renderAside() {
    const R = state.R, sel = state.selected;
    if (!sel) { showAside(null); return; }   // nothing selected: no panel, or the rail's own content (owner's choice R8, 2026-10-19)
    // over the rail a card gets "← Back" instead of ×
    const over = html => railBase ? `<button type="button" class="close back" aria-label="${esc(Copy.games.back)}">${esc(CM.back)}</button>` + html.replace(`${UI.close(CM.close)}`, "") : html;
    if (sel.kind === "posting") { showAside(over(postingCard(R, R.jobs.find(j => j.id === sel.id)))); wire(); return; }
    const ev = evCache[sel.id];
    showAside(over(skillCard(R, R.skillById[sel.id], sliceOf(), ev))); wire();
    // evidence sentences come from a separate file for the MBA set: draw the card again when they arrive
    if (!ev) R.evidence(sel.id).then(e => { evCache[sel.id] = e || {}; if (state.selected === sel) { const y = aside.scrollTop; renderAside(); aside.scrollTop = y; } }).catch(console.error);
  }
  const evCache = {};
  const redrawCard = () => { const y = aside.scrollTop; renderAside(); aside.scrollTop = y; };
  function wire() {
    aside.querySelector(".close").onclick = () => select(null);
    aside.querySelectorAll("[data-skill]").forEach(b => b.onclick = () => select({ kind: "skill", id: b.dataset.skill }));
    aside.querySelectorAll("[data-job]").forEach(b => b.onclick = () => select({ kind: "posting", id: Number(b.dataset.job) }));
    aside.querySelectorAll("[data-ev]").forEach(b => b.onclick = () => { state.evTab = b.dataset.ev; redrawCard(); });
    aside.querySelectorAll("[data-ctab]").forEach(b => b.onclick = () => { state.cardTab = state.cardTab === b.dataset.ctab ? null : b.dataset.ctab; redrawCard(); });
    const cm = aside.querySelector("#card-more"); if (cm) cm.onclick = () => { state.cardMore = !state.cardMore; redrawCard(); };
    aside.querySelectorAll("details[data-k]").forEach(d => d.ontoggle = () => { d.open ? state.open.add(d.dataset.k) : state.open.delete(d.dataset.k); });
  }
  const disc = (k, label, inner) => `<details class="disc" data-k="${k}"${state.open.has(k) ? " open" : ""}><summary>${label}</summary><div class="disc-body">${inner}</div></details>`;
  const quoteHtml = q => `<blockquote class="quote">“${esc(q.text.length > 260 ? q.text.slice(0, 257) + "…" : q.text)}”<span class="src">${esc(q.company)} · ${POSTINGS ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.title)}</a>` : esc(q.title)}</span></blockquote>`;
  const evGroup = ev => { const groups = EV_GROUPS.filter(([k]) => (ev[k] || []).length); if (!groups.length) return null; const want = state.evTab || STEP_TO_EV[state.level] || "early"; return groups.some(([k]) => k === want) ? want : groups[0][0]; };
  function firstQuote(ev) {
    if (!ev) return `<p class="small muted">${esc(RL.loadingQuote)}</p>`;
    const g = evGroup(ev); return g ? quoteHtml(ev[g][0]) : "";
  }
  function evidenceHtml(ev) {
    if (!ev) return `<p class="small muted">${esc(RL.loadingQuotes)}</p>`;
    const groups = EV_GROUPS.filter(([k]) => (ev[k] || []).length);
    if (!groups.length) return `<p class="small muted">${esc(RL.noQuotes)}</p>`;
    const tab = evGroup(ev);
    return `<div class="evtabs">${groups.map(([k, lab]) => `<button type="button" class="chip${tab === k ? " on" : ""}" data-ev="${k}">${esc(lab)}</button>`).join("")}</div>` +
      ev[tab].slice(0, 3).map(quoteHtml).join("");
  }
  // A skill's ladder is flat ({associate, mid, senior, lead}: product skills) or keyed by industry ladder
  // ({corporate: {...}, bank: {...}}: MBA skills, rungs the postings do not support are absent). The card shows the
  // role's own industry; when that one is not written, another industry's, named as such.
  const LADDER_ORDER = ["corporate", "bank", "consulting"];
  function ladderHtml(R, s, here) {
    const L = s.ladder;
    if (!L) return `<p class="small muted">${esc(RL.noLadder)}</p>`;
    const flat = LADDER_KEYS.some(([k]) => typeof L[k] === "string");
    const ind = flat ? null : L[R.role.ladder] ? R.role.ladder : LADDER_ORDER.find(k => L[k]) || Object.keys(L)[0];
    const rungs = flat ? L : L[ind];
    const lv = (ind && R.ladders && R.ladders[ind] && R.ladders[ind].levels) || {};
    const rows = LADDER_KEYS.filter(([k]) => flat || rungs[k]).map(([k, lab]) => `<span class="lv${here === k ? " here" : ""}">${esc(lv[k] || lab)}</span><span>${esc(rungs[k] || "")}</span>`).join("");
    const name = k => (((R.ladders || {})[k] || {}).label || k).toLowerCase();
    const other = ind && ind !== R.role.ladder ? `<p class="small muted">${esc(fill(RL.otherLadder, { other: name(ind), own: name(R.role.ladder) }))}</p>` : "";
    return other + `<div class="ladder">${rows}</div>`;
  }
  // The skill card (owner's choice R7, 2026-10-19): the first fold is the definition, one line of share in words,
  // the three biggest sub-skills and one quote, under 100 words. The rest sits behind four tabs in the same order
  // on every card: In postings · By level · Build it · Related. No tab is open until one is clicked.
  const CTABS = Object.entries(Copy.role.cardTabs);
  function skillCard(R, s, slice, ev) {
    const st = Atlas.shares(slice), ss = Atlas.subShares(slice, s.id);
    const subsMeta = (s.subskills || (R.subs[s.id] || []).map(x => ({ id: x.id, name: x.name, example: "" }))).map(sub => ({ ...sub, v: ss.share(sub.id) })).sort((a, b) => b.v - a.v);
    const m = state.match && state.match.roleId === R.role.id ? state.match : null;
    const subRow = (sub, withEx) => `<div class="sub${m ? (m.subs.has(sub.id) ? " have" : m.required.has(s.id) && !m.presumed.has(s.id) ? " miss" : "") : ""}"><span class="nm">${esc(sub.name)}</span><span class="pct" data-measure="${esc(fill(RL.subMeasure, { share: pct(sub.v), skill: s.name }))}">${pct(sub.v)}</span>${withEx && sub.example ? `<span class="ex">${esc(sub.example)}</span>` : ""}</div>`;
    const rest = subsMeta.slice(3);
    const subs = subsMeta.length ? `<h3>${esc(RL.mostlyMeans)}</h3><div class="subs">${(state.cardMore ? subsMeta : subsMeta.slice(0, 3)).map(sub => subRow(sub, state.cardMore)).join("")}</div>${rest.length ? `<button type="button" class="linkish link more" id="card-more">${esc(state.cardMore ? RL.showFewer : fill(RL.showMore, { n: rest.length }))}</button>` : ""}` : "";
    const w = inWords(st.share(s.id));
    const share = `<p class="small">${esc(fill(/posting$/.test(w) ? RL.shareLineOne : RL.shareLine, { words: cap(w) }))} ${tip(fill(RL.shareTip, { share: pct(st.share(s.id)), n: fmt(st.n), skill: s.name, all: pct(s.share), set: R.set === "mba" ? RL.allMBA : R.set === "tech" ? RL.allTech : RL.allProduct }))}</p>`;
    const here = state.level === "all" ? null : { entry: "associate", mid: "mid", senior: "senior", lead: "lead" }[state.level];
    const ladder = ladderHtml(R, s, here);
    const bs = buildSteps(s, R.role.ladder, true), ladName = k => (((R.ladders || {})[k] || {}).label || k).toLowerCase();
    const build = bs.steps.length ? (bs.ind && bs.ind !== R.role.ladder ? `<p class="small muted">${esc(fill(RL.otherLadder, { other: ladName(bs.ind), own: ladName(R.role.ladder) }))}</p>` : "") + `<ul class="plain">${bs.steps.map(b => `<li>${stepHtml(b)}</li>`).join("")}</ul>` : `<p class="small muted">${esc(R.role.ladder === "consulting" && s.build && !Array.isArray(s.build) ? RL.consultingHold : RL.noBuild)}</p>`;
    // What the skill means here and how it is shown (PLAN.md v14, decisions 3 and 6): the field entry's reading when the
    // role's field has one, else one sentence from the evidence file; a behaviour or a practice names the carriers the
    // role's postings pick. Every sentence comes from the data through web/evidence_text.js; `signals` left the card.
    const T = textOf(R.kinds), field = R.role.group, fieldLabel = (g => (g && g.label) || field)((state.ixGroups || []).find(x => x.id === field));
    const keys = Atlas.fieldKeys(R), hasOverride = !!(s.fields && s.fields[keys[0]]);   // the role's own reading, when its field's does not fit it
    const reads = T.reads(s, keys), kindLabel = ((R.kinds || {})[s.kind] || {}).label || "";
    const cs = s.kind === "behaviour" || s.kind === "practice" ? Atlas.carriers(R, slice, s.id) : null;
    const carrierTags = cs && cs.ids.length ? `<p class="m-0 mt-2 small">${esc(RL.shownThrough)}${cs.fallback ? ` <span class="subtle">${esc(fill(RL.inFieldNamed, { field: fieldLabel.toLowerCase() }))}</span>` : ""}: <span class="tags inline">${cs.ids.map(k => `<button type="button" class="tag" data-skill="${esc(k)}">${esc(R.skillById[k].name)}</button>`).join("")}</span></p>` : "";
    const means = `${reads ? `<p class="small reads"><b>${esc(hasOverride ? fill(RL.forRole, { role: R.role.label }) : fill(RL.inFieldLabel, { field: fieldLabel.toLowerCase() }))}:</b> ${esc(reads)}</p>` : `<p class="small muted">${esc(T.summary(s))}</p>`}${carrierTags}`;
    const lineHere = T.line(s, keys);
    const showIt = `<p class="m-0 mt-2-5 small"><b>${esc(T.how(s.kind || "method"))}</b></p>${s.kind !== "behaviour" ? `<p class="small">${esc(fill(RL.lineShows, { where: lineHere.source === "field" ? (lineHere.role ? fill(RL.lineForRole, { role: R.role.label }) : fill(RL.lineInField, { field: fieldLabel.toLowerCase() })) : "" }))} <em>“${esc(lineHere.text)}”</em></p>` : cs && cs.ids.length ? `<p class="small">${esc(fill(RL.lineCarries, { names: R.skillById[cs.ids[0]].name + (cs.ids[1] ? RL.or + R.skillById[cs.ids[1]].name : "") }))} <em>“${esc(lineHere.text)}”</em></p>` : ""}`;
    const withSkill = slice.filter(j => j.open && j.skills.includes(s.id)).slice(0, 6);
    const postings = withSkill.length ? `<div class="list">${withSkill.map(j => `<button type="button" class="r" data-job="${j.id}"><span class="t">${esc(j.title)}</span><span class="n">${esc(levelLabel(R, j))}</span><span class="m">${esc(j.company)}</span></button>`).join("")}</div>` : `<p class="small muted">${esc(RL.noOpenAsks)}</p>`;
    const visible = new Set(Atlas.grid(R, slice).rows.flat(2).map(x => x.id));
    const related = R.edges.filter(e => (e.source === s.id || e.target === s.id)).map(e => ({ id: e.source === s.id ? e.target : e.source, w: e.jaccard })).filter(x => visible.has(x.id) && x.id !== s.id).sort((a, b) => b.w - a.w).slice(0, 6);
    const def = R.role.defining.has(s.id) ? ` · <span class="mark" data-measure="${esc(RL.defining)}">${esc(RL.definesRole)}</span>` : "";
    const bodies = {
      postings: `<h3>${esc(RL.howSay)}</h3>${evidenceHtml(ev)}${POSTINGS ? `<h3>${esc(RL.postingsAsk)}</h3>${postings}` : ""}`,
      ladder: `<h3>${esc(RL.atLevel)}</h3>${ladder}`,
      build: `<h3>${esc(RL.howShow)}</h3>${showIt}<h3>${esc(RL.howBuild)}</h3>${build}`,
      related: `<h3>${esc(RL.together)}</h3>${related.length ? `<div class="tags">${related.map(r => `<button type="button" class="tag" data-skill="${esc(r.id)}">${esc(R.skillById[r.id].name)}</button>`).join("")}</div>` : `<p class="small muted">${esc(RL.noRelated)}</p>`}`,
    };
    const tabs = `<div class="tabs card-tabs" role="tablist">${CTABS.map(([k, l]) => `<button type="button" role="tab" class="${state.cardTab === k ? "on" : ""}" aria-selected="${state.cardTab === k}" data-ctab="${k}">${esc(l)}</button>`).join("")}</div>`;
    return `${UI.close(CM.close)}<div class="card">
      <p class="eyebrow">${kindLabel ? esc(kindLabel) + " · " : ""}${esc(R.clusters[s.cluster].label)}${def}</p><h2>${esc(s.name)}</h2>
      ${s.what ? `<p class="what">${esc(s.what)}</p>` : ""}
      ${share}${means}${subs}
      <div id="quote1">${firstQuote(ev)}</div>
      ${tabs}${state.cardTab ? `<div class="card-body">${bodies[state.cardTab]}</div>` : ""}
    </div>`;
  }
  function postingCard(R, j) {
    if (!j) return `${UI.close(CM.close)}<p class="empty">${esc(RL.notInRole)}</p>`;
    const byArea = {}; for (const k of j.skills) { const s = R.skillById[k]; if (s) (byArea[s.cluster] ||= []).push(s); }
    const subNames = (j.sub || []).map(id => { for (const [sid, list] of Object.entries(R.subs)) { const f = list.find(x => x.id === id); if (f) return { sid, name: f.name }; } return null; }).filter(Boolean);
    const who = j.intern ? RL.who.intern : j.entry === "mba" ? RL.who.mba : (j.entry === "pre_mba" || j.entry === "grad") ? RL.who.grads : null;
    const nSkills = j.skills.filter(k => R.skillById[k] && R.skillById[k].cluster !== "credentials").length;
    return `${UI.close(CM.close)}<div class="card">
      <p class="eyebrow">${esc(j.company)}${j.rank ? ` · ${esc(fill(RL.fortune, { n: j.rank }))}` : ""}</p><h2>${esc(j.title)}</h2>
      <p class="facts">${esc(levelLabel(R, j))}${j.location ? " · " + esc(j.location) : ""}${j.remote ? esc(RL.remoteFact) : ""}${j.yoe ? esc(fill(RL.yearsAsked, { n: j.yoe })) : ""}${j.industry ? " · " + esc(j.industry) : ""}</p>
      ${who ? `<p class="fg-primary small">${esc(who)}${j.entry_src === "firm" || j.entry_src === "category" ? esc(RL.whoGrade) : ""}.</p>` : ""}
      ${j.snippet ? `<p class="small muted">${esc(j.snippet)}…</p>` : ""}
      ${POSTINGS ? `<p><a class="link" href="${esc(j.url)}" target="_blank" rel="noopener">${esc(RL.openPostingLink)}</a></p>` : ""}
      <h3>${esc(fill(nSkills === 1 ? RL.skillAsked : RL.skillsAsked, { n: fmt(nSkills) }))}</h3>
      ${Object.entries(byArea).sort((a, b) => b[1].length - a[1].length).map(([c, ss]) => `<p class="m-0 mt-2 mb-0-5 small muted">${esc(R.clusters[c].label)}</p><div class="tags">${ss.map(s => `<button type="button" class="tag" data-skill="${esc(s.id)}">${esc(s.name)}</button>`).join("")}</div>`).join("")}
      ${subNames.length ? `<h3>${esc(RL.specificAsks)}</h3><div class="tags">${subNames.map(x => `<button type="button" class="tag" data-skill="${esc(x.sid)}">${esc(x.name)}</button>`).join("")}</div>` : ""}
    </div>`;
  }

  // ---------- 5. your fit: read once for the rail and the fit screen ----------
  const BANDS = Object.entries(CM.bands);
  const bandName = k => (BANDS.find(b => b[0] === k) || [])[1];
  // the view the fit is read on: the role, the level and every other filter
  const fitKey = level => [state.roleId, level, state.employer, state.grads, state.sponsor, [...state.sector].join(), [...state.company].join(), [...state.country].join(), state.remote].join("|");
  const fitFor = level => state.fit && state.fit.key === fitKey(level == null ? state.level : level) && state.resume && state.fit.resume === state.resume.text ? state.fit : null;
  // The matcher on the current view (the way the bands were calibrated: Atlas.matcher). Returns the rows by status,
  // the band now and the band if the top gaps were evidenced, and sets state.match (what the skills list paints).
  async function computeFit(R, level) {
    const role = R.role, slice = sliceOf(level);
    const { M, bands, group } = await Atlas.matcher(R);
    const extra = [state.grads ? RL.grads.toLowerCase() : null, state.sponsor ? RL.sponsors.toLowerCase() : null, state.employer !== "all" ? (R.employerTypes.find(e => e[0] === state.employer) || [])[1] : null, ...state.sector, ...state.company, ...state.country, state.remote ? RL.remote.toLowerCase() : null].filter(Boolean);
    const label = `${role.label}${level === "all" ? "" : " · " + R.stepLabels[level]}${extra.length ? " · " + extra.join(", ") : ""}`;
    const r = M.match(state.resume.text, { jobs: slice, familyJobs: R.jobs, label }, { level: LEVEL_OPT[level], ladder: R.role.ladder });
    const rows = r.rows, by = st => rows.filter(x => x.status === st).sort((a, b) => (a.tier === b.tier ? b.w - a.w : a.tier === "core" ? -1 : b.tier === "core" ? 1 : a.tier === "common" ? -1 : 1));
    // `through`: a behaviour shown through a carrier skill the resume evidences (PLAN.md v14, decision 1)
    // `inferred`: a skill the model read found in a line that does not name it (web/infer.js); shown, part credit
    const evid = by("evidenced"), trans = by("transferable"), through = by("through"), inferred = by("inferred"), thin = by("thin"), presumed = by("presumed"), gaps = by("gap").filter(x => x.tier !== "diff");
    const required = new Set(); for (const x of rows) { if (x.tier === "diff") continue; if (x.slot === "__ai") r.ai.forEach(k => required.add(k)); else if (x.slot !== "__domain") required.add(x.id); }
    state.match = { roleId: role.id, matched: new Set([...evid, ...trans, ...through, ...inferred].map(x => x.id).filter(k => R.skillById[k])), required, presumed: new Set(presumed.map(x => x.id)), subs: r.subs };
    const band = Matcher.bandOf(r.overall, bands, group), bandNext = Matcher.bandOf(r.whatIf, bands, group);
    const core = rows.filter(x => x.tier === "core"), coreHave = core.filter(x => x.status === "evidenced" || x.status === "transferable" || x.status === "through" || x.status === "inferred");
    const coreGaps = core.filter(x => x.status === "gap" || x.status === "thin").sort((a, b) => b.w - a.w);
    return { key: fitKey(level), resume: state.resume.text, roleId: role.id, level, r, slice, bands, group, band, bandNext, evid, trans, through, inferred, thin, presumed, gaps, core, coreHave, coreGaps, extra, label };
  }
  // the gap rows of a fit as the class picker and the rail's "Classes that cover your gaps" read them: core and common
  // asks the resume does not show (status gap or thin), the industry and AI slots left out
  const gapRows = (f, R) => [...f.coreGaps, ...f.gaps.filter(x => x.tier !== "core"), ...f.thin.filter(x => x.tier !== "core")].filter(x => x.slot !== "__domain" && x.slot !== "__ai" && R.skillById[x.id]).map(x => ({ id: x.id, name: x.slotName, tier: x.tier, w: x.w }));
  const gapsCache = {};
  async function gapsFor(roleId) {
    if (!state.resume) return null;
    const f0 = fitFor(); const R0 = state.R;
    if (f0 && f0.roleId === roleId && R0) return { roleId, label: R0.role.label, level: f0.level, gaps: gapRows(f0, R0) };
    const key = roleId + "|" + state.resume.text;
    if (gapsCache[key]) return gapsCache[key];
    const R = await Atlas.role(roleId); const { M } = await Atlas.matcher(R);
    const level = defaultLevel(), slice = level === "all" ? R.jobs : R.jobs.filter(j => Atlas.stepOf(j) === level);
    const r = M.match(state.resume.text, { jobs: slice, familyJobs: R.jobs, label: R.role.label }, { level: LEVEL_OPT[level], ladder: R.role.ladder });
    const rows = r.rows, by = st => rows.filter(x => x.status === st && x.tier !== "diff");
    const f = { coreGaps: rows.filter(x => x.tier === "core" && (x.status === "gap" || x.status === "thin")).sort((a, b) => b.w - a.w), gaps: by("gap"), thin: by("thin") };
    return gapsCache[key] = { roleId, label: R.role.label, level, gaps: gapRows(f, R) };
  }
  // the courses that cover the gaps of the fit on screen (ClassScreens.coverGaps), read once per fit and kept on state;
  // the rail and the fit screen draw themselves again when it arrives
  function gapClassesFor(fit, R, redraw) {
    if (!window.ClassScreens || !fit) return null;
    const key = fit.key + "|" + fit.resume;
    const gc = state.gapClasses;
    if (gc && gc.key === key) return gc.pending ? null : gc;
    const gaps = gapRows(fit, R);
    state.gapClasses = { key, pending: true };
    ClassScreens.coverGaps(gaps).then(res => { if (!state.gapClasses || state.gapClasses.key !== key) return; state.gapClasses = { key, ...res }; redraw(); }).catch(e => { console.error(e); if (state.gapClasses && state.gapClasses.key === key) state.gapClasses = { key, closed: null, failed: true }; });
    return null;
  }
  // the rail reads the fit for the current view when the resume is there; the list is drawn again once it is read
  let fitting = null;
  function ensureFit() {
    const key = fitKey(); if (fitting === key) return; fitting = key;
    const R = state.R;
    computeFit(R, state.level).then(f => { fitting = null; if (state.R !== R || fitKey() !== key) return; state.fit = f; keepScroll(renderRole); }).catch(e => { fitting = null; console.error(e); });
  }

  // ---------- the rail: the legend, the person and this role, what to do with it ----------
  // one legend everywhere, rows left out when they do not apply (owner's decision 2026-10-24)
  function legendHtml(rows) {
    const L = CM.legend, mark = { share: '<i class="b"></i>', defining: "◆", grows: "↗", have: fitDot("have"), gap: fitDot("gap"), presumed: "◌", known: "✓", other: "⟲", through: "⤷", inferred: "◈" };
    return `<section class="rs"><h3 class="rh">${esc(L.heading)}</h3><div class="legend">${rows.map(k => `<span class="k">${mark[k]}</span><span>${esc(L[k])}</span>`).join("")}</div></section>`;
  }
  // The intake box (v19 B5; one box everywhere since v18 step 1: the rail's three placeholders, the fit screen's foot,
  // the launcher, the networking screen, the class picker's foot), its copy the pure table Intake beside Stage. The
  // form is Tally's when CONFIG.TALLY has the box's kind (its own line; a light and a dark copy, mountForm picks;
  // web/doors.js mounts it in wireWait, the native form as the fallback), else the native one. Either way the box is the kind `intake_<surface>` (Intake.kindOf): the native
  // Notify me sends the email, the surface, the role on screen, the stage, the program group and the fields picked
  // through Doors.nativeSubmit with that source, and the event of the same name follows; Tally's form carries the
  // surface, the source, the role and the email as hidden fields, and the screen sends the event when Tally reports
  // the submit. "Got it" stays in this browser (the boxes sent from are kept in localStorage under `waitlist`, the key
  // from before; never the email). The atlas promises nothing it does not do itself.
  const joined = () => store.get("waitlist") || {};
  const intakeDone = what => !!joined()[what];
  const markDone = what => store.set("waitlist", { ...joined(), [what]: new Date().toISOString().slice(0, 10) });
  // the native box: the line and the form (and "Not now" where the box can close); no privacy line (About alone, 2026-12-05)
  const intakeNative = (what, roleId, notNow) => `<p class="small">${esc(Intake.line[Intake.surfaceOf(what)])}</p>${intakeForm(what, roleId)}${notNow ? `<p class="m-0 mt-1-5 small muted">${notNow}</p>` : ""}`;
  const intakeForm = (what, roleId) => `<form class="apply-form" data-wait-form="${esc(what)}"${roleId ? ` data-wait-role="${esc(roleId)}"` : ""}><input type="email" required placeholder="${esc(Door.COPY.emailPlaceholder)}" aria-label="${esc(Intake.email)}" autocomplete="email" value="${esc(doorKept().email)}"><button type="submit" class="btn primary">${esc(Intake.button)}</button></form>`;
  // opts.always: drawn whether or not state.wait names it (the fit screen, the launcher, the networking screen, the
  // picker); opts.role_id: the role to record instead of the role screen's (the picker's chosen role)
  function applyBox(what, opts) {
    opts = opts || {};
    if (!opts.always && state.wait !== what) return "";
    const done = intakeDone(what), tally = !done && !!(window.Doors && Doors.formIdFor(Intake.kindOf(what), null, formTheme()));
    if (!done && window.Capture) Capture.cta(Intake.kindOf(what), "shown", intakeCtx(what, opts.role_id));   // its "done" is the intake_<surface> event
    // with a Tally id the slot waits for wireWait; its line keeps the page still until the form draws
    // Tally's form says the line itself (2026-11-06: the box said it twice), so the box draws it only around the native
    // form, which is also what the slot falls back to
    const notNow = opts.always || done ? "" : `<a href="#/" data-wait-close>${esc(CM.notNow)}</a>`;
    const body = done ? `<p class="small">${esc(Intake.line[Intake.surfaceOf(what)])}</p><p class="m-0 mt-1-5 small"><b>${esc(Intake.done)}</b></p>${notNow ? `<p class="m-0 mt-1-5 small muted">${notNow}</p>` : ""}`
      : tally ? `<div class="apply-slot" data-wait-slot="${esc(what)}"${opts.role_id ? ` data-wait-role="${esc(opts.role_id)}"` : ""}></div><p class="small muted apply-loading">${esc(CM.loadingForm)}</p>${notNow ? `<p class="m-0 mt-1-5 small muted">${notNow}</p>` : ""}`
      : intakeNative(what, opts.role_id, notNow);
    return `<div class="wait apply"><b>${esc(Intake.headingOf(what))}</b>${body}</div>`;
  }
  const waitHtml = what => applyBox(what);
  // the context an intake box sends: the role on screen (or the box's own), the stage, the program group, the fields
  const intakeCtx = (what, roleId) => ({ ...waitCtx(), ...(roleId ? { role_id: roleId } : {}), surface: Intake.surfaceOf(what) });
  // the boxes inside `el`: a native form sends the email once on submit, the box says so, and `redraw` draws the
  // screen again; a slot gets Tally's form (Doors.mount), the native form in its place after three seconds without a
  // load, and the same "Got it" when Tally reports the submit
  function wireWait(el, redraw) {
    const wireForms = scope => scope.querySelectorAll("[data-wait-form]").forEach(f => f.onsubmit = async e => {
      e.preventDefault(); const what = f.dataset.waitForm, input = f.querySelector("input[type=email]"), btn = f.querySelector("button");
      if (!input.value.trim()) return; btn.disabled = true; btn.textContent = CM.sending;
      const ctx = intakeCtx(what, f.dataset.waitRole);
      const ok = window.Doors ? await Doors.nativeSubmit(Intake.kindOf(what), { email: input.value, role: ctx.role_id, ctx }) : false;
      if (ok) { markDone(what); redraw(); }   // the box stays, now saying "Got it"
      else { btn.disabled = false; btn.textContent = Intake.button; input.setCustomValidity(CM.sendFailed); input.reportValidity(); input.oninput = () => input.setCustomValidity(""); }
    });
    wireForms(el);
    unmount(false);
    el.querySelectorAll("[data-wait-slot]").forEach(slot => {
      const what = slot.dataset.waitSlot, roleId = slot.dataset.waitRole || null, kind = Intake.kindOf(what), ctx = intakeCtx(what, roleId);
      const dropLoading = () => { const p = slot.nextElementSibling; if (p && p.classList.contains("apply-loading")) p.remove(); };
      mountForm(slot, kind, {
        hidden: { surface: ctx.surface, source: kind, role: ctx.role_id, email: doorKept().email },
        native: () => intakeNative(what, roleId),
        onLoaded: dropLoading,
        onFallback: () => { dropLoading(); wireForms(slot); },
        onSubmitted: () => { markDone(what); track(kind, ctx); redraw(); },
      });
    });
  }
  // the open postings of this view that ask for a skill, as links (decision 8 of the pass: shown to a person with a resume)
  function postingLinks(R, slice, id, n) {
    const open = slice.filter(j => j.open && j.url && j.skills.includes(id)).slice(0, n || 3);
    return open.length ? `<span class="plinks">${esc(RL.rail.postingsAsking)} ${open.map(j => `<a href="${esc(j.url)}" target="_blank" rel="noopener" data-posting="${esc(R.role.id)}" title="${esc(j.title)}">${esc(j.company)} ↗</a>`).join(" · ")}</span>` : "";
  }
  function railHtml(R, fit) {
    const role = R.role, y = state.you || {};
    const painted = !!fit && state.match && state.match.roleId === role.id;
    const legend = legendHtml(["share", ...(role.definingList.length ? ["defining"] : []), "grows", ...(state.known && state.known.size ? ["known"] : []), ...(painted ? ["have", "gap", ...(fit.presumed.length ? ["presumed"] : []), ...(fit.trans.length ? ["other"] : []), ...(fit.through && fit.through.length ? ["through"] : []), ...(fit.inferred && fit.inferred.length ? ["inferred"] : [])] : [])]);
    const RR = RL.rail;
    // the rail ends in one link into the class picker with this role chosen (classes.js reads ?role= and adds it to
    // the roles on file); it replaced "Do something with this" and "Then" (practice, a course, events) on 2026-11-01
    // only for a visitor whose address opens a roster (campusGate, as the top bar): for anyone else #/classes goes home
    const classesOpen = !!window.ClassScreens && campusGate().open;
    // and a link to the course screen for everyone (2026-11-06: no link led there)
    // and, since 2026-12-02 (the audit, finding 10), who to meet for the role and a project for it
    // with Jobs first on, who to meet and the project are the page's block of ways onward (nextBlock), not the rail's
    const jf = jobsFirstOn();
    const cta = `<section class="rs"><div class="acts">${jf ? "" : `<a href="#/network?role=${encodeURIComponent(role.id)}" data-rail-people>${esc(RR.people)}</a>`}${openOn() && !jf ? `<a href="${esc(projectHref(role.id))}" data-rail-project>${esc(RR.project)}</a>` : ""}${classesOpen ? `<a href="#/classes?role=${encodeURIComponent(role.id)}">${esc(RR.findClasses)}</a>` : ""}<a href="#/role/${esc(role.id)}/course">${esc(RR.checkCourse)}</a></div></section>`;
    const drop = `<div id="rail-drop">${resumeZone(RF.dropShort)}</div>`;
    if (!state.resume) {
      // with the front door, no "Or answer 2 questions": its About you asks no questions (the goal), so the link led nowhere
      if (!y.where && !(y.fields || []).length) return legend + `<section class="rs"><h3 class="rh">${esc(RR.howFit)}</h3><p>${esc(RR.dropLead)}</p>${drop}${frontDoorOn() ? "" : `<p><a href="${esc(Routes.You.resumeHref(0, location.hash))}" data-answer-link>${esc(fill(RR.orAnswer, { n: Q.length }))}</a> ${esc(RR.orAnswerAfter)}</p>`}</section>` + cta;
      // answers, no resume: the answers as a strip, then the drop (the entry-grade facts and the "Add your resume"
      // sentences went on 2026-11-01)
      const strip = `<div class="strip"><span class="dotg"></span><span>${[y.where ? esc(WHERE_SHORT[y.where]) : null, (y.fields || []).length ? `<b>${esc(join((y.fields || []).map(id => ((state.ixGroups || []).find(x => x.id === id) || { label: id }).label)))}</b>` : null].filter(Boolean).join(" · ")}</span><a href="#/you">${esc(CM.edit)}</a></div>`;
      const blocks = { drop };
      const body = Stage.railBlocks(null, false).filter(k => blocks[k]).map(k => blocks[k]).join("");
      return legend + `<section class="rs"><h3 class="rh">${esc(RR.forYou)}</h3>${strip}${body}</section>` + cta;
    }
    if (!fit) return legend + `<section class="rs"><h3 class="rh">${fill(esc(RR.yourFit), { name: `<span class="fname">${esc(state.resume.name)}</span>` })}</h3><p class="small muted">${esc(RR.reading)}</p></section>` + cta;
    // the resume is read: the band, one sentence, every gap among the skills most postings ask for
    const { band, bandNext, core, coreHave, coreGaps, bands, group } = fit;
    const scale = band ? `<div class="band">${BANDS.map(([k], i) => `<i class="${k === band ? "on" : i < BANDS.findIndex(b => b[0] === band) ? "past" : ""}"></i>`).join("")}</div><div class="bandl">${BANDS.map(([k, l]) => `<span class="${k === band ? "on" : ""}">${l}</span>`).join("")}</div>` : `<p class="small muted">${esc((bands.no_bands || {})[group] ? RR.smallSample : RR.noBands)}</p>`;
    const P = postingFor(role.id), pAsks = P ? new Set([...P.found].filter(k => R.skillById[k] && R.skillById[k].cluster !== "credentials")) : null, pSum = pAsks ? postingSummary(pAsks, fit) : null;
    const postingLine = pSum ? `<p class="lead-rail posting"><b class="g">${pSum.n}</b> ${esc(fill(RR.postingLine, { m: pSum.m }))} <a href="#/role/${esc(role.id)}/fit">${esc(RR.thisPosting)}</a> ${esc(RR.postingLineAfter)}</p>` : "";
    const line = (core.length ? `<p class="lead-rail">${esc(RR.youShow)} <b class="g">${coreHave.length}</b> ${esc(fill(RR.ofMost, { m: core.length }))}${coreGaps.length ? `; <b class="a">${coreGaps.length}</b> ${esc(coreGaps.length === 1 ? RR.isGap : RR.areGaps)}` : ""}.</p>` : `<p class="small muted">${esc(RR.fewMatch)}</p>`);
    // what that count takes, and every skill that still needs evidence, the number the fit screen's list carries
    const RC = Routes.FitCounts.railLines(Routes.FitCounts.of(fit), fit.level === "all" ? null : R.stepLabels[fit.level]);
    const counts = core.length ? `<p class="small muted" data-rail-counts>${esc(RC.what)} ${esc(RC.still)} <a href="#/role/${esc(role.id)}/fit">${esc(RR.stillSee)}</a></p>` : "";
    // the model read's part of that count (web/infer.js), marked as the legend marks it; the lines are on the fit screen
    const coreInf = coreHave.filter(x => x.status === "inferred").length;
    const infLine = coreInf ? `<p class="small muted">◈ ${esc(fill(RR.inferredLine, { n: coreInf }))} <a href="#/role/${esc(role.id)}/fit">${esc(RR.inferredSee)}</a></p>` : "";
    const slotWhy = x => x.slot === "__domain" ? esc(fill(RR.industry, { names: fit.r.industries.slice(0, 3).map(d => d.name).join(", ") })) : x.slot === "__ai" ? esc(fill(RR.ai, { names: fit.r.ai.map(k => R.skillById[k] ? R.skillById[k].name : k).join(", ") })) : "";
    const gc = gapClassesFor(fit, R, () => showAside(null));
    const classLinks = id => { const cs = classesOpen && gc && gc.byGap && gc.byGap[id]; return cs && cs.length ? `<span class="plinks">${esc(RR.classesCover)} ${cs.slice(0, 3).map(c => `<a href="#/classes?role=${encodeURIComponent(role.id)}&open=${encodeURIComponent(c.code)}">${esc(c.code)}</a>`).join(" · ")}</span><br>` : ""; };
    const gapRow = x => { const openRow = state.gapOpen === x.slot; const gt = gapText(R, x, fit); const ex = slotWhy(x) || (gt ? `${esc(gt.gap)}${x.kind !== "behaviour" ? ` ${esc(RR.lineShows)} <em>“${esc(gt.line.text)}”</em>` : ""}` : (x.build && x.build[0] ? stepHtml(x.build[0]) : esc(RR.openSkillHow))); return `<li class="${openRow ? "open" : ""}"><button type="button" class="t" data-gap="${esc(x.slot)}"><span>${esc(x.slotName)}</span><span class="n">${pct(x.w)}</span></button>${openRow ? `<div class="ex">${ex}${R.skillById[x.id] ? `<br>${classLinks(x.id)}${postingLinks(R, fit.slice, x.id, 3)}` : ""}<br><button type="button" class="linkish link" data-wait="show">${esc(RR.helpBuild)}</button> · <button type="button" class="linkish link" data-wait="positioning">${esc(RR.helpPosition)}</button>${R.skillById[x.id] ? ` · <button type="button" class="linkish link" data-skill="${esc(x.id)}">${esc(RR.openSkill)}</button>` : ""}</div>` : ""}</li>`; };
    // the classes that cover the most core gaps (step 3 of the pass): three links into the picker with the course open;
    // when the roster cannot be read here, one line from the campus file and the picker's link
    const termName = (window.ClassScreens && ClassScreens.termLabel()) || "Spring 2027";
    const classesHead = `<h3 class="mt-3-5 rh">${esc(RR.classesHeading)}</h3>`;
    const classesBlock = !coreGaps.length || !classesOpen ? "" : !gc ? `${classesHead}<p class="small muted">${esc(fill(RR.readingRoster, { term: termName }))}</p>`
      : gc.closed ? `${classesHead}<p class="small muted">${esc(gc.closed)} <a href="#/classes?role=${encodeURIComponent(role.id)}">${esc(fill(RR.termClasses, { term: termName }))}</a></p>`
      : gc.top && gc.top.length ? `${classesHead}<ul class="gaps classes">${gc.top.map(c => `<li><a class="t" href="#/classes?role=${encodeURIComponent(role.id)}&open=${encodeURIComponent(c.codes[0])}"><span>${esc(c.codes[0])} · ${esc(c.title)}</span><span class="n">${c.covered.length}</span></a><div class="ex">${esc(fill(RR.covers, { names: c.covered.map(g => g.name).join(", ") }))}</div></li>`).join("")}</ul><p class="mt-1-5 small muted"><a href="#/classes?role=${encodeURIComponent(role.id)}">${esc(fill(RR.allClasses, { term: termName }))}</a></p>`
      : gc.failed ? "" : `${classesHead}<p class="small muted">${esc(fill(RR.noClass, { term: termName }))} <a href="#/classes?role=${encodeURIComponent(role.id)}">${esc(RR.seeRoster)}</a></p>`;
    const gapsHtml = coreGaps.length ? `<h3 class="mt-3-5 rh">${esc(RR.needsEvidence)}</h3><ul class="gaps">${coreGaps.map(gapRow).join("")}</ul>${waitHtml("show")}${waitHtml("positioning")}${bandNext && bandNext !== band ? `<p class="mt-2 small muted">${esc(fill(coreGaps.length === 1 ? RR.evidenceOne : RR.evidenceThree, { band: bandName(bandNext) }))}</p>` : ""}${classesBlock}` : "";
    // with no gap among them, the rail says so right under the lead line, before the count of what still needs evidence
    // (2026-11-08: it came last, after "11 skills in all still need evidence", and read as a contradiction)
    const allShown = core.length && !coreGaps.length ? `<p class="small muted">${esc(fill(RR.nothingMissing, { m: core.length }))}</p>` : "";
    const n = fit.evid.length + fit.trans.length + (fit.inferred || []).length;
    // "change" goes to the résumé step and back to this role (Routes.You.resumeHref; the wizard honours &next=)
    const you = `<section class="rs"><h3 class="rh">${fill(esc(RR.yourFit), { name: `<span class="fname">${esc(state.resume.name)}</span>` })} · <a href="${esc(resumeHref())}">${esc(CM.change)}</a></h3>${scale}${postingLine}${line}${allShown}${counts}${infLine}${gapsHtml}<p class="mt-3"><a href="#/role/${esc(role.id)}/fit">${esc(n === 1 ? RR.seeAllOne : fill(RR.seeAll, { n }))}</a></p></section>`;
    return legend + you + cta;
  }
  function wireRail() {
    if ($("#drop")) wireResumeForm(() => { state.fit = null; keepScroll(renderRole); });
    aside.querySelectorAll("[data-gap]").forEach(b => b.onclick = () => { state.gapOpen = state.gapOpen === b.dataset.gap ? null : b.dataset.gap; showAside(null); });
    aside.querySelectorAll("[data-wait]").forEach(b => b.onclick = e => { e.preventDefault(); state.wait = state.wait === b.dataset.wait ? null : b.dataset.wait; showAside(null); });
    aside.querySelectorAll("[data-wait-close]").forEach(b => b.onclick = e => { e.preventDefault(); state.wait = null; showAside(null); });
    wireWait(aside, () => showAside(null));
    aside.querySelectorAll("[data-skill]").forEach(b => b.onclick = () => select({ kind: "skill", id: b.dataset.skill }));
  }
  // the persona lines are templates (Copy.fit.persona); the bold part is marked after escaping
  const treeShown = new Set();   // the roles whose fit screen showed "Get your tree" this visit
  const FT = Copy.fit, bold = s => s.replace(/\[\[/g, "<b>").replace(/\]\]/g, "</b>");
  const PERSONA = {
    experienced_in_role: (p, field) => bold(esc(fill(FT.persona.experienced, { level: `[[${Matcher.LADDER_LABEL[p.level]}]]`, field, roleYears: fmtYears(p.pmYears), years: fmtYears(p.years) }))),
    pivoter: (p, field) => bold(esc(fill(FT.persona.pivoter, { field: `[[${field}]]`, from: p.backgrounds.length ? p.backgrounds.map(b => Matcher.VIA_LABEL[b] || b).join(", ") : FT.persona.anotherField, years: fmtYears(p.years) }))),
    new_to_role: (p, field) => bold(esc(fill(FT.persona.newToRole, { field: `[[${field}]]`, intern: p.pmIntern ? FT.persona.withIntern : "", other: p.years >= 1 ? fill(FT.persona.otherWork, { years: fmtYears(p.years) }) : "" }))),
  };
  const fmtYears = y => y < 1 ? FT.underYear : fill(FT.years, { n: Math.round(y * 2) / 2 });
  async function fitScreen(id) {
    const g = await loadRole(id); const R = state.R, role = R.role;
    crumbs([[Copy.explore.crumb, "#/explore"], [g.label, "#/field/" + g.id], [role.label, "#/role/" + role.id], [FT.crumb, null]]);
    if (!state.resume) {
      page(`<p class="eyebrow">${esc(fill(FT.eyebrow, { role: role.label }))}</p><h1>${esc(FT.addResume)}</h1><p class="lead">${esc(fill(FT.addLead, { role: role.label }))}</p>${resumeForm()}<div class="mt-3 row"><a class="btn quiet" href="#/role/${esc(role.id)}">${esc(FT.backRole)}</a></div>`, true);
      showAside(null); wireResumeForm(() => fitScreen(id));
      return;
    }
    const level = state.fitLevel || state.level;
    const f = fitFor(level) || (state.fit = await computeFit(R, level));
    if (fitScreen.tracked !== role.id) { fitScreen.tracked = role.id; track("fit", { role_id: role.id }); }   // once per role per visit
    // a job the link carries (2026-12-02, "the job in hand": #/role/<id>/fit?job=…&key=…, Jobs.onward): which job the
    // screen is for, and its own skills first, marked, as a pasted posting's are; the band stays the role's. While the
    // posting is read the screen draws without it and once more when it lands. A posting today's file does not hold
    // (or one of another role) is said in one line, and the screen is the role's.
    const ref = Jobs.jobRef(Routes.parseRoute(location.hash).query), hash0 = location.hash;
    const JH = ref ? jobHeld(ref, "fit", () => { if (location.hash === hash0) keepScroll(() => fitScreen(id)); }) : null;
    const job = JH && JH.row && (JH.row.role === id || JH.row.role === role.id) ? JH.row : null;
    const jobGone = !!JH && !job, carried = !!ref && !jobGone;
    const jobAsks = job ? new Set(job.skills.map(i => JH.skillIds[i]).filter(k => R.skillById[k] && R.skillById[k].cluster !== "credentials")) : null;
    // a pasted posting on file for this role (PLAN.md v16, step 9): the skills it names come first, marked; the band
    // stays the role's (one document, a band calibrated on the role). A carried job takes its place.
    const P = carried ? null : postingFor(role.id);
    const asks = jobAsks && jobAsks.size ? jobAsks : P ? new Set([...P.found].filter(k => R.skillById[k] && R.skillById[k].cluster !== "credentials")) : null;
    const { r, band, evid, trans, thin, presumed, gaps, core, extra } = f, through = f.through || [], inferred = f.inferred || [], coreHave = f.coreHave.length;
    const field = g.label.toLowerCase();
    const p = r.profile;
    // class links only for a visitor whose address opens a roster (campusGate, as the rail and the top bar): for anyone
    // else #/classes goes home (2026-11-06)
    const classesOpen = !!window.ClassScreens && campusGate().open;
    const gcF = classesOpen ? gapClassesFor(f, R, () => { if (Routes.parseRoute(location.hash).name === "fit") keepScroll(() => fitScreen(id)); }) : null;
    const verdict = band ? `<p class="small">${esc(bandName(band))} ${tip(FT.bandsTip)}</p>` : "";
    const st = r.standing;
    const standing = st ? `<p class="small">${esc(st.above ? fill(FT.standingAbove, { level: Matcher.LADDER_LABEL[st.level], years: fmtYears(st.years) }) : fill(FT.standingAt, { years: fmtYears(st.years) }))}${st.employers.length ? esc(fill(FT.standingEmployer, { employer: st.employers[0] })) : ""}. ${st.presumed ? bold(esc(st.presumed === 1 ? FT.presumedOne : fill(FT.presumedMany, { n: `[[${st.presumed}]]` }))) : ""}</p>` : "";
    const unread = r.parsed.roles.length === 0 && r.parsed.lines >= 15 ? `<div class="notice"><b>${esc(FT.noDates)}</b> ${esc(FT.noDatesLine)}</div>` : "";
    const placeholder = r.parsed.placeholderDates && r.parsed.roles.some(x => x.placeholder) ? `<div class="notice"><b>${esc(FT.placeholders)}</b> ${esc(FT.placeholdersLine)}</div>` : "";
    // the two slots that stand for a group of skills get plain words: which industry, which kind of AI work
    const slotWhy = x => x.slot === "__domain" ? " " + esc(fill(FT.industry, { names: r.industries.slice(0, 4).map(d => d.name).join(", ") })) : x.slot === "__ai" ? " " + esc(fill(FT.ai, { names: r.ai.map(k => R.skillById[k] ? R.skillById[k].name : k).join(", ") })) : "";
    const yoeAsk = r.creds.filter(c => c.id.startsWith("yoe_")).sort((a, b) => b.w - a.w)[0];
    const creds = r.creds.filter(c => !c.id.startsWith("yoe_"));
    if (yoeAsk) creds.unshift({ name: fill(FT.yearsAsked, { years: yoeAsk.name.replace(" experience", ""), you: fmtYears(p.years) }), w: yoeAsk.w, have: yoeAsk.have });
    const credLine = creds.length ? `<p class="small">${creds.map(c => `<span class="${c.have ? "fg-primary" : "muted"}">${c.have ? "✓" : "○"} ${esc(c.name)}</span>`).join(" · ")}</p>` : "";
    const indLine = r.industries.length ? `<p class="small muted">${esc(FT.industriesHiring)} ${r.industries.slice(0, 8).map(d => `<span${d.have ? ' class="fg-primary"' : ""}>${d.have ? (d.inferred ? "◈ " : "✓ ") : ""}${esc(d.name)} ${pct(d.w)}</span>`).join(" · ")}. ${esc(FT.oneEnough)}</p>` : "";
    const sayIt = trans.length ? disc("sayit", esc(fill(FT.sayIt, { field, n: trans.length })), `<ul class="plain">${trans.slice(0, 5).map(x => { const gt = gapText(R, x, f); return `<li><b>${esc(x.slotName)}</b>${x.lines[0] ? `<br>“${esc(x.lines[0].text.slice(0, 160))}”` : ""}${gt && gt.reads ? `<br>${esc(fill(FT.inFieldMeans, { field }))} ${esc(gt.reads)}` : ""}${gt ? `<br>${esc(FT.postingsSayLike)} <b>${esc(gt.line.text)}</b>` : ""}</li>`; }).join("")}</ul>`) : "";
    const thinNamed = evid.filter(x => !x.depth);
    const thinDisc = thinNamed.length ? disc("thin", esc(fill(FT.thin, { n: thinNamed.length })), `<p class="small muted">${esc(FT.thinLead)}</p><ul class="plain">${thinNamed.slice(0, 5).map(x => { const gt = gapText(R, x, f); return `<li>${esc(x.name)}${gt ? ` — ${esc(gt.thin)}` : ""}${(R.subs[x.id] || []).filter(s => !r.subs.has(s.id)).length ? ` ${esc(FT.mention)} ${(R.subs[x.id] || []).filter(s => !r.subs.has(s.id)).slice(0, 3).map(s => esc(s.name)).join(" · ")}` : ""}</li>`; }).join("")}</ul>`) : "";
    // the model read's skills, each with the line that suggested it and why (the legend's promise: the line is below);
    // an industry it inferred is listed too, as the industry slot reads it
    const infInd = r.industries.filter(d => d.inferred);
    const infItems = [...inferred.map(x => ({ name: x.slotName === x.name ? x.name : `${x.slotName}: ${x.name}`, ...(x.inferred || {}) })), ...infInd.filter(d => !inferred.some(x => x.id === d.id)).map(d => ({ name: `${FT.inferredIndustry}: ${d.name}`, ...d.inferred }))];
    const infDisc = infItems.length ? disc("inferred", esc(fill(FT.inferred, { n: infItems.length })), `<p class="small muted">${esc(FT.inferredLead)}</p><ul class="plain">${infItems.map(x => `<li><span class="mark">◈</span> <b>${esc(x.name)}</b>${x.line ? `<br>“${esc(x.line.slice(0, 200))}”` : ""}${x.why ? `<br><span class="muted">${esc(x.why)}</span>` : ""}</li>`).join("")}</ul>`) : "";
    const unmapped = r.unmapped.length ? disc("unmapped", esc(fill(FT.unmapped, { n: r.unmapped.length })), `<ul class="plain">${r.unmapped.map(t => `<li class="muted">${esc(t)}</li>`).join("")}</ul>`) : "";
    // two ranked columns (owner's choice F2): what you show and what is still to show, five each at rest, ranked by
    // how many postings ask, the bar for weight; a mark says "said in other words" or "presumed from a role you held"
    const fitRow = x => {
      const k = x.status === "evidenced" ? "have" : x.status === "transferable" ? "have" : x.status === "through" ? "have" : x.status === "inferred" ? "have" : x.status === "presumed" ? "thin" : x.status === "thin" ? "thin" : "gap";
      const measure = x.status === "through" ? fill(FT.marks.through, { name: x.throughName || "that skill" }) : x.status === "transferable" ? FT.marks.transferable : x.status === "inferred" ? fill(FT.marks.inferred, { line: ((x.inferred || {}).line || "").slice(0, 160) }) : x.status === "presumed" ? FT.marks.presumed : x.status === "thin" ? FT.marks.thin : null;
      const mark = measure ? `<span class="mark" data-measure="${esc(measure)}">${{ through: "⤷", transferable: "⟲", inferred: "◈", presumed: "◌", thin: "○" }[x.status]}</span>` : "";
      const pmark = asks && asks.has(x.id) ? (asks === jobAsks ? `<span class="ptag" data-measure="${esc(fill(FT.job.asksIt, { name: x.slotName }))}">${esc(FT.job.tag)}</span>` : `<span class="ptag" data-measure="${esc(fill(FT.postingAsks, { name: x.slotName }))}">${esc(FT.postingTag)}</span>`) : "";
      const inner = `<span class="nm">${fitDot(k)}${esc(x.slotName)}${mark}${pmark}</span><span class="bar" data-measure="${esc(fill(FT.barMeasure, { share: pct(x.w), name: x.slotName, most: x.tier === "core" ? FT.mostOfThem : "" }))}"><i style="width:${Math.round(x.w * 100)}%"></i></span>`;
      const cs = k === "gap" && gcF && gcF.byGap && gcF.byGap[x.id];
      const classes = cs && cs.length ? `<span class="plinks">${esc(FT.classesCover)} ${cs.slice(0, 3).map(c => `<a href="#/classes?role=${encodeURIComponent(role.id)}&open=${encodeURIComponent(c.code)}">${esc(c.code)}</a>`).join(" · ")}</span>` : "";
      const links = [classes, k === "gap" && R.skillById[x.id] ? postingLinks(R, f.slice, x.id, 2) : ""].filter(Boolean).join("<br>");
      return (R.skillById[x.id] ? `<button type="button" class="srow ${k}" data-skill="${esc(x.id)}">${inner}</button>` : `<div class="srow ${k}">${inner}</div>`) + (links ? `<p class="small muted plinks-row">${links}</p>` : "");
    };
    const col = (key, title, items, empty, foot) => { const more = state.fitMore.has(key), shown = more ? items : items.slice(0, 5); return `<div><h3>${esc(title)} <span class="n">${items.length}</span></h3>${items.length ? `<div class="srows">${shown.map(fitRow).join("")}</div>${items.length > 5 ? `<button type="button" class="linkish link more" data-fitmore="${key}">${esc(more ? FT.showFewer : fill(FT.more, { n: items.length - 5 }))}</button>` : ""}` : `<p class="small muted">${esc(empty)}</p>`}${foot || ""}</div>`; };
    const byPosting = (a, b) => (asks ? (asks.has(b.id) - asks.has(a.id)) : 0) || b.w - a.w;
    const showItems = [...evid, ...trans, ...through, ...inferred].sort(byPosting).concat(presumed), stillItems = [...gaps, ...thin].map(x => x).sort(byPosting);
    const sayLink = trans.length ? `<p class="mt-2 small"><button type="button" class="linkish link" id="say-it">${esc(fill(FT.sayItButton, { field }))}</button></p>` : "";
    const courseLink = `<p class="mt-2 small"><a href="#/role/${esc(role.id)}/course">${esc(FT.checkCourse)}</a></p>`;
    const showTab = `<div class="fitcols">${col("show", FT.already, showItems, FT.nothingYet, sayLink)}${col("gaps", FT.needsEvidence, stillItems, FT.nothingAmong, courseLink)}</div>`;
    const detailTab = `${infDisc}${sayIt}${thinDisc}<h3>${esc(FT.credentials)}</h3>${credLine + indLine || `<p class="small muted">${esc(FT.noneAsked)}</p>`}${unmapped}`;
    const FTABS = [["show", FT.tabs.show, null], ["details", FT.tabs.details, null]];
    const fitTabs = `<div class="tabs" role="tablist">${FTABS.map(([k, l, n]) => `<button type="button" role="tab" class="${state.fitTab === k ? "on" : ""}" aria-selected="${state.fitTab === k}" data-ftab="${k}">${esc(l)}${n != null ? `<span class="n">${fmt(n)}</span>` : ""}</button>`).join("")}</div>`;
    const fitBody = state.fitTab === "details" ? detailTab : showTab;
    const ctx = `<div class="row between fit-top"><h1 class="eyebrow">${esc(fill(FT.eyebrow, { role: role.label }))}${extra.length ? " · " + esc(extra.join(", ")) : ""}</h1><span class="small muted ctx"><select id="fit-level" aria-label="${esc(RL.levelAria)}">${["all", ...Atlas.STEPS].map(s => `<option value="${s}"${level === s ? " selected" : ""}>${esc(s === "all" ? FT.allLevels : R.stepLabels[s])}</option>`).join("")}</select> · ${esc(state.resume.name)} · <a href="#/role/${esc(role.id)}/fit" id="change">${esc(CM.change)}</a></span></div>`;
    // "Have a posting? Paste it." under the resume: a drop-or-paste box; with one on file, what it asks for and the count
    const pSum = asks ? postingSummary(asks, f) : null;
    // the carried job, over the read: its title, employer and place, the person's mark on it (Find jobs' marks, when
    // held), what it asks of this role, and the ways back to it and to the role's own read
    const jobMark = job ? Jobs.MARKS[markHeld(ref.key || "")] : "";
    const jobBox = !carried ? (jobGone ? `<p class="notice small fit-job-gone" data-fit-job="gone">${esc(fill(FT.job.gone, { role: role.label }))}</p>` : "")
      : !job ? `<div class="posting-box fit-job" data-fit-job="" aria-busy="true"><p class="small muted" role="status">${esc(FT.job.finding)}</p></div>`
      : `<section class="posting-box fit-job" data-fit-job="${esc(job.id)}" aria-labelledby="fit-job-h"><p class="eyebrow">${esc(FT.job.forJob)}</p>
        <h2 class="fit-job-t" id="fit-job-h">${esc(job.title)}</h2>
        <p class="small">${esc([job.company, job.location].filter(Boolean).join(" · "))}${jobMark ? ` <span class="tag jmark" data-mark="${jobMark}"><span class="sr-only">${esc(JB.track.markAria)} </span>${esc(JB.track.marks[jobMark])}</span>` : ""}</p>
        <p class="small">${jobAsks.size ? bold(esc(fill(jobAsks.size === 1 ? FT.job.asksOne : FT.job.asks, { m: pSum.m, n: `[[${pSum.n}]]`, role: role.label }))) : esc(fill(FT.job.asksNone, { role: role.label }))}</p>
        <p class="small fit-job-links"><a href="${esc(jobBackHref(job))}" data-fit-job-back>${esc(FT.job.back)}</a> · <a href="#/role/${esc(role.id)}/fit" data-fit-job-role>${esc(fill(FT.job.everyPosting, { role: role.label }))}</a></p></section>`;
    const postingBox = carried ? "" : `<div class="posting-box">${P ? `<p class="small">${bold(esc(fill(pSum.m === 1 ? FT.postingLineOne : FT.postingLine, { name: `[[${P.name}]]`, m: pSum.m, n: `[[${pSum.n}]]` })))} <button type="button" class="linkish link" id="posting-change">${esc(FT.pasteAnother)}</button> · <button type="button" class="linkish link" id="posting-forget">${esc(FT.forgetPosting)}</button></p>` : `<details class="disc" id="posting-disc"${state.postingOpen ? " open" : ""}><summary>${esc(FT.havePosting)}</summary><div class="disc-body"><p class="small muted">${esc(FT.postingLead)}</p>${postingForm()}<div class="m-0 mt-2-5 mb-1 row"><button type="button" class="btn primary" id="go" data-reads>${esc(FT.readPosting)}</button></div></div></details>`}</div>`;
    // "Get your tree" (step 5, 2026-11-05): the self-serve tree of step 4, offered where the read is; it needs a
    // session, so with none the link goes through the sign-in and back to the form with this role picked. Only with
    // the tree on and a sign-in anyone can use (or a session already held). cta get_tree: shown once per role per
    // visit, click on the press; its done is the tree form's own.
    const treeHref = `#/map?build=1&role=${encodeURIComponent(role.id)}`;
    const treeCta = buildOn() && skillTreeOn() ? `<div class="tree-cta"><b>${esc(FT.tree.heading)}</b><p class="small muted">${esc(fill(FT.tree.lead, { role: role.label }))}</p><a class="btn primary" id="get-tree" href="${esc(Auth.stored() || openOn() ? treeHref : `#/signin?next=${encodeURIComponent(treeHref)}`)}">${esc(FT.tree.button)}</a></div>` : "";
    page(`${ctx}${jobBox}${unread}${placeholder}${verdict}
      <p class="lead">${PERSONA[p.persona](p, field)} ${bold(esc(fill(FT.youShow, { count: `[[${coreHave} of ${core.length}]]`, role: role.label })))}</p>${core.length ? `<p class="small muted" data-fit-note>${esc(fill(FT.colsNote, { m: core.length }))}</p>` : ""}${standing}${postingBox}
      ${fitTabs}${fitBody}
      ${treeCta}
      ${openOn() ? `<section class="fit-project"><b>${esc(FT.project.heading)}</b><p class="small muted">${esc(fill(FT.project.lead, { role: role.label }))}</p><a class="btn primary" id="fit-project" href="${esc(projectHref(role.id, job ? ref : null))}">${esc(FT.project.button)}</a></section>` : ""}
      <p class="mt-5 small muted"><a href="#/role/${esc(role.id)}">${esc(fill(FT.backTo, { role: role.label }))}</a>${esc(FT.backAfter)}</p>`);
    wireWait(main, () => keepScroll(() => fitScreen(id)));
    const gt = $("#get-tree"); if (gt) { gt.onclick = () => { if (window.Capture) Capture.cta("get_tree", "click", { role_id: role.id }); }; if (!treeShown.has(role.id)) { treeShown.add(role.id); if (window.Capture) Capture.cta("get_tree", "shown", { role_id: role.id }); } }
    main.querySelectorAll("[data-ftab]").forEach(b => b.onclick = () => { state.fitTab = b.dataset.ftab; keepScroll(() => fitScreen(id)); });
    main.querySelectorAll("[data-fitmore]").forEach(b => b.onclick = () => { toggle(state.fitMore, b.dataset.fitmore); keepScroll(() => fitScreen(id)); });
    const si = $("#say-it"); if (si) si.onclick = () => { state.fitTab = "details"; state.open.add("sayit"); fitScreen(id); };
    $("#fit-level").onchange = e => { state.fitLevel = e.target.value; state.level = e.target.value; state.fit = null; fitScreen(id); };
    main.querySelectorAll("[data-skill]").forEach(b => b.onclick = () => select({ kind: "skill", id: b.dataset.skill }, true));
    main.querySelectorAll("details[data-k]").forEach(d => d.ontoggle = () => { d.open ? state.open.add(d.dataset.k) : state.open.delete(d.dataset.k); });
    $("#change").onclick = e => { e.preventDefault(); state.resume = null; state.fit = null; fitScreen(id); };
    const pd = $("#posting-disc"); if (pd) { pd.ontoggle = () => { state.postingOpen = pd.open; }; if (pd.open) wireFileDrop(async t => { await takePosting(role.id, t); fitScreen(id); }); else pd.addEventListener("toggle", () => { if (pd.open) wireFileDrop(async t => { await takePosting(role.id, t); fitScreen(id); }); }, { once: true }); }
    const pc = $("#posting-change"); if (pc) pc.onclick = () => { state.posting = null; store.set("posting", null); state.postingOpen = true; fitScreen(id); };
    const pf = $("#posting-forget"); if (pf) pf.onclick = () => { state.posting = null; store.set("posting", null); state.postingOpen = false; fitScreen(id); };
    renderAside();
  }
  // the posting on file (PLAN.md v16, step 9): kept in localStorage under `posting` like `course`, per role
  function postingFor(roleId) {
    if (!state.posting) { const saved = store.get("posting"); if (saved) state.posting = { ...saved, found: new Set(saved.found), subs: new Set(saved.subs || []) }; }
    return state.posting && state.posting.roleId === roleId ? state.posting : null;
  }
  async function takePosting(roleId, t) {
    const r = await Atlas.readPosting(t.text);
    state.posting = { roleId, name: t.name, text: t.text, found: r.found, subs: r.subs, lines: r.lines };
    store.set("posting", { roleId, name: t.name, text: t.text, found: [...r.found], subs: [...r.subs], lines: r.lines });
    state.postingOpen = false;
  }
  function postingForm() {
    return `${dropZone(FT.dropPosting)}
      <p class="small muted">${esc(FT.pastePosting)}</p><textarea id="paste" rows="6" aria-label="${esc(FT.postingAria)}" placeholder="${esc(FT.postingPlaceholder)}"></textarea>`;
  }
  // "N of the M skills this posting asks for are on your resume": M is the posting's skills that are this role's
  // (credentials left out), N those the fit shows (evidenced, in other words, or through a carrier)
  function postingSummary(asks, f) {
    const shown = new Set([...f.evid, ...f.trans, ...(f.through || [])].map(x => x.id));
    const m = asks.size, n = [...asks].filter(k => shown.has(k)).length;
    return { m, n };
  }

  // ---------- 6. check a course: which of the role's skills a syllabus teaches ----------
  async function courseScreen(id) {
    const g = await loadRole(id); const R = state.R, role = R.role;
    const CO = FT.course;
    crumbs([[Copy.explore.crumb, "#/explore"], [g.label, "#/field/" + g.id], [role.label, "#/role/" + role.id], [CO.crumb, null]]);
    if (!state.course) { const saved = store.get("course"); if (saved) state.course = { ...saved, found: new Set(saved.found) }; }
    const c = state.course && state.course.roleId === role.id ? state.course : null;
    // what a course can show, by kind (PLAN.md v14, decision 5); a course saved before the split is split here
    const split = c ? (c.teaches ? { teaches: c.teaches, named: c.named } : Atlas.courseSplit(c.found, R.skillById)) : null;
    const form = `${dropZone(CO.drop, c ? esc(fill(CO.read, { name: c.name })) : "")}
      <p class="small muted">${esc(CO.paste)}</p><textarea id="paste" rows="6" aria-label="${esc(CO.aria)}" placeholder="${esc(CO.placeholder)}">${c ? esc(c.text) : ""}</textarea>
      <div class="m-0 mt-3 mb-1 row"><button type="button" class="btn primary" id="go" data-reads>${esc(CO.button)}</button></div>`;
    // the level the count reads (2026-11-06: the role page's level carried over unseen), with a control to change it
    const seg = `<div class="seg course-level" role="group" aria-label="${esc(CO.level)}">${["all", ...Atlas.STEPS].map(s => `<button type="button" class="${state.level === s ? "on" : ""}" aria-pressed="${state.level === s}" data-course-level="${s}">${esc(s === "all" ? RL.allLevels : R.stepLabels[s])}</button>`).join("")}</div>`;
    let result = "";
    if (c) {
      const slice = sliceOf(); const { rows } = Atlas.grid(R, slice);
      const inGrid = rows.flat(2); const showable = x => Atlas.COURSE_KINDS.has((R.skillById[x.id] || {}).kind);
      // the skills most postings ask for that a course can show, at this level; with none there, at all levels, said so
      const pick = Routes.CourseCore.pick(rows[0].flat(), state.level === "all" ? rows[0].flat() : Atlas.grid(R, sliceOf("all")).rows[0].flat(), showable, state.level);
      // taught: skills of the four kinds a course can show; named: behaviours and practices the text mentions, listed apart,
      // not painted, not counted; "does not cover" is the craft among the most-asked skills that the text does not name
      const taught = inGrid.filter(x => split.teaches.has(x.id)), named = inGrid.filter(x => split.named.has(x.id)), core = pick.core, coreTaught = core.filter(x => split.teaches.has(x.id)), notTaught = core.filter(x => !split.teaches.has(x.id));
      const m = state.match && state.match.roleId === role.id ? state.match : null;
      const gapsCovered = m ? taught.filter(x => m.required.has(x.id) && !m.matched.has(x.id)) : [];
      state.paint = { roleId: role.id, matched: new Set(taught.map(x => x.id)), required: new Set(core.map(x => x.id)), presumed: new Set(), subs: new Set(Object.values(c.ev || {}).flatMap(e => [...(e.subs || [])])) };
      const tagOf = x => `<button type="button" class="tag good" data-skill="${esc(x.id)}">${esc(x.name)}${x.defining ? " ◆" : ""} <span class="subtle">${pct(x.share)}</span></button>`;
      const T5 = textOf(R.kinds);
      const namedHtml = named.length ? `<h2>${esc(CO.named)}</h2><div class="tags">${named.map(x => `<button type="button" class="tag" data-skill="${esc(x.id)}">${esc(x.name)} <span class="subtle">${pct(x.share)}</span></button>`).join("")}</div><p class="small muted">${esc(T5.how("behaviour"))} ${esc(CO.namedNote)} <a href="#/role/${esc(role.id)}/fit">${esc(CO.yourFit)}</a>.</p>` : "";
      result = taught.length || named.length ? `${taught.length ? `<h2>${esc(CO.teaches)}</h2><div class="tags">${taught.map(tagOf).join("")}</div>
        <p class="small muted">${pick.fellBack ? esc(fill(CO.coreNone, { level: R.stepLabels[state.level] })) + " " : ""}${esc(fill(CO.coreLine, { n: coreTaught.length, m: core.length, role: role.label }))}${gapsCovered.length ? " " + esc(fill(gapsCovered.length === 1 ? CO.coversOne : CO.coversMany, { n: gapsCovered.length, names: gapsCovered.map(x => x.name).join(", ") })) : m ? " " + esc(CO.coversNone) : ` <a href="#/role/${esc(role.id)}/fit">${esc(CO.checkFit)}</a> ${esc(CO.checkFitAfter)}`} ${esc(CO.shareNote)}</p>` : `<p class="notice">${esc(CO.noSkill)}</p>`}${namedHtml}
        ${notTaught.length ? `<h2>${esc(CO.notCover)}</h2><div class="tags">${notTaught.map(x => `<button type="button" class="tag bad" data-skill="${esc(x.id)}">${esc(x.name)}${x.defining ? " ◆" : ""}</button>`).join("")}</div><p class="small muted">${esc(CO.notCoverNote)}</p>` : ""}
        <h2>${esc(CO.onList)}</h2><p class="small muted">${esc(CO.onListNote)}</p>${flatSkills(R, slice, state.paint)}` : `<div class="notice"><b>${esc(CO.noneFound)}</b> ${esc(c.lines < 3 ? CO.tooShort : CO.checkText)}</div>`;
    }
    page(`<p class="eyebrow">${esc(fill(CO.eyebrow, { role: role.label }))}</p><h1>${esc(CO.heading)}</h1><p class="lead">${esc(fill(CO.lead, { role: role.label }))}</p><div class="filters">${seg}</div>${form}${result}<p class="mt-3 small muted"><a href="#/role/${esc(role.id)}">${esc(fill(FT.backTo, { role: role.label }))}</a></p>`);
    wireFileDrop(async text => { const r = await Atlas.readCourse(text.text); track("course_read", { role_id: role.id }); state.course = { roleId: role.id, name: text.name, text: text.text, found: r.found, teaches: r.teaches, named: r.named, ev: r.ev, lines: r.lines }; store.set("course", { roleId: role.id, name: text.name, text: text.text, found: [...r.found], ev: {}, lines: r.lines }); courseScreen(id); });
    main.querySelectorAll("[data-skill]").forEach(b => b.onclick = () => select({ kind: "skill", id: b.dataset.skill }, true));
    main.querySelectorAll("[data-course-level]").forEach(b => b.onclick = () => { state.level = b.dataset.courseLevel; state.fitLevel = null; state.fit = null; keepScroll(() => courseScreen(id)); });
    renderAside();
  }
  // a drop zone plus a paste box, for any text; `onText({ text, name })` runs when the person clicks the button. The
  // file waits here for the button (a paste can stand in for it), in this form's own `held`: never a résumé, never
  // another screen's.
  function wireFileDrop(onText) {
    let held = null;
    wireDrop(async file => {
      fileStatus(fill(RF.reading, { name: file.name })); processing("file");
      try {
        const text = await fileText(file), words = wordsOf(text);
        held = { text, name: file.name, words }; processing(null);
        fileStatus(words < 40 ? fill(RF.fewWords, { name: file.name, words }) : fill(RF.read, { name: file.name, words: fmt(words) }));
      } catch (e) { processing(null); held = null; fileStatus(fill(RF.cantRead, { message: e.message })); }
    });
    $("#go").onclick = async () => {
      const pasted = ($("#paste") || {}).value || "";
      const r = pasted.trim().length >= 20 ? { text: pasted, name: RF.pastedName } : held;
      if (!r) { fileStatus(RF.nothingText); return; }
      held = null; await onText(r);
    };
  }

  // ---------- 7. prepare for an event: who is in the room, what to say, what to build ----------
  const EV = Copy.fit.event, EVENTS = Object.keys(EV.kinds).map(k => [k, EV.kinds[k], EV.kindLines[k]]);
  async function eventScreen(gid) {
    const ix = await Atlas.index(); const g = ix.groups.find(x => x.id === gid);
    const GENERIC = await Atlas.genericSkills();
    if (!g) return explore();
    rememberField(g.id);
    if (g.set === "product") await Atlas.product();
    const kind =(location.hash.split("?")[1] || "networking").split("&")[0];
    crumbs([[Copy.explore.crumb, "#/explore"], [g.label, "#/field/" + g.id], [EV.crumb, null]]); showAside(null);
    const roles = g.roles.map(r => ix.roles[r]).sort((a, b) => b.nOpen - a.nOpen);
    const nameOf = id => (ix.skillById[id] || (productNames ? { name: productNames[id] } : null) || { name: id }).name;
    // a posting names its role by family ("pm" in the product set, the role's id elsewhere): the label, never the id
    const labels = Object.fromEntries(roles.flatMap(r => [[r.id, r.label], [r.family, r.label]]));
    const roleLabel = f => labels[f] || (ix.roles[f] || {}).label || "";
    // what sets a role apart: its defining skills, else its most asked skills that are not generic to every role
    const marks = r => (r.definingList.length ? r.definingList : r.asks.filter(a => !GENERIC.has(a.id) && ix.skillById[a.id] && !["credentials", "domain"].includes(ix.skillById[a.id].cluster))).slice(0, 2).map(a => a.id);
    const rg = state.resume ? await rough() : null;
    const coreOf = r => r.asks.filter(a => a.share >= Atlas.TIER.core && ix.skillById[a.id] && ix.skillById[a.id].cluster !== "credentials").map(a => a.id);
    const chips = `<div class="chips">${EVENTS.map(([k, t]) => `<a class="chip${kind === k ? " on" : ""}"${kind === k ? ` aria-current="page"` : ""} href="#/field/${esc(g.id)}/event?${k}">${esc(t)}</a>`).join("")}</div>`;
    let body = "";
    const nOpen = r => esc(fill(CM.nOpen, { n: fmt(r.nOpen) }));
    if (kind === "networking") {
      body = `<h2>${esc(EV.inRoom)}</h2><p class="small muted">${esc(fill(EV.inRoomLead, { field: g.label.toLowerCase() }))}</p>
        <div class="list">${roles.map(r => `<a class="r" href="#/role/${esc(r.id)}"><span class="t">${esc(r.label)}</span><span class="n">${nOpen(r)}</span><span class="m">${esc(fill(EV.askAbout, { names: marks(r).map(id => nameOf(id).toLowerCase()).join(", ") || EV.askWeek }))}</span></a>`).join("")}</div>
        <h2>${esc(EV.sayAbout)}</h2>${rg ? sayAboutYou(roles, rg, coreOf, nameOf, GENERIC) : `<p class="small muted"><a href="${esc(resumeHref())}" data-resume-link>${esc(EV.addResume)}</a> ${esc(EV.addResumeSay)}</p>`}
        <h2>${esc(EV.employers)}</h2><div id="employers"><p class="small muted">${esc(EV.loadingPostings)}</p></div>`;
    } else if (kind === "roundtable") {
      // owner's choice E5: the resume lines once at the top, then one card per role, the first open
      body = `${rg ? `<h2>${esc(EV.yourLines)}</h2><div id="yourlines"><p class="small muted">${esc(EV.readingRoles)}</p></div>` : ""}
        <h2>${esc(EV.roleByRole)}</h2><p class="small muted">${rg ? esc(EV.roleByRoleLead) : `<a href="${esc(resumeHref())}" data-resume-link>${esc(EV.addResume)}</a> ${esc(EV.roleByRoleNoResume)}`}</p>
        <div id="roundtable">${roles.map((r, i) => rg ? '' : `<details class="empbox"${i === 0 ? " open" : ""}><summary><span class="t">${esc(r.label)}</span><span class="n">${nOpen(r)}</span><span class="m">${esc(fill(EV.mostAsk, { names: join(coreOf(r).filter(id => !GENERIC.has(id)).slice(0, 3).map(id => nameOf(id))) }))}</span></summary><div class="box-body"><p class="small muted">${esc(fill(EV.mostAskList, { names: coreOf(r).filter(id => !GENERIC.has(id)).slice(0, 6).map(id => nameOf(id)).join(", ") }))} <a href="#/role/${esc(r.id)}">${esc(EV.openRole)}</a></p></div></details>`).join("")}${rg ? `<p class="small muted">${esc(EV.readingRoles)}</p>` : ""}</div>`;
    } else {
      // what to build: the skills most roles of the field ask for that the resume does not show, with the build step where one is written
      const count = {}; for (const r of roles) for (const id of coreOf(r)) count[id] = (count[id] || 0) + 1;
      const cands = Object.entries(count).filter(([id]) => !GENERIC.has(id) && (!rg || !rg.shown.has(id))).sort((a, b) => b[1] - a[1]).slice(0, 5);
      body = `<h2>${esc(EV.build)}</h2><p class="small muted">${rg ? esc(EV.buildLead) : `${esc(EV.buildNoResume)} <a href="${esc(resumeHref())}" data-resume-link>${esc(EV.addResume)}</a> ${esc(EV.buildNoResumeAfter)}`}</p>
        <ol class="next">${cands.map(([id, n]) => { const sk = ix.skillById[id] || {}; const steps = roles.filter(r => coreOf(r).includes(id)).map(r => buildSteps(sk, r.ladder).steps).find(x => x.length) || []; return `<li><b>${esc(nameOf(id))}</b><span class="why">${esc(n === 1 ? EV.askedByOne : fill(EV.askedByMany, { n }))}${steps.length ? ` ${stepHtml(practise(steps))}` : " " + esc(EV.noStep)}</span></li>`; }).join("") || `<li>${esc(EV.nothingLeft)}</li>`}</ol>`;
    }
    page(`<h1>${esc(EV.heading)}</h1><p class="lead">${esc(fill(EV.lead, { field: g.label }))}</p>${chips}${body}`);
    if (kind === "roundtable" && rg) Atlas.fieldMatches(g.id, state.resume.text).then(res => {
      if (!location.hash.startsWith(`#/field/${g.id}/event`)) return;
      const el = $("#roundtable"); if (!el) return;
      const askName = x => x.slot === "__domain" ? EV.industryKnown : x.slot === "__ai" ? EV.aiWork : x.slotName;
      const per = roles.map(r => { const rows = res[r.id].rows.filter(x => x.tier !== "diff");
        return { r, have: rows.filter(x => (x.status === "evidenced" || x.status === "transferable") && !GENERIC.has(x.slot)).sort((a, b) => b.w - a.w).slice(0, 3), ask: rows.filter(x => (x.status === "gap" || x.status === "thin") && !GENERIC.has(x.slot)).sort((a, b) => b.w - a.w).slice(0, 2) }; });
      // the lines: each resume line that shows a skill, once, with how many of the roles it fits
      const lines = new Map();
      for (const { have } of per) for (const x of have) if (x.lines[0]) { const t = x.lines[0].text, e = lines.get(t) || { text: t, skills: new Set(), roles: 0, say: null }; e.skills.add(x.name); e.roles++; if (x.status === "transferable") { const s = ix.skillById[x.id]; if (s) e.say = textOf(ix.M.meta.kinds).line(s, [`role:${r.family}`, r.group]).text; } lines.set(t, e); }
      const top = [...lines.values()].sort((a, b) => b.roles - a.roles).slice(0, 3);
      const yl = $("#yourlines"); if (yl) yl.innerHTML = top.length ? `<ol class="next">${top.map(e => `<li><b>${esc([...e.skills].slice(0, 2).join(", "))}</b>: “${esc(e.text.length > 160 ? e.text.slice(0, 157) + "…" : e.text)}”<span class="why">${esc(fill(EV.fits, { n: e.roles, m: roles.length }))}${e.say ? ` ${esc(EV.sayLike)} <b>${esc(e.say)}</b>` : ""}</span></li>`).join("")}</ol>` : `<p class="small muted">${esc(EV.noLines)}</p>`;
      el.innerHTML = per.map(({ r, have, ask }, i) => {
        const summary = `${esc(have.length ? fill(EV.leadWith, { names: join(have.slice(0, 2).map(x => x.name)) }) : EV.nothingLead)}${ask.length ? esc(fill(EV.mayAsk, { names: join(ask.map(askName)) })) : ""}`;
        const line = x => x.lines[0] ? `<span class="small muted">“${esc(x.lines[0].text.length > 120 ? x.lines[0].text.slice(0, 117) + "…" : x.lines[0].text)}”</span>` : "";
        return `<details class="empbox"${i === 0 ? " open" : ""}><summary><span class="t">${esc(r.label)}</span><span class="n">${nOpen(r)}</span><span class="m">${summary}</span></summary><div class="box-body">${have.length ? `<ul class="plain">${have.map(x => `<li><b>${esc(x.name)}</b> <span class="subtle" data-measure="${esc(fill(EV.roleMeasure, { share: pct(x.w), role: r.label }))}">${pct(x.w)}</span> ${line(x)}</li>`).join("")}</ul>` : `<p class="small muted">${esc(EV.showsNone)}</p>`}${ask.length ? `<p class="small muted">${esc(fill(EV.mayAskList, { names: ask.map(askName).join(", ") }))}</p>` : ""}<p class="small"><a href="#/role/${esc(r.id)}">${esc(EV.openRole)}</a></p></div></details>`; }).join("");
    }).catch(e => { const el = $("#roundtable"); if (el) el.insertAdjacentHTML("afterbegin", `<p class="notice">${esc(EV.readFailed)}</p>`); console.error(e); });
    if (kind === "networking") Atlas.fieldJobs(g.id).then(jobs => { if (!location.hash.startsWith(`#/field/${g.id}/event`)) return; const by = {}; for (const j of jobs) if (j.open) { const e = by[j.company] ||= { n: 0, roles: new Set() }; e.n++; e.roles.add(j.family); } const top = Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 12); const el = $("#employers"); if (el) { const draw = all => { el.innerHTML = `<div class="list">${top.slice(0, all ? 12 : 5).map(([c, e]) => `<div class="r"><span class="t">${esc(c)}</span><span class="n">${esc(fill(CM.nOpen, { n: fmt(e.n) }))}</span><span class="m">${[...e.roles].map(roleLabel).filter(Boolean).slice(0, 4).map(esc).join(", ")}</span></div>`).join("")}</div>${top.length > 5 ? `<p class="mt-2 small"><button type="button" class="linkish link" id="emp-all">${esc(all ? EV.fewer : fill(EV.allN, { n: top.length }))}</button></p>` : ""}`; const b = $("#emp-all"); if (b) b.onclick = () => draw(!all); }; draw(false); } }).catch(e => { const el = $("#employers"); if (el) el.innerHTML = `<p class="small muted">${esc(EV.loadFailed)}</p>`; console.error(e); });
  }
  function sayAboutYou(roles, rg, coreOf, nameOf, GENERIC) {
    const count = {}; for (const r of roles) for (const id of coreOf(r)) if (rg.shown.has(id) && !GENERIC.has(id)) count[id] = (count[id] || 0) + 1;
    const top = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return top.length ? `<p class="small muted">${esc(EV.fromResume)}</p><div class="tags">${top.map(([id]) => `<span class="tag good">${esc(nameOf(id))}</span>`).join("")}</div>` : `<p class="small muted">${esc(EV.noSkillYet)}</p>`;
  }

  // ---------- about the data ----------
  const niceDate = d => { const [y, m, day] = String(d || "").split("-"); const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; return m && day ? `${Number(day)} ${names[Number(m) - 1]} ${y}` : esc(d); };
  // employers by where they come from: the Fortune 500 list, venture-backed startups, and the employers added for the MBA set
  const origins = cs => { const n = { fortune: 0, startup: 0, mba: 0 }; for (const c of cs) n[c.group === "startup" ? "startup" : c.group === "mba_employer" ? "mba" : "fortune"]++; return n; };
  // About (v19 B5; rewritten 2026-12-05): what the site is now (the projects first, then Browse jobs and Who to meet,
  // and Classes with the alumni line only for an address that opens them), what it counts (from the data), how it reads
  // a posting, and Privacy: the one place that says what we keep (owner, 2026-12-05), drawn whole with no flag
  // conditions. The page draws once: the class count and the product set's roles arrive late and fill their own cells
  // (#ab-classes, #ab-roles), so the scroll and an open list stay as they are (2026-11-06).
  async function about() {
    const [ix, counts] = await Promise.all([Atlas.index(), openCounts()]);
    const AB = Copy.about;
    crumbs([[AB.crumb, null]]); showAside(null);
    const M = ix.M, o = origins(M.meta.companies), n = homeCounts(ix, counts);   // the same open count as home and Find jobs
    const top = (cs, k) => cs.slice().sort((a, b) => b.n - a.n).slice(0, k).map(c => `${esc(c.name)} <span class="muted">${fmt(c.n)}</span>`).join(" · ");
    const fact = (v, l, id) => `<div class="fact"${id ? ` id="${id}"` : ""}><b>${v}</b><span>${esc(l)}</span></div>`;
    const term = (window.ClassScreens && ClassScreens.termLabel()) || "Spring 2027";
    const gate = campusGate(), verbs = Door.verbs(doorKept().email, {}, null, CAMPUSES || []).filter(v => v.open);
    const classesOpen = verbs.some(v => v.key === "classes");
    page(`<div id="about"><h1>${esc(AB.heading)}</h1>
      <p class="lead">${esc(AB.lead)} ${esc(AB.counts[classesOpen ? 4 : 3])}</p>
      <h3>${esc(AB.projects)}</h3>
      <p class="small">${esc(AB.projectsLine)}</p>
      <h3>${esc(AB.jobs)}</h3>
      <p class="small">${esc(techShown() ? AB.jobsLineTech : AB.jobsLine)}</p>
      <h3>${esc(AB.network)}</h3>
      <p class="small">${esc(AB.networkLine)}${gate.flag ? " " + esc(AB.networkAlumni) : ""}</p>
      ${classesOpen ? `<h3>${esc(AB.classes)}</h3>
      <p class="small">${esc(fill(AB.classesLine, { term }))}</p>` : ""}
      <h3>${esc(AB.count)}</h3>
      <div class="about-facts">${fact(fmt(n.nOpen), AB.facts.open)}${fact(fmt(n.nCompanies), AB.facts.employers)}${fact(fmt(roleCount(ix)), AB.facts.roles, "ab-roles")}${classesOpen ? fact("—", fill(AB.facts.classes, { term }), "ab-classes") : ""}</div>
      <p class="small">${esc(fill(AB.countLine, { date: niceDate(M.meta.generated), fortune: fmt(o.fortune), startups: fmt(o.startup), mba: fmt(o.mba) }))}</p>
      ${disc("about-top", esc(AB.topEmployers), `<p>${top(M.meta.companies, 15)}</p>`)}
      <h3>${esc(AB.howRead)}</h3>
      <p class="small">${esc(AB.howReadLine)}</p>
      <p class="small">${esc(AB.editorial)}</p>
      <section id="about-privacy" aria-labelledby="about-privacy-h"><h3 id="about-privacy-h">${esc(AB.privacy)}</h3>
      ${aboutPrivacy().map(k => `<p class="small" data-privacy="${k}">${esc(k === "privacyExtras" ? aboutExtrasLine(AB) : AB[k])}</p>`).join("")}</section></div>`, true);
    const cell = sel => location.hash.startsWith("#/about") ? main.querySelector(sel) : null;
    // the product set's roles join the index's when it loads (roleCount): the roles fact counts them in its own cell
    Atlas.product().then(() => { const r = cell("#ab-roles b"); if (r) r.textContent = fmt(roleCount(ix)); }).catch(console.error);
    if (window.Catalog && classesOpen) Catalog.loadCatalog().then(d => { const el = cell("#ab-classes b"); if (el) el.textContent = fmt(d.classes.length); }).catch(() => { });
  }
  // the Privacy part's paragraphs, in order (Copy.about): every one drawn, whatever the flags; the one on "Add more
  // about you" (privacyExtras, built by aboutExtrasLine) joins after the resume's only while that box is shown
  // (openExtrasOn, 2026-12-05), so with the flag off the part is as before
  const ABOUT_PRIVACY = ["privacyEmail", "privacyTyped", "privacyResume", "privacySell", "privacyRemove"];
  // the thread's two server reads (owner, 2026-12-07), each only while its switch and the chat intake are on, so with
  // either off the part is as before: a link's sentences join the paragraph on "Add more about you" (privacyLink), and
  // the company lookup has its own paragraph after it (privacyCompany)
  const aboutLinkOn = () => chatIntakeOn() && cfgOn("LINK_READER_ENABLED"), aboutCompanyOn = () => chatIntakeOn() && cfgOn("COMPANY_LOOKUP_ENABLED");
  const aboutPrivacy = () => (openExtrasOn() ? ABOUT_PRIVACY.flatMap(k => k === "privacyResume" ? [k, "privacyExtras"] : [k]) : ABOUT_PRIVACY)
    .flatMap(k => k === "privacySell" && aboutCompanyOn() ? ["privacyCompany", k] : [k]);
  // with screenshots on (extrasImageOn), the owner's three sentences: what is sent, the screenshot's reader, "either"
  const aboutExtrasLine = AB => (extrasImageOn() ? [AB.privacyExtrasSent, AB.privacyExtrasShot, AB.privacyExtrasStoreBoth] : [AB.privacyExtrasSent, AB.privacyExtrasStore]).concat(aboutLinkOn() ? [AB.privacyLink] : []).join(" ");

  // the footer is the About link alone (owner's feedback 2026-11-01; named as the page since 2026-11-06): the count
  // and the refresh date it carried live on #/about, from the same number as home and Find jobs

  route();
})();
