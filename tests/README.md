# Tests

Fast checks of single functions: stated inputs, stated outputs. No server, no network, no new dependencies. Both
suites run in a few seconds and in CI on every pull request (`.github/workflows/ci.yml`, with the eval runners after
them).

```sh
node --test 'tests/web/*.test.mjs'         # the browser side (web/*.js), node's built-in runner; quote the glob
.venv/bin/python -m pytest tests/python    # the pipeline; pytest comes from requirements-dev.txt
```

`tests/python/conftest.py` puts the repository root on `sys.path`, so `pytest tests/python` works from any
directory. `tests/web/_load.mjs` holds the paths and a node `Atlas` over `web/data/`.

## Rules

- A test is added for every bug fixed, and it fails before the fix.
- A rule the code breaks but that is not fixed in the same change is a `todo` test (node: `test(name, { todo:
  "finding: ..." }, fn)`) or `pytest.mark.xfail(strict=True, reason="finding: ...")`: it fails the suite the day the
  finding is fixed without the mark being removed. The matcher (`web/match.js`) changes only with its eval baseline
  (`CLAUDE.md`), so its findings wait this way.
- Each test names the behaviour it protects in plain words. Small inline fixtures state the case; real data files
  from `web/data/` only where the rule is about the data. No number copied from today's output without saying why it
  is right.
- `tests/fixtures/apprentice/pmm-nyc/` is the one file fixture: a frozen apprentice map of a fictional person against
  a real posting (`map.json`, `grounding.json`, `profile.md`, `posting.md`, `intake.md`, the four `research/` files
  the map names). The map, tree, quests, open and apprentice tests and four UI specs read it; `check.mjs` is run on
  it by path. It is input for tests, not a current example: it is not regrounded when the atlas is refreshed.
- Tests never reach the network: `requests.post` and the adapters' session are monkeypatched; secrets are sentinels
  and the logging tests assert no sentinel reaches a log line.
- Scratch tests written while debugging go under `data/experiments/scratch/<topic>/`, not here.
- Tests check one function; evals (`evals/README.md`) run the whole pipeline or matcher on real data against
  baselines. A data refresh moves eval numbers; it must not move a test.

## The Python tests

| File | Covers |
|---|---|
| `test_extract.py` | The cleaner, `norm`, `years_required`, context fixes against the real taxonomy. |
| `test_geo.py` | Both country readers. |
| `test_roles.py`, `test_roles_mba.py`, `test_roles_tech.py` | Pointed titles per role set (the labelled sets are the evals). |
| `test_taxonomy.py` | `tax.validate`: kinds, evidence entries, field entries; the sets never read each other's wording. |
| `test_sponsorship.py` | The visa-sponsorship reader. |
| `test_scrape_merge.py`, `test_scrape_incomplete.py`, `test_scrape_sampling.py` | The backlog rules of `CLAUDE.md`, an incomplete fetch, the tech set's sampling. |
| `test_adapters_common.py` | `strip_html`, the retry loop with a fake session. |
| `test_processed.py` | The gzip switch. |
| `test_build_graph.py` | Share arithmetic; the posting-date reader. |
| `test_jobs_open.py` | The flag bits of a Find jobs row: one per set, the tech set's new-graduate mark, the title's graduate mark (each title form, the titles it must not mark) and the start year. |
| `test_depth_gen.py` | The model call with `requests.post` replaced; the key never reaches a log line. |
| `test_log.py`, `test_runs.py` | Masking; the run recorder's row. |
| `test_backlog.py`, `test_store.py` | The round trip of a raw file; the `atlas-store` rules on a dict bucket. |
| `test_funnel.py` | The funnel's pure parts: drop-off, calls to action, the guide's tips by screen, returns, visible time, feedback counts. |
| `test_map_publish.py` | The map publish against a fake client. |
| `test_standards.py` | The standards index: the date rules, the outcome of one fetch, the hash and the sketch that stand for a read, `verify` writing only its check fields, no quotation in the tracked file. No network. |
| `test_workday_walk.py` | The Workday adapter's walk of a small board: which boards are walked and which searched, an incomplete walk, the sampling set keeping its searches. |

## The web tests

Browser scripts load in node the way the evals load them: each exports itself when `module` exists;
`skillmap.js` needs the stub `window` in its test.

