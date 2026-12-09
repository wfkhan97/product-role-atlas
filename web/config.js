/* Site configuration, loaded before every other script. CATALOG_SOURCE "files" is the only source the site ships: the
   class picker reads the public files each campus entry names in data/sp27_campus.json (catalog_file, tags_file), and
   no screen opens a database client. The Supabase URL and publishable key serve web/capture.js, which posts funnel
   events with them, and web/auth.js, the magic link and the private maps bucket (MAPS_ENABLED); the key is safe for
   browsers (row-level security: anonymous insert on the capture tables, a person's own folder in `maps`).
   AUTH_ENABLED stays off: nothing behind the picker is private. The apprentice maps are private, and their sign-in is
   MAPS_ENABLED's, not this switch's; the sign-in for everyone, and the account that keeps a person's résumé text and
   work, is ACCOUNTS_ENABLED's (off: nothing of a person's is stored but what the maps and the capture tables say). */
window.CONFIG = {
  SUPABASE_URL: "https://qqkzbzwmpkrmlicoxijy.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_3wfHOcJvv4MxXeEzd-wsNA_tLKjpqzc",
  CATALOG_SOURCE: "files",
  AUTH_ENABLED: false,
  // The apprentice maps (the build plan's B2, 2026-11-03): on, #/signin sends a magic link to an invited address,
  // #/map reads the person's own maps/<uid>/map.json with their session (web/auth.js). #/map is Build skills, the top
  // bar's own section, shown with TREE_ENABLED to whoever can sign in (app.js buildOn). Off, #/signin is the one line
  // it was and #/map goes to the launcher. The owner's steps are in pipeline/sql/2026-11-03_maps.sql.
  MAPS_ENABLED: true,
  // The self-serve tree (the visitor journey, step 4, 2026-11-05): on, a signed-in person with no map builds one on
  // #/map from their résumé and the roles they pick (POST /api/tree, web/api/tree.js: the class tree, the read and the
  // story cards; no model). Off, #/map waits for the owner's map as before. The function needs
  // CATALOG_SERVICE_ROLE_KEY in the Vercel project's environment and answers 503 without it. On since 2026-11-06:
  // the key is set (a new-style secret key) and production's GET /api/tree says it opens the bucket. With accounts
  // off, only a person with a session (the invited map users) reaches the form or the fit screen's "Get your tree".
  TREE_ENABLED: true,
  // "Start a side project" (2026-11-11; web/quests.js, POST /api/quests): on, with TREE_ENABLED, the Quests page and its
  // empty state offer #/map/start, a person with no map starts there, and Claude Opus 5.5 writes three side projects
  // from the person's tree, résumé and answers; one picked becomes a card under "Your side project". Off, no entry
  // point draws, #/map/start lands on the Quests page and the function answers 404 (it reads this line). It needs
  // ANTHROPIC_API_KEY and CATALOG_SERVICE_ROLE_KEY in the Vercel project; flip only after the spend cap, the rate
  // limit on the key and a recorded evals/quests.mjs baseline (PLAN.md, Later). On since 2026-11-11 (owner): the
  // baseline is recorded and production's GET /api/quests answered key: true, storage: true; the key's spend cap
  // is the owner's to set.
  QUESTS_ENABLED: true,
  // The open tree (2026-11-11; app.js openScreen, web/preview.js): on, with TREE_ENABLED, a visitor with no session
  // gets the tree on #/map from an email, a résumé and the roles they pick. The tree is grounded in the browser
  // (web/apprentice.js) and kept in its localStorage; the email goes to the waitlist table (source `build`); no magic
  // link, no function, no model. Under the tree: two projects picked from the tree and data/standards.json (a title
  // and a line each) and the booking card. A person with a session sees their map as before, and the quest pages,
  // #/map/start and /api/quests stay a session's (QUESTS_ENABLED). Needs no migration and no key. Off: #/map with no
  // session is the invited sign-in. On since 2026-11-11 (owner).
  OPEN_TREE_ENABLED: true,
  // The open tree's build quests (2026-11-11; web/api/open.js, POST /api/open): on, with OPEN_TREE_ENABLED, the
  // visitor's tree is followed by three side projects Claude Opus 5.5 writes from the résumé and the tree (the
  // generator and the rules of /api/quests), kept in the browser as the cards of a Quests page with their marks. The
  // function reads this line and answers 404 while it is off; it caps the writes per email, per network address and
  // per day (OPEN_QUESTS_EMAIL_CAP 4, OPEN_QUESTS_IP_CAP 8, OPEN_QUESTS_DAILY_CAP 150) with counts under open/ in the
  // maps bucket. Needs ANTHROPIC_API_KEY and CATALOG_SERVICE_ROLE_KEY in the Vercel project, and a spend cap on the
  // key. Off, or when the function refuses: the two projects of web/preview.js, no model. On since 2026-11-11
  // (owner), after production's GET /api/open answered key: true, storage: true.
  OPEN_QUESTS_ENABLED: true,
  // The skill tree and its pages (2026-11-27, owner): on, #/map behaves as before this date: the tree page, the
  // Quests page, #/map/start for a session, the map's nav and the fit screen's "Get your tree". Off, #/map is the open
  // flow for everyone, a signed-in person included: the questions at #/map/find/<step>, then three projects at
  // #/map/projects and the one picked at #/map/projects/<id>. The tree is still grounded in the browser, since the
  // projects aim at its gaps, but no page draws it; #/map/tree, #/map/quests, #/map/start and ?build=1 land on the
  // projects held in this browser, else on the first question. Saved maps stay as they are in storage.
  SKILL_TREE_ENABLED: false,
  // The picked project in three parts (2026-11-28): on, #/map/projects/<id> is the Overview (what you make, what you
  // practise, what you need, why), #/map/projects/<id>/build the brief, the guide, the steps and the prompt, and
  // #/map/projects/<id>/share where it lives, the portfolio template, the post, the checks and the finish. Off, the
  // one page of 2026-11-27. Needs no migration and no model change: the parts draw the fields /api/open already writes.
  // On since 2026-11-28 (owner).
  PROJECT_PARTS_ENABLED: true,
  // The lighter project card (2026-11-29): on, each of the three cards at #/map/projects shows the level in words, the
  // title, what you ship, the tools on one line and "Pick this one"; the skills and where it shows are on the picked
  // project's Start part. Off, the card of 2026-11-27. Needs PROJECT_PARTS_ENABLED on, or the skills show nowhere
  // before the pick.
  // On since 2026-11-29 (owner).
  PROJECT_CARD_LIGHT_ENABLED: true,
  // "Who asks for this" on the Start part (2026-11-29; Quests.whoAsks): on, with PROJECT_PARTS_ENABLED, the Start part
  // counts the main role's postings that name a skill the project builds, the employers and their sectors, and names
  // up to three open postings (employer and title, linked). Every name and count is a posting's own, read from the
  // role's file in this browser; no model writes any of it. Off, no section.
  // On since 2026-11-29 (owner).
  PROJECT_ASKS_ENABLED: true,
  // The writer's parts of 2026-11-29 on the picked project (web/quests.js: done_when, checks, own_step, brief,
  // reflect): on, with PROJECT_PARTS_ENABLED, the Start part lists what done looks like, Build shows the brief's
  // scenario and reader, a check under each step and the step to do in your own words, and Share ends on the
  // project's question. A project written before that date carries none and draws as before. Off, the fields are
  // written and kept but not drawn. The guide and the assistant brief carry them either way.
  // On since 2026-11-29 (owner).
  PROJECT_CHECKS_ENABLED: true,
  // The example shelf (2026-11-29; web/data/project_examples.json, written by pipeline/project_examples.mjs from the
  // writer eval's answers for the sample résumés): on, the open flow's first question shows three example projects
  // under it, the field's once a field is picked or browsed, each opening to what done looks like and its steps with
  // their checks. Model-written; the file's `reviewed` says whether a person has read them. Off, no shelf.
  // On since 2026-11-29 (owner). No person has read the examples yet (`reviewed` is null in the file).
  PROJECT_EXAMPLES_ENABLED: true,
  // The "Having trouble?" line under the open flow's projects (2026-11-27): the owner's booking page for a free
  // 30-minute session, an http(s) address opened in a new tab. null or anything else: the line is not drawn. Beside
  // it, when BOOKING_TALLY holds a form id, the paid 90-minute session: that form takes the payment and then sends
  // the person to the owner's 90-minute calendar (the form's own redirect, set in Tally).
  SESSION_URL: "https://calendar.app.google/FJrPgqtegW6U1ho57",
  // The owner's LinkedIn profile (2026-11-27): the feedback box offers it as "Connect with Wally on LinkedIn".
  // null or anything that is not an http(s) address: no line.
  LINKEDIN_URL: "https://www.linkedin.com/in/wally-khan/",
  // The booking card under the open tree's two projects: the id of the owner's Tally form (the part after
  // tally.so/r/), opened in a new tab with the hidden fields surface, source, role and email. null: no card is drawn.
  // "Book your project session" (the owner's form, 2026-11-11: the four hidden fields and a payment block). Drawn only
  // with SKILL_TREE_ENABLED on, under the tree; the open flow's projects page links to it beside the SESSION_URL line.
  BOOKING_TALLY: "6Djx8o",
  /* The feedback box and its prompt (the visitor journey, step 6, 2026-11-05; web/feedback.js). On since the
     `feedback` table was applied (pipeline/sql/2026-11-05_feedback.sql): PostgREST refuses a row for a table it
     lacks, so the flag never runs ahead of the migration. Needs no sign-in and no tree. */
  FEEDBACK_ENABLED: true,
  // The guide (the usability pass of 2026-11-06; web/guide.js): on, a screen's first visit shows two to four tips on its
  // controls (the door: one), and "Show me around" in the top bar and the footer replays them. Off, nothing draws and
  // no relaunch link shows. Needs no migration: its rows are the journey's cta rows (2026-11-05_journey.sql).
  GUIDE_ENABLED: true,
  // IE New York in the interface (2026-10-31): the second campus's entry in data/sp27_campus.json names this switch
  // (`enabled_by`), and Catalog.campuses() lists a campus only while its switch is on. Off, the site is Cornell Tech
  // only (the chooser on #/classes, the start card, campusFor); an IE choice kept in a browser falls back to Cornell
  // Tech. Flip it when the IE courses are loaded (PLAN.md, Later).
  IENYC_ENABLED: false,
  // Ithaca's roster (2026-12-02): the Ithaca entry of data/sp27_campus.json names this switch (`catalog_enabled_by`).
  // Off, Ithaca is listed with no roster: a cornell.edu visitor can say they are in Ithaca, the picker says Ithaca's
  // classes are not here yet and offers Cornell Tech's, and the rail says the same. On, Ithaca shows Johnson's Spring
  // 2027 graduate classes taught there (data/catalog/ithaca.json, pipeline.catalog_export --campus ithaca). Flip it once
  // the owner has read that file (PLAN.md, Later).
  ITHACA_ROSTER_ENABLED: false,
  // The campus flags (2026-11-04): the door's email read by its domain (Door.campus in app.js). A flag id holds the
  // email domains that are that school's, matched whole and in any case: "cornell.edu" takes wk332@cornell.edu and
  // john.smith@cornell.edu, never wk332@alumni.cornell.edu. A flag links to a roster through the `flag` of a campus
  // entry in data/sp27_campus.json: Find classes and the Faculty tab open only for a flag with a listed campus whose
  // roster is loaded (catalog: true), and the alumni searches carry the flag's school filter (web/network.js SCHOOLS).
  // An address with no flag sees the three verbs and the three non-school people types.
  // ienyc: the student address and the staff and alumni address (owner, 2026-11-04). Ithaca shares cornell.edu, so it
  // is no flag of its own: its campus entry carries the cornell flag and the person picks Ithaca on the picker.
  CAMPUS_DOMAINS: {
    cornell: ["cornell.edu"],
    ienyc: ["student.ie.edu", "ie.edu"],
  },
  // The tech role set (engineering, design, legal; PLAN.md "A third role set", 2026-11-05): on, Atlas.index() also loads
  // data/graph_tech.json and its fields join the field list, its roles open as "tech.<id>" with their own matcher. On
  // since every product eval has its tech counterpart (2026-11-06); with no graph_tech.json the site shows no tech field.
  TECH_ENABLED: true,
  // Explore careers' level filter (2026-12-02; web/levels.js, PLAN.md "Explore careers filters by level"): on, a field's
  // roles and Explore careers' role lists carry four level boxes and every role card its share of postings per level.
  // On from the start (it changes a screen everyone sees, so turning it off is this one line); needs no migration: the
  // choice is a preference (Prefs "explore.level"), kept in this browser and, with accounts on, on the account.
  EXPLORE_LEVELS_ENABLED: true,
  // Find jobs off the main thread (2026-11-28; web/jobs_worker.js, Jobs.client in web/jobs.js): on, a Web Worker
  // fetches, parses and searches data/jobs_open.json (14 MB) and the page asks it by message, so the page does not
  // freeze while the file loads or a search runs. Off, or where no worker can run or it fails: the same code runs on
  // the page, which freezes as it did before. Needs no migration and no key. Off until the owner has tried the
  // worker on a phone and in Safari and Firefox (the tests run Chromium only); flips in a one-line PR.
  JOBS_WORKER_ENABLED: false,
  // Find jobs remembers (2026-12-02; PLAN.md, "Find jobs remembers what you saw, visited and applied to"): on, with a
  // session, each card says Seen (its panel opened), Visited ("Open role" clicked) or Applied (the person said so, with
  // Undo); a filter shows All, Not seen or Applied; postings our scrape first saw on or after the day of the last visit
  // say New; the count line adds "6 new · 4 applied", and a line gives the date the listings were updated. The marks
  // are the person's own rows, keyed by the posting's ATS id or URL (web/jobs.js jobKey), and Forget deletes them.
  // Off, or with no session: the screen is as before and no request is made. Needs ACCOUNTS_ENABLED on and
  // pipeline/sql/2026-12-02_jobs_tracking.sql applied (list_tables shows job_marks and job_visits); until then Forget
  // does not ask those tables. The flip is its own one-line PR.
  JOBS_TRACK_ENABLED: false,
  // The company directory (2026-12-07; web/companies.js): on, the company boxes suggest from data/companies.json (public,
  // venture-backed and other companies, those we hold postings for first), which web/companies.js loads on the first
  // focus of a company box, never at page load. Off: the boxes suggest as before, from the companies we hold
  // postings for, and the file is never fetched. Needs no migration and no key; the flip is its own one-line PR.
  COMPANY_DIRECTORY_ENABLED: false,
  // Who to meet, redesigned (2026-12-08, the owner's Part 2B; web/meet.js): on, #/network starts from the goal ("You are
  // aiming for <role>. Who do you want to reach?", the goal's companies and a box for another), three cards (a hiring
  // manager, someone in the role now, a recruiter) each with "Find them on LinkedIn" and "What to say" in the right
  // sidebar, the alum and faculty cards under today's rule, and the companies hiring the role folded. Every search and
  // talking point is web/network.js's, unchanged. Off: the five tabs and the prep card, as before. Needs no migration
  // and no key; the flip is its own one-line PR.
  MEET_REDESIGN_ENABLED: false,
  // Jobs first (2026-12-02; PLAN.md, "Jobs first, behind its flag"): on, a posting has its own page, #/job/<id>?key=…,
  // with its facts, Your fit (the job's skills first), A project (the open flow carrying the job) and Who to meet at
  // its company; Browse jobs' cards and panel link to it, and the role page shows the same three blocks for the role.
  // The top bar holds three items: Browse jobs, Recommended for you and Classes (for an address that opens a roster);
  // Projects and Who to meet stay on home, the job page and the role page, and their routes work as before. Off: no
  // job page (#/job/… is home), the five sections and every screen as before. Needs no migration, no key, no model.
  // Turned on 2026-12-03 by the owner, without waiting for two weeks of onward-link clicks (PLAN.md, "Jobs first is on").
  JOBS_FIRST_ENABLED: true,
  CATALOG_TERM: "SP27",
  // the waitlist and the funnel counts (web/capture.js): off, no funnel row or event leaves the browser
  CAPTURE_ENABLED: true,
  // the visitor journey's logging (PLAN.md, "The visitor journey", step 1): the visitor id, the screen on every event,
  // the heartbeat and the cta rows. On since 2026-11-05, when pipeline/sql/2026-11-05_journey.sql was applied.
  JOURNEY_ENABLED: true,
  // The level_set event (2026-12-02; web/capture.js LEVEL_EVENTS): on, with JOURNEY_ENABLED, a level chip on
  // Recommended for you sends one event with the level picked (associate, mid, staff or director) in the events
  // table's `level` column, so the funnel reads which levels people say they are. Off: nothing is sent, because
  // PostgREST refuses a whole row that names a column the table lacks. Needs pipeline/sql/2026-12-02_level_event.sql
  // applied (list_tables shows events.level); the flip is its own one-line PR.
  LEVEL_EVENT_ENABLED: false,
  // Accounts for everyone (2026-12-02; PLAN.md, "Accounts for everyone"): on, every route but the sign-in, About and
  // web/signin.html shows the sign-in and comes back to the address asked for (Auth.Gate); the door and its Tally form
  // give way to it. Anyone signs in with an email: a six-digit code or the email's link, which opens web/signin.html
  // and signs in only on a press. The account keeps About you, the hearts, the reads, the résumé's text, the open
  // flow's answers and projects with their marks and ticks, the guide's seen screens and a preferences object
  // (web/state.js), until Forget on About you; a first sign-in carries this browser's copy up. /api/open and
  // /api/infer answer 401 without a session and /api/open counts writes per person. The copy that promised the résumé
  // is never stored is replaced (Copy.withAccounts). Off: everything as before 2026-12-02, nothing of that stored.
  // Needs, in the gradbuddy-catalog project: pipeline/sql/2026-12-02_accounts.sql applied (list_tables shows resumes
  // and user_state), the Magic Link and Confirm signup templates of the PR (both a code and the link to signin.html),
  // and "Allow new users to sign up" on. The flip is its own one-line PR.
  ACCOUNTS_ENABLED: false,
  // Stamped addresses (2026-11-29; web/build_stamp.mjs, web/assets.js): on, the host's build stamps a hash of each
  // static file into the address it is asked for at, and vercel.json lets the browser keep a stamped file for a year,
  // so a second visit downloads and re-checks nothing but the page itself. Off, the build step does nothing and every
  // file is checked with the host on each visit, as before. Read by the build script only, never by the page.
  // On since 2026-11-30 (owner), after the preview's build stamped the page and a stamped file answered immutable.
  ASSET_STAMP_ENABLED: true,
  // The model read of a resume (web/infer.js, web/api/infer.js; 2026-11-01): on, the resume text goes once per upload
  // to the site's /api/infer route, which asks a model for the skills it shows without naming them and stores nothing.
  // Off, or with no ANTHROPIC_API_KEY on the host (a 503), the resume never leaves the browser and the patterns read alone.
  INFER_ENABLED: true,
  // The guided front door (2026-12-04; PLAN.md "The guided front door"): on, #/ is the buddy's door ("Get my three
  // projects", "Just browse jobs", three labeled example projects), the open flow asks three questions (the goal with
  // an optional company, the resume, how technical, with the email on the third), the wait says what is happening,
  // #/home is the three project cards with jobs and people under them, and the personal screens wait for the three
  // questions. Needs OPEN_QUESTS_ENABLED on and SKILL_TREE_ENABLED off, no migration and no key of its own. Off: every
  // screen as before.
  FRONT_DOOR_ENABLED: true,
  // The side menu that folds (2026-12-04): on, with FRONT_DOOR_ENABLED, the sections are a side menu (open at 1024 px
  // and wider, folded on Browse jobs, the last choice kept in this browser; under 1024 px it opens over the page). Off,
  // the top bar holds the same items.
  SIDE_MENU_ENABLED: true,
  // Ask GradBuddy (2026-12-04; web/ask.js, web/api/ask.js, POST /api/ask): on, a button on every screen after the door
  // turns one sentence into a screen and its filters (Claude Haiku 5.5, route only: it writes no text a person sees).
  // The function reads this line and answers 404 while it is off. Needs ANTHROPIC_API_KEY and
  // CATALOG_SERVICE_ROLE_KEY in the Vercel project. Flip only at the bar of evals/ask.mjs (evals/ask_baseline.md).
  ASK_ENABLED: true,
  // The Ask log (2026-12-05; web/capture.js askLog; PLAN.md "The Ask log"): on, with CAPTURE_ENABLED and ASK_ENABLED,
  // each sentence typed into Ask GradBuddy is kept in the ask_log table, one row per step (shown, go, not_meant, none,
  // error) under one id made in the browser: the sentence (at most 200 characters), the screen and the slots the answer
  // named, the visitor id and the milliseconds since the sentence was sent. No line under Ask's box says so: the About
  // page's Privacy part alone says what we keep, whatever this flag (owner, 2026-12-05). Off, or with CAPTURE_ENABLED
  // off: no row. /api/ask stores nothing either way. Needs
  // pipeline/sql/2026-12-05_ask_log.sql applied (list_tables shows ask_log) before it flips; the flip is its own
  // one-line PR.
  ASK_LOG_ENABLED: true,
  // The rewrite log (2026-12-05; web/capture.js rewriteLog; PLAN.md "The rewrite log"): on, with CAPTURE_ENABLED, the
  // reason typed under "What should be different?" on the projects is kept in the rewrite_log table, one row per
  // "Write three new ones" press that sends one: the reason (at most 600 characters), the tree's first role id, how
  // many cards were on screen and the visitor id. No email, no project title, and no line on any screen (owner,
  // 2026-12-05). Off, or with CAPTURE_ENABLED off: no row, no request. /api/open stores nothing either way. Needs
  // pipeline/sql/2026-12-05_rewrite_log.sql applied (list_tables shows rewrite_log) before it flips; the flip is its
  // own one-line PR.
  REWRITE_LOG_ENABLED: true,
  // The identity link (2026-12-05; web/capture.js link; PLAN.md "The identity link"): on, with CAPTURE_ENABLED, an
  // email accepted in this browser (question 3, the door and its Tally return, an intake box, a sign-in) and, once on
  // load, the email the browser already holds are each written to the identity_link table with the capture visitor id,
  // one row per pair (localStorage capture.linked keeps a hash of each pair written), so the owner counts people
  // rather than browsers (owner_reports.activity_people). No email on any events, ask_log or rewrite_log row, and no
  // line on any screen. Off, or with CAPTURE_ENABLED off: no request, no marker. Needs
  // pipeline/sql/2026-12-05_identity_link.sql applied (list_tables shows identity_link) before it flips; the flip is
  // its own one-line PR.
  IDENTITY_LINK_ENABLED: true,
  // More about you (2026-12-05; PLAN.md "More about you, under the resume"): on, with FRONT_DOOR_ENABLED and
  // OPEN_QUESTS_ENABLED, question 2 has an optional box under the resume (4,000 characters) and a button that copies a
  // prompt for the person's own AI assistant, and "Add files" (up to five, read in the browser). The text and the files'
  // text stay in this browser (open.extras, open.extras.items, never the account) and go, joined, with the resume to
  // POST /api/open at each write, which hands them to the project writer's <extra> and stores none of it; About's
  // Privacy part says so. Off: no box, no button, no About line, and the request is the same bytes as before. /api/open takes `extras` whatever this
  // says: this line is the switch. No migration and no key of its own.
  OPEN_EXTRAS_ENABLED: true,
  // The target: a role, a level and a company (2026-12-05; PLAN.md "The target: a role, a level, a company"): on, with
  // FRONT_DOOR_ENABLED, a company named on question 1 adds only its postings at Associate, Mid or Senior (Jobs.inReach)
  // to the jobs the tree and the writer read; a job the person picked above Senior stays picked and named, and the tree
  // and the writer read only its title, company, role and place. POST /api/open then carries `target` ({ company, n }
  // and/or above: true), which the writer reads as <target>, and home says in one line when there was nothing at the
  // person's level or the job was a senior one. Off: the request is the same bytes as before. /api/open takes `target`
  // whatever this says: this line is the switch. No migration and no key of its own.
  OPEN_TARGET_ENABLED: true,
  // Screenshots under More about you (2026-12-05; web/shot.js, web/api/shot.js, POST /api/shot; PLAN.md "Screenshots
  // under More about you"): on, with OPEN_EXTRAS_ENABLED, the button reads "Add files or screenshots" and takes PNG,
  // JPEG and WebP too. The browser scales each image down (longest side 1,568 px, JPEG) and sends it to /api/shot, where
  // one model call (Claude Haiku 5.5) writes out its text; that text becomes an item like a file's. Nothing of the image
  // is stored, in the browser or on the host, and the function stores none of the text. Off: the button, its file types
  // and the words are as before, and an image picked anyway is never sent. The function reads this line and answers
  // 404 while it is off. Needs ANTHROPIC_API_KEY and CATALOG_SERVICE_ROLE_KEY in the Vercel project (SHOT_IP_CAP and
  // SHOT_DAILY_CAP optional); no migration. Flip at the bar of evals/shot.mjs (evals/shot_baseline.md).
  EXTRAS_IMAGE_ENABLED: true,
  // The owner's words from his run-through (2026-12-06; PLAN.md "UAT 2026-12-06"): on, with FRONT_DOOR_ENABLED, the
  // door draws no line saying the examples were written for sample resumes, each example card says "Example" with its
  // kind, and Ask's sentence box is not on the door; home drops "Go on to …" and the Jobs that fit you and Who to meet
  // blocks under the cards; "None of these" reads "These don't suit me"; the levels show as "Quick win" (beginner) and
  // "Stretch" (intermediate) on the cards, the picked project and its guide and brief; the picked project goes back by
  // "See generated projects" and names its prompt "Your starter prompt for the tool you will build with"; the wait says
  // a couple of minutes. Words only: no stored value, request field, eval label or event changes. Off: every screen as
  // before. No migration, no key.
  UAT_COPY_ENABLED: true,
  // The feedback prompt that asks on its own (web/feedback.js Feedback.due, app.js maybePrompt): off, it never opens
  // by itself; the footer's Feedback link and its box stay FEEDBACK_ENABLED's as before. A missing key reads as on (the
  // prompt as before 2026-12-06). Off since 2026-12-06 (owner: "turn the flag off").
  FEEDBACK_PROMPT_ENABLED: false,
  // The open flow centered (2026-12-06; style.css "the UAT layout pass", body.uat-layout set by app.js frontLook): on,
  // with FRONT_DOOR_ENABLED, the door, home's gate card, the wait, the projects and the picked project sit centered
  // in the space beside the side menu (the door 1080 px wide, the picked project 820 px, the projects the whole column
  // with no reading measure on their lead), and question 1's company is the shared chip (UI.chip with its ×, apart
  // from the name) with no box left after a pick. Off: every screen as before. No migration, no key.
  UAT_LAYOUT_ENABLED: true,
  // The right sidebar (2026-12-06, milestone 2 of the run-through; UI.sidebar, web/sidebar.js): on, with
  // FRONT_DOOR_ENABLED, the door's examples open their steps in a panel on the right ("See the steps"; its foot starts
  // the questions as "Get my three projects" does), and each project card on home says "Explore" and opens the
  // project's Start part in that panel, whose "Start building" picks it (as "Pick this one" did) and opens its Build
  // part; the card that is open says so in words. Home's lead invites to explore first. Off: the steps unfold under the
  // card and "Pick this one" opens the Start part, as before. No migration, no key.
  RIGHT_SIDEBAR_ENABLED: true,
  // The sets of projects (2026-12-06): on, with FRONT_DOOR_ENABLED, every write of three projects (the first, "These
  // don't suit me", a change of role, an adjust) is kept as a set in this browser only (localStorage open.sets, never
  // the account, cleared by Forget them and at sign-out), newest first, the ten newest kept and the oldest dropped past
  // that; home says when the cards on screen were written and lists the earlier sets under "Previously generated", each
  // openable, its projects explored and picked as the latest's are. A project picked from an older set keeps its page and
  // its ticks. Off: one set, the latest, as before; nothing is kept. No migration, no key.
  PROJECT_SETS_ENABLED: true,
  // The Build part as the owner's Build mock (2026-12-06): on, with FRONT_DOOR_ENABLED and PROJECT_PARTS_ENABLED, Build
  // opens on "Take it with you" (one button: the guide; the two brief buttons go, the guide carries the brief), then the
  // starter prompt with its tool and the plugin question, then the steps. The guide file opens with a part for the
  // person's AI assistant (web/project_guide.js ASSIST): how to coach, the target, a short background from what this
  // browser holds (the code answer, the tools, the skills the resume read showed: names, never the resume's text or the
  // email), and to ask whether to build in the chat or in the tool. Off: Build and the file as before.
  BUILD_GUIDE_ENABLED: true,
  // The Share part as the owner's Share mock (2026-12-06): on, with FRONT_DOOR_ENABLED and PROJECT_PARTS_ENABLED, Share
  // is a place picker (LinkedIn, GitHub Pages, a public Canva link, X, a PDF), a portfolio prompt and a post prompt (fixed
  // templates in web/project_guide.js, no model) and the tips of the place picked; the draft post, the one question and
  // the checklist go (the post prompt asks the question). Off: Share as before.
  SHARE_PROMPTS_ENABLED: true,
  // "Adjust this project" (2026-12-06): on, with RIGHT_SIDEBAR_ENABLED, the Explore panel has a box and "Rewrite this
  // project", which sends POST /api/open mode "adjust" and swaps that one card (the set before is kept, with
  // PROJECT_SETS_ENABLED). The function reads this same line and answers 404 while it is off. On for the workshop of
  // 2026-12-07 (UAT M4).
  OPEN_ADJUST_ENABLED: true,
  // The door as the owner's Main mock (2026-12-06, milestone 3; app.js frontDoor): on, with FRONT_DOOR_ENABLED, the door
  // is centered: the robot, the headline, the new intro, "Get my three projects" and "Just browse jobs", the line "A
  // short chat with GradBuddy. About three minutes." and the examples. "Just browse jobs" opens GradBuddy's greeting on
  // the door (the Door-browse mock): three example sentences and one box, read by Ask's router as the door's old box was
  // (with ASK_ENABLED off, the box opens Browse jobs on its words). Off: the door as before. No migration, no key.
  FRONT_DOOR_CHAT_ENABLED: true,
  // The intake as one chat thread with GradBuddy (2026-12-06, milestone 3; web/intake_thread.js, web/intake_chat.js):
  // on, with FRONT_DOOR_ENABLED, "Get my three projects" and every #/map/find/<step> open one scripted thread (role,
  // companies, resume, more about you, code, tools, where to share, email), then the writing message, "While you wait"
  // and "Your projects are ready". The side menu stays folded and Ask's button hidden until the projects are ready.
  // The thread is kept in this browser only (localStorage open.thread, never the account), so a reload loses nothing.
  // The request to /api/open has the fields of before. Off: the three questions as before. No migration.
  CHAT_INTAKE_ENABLED: true,
  // Ask's panel with the setup chat (2026-12-06, milestone 3; app.js askBuild): on, with ASK_ENABLED and the projects
  // ready, the panel shows the intake thread folded ("Your setup chat · N messages", read only) and GradBuddy's line
  // over its box. Ask still routes only. Off: the panel as before.
  ASK_THREAD_ENABLED: true,
  // The writer's switches of 2026-12-06 (web/api/open.js FLAG_NAMES reads these lines; the browser reads the same). Each
  // off is the request of 2026-12-05, byte for byte; all four on for the workshop of 2026-12-07 (UAT M4).
  //   OPEN_COMPANIES_ENABLED   the intake takes up to three companies and sends target.companies with two or more;
  //                            off, one company, as before
  //   LINK_READER_ENABLED      "Add a link" under more about you (POST /api/link); off, no such button
  //   OPEN_ROLE_LABEL_ENABLED  a typed role the atlas lacks can be kept in the person's words (role_label); off, no
  //                            "Keep" chip and no role_label
  //   COMPANY_LOOKUP_ENABLED   a company with no posting in reach is researched (web/api/company.js) and the intake
  //                            says "I will research this one"; off, no such line
  OPEN_COMPANIES_ENABLED: true,
  LINK_READER_ENABLED: true,
  OPEN_ROLE_LABEL_ENABLED: true,
  COMPANY_LOOKUP_ENABLED: true,
  // The leftovers of the run-through (2026-12-07, `feat/uat-leftovers`, PLAN.md "UAT leftovers"). Each off is the
  // screen or the request of 2026-12-07 (main 7f7543a). The first three and the last two are read by the functions too
  // (web/api/open.js FLAG_NAMES, web/api/company.js, web/api/link.js); none needs a migration or a key.
  //   OPEN_PLAIN_TOOLS_ENABLED     a person who named no tool and is not open to a new one gets projects built with
  //                                what they certainly have (a browser, a document, a spreadsheet, pen and paper);
  //                                off, any kind of the field, as before
  //   OPEN_COMPANY_FACTS_ENABLED   the writer uses the request's facts on a named company freely and by name, and
  //                                general knowledge; nothing recent the request does not give; off, the request as
  //                                before ("what is widely known")
  //   OPEN_ADJUST_TOOL_ENABLED     a tool the person names in "Adjust this project" is named as they wrote it, not
  //                                swapped for a kit example; off, as before
  //   REWRITE_THREAD_WAIT_ENABLED  with CHAT_INTAKE_ENABLED, the wait after "These don't suit me" is the thread's
  //                                writing message with its steps; off, the wait screen of before
  //   UAT_POLISH_ENABLED           a kept role once in the thread's answers; the research chip's name and × on one line
  //                                and its note under them at 390;
  //                                no "A draft post" in the guide file while SHARE_PROMPTS_ENABLED is on; no "Looked
  //                                at X's open postings" for a company sent with none while the lookup is off; every
  //                                company on the goal with OPEN_TARGET_ENABLED off. Off, each as before
  //   ROLE_SKILLS_PANEL_ENABLED    a field of the tech set (Software engineering, Data & AI engineering, Security,
  //                                Design & research, Legal) draws its skills panel on Explore roles' field page,
  //                                from the tech index (a skill opens its own card; no skill-map link); off, a tech
  //                                field lists its roles beside an empty half. OFF (owner, 2026-12-08): the code is kept
  //   COMPANY_TYPEAHEAD_ENABLED    the chat's companies step suggests the role's companies from the jobs file as
  //                                the person types (keyboard-operable; a typed name is still taken); off, a plain box
  //   COMPANY_SINGLE_FLIGHT_ENABLED  concurrent first lookups of one company share one model call (web/api/company.js);
  //                                off, each calls
  //   LINK_HARDENING_ENABLED       the link reader times each redirect hop and counts its caps as near to atomically
  //                                as the store allows (web/api/link.js); off, as before
  OPEN_PLAIN_TOOLS_ENABLED: true,
  OPEN_COMPANY_FACTS_ENABLED: true,
  OPEN_ADJUST_TOOL_ENABLED: true,
  REWRITE_THREAD_WAIT_ENABLED: true,
  UAT_POLISH_ENABLED: true,
  ROLE_SKILLS_PANEL_ENABLED: false,
  COMPANY_TYPEAHEAD_ENABLED: true,
  COMPANY_SINGLE_FLIGHT_ENABLED: true,
  LINK_HARDENING_ENABLED: true,
  // A long resume and a refused write (2026-12-08, fix/resume-cut; the workshop of 2026-12-07 saw 31 failure screens in
  // a row, every one refused before any write): on, every request that carries the resume text (/api/open, /api/tree,
  // /api/quests, /api/infer) sends at most the functions' cap (web/api/tree.js LIMITS.text, 40,000 characters), and the
  // screens say so in one line where the resume shows (how many of its words were read); a write the function refuses
  // (a 4xx that is not 401, 422 or 429, or 503 not_configured) says what to change in place of Try again, which could
  // never work, and counts as open_refused_<code>. Off: the request and the screens as before. No migration, no key.
  RESUME_CUT_ENABLED: true,
  // The room's findings (2026-12-08, feat/room-findings; PLAN.md "The room's findings"). Each off is the screen or the
  // request of main at ba7c40f; none needs a migration or a key. The writer's two are read by web/api/open.js too.
  //   RESUME_CUT_WORD_ENABLED      with RESUME_CUT_ENABLED, a resume over the cap is cut at the end of its last whole
  //                                word (Routes.OpenFlow.wordCut; the thread the same); off, at the 40,000th character
  RESUME_CUT_WORD_ENABLED: true,
  //   COMPANY_SPLIT_ENABLED        several companies typed in one entry of the chat's companies step ("Microsoft, Spotify
  //                                and Book of the Month") become one chip each, split on commas, semicolons and "and",
  //                                up to the step's three, with one line under the chips; a name split on "and" alone can
  //                                be kept whole; a name the role's postings hold whole is never split. Off, one chip
  COMPANY_SPLIT_ENABLED: true,
  //   RESUME_READ_LINE_ENABLED     while a resume is read in the chat (a file, a screenshot, a paste: 10 to 20 seconds),
  //                                GradBuddy says so in a line at the foot of the thread, gone when the read ends, read
  //                                or not. Off, the dimmed controls alone, as before
  RESUME_READ_LINE_ENABLED: true,
  //   OPEN_TOOLS_NO_ANSWER_ENABLED a person who picked tools and left "Open to trying a new tool?" unanswered gets
  //                                projects built with the tools they picked: no answer means no (web/api/open.js reads
  //                                this line; Quests.noAnswerIsNo). Off, an unanswered question, as before
  OPEN_TOOLS_NO_ANSWER_ENABLED: true,
  //   OPEN_FOCUS_ENABLED           the reason typed under "These don't suit me" is the person's focus: kept on the tree,
  //                                shown as a tag over the cards ("Focus: …"), sent as `focus` with every later write and
  //                                adjust until changed or cleared in the answers' sidebar, and the first block of the
  //                                writer's request (web/api/open.js reads this line; Quests.focusBlock); the reason box
  //                                starts empty after a rewrite. Off, the reason rides in <feedback> once, as before
  OPEN_FOCUS_ENABLED: true,
  //   OPEN_COMPANY_NAMED_ENABLED   with a target company, every project names it (or one of them) in its title or its
  //                                one-line description; naming it states nothing about it, so the facts rule still
  //                                holds (web/api/open.js reads this line; Quests COMPANY_NAMED_RULE in <target>). Off,
  //                                <target> as before
  OPEN_COMPANY_NAMED_ENABLED: true,
  //   OPEN_FOCUS_PARTS_ENABLED     with a focus, one more line in it: where the person's words name a tool to build with,
  //                                a test with real people or a kind of thing to build, each applies to every project,
  //                                and a project that cannot meet one says so in its "why_person" (the card's "Why
  //                                you"), which one and why not (web/api/open.js reads this line; Quests.FOCUS_PARTS_LINE).
  //                                Off, or no focus, the request as before
  OPEN_FOCUS_PARTS_ENABLED: true,
  //   ANSWERS_SIDEBAR_ENABLED      with CHAT_INTAKE_ENABLED and RIGHT_SIDEBAR_ENABLED, once projects exist, "Change" (over
  //                                the cards, on the menu's "Your goal", under the cards) opens every answer in the right
  //                                sidebar, each editable in place; × and Escape close it with nothing changed; "Update
  //                                my projects" writes one new set only when an answer that needs one changed (the set
  //                                before stays under "Previously generated"); where to show the work applies at once.
  //                                #/map/find/<step> and a link naming another role open the sidebar then. Off, "Change"
  //                                reopens the chat on that step, and its answer writes at once, as before
  ANSWERS_SIDEBAR_ENABLED: true,
  //   CARD_ADJUST_ENABLED          with OPEN_ADJUST_ENABLED, "Make adjustments" beside "Explore" on every card of the
  //                                latest set: the same panel, the box first with the cursor in it (the Room-explore
  //                                mock's label). Off, the box at the panel's foot under "Adjust this project", as before
  CARD_ADJUST_ENABLED: true,
  //   PROJECT_SKETCH_ENABLED       a sketch of the finished project: one fixed drawing per kind of project (web/sketch.js),
  //                                small on each card with the kind's words beside the level, larger in the panel under
  //                                "What it could look like" with that kind's standard sections; no model, the writer
  //                                unchanged. Off, no drawing
  PROJECT_SKETCH_ENABLED: true,
  // Explore roles and skills, redesigned (2026-12-08, feat/explore-roles; PLAN.md "Explore roles, redesigned";
  // web/explore.js). On: #/explore starts from the person (one role box, the goal's role, the three roles closest to the
  // resume, the fields folded); a role's page is its name, one sentence, one small line, GradBuddy's sentence on where
  // the person stands (the band's words), three short lists (You already show, You are close, To build: craft skills,
  // five at most each), "Get three projects for this role" with the class, Who to meet and open jobs, and everything
  // the postings ask for folded; a skill opens the right sidebar. The matcher is untouched: the same fit, arranged.
  // A tech role's lists wait on ROLE_SKILLS_PANEL_ENABLED as its field's chart does. #/explore?field= and ?view=map
  // still open the skill map. Off: the screens of main at 20efdc3. No migration, no key. OFF until the owner's word: the
  // flip is its own one-line PR (this line, its unit test, README's row, the guide's two screen versions, and the specs'
  // served-off list in tests/ui/fixtures.mjs; PLAN.md "Explore roles, redesigned")
  EXPLORE_ROLES_ENABLED: false,
  //   SKILL_MEANING_ENABLED        with EXPLORE_ROLES_ENABLED, the skill's sidebar reads web/data/skill_sentences.json
  //                                (one plain sentence per skill, branch feat/tech-evals-and-credits) and shows "What it
  //                                means". OFF until that file is on main: asking for a file that is not there prints a
  //                                404 in the console. Off, or the skill not in the file: no such line, no heading
  SKILL_MEANING_ENABLED: false,
  // The Tally forms (web/doors.js, v19 B7; per kind and per theme since 2026-11-01): `door` is the form at #/, each
  // `intake_<surface>` the box of that surface, with its own line. A Tally theme is a per-form setting, so every kind
  // has a LIGHT and a DARK copy; the site embeds the one matching its theme and swaps when the theme changes (app.js).
  // An id is the part after tally.so/r/. A kind left out takes intake_skills' pair; an id left null draws the native
  // form, so the site never shows a blank box. The copies share the structure: hidden fields surface, source, variant
  // (door) or surface, source, role, variant, email (intakes); the email question (you@school.edu); the privacy line;
  // the owner's notification email; the intakes' thank-you page; the door's redirect to
  // #/home?email=@Email&where=@What are you studying? ("What are you studying?" optional). A change to one copy goes to
  // its twin.
  //   kind                 light    dark     the form's line
  //   door                 1WX741   6DLRak   the door: email and "What are you studying?"
  //   intake_skills        M1Xzak   1WXMqp   Copy.intake.line.skills (the rail, the fit screen, the launcher)
  //   intake_positioning   J1qL5o   gbaLKO   Copy.intake.line.positioning (the role rail's gap rows)
  //   intake_classes       yXMxVg   8NqG75   Copy.intake.line.classes (the class picker's foot)
  //   intake_network       0VdLNy   zEjZPR   Copy.intake.line.network (the networking screen)
  TALLY: {
    door: { light: "1WX741", dark: "6DLRak" },
    intake_skills: { light: "M1Xzak", dark: "1WXMqp" },
    intake_positioning: { light: "J1qL5o", dark: "gbaLKO" },
    intake_classes: { light: "yXMxVg", dark: "8NqG75" },
    intake_network: { light: "0VdLNy", dark: "zEjZPR" },
  },
};
