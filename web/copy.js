/* The strings the screens own (v19 B6, "How to write"): one pure table, grouped by screen, that every other script
   reads. Loaded first in index.html (window.Copy); in node, require("web/copy.js"), and launcher.js, network.js,
   jobs.js, gameshell.js and app.js require it themselves when Copy is not on the global.
   The rule, from the brief: sentences of at most 20 words, active voice, simple words (never utilize, leverage,
   facilitate, via, in order to), American spelling, no bare codes, plain-language names, and never a percentage or a
   score in what a person reads about a fit: bands and "N of M". `node evals/copy.mjs` checks every string here, and
   tests/web/copy.test.mjs fails on the first offender.
   What is not here: the sentences web/evidence_text.js builds about a skill from the data, and the lines the screens
   build from the data (counts, "N of M", names), except as templates. A template carries {name} slots and is filled
   with Copy.fill(template, { name: value }); a slot left unfilled stays as it is, so a screen never prints "undefined".
   The pure tables Door.COPY (app.js), Intake (app.js), Launcher.COPY and Network.COPY are views over this table. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.Copy = factory(); if (root.CONFIG && root.CONFIG.ACCOUNTS_ENABLED) root.Copy.withAccounts(root.Copy); if (root.CONFIG && root.CONFIG.FRONT_DOOR_ENABLED) root.Copy.withFront(root.Copy); }   // config.js loads first
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => vars && vars[k] != null ? String(vars[k]) : m);
  // a role's label as a common noun inside a sentence ("for {role} roles"): each word lower case except one with a
  // capital after its first letter or no lower-case letter at all (FP&A, AI, ML / UX, SDR, M&A, iOS stay as written);
  // a trailing "role" or "roles" goes, so the template's own "roles" never doubles. tests/web/copy.test.mjs runs it
  // over every role label of the three sets.
  const roleNoun = label => String(label || "").trim().replace(/\s+roles?$/i, "").split(/(\s+)/)
    .map(w => /^\s+$/.test(w) || !/[a-z]/.test(w) || /.[A-Z]/.test(w) ? w : w.toLowerCase()).join("");

  // What we keep, what we do not keep and what stays in the browser is said on the About page alone (owner,
  // 2026-12-05: about.privacy*); no other screen carries a privacy line. With the front door there is no exception: the
  // projects' line (map.open.projects.kept) is drawn only with the front door off.

  // ---------- common: the shell, the forms every screen shares, the bands, the legend ----------
  const common = {
    title: "GradBuddy",
    home: "Home",
    back: "← Back",
    backHome: "← Home",
    close: "Close",
    edit: "Edit",
    editLower: "edit",
    change: "change",
    open: "Open",
    openLower: "open",
    openArrow: "open →",
    done: "Done",
    resetFilters: "Reset filters",   // the role page's filters drawer: every filter back to its default
    all: "All",
    notNow: "Not now",
    loading: "Loading…",
    loadingRoles: "Loading the roles…",
    // the top bar's short labels, named by task (owner, 2026-12-02; the routes keep their names); Projects is the map's
    // section (#/map, 2026-11-10). `barShort` is what a phone shows where a label would not fit (style.css)
    bar: { jobs: "Browse jobs", skills: "Recommended for you", build: "Projects", classes: "Classes", network: "Who to meet" },
    barShort: { jobs: "Jobs", skills: "For you" },
    // the theme button's name (2026-11-08): what a press does. From the device's theme it shows the other one, and
    // the next press follows the device again (Routes.Theme)
    themeTo: "Switch to the {theme} theme",
    themeToDevice: "Follow your device's theme",
    themeNames: { light: "light", dark: "dark" },
    railTab: "Your fit",
    tipLabel: "What this means",
    failHeading: "Something did not load",
    failLine: "{message}. Reload the page. If it happens again, the data files may be missing.",
    nOpen: "{n} open",
    // the résumé form: a drop zone and what the reader found (no paste box since 2026-11-01, owner's feedback: a file only)
    resume: {
      drop: "Drop a PDF, DOCX or TXT here",
      dropShort: "Drop a PDF, DOCX or TXT",
      or: "or",
      choose: "choose a file",
      using: "Using {name} ({words} words read).",
      forget: "Forget it",
      forgotten: "Forgotten.",
      // the processing state (owner, 2026-11-01): the drop zone turns into a short list of steps while the file is read,
      // matched and sent once to the model; nothing else on the screen moves until it is done
      steps: { file: "Reading your file", match: "Matching it to the postings", infer: "Identifying skills based on your experience" },
      wait: "This takes a few seconds. The screen updates on its own.",
      reading: "Reading {name}…",
      fewWords: "{name}: we read only {words} words. If this is a scan, try a text or DOCX export.",
      read: "{name}: {words} words read.",
      cantRead: "Could not read that file: {message}",
      // the posting and course forms, which keep their paste box (wireFileDrop)
      nothingText: "Add a file or paste some text first.",
      pastedName: "pasted text",   // a pasted posting or course text
    },
    // the bands of fit, in order; never a score
    bands: { different: "New to the field", related: "Relevant foundation", in_range: "Qualified for the role", strong: "Strong match" },
    // the legend on the rail, one row per mark
    legend: {
      heading: "How to read this",
      share: "% of postings that ask for the skill",
      defining: "sets this role apart from other roles",
      grows: "asked more at senior levels",
      have: "already on your résumé",
      gap: "a gap this role requires",
      presumed: "presumed from a role you held, not shown on your résumé",
      known: "you got it right in a game",
      other: "on your résumé in other words; postings say it differently",
      through: "a way of working, shown through a skill on your résumé",
      inferred: "inferred from your experience; the line that suggested it is below",
    },
    // the one intake box's send
    sending: "Sending…",
    sendFailed: "That did not go through. Check the address and try again.",
    // under the door's and a box's Tally form while it loads (web/doors.js, v19 B7); gone once it draws or the native
    // form takes its place
    loadingForm: "Loading the form…",
  };

  // ---------- the door (#/), v19 B2: the owner's words ----------
  const door = {
    heading: "Welcome to GradBuddy.",
    // intro[0] and inside are the owner's words verbatim (2026-11-01), over the 20-word rule: evals/copy_lib.mjs
    // OWNER_WORDS lets exactly these texts through; any edit to them meets the rule again
    intro: ["GradBuddy helps students with the things they care about most: finding jobs, taking advantage of networking opportunities, making classwork relevant, and more.", "We spent the past few weeks on a few of those pieces & we want to share."],
    inside: "Inside: get portfolio projects written for the role you want, find jobs for grad students, see what skills each role asks for, search classes by career relevance, and find people to meet.",
    email: "Your email", emailPlaceholder: "user@school.edu",
    where: "What are you studying?", pick: "Pick one",
    // under the email (2026-11-06): {schools} are the campuses with a loaded roster (app.js Door.schoolLine), the only
    // addresses that open Find classes; no line when no campus has one
    school: "A {schools} email also opens Classes.",
    button: "Continue", skip: "Skip for now",
  };

  // ---------- home (#/home): the four verbs and Build skills, one line each ----------
  const home = {
    heading: "What do you want to do?",
    // {jobs} and {companies} are counts in words, rounded down (Door.thousands, hundreds); {roles} is the exact count the
    // launcher and Explore say, and lineAll stands in until the product set's roles are counted (2026-11-08)
    verbs: {
      jobs: { title: "Browse jobs", line: "Search over {jobs} open jobs in popular fields for grad students, from over {companies} companies." },
      skills: { title: "Recommended for you", line: "Explore {roles} roles and see how your experience and skills match up.", lineAll: "Explore every role and see how your experience and skills match up." },
      // the map's card (owner, 2026-11-11), after Explore careers while the tree is on; `invite` follows the line for a
      // visitor with no session while accounts are off, who meets the invited sign-in on a click
      build: { title: "Projects", line: "Find portfolio projects that build the skills your target roles ask for. Share what you ship to get referrals.", invite: "It opens by invite today." },
      classes: { title: "Classes", line: "Pick Spring 2027 classes that are relevant to the job you want." },
      network: { title: "Who to meet", line: "Find the hiring managers, recruiters, alumni and faculty to meet for a role, and what to say." },
    },
    // one line over the cards after #/classes or #/professor sent a visitor home (app.js route(), Door.reach): {schools}
    // are the campuses with a loaded roster (Door.schoolLine's list); the link goes to the door (#/)
    classesOnly: "Classes is for {schools} email addresses today.",
    classesClosed: "Classes is not open yet.",
    changeEmail: "Change your email →",
    // what the person has in hand (2026-12-02), over the cards once anything is kept; each line is a link
    hand: {
      heading: "What you have so far",
      resume: "Your résumé", resumeOn: "{name} is on file. Every screen reads it.", resumeOff: "None yet. Add it and every screen sorts by your fit.",
      jobs: "Your jobs", applied: "{n} applied", appliedOne: "1 applied", opened: "{n} opened, not applied", openedOne: "1 opened, not applied",
      roles: "Roles you saved", roleOne: "A role you saved", moreRoles: "and {n} more",
      project: "Your project", projects: "Your projects", projectsN: "{n} projects to pick from", projectsOne: "1 project to open",
    },
  };

  // ---------- the intake box (v19 B5): the one call to action ----------
  const intake = {
    // the heading names what comes next, per surface (2026-11-06: "GradBuddy is coming soon" read odd on GradBuddy);
    // `heading` is the one Stage.cta reads
    heading: "Next: more help with your search.",
    headings: {
      skills: "Next: projects that build your gaps.",
      network: "Next: events near you.",
      classes: "Next: classes as proof of your skills.",
      positioning: "Next: advice on your résumé.",
    },
    line: {
      skills: "GradBuddy will give you personalized projects. Each one builds a skill you need. Each one aims at the roles, industries and companies you want.",
      network: "GradBuddy will find events near you that fit your role. It will show you who to meet and what to say.",
      classes: "GradBuddy will turn your classes into proof of the skills you need.",
      // the role rail's "Help me improve my positioning" (2026-11-01)
      positioning: "GradBuddy will read your résumé against the roles you want and tell you what to change. It will show you how to say what you have done so it lands.",
    },
    email: "Email",
    button: "Notify me",
    done: "Got it. We will be in touch.",
    // the one data-built line over the picker's box, when a role is chosen and the person's fit leaves gaps
    gapsLine: "These are your gaps for {label}. The classes below say which they cover.",
  };

  // ---------- About you (#/you): two questions, the résumé, the summary ----------
  const you = {
    crumb: "About you",
    heading: "About you",
    // the questions, in order: key, title, options as [id, label, examples]; the fields question lists the index's groups.
    // "Where are you in your search?" went on 2026-12-02 (owner): it changed little on screen
    questions: [
      { key: "where", title: "What are you studying?", options: [["business", "Business, management or finance", "MBA, Tech MBA, Master in Management, Master in Finance"], ["analytics", "Analytics or data science", "MSBA, Business Analytics & AI, Data Science & Decision Analytics, ORIE"], ["cs", "Computer science or software", "MEng CS, software engineering"], ["ece", "Electrical, hardware or systems", "MEng ECE, robotics, embedded"], ["infosci", "Information science, design or health/urban tech", "Connective Media, Health Tech, Urban Tech, MS Design Technology"]] },
      { key: "fields", title: "Which fields interest you?", multi: true, hint: "Pick as many as you like, or none." },
    ],
    whereShort: { business: "Business", analytics: "Analytics", cs: "CS", ece: "ECE", infosci: "Info science" },
    productExamples: "Product manager · Product marketing",
    next: "Next →",
    addResume: "Add your résumé",
    resumeLead: "We read it to find the roles that fit what you have done.",
    showRoles: "Show my roles →",
    // the résumé step opened from a screen that wants its place back (Find jobs, Networking): a chosen file is kept and
    // the step goes back there; this button goes back with what is on file
    readBack: "Go back →",
    skip: "Skip for now",
    // the summary
    lead: "What you told us and what your résumé shows. Change any answer; the fields below follow.",
    answers: "Your answers",
    study: "What you study",
    fields: "Fields you picked",
    notAnswered: "Not answered",
    noFields: "None yet; your résumé decides",
    resume: "Your résumé",
    // the saved state (the visitor journey, step 3, 2026-11-05): what a sign-in keeps, and the button that forgets it
    saved: "Saved to your account.",
    forget: "Forget what you saved",
    forgetLine: "Deletes your answers, your hearts and your saved reads from your account. This browser keeps its own copy.",
    forgetting: "Forgetting…",
    forgotten: "Forgotten.",
    forgetFailed: "That did not go through. Try again in a moment.",
    // the hearts (step 5, 2026-11-05): the roles the person saved, listed here with their hearts
    savedRoles: "Roles you saved",
    noSaved: "None yet. The heart on a role keeps it here.",
    resumeLine: "{words} words, read in your browser and once by our AI reader",
    // the same line when the AI reader did not answer (no key on the host, a time-out): the browser read alone
    resumeLineLocal: "{words} words, read in your browser",
    replace: "replace",
    closest: "Your closest matches",
    noRole: "No role yet",
    noResume: "No résumé yet.", addOne: "Add one", addOneAfter: "and we point you to the fields it fits.",
    fitFields: "Fields that fit you, and why",
    noFitFields: "Pick a field or add a résumé and they appear here.",
    games: "What you know, from the games",
    gamesLead: "What the games recorded in this browser, role by role. The asks you got right, the ladders you sorted, the postings you read, the demand pairs you saw.",
    asksKnown: "{n} of {m} asks known", ladderSorted: "{n} level ladder sorted", laddersSorted: "{n} level ladders sorted", postingRead: "{n} posting read", postingsRead: "{n} postings read", pairSeen: "{n} demand pair seen", pairsSeen: "{n} demand pairs seen", played: "played",
    exploreFields: "Explore your fields →",
    startOver: "Start over",
    // Start over asks once before it forgets anything
    startOverAsk: "Start over? This forgets your answers and your résumé on this device.",
    startOverYes: "Start over", startOverKeep: "Keep",
    // why a field fits: the reason beside it
    why: { picked: "You picked it", held: "You have {role} experience", close: "Your résumé reads close to {role}" },
    // the profile strip on Explore
    strip: { chosen: "chosen", fromResume: "from your résumé", noField: "no field from your résumé yet", noResume: "no résumé yet" },
    // About you drawn inside another screen (app.js youInline: home, Networking) and its one-line summary once answered
    inline: {
      heading: "About you",
      lead: "Two quick questions and an optional résumé. The screens use your answers to pick what comes first.",
      done: "Done",
      skip: "Skip for now",
      // over the bar (app.js You.steps): the bar has one step per question and one for the résumé, and so does the count
      step: "Step {i} of {n}",
      lastStep: "Step {n} of {n}: your résumé, optional",
      summaryAria: "What you told us",
      noWhere: "program not answered", noFields: "no fields picked",
      resumeOn: "{name} on file", noResume: "no résumé on file",
    },
  };

  // ---------- Explore (#/explore) and a field (#/field/<id>) ----------
  const explore = {
    saved: "Saved:",   // the strip of hearted roles above the fields (step 5, 2026-11-05)
    // "Explore careers" is the launcher (#/skills); this screen has its own name (2026-11-06)
    crumb: "All fields",
    heading: "The fields and their skills",
    counts: "{fields} fields, {roles} roles.",
    pickField: "Pick a field.",
    fitFirst: "The ones that fit you come first.",
    mapLead: "Select a skill to see who asks for it. Point to or tap a field to light the skills that set it apart.",   // the first tap lights, the second opens (2026-11-08)
    countsTip: "Counts are open postings in the US: business fields refreshed {date}{product}.",
    countsTipProduct: ", Product scraped {date} ({n} worldwide)",
    findSkill: "Find a skill",
    viewAria: "View", gridView: "Fields as cards", mapView: "Skill map",   // the names of the ▦ and ⊞ buttons
    key: { have: "Already on your résumé", todo: "Gaps these roles require", quiet: "Other skills: select a dot to see its name", top: "The 35 skills most postings ask for", rest: "The rest: select a dot to see its name", you: "Fields your answers and résumé point to" },
    fieldsAlone: "Show the fields alone", allSkills: "Show all skills",
    example: "e.g. {names}", moreRole: ", +{n} more role", moreRoles: ", +{n} more roles",
    loading: "loading…",
    // the skill map's card (web/skillmap.js): the mean share over the roles the map shows, the count Explore says
    card: { share: "{share} of a role's postings ask for it, on average over the {n} business and product roles.", shareTech: "{share} of a role's postings ask for it, on average over the {n} tech roles.", askedMost: "Asked for most by", fieldsMost: "Fields that ask for it most", together: "Often asked for together" },
    // the skill map's route planner (web/skillmap.js planner): from a field to a role
    plan: {
      aria: "Route planner", label: "Plan a route", from: "from", to: "to", fromAria: "From field", toAria: "To role",
      show: "Show route", clear: "Clear", finding: "Finding the route…", notRead: "not read",
      route: "Shortest route from {from} to {role}:", hop: "hop", hops: "hops",
      blue: "The blue number is the share of {role} postings that ask for it.",
      oneSkill: "a skill", skills: "{n} skills",
      shown: "{skills} your résumé shows.", shownNone: "Your résumé shows none of them yet.",
      buildNext: "Build next:", ofPostings: "of {role} postings",
      sameField: "{role} is a {field} role: pick a role in another field.",
      par0: "{field} already starts on one of the skills that set {role} apart: {skill}.",
      noRoute: "No route on the board for this pairing.",
      failed: "Could not plan the route: {message}.",
    },
    // a field
    field: {
      roles: "{n} roles", role: "1 role",
      openPostings: "{n} open postings",
      biggestFirst: "The biggest first.",
      green: "Green: a rough read of your résumé; open a role for your band of fit.",
      map: "See {field} on the skill map →",
      hover: "Select a skill in the chart to see what it means. Point to or tap a role to light its skills in the chart.",
      axis: "% of {field} postings that ask for the skill",
      axisMeasure: "The share of {field} postings that ask for the skill, averaged over the field's roles. {postings}",
      recent: "The count takes recent postings, open and closed over the last year.", open: "The count takes open postings.",
      have: "already on your résumé", todo: "gaps these roles require",
      held: "you held this role", close: "your résumé reads close to it",
      standsOut: "Stands out for {names}", asksMost: "Asks most for {names}",
      when: "Open postings in the US{refreshed}{world}.", refreshed: ", refreshed {date}", scraped: ", scraped {date}", world: "; {n} worldwide",
      // the chart's lanes (web/skillmap.js chart(); which skills: Atlas.fieldChart)
      lanes: { craft: "{field} craft", people: "Working with people", every: "Asked in every field", todo: "Gaps these roles require", have: "Already on your résumé", loading: "Loading this field…" },
    },
    // the level filter on a field's roles and on Explore careers' role lists (web/levels.js); the boxes' words are
    // Find jobs' (Copy.jobs.levels, levelsTech)
    levels: {
      legend: "Levels",
      measure: "Each role card shows the share of its postings at each level, in the names its own ladder uses. Product roles count open postings. The other roles count a year of postings, open and closed.",
      fromResume: "Checked to match your résumé.",
      hidden: "{n} roles have no postings at these levels.", hiddenOne: "1 role has no postings at these levels.",
      showAll: "Show all levels",
      none: "Check a level to see its roles.",
      sorted: "Most postings at your levels first.",
    },
    // Explore roles, redesigned (CONFIG.EXPLORE_ROLES_ENABLED, 2026-12-08; web/explore.js). `start`: #/explore from the
    // person; `page`: a role's page; `skill`: one skill in the right sidebar. No percentage anywhere: shares in words.
    start: {
      crumb: "Explore roles",
      ask: "Which role are you curious about?",
      boxLabel: "A role or a job title",
      placeholder: "Type a role or a job title",
      look: "Look",
      none: "No role matches that yet. Try another word, or browse the fields.",
      pickBelow: "Or pick one below. I show where you stand for it.",
      goal: "Your goal",
      closest: "Closest to your résumé",
      shows: "You already show {names}.",
      see: "See where I stand",
      seeAria: "See where I stand for {role}",
      noResume: "Add your résumé and I show the three roles closest to it.",
      addResume: "Add your résumé",
      browse: "Browse all {n} fields",
      browseLead: "Each field holds its roles. Open one to see them.",
      map: "See the fields on a skill map",
    },
    page: {
      back: "Explore roles",
      postings: "{n} open postings", posting: "1 open posting",
      employers: "{n} employers", employer: "1 employer",
      facts: "{postings} at {employers}",
      levelShown: "Level shown: {level}",
      levelPostings: "{n} postings at this level", levelPosting: "1 posting at this level",
      levelAll: "every level",
      changeLevel: "Change level",
      levelAria: "Level",
      allLevels: "Every level",
      standTitle: "Here is where you stand for {role}.",
      standBand: "Your résumé reads as {band}.",
      standNext: "If you show {names}, it reads as {next}.",
      // when the matcher's what-if is not the skills drawn under To build, or the view is small: no band promised
      standBuild: "Under \u201cTo build\u201d are the skills postings ask for most that your résumé does not show yet.",
      standCount: "You show {n} of the {m} skills most {role} postings ask for.",
      standReading: "I am reading your résumé for this role.",
      bandWords: { different: "new to the field", related: "a relevant foundation", in_range: "qualified for the role", strong: "a strong match" },
      lists: { show: "You already show", close: "You are close", build: "To build" },
      listsAria: "Where you stand, in three lists",
      closeNote: "Your résumé shows the work, not the words a posting uses.",
      empty: { show: "Nothing here yet.", close: "Nothing here yet.", build: "Nothing left to build among these." },
      tapNote: "Tap a skill to see how often postings ask for it and how to build it.",
      most: "What the postings ask for most",
      askResume: "Add your résumé and I show where you stand for this role.",
      addResume: "Add your résumé",
      buildHeading: "Build what is missing",
      buildLead: "I can write three projects that build the skills under “To build”.",
      buildLeadRole: "I can write three projects for this role.",
      classLine: "{code} covers {names}.",
      project: "Get three projects for this role",
      seeClass: "See the class",
      findClass: "Find a class",
      meet: "Who to meet",
      jobs: "Open jobs",
      everything: "Everything the postings ask for · {skills} in {groups}",
      previewMore: "{names} and {n} more groups, each with how often postings ask for it.",
      previewOne: "{names} and 1 more group, each with how often postings ask for it.",
      previewAll: "{names}, each with how often postings ask for it.",
      // the old page's ways onward, one tap away (the review of 2026-12-08: everything the page had stays)
      more: { heading: "More for this role", game: "Play Know the role", course: "Check a course against these skills", fit: "See every skill matched to your résumé" },
      skillsN: "{n} skills", skillOne: "1 skill", groupsN: "{n} groups", groupOne: "1 group",
      credentials: "Credentials",
      industries: "Industries",
      // a share in words, never a percentage (owner, 2026-12-08: "about 6 in 10")
      share: { about: "about {n} in 10", nearlyAll: "nearly all", all: "all", few: "fewer than 1 in 10", count: "{k} of {n}" },
    },
    skill: {
      eyebrow: "{state} · {role}",
      ask: "Postings ask for it",
      way: "A way of working",
      meaning: "What it means",
      often: "How often postings ask for it",
      oftenLine: "{share} {role} postings{level} ask for it.",
      oftenCount: "{k} of the {n} {role} postings{level} ask for it.",
      oftenOne: "{k} of the 1 {role} posting{level} asks for it.",
      atLevel: " at the {level} level",
      quote: "In a posting's own words",
      resume: "On your résumé",
      status: {
        evidenced: "Your résumé shows it:",
        transferable: "Your résumé shows it in other words:",
        through: "Your résumé shows it through {through}:",
        inferred: "I read it from this line of your résumé:",
        thin: "Your résumé names it but shows no work with it yet.",
        presumed: "I presume it from a role you held. Your résumé does not show it yet.",
        gap: "I did not find it on your résumé yet.",
      },
      noResume: "Add your résumé and I look for it there.",
      ways: "Ways to build it",
      project: "Get a project that builds this",
      people: "Ask someone in the role about it",
      classOf: "A class: {code}",
      close: "Close",
    },
  };

  // ---------- a role (#/role/<id>): the page, the skill list, the cards, the rail ----------
  const role = {
    // the facts under the title
    openUS: "{n} open postings in the US",
    openUSMeasure: "{n} open postings in the US; {world} worldwide, and the skills below read all of them.",
    open: "{n} open postings",
    // the count under the title links to Browse jobs with this role picked (the audit of 2026-12-02, finding 10)
    jobsLink: "See them in Browse jobs",
    openMeasure: "{n} open now{closed}.",
    closedMeasure: "; the shares also count {n} postings that closed this year. The skills reflect a year of hiring, not one week",
    employer: "{n} employer", employers: "{n} employers",
    // the lead sentence the data builds
    fewMatch: "Few postings match this view; widen the filters to see what the role asks for.",
    apartOne: "{names} sets this role apart", apart: "{names} set this role apart", leadAsks: "{names} lead the asks", tool: "{names} is the tool", tools: "{names} are the tools",
    // the level control and the filters
    levelAria: "Level", allLevels: "All levels",
    sponsors: "Says it sponsors",
    sponsorsMeasure: "Postings that say they sponsor a visa; most postings say nothing either way. {n} of the {m} in this view say so{no}.",
    sponsorsNo: "; {n} say they do not",
    filters: "Filters",
    removeFilter: "Remove filter {name}",
    grads: "Graduates and interns", remote: "Remote",
    drawer: { employers: "Employers", who: "Who it is for", industry: "Industry", allIndustries: "All industries", employer: "Employer", employerName: "Employer name", typeName: "Type a name to pick an employer.", location: "Location", countryOnly: "{country} only.", anywhere: "Anywhere" },
    // the skills by area
    listHeading: "What the postings ask for",
    listTip: "Skills sit by area, ranked by how many postings in this view ask for them. Open a skill to see what it means, what it breaks down into and how postings say it.",
    inView: "{n} postings in this view", oneInView: "1 posting in this view",
    // what the list's number counts beside the facts' open US count (2026-11-06): the product set reads the world,
    // the business set a year of postings, open and closed
    inViewWorld: "{n} open postings in this view, worldwide", inViewYear: "{n} postings in this view, open and closed this year",
    expandAll: "Expand all", collapseAll: "Collapse all",
    // the "How you work" row's summary: its three most-asked ways of working
    ways: "Shown through the work above. Most asked: {list}",
    // the way into the game for a visitor with no game record yet (2026-11-06)
    tryGame: "Test yourself: {title} ({minutes} min) →",
    noMatch: "No postings match these filters.",
    tiers: ["Most postings ask for these", "A quarter to a half of postings ask for these", "One in ten to one in four postings ask for these"],
    showFewer: "Show fewer", showMoreFewer: "Show {n} more that fewer postings ask for",
    skill: "{n} skill", skills: "{n} skills",
    defining: "◆ sets this role apart: this role's postings ask for it far more often than other roles' postings do.",
    grows: "↗ asked more higher up: leadership postings ask for it at least 1.5 times as often as entry-level ones.",
    known: "✓ you know this one: you got it right in a game.",
    through: "through {names}", inField: "(in this field)",
    barMeasure: "The bar is the share of postings that ask for this skill. {share} of the {n} postings in this view ask for {name}.",
    // a share in words, from nearly every posting down to fewer than one in eight
    shareWords: { nearlyAll: "nearly every posting", twoThirds: "about 2 in 3 postings", half: "about half of postings", third: "about 1 in 3 postings", quarter: "about 1 in 4 postings", seventh: "about 1 in 7 postings", few: "fewer than 1 in 8 postings" },
    // the Also asked for tab
    credAsk: "{words} ask for {name}", credAskOne: "{words} asks for {name}", credMore: "; {names} also come up",
    industries: "Industries named most: {names}. One is enough.",
    credentials: "Degrees and credentials", industriesHeading: "Industries",
    credMeasure: "{share} of the {n} postings in this view ask for {name}.",
    tabs: { skills: "Skills", postings: "Open postings", also: "Also asked for" },
    // the postings tab
    searchPostings: "Search by employer or title", searchAria: "Search postings",
    noOpenMatch: "No open postings match.",
    postingsFoot: "{employers}, {postings}{grads}.", gradsFirst: "; employers hiring graduates and interns first",
    openPosting: "{n} open posting", openPostings: "{n} open postings",
    showMoreEmployers: "Show {n} more employers",
    internship: " · internship", forMBA: " · for MBA graduates", forGrads: " · for new graduates",
    // the skill card
    loadingQuote: "Loading an example sentence…", loadingQuotes: "Loading example sentences…", noQuotes: "No example sentences for this skill yet.",
    evGroups: { early: "Entry and mid-level", senior: "Senior", staff: "Lead / principal", lead: "Director and up" },
    ladderKeys: { associate: "Entry", mid: "Mid-level", senior: "Senior", lead: "Lead" },
    noLadder: "No level ladder for this skill yet.",
    otherLadder: "Shown from the {other} ladder; this skill has none yet for {own}.",
    mostlyMeans: "Mostly means",
    subMeasure: "{share} of the postings in this view that ask for {skill} mention this.",
    showMore: "Show {n} more",
    shareLine: "{words} in this view ask for it.", shareLineOne: "{words} in this view asks for it.",
    shareTip: "{share} of the {n} postings in this view ask for {skill}; {all} of postings across {set} do.",
    allMBA: "all MBA roles", allProduct: "all product roles", allTech: "all engineering, design and legal roles",
    consultingHold: "Build steps for consulting roles wait for an agreed source.",
    noBuild: "No build steps for this skill yet.",
    shownThrough: "Shown through", inFieldNamed: "(in {field})",
    forRole: "For {role}", inFieldLabel: "In {field}",
    lineShows: "A line that shows it{where}:", lineForRole: " for {role}", lineInField: " in {field}",
    lineCarries: "A line about {names} carries it:", or: " or ",
    noOpenAsks: "No open posting in this view asks for it.",
    definesRole: "defines this role ◆",
    cardTabs: { postings: "In postings", ladder: "By level", build: "Build it", related: "Related" },
    howSay: "How postings say it", postingsAsk: "Postings that ask for it", atLevel: "At each level", howShow: "How to show it", howBuild: "How to build it", together: "Often asked for together",
    noRelated: "No other skill comes up with it often enough to name.",
    source: "Source: ", inputOnly: " (names the input, not the method)",
    // the posting card
    notInRole: "That posting is not in this role.",
    fortune: "Fortune #{n}", remoteFact: " · remote", yearsAsked: " · asks for {n}+ years",
    who: { intern: "An internship", mba: "A job for MBA graduates", grads: "A job for new graduates" },
    whoGrade: " at this employer's grade; the posting may also take experienced hires",
    openPostingLink: "Open the posting ↗",
    skillAsked: "{n} skill asked for", skillsAsked: "{n} skills asked for",
    specificAsks: "Specific asks in this posting",
    // the rail
    rail: {
      findClasses: "Find classes relevant for this role →",   // the rail's closing links (2026-11-01; people and a project, 2026-12-02)
      people: "Who to meet for this role →",
      project: "Find a project for this role →",
      checkCourse: "Check a course against these skills →",
      howFit: "How do you fit?",
      inferredLine: "{n} of them inferred from your experience, from lines that do not name them.", inferredSee: "See the lines",
      dropLead: "Drop your résumé and this panel reads it against these postings.",
      orAnswer: "Or answer {n} questions", orAnswerAfter: "to start from your program and the fields you like.",
      forYou: "For you",
      yourFit: "Your fit · {name}",
      reading: "Reading your résumé against these postings…",
      smallSample: "Our sample of résumés for this group of roles is too small to set a band of fit.",
      noBands: "This group of roles has no band of fit yet.",
      postingLine: "of the {m} skills", postingLineAfter: "asks for are on your résumé.", thisPosting: "this posting",
      youShow: "You show", ofMost: "of the {m} skills most postings ask for", isGap: "is a gap", areGaps: "are gaps",
      // under that line (2026-11-06): what the count takes and how many skills in all still need evidence
      whatCounts: "That count takes the {m} skills most asked for {where}.", atLevel: "at {level} level", atAll: "at all levels",
      stillMany: "{n} skills in all still need evidence.", stillOne: "1 skill in all still needs evidence.", stillNone: "No skill in all still needs evidence.",
      stillSee: "See them on your fit →",
      fewMatch: "Few postings match this view; widen the filters.",
      industry: "Name an industry you have worked in; these postings are in {names}.",
      ai: "Show one line of AI work: {names}.",
      classesCover: "Classes that cover it:",
      lineShows: "A line that shows it:",
      openSkillHow: "Open the skill for how postings say it.",
      helpBuild: "Help me build this skill →", helpPosition: "Help me improve my positioning →", openSkill: "Open the skill",
      classesHeading: "Classes that cover your gaps",
      readingRoster: "Reading the {term} roster against your gaps…",
      termClasses: "{term} classes →",
      covers: "Covers {names}",
      allClasses: "All {term} classes, sorted by gaps covered and fit →",
      noClass: "No {term} class names one of your gaps in its description.", seeRoster: "See the roster →",
      needsEvidence: "Needs more evidence",
      evidenceOne: "Evidence that one and your résumé reads as “{band}”.", evidenceThree: "Evidence the top three and your résumé reads as “{band}”.",
      nothingMissing: "You show all {m} skills most postings ask for.",
      seeAll: "See all {n} skills on your résumé, matched to this role →", seeAllOne: "See all 1 skill on your résumé, matched to this role →",
      postingsAsking: "Postings asking for it:",
    },
  };

  // ---------- the fit screen (#/role/<id>/fit) ----------
  const fit = {
    crumb: "Your fit",
    eyebrow: "Your fit · {role}",
    addResume: "Add your résumé",
    addLead: "We read it against what {role} postings ask for.",
    backRole: "← Back to the role",
    backTo: "← Back to {role}", backAfter: ", with your fit marked on every skill.",
    // "Get your tree" (step 5, 2026-11-05): the self-serve tree of step 4, offered under the read when the tree is on
    // the fit screen's last box (the audit of 2026-12-02, finding 5): Projects is live, so it leads there with this role
    // picked; it replaced "Next: projects that build your gaps … We will tell you when it is ready"
    project: { heading: "Next: a project that builds your gaps", lead: "Answer a few questions and get portfolio projects written for {role} and your résumé.", button: "Find a project for these gaps →" },
    tree: { heading: "See how your skills compare", lead: "Every skill {role} asks for, next to what your résumé shows. Then your path: which skills to evidence better, which to build, and projects that build them.", button: "Compare my skills →" },
    // how the résumé reads, by persona
    persona: {
      experienced: "Your résumé reads as a {level} {field} profile: {roleYears} in the role, {years} of work overall.",
      pivoter: "Your résumé reads as a move into {field} from {from}: {years} of work, none yet under this role's title.", anotherField: "another field",
      newToRole: "Your résumé reads as early-career, new to {field}{intern}{other}.", withIntern: " with an internship in the role", otherWork: ", {years} of other work",
    },
    underYear: "under a year", years: "{n} years",
    bandsTip: "Bands come from 300 sample résumés of people in and outside the role. There is no pass mark. A band says how your résumé reads next to theirs.",
    youShow: "You show {count} skills that most {role} postings ask for.",
    standingAbove: "You held this role above this level ({level}, {years})", standingAt: "You held this role at this level for {years}",
    standingEmployer: ", and we hold {employer}'s own postings",
    presumedOne: "We presume 1 requirement from that; your résumé does not show it.", presumedMany: "We presume {n} requirements from that; your résumé does not show them.",
    noDates: "We found no jobs with dates in this text.",
    noDatesLine: "We count no roles or years. Put each job title and its dates on one line, for example \"Analyst, Acme, 2021 – 2024\".",
    placeholders: "Some dates in this text are placeholders (\"20XX\").", placeholdersLine: "We read those jobs, but we cannot count their years.",
    industry: "Name an industry you have worked in. These postings are in: {names}. One is enough.",
    ai: "Show one line of AI work: {names}.",
    yearsAsked: "{years} experience asked (you: {you})",
    industriesHiring: "Industries hiring for this:", oneEnough: "One industry is enough; the others are context, not gaps.",
    sayIt: "Say it in {field} words ({n})", sayItButton: "Say it in {field} words",
    inFieldMeans: "In {field} this means:", postingsSayLike: "Postings say it like:",
    thin: "Shown, but without specifics ({n})",
    thinLead: "You show these, but not with the specifics or outcomes postings ask about.",
    mention: "Mention:",
    unmapped: "{n} lines we could not read as a skill",
    marks: {
      through: "⤷ shown through {name}. A way of working is never a line of its own; the line about {name} on your résumé shows it.",
      transferable: "⟲ said in other words: your résumé shows this in another field's words. Postings here say it differently; see Details for how.",
      presumed: "◌ presumed: people who hold the role you held do this, so it earns part credit. Your résumé does not show it.",
      thin: "○ named, not shown: listed as a word, but no work, project or course line shows it.",
      inferred: "◈ inferred from your experience: your résumé shows it without naming it. The line that suggested it: “{line}”",
    },
    // the model read (web/infer.js): the skills the resume shows without naming them, on the Details tab
    inferred: "Inferred from your experience ({n})",
    inferredLead: "Our AI reader found these in your lines, though your résumé never names them. Each earns part credit. Name it in your own words for full credit.",
    inferredIndustry: "Industry",
    postingAsks: "This posting asks for it: the text you pasted names {name}.", postingTag: "this posting asks for it",
    barMeasure: "{share} of the postings in this view ask for {name}{most}.", mostOfThem: ", most of them",
    classesCover: "Classes that cover it:",
    showFewer: "Show fewer", more: "+{n} more",
    already: "Already on your résumé", nothingYet: "Nothing yet.",
    needsEvidence: "Needs more evidence", nothingAmong: "Nothing among the skills most postings ask for.",
    // the line under the lead (2026-11-06): the lead counts the most-asked skills, the two lists every skill
    colsNote: "The count above takes only the {m} skills most postings ask for. The two lists hold every skill these postings ask for.",
    checkCourse: "Check a course against these skills →",
    credentials: "Credentials and industries", noneAsked: "None asked for in this view.",
    tabs: { show: "Skills", details: "Details" },
    allLevels: "All levels",
    // the pasted posting
    postingLine: "{name}: this posting asks for {m} skills of this role; {n} are on your résumé. Those come first below, marked.",
    postingLineOne: "{name}: this posting asks for 1 skill of this role; {n} are on your résumé. Those come first below, marked.",
    pasteAnother: "Paste another", forgetPosting: "Forget it",
    // a job a link from Find jobs carries (2026-12-02): which job, what it asks of this role, the ways back
    job: {
      forJob: "Your fit for this job",
      finding: "Finding the job…",
      gone: "We could not find that job in today's listings. This is your fit for every {role} posting.",
      asks: "This job asks for {m} skills of this role; {n} are on your résumé. Those come first below, marked.",
      asksOne: "This job asks for 1 skill of this role; {n} are on your résumé. It comes first below, marked.",
      asksNone: "This job names none of the skills we read for {role}, so the lists below read every {role} posting.",
      asksIt: "This job asks for {name}.", tag: "this job asks for it",
      back: "See the job in Browse jobs →", everyPosting: "Your fit for every {role} posting →",
    },
    havePosting: "Have a posting? Paste it.",
    postingLead: "The skills it names come first in the lists below, with your résumé's status for each. The band stays the role's.",
    readPosting: "Read the posting →",
    dropPosting: "Drop the posting (PDF, DOCX or TXT)",
    pastePosting: "Or paste the posting's text:", postingAria: "Posting text",
    postingPlaceholder: "Senior Financial Analyst, FP&A. You will own the monthly forecast, build driver-based models…",
    // check a course (#/role/<id>/course)
    course: {
      crumb: "Check a course",
      eyebrow: "Check a course · {role}",
      heading: "Check a course",
      lead: "Drop a syllabus or paste the course description. We read it in your browser against the skills {role} postings ask for.",
      drop: "Drop a syllabus (PDF, DOCX or TXT)",
      read: "Read: {name}.",
      paste: "Or paste the course description, the list of topics or the week-by-week plan:", aria: "Course text",
      placeholder: "FIN 620 Corporate Financial Planning. Topics: budgeting cycles, rolling forecasts, variance analysis…",
      button: "Read the course →",
      teaches: "This course teaches",
      coreLine: "{n} of the {m} skills that most {role} postings ask for and a course can show.",
      // the level the count reads, with a control; with no such skill at that level the count takes all levels
      level: "Level",
      coreNone: "At {level} level, a course can show none of the skills most postings ask for. So this count takes all levels.",
      coversOne: "It covers one of your gaps: {names}.", coversMany: "It covers {n} of your gaps: {names}.", coversNone: "It covers none of your gaps for this role.",
      checkFit: "Check your fit", checkFitAfter: "to see which of your gaps it covers.",
      shareNote: "The share is how many postings ask for the skill.",
      noSkill: "The text names no skill a course can show for this role.",
      named: "Named, but a course cannot show these",
      namedNote: "A course shows craft. How you work shows through your work, on",
      yourFit: "your fit",
      notCover: "It does not cover",
      notCoverNote: "Craft most postings ask for that the text does not name. A course can teach a skill without naming it the way postings do. Open a skill to see how postings say it.",
      onList: "On the skills list",
      onListNote: "Green: the course names it. Amber: most postings ask for it and the course does not name it. Ways of working stay unpainted: a course cannot show them.",
      noneFound: "We found none of this role's skills in that text.",
      tooShort: "The text is very short; paste the topics or the week-by-week plan.",
      checkText: "Paste the list of topics, or check that the text is a course description.",
    },
    // prepare for an event (#/field/<id>/event)
    event: {
      crumb: "Prepare for an event",
      heading: "Prepare for an event",
      lead: "{field} · which kind of event?",
      kinds: { networking: "Networking event", roundtable: "Employer roundtable", hackathon: "Hackathon or case competition" },
      kindLines: { networking: "Which roles will be in the room and what to ask them.", roundtable: "Which of your experiences to bring up, role by role.", hackathon: "What to build so it shows a skill these roles ask for." },
      inRoom: "Who will be in the room",
      inRoomLead: "The {field} roles, by open postings now, with the one or two skills that set each apart. Ask about those.",
      askAbout: "Ask about: {names}", askWeek: "what a week looks like",
      sayAbout: "What to say about yourself",
      addResume: "Add your résumé",
      addResumeSay: "and we list the three skills you show that most of these roles ask for.",
      employers: "Employers hiring for these roles now",
      loadingPostings: "Loading the postings of this field…",
      yourLines: "Your lines for the room",
      readingRoles: "Reading your résumé against these roles…",
      roleByRole: "Role by role",
      roleByRoleLead: "What to lead with for each role, and what they may ask about that your résumé does not show.",
      roleByRoleNoResume: "and we match your lines to each role. Without it, here is what most postings of each role ask for.",
      mostAsk: "Most postings ask for {names}", mostAskList: "Most postings ask for: {names}.",
      openRole: "Open the role →",
      build: "What to build",
      buildLead: "Skills most of these roles ask for that your résumé does not show yet. A project that shows one is worth a line on your résumé.",
      buildNoResume: "Skills most of these roles ask for.", buildNoResumeAfter: "and we leave out the ones you already show.",
      askedByOne: "Most postings of one role here ask for it.", askedByMany: "Most postings of {n} roles here ask for it.",
      noStep: "No build step for this skill yet; open it on a role screen to see how postings say it.",
      nothingLeft: "Nothing left: your résumé shows what these roles ask for.",
      industryKnown: "the industry you know", aiWork: "AI in your work",
      fits: "Fits {n} of {m} roles.", sayLike: "Say it like:",
      roleMeasure: "{share} of {role} postings ask for it.",
      noLines: "Your résumé shows none of the skills most of these roles ask for yet. Open a role and check your fit to see what to evidence.",
      leadWith: "Lead with {names}", nothingLead: "Nothing to lead with yet", mayAsk: " · they may ask about {names}",
      showsNone: "Your résumé shows none of the skills most of these postings ask for.",
      mayAskList: "They may ask about: {names}.",
      readFailed: "Could not read your résumé against these roles.",
      fewer: "Fewer", allN: "All {n}",
      loadFailed: "Could not load the postings.",
      fromResume: "From your résumé: the skills you show that most of these roles ask for. Lead with these.",
      noSkillYet: "Your résumé does not yet show a skill that most of these roles ask for. Open a role and check your fit to see what to evidence.",
    },
  };

  // ---------- Find jobs (#/jobs), v19 B4 ----------
  const jobs = {
    heading: "Browse jobs",
    loading: "Loading postings…",
    loadFailed: "The postings did not load. Reload the page to try again.",
    lead: "Search {n} open US postings at {m} companies.",
    searchPlaceholder: "Search a title, company or skill", searchAria: "Search",
    locPlaceholder: "City, state or remote", locAria: "Location",
    search: "Search",
    postingsAria: "Postings",
    // on a phone the filters come after the postings; this link over the list goes to them
    filtersLink: "Filters ↓", filtersAria: "Filters",
    noteResume: "Each posting counts the skills it asks for that your résumé shows. Fit puts the postings where you show the largest part of those skills first. Change your résumé in", noteResumeLink: "About you",
    noteNoResume: "Add your résumé", noteNoResumeAfter: "and each posting says how many of its skills you show.",
    sort: "Sort",
    sorts: { fit: "Fit", best: "Best match", newest: "Newest", company: "Company A–Z" },
    // the date on the card and the panel: the board's own posting date, else the day our scrape first saw the posting,
    // which is never called a posting date (it clusters on the days we scrape)
    posted: "Posted {date}", listed: "Listed here {date}",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    // the four level words on the rail and the card, the entry marks, the employer types
    levels: { associate: "Analyst or associate", mid: "Manager", staff: "Lead or principal", director: "Director" },
    // the same four words for the tech set's cards, and for the rail while a tech field is picked: an engineer at the
    // second grade is not a manager
    levelsTech: { associate: "New grad or junior", mid: "Mid-level or senior", staff: "Staff or principal", director: "Director" },
    // the Entry facet: new graduates holds every set's mark, and the last value names the year after the data's own
    entries: { grads: "New graduates", mba: "MBA entry", intern: "Internship", later: "Starts {year} or later" },
    // the years filter: the most a posting may ask for; a posting that names no number always counts
    years: { "2": "Up to 2 years", "5": "Up to 5 years", "8": "Up to 8 years" },
    yearsNote: "Postings that name no number of years count too.",
    yearsFact: "asks for {n}+ years", clearanceFact: "asks for a security clearance",
    employers: { fortune500: "Fortune 500", startup: "Startup", mba_employer: "MBA employer" },
    groupStartup: "Startup", groupMBA: "MBA employer", groupFortune: "Fortune {n}",
    who: { intern: "An internship", mba: "A job for MBA graduates", grads: "A job for new graduates", mba_start: "A job for MBA graduates, starting {year}", grads_start: "A job for new graduates, starting {year}" },
    fitLine: "{n} of the {m} skills this posting asks for are on your résumé.",
    // the card's facts line names a field on every card; a role the data puts in no field gets this word
    noField: "Other field",
    moreSkills: "+{n} more",
    remote: "remote",
    addResume: "Add your résumé", addResumeAfter: "and this line counts the skills you show.",
    openAt: "Open the posting at {company} ↗",
    // a posting's ways onward (the audit of 2026-12-02): three on the panel, one on the card, each for the posting's role;
    // the fit and the project carry the posting itself
    onwardAria: "Next for this job",
    onward: { fit: "Your fit for this job →", project: "A project for this job →", people: "Who to meet →" },
    cardFit: "Your fit →",
    // the visa flag on a card and the panel: what the posting says, and nothing when it says nothing (owner: strict)
    visa: { yes: "Sponsors a visa", no: "Does not sponsor" },
    skillAsks: "1 skill this posting asks for", skillsAsk: "{n} skills this posting asks for",
    dupeOne: "1 more posting", dupes: "{n} more postings", dupeAfter: "with this title at {company}{where}. We show it once.", dupeWhere: " in {location}",
    // the rail
    dead: "No posting matches this with the other filters on",
    facets: { field: "Field", role: "Role", level: "Level", entry: "Entry", years: "Years of experience", sector: "Industry", group: "Employer type", sponsor: "Visa sponsorship", company: "Company", work: "Work" },
    remoteFacet: "Remote", noclearFacet: "No security clearance",
    // the company box over the filters (COMPANY_DIRECTORY_ENABLED): Enter keeps the name as typed, a suggestion is taken
    // only when picked; a company with no posting here gives the empty state
    coBox: { label: "Find a company", placeholder: "Type a company name", listAria: "Company suggestions" },
    // the sponsorship facet's two values, and the chip over the list for each: "open" keeps every posting that does
    // not say it will not sponsor
    sponsor: { yes: "Says it sponsors", open: "Doesn't rule it out" },
    sponsorChip: { yes: "Says it sponsors a visa", open: "Doesn't rule out a visa" },
    // the quick filters under the search box: the same filters as their rows on the rail
    quickAria: "Quick filters", quickLabel: "Quick filters:", quick: { sponsor: "Sponsors", grads: "New graduates", remote: "Remote" },
    more: "more…",
    // the empty state and the count
    quoted: "“{q}”", inLoc: "in {loc}",
    // over the list when no posting has every word of the search and the list holds those that miss one
    relaxed: "No posting has every word you searched. These match all but one.",
    // over the list when the search names a filter: one sentence a filter, its name a button that turns it on and takes
    // those words out of the search
    hint: "Looking for {what}? Turn on the {filter} filter.",
    hintWhat: { grads: "jobs for new graduates", intern: "internships", later: "jobs that start in {year} or later", remote: "remote jobs", sponsor: "jobs that sponsor a visa" },
    empty: "No posting matches all of this.", removeOne: "Remove one:", remove: "Remove {label}",
    showing: "Showing {from}–{to} of {total} postings", posting: "1 posting", postings: "{n} postings",
    clearFilters: "Clear filters",
    // Browse jobs, thinned (the front door, 2026-12-04, spec 3.8; app.js jobsScreen with FRONT_DOOR_ENABLED): the box
    // for the skill chips on cards, the button over the rest of the rail (n: how many of its groups hold a choice), and
    // the note of what Ask set, on the arrival from its "Go there". Here, not under map: the map's copy says no "clear".
    front: {
      showSkills: "Show skills on cards",
      more: "More filters",
      moreN: "More filters ({n})",
      askSet: "From your question, I set:",
      askChange: "Change",
      askClear: "Clear",
    },
    previous: "Previous {n}", pageOf: "Page {p} of {n}", next: "Next {n}",
    // what the screen remembers for a signed-in person (2026-12-02, CONFIG.JOBS_TRACK_ENABLED): each card's mark, the
    // filter over the marks, New since the last visit, the counts beside the count line and the date of the data
    track: {
      updated: "Listings updated {date}.",
      viewAria: "Your postings", views: { all: "All", unseen: "Not seen", applied: "Applied" },
      // a card's mark, the highest reached; the screen reader hears "Your mark: Seen"
      markAria: "Your mark:", marks: { seen: "Seen", visited: "Visited", applied: "Applied" },
      isNew: "New", isNewAria: "since your last visit",
      openRole: "Open role ↗", didApply: "Did you apply?", undo: "Undo", undoAria: "Undo: I did not apply",
      newCount: "{n} new", appliedCount: "{n} applied",
    },
    // Jobs first (2026-12-02, CONFIG.JOBS_FIRST_ENABLED): the card's and the panel's link to the job's own page
    toPage: "See everything for this job →",
  };

  // ---------- Jobs first (2026-12-02, CONFIG.JOBS_FIRST_ENABLED): a job's own page (#/job/<id>) and the block of three
  // ways onward it shares with the role page: your fit, a project, who to meet ----------
  const next = {
    aria: "Next for this job", ariaRole: "Next for this role",
    finding: "Finding the job…",
    gone: "We could not find that job in today's listings.", goneLink: "Browse today's jobs →",
    roleLink: "See the {role} role →",
    fit: {
      heading: "Your fit",
      noResume: "Add your résumé", noResumeJob: "to see which skills this job asks for are on it.", noResumeRole: "to see which skills this role asks for are on it.",
      reading: "Reading your résumé…",
      jobAsks: "This job asks for {m} skills of this role.", jobAsksOne: "This job asks for 1 skill of this role.",
      jobNone: "This job names none of the skills we read for {role}. Your fit below is for every {role} posting.",
      roleShows: "You show {n} of the {m} skills most {role} postings ask for.",
      have: "On your résumé", still: "Still to show", none: "None yet.",
      more: "+{n} more",
      whole: "See your whole fit for this job →", wholeRole: "See your whole fit →",
    },
    project: {
      heading: "A project",
      leadJob: "Answer a few questions and find projects that show what this job asks for.",
      leadRole: "Answer a few questions and find projects that show what {role} postings ask for.",
      button: "Find projects for this job →", buttonRole: "Find projects for this role →",
    },
    people: {
      heading: "Who to meet",
      leadJob: "People at {company} who hire or work as {role}. Each link opens a LinkedIn search.",
      leadRole: "People who hire for {role} at the employers with the most open postings. Each link opens a LinkedIn search.",
      prep: "Plan what to say →",
    },
  };

  // ---------- Recommended for you (#/skills), the launcher, v19 B5 ("Explore careers" until 2026-12-02, "Explore roles &
  // build skills" until 2026-11-01): the résumé first, the roles and jobs that fit it, then every role by field ----------
  const skills = {
    heading: "Roles and jobs that fit your résumé",
    lead: "Add your résumé and we recommend the roles and jobs that fit you, at your level. Or browse all {roles} roles in {fields} fields below.",
    browse: "Or browse every role",
    // what the résumé on file gives (2026-12-02): the level chips, the two groups of roles, the jobs that fit
    rec: {
      assumeAria: "What these results assume",
      noResume: "No résumé yet · add it to sort by fit",
      levelLab: "Your level",
      from: {
        resume: "We guessed it from your résumé. Pick another to change it.",
        program: "We guessed it from your program. Pick another to change it.",
        you: "Your pick. Every screen opens at this level.",
      },
      // the roles the person aims at (you.aim, three at most; 2026-12-02): optional, a role search and chips
      aimHead: "Roles you're aiming for",
      aimLead: "Optional. The roles you add come first in the lists below.",
      aimSearch: "Type a role or a job title",
      aimLabel: "Search for a role you're aiming for",
      aimNone: "No role matches. Try another word.",
      aimFull: "Three is the most. Remove one to add another.",
      aimRemove: "Remove {role}",
      aimed: "You're aiming for this",
      rolesHead: "Roles that fit you at {level} level",
      near: "Closest to your background",
      nearNote: "Roles in the fields your résumé already shows.",
      far: "A step away",
      farNote: "Roles in other fields that ask for skills you show.",
      ranked: "Ranked by how many of each role's main skills your résumé shows. Open one to see your fit.",
      rolesNone: "No role reads close to your résumé yet. Browse the fields below.",
      reading: "reading…",
      nOfM: "{n} of {m}",
      openAt: "{n} open at {level} level",
      openAll: "{n} open, all levels",
      jobsHead: "Jobs that fit you",
      jobsLead: "Open postings at {level} level. The ones that share the most skills with your résumé come first.",
      jobFit: "{n} of its {m} skills on your résumé",
      jobsAll: "See all {n} in Find jobs →",
      jobsLoading: "Finding the jobs that fit…",
      jobsNone: "No open posting at this level shares a skill with your résumé yet.",
      jobsFailed: "Could not load the postings. Reload the page to try again.",
    },
    search: "Search roles, for example product manager",
    searchLabel: "Search roles",
    pickField: "Pick a field, then a role.",
    hits: "{n} roles match. Pick one to see what its postings ask for.",
    hit: "1 role matches. Pick one to see what its postings ask for.",
    noHit: "No role matches. Try fewer letters, or pick a field below.",
    tile: "{roles} roles · {open} open",
    tileOne: "1 role · {open} open",
    fieldLine: "{roles} roles · {open} open postings. Pick one to see what its postings ask for.",
    fieldLineOne: "1 role · {open} open postings. Open it to see what its postings ask for.",
    backToFields: "← Back to fields",
    mapLink: "See all fields on a skill map →",
    asks: "Most postings ask for: {asks}.",
    open: "{open} open",
    rolesAria: "Roles",
    resume: {
      heading: "Your résumé",
      onFile: "read in your browser and once by our AI reader",
      onFileLocal: "read in your browser",   // when the AI reader did not answer
      inferred: "{n} of them inferred from your experience; your fit shows the lines that suggested them.",
      change: "change",
      band: "{band} for {role}.",
      line: "{n} of the {m} skills most {role} postings ask for {are} on your résumé.", is: "is", are: "are",
      fit: "See your fit for {role} →",
      closest: "Closest roles",
      ranked: "Ranked by how many of their top skills you show.",
      failed: "Could not read it against the roles. Reload the page to try again.",
      reading: "Reading it against the closest roles…",
      noClose: "No role reads close to it yet. Pick a role on the left and open your fit there.",
    },
    you: "more about you →",
  };

  // ---------- Networking (#/network): Who to meet, v19 B5 ----------
  const network = {
    crumb: "Who to meet",
    eyebrow: "Who to meet · {role}",
    heading: "Who to meet",
    // the gate: with no answers, no résumé and no role, the About you questions come first, on this screen
    gateLead: "Answer a few questions first. They pick the role to plan your chats for.",
    role: "Role",
    rolePlaceholder: "Type a role",
    // no role saved, no field used, none picked in About you (2026-12-02): the screen asks instead of guessing one
    pickRole: "Pick a role to see who to meet and how to ask.",
    // the Role box when nothing matches (usability pass 2026-11-06): the closest roles, the fields, what comes later
    roleNoMatch: "No role has that name.", roleClosest: "These roles come closest:",
    roleFields: "The list has business and product roles in these fields: {fields}.",
    roleLater: "Engineering, design and legal roles come later.",
    who: "Who to look for",
    // under the level rows, which show one title each: the rest of the titles, folded (the audit of 2026-12-02)
    moreTitles: "{n} more titles", moreTitle: "1 more title",
    moreJobs: "See more companies in Browse jobs →",
    // the way into the event prep screen (#/field/<id>/event), which no screen linked to (the audit of 2026-12-02)
    eventPrep: "Going to an event? Prepare for one in {field} →",
    where: "Where to find them",
    noWhere: "No place to look in the data for this type.",
    prep: "Prep a chat",
    company: "Company",
    companyPlaceholder: "Type a company or a sector",
    // a sector in the Company box (2026-12-02: "fintech" found nothing): the employers' sector, industry or employer
    // category in the role's postings (network.js SECTORS); a sector option narrows the box to its companies
    sectorHint: "{n} companies hiring this role", sectorHintOne: "1 company hiring this role",
    sectorLine: "{sector}: {n} companies hiring {role}.", sectorLineOne: "{sector}: 1 company hiring {role}.",
    sectorMore: "{n} more in the Company box.",
    sectorAll: "Show all companies",
    companyNoMatch: "No company or sector by that name.", companyClosest: "These come closest:",
    companySectors: "Try a sector, such as fintech, banking, consulting or health care.",
    // a company typed that matches nothing in the box (the owner, 2026-12-05): the one option, which keeps the name
    companyUse: "Use “{text}”",
    // the company the address, Ask or the goal asked for is kept (the owner, 2026-12-05: never another company in its
    // place). The role has no open posting there: noOpen when our postings name the company at all, noData when they
    // never do; with a sector in the address, notInSector for a company of the list outside the sector
    companyNoOpen: "{company} has no open {role} postings right now. These talking points come from the role in general.",
    companyNoData: "We have no postings for {company}. These talking points come from the role in general.",
    companyNotInSector: "{company} is not one of the {sector} companies hiring {role}.",
    // the sectors' names, as the Company box lists them (network.js SECTORS holds the words that find each)
    sectors: {
      fintech: "Fintech", banking: "Banking", investment_banking: "Investment banking", finance: "Financial services",
      asset_management: "Asset management", private_equity: "Private equity", venture_capital: "Venture capital",
      insurance: "Insurance", consulting: "Consulting", strategy_consulting: "Strategy consulting",
      accounting: "Big Four and accounting", tech: "Technology", health: "Health care", consumer: "Consumer goods",
      retail: "Retail", media: "Media, telecom and hospitality", energy: "Energy and utilities",
      industrials: "Industrials and manufacturing", transport: "Automotive and transportation", real_estate: "Real estate",
      business_services: "Business services",
    },
    professor: "Professor",
    professorPlaceholder: "Type a name",
    openHint: "{n} open",
    coversHint: "covers {n} of your gaps",
    noTitle: "Title not on the roster",
    sideAria: "Prep a chat",
    typesAria: "The person to meet",   // the type tabs' tablist (usability pass 2026-11-06)
    gapsOf: "{n} of {m} gaps", covers: " · covers {names}",
    teachesOf: "teaches {n} of the {m} skills this role's postings ask for most", teachesNames: " · teaches {names}",   // with no résumé: the role's core asks its classes teach
    moreProfs: "{n} more in the Professor list of the prep card.",
    rosterFailed: "The roster did not load. Reload the page to try again.",
    // the school's name in the alumni links, by the door's campus flag (app.js Door.campus)
    schools: { cornell: "Cornell", ienyc: "IE" },
    // the people types; the alum shows for an address with a campus flag, faculty only when that flag's roster is loaded
    types: {
      hm: { label: "A hiring manager" },
      inrole: { label: "Someone in the role now" },
      recruiter: { label: "A recruiter" },
      alum: { label: "An alum in the role" },
      faculty: { label: "Faculty on campus" },
    },
    // "Who to look for" has no lead (owner's feedback 2026-11-01: the list speaks for itself); this line stands in for
    // the hiring manager's titles when no senior posting is open
    whoLines: {
      hmNone: "No senior {role} posting is open now. Look one level up: {next}.",
    },
    // where to find them: the link labels only (owner's feedback 2026-11-01: a link is a link, no line on what it opens)
    whereLines: {
      handshake: "Handshake",
      leads: "{company} · {role} leads", recruiters: "{company} · recruiters",
      alumni: "{role} · {school} alumni", alumniAt: "{company} · {role} · {school} alumni",
      alumniAny: "{role} · alumni", alumniAtAny: "{company} · {role} · alumni",   // a flag with no school name
    },
    // the prep card's suggested approach: talking points to paste into an AI helper or keep as notes. The slots come from
    // the data (network.js say()): {skill} is a craft skill, never a behaviour, a generic skill or a credential.
    approach: {
      heading: "Suggested approach",
      note: "Talking points to paste into your AI helper or keep as notes.",
      leadWith: "Lead with", ask: "The ask", questions: "Three questions",
      copy: "Copy", copied: "Copied.", copyFailed: "Select the text and copy it.",
      addResume: "Add your résumé", addResumeAfter: "to name the skills you show.",
      theClass: "the class", theSkills: "the skills most postings ask for",
      shows: "Your résumé shows {skills}. Most {role} postings ask for them.",
      showsOne: "Your résumé shows {skills}. Most {role} postings ask for it.",
      atCompany: "{company} asks for {skill} in {k} of its {n} {role} postings.",
      showsNone: "Your résumé does not show the top {role} asks yet. Lead with the work closest to {skill}.",
      noResume: "Lead with the work you have done closest to {skills}.",
      sub: ", {sub} in particular",
      asks: {
        hm: "Could I have 20 minutes to hear what you look for in {aRole} hire?",
        hmAt: "Could I have 20 minutes to hear what {company} looks for in {aRole} hire?",
        inrole: "Could I have 20 minutes to hear what a week in your role looks like?",
        recruiter: "Could I have 15 minutes to hear how {company} hires for {role} roles?",
        recruiterNoCo: "Could I have 15 minutes to hear how your team hires for {role} roles?",
        alum: "Could I have 20 minutes to hear how you got from your school to {role}?",
        faculty: "Could I have 15 minutes to ask whether {code} covers {skill}?",
      },
      // The ask with a project picked (Who to meet redesigned, web/meet.js projectAsk; owner, 2026-12-08, for the demo):
      // "I built "{title}"." then the hiring manager's question (the owner's words), the same on each card with the card's
      // own time; no company in it. Faculty keeps its ask above.
      asksProject: {
        hm: "I built \"{title}\". Could I have 20 minutes to hear what you think of it?",
        inrole: "I built \"{title}\". Could I have 20 minutes to hear what you think of it?",
        recruiter: "I built \"{title}\". Could I have 15 minutes to hear what you think of it?",
        alum: "I built \"{title}\". Could I have 20 minutes to hear what you think of it?",
      },
      // three question shapes per type; network.js picks the first whose data is there and fits in 20 words
      q: {
        hm: {
          quote: "Your {title} posting says “{quote}”. What does that look like in a first year?",
          posting: "Your {title} posting asks for {skill}{sub}. How does that show up in a first year?",
          role: "Most {role} postings ask for {skill}. How does that show up in a first year on your team?",
          bridge: "My résumé shows {lead}; your {role} postings stress {skill}. What does strong work in {skill} look like on your team?",
          stress: "Your {role} postings stress {skill}. What does strong work in {skill} look like on your team?",
          stressRole: "Many {role} postings ask for {skill}. What does strong work in {skill} look like on your team?",
          learn: "I am still building {skill}. Which of your {n} open {role} roles would let me learn it on the job?",
          // {role} is a title ("Product Manager") or a function ("Treasury", the MBA display names): both read here
          learnRole: "I am still building {skill}. Could I learn it in a first {role} job on your team?",
          teach: "Which of your {n} open {role} roles would teach {skill} on the job?",
        },
        inrole: {
          stress: "{company}'s {role} postings ask for {skill} more than most. What did that look like in your first year?",
          asks: "{company}'s {role} postings ask for {skill}. What did that look like in your first year?",
          askRole: "Most {role} postings ask for {skill}. What does that look like in your week?",
          gap: "My résumé does not show {skill} yet. How did you build it before you joined {company}?",
          gapRole: "My résumé does not show {skill} yet. How did you build it before your first {role} job?",
          built: "How did you build {skill} before you joined {company}?",
          builtRole: "How did you build {skill} before your first {role} job?",
          sub: "Your team's postings name {sub} under {skill}. How does your team do it day to day?",
          title: "{company} posts {title} roles now. What would someone in that seat work on first?",
          week: "Where does {skill} come up in your week, and who asks for it?",
        },
        recruiter: {
          count: "{company} has {n} open {role} postings. Which teams take new grads first?",
          countRole: "Which teams take new grads first for {role} roles?",
          level: "Of those, {k} sit at the {level} level. What gets a résumé past your first screen there?",
          levelOne: "Of those, one sits at the {level} level. What gets a résumé past your first screen there?",
          levelAll: "They all sit at the {level} level. What gets a résumé past your first screen there?",
          levelRole: "At which level do new grads join for {role} roles?",
          screen: "Your postings ask for {skill}. How do you screen for it when a new grad has not held the title?",
          screenRole: "Most {role} postings ask for {skill}. How do you screen for it in a new grad?",
        },
        alum: {
          learned: "Which class or project helped you most with {skill} on the way to {role}?",
          titles: "{company} posts {title} and {title2} now. Which would you aim at first, and why?",
          titleOne: "{company} posts {title} now. Would you start there, or one level below?",
          levelRole: "Most open {role} postings sit at the {level} level. Is that where you started?",
          startRole: "Which {role} title did you start in, and would you start there again?",
          choose: "My résumé shows {lead} but not {skill} yet. Which would you build first to get hired at {company}?",
          chooseRole: "My résumé shows {lead} but not {skill} yet. Which would you build first to get {aRole} job?",
          chooseNoLead: "Which would you build first to get hired at {company}: {skill} or {skill2}?",
          chooseRoleNoLead: "Which would you build first to get {aRole} job: {skill} or {skill2}?",
          // the shorter asks when long skill or company names take a question over 20 words
          chooseNoLeadShort: "Which would {company} want first: {skill} or {skill2}?",
          chooseShort: "Which would you build first: {skill} or {skill2}?",
        },
        faculty: {
          covers: "{role} postings ask for {skill}{sub}. How much of that does {code} cover?",
          project: "Which project in {code} could show {skill} to {aRole} hiring manager?",
          other: "Does {code} touch {skill} too, or which class this term does?",
        },
      },
    },
    // Who to meet, redesigned (2026-12-08, the owner's Part 2B and its mocks Meet, Meet-say, Meet-nopostings;
    // CONFIG.MEET_REDESIGN_ENABLED, web/meet.js). The searches, the labels and the talking points stay network.js's.
    meet: {
      aiming: "You are aiming for {role}. Who do you want to reach?",
      // a role the address or the Role box names that is not the goal's (or no goal held)
      looking: "You are looking at {role}. Who do you want to reach?",
      fromGoal: "These are the companies in your goal.",
      fromTop: "These companies have the most open {role} postings.",
      cosAria: "The company",
      changeRole: "Change the role",
      another: "Another company",
      removeCo: "Remove {company}",
      heading: "Three people worth meeting at {company}",
      headingNone: "Three people worth meeting",
      // the company has no open posting of the role: none at all in what we hold (noPostings, the owner's words), or
      // postings in other roles only (noPostingsRole), as Network.companyNote tells the two apart
      noPostings: "I hold no open postings for {company}. The searches work the same, and the questions are about the {role} role in general.",
      noPostingsRole: "I hold no open {role} postings for {company}. The searches work the same, and the questions are about the role in general.",
      // one line on why each person is worth meeting (the mock's words)
      why: {
        hm: "Decides who gets an interview. Ask what they look for in a new hire.",
        inrole: "Does the job today. Ask what the first year is like.",
        recruiter: "Knows which roles are open and when. Ask how hiring works there.",
      },
      find: "Find them on LinkedIn",
      searches: "Searches: {what}",
      say: "What to say",
      closer: "Closer to home",
      alumLine: "Went to your school and works as {aRole} at {company}.",
      alumLineAny: "Went to your school and works as {aRole}.",
      findAlumni: "Find alumni",
      facultyLine: "Teaches what {role} postings ask for most.",
      seeWho: "See who",
      // the faculty card's line when it cannot say what they teach: the roster did not load, or no professor shown
      // teaches what the role's postings ask for most
      noRoster: "The campus roster did not load. Reload the page to try again.",
      noProfs: "No professor on the roster this term teaches what {role} postings ask for most.",
      moreProfs: "{n} more professors",
      moreCos: "More companies hiring {roles}",
      moreCosFor: "More companies hiring for {role}",
      moreLine: "The full list, with how many open {role} postings each has.",
      nOpen: "{n} open postings", nOpenOne: "1 open posting",
      // the card's "What to say" while its sidebar is open (the mock)
      openRight: "Open on the right",
      // the sidebar
      title: "What to say",
      close: "Close",
      // with a picked project (2026-12-08, the owner's demo): the project first under Lead with, the résumé line second;
      // The ask names it (approach.asksProject). Without a project the lines are network.js's.
      project: "The project you built: \"{title}\".",
      copy: "Copy the talking points",
      titles: "Titles to look for",
      where: "Where this comes from",
      morePlaces: "More places to look",
      fromCo: "{company}'s {n} open {role} postings{withResume}. I name no person; you run the search.",
      fromCoOne: "{company}'s one open {role} posting{withResume}. I name no person; you run the search.",
      fromRole: "The open {role} postings I hold{withResume}. I name no person; you run the search.",
      fromRoster: "The classes on your campus roster this term{withResume}. I name no person outside the roster.",
      andResume: " and your résumé",
    },
  };

  // ---------- the class picker (#/classes) and the professor card (#/professor/<slug>) ----------
  const classes = {
    crumb: "Classes",
    heading: "Pick your classes",
    noCampus: "This page names no campus.",
    whichCampus: "Which campus are you at?",
    rosterLink: "{term} roster →", rosterNotLoaded: "Roster not loaded yet",
    campusStays: "You can change your campus any time on this screen.",
    changeCampus: "change campus",
    // a campus with no roster offers the ones that are here; looking at one says whose classes they are
    seeAnyway: "See {campus}'s classes anyway",
    peekLine: "These are {campus}'s classes, not {mine}'s.", peekBack: "Back to {mine}",
    rosterClosed: "The roster has not loaded yet.",
    rosterFailed: "We could not read the roster: {message}.",
    rosterEmpty: "The roster is empty right now. Check back after the next refresh.",
    matchRoles: "Match to roles", addRole: "Add a role", pickRole: "Pick a role", addRoleAria: "Add a role", removeRole: "Remove {role}",
    // the lead under the heading while no role is chosen, and the line in place of the résumé row once a résumé is read
    pickRoleLead: "Pick a role first. Each class then shows how well it fits that role.",
    resumeNoRole: "Résumé read. Pick a role above to see your gaps.",
    // the pre-enrollment dates under the heading, from the campus entry (pre_enrollment.label, roster_updates_until)
    preEnrollment: "Pre-enrollment: {dates}.", rosterUpdates: "The roster can change until {date}.",
    // the collapsible facets under the subject row (owner feedback 2026-11-01); a closed facet names how many it holds
    facets: { days: "Days", credits: "Credits", eligibility: "Who can take it", professor: "Professor" },
    facetOn: "{label} · {n}",
    days: { M: "Mon", T: "Tue", W: "Wed", R: "Thu", F: "Fri", S: "Sat", U: "Sun" },
    noRestriction: "No restriction", anyProfessor: "Any professor",
    about: "About {name} →", noProfile: "{name} has no profile on the roster yet.",
    coversGap: "Covers a gap",
    sort: "Sort", sorts: { relevance: "Relevance", gaps: "Gaps covered" },
    addResume: "Add your résumé and each card says which of your gaps it covers.",
    gapLine: "Your fit for {roles} leaves {gaps}. Each card says which it covers, read from the course text by kind. A course can show craft, not how you work.",
    gap: "1 gap", gaps: "{n} gaps",
    // the gaps by name under the gap line: the first few, then "and N more" (Catalog.namesLine)
    gapNames: "Your gaps: {names}.", andMore: "{names} and {n} more",
    noGaps: "Your résumé shows every skill most {roles} postings ask for; nothing to cover.",
    searchPlaceholder: "Code, title or content", searchAria: "Search by code, title, description or outcomes",
    subject: "Subject", all: "All",
    noMatch: "No class matches.",
    // an empty list names the filters that emptied it (Catalog.activeFilters), and a button clears them all
    noMatchBy: "No class matches {filters}.", clearFilters: "Clear filters",
    filterSearch: "the search “{q}”", filterSubject: "the subject {subject}", filterNamed: "the {name} filter",
    // the class card (Catalog.cardHtml)
    credit: "{n} credit", noInstructor: "Instructor not named yet", reading: "reading…", fromDescription: "from the course description",
    why: "Why", whyNote: "Read from the roster text; a course can teach a skill without naming it.",
    noneNamed: "The course text names none of the role's main skills.", matchIn: "in {field}",
    coverSome: "Covers {n} of your {total} gaps: {names}", coverNone: "Covers none of your {total} gaps",
    noCoverLine: "No class names your gaps. These are the closest.",
    // the detail panel
    description: "Description", outcomes: "Outcomes", prerequisites: "Prerequisites", limitedTo: "Enrollment limited to",
    sections: "Sections", noSection: "No section on the roster yet.",
    grading: "Grading", teaching: "Teaching it",
    openRoster: "Open on the class roster ↗",
    credits: "{n} credits", noCredits: "credits not listed",
    timeTBA: "time not set yet",
    // the professor card
    professor: "Professor",
    noProfessor: "No professor named.", backClasses: "Back to the classes.",
    rosterClosedHere: "The roster has not loaded here yet.",
    profileFailed: "We could not read the profile: {message}.",
    noProfileNamed: "No profile under that name on the roster.",
    teachingIn: "Teaching in {term}", openInPicker: "open in the picker →", noClassTerm: "No class on the roster this term.",
    noTitle: "Title and affiliation not on record.",
    angle: "Networking angle", more: "More",
    links: { official: "Official profile", site: "Personal site", scholar: "Google Scholar", linkedin: "LinkedIn" },
    yourGaps: "Your gaps",
    profCovers: "{name}'s {classes} this term cover {n} of your {gaps} for {roles}.", profCoversNone: "None of {name}'s {classes} this term names one of your {n} gaps for {roles}.",
    classWord: "class", classesWord: "classes", gapWord: "gap", gapsWord: "gaps",
    byKind: "Read from the course text by kind, as the picker reads it. A course can teach a skill without naming it. Your fit for {links}.",
    // sign-in is off
    signinOff: "Sign-in is off. Everything here is open.", homeLink: "Home →",
    // the home card with no campus known
    neutralDetail: "The roster, who teaches what, and how each class reads against the roles you want.",
    neutralTag: "Pick your campus →",
  };

  // ---------- the sign-in for the apprentice maps (#/signin with CONFIG.MAPS_ENABLED; web/auth.js) ----------
  // An email to an invited address only. It carries a six-digit code and a link (one GoTrue template serves both), so
  // the page takes the code and the link still works (2026-11-11: the email led with a code the page never asked for).
  const signin = {
    crumb: "Sign in",
    heading: "Sign in",
    lead: "Have an invite? Enter the email it came to.",
    // what the map is, on the invited sign-in (2026-11-06): a visitor without an invite reads this first
    mapLine: "Projects is your private plan: how your skills compare with your roles, and quests that build the rest. It opens by invite today.",
    askInvite: "Ask for an invite",
    email: "Email",
    emailPlaceholder: "The email on the invite",
    button: "Email me a code",
    sending: "Sending…",
    sent: "Check your email for a six-digit code. It works once.",
    sentLink: "The link in the email works too.",
    sentTo: "Sent to {email}.",
    refused: "This email has no invite.",
    failed: "The email did not go out. Check your connection and try again.",   // a network failure alone
    // GoTrue answered, and said no (2026-11-06): too many emails, or another refusal; never the connection line
    rateLimited: "Too many emails sent. Try again in an hour.",
    rateWait: "Too many emails in a short time. Try again in {n} seconds.",
    serviceFailed: "The email service did not send it. Try again in a few minutes.",
    // a 5xx on a send (the SMTP sender or GoTrue failed, 2026-12-02): the service line's words; the accounts overlay
    // below says it as the owner asked
    sendDown: "The email service did not send it. Try again in a few minutes.",
    invalid: "Enter the email address on your invite.",
    expired: "That link no longer works. Send yourself a new code.",
    note: "The code signs you in on this browser. Nothing else here needs a sign-in.",
    explore: "See roles that fit you without one →",
    // the code flow (the visitor journey, step 2, 2026-11-05): anyone, email plus a six-digit code, no password
    codeLead: "Enter your email. We send a six-digit code; no password.",
    codeEmailPlaceholder: "you@school.edu",
    codeButton: "Send me a code",
    codeSent: "We sent a code to {email}. It works once.",
    code: "The code",
    codePlaceholder: "6 digits",
    verify: "Sign in",
    verifying: "Checking…",
    codeWrong: "That code did not work. Check it, or send a new one.",
    codeRefused: "We could not send a code to that address right now. Try again in a minute.",
    another: "Send another code",
    changeEmail: "Another email",
    codeNote: "The code signs you in on this browser.",
    done: "Signed in as {email}.",
    signedIn: "Signed in",
    signIn: "Sign in",
    signOut: "Sign out",
    // the first personal act: the résumé read asks for a sign-in (web/app.js resumeForm)
    gateHeading: "Sign in to read your résumé",
    gateLine: "A six-digit code goes to your email. No password.",
    gateButton: "Sign in →",
    // the email's link (2026-12-02, web/signin.html): a page with one button, since a mail scanner opens links first
    linkTitle: "Sign in · GradBuddy",
    linkHeading: "Finish signing in",
    linkLead: "Press the button to sign in on this browser.",
    linkWhy: "We ask for a press because some email apps open links on their own.",
    linkButton: "Sign me in",
    linkWorking: "Signing you in…",
    linkDone: "Done. Taking you back now.",
    linkUsed: "This link no longer works. Each link works once, for an hour.",
    linkNew: "Send yourself a new email →",
    linkOpen: "Open GradBuddy →",
  };

  // ---------- feedback (step 6, 2026-11-05): the link, the box, the prompt's two leads ----------
  const feedback = {
    link: "Feedback",
    heading: "Tell us one thing",
    lead: "What worked, what did not, what you came for and did not find. One sentence is enough.",
    promptLead: "You have looked around for a while. What should we change?",
    treeLead: "You can see how your skills compare. What do you make of it?",
    placeholder: "One thing you would change…",
    emailLabel: "Your email, if you want a reply (optional)",
    count: "{n} of {max}",
    send: "Send",
    sending: "Sending…",
    notNow: "Not now",
    close: "Close",
    empty: "Write something first.",
    thanks: "Thanks. We read every one.",
    failed: "That did not go through. Try again in a moment.",
    connect: "Connect with Wally on LinkedIn",
    // the email box starts empty (owner, decision 4a, 2026-11-06): the address on file is one press away, never sent
    // unasked
    useEmail: "Use {email}",
    badEmail: "Check the email, or leave it empty.",
    // the sheet opened from the sign-in's "Ask for an invite"
    inviteLead: "Ask for an invite to an apprentice map. Say the role you want it for, and add your email so we can reply.",
  };

  // ---------- the heart (step 5, 2026-11-05): one list, on a role's row and on the open role ----------
  const heart = {
    save: "Save role",
    saved: "Saved",
    saveAria: "Save {role}",
    unsaveAria: "Remove {role} from your saved roles",
    // the open role's Save: the name starts with the words on the button, so a speech user can say them (2026-11-06)
    saveRoleAria: "Save role: {role}",
    savedRoleAria: "Saved: {role}",
    signIn: "Sign in to keep it on your account.",
  };

  // ---------- the apprentice map (#/map, the Build skills section) and its one line on the launcher (#/skills) ----------
  const map = {
    heading: "Your map",
    roleAt: "{role} at {company}.",
    loading: "Loading your map…",
    failed: "Your map did not load. Reload the page to try again.",
    waiting: "We are writing your map. It opens here when it is ready.",
    only: "Only you can open it.",
    signOut: "Sign out",
    // the self-serve tree (step 4, 2026-11-05): the form on #/map for a signed-in person with no map, and the line
    // under a map the site built
    tree: {
      // Projects' first step, for a person with no map yet (2026-11-10): what comes after the form
      firstHeading: "Projects",
      firstLead: "Start with your résumé and the roles you want. We then show how your skills compare with what those roles ask for, and quests that build the rest.",
      heading: "Compare your skills",
      lead: "We read your résumé against each role you pick: what it asks for and how your résumé reads for it. Then quests that build the rest. Two lines of your own come first.",
      resume: "Your résumé",
      onFile: "{name} is on file.",
      change: "Use another",
      noResume: "Add your résumé first.",
      field: "The field",
      pickField: "Pick a field",
      role: "The role you aim at first",
      pickRole: "Pick a role",
      also: "Other roles of the field, up to three",
      posting: "A posting you have in mind (optional)",
      postingHint: "Paste its text. The skills it names come first on your cards.",
      build: "Compare my skills",
      building: "Comparing your skills…",
      built: "Your comparison is ready. Your quests are next.",
      byHand: "Your map came from us, by hand. It stays as it is.",
      signedOut: "Your sign-in ended. Sign in again, then build.",
      failed: "The build did not go through. Try again in a minute.",
      self: "Compared with your résumé on {date}.",
      again: "Compare again",
    },
    // the open tree (2026-11-11, behind CONFIG.OPEN_TREE_ENABLED): the form for a visitor with no session, the line
    // under their tree, the two projects (web/preview.js: a title and a line each, never a plan or a length of time)
    // and the booking card (drawn only when CONFIG.BOOKING_TALLY holds a form id). The price is the owner's.
    // Since 2026-11-12 the form asks one question per screen (#/map/find/<step>, app.js openForm): it finds projects
    // for a portfolio, and the skill tree is what they come from. Steps c to e reuse flow.tech, flow.tools and
    // flow.accounts; the rest is here.
    // The guided front door's intake and wait (2026-12-04, CONFIG.FRONT_DOOR_ENABLED; app.js openForm, waitPage):
    // three questions, then one wait screen. "resume" has no accents in this group (the spec's spelling rule).
    front: {
      questionOf: "Question {n} of {m}",
      lead: "Three questions. Then I write three projects for the job you want.",
      roles: {
        title: "What role do you want most?",
        lead: "I read the open postings for it. Your projects aim at what those postings ask for.",
        common: "Common roles",
        change: "Change",
        explore: "Not sure yet? Explore roles first",
      },
      company: {
        label: "A company you want (optional)",
        aria: "A company you want",
        lead: "With a company, I read its own open postings first.",
        hint: "Type a company name",
        listAria: "Companies with open postings in this role",
        // the list's name once the company directory adds companies with no postings here (COMPANY_DIRECTORY_ENABLED)
        listAriaAll: "Company suggestions",
        loading: "Loading the companies…",
        none: "No company with open postings in this role matches that.",
        failed: "The companies did not load. You can go on without one.",
        open: "{n} open",
        remove: "Remove {company}",
      },
      resume: {
        title: "Show me your resume.",
        lead: "I use it to see which skills you already show, so no project repeats them. Without it I can only write generic projects.",
        typed: "No resume on this device? Write two lines about your experience.",
        typedHint: "Two years as an analyst at a bank. I built its risk dashboard in Excel and SQL.",
        min: "Write at least {n} characters.",
        short: "Write {n} more characters.",
        shortOne: "Write 1 more character.",
        enough: "That is enough. Press Next to use these lines.",
        typedName: "Your typed lines",
        // the line for the typed lines on file, in place of tree.onFile ("{name} is on file.", a file's line)
        onFileTyped: "Your typed lines are on file.",
        // the steps while the typed lines are read (in place of the file reader's "Reading your file")
        reading: "Reading what you wrote",
        none: "Add your resume or write two lines to go on.",
        // a resume over the writer's cap (CONFIG.RESUME_CUT_ENABLED, 2026-12-08): under its answer in the thread and under
        // "<name> is on file" on the forms; {read} and {total} are words
        cut: "Your resume is long, so I read the first {read} of its {total} words.",
      },
      // more about you, under the resume on question 2 (CONFIG.OPEN_EXTRAS_ENABLED, 2026-12-05; draft copy for the
      // owner): the box, its count, and the button that copies `prompt` for the person's own AI assistant. The prompt
      // is the spec's draft with its list of five set one per line (the copy eval's 20-word sentences).
      extras: {
        label: "Add more about you (optional)",
        // the owner's draft (2026-12-05), with files and no images; leadShots is his draft with screenshots, shown in its
        // place while CONFIG.EXTRAS_IMAGE_ENABLED is on (app.js extrasImageOn)
        lead: "A resume leaves things out. Add an essay, a cover letter, a LinkedIn post, or notes on projects you built. I use them to choose what your projects are about.",
        leadShots: "A resume leaves things out. Add an essay, a cover letter, a LinkedIn post, a screenshot, or notes on projects you built. I use them to choose what your projects are about.",
        // no line here on what is kept, sent or private (the owner, 2026-12-05: those live on About only)
        count: "{n} of {max}",
        // the box's placeholder (owner, 2026-12-06)
        placeholder: "Or type or paste here.",
        copy: "Copy a prompt for your AI assistant",
        copied: "Copied. Paste it into ChatGPT or Claude, then paste the answer in the box above.",
        // the owner's draft (2026-12-05) in place of `copied` while the image flag is on
        copiedShots: "Copied. Paste it into ChatGPT or Claude, then paste the answer in the box above, or add a screenshot of it.",
        promptAria: "A prompt for your AI assistant",
        prompt: "Write a summary of me for a tool that suggests portfolio projects for my job search. Use only what you already know about me from our past chats and your memory. Do not invent anything. In plain sentences, cover:\n- What I study and where.\n- My past jobs and what I did in each.\n- Projects I have built or am building, and the tools I used.\n- The tools and skills I am comfortable with.\n- The roles and industries I am aiming for.\n- What I want my career to be about, and why.\n- Things I care about outside work that a project could touch.\nLeave out anything private: health, money, family, relationships, addresses. Keep it under 450 words. If you know little about me, say so and ask me five questions instead.",
        // the files above the box (2026-12-05): one button, a row per item, at most {max} items in all. An item is
        // { name, text } whatever read it, so a later reader adds its own button and lines beside these.
        addFiles: "Add files",
        // the same button while the image flag is on: it takes PNG, JPEG and WebP too (web/shot.js, /api/shot)
        addFilesShots: "Add files or screenshots",
        listAria: "What you added",
        added: "{name}, {chars} characters",
        remove: "Remove",
        removeAria: "Remove {name}",
        reading: "Reading {name}…",
        // the status line after a pick or a Remove says what happened last (with the line of a read that failed, and
        // `full` when the pick reached the cap)
        addedOne: "Added {name}.",
        addedMany: "Added {n} files.",
        removed: "Removed {name}.",
        full:"You added {max}, the most I take. Remove one to add another.",
        cantRead: "I could not read {name}.",
        // also the line of a screenshot the reader found no text in; a screenshot that could not be read takes cantRead
        empty: "I found no text in {name}.",
        // a screenshot past the reader's daily limits (/api/shot's 429)
        shotLimit: "I have read as many screenshots as I can today. Paste the text instead.",
        cut: "I use the first {cap} characters of what you added.",
      },
      tech: {
        email: "Your email",
        later: "After your first three projects, you can say which tools you use and where you share your work.",
        write: "Write my projects",
      },
      wait: {
        title: "I am writing your three projects.",
        lead: "This takes about one minute. Keep this tab open.",
        // in place of `lead` while CONFIG.UAT_COPY_ENABLED is on (the owner's run-through, 2026-12-06; the Chat-writing mock)
        leadUat: "This takes a couple of minutes. Please keep this tab open.",
        read: "Read your resume against the open {role} postings",
        readTyped: "Read what you wrote against the open {role} postings",
        send: "Send your answers to the writer",
        write: "Write three projects that build the skills you still need",
        done: "Done",
        now: "Now",
        next: "Next",
        factsTitle: "While you wait: what {role} postings ask for",
        open: "open {role} postings",
        employers: "employers hiring for the role",
        most: "Asked for most:",
        failed: "I could not write your projects just now.",
        timeout: "The writer took too long to answer, so I stopped waiting.",
        limited: "This email has reached today's limit on new projects, so come back tomorrow.",
        limitedIp: "This network has reached today's limit on new projects, so try another connection.",
        limitedDay: "We reached today's limit on new projects for everyone, so come back tomorrow.",
        retry: "Try again",
      },
      // a write the function refused (CONFIG.RESUME_CUT_ENABLED, 2026-12-08; app.js Routes.OpenFlow.refusal): one line
      // per kind of code, in place of `wait.failed` and Try again (the same request is refused again). `other`: a code
      // the person cannot mend by an answer (the page or the site), so a reload is the thing to try.
      refused: {
        short: "Your resume is too short for me to write from. Change it and add a few more lines.",
        long: "What you sent is too long for me to take. Remove a file from more about you, or use a shorter resume.",
        email: "That email address does not work for me. Change it, and I write your projects.",
        role: "I do not know the role you picked. Change the role, and I write your projects.",
        other: "I turned this request down before writing anything. Reload the page, and I try once more.",
      },
      tune: {
        link: "Tune these projects",
        lead: "Say which tools you use and where you share your work. Then get a new set.",
        write: "Write a new set",
        back: "Back to your projects",
      },
      // the door (#/, spec 3.1): the robot and one bubble; the shelf's three examples, each labeled as one
      door: {
        headline: "Three portfolio projects, written for the job you want.",
        lead: "Tell me the role you want and show me your resume. I write three projects that close the gap between the two.",
        start: "Get my three projects",
        browse: "Just browse jobs",
        time: "Three questions. About two minutes.",
        examples: "Projects I wrote for other students",
        examplesLead: "Examples, written for sample resumes. Yours come from your own resume.",
        tag: "Example",
        sample: "written for a sample resume",
      },
      // home after the intake (#/home, spec 3.4): the goal as chips over the cards, then two ways onward
      home: {
        lead: "Projects for {role}, written for your resume and your answers. Pick the one you want to build.",
        goalAria: "Your goal",
        resumeOn: "Resume on file",
        typedOn: "Two lines on file",
        // the box under the resume held text at the write (CONFIG.OPEN_EXTRAS_ENABLED, 2026-12-05)
        extrasOn: "More about you added",
        // the person's focus over the cards (CONFIG.OPEN_FOCUS_ENABLED, 2026-12-08; the owner's Room-projects mock)
        focusTag: "Focus: {focus}",
        focusRemove: "Remove focus",
        // one line under the goal when the target changed what the projects aim at (CONFIG.OPEN_TARGET_ENABLED,
        // 2026-12-05; the owner's draft): the company had no open job in reach, or a job the person picked was above
        // Senior. `a` is "a" or "an" for the role.
        targetNone: "{company} has no open {role} job at your level today, so I aimed these at what {company} builds.",
        targetAbove: "That job is a senior one, so I aimed these at what {a} {role} could build toward that team.",
        // over the cards after question 3, for a person a gated section sent through the questions
        onward: "Go on to {screen}",
        change: "Change",
        jobs: { title: "Jobs that fit you", line: "Open {role} jobs, sorted by how well your resume fits each one.", link: "See jobs" },
        people: { title: "Who to meet", line: "Hiring managers, recruiters and alumni for {role}, and what to say.", lineAt: "Hiring managers, recruiters and alumni at {company}, and what to say to each.", link: "See people" },
        nextAria: "What to do next",
        // over two cards when the writer's checks dropped the third (the write's `dropped`; owner's words, 2026-12-04)
        two: "One project did not pass my checks, so here are two.",
        // the heading over the cards, by how many are on screen (2026-12-05, Harsh's session: "Your projects" read as
        // his own past work); Copy.map.open.projects.heading stays the crumb's, the menu's and the tab's name
        cardsHeading: { 1: "One project for you to build", 2: "Two projects for you to build", 3: "Three projects for you to build" },
        // the job the person carried in or picked, as a chip over the cards and a line on the wait (2026-12-05)
        forJob: "For: {title} at {company}",
        forJobBare: "For: {title}",
        forJobs: "For {n} jobs you picked",
        // under "What should be different?" (2026-12-05): the one line there, always; a new set needs a reason of a few
        // characters, and a press with less turns this line amber
        reason: "Tell me what to change, so the next three fit you better.",
        // Forget them under the cards asks once (2026-12-05), as Forget on About you does; its yes and Keep are
        // Copy.map.front.you's. Forget them clears the projects and the answers to the questions, never the resume.
        forgetAsk: "Forget these projects and your answers?",
      },
      // home before the intake, and the gate (spec 3.4 and 3.5): what is open now, and what each section needs
      gate: {
        title: "You have not told me your goal yet.",
        named: "{screen} opens after the three questions.",
        lead: "Tell me the role you want and show me your resume. I write three portfolio projects for you, and the rest of GradBuddy opens.",
        openNow: "Open now",
        later: "Opens after the three questions",
        screens: { projects: "Your projects", network: "Who to meet", classes: "Classes", skills: "Recommended for you", fit: "Your fit for a role" },
        needs: { goalResume: "It needs your goal and your resume.", goal: "It needs your goal." },
        open: {
          jobs: { title: "Browse jobs", line: "Search the open jobs for grad students by title, company, place and sponsorship.", link: "Browse jobs" },
          examples: { title: "Example projects", line: "See what a project looks like. Our AI wrote these for sample resumes, not for you.", link: "See examples" },
          explore: { title: "Explore roles", line: "See what each role asks for, field by field.", link: "Explore roles" },
        },
        locked: {
          fit: { title: "Jobs that fit you", line: "The same jobs, sorted by how well your resume fits each one.", needs: "Needs your goal and your resume" },
          people: { title: "Who to meet", line: "Hiring managers, recruiters and alumni for your role, and what to say.", needs: "Needs your goal" },
          classes: { title: "Classes", line: "Spring 2027 classes that are relevant to the job you want.", needs: "Needs your goal", needsSchool: "Needs your goal and a {schools} email" },
        },
      },
      // About you with the front door (#/you): the goal with Change, and Forget for what this browser keeps
      you: {
        lead: "Your goal is what I write your projects for. Change it here, or forget it.",
        forget: "Forget",
        // with the account on, its delete takes the rows and never the sign-in
        accountKept: "Your account and its email stay, so you can sign in again.",
        // Forget asks once (owner, 2026-12-04)
        forgetAsk: "Forget your goal, your resume and your projects?",
        accountAsk: "Delete all of it from your account and this browser?",
        forgetYes: "Forget",
        forgetKeep: "Keep",
        forgotten: "Forgotten. This browser no longer keeps your goal, your resume or your projects.",
      },
      // the top bar with the front door (the side menu, behind its own flag, replaces it later)
      bar: { projects: "Your projects", jobs: "Jobs", network: "Who to meet", more: "More", classes: "Classes", explore: "Explore roles" },
      // the side menu that folds (CONFIG.SIDE_MENU_ENABLED, spec 3.6): its name, the menu button's three states, what a
      // lock says to a screen reader, and the foot before the intake (after it, the goal as home shows it)
      side: {
        aria: "Menu",
        open: "Open the menu",
        fold: "Fold the menu",
        close: "Close the menu",
        locked: "Opens after the three questions",
        // the lock's words with the intake as one chat (CONFIG.CHAT_INTAKE_ENABLED): there are no three questions
        lockedChat: "Opens once your projects are ready",
        noGoal: "You have not picked a goal yet.",
      },
      // Ask GradBuddy (CONFIG.ASK_ENABLED, spec section 4): the button, the panel, the door's box. Route only: it opens a
      // screen and sets its filters. The examples are sentences of evals/ask_sentences.json, so the eval covers them.
      ask: {
        button: "Ask GradBuddy",
        heading: "Ask GradBuddy",
        lead: "Say where you want to go. I open the screen and set its filters.",
        close: "Close Ask GradBuddy",
        label: "Where do you want to go?",
        doorLabel: "Looking for something else? Say it in a sentence.",
        placeholder: "PM jobs in New York that sponsor visas",
        send: "Ask",
        doorSend: "Go",
        you: "You asked:",
        busy: "Reading your sentence…",
        card: "I can open this for you",
        filters: "Filters",
        go: "Go there",
        notMeant: "Not what you meant?",
        none: "I can open a screen and set its filters. I cannot answer that yet.",
        failed: "I could not read that one.",
        fallback: "Search jobs for these words",
        examplesLabel: "Try one of these",
        examples: ["PM jobs in New York that sponsor visas", "Who should I talk to at Netflix", "Classes for product managers"],
      },
      // The intake as one chat thread with GradBuddy (2026-12-06, CONFIG.CHAT_INTAKE_ENABLED; web/intake_thread.js reads
      // this group as its COPY, web/intake_chat.js draws it): the owner's mocks Chat-role, Chat-notsure, Chat-resume,
      // Chat-tools, Chat-writing and Chat-ready, word for word; IntakeThread.SOURCES says where each string came from,
      // "invented" for the few no mock has.
      intake: {
        title: "Get my three projects",
        thread: { earlier: "Earlier answers stay in the thread. Scroll up to see or change them.", none: "None for now.", change: "Change" },
        greeting: "Hi, I'm GradBuddy. I can help you find project ideas for your portfolio, based on your past experience and the jobs you are applying for.",
        role: {
          q: "What is the one role you are targeting most after graduation?",
          lead: "My database has tens of thousands of open jobs. I use them when I write your project ideas. Each project aims at the skills those postings ask for, and builds on the skills you already have from your work experience.",
          common: "Common roles",
          notSure: "Not sure yet? Explore roles first",
          notSureMe: "Not sure yet",
          placeholder: "Type a role, a field or a job title",
          send: "Send",
        },
        notsure: {
          lead: "That's fine. There are two ways to start.",
          resume: "Recommend roles from my resume",
          resumeBody: "Upload your resume. I name the roles your past experience fits best.",
          explore: "Let me explore",
          exploreBody: "Tell me some roles you are thinking about. I show what I have close to them.",
          recs: "These are the roles your past experience fits best. Pick one, or type another.",
          reading: "Reading your resume for roles…",
        none: "I could not name a role from your resume. Pick a common role above, or type one.",
        },
        closest: {
          lead: "I don't have a role called \"{words}\". These are the closest roles I found. Pick one, or keep your own words and I write for that role from what I know.",
          none: "I don't have a role called \"{words}\", and nothing close to it. Try other words, or look by field.",
          keep: "Keep \"{words}\"",
          byField: "Or look by field",
          fieldRoles: "{names}, +{n} more roles",
          open: "{n} open",
          all: "See all {n} fields",
        },
        companies: {
          q: "Which companies are you targeting?",
          lead: "This is optional. Add up to three. If a company is in my database, I use its open postings. If it is not, I do my own research on the company to shape your projects.",
          // the lead without the company lookup (COMPANY_LOOKUP_ENABLED off: no research is done), and with one company
        // (OPEN_COMPANIES_ENABLED off): the mock's own sentences, the ones that would not be true left out
        leadNoLookup: "This is optional. Add up to three. If a company is in my database, I use its open postings.",
        leadOne: "This is optional. If a company is in my database, I use its open postings. If it is not, I do my own research on the company to shape your projects.",
        leadOneNoLookup: "This is optional. If a company is in my database, I use its open postings.",
        // beside a company with no open posting in the role (COMPANY_LOOKUP_ENABLED on)
        research: "I will research this one",
        moreOne: "You can add one more.",
          more: "You can add {n} more.",
          full: "You added {max}, the most I take. Remove one to add another.",
          dupe: "{company} is already on your list.",
          long: "Use at most {max} characters.",
          remove: "Remove {company}",
          placeholder: "Type a company name, then press Enter",
          next: "Next",
          // several typed in one entry (CONFIG.COMPANY_SPLIT_ENABLED, 2026-12-08; the owner's Room-answers mock): split on
          // commas, semicolons and " and ", one line under the chips; more than the step takes, one line naming the rest
          splitTwo: "You typed two companies in one line. I added them as two.",
          splitThree: "You typed three companies in one line. I added them as three.",
          over: "I take up to three companies, so I left out {names}.",
          overOne: "I take one company, so I left out {names}.",
          keepOne: "Keep \"{text}\" as one name",
        },
        resume: {
          q: "Show me your resume.",
          lead: "I use it to see which skills you already show, so no project repeats them.",
          choose: "Choose a file",
          drop: "or drop a PDF or Word file here",
          fold: "Don't have your resume on this device?",
          foldLead: "Paste the text of your resume, or add a screenshot of it.",
          placeholder: "Paste your resume text",
          aria: "Resume text",
          pasted: "My pasted resume",
          none: "Add your resume to go on.",
          min: "Write at least {n} characters.",
          short: "Write {n} more characters.",
          shortOne: "Write 1 more character.",
          fewWords: "{name}: we read only {words} words. If this is a scan, try a text or DOCX export.",
        reading: "Reading {name}…",
        cantRead: "I could not read {name}.",
          next: "Next",
          // the line in the thread while a pasted resume is read (CONFIG.RESUME_READ_LINE_ENABLED; a file says `reading`)
          readingPaste: "Reading your resume…",
        },
        extras: {
          q: "Add more about you.",
          lead: "This is optional. A resume leaves things out. The more I know, the more personal your projects are.",
          promptLead: "To get context quickly, paste this prompt into Claude or ChatGPT. It writes a short summary that I use to make your projects more compelling and personal.",
          copy: "Copy a prompt for your AI assistant",
          also: "You can also add an essay, a cover letter, a LinkedIn post, a GitHub repo or a job link. A screenshot is fine.",
          addFiles: "Add files or screenshots",
          addLink: "Add a link",
          chars: "{chars} characters",
          reading: "Reading {name}…",
          linkFailed: "I'm sorry, I could not read this page. Please add a screenshot of it instead.",
          addShot: "Add a screenshot",
        // the box "Add a link" opens (LINK_READER_ENABLED)
        linkLabel: "A link to a public page",
        linkAdd: "Add",
        // after "Copy a prompt": the box is under the thread here
        copied: "Copied. Paste it into ChatGPT or Claude, then paste the answer in the box below.",
        shotLimit: "I have read as many screenshots as I can today. Paste the text instead.",
          remove: "Remove",
          removeAria: "Remove {name}",
          full: "You added {max}, the most I take. Remove one to add another.",
          empty: "I found no text in {name}.",
          badLink: "That does not look like a link.",
          notes: "my notes",
          placeholder: "Paste your summary or type notes here",
          next: "Next",
        },
        code: {
          q: "Do you use code in your work?",
          options: { no_code: "No, I don't code", ai_tools: "I make things with AI tools", read_code: "I can read and change a little code", write_code: "I write code, such as Python or SQL" },
          none: "Pick the one closest to you to go on.",
        },
        tools: {
          q: "Which tools do you already use or feel comfortable with?",
          lead: "Tap the ones you have tried. Your projects use them first.",
          tryNew: "Open to trying a new tool?",
          yes: "Yes",
          no: "No",
          meYes: "{names}. Open to a new tool.",
          meNo: "{names}. Not open to a new tool.",
          meYesOnly: "Open to a new tool.",
          meNoOnly: "Not open to a new tool.",
          placeholder: "Type another tool, then press Enter",
          remove: "Remove {name}",
          full: "That is as many tools as I take. Remove one to add another.",
          next: "Next",
        },
        share: {
          q: "Where do you want to show your work when it is ready?",   // the mock says "when it is done": the copy rule refuses the passive
          options: { linkedin: "LinkedIn", github: "GitHub", own_site: "My own site", pdf: "A PDF I can send", not_sure: "Not sure yet" },
        },
        email: { q: "Last one. What is your email?", placeholder: "Your school email", write: "Write my projects", bad: "Enter your email to go on." },
        writing: {
          title: "I'm coming up with projects for you.",
          lead: "This takes a couple of minutes. Please keep this tab open.",
          doing: "What I'm doing",
          read: "Read your resume against {n} open {role} postings",
          readBare: "Read your resume against the open {role} postings",
          company: "Looked at {companies}'s open postings at your level",
          write: "Writing three projects that build the skills you still need",
          check: "Check each project against my rules",
        // the company row for a company with no open posting here (COMPANY_LOOKUP_ENABLED on)
        research: "Looked up {companies} on the web",
          done: "Done", now: "Now", next: "Next",
          failed: "I could not write your projects just now.",
          timeout: "The writer took too long to answer, so I stopped waiting.",
          limited: "This email has reached today's limit on new projects, so come back tomorrow.",
          limitedIp: "This network has reached today's limit on new projects, so try another connection.",
          limitedDay: "We reached today's limit on new projects for everyone, so come back tomorrow.",
          retry: "Try again",
        },
        wait: {
          title: "While you wait",
          open: "{role} roles are open on GradBuddy now",
          employers: "employers are hiring for the role",
          most: "Asked for most:",
          network: "Interested in networking? I can help you find alumni and people in this role at {company}.",
          networkBare: "Interested in networking? I can help you find alumni and people in this role.",
          browse: "Browse the roles in a new tab",
          meet: "See who to meet in a new tab",
          foot: "This card goes away when your projects are ready.",
        },
        ready: {
          wrote: "Wrote three projects in {time}",
          title: "Your projects are ready.",
          head: "Three projects · {role}",
          headCompany: "Three projects · {role} · {company}",
          quick: "Quick win",
          stretch: "Stretch",
          see: "See my projects",
          foot: "You can ask me to change them at any time. From here, I'm the button at the bottom right of every page, and this chat comes with me.",
          minute: "1 minute", minutes: "{n} minutes", second: "1 second", seconds: "{n} seconds",
        },

      },
      // Every answer in the right sidebar once projects exist (CONFIG.ANSWERS_SIDEBAR_ENABLED, 2026-12-08; the owner's
      // Room-answers mock): "Change" over the cards and on "Your goal" opens it; nothing is written until "Update my
      // projects", and nothing when nothing changed; where to show the work applies at once
      answers: {
        title: "Your answers",
        close: "Close",
        // a job a link carried in, which the next set is written for (with the press)
        job: "The job you opened goes into your new set when you update your projects.",
        change: "Change",
        replace: "Replace",
        clear: "Remove",
        labels: { role: "Role", companies: "Companies, up to three", resume: "Resume", extras: "More about you", code: "Code", tools: "Tools", share: "Where you show your work", focus: "Focus" },
        changeAria: "Change: {what}",
        roleAria: "The role you want most",
        addCompany: "Add a company",
        add: "Add",
        notes: "Your notes",
        addFiles: "Add files",
        addTool: "Add a tool",
        focusLabel: "What you want from your projects, in your own words",
        update: "Update my projects",
        updating: "Updating your projects…",
        updateLead: "I write three new ones. Today's three move to Previously generated.",
        nothing: "You have not changed anything yet, so I have nothing new to write.",
        shareSaved: "Saved. Your projects stay as they are.",
        resumeNew: "{name} (new)",
      },
      // The door as the owner's Main and Door-browse mocks (2026-12-06, CONFIG.FRONT_DOOR_CHAT_ENABLED), and the Ask
      // panel's saved thread (CONFIG.ASK_THREAD_ENABLED, the Projects-ask mock). `chosen` names the mark beside a
      // chosen button for a screen reader; the mark itself is a glyph.
      chat: {
        lead: "I can help you start a portfolio project that targets the job you want. Tell me the role and show me your resume. I come up with three projects that build the skills you need to be a competitive applicant.",
        time: "A short chat with GradBuddy. About three minutes.",
        browse: {
          aria: "Ask GradBuddy",
          hi: "Hi, I'm GradBuddy.",
          line: "I can help you target specific jobs. Describe in a sentence the kind of job you are looking for, or a career you would like to explore.",
          tryThese: "Try one of these",
          examples: ["PM jobs in New York that sponsor visas", "Remote data analyst jobs for new graduates", "Strategy roles in New York"],
          label: "The job you are looking for",
          find: "Find jobs",
          all: "Or see all open jobs",
        },
        setup: "Your setup chat · {n} messages",
        setupOne: "Your setup chat · 1 message",
        ready: "Your projects are ready. Tell me what to change, or where you want to go.",
      },
    },
    open: {
      heading: "Find projects for your portfolio",
      lead: "A few questions, one per screen. We pick projects from what your target roles ask for and what your résumé shows.",
      // the roles step (2026-11-27): the main role first, then up to three more of its field; one field only. Picked
      // by clicking a field and then a role (2026-12-02: no search box; the search on this step is for sample jobs)
      roles: {
        title: "Pick the role you want most",
        lead: "Pick its field, then the role. Your projects aim at this role.",
        more: "Add up to three more in {field} (optional)",
        oneField: "Only roles in {field} show now.",
        startOver: "Start over",
        browse: "Fields",
        browseAria: "Fields",
        fieldRoles: "Roles in {field}",
        noRole: "Pick a role to go on.",
      },
      // a job a link from Find jobs or the fit screen carries (2026-12-02), under the lead of the first question
      job: {
        forJob: "For this job: {title} at {company}.", finding: "Finding the job…",
        gone: "We could not find that job in today's listings.", back: "See the job →", drop: "Not for this job",
      },
      resume: {
        title: "Your résumé",
        lead: "Your projects build on what it already shows.",
        noResume: "Add your résumé to go on.",
      },
      // sample jobs on the roles step (2026-12-02): open postings of the picked roles, three at most; the projects are
      // written for them. The paste box is the fallback for a job the search does not have.
      jobs: {
        title: "Sample jobs (optional)",
        lead: "Search the open jobs in your roles by title or company. Pick up to three, and we write your projects for them.",
        label: "Search sample jobs by title or company",
        hint: "A job title or a company",
        listAria: "Sample jobs",
        loading: "Loading the open jobs…",
        none: "No open job in your roles matches that.",
        failed: "The jobs did not load. You can still paste a posting.",
        anyAt: "Any job at {company} in these roles ({n})",
        anyAtOne: "Any job at {company} in this role ({n})",
        picked: "We write your projects for",
        at: "{title} at {company}",
        remove: "Remove",
        removeAria: "Remove {title} at {company}",
        added: "Added {title} at {company}.",
        addedMany: "Added {n} jobs at {company}.",
        removed: "Removed {title} at {company}.",
        full: "You picked three jobs. Remove one to pick another.",
        gone: "A job you picked has closed or left your roles, so we took it off.",
        paste: "Can't find it? Paste a posting",
        pasteLabel: "A posting you have in mind",
      },
      noTech: "Pick the one closest to you to go on.",
      // over the question when saved answers from an older version were out of date (Routes.OpenFlow.migrate, 2026-12-02)
      reset: "Some saved answers were out of date, so we removed them.",
      last: {
        title: "Last, your email",
        goThere: "Go to that step",
      },
      email: "Your email",
      emailHint: "you@school.edu",
      badEmail: "Enter your email to go on.",
      find: "Find my projects",
      finding: "Finding your projects…",
      failed: "We could not find your projects just now. Try again in a minute.",
      questsHeading: "Your projects",
      questsLead: "Written for your résumé and these roles. Open one to see its steps.",
      writing: "Writing your projects from your résumé and your roles. Keep this page open while we write.",
      questsLimited: "We reached today's limit on new projects. Come back tomorrow for yours.",
      questsFailed: "We could not write your projects just now.",
      retry: "Try again",
      postingHint: "Paste its text. Your projects lean toward the skills it names.",
      forget: "Forget it",
      previewHeading: "Two projects you could build",
      previewOne: "A project you could build",
      previewLead: "Picked from what {role} hiring asks people to show and the skills you still have to evidence or build. A title and a line each, not a plan.",
      builds: "Builds: {skills}",
      // the example shelf under the first question (CONFIG.PROJECT_EXAMPLES_ENABLED, 2026-11-29)
      examples: {
        heading: "Projects like the ones you get",
        headingField: "Projects like the ones you get in {field}",
        lead: "Our AI wrote these for sample résumés. It writes yours for your résumé and your roles.",
        open: "See the steps",
        // the door's examples in the right sidebar (CONFIG.RIGHT_SIDEBAR_ENABLED, 2026-12-06; the owner's Door-steps mock)
        openSide: "Steps are open on the right",
        sideClose: "Close the steps",
        getThree: "Get three like this for me",
        artifacts: { finding: "A one-page finding", live_page: "A live page or app", assistant: "A reusable assistant", automation: "An automation", workspace: "A workspace", sourced_list: "A sourced list", deck_prototype: "A deck or prototype" },
      },
      // #/map/projects (2026-11-27, SKILL_TREE_ENABLED off): the waiting state, the three cards, "None of these"
      projects: {
        heading: "Your projects",
        lead: "Projects for {role}, written for your résumé and your answers. Pick the one you want to build.",
        writing: "Writing three projects from your résumé and your answers.",
        keepOpen: "Keep this page open while we write.",
        carouselAria: "Your projects",
        slideAria: "Project {n} of {m}",
        prev: "Previous project",
        next: "Next project",
        dotAria: "Show project {n}",
        levels: { beginner: "Beginner", intermediate: "Intermediate" },
        // the lighter card (CONFIG.PROJECT_CARD_LIGHT_ENABLED, 2026-11-29): the level in words, the tools on one line
        levelsPlain: { beginner: "No experience needed", intermediate: "A step further" },
        // in place of levelsPlain while CONFIG.UAT_COPY_ENABLED is on (owner, 2026-12-06): words on screen only
        levelsUat: { beginner: "Quick win", intermediate: "Stretch" },
        withTools: "Build it with {tools}",
        // a project that names Claude or ChatGPT alone shows both (owner, 2026-12-07; ProjectGuide.showTools)
        toolPair: "Claude/ChatGPT",
        youShip: "What you ship",
        builds: "Skills it builds",
        buildWith: "Build with",
        showOn: "Show it on",
        yours: "you use this",
        pick: "Pick this one",
        // the Explore sidebar (CONFIG.RIGHT_SIDEBAR_ENABLED, 2026-12-06; the owner's Projects and Projects-explore mocks)
        explore: "Explore",
        exploreOpen: "Open on the right",
        sideClose: "Close this project",
        leadSide: "Written for your résumé and your answers. Explore each one, then pick the one you want to build.",
        make: "What you make",
        practise: "What you practise",
        // the sets kept in this browser (CONFIG.PROJECT_SETS_ENABLED, 2026-12-06): {when} is one of `when`
        latest: "Latest · written {when}",
        earlier: "An earlier set · written {when}",
        toLatest: "Back to the latest set",
        previous: "Previously generated · {n} sets",
        previousOne: "Previously generated · 1 set",
        setProjects: "{n} projects",
        setProjectsOne: "1 project",
        openSet: "Open this set",
        setOpen: "Open now",
        when: { today: "today at {time}", yesterday: "yesterday at {time}", day: "{date} at {time}", dateOnly: "{date}" },
        // "Adjust this project" in the Explore sidebar (CONFIG.OPEN_ADJUST_ENABLED, 2026-12-06)
        adjust: {
          label: "Adjust this project",
          hint: "I don't have Canva. Use PowerPoint instead.",
          button: "Rewrite this project",
          busy: "Rewriting this project…",
          lead: "The other two projects stay as they are.",
          need: "Say what to change first.",
          done: "Rewritten. The other two projects stay as they are.",
        },
        // the sketch of the finished project (CONFIG.PROJECT_SKETCH_ENABLED, 2026-12-08; the owner's Room-kinds and
        // Room-explore mocks): one fixed drawing per kind of project (web/sketch.js), with each kind's standard sections
        sketch: {
          heading: "What it could look like",
          caption: "A sketch of what this kind of project usually holds. Yours will look different.",
          aria: "A sketch of {what}, with {sections}",
          sections: {
            deck_prototype: ["Title", "The problem", "What I found", "The recommendation", "How to measure it"],
            finding: ["The answer", "First support", "Second support", "Third support", "What stays uncertain", "Sources"],
            live_page: ["The page's name", "What you put in", "What comes out"],
            sourced_list: ["The item", "What it says", "Its source"],
            assistant: ["Its instructions", "First input", "Its answer", "Second input", "Its answer"],
            automation: ["What starts it", "What it does", "Where the result goes"],
            workspace: ["Record", "Linked to", "Status"],
          },
        },
        // "Make adjustments" beside Explore on each card (CONFIG.CARD_ADJUST_ENABLED, 2026-12-08; the Room-projects and
        // Room-explore mocks): the panel opens with the cursor in the box, whose label is the mock's
        makeAdjust: "Make adjustments",
        adjustAsk: "What should change in this project?",
        none: "None of these",
        noneUat: "These don't suit me",   // CONFIG.UAT_COPY_ENABLED (owner, 2026-12-06)
        noneTitle: "What should be different?",
        noneHint: "Less writing and more data. Use a tool I already have…",
        rewrite: "Write three new ones",
        rewriting: "Writing three new ones from what you said.",
        // which limit ran out (the function's 429 names it, 2026-11-29): the person's own, the network's, everyone's
        limited: "You have used today's rewrites for this email. The projects above stay here. Come back tomorrow for new ones.",
        limitedIp: "This network has reached today's limit on new projects. Try from another connection, or come back tomorrow.",
        limitedDay: "We reached today's limit on new projects for everyone. Come back tomorrow.",
        failed: "We could not write your projects just now.",
        retry: "Try again",
        fallbackHeading: "Two projects you could build",
        fallbackLead: "Picked from what {role} hiring asks people to show. A title and a line each.",
        // the help line (owner's words, 2026-11-27): {free} and {paid} are its two links; sessionOne when no paid form
        session: "Having trouble or want to dive deeper? Book a {free} or {paid} with Wally.",
        sessionOne: "Having trouble or want to dive deeper? Book a {free} with Wally.",
        sessionFree: "30-minute follow up",
        sessionPaid: "90-minute working session",
        kept: "Your projects live in this browser only.",
        change: "Change my answers",
        forget: "Forget them",
      },
      // #/map/projects/<id>: the project picked
      picked: {
        back: "See the other two",
        backUat: "See generated projects",   // CONFIG.UAT_COPY_ENABLED (owner, 2026-12-06)
        whyRole: "Why the role asks for it",
        whyYou: "Why it suits you",
        steps: "Steps",
        prompt: "Your starter prompt",
        promptUat: "Your starter prompt for the tool you will build with",   // CONFIG.UAT_COPY_ENABLED (owner, 2026-12-06)
        promptLead: "Paste it into the tool you build with.",
        copy: "Copy",
        copied: "Copied.",
        copyFailed: "Select the text and copy it.",
        copyPrompt: "Copy the starter prompt",
        copyPost: "Copy the draft post",
        share: "Share it",
        post: "A draft post",
        download: "Download your project guide",
        downloadLead: "One file with your steps, your prompt and how to show the result. It opens in any browser, offline too.",
        // the same project as a brief an AI assistant coaches from (ProjectGuide.brief), on top of the page with the guide
        guideHeading: "Take it with you",
        assistLead: "Or let an AI assistant coach you through it. Give the brief to Claude, ChatGPT, Codex or the one you use. It takes you one step at a time.",
        copyBrief: "Copy the brief for your assistant",
        downloadBrief: "Download the brief (.md)",
        // the Build part's two cards (CONFIG.BUILD_GUIDE_ENABLED, 2026-12-06; the owner's Build mock): the guide is the
        // brief too, so the two brief buttons go; the prompt card names its tool and the plugin question
        takeAssist: "You can also upload this guide to Claude, ChatGPT or the assistant you use. It then guides you through the project one step at a time, and asks you questions before it gives answers.",
        promptTool: "Tool: {tool}",
        copyPromptBtn: "Copy the prompt",
        toolOr: " or ",
        // {tool}: one tool, "A or B", or "A, B or C" (toolOr before the last)
        plugin: "Is the {tool} plugin turned on in your assistant? The guide tells your assistant to ask whether you want to build in the chat or in the tool itself.",
        pluginNone: "Is a plugin for your tool turned on in your assistant? The guide tells your assistant to ask whether you want to build in the chat or in the tool itself.",
        // the three parts (CONFIG.PROJECT_PARTS_ENABLED, 2026-11-28): the nav (Start, Build, Share: the owner's words), the first part's heads, the links between
        // parts, the count of ticks, the finish once every step is ticked
        parts: { overview: "Start", build: "Build", share: "Share" },
        partsAria: "Parts of this project",
        make: "What you'll make",
        livesOn: "It goes live on: {places}.",
        practise: "What you'll practise",
        need: "What you need",
        // "Who asks for this" (CONFIG.PROJECT_ASKS_ENABLED, 2026-11-29): the count, the sectors, the method, open postings
        asks: "Who asks for this",
        // the line under the heading (owner, 2026-12-08, for the demo): {role} is Copy.roleNoun of the role's label; the
        // count line left the card, the method line under it stays as it was
        asksLine: "This project helps you build skills that will make you more competitive for {role} roles.",
        asksMethod: "Counted in the {role} postings in the atlas, open and closed. A posting counts when it names one of the skills above.",
        asksLive: "Open now",
        asksAt: "{title} at {company}",
        // the writer's parts of 2026-11-29 (CONFIG.PROJECT_CHECKS_ENABLED)
        doneWhen: "Done when",
        check: "Check:",
        ownTag: "Yours first. Do this in your own words before you ask a tool.",
        briefFor: "For: {reader}",
        reflect: "One question before you post",
        reflectLead: "Answer it in your own words. Your answer makes a good second paragraph for the post.",
        start: "Start building",
        resume: "Go on building",
        brief: "What you're making",
        done: "{n} of {m} steps done.",
        toShare: "Next: share it",
        toOverview: "Back to the start",
        toBuild: "Back to the steps",
        finished: "You finished this one",
        finishedLead: "You ticked every step. This project shows:",
        another: "Build another",
        gone: "That project is not in this browser any more.",
        toAll: "See your projects",
      },
      // the Share part (CONFIG.SHARE_PROMPTS_ENABLED, 2026-12-06; the owner's Share mock): the place picker, the two
      // prompts (web/project_guide.js PROMPTS, fixed templates) and the tips of the place picked (ProjectGuide.SHARE_PLACES)
      share: {
        heading: "Put it where people can see it",
        lead: "Where do you want to put it? The tips below change with your choice.",
        placesAria: "Where you put it",
        places: { linkedin: "LinkedIn", github_pages: "GitHub Pages", canva: "A public Canva link", x: "X", pdf: "A PDF I send" },
        tipsFor: { linkedin: "Tips for LinkedIn", github_pages: "Tips for GitHub Pages", canva: "Tips for a public Canva link", x: "Tips for X", pdf: "Tips for a PDF you send" },
        openPlace: { linkedin: "Open LinkedIn", github_pages: "Open GitHub", canva: "Open Canva", x: "Open X" },
        portfolio: "Add it to your portfolio",
        portfolioLead: "Copy this prompt for your AI assistant. It asks how you set up your portfolio, then gives you the steps to add this project. It also works if you have no portfolio yet.",
        copyPortfolio: "Copy the portfolio prompt",
        post: "Share it",
        postLead: "Copy this prompt to draft the post with your AI assistant, in your own voice.",
        postAsks: "It first asks you this question: {question}",
        postAsksNone: "It first asks you what you made and the one hard choice you made.",
        copyPost: "Copy the post prompt",
        before: "Before you send it to anyone: the link opens without a sign-in, the first page says what it is and which role it is for, and you can defend every number in an interview.",
      },
      book: {
        heading: "Get a personalized project plan and a 90-minute session to get started",
        line: "A 1:1 session. We pick your project and plan it around your résumé and your roles. Then we start it together. $40.",
        button: "Book a session · $40",
      },
    },
    // the map screen (web/map.js, app.js drawMap), two pages since 2026-11-10: Quests (one quest at a time, the slim
    // path, up next) and Skill tree (the legend bar, the tree or its list, the node panel). No time estimate shows.
    print: "Print",
    questsTitle: "{name}'s quests",
    questsHeading: "Your quests",
    treeTitle: "How {name}'s skills compare",
    treeHeading: "How your skills compare",
    treeSub: "Next to what {role} and the roles near it ask for.",
    treeSubOne: "Next to what {role} asks for.",   // a comparison with one role
    nav: { quests: "Quests", tree: "Your skills" },
    navAria: "Your map",
    // the levels: the head and the copy's name for each (the file's labels carry durations)
    levelHead: "Level {n}",
    reachHead: "Reach",
    levels: { 1: "Fundamentals", 2: "Demos", 3: "One real project", reach: "Optional" },
    // the level of the side projects a person picked (2026-11-11), first on the path; no number
    sideHead: "Your side project",
    startSide: "Start a side project",
    emptySide: "Pick a side project, and it shows here as your first quest.",
    sideTag: "Written for you by a model",
    // #/map/start, the side-project flow (web/quests.js; behind CONFIG.QUESTS_ENABLED): one question per screen
    flow: {
      heading: "Start a side project",
      stepOf: "Step {n} of {m}",
      back: "← Back",
      next: "Next",
      skipStep: "Skip this",
      // beside a Next that waits, when the step names nothing more exact (stepFrame, 2026-12-02)
      need: "Answer this question to go on.",
      progressAria: "Your place in the questions",
      aim: {
        title: "Which roles are you aiming at?",
        lead: "Pick one to four roles of one field. Your side projects aim at what they ask for.",
        search: "Type a role or a job title",
        searchLabel: "Search the roles",
        // beside a role the search found by its postings' titles (web/rolesearch.js), the title most of them carry
        fromTitle: "postings say “{title}”",
        hearted: "Roles you hearted",
        none: "No role matches. Try another word.",
        otherField: "Pick roles of one field. This one sits in {field}.",
        full: "Four roles is the most.",
        remove: "Remove {role}",
        fixed: "Your map has its own roles. They stay as they are.",
        // a seam: saved jobs feed this step once a saved-jobs store exists (PLAN.md, Later)
      },
      bring: {
        title: "What you bring",
        resume: "Your résumé",
        onFile: "{name} is on file.",
        band: "It reads as {band} for {role}.",
        replace: "Use another",
        noResume: "Add your résumé to go on.",
        more: "Add more about you",
        choose: "Add a file",
        moreLead: "A LinkedIn PDF, school essays or other PDFs and text files. They help aim your projects.",
        added: "{name}, {chars} characters",
        drop: "Remove",
        cut: "We send the first {cap} characters of what you added.",
        cantRead: "We could not read {name}.",
        reading: "Reading {name}…",
      },
      tech: {
        title: "How technical do you feel?",
        options: { no_code: "I don't code", ai_tools: "I build with AI tools", read_code: "I can read and edit code", write_code: "I write code" },
        // a field whose work is files (no code kind in the kit for it, Routes.OpenFlow.codeField; 2026-12-02): the same
        // four answers, in words for work made in spreadsheets, documents and decks; {work} is what the role's hiring
        // asks to see (web/data/standards.json shows, Preview.work)
        files: {
          title: "Do you use code in your work?",
          lead: "{role} hiring asks to see work like {work}. Your answer helps us suggest tools you can use.",
          leadPlain: "Your answer helps us suggest tools you can use.",
          options: { no_code: "No, I don't code", ai_tools: "I make things with AI tools", read_code: "I can read and change a little code", write_code: "I write code, such as Python or SQL" },
        },
      },
      // the tools step (2026-11-27): what the person names first, then the kit's kinds for their field as taps, then one
      // yes or no; nothing is required
      tools: {
        title: "What do you already use or feel comfortable with?",
        ownHint: "PowerPoint, Google Sheets with Gemini, Canva…",
        kinds: "Tools people in {field} use",
        kindsAll: "Tools people use",
        kindsLead: "Tap the ones you have tried. Leave the rest.",
        tryNew: "Open to trying a new tool?",
        yes: "Yes",
        no: "No",
        tryNewLine: "Projects then suggest tools with a free plan or free trial.",
      },
      // the share step (2026-11-27; it took the accounts step's place): where the work shows, LinkedIn tapped until the
      // person taps something, then the portfolio site and where it lives
      share: {
        title: "Where would you show your work?",
        lead: "Tap every place that fits. We tapped LinkedIn for you.",
        placesAria: "Places to show your work",
        own: "Anywhere else you post?",
        ownHint: "Instagram, YouTube, a Discord server…",
        portfolio: "Do you have a portfolio site?",
        no: "No",
        yes: "Yes",
        host: "Where do you host it?",
        note: "Its address or a note (optional)",
        noteHint: "yourname.com",
        // a field whose work is files (as tech.files): where such work goes, the places as the second thing, a website
        // as optional. Nothing here is an input the request lacks; the taps and the site answer are the same.
        files: {
          where: "Work like {work} can also go out as a file. Send it as a PDF or a short deck, feature it on LinkedIn, or bring it to a coffee chat.",
          wherePlain: "Your work can also go out as a file. Send it as a PDF or a short deck, feature it on LinkedIn, or bring it to a coffee chat.",
          lead: "Tap any place you would also post it. We tapped LinkedIn for you.",
          ownHint: "A club newsletter, a group chat…",
          portfolio: "Do you have a personal website?",
          portfolioLead: "Optional. Your projects work without one.",
        },
      },
      pick: {
        title: "Your side projects",
        lead: "Pick one. It joins your quests.",
        building: "Comparing your skills first…",
        writing: "Writing three side projects for you…",
        writingNote: "A model writes them from how your skills compare and your answers. It takes a little while.",
        buildWith: "Build with",
        liveOn: "Put it live on",
        choose: "Pick this one",
        picking: "Adding it…",
        more: "Write three more",
        left: "You can ask {left} more times today.",
        capped: "You asked for {cap} sets today, the most we write. Come back tomorrow.",
        noValid: "None of the projects held up. Try again, or change an answer.",
        failed: "That did not go through. Try again soon.",
        signedOut: "Your sign-in ended. Sign in again, then try.",
        byHand: "Your map came from us, by hand, so your roles stay as they are.",
        full: "Your map holds three side projects, the most it keeps.",
        expired: "Those projects ran out. Write three more.",
        noResume: "Add your résumé first.",
        noRoles: "Pick a role first.",
      },
    },
    // the Quests page: the now card, the path, up next, the empty page
    now: "Now · {level}",
    nowAria: "Your quest now",
    youShip: "You ship",
    questStates: { open: "Open", started: "Started", shipped: "Shipped", skipped: "Skipped" },
    pathAria: "Your path, level by level",
    upNext: "Up next",
    allDone: "You shipped or skipped every quest here.",
    empty: "No quests yet. You can still see where each skill stands for your roles.",
    emptyTree: "See how your skills compare",
    // the quest's own controls, for every map
    start: "Start",
    markShipped: "Mark shipped",
    skip: "Skip",
    skippedNote: "You skipped “{title}”.",
    undo: "Undo",
    bringBack: "Bring it back",
    details: "See the details",
    hide: "Hide the details",
    nextQuest: "Next quest",
    notYet: "Not yet",
    notShipped: "Not shipped yet",
    linkLabel: "The link to the live thing",
    linkStory: "The link to your résumé or profile with the new line",
    linkHint: "https://",
    linkBad: "Paste a link that starts with https://.",
    liveAt: "Live at",
    shippedOn: "Shipped {date}.",
    saving: "Saving…",
    saveFailed: "It did not save. Try again in a moment.",
    // the opened quest: what the card has, then the folded why
    card: {
      steps: "Steps",
      prompt: "Starter prompt",
      copy: "Copy",
      copied: "Copied.",
      buildWith: "Build with",
      liveOn: "Put it live on",
      why: "Why this quest",
      whyRole: "The role",
      whyCompany: "The company",
      whyYou: "You",
      classes: "Classes",
      noClass: "No class grows this one.",
      users: "Users",
      sources: "Sources",
      read: "read {date}",
      // a story card (Level 1 opens with up to two): one line of the résumé, rewritten so the skill shows; the atlas
      // reads the new line live, in the browser, and a prompt lets the person practise the rewrite with any model
      story: {
        lineToday: "Your line today",
        todayState: "It reads as {state}.",
        means: "What it means in {field}",
        meansPlain: "What it means",
        shows: "A line that shows it",
        slots: { artefacts: "Names the thing produced:", verbs: "Starts with a verb like", counterparts: "Says who it was with:", measures: "Gives a measure:" },
        tryIt: "Try a new line",
        tryHint: "The reader that read your résumé reads it here, in your browser.",
        tryAria: "Your rewritten line",
        tryPlaceholder: "The new line, in the past tense.",
        reading: "Reading…",
        result: {
          "shows": "Read on its own, the new line shows it. Put it on your résumé, then mark the quest shipped.",
          "shows in other words": "Read on its own, the new line shows it in another field's words. Closer. Use this field's words.",
          "must evidence better": "Read on its own, the new line names it but does not show it. Name the thing you produced and what changed.",
          "must build": "Read on its own, the new line does not show it. Start with one of the verbs above and name the thing you produced.",
        },
        practice: "Practise with any model",
        copy: "Copy the prompt",
        copied: "Copied.",
        fromAtlas: "From the job atlas: {role} →",
      },
    },
    // the Skill tree page: the legend bar, How you work, the Tree · List toggle, the tree, the list (the read)
    states: { "shows": "Shows", "shows in other words": "Shows in other words", "must evidence better": "Must evidence better", "must build": "Must build" },
    shippedState: "Shows, shipped {date}",
    shippedLegend: "Shows, shipped",
    postingNames: "The posting names it",
    senior: "Senior roles ask more",
    how: "How you work",
    howLead: "Every role asks for these.",
    howNone: "No quest practises it yet.",
    view: { tree: "Tree", list: "List" },
    viewAria: "Show the tree or a list",
    treeCap: "Every role asks for the trunk. Each branch holds what one role adds. Click a skill to read about it.",
    treeAria: "Your skill tree for the {label}",
    more: "More skills these roles sometimes ask for",
    moreLead: "Many {role} postings ask for these. They sit off the tree.",
    moreBack: "← More skills",
    band: "{band} for {role}.",
    readSub: "We read your résumé against what {role} postings ask for.",
    brings: "What you already bring",
    gaps: "The gaps your quests aim at",
    gapsHint: "The posting names these.",
    noQuest: "No quest builds it yet.",
    // the node panel
    node: {
      lineShows: "The line that shows it",
      lineOther: "The line that shows it in other words",
      lineHalf: "The line that names it",
      through: "It shows through {name}.",
      what: "What it is",
      roles: "Roles that ask for it",
      together: "Asked together with",
      quests: "Quests that build it",
      postingNames: "The posting at {company} names it.",
      senior: "Senior roles ask for it more.",
      since: "Shows since {date}: {title}.",
    },
    // the print page
    printPage: {
      role: "{role} at {company}",
      band: "Your fit today: {band}.",
      tree: "Where each skill stands",
      trunk: "Every role",
      shared: "Two or more roles",
      note: "The dot is the skill's state. On paper the tree keeps its states and drops its lines.",
      printed: "Printed {date}.",
    },
  };

  // ---------- About (#/about) ----------
  // The site as it is now (owner, 2026-12-05): the projects first, then Browse jobs and Who to meet (and Classes for an
  // address that opens a roster). The Privacy part is the one place that says what we keep; it is always drawn whole,
  // with no flag conditions, and it is written as if the email link and the "What should be different?" log are on.
  const about = {
    crumb: "About GradBuddy",
    heading: "About GradBuddy",
    lead: "GradBuddy helps grad students build a portfolio for the job they want, find open jobs and meet the right people.",
    // the things to do here: three, four with a campus roster (Classes)
    counts: { 3: "Three things to do here, all built from live job postings.", 4: "Four things to do here, all built from live job postings." },
    projects: "Three portfolio projects",
    projectsLine: "Tell us the role you want most and show us your résumé. Our AI writes three portfolio projects for that role. Each one builds skills the role's postings ask for and your résumé does not show yet.",
    jobs: "Browse jobs",
    jobsLine: "One search over every open US posting we hold, for business roles and product roles. With a résumé on file, each posting says how many of its skills you show.",
    // the same line while the engineering, design and legal roles are on the site (CONFIG.TECH_ENABLED)
    jobsLineTech: "One search over every open US posting we hold, for business, product, engineering, design and legal roles. With a résumé on file, each posting says how many of its skills you show.",
    network: "Who to meet",
    networkLine: "Who to meet for one role, from the postings: hiring managers, people in the role and recruiters. A prep card says where to find them and what to ask.",
    networkAlumni: "Your campus email also opens a search for alumni in the role.",
    classes: "Classes",
    classesLine: "The {term} roster at Cornell Tech, read against the roles you want. Each class says which of your gaps it covers.",
    count: "What we count",
    facts: { open: "open US postings", employers: "employers", roles: "roles", classes: "{term} classes" },
    countLine: "Every number comes from job postings on employers' own careers pages. We refresh them every week. The last refresh was {date}. The business roles show US postings: {fortune} Fortune 500 companies, {startups} venture-backed startups, and {mba} employers that MBA students target.",
    topEmployers: "Employers with the most postings",
    howRead: "How we read a posting",
    howReadLine: "Keyword rules read each posting against one list of skills. A share is the fraction of postings in the current view that ask for a skill. One employer counts for at most 5% of a role. A posting the employer takes down counts as closed. It leaves the list and stays in the shares for a year.",
    editorial: "We write some parts ourselves, not the postings. These are the smaller skills inside a skill, the levels from entry to lead, and how to build each skill. Every quoted sentence comes from a posting.",
    privacy: "Privacy",
    // the owner's sentences (2026-12-05), one paragraph each; privacyEmail runs over 20 words (evals/copy_lib.mjs
    // OWNER_WORDS). privacyResume says "We save your projects" where the owner wrote "Your projects are saved": the
    // writing rule's active voice
    privacyEmail: "We keep your email and link it to what you do on this site: the screens you open, the main actions you take and the time. We use it to improve GradBuddy and to follow up with you.",
    privacyTyped: "We keep what you type into Ask GradBuddy, into “What should be different?” and into Feedback.",
    privacyResume: "Your résumé goes to our AI reader and our project writer, which are Claude models from Anthropic. We do not store it. If we invited you to a skill map, we keep that map on our servers, with the lines of your résumé it quotes. We save your projects in your browser, not on our servers.",
    // "Add more about you" (2026-12-05), one paragraph drawn after privacyResume only while that box is shown
    // (openExtrasOn): privacyExtrasSent, then privacyExtrasStore, joined with a space. privacyExtrasSent is the owner's
    // wording (2026-12-05): do not edit it (tests/web/copy.test.mjs pins it). privacyExtrasStore is NOT the owner's: he
    // wrote "We do not store either." after a sentence on screenshots that belongs to the image flag; with images off
    // this adapts it to one thing. With CONFIG.EXTRAS_IMAGE_ENABLED on, the paragraph is the owner's three sentences:
    // privacyExtrasSent, privacyExtrasShot, privacyExtrasStoreBoth (2026-12-05; pinned in tests/web/copy.test.mjs).
    privacyExtrasSent: "What you add under “Add more about you” goes to our project writer too.",
    privacyExtrasStore: "We do not store it.",
    privacyExtrasShot: "A screenshot goes to our AI reader first, to read its text.",
    privacyExtrasStoreBoth: "We do not store either.",
    // the thread's two server reads (owner's yes, 2026-12-07; app.js aboutLinkOn, aboutCompanyOn): privacyLink joins the
    // paragraph on "Add more about you", privacyCompany is its own paragraph before privacySell
    privacyLink: "Our server reads the one page behind a link you add. We keep neither the link nor the page.",
    privacyCompany: "When a company you name has no postings at your level here, our AI looks it up on the web. We keep what it finds about that company for 30 days, not who asked.",
    privacySell: "We do not sell your data.",
    privacyRemove: "To have your data removed, write to us through Feedback.",
  };

  // ---------- the games' shell and the game screen ----------
  const games = {
    comingSoon: "Coming soon",
    earlyDesign: "{title}, an early design",
    exploreRoles: "Explore the roles",
    keys: "Keys: 1 to 4 choose, Enter confirms, Esc quits.",
    infoLabel: "How this game works",
    round: "Round {i} of {n}", roundShort: "{i} of {n}",
    quit: "Quit",
    why: "Why",
    gotIt: "Got it",
    play: "Play", playRole: "Play · {role}",
    changeRole: "Change role",
    pickField: "Pick a field, then a role.",
    back: "Back",
    example: "e.g. {names}", more: ", +{n} more",
    nOpen: "{n} open",
    knowHeading: "What you know about this role",
    asksKnown: "Asks you know",
    knowMeasure: "{n} of the {m} skills that at least {share} of {role} postings ask for, got right in a game.",
    levelsSorted: "Levels sorted", postingsRead: "Postings read", demandSeen: "Demand pairs seen",
    practiceMissing: "Practice what's missing →",
    knowLine: "You know {n} things {role} postings ask for{change}.", knowCount: "{n} of the {m}", upFrom: " · up from {was}", downFrom: " · down from {was}",
  };

  // ---------- the guide: the tips per screen (web/guide.js; the usability pass of 2026-11-06) ----------
  // The chrome of the card, then one title and one body per step, by screen and step id (Guide.STEPS).
  const guide = {
    relaunch: "Show me around",
    relaunchAria: "Show the tips for this screen again",
    dialog: "Tips for this screen",
    count: "Tip {i} of {n}",
    next: "Next",
    back: "Back",
    done: "Done",
    skip: "Skip tips",
    close: "Close the tips",
    none: "This screen has no tips right now.",
    steps: {
      home: {
        verbs: { title: "Pick where to start", body: "Each card opens one part of GradBuddy. The counts come from the latest open job postings." },
        you: { title: "Tell us about you", body: "Two short questions help each screen sort fields and pick a level. You can skip them." },
        relaunch: { title: "Tips come back here", body: "Press Show me around on a screen with tips to see them again." },
      },
      classes: {
        role: { title: "Start with a role", body: "Pick a role here. Each class then shows how well it fits that role." },
        band: { title: "What high, medium and low mean", body: "The band shows how many of the role's main skills the course description names. The Gaps covered sort puts the classes that cover your gaps and fit the role first." },
        resume: { title: "Add your résumé for gaps", body: "Choose your résumé. Each card then says which of your gaps it covers." },
        gaps: { title: "How we count your gaps", body: "A gap is a skill the role asks for that your résumé does not show yet. Your study answer sets the level, so it can change this count." },
        subjects: { title: "Subject codes", body: "Each chip is a subject code, the first part of a class number. CS 5304 is a CS class." },
      },
      jobs: {
        search: { title: "Search every open job", body: "Type a title, a skill or a company. Add a city to narrow the list." },
        quick: { title: "Three quick filters", body: "Press one to keep jobs that say they sponsor a visa, jobs for new graduates or remote jobs. The number on each says how many stay." },
        fields: { title: "Narrow by field and more", body: "Pick a field, then a role inside it, to see only their postings. The rail also filters by level, employer, visa sponsorship and more." },
        card: { title: "See your skills on each card", body: "Add your résumé, and each card counts the skills you show for that posting." },
        cardFit: { title: "Your skills on each card", body: "This line counts the posting's skills that your résumé shows. The skills you show turn green." },
      },
      skills: {
        fields: { title: "Pick a field", body: "Each tile is a field of jobs. Open one to see its roles and the top three skills each asks for." },
        search: { title: "Or search for a role", body: "Type a job title to jump straight to its role." },
        resume: { title: "Find roles that fit you", body: "Add your résumé here. We then recommend the roles and jobs that fit it, at your level." },
        resumeFit: { title: "Roles and jobs that fit you", body: "These roles and jobs ask for the skills your résumé shows most, at your level. Open a role to see your fit." },
      },
      role: {
        level: { title: "Pick your level", body: "Each level shows what its postings ask for. Entry covers postings for new graduates." },
        areas: { title: "Skills sit in groups", body: "Each row is a group of skills. Open a row to see them, or press Expand all." },
        rail: { title: "See your fit", body: "Add your résumé in the fit box. You then see which top skills you show." },
        railFit: { title: "Your fit at a glance", body: "This line counts the top skills your résumé shows. The See all link opens every skill in two lists." },
        // the role page with EXPLORE_ROLES_ENABLED (2026-12-08): its own controls, so the steps above find no target there
        stand: { title: "Where you stand", body: "GradBuddy reads your résumé against this role's postings and says where you stand." },
        lists: { title: "Skills in short lists", body: "Each list has its own mark. Tap a skill to see how often postings ask for it and how to build it." },
        act: { title: "Build what is missing", body: "Get three projects for this role here, or a class, people to meet and open jobs." },
      },
      fit: {
        level: { title: "Pick the level you want", body: "The level decides which postings count. Pick the level you aim for." },
        counts: { title: "Why two different counts", body: "The line above counts only the skills most postings ask for. These lists hold every skill postings ask for, so their numbers are larger." },
        links: { title: "Postings that ask for it", body: "Under a gap, these links open postings that ask for that skill. Read one to see how employers say it." },
        posting: { title: "Check one posting", body: "Paste a posting you like. The lists then mark the skills it asks for." },
      },
      explore: {
        views: { title: "Two ways to see fields", body: "▦ shows each field as a card, ⊞ a skill map of the fields and the skills they ask for. On a phone, tap a field on the map once to light it and again to open it." },
        cards: { title: "Pick a field", body: "Each card shows a field, some of its roles and its open jobs. Open one to see every role." },
        find: { title: "Find a skill", body: "Type a skill to open its card. The card names the roles that ask for it most." },
        // Explore roles with EXPLORE_ROLES_ENABLED (2026-12-08)
        ask: { title: "Start with a role", body: "Type a role or a job title to see where you stand for it." },
        closest: { title: "Roles close to you", body: "These roles ask for what your résumé already shows." },
      },
      field: {
        roles: { title: "Roles in this field", body: "The biggest roles come first, and opening one shows what its postings ask for. On a phone, tap a role once to light its skills and again to open it." },
        chart: { title: "Skills these roles ask for", body: "Each dot is a skill. Press a dot to read what it means and which roles ask for it." },
        heart: { title: "Save a role", body: "Press the heart to keep a role. Your saved roles then show at the top of All fields." },
      },
      network: {
        role: { title: "Pick the role", body: "Choose the role you want to ask about. The advice on this page follows it." },
        types: { title: "Pick who to meet", body: "Each tab is one kind of person, like a recruiter or a hiring manager. The advice changes with your pick." },
        prep: { title: "Your prep card", body: "This card says where to find them and what to ask. It uses the role and the person you picked." },
        copy: { title: "Copy the approach", body: "Copy puts the ask and the questions on your clipboard. Paste them into a note or a message." },
        // the redesign (MEET_REDESIGN_ENABLED)
        reach: { title: "Pick the company", body: "Pick the company you want to reach. Each chip is one company, and the cards below follow it." },
        cards: { title: "Three people to meet", body: "Each card opens a LinkedIn search. The line under the button says what it searches." },
        say: { title: "What to say", body: "This opens what to lead with, the ask and three questions. Copy them for your notes." },
      },
      you: {
        opts: { title: "Pick the closest answer", body: "Your answers sort the fields and set your level. You can change them on this page later." },
        steps: { title: "Two questions, then your résumé", body: "The bar shows how far you are. The résumé step comes last, and you can skip it." },
        answers: { title: "Your answers", body: "Press edit to change an answer. Every screen uses the new answer at once." },
        resume: { title: "Your résumé", body: "This link adds or replaces your résumé. Your fit on every role then uses the new one." },
      },
      about: {
        facts: { title: "What we count", body: "These numbers come from the latest data refresh. Home and Browse jobs use the same counts." },
        employers: { title: "Who hires most", body: "Open this list to see the employers with the most open postings." },
        feedback: { title: "Tell us what is wrong", body: "Feedback opens a short box. Write one sentence, and we read every message." },
      },
      course: {
        level: { title: "Pick the level to compare", body: "We compare the course with what postings at this level ask for." },
        read: { title: "Add the course description", body: "Drop the syllabus or paste its text, then press Read the course." },
        result: { title: "What the course covers", body: "Green skills are the ones the course names. Red ones are top asks it leaves out." },
      },
      play: {
        round: { title: "Your rounds", body: "Each dot is one round. The dots fill in as you play." },
        body: { title: "Play here", body: "Each round shows up here. Read it, then pick your answer." },
        tools: { title: "Rules and the way out", body: "The i button explains the rules. Quit or Esc leaves the game." },
      },
      professor: {
        tags: { title: "What they work on", body: "These tags come from the professor's public profile." },
        classes: { title: "Their classes this term", body: "Each row opens that class in Classes." },
        gaps: { title: "Gaps their classes cover", body: "These are skills your résumé lacks for your roles. Each code is a class of theirs that covers one." },
        angle: { title: "What to talk about", body: "These notes suggest topics to raise when you meet them." },
      },
      event: {
        kinds: { title: "Pick the kind of event", body: "Each chip changes the advice: a networking event, a roundtable or a hackathon." },
        employers: { title: "Who hires in this field", body: "These employers post the most jobs in this field. Look for them at the event." },
        roundtable: { title: "Go role by role", body: "Each card names what one role asks for most. Read it before you talk to someone in that role." },
        build: { title: "What to build", body: "These skills come up across the field's roles. Most lines name a small step to practise one." },
      },
    },
  };

  // ---------- accounts for everyone (2026-12-02, CONFIG.ACCOUNTS_ENABLED) ----------
  // With the flag on, every screen sits behind the sign-in and the account keeps the résumé's text, the answers and the
  // projects until Forget. The lines that promised otherwise are replaced, path by path, when the page loads with the
  // flag on (withAccounts, called by the browser's loader below); off, the table is as it was and nothing here shows.
  const accounts = {
    over: {
      "signin.rateLimited": "We can't send sign-in emails right now. Try again in an hour.",
      "signin.sendDown": "We can't send sign-in emails right now. Try again in an hour.",
      "signin.codeLead": "Enter your email to see jobs. We send you a six-digit code and a link. No password.",
      "signin.codeSent": "We sent a code and a link to {email}. Use either one, once.",
      "you.forgetLine": "Deletes all of it from your account, your résumé text too. This browser forgets it too.",
      "you.startOverAsk": "Start over? This forgets your answers and your résumé, here and in your account.",
      "map.open.projects.kept": "Your projects save to your account.",
      "map.open.projects.limited": "You have used today's new projects for your account. The projects above stay here. Come back tomorrow for new ones.",
      "map.open.picked.gone": "That project is not in your account any more.",
    },
  };
  // the table with the accounts lines in place (mutates and returns it); a path that names no string throws, so a
  // renamed line fails the tests (tests/web/accounts.test.mjs) instead of showing the old promise
  function withAccounts(table) {
    for (const [p, line] of Object.entries(accounts.over)) {
      const ks = p.split("."), last = ks.pop(); let o = table;
      for (const k of ks) { o = o && o[k]; }
      if (!o || typeof o[last] !== "string") throw new Error(`copy.js accounts: no line at ${p}`);
      o[last] = line;
    }
    return table;
  }

  // The front door's spelling (CONFIG.FRONT_DOOR_ENABLED, owner 2026-12-04): with the flag on, every string a screen
  // shows says "resume" without accents and "practice" for the verb too, so the new path and the screens it leads to
  // spell one way (the session of 2026-12-03, Q13). Called by the browser's loader above; off, the table is as it was.
  // When the flag is on for good, the strings themselves change and this goes.
  function withFront(table) {
    const plain = t => t.replace(/résumé/g, "resume").replace(/Résumé/g, "Resume").replace(/\b([Pp])ractis(e|es|ed|ing)\b/g, "$1ractic$2");
    const walk = o => { for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === "string") o[k] = plain(v); else if (v && typeof v === "object") walk(v); } };
    walk(table);
    return table;
  }
  return { fill, roleNoun, common, door, home, intake, you, explore, role, fit, jobs, next, skills, network, classes, signin, heart, feedback, map, about, games, guide, accounts, withAccounts, withFront };
});