| File | Covers |
|---|---|
| `routes.test.mjs`, `door.test.mjs`, `doors.test.mjs`, `intake.test.mjs`, `launcher.test.mjs`, `pick.test.mjs`, `rolesearch.test.mjs`, `role_filters.test.mjs`, `network.test.mjs`, `jobs.test.mjs`, `field_chart.test.mjs`, `skillmap.test.mjs` | The pure parts of the screens. |
| `jobs_first.test.mjs` | Jobs first (the flag shipped off): `#/job/<id>` parses as the job page only with the flag on (home otherwise), its crumbs under Browse jobs, `Jobs.pageHref`, the top bar of three (`Routes.JobsFirst.bar`), the fit split on a job's skills (`JobsFirst.split`), and the words (no durations, "Find projects", the strict visa flag). |
| `jobs_worker.test.mjs` | Find jobs off the main thread: the store with and without the tech set, `Jobs.answer` against the screen's old pipeline step by step on the real file, the three messages (`Jobs.host`), the stale rule and the fallback (`Jobs.client`), `web/jobs_worker.js` run in a vm, and that `app.js` runs no search of its own. |
| `jobs_track.test.mjs` | Find jobs' marks (the flag shipped off): the key (`Jobs.jobKey`) the same across two refresh files where the postings are renumbered, moved and re-prefixed and their URLs changed as a refresh changes them, a changed requisition a new key, no URL no key; the ATS ids and the normalised URL; the real file (every row keyed, no two postings on one key); marks kept on one file holding on the next; New at its day boundary and on a first visit; All, Not seen and Applied before the fold; `nNew`, `nApplied` over the whole list; `Jobs.answer` with marks on the page's path and across a structured-clone worker stand-in, the marks sent once and again on a fallback; `State.loadMarks` paged, `saveMarks` one column per write with `columns=` naming exactly the row's keys, the visit, Forget asking the two tables only with the flag; the migration's shape; the hooks in `app.js` (unsent marks follow the dirty list at sign-out, are dropped for another uid, put back by a failed Forget). |
| `atlas.test.mjs`, `match.test.mjs`, `evidence_text.test.mjs`, `infer.test.mjs` | The data layer, the matcher, the sentences, the model read's merge and the function's validation. |
| `ui.test.mjs` | The shared components (`web/ui.js`): what each helper returns, the script order and the theme set before the stylesheet in `index.html`, and `style.css` holding one rule set per component (no per-screen button size, no literal shadow, no bare `.sp`); no fixed `style` attribute in a screen's script. |
| `tokens.test.mjs` | Every drawn token pair in `web/tokens/colors.css` (and the `style.css` overrides) holds 4.5:1 in both themes, `--input` 3:1; the light blocks agree. |
| `index_preload.test.mjs` | The preload hints in `web/index.html`: each is the address the stylesheet or the script asks for, and the only data files hinted are the two small ones. |
| `build_stamp.test.mjs` | The stamp on a copy of `web/`: every tag, stylesheet import and data file carries the hash of its bytes; a changed file gets a new address and an unchanged one keeps its own; the switch, the script order and `vercel.json`'s rule. |
| `keyboard.test.mjs`, `resume_return.test.mjs`, `fit_course.test.mjs` | The pure parts of the usability fixes: the drop zone's, the heart's and the view buttons' names; the résumé step's way back (`You.back`, `resumeHref`, `after`); the rail's and the fit screen's counts (`FitCounts`), the course screen's count (`CourseCore`), the first game card, the skill card's role count. |
| `guide.test.mjs` | The guide: the step table against the copy and the routes, the steps a state gets, the due rule, the seen-state with bad values, the cta ids, the run, the card's place (never over its target or the top bar when a side has room; a capped height when only a smaller card fits; the bottom right corner for a target as big as the window); the script order, the flag a plain boolean in `config.js`, the one hook in `app.js`. |
| `copy.test.mjs`, `assets.test.mjs` | Every string against the writing rule; every script `index.html` names exists. |
| `catalog_files.test.mjs`, `classes.test.mjs` | The two public catalog files and their hashes; the class picker's functions. |
| `capture.test.mjs`, `feedback.test.mjs`, `state.test.mjs`, `journey_ctas.test.mjs` | Capture's rows and the heartbeat; the feedback rule and row; the saved state's requests; the hearts and the fit screen's "See how your skills compare" (only with the skill tree on); the open flow's cta ids (`open_pick`, `open_none`, `open_download`). |
| `map_gate.test.mjs`, `map.test.mjs`, `tree.test.mjs`, `apprentice.test.mjs` | The sign-in and the route table; `MapModel` and the map's copy (the "Having trouble?" line the one owner exception to the duration rule); the tree function (the `product.` and `tech.` prefixes); the generator's pure part on the fixture map and six broken copies (no test spawns a script). |
| `preview.test.mjs` | The two no-model projects: the ranking, `also_serves`, the tree's own options for a role outside the standards file, no length of time in any option of the published file, the same answer twice on a real tree, the booking link, and the flag on with a form id while the quest flow stays off. |
| `open.test.mjs` | `/api/open`: both flags gate it and both are on in `web/config.js`; no keys, another origin and a bad request cost nothing; a write builds the map, asks with the generator's input and stores only three hashed counts under `open/`; the answers cleaned as `/api/quests` cleans them (a bare `tech` still taken, the field the map's); a rewrite's `feedback` and `avoid` reach the writer; a tech and an MBA map built through the handler; each cap answers 429 with its scope without asking the model (the fifth write of one email); the caps from the environment (4, 8, 150); 422 and 502; the hosting file bundles the three sets and `serve.mjs` serves it. |
| `open_flow.test.mjs` | The open flow's pure part (`Routes.OpenFlow`): the steps with the build quests on and off, the stored answers, what each step lacks, where a reload may land, the fit screen's role put first; the roles' type-ahead (the full label first, other fields left out, two roles of one label told apart); the field's kinds and places; the answers as the server cleans them; its words (projects for a portfolio, no "Build my tree"); the answers, `feedback` and `avoid` that `writeOpen` sends; `SKILL_TREE_ENABLED` shipped off, `SESSION_URL` the owner's calendar address and `LINKEDIN_URL` the owner's profile; `migrate` and `migrateTree` over every older shape of `open.flow` and `open.tree` (what is kept, what is reset and named); a held Next saying what it waits for. |
| `quests.test.mjs` | The project writer: the kit (every example with a name, an https `url`, `checked` and an allowed `free`; three kinds or more per field; places and hosts well formed), `cleanAnswers` and `cleanAsk`, the field's kinds, the allowed kinds, tools and places, the request (Opus 5.5, effort, no thinking key, a byte-identical prefix for two people, typed text that cannot open or close a block), the schema, each validator rule with a bad sample (`artifact_only`, the share dropped and never the project, `level_mix` noted, `avoided`), the retry, `stop_reason` before content, `cardOf` (level `side`, the project's level, the share, the tools with `free` and `url`, the place), `check.mjs` on the example with a side card, the daily cap, the function's statuses, its pending file without the feedback and its log line with no text. |
| `project_guide.test.mjs` | The project guide file: the sections in order, every value escaped, no request (no `src`, stylesheet link, import, `url()` or fetch), "Add it to your portfolio" for every host of the kit, no length of time or "mission" in its own words, the share part, a safe file name, its fixed words against the copy rule. |
| `accounts.test.mjs` | Accounts for everyone (the flag shipped off): `Gate.nextOf` over every route and against other sites, tokens and the sign-in; `rememberNext`; `verifyLink`'s request, a spent link and no request for a malformed hash; the link page calling verify only in its button's handler; the failed-email line and its log kind; `State.merge` over every item (a first sign-in and the cache); the new items' requests and bounds; `savePref`; Forget over every table; the migration's shape; `/api/open`'s 401 and per-person count (refund, day cap, off as before); `/api/infer`'s 401; the copy overlay. |
| `gameshell.test.mjs`, `know-the-role.test.mjs`, `guess-the-role.test.mjs`, `spot-the-real-ask.test.mjs`, `skill-path.test.mjs`, `wheres-the-demand.test.mjs` | The shell and the logic of five games (`climb-the-ladder.js` has no test file). |

