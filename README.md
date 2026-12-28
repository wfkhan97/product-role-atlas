# Product Job Map

The job atlas is GradBuddy's grounding layer. A pipeline scrapes live job postings (the Fortune 500, venture-backed
startups, the employers MBA students target), tags them against one skill taxonomy and builds role graphs. A static
site reads those graphs: what each role asks for, how a résumé fits, which Spring 2027 classes cover the gaps, who to
meet, and three portfolio projects for a chosen role, written for the person's résumé.

Three documents: this one (what exists, how to run it), [docs/MODULES.md](docs/MODULES.md) (what each module does,
its inputs and outputs) and [PLAN.md](PLAN.md) (the decisions and why, dated). [docs/GRADBUDDY_CONTRACT.md](docs/GRADBUDDY_CONTRACT.md)
says what another program may read from the atlas. [CLAUDE.md](CLAUDE.md) is the working agreements.

## The site

Four verbs behind a door, on a hash router, plus Build skills (the apprentice map) as a home card for every visitor
while `TREE_ENABLED` is on. With `JOBS_FIRST_ENABLED` on (as shipped since 2026-12-03) the top bar holds three items:
Browse jobs, Recommended for you, and Classes for an address that opens a roster; Projects and Who to meet are home
cards and the job and role pages' blocks, their routes as before. Off, the bar holds the five sections. With `SKILL_TREE_ENABLED` off (as shipped) `#/map` is the open flow for
everyone, a session included; on, it is the skill tree for a person with a session (invited addresses only while `ACCOUNTS_ENABLED` is off) and the open tree
for a visitor. With `FRONT_DOOR_ENABLED` on (off as shipped) the door, home, About you and the open flow are the guided
front door: the robot's door, three questions, the wait, home as the three projects, and a gate (`Routes.FrontGate`)
that keeps the projects, Who to meet, Classes and a professor, Recommended for you and the fit screen for a finished
intake (the tree held in `open.tree`); a gated address shows home's gate card naming the screen, is kept in this tab
(`sessionStorage["front.next"]`, a same-site hash only) and comes back after question 3 as one line over the cards,
"Go on to <section>". The top bar then holds Your projects, Jobs, Who to meet and More (Classes, Explore roles);
`body.fd-on` puts the robot's head in the bar on every screen, and `body.fd-look` gives the front door's own screens
their color roles (green for the one main action, blue for links and for Ask, amber for locked). With
`SIDE_MENU_ENABLED` on too (off as shipped) those items are a side menu on every screen but the door
(`Routes.FrontMenu`): beside the page from 1024 px, folded to its icons on Browse jobs, a press of its button kept in
`localStorage["front.menu"]` (one choice for Browse jobs, one for the rest); under 1024 px closed, opening over the
page; a lock on a gated section; the goal with Change at its foot. With `ASK_ENABLED` on too (off as shipped), Ask
GradBuddy: a button on every screen but the door (a box under the door's two buttons) turns one sentence into a
screen and its filters through `/api/ask` and shows a card with "Go there" (`web/ask.js`, `web/askpanel.js`); a
gated screen goes through the gate. Every route is in `web/app.js` unless named.

| Route | What it is | Code |
|---|---|---|
| `#/` | The door: an email and what you study. Everyone can skip it. A campus address opens Classes. With `FRONT_DOOR_ENABLED` on: the robot and one bubble, "Get my three projects" (the open flow) and "Just browse jobs", Ask's box with `ASK_ENABLED`, and three example projects from the shelf, each labeled as written for a sample résumé; no form, no email, no tip; a person who finished the intake goes home. With `UAT_COPY_ENABLED` on, each example says "Example · <kind>" and there is no Ask box; with `RIGHT_SIDEBAR_ENABLED`, "See the steps" opens an example in the right panel; with `FRONT_DOOR_CHAT_ENABLED`, the Main mock's door (a new lead, "A short chat with GradBuddy. About three minutes."), and "Just browse jobs" opens GradBuddy's greeting with one box read by Ask's router. | `Door` in `app.js`, `web/doors.js`; `frontDoor` and `chatDoor` in `app.js` |
| `#/home` | The four verbs as cards, About you inline; over the cards, once anything is kept, what the person has so far (the résumé, with the marks on the jobs applied to or opened, the saved roles, the projects), each line a link. With `FRONT_DOOR_ENABLED` on, no tip: before the intake, the gate card (the robot, the screen a gated address named and what it needs, "Get my three projects", then what is open now and what opens after the three questions); after it, the goal as chips with Change (the role, the company, the résumé or "Two lines on file", the tech answer), the wait or the three project cards (`projectsScreen`), then "Jobs that fit you" (Browse jobs on the role, Fit sort) and "Who to meet" (the hiring managers at the company when one was named); with `UAT_COPY_ENABLED` on, neither block and no "Go on to …" line. | `app.js` (`frontHome`) |
| `#/jobs` | Browse jobs ("Find jobs" in the code and older notes): one search over every open US posting of the three role sets (the tech set while `TECH_ENABLED`), counted facets (visa sponsorship, new graduates and remote also as quick filters under the search box), the posting in a side panel. | `web/jobs.js` |
| `#/job/<id>?key=<key>` | A job's own page (with `JOBS_FIRST_ENABLED` on, as shipped; off, the address is home): the posting's facts, visa flag and way to apply, then Your fit (the job's skills on the résumé and still to show), A project (the open flow carrying the job) and Who to meet at its company; its skills by kind. Browse jobs' cards (in place of their fit link) and panel (first) link to it. The role page shows the same three blocks for the role, and its rail drops Who to meet and the project link. | `app.js` (`jobScreen`, `nextBlock`), `web/jobs.js`, `web/network.js` |
| `#/skills` | Recommended for you (was Explore careers): the résumé first, the person's level, the roles they aim for (optional, one role search), ten roles that fit in two groups and the jobs that fit at that level; every role by field or search below, with a level filter on its role lists, each role's share of postings per level. | `web/launcher.js`, `web/levels.js`, `web/rolesearch.js` |
| `#/explore`, `#/field/<id>` | The fields and their skills (crumb "All fields"): the fields as cards or a skill map; one field's roles, with the level filter and each role's levels, and its skills on lanes. | `web/skillmap.js`, `web/levels.js` |
| `#/role/<id>` | A role: its skills by area, filters, the fit rail, the heart. | `app.js` |
| `#/role/<id>/fit` | The fit screen: what the résumé shows and what needs evidence, a pasted posting, "See how your skills compare". `?job=<id>&key=<key>` (Browse jobs' links) names a posting: the screen says which job, puts its skills first and links back to it. | `web/match.js`, `web/evidence_text.js` |
| `#/role/<id>/course` | Drop a syllabus: what it teaches against what postings ask. | `web/atlas.js` |
| `#/classes`, `#/professor/<slug>` | Classes: the Spring 2027 picker on public files, matched to the roles chosen. | `web/classes.js`, `web/catalog.js` |
| `#/network`, `#/field/<id>/event` | Who to meet: who to meet for a role, where, what to say, a prep card per chat; Prepare for an event (a networking event, a roundtable, a hackathon) for one field. | `web/network.js`; the events in `app.js` |
| `#/you` | About you: two questions (the program, the fields), the résumé, the saved roles. With `FRONT_DOOR_ENABLED` on: the goal with Change (or, with none, the way to question 1) and Forget, no program or fields question; Forget clears the flow, the projects, the résumé and a kept gated address in this browser and keeps the email. | `app.js` (`frontYou` with the front door) |
| `#/play/<slug>` | The games, from the role pages. | `web/games/`, `web/gameshell.js` |
| `#/map`, `#/map/find/<roles\|resume\|tech\|tools\|share\|email>`, behind `OPEN_TREE_ENABLED` | The open flow, "Find projects for your portfolio", one question per screen: the roles (a field, then the main role from its chips; then up to three more of its field; every field of the three sets, tech included; two roles with one label carry their field) and, once a role is picked, up to three sample jobs (the picked roles' open postings by title or company, grouped by role, "Any job at <Company>" taking its newest; a job a link carries arrives picked; a posting pasted instead, folded), the résumé, with `OPEN_QUESTS_ENABLED` how technical (for a field whose work is files, no code kind in the kit for it, "Do you use code in your work?" with what the role's hiring asks to see from `data/standards.json`; the same four answers), the tools (what they already use, typed; the kit's kinds for the field to tap; open to a new tool, yes or no), where they would show the work (the field's places, LinkedIn tapped until another tap; other places typed; a portfolio site and its host; for a field whose work is files, first a line that such work can go out as a PDF or a deck, on LinkedIn or to a coffee chat, and the site question marked optional), then the email and "Find my projects". The old `accounts` address lands on `share`. Back and a reload keep the step and the answers (`open.flow`); `?role=` puts a role first; with `&job=…&key=…` the first question names that job (`open.job`, never sent with the answers). The tree is grounded in the browser and kept in `localStorage` (`open.tree`), since the projects aim at its gaps; with `SKILL_TREE_ENABLED` off no page draws it. With `FRONT_DOOR_ENABLED` on (it needs `OPEN_QUESTS_ENABLED` on and `SKILL_TREE_ENABLED` off) the flow is three questions, "Question n of 3" (`Routes.OpenFlow.FRONT`): the role (the role search and chips for common roles, one role) and an optional company, a type-ahead over the companies with open postings in that role (`flow.company`; its newest postings become the sample jobs; `OpenFlow.companyHits`); the résumé, a file or typed lines of 80 characters or more (`OpenFlow.MIN_TEXT`, the writer's floor; `typedResume` marks them); how technical, with the email, which is also kept as the door's (`door.email`), so a campus address opens Classes and the alumni and faculty tabs. No sample-jobs search, paste box or shelf on question 1; `#/map` and `#/map/find` land on the first question without an answer. The last press goes to home, where the wait shows. With `CHAT_INTAKE_ENABLED` on, `#/map`, `#/map/find` and every `#/map/find/<step>` open one scripted chat with GradBuddy instead (`web/intake_chat.js` over `web/intake_thread.js`): the role (common roles, a typed role with the closest roles and fields, "Not sure yet" with roles named from the resume or explored, a role kept in the person's words with `OPEN_ROLE_LABEL_ENABLED`), up to three companies (one with `OPEN_COMPANIES_ENABLED` off; "I will research this one" beside a company with no open posting, with `COMPANY_LOOKUP_ENABLED`), the resume (a file, a screenshot or pasted text), more about you (the prompt to copy, files, screenshots, "Add a link" with `LINK_READER_ENABLED`, notes), the code answer, the tools, where to share and the email; every earlier answer has Change until the write starts. Then the writing message with its steps, "While you wait" and "Your projects are ready" with "See my projects". The answers become `open.flow` and the request is the one of before; the thread is kept in `open.thread`. | `app.js` (`openScreen`, `openForm`, `chatScreen`, `Routes.OpenFlow`), `intake_chat.js`, `intake_thread.js`, `apprentice.js` |
| `#/map/projects`, `#/map/projects/<card id>`, with `SKILL_TREE_ENABLED` off | Three projects Claude Opus 5.5 writes (`/api/open`; two beginner, one intermediate): the level, the title, what you ship, the skills it builds, what to build with (a tool marked free plan, free trial or "you use this"), where it shows, and "Pick this one". On a phone the cards are one row that snaps, with dots and Previous and Next; on a desktop, three columns. "None of these" asks what should be different and writes three new ones. When the function refuses or fails, the two no-model projects of `preview.js` show without Pick. The picked project's page: on top, "Download your project guide" (one HTML file) and the brief for an AI assistant (copied, or saved as Markdown); then why it fits, the steps (ticks kept here), the starter prompt and the draft post with Copy. With `PROJECT_PARTS_ENABLED` on, that page is three parts with a nav under the title: Start (`#/map/projects/<id>`: what you make, practise and need, why), Build (`…/build`: the brief, the guide, the steps with a count of ticks, the prompt) and Share (`…/share`: where it lives, the portfolio template, the post, the checks before the link goes out, and, once every step is ticked, what the project shows and the other two projects). `#/map`, `#/map/tree`, `#/map/quests`, `#/map/start` and `?build=1` land here while projects are held, a bare `#/map` on the one picked; else on the first question. The browser gives a write up after 155 s (`OPEN_WRITE_MS`) and offers Try again. With `FRONT_DOOR_ENABLED` on: the wait's three lines (the résumé read, the answers sent, the projects written) turn Done on the write's own events, beside the role's open postings, employers and the two skills its postings ask for most (`OpenFlow.roleFacts`); a failed write is one sentence and Try again, a limit one sentence naming its scope; "Tune these projects" asks the tools and where to share (`OpenFlow.TUNE`) and writes a new set; "Who asks for this" lists the target company's asking postings first, then the rest in an order that follows no name (`OpenFlow.asksLive`). With the run-through's flags (2026-12-06): each card's "Explore" opens the project's Start part in the right panel (`RIGHT_SIDEBAR_ENABLED`; "Start building" picks it and opens Build), with "Adjust this project" there (`OPEN_ADJUST_ENABLED`: one card rewritten); every write is a set, the earlier ones under "Previously generated" (`PROJECT_SETS_ENABLED`); Build opens on "Take it with you" with the guide alone, then the starter prompt with its tool, then the steps (`BUILD_GUIDE_ENABLED`); Share is a place picker, a portfolio prompt, a post prompt and the place's tips (`SHARE_PROMPTS_ENABLED`). | `app.js` (`projectsScreen`, `pickedScreen`, `writeOpen`), `api/open.js`, `preview.js`, `project_guide.js`, `sidebar.js` |
| `#/signin`, `#/map/quests`, `#/map/tree`, with `SKILL_TREE_ENABLED` on | The sign-in and Build skills, the apprentice map's section: `#/map` walks through what is missing (the sign-in, then the tree form for the résumé and roles, then the map) and opens Quests (one quest at a time, the path, the person's own Start, Mark shipped and Skip); Your skills (how the skills compare) has the tree or its list and How you work. Crumbs: "Build skills / Quests". | `web/auth.js`, `web/map.js`, `web/state.js` |
| `#/map/tree`, `#/map/quests` with no session, with `SKILL_TREE_ENABLED` on | The open tree, after the open flow: the projects first (with `OPEN_QUESTS_ENABLED`, Opus's three as the cards of a Quests page with Start, Mark shipped and Skip, the marks in `open.tree`; the two from `preview.js` when the quests are off or the function refuses), then the tree. `?build=1` reopens the form over it; the quest pages and `#/map/start` come back to the tree. | `app.js` (`writeOpen`, `drawOpenNext`), `api/open.js`, `preview.js` |
| `#/map/start/<step>` | Start a side project, behind `QUESTS_ENABLED` and `SKILL_TREE_ENABLED`: one question per screen (the roles, the résumé and its band with optional extra files, how technical, the tools, where the work shows), then three side projects Claude Opus 5.5 writes; the one picked joins Quests as the now card under "Your side project". A person with no map starts here, and the flow builds the tree first. Off: no entry point, and the address lands on Quests. | `web/quests.js`, `web/api/quests.js`, `web/data/build_kit.json` |
| `#/about` | About GradBuddy (the footer's link, on every screen, the door too; open to everyone, no goal or email needed): the three projects first, then Browse jobs, Who to meet and Classes (for a campus address), the counts, how a posting is read, and Privacy, the one place that says what we keep (no other screen has a privacy line but home's "Your projects live in this browser only."; no flag changes it). | `app.js` |

Every string a screen owns is in `web/copy.js` and checked by `node evals/copy.mjs`; with `FRONT_DOOR_ENABLED` on,
`Copy.withFront` rewrites every string to "resume" and "practice" at load. The tips per screen are
`web/guide.js`; their strings are `Copy.guide`.

### What leaves the browser

- **A résumé's text**, with `ACCOUNTS_ENABLED` on, is kept in the person's account (`resumes`) until Forget on About
  you; off, it is stored nowhere. It goes to `/api/infer` once per upload (the model read, stored nowhere) and to `/api/tree` once per
  build (grounded and dropped). With `QUESTS_ENABLED`, it goes with the answers and any extra files' text (cut at
  20,000 characters) to `/api/quests` once per "write three", sent to the model and kept by neither the function nor
  its log. With `OPEN_QUESTS_ENABLED`, the open flow sends it with the email, the roles, the answers, the sample jobs
  (title, employer, role) and the posting text (the jobs' and a pasted posting) to `/api/open` once per write ("None of these" adds what should be different and the titles shown;
  "Adjust this project" sends the cards on screen, the one to change and the sentence; up to three target companies
  and a role in the person's own words go with `OPEN_COMPANIES_ENABLED` and `OPEN_ROLE_LABEL_ENABLED`); the
  function keeps three hashed counts and nothing else. A syllabus never leaves; a pasted posting leaves only with a
  tree build or a write.
- **An Ask sentence** (`ASK_ENABLED`): to `/api/ask` once per ask, with the goal held as words (the role's label
  and the company), sent to the model and dropped; the function logs the screen and the slot names, never the
  sentence. With `ASK_LOG_ENABLED` off the browser keeps it in the box only; on (and capture on), the browser writes
  it to `ask_log` (below); About's Privacy part says so, no line under the box.
- **A screenshot** (`EXTRAS_IMAGE_ENABLED`): added under "Add more about you", it is scaled in the browser and
  sent once to `/api/shot`, which sends it to the model and returns its text; neither the browser nor the function
  keeps the image, and the function keeps no text. The text joins the box's other items (kept in this browser) and
  goes with them to `/api/open` at each write.
- **A link** (`LINK_READER_ENABLED`): the address typed under "Add a link" goes once to `/api/link`, which fetches
  that page from the server and returns its text; neither keeps the address or the page, and the log holds neither.
  The text joins the extras (kept in this browser) and goes with them to `/api/open` at each write.
- **A company name** (`COMPANY_LOOKUP_ENABLED`): a target company with no posting in reach goes, inside the write to
  `/api/open`, to Claude Haiku 5.5 with the web search tool (`web/api/company.js`); the facts found are cached under
  the company's hashed name in the `maps` bucket for 30 days, for everyone, with the name; no person, email or
  address is kept with them.
- **Kept in this browser only**: the intake thread (`open.thread`) and the project sets (`open.sets`), never the
  account; sign-out clears both (`PERSONAL_KEYS`), Forget them the sets.
- **Counts**, never text: `web/capture.js` posts screens, calls to action and a heartbeat to `events` with a random
  session id and a random per-browser id; a stage, a program, a role or field id; the signed-in id when there is one.
  The guide's tips send `cta` events like the other calls to action, with the screen and never any text. Ask sends
  `ask_shown`, `ask_go` and `ask_not_meant` with the screen and the names of the filled slots, never a value.
- **What a person typed on purpose**: an email into the door, an intake box or the open flow's email step (question
  3 with the front door) (`waitlist`); the feedback sentence
  and, if typed, an email (`feedback`); with `ASK_LOG_ENABLED`, each Ask sentence (at most 200 characters), one row
  per step (`shown`, `go`, `not_meant`, `none`, `error`) under an id made per sentence, with the answer's screen and
  slots, the per-browser id and the milliseconds since it was sent, never an email (`ask_log`); with
  `REWRITE_LOG_ENABLED`, each reason sent under "What should be different?" (at most 600 characters), with the tree's
  first role id, the cards on screen and the per-browser id, never an email or a project title (`rewrite_log`); with
  `IDENTITY_LINK_ENABLED`, each email accepted in this browser beside the per-browser id (`identity_link`), so the
  owner's view `owner_reports.activity_people` (out of the API, no grant) reads the funnel by person. The owner reads
  them in the catalog project's SQL editor.
- **With a sign-in** (`ACCOUNTS_ENABLED`, off): the About-you answers, the hearts, and each read as the band, the skill
  ids with their state and one résumé line each (`profiles`, `hearts`, `reads`); with the flag on also the résumé's
  text, file name and model read (`resumes`), the open flow's answers and projects with their marks, the step ticks,
  the guide's seen screens and a preferences object (`user_state`); a self-serve map in `maps/<uid>/`. With
  `JOBS_TRACK_ENABLED` on too, Find jobs' marks: a posting's key (16 hex digits of its ATS id or URL, never the URL)
  and when it was seen, visited and applied to (`job_marks`), and the last visit to Find jobs (`job_visits`). A button
  on About you forgets every row (not the `maps/` files). With the flag off the résumé's text is stored nowhere.

### The switches

`web/config.js` holds the flags. A merge to `main` deploys to production, so a feature ships dark behind its flag and
flips in a one-line pull request once what it needs is in place.

| Flag | State | What it gates | What it needs |
|---|---|---|---|
| `CAPTURE_ENABLED`, `JOURNEY_ENABLED` | on | Events, calls to action, the heartbeat into the `events` table. | The capture and journey migrations (applied). |
| `LEVEL_EVENT_ENABLED` | off | With `JOURNEY_ENABLED`, a level chip on Recommended for you sends one `level_set` event with the level picked in `events.level`. Off: nothing is sent. | `pipeline/sql/2026-12-02_level_event.sql` applied (`list_tables` shows `events.level`; not applied). |
| `INFER_ENABLED` | on | The model read of a résumé (`/api/infer`). | `ANTHROPIC_API_KEY` in the Vercel project. |
| `MAPS_ENABLED` | on | `#/map`, the invited magic-link sign-in, the private `maps` bucket. | The maps migration (applied). |
| `TREE_ENABLED` | on | The self-serve tree form on `#/map` and "See how your skills compare" on the fit screen (`/api/tree`). | `CATALOG_SERVICE_ROLE_KEY` in the Vercel project (set); `GET /api/tree` must answer `storage: true`. |
| `QUESTS_ENABLED` | on | "Start a side project" (`#/map/start`, `/api/quests`): the Quests page's button and empty state, the flow, and the first step for a person with no map; none of it draws while `SKILL_TREE_ENABLED` is off. The function reads this line and answers 404 while it is off. | `ANTHROPIC_API_KEY` and `CATALOG_SERVICE_ROLE_KEY` in the Vercel project; a spend cap and a rate limit on the key; a recorded `evals/quests.mjs` baseline. |
| `OPEN_TREE_ENABLED` | on | The open flow: `#/map` without a sign-in, the two no-model projects, and the home card open to every visitor. With `SKILL_TREE_ENABLED` on, also the fit screen's "See how your skills compare". | Nothing: no migration, no key. |
| `OPEN_QUESTS_ENABLED` | on | The open flow's projects (`/api/open`): Opus writes three portfolio projects, and three new ones on "None of these". The function reads this line and answers 404 while it is off. | `ANTHROPIC_API_KEY` and `CATALOG_SERVICE_ROLE_KEY` in the Vercel project (both set); a spend cap on the key. Caps: `OPEN_QUESTS_EMAIL_CAP` 4, `OPEN_QUESTS_IP_CAP` 8, `OPEN_QUESTS_DAILY_CAP` 150 a day. |
| `JOBS_WORKER_ENABLED` | off | Find jobs' file and search in a Web Worker (`web/jobs_worker.js`), so the page does not freeze while 14 MB loads or a search runs. Off, the same code runs on the page. | Nothing to apply. The owner tries it on a phone, in Safari and in Firefox first (the UI suite runs Chromium only). |
| `JOBS_TRACK_ENABLED` | off | Find jobs remembers, for a signed-in person: each card says Seen (its panel opened), Visited ("Open role" clicked) or Applied ("Did you apply?", with Undo); a filter All, Not seen, Applied; New on postings first seen on or after the day of the last visit; "6 new · 4 applied" on the count line; "Listings updated 2 Dec." Off, or with no session, Find jobs is as before and asks for nothing. | `ACCOUNTS_ENABLED` on; `pipeline/sql/2026-12-02_jobs_tracking.sql` applied (`list_tables` shows `job_marks` and `job_visits`). |
| `JOBS_FIRST_ENABLED` | on | A posting's own page (`#/job/<id>?key=`), the block of three ways onward (Your fit, A project, Who to meet) on the job and role pages, and a top bar of three items (Browse jobs, Recommended for you, Classes for a roster address). Off, no job page and the five sections. | Nothing: no migration, no key, no model. |
| `SKILL_TREE_ENABLED` | off | The skill tree and its pages: the tree page, the Quests page, `#/map/start`, the map's nav for a session, the open tree's page, the fit screen's "See how your skills compare". Off, `#/map` is the open flow for everyone and those addresses land on the projects or the first question; saved maps stay as they are in storage, and `/api/quests` stays live. | The owner's call. |
| `PROJECT_PARTS_ENABLED` | on | The picked project in three parts (Start, Build, Share), each at its own address. Off, the one page. Needs no migration and no model change. |
| `PROJECT_CARD_LIGHT_ENABLED` | on | The lighter project card at `#/map/projects`: the level in words, the title, what you ship, the tools on one line, "Pick this one". Needs `PROJECT_PARTS_ENABLED`. |
| `PROJECT_ASKS_ENABLED` | on | "Who asks for this" on the picked project's Start part (`Quests.whoAsks`): how many of the main role's postings name a skill the project builds, the employers, their sectors, and up to three open postings by employer and title, linked. Needs `PROJECT_PARTS_ENABLED`. |
| `PROJECT_CHECKS_ENABLED` | on | The writer's parts of 2026-11-29 on the picked project: what done looks like on Start; the scenario, the reader, a check under each step and the step to do in your own words on Build; the project's question on Share. The guide and the assistant brief carry them whatever the flag says. Needs `PROJECT_PARTS_ENABLED`. |
| `PROJECT_EXAMPLES_ENABLED` | on | The example shelf under the open flow's first question: three example projects (`web/data/project_examples.json`, written by `node pipeline/project_examples.mjs` from the writer eval's saved answers for the sample résumés), the field's once a role is picked, each opening to its steps and checks. Model-written; the file's `reviewed` says whether a person has read them. |
| `LINKEDIN_URL` | the owner's profile | "Connect with Wally on LinkedIn" in the feedback box. null or not an http(s) address: no line. | Nothing. |
| `FEEDBACK_ENABLED` | on | The feedback link, box and prompt. | The feedback migration (applied). |
| `GUIDE_ENABLED` | on | The tips per screen on a first visit, and the "Show me around" link in the footer. | Nothing: no migration (its rows are the journey's `cta` rows). |
| `ACCOUNTS_ENABLED` | off | Every route but `#/signin`, `#/about` and `signin.html` behind the sign-in (back to the address asked for); the sign-in for anyone by a six-digit code or the email's link (`web/signin.html`, verified only on a press); the account keeps the résumé's text, About you, hearts, reads, the open flow, ticks, the guide's seen screens and prefs; `/api/open` and `/api/infer` need a session and `/api/open` counts per person. | The SMTP sender (set); `pipeline/sql/2026-12-02_accounts.sql` applied; the Magic link and Confirm signup templates carrying `{{ .Token }}` and the link `{{ .RedirectTo }}?token_hash={{ .TokenHash }}` (the site sends its own `<origin>/signin.html` as `redirect_to`, so a preview's email opens the preview; `index.html` forwards a `?token_hash=` landing to `signin.html` when GoTrue fell back to the Site URL; never `{{ .ConfirmationURL }}`: Outlook's Safe Links opens it first); the preview hosts on the Redirect URLs list (`https://gradbuddy-atlas-*-wk332.vercel.app/**`); "Allow new users to sign up" on. |
| `ASSET_STAMP_ENABLED` | on | Stamped addresses: a returning visitor's browser keeps every script, stylesheet and data file and downloads only the page (`web/build_stamp.mjs`, `web/assets.js`). Read by the host's build, not by the page. | Nothing to apply. After a deploy the page source shows `?v=` on every script; off, the build step does nothing. |
| `TECH_ENABLED` | on | The engineering, design and legal role set in the interface. | `web/data/graph_tech.json`; without it the site shows no tech field. |
| `FRONT_DOOR_ENABLED` | on | The guided front door: the robot's door at `#/`, the open flow's three questions with the email on the third, the wait, home as the gate card and then the three projects, the gate (`Routes.FrontGate`), About you as the goal, the bar of Your projects, Jobs, Who to meet and More, the robot and the color roles (`body.fd-on`, `fd-look`), "resume" and "practice" in every string (`Copy.withFront`). Off, every screen as before. | `OPEN_QUESTS_ENABLED` on and `SKILL_TREE_ENABLED` off; no migration, no key of its own. |
| `OPEN_EXTRAS_ENABLED` | on | With `FRONT_DOOR_ENABLED`, question 2 has an optional box under the resume ("Add more about you", 4,000 characters), a button that copies a prompt for the person's own AI assistant, and "Add files" (up to five; PDF, Word, text or Markdown, read in the browser). The typed text and the files' text stay in this browser (`open.extras`, `open.extras.items`) and go, joined (`Quests.clipExtras`), with the resume to `/api/open` at each write, for the project writer's `<extra>`; nothing is stored. About's Privacy part gains one paragraph. Off: no box, no button, no About paragraph, and the request is the same bytes as before. | `FRONT_DOOR_ENABLED` on; no migration, no key of its own. |
| `SIDE_MENU_ENABLED` | on | With `FRONT_DOOR_ENABLED`, the bar's items as a side menu that folds (`Routes.FrontMenu`, `localStorage["front.menu"]`). Off, the front door's top bar holds them. | `FRONT_DOOR_ENABLED` on. |
| `ASK_ENABLED` | on | With `FRONT_DOOR_ENABLED`, Ask GradBuddy: the button and panel on every screen but the door, the box on the door, `/api/ask` (Claude Haiku 5.5, route only: it writes nothing a person reads). The function reads this line and answers 404 while it is off. | `ANTHROPIC_API_KEY` and `CATALOG_SERVICE_ROLE_KEY` in the Vercel project; `evals/ask.mjs` at its bar (`evals/ask_baseline.md`: the screen right on 61 sentences, every slot on 55, the 10 out-of-scope sentences none). Caps: `ASK_IP_CAP` 300, `ASK_DAILY_CAP` 2,000 a day. |
| `OPEN_TARGET_ENABLED` | on | With `FRONT_DOOR_ENABLED`, the target is a role, a level and a company: a company named on question 1 adds only its postings at Associate, Mid or Senior (`Jobs.inReach`) to the jobs the tree and the writer read; a job carried in above Senior stays named and is read by its title, company, role and place alone (`Jobs.jobText` `bare`); `/api/open` gets `target` and the writer `<target>`; home says in one line when the company had nothing in reach or the job was a senior one; "Who asks for this" lists only the company's postings in reach first. Off, the request is the same bytes as before. | `FRONT_DOOR_ENABLED` on; no migration, no key of its own. |
| `EXTRAS_IMAGE_ENABLED` | on | With `OPEN_EXTRAS_ENABLED`, "Add more about you" takes screenshots: the button reads "Add files or screenshots" and takes PNG, JPEG and WebP; the browser scales each to a JPEG no larger than 1,568 px (`web/shot.js`) and `/api/shot` reads its text (Claude Haiku 5.5), which becomes an item like a file's. Nothing of the image is stored. About's paragraph on the box names the AI reader. Off: the button, its types and the words as before, and an image picked is never sent. The function reads this line and answers 404 while it is off. | `ANTHROPIC_API_KEY` and `CATALOG_SERVICE_ROLE_KEY` in the Vercel project; `evals/shot.mjs` at its bar (`evals/shot_baseline.md`: every case passes). Caps: `SHOT_IP_CAP` 300, `SHOT_DAILY_CAP` 2,000 a day (as Ask's). |
| `UAT_COPY_ENABLED` | on | With `FRONT_DOOR_ENABLED`, the owner's words of 2026-12-06: the door's examples say "Example · <kind>" with no sample-resume line and no Ask box; home has no "Go on to …" and no Jobs that fit you or Who to meet blocks under the cards; "These don't suit me"; the levels read "Quick win" and "Stretch" on the cards, the picked project and its guide; "See generated projects"; the wait says a couple of minutes. Words only: no stored value, request field, eval label or event changes. | Nothing: no migration, no key. |
| `FEEDBACK_PROMPT_ENABLED` | off | The feedback prompt that opens on its own (`Feedback.due`, `maybePrompt`). Off, it never opens by itself; the footer's Feedback link and box stay `FEEDBACK_ENABLED`'s. A config without the key reads as on. | Nothing. |
| `UAT_LAYOUT_ENABLED` | on | With `FRONT_DOOR_ENABLED`, the door, home's gate card, the wait, the projects and the picked project centered beside the side menu (`body.uat-layout`), and question 1's company as the shared chip. | Nothing. |
| `RIGHT_SIDEBAR_ENABLED` | on | With `FRONT_DOOR_ENABLED`, the right panel (`UI.sidebar`, `web/sidebar.js`): the door's examples open their steps there ("See the steps"), and each project card's "Explore" opens the project's Start part there, whose "Start building" picks it and opens Build. Off, "Pick this one" as before. | Nothing. |
| `PROJECT_SETS_ENABLED` | on | With `FRONT_DOOR_ENABLED`, every write of projects (the first, "These don't suit me", a change of role, an adjust) is a set kept in this browser (`localStorage["open.sets"]`, never the account, the ten newest), listed under "Previously generated", each openable and pickable. Off, the latest set only. | Nothing. |
| `BUILD_GUIDE_ENABLED` | on | With `FRONT_DOOR_ENABLED` and `PROJECT_PARTS_ENABLED`, Build opens on "Take it with you" with one button, the guide, whose first part is for the person's AI assistant (`ProjectGuide.ASSIST`: how to coach, the target, the code answer, the tools, the skill names the resume read showed; never the resume's text or the email); then the starter prompt with its tool and the plugin question, then the steps. The two brief buttons go. | Nothing. |
| `SHARE_PROMPTS_ENABLED` | on | With `FRONT_DOOR_ENABLED` and `PROJECT_PARTS_ENABLED`, Share is a place picker (LinkedIn, GitHub Pages, a public Canva link, X, a PDF), a portfolio prompt and a post prompt (fixed templates in `web/project_guide.js`, no model) and the place's tips; the draft post, the one question and the checklist go. | Nothing. |
| `OPEN_ADJUST_ENABLED` | on | With `RIGHT_SIDEBAR_ENABLED`, "Adjust this project" in the Explore panel: one sentence, and `/api/open` mode `adjust` rewrites that one card at its level (the set before is kept with `PROJECT_SETS_ENABLED`). It counts as a write. The function reads this line and answers 404 while it is off. | `OPEN_QUESTS_ENABLED`'s key and caps. |
| `FRONT_DOOR_CHAT_ENABLED` | on | With `FRONT_DOOR_ENABLED`, the door of the owner's Main mock: "Get my three projects" and "Just browse jobs", which opens GradBuddy's greeting on the door with three example sentences and one box read by Ask's router (with `ASK_ENABLED` off, the box opens Browse jobs on its words). | Nothing. |
| `CHAT_INTAKE_ENABLED` | on | With `FRONT_DOOR_ENABLED`, `#/map` and every `#/map/find/<step>` open one scripted chat with GradBuddy (`web/intake_thread.js`, `web/intake_chat.js`): role, companies, resume, more about you, code, tools, where to share, email; then the writing message, "While you wait" and "Your projects are ready". The thread is kept in this browser (`localStorage["open.thread"]`, never the account). The side menu stays folded and Ask's button hidden until the projects are ready; "Tune these projects" is not offered. Off, the three questions. | Nothing. |
| `ASK_THREAD_ENABLED` | on | With `ASK_ENABLED` and the projects ready, Ask's panel shows the intake thread folded and read only ("Your setup chat · N messages") over its box. Ask still routes only. | Nothing. |
| `OPEN_COMPANIES_ENABLED` | on | The intake takes up to three companies; with two or more the request carries `target.companies` and the writer a many-company `<target>`. Off, one company. `/api/open` reads this line. | Nothing. |
| `LINK_READER_ENABLED` | on | "Add a link" under more about you: `/api/link` reads one public page and its text joins the extras. The function reads this line and answers 404 while it is off. | `CATALOG_SERVICE_ROLE_KEY` in the Vercel project. Caps: `LINK_IP_CAP` 300, `LINK_DAILY_CAP` 2,000 a day. |
| `OPEN_ROLE_LABEL_ENABLED` | on | A typed role the atlas lacks can be kept in the person's words: the tree is grounded on the closest role and the request carries `role_label`, which the writer uses as the role's name. `/api/open` reads this line. | Nothing. |
| `COMPANY_LOOKUP_ENABLED` | on | A target company with no posting in reach is looked up on the web inside `/api/open` (`web/api/company.js`) and the writer gets its facts; the intake says "I will research this one". A failed or slow lookup is no facts and the write goes ahead. | `ANTHROPIC_API_KEY` and `CATALOG_SERVICE_ROLE_KEY` in the Vercel project (the cache is in the `maps` bucket); no cap of its own: it runs behind the write's. |
| `OPEN_PLAIN_TOOLS_ENABLED` | on | A person who tapped no tool kind, typed no tool and is not open to a new one gets projects built with the plain kind alone (`Quests.PLAIN`: a web browser, a document, a spreadsheet, pen and paper; never in the kit file); a project that names a product is dropped. Anyone else: the request of before. `/api/open` reads this line. | Nothing. |
| `OPEN_COMPANY_FACTS_ENABLED` | on | With a company in `<target>`, the writer uses what `<company_facts>`, `<jobs>` or `<posting>` gives freely and by name, and what is widely and durably known about it; it states no recent event, news, launch, figure, number, date or plan the request does not give. No company: the request of before. `/api/open` reads this line. | Nothing. |
| `OPEN_ADJUST_TOOL_ENABLED` | on | A tool named in the sentence of "Adjust this project" is kept as the person wrote it (their own tool, no price mark); with `OPEN_PLAIN_TOOLS_ENABLED` on, it is the one product a plain-tools person's adjusted project may name. `/api/open` reads this line. | Nothing. |
| `REWRITE_THREAD_WAIT_ENABLED` | on | With `CHAT_INTAKE_ENABLED` and a thread kept ready, the wait after "These don't suit me" is the thread's writing message with its steps; a failure shows the first write's line, "Try again" and "See my projects". Off: the wait screen of before. | Nothing. |
| `UAT_POLISH_ENABLED` | on | A kept role once in the thread; the research chip's note under its name at 390; no draft post in the guide file while `SHARE_PROMPTS_ENABLED` is on; no "Looked at X's open postings" for a company sent with none; every company on the goal with `OPEN_TARGET_ENABLED` off. | Nothing. |
| `ROLE_SKILLS_PANEL_ENABLED` | off | A tech field's page on Explore roles draws its skills panel from the tech index (`SkillMap.chart` with `set: "tech"`); the skill-map link stays the product and MBA sets'. Off: a tech field lists its roles. | Nothing. |
| `COMPANY_TYPEAHEAD_ENABLED` | on | The chat's companies step suggests the role's companies from the jobs file as the person types (a combobox; a typed name is still taken). Off: a plain box. | Nothing. |
| `COMPANY_SINGLE_FLIGHT_ENABLED` | on | Concurrent first lookups of one company share one call: a map of lookups in flight in an instance, and across instances a create-only marker `open/company/<hash>.lock`. `web/api/company.js` reads this line. | Nothing. |
| `LINK_HARDENING_ENABLED` | on | The link reader gives each redirect hop 4 s beside the 8 s read, and counts its caps by claimed slot (`link/slot/<scope>/<day>/<k>`, a create-only upload), so no more than the cap pass; the old count objects are a hint. Slot objects are not swept. `web/api/link.js` reads this line. | Nothing. |
| `RESUME_CUT_ENABLED` | on | Every request that carries the résumé text (`/api/open`, `/api/tree`, `/api/quests`, `/api/infer`) sends at most the functions' cap, 40,000 characters (`Routes.OpenFlow.MAX_TEXT`, `cutResume`; within the cap the same bytes), and one line says how many of the résumé's words were read: under its answer in the intake chat, under "<name> is on file" on the forms. The chat says so too when more about you is cut for the write. A write `/api/open` refuses (a 4xx but 401, 422 and 429, or 503 `not_configured`; `OpenFlow.refusal`) shows one line that says what to change (`Copy.map.front.refused`: short, long, email, role, other) in place of the failure line and Try again, and counts as `open_refused_<code>`; a refusal no answer mends is forgotten at the next page load, so a reload writes again. Off, the request and the screens as before. | Nothing: no migration (the `events.cta` check is a shape). |
| `RESUME_CUT_WORD_ENABLED` | on | With `RESUME_CUT_ENABLED`, the cut ends at the end of the résumé's last whole word within the cap (`Routes.OpenFlow.wordCut`; the thread keeps the same). Off, at the 40,000th character. | Nothing. |
| `COMPANY_SPLIT_ENABLED` | on | The chat's companies step (and the answers' sidebar) splits one entry on commas, semicolons and "and" into one chip each, up to three, with one line under the chips; more names one line with the ones left out; a name split on "and" alone can be kept whole; a name the role's postings hold whole is never split; free typing ("book of the month") is one name. Off, one chip. | Nothing. |
| `COMPANY_DIRECTORY_ENABLED` | on | Every company box suggests from the company directory (`data/companies.json`, `web/companies.js`) after its own companies, through one shared box (`web/cobox.js`): the chat's companies step and the answers' sidebar (with `COMPANY_TYPEAHEAD_ENABLED`), Who to meet's Company box, a company box over Find jobs' filters, and Ask's company word (a whole match the jobs file does not name). The file loads on a box's first focus, never at page load. A suggestion is taken only when picked; Enter keeps the text as typed. Same-named companies show their hint (a domain or a ticker). Off: every box as before, the file never fetched. | Nothing. |
| `UNREAD_EMPLOYERS_ENABLED` | off | Find jobs links to the boards of the employers we cannot read now (`web/unread.js`; `data/unread_employers{,_mba,_tech}.json`, written by `pipeline.unread_employers` in each refresh): a note with the link when a search or the Company filter names one (in the empty state, else under the results), and one closed line under the results, "N employers we cannot read now", that opens the list. Off: the screen as before, no such file fetched. | The files on `main` (the refresh writes them); a one-line flip. |
| `MEET_REDESIGN_ENABLED` | on | Who to meet starts from the goal (`web/meet.js`): "You are aiming for <role>. Who do you want to reach?" with the goal's companies as chips (else the three with the most open postings) and a box for another company (the Company box's employers, sectors, "Use …" and the directory's rows); "Change the role" opens the Role box; three cards (a hiring manager, someone in the role now, a recruiter), each with "Find them on LinkedIn", the line saying what it searches, and "What to say" in the right sidebar (the search again, Lead with and the picked project, the ask, three questions, Copy; titles and sources folded); the alum and faculty cards under today's rule; the companies hiring the role folded; the events box at the foot. Every search and talking point is `web/network.js`'s. Off: the five tabs and the prep card. | Nothing. |
| `RESUME_READ_LINE_ENABLED` | on | While a résumé is read in the chat (a file, a screenshot, a paste), GradBuddy's line at the foot of the thread says so; it goes when the read ends, read or not. Off, the dimmed controls alone. | Nothing. |
| `OPEN_TOOLS_NO_ANSWER_ENABLED` | on | A person who picked tools and left "Open to trying a new tool?" unanswered gets projects built with the tools they picked: no answer means no (`Quests.noAnswerIsNo` in `/api/open`, which reads this line). Off, an unanswered question. | Nothing. |
| `OPEN_FOCUS_ENABLED` | on | The reason typed under "These don't suit me" is the person's focus: kept on the tree (`held.focus`), a "Focus: …" tag over the cards, sent as `focus` with every later write and adjust until changed or removed in the answers' sidebar, and the first block of the writer's request (`Quests.focusBlock`; `/api/open` reads this line). The reason box starts empty after a set. Off, the reason rides in `<feedback>` once. | Nothing. |
| `OPEN_FOCUS_PARTS_ENABLED` | on | With a focus, its block carries one more line (`Quests.FOCUS_PARTS_LINE`): where the person's words name a tool to build with, a test with real people or a kind of thing to build, each applies to every project, and a project that cannot meet one says so in a `why_person` sentence (the card's "Why you"), which one and why not (`/api/open` reads this line; writer switch `focus_parts`). Off, or no focus, the request as before. | Nothing. |
| `OPEN_COMPANY_NAMED_ENABLED` | on | With a target company, `<target>` ends on one line: every project names the company (or one of them) in its title or one-line description, and naming it states nothing about it, so the facts rule holds (`/api/open` reads this line). Off, `<target>` as before. | Nothing. |
| `ANSWERS_SIDEBAR_ENABLED` | on | With `CHAT_INTAKE_ENABLED` and `RIGHT_SIDEBAR_ENABLED`, once projects exist, "Change" (over the cards, on the menu's "Your goal", under the cards) opens every answer in the right sidebar, each editable in place; ×, Escape and "Close without changing anything" change nothing; "Update my projects" writes one new set only when an answer that needs one changed (`Routes.OpenFlow.answersDiff`), and the set before stays under "Previously generated"; where to show the work applies at once with no write. `#/map/find/<step>` and a link naming another role open the sidebar then. Off, "Change" reopens the chat and its answer writes at once. | Nothing. |
| `CARD_ADJUST_ENABLED` | on | With `OPEN_ADJUST_ENABLED`, "Make adjustments" beside Explore on every card of the latest set: the same panel, the box first with the cursor in it ("What should change in this project?"). Off, the box at the panel's foot as before. | Nothing. |
| `PROJECT_SKETCH_ENABLED` | on | A sketch of the finished project: one fixed drawing per kind of project (`web/sketch.js`), small on each card (hidden from a screen reader) with the kind's words beside the level, larger in the Explore panel under "What it could look like" as one image named with the kind's standard sections. No model; the writer unchanged. Off, no drawing. | Nothing. |
| `EXPLORE_ROLES_ENABLED` | on | Explore roles and skills, redesigned (`web/explore.js`): `#/explore` starts from the person (one role box, the goal's role, the three roles closest to the résumé, the fields folded; `?field=` and `?view=map` still open the skill map); a role's page is its name, one sentence, one small line with "Change level", GradBuddy's sentence in the band's words, three lists of craft skills (You already show, You are close, To build: five at most, each its own mark, no percentage), "Get three projects for this role" with the class, Who to meet and open jobs, "More for this role", and everything the postings ask for folded; a skill opens the right sidebar. The matcher is untouched. A tech role's lists wait on `ROLE_SKILLS_PANEL_ENABLED`. Off: the screens of before. | The owner's word; the flip is its own PR (PLAN.md "Explore roles, redesigned"). |
| `SKILL_MEANING_ENABLED` | off | With `EXPLORE_ROLES_ENABLED`, a skill's sidebar reads `web/data/skill_sentences.json` and shows "What it means". | That file on `main` (branch `feat/tech-evals-and-credits`); off, asking for it would print a 404. |
| `ASK_LOG_ENABLED` | on | With `ASK_ENABLED` and `CAPTURE_ENABLED`, the Ask log: each sentence typed into Ask and each step after it, one row in `ask_log` (`Capture.askLog`). No line under Ask's box: About's Privacy part says what we keep whatever the flag. Off, or capture off: no row. | `pipeline/sql/2026-12-05_ask_log.sql` applied (`list_tables` shows `ask_log`). |
| `REWRITE_LOG_ENABLED` | on | With `CAPTURE_ENABLED`, the rewrite log: the reason typed under "What should be different?" on the projects, one row in `rewrite_log` per "Write three new ones" press that sends one (`Capture.rewriteLog`): the reason (at most 600 characters), the tree's first role id, the cards on screen (0 to 3), the per-browser id. Try again after a failed rewrite and "Tune these projects" write none. No line on any screen. Off, or capture off: no request. | `pipeline/sql/2026-12-05_rewrite_log.sql` applied (`list_tables` shows `rewrite_log`). |
| `IDENTITY_LINK_ENABLED` | on | With `CAPTURE_ENABLED`, the identity link: an email accepted in this browser (question 3, the door and its Tally return, an intake box, a sign-in) and, once on a load, the email already kept, each written to `identity_link` as `{ visitor, email }` (lower-cased), one row per pair (`Capture.link`; `localStorage["capture.linked"]` keeps a hash of each pair written). No email on any event, `ask_log` or `rewrite_log` row; no line on any screen. The owner counts people in `owner_reports.activity_people`. Off, or capture off: no request, no marker. | `pipeline/sql/2026-12-05_identity_link.sql` applied after the rewrite log's (`list_tables` shows `identity_link`). |
| `EXPLORE_LEVELS_ENABLED` | on | Four level boxes on a field's roles and on Explore careers' role lists (the résumé's levels first, else all; a person's choice kept as the pref `explore.level`), and every role card's share of postings per level. | Nothing: no migration (the choice is a pref, on the account only with `ACCOUNTS_ENABLED`). |
| `IENYC_ENABLED` | off | The IE New York campus in Find classes. | Its course catalog file. |
| `ITHACA_ROSTER_ENABLED` | off | Ithaca's roster in Find classes: Johnson's Spring 2027 graduate classes taught there (`web/data/catalog/ithaca.json`). Off, Ithaca is listed with no roster and the picker offers Cornell Tech's classes. | The owner's read of `ithaca.json`; its band thresholds (`PLAN.md`, Later). |
| `AUTH_ENABLED` | off | Unused: nothing behind the picker is private. | |

## Run it

```bash
cd web && python3 -m http.server 8000        # the site at http://localhost:8000; no /api locally, so the model read reads patterns alone and the tree form says the build did not go through
node --test 'tests/web/*.test.mjs'           # the browser code (quote the glob: node reads a bare directory as a file)
.venv/bin/python -m pytest tests/python      # the pipeline (pip install -r requirements-dev.txt once)
node evals/run.mjs                           # the matcher against the sample résumés; evals/README.md lists every runner
node tests/ui/serve.mjs                      # the site and its functions at http://localhost:8787 (reads .env; npm install once; the "site" entry of .claude/launch.json)
npm run test:ui                              # the UI harness: Playwright on a phone and a desktop, the @webkit tests in WebKit too (tests/README.md, "The UI harness")
```

CI (`.github/workflows/ci.yml`) runs both suites and the eval runners it lists on every pull request and on `main`.
Both suites finish in a few seconds and never touch the network.

A fresh machine:

```bash
git clone git@github.com:wfkhan97/product-role-atlas.git && cd product-role-atlas
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env                              # fill in what you need; each comment names the command that reads it
.venv/bin/python -m pipeline.store bootstrap      # the raw postings backlog, the sample résumés, the model caches
```

Without the keys every store command says so and exits 0, so a checkout without secrets still runs the tests and
the evals. `store push` creates the private `atlas-store` bucket in a project that has none; the other commands stop
with a message at a missing bucket. Links and files over 50 MB stay local.

## The pipeline

```bash
.venv/bin/python -m pipeline.backlog pull                   # the raw postings from the Supabase backlog -> data/raw/jobs*/ (always before extract or a scrape)
./run_all.sh [--refresh]                                    # product set: merge registry, scrape, extract, build graph, jobs_open, artifact; log in logs/
.venv/bin/python -m pipeline.company_directory publish      # the company directory -> web/data/companies.json (no network; `read sec`, `read <fund>` and `import` are in docs/MODULES.md)
.venv/bin/python -m pipeline.scrape --roles mba --refresh   # the MBA backlog (hours; --ats workday or --only "Name" narrows; --reread-days 0 reads every text again)
.venv/bin/python -m pipeline.extract --roles mba            # tag the postings -> data/processed/jobs_mba.json.gz (about 20 minutes)
.venv/bin/python -m pipeline.build_graph --roles mba        # the graph -> web/data/graph_mba.json + graph_mba/<role>.json
.venv/bin/python -m pipeline.jobs_open                      # every open US posting of the three sets -> web/data/jobs_open.json + jobs_meta.json
.venv/bin/python -m pipeline.unread_employers --roles mba   # the employers we cannot read now (no read in 14 days, no open posting of the set; not a board pipeline.resolve found gone, not one never read) -> web/data/unread_employers_mba.json (product: unread_employers.json, tech: _tech); after jobs_open
.venv/bin/python -m pipeline.scrape --roles tech --count-only counts.json   # the tech set: what its sampling would keep, nothing written
.venv/bin/python -m pipeline.scrape --roles mba --failing   # only the employers whose health record is failing (needs the database; with --only, both)
.venv/bin/python -m pipeline.health status --roles mba      # the employer_health table: employers by last outcome, the failing ones (export --out FILE writes it)
.venv/bin/python -m pipeline.resolve --roles mba --from-health   # where failing boards went -> data/processed/board_proposals_mba.json (--only "Name" ... picks by hand)
.venv/bin/python evals/run_pipeline.py [--roles tech]       # titles, levels, countries, golden postings, graph integrity
.venv/bin/python -m pipeline.catalog_export                 # the Spring 2027 catalog -> web/data/catalog/cornell_tech.json
.venv/bin/python -m pipeline.catalog_export --campus ithaca # Johnson's graduate classes in Ithaca, from the newest roster snapshot -> ithaca.json
node pipeline/catalog_tags.mjs                              # skill tags per class, every campus exported here -> <campus>_tags.json (rerun after a taxonomy change)
.venv/bin/python -m pipeline.funnel --from 2026-11-01       # screens reached, calls to action, returns, visible time, feedback counts
.venv/bin/python -m pipeline.experiments.postings_read status   # the model read of the backlog: batches and spend (cache in data/experiments/postings_read/)
.venv/bin/python -m pipeline.standards verify               # the standards index: fetch every source, flag what a person must re-read (about 15 minutes; --no-fetch for the date rules alone)
node pipeline/standards_publish.mjs                         # after a change to the standards index: the copy the quest writer reads (web/data/standards.json)
.venv/bin/python -m pipeline.skill_sentences --publish      # one plain sentence per skill -> web/data/skill_sentences.json (--all asks the model for what is not saved; ANTHROPIC_API_KEY)
node pipeline/example_projects.mjs --publish                # one example project per role -> web/data/example_projects.json (--all asks the model for what is not saved)
node evals/quests_judged.mjs --reuse --baseline            # the judged project eval from its saved answers -> evals/quests_judged_baseline.md (pull caches first)
.venv/bin/python -m pipeline.runs --last 20                 # the last recorded runs of every stage
```

Three stages per role set (`--roles product|mba|tech`): `scrape` (one adapter per ATS, cached per employer),
`extract` (title rules, cleaning, dedupe, skill tagging), `build_graph` (shares, levels, the role files). The days the
scrape stamps and the build writes are UTC, and a local `build_graph` with Python 3.12 gives the bytes Actions commits. The raw
files are a backlog: a refresh merges and never drops a posting (`CLAUDE.md`). The apprentice map generator is
`pipeline/apprentice/` (its own README); the skill depth and taxonomy tooling are in `docs/MODULES.md`. A model read
of every posting (skills with required or nice-to-have, years, degree, audience, sponsorship, start date, remote,
level) sits in `data/experiments/postings_read/` as a cache no stage reads yet (`pipeline/experiments/postings_read.py`;
PLAN.md, "A model read of the backlog"). Two files a model wrote, `web/data/skill_sentences.json` and
`web/data/example_projects.json`, wait for a person's read (`reviewed: null`) and no screen reads them yet
(`docs/MODULES.md`, "Model-written libraries").

### Scheduled jobs

Each refresh's scrape jobs run on the four self-hosted runners of the Mac mini for the families named in the
repository variable `REFRESH_SELF_HOSTED` (every family but `icims` now), and on GitHub-hosted runners for the rest;
the build job runs on GitHub's (`docs/SELF_HOSTED_RUNNER.md`). It pulls the backlog, scrapes,
pushes each file back as it is written, re-extracts, rebuilds the graph, runs the checks and opens a `data/` pull
request, which it merges itself when the pipeline evals and the blocking checks pass (a failing run leaves a draft;
the repository variable `REFRESH_AUTO_MERGE=off` leaves every pull request open). The editorial checks (the taxonomy
eval and the class picker eval: whether hand-written content still fits the postings) are reported in the pull request
and never hold it; a failure puts "editorial checks to fix" in the title and fails CI on `main` until it is fixed
(the refresh starts `ci.yml` on `main` after its merge). Meanwhile a pull request fails an editorial check only when
the check passes on its base branch (`evals/editorial_ci.sh`); a failure the base shares is a warning in the run.

Each build job runs `pipeline.refresh_stats --roles <set>` after the extract (`continue-on-error`). It writes
`data/processed/refresh_health_<set>.json`, which the data pull request carries: the share of the set verified in the
last 7 days. Employers: the registry employers with an adapter that the `employer_health` table shows read in full,
or read to our own page cap, in the last 7 days (this run's summaries when the table cannot be read). Open postings:
the open postings extract keeps that were seen in the last 7 days before their folder's reference day (extract writes
the counts to `data/processed/freshness<suffix>.json`). The file also keeps the shares of the last merged refresh.
The pull request's first line gives both shares, the split of the employers, and the change from the last merged
refresh. The title gives them too:

- `MBA refresh of <date>: 79% of employers, 69% of open postings verified in 7 days`, then ` (selective)` for a run
  with `only` or `failing`, then ` (editorial checks to fix)` when an editorial check failed.
- `MBA refresh of <date>: BELOW FLOOR, …` when a share is under its floor (`FLOOR_EMPLOYERS` 60%, `FLOOR_POSTINGS`
  50%, in `pipeline/refresh_report.py`).
- `MBA refresh of <date> (evals failed: do not merge)` for the draft, as before.
- `MBA refresh of <date>` with the same suffixes when the stats step failed (`pipeline.refresh_report title`).

Below the headline, the body gives the open postings that expiry hid (MBA, tech; for the product set, would hide), the run, the families that did not
finish, a table by family (employers, read in full, to our page cap, read in part, not read, fetched, open, new,
closed), the employers not read and read in part by kind, the employers read to our page cap (collapsed), the boards
that moved, and the checks. It is cut to GitHub's 65,536 characters, the longest lists first.

| Workflow | When | Variable |
|---|---|---|
| `refresh-mba.yml` | Saturday 12:00 New York (17:00 UTC; 13:00 New York in summer) | `REFRESH_MBA_SCHEDULE=on` |
| `refresh-product.yml` | Monday 17:00 New York (22:00 UTC; 18:00 in summer) | `REFRESH_PRODUCT_SCHEDULE=on` |
| `refresh-tech.yml` | Wednesday 17:00 New York (22:00 UTC; 18:00 in summer) | `REFRESH_TECH_SCHEDULE=on` |
| `verify-standards.yml` | the 3rd of the month, 09:23 UTC | |
| `refresh-directory.yml` | the first Thursday of the month, 11:41 UTC: the SEC, a16z, Index and Khosla read, merged and published; merges its own pull request when its checks pass and `REFRESH_DIRECTORY_AUTO_MERGE=on` (it is; owner, 2026-12-08), else a draft; needs the secret `SEC_USER_AGENT` | `REFRESH_DIRECTORY_SCHEDULE=on` |
| `ci.yml` | every pull request and push to `main`; started on `main` by a refresh after its merge | |

By hand: `gh workflow run refresh-mba.yml [-f ats=workday] [-f only="Accenture"] [-f failing=true] [-f dry_run=true]`. A dispatch of
`refresh-tech.yml` is a count by default (`count_only` defaults to true: no detail fetch, nothing written, no pull
request); a real tech refresh by hand needs `-f count_only=false`. A family named in `REFRESH_SELF_HOSTED` runs on
the Mac; taking it out of the variable sends it back to GitHub's runners at the next run (the hosted line is kept in
each workflow as the backup).

No job of a refresh waits on a runner that is not there. A `probe` job asks the Mac's labels for one trivial step;
when no runner takes it in 3 minutes, every family of the run uses its GitHub-hosted line, with a warning in the run
and a line in the pull request. Each family has a budget (`minutes` on its line of the workflow: twice its longest
recent run, rounded up to 15, never under 30); its scrape runs with `pipeline.scrape --budget-minutes`, and its job
stops 15 minutes after the budget. `-f budget_minutes=N` gives every family of a dispatch the same budget (a small one
tests the path). A `settle` job waits for the scrape jobs and ends when all are done, when one is still queued and no
scrape job has started or ended for 30 minutes, or at 345 minutes (`pipeline/refresh_wait.py`). The build needs
`settle`, not the scrape jobs, so it goes ahead without a family that did not finish, and the pull request names that
family above the table: "ran out of time after N min: X of Y employers not read", "did not run: no runner took the
job", or the job failed or stopped. An employer not read keeps its file as it was; nothing of it is closed. The build
checks out the branch's head, not the commit the run started on. A dated snapshot that fails is a line in the pull
request, never a stop. A last `close` job cancels the run when a job is still queued, so the run does not hold the
workflow's concurrency group for a day. `pipeline/refresh_report.py` writes the summaries and the pull request's body and title.

Every employer a scrape tries gets one outcome: `full`, `partial` or `not_read`, with a kind (`ok`, `page_cap`,
`front_end`, `few_came_back`, `listing_error`, `moved`, `dns`, `timeout`, `server_error`, `refused`, `out_of_time`,
`other`) and a short note (`pipeline/health.py`, `classify`). A scrape with the database on records them at its end in
the `employer_health` table, one row per role set and employer with counters the database computes (`misses`: attempts
in a row that read nothing; `partial_runs`: partial attempts in a row); `--no-db`, `--count-only` and `--batch` record
nothing, and a scrape before the table exists logs one line and goes on. `--outcomes FILE` writes them as JSON; the
workflows pass that file to the family's summary, and the pull request lists the employers not read and read in part,
by kind (a count and the first fifteen names). `pipeline.scrape --failing [N]` reads only the employers with `misses >= N` (default 1),
or a partial run of kind `listing_error` or `few_came_back` `partial_runs >= N` times in a row; with `--only`, the union.
It composes with `--ats` and `--shard` and implies `--refresh`. Without the database it stops with one line.

The build job runs `pipeline.resolve --from-health` (10 minutes, `continue-on-error`) after the backlog pull. It looks
for the employers whose last kind is `moved` or `dns` (one miss) or `timeout`, `server_error` or `other` (three misses
in a row), never `refused` or `out_of_time`: first the old board's own address with its redirects, then up to eight
pages of the employer's own website. A board it finds is checked with one listing request and the role set's title
filter, and must be tied to the employer (the old board's redirect, or a page of the employer's own site; a Greenhouse
board's name must match). It writes `data/processed/board_proposals_<roles>.json` (proposals, and the employers that
need research with what was tried) and changes no registry: a person applies a proposal in the source registry file.
The pull request lists both. An employer that moved boards in the registry has its old board's open postings closed on
the first complete fetch from the new one (`pipeline.scrape.merge`). The pull request also carries the extract's
expiry line: open postings not seen for more than 14 days before the newest `scraped_at` of their folder
(`pipeline/extract.py`, `EXPIRE_OPEN`, on). The MBA and tech sets keep them with `open: false` and `expired: true`: off
the site's open lists and counts, still in every share and statistic. The product set keeps and shows them, counted
only (`EXPIRE_DROP_PRODUCT`, off).

A dispatch with `only` or `failing` is selective: no dated snapshot, and "(selective)" in the title of its pull
request. `gh workflow run refresh-mba.yml -f only="Kearney, Cursor"` reads two employers;
`gh workflow run refresh-mba.yml -f failing=true` reads what failed last time. A dispatch from another branch than
`main` (`--ref <branch>`) scrapes, records health and builds as any other, and opens no pull request: its body goes
to the build job's summary.

The plan job starts a scrape job only for a family (or a Workday shard) with an employer to fetch in this run
(`pipeline/refresh_plan.py`): a family with no employer in the registry is left out of every run (`yello` since
Kearney moved to Workday), and a selective run leaves out every family with no named or failing employer, in one line
of the plan's log. `-f only="Kearney"` starts one job, `workday 2 of 2`. When `failing` cannot read the health table,
every family with an employer runs, with a warning. When no family is left, no scrape job and no build run, and
`settle` ends at once with the notice "nothing to fetch: no employer matched". `pipeline.scrape --list-families`
prints the counts by hand (`--only`, `--failing`, `--ats`, `--shards workday=2`).

A scrape job stops asking a site that refuses
its address after 50 requests and leaves that site's employers as they were. On any runner, a board that answers with
its front's challenge page is left alone after that one request and the other boards are read; an employer listed in
`data/raw/workday_fronts.json` (Phenom and Eightfold careers sites, or any site whose sitemap lists its jobs) is then read from its own careers site, and
one with none, or whose careers site fails, from the board's published `siteMap.xml` (at most 100 job pages; a
challenge on any of them ends the host for the run). Both add and refresh postings and close none, and the file's
`partial` says which was read. `pipeline.scrape --no-sitemap` skips the sitemap, `--no-fallback` both. Every stage run writes
one row to the `runs` table (`pipeline/log.py`, `PIPELINE_RUNS=off` turns it off).

`verify-standards.yml` is not a refresh: it runs `pipeline.standards verify` and the standards eval, and opens an
issue listing the sources of `pipeline/standards.json` a person must re-read (unreachable, changed, read more than
12 months ago, programs not re-read since 1 August). It reads no secret, commits nothing and merges nothing.

## Hosting

The site is the `web/` folder as it is: relative paths, a hash router, and nothing to build before it runs (a local
copy or any static host serves it unchanged). The host is the Vercel project `gradbuddy-atlas` (team `wk332`), root
directory `web`, framework "Other". Its one build step is `web/vercel.json`'s `buildCommand`, `node build_stamp.mjs`
(with `outputDirectory` ".", or the host looks for a `public/` folder once a build command exists):
with `ASSET_STAMP_ENABLED` on (it is) it stamps a hash of each script, stylesheet and data file into the address the page
asks for it at, and `vercel.json` lets the browser keep a stamped address for a year; off, it does nothing. Production is
https://gradbuddy.dev (the domain is registered and its DNS hosted at Vercel; `www` redirects to it), and
https://gradbuddy-atlas.vercel.app answers 308 to it with the path and query kept, `/api/*` included (`vercel.json`'s one
redirect, scoped to that host, so previews and the domain are untouched). What a browser kept under the old host
(`localStorage`: projects, hearts, résumé, theme) stays there; the owner accepts that. Production deploys from `main`; every pull request gets a preview URL behind Vercel's sign-in.
`web/data/local/` (gitignored) is never hosted.

Eight serverless functions ride along under `web/api/` (`company.js` only as a health line; `/api/open` runs it), bundled with the data files `web/vercel.json` names (and
each given its time limit there):

| Function | What it does | Needs | Health |
|---|---|---|---|
| `infer.js` (`POST /api/infer`) | Sends a résumé's text once to Claude Haiku 5.5 for the skills it shows without naming them. Stores nothing. With `ACCOUNTS_ENABLED` on, 401 without a session's bearer token. | `ANTHROPIC_API_KEY` | `GET /api/infer` → `{ ok, key }` |
| `tree.js` (`POST /api/tree`) | Builds a signed-in person's map from their résumé and one to four roles of one field, no model, and writes `maps/<uid>/map.json`. Refuses to overwrite a map written by hand; a rebuild keeps the side projects picked. | `CATALOG_SERVICE_ROLE_KEY` (a new-style `sb_secret_` key goes in `apikey` alone) | `GET /api/tree` → `{ ok, key, storage }` |
| `open.js` (`POST /api/open`) | Behind `OPEN_QUESTS_ENABLED` and `OPEN_TREE_ENABLED`, no session. Each switch of 2026-12-06 it reads from `config.js` adds one part and, off or unused, leaves the request of before: `target.companies` (`OPEN_COMPANIES_ENABLED`), `role_label` (`OPEN_ROLE_LABEL_ENABLED`, a `<role_name>` block), the company lookup for a target with `n` 0 (`COMPANY_LOOKUP_ENABLED`, `company.js`, a `<company_facts>` block) and mode `adjust` (`OPEN_ADJUST_ENABLED`: the cards, the index of one and a sentence; one project back at that card's level, counted as a write; 404 off). Takes an email, the résumé text, one to four roles of one field (MBA ids, `product.<family>` or `tech.<family>`; its bundle holds the three sets), the flow's answers (`answers: { tech, tools, own_tools, try_new, places, own_places, portfolio }`, cleaned as `/api/quests` cleans them; a bare `tech` from an older page is still taken) and, for "None of these", `feedback` and `avoid`; the front door's `extras` (more about the person) and `target` (`{ company, n?, above? }`: the company aimed at, how many of its postings in reach were attached, a picked job above Senior); builds the map as `tree.js` does (nothing written; the kit's field is the map's, never the request's), asks Claude Opus 5.5 through `quests.js`'s `write` and returns the projects that pass its rules. Three daily counts under `open/` in the `maps` bucket cap it per email (4), per network address (8) and in all (150) (429 with the scope). With `ACCOUNTS_ENABLED` on: 401 without a session, the address from the session, and a count per person (`OPEN_QUESTS_USER_CAP`, default the email cap) beside the day's. Stores no project, résumé, feedback, email or address. A request refused before the write (every 4xx but 422, and 503) logs one line of its code and status alone (`{"fn":"open","refused":"text_too_long","status":413}`). 150 s at most; its call to the model stops at 140 s, and the browser waits 155 s (`OPEN_WRITE_MS`). | `ANTHROPIC_API_KEY`, `CATALOG_SERVICE_ROLE_KEY`; optional `OPEN_QUESTS_EMAIL_CAP`, `OPEN_QUESTS_IP_CAP`, `OPEN_QUESTS_DAILY_CAP`, `OPEN_QUESTS_USER_CAP` | `GET /api/open` says whether it is on, the key is set and the bucket opens |
| `quests.js` (`POST /api/quests`) | Behind `QUESTS_ENABLED`. `write`: asks Claude Opus 5.5 (effort medium, structured outputs, the server-side refusal fallback) for three portfolio projects (two beginner, one intermediate) from the person's map, résumé, extras and answers (and, for a rewrite, `feedback` and `avoid`), checks each in code, keeps them in `maps/<uid>/quests/pending.json`; five writes a day per person (`quests/count.json`). `pick`: adds one to the map as a card. Logs the usage and rule counts, never text. 90 s at most. | `ANTHROPIC_API_KEY`, `CATALOG_SERVICE_ROLE_KEY`; optional `QUESTS_MODEL`, `QUESTS_DAILY_CAP` | `GET /api/quests` → `{ ok, enabled, key, storage }` |
| `ask.js` (`POST /api/ask`) | Behind `ASK_ENABLED`, no session. Takes one sentence (200 characters at most) and the goal as words (`ctx: { role, company }`); asks Claude Haiku 5.5 once with a forced tool (four seconds at most) for a screen (`jobs`, `projects`, `people`, `classes`, `roles`, `about` or `none`) and its filters as words, and drops every value outside its lists; the browser turns the words into ids (`web/ask.js`). Two daily counts under `ask/` in the `maps` bucket cap it per network address (300) and in all (2,000) (429 with the scope). Stores and logs no sentence: the log line holds the screen, the slot names, the usage and the time. 10 s at most. | `ANTHROPIC_API_KEY`, `CATALOG_SERVICE_ROLE_KEY`; optional `ASK_MODEL`, `ASK_IP_CAP`, `ASK_DAILY_CAP` | `GET /api/ask` → `{ ok, enabled, key, storage }` |
| `company.js` (inside `/api/open`; `GET /api/company` is a health line, no POST) | Behind `COMPANY_LOOKUP_ENABLED`. For a target company with `n` 0, `/api/open` asks Claude Haiku 5.5 with the web search tool (`web_search_20250305`, two searches at most) for at most five plain facts (600 characters), checked line by line (no address, markup, first person, question or instruction-like line), cached for everyone under `open/company/` in the `maps` bucket (30 days, 3 for none found); the writer gets them as `<company_facts>`, labelled untrusted. 20 s for all at once; a failure or the time running out is no block and the write goes ahead. Logs counts only. | `ANTHROPIC_API_KEY`, `CATALOG_SERVICE_ROLE_KEY`; optional `COMPANY_MODEL` | `GET /api/company` → `{ ok, enabled, key, storage }` |
| `link.js` (`POST /api/link`) | Behind `LINK_READER_ENABLED`, no session. Takes one address (`{ url }`) and reads that one public page server-side for "More about you": http(s) on port 80 or 443 only, no credentials, no local names; the host resolved and every address checked public (private, loopback, link-local and the metadata address, IPv4-mapped IPv6 as its IPv4, the tunnel prefixes) before a connection, the socket pinned to the checked address, every check again on each of at most 3 redirects; 8 s, 1 MB read, text/html or text/plain only. Answers `{ ok: true, title, text, cut }` (plain text, 6,000 characters at most) or `{ ok: false, reason }` (a page with fewer than 40 words, such as a sign-in wall, is no page). Two daily counts under `link/` in the `maps` bucket cap it per network address (300) and in all (2,000) (429 with the scope). Stores nothing; the log line holds no address and no word. 15 s at most. | `CATALOG_SERVICE_ROLE_KEY`; optional `LINK_IP_CAP`, `LINK_DAILY_CAP` | `GET /api/link` → `{ ok, enabled, storage }` |
| `shot.js` (`POST /api/shot`) | Behind `EXTRAS_IMAGE_ENABLED`, no session. Takes one JPEG as base64 (`{ image }`, the bytes starting FF D8 FF, 2 MB body at most; no file name); asks Claude Haiku 5.5 once (effort low, twenty seconds at most) to write out the image's text in reading order, or `none`; answers `{ text }` (control characters stripped, 4,000 characters at most) or `{ none: true }`; a refusal or a cut answer with no text is 502. Two daily counts under `shot/` in the `maps` bucket cap it per network address (300, a room behind one network) and in all (2,000, about $1 a day) (429 with the scope). Stores nothing and logs no image, size, name or text: the log line holds the model, the stop reason, the usage, the time, the character count, whether it was none and whether a long answer was cut at `max_tokens` (8,192; the cut text is still returned). 30 s at most. | `ANTHROPIC_API_KEY`, `CATALOG_SERVICE_ROLE_KEY`; optional `SHOT_MODEL`, `SHOT_IP_CAP`, `SHOT_DAILY_CAP` | `GET /api/shot` → `{ ok, enabled, key, storage }` |

A function's cap is tested with writes sent one after another, never at once: each count is read and then written,
so requests at the same instant can pass a cap together.

The local python server has no `/api`, so a local run reads the patterns alone and the tree form says the build
did not go through.

## Data and secrets

Two Supabase projects. **GradBuddy** (`joanndudsiqrfoemwogm`) holds the pipeline's state: the raw postings backlog
(`backlog_files`, `postings`), the `atlas-store` bucket (stores `evals`, `caches`, `logs`), the `runs` table and the
`employer_health` table (`pipeline/sql/2026-12-20_employer_health.sql`).
**gradbuddy-catalog** (`qqkzbzwmpkrmlicoxijy`) is what the site talks to: the class catalog, `events`, `waitlist`,
`feedback`, `ask_log`, `rewrite_log`, `identity_link` (and the owner's view `owner_reports.activity_people`), the sign-in's users, `profiles`, `hearts`, `reads`, and the private `maps` bucket. Its migrations are
`pipeline/sql/*.sql`, applied through the Supabase connector or the SQL editor, never by a browser.

| Path git ignores | Where its contents live | Fetch |
|---|---|---|
| `.env` | The owner's password manager; each repository's Actions secrets for the jobs. | `cp .env.example .env`, fill in by hand |
| `data/raw/jobs*/` | The backlog tables, plus dated snapshots in the `backlog` bucket. | `pipeline.backlog pull [--roles mba]` |
| `evals/resumes/external/`, `evals/resumes/private/` | `atlas-store`, store `evals` (published samples; real résumés). | `pipeline.store pull evals` |
| `data/experiments/` (except `scratch/`, `_trash/`) | `atlas-store`, store `caches` (model answers that cost money). | `pipeline.store pull caches` |
| `logs/` | `atlas-store`, store `logs`. | `pipeline.store pull logs` |
| `data/apprentice/students/` | Nowhere: one folder per real student, this machine only. | |
| `data/experiments/scratch/`, `_trash/` | Nowhere: interim work, swept by `./sweep_scratch.sh --go`. | |

`.env.example` names every key a command needs and the command that needs it. Values live in three places: the
owner's password manager (copied into `.env` by hand), each repository's GitHub Actions secrets (the jobs), and the
Vercel project's environment (`ANTHROPIC_API_KEY`, `CATALOG_SERVICE_ROLE_KEY`, for the functions; the optional
`INFER_MODEL`, `INFER_PROVIDER`, `QUESTS_MODEL`, `QUESTS_DAILY_CAP`, the four `OPEN_QUESTS_*_CAP`, `ASK_MODEL`,
`ASK_IP_CAP`, `ASK_DAILY_CAP`, `SHOT_MODEL`, `SHOT_IP_CAP`, `SHOT_DAILY_CAP`, `COMPANY_MODEL`, `LINK_IP_CAP` and
`LINK_DAILY_CAP`). Never in a
commit, a doc, a log (`pipeline/log.py` masks them) or a chat. `push` never deletes a remote file; `pull` never
overwrites a newer local one.

## Layout

| Folder | What is in it |
|---|---|
| `pipeline/` | The stages, the role sets (`roles.py`, `roles_mba.py`, `roles_tech.py`), the taxonomy (`taxonomy.json`, `evidence.json`, `fields.json`, `tax.py`), the depth (`depth/`, `depth_gen.py`, `build_steps.py`, `depth_publish.py`), the standards index (`standards.json`, `standards.py`), the stores (`backlog.py`, `store.py`), the adapters (`adapters/`), the catalog export, the funnel, the apprentice generator (`apprentice/`), the migrations (`sql/`), taxonomy tooling (`experiments/`). |
| `web/` | The site. `index.html` is the shell (`fly.html`, the paper-plane page at `/fly`, `workshop.html`, the workshop's attendee guide at `/workshop`, and `portfolio.html`, the AI Society's portfolio guide at `/portfolio`, stand apart; after a change to the guide, `node tests/ui/workshop_pdf.mjs` prints `workshop.pdf` again); `app.js` the screens; one module per concern (table above); `data/` the published graphs, bands, catalog and jobs files; `api/` the functions; `tokens/` the design tokens; `ui.js` the shared components, one rule set each in `style.css` (no component library: `docs/MODULES.md`). |
| `data/` | `registry.json` (every employer's ATS config, merged from `raw/registry_*.json`, and the company directory's companies with no board), `raw/` (the Fortune list, funds, portfolios, employer lists, `directory/` with one file per directory source; the postings backlog is not in git), `processed/` (the tagged postings). |
| `evals/` | Every eval runner, the expectation files and the committed baselines (`evals/README.md`); `package.json` holds the runners' own dependencies (`npm install` in `evals/`). |
| `tests/` | Unit tests, web and python, and the UI harness in `tests/ui/` (`tests/README.md`). |
| `games/` | The rules of each game, one README per game (`games/README.md`). |
| `docs/` | The module reference, the GradBuddy contract, the self-hosted runners. |
| `.github/workflows/` | CI, the three refresh jobs, the monthly company directory refresh and the monthly check of the standards index. |
| `.claude/` | `launch.json` (the preview servers) and `skills/apprentice-map/` (the skill that runs one student through the generator). |

## Writing and scratch

What lasts goes in the documents named at the top. Interim work (plans under review, mockups, audits, scratch
scripts) lives in `data/experiments/scratch/<topic>/` or the session scratchpad and is swept with
`./sweep_scratch.sh --go` when the thread ends. The rule is in `CLAUDE.md`.