## The UI harness

Playwright (a library that drives a real browser) checks the site as a visitor sees it. It lives in `tests/ui/` and
is not in CI: it needs a browser.

```sh
npm install && npx playwright install chromium webkit   # once
npm test                                         # the web tests above, the same command CI runs
npm run test:ui                                  # the UI specs, as a phone (390×844) and as a desktop (1280×800);
                                                 # the tests tagged @webkit also as a WebKit desktop (desktop-webkit)
npx playwright test -c tests/ui/playwright.config.mjs --project=desktop-webkit   # the WebKit ones alone
node tests/ui/serve.mjs                          # the server alone: http://localhost:8787, PORT overrides
```

`serve.mjs` serves `web/` (or the copy `WEB_ROOT` names, with an address that carries `?v=` kept for a year, as `vercel.json` says) as Vercel does: the static files and each of the four functions, `web/api/<name>.js` at
`/api/<name>` (`tree`, `infer`, `quests`, `open`). It reads `.env` first; `.claude/launch.json` names it `site`. Without `ANTHROPIC_API_KEY`, `POST /api/infer` answers 503 and the site reads
the patterns alone. Without `CATALOG_SERVICE_ROLE_KEY`, `GET /api/tree` says `key: false` and the tree form says the
build did not go through. `npm run test:ui` starts the server itself, or uses one already on the port.

| File | What it holds |
|---|---|
| `fixtures.mjs` | `test` with the `visitor` fixture; `gotoHash`, `waitForScreen`, `axe`; `accountsOff`: every page gets `config.js` with `ACCOUNTS_ENABLED` false, whatever the file holds, so a spec states the flag it tests (`accounts.spec.mjs` sets it on in the page; `stamped.spec.mjs` sets it off in its copy). |
| `playwright.config.mjs` | The server, the two Chromium viewports, the WebKit desktop (`desktop-webkit`) that runs only the tests whose name holds `@webkit` (a bug seen in Safari is checked in both engines; the rest of the suite is Chromium's), the output in `test-results/` (gitignored). |
| `smoke.spec.mjs` | Every state reaches home (a fresh visitor: the door), with no unexpected console error; the two health lines. |
| `door.spec.mjs` | The door's chrome passes the door as Skip does; the Tally door's own Skip; Find classes in the top bar right after the return; the step count; the product graph is asked for only after the files home waits on. |
| `first_paint.spec.mjs` | Every preloaded file is fetched once and none goes unused; the token styles still apply. |
| `stamped.spec.mjs` | A stamped copy served by its own `serve.mjs`: every script, stylesheet and data file is asked for with its stamp, the screens draw, and a second visit takes all of them from the browser's own copy. |
| `classes.spec.mjs` | Find classes and the campus gate: the rail's classes link, the line on home after a bounce, the lead and the dates, a résumé read with no role, focus across redraws, the detail panel, the gap names, the role list, the band tag's contrast, a professor from the Faculty tab. |
| `classes_campus.spec.mjs` | The campus read: a Cornell address picks Ithaca, Ithaca with no roster says so and offers Cornell Tech's under a line that says whose they are, the rail's line, and Ithaca's own roster with `ITHACA_ROSTER_ENABLED` on in the page. |
| `games.spec.mjs` | At 375×812 only: each of the six games played to its end by keys or taps; no screen wider than the phone, every control inside it; one answer button and one verdict. |
| `aim.spec.mjs` | "Roles you're aiming for" on Recommended for you: the role search's combobox keys and names, a role found by its postings' titles ("financial analyst" finds FP&A), chips kept as `you.aim` through a reload, the aimed role first in its group, three at most, no box without a résumé; `level_set` sent only with `LEVEL_EVENT_ENABLED` on; the open flow's roles step with no role search, a field and a chip, then the jobs box. |
| `recommended.spec.mjs` | Recommended for you (`#/skills`) with a résumé: ten roles in two groups, the résumé box above the tiles, the level chip guessed, changed and saved as `you.level`, the jobs list with the worker off and on, the no-résumé chip. |
| `phone.spec.mjs` | At 390×844 only: no route scrolls sideways; the rail and the Filters drawer inside the screen; the prep card and the first posting within one screen; the top bar in two rows; the skill map's labels; the game board; About you's summary fits. |
| `keyboard.spec.mjs` | Real key presses: "choose a file" on every drop zone, the posting panel's focus and Esc, the launcher's tiles, Networking's tabs, the feedback sheet's Tab; axe's link, name and contrast rules in both themes. |
| `resume.spec.mjs` | "Add your résumé" on Find jobs and Networking comes back to the same address; the question counts; the AI reader's line; Start over asks first. |
| `fit.spec.mjs` | The course screen's level and count; class links only for a campus address; the rail's count against the fit screen's; the links to the course screen and the game; the intake boxes; one count per thing across screens; the rail's résumé file name in its own case; the role page's first area open. |
| `jobs.spec.mjs` | Every card's facts line names a field; the Filters link shows on a phone only. |
| `jobs_worker.spec.mjs` | Find jobs on each path its search can take (the worker; the flag off; no `Worker`; the worker's script missing; the script throwing), the flag set in the page: the postings and the file's counts, a search, a sort and a filter against the pure functions, the field, role and location, the pager, the posting panel and a link that names a posting; which thread fetched the file. With a worker made slow: grey cards and `aria-busy` while an answer is on its way, a later search winning, a posting opened meanwhile staying open. The load failing. |
| `job_in_hand.spec.mjs` | A job carried by its link (`?job=&key=`, never its text): a card's Your fit opens the fit screen for that job (title, employer, its skills first and marked, the way back to its panel, a project link that carries it); a link to a posting the file does not hold says so and the fit is the role's; the project flow picks its role and takes the job as a sample job (its id in `open.flow`, never its words), kept over a reload and dropped by Remove; a job kept the old way (`open.job`) is forgotten. Home: no block with nothing kept; a résumé and saved roles draw it, each line a link; with the marks forced on (PostgREST stubbed) the jobs line counts applied and opened and no visit is written. |
| `jobs_first.spec.mjs` | Jobs first, the flag turned on in the page only: the top bar holds Browse jobs, Recommended for you and Classes (two without a roster) and home keeps the Projects and Who to meet cards; a card's link and the panel's first link open `#/job/<id>?key=`, which holds the facts, Your fit (the job's skills split), A project and Who to meet at the company and fits the width; each block leads to the fit screen with the job, the project flow with the job and Networking at the company; no résumé asks for one; a job the file does not hold says so; the role page holds the same block and its rail drops the two links the block holds; the guide's home tips run with three items; with the flag off `#/job/…` is home and the card keeps its fit link. `JF_SHOTS=<dir>` saves the job page per project. |
| `jobs_track.spec.mjs` | Find jobs' marks with `ACCOUNTS_ENABLED` and `JOBS_TRACK_ENABLED` forced on in the page and a session kept in localStorage, PostgREST stubbed (the person's rows merged as an upsert merges, paged), every other host refused; each test with the worker flag off and on: Open role on a card is Visited and asks "Did you apply?", Applied, Undo back to Visited, the panel opened is Seen and its own Open role, Did you apply? and Undo, one column per write, the marks read back after a reload; All, Not seen and Applied against `Jobs.answer`, in the link, Clear filters; New against a stored last visit, read once per page load and then written, the count line and "Listings updated"; the first visit with no New; Forget deleting both tables' rows; the panel's own link writing Visited with "Did you apply?" beside it. Then a write that fails kept and sent at the next load; an Applied unsent at sign-out kept with its uid and sent at the same person's next load, never shown to or sent for a second person; a Forget whose delete fails putting the unsent marks back; and with the flag off or accounts off: no mark, no line, no request. |
| `network.spec.mjs` | The Role box with no match; "Who to look for" from the listed employers; entry-level links for a recruiter; the level rows' names; one title a level with the rest under "more"; the Company box: "fintech" finds the Fintech sector, picked it lists its companies and preps one (keyboard, 390 px), a company name still finds the company; skill names mid-sentence; the role it opens on (@webkit): a saved role, the field last used in Find jobs or Explore careers, a field picked in About you, else no role with the Role box empty and one line asking, and the guide waiting for a role. |
| `open_state.spec.mjs` | @webkit, desktop: the open flow from each older shape of `open.flow` and `open.tree` (and broken ones) walked to the projects with `/api/open` stubbed; the line about removed answers only when something was reset; the version saved; a reload shows the line no more. |
| `chrome.spec.mjs` | The feedback box's email (empty, one press to use the address on file, checked on Send); the sign-in's rate-limit line and `next`, no sign-in line on the launcher; About's counts and one draw; the top bar's links, the theme button, the breadcrumbs. |
| `guide.spec.mjs` | The guide with the flag forced on in the page, and off for one case, whatever `config.js` holds: every screen's tips in the state the step table names, the phone sheet (the first tip at 390 px keeps the heading and its target above the sheet), Esc and focus, the cta rows caught; on Networking at 1190 px (@webkit), with and without a dialog height as Safari 26 sets it, each card as tall as its content, off its target and the top bar, inside the window. |
| `map.spec.mjs` | With `SKILL_TREE_ENABLED` on in the page, the map's two pages signed in with no real session: a made-up `maps.session` and every request to the Supabase project answered in the spec (the fixture map as the map, the feedback files in a dict). The now card, opening in place, Start, Mark shipped with a link, Skip and Undo, the tree with How you work and Tree · List, the old `?tab=tree`, the empty self-serve page; Build skills in the top bar for a session and not for a visitor, its crumbs, `#/skills` with no redirect, the sign-in with the page as `next`, the no-map form as the first step with the résumé on file; no "mission", "Wally", "World", clear or duration word. `MAP_SHOTS=1` saves screenshots under `data/experiments/scratch/map-redesign/shots/`. |
| `open_tree.spec.mjs` | The open form and tree with the flags on in the page only (`SKILL_TREE_ENABLED` among them) and no session: the steps at `#/map/find/<step>` (the fit screen's role first, focus on each question, a missing role, résumé, tech or email said beside Next, a field and its chip for the main role and its field's chips at once, other fields left out with a line, the posting folded under the sample jobs and kept), the projects above the tree, the waitlist row (`build`), no function called, the tree after a reload, `#/map/start` and `#/map/quests` coming back to it, `?build=1` reopening the form, Forget it, the booking card only with a form id, a role outside the standards file, no sign-in on the form, the launcher, home or the door while `#/signin` opens. The résumé step: one choice keeps it, a redraw during the read and after it never shows an empty zone, a short file keeps nothing and its line stays, the input is emptied so the same file can be chosen again. With the build quests on and `/api/open` stubbed: the six steps (c a radio group that moves on, the tools and share steps skipped or tapped), Back and a reload keeping step and answers, a step out of reach landing on the first unanswered one, the writing line and then the quests above the tree, the answers in the request and on the held tree, one opened on the Quests page, a Start kept across a reload with no second ask, the no-model projects at the cap, Try again after a failure. `OPEN_SHOTS=1` saves the screens. |
| `open_any_field.spec.mjs` | The open flow for a field whose work is files and for a code field (`/api/open` stubbed): FP&A gets "Do you use code in your work?" with what its hiring asks to see, the share step's PDF, LinkedIn and coffee-chat line and the optional website, and the Share part's file words; Product Manager keeps the words of before; both send the same answers. `OPEN_SHOTS=1` saves the screens under `data/experiments/scratch/open-any-field/shots/`. |
| `open_jobs.spec.mjs` | The roles step's sample jobs over the real `jobs_open.json` (what a test expects is worked out from the same file with `web/jobs.js`), `/api/open` stubbed: the combobox (role, `aria-expanded`, `aria-activedescendant`, arrow keys, Enter, Escape) over the picked role's open postings, with `JOBS_WORKER_ENABLED` off and on; the company row taking its newest; three at most and the box at rest; Remove; a reload reading the ids again; two roles grouped under their names; a role removed taking its jobs; a closed id dropped with a line; a job a link carries arriving picked; the request's `jobs` and `posting` and the saved tree. |
| `open_projects.spec.mjs` | The portfolio flow as it ships (`SKILL_TREE_ENABLED` off in the page, `/api/open` stubbed): the roles step (no search box: the main role by its field and a chip, more of its field by chip, other fields left out, Start over); the tools and share answers in the request, the old `accounts` address landing on `share`; the waiting state, then the three cards and Pick, the pick and its ticks kept through a reload; None of these sending the feedback and the titles shown, three new ones replacing them, a 429 saying today's limit; the download (the file's name, title and portfolio part); a failure showing the two no-model projects without Pick, Try again, the session line only with an address; a signed-in person getting the open flow with no map read; the cards as a snapping row with real buttons on a phone and three columns on a desktop. `OPEN_SHOTS=1` saves the screens under `data/experiments/scratch/open-projects/shots/`. |
| `accounts.spec.mjs` | With `ACCOUNTS_ENABLED` forced on in the page, GoTrue, PostgREST and `/api/*` stubbed (an account store per person in the spec; no email, no model call): every route without a session lands on the sign-in and a code sign-in comes back to it; the door, About and a bad `next`; a stored session kept offline and a refused refresh sent to the sign-in; the link page (no verify on load, one on the press, a spent link); the first sign-in's upload, the cache, sign-out clearing it, a second person seeing none, the account's copy on a new sign-in; a failed upload leaving the browser as it was; Forget's DELETE per table; the email-limit and sender-down line with one capture row; a refused heart and preference kept through reloads and sent once the account answers; a heart sent with a refreshed token; sign-out flushing first, or keeping an unsent change for the same person and never for another; the open flow signed in with no email step; a résumé dropped while signed in reaching `resumes`, and a second device showing it and the picked project without a reload. |
| `explore_levels.spec.mjs` | The level filter on a field's roles and the launcher's lists (`/api/*` answering 503): four labelled boxes in a fieldset in the field's one ladder's words, all checked with no résumé; on a mixed field and a search the shared words on the boxes and each card's own ladder (a banking associate reads Associate / VP, never Manager); a student's and a senior résumé's levels with the line that says so; a choice by keyboard kept in `account.prefs` over a reload and read by the launcher; Show all levels; a level that hides roles, the count line and the order; nothing checked and the way back; axe on the boxes and cards, no sideways scroll; with `ACCOUNTS_ENABLED` forced on and GoTrue and PostgREST stubbed, one `user_state` upsert carrying `prefs["explore.level"]`. |
| `quests.spec.mjs` | Start a side project with the flag and `SKILL_TREE_ENABLED` on in the page only, signed in as `map.spec.mjs` is, `/api/tree` and `/api/quests` stubbed with fixtures: a person with no map walks the six steps (hearted and typed roles of one field, the résumé's band, an extra file kept in the tab only, the answers kept through a reload), picks a project and lands on it opened as the now card with its steps and prompt; a map's Quests head and empty state offer it; the flag off draws no entry point and `#/map/start` lands on Quests. `MAP_SHOTS=1` saves the screens under `data/experiments/scratch/map-redesign/shots-flow/`. |

The `visitor` fixture gives a page in one state:

- `fresh()`: nothing stored. The page is on the door.
- `campus()`: the door passed with a `@cornell.edu` address. Find classes opens.
- `general()`: the door passed with a `@gmail.com` address. Three verbs.
- `signedIn()`: the session from `tests/ui/.session.json`. Without the file, the test skips.

The door is passed as the site passes it after the Tally form: the return `#/home?email=…&where=`. Home keeps the
answer in `door.email`, `door.where` and `door.seen` (localStorage). The fixture stubs every POST to the Supabase REST
API, so no funnel row, waitlist row or feedback row leaves the machine. Reads, sign-in and the third-party scripts
(Tally, cdnjs) go through. `axe(page, name)` runs the WCAG 2.1 A and AA rules and returns the violations; it never
fails a test. The count goes in the test's annotations.

With no `.session.json` the signed-in tests skip (`map.spec.mjs` needs none: it stubs the network). Capture one with
the six-digit code, not the magic link: a mail scanner such as Outlook's Safe Links opens the link first and spends
the token the code shares.

`serve.mjs` reads the shell's environment and `.env`. Where either holds `CATALOG_SERVICE_ROLE_KEY`, a signed-in tree
build on the local server writes to the production `maps` bucket: never submit the tree form locally.

To capture `.session.json` once (it holds a live token: the file is gitignored, never commit or paste it):

1. Run `node tests/ui/serve.mjs` and open `http://localhost:8787/#/signin` in a real browser.
2. Type the invited address and send the link. Open the link in the same browser.
3. The link lands on the site that Supabase allows as a redirect. When that is the live site and not localhost,
   copy the session from there: it is the same project.
4. In the browser console, run `copy(localStorage["maps.session"])`. Paste it into `tests/ui/.session.json`.

The session ends after about an hour. The site refreshes it while it runs, but the file keeps the old token: capture
it again when the signed-in tests fail at sign-in.

