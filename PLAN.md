# Product Job Graph — Plan

Goal: a Marble-style interactive map (withmarble.com/curriculum) of what product jobs actually
require, built from live postings, where a person can pick a job (or a job family + level), upload a
resume or a list of courses, and see how well they match and what the gaps are.

## Scope (v1)

Role families (product-related):
- Product Manager (APM, PM, Senior PM, Staff/Principal PM, Group PM, Director, VP/Head of Product, CPO)
- Technical Program Manager (TPM)
- Product Marketing Manager (PMM)
- Product Operations
- Product Analyst / Product Data
- Product Owner
- Suggested additions beyond the ask: Growth PM, Platform PM, AI/ML PM (tracked as specialisations,
  not separate families), and Product Designer as a future adjacent family.

Companies:
- Fortune 50 (2026 Fortune 500 ranks 1-50).
- An equal number of startups backed by a16z and Sequoia (portfolio lists scraped from a16z.com and
  sequoiacap.com; only companies with a public Greenhouse / Lever / Ashby / Workday board and >= 1 open
  product posting).

## Pipeline (`pipeline/`)

1. `registry` — one JSON row per company: ATS type + config (Workday tenant, Greenhouse board, ...).
   Built by probing each careers site (`data/raw/registry_*.json`, merged into `data/registry.json`).
2. `scrape.py` — adapters per ATS (greenhouse, lever, ashby, workday, eightfold, phenom, oracle_hcm,
   smartrecruiters, amazon, apple, google). Pulls every posting whose title matches the product-role
   regex, with the full description. Raw cache in `data/raw/jobs/<company>.json`.
3. `extract.py` — rule-based extraction (no LLM key available in this environment) against a curated
   taxonomy of ~170 PM skills/concepts (`pipeline/taxonomy.json`): craft, analytics, technical,
   domain, tools, leadership, credentials. Also pulls years-of-experience and degree requirements and
   classifies family / level / specialisation from the title. Output: `data/processed/jobs.json`.
4. `build_graph.py` — aggregates into `web/data/graph.json`: skill nodes (prevalence per family,
   level, company group), co-occurrence edges, level-progression deltas, and per-posting skill sets.

## Web app (`web/`)

Static site, no build step, published as an artifact and runnable locally. The first interface (v1 to v4: a
force graph with rails of filters and six views, the match flow in a modal) is described in the sections below for
the record; v9 replaced it with pages around the student's journeys.

## Filters (v3)

Role family, level, company group (Fortune 1–50 / 51–100 / 101–250 / 251–500, a16z, Sequoia), industry
(Fortune sectors), company name (search + chips), location (country, remote), years of experience asked,
specialisation from the title, education asked for. Every chip count reflects the other active filters.

## Views (v3/v4)

- 3D map: y = seniority, x and z selectable (kind of role, which path, how common, skill area);
  drag rotates, scroll zooms, a cube frame with seniority lanes gives orientation. Pure SVG projection,
  no 3D library, so every 2D interaction (click, satellites, match highlighting) carries over.

- Career map (default since 2026-10-09): columns = skill area, rows = seniority lanes (quartiles of the
  share-weighted level at which the skill is asked for). It is the one view where position is something a
  student can act on, and it has no rotation state to get lost in; the 3D map is kept as a secondary view.
- Table stakes vs. rare: x = share of the current slice, y = seniority.
- Which path: x = director+ share vs staff/principal share.
- Kind of role: x = TPM/platform/AI share vs PMM/growth share.
- Free: force layout by co-occurrence.
Sub-skills can be shown as satellite dots: on click (default), for every skill, or off.

## Role sets (v5, 2026-10-11)

A role set is a list of roles with its own title rules: `product` (the six product families) and `mba` (the 50
roles of mbapreferred.com's "50 MBA Career Options", `pipeline/roles_mba.py`). Scrape, extraction and the graph
build take `--roles`; the taxonomy is one vocabulary in which a skill is either shared or belongs to one role set
(`pipeline/tax.py`). Only US postings of the MBA set are shown.

## The MBA graph (v6, 2026-10-12)

`pipeline.build_graph --roles mba` writes the data the interface and the matcher need. The interface is not
designed yet; this is the data layer only.

- **One index, one file per role.** `web/data/graph_mba.json` (about 1 MB, always loaded) has every key of
  `graph.json` with `jobs` empty. `web/data/graph_mba/<role>.json` holds one role's postings. The index plus the
  postings of the roles loaded is a graph `web/match.js` reads unchanged. Comparing roles needs the index only.
  Cost: a view across roles ("all postings at one bank") loads many files.
- **Company-balanced shares.** One employer counts for at most 5% of a role (`pipeline/balance.py`). Each posting
  carries its weight `w`. Every share in the index is weighted.
- **What defines a role, kept apart.** `roles.<role>.defining` lists the skills on at least 80% of the role's
  postings that are at least 2.5 times as common as elsewhere (the role's own field). `asks` lists what the role
  asks beyond that. `credentials` lists degrees and experience.
- **Levels: one scale, three ladders.** Every posting has a level on one scale of eight keys, so levels compare
  across roles and the matcher keeps one order. The name of a level depends on the ladder: `corporate`, `bank`
  (banks, private equity, venture capital, asset managers) or `consulting`. A bank Vice President and a consulting
  Manager both sit at `senior`. Each posting carries its `ladder`; the index has the names per ladder.
- **Groups are labels.** The 11 groups in the index name sets of roles for the interface. They do not decide files.
- **Title rules as data.** `web/data/roles_mba.json` has each role's label, group, title patterns (JavaScript
  regular expressions), the roles it covers, the employer rules and the grade patterns of each ladder.
  `evals/roles_mba.mjs` is a reference reader.
- **Evals.** `evals/run_pipeline.py`: labelled titles, levels and countries, 99 golden postings, integrity of the
  processed file and of the graph files, the JavaScript reader against the Python rules, and the matcher on every role.

## Postings backlog and more sources (v7, 2026-10-13)

- **A backlog, not a snapshot.** The raw files keep every posting ever seen, with `first_seen`, `last_seen` and
  `closed`. A closed posting is not listed as open. It counts in shares and statistics for 12 months. The MBA
  set is refreshed weekly (`pipeline.scrape --roles mba --refresh`); entry-level and MBA postings open in
  recruiting windows and close fast.
- **Entry level.** Campus and programme titles count. For 20 roles the analyst and associate grades of the
  function are the role's entry level. Sales manager, general manager and chief of staff have none: people come
  to them from another job. An MBA internship that names a function is that role at entry level.
- **Employers.** 308 listed employers for these roles (60 added for the thin consulting, bank and fund cells),
  and the Fortune banks and investors now have a category. Adapters for tal.net and Yello boards.
- **Not done.** Boards behind a captcha or bot check are left alone (Evercore, Citadel, CBRE). Twelve board
  types have no adapter. A separate student board per bank is not looked up yet. "Entry level for an MBA"
  differs by firm (Consultant at a strategy house, Senior Consultant at Deloitte, Associate at a bank): see the
  entry mark below.

## The entry mark (v8, 2026-10-13)

Which level is "entry" for an MBA graduate? Not one level per ladder. A strategy house hires an MBA as
Consultant or Associate (`mid`), Deloitte as Senior Consultant (`senior`), a bank as Associate (`mid`), and the
corporate roles spread over three levels. "Associate" is the MBA grade at McKinsey and the bachelor's grade at
BCG. So the levels stay as they are, and each posting gets a second fact.

- **Three fields on a posting.** `entry`: `"mba"`, `"pre_mba"` or `null`. `intern`: true or false. `entry_src`:
  the evidence. An MBA internship is `entry: "mba", intern: true`. Internship is a field of its own because
  bachelor's internships exist too, and the interface needs both pairs.
- **Two kinds of evidence, kept apart.** `title` and `text`: the posting says who it is for ("MBA", "Summer
  Analyst", "currently pursuing an MBA", "graduating 2027"). `firm` and `category`: the title is the grade that
  group joins at (McKinsey Associate, an investment bank's Associate). A grade mark does not say the posting is
  for new graduates; most such postings also ask for experience. The index counts both: `n` and `posted`.
- **`null` means "experienced hire or no evidence".** A plain "Financial Analyst" has no mark. A low level is
  not evidence.
- **The table is data** (`pipeline/entry_mba.json`): nine firms and two categories, each row with its source
  and `basis` (`primary`: the firm's own posting or page; `secondary`: a guide or another office). It is
  exported in `web/data/roles_mba.json` for the resume reader.
- **Order of rules.** A job about students (a campus recruiter) and a posting for PhD graduates only get no
  mark. Then: the firm's row; a title that names the audience; a line of the text that says who the posting is
  for; the category default for the grade; "Summer Associate"; a text that asks for no experience; campus
  words, an internship or a programme (read as pre-MBA).
- **Not built, on purpose.** No default for private equity, venture capital, asset management, commercial
  banking, the Big Four other than Deloitte, or brand management: the research has only secondary sources, or
  our postings contradict it (see `evals/NOTES.md`). The interface is not designed; label text is in
  `meta.entry` of the index.

## The interface around journeys (v9, 2026-10-13)

The one-screen analyst tool (rails, thirteen filter sections, six map views, eleven area colours) is replaced by
pages for the journeys a student has. Audit and pattern picks are in the session notes (`data/experiments/ui_audit.md`,
`ui_design.md`, gitignored); the decisions are the owner's (2026-10-13).

- **First visit.** A choice: "Tell us about you" (three questions, an optional resume; the answers pick the fields)
  or "Explore the roles". Desktop only; there is no phone layout.
- **Explore.** The fields as circles sized by open postings (ten MBA groups plus Product), then the roles of a
  field sorted by open postings with what defines each, then the role screen. Breadcrumbs carry the path. The MBA
  set's own product group is not shown: the Product field opens the product role set.
- **The role screen.** One layout for both role sets, no legend: rows by how many postings ask for a skill (over
  half, a quarter to a half, one in ten to one in four), two columns (asked at every level; asked at least 1.5
  times as often in leadership postings as in entry ones, measured over the whole role so a level filter re-ranks
  without moving skills), skill areas as text labels inside a cell, ◆ for the skills that define the role, a blue
  share bar on every skill. A level filter and an employer-type filter re-rank the grid. A skill opens in a side
  panel: definition, sub-skills with their shares in the view, example sentences from postings by level group, the
  level ladder, build steps, postings that ask for it, skills often asked together. A posting opens in the same
  panel. Why not a map: within a role the level profile of most skills is flat (30 to 45% of a role's skills are
  asked more at senior levels, the rest at every level), so a seniority axis spreads nothing; and three colours
  with meaning (green = you, blue = the postings' numbers, amber = gaps) replace eleven colours without.
- **Tell us about you (step 2).** Three questions (where you are, what you look for, which fields) and an optional
  resume, read in the browser. The answers and the resume stay in local storage. A rough read of the resume
  against the index alone (the share of each role's main asks it shows, and the roles it says the person held)
  picks the fields on Explore and marks roles in a field; the band of fit needs the role's postings and comes on the
  fit screen. A student sees the entry grade first.
- **Your fit (step 2).** The matcher is created the way the bands were calibrated (the MBA set with the
  distinctiveness weighting and a baseline of mean shares over the 50 roles; the product set without). The band is
  the headline on a four-step scale; no percentage anywhere. A group without bands gets a sentence that says so
  and the evidence without a verdict. Then: what to evidence next (three gaps, with the industry and AI slots in
  plain words), what the resume shows, presumed skills, gaps, named-not-shown, and disclosures for "say it in this
  field's words", credentials and industries, unread lines. The grid is painted: green shows it, amber dashed is a
  gap; presumed skills stay plain.
- **Check a course (step 3).** A syllabus or course description, read as a student's course list: a mention counts.
  The screen lists the role's skills the text names (with the share of postings that ask for each), the skills most
  postings ask for that it does not name, which of the person's gaps it covers when a fit was read, and the grid
  painted. It cannot tell a course that teaches a skill without naming it the way postings do.
- **Prepare for an event (step 3).** One screen per field with three kinds. Networking: the roles by open postings
  with the one or two skills that set each apart (the defining skills, else the most asked skills that are not
  generic to every role), the three skills the resume shows that most of these roles ask for, and the employers
  hiring now from the field's postings. Employer roundtable: role by role, the skills most postings ask for that the
  resume shows with the line that shows it, and two they may ask about. Hackathon or case: the skills most roles of
  the field ask for that the resume does not show, with the build step where one is written. No event data exists:
  "who is in the room" means the field's roles, not a guest list.
- **Step 5.** Everything the first four steps left as a note is done or measured: the rough read on Explore has the
  shape of the full score and an eval against it (`evals/rough_fit.mjs`); the product families get defining skills
  by the MBA build's own rule; "generic" skills are measured (asked by most postings of at least half the roles);
  the roundtable runs the full matcher on each role; the course reader counts sub-skill hits and keeps the last
  course; a "Graduates and interns" chip filters on the entry mark.
- **Filters (step 4).** One pattern everywhere: a chip row with counts. On the role screen: Level and Employers in the
  row; Industry, Employer (search) and Location (countries and remote for the product set; US only and remote for
  the MBA set) behind "More filters", a sheet under the row with the same chips. Filters set in the sheet show in
  the row as removable chips when it is closed. Every count reflects the other filters. The fit and course screens
  read the same view. Dropped for good, per the audit: investor, funding stage, years asked for, specialisation and
  degree filters; the five map views and the 3D controls; the sub-skills toggle; the area colour legend; the
  percentage ring and meters.

## The first visit: games, then what jobs ask for (v11, 2026-10-18)

Owner's decisions (2026-10-18): the first screen leads with games. The top two thirds are a header ("What do MBAs
go on to do after grad school?") and a carousel of game cards; the bottom third keeps "See what jobs ask for, and
how you fit" with its two choices (tell us about you, explore the roles). Each card opens `#/play/<slug>`, which
says "Coming soon" until that game is built. The card list is data (`web/data/games.json`), so a game ships by
adding its screen and setting its `status` to `live`. Eight games are designed in `games/`; a Wordle-style "Atlas
daily" was considered and dropped.

## The games, second pass (v12, 2026-10-20)

An audit of the eight games on 2026-10-20 (artifact https://claude.ai/artifact/BagFBr66e2UZHRfuSj7iNP; local copy and
screenshots in `data/experiments/games_audit_2026-10-20/`, gitignored) found four causes behind "hard to start, not
fun, gimmicky, nothing learned": a rulebook and a setup form before the first move (141 to 294 words, up to 22
controls and 3 decisions); eight different shells, key sets, end screens and rank ladders (43 invented titles, the
lowest one on 7 of 8 first visits); reveals that show every number instead of one takeaway (Guess the role about
150 words and 20 numbers, What does it ask for Steady 48 numbers on one board); and a first round that is the
hardest one (Shift mode out of lives at 0:12, Where's the demand opening on an employer-type pair of 20 against 24,
a Skill path route that follows the biggest number failing by design). Four games taught the same fact (the share
of a role's postings that ask for a skill) through four mechanics.

Owner's decisions (2026-10-20), all the audit's recommendations:

1. **Five games and one tool, not eight.** Keep Spot the real ask, Climb the ladder, Guess the role. Merge Higher
   or lower, What does it ask for and Build the hire into one game, **Know the role**: pick or call the asks of one
   role, end on the role's own ranked list with the player's calls painted on it. Where's the demand becomes
   **rank the fields** (five fields in order of open postings, then five roles of the player's field). Skill path
   becomes a card game without the map (the map drawn once, on the end screen) plus an unscored **route planner**
   on the Explore map (from, to, shortest route, the player's skills ticked). The retired games' code, evals,
   `games.json` entries and covers go; their design packages in `games/` stay as history with a note at the top.
2. **Untimed by default, no lives.** A Speed round of the same game unlocks after one clean untimed round and is
   marked as the challenge it is; the clock alone, no lives, no blown slots, no multiplier.
   Built as (2026-10-20, step 1): "clean" is a finished untimed game with at least half the measure (Guess the role
   half the rounds right, Where's the demand 5 of 10, Spot the real ask half the asks found, What does it ask for
   half the asks known with at most two filler picks); the games that never had a clock set no Speed round. What
   does it ask for keeps its Shift only as the Speed round (the clock alone), with Steady as the game.
3. **No rank titles.** The end screen leads with the measure in plain words ("You know 9 of 15 · up from 6").
4. **A Know-your-role record** per role in the browser (asks met and known, ladders sorted, postings read, demand
   pairs seen), written by every game, shown as a card on the role screen beside the action row, on About you,
   and as the first line of every end screen; "Practise what's missing" starts a round from it. Nothing leaves
   the browser.
5. **Entry points.** A quiet "Practise" link in the role screen's action row opens a round on that role;
   "Practise your gaps" on the fit page builds a Know-the-role round from the gap skills. The hub stays as the
   overview (see 7).
6. **Skill path**: card game (1A) plus the route planner tool (1C).
7. **The first screen** keeps the games on top, as a grid of all cards grouped by the fact they teach (what a role
   asks for · how postings read · what senior means · where the jobs are), one card marked "Start here", each card
   with a line drawing of its mechanic, a verb line, an outcome line naming the role it will open on, and a meta
   line (rounds · minutes · the player's state). The carousel goes. Section B (tell us about you / explore) keeps
   its place below.
   *Revised 2026-10-25 (owner, #89): the grid by group laid one or two cards per row under five headings, so six cards
   ran the length of the page and pushed "See what jobs ask for" below the fold. The cards are one horizontally
   scrolling carousel row, in the order of the facts they teach, each card naming its fact as an eyebrow; nothing
   else on a card changed.*

Conventions for every game after this pass (the audit's G1 to G10):

- **One shell.** Header: game · role, round pips ("2 of 5"), one ⓘ (rules, keys, provenance, the storage note), one
  Quit. Body: the game. Footer: at most one primary and one quiet action. Keys: 1 to 4 choose, Enter confirms,
  Esc quits; everything else is a click; a key shows as `kbd` on its control and nowhere else.
- **One results template.** The measure, one takeaway in words with one visual (a bar against the role's ranked
  list, or the phrase coloured in place), one link, the evidence behind a "Why" disclosure.
- **Play first.** One sentence under the title and Play on a default role (the profile's first field, else the
  role the player came from, else Product Manager); one coachmark on the first move; "Change role" and ⓘ after
  that. Where a picker is still needed it is one shared component: the Explore field cards, then the field's
  roles with the player's record as the secondary line.
- **Round one is winnable.** From the player's own field, the easy band, untimed, with a second try at half
  credit; the ramp happens inside the session and is announced; no round ends on the first mistake.
- **One storage record** for all games (`localStorage`, every access in try/catch), replacing the eight keys.

Per-game shapes (the audit's options chosen):

- **Know the role** (merges HOL, WIA, BTH): one board of twelve skills, "Pick the five that most <role> postings
  ask for" (WIA2-A / BTH1-A), or eight over-or-under calls against the role's top ask as the anchor (HOL1-A); the
  reveal and the end screen are the role's ranked list with the twelve (or eight) placed and the calls marked, one
  line per miss ("Learning programmes: 6% of MC postings ask for it; 73% of Org Development Manager postings do").
  Decoys are the skills other roles prize (the WIA filler pool). Field hop is a second round type offered after the
  first round, not a mode.
- **Guess the role**: five rounds, three clues, the first clue already distinctive, a second guess for half the
  points, the player's fields first (GTR1-A); the reveal leads with the giveaway as the takeaway, one bar against
  the all-roles average, the posting as a link, "Why not <your answer>?" behind a disclosure (GTR2-A).
  Built as (2026-10-20, step 6): 300 / 200 / 100 points by the clue, half on the second guess, 1,500 a game; the
  first clue is the first of the more distinctive half of the candidates (never the skill every role asks for), the
  second the most distinctive but the giveaway; the fields are the profile's, in its order, then the rest shuffled.
  The Speed round (20 s a clue) stays. "Why not X or Y?" names both wrong guesses.
- **Climb the ladder**: starts on the target role's top skill with the ladder on screen and the first sentence
  pre-placed on Entry as the example (CL1-A); the checked screen is the measure, the ladder in the right order with
  misplacements marked, the verb chain as the takeaway, Next; build steps, roles and grade names behind More (CL2-A).
- **Where's the demand**: rank the fields, reveal as the Explore cards' bars with the gap line and employer count as
  the why; no clock (WID1-B, WID2-A). The employer-type and skill-across-fields question kinds go.
  Built as (2026-10-20, step 6): two rounds, "N of 5 in place"; click the cards in order (1 to 5), or drag a placed
  card; no two cards with the same count on a board (Banking and Marketing tie at 1,928, so never together). The
  player's field is the profile's first MBA field, else the one chosen last time, else the largest; round two is its
  roles, topped up with the largest roles of other fields when it has fewer than five. The takeaway is the card the
  player put furthest from its place against the card that sits where they put it; fields give the role count as
  the why (a field's employer count would double-count), roles the employer count. Without a clock there is no Speed
  round for this game any more; the record keeps best and last "in place" out of 10.
- **Spot the real ask**: one line at a time, Real ask / Filler, the verdict in place with the skill and its share,
  "3 of 7 found" as the meter; the whole posting coloured is the end of the round (SRA1-A); after a found ask, the
  resume line the fit page would write (SRA1-C). No clock.
  Built as (2026-10-20, step 6): a line is an ask or filler chunk shown inside its bullet, the phrase in question
  underlined; "other" chunks (no atlas rule) are never asked about and show plain. The scorer is unchanged (half the
  asks found, half the filler let pass), fed by the line calls. The rank titles (`RANKS`) are gone. The reveal is the
  results template: the whole posting coloured (four states, no inline tags), one fact about the top missed ask,
  and "Say it on your resume": for up to three found asks, one evidence sentence from how postings say it (the same
  sentences the skill card and fit page quote; there is no resume-line generator to borrow). No clock, so no Speed
  round for this game any more.
- **Skill path**: from the profile's field to the fit page's target with one line ("From Marketing to Product
  Manager in 3 hops"), no difficulty (budget is par plus two) (SP1-A); the round is a row of four cards with the
  target's share on each and a strip of hops, the map on the end screen (SP2-A); "Can you already show it?" asked
  once at the end on the route, pre-ticked from the resume (SP3-A); a hop is good when the target asks for it and
  the round ends on a top-three skill, no hidden par (SP4-A). The route planner on Explore is SP2-C.
  Built as (2026-10-20, step 7): the round is a row of four cards (name, area, the target's share and a bar, ★ on a
  skill that ends the round) under a strip of hops; no map and no side panel in play. A hop is good when the target's
  share is 25% or more (the arrival skills' own floor); the measure is "Arrived in 4 hops · 2 of 4 good" or "2 hops
  short · 1 of 3 good". The budget is still the shortest route plus two, shown as "hops left · shortest route N"; the
  shortest route is a comparison on the end screen, not a score, and the rank titles are gone. "Tick the hops you
  can already show" is a checkbox per skill of the route on the end screen; the ticks come pre-filled from the
  resume on file through the fit page's own matcher (`SkillPath.tools.evidence`, the evidenced and transferable
  skills), feed Build next and the Know-your-role record (route met, ticked known), and are saved as they change.
  The map is drawn once, on the end screen, with the route, the shortest route and the arrival skills. The route
  planner is `SkillMap.planner` on the Explore map view: a field and a role, Show route, the shortest route drawn in
  green on the map with ✓ on the skills the resume shows, the hop count, the shares and Build next in one line; the
  role in the hash (`?role=`) is its target. The random pairing pool is one pool (a shortest route of 2 to 6 hops).

Build order, one branch and one PR each, each branch cut from the one before (cascading, no worktrees; retarget the
next PR to main before a base branch is deleted):

1. `feat/games-2-1-shell`: the shared shell, results template, key convention, storage record, untimed default,
   rank titles removed, keys and notes off the body copy (G2, G6, G7, G8). Logic and evals untouched.
   Built as (2026-10-20): cut from `main` (PR #67 had merged by then) as `web/gameshell.js` plus one `.gm-` section
   in `web/style.css`; the record key is `games`. The rank functions left the two rules objects tests cover (Guess
   the role's `rules`, Climb the ladder's exports) with their tests; `rank` stays in Skill path's `logic` and
   `RANKS` in Spot the real ask's until steps 6 and 7 re-point their evals.
2. `feat/games-2-2-start`: play-first start on a default role, coachmark, ⓘ, the shared picker (G1, G9, SP1, BTH1
   start, HOL2, CL1, WIA2 start).
   Built as (2026-10-20): `GameShell.start`, `defaultRole`, `coachOnce` and `picker`. The default role is the role
   in the hash (`?role=`, the role the player came from) first, then the profile's first field's largest role, then
   Product Manager: a "Practise" link that names a role must land on it, so the hash outranks the profile. Climb
   the ladder draws by role now (the role's top skill first, its Entry sentence placed); Skill path fixes the budget
   at par plus two and keeps its from/to form behind "Change route"; Higher or lower offers Field hop as the quiet
   action of its end screen.
3. `feat/games-2-3-hub`: the hub grid, Practise on the role screen, Practise your gaps on the fit page (H1, H2, G10).
   Built as (2026-10-20): a fifth group, "How skills link", holds Skill path (the four groups in decision 7 have no
   place for it). "Start here" and both Practise links point at What does it ask for until step 5 builds Know the
   role (`PRACTISE` in `web/app.js`); "Practise your gaps" passes the gap skills as `&skills=`, which What does it
   ask for puts on its first board.
4. `feat/games-2-4-record`: one takeaway per reveal and the Know-your-role record (G3, G4, GTR2, BTH3, CL2).
   Built as (2026-10-20): the record lives under `roles` in the one `games` key (`GameShell.record.saveRole`), one
   entry per role: the asks met (dealt in a game) and known (got right: picked on a board, called right in Higher or
   lower, hired in Build the hire, a clue of a round answered right in Guess the role, found in Spot the real ask, a
   ladder sorted right in Climb the ladder, a hop you can show in Skill path), the ladders sorted, the postings read
   (Guess the role, Spot the real ask) and the demand pairs seen (Where's the demand, per role on a card). A role's
   asks are the skills at least 40% of its postings name (What does it ask for's cut), so "9 of 15" means the same
   on every screen. The card sits beside the role screen's action row with "Practise what's missing"; the ranked
   list marks the asks known with ✓; About you lists the roles with a record.
5. `feat/games-2-5-know-the-role`: Know the role from WIA Steady and HOL (WIA1, WIA2, HOL1, BTH1, BTH2); HOL, WIA
   and BTH retired.
   Built as (2026-10-20): `web/games/know-the-role.js` with `games/know-the-role/README.md`, three rounds on one role
   (a board of twelve, eight calls against the anchor, a second board; "Try the same skill across fields" swaps the
   second round for the field hop: the role's top ask over eight roles of other fields). The pools are What does it
   ask for's (asks at 40%, decoys other roles prize); the ramp is inside the game (the first board's decoys from
   another world, the first calls 20 points from half). The three retired games had no eval, so nothing was re-pointed;
   `evals/game_know_the_role.mjs` is new. "Start here" and both Practise links now open Know the role.
6. `feat/games-2-6-demand-guess-spot`: rank the fields (WID1, WID2), Guess the role shortened (GTR1), Spot the real
   ask line by line (SRA1).
   Built as (2026-10-20): `evals/games_guess_the_role.mjs` re-pointed to the three-clue rule (its README counts
   updated: 20,313 playable of 22,367 open, the relaxed rule needed for 364); `evals/game_spot_scoring.mjs` replaced by
   a line-by-line scorer eval (five simulated readers answering every line); Where's the demand had no eval and gets
   `tests/web/wheres-the-demand.test.mjs`; `tests/web/spot-the-real-ask.test.mjs` is new.
7. `feat/games-2-7-skill-path`: the card game and the route planner (SP1 to SP4).
   Built as (2026-10-20): `evals/skill_path.mjs` replaced by the card game's checks (the board, the README's round
   under the new rules with the ★ marks, build next with and without ticks, the biggest-blue-number route from Supply
   chain, the one random pool of 454 from a field and 2,113 from a role, four simulated players on every pairing);
   `tests/web/skill-path.test.mjs` re-pointed (no ranks, no difficulty, the ticks, the order of a pairing's best).

The game evals test data rules, not screens; steps 1 to 4 leave them intact. Steps 5 to 7 change the rules of five
games and re-point or replace their evals and baselines in the same PR (`evals/README.md`, "Game evals").

## Explore as a skill map (v10, 2026-10-18)

Owner's decisions (2026-10-18): one map for both role sets, MBA links as they are, every link drawn faint, on by
default with a switch to plain circles. A map behind the page and a map in the side panel were tried and dropped:
neither related to where the field circles were, so the map showed only around them and read as noise.

- **One picture.** The 11 fields sit on a ring, ordered so neighbours ask for similar skills (cosine over the
  mean share of each skill across a field's roles). Every skill's home is the fields' positions weighted by
  (share / mean share)^3, pulled slightly inwards: a field's own skills land beside it, the skills every field
  asks for land in the middle. Skills repel each other and are pushed out from under the circles.
- **One vocabulary.** All 98 product skills are in the MBA index under the same ids (96 with the same patterns), so
  the map uses `graph_mba.json` (278 skills, 1,272 links) and the product field's shares come from the product set.
- **Hover a field:** its 25 most distinctive skills (share × share over the mean field's, capped at 4) turn blue
  with spokes from the circle, and the five most distinctive are named. **Click a skill:** it and its six closest
  links are named; the side panel shows where postings ask for it most, as links to roles and fields.
- A field's page links to its place on the map (`#/explore?field=<group>`). The role screen keeps its grid.
- **Fix (2026-10-18): two roles called `pmm`, and Product counted worldwide.** Both graphs have a `pmm`; once the
  product set loaded, its family overwrote the MBA Product Marketing Manager in the index, so Marketing showed 812
  worldwide postings and linked into the product set. Product families now sit in the index as `product.<family>`
  (`#/role/product.pmm`; a bare product id such as `#/role/tpm` still opens the product role, a bare `pmm` the MBA
  one). Owner's decision (2026-10-18): Product's counts are US postings like every other field (6,015 of 8,765,
  graph.json of 2026-10-11 against graph_mba.json of 2026-10-14); role pages, the matcher and the skill shares still
  read every product posting, and each count says its date. Refreshing the product graph to the MBA date is a
  separate `data/` branch.
  The games that read `ix.roles` (skill path, build the hire, climb the ladder, higher or lower, what it asks, spot
  the real ask) read a role's shares by `family` and link product roles by their `product.<family>` id; skill path's
  eval expects 54 pickable roles (53 while the MBA `pmm` was hidden).

## Skill depth for the MBA skills (built 2026-10-14; the plan below is what was built, with the changes noted)

The 180 MBA skills had a one-line definition. Sub-skills and level ladders are now drafted from postings by
`pipeline/depth_gen.py` and published by `pipeline/depth_publish.py`; build steps come from `pipeline/build_steps.py`
on two keys (postings name the target, an allow-listed source says what it contains), not from posting sentences
(step 2 below drafted duties, not ways to learn: `evals/NOTES.md`, "Skill depth pilot"). The content evals of step 8
are `evals/run_depth.py`. No subject experts are available to review the content, so every statement comes from
postings and passes automated checks. Ladders are specific to an industry. Nothing generic is kept. The skill card shows the
ladder of the role's industry (corporate, bank or consulting) with that industry's level names, and only the rungs
the postings support; when the role's industry has no ladder for the skill, it shows another industry's and says
which. Product skills keep one flat ladder.

The unit of content is a **claim**: one sentence with the postings that support it. A claim with no support is
not published.

1. **Evidence packs** (code, no model). For each skill, ladder and level: the sentences of US postings that
   matched the skill, with company, title, level and URL. At most two sentences per employer. A cell with fewer
   than 8 postings from 4 employers gets no rung; the interface says "not enough postings at this level".
   Cost: about 40% of cells will be empty, mostly senior grades of small roles.
2. **Draft** (model 1). Input: one skill's evidence packs and its definition. Output per ladder: 3 to 6
   sub-skills (name, patterns, example), one rung per level with evidence, 3 build steps. Every sentence carries
   the ids of the evidence sentences it rests on and one quoted phrase of at most 12 words.
3. **Evidence check** (code). Each quoted phrase must appear word for word in the cited posting. Each sub-skill
   pattern must match at least 5% of the skill's postings and at least 3 employers. Each rung must cite postings
   of its own ladder and level. A claim that fails is dropped, not repaired by hand.
4. **Specificity check** (code, then model 2). A rung must name a tool, an artefact, a counterparty or a number
   that occurs in its evidence. The code check is a list of terms taken from the evidence. Then a swap test: the
   critic sees the rung without the skill name and the level, and must pick both from four options. A rung that
   fits two levels or two skills equally is generic and is dropped.
5. **Style check** (code). ASD-STE100 about 80% of the way: at most 20 words for an instruction and 25 for a
   description, one idea per sentence, active voice, simple present, no idioms. Domain terms stay (DCF, S&OP).
6. **Critic** (model 2, a different model family from model 1). For each claim: "Do the cited sentences support
   this? Answer from the sentences only." Unsupported claims are dropped. The critic also lists what the evidence
   says that the draft left out; that list feeds one redraft.
7. **Ladder check** (code). Within a ladder, a higher rung must not repeat a lower one, and the evidence of a
   higher rung must come from higher-level postings. Rungs out of order are dropped.
8. **Release report** per skill: claims drafted, dropped at each check, cells with no rung. A skill with fewer
   than two rungs on a ladder shows the definition only on that ladder.

Evals that stay in the repository: the evidence, specificity, style and ladder checks run on the published
files with no model (`evals/README.md`, "Content evals for skill depth"). A sample of 100 claims per release is
re-judged by the critic with a new seed, to measure how many supported claims the first pass let through wrongly.

Cost: about 180 skills, up to 3 ladders. About 400 drafting requests, 400 redrafts, and 6,000 to 9,000 critic
and swap-test requests (one per claim). That is above 5,000 requests, so it needs a go-ahead. A pilot on 12
skills (4 per ladder) costs about 600 requests and shows the drop rates before the full run.

What this does not give: a judgment that a rung is true of the job where postings are silent. Postings say what
employers ask for, not how the work is done. The content will say "postings at this level ask for", not "at
this level you do".

## A stratified taxonomy (v13, 2026-10-24)

The problem (owner, 2026-10-24): every posting of every role asks for communication, leadership and collaboration, so
the taxonomy's flat list of 278 skills tells a student little about what the asks mean in their field or how to show
them. A product manager does not write "I have written PRDs"; they write "took a payments feature from 0 to 1 with
engineering and marketing, defining the requirements". Leadership in investment banking and leadership in product are
both asked for in the same words and shown by different work. Measured on the US postings of the MBA set, communication
is asked for in 79% to 88% of postings in all 11 fields, but what travels with it differs completely: pitch books and
valuation in banking, PRDs and roadmaps in product, synthesis and decks in consulting; influence in supply chain is
supplier negotiation in 84% of the postings that ask for it; cross-functional work in finance is business partnering in
97%. The differentiation is in the data; the taxonomy did not carry it.

Three layers, all data, no screens (the interface work runs on another branch and reads these):

1. **Kind** (`pipeline/taxonomy.json`, `kind` on every skill; `pipeline/tax.py`, `KINDS`). Seven kinds, each with a
   default form of evidence and one rule a student can act on: `method` (145: a craft with a procedure and an artefact),
   `practice` (39: work through people and structures, shown by scope), `behaviour` (10: asked by every field, shown
   through other work, never a line of its own; the matcher's SOFT set plus data-driven decision making), `technical`
   (14), `knowledge` (18: industries and rule sets), `tool` (23), `credential` (29). Patterns, clusters and ids do not
   change; extraction does not read the kind, so nothing was re-extracted and no posting is retagged.
2. **Evidence** (`pipeline/evidence.json`, one entry per skill, hand-written). The `form` (through, scope,
   artefact, outcome, built, context, named), the `artefacts`, `counterparts`, `measures` and `verbs` a resume line that
   shows the skill carries, and `shown_by`: for a behaviour or a practice, the concrete skills whose evidence counts for
   it. Tools and credentials are `named`: the rule is the kind's.
3. **Field** (`pipeline/fields.json`). For the 24 skills that four or more of the 11 fields ask for (mean share over
   the field's roles at least 25%; tools excluded, since Excel means the same everywhere), one entry per field that asks:
   `reads_as` (one sentence in the field's words), `shown_by` (two to six of the field's own skills that carry it) and
   `line` (one resume line with a number). 225 entries. The carriers were drafted from the co-occurrence of the field's
   postings and then checked against them: each must be asked for together with the skill in at least 15% of the
   field's postings that ask for it; 66 of the first drafts failed that check and were rewritten from the postings'
   own ranking (`evals/taxonomy_baseline.md` prints both side by side).

The graph build publishes all three: `kind`, `how_shown` and `fields` on every skill node of both indexes, the field
entries with the postings' side beside them (`share` of the field, `with`: the six carriers the field's postings rank
highest, `subs`: the sub-skill mix within the field), and the kinds and forms tables in `meta`. `tax.validate` is the
shape check (`tests/python/test_taxonomy.py`); `evals/run_taxonomy.py` checks coverage, grounding and the behaviour
carriers against the postings and is in CI.

What this is not: a judgment about resumes. The carriers are grounded in postings (what employers ask for together);
the readings and lines are editorial, written on that evidence, and no resume reader has judged them yet.

Next, planned in "The taxonomy adapted to each role (v14)" below: making the layers adaptive to each role. The matcher
credits a behaviour through its carriers instead of hiding it; the fit page's "a line that would show it" comes from the
field entry, not the product-only `signals`; the gap text follows the kind (name the artefact; say who and how many; name
the industry); the skill card shows "in this field it means" and the sub-skill mix; the role grid groups rows by kind so
the asks every role makes stop crowding out the craft; the course reader says which kinds a course can evidence
(methods, technical, knowledge) and which it cannot (behaviours, practices).

## The taxonomy adapted to each role (v14, 2026-10-24)

The stratified taxonomy (v13) is data no screen reads yet. What the screens and the matcher do today, measured on the
role files of 2026-10-14 (MBA) and 2026-10-11 (product):

- **The matcher drops the behaviours.** `requirements()` in `web/match.js` skips the nine skills of its `SOFT` set, and
  the `soft` list it returns is read by no screen. Those nine are 45% of a role's top row on average (the skills asked
  for by over half of the role's postings; from 28% up to five of Sales Manager's six), so the fit page scores a student
  on about half of what the role asks for most and says nothing about the rest. Data-driven decision making, the tenth
  behaviour, is not in the set and is scored like a method.
- **The resume lines are product lines.** "A line that would show it" on the fit page, "Postings say it like" under "Say
  it in this field's words" and "Resume lines that show it" on the skill card all read `signals`: two hand-written lines
  on each of the 98 product skills and on none of the 180 MBA-only skills. A Treasury analyst's gap in communication gets
  "Wrote the 6-pager that secured funding for the new product line", or nothing.
- **The grid is the asks every role makes.** Rows are ordered by share, so a role's top row holds on average 5.7
  behaviours and 3.0 practices against 3.4 methods; in 47 of the 50 MBA roles behaviours and practices outnumber the
  craft there, and Product Manager in the product set reads 7 behaviours, 2 practices, 4 methods, 2 technical.
  `genericSkills` in `web/atlas.js` (asked by most postings of at least half the roles) is 8 skills, 6 behaviours and 2
  practices, and only the event screen reads it.
- **The course reader counts a mention of anything.** A syllabus that says "teamwork and communication" paints both
  green and counts them among the gaps it covers.
- **The field entry's carriers are a field's, and roles differ inside a field.** Communication in finance is business
  cases and reporting: of the FP&A postings that ask for communication, 79% ask for a business case and 62% for
  financial reporting, but the field's four carriers reach 27% at most in Treasury and 19% in M&A integration. Problem
  solving in consulting is transformation programmes in 93% of Transformation postings and in 22% of Strategy Manager
  ones. 25% of the postings that ask for a behaviour carry none of the field entry's carriers (Commercial banking RM,
  ownership: 90%); with the evidence file's carriers added, 11%; every one of them carries at least one skill of a
  carrier kind.

Decisions (proposed 2026-10-24; the owner confirms each, and the ones still open are listed at the end):

1. **The matcher credits a behaviour through its carriers.** A behaviour ask stays a row, in the tier its share sets,
   with the `kind` on the row. Its credit is its best carrier's: the carriers are the union of the skill's
   `how_shown.shown_by` and the role's field entry `fields[g].shown_by`, re-ranked by the role's own postings (decision
   6); a carrier counts when the resume shows it with a line of work (strength 2 or more), and the row's status is
   `through`, naming that carrier, never `evidenced`. A resume that names the behaviour itself ("strong communicator")
   earns nothing for it: the kind's rule is that naming is not evidence, so the row reads "named, not shown", with the
   carriers to show it through. Sub-skill hits (presenting, writing documents) count as depth, as today. The weight is
   the row's share times its lift, as for every ask: in the MBA set a behaviour has a lift of about 1 everywhere, so it
   enters at the floor (0.2 of its share) and the craft keeps the score; in the product set `distinct` is off and seven
   behaviours would weigh as much as the fifteen other top-row asks, so there the weighting comes on first or the
   behaviours stay out of the sum (open decision 1). **The bands do not move by accident.** `createMatcher` takes
   `behaviours: "score" | "show"`; `bands.json` and `bands_mba.json` record it under `scoring` beside `distinct`; the
   interface creates the matcher as the bands file says. The step lands with `show` (rows, status and carriers shown,
   weight 0, bands unchanged) and reruns `evals/calibrate.mjs` with `score`; `score` lands only when the rank statistics
   do not fall (today a same-role score is above an other-field score 89% of the time and above an adjacent-role score
   77%) and no group loses its bands, and the six samples' `score_band` move in that commit with the reason.
2. **The fit page's lines and gap text come from the field entry and the kind.** One pure module,
   `web/evidence_text.js` (a classic script like `match.js`, required by node), builds every sentence from data, in this
   order: the role's field entry (`fields[g].line` and `reads_as`; 24 skills, 11 fields, 225 entries; a product role
   reads `fields.product`), else the product skill's `signals` (98 skills, until open decision 6 retires them), else a
   template from `how_shown` by the kind's form with its slots named, never a number invented ("Built the [roadmap] with
   [engineering, design]; [initiatives shipped against plan]"). The gap sentence follows the kind's `how`: a method,
   name the artefact and what changed; a practice, who, how many and what you were trusted with, with the role's
   counterparts; a behaviour, "never a line of its own", then the two carriers the role asks for most that the resume
   does not yet show, or, when one is shown, that its line already shows it; technical, what you built or queried;
   knowledge, the industry in the lines of work (the `__domain` slot's text today); a tool, the tool inside a line of
   work. "Say it in this field's words" quotes `reads_as` and the field's line instead of `signals[0]`; "Shown, but
   without specifics" adds the kind's `measures` ("add a number: decisions the document carried").
3. **The skill card says what the skill means here.** In the first fold, after the definition and when the role's field
   has an entry: "In finance: <reads_as>" and "Shown through" the carriers as skill tags (decision 6 picks them); the
   eyebrow carries the kind's label beside the area ("Craft · Finance"). "Mostly means" keeps the sub-skill shares of
   the view, which are the role's own mix. The Build it tab opens with the kind's `how` rule and the line decision 2
   builds; `signals` leave the card. A skill with no field entry (254 of 278) shows the kind's rule and its `how_shown`
   artefacts, counterparts and measures in one sentence.
4. **The role grid lifts the behaviours out of the craft.** The area accordion stays as chosen (R3, 2026-10-19). Every
   behaviour row leaves its area for one last panel, "How you work", collapsed by default, whose summary line says what
   it holds ("Asked by nearly every role: communication 84%, …; shown through the work above"); inside, each row
   carries its carriers from decision 6. Practices stay in their areas: who you work with is part of a field's craft.
   `roleLead` no longer names a behaviour among "lead the asks" (today it leaves out only tools and domain). The course
   screen's flat list inherits the panel. `genericSkills` stays measured for the event screen and gains the check that
   it lies within the behaviours and practices (today 6 + 2).
5. **The course reader says which kinds a course can show.** A mention counts for a method, technical, knowledge or tool
   skill, as today. A behaviour or a practice the syllabus names is listed apart ("Named, but a course cannot show
   these"), is not painted green and is not counted among the gaps it covers; "It does not cover" lists only skills of
   the four kinds, so the amber is craft the course misses. One sentence says why: a course shows craft; how you work is
   shown through work, on the fit page.
6. **Per-role flavour needs no new hand-written content.** The reading and the line stay the field's. The carriers
   shown (card, grid, fit page) and credited (matcher) are picked per role in the browser from `R.jobs`: among the union
   of the field entry's and the evidence file's carriers, those asked for together with the skill in at least 15% of the
   role's postings that ask for it (the grounding rule of `evals/run_taxonomy.py`, applied per role), ordered by that
   share, four at most; with fewer than two, the field entry's list as written, marked "in this field". The edges and
   the ladders already differ per role and per industry ladder and are not touched. Roles whose field reading does not
   fit them (M&A integration and Corporate development read finance's "monthly reporting packages"; Treasury and
   Commercial banking RM are the other two measured) are the case for a role override in `fields.json` (open decision
   4), a data change with the same checks.

Conventions: every sentence a screen shows about a skill is built from `taxonomy.json`, `evidence.json`, `fields.json`
and the postings; no screen holds a hand-written line about a skill. The logic sits in pure functions
(`web/evidence_text.js`; `carriers()`, `areas()` and `readCourse()` in `web/atlas.js`), so the node tests and the eval
run the code the app runs. One eval runner, `node evals/adaptive.mjs [--only text|carriers|grid|course]`, exits 1 on a
rule violation and is in CI from step 2; each step adds its part (`evals/README.md`, "Evals to build").

Built (2026-10-25, PRs #84 to #88, one branch per step, each cut from the one before; step 6 not started). What
landed, against the decisions above:

1. **Matcher** (decision 1, #84). A behaviour is a row in the tier its share sets, with `kind` on the row; its carriers
   come from `Matcher.pickCarriers` (the union of `how_shown.shown_by` and the role's field entry, kept at the 15% floor
   on the postings in hand, four at most; with fewer than two, the field's list; with no entry, the two most asked;
   a lone carrier marked as a fallback) and its status is `through` with the best carrier's credit, `thin` when only
   named (no credit: decision 2 as proposed), `presumed` or `gap`. `createMatcher({ behaviours: "show" | "score" })`;
   both bands files record `"show"` (weight 0) under `scoring` and the interface creates the matcher as they say. One
   deviation from "every score is what it was": data-driven decision making scored as a method before v13 made it a
   behaviour, so a resume whose own analysis lines scored it loses that credit (the grad-student sample: 45% to 43% at
   entry level; its band moved to 0.42 with the reason in its file). The fit page and the rail show a `through` row as
   shown, marked ⤷ with its carrier.
2. **Fit text** (decision 2, #85). `web/evidence_text.js` builds every sentence about a skill from the data: `line`
   (the field entry's line, else the product `signals`, else a template from `how_shown` by the kind's form, slots
   named, no number invented), `reads`, `gap` by kind, `thin` (the measures to add), `summary` (one sentence for a skill
   with no field entry) and `sayIt`. The rail's gap rows, "Say it in this field's words", "Shown, but without
   specifics" and the event screen's "say it like" read it. Over 56 roles and 3,138 rows: 1,046 lines from a field
   entry, 1,102 from `signals`, 990 from a template. One role and behaviour has no carrier on any posting (VC
   associate, product sense) and gets the kind's rule with the skill's artefacts.
3. **Card and carriers** (decisions 3 and 6, #86). `Atlas.carriers(R, slice, id)` is the matcher's rule on the view's
   postings, so a level filter re-picks them with the asks. The card's eyebrow carries the kind's label beside the
   area ("How you work · Leadership & communication"); the first fold says what the skill means in the role's field
   ("In finance: monthly reporting packages, variance commentary and business cases that leaders read to decide on
   spend") or one sentence from the evidence file, and names a behaviour's or practice's carriers as skill tags; Build
   it opens with "How to show it". `signals` left the card. Over 54 roles and 1,127 behaviour or practice rows: 754
   picked on the role's postings, 21 the field's list, 41 the two most asked under the floor, 311 with no carrier
   (practices whose evidence entry names none); no top-row behaviour without one. No role override written (decision
   4 as proposed).
4. **Grid** (decision 4, #87; open decision 3 as proposed). `areas()` moves every behaviour row into one last panel,
   "How you work", collapsed by default, whose summary is built from the view's shares and whose rows name their
   carriers; practices stay in their areas; `roleLead` names no behaviour; the course screen's flat list inherits it.
   All 54 roles with postings have the panel (485 rows); the first panel leads with a skill of a carrier kind or a
   defining one in every role (an analyst's is Technical fluency, a business developer's is Leadership &
   communication with its practices). The generic skills are 9 on the 2026-10-25 data: 6 behaviours, 2 practices and
   process design, so the eval asserts the majority and prints the composition, not the 6 + 2 of 2026-10-14.
5. **Course reader** (decision 5 as proposed, #88). `readCourse` returns the found set split by kind
   (`Atlas.courseSplit`: `teaches`, `named`, `other`); the screen paints and counts only what a course can show, lists
   the behaviours and practices the text names apart under "Named, but a course cannot show these", and "It does not
   cover" lists only the craft. The course sample names 57 skills: 48 a course can show, 9 named apart.

Evals: `node evals/adaptive.mjs` (parts `text`, `carriers`, `grid`, `course`) in CI; `must_show_through` in seven
expectation files; six behaviour cases in `tests/web/match.test.mjs`, four `areas` and `courseSplit` cases in
`tests/web/atlas.test.mjs`, the builder's own tests. Every step kept the web tests, the matcher evals and their
baseline, `run_pipeline.py --only matcher` and `--only js`, `run_taxonomy.py` and the five game evals green.

Decisions settled on the way: open decision 1 (behaviours in the score) measured, not switched. The 304-resume set the
bands were calibrated on is not on the build machine (48 of its files are), so `evals/calibrate.mjs` ran in try mode
on those 48 for both settings and wrote nothing: MBA same-role above other-field 78% with `show`, 80% with `score`;
above adjacent-role 64% and 65%; own role on top 13 and 11 of 48. `score` does not fall, but the sample is a sixth of
the calibration's, so the setting stays `show` until the full set is rerun (`BEHAVIOURS=score node evals/calibrate.mjs
--roles mba`); the product set cannot be measured here (one same-role file). Decisions 2 to 5 taken as proposed. Still
open, under Later: decision 6 (a hand-written line per skill so `signals` can retire; step 6) and the `score` switch.

What this is not: the readings and the lines are still editorial and no reader has judged them, and the carriers are
grounded in postings, not in resumes. The eval that would close that gap is listed in `evals/README.md`, "Evals to
build".

## About you, Explore and the role page around three kinds of student (v15, 2026-10-24)

Owner's review of 2026-10-24 (three rounds of mockups in a scratch folder, since swept): the site was trying to do too
much for everyone at once. The users are Cornell Tech and IE New York graduate students of three kinds: **looking**
(want a good job, open on the role, will drop a resume to see what they have a shot at), **targeting** (know the role
or have interviews, want to know which of its skills they have and how to fill the gaps) and **curious** (not
searching, want to understand the roles). One page serves all three; what the person has told us decides what it
leads with. The matcher, the bands and the taxonomy did not change.

- **About you.** Three questions. *What are you studying?* lists the programs Cornell Tech and IE New York offer,
  folded to the five groups the postings can speak to (business, management or finance; analytics or data science;
  computer science or software; electrical, hardware or systems; information science, design or health/urban tech).
  No law, PhD, undergrad or "working": the beachhead. *Where are you in your search?* is the three kinds above,
  stored as `you.stage`. *Which fields interest you?* is unchanged. The summary names the three closest roles as
  links; every row is one link. American spelling in the copy. (The data files still carry British spellings from
  the model-written depth; a display-time map or a regeneration is a `data/` branch, under Later.)
- **The role page and its rail.** The side column on a role screen is the rail: always there, 380 px, sticky, an edge
  tab and an overlay under 1180 px. It holds the legend (one component, rows left out when they do not apply), then
  one of three blocks by what we know (nothing: drop a resume or answer the questions; answers: the program and stage,
  the entry-grade count and the employers hiring at it, the drop zone, ordered by the stage; a resume: the band, one
  sentence "you show N of the M skills most postings ask for; K are gaps", every core gap as a row that opens to the
  line that would show it and a waitlist placeholder, a link to the full fit), then what to do with the role (a
  course, the three event kinds, the classes; with a fit also "Build these skills" and "Ways to show your skills",
  placeholders until those journeys exist). A skill or posting card draws over the rail with "← Back". The main
  column lost the three-button row, the help box, the fit toggle and the key: the list is painted whenever a fit is
  read, and the painted core skills are exactly the greens and ambers the sentence counts. Each role has one
  hand-written sentence on what the job is (`web/data/role_blurbs.json`). The fit is computed once per view
  (`computeFit`) for the rail and the fit screen; the fit screen keeps its two columns and details. Bands read New to
  the field / Relevant foundation / Qualified for the role / Strong match. The event prompt left the field page.
- **Explore.** No "For you" filter: every field, the ones that fit first. The skill map shows every skill at rest; the
  35 most-asked are solid (fainter than the fields) and named with a collision pass, the rest a faint fill named by a
  lens around the pointer; skill areas are faint words at their centre, not colours. With a resume and fields that
  fit, the skills those roles ask for (a quarter or more of a role's postings) are green when the rough read shows
  them and blue when not; nothing else is coloured. No sub-skills on the map.
- **The field page.** Half and half: the roles with their sentence on the left, the field's skills on lanes on the
  right. Across is the share of the field's postings asking (the MBA set counts a year of postings, open and closed;
  the product set open only). Without a resume the lanes are the kind of skill: the field's craft, working with
  people, asked in every field (the taxonomy's `kind` once the taxonomy branch lands; until then measured: the skills
  most postings of half the roles ask for, then the leadership, delivery and people areas). With a resume: the gaps
  these roles require, already on your resume. A lane is as tall as its share of the dots. Hovering a role lights its
  skills; a dot opens the skill card. The multiplier ("how much more this field asks than others") and the quadrant
  names of the first mockups were dropped as confusing.
- **What this reads from the stratified taxonomy (v13 and v14):** `kind` on every skill (the lanes), `fields[<field>].reads_as`
  and `line` (the "in marketing, this means" column and the gap rows' example lines, instead of the product-only
  `signals`), `how_shown` (the gap text by kind). Wired on 2026-10-25 by v14's steps 2 to 4: the rail's gap rows and the
  skill card read `web/evidence_text.js`; the field page's lanes still read the measured fallback until they are moved
  onto `kind` (Later).

## The demand-gen pass (v16, 2026-10-25)

The frame (owner, 2026-10-24, not to be reopened): the atlas is demand generation for GradBuddy and, later, its jobs
back end. Its users are graduate students at Cornell Tech and at IE New York, of the three kinds v15 stores as
`you.stage`: **looking** (open on the role, will drop a resume), **targeting** (know the role, want its skills sorted
into shown, shown in other words, to evidence better, to build, and how) and **curious** (not searching). The dividing
line: **the atlas states facts and matches; GradBuddy synthesizes and acts.** The atlas runs no model at runtime, never
sends a resume or a syllabus anywhere, and generates no per-person prose beyond sentences built from data (v14). Project
briefs, outreach drafts and people to contact are GradBuddy's; every "coming soon" in the atlas is a hand-off to
GradBuddy, never a promise the atlas keeps itself.

The owner's decisions of 2026-10-25, all settled: (1) games are merged and frozen, the `curious` path, below the fold;
(2) behaviours stay `show`, not `score`, until the full 304-resume calibration is rerun and both rank statistics hold;
(3) no hand-written line per skill: `signals` stay as the fallback for the 98 product skills and v14 step 6
(`chore/adaptive-6-signals`) is dropped for good, because a reader-judged line per skill is GradBuddy's synthesis, not
an atlas fact; (4) the first screen leads with the stage question; (5) capture is wired now: the waitlist placeholders
become real and anonymous funnel counts leave the browser, nothing a person types or drops ever does; (6) the precision
pass has a cutoff (an MBA skill's patterns change only under 60% tagged-sample precision in the top two rows of a role's
grid); (7) the next student-facing build is the class picker reading the person's gaps, on `main` by 2026-11-07 for
Cornell Tech's Spring 2027 pre-enrollment on 2026-11-10; (8) posting links stay hidden on role screens and skill cards
(`POSTINGS = false`) and become visible on the fit screen and in the rail's gap rows for a person with a resume on file;
(9) v14's open decisions 2, 3 and 5 stand as the steps took them, and decision 4 is taken: the four measured roles whose
field reading does not fit them (M&A integration, Corporate development, Treasury, Commercial banking RM) get role
overrides in `fields.json`; (10) a model reader judges the generated fit-page lines before any generated line is shown.

Ten steps, one branch and one PR each: capture, the first screen by stage, the class picker reading the gaps, campuses
as data, American spelling on screen, the v14 follow-ups, the MBA precision pass, visa sponsorship as a posting fact,
a pasted posting on the fit screen, and the GradBuddy contract page. What each built is below as it lands.

### Step 1 — capture: the waitlist and the funnel counts (`feat/capture-1-waitlist`, 2026-10-25)

Two tables in the `gradbuddy-catalog` Supabase project (`pipeline/sql/2026-10-25_capture.sql`, applied by the owner):
`waitlist` (email, source: `show` · `build` · `ways` · `fit` · `start`, the role on screen, stage, program group, the
fields picked) and `events` (a name from a closed list of eighteen, a session id, stage, program group, a role or field
id). Row-level security, anonymous insert only, no select for anyone but the service role. The unique index the brief
asked for on `(lower(email), source)` is a generated column `email_key` plus a unique index on `(email_key, source)`,
because PostgREST's `on_conflict` names columns, not expressions. *Corrected 2026-10-26, on applying the migration:* the
duplicate-ignoring upsert PostgREST runs for `on_conflict` needs `select` on the table, which the policy withholds on
purpose (a 401 for every click), so the browser inserts plainly and reads the unique index's 409 on a second click as
"on the list". The index still does its job; the script just stops asking PostgREST to.

`web/capture.js` (a classic script, node-testable with its dependencies passed in) exposes `Capture.event` and
`Capture.waitlist`: both post to the REST endpoint with the publishable key, swallow every error, and are no-ops when
`CONFIG.CAPTURE_ENABLED` is false. The session id is 24 hex characters made once per browser session (`sessionStorage`
in try/catch, else one for the life of the page), written nowhere else and never joined to an email. `app.js` fires
`start`, `explore`, `field`, `role`, `event_prep`, `classes` and `play` (the slug in `role_id`) from the router,
`you_done` when the questions are saved, `resume_read` when a resume is taken, `fit` once per role per visit, `course_read`
when a syllabus is read, `posting_link` on a click, and `waitlist_<source>` from `Capture.waitlist`. The three rail
placeholders are real boxes now (an email, "Join the GradBuddy waitlist", "You're on the list" in place; the sources
joined are kept in localStorage, never the email), the fit screen has the same box at its foot with `source: "fit"`, the
start screen's privacy line says what the waitlist keeps, and `#/about` says what is counted and that no content is.

Decision 8 landed here, because the `posting_link` event needed something to click: with a resume on file, each gap row
of the rail (when opened) and of the fit screen's "Needs more evidence" column names up to three open postings of the
view that ask for the skill, as links out. `POSTINGS` stays false everywhere else.

`pipeline/funnel.py` prints the funnel for a date range: sessions, the share that reached each event, by stage and by
program group, and the waitlist rows by source. It reads `CAPTURE_DB_URL` (the catalog project's pooler string; the
backlog's `SUPABASE_DB_URL` points at another project) and falls back to `SUPABASE_DB_URL`. Nothing is written to the
tree. Tests: `tests/web/capture.test.mjs` (no-op when disabled, the payload's exact keys, a throwing or failing fetch
never throws, the session id stable within a session, the names the script accepts equal the migration's).

What this is not: no event carries a skill id, a text or a file name, by construction (the script's whitelist and the
table's check constraints). The counts begin when the owner applies the migration; until then every post is a 404 the
page swallows.

### Step 2 — the first screen routes by stage (`feat/start-stage-first`, 2026-10-25)

`start()` leads with one question, "Where are you in your search?", as three cards with the v15 wording and sublines.
A click stores `you.stage` (the key the About you flow writes), fires `start_stage`, and routes by stage: `looking` and
`targeting` to About you at the program question (`#/you?step=0&from=start`; the wizard skips the stage question it
already has), `curious` to Explore. A returning visitor with a stage on file sees one line ("You said you're set on
the role you want · change") instead of the question. Below: "See what jobs ask for, and how you fit" as before, the
Spring 2027 classes card, then the games under "Or play your way in", unchanged inside. The H1 is "What do the jobs you
want actually ask for?"; the games' eyebrow and the old H1 left the top.

For `targeting`, the About you summary leads with "Open the role you want": a search box over every role label
(`Atlas.index()`, 54 roles; a label two sets share is suffixed with its field), Enter or the datalist opens the role,
and the three roles closest to the resume sit under it once one is read.

The ordering is a pure table, `Stage` in `web/app.js` (exported beside `parseRoute`): `startRoute`, `youLead`,
`railBlocks` (the rail's blocks in order, with and without a resume) and `firstAction`. The screens read it: the stage
cards link to `Stage.startRoute`, the summary reads `Stage.youLead`, the rail's "For you" section orders its blocks by
`Stage.railBlocks`. `evals/stage.mjs` (in CI) checks, for each stage, that the first action each screen offers is the one
the stage asks for (looking: a resume drop or the fields; targeting: the role search or the gaps; curious: explore or a
game), and that the screens read the table. The first eval of the stage answer, listed as missing in `evals/README.md`.

What this is not: a measure of whether each kind of student gets what they came for; that is the funnel of step 1.

### Step 3 — the class picker reads the person's gaps (`feat/classes-gaps`, 2026-10-25)

The join both ways between the fit and the Spring 2027 roster, live before Cornell Tech's pre-enrollment (decision 7).

- **In the picker**, with a fit on file for the chosen role (`#/classes?role=<id>`, or the role picked on the screen),
  every card says which of the person's gaps the course covers ("Covers 2 of your 17 gaps: Budgeting & forecasting,
  SQL", or "Covers none"), a chip "Covers a gap" filters, and a Sort control gains "Gaps covered" beside Code and
  Relevance. The count reads the course text by kind (v14, decision 5): only a method, technical, knowledge or tool
  skill the text names is a covered gap; a behaviour or a practice it names is not. The gaps are the fit's core and
  common asks the resume does not show (status `gap` or `thin`), without the industry and AI slots: `gapsFor(roleId)`
  in `app.js`, handed to `classes.js` through the shell context, is the fit on screen when it is this role's, else the
  matcher at the default level, cached per role and resume. The relevance band still reads every skill the text names,
  as its thresholds were set; the gaps column is the one by kind.
- **In the rail**, with a fit on file, "Classes that cover your gaps" lists the three courses that cover the most core
  gaps (`Catalog.topCovering`), each a link into the picker with that course open and the role carried along; each
  opened gap row also names up to three classes that cover it. When the roster cannot be read here (sign-in on and no
  session, an empty roster for an anonymous reader, no client) the block is one line from the campus file
  (`rail_closed_line`: "The Spring 2027 roster opens here for sign-in on Nov 10.") and the picker's link.
- **On the fit screen**, the "Needs more evidence" rows name the same classes above the posting links.

The reads are one per card per page (`readCard` in `classes.js`, shared by the relevance column and the gaps) and
yield every eight cards. Pure functions in `catalog.js`: `gapsCovered(teaches, gaps)`, `coverLine`, `sortCards(cards,
mode, info)`, `topCovering`, and `filterCards` with `coversGap`. `tests/web/classes.test.mjs` grows four cases on
synthetic rows: a course naming a behaviour and a practice covers neither; covered gaps come core first; the chip filter
composes with the others; the three sorts and the rail's three. Every Cornell-Tech string stays in `sp27_campus.json`.

What this is not: a judgment that a course teaches a skill it does not name; the reader counts mentions, as the course
screen does, and the card says so.

### Step 4 — campuses as data, IE New York as a second campus (`feat/campus-list`, 2026-10-25)

`web/data/sp27_campus.json` is a list under `campuses`. Each entry: `id`, `label`, `term`, `term_label`,
`pre_enrollment`, `roster_updates_until`, `start_card`, `closed_notice`, `rail_closed_line`, `privacy_line`,
`eligibility`, `programs` (each program with its categories and the v15 program group it belongs to), `relevance`,
`signin_domains` and `catalog`. Entry one is Cornell Tech exactly as before, with `signin_domains: ["cornell.edu"]` and
`catalog: true`. Entry two is IE New York (`ienyc`, Spring 2027, the four IE programs the v15 question folds, each with
its group, `signin_domains: []`, `catalog: false`, a start card that says the roster is not loaded yet). The rule, in
the file's `_note` and in `README.md`: a new campus is a new entry, never a code change.

The person's campus (`Catalog.campusFor`, pure): the one stored (`classes.campus`), else the campus of the picker program
chosen, else the one campus whose programs include the v15 group answered (`cs`, `ece` and `infosci` are Cornell Tech's
alone; `business` and `analytics` belong to both), else none, and the classes screen then asks once, as two cards, with
"change campus" in its eyebrow afterwards. The start screen shows the person's campus card, or, with no campus known,
"Spring 2027 classes · Cornell Tech and IE New York". A campus with `catalog: false` shows its closed notice and stops;
the rail's "Classes that cover your gaps" says the same in one line. Sign-in accepts an email whose domain is in the
campus's `signin_domains` (`Catalog.allowedEmail`; a subdomain counts), Google sign-in passes that domain as `hd`, a
signed-in account no campus accepts is signed out, and a campus with an empty list shows "Sign-in for IE New York is
not open yet" instead of the form. `isCornell` is gone. Tests: the file's shape and the two entries, the inference
order, the domain check.

### Step 5 — American spelling on screen (`data/spelling-us`, 2026-10-25)

The data files carry British spellings from the model-written depth and the taxonomy (artefact 168 times, programme
119, modelled and modelling 71, analysed 23, fulfilment 16, prioritised 12, and 15 skill names: "Transformation
programme leadership", "Scenario & sensitivity modelling", "Warehouse & fulfilment operations", "FINRA licences",
…). The copy on screen is American since v15, so the two met on the same page. `Atlas.us(text)` in `web/atlas.js` is
a display-time map applied once at load to every skill name, definition, ladder rung, build step, sub-skill name and
example, evidence-file string, field reading and line, product `signals` and cluster label of both indexes (517 of
28,831 strings on the 2026-10-25 data). Quoted posting sentences, posting titles and snippets, and a sub-skill's
regular-expression `patterns` are never touched. The data files are not regenerated; the matcher reads the taxonomy
patterns, not the names, so nothing it does moves.

The word list is data, `web/data/spelling_us.json`: whole words (programme, licence, artefact, fulfilment, practise,
catalogue, adviser, …), the -ise/-isation → -ize family with an exception list of stems it must keep (enterprise,
exercise, advise, expertise, surprise, premise, promise, compromise, raise, fundraise, merchandise, supervise, the
-wise words, …), -yse → -yze, the -our → -or stems (behaviour, labour, colour, favour, …), the -re → -er stems (centre,
metre, fibre, theatre, calibre, …) with the words they keep (parameter, genre, acre, …), and the British double l
(modelled, levelling, counsellor, …). Case is kept. An exception is a line in a list, not a code change.
`tests/web/atlas.test.mjs` gains three cases: the families from the brief, the words that only look British, and the
index's fields mapped against a posting's text left alone.

What this is not: a regeneration. `depth_gen` still drafts in British English, and the `data/` branch that regenerates
with an American rule (and reruns `run_depth.py` and the extraction baselines) stays under Later.

### Step 6 — what the v14 cascade left open (`feat/adaptive-6-followups`, 2026-10-25)

Four things, one PR.

- **Eval 8, the reader's judgment of generated lines.** `evals/lines_judged.mjs` draws 50 sentences per release from
  `web/evidence_text.js` over both role sets (a pool of 897 distinct sentences on the 2026-10-25 data: 499 gap sentences,
  249 field lines, 149 templates), a third per type, one from each kind-by-field cell in a seeded order, and asks a
  model reader of a different family from the depth's drafter (`anthropic/claude-haiku-5.5` through OpenRouter) three
  yes/no questions: names an artefact or a counterpart; carries a number where its kind asks for one; in the field's
  words. Answers are cached under `data/experiments/lines_judged/`, `--dry-run` states the cost (about 19,000 tokens), the
  report is `evals/lines_judged.md` with failures by skill and field, and the runner exits 1 while a sentence fails.
  **Not run live here**: the build machine has no `.env`, so the committed report says so and the first live run
  overwrites it; the fix-and-rerun loop on `fields.json` is the owner's first step with the key. The gate stands
  (decision 10): no later PR changes a sentence template before it runs.
- **Role overrides in `fields.json`** (v14 open decision 4, taken). Measured on the roles' own postings, the finance
  entry's carriers fail the 15% rule on 20 of M&A integration's asks, 17 of Corporate development's and 3 of Treasury's,
  and banking's on 5 of Commercial banking RM's: 45 (skill, role) pairs where fewer than two carriers of the field entry
  co-occur with the skill. Each got an override, a key `role:<id>` beside the field keys with the same `reads_as` /
  `shown_by` / `line` shape, written from the role's own carriers (integration planning, M&A execution and programme
  management for the integrator; M&A execution, diligence, the model and the sponsors for corporate development; cash,
  banks and hedges for treasury; credit, coverage and the portfolio for the banker). `tax.validate` checks the role is
  one of the 50, `run_taxonomy.py` grounds each override on the role's postings (1,080 grounding checks pass, 45 of them
  overrides), `build_graph` publishes them on the MBA nodes with the role's postings beside them, and the readers try the
  override before the field: `EvidenceText.line` and `reads` and `Matcher.pickCarriers` take a list of keys
  (`tax.field_keys`, `Atlas.fieldKeys`: `["role:<id>", group]`), so the card says "For M&A Integration Manager:" where an
  override exists and "In finance:" elsewhere. 34 behaviour-or-practice rows across the four roles now read their own
  entry.
- **Carriers for the practices that had none.** 35 of the 39 practices named no `shown_by`, so 311 of 1,127
  behaviour-or-practice rows in the grids had no carrier. Each got three to five, drafted from the co-occurrence of the
  practice's postings in its three largest fields (share times log-lift within the field) and chosen by hand from that
  list (UX & design collaboration through discovery, user research, PRDs; client coverage through credit analysis, key
  accounts, prospecting; board governance through governance design, risk frameworks, executive reviews). The
  `carriers` check of `run_taxonomy.py` now holds every practice's carriers to the 10% rule a behaviour's met (288
  checks); one existing carrier under it (post-merger integration for cross-functional leadership, at 10%) left. Rows
  with no carrier: 311 → 8 (`evals/adaptive.mjs --only carriers`).
- **The full calibration for `score`.** The 304-resume calibration set (`evals/resumes/private/`) is not on this
  machine, in either checkout, so nothing was rerun and `score` stays unmeasured beyond the 48-file try of v14. The
  command and the bar are unchanged (`evals/README.md`, "Evals to build", item 6).

What this is not: the overrides and the practice carriers are editorial, grounded in what postings ask for together, not
in what a resume reader accepts; the reader's judgment that would read them as a student would is built and waiting on
the key.

### Step 7 — the precision pass with the cutoff (`data/precision-mba`, 2026-10-25; draft until re-extracted)

Decision 6 of the pass: an MBA skill's patterns change only when its tagged-sample precision in
`evals/extraction_audit_mba.md` is under 60% and the skill sits in the top two rows of some role's grid. The audit of
2026-10-25 has 15 skills under 60%; `Atlas.grid` over the 50 roles puts 13 of them in a top-two row (Board & committee
governance and the risk certifications are outside the rule and untouched): transformation programme leadership (six
roles, including 90% of Transformation Manager's postings), investor relations (PE associate, VC associate, strategic
finance), audit & SOX (treasury, risk, compliance, governance), banking relationships (commercial and corporate banking,
IB associate), credit analysis, portfolio-company value creation, the three real-estate skills (development &
entitlements, property types, leasing), procurement platforms, HR operations, HRIS tools and BI development tools.

What changed, pattern by pattern (the rule in `README.md`: anchored phrases, no bare everyday words): a bare "digital
transformation" or "transformation work" no longer counts, a transformation programme, office or portfolio or a verb
on a transformation does; fund administration, co-investment and "general partners" leave investor relations; external,
regulatory and customer audits leave audit & SOX, which keeps the internal audit, the audit universe and the SOX
controls; a line of credit, merchant services, treasury services and "financial solutions" named in passing leave
banking relationships; credit risk and credit policy leave credit analysis for the risk domain, and "commercial
lending" alone counts only with an underwriting verb; an exit counts for portfolio-company work only beside an
investment, a sponsor or a fund; feasibility studies, renovations, capital and tenant improvements leave development
(they are asset management) and construction counts when it is managed, budgeted or financed; a bare "CRE" and "property
types" leave the property-types knowledge; "leasing" counts as leasing activity, a leasing team or retail, office,
industrial or tenant leasing, not equipment or lease accounting, and a landlord only in relations or representation;
contract-management and spend systems leave procurement platforms; onboarding counts for HR operations as a process, not
a manager's duty, and global mobility leaves it; applicant-tracking systems and "HR technology" in passing leave HRIS;
Power Apps, Power Automate and Tableau desktop leave BI development tools. 37 pattern lines removed or narrowed, 21
written.

Measured here, on the 99 golden postings (`evals/run_pipeline.py --only golden`): must-found stays at the 85% floor,
must-not-tagged stays at 15.1% with one false positive fixed (leasing on a real-estate project manager) and one
true tag recovered with a narrower phrase (tenant interactions). Not measured here: the tagged-sample precision
itself. The build machine has no `.env`, no `data/raw/jobs_mba/` and no saved model answers under `data/experiments/`,
so the chain `CLAUDE.md` names for a taxonomy change (`pipeline.extract --roles mba`, `role_corpus`, `role_coverage`,
`skill_audit --reuse`, `build_graph --roles mba`, the extraction and pipeline baselines) is pending and the PR is a
draft until it runs; the processed file, the graphs and `extraction_audit_mba.md` still carry the old tags. Skills
outside the rule: 167 of 180 untouched.

### Step 8 — visa sponsorship as a posting fact (`data/sponsorship`, 2026-10-25; draft until re-extracted)

Not a skill. `pipeline/sponsorship.py` reads a posting's raw description with the patterns in
`pipeline/sponsorship.json`: `"yes"` when the employer says it sponsors ("visa sponsorship is available", "will
sponsor H-1B", "limited immigration sponsorship may be available"), `"no"` when it says it does not ("not eligible for
visa sponsorship", "unable to sponsor", "must not now or in the future require sponsorship", "without the need for
employment-based sponsorship"), else `null`, which is most postings. Every pattern is anchored on visa, immigration,
work-authorization or H-1B words, so a project sponsor, a company-sponsored event or a sponsored security clearance
never counts; a no wins over a yes in the same posting. `extract` writes the field on every posting of both sets;
`build_graph` carries it into the role files and the product graph's postings and the three counts per role (yes, no,
silent) into the MBA index; `Atlas.index()` and `Atlas.product()` expose `role.sponsorship`.

On screen: a chip "Says it sponsors" in the role screen's Level row, both sets alike, with the count of postings in
the view that say so; on hover, "Postings that say they sponsor a visa; most postings say nothing either way", with the
count that say they do not when any does. The chip is a filter like the others (every count reflects it, the fit is
read on it) and appears only once the data carries the fact. The rail says nothing special for an international-heavy
program: the chip is enough (the brief).

Labelled examples: `evals/sponsorship.json`, each row a real posting with the sentence that decided it in `note`,
checked by `evals/run_pipeline.py --only sponsorship`. The brief asks for 40 postings (15 yes, 15 no, 10 silent); the
build machine had only the 99 golden postings to read, which gave 22 rows (1 yes, 11 no, 10 silent, eight of the silent
naming a sponsor of another kind). The 14 yes and 4 no rows still to add come from the backlog, as the file says.
Unit tests in `tests/python/test_sponsorship.py`.

Not done here: the re-extraction that writes the field (`pipeline.extract` for both sets), the rebuild and the
baselines. Until then the processed files have no `sponsorship` (the eval part says so), the chip stays hidden, and the
PR is a draft.

### Step 9 — the fit screen reads a pasted posting (`feat/paste-posting`, 2026-10-25)

Under the resume on the fit screen, "Have a posting? Paste it.": a drop-or-paste box read in the browser by
`Atlas.readPosting` and kept in `localStorage` under `posting`, like `course`, per role. With a posting on file the two
columns re-rank: the skills the posting names come first, each marked "this posting asks for it", their status from
the resume unchanged; the band stays the role's (one document; the band is calibrated on the role). The rail says "N of
the M skills this posting asks for are on your resume" above the role sentence, and the fit screen says the same with
"Paste another" and "Forget it". The posting never leaves the browser.

The reader is the pipeline's, not the resume matcher's. The first draft reused the course reader (`readCourse`): against
the pipeline's tags on the 99 golden postings it showed 99% of them and 8,057 skills the pipeline does not tag, because
a resume is read with resume-language extras, sub-skill hints and transfer vocabulary that a posting must not get.
`Matcher.tagPosting` runs the taxonomy's own patterns over the whole text, after a port of the pipeline's cleaner
(`BOILER_RE`, `ABOUT_RE`, long lines split into sentences, apostrophes straightened, a letter outside ASCII read as a
word character the way Python's `\b` reads it) plus the one thing the pipeline is given and a pasted posting is not,
the employer's name: it is inferred as the capitalised phrase that opens two or more lines, and its self-description
lines are dropped anywhere; a single such line only at the top or under an "About" heading. `evals/posting.mjs` (in CI)
pastes the 99 golden postings and holds the browser to the pipeline: at least 80% of each posting's tags shown, never a
skill it does not tag; today 2,318 of 2,321 shown and 0 extras. `web/data/taxonomy_mba.json` was regenerated so the
browser reads the step 7 patterns the pipeline reads (the graphs were not; they wait for the re-extraction).

What this is not: a posting-specific band or score. The posting changes the order and the marks; the verdict stays
the role's, by design.

### Step 10 — what GradBuddy reads from the atlas (`docs/gradbuddy-contract`, 2026-10-25)

`docs/GRADBUDDY_CONTRACT.md`, one page, no new code: the files and functions another program reads, with their shapes
and ids. The MBA index and the role files (roles with `defining`, `asks`, `entry`, `sponsorship`; skills with `kind`,
`how_shown`, `fields` including the `role:<id>` overrides, shares), the product graph, the taxonomy and sub-skill
files, `web/match.js` in node (`createMatcher`, `match`, the row statuses `evidenced` · `transferable` · `presumed` ·
`thin` · `through` · `gap`, the tiers, `tagPosting`, `pickCarriers`, `bandOf` and the bands files), `web/evidence_text.js`,
the browser readers in `web/atlas.js` (`readCourse` and `readPosting` by kind, `grid`, `areas`, `carriers`, `us`), the
relevance thresholds and the campus file, and the privacy rule (what never leaves a browser, and the two things that
do). It says what is stable (ids, statuses, tier and band names, paths, signatures) and what is not (shares, counts,
dates, the editorial lines, the patterns, the cut points).
## Scheduled jobs off the Macs, and one store for what git ignores (v17, 2026-10-26)

Two things kept failing for one reason: jobs scheduled on the owner's two Macs failed when the machine was asleep,
away, or missing a file the other machine had (the 2026-10-25 roster re-scrape: classes.cornell.edu down, `db/.env`
on the other Mac), and a thread landing on either machine found half the working data missing (the taxonomy thread
could not run the calibration: 264 of the 304 sample resumes were on the other Mac). The rule this change builds
toward: a fresh machine, or a fresh cloud session, gets everything it needs with one command, and nothing that runs
on a schedule depends on a laptop being awake. Three kinds of work, three homes: Claude work stays in Claude's cloud
scheduled tasks; deterministic compute (scrape, extract, build, calibrate) runs on GitHub Actions on a cron with
Supabase as the only state; nothing in the two repositories needs a Mac any more. The owner's decisions of
2026-10-26: the scrapes run on GitHub-hosted runners after one trial run; a blocked family gets a self-hosted runner
on the Mac mini; secrets live in each repository's Actions secrets and in the password manager, nowhere else; the
raw transcripts move to a private, service-role-only bucket; the GradBuddy student workspace is out of scope.

- **One store** (`pipeline/store.py`, step 1, #101): the private `atlas-store` bucket, one manifest per store
  (`evals`: the sample and private resumes; `caches`: `data/experiments/` except `scratch/` and `_trash/`; `logs`).
  Push never deletes; pull never overwrites a newer local file; `bootstrap` is the fresh-machine command. The same
  shape in the research repository as `tools/private_store.py` over `research-private` (step 5).
- **One row per run** (step 2, #107): `public.runs` (`pipeline/sql/002_runs.sql`, service role only) and a
  `RunRecorder` in `pipeline/log.py` that writes the row when the stage's process ends: the summary line's counts,
  the WARNING and ERROR tallies, the host, the log path. `python -m pipeline.runs` reads it. Nothing in a row is
  content.
- **The jobs** (step 3, #103; step 4 in the research repository): `refresh-mba.yml` weekly, one scrape job per
  ATS family (25) and a build job that opens the data pull request; `refresh-product.yml` monthly; `rescrape-sp27.yml`
  weekly with three attempts ten minutes apart and a pull request only when the roster changed; `load-catalog.yml`
  on every push to `main` that touches the curated JSON. No job pushes to `main`. The scheduled runs are gated on a
  repository variable, set after the runner trial (`evals/runner_trial_2026-10-26.md`); the trial could not run
  from the thread (the workflow must be on `main`, the secrets and the bucket did not exist), so the report holds
  the shares, the command, the comparison method and the decision rule, and `evals/runner_trial.py` fills in the
  results from the logs.
- **The pages**: `docs/WHERE_THINGS_LIVE.md` (every path git ignores, where its contents live, the jobs table),
  `docs/OWNER_CHECKLIST_2026-10.md` (what only the owner can do, in order), `docs/SELF_HOSTED_RUNNER.md`.

What the thread found and decided on its own, recorded in the pull requests:

- The brief's premise of one Supabase project does not hold: the backlog is in the project named GradBuddy
  (`joanndudsiqrfoemwogm`, the default URL of `pipeline/backlog.py`), the catalog in gradbuddy-catalog
  (`qqkzbzwmpkrmlicoxijy`); both in one organisation, so the Pro plan covers both. Each repository stays on the
  project it already uses; the `runs` table is in the GradBuddy project for both (the research repository gets a
  `SUPABASE_DB_URL` secret for it). Consolidating is a migration for later, not a condition of anything here.
- The demand-gen thread's first pull request (#91) had not merged when this thread started; the branches were cut
  from `main` as it was, stacked on one another, and touch none of that thread's files. The whole v16 stack merged
  while this thread ran, and the branches were rebased onto it (two doc conflicts, both sections kept).
- A pull request opened with the workflow's own token gets no CI run (GitHub's rule), so the build jobs run CI's
  commands themselves and report them; an optional `ACTIONS_PAT` secret opens the pull request as the owner instead.
- `pipeline.scrape` gained `--no-snapshot` so 25 family jobs do not each upload the whole role set; the build job
  snapshots once. `rescrape_sp27.py` exits 1 on a failed subject so the job's retry loop retries.
- A stage that ends with `sys.exit("message")` after no ERROR line records `ok = true`: Python gives an `atexit`
  handler no exit code. The stages log an ERROR before they fail.

## The cohort hook (v18, 2026-10-26)

The frame (owner, 2026-10-26, not to be reopened). On 2026-10-25 the fellowship's mentors judged the atlas's
résumé-and-fit flow undifferentiated: a motivated student gets most of it from Claude in one prompt, and the flow reads
as another applicant-tracking-system tool. The owner agrees. The atlas is therefore no longer GradBuddy's front door.

The atlas is two things now. **GradBuddy's grounding layer**: the postings, the taxonomy, the graphs, the course
registry; `docs/GRADBUDDY_CONTRACT.md` stays the contract, and the first consumer is built in a separate thread in
`gradbuddy/` (an atlas-grounded "shadow apprentice map": a five-level project ladder for one student and one role,
reading `web/data/` files by path). None of that is built here: the atlas still runs no model at runtime and generates
no per-person prose beyond data-built sentences. **One public surface: the Spring 2027 class picker** (`#/classes`,
`web/classes.js`, `web/catalog.js`, `web/data/sp27_campus.json`), because every Cornell Tech student must pick classes
before pre-enrollment (Nov 10–12) and "which classes move me toward the role I want" is a question nobody else can
answer. The picker is the hook that recruits for the owner's first paid cohort: a hand-delivered, paid, six-week
program for five graduate students at Cornell Tech and IE New York pivoting into tech, each with a named target role,
each shipping two or three projects aimed at it by Dec 19, with a weekly session. Applications open Oct 31; the atlas
captures them and promises nothing it does not do itself. The price is never shown (the owner states it in his
reply); the word "paid" is.

What gets no new work, here or in later threads: the fit screen, the role rail, Explore, About you and the games
stay as they are. Not removed, not promoted. The one change they get is the cohort application replacing the waitlist
wording (step 1). The privacy posture is unchanged: the résumé, the syllabus, a pasted posting and every skill list
never leave the browser; a waitlist row carries an email, where the click was, the role, the stage, the program and
the fields, and, new in step 1, one optional short sentence the person types knowingly; events carry no text, ever.

Four steps, one branch and one PR each: the reframe in the documentation (`docs/atlas-is-grounding`), the waitlist
becoming the cohort application (`feat/cohort-application`), the picker's instructor and content facets
(`feat/picker-facets`), and the IE New York roster, discovery first and gated on what IE publishes (`data/ienyc-roster`).
What each built is below as it lands.

**Built, step 0** (`docs/atlas-is-grounding`): this section; the "Later" items that invest in the fit flow moved under
"Frozen with the fit flow"; `README.md` opens with what the atlas is now; the contract names its first consumer and
the files it reads. No code.

**Built, step 1** (`feat/cohort-application`): the waitlist box is the cohort application box, one component
(`applyBox` in `web/app.js`, its copy the pure table `Apply` beside `Stage`) everywhere the waitlist was: the rail's
three placeholders (sources `show`, `build`, `ways`, still opened by their links, now labelled "· Cohort 1"), the fit
screen's foot (`fit`), the start screen in its own section under the stage question (`start`, new: the start screen had
only a privacy line before) and, new, the class picker's result view at its foot (`classes`), introduced by one
data-built line ("These are your gaps for <role>. Cohort 1 closes gaps like these with real projects.") when a role is
chosen and the fit leaves gaps, else the box alone; the picker records its chosen role as the role on screen. The box
has two fields, the email and "The role you want, in your words" (optional, 200 characters, single line); the button
says Apply; a 2xx or a 409 reads "Applied. Wally replies within two days."; the privacy line says what is kept. The
sentence is the one free-text field in the whole capture: `Capture.waitlist` sends `note`, trimmed and cut at 200,
only when typed; events carry no text, by construction. `pipeline/sql/2026-10-26_cohort.sql` (applied by the owner,
never by a thread) adds the column with its check, extends the `source` check with `classes` and the event names with
`waitlist_classes`. `pipeline.funnel` counts applications by source and prints the sentences only under `--notes`,
with the email to reply to. `#/about` says the sentence is kept if you apply. `evals/stage.mjs` checks, for every
stage, that the first call to action on the start screen and on the rail is the application box (`Stage.cta` begins
"Cohort 1") and that the screens draw it from `Apply`. Tests: the note sent, left out when empty, cut at 200; the
script's names and sources equal the latest migration's. The price is nowhere on screen; "paid" is.

**Built, step 2** (`feat/picker-facets`): what already existed in the picker: the text search (`S.q`, over the codes
and the title only), the subject chips, the "Covers a gap" chip and the professor card. Added, in the brief's order:
(1) an **instructor facet**, a select over every instructor of a section this term (`Catalog.instructorList`, from the
cards' instructor fields as `catalog.js` reads them, one entry per person, alphabetical by surname, the slug kept);
choosing one filters the cards (`filterCards` gains `instructor`, by slug when both sides have one, else by name) and
shows "About <name> →" to the professor card, or one line saying the roster has no profile; (2) the **content search
covers the description and the outcomes** (`matchField`: code, title, description, outcomes in that order; never
`roster_syllabus_md`, never `research_note_md`, the rule in `catalog.js` stands), and a card whose match the person
cannot see on it carries a small label, "in outcomes" or "in description"; (3) the **professor card reads the person's
gaps**: with a role chosen in the picker and a fit on file, "Your gaps" lists which of the person's gaps this
instructor's classes this term cover, each with the codes that cover it (`instructorCards` picks the cards,
`instructorGaps` joins the picker's own per-card reads, `readCard`, core first), or one line saying none; the public
facts stay as they were, and nothing is a rating or a review. Tests on synthetic rows: the instructor list, the match
field and its label, the join. No change to relevance bands or thresholds; desktop only.

**Built, step 3** (`data/ienyc-roster`): discovery first, from public pages only, filed as
`../GradBuddy Project/discovery&research/course_catalog/SP27_ienyc/README.md` in the shape of the Cornell Tech one.
What IE New York College publishes: no roster (no sections, times, instructors or syllabi), but a College Catalog
2026-2027 with every course's code, credits, prerequisites and description, and one study-plan page per program
placing each course in a term. Five master's programs, not four, and not the four the campus file named: "Data
Science & Decision Analytics" was a Cornell Tech program name; the real fifth and fourth are Global Business &
Sustainability and Strategic & Creative Marketing. Three terms (an August term of four weeks, a fall and a spring
semester of 15 weeks; the spring runs Jan 19 to May 10, 2027), a real selection window (the specialization course
selection deadline, Dec 17, 2026), no instructors named anywhere, and a student email domain the public pages do not
show (every staff address is `@ienyc.edu`; the catalog says students get an "IENYC email address"). The gate passed
(all five programs have a public course list with descriptions), so the build followed: `fetch_catalog.py`,
`build_dataset.py` producing `sp27_ienyc_classes.json` (68 courses in the Cornell Tech record shape, nulls where IE
publishes nothing, `eligibilityCategory` the program id or `ienyc_shared`, the study plan's term per program with
the spring-2027 reading and its basis on every record) and a `db/` loader with a `campus` column migration, written
and not run. In the atlas, data only: the `ienyc` campus entry has the five programs with their catalog names and
groups (verified, `unverified` dropped), each seeing its own courses and the shared ones, `pre_enrollment` set to
the Dec 17 deadline, the start card and the closed notice saying the courses are being loaded, `signin_domains`
still empty and `catalog` still false. Three things wait for the owner: apply `db/schema_ienyc.sql`, run the loader,
and confirm the student email domain; and one code line waits before `catalog: true`, under Later.

## The four verbs behind a door (v19, 2026-10-29)

The frame (owner, 2026-10-29). One site. A **door** (`#/`): a welcome screen that says what GradBuddy is and asks for an
email and "What are you studying?"; everyone can skip it. The email is capture and routing, never a credential: nothing
behind the door is private, and no screen says "sign in". **Home** (`#/home`): four verbs, which are also the top bar.
**Find jobs** (`#/jobs`): one search over every open US posting of both role sets, with filters; with a résumé on file,
each card says how many of the skills the posting asks for are on it. **Explore roles & build skills** (`#/skills`): a
launcher (roles by field, a résumé drop) into the fit screen and the role rail as they are, ending in a coming-soon door.
**Find classes** (`#/classes`): the Spring 2027 picker on a public catalog file, no sign-in anywhere. **Networking**
(`#/network`): who to meet for the roles a person wants, and the faculty on campus; ends in a coming-soon door. The doors
are Tally forms with a native fallback; the cohort application box, the sentence field and the word "paid" leave every
screen; intake says coming soon and takes an email. The site still runs no model at runtime, writes no per-person prose
beyond data-built sentences, and nothing uploaded leaves the browser. The Oct 31 demo shows the owner's current checkout;
the Classes path is previewable by Nov 5 and merged by Nov 7; pre-enrollment is Nov 10–12.

Phase A (nothing in the tree) built a mock kit, a flow map and clickable mocks per surface on real data in
`data/experiments/scratch/surfaces/` (gitignored; swept at the end of the thread). The owner's round-1 review decided:

1. **No A/B arm on the door.** Everyone sees "Skip for now". The door is a welcome screen, not a gate: what GradBuddy
   is, that a few offerings are ready to share, what is inside, then the email, a line that some parts are for students,
   then the skip. "Enter your email to get in" was too harsh. The placeholder is `user@school.edu`.
2. **The Cornell gate is the NetID shape**, not the domain: two or three letters then one to four digits at
   `cornell.edu` (`wk332`, `ub47`, `khg9`). A matching address opens Find classes. Every other address is still kept,
   and the Find classes card stays on home for everyone, grayed, with a line that says it is gated for now.
3. **Home is a 2×2 grid**, one data-built line per card: Find jobs counts the postings open at the last scrape and the
   companies ("over 25 thousand jobs … from over 1,500 companies", never typed); "Explore roles & build skills" counts
   the roles; Find classes names the term, the campus and the class count; Networking says "faculty on campus" and no
   more, since students outside Cornell have none.
4. **Find jobs keeps the filter rail** (J1) and gets a real clean-up of its search after an audit of the popular job
   aggregators (round 2).
5. **The launcher is roles two thirds, résumé one third** (S3): browse by field, click a field then a role, or search;
   a role in several fields shows under each (none is today); after a résumé, the match details show lightly.
6. **The class picker drops the program picker**; "Rate for" becomes "Match to roles", a multi-select; the matching is
   tuned on the test résumés first and the tuned cases become evals (round 2).
7. **Networking is not event prep.** It is navigating who to meet: hiring managers, people in the role, faculty, alumni.
   Round 2 plans it afresh.
8. **The stage question** ("Where are you in your search?", v16 step 2) stays in About you, step 2 (the owner's
   pick on 2026-10-29, after the round-2 explanation). Nothing on the door, nothing on the launcher.
9. **The round-2 and round-3 picks (2026-10-31).** Find jobs: J4, search first with counted facets, on the
   aggregator audit's search spec. Explore roles & build skills: S5, S4 at screen width (roles two thirds of the
   screen, the résumé the right third). Networking: N6, the any-school "who to meet" frame with N5's prep card in the
   right third; no draft names a school. Find classes: the tuned matching with the field tie-break, and its cases as
   evals. The owner: "we're on the right track".

Phase B, one branch and pull request per step, each on the one before: B1 `chore/hosting` (this section opens with
it), B2 `feat/door-home`, B3 `data/catalog-public` (the owner tests in a preview before anything after it), B4
`feat/find-jobs`, B5 `feat/skills-network`, B6 `feat/plain-copy`, B7 `feat/doors-tally`, B8 `docs/four-verbs`. Every
suite stays green at every step. What each step built is noted under it below as it lands.

### B1 — hosting (`chore/hosting`, 2026-10-29)

Built: README "Hosting" (a Vercel project `gradbuddy-atlas`, root `web`, framework Other, no build; the owner creates
it); `tests/web/assets.test.mjs`, which fails when `web/index.html` names a local script or stylesheet that is not on
disk, when a path is absolute, when a token import is missing, or when a remote script pins no version. Nothing in
`web/` changed.
### B2 — the door and home (`feat/door-home`, 2026-10-29)

Built: the door at `#/` (an empty hash too): "Welcome to GradBuddy.", three short paragraphs on what GradBuddy is,
that a few pieces are ready to share and what is inside (the role count from the index, rounded down to a multiple
of 10), then a native form: the email (placeholder `user@school.edu`, not required), "What are you studying?" (the
five groups of About you's first question), the line that some parts are for Cornell students, Continue and "Skip for
now". Both buttons keep what was typed in this browser (`door.email`, `door.where`, `door.seen`), a program answer
fills About you's first question, and the person lands on the deep link they arrived on, else `#/home`. The email
never goes in the URL and nothing is sent anywhere (B7 adds the Tally form and the events). The pure table `Door`
beside `Stage` and `Apply` holds every string (`COPY`), the gate (`opens`: a Cornell NetID, two or three letters then
one to four digits at `cornell.edu`, decision 2), `next`, `bounce` and `verbs`; `tests/web/door.test.mjs` checks them
and that no string says "sign in", "cohort", "paid" or "apply", uses one of the five banned words, or runs a sentence
over 20 words. Home at `#/home`: "What do you want to do?" and the four verbs as a 2×2 grid (one column under 640 px),
each with one line built from the data: Find jobs counts the open US postings of both role sets and the employers
behind them ("over 25 thousand … from over 1,500 companies", rounded down, the product set added once its file
arrives), Explore roles & build skills counts the roles, Find classes names Spring 2027 at Cornell Tech and is grayed
(no link, `aria-disabled`, "For Cornell students for now. Enter a Cornell address to open it.") until the email on
file opens it, Networking says "faculty on campus" and no more (decision 3). Under the grid, "More about you" to
`#/you`. The four verbs are the top bar after the brand (Find classes only when the address opens it; the bar says
"Explore roles" for the second), the current one marked, the brand to home; the breadcrumbs and the theme switch stay.
A deep link bounces to the door once: any route but the door while `door.seen` is unset draws the door over it, and
Continue or Skip lands on it. The stage question is nowhere on the door or home: it stays in About you, step 2
(decision 8). `#/jobs`, `#/skills` and `#/network` exist now so the hrefs never change; until B4 and B5 land, `#/jobs`
and `#/skills` draw Explore (the fields, then a field's roles: the closest thing to "pick a role" today) and
`#/network` draws the event screen of the field the person's answers and resume point to, else the biggest field.
The start screen is gone: its stage cards, the games carousel and its application box; `#/play/<slug>` and the games
stay reachable from the role pages as before (a game's "Quit" in `gameshell.js` now goes to `#/home`, since `#/` is
the door). `Stage.startRoute` and the start case of `Stage.firstAction` went with the
screen, and `evals/stage.mjs` no longer checks a start screen: the reason is at its top, and it keeps every case for
About you, the rail and the application box on the rail and the fit screen. The door copy's "Inside" sentence is
the owner's, cut to 19 words. Home's job and company counts come from the MBA index's meta alone: the product set's
postings sit in a 9 MB file home does not load, and a number that changes once a file arrives reads as broken; B4's
`jobs_open.json` carries the count of both role sets, and home reads it then. An unknown route now shows home, not the
first screen.

### B3 — the picker on a public file (`data/catalog-public`, 2026-10-31)

Built: `pipeline.catalog_export` runs the course catalog's own loader in its dry-run mode (the JSON in the research
folder is the source of truth; no network, no `.env`) and writes `web/data/catalog/cornell_tech.json`, the rows the
picker reads (125 classes, 116 professors with `profile_md`, sections, meetings, cross-lists, prior offerings, the
roster date), and `web/data/local/catalog_full.json` (gitignored), the same rows plus the prior-term syllabus digest.
The public file never holds the digest or the research note: the export asserts it and `tests/web/catalog_files.test.mjs`
checks it. `node pipeline/catalog_tags.mjs` reads the local copy once, runs `Atlas.readCourse` over description,
outcomes and digest per class code, and writes `cornell_tech_tags.json`: the skills each class names outright
(strength one or more: a sub-skill hint alone no longer counts, the first of the tuning changes), with the sha256
of both taxonomy files, so a stale tags file fails the tests and a taxonomy change means a rerun (CLAUDE.md).
`web/catalog.js` reads the two files the campus entry names (`catalog_file`, `tags_file`; `CONFIG.CATALOG_SOURCE`
is `"files"`) and opens no database client; the supabase-js script tag, the sign-in form, the session gates and
`navSync` are gone, `#/signin` says sign-in is off and goes home, and the Supabase URL and key in `config.js` serve
`capture.js` alone. With one roster loaded the picker asks no campus question. The owner's decisions landed: no
program picker and no "Show all" (the eligibility label stays on every card); "Rate for" is "Match to roles", a
multi-select of chips, and several roles combine their asks and gaps through `Catalog.combineRoles` (a skill is a gap
when any role leaves it open, weighted by the sum of their shares over the number of roles, core when core for any);
with no résumé on file the filter row holds the shell's résumé drop (C1), and "Read my fit" reads it in the browser.
The matching is the tuned run of the round-2 study plus the field tie-break: generic skills count half in the
relevance score and are left out of the gaps covered; the Gaps sort orders by the share of the gaps covered, then the
relevance score, then `Catalog.inField` (a class whose subject belongs to the chosen roles' fields, `field_subjects`
in the campus file, data not code), then code; when no class covers any gap the list says so once and orders by
relevance. The thresholds were re-cut to 0.270 high and 0.083 medium (from 0.35 and 0.12) so the band shares stay what the old reader gave (about one card in
forty high, one in two medium or high). `evals/run_classes.mjs` runs the eight test résumés over 32 cases (two or
three roles each, and all at once) against the public files, exactly as the picker scores them, and checks
`evals/classes/*.json` (`must_top`, `must_not_top`, `must_cover`, `no_cover`; each file says why); the baseline is
`evals/classes_baseline.md`. Five checks are known failures (named in their spec files with the reason), all of one shape: one small gap such as the Office suite carries a class the role does not need; the run stays green on them and goes red if one starts to pass unnoticed. Deviations from the brief: the picker reads tags, never the digest, so the "live read"
of the brief's third test is the tags command itself, checked against `Atlas.readCourse` on twelve codes when the
local copy exists; the thresholds moved because the strict rule halves what a class names.

### B4 — Find jobs (`feat/find-jobs`, 2026-10-31)

Built: `pipeline.jobs_open` reads the committed graphs of both role sets (`web/data/graph.json`, the product set's
US slice; `web/data/graph_mba/<role>.json`, the open rows) and writes `web/data/jobs_open.json`, every open US
posting of either set (31,965 at the Oct 25 graphs: 6,015 product, 25,950 MBA; 1,508 companies; 56 roles) in a
column-oriented shape (tables of companies, locations, roles, titles, skill ids; one compact row per posting with the
flags as bits and the URL after the company's common prefix), 7.4 MB raw and 1.8 MB gzipped, loaded only on `#/jobs`;
and `web/data/jobs_meta.json`, the counts alone, which home reads for its Find jobs line ("over 31 thousand … from
over 1,500 companies"). `Jobs.rowsOf` expands the file once; the pure parts in `web/jobs.js` (`searchJobs`,
`filterJobs`, `facetCounts`, `fitOf`, `fitLine`, `sortJobs`, `dedupe`, `pageOf`, `parseState`, `stateQuery`, the
level words) follow `search_logic.md` from the round-2 audit and have their tests. The screen is the owner's J4: one
search box over title, company, role name, skill names and location (every word must match; a whole word beats a
prefix; title 3, company 2, role 2, skill 1, location 1), Location beside it, a rail of counted facets (Field, Role,
Level as four words, Entry, Employer type, Company with the top twenty then all, Remote, Says it sponsors a visa; a
facet that would leave nothing is drawn plain), fifty cards a page, the posting open in the side panel with every
tagged skill by kind and "Open the posting at <company>" (the existing `posting_link` event; a `jobs` route event
waits for B7's migration), the empty state with each active filter as a chip an × removes, and the hash as the
state. With a résumé on file every card and the panel say "N of the M skills this posting asks for are on your
résumé" (the résumé's skills first and green; never a percentage), Fit is the default sort, and the role filter
defaults to the role chosen on the role, fit or classes screen. Deviations from the brief: `jobs_open.json` is
written by its own stage after `build_graph` (`run_all.sh` and both refresh workflows), not by `build_graph`, so it
can be rebuilt from the committed graphs on any checkout; `first_seen` is carried by `build_graph` into the MBA role
rows from this change on, but the graphs were not rebuilt in this thread (the Oct 26 processed files are here, and a
rebuild moves every baseline), so every row's `first_seen` is null until the owner's data thread runs `build_graph`
for both sets and then `jobs_open`; there is no Newest sort until then, as the spec says. No posting carries pay, so
the screen says nothing about pay.

### B5 — Explore roles & build skills, and Networking (`feat/skills-network`, 2026-10-31)

Built: `#/skills` is the owner's S5 (round 3): a search over every role of both sets (each typed word a prefix of a
word in the label, so "prod man" finds Product Manager), the field tiles with their role and open counts (four a row
from 1280 px, three from 900, two below), a field's roles under the tiles with "Most postings ask for" the three
skills most of its postings name, each a link to the role page; and the right third of the screen for the résumé,
sticky: the shell's drop with none on file, else the band line, "N of the M skills most <role> postings ask for are
on your résumé" for the role chosen, the link to the fit, and the three closest roles as "N of M" (the rough fit's
top three, then the core count per role through the matcher). The pure parts are `web/launcher.js`. `#/network` is
the owner's N6 (round 3): a role (the one chosen on the site, else the top role of the field the person's program
points to), the people types as tabs (a hiring manager, someone in the role now, a recruiter, an alum in the role, a
classmate; faculty on campus sixth when the door's address is a Cornell NetID, read from the public catalog with the
gaps each professor's classes cover), the left two thirds "Who to look for" (titles by level from the role's postings,
the five employers with the most open postings) and "Where to find them" (searches built from the data, each with
what it opens; the professor cards), the right third sticky with the prep card (the company, the opener, three
questions, what to listen for, the draft the person edits and copies, "Add to my list") and the list kept in the
browser. No draft names a school: the opener is "I am a grad student." everywhere (the owner's note on round 2). The
pure parts are `web/network.js`. The `Apply` table is `Intake`: "GradBuddy is coming soon.", one line per surface,
the email pre-filled from the door, "Notify me", "Got it. We will be in touch.", the privacy line; no screen says
cohort, paid, Nov 14 or apply. The rail's three placeholders, the fit screen's foot and the picker's foot open it
with the sources `capture.js` already accepts; the network box keeps its email in the browser until B7's migration
adds its source. `#/about` says what the site is and what it counts, with no cohort. `evals/stage.mjs` checks the
intake heading in place of the cohort heading, with the reason at its top. `tests/web/intake.test.mjs`,
`launcher.test.mjs` and `network.test.mjs` cover the strings and the joins. Left for the editorial pass: the
"Who to look for" level lines run long for roles with many senior titles.

### B6 — plain copy (`feat/plain-copy`, 2026-10-31)

Built: `web/copy.js`, one pure table of every string a screen owns (913 strings in 14 groups: common, door, home,
intake, you, explore, role, fit, jobs, skills, network, classes, about, games), loaded first; `Door.COPY`, `Intake`,
`Launcher.COPY` and `Network.COPY` are views over it, and the screens fill templates with `Copy.fill`. The sentences
`web/evidence_text.js` builds about a skill and the lines built from the data stay where they were. Each string was
rewritten to "How to write" as it moved (the door and home copy, the owner's, untouched): passive lines active
("Nothing is uploaded." → "Nothing leaves your browser.", "Your résumé is read" → "We read your résumé"), "Practise" →
"Practice", the tier headings active, long notes split, "score" gone from the bands tip. `evals/copy.mjs` reads the
table and the two data files the screens show (`sp27_campus.json`, `games.json`) and reports every sentence over 20
words, every passive construction and every stoplist word; for those three the count is zero and
`tests/web/copy.test.mjs` fails on the first offender. For the editorial data files it reports counts into
`evals/copy_baseline.md` and does not gate: `graph_mba.json` 65 long, 46 passive, 17 stoplist of 13,148 strings;
`role_blurbs.json` 2, 5, 0; the evidence quotes 1,886 long (posting text, quoted as it is); the sub-skill files three
and one stoplist words. That editorial pass is a "Later" line.

### B7 — the doors as Tally forms (`feat/doors-tally`, 2026-10-31)

Built: `web/config.js` gains `TALLY: { door: null, intake: null }`; the owner fills the two form ids, and until an id
is set the native form renders, so the site never shows a blank box. `web/doors.js` holds the embed (Tally's script
added at mount time, never in `index.html`; the iframe transparent, left-aligned, dynamic height; hidden fields
`surface`, `source`, `role` and, on the intake, the `email` from the door), the loaded check (only Tally's own
message or a resize counts as loaded: the iframe's load event fires on Tally's error page too, which left a blank
box in the first cut), the three-second fallback to the native form with a "Loading the form…" line meanwhile, the
return handling (`#/home?email=…&where=…` read once, stored as the door stores it, the query cleared with
`replaceState`), and `nativeSubmit`, which posts the native form to `waitlist` with the source `door` or
`intake_<surface>`. The door screen sends `door` when shown (in place of the old `start`) and `door_passed` on
Continue, Skip or the Tally submit; home's cards send `home_jobs`, `home_skills`, `home_classes` (open cards only)
and `home_network`; the intake boxes send `intake_skills`, `intake_classes` and `intake_network`, and the network
box now posts like the others. `pipeline/sql/2026-10-31_doors.sql` (written, never applied by a thread) extends the
two check constraints with these names and adds `surface text` to both tables; no `variant`, since the A/B arm was
dropped (decision 1). `pipeline.funnel` prints the door funnel (shown → passed → each verb) and the intakes by
surface, and guards the `surface` column so it runs before the migration. `tests/web/doors.test.mjs` checks the
names against `capture.js` and the migration text, the fallback clock, the return query and the sources. **Until the
migration is applied, the database rejects the new names: the events are dropped silently and a native Notify me
says it did not go through. Apply the migration before merging this step.**

## AI-forward roles in the scrape (2026-10-30)

The ask (2026-10-29): add AI transformation roles to the jobs scrape, and the new AI product roles ("Associate Product
Engineer" at Book of the Month), with the index and the search logic. Built on `feat/ai-forward-roles`.

**What the research found.** Three kinds of title, read against what the rules already caught:

1. *AI product titles the pm family already reads*: AI Product Manager, Agent Product Manager (Decagon's standalone
   title), Forward Deployed Product Manager, AI Product Lead, AI Product Owner, TPM for AI infrastructure. The product
   graph held 15 "AI Product Manager" and 9 "Forward Deployed Product Manager" postings on 2026-10-29. Nothing to add
   but the pin (`tests/python/test_roles.py`) and the 2026 words in the `ai_ml` specialisation (applied AI, GenAI,
   agents, foundation models, forward deployed).
2. *The builder role between product and engineering*: "Associate Product Engineer" (Book of the Month, New York, under
   the VP of Product: front-end components, back-end automations, agent workflows, owns a feature from spec to measurement,
   ships with Claude Code; candidates from CS, front-end, product management or UX), "Product Engineer" (PostHog's and
   Linear's word for an engineer who owns the product, not the code), "AI Product Engineer" and "Applied AI Product
   Engineer" (builds product features on models that exist, as against the ML engineer who trains them), "Forward
   Deployed Engineer" (the 2026 title with the fastest growth in every recruiter count: OpenAI's board listed 26 on
   2026-10-25, Anthropic's 6; variants Forward Deployed Software/AI Engineer). None was in the scrape: the exclude list
   dropped "product engineer" as a manufacturing job.
3. *AI transformation*: "AI Transformation Lead/Leader/Manager" (the backlog held 37 of them under `transformation`, at
   Writer, Databricks, Santander, eBay, Accenture, Guardian), "Head of AI Transformation & Enablement" (LifeStance, Voice
   Systems Engineering), "Head of AI Transformation" (SimplePractice), "Head of AI and Data Transformation" (BlackRock),
   "AI Enablement Lead" (Experis, Siemens Energy; the most-posted of the enablement titles), "AI Adoption", "AI Center of
   Excellence", "Chief AI Officer". The labelled set split them three ways (transformation, tech_strategy,
   program_manager), so the user's question could not be answered from the graph.

**Not added, with the reason.** AI Engineer, Applied AI Engineer, ML Engineer, Evals Engineer (engineering: thousands of
postings at the Fortune 500 would flood a scrape whose adapters list whole boards; neither a product nor an MBA role);
Prompt Engineer (the 2026 roundups say the title folded into other roles); AI Governance (already the `governance` role,
which names `ai governance`); AI Program Manager (labelled `program_manager`); AI Strategy Lead (labelled
`tech_strategy`); AI Solutions Engineer and Deployment Strategist (sales engineering).

**Decisions.**

1. **`product_engineer`, the seventh product family** (`pipeline/roles.py`): the pattern reads before `pm`, or
   "Associate Product Engineer" is an associate PM. The same words name a manufacturing job, so `HARDWARE_RE` drops the
   titles that say so ("Product Test Engineer", "Mechanical Product Engineer", "Product Engineer - Wafer Fab",
   "Product Engineer (Systems)") and `software_build(text)` settles a bare "Product Engineer" at extraction: software
   words (a stack, a repository, deploys, an AI coding tool) against hardware words (CAD, tolerances, BOM, the plant);
   hardware words that outnumber software words drop the posting, a text with neither keeps the title's reading.
   `roles.family(title, text)` takes the text; `extract` passes the raw description. The scrape searches for "product
   engineer" and "forward deployed engineer" (`SEARCH_QUERIES`); the list-whole-board adapters need no query. The
   resume reader (`web/match.js`) knows the family: `PM_TITLE`, `TITLE_FAMILY`, `PRODUCT_FAMILIES`. "Product
   Applications Engineer" is excluded (two postings of hardware noise read as `pm`); "Product Marketing Engineer" stays
   `pmm` (ClickHouse, Snowflake and Temporal post technical PMMs under it; Texas Instruments' eleven are semiconductor
   marketing, Later).
2. **`ai_transformation`, a 51st MBA role** (`pipeline/roles_mba.py`): outside the 50 of the source list, so batch 2;
   group `consulting_strategy`, covered by `transformation` as `digital_transformation` is. The pattern takes "AI
   Transformation" with the words companies put between (AI & Product, AI and Data, Digital & AI, Gen AI, AI Process,
   AI SDLC), "AI Enablement", "AI Adoption", "AI Center of Excellence", "Head of AI", "Chief AI Officer". The exclude
   list keeps out the people who build (engineer, developer, architect, scientist, research, labs, infrastructure,
   MLOps) and the fields that are their own role (governance, ethics, safety, policy, security, compliance), so "Head
   of AI Governance" stays `governance` and "Head of AI Research" is none. "AI Strategy Lead" stays `tech_strategy`
   and "AI Program Manager" `program_manager`, as labelled. At a consulting firm a consultant stays
   `management_consultant`, whatever the practice (the employer rule runs first there). Three searches ("AI
   transformation", "AI enablement", "AI adoption"). 17 labelled rows (set `ai-transformation-2026-10-30`), two rows
   relabelled with the reason in their note. The rules move 86 stored postings, listed by the integrity eval: 37 from
   transformation, 8 from digital_transformation, 4 each from program_manager, hr_manager and supply_chain (function-scoped
   AI enablement leads in HR and marketing are the role: "Vice President, HR AI Enablement").
3. **A role with no postings yet.** The scrape and the extraction did not run here (this checkout has no `.env` and no
   backlog), so the role exists in the rules and holds nothing. `build_graph` writes it to `roles` with `n` 0, gives it
   an empty file and lists it in no group: the interface reads the groups, so it shows nothing until the postings come;
   `Atlas` leaves it out of the distinctiveness baseline. The integrity eval reports the stale postings (stored role
   against the current rules) and a role those postings would fill as waiting for `pipeline.extract --roles mba`,
   instead of failing on "a role with no US postings"; the graph eval expects the empty role in no group; the matcher
   eval asks no bands of it. `evals/pipeline_baseline_mba.md` and `evals/baseline.md` are rewritten from this state.
4. **What the next refresh does.** `refresh-mba` (weekly) re-extracts with the new rules, so the 86 postings move and
   the role appears, and its scrape runs the three new searches; `refresh-product` (monthly) runs the two product
   searches and the list-whole-board adapters start keeping product engineer titles, then extraction reads their texts.
   Nothing in this change needs the owner's hand beyond the merge.

**Later** (also under Later): sample resumes with a product engineer line for `evals/run.mjs` once the family has
postings to score against; the `rough_fit` and `calibrate` reruns that give `ai_transformation` bands; Texas
Instruments' "Product Marketing Engineer" noise in `pmm`.

## IE New York behind a switch; the sign-in flag that v19 made moot (2026-10-28 to 2026-10-31)

The owner's asks of 2026-10-28, on `feat/open-read-flag` (PR #112): pause every sign-in gate behind a flag so the whole
flow can be tested, and put everything IE New York behind a second flag. The first was built as `CONFIG.CATALOG_OPEN`
(the picker, the professor card and the rail reading the roster with no session, a local copy of the catalog when the
database refused, and the application box retrying a row the unmigrated `waitlist` refused). On 2026-10-31 v19 (B3)
landed on `main` first: the picker reads public files (`catalog_file`, `tags_file`), no screen opens a database client
or asks for a session, and `#/signin` is one line then home. Every gate that flag paused is gone, so the merge dropped
the flag, the local-copy script and the anon-read policy file (`pipeline/sql/2026-10-28_open_read.sql`, never
applied) rather than carry dead switches; nothing on `main` needs them.

**What stays: `CONFIG.IENYC_ENABLED`, off.** The `ienyc` campus entry carries `enabled_by: "IENYC_ENABLED"` (campus
facts in data), and `Catalog.campuses()` returns a campus only while its switch is on, so every surface that reads
the list (the chooser on `#/classes`, the start card and its neutral title, `campusFor`) is Cornell Tech only; a
stored `classes.campus` of `ienyc` or an IE program id resolves to Cornell Tech. The IE data (the entry, its five
programs, the loader and dataset in the research folder) is untouched; flipping the switch brings it back. The
About-you hint in `web/copy.js` still reads "MBA, Tech MBA, Master in Management, Master in Finance": degree names, not
a campus, and `Copy` is a pure table the copy evals check, so it stays as it is.

## The apprentice map as a skill tree and a quest map (v20, 2026-10-31)

The frame (owner, 2026-10-28 and 2026-10-31, revised on 2026-10-31 after the first design round). **Build skills has
two tiers.** Everyone gets the free tier: a role, a résumé, the fit, the gaps, the coming-soon door. A person the
owner has invited gets the full tier: their apprentice map, in the atlas. **The gate is a real sign-in**: Supabase
Auth with sign-ups off; the owner invites each person from the dashboard; sign-in is a magic link to any invited
address, no campus rule; it gates the maps and nothing else. **Public facts as files, private artifacts behind
sign-in**: a map quotes one person's résumé, so it lives in a private bucket under their user id, never in a
repository; the name on the page is made up. **The atlas renders; GradBuddy generates**: the `/apprentice-map`
skill in `gradbuddy/` writes `map.json` by hand, per student, offline; the atlas reads it and draws it with its own
tokens; no model runs in the atlas, no chat, and feedback is captured without a model and read by the owner. **Three
levels and a reach**: Level 1 "Fundamentals" (I do), Level 2 "Three demos in a day" (we do), Level 3 "One project,
real users" (you do), then one optional Reach card; levels 4 and 5 of the Shadow Apprentice method are gone (the
founder arc). **The site promises only what it does**: a person without a map sees the free tier and one line, "Have
an invite? Sign in."

Phase A (nothing in the tree; `data/experiments/scratch/map/`, swept at the end of the thread) wrote a walkthrough of
how a map is made with every rule numbered, a flow map, a mock kit built from the real atlas and the real example
(`gradbuddy/apprentice/examples/pmm-nyc`, a fictional person against a real posting), and clickable mocks per
group, each checked by a critic that built none. Two rounds.

**Round 1 (2026-10-31).** The owner kept: **K1**, the card as a side panel over the tree; **F1**, three buttons ("I'll
build this" · "Not this one" · "Change it") and a note, saved beside the map in the private bucket and read by the
owner with a script; **E1**, Build skills opens the map first for an invited person, the free tier behind one link;
**P1**, a shipped mission turns its skills to "shows" with a date; and the print page. He rejected every tree (one
cluster per skill area, columns, rings): too many words, signs and lines; a card tied to several nodes read as
weird; the legend must be one thin bar at the top. Three changes followed.

1. **One tree per class of roles, not per role.** The class is the one to four roles a person picks that share a
   field; the map is built on the first role at the first company. The tree's nodes are the class's core skills
   only (half or more of a role's postings), credentials out: 19 for the marketing class against 38 core-and-common
   nodes for one role. Behaviors (communication, ownership, execution and the like) are one "How you work" line,
   never nodes: the atlas credits them only through other work. A node sits on the **trunk** (every role in the
   class asks for it), a **shared** branch (two or more) or a role's **own** branch (one). Its state is the best
   across the roles' reads. No lines at rest; the co-asked edges draw only while a node is open, three at most, and
   never mean "learn this first". The common tier sits behind one link, "More skills these roles sometimes ask for".
2. **The quests on a quest map, apart from the tree.** Worlds in order (the three levels, then the Reach), missions
   inside; a world clears after k of its n missions (2 of 6, 2 of 3, 1 of 1 by default, set per map by the
   generator; the Reach never clears or blocks); "Not this one" takes a mission off the world and off n at the
   republish. A card no longer hangs off nodes on the picture; it names the skills it builds, and a node's panel
   lists the missions that build it.
3. **The read is never a count.** On the eight test résumés across eight roles (`evals/resumes/`), a pivoter shows 2
   to 8 of about 38 nodes and an experienced product manager 27; the count is honest and crushing. Measured on the
   way: a quarter of a role's nodes were behaviors no résumé line can unlock on its own; the matcher status
   `transferable` ("shows in other words") fired on none of the 72 pairs; `presumed` fires only for people who held
   the role; the band was always kinder and truer. So the screen leads with the band in words, then "What you
   already bring" (every skill the read found, each under the résumé line that showed it), then "The gaps your
   quests aim at" (the posting's, at most eight); nothing counts the rest. Two matcher candidates (the transfer
   vocabulary; a craft skill counted as named when its artifact is on a line) are a thread of their own, eval-gated.

**Round 2 (2026-10-31).** The owner approved **T4**, trunk and branches; **Q1**, the overworld (four worlds on one
path, numbered stops, "You are here", a flag when a world clears); **D1**, band, what you bring, the gaps. Three
defaults in the build plan stand unless he says otherwise: the missions cover the first role's gaps (a gap of another
role in the class with no mission reads "No mission builds it yet"); the k of n defaults above; the student sees their
own past feedback on a card, and the owner's reply once republished.

The rules, as approved (the walkthrough's numbering). The nodes (R1, revised R22), the archetypes as the role
screen's areas (R2, folded into R24's places), depth as the senior lean (R3; on the tree only as the "senior roles ask
more" mark), the co-asked edges (R4, revised R25), the four states from the matcher's statuses (R5: evidenced or
through → shows; transferable → shows in other words; thin or presumed → must evidence better; gap → must build),
the line that showed a node (R6), the posting's named skills marked and aimed at first (R7), the three "why" lines
each quoting its source and checked word for word (R8, R10, R11), the gap sentence from the synthesis (R9), the real
project in the form the strangest fit gives it (R12), classes from the roster only (R13, R14), one Level 1 card per
archetype with a core gap and at most six (R15), exactly three demos on the marked gaps (R16), exactly one real project
with named users as a kind of person (R17), a reach only when the gap sentence names a thing nobody has built and more
than one term is left (R18), cut never pad (R19), the atlas never writes to a map (R20), only a choice, a note and a
card id go up (R21), the class tree (R22 to R26), the worlds (R27 to R30), the read on screen (R31).

Phase B, one branch and pull request per step, each on the one before: **B1** in `gradbuddy/` (files written, the
owner commits), **B2** `feat/map-gate`, **B3** `feat/map-tree`, **B4** `docs/map`. What each built is below.

**Built, B1** (`gradbuddy/apprentice/`, 2026-10-31; the owner commits): `INTAKE.md` takes `roles:` (one to four atlas
role ids of one field, the first the map's role; a lone `role:` still reads). `ground.mjs` reads every role, writes
per role the core and common skills and the matcher's read, and the class tree (the union of the roles' core skills,
credentials out, behaviors apart, `place` trunk · shared · own, the state as the best across the roles, `grows`,
`posting_names`, the line that showed it), `more`, `posting.names` and the read (`band`, `brings`, `marked_gaps`,
`how_you_work`) into `grounding.json`. New `assemble.mjs <slug>` copies those deterministic parts into `map.json` as
version 2 and writes `worlds` from the cards with the k defaults, keeping every hand-written part and any `clear`,
`shipped`, `changed`, `declined` or `reply` the owner set. `check.mjs`: levels 1, 2, 3 and `"reach"` only; Level 2
exactly three, Level 3 exactly one, the Reach at most one; `worlds` with `clear` at most the count; `tree` and `read`
present with every id in the taxonomy; every sentence of a "why" line at most 20 words and no percent sign; a card
skill off the tree prints a note and does not fail; an optional second argument names a map file, for the tests.
`SKILL.md` carries the class, the three levels and the reach, and R15 to R19 in its own words; `assemble` runs after
the cards and before the check. `render.mjs` and `template.html` draw the three levels and the Reach with each
world's "Ship k of these n" line and the class tree as a list by place (the owner's check view). The example:
`roles: pmm, marketing_manager, growth_manager, brand_manager`; level 4's Claimkeeper is the Reach, level 5 is gone,
every "why" line rewritten to sentences of at most 20 words with no percentage and no change to any quote, one source
title shortened to drop a real person's name; 19 nodes (3 trunk, 6 shared, 10 own), 6 behaviors, 14 more, 11 cards.
Six broken copies of the map each fail the check with one line; the real one passes with two notes (`data_driven` sits
off the tree on two cards).

**Built, B2** (`feat/map-gate`, 2026-10-31): `MAPS_ENABLED: true` in `web/config.js`. `web/auth.js`, a classic script
with no Supabase library: the magic link to an invited address only (`/auth/v1/otp` with `create_user: false`), the
session read from the link's landing hash (`#/map#access_token=…`, the implicit flow) and kept in `localStorage`, the
person's own `maps/<uid>/map.json` read with their token, one feedback file per card written the same way with
upsert; the pure parts (`sessionFromHash`, `feedbackPath`, `feedbackObject`, `refusedMessage`, `MapGate.next`) load
in node. `#/signin` in the invited mode ("Have an invite? Enter the email it came to.", the sent state, "This email
has no invite." when GoTrue refuses, a spent link's line); `#/map` with a session reads the map (plain text until B3),
without one goes to `#/signin`, with a session and no file yet says the map is being written; `#/skills` is E1 (a
signed-in person with a map goes to the map; `?all=1` is the launcher with "← Back to your map"; no session: the
launcher plus "Have an invite? Sign in."). The sign-in and the map never bounce to the welcome door. Every string in
`web/copy.js` (`signin`, `map`). `pipeline/sql/2026-11-03_maps.sql`, written and never applied: the private bucket
`maps` (JSON only, 2 MB) and three policies on a person's own folder (read; insert and update of
`<uid>/feedback/<card>.json`; nothing for anon), with the owner's four steps in its header. `pipeline/map_publish.py
<slug> <email>` finds the invited user by email through the admin API and uploads the student's `map.json`;
`pipeline/map_feedback.py [<email>]` lists the feedback files; both on `CATALOG_URL` and `CATALOG_SERVICE_ROLE_KEY`
(`.env.example`; the gradbuddy-catalog project, the one the site points at) and exit 0 without the key. Tests:
`tests/web/map_gate.test.mjs`, `tests/python/test_map_publish.py` on a fake client.

**Built, B3** (`feat/map-tree`, 2026-10-31): `web/map.js`, the pure parts (`MapModel` in the browser, `require("web/map.js")` in node):
`classTree`, `treeLayout` (the trunk as a bar, trunk nodes on it, shared nodes on ticks beside it, one stem per role
with its own nodes on ticks, nothing threaded on a stroke), `coAsked` (three at most, from the index's edges),
`worlds` (each mission's state from the card's `shipped`, `declined`, `changed` and the person's last answer; `n` with
declined missions off it; `clear`; cleared; "you are here", the first open or chosen mission; the progress line in
words), `questLayout`, `questsOf`, `readLines`, `shippedLook`, `dateWords`, `skillInfo`. `#/map` draws the read first
(D1), one legend bar whose content follows the tab, the quests tab (Q1) and the skill tree tab (T4) with "How you
work" as one line and "More skills these roles sometimes ask for" as a panel, the node panel with its "asked together
with" lines drawn only while open, the card in the side panel (K1) with the feedback control (F1: `Auth.writeFeedback`,
the last answer read back on open, the owner's `reply` from the map), the shipped look (P1) and the print sheet (one
landscape page, the four worlds as columns, the tree's states as dots). A sent choice shows on the card and its stop;
the world's counts follow the map file until the owner republishes. Every string in `web/copy.js`. Tokens only, no
arrowhead, nothing under 13 px on screen, no count of skills anywhere. Tests: `tests/web/map.test.mjs` on a synthetic
map, and the example map when the GradBuddy folder is on the machine.

**Built, B4** (`docs/map`, 2026-10-31): this section; `docs/GRADBUDDY_CONTRACT.md` "What the atlas reads from
GradBuddy" (the map file, what is stable, the privacy rule for maps and feedback); README (the bucket, the two
scripts, the owner's steps, the `web/` bullets); `evals/README.md` "Evals to build" (the layout against a hand-placed
example); the scratch folder swept.

## Transferable on the MBA roles: the vocabulary reaches the pivoter (`fix/transfer-reach`, 2026-10-31)

The ask: on the eight test résumés `transferable` seemed never to fire against an MBA role. Measured first
(`measure.mjs` of the map kit, and a per-hit diagnosis): it does fire, on 148 of the 384 résumé × role pairs (eight résumés, the 48 MBA roles),
from four résumés (course_list, experienced_pm, grad_student_new, pivot_phd_hci); the kit's table adds it to the
"shows" count, so it never shows as its own column (the v20 note above, "none of the 72 pairs", read that table). Where it does not fire, three reasons, counted over every via hit:
the skill also has a direct hit (326), the role does not ask for the skill (312), or there is no via vocabulary at all
for the skill (every MBA-only skill: the 21 skills with via patterns were all product skills). The example pivoter
(pmm-nyc, sales to product marketing) had no transferable node on any role (it has three since this change: measured
when the example was reassembled on 2026-11-04).

Two changes in `web/match.js`, each measured:

1. A direct hit that is only a mention (strength 1: a skills list, a degree line) no longer masks the via lines of
   work: a skill is transferable when every line of work that shows it is a via line. Status only, credit unchanged.
2. Via vocabulary for the MBA asks a pivoter's lines carry: `research` → consumer insights (semi-structured
   interviews, thematic analysis, focus groups); `sales` → market research (win/loss, objections and lost deals),
   positioning and messaging (objection sheets, talk tracks, discovery-call guides), customer-facing engagement (trade
   shows, industry events); `community` → content (a weekly brief, a newsletter, an audience grown to N members). Two
   new `VIA_LABEL`s. On 40 published sample résumés the new patterns fire on two lines, both fair reads.

The procurement pivoter (experienced_with_coursework) still reads no transferable node: its lines name the MBA skills
in their own words (vendors, suppliers, quarterly business reviews), which is direct evidence. A transferable row keeps
full credit, so the example pivoter's Product Marketing Manager score rises from 25% to 55%, "Qualified for the role";
the bands were not recalibrated (the 304-résumé calibration set is not on this machine), which is the next step before
the screens show it.

**Measured and not taken: a craft skill named by its artefact** (`feat/craft-artefact-named`, draft). A line that
names one of a method skill's `how_shown.artefacts` would count as naming the skill (strength 1). On the eight résumés
and the example no tree node changes: the taxonomy patterns already catch the artefacts these résumés write. On the 40
published samples the multi-word artefacts name 28 skills the patterns miss, about 16 of them wrongly ("annual plan" as
a compliance program, "test plans" as controls testing, a dissertation "case study" as customer proof); with single
words too, 184, and "Community Credit Union" reads as content. The artefact lists tell a student what to name; they
are not patterns, and a reader of them would need curated patterns per skill first.

## The first pass on the live site (v21, 2026-11-01)

The owner walked gradbuddy-atlas.vercel.app on 2026-11-01 and sent one list of fixes, screen by screen, with a first
and primary ask: the matcher finds only the skills a résumé names, so his own product-manager résumé never shows
"PRDs & requirements writing", "Enterprise SaaS & B2B" (Dealpath) or "Payments, fintech & banking" (American
Express). Everything landed in one branch, `claude/vercel-feedback-fixes-dba6e9`, built by six agents on one checkout,
each on its own screen, and verified in the browser pane by the lead. Two decisions the owner took up front: the
résumé text leaves the browser once, to a model, and the copy says so (he had promised the opposite everywhere); and
Tally's theme is a per-form setting, so every form exists twice, light and dark.

**The model read** (`web/api/infer.js`, `web/infer.js`, `web/match.js`). After the regex read, the site sends the résumé
text and the ids it already credited to `/api/infer`, a Vercel function at the project's root (`web/`, so `web/api/`;
`web/vercel.json` bundles the three data files it reads). The function asks `claude-haiku-5-5` (the Messages API over
plain fetch, structured JSON, the skill list prompt-cached, the provider swappable through `INFER_PROVIDER`) for the
skills the résumé shows without naming them, each with the line that shows it; it validates every id against the
taxonomy, never offers credentials or behaviours, drops what the regex found, caps the list at 12 and drops any quoted
line that is not in the text. The text is never stored or logged; without `ANTHROPIC_API_KEY` the route answers 503
and the site reads the patterns alone. The browser caches the answer under a hash of the text, so one upload is one
call; "Forget" and "Start over" clear it. In the matcher an inferred skill is the status `inferred` at credit 0.75:
above a mention (0.5), because the model read the line as work; below a line of work (1), so naming the skill still
helps. It counts as shown everywhere a line of work does (covered, extras, the industry slot, the rough read) but
never credits a behaviour through a carrier and never beats a line the résumé has. `Atlas.useInferred` wraps every
matcher the screens get, so the fit, the rail, the launcher, Find jobs, the classes' gaps and Networking all read it
without threading it through. The eval, `evals/infer.mjs`, runs the read over the sample résumés with saved answers
under `data/experiments/infer/` (`--reuse` needs no key or network; `--url` goes through a deployed route, since the
key lives only on Vercel) and writes `evals/infer_baseline.md`; `evals/run.mjs --baseline` is unchanged with no list.
Cost is about $0.002 per résumé cold and $0.001 warm. The read is tested on the whole résumé set, never the eight
samples alone (CLAUDE.md): `evals/infer.mjs` reads the eight and then every published external sample
(`evals/resumes/external/`, the calibration's set, pulled from the `atlas-store` bucket), scores each against its own
role and writes an aggregate. The first full-set runs went through the pull request's preview deploys on 2026-11-01
(`--url` with `INFER_COOKIE` from the deploy's share link, since previews sit behind Vercel Authentication), on the
40 of 495 files this machine held. The first run showed the model writing items and taking them back in the reason
("Not a real signal; omitted", "this item should be dropped"); the route now requires a `sure` flag on every item and
drops a hedged reason or a one-word line, and a stricter prompt then dropped the employer-to-industry reads the owner
asked for first, so the prompt names those as sure by rule and the call runs at effort medium. The run that stands, once the store was pulled (301 of the 495 sources were ever fetched; the rest never
were): 304 résumés read (the eight plus 296 published, 29 files skipped as packet parts without a role or not a
single résumé), 14 inferred on the eight (FinServ Startup → fintech, Stripe → fintech and enterprise SaaS, 5M users →
consumer), none of the eight's expectations lost or gained, 3.4 inferred per published résumé on average (the most:
enterprise SaaS 30, process improvement 27, consumer 24, healthcare 23, fintech 22: the employer-to-industry reads
the owner asked for), 32 band moves up and none down (each résumé scored against the role it was written for, so up
is the right direction; the largest, investment manager 48% → 75%, are the regex under-reading a résumé of the role),
zero credentials, behaviours, unknown ids or unquoted lines, about $0.36 for the set. The run went five résumés at a
time through the preview route (the eval is sequential; a driver script called it per file with `--only <file>`).
Left open: a rate-limit rule on `/api/infer` and a spend cap on the key.

**The door and the forms.** The door's words are the owner's, verbatim, held past the 20-word rule by an exception
in `evals/copy_lib.mjs` that lasts only while the string is his. Ten Tally forms (`web/config.js` lists them): the door
and four intake kinds (skills, positioning, classes, network), each light and dark; the site embeds the one matching
the theme in effect and remounts on a toggle or an OS change (`Doors.themeOf`, `remountForms`). "What are you
studying?" is optional on the door and its answer, which Tally returns as the label, lands in About you as the id
(`whereId`), marked `whereFrom: "door"` so a program the person chose in About you is never overwritten. Each intake
form carries its own line, so the box under Networking no longer promises "personalized projects". A new surface,
`positioning`, backs "Help me improve my positioning →" on the role rail; `pipeline/sql/2026-11-01_positioning.sql`
adds it to the capture tables and the owner applies it by hand.

**Home.** Under the four verbs, About you inline: the three questions and the résumé drop until any is answered, then
a one-line summary with Edit. "Explore roles & build skills" is "Explore careers" everywhere. Every count comes from
the Find jobs file (`openCounts`), so home, About and the search agree; the footer is the "About the data" link alone.
The résumé paste box is gone from every screen: people upload a file.

**Explore careers.** On the launcher a field's roles take the tiles' place, with "← Back to fields". The bar that
compared the fields' counts is gone. A field's chart shows at most 20 named dots, by one rule (`Atlas.fieldChart`):
credentials and tools out (Office suite with them), at most three of the skills every field asks for in their own
lane, then every defining skill of the field's roles and the highest field shares at 10% or more; sub-skills were
never on it. A role's header is "N open postings · N employers". The rail lost the entry-grade paragraph, "Do
something with this" and "Then"; one link remains, "Find classes relevant for this role →". The gap rows offer "Help
me build this skill →" and "Help me improve my positioning →". "Clear all" became "Reset filters" and resets every
filter, the level included, through one pure table (`RoleFilters`): the old handler cleared three of the eight.

**Networking.** With no About you answer, no résumé and no role, the screen opens with the questions. Role and
Company are searchable drop-downs (`web/pick.js`, the one component every screen uses for a choice from a long list).
"A classmate" is gone, so are the type descriptions, the counts, the lead line, the list feature, "Listen for", "Open
with" and the message draft. Employers sort by the role's own open postings (Amazon's 507 Product Manager postings,
not its 965 across the field), professors by gaps covered with a résumé and by the role's asks they teach without one,
and "See more companies in Find jobs →" opens the search with the role and field set. The prep card is the company,
"Where to find them", then "Suggested approach": what to lead with, the ask, three questions, and Copy. A question
never names a behaviour, a generic skill or a credential; it draws on the role's defining skills (the top craft asks
where a role defines none), the person's craft gaps, the company's own postings by title, count and level, and a
posting sentence when one fits in 20 words. The alumni searches carry LinkedIn's school filter for the three Cornell
ids the owner tested, so nobody adds their school by hand.

**Find classes.** Prior offerings are gone; Grading shows only when the roster has it, each part as a percentage;
"Enrollment limited to" and the eligibility tag show only for a known restriction (an unverified one says nothing).
The cards lost the grading chip, the prior-term line and the "You" rating; the GradBuddy band shows only when a
role is chosen. The roster line, the two-columns line and the count line are gone. Sort is Relevance, or Gaps covered
with a résumé, and absent when nothing is chosen (roster order then). Subject stays open; Days, Credits, "Who can take
it" and Professor fold under it, collapsed. The professor card says nothing about identity and lost the ratings
disclaimer.
**The second pass (`fix/live-site-pass-2`, 2026-11-01).** The owner's follow-up after #136 merged: too much dead
space and a sideways scroll on Networking's type tabs; explainer lines under links; the role page's areas open on
arrival. Widths: Networking, the launcher, the role page beside its rail and Find jobs lost their caps (880 to 1200px)
and use the main width; Find jobs' results run in columns of at least 440px, the class cards in columns of at least
540px, home's four verbs in one row from 1280px; leads and About paragraphs stay at 72ch. Tab strips wrap, never
scroll. Gone everywhere: "Each link is a search built from the data. We list no one ourselves.", every "Opens …"
line under a link, the professor-card explainer, the per-type lead under "Who to look for" (only the "no senior
posting open" fallback stays, since it replaces an empty list), the Faculty type's "Where to find them" (the
professor's name links to the card instead), and the launcher's "Each opens your fit." The note reads "paste into
your AI helper". The role page's skill areas all start collapsed and the area rows read "7 skills" without the "N in
most postings" part; on Find jobs only Field opens on its own and an active-filter chip row shows what is set. The
legend's "already on your resume" and "a gap this role requires" are the skill map's dots, before each row's name
too; the gap dot is amber on the role and fit screens, where a gap row is amber, and blue on the map. The résumé
upload has a processing state (`processing` in app.js): the drop zone turns solid and lists the three steps (reading
the file, matching it to the postings, the model read) with the running one marked and the done ones checked, the
Read button reads "Reading…" and is disabled, a second drop or click joins the read in flight instead of starting
over, and the screen redraws when it ends. Before, the click on Read showed nothing for up to 20 seconds while the
model read ran, so people uploaded again.

## Refresh pull requests merge themselves when every check passes (2026-11-01)

The owner asked why every scrape needs a merge. The scrape itself never does: each file goes to the Supabase backlog as
it is written (new postings added, missing ones closed after the one-by-one check, none deleted). What needs `main` is
the site: `web/data/` and `data/processed/` are files in git that Vercel serves, rebuilt from the backlog. Until now
the owner merged that pull request by hand, and a week's numbers sat unpublished whenever nobody did.

**Decision: `refresh-mba.yml` and `refresh-product.yml` merge their own pull request** when `evals/run_pipeline.py` and
every command `ci.yml` runs pass in the job (a pull request opened with the workflow's own token gets no CI run, so
the job's checks are the gate; `evals/stage.mjs` and `evals/posting.mjs`, which the job had skipped, now run there
too). A failing run still opens a draft titled "evals failed: do not merge". The merge is a merge commit pinned to the
checked head (`--match-head-commit`); if it fails (main moved and conflicts) the job comments on the pull request and
fails, so the failure email means a refresh is waiting. The repository variable `REFRESH_AUTO_MERGE` = `off` turns it
off; an MBA trial run never merges. Opening the pull request at all still needs "Allow GitHub Actions to create and
approve pull requests" or an `ACTIONS_PAT` secret. CLAUDE.md records the exception to "merge only when the user says so".
## The 2026-11-01 MBA refresh: the skill board drops dead ends (2026-11-01)

The weekly MBA refresh (PR #131) failed CI on two tests. `web/data/jobs_open.json` had not been rebuilt after the graph
(rerun of `pipeline.jobs_open`, no code). The other was a rule the data had kept by luck: the Skill path board (and the
skill map's route planner, which builds the same board) leaves out the generic skills, and `Atlas.genericSkills()`
measures them (core for at least half the MBA roles). With the refresh `ai_transformation` filled (49 MBA roles) and
problem solving fell to core for 24 of them, just under half, so it stopped being generic. Healthcare & life sciences,
whose every other link goes to a generic skill, came onto the board with one link: a dead end, where a player can only
step back, which the real-board test and `evals/skill_path.mjs` forbid.

**Decision: `buildBoard` drops a skill with fewer than `MIN_LINKS` (2) links, again until none is left**, rather than
fixing the generic list by hand or moving its threshold. The list stays measured (the README's reason for it holds),
and the board's no-dead-end rule now holds by construction whatever a refresh does to it. On the 2026-10-25 data the
pruning changes nothing (healthcare had no link then). The inline test boards that state the round's rules on a line
of skills pass `minLinks` 1 to keep their dead ends. The eval's EXPECT and the game README's worked rounds moved to the
new data together: Marketing → Product Manager now goes through Mobile platforms (1 good hop of 4), the Supply chain
biggest-number round stops 3 hops short, the pools are 478 and 2,311, 55 roles are pickable. The README's mocks still
show the 2026-10-25 round.

`ai_transformation` (164 postings after the refresh) had no group in `bands_mba.json`. `calibrate.mjs --roles mba` reran on
2026-11-02 on the 333 published samples (301 files from the store, 37 cut from packets) and puts it in Consulting &
strategy. The cut points moved a point or two: in range from 54% (was 55%), like the role from 73% (74%); every group
but risk keeps its bands. The first run read only the 70 text files (the worktree had no `npm install` in `evals/`, so
PDF and DOCX samples failed silently) and left seven groups without bands; `calibrate.mjs` should refuse to write when
samples fail to read, and now does (it stops with the count of unread files). The merged product refresh (#138) adds product engineer as a seventh product family: 56
pickable roles in the skill path game, its pool 485 from a field and 2,396 from a role.

With `ai_transformation` in Consulting & strategy, three field carriers fell just under the 15% co-occurrence floor of
`evals/run_taxonomy.py`. As the rule says, the carriers changed, not the threshold: go-to-market for consulting is shown
by strategic planning (24%) instead of strategy development (15%), positioning for consulting by executive communication
(58%) instead of client engagement (15%), and partnerships for finance by stakeholder management (81%) instead of
investor relations (14%). Only `graph_mba.json` changes; the product graph has no field entry for these skills.

On 2026-11-04 CI failed before any check: `ubuntu-latest` became Ubuntu 26.04, which has no Python 3.9 build for
`actions/setup-python`. `ci.yml` and both refresh workflows now ask for 3.12, the version the Macs' `.venv` runs
(every check passes on it), so the scheduled refreshes do not stop on the same error.

## The 2026-11-01 product refresh: specs that pinned the postings' order (2026-11-01)

The first product refresh with the AI-forward rules (778 product engineer postings) failed three matcher checks, all
`must_show_through`. Nothing in the reading changed: on the associate PM postings `prd` and `roadmap` now tie at 43% for
communication (the alphabetical tie-break picks `prd`) and `discovery` leads `user_research` 41% to 34% for customer
obsession, and `course_list` and `grad_student_new` show each pair at the same strength, so the pick between them
follows the postings. **Decision: a `must_show_through` value may be a list, any one of which carries the behaviour**,
used where the resume shows the carriers equally strongly. Pinning one would draft every refresh that reorders them,
now that refreshes merge themselves. The cost: `course_list` now shows customer obsession through its statistics
course ("experiment design", tagged discovery) rather than its user-research course; a tie-break that prefers the
carrier closer to the behaviour would need a per-behaviour order, left for later.

Merging main into the refresh also tripped the networking screen's 20-word rule: the alum's "which would you build first"
question had no shorter form, and "Capital One Financial" with two long skill names made 21 words. It now falls back
through `chooseNoLeadShort` and `chooseShort` (`web/copy.js`) with `firstFit`, as the other questions do.

## The bands recalibrated on the full set; a transferable row earns 0.75 (`data/bands-recal`, 2026-11-02)

Both bands files were rerun with `evals/calibrate.mjs` on the full calibration set, the 301 files `pipeline.store pull
evals` brought from `atlas-store` (304 samples, since packets hold several; 281 written for an MBA role, 51 for a
product role), the first full-set run since 2026-10-14. The rank statistics hold: MBA same-role above other-field 89%
and above adjacent-role 77%, as on 2026-10-14 (0.8870 and 0.7709); product 95% and 89% (0.9499 and 0.8862; 95% and
88% before). No group loses its bands: Risk & compliance stays the only group without (the owner's hold). What moved:
MBA in range 0.55 to 0.54, like the role 0.74 to 0.73, and five bottom lines (consulting 0.31 to 0.29, product 0.26 to
0.25, marketing 0.23 to 0.22, people 0.24 to 0.23, analytics 0.33 to 0.28); product related 0.33 to 0.32, in range 0.51
to 0.49, strong 0.69. `group_of` now lists `ai_transformation` (consulting & strategy), which is what the MBA refresh
(#131) failed on. #133 itself barely touches the set (45 of 15,504 MBA résumé × role scores, from 8 files; 6 of 1,824
product), because published samples are written in their own role's words. **Decision: a `transferable` row earns 0.75
(`TRANSFER` in `web/match.js`, in the score and in `creditOf`), not full credit.** Measured at 1, 0.75 and 0.5 (770
MBA scores from 41 files change, 134 product from 33): MBA same-role above other-field 0.8869, 0.8870, 0.8870, above
adjacent 0.7709, 0.7709, 0.7708; product 0.9498, 0.9499, 0.9497 and 0.8862, 0.8862, 0.8857. The set cannot tell the
settings apart beyond the fourth decimal; 0.75 is level or higher on all four, 0.5 lowers the adjacent statistic in
both sets, and 0.75 is the model read's rule for the same case (the work is there, the words are not the role's, so the
rewrite the row suggests still helps). The cost is the pivoter: the pmm-nyc example's Product Marketing Manager score
goes from 55% ("in range") to 48% ("related background"); business developer 73% to 68%, still in range. The eight
test résumés stay inside every `score_band` (`run.mjs` 513 pass); one fit band moves, staff_pm_terse against associate
PM, 69% to 68%, under the unchanged 0.69 strong line. Not run: `BEHAVIOURS=score` on the full set (`evals/README.md`,
"Evals to build" item 6), still open.

## The campus gate: the door's email reads as a campus flag (`feat/campus-gate`, 2026-11-04)

The owner's asks of 2026-11-04: any `@cornell.edu` address opens what a NetID address opened (v19 B2, decision 2, the
NetID shape, is retired); a visitor whose address is not a school's does not see Find classes at all (no card, no
top-bar link, no route, nothing grayed) and sees neither "An alum in the role" nor "Faculty on campus" on Networking;
an IE New York address reads the IE roster and IE's LinkedIn school filter. Decisions:

1. **The flag table is data.** `CAMPUS_DOMAINS` in `web/config.js`: `{ cornell: ["cornell.edu"], ienyc: [] }`; a new
   campus (Johnson Ithaca next) is a new flag id there. `Door.campus(email, domains)` in `web/app.js` is pure: the flag
   whose list holds the address's whole domain, any case, spaces around it ignored; `wk332@alumni.cornell.edu`, a gmail
   address, an address with two "@" or none is no campus. In the browser the table defaults to the config's.
2. **A flag opens a roster through the campus entry.** Each entry of `web/data/sp27_campus.json` carries `flag`
   (`cornell_tech` is `cornell`, `ienyc` is `ienyc`). `Door.rosterOf(flag, campuses)` is the listed campus of that flag
   with `catalog: true`, over `Catalog.campuses()`, which honors `enabled_by`. `Door.opens(email, domains, campuses)`
   keeps its name and now means "the address belongs to a campus with a loaded roster". Today: cornell opens Cornell
   Tech; ienyc opens nothing until the IE files exist, `catalog` turns true and `IENYC_ENABLED` flips.
3. **Closed means absent.** The top bar and home draw only the open verbs, so a visitor with no roster sees three cards
   (`.verbs.n3`: one row of three from 1280 px, else two by two wrapping); `Door.reach(name, open)` sends `#/classes` and
   `#/professor/<slug>` home in `route()`. The grayed card and its strings (`home.closed`, `closedLink`, `closedAfter`)
   are gone. `route()` waits once for the campus list before its first draw, so every screen reads the gate
   synchronously (`campusGate()` in the shell: `{ flag, open, campus }`). `Catalog.campusFor` prefers the flag's campus
   with a roster over a stored choice, and the picker hides "Change campus" for a flagged visitor.
4. **Networking by flag.** `Network.types(flag, roster)`: hiring manager, someone in the role and recruiter for
   everyone; the alum for any flag; faculty when the flag's roster is loaded. The alumni search's school filter is per
   flag, `SCHOOLS` in `web/network.js` (`cornell`: the owner's three ids of 2026-11-01; `ienyc`: empty until the owner
   gives IE's id); an empty list builds the plain people search with no `schoolFilter`. The link labels say
   "{school} alumni" from `Copy.network.schools` ("Cornell", "IE"). No draft names a school but the alum's ask, as
   before. The faculty tab reads the flag's campus entry (`campusProfs(campus, gaps)`, one roster read per campus
   through `Catalog.loadCatalog`), so IE's professors come from its own `catalog_file` and `tags_file` once they exist.
5. **The door's line names no campus.** "Some parts are for students. A school address opens them." (`door.school`,
   was `door.cornell`). The owner's door paragraphs are unchanged.

The owner's two values (2026-11-04): the IE domains are `student.ie.edu` and `ie.edu` (`CAMPUS_DOMAINS.ienyc`), and the
IE school filter is the four school pages of the people search he sent, 740718, 5141380, 2816303 and 2816341
(`SCHOOLS.ienyc`). An IE address today sees three verbs, the alum tab with IE's filter, and no Find classes or faculty:
the IE roster is not on the site. What is missing for it: `web/data/catalog/ienyc.json` and `ienyc_tags.json` (the
research folder `SP27_ienyc/` holds `sp27_ienyc_classes.json`, but `pipeline.catalog_export` is written for the Cornell
Tech loader alone and needs an IE branch or a second script), `catalog: true` with the two file names on the `ienyc`
entry, and `IENYC_ENABLED` on. Nothing in this change needs to move when they land.

Verified in the browser pane on the local server (2026-11-04): a gmail address draws three cards, three top-bar links
and three people types, and `#/classes` rewrites to `#/home`; `john.smith@cornell.edu` draws four, opens the Cornell
Tech picker, the Cornell alumni filter and the faculty roster; `someone@student.ie.edu` draws three, the alum tab with
IE's four ids and "IE alumni" labels, and no Find classes.

Tests: `tests/web/door.test.mjs` (the table, `Door.campus`, `Door.opens` over any @cornell.edu, the IE cases with and
without a roster, `campusFor`'s flag, three open verbs), `tests/web/network.test.mjs` (types per flag, the school filter
per flag, the empty-id case, the IE labels), `tests/web/routes.test.mjs` (the closed routes). `evals/copy_baseline.md`
rewritten (string counts only; zero offenders).

## The apprentice generator moves into the atlas (`feat/apprentice-in-atlas`, 2026-11-04)

The ask: make and publish a map from this repository alone. Until today the generator lived in GradBuddy
(`gradbuddy/apprentice/`), read the atlas by file path, and the owner had two repositories to keep in step. Decisions
(the lead, 2026-11-04, under the owner's brief "everything apprentice lives in the job atlas"):

1. **The generator is `pipeline/apprentice/`**, the same files (`_lib.mjs`, `new.mjs`, `ground.mjs`, `assemble.mjs`,
   `check.mjs`, `render.mjs`, `template.html`, `INTAKE.md`, `README.md`, `config.json`). Every script runs from the
   repo root. The atlas root is found from the scripts' own path, so `atlasPath` is gone. `config.json` keeps the
   roster (`catalogPath`, `rosterFile`, `campusId`, `term`) and adds `gradbuddyPath`, the import source; each is
   looked for beside the repository, then under the home folder, as `pipeline/catalog_export.py` does.
2. **The example moves in**: `pipeline/apprentice/examples/pmm-nyc/`, every file with `research/`. It is a fictional
   person against a real posting, so it is committed.
3. **Real students are never in git**: `data/apprentice/students/<slug>/`, gitignored. `new.mjs <slug>` makes one from
   the intake; `new.mjs <slug> --import` copies one from GradBuddy's `apprentice/students/` and refuses to overwrite.
   A slug resolves to the students' folder first, then the examples.
4. **The skill moves to `.claude/skills/apprentice-map/SKILL.md`**, its procedure unchanged, every path updated.
5. **`pipeline.map_publish` reads the map from this repository** (students, then examples); the GradBuddy fallback is
   gone. `map_feedback` shares its client and needed only its docstring.
6. **The tests run everywhere.** `tests/web/map.test.mjs` reads the tracked example, with no skip.
   `tests/web/apprentice.test.mjs` covers the intake reader, assemble's pure part and the check: the example passes
   with its two notes, and six broken copies each fail with one line (a fourth Level 2 card, a quote not in
   `posting.md`, a 21-word why sentence, a percent sign, a marked gap off the tree, version 1). `check.mjs` and
   `assemble.mjs` export `checkMap` and `assembleMap` and still run as scripts, so no test spawns one. Without the
   research roster (CI), the check and the page read class codes and titles from `web/data/catalog/cornell_tech.json`.
7. **`docs/GRADBUDDY_CONTRACT.md`**: "Consumers" and the map section say where the generator is now. GradBuddy's
   folder is a read-only source of intake material for students taken in before the move. The schema, the states,
   the bucket paths and the privacy rule stand.

`grounding.json` records the atlas as `"path": "."` and the roster by its configured path, so no machine or worktree
path leaks into a file.

**The run** on `main` after #140 (recalibrated bands, `TRANSFER = 0.75`), with `ground`, `assemble`, `check`, `render`:

- **wk332** (imported; pmm, growth_manager, marketing_manager at Harvey): Relevant foundation; 14 brings, 6 marked
  gaps; 17 nodes (4 trunk, 3 shared, 10 own), 6 behaviors, 14 more; cards 4, 3, 1 and a Reach. No node changed state:
  the map was assembled on 2026-11-01, after #133, and the recalibration moves scores, not states.
- **pmm-nyc** (pmm, marketing_manager, growth_manager, brand_manager at Agentio): Relevant foundation, as before;
  brings 8 → 14, marked gaps 8 → 6; 19 nodes (3 trunk, 6 shared, 10 own), 6 behaviors, 14 more; cards 6, 3, 1 and a
  Reach. Six states moved, all from #133, which the example's map of 2026-10-31 predated: positioning and messaging
  (shared), customer-facing engagement and market research (own) from "must build" to "shows in other words";
  communication ("must evidence better") and adaptability ("must build") to "shows"; content in "more" to "shows in
  other words". The v20 note that the example pivoter had no transferable node no longer holds: it has three.
- `check` passes on both: pmm-nyc with its two notes (`data_driven` off the tree on two cards), wk332 with two (the
  leadership and technical tracks have no Level 1 card). An `assemble` over a copy of wk332 with `shipped`,
  `changed`, `declined`, `reply` and a hand-set `clear` kept every one. Nothing was published.

Left open: GradBuddy's `apprentice/` folder and its skill still exist there (read-only for us); retiring them, or a
pointer README there, is the owner's call in that repository. The "Later" line "commit the B1 files in
`gradbuddy/apprentice/`" is moot now that the files live here.

## World 1 opens with story cards: one résumé line, said so it shows (`feat/story-cards`, 2026-11-05)

The owner's reading of World 1 (2026-11-05): the first missions should be guided and about the person's own story,
not a page to write. Half of a résumé's core skills are half shown: named but not evidenced, or shown in another
field's words. A line rewritten so the atlas reads the skill as shown is the smallest possible win, it is practice for
every later card, and a model can coach it if the prompt is right. Decisions (the lead, on the owner's pick "Story
cards first"; stacked on `feat/apprentice-in-atlas`, since the generator lives there):

1. **The generator writes them, the skill never does.** `assemble.mjs` adds up to two cards (`kind: "story"`, ids
   `s1-<skill>`) from the grounding alone: a skill of the first role's read in `must evidence better` or `shows in
   other words`, on the tree, with a work line; the posting's skills first, then the larger share. Deterministic, so
   a re-assemble writes the same two; the owner's `shipped`, `changed`, `declined` and `reply` survive by id, and a
   card the grounding no longer picks goes. A bad pick is declined, never edited. The check holds the rules
   (`pipeline/apprentice/README.md`).
2. **A work line, never a list.** `ground.mjs` keeps, per read row, `work_lines`: bullets, the summary and the
   profile's prose of six words or more. A course plan or a skills list reads as "named, not shown" too, and the first
   draft picked one; a story card on it would ask the person to rewrite a course list. `shown_by` (the slots of
   `pipeline/evidence.json`: artefacts, verbs, measures, counterparts) rides on every skill of the grounding.
3. **Nothing invented.** The card's text is the grounding's words: the line as it stands, `reads_as` (else `what`),
   the slots, the share in words ("About two in three postings … ask for"; never a percentage), and a prompt that
   quotes the line, names the slots, asks three questions and drafts three lines under 30 words with `[ ]` where a
   number goes. The owner's "practice with an LLM with a provided prompt" is that prompt, copied with one button into
   any model; the atlas calls none.
4. **The read is live and local.** The card has a box; a pasted line goes to the matcher of the map's role
   (`Atlas.matcher`, the one that read the résumé) on its own, and the row's status for the card's skill reads as one
   of the four states (`MapModel.lineState`). Nothing is stored or sent; the person tells the owner with F1 ("I'll
   rewrite it"). The owner marks the card shipped once the line is on the résumé. A line read alone can read lower
   than the same line in a whole résumé (no role context), so the card says "read on its own".
5. **The release labels go, the framing stays.** "I do / we do / you do" leaves the worlds (`release` is no longer
   written; an old file's is ignored), the check, the pages, the print sheet and the docs; each world's `who` line
   carries the framing in words ("Guided first: two lines of your own, then a page each"). World 1 clears at 2 of its
   n missions as before; the story cards count like any mission, so two rewritten lines clear it.
6. **More about you.** `INTAKE.md` gets a ninth section (side projects, talks, application essays); `ground.mjs` puts it
   into `profile.md` under "More about you", so the read and the story lines see it. Uploads to a private
   `maps/<uid>/context/` folder need a storage policy, so a migration: deferred to Later, not applied by a thread.
7. **The whitelist is the invite.** A map opens for an invited address only (magic link, `create_user: false`); no
   new flag.

Built: `pipeline/apprentice/assemble.mjs` (`storyCards`, `storyPrompt`, `WORLDS` without `release`), `ground.mjs`
(`work_lines`, `shown_by`, section 9), `check.mjs` (the story rules, the release rule dropped, story cards apart from
the one-to-six), `template.html` (the story card in the check view), `INTAKE.md`, `README.md`; `web/map.js`
(`storyOf`, `lineState`, missions carry `kind`), `web/app.js` (the story card in the panel, `storyControls`, the
story choices in F1, the release labels out, "1 hour"), `web/copy.js` (`map.card.story`, `feedback.storyChoices`),
`web/style.css`; the example reground and reassembled (two story cards: positioning & messaging, customer-facing
engagement, both named by the posting); wk332 rebuilt locally (one: product launches). Tests:
`tests/web/apprentice.test.mjs` (the picks, the hand edits, the prompt, three more broken copies),
`tests/web/map.test.mjs`. The contract and the skill updated.

## Thirteen business roles, and a checklist for adding a role (`feat/mba-roles-13`, 2026-11-05)

**Why.** The role-coverage audit of 2026-11-04 set the outcomes Cornell Tech and IE publish against a census of 56,708
titles on 1,143 Greenhouse, Lever and Ashby boards: 81% of the titles matched no role. Thirteen of the gaps are business
roles those graduates take (IE sales roles 9-31% by programme, Cornell Tech MBA analytics 17%, IE HR programmes 65-82% HR).
The rest (software, ML, data and security engineering, design, legal) need a role set of their own and are proposed apart.

**The roles.** `account_executive` (account executive, account manager, SDR and BDR), `solutions_engineer` (solutions,
sales, value and customer engineers, presales, technical account managers; architects excluded, as the labelled set
already said), `data_scientist`, `data_analyst` (data analyst, business analyst), `project_manager`, `recruiter`,
`implementation` (implementation, onboarding, customer experience), `communications` (PR, internal and corporate
communications, social media, content), `demand_gen` (demand generation, performance, paid, SEO, digital marketing),
`market_research` (market research, consumer and marketing insights, competitive intelligence), `sustainability`,
`public_policy`, `fraud_risk` (fraud, AML, KYC, financial crime, credit risk). Placed in the existing groups except
sustainability and public policy, which make a twelfth, Sustainability & policy (`impact`), with no fit band until it
has sample resumes. All batch 2; 26 searches added.

**Order decisions.** A sales title names its market after a comma ("Account Executive, Financial Services - Investment
Banking"), so the two sales roles read before everything but `ldp`. The subject wins over the vehicle: "Climate Program
Manager" is sustainability, "Fraud Manager - Business Operations" fraud, "Fraud Strategy Analyst" fraud. The function
wins over the project: "Supply Chain Project Manager" stays supply chain, as the procurement row said. Lifecycle and
content marketing stay `marketing_manager` (the labelled rows said so); "Digital Marketing Manager" moves to
`demand_gen`. Compliance named outright stays compliance ("AML Compliance Officer"). A bare "Business Analyst" at a Big
Four firm is now the analyst role (relabelled); at a strategy house it stays the consulting grade. An SDR or a sales
representative is the corporate entry grade (`representative` joins the associate grade words).

**Labels first.** Set `business-roles-2026-11-05` in `evals/titles_mba.json`, 113 rows from census titles and written
edges, labelled before the patterns; 20 older null rows took a new role (marked `relabelled`, reason in the note), and
two level misses are marked known with the reason. Eight resume titles relabelled the same way. On the census the rules
read 17,879 titles as a role, up from 9,283.

**A role with no postings, again.** The backlog keeps only titles that matched a role, so the 13 start empty.
`roles_mba.ADDED` records the day each later role joined; `run_pipeline.py` reports a role added after the last scrape
as waiting for one, and fails it if it is still empty after. `build_graph` leaves out a group with no postings.

**The audit of the roles added since the first 50.** The first 50 MBA roles got their skills on 2026-10-11 from their
own postings (`role_terms`, `skill_probe`, four drafting passes, then definitions, depth and credentials). Nothing made
that a step for later roles: `ai_transformation` and `product_engineer` were added with title rules alone. Neither had a
`role_terms` pass or new skills; `ai_transformation` has no credentials entry in `pipeline/depth/mba_roles.json`, no
depth evidence from its postings, no sample resumes, resume titles or game passages; `product_engineer` has no sample
resume and no coverage row (`role_coverage` reads the MBA set only). `role_coverage` itself reports what a role asks
for among existing skills, never what the taxonomy lacks. So the steps are now a checklist, "Adding a role" in
`evals/README.md`, and CLAUDE.md requires it: a role is added when its skills are, not when its titles are.

**Checks.** `pytest tests/python`; `node --test 'tests/web/*.test.mjs'`; `node evals/run.mjs`;
`evals/run_pipeline.py --baseline`. Not run here: `pipeline.scrape` and `pipeline.extract` (the refresh does both).

## The visitor journey: accounts, saved state, logging (plan of record, `feat/journey-logging`, 2026-11-05)

**The ask** (the owner, 2026-11-05). Once the apprentice map is self-serve, nothing on the site is personal without an
account: the roles a person likes, the read of their résumé and its gaps, their quests. Replace the Tally door with a
sign-in that needs no password, save state per person, and before any of it, log comprehensively enough to judge the
calls to action. The owner's answers to the lead's questions, which fix the design:

1. **Anonymous browsing stays.** Explore, the fit read and Networking open to anyone. Sign-in appears at the first
   personal act (a heart, an upload to save, "get your tree") and gates only what follows from it.
2. **Email plus a six-digit code**, not a link: Outlook's scanner consumed the owner's own magic link within a minute
   (2026-11-04). GoTrue's email OTP, verified on the page (`web/auth.js` gains `verifyCode`). The invited map users of
   today keep working.
3. **The saved read keeps the lines.** Per person, per résumé (a SHA-256 of the normalized text, computed in the
   browser) and per role: the skill ids with their state and the résumé line that showed each, the gaps, the date; the
   model read's inferred ids too, so a return visit costs nothing. The résumé text itself is never stored. A new
   résumé is a new hash; the latest marks the current read. The About page's "we do not store it" changes to "we keep
   your read and the lines, never the file", with a deletion path (by hand through Supabase first) and a consent line
   for EU students.
4. **One heart.** On the card and on the open role, the same list; the open role also gets a clear Save. On first
   sign-in the browser's About-you answers, read and hearts move into the account, so signing in loses nothing.
5. **Logs stay in Supabase** (`events`, the catalog project), read by `pipeline.funnel`: drop-off by screen and day,
   each call to action shown, clicked and done, returns (two or more distinct days per browser or per person),
   visible time by screen. The Supabase SQL editor answers the rest. No dashboard product.
6. **Feedback needs no sign-in**: a persistent Feedback link in the top bar and the footer, a native box (screen
   prefilled, text at most 500 characters, email optional and prefilled when signed in) into a `feedback` table with
   anonymous insert. The prompt fires once per browser after twelve meaningful actions or six minutes of visible time,
   whichever first; never on the door, the sign-in or within a minute of signing in; dismissed or sent counts as asked;
   it may ask again after thirty days only when new actions happened; a second prompt at the first tree opened.
7. **Tally keeps the four intake boxes** (the secondary doors); the door's form retires with the sign-in.
8. **The sequence**: logging, identity, state, the self-serve tree tier, the calls to action, feedback. The tree tier
   is ground plus assemble with no model: the tree, the read and the story cards for any signed-in person, written to
   their `maps` folder by a capped function; the build cards stay by hand or by invite.

**Outside the code**: a custom SMTP sender on a domain the owner controls (Supabase's mailer sends a few an hour),
before sign-ups open; the migrations, one per table change, applied by the owner; the Anthropic cap; the three open
PRs (#141, #142, #143) land first, since identity builds on the map's sign-in and the campus flag.

**Step 1, built here: logging.** Decisions:

- **Every route is a screen event.** `Capture.screen(name)` in `route()` names the event (the launcher still sends
  `explore`, an event `event_prep`; the other routes get their own name) and every event after carries the `screen`
  column, so drop-off reads per screen without a name per screen. The event list stays closed in `capture.js`
  (`EVENTS`, tested); the table keeps only the shape of a name (`2026-11-05_journey.sql`), so later steps add names
  without a migration each. A name of at most forty lowercase characters cannot carry a sentence.
- **A visitor id** (`capture.visitor`, localStorage, one random id per browser) joins visits, which the per-session id
  by design never did; the About page says so now. The signed-in person's id rides along once the browser holds a
  session; the anonymous insert policy stays, so the column is a claim and the funnel joins visitors first.
- **Calls to action** are three events with a `cta` id: `cta_shown`, `cta_click`, `cta_done`. The door drawn and
  `door_passed`, and an intake box's own event, already are a shown and a done, so `funnel.py` aliases them and the
  box sends only `cta_shown` when it draws. The hearts, Save, "get your tree" of later steps call `Capture.cta`.
- **A heartbeat** every thirty seconds of visible, active time (an input within the last minute), capped at a minute,
  with the screen: a tab left open counts nothing. `Capture.tick(now, visible, lastActive)` is the pure step.
- **Actions are counted in the browser** (`journey.actions`, localStorage; a role, a fit, a class, a quest or a prep
  opened) and never sent: the feedback prompt of step 6 reads the count.
- **Everything waits behind `CONFIG.JOURNEY_ENABLED`**, off until the owner applies the migration: PostgREST refuses a
  row whole when it carries a column the table lacks, so shipping the columns first would silence every event.
  Off, `capture.js` behaves exactly as before (the old names, the old keys).
- `funnel.py` prints the four journey tables after the funnel of before, reading each column only once it exists.

**Step 2, built (`feat/journey-signin`, stacked on step 1): the sign-in.** Decisions:

- **A code, not a link.** `Auth.sendCode(email)` posts GoTrue's email OTP with `create_user: true`;
  `Auth.verifyCode(email, code)` posts `/auth/v1/verify` with type `email` and keeps the session under the same key and
  shape the map reads (`maps.session`), so the map's screens need no change. The invited map users keep their link.
- **The first personal act is the résumé read.** With accounts on and no session, the drop zone draws the sign-in's
  door ("Sign in to read your résumé"), and a Read button goes to `#/signin?next=<the hash>`; the sign-in returns to
  that hash (a hash of this site only, never the sign-in itself). Explore, a role, a field, Networking and the
  classes stay open with no sign-in, as decision 1 says.
- **The verified address becomes the door's**: `door.email` is set at verify and `doorKept` prefers the session's
  email, so the campus rule reads a verified address. The top bar shows the address and Sign out when a session
  exists, Sign in otherwise (not on the door or the sign-in).
- **The door is its own form** with accounts on (Tally's door form retires; the four intake boxes keep theirs):
  the native fallback of v19 B7, one waitlist row per address and source, so the Tally duplicates end with it.
- **Everything behind `CONFIG.ACCOUNTS_ENABLED`, off** until the owner has set up the catalog project: a custom
  SMTP sender (Project Settings → Authentication → SMTP; Supabase's own sends a few an hour), sign-ups on
  (Authentication → Sign In / Providers → Email → Allow new users), the Magic Link email template carrying
  `{{ .Token }}` (Authentication → Email Templates; GoTrue sends that template for a code too, and without the
  token the mail holds only a link), and the rate limits (Authentication → Rate Limits; emails per hour). The
  events `cta_shown` · `cta_click` · `cta_done` for `signin` measure the flow once step 1's flag is on.

**Step 3, built (`feat/journey-state`, stacked on step 2): the saved state.** Decisions:

- **Three tables, the person's own rows** (`pipeline/sql/2026-11-05_state.sql`; applied 2026-11-06 through the Supabase
  connector once the owner allowed its `apply_migration` tool in the worktree's local settings; an earlier line here
  said 2026-11-05, which `list_tables` disproved): `profiles` (the About-you answers as the browser keeps them, the campus flag, the hash of the
  résumé on file), `hearts` (one list of role ids: the card's heart and the open role's are the same), `reads` (one
  row per résumé hash per role: the band, the core and common skills with their state and the one line that showed
  each, the gaps, the model read's inferred ids). Row-level security for every verb on `user_id = auth.uid()`,
  nothing for anon, the service role for the owner's scripts. Tables, not storage objects, so the owner can ask
  "which roles do people heart" in SQL.
- **The résumé's id is its hash.** `State.hash` is a SHA-256 of the whitespace-normalized text, computed in the
  browser (WebCrypto) and kept on the stored résumé; a new file is a new hash and its reads are new rows; the latest
  hash on the profile marks the current one. The text never leaves the browser but for the model read, as before.
- **A read goes up when it happens.** `matchRole` (the one matcher run per role per résumé) hands its result to
  `saveReadFor`, which upserts `reads` and refreshes the profile's hash; nothing waits on it, a failure is retried at
  the next read. `State.readRows` is the pure part: the core and common rows as the map's four states, one line per
  skill cut at 300 characters, the gaps as the core rows named but not shown or missing.
- **The answers sync on every change** (`syncProfile` in both places About you saves) and **carry in at sign-in**:
  `restoreState` loads the three tables, `State.merge` lets the browser's answers win when set and takes the server's
  otherwise, unions the hearts, and sends up what the server lacks. The same runs at every page load with a session,
  so a second browser gets the answers back. Hearts have their store and their sync now; their control is step 5.
- **Forgetting is a button on About you** (`Forget what you saved`): the person's rows in the three tables go; this
  browser keeps its own copy; `auth.users` stays until the owner deletes it. The About page's privacy section gains
  the sentence on what a sign-in keeps, drawn only with accounts on.
- **Nothing runs with accounts off**: every call sits behind `stateOn()` (accounts on, `state.js` loaded, a session).

Not in this step: the function (step 4), the hearts' control and the other calls to action (step 5), the feedback
box (step 6). The campus flag goes on the profile once #142 and this branch share a tree.

Steps 1 to 3 merged to main on 2026-11-05 (#148, #149, #155); `JOURNEY_ENABLED` went on the same day (#158), the
journey migration being applied. `ACCOUNTS_ENABLED` stays off until the owner has the SMTP sender and has applied the
state tables: a merge deploys to production, so the sign-in ships dark.

**Step 4, merged (`feat/journey-tree`, #159, 2026-11-05): the self-serve tree tier.** Decisions:

- **The generator's pure part moves into the site.** `web/apprentice.js` (a classic script that loads in node, like
  `map.js`) holds `Apprentice.ground`: the role, its skills with what each means in the field, the tracks, the person's
  read, the posting's names, the class of roles, the class tree and the read the map leads with, exactly what
  `ground.mjs` computed, less the roster classes and the student's own fields, which stay in the script. The story
  cards, `assembleMap` and the new `selfServeMap` sit beside it; `ground.mjs` and `assemble.mjs` call them, so the
  owner's maps and the site's come from one code. The refactor was checked on the example: the grounding and its
  markdown byte-for-byte the same before and after.
- **One function, `web/api/tree.js`**, beside `infer.js`: the résumé text, one to four role ids of one field, a
  posting's text if the person has one, the door's campus. Who the person is comes from GoTrue (`/auth/v1/user` with
  the session's token), never the body. The map goes to `maps/<uid>/map.json` with the service role, the caller's
  own folder only; the function reads the object first and refuses (409) to overwrite a map with a build card, so a
  map the owner wrote by hand stays. The text is grounded and dropped: the map keeps the lines the read found, as the
  saved read does. `web/vercel.json` bundles the MBA role files the matcher reads (the 65 per-role files, about 42
  MB, read lazily per role); the product and tech sets are not offered.
- **The site's map is World 1 alone**: the story cards (two at most), the tree and the read; no company, no gap
  sentence, no build cards; a world with no mission is left out of the file. `student.self_serve` marks it, and the
  map screen draws "Built from your résumé on …" with "Build it again" (`#/map?build=1`), which draws the form over
  the map.
- **The form sits on `#/map`** where the waiting line was: the résumé on file (or the drop zone), the field, the
  role the tree builds on, up to three more roles of the field, the optional posting. It sends `cta_shown`,
  `cta_click`, `cta_done` for `tree`. Behind `CONFIG.TREE_ENABLED`, off: the function needs
  `CATALOG_SERVICE_ROLE_KEY` in the Vercel project's environment (the owner adds it; a thread never types it), and
  without the key it answers 503 and the form says the build did not go through.
- **No spend cap**: nothing here calls a model (the owner, 2026-11-05). The judgment half of the self-serve map (the
  build cards, the company research) stays under "Later".

Not in this step: the hearts' control, Save and the other calls to action (step 5), the feedback box (step 6).

**Step 5, built (`feat/journey-ctas`, off main after #159): the hearts, Save and "Get your tree".** Decisions:

- **One heart, drawn in two places, kept in one list.** The field screen's role rows and About you's saved list get a
  heart beside the row, outside its link (a press never opens the role); the open role gets the same heart with a word
  beside its title: "Save role", "Saved" once on. The list is the browser's `hearts` (step 3's store), so a heart
  works for anyone today, accounts on or off; with a session the press also goes to the person's `hearts` row
  (`State.heart`), and a call that failed is mended by the next restore's merge. Explore shows the saved roles as a
  strip above the fields and About you lists them with their hearts, so a heart leads somewhere.
- **The sign-in is asked without leaving the page.** With accounts on and no session, a heart on the open role draws
  the line "Kept in this browser. Sign in to keep it on your account." under the facts, with the sign-in's link and
  the way back; the role is kept in the browser either way and carries up at sign-in (decision 4). Nothing of this
  draws with accounts off, so production today only gains the heart itself.
- **"Get your tree" sits under the read**, on the fit screen, as a box with one button, drawn only with the tree flag on
  and a sign-in anyone can use (accounts on, or a session already held): the tree needs a session, and the invited
  magic link is no door for a visitor. With a session the button opens `#/map?build=1&role=<id>`; without, the sign-in
  with that hash as `next`. The tree form picks the field and the role the hash names, so the person lands on a form
  with one choice made.
- **The funnel reads them as `heart` and `get_tree`.** `cta_shown` once per screen that draws a heart (a list of
  rows counts once, not per row) and once per role per visit for the tree box; `cta_click` on the press; `cta_done`
  when the heart turned on. The tree box has no done of its own: the tree form's `tree` done is it. Every row carries
  `role_id`, never a label.

Not in this step: the feedback box (step 6). Still the owner's before the flags flip: `CATALOG_SERVICE_ROLE_KEY` in the
Vercel project (the tree), the SMTP sender and the state tables (the sign-in).

**Step 6, built (`feat/journey-feedback`, off main after #162): the feedback box and its prompt.** Decisions:

- **One table, insert only** (`pipeline/sql/2026-11-05_feedback.sql`, the owner applies it): the sentence (at most 500
  characters, the check is in the table), the email only when typed, the screen the box opened on, whether the prompt
  opened it, capture's session and visitor ids, the person's id when the browser holds a session. Anon and
  authenticated may insert one row and never select; the owner reads the sentences in the SQL editor and
  `pipeline.funnel` prints the counts (rows, prompted, with an email, by screen; `feedback_counts` is the pure part).
- **The box is one sheet** (`openFeedback`), from a persistent Feedback link at the bar's end and in the footer, or from
  the prompt: the lead, a textarea with its count, the email prefilled from the session or the door and left blank
  when neither is known, the privacy line, Not now, Send. Sent, it thanks and closes on its own. The link draws on
  every screen but the door.
- **The prompt is a pure rule** (`Feedback.due`, `web/feedback.js`), checked when a screen draws and every thirty
  seconds while the page is visible: the first time after twelve meaningful actions (`Capture.actions`) or six
  minutes of visible, active time (`Capture.visible`, the heartbeats' sum kept in this browser; nothing more is sent),
  whichever first; never on the door or the sign-in, nor within a minute of signing in (`Feedback.signedIn` at the
  code's verify and the magic link's landing); shown counts as asked, dismissed or sent; again only after thirty days
  and only with new actions since; and once more, its own lead, when a self-serve tree first draws (`treeOpened`).
  The marks live in localStorage (`feedback.asked`, `feedback.tree`, `feedback.signin`).
- **The funnel tells the two apart**: the link is the call to action `feedback`, the prompt `feedback_prompt`, each
  with shown, click and done. A row carries the role on screen, never the sentence.
- **Everything behind `CONFIG.FEEDBACK_ENABLED`, off** until the migration is applied: a row for a table the project
  lacks is refused, and the link would promise a box that cannot send. The About page's privacy section gains the
  sentence on what the box keeps, drawn with the flag.

With this, every step of the plan of record is built. The feedback flag flips with `chore/feedback-on` once the
owner has applied `2026-11-05_feedback.sql` (the box needs neither the sign-in nor the tree, so it goes first). Still
the owner's, because each holds a secret a thread must never see or type: `CATALOG_SERVICE_ROLE_KEY` in the Vercel
project (then `TREE_ENABLED`); a domain of theirs verified at the mail provider and that provider's SMTP password in
the catalog project's Auth settings, plus the state tables applied (then `ACCOUNTS_ENABLED`). Each flip is a
one-line PR the owner approves.

**The key is a new-style secret key (2026-11-06, `fix/tree-secret-key`).** The owner put `CATALOG_SERVICE_ROLE_KEY` into
the Vercel project (Production) as one of Supabase's new secret keys (`sb_secret_…`), since the legacy `service_role`
JWT is on its way out. A secret key is no JWT, so it cannot ride in `Authorization: Bearer`; it goes in `apikey` alone
and the Authorization header stays empty (Supabase, "Migrating to publishable and secret API keys"). `web/api/tree.js`
now sends the key that way when it starts with `sb_`, and the legacy JWT in both headers as before. The health line
(`GET /api/tree`) gained `storage`: a probe of the bucket's record with the key, so production can say the key works
before anyone signs in. The pipeline scripts (`map_publish.py`, `map_feedback.py`) read the same name from `.env`
through the Python client and were not run against a secret key; check them when the owner next publishes a map.

**The flips, 2026-11-06.** The owner allowed the Supabase `apply_migration` tool in the worktree's local settings and
both migrations went in (`feedback`; `profiles`, `hearts`, `reads`). `FEEDBACK_ENABLED` flipped with #166; production's
insert was smoke-tested with the publishable key (one marked row, anon select refused). #167 merged and production's
`GET /api/tree` answered `storage: true`, so `TREE_ENABLED` flips with `chore/tree-on`: with accounts off, only a
session (the invited map users) reaches the form, so the public sees no change until `ACCOUNTS_ENABLED`, which still
waits on a domain of the owner's and the SMTP password.

## A third role set: engineering, design and legal (`feat/tech-role-set`, 2026-11-05)

The ask (2026-11-05, from the role-coverage audit of 2026-11-04): most Cornell Tech technical graduates (MEng CS and ECE,
Connective Media, Health Tech, Urban Tech, Design Technology) and its LLM graduates take jobs neither set holds. The
audit's census of 56,708 titles on 1,143 Greenhouse, Lever and Ashby boards found software 7,590 postings, ML/AI 1,556,
security/GRC 1,178, legal/policy 806, design/UX 526, data engineering 293. The 13 business roles the same audit named
go into the MBA set in another thread; Product Engineer and AI Transformation Manager were already live. The owner
approved the plan below on 2026-11-05. It lands in five pull requests; this section grows with each.

**Measured before deciding.** Workday search is loose: on 24 of the 218 Workday boards, "product designer" returned
1,659 hits at Republic Services and 1,202 at Wells Fargo, almost none design jobs; the adapter reads 15 pages a query
and fetches every matching title's details, so engineering searches would flood. The backlog database (GradBuddy
project, Pro plan, 8 GB) held 454 MB, `postings` 429 MB for 78,147 rows: about 5.5 KB a posting. Storage is not the
limit; run time and balance are.

**Decisions (the approved plan).**

1. **Set `tech`, seven roles in five fields, US only.** `software_engineer` (Software engineering); `ml_engineer`,
   `data_engineer` (Data & AI engineering); `security_engineer` (Security, with GRC and AI-governance *engineers*);
   `product_designer`, `ux_researcher` (Design & research); `counsel` (Legal: in-house counsel). Engineering, design and
   research managers are the leadership levels of their role, not roles of their own. Law-firm associates are out of
   scope (no law firm is on the registry).
2. **Each set reads every title on its own; the borders are rules and labels.** The product set keeps Product Engineer,
   Forward Deployed Engineer and its variants, and every product title that names no engineering, design, research or
   legal job (`product_gate`: "Technical Program Manager, Security" stays a TPM, "Product Security Engineer" is ours).
   The MBA set keeps data scientists and analysts, solutions, sales and support engineers, market research, public
   policy, and the GRC, compliance and AI-governance managers (its `governance` rule already drops "engineer"); a GRC
   analyst is ours only when the title says security, cyber or IT. Order inside the set: counsel, UX research, design,
   security, ML, data, then software, so "Software Engineer, Machine Learning" is an ML engineer and "Software Engineer,
   Security" a security engineer. The note in the shared session folder lists the borders for the MBA-roles thread.
3. **Three ladders on the one scale.** `engineering` (engineers, designers, researchers): associate = intern, new grad,
   I, junior; mid = II or no grade; senior = Senior, III, IV; staff = Staff, Lead, V; group = Principal, Distinguished
   and the managers of engineers, designers or researchers; director; vp = VP, Head of; cpo = CTO, CISO. A numbered
   grade counts only after the job word ("Engineer II", "SDE 3"); a range is read at its lower end ("Senior / Staff");
   "Member of Technical Staff" is a job name, not the Staff grade. `legal`: Counsel is mid, Senior Counsel senior,
   Assistant GC staff, Associate GC director, Deputy GC vp, General Counsel cpo. `bank`: at a bank, or wherever a bank
   grade is set off beside a working title ("Site Reliability Engineer - Vice President", "Associate, Software
   Engineering"), Vice President is senior, AVP and Associate mid, Analyst associate.
4. **The entry mark is `grad` or none, with `intern`** (`pipeline/entry_tech.json`): the title names students or new
   graduates (new grad, university graduate, early career, a graduation year, residency, apprenticeship, analyst
   programme, law clerk), or, on an associate-level title, a line of the text does. A firm row (the grade an employer
   hires graduates at) enters only with its source; there are none yet.
5. **One taxonomy, extended** (PR 3): about 60 skills marked `only: ["tech"]` (languages, systems, data and ML methods,
   security, design craft, contract law), ten MBA skills widened to `["mba", "tech"]` (security frameworks, AI
   governance, law degree...). The product and MBA extractions cannot change; a rerun proves the diff is zero.
6. **The scrape is capped** (PR 2): US only, decided at the listing; at most 30 open postings per employer and role,
   held postings first, nothing ever deleted (`sampled` records what was not kept); 3 pages per query on search
   boards, with exact-title queries (`SEARCH_QUERIES`); a count-only run in Actions before any store run. Estimate
   about 20,000 postings, 110 MB, 20 minutes for the Workday family.
7. **Shown behind `CONFIG.TECH_ENABLED`** (PR 5) only once every product eval has its counterpart (PR 4: golden
   postings, entry labels, integrity and graph parts, hand-written and published sample résumés with bands, the model
   read on the whole set, the taxonomy fields, the class picker, the games).

**PR 1 (this branch): the title rules.** `pipeline/roles_tech.py` (roles, borders, ladders, entry mark, `export()`),
`pipeline/entry_tech.json`, `web/data/roles_tech.json` (written by `python -m pipeline.roles_tech` until the tech graph
build exists) and its reference reader `evals/roles_tech.mjs`; `evals/titles_tech.json`, 748 titles labelled by two
model readers that saw a written spec and never the rules: 480 drawn by keyword and at random (seed 11) from a fresh
census of the 1,098 Greenhouse, Lever and Ashby boards (54,658 titles), 236 written to probe the borders, banks and
ladders, 32 entry titles; 76 are `sure: false`. `evals/run_pipeline.py --roles tech` checks role, level and ladder,
entry mark and the JavaScript reader (`pipeline_baseline_tech.md`; CI runs it). The first run failed 25 of 1,386
checks; the rules were fixed (no label was changed) and all pass. On the whole census the rules then gave software
8,237, ML 1,994, security 1,052, design 635, data 519, counsel 494, UX research 24 (all countries); a read of 25 random
hits per role took out the false positives it found (legal engineers, research operations at AI labs and in the field,
quantitative researchers, chiefs of staff to a CTO, an electromechanical "Staff Engineer").

**The checklist for adding a role** (`evals/README.md`, "Adding a role", landed the same day in #144) applies to every role of this set, with the tech files in place of the MBA ones. PR 1 is its part A, except the résumé-title twin (`evals/resume_titles.json`), the role blurbs and the campus subjects of the new fields, which come with the interface (PR 5) because nothing shows the set before then. PR 2 is part B. PR 3 is part C: the ~60 skills listed above are a first guess, and the taxonomy takes the ones that `role_terms` and `skill_probe` find in the set's own postings. PR 4 is part D.

**What this does not show.** The rules were fixed on the labels that now measure them, and the out-of-sample read was
one reader's: a fresh labelled sample is the honest rate (as `evals/README.md`, "Evals to build", item 4, says for the
MBA set). No Workday or Fortune titles are in the labels yet beyond the written probes; the count-only run in PR 2 is
their first test. UX research is thin (24 census titles, 11 labelled): if the scrape keeps it under the size a role
needs, it folds into `product_designer` as a specialisation rather than stand alone.

**PR 2 (`feat/tech-scrape`): the capped scrape.** `pipeline.scrape --roles tech` keeps `data/raw/jobs_tech/` and the
`tech` rows of the backlog (`backlog.ROLE_DIRS`, no migration: `role_set` is free text in the key). The rules:

- **US only, at the listing.** `scrape.in_country` drops a posting only when its location names another country
  (no location, "Remote" or "3 Locations" stay; extraction reads them again with the text). On Workday the test runs on
  the listing's location, so a foreign posting's detail page is never fetched.
- **A cap per employer and role** (`CAP_PER_ROLE["tech"] = 30`, `cap_new`): every posting the backlog already holds is
  kept and refreshed as before; a new one is admitted, newest first, while the role has fewer than 30 open postings at
  the employer. The file records `sampled` (role → seen today and not kept). Nothing is deleted; a posting left out
  today can be admitted when a slot frees, with its `first_seen` the day it was admitted.
- **Search boards sample.** The set's twelve exact-title searches (`roles_tech.SEARCH_QUERIES`), three pages a query,
  and on Workday a budget of 40 listing hits per role (the title rule returns the role). The deliberate page limit makes
  the fetch incomplete, as a capped search always did, so nothing is closed by absence and the held postings that did
  not come back are asked one by one (at most 30 per role per employer); it is logged at INFO, not as a warning.
- **`--count-only FILE`** lists Greenhouse, Lever, Ashby and Workday boards with these rules (no detail page fetched,
  nothing written, no backlog) and writes per employer and role what was seen and what would be kept.
- **`refresh-tech.yml`**: one scrape job per ATS family, on the second Sunday with `REFRESH_TECH_SCHEDULE` on, or by
  dispatch, whose default is `count_only` (the counts as an artifact). No build job until PR 3 gives the set a taxonomy;
  a dated snapshot when a full run ends. A dispatch needs the workflow on `main`, so the first Actions run follows the merge.

**The count-only run, here, on 2026-11-05** (no store involved, 11 minutes, 5,534 requests, 1,312 employers counted,
3 boards failed): the rules would keep **11,579 US postings, about 62 MB at the backlog's 5.5 KB a posting**: software
6,362 (912 employers), ML/AI 1,923 (519), security 1,263 (427), counsel 740 (312), data 643 (310), design 620 (330), UX
research 28 (27). Greenhouse 3,527, Ashby 3,717, Lever 381, Workday 3,954 from 217 boards. The cap binds for software at
53 employers and hardly elsewhere (security 5, ML 7, data 2, counsel 1). The search families not counted (SuccessFactors,
Oracle, Eightfold, Phenom and the single-employer boards, about 270 employers) should add a few thousand: the first
real scrape is about 15,000 postings and 85 MB, well inside the plan's estimate. **UX research has 28 postings at 27
employers:** too few for a role page; it will fold into `product_designer` as a specialisation unless the search
families change that (decided in PR 3, when the set has postings to read).

**Workday titles, read.** The labels hold no Workday titles, so a count-only listing of 30 random Workday boards was
read by hand: 464 titles kept, most right (Fortune software, AI, data, security and legal titles). It found eight false
positives, now excluded and pinned in `tests/python/test_roles_tech.py`: IT project managers for cybersecurity,
corporate and regional physical security, a "Systems Engineering Manager" in metrology, apparel designers at a
retailer ("Designer - Women's Tek Gear", "Associate Technical Designer"), aerospace data-handling engineers.

**PR 3 (`feat/tech-taxonomy`): the set's skills, extraction and graph.** Part C of the checklist, on a corpus the
set's own rules collected: `pipeline.scrape --roles tech --no-db` over the Greenhouse, Ashby and Lever boards on this
Mac (7,618 postings from 1,095 employers, 6,796 in the US; nothing pushed to the backlog, which holds no tech rows
yet; `data/raw/jobs_tech/` is now ignored like the other raw folders). Fortune boards (Workday and the search families)
join with the first `refresh-tech` run.

- **Phrases first.** `role_terms --roles tech` per role, read against the shared skills' shares: the shared technical
  skills are too broad for engineering postings ("AI" alone tagged 82% of them, `system_architecture` 87%, because
  every posting says "architecture" and "infrastructure"), and nothing named a language, a design craft or a contract.
- **48 skills `only: ["tech"]`**, probed with `skill_probe` until each role's share and matched sentences read right:
  seven language families (Java/JVM, JavaScript/TypeScript, Go, C/C++, Rust, Ruby, C#), frontend, backend services,
  databases, algorithms, performance and concurrency, Linux and systems, code quality, infrastructure as code,
  observability tools; orchestration, streaming, lakehouse formats, deep learning frameworks, model training, model
  evaluation, MLOps and serving, inference and GPU optimisation, LLM frameworks, research publications; threat
  modelling, application security, detection and response, offensive security, vulnerability management,
  cryptography, security certifications; interaction design, visual design, prototyping, design systems,
  accessibility, design critique, design portfolio; commercial contracts, product counselling, privacy law,
  intellectual property, corporate law, litigation, outside counsel, contract management tools. Five clusters
  (Software engineering, Data & ML engineering, Security engineering, Design craft, Legal practice). A skill the taxonomy
  had got a wording, not a twin: CI/CD and observability stay `devops_sdlc`, Kubernetes `cloud`, RAG and agents
  `genai_llm`, firmware `hardware`.
- **Six shared skills worded for the set** (`patterns_for: {"tech": ...}`): `system_architecture` (system design,
  distributed systems, technical design: 41% instead of 87%), `ai_ml` (no bare "AI": ML engineers 77%, the rest 11
  to 35%), `ux_design_collab` (an engineer's partnership with design), `quality_testing` (automated tests),
  `figma` (Adobe, Framer, ProtoPie) and `gtm` (no bare "commercial", which tagged 74% of counsel postings).
- **13 MBA skills widened to `["mba", "tech"]`**: security frameworks, AI governance, data governance, IT risk,
  third-party risk, GRC tools, law degree, regulatory change, policy management, board governance, employment law
  (`hr_compliance`), dashboards and BI development tools.
- **The other sets do not move.** `tax.for_roles("product")` and `("mba")` give the same 98 and 278 skills with the
  same patterns as before (checked against `HEAD`, and pinned by `tests/python/test_taxonomy.py`), so their extraction
  cannot change and is not rerun here. The extract text cache now fingerprints a set's own view of the taxonomy, not the
  whole file, so the next tech change leaves the MBA and product caches valid; this PR changes `pipeline/extract.py`
  itself, so the first MBA and product refreshes after it retag every text once (the MBA build has 180 minutes).
- **Evidence and field entries.** An evidence entry per new skill; 57 field entries for the five fields, on the twelve
  skills four of them ask for (the behaviours, prioritisation, cross-functional work, stakeholder management, process
  improvement, GenAI, security and privacy), each carrier taken from the skill's co-occurring skills in the field's
  postings. `evals/run_taxonomy.py` now reads the tech set's fields beside the MBA ones (coverage counted per set) and
  `graph_tech.json`; without `data/processed/jobs_tech.json` it reports the tech fields as waiting and checks their
  entries for shape only. All five parts pass on the local corpus: coverage 456, grounding 1,251, published 1,247.
- **Extraction and graph.** `pipeline.extract --roles tech` and `pipeline.build_graph --roles tech` (US only, the
  `grad` entry mark counted per ladder) build: 6,796 postings, 762 employers, 159 skills, a 0.7 MB index and 7.3 MB of
  role files. `evals/extraction_baseline_tech.md` (`role_coverage --roles tech`) is committed from this local corpus;
  the processed file and the web files are not: they come from the store, so `refresh-tech.yml` now has the build job
  that writes them and opens a `data/tech-<date>` pull request, merged by the job when the set's evals and CI pass.
- **What the first numbers say.** Software 3,867 postings at 654 employers, ML/AI 1,232 (363), security 621 (265),
  design 414 (240), counsel 353 (184), data 294 (187), UX research 15 (15). UX research stays a small role (`*` in the
  baseline) until the Fortune boards are in; folding it into `product_designer` is decided on the first refresh's
  numbers. Behaviours top every role's list; the set's own skills sit at 4 to 6 per posting (median).
- **Not done (checklist C10, C11):** the model audit of the new skills (`skill_audit --roles tech`, needs a model
  key) and their definitions and depth (`pipeline.depth_gen`); both are under Later.

**PR 4 (`feat/tech-evals`): the eval counterparts that need no published résumés.** Labels first, from postings of the
local corpus drawn by seed 13 before any rule was run on them, by model readers that saw a written spec and never the
code or the patterns:

- **Golden postings** (`evals/golden_tech.json`): two US postings per role, 225 must and 144 must-not skills, the text
  kept in the file. The tagger finds 87.6% of the must skills and tags 26.4% of the must-not ones; the floors are set
  there (0.87, 0.27). The MBA set's ceiling is 16%: most of the tech set's wrong tags are shared product skills (launch,
  partnerships, growth loops, go-to-market, pricing) that fire on what a company says about itself. A tech wording for
  them is Later; the patterns were not tuned against the labels that measure them.
- **Entry marks on postings** (`evals/entry_tech.json`): 130 postings, 53 marked `grad` (39 internships), read with
  their text. The first run missed one ("Software Development Engineer in Test I": a grade at the end of the title
  is now read wherever the job word sits); 128 of 128 sure rows pass.
- **The pipeline parts, per set.** `run_pipeline.py --roles tech` now runs entry, golden, integrity, graph and
  matcher beside titles and js; integrity, graph and matcher read the set's processed and graph files and wait where a
  checkout has none (CI, until the first `refresh-tech` lands; the refresh's build job runs them). On the local data:
  1,729 checks pass. `evals/graph_mba.mjs` takes the set (`node evals/graph_mba.mjs tech`); `roles_tech.export()`
  gained `covered_by`, which the graph part reads.
- **Matcher samples** (`evals/resumes_tech/`, `node evals/run_tech.mjs`, `evals/baseline_tech.md`): seven hand-written
  résumés, one per role and a pivot (a Cornell Tech MEng CS new grad, an ECE embedded MEng, a Connective Media designer,
  an ML master's with a workshop paper, an IT administrator turned SOC analyst, an LLM graduate from a law firm, a data
  analyst turned analytics engineer), each with targets, a judgment band, must-evidence, must-not-tag and real gaps,
  written before the runner read them. The skill checks need only `web/data/taxonomy_tech.json`, now committed with
  `subskills_tech.json` (`python -m pipeline.roles_tech` writes both from the taxonomy; the js part fails when they are
  stale), so they run in CI; the scores wait for the graph. The first run found four patterns too narrow on résumé
  language (profiling and latency, a portfolio link, counselling on product launches, vulnerability scans), fixed. Three
  matcher limits are marked as known misses with their reason: the level read counts years in product, so every tech
  career reads as associate; a paper under a Publications heading is read as a mention; the LLM sample's counsel score
  (46%) sits under its band because of the first. All three belong to PR 5, where the matcher learns the set.

**Still owed before the set is shown** (PR 5 and after): bands from published résumés (`calibrate.mjs --roles tech`,
ten or more samples per field in `external_sources.json`; done 2026-11-06 for software and security, see "Bands of fit
for the tech set"); the model read over the whole résumé set once the tech
skills reach `/api/infer`'s list; the class picker's counterpart (Cornell Tech's technical courses tagged with
`catalog_tags.mjs` reading `taxonomy_tech.json`, and labelled cases in `evals/classes/`); the games' evals over the
tech roles; a fresh labelled sample of titles; sponsorship rows from tech postings.

**PR 5 (`feat/tech-interface`): the matcher reads the set, and the interface carries it behind `CONFIG.TECH_ENABLED`
(off).**

- **The matcher reads tech titles.** `web/match.js` reads `roles_tech.json` itself (`compileTechRoles`: the words that
  are never the job, the product set's titles left to it, customer-facing and hardware engineering out, the ladder from
  the title), so a résumé's jobs are tech roles and the years and level in the target role come from them, as the MBA
  roles' do. `tests/web/match.test.mjs` holds it to `evals/roles_tech.mjs` on all 748 labelled titles. On a résumé a
  level comes only from a grade the title names, and a lawyer in private practice ("Associate, Technology
  Transactions", "Attorney") reads as counsel, a résumé-only rule (law firms post nothing in the set). A target may name
  its role (`target.family`) when no postings are loaded. A credential (a certificate, a licence, a publication) is now
  held wherever it is listed, under an Awards or Publications heading too; `evals/run.mjs --baseline` does not move.
- **The three known misses of PR 4 are gone**: the level read now passes on all seven samples, and the publication is
  read. One expectation changed, with its reason in the sample's note: the LLM graduate (22 months at a firm) reads as
  associate, under the matcher's two years for mid, and a junior lawyer against mid-level counsel postings scores in the
  40s, so its band starts at 35%.
- **`web/atlas.js`.** With `TECH_ENABLED` (read through `config()`, as `Catalog` reads its switches), `index()` also
  loads `graph_tech.json`; its five fields join the field list with `set: "tech"` and its roles are `tech.<id>`. A
  missing file leaves the site as it was. `role()` reads a tech role from its own index (skills, ladders, evidence);
  `matcher()` builds it with `taxonomy_tech`, `roles_tech` and `bands_tech.json` when it exists (no file, no verdict);
  `roughFit` reads the tech roles with a second reader on the set's own taxonomy and rules; distinctiveness for tech
  roles is measured against the MBA and tech roles together (`baselineTech`).
- **The interface.** The field page of a tech field lists its roles; its chart and the skill-map link wait, because the
  skill map is built on the MBA skills and has no tech eval yet. The skill map, Skill Path, Know the role and Climb the
  ladder keep to the product and MBA roles (`Atlas.shownEverywhere`). The role page, the postings, the grads chip
  (`grad` reads as the MBA set's new-graduate mark), the share tip ("all engineering, design and legal roles") and the
  fit screen work for tech roles. Checked in a local preview with the switch on and the local graph: five tech fields on
  Explore, the field and role pages, and the fit screen for Software Engineer with the MEng sample (8 of 8 core asks, no
  verdict).
- **Off on `main`.** The switch stays off until the evals PR 4 lists as owed exist, the first `refresh-tech` has put the
  set's files on `main`, and the owner says so.

**The first refresh (2026-11-05).** `refresh-tech` ran count-only in Actions (11,542 postings would be kept, within 0.3% of
the local count; Workday 12 minutes), then for real (every family; Apple's board took 40 minutes, Workday 22). It found
13,831 US postings at 1,118 employers: software 7,103, ML/AI 2,348, security 1,576, counsel 1,026, data 879, design
849, UX research 50 (33 employers). The set's pipeline evals (1,729), the résumé samples (147) and CI's checks passed;
the taxonomy eval failed coverage, because with the Fortune boards three more skills reach four tech fields: influence
(data, security, design, legal), program management (software, security, design, legal) and stakeholder management
(software). Nine field entries were added, grounded on the refresh's postings (`fix/tech-refresh-fields`). The
dated snapshot ran as a job of its own, which has no `data/raw/jobs_tech/`; it now runs in the build job after the pull,
as `refresh-product` does. The run's data PR (#156) opened as a draft.

## The refresh build job gets 340 minutes (`fix/refresh-build-timeout`, 2026-11-05)

The refresh-mba run of 2026-11-05 (run 42075399850) was the first after the thirteen business roles. It scraped every
family, then was cancelled in its build job at the 180-minute limit, 20,000 postings into the extract.

The cause was a cold text cache. Its fingerprint covers the taxonomy, `pipeline/tax.py`, `pipeline/extract.py` and the
depth files. The tech role set had changed the taxonomy since the cache was last written, so the two-core runner tagged
every posting, at about 0.45 s each.

Decisions:

- The build job of all three refresh workflows gets 340 minutes. The scrape jobs already had that.
- Step 10 of the add-a-role checklist ends with `pipeline.store push caches` after a re-extract, so a taxonomy change
  leaves the cache warm for the next refresh.

That run's data was finished another way: a local extract on nine workers read the dated storage snapshot, the warm
cache was pushed, and the build was rerun.

## `rough_fit` skips the roles with no postings yet (`fix/rough-fit-empty-roles`, 2026-11-05)

- **What broke it.** The thirteen business roles of 2026-11-05 (`feat/mba-roles-13`) went into `graph_mba.json`'s
  families before any refresh gave them postings. `evals/rough_fit.mjs` took its role list from `G.families` and passed
  each role's postings to `M.match`, so for those thirteen the target's `jobs` was `undefined` and `match.js` threw
  (`jobs is not iterable`). `evals/graph_mba.mjs` already skipped them; `rough_fit` did not.
- **The fix.** The eval scores over the roles with postings (51 today) and names the ones left out in `rough_fit.md`.
  When `refresh-mba` gives the thirteen postings they join on their own. No matcher change.
- **Rerun on the whole sampled set** (59 resumes, 45 published, as on 2026-10-14): median Spearman 0.79 (was 0.80 over
  50 roles), the full top role in the rough top 5 78% (80%). It passes its floors. Reading the PDF and DOCX samples
  needs `npm install` in `evals/`; without it, or without `pipeline.store pull evals`, the run sees about 21 resumes
  and fails the top-5 floor (62%).
- **Not in CI.** `ci.yml` has neither the store key nor the published samples, and on the in-repo samples alone the
  floors don't mean anything. Its place is the checks step of `refresh-mba.yml`, which has the key, after
  `pull evals` and `npm ci` in `evals/` (listed under Later).

## Bands of fit for the tech set (`feat/tech-bands`, 2026-11-06)

The 304-résumé calibration set had no résumé written for a tech role, so the bands needed new samples first.

**The samples.** Five searches (one per field) listed 64 published samples from universities, engineering and law
schools and community colleges, never résumé sites and never a real person's résumé. They are in
`external_sources.json`, read from listing pages and search results with no file opened. `fetch_external.mjs --roles`
fetched 45 of the 55 marked for it; ten links were dead or refused, and `MAX_MB=15` let two long design guides through.
Each file was then read before it got an entry in `external_expectations.json`, and 15 packets were cut into résumés by
line range. Only the tech résumés of mixed packets were cut. A part that carried a real-looking personal email and
phone was left out, and so were two whole files (Penn State IST: no guide text, contact details matching the names; a WCSU handout
with no résumé in it).
Two "data" samples read as general CS master's résumés and are filed under software engineering. Usable now:
software 18, legal 30, security 11, design 8, data and AI 5.

**Years as placeholders.** Many school samples date everything "20XX". The rule stays that a template is left out of
calibration, with one exception: `only_years: true` marks a template whose only placeholders are the years. Its words
are a whole résumé of a student or new graduate, so the years read (near zero) are the years such a person has.
Fifteen tech entries carry it; no MBA entry does, so the MBA and product calibrations do not change.

**Adjacent, for this set.** Three of the five groups hold one role, so "the other roles of the group" left almost no
adjacent scores. The first run put the middle line (57%) above the top one (52%). For the tech set, adjacent is a
tech résumé against a tech role it was not written for, and another field is a résumé written for an MBA or product
role (`adjOf` in `calibrate.mjs`). The MBA set keeps its groups.

**The scoring is the site's.** The site weighs tech asks by how distinctive they are against the MBA and tech roles
together (`web/atlas.js`); `run_tech.mjs` did not, so its scores were not the site's. Both evals now take the baseline
from `evals/lib.mjs` (`techBaseline`), and a test holds the site's to it on the real data. All 147 sample checks still
pass with the site's scoring.

**The result** (`evals/calibration_tech.md`, `web/data/bands_tech.json`, 376 résumés). In range from 29%, reads
like people in the role from 54%. Related background from 13% for software and 11% for security. A same-role score
ranks above an adjacent one 78% of the time and above another field's 80%. No bands, so no verdict:
- **Data and AI**: 5 samples.
- **Design**: 8 samples.
- **Legal**: half of the 30 law résumés score below the group's own bottom line.

Legal is a finding, not only a count. Counsel's core asks come out as "regulated industries and compliance" and risk
management. The legal skills (contracts, litigation, IP, privacy) sit among the common asks. So a law student's résumé
scores lower against counsel than an MBA compliance résumé (same-role median 13%, other field 19%). The fix belongs to
the taxonomy, not to the bands.

## The model read for the tech set (`feat/tech-infer`, 2026-11-06)

**What changed.**
- `/api/infer` offers a fourth set, `"all"`: the MBA list plus the 45 skills only the tech set has. They are offered by
  name only, because tech skills have no definitions yet.
- The site sends `"all"` only with `CONFIG.TECH_ENABLED` on. Its `found` then includes what the tech patterns found
  (`Atlas.roughFit`'s new `shownT`).
- The tech rough reader now applies the model's answer, as the MBA reader already did; before, the tech roles' rough
  scores ignored it.
- The `"both"` request stays byte-identical, so the site with the switch off asks exactly what it asked before.

**The runs.** Both settings ran over the whole résumé set through this branch's preview route (the 8 samples plus 376
published résumés, 344 files present). Answers were not in the store's caches, so every résumé was asked again, about
$0.45 a run.
- **`"both"`** (`infer_baseline.md`): 3.2 skills inferred per résumé; 40 bands up, none down. All four must-be-zero
  counts are zero (credentials, behaviours, unknown ids, quotes not in the text).
- **`"all"`** (`infer_baseline_tech.md`): 3.3 per résumé; 45 bands up, none down; the four counts are zero.
  - On the 72 tech samples scored on their own tech role: 196 skills inferred, 56 of them tech-only (litigation,
    databases, contracts, privacy law, visual design, backend services lead).
  - Median score 38% → 41%, three bands up.
- **One expectation lost in the `"both"` run.** `pivot_phd_hci` got `stakeholder_mgmt` from "coordinated timelines with
  clinicians and IRB", and it is one of that sample's `real_gaps`. The request is unchanged, and the same résumé was not
  tagged in the 2026-11-01 baseline or in the `"all"` run, so this is the model's variance. It is left as measured,
  not tuned away.

## The class picker for the tech set (`feat/tech-classes`, 2026-11-06)

**The tags.** `pipeline/catalog_tags.mjs` reads each class twice: with the MBA taxonomy, as before (`tags`), and with
the tech set's (`tags_tech`). It records the tech taxonomy's hash, so `tests/web/catalog_files.test.mjs` fails when the
tags go stale; that test also checks a sample of the tech reading against a live read. Of 127 classes, 114 carry a tech
tag and 66 a skill only the tech set has (algorithms, backend services, prototyping and model training lead).

**The picker.** With a tech role among the chosen roles, a card's tags are the two readings joined (`Catalog.tagsFor`,
in `web/classes.js` and the network screen's professors). With none, the MBA reading alone, as before.

**The catalog.** `pipeline.catalog_export` was rerun to build the local file. The research folder's roster is from
2026-11-01, so the public file gains two classes (INFO 5315 Conversation Engineering, LAW 6492 IPOs for Technology
Companies). The MBA reading changed for four classes: those two, plus INFO 5305 and NBAY 5180, whose text changed.

**The eval.** `evals/run_classes.mjs` gains 21 cases: the seven tech samples, each against its own tech role, one
neighbour and both together. The lawyer's neighbour is the MBA compliance role, so one case mixes the sets. The
expectations were written from the catalog before the picker ran on them.
- 0 failures, 16 known failures, each with its reason. They share two shapes:
  - The gaps sort lets a class that names one small gap outrank the role's core course (AI Law and Policy above
    Advanced Operating Systems for a CS student, whose gaps include hardware and security).
  - Broad syllabus tags (Advanced ML Systems is tagged only AI/ML and hardware).
- Some misses read acceptably: ML Hardware and Systems leads the ML cases in place of Advanced ML Systems.

**Not this change.** The MBA and product cases have 11 failures and 2 known failures that now pass, on `main` as
well. The data refreshes since the 2026-10-31 baseline moved them, and the class eval is not in CI. The baseline
committed here records them as they are.

## The games for the tech set (`feat/tech-games`, 2026-11-06)

**Know the role deals the tech roles.** It is the game a role page's "Practise" link opens, and it works from posting
shares alone. A tech role's pool uses the same rules over the tech index's skills.
- A decoy's other role is another tech role, or an MBA role that prizes a skill the two sets share.
- The lift is measured against the tech set's baseline (`ix.baselineTech`), as the site's matcher does.
- The shell offers a tech role only to a game that says it deals the set (`defaultRole(..., { tech: true })`,
  `picker({ tech: true })`), so the other games never open on one.
- `evals/game_know_the_role.mjs` runs with the tech index on: 63 roles, all playable, every rule holds.
- On the tech roles: 14 to 22 real asks a role, 28 to 39 decoys; a first board's decoys come from business roles
  (vendor management, partnerships, positioning).

**The other five stay with the product and MBA roles,** each for a reason in the data or the design:
- **Climb the ladder** sorts a skill's statements by level, from the depth files. The tech skills have none (checklist
  C10 and C11 in "Adding a role").
- **Skill path** plays on the skill map, which does not cover the tech set.
- **Spot the real ask** reads passages that `pipeline/game_passages.py` cuts from postings; none are cut from tech
  postings yet.
- **Guess the role** and **Where's the demand** deal across the fields of one role set (five rounds, one field each).
  The owner decided on 2026-11-06 that both stay business-only: no tech edition.

## The usability audit of 2026-11-06: the harness, nine fix clusters, the site guide (`chore/ui-harness` … `feat/site-guide`, 2026-11-06)

**The ask.** Cornell Tech's pre-enrollment runs Nov 10–12, and many students meet GradBuddy there first. The owner
asked for an audit of every public surface, in every visitor state, before that week. Every broken or blocking
finding was to be fixed, and a guide in context was to explain what each screen does.

**The harness** (#172, `chore/ui-harness`). `tests/ui/serve.mjs` serves `web/` with its two functions mounted as
Vercel mounts them. Playwright (a library that drives a real browser) runs the specs as a phone (390×844) and as a
desktop (1280×800). The `visitor` fixture gives four states: fresh (the door not passed), campus (a Cornell address),
general (any other address) and signed in. It stubs every write to Supabase, so no event, waitlist or feedback row
leaves the machine. axe (an accessibility checker) reports the WCAG 2.1 A and AA violations and never fails a test.
Three working facts:
- The threads worked in shared clones under the session scratchpad, not in git worktrees: the app refuses writes
  into a sibling worktree.
- The tree key is live in this Mac's environment, and the local server reads it. A signed-in tree build on the
  local server would write to the production `maps` bucket. Never submit the tree form locally.
- The Tally door sends a local visitor on to production after the form (a Tally setting), so the fixture passes the
  door by its return address.

**The method.** Three auditors, read-only, each took one part of the site: A the door, home and Find classes; B Find
jobs, Explore careers, About you, the field map and the games; C Networking, the sign-in and map gate, feedback, the
top bar, the footer and About. Each made three passes in the three states and both viewports. Pass 1 held every screen
against ten usability heuristics. Pass 2 ran three visitors as task scripts: a graduate student who wants any job, a
person with a target role, a person who wants to understand a field. Pass 3 checked the copy rule, axe, a keyboard-only
path and the contrast of the text tokens in both themes. Each finding has one plain title, the surface, the state, a
severity, the evidence (steps and a screenshot or an axe rule) and a fix, or the flag "explain" when the control is
right and only unlabelled. Severity: broken (a path fails), blocking (a first-time visitor cannot tell what to do
next or what happened), cosmetic (the rest). The three files held 87 findings; the dedupe left 75: 5 broken, 16
blocking, 54 cosmetic.

**The owner's decisions at Pause 1.**
- Scope: every broken and blocking finding, and the cosmetic ones that live in the same files. The rest goes to Later.
- The door's own chrome (the top bar, the brand, the footer's About) passes the door as "Skip for now" does.
- The Fit sort on Find jobs ranks by share with a floor: N / max(M, 15). The floor sits near the 7th percentile of
  the skills a posting asks for, so a thin two-of-two posting does not top the list.
- The feedback box opens with its email field empty. It offers the address on file as one press ("Use …").
- The owner waived Pause 2 (the review of the guide's design) and gave full clearance to build it.

**The nine clusters** (one pull request each, stacked; merge in this order: #172, #177, #178, #179, #180, #181, #183,
#182, #184, #185, then the guide's pull request and this one). All 5 broken and all 16 blocking findings are fixed,
with 49 of the 54 cosmetic ones and 12 more that the fixers and the checks found on the way. Of the other five
cosmetic findings, the guide alone explains four, and one is Tally's (the dark door's purple Submit), deferred.
1. The door (#177, `fix/door`): the door's top bar and footer About did nothing; the Tally door had no Skip; the
   native door's student line was wrong; the top bar lacked Find classes after the Tally return; "Question 2 of 3"
   sat over four bars.
2. Find classes and the campus gate (#178, `fix/classes-gate`): "Find classes relevant for this role" showed to a
   visitor with no campus address; a visitor sent home from Find classes got no word why; the Find classes screen's
   "Read my fit" with no role showed nothing; the screen did not say "pick a role first"; focus fell to the page after
   each redraw; the pre-enrollment dates, the gap names, the empty-list filters, the Faculty tab's "asks", the picker's
   order and its two Product Marketing Managers, the band tag's contrast.
3. Phone layout (#179, `fix/phone-layout`): the role page was 1,246 px wide on a phone, so the "Your fit" tab opened
   off screen; the Networking prep card started 2,040 px down; Find jobs put the field list above the postings; the
   panels were cut at the right edge; the top bar took four rows; the skill map's labels overlapped; the game board
   broke words.
4. Keyboard and contrast (#180, `fix/keyboard`): a keyboard could not reach "choose a file", so it could not give a
   résumé; Find jobs, the launcher and Networking dropped focus after a choice; the Networking types ignored the arrow
   keys; the feedback sheet let Tab leave it; links in a sentence had no underline; names that lacked their visible
   words; the game's key hint at 4.09:1.
5. The résumé return path (#181, `fix/resume-return`): "Add your résumé" on Find jobs and on Networking's prep card
   ran the whole wizard and lost the search; the rail said two questions over a wizard of three; the résumé line
   named the AI reader when it had not answered; "résumé" and "resume" both showed; "Start over" erased everything
   without a question.
6. The fit screen, the course screen, the games and Explore (#183, `fix/fit-course-games`): the course screen said
   "0 of the 0 skills" at Entry; the rail said "7 of the 7" while the fit screen listed eleven skills to evidence; no
   link led to the course screen or into the games; two screens were called Explore (`#/explore` is now "The fields
   and their skills", crumb "All fields"); the intake boxes said their lines twice; one thing carried different counts
   on different screens.
7. Find jobs (#182, `fix/jobs-fit-sort`): the Fit sort put Staff and Principal postings first for a new graduate;
   the MBA set's Product Manager cards had no field; a phone had no way to the filters below the postings.
8. Networking (#184, `fix/network`): the Role box found nothing for "data" or "software" and did not say what it has;
   "Who to look for" showed titles from the employers first in the alphabet; the recruiter's links were senior
   postings; a Product Marketing Manager level row said "Product Manager"; skill names kept capitals mid-sentence;
   the Faculty tab overflowed a phone.
9. Feedback, the sign-in, About and the chrome (#185, `fix/feedback-signin-about`): the feedback box sent the door's
   email unasked and took a non-email; the map's sign-in gave a visitor without an invite no way on, lost `next`, and
   said "Check your connection" on a rate limit; About jumped to the top when its class count loaded, and said "About
   the data" in the footer; one breadcrumb rule (`Routes.Crumbs`); the Feedback link looked like the current page; the
   theme button had no visible name and one press in three changed nothing.

The audit's fixes touched screens frozen with the fit flow (2026-10-26): repairs, not new work, by the owner's brief.
No matcher, taxonomy, model-read or pipeline file changed, so no eval chain was due.

**The guide** (`feat/site-guide`, `web/guide.js`, behind `GUIDE_ENABLED`, shipped off).
- Shape: tips per screen, not a linear tour. On a first visit to a screen, two to four spotlight steps on its
  controls, 41 rows over 11 screens; the door has none (the owner dropped its one tip on the morning after: the door's
  own copy is the guide there). "Show me around" in the top bar and the footer replays them.
- Build: hand-rolled, no library: a classic script like `feedback.js`, with a pure part node tests. Strings in
  `Copy.guide`, checked by the copy rule; styles from the tokens. A step whose target is not in the page is skipped, so a
  step never points at nothing.
- Gating: the flag; a run waits until the screen is still (and for its ready element on the fit screen and
  Networking); nothing else open; the screen unseen, or its version raised. The seen-state is `guide.seen` in
  localStorage; a screen counts as seen at its first tip. The feedback prompt waits while a tip is due or open.
- Phone: at 640 px and under, a bottom sheet (at most 45% of the height) and a ring on the target, no dim layer.
- Accessibility: the card is a non-modal dialog. Focus moves into it, Tab stays among its buttons, Esc skips. The spec
  had every end give focus back; as built, Done, a skip and a vanished target give it back, while a click on the
  target (it goes through to the page) and a route change do not. The page is never inert, so a screen reader can leave the card.
- Instrumentation: no migration. The tips send `cta` rows: `guide_<screen>` shown, click, done; `guide_skip` done;
  `guide_relaunch` click (kept, so the funnel tells a replay from a first visit). `pipeline/funnel.py` prints shown,
  completed and skipped per screen.
- Versioning: one version per screen (all 1). Raising one shows that screen's tips once more to everyone.
- Two behaviours the build added to the design: `.guide-room`, 50vh of padding below the page while the phone
  sheet is open, so a target near the page end can scroll above the sheet; and Esc caught in the capture phase, so
  the app's own Esc handler does not also fire.
- Two phone fallbacks in the step table: the home relaunch tip and the About feedback tip point at the footer's link
  when the top bar's link sits past the phone's edge.
- Four copy changes from the plan: the field screen's heart tip says "All fields" (the cluster 6 rename); the home
  relaunch tip says "on a screen with tips"; the Networking types tip says "a recruiter or a hiring manager" (a
  gmail visitor has no alum tab); the role rail tip says "in the fit box" (the desktop rail is headed "How do you
  fit?", the phone tab "Your fit").
- The six "explain" findings it resolves. The guide alone explains four: the class cards' band and the label "from
  the course description"; the subject codes (BANA, NBAY); the gap count that changes with the program answer; the
  role page's closed areas. Two also got an interface change: the fit screen's two counts (a line under the lead)
  and the Explore view buttons named only by a glyph (an aria-label).

**Deferred** (each is a line under Later, below). The Tally-owned items: the dark Submit colour, the contrast inside
the iframe, the redirect to production; they are the owner's form settings. The data strings (a role blurb's passive,
team names repeated in titles): a data pass and a cleaner rule, with their own checks. Six token pairs under 4.5:1
that no screen draws as text. The phone Tab order after the CSS reorders: a markup change on three screens. The
Product field filter on Find jobs: the owner's call. The verifiers' small residuals.

**Not audited: the signed-in state** (the map, the tree form, the hearts' sync, Forget, "Get your tree", the feedback
email from a session, the top bar with Sign out). The owner's relayed code and magic link both answered
`otp_expired`. Outlook's Safe Links opens a link in a mail before the reader does, and the six-digit code shares the
link's token, so the scanner spent both. The risk for `ACCOUNTS_ENABLED`: Cornell mail is Outlook, so the code email
template must carry `{{ .Token }}` and no link, or no student can sign in.

**The tests at the top of the stack.** `npm test`: 478 web tests, 477 pass and 1 skip (it was there before).
`npm run test:ui`: 364 tests, 300 pass and 64 skip (a viewport's own cases and the signed-in ones), none fail.
`tests/python/test_funnel.py` passes. The evals are unchanged (`run.mjs` 515; `run_classes.mjs` 197 pass, 11 fail,
3 known).

## The tech set's last pieces before the switch (`feat/tech-go-live`, 2026-11-06)

The four items "A third role set" left for the interface pull request, done before `TECH_ENABLED` flips.

**Role blurbs.** One sentence for each of the seven tech roles in `web/data/role_blurbs.json`, keyed `tech.<family>`,
written from each role's top asks. Each is under 15 words, as the file's rule asks.

**Campus subjects.** `field_subjects` in `web/data/sp27_campus.json` gains the five tech fields: software (CS, ECE,
TECHIE, INFO), data and AI (CS, ORIE, ECE, BANA, INFO), security (CS, ECE, LAW, INFO), design (DESIGN, INFO) and
legal (LAW). These subjects come from the class titles of the Spring 2027 roster. A subject left out only loses
the tie-break. Real estate (CRP) stays out of legal: its land-use classes would win counsel's ties. The classes test now asks for one entry per field of both role sets.

**The résumé-title twin.** `evals/resume_titles_tech.json` has 156 titles as résumés write them, checked by
`node evals/run_tech.mjs`.
- 65 rows come from the published tech samples, with the employer line beside them. I drew them from 739 job lines
  in the 64 tech files and the seven samples.
- The rest are edges written from the posting spec: hardware, customer-facing and IT-support jobs; graphic and
  interior design; data analysts and scientists (an MBA role); paralegals and counsellors.
- I labelled every row before running the reader. The first run passed 145 of 156, with every level right.
- The fixes are rules only a résumé needs, in `web/match.js`. The posting rules are unchanged.
  - A judicial intern, extern or clerk reads as counsel.
  - A bare "Associate" whose employer line is a law firm (LLP, "law firm") reads as counsel.
  - An internship named by its field alone reads as the role ("Embedded Software Intern", "Android Development
    Intern", "Cyber Security Intern"). A posting writes the job word instead.
  - `RESUME_TITLE` ("Growth Marketer", "Change Manager") answers only with a family the matcher's role set holds. The
    tech matcher had been reading those titles as MBA roles.
- Result: 153 of 153. Three known gaps keep their reasons:
  - Google's "Engineering Practicum Intern": the title names no field, and a résumé carries no industry.
  - An information systems security officer.
  - A control-systems designer.
  The last two need posting-rule changes (Later).
- The MBA résumé titles stay at 173 of 173.
- One effect reaches the class picker. The counsel sample's "Associate" at a law firm now reads as counsel held. That
  closes six of its seven gaps against In-house Counsel, so the picker sorts by score. Technology Transactions II falls
  to rank 17, recorded as a known failure with that reason; the other 10 failures are the ones main shows. The tech
  bands do not move (`calibrate.mjs --roles tech`); the level read now agrees with the résumé in 66 of 72 samples, up
  from 65.

**One role in a field.** Four tech fields hold a single role, a case no business field had. The field tiles and the
field line on Explore careers now say "1 role" there (`tileOne`, `fieldLineOne` in `web/copy.js`), where they said
"1 roles".

**Sponsorship.** `evals/sponsorship.json` gains 40 tech postings (`set: "tech"`): 17 yes, 13 no and 10 silent.
- They were drawn from the 2026-11-05 tech refresh with a fixed seed, one per company.
- The draw covered postings that name sponsorship, ones that use the word otherwise (clearance sponsorship, sponsored
  open-source projects, mentoring) and ones that say nothing.
- Each was labelled from its own sentence before the reader ran. The reader got 28 of 40 right.
- The patterns in `pipeline/sponsorship.json` now read these:
  - "We do sponsor visas", "can sponsor your visa", "happy to support visa sponsorship" and "happy to sponsor
    international candidates";
  - "eligible for visa sponsorship", visa sponsorship in a benefits list, and a bare "Sponsorship available" (but
    not after "clearance" or "security");
  - "support H-1B transfers";
  - "not sponsoring" and "permanent work authorization is a condition";
  - a no that names two qualifiers ("unable to offer new H-1B visa sponsorship"). Before, it read as yes.
- All 62 rows pass.
- I ran the old and new readers over the 7,618 tech postings at hand: 147 move from silent to yes, 13 from silent to
  no, one from yes to silent (the clearance) and one from yes to no (the H-1B case above). I read samples of each
  group and every one was right. Nine of the twelve sampled yes moves are one employer's standing line.
- The new reads reach the processed files at the next extract of each set. The MBA raw files were not on this
  machine, so their change is unmeasured.

## A fresh sample of tech titles (`evals/tech-titles-fresh`, 2026-11-06)

The 748 labelled titles of `titles_tech.json` all pass, but the rules were written against them. This sample gives
the honest rate ("Evals to build", item 4, for the tech set).

**The sample** (`evals/titles_tech_fresh.json`). 420 titles drawn after the rules, none already labelled:
- 240 by plain keyword and 60 at random from the census of the Greenhouse, Lever and Ashby boards, with a new seed.
- 120 from postings the refresh kept on the other boards (Workday, Oracle, SuccessFactors and others). The first sample
  never saw these boards. They passed the rules, so they measure precision only.

**The labels.** Two model readers labelled every title from the first labelling's spec, never the rules.
- They agreed on the role for 403 of 420 titles, and on role, level, ladder and entry mark for 394.
- A row counts only where both were sure and agreed: 302 rows.

**The rates** (`run_pipeline.py --roles tech` reports them and never fails on this file):

| Measure | Rate |
|---|---|
| Role right | 95.4% |
| Recall | 97.8% |
| Precision | 91.7% |
| Level and ladder, where the role is right | 99.2% |
| Entry mark | 100% |

On the census draws the role is right for 96.7% (keyword) and 100% (random). On the kept postings from the other
boards, precision is 87.1%.

**The misses.**
- Eight of the twelve false roles share one shape: a bare "Engineer" or "Designer" title at a company that does not
  make software. Examples: "Engineer I - Sr Lead" at Entergy, "Senior Engineer, Occupational Safety" at Ford, "Designer,
  Toys" at Paramount, "Associate Project Designer" at Dominion Energy.
- The rule reads a bare engineer title as software unless the title names hardware; the employer's industry is not
  consulted.
- Three titles were missed: two security titles worded as "automation" and "attack" engineers, and a search
  infrastructure engineer read as ML.

Per the method, no rule was changed on this sample; the fix goes through new rows in `titles_tech.json` (Later).

## Bare titles and the employer (`fix/tech-bare-titles`, 2026-11-06)

The fresh sample of tech titles showed one shape behind most false roles: a bare "Engineer" or "Designer" title at an
employer that does not make software. 888 stored postings were bare-only; at utilities, plants, hotels, stores and
refineries they are field, facility and drafting jobs.

**The labels first.** 90 bare-only postings were drawn across employer industries ("bare-border" in
`titles_tech.json`, with each employer's industry). One reader labelled them from the spec, with the employer shown;
64 are sure.

**The rule** (`pipeline/roles_tech.py`, `BARE`):
- A bare title ("Senior Engineer", "Engineer II", "Designer") is the role when the employer's industry is unknown (a
  résumé, an employer with none on file), a software industry (`SOFTWARE_INDUSTRIES`), or startup portfolio tags.
  Tags for defence hardware or biotech (`PORTFOLIO_NOT_SOFTWARE`) do not count.
- At any other employer, a bare "Engineer" counts when the rest of the title names software work (`BARE_HINT`: cloud,
  data, Java, identity, site reliability, trading and the like). A bare "Designer" counts when it names digital
  product design. A bare "Developer" is software everywhere.
- The designer exclusions add data halls, substations, eyewear and visualization.
- The security pattern now reads a dash or a grade between the job and the security word ("Engineer - Cloud Security",
  "Engineer II, Cybersecurity").
- `family()` takes the industry. Extraction and the evals pass it.
- The exported rules carry `bare` patterns and `bare_titles` for the JavaScript readers. The résumé reader has no
  industry, so a résumé reads as before.

**The result.**
- All 736 sure labelled titles pass, and the JavaScript reader agrees with Python on all 838.
- One known level miss is recorded: an internship at an exchange reads on the bank ladder at the same level.
- On the fresh sample, overall precision rises from 91.7% to 96.4%, and from 87.1% to 98.2% on the Workday and other
  boards' postings. Those numbers are no longer blind for the bare titles, since the misses were seen before the rule
  was written; the border rows, not the fresh file, set it.
- The stored data changes at the next refresh: 619 postings read differently (564 leave the set, 55 move to security).
  A sample of 30 leavers read right in 27; the two clear software ones (a warehouse system, a trading engineer) were
  added to the hints.

## Skills for the later MBA roles (`feat/skills-later-roles`, 2026-11-06)

Part C of "Adding a role" for the 15 roles added after the first 50, run on the refresh that gave the 13 business roles
postings (54,792 US MBA postings, 64 roles).

**Title rules first.** Seven labelled titles (set `noise-2026-11-06` in `evals/titles_mba.json`) keep customer service
reps, Halliburton's ESG service codes, chip and network implementation and janitorial project managers out of
`sustainability`, `implementation` and `project_manager`.

**Eleven MBA-only skills,** drafted from each role's `role_terms` and probed on its postings:
- A new cluster, "Sustainability & public affairs": `esg_reporting`, `carbon_accounting`, `decarbonization_strategy`,
  `government_affairs`.
- In existing clusters: `fraud_prevention` (risk), `ats_tools` (tools), `technical_demos_poc` and
  `implementation_delivery` (sales), `crisis_issues_mgmt`, `editorial_writing` and `research_design` (marketing).
- Every pattern ties its noun to a working verb or object ("ESG reporting", not "ESG"), the lesson of the audit below.

**Context.**
- Evidence entries for all eleven.
- The `impact` field (sustainability and public policy) gets 20 field entries. `business_case`, `genai_llm`,
  `supply_chain` and `synthesis_recommendations` crossed four asking fields and get an entry for each.
- Sixteen carriers changed where the eval found no co-occurrence; no threshold moved.
- Each new skill has a "what" in its depth file (`mba_impact.json` is new). Ladders and sub-skills wait for
  `depth_gen`, which needs the OpenRouter key.

**The text cache keys on what tagging reads.** `TextCache`'s fingerprint read the whole depth files, so a new
definition voided the cache and cost a cold re-extract. It now hashes the sub-skill patterns only. A test pins that a
definition change keeps the cache.

**Evals.**
- `run_pipeline` passes (1274) and `run_taxonomy` passes.
- `run_depth` keeps 64 failures that `main` already had after the 2026-11-05 refresh: 20 cited postings no longer in
  their ladder and level, and 44 sub-skill shares outside 5% to 50%. The baseline is not rewritten, because it is written
  only from a clean run. The fix is a `depth_publish` rerun (Later).
- Bands: `calibrate.mjs --roles mba` places the 13 roles in their groups. The upper lines hold (54%, 73%) and the
  groups' bottom lines move by a point or two. `impact` gets no bands, with fewer than 10 same-role résumés. `run.mjs`
  passes (515).

**The audit of what counts as a skill** (owner's request, same day) is a proposal, not a change. It covers years of
experience, credentials, industry tags, broad patterns and behaviours across all three sets; nothing was pruned. The
owner decides row by row. The rows that land get their own dated sections.

## Requirements and industries leave the skill surfaces (`feat/skill-surfaces`, 2026-11-06)

The owner's decisions on rows 1, 2 and 3 of the skills audit of 2026-11-06 (artifact "Skill Graph Pruning Audit").
A tag stays in the data. What changes is where each kind is shown: a **skill** is something a person can learn or
show; a **requirement** is a gate the employer sets; a **filter** narrows a search.

**Years of experience is a Find jobs filter.**
- `jobs_open.json` carries each posting's `yoe` as an eleventh column.
- Find jobs gets "Years of experience" (up to 2, 5 or 8). A posting that names no number of years always counts.
- The posting panel says "asks for N+ years".
- The `yoe_*` buckets stay in the graphs: they are the requirement the fit tab compares with the résumé's years.

**Credentials are requirements, not skills.**
- A posting's skills in `jobs_open.json` hold no credential, so "N of the M skills" counts skills only.
- The graphs' edges skip every credential, so "often asked for together" no longer pairs a skill with a degree.
- The skill map and the skill path board drop them.
- A security clearance ask is flag 128, with a "No security clearance" filter.
- The role page's Credentials block is unchanged.

**An industry is the employer's sector, except where it is the work.**
- An industry (cluster `domain`) is one of a role's skills only when it is in the role's `defining` list: measured, on
  most of the role's postings and rare elsewhere (fintech for treasury and the banks). No hand list is kept.
- Elsewhere it leaves the role screen's skill areas (it stays in the role's Industries block), the posting's skills in
  Find jobs, the skill map and the skill path board.
- Find jobs gets an Industry filter on the employer's sector (`companies[].sector`, 89% of open postings).
- The matcher's "Industry fit" is unchanged.

**Interface.** `docs/GRADBUDDY_CONTRACT.md` records the new column and flag, both appended, so a reader of the old
order still reads the first ten columns.

**Checks.**
- Web tests 391; `run.mjs` 515; `graph_mba.mjs` 64 roles; `rough_fit` pass; `run_tech` 147; both game evals hold.
- `skill_path.mjs` fails on its pinned example round. The 2026-11-06 refresh data already broke it (#189's code gives
  the same failures). Its invariants hold: no player is stranded, and a perfect player always arrives. Retune under Later.

## Tighter patterns, and three skills retired or moved (`feat/tighter-patterns`, 2026-11-07)

The owner's decisions on rows 4 and 6 of the skills audit of 2026-11-06. Every pattern change was read against both
corpora first: share before and after, by role, with sampled sentences the change drops and keeps. A tightening that
dropped real asks was reverted (stakeholder management stays as it was).

**Row 4: the over-broad patterns.** A skill's pattern now needs the ask, not the word. US shares, before and after
(product / MBA):
- financial_analysis 21% to 4% / 41% to 13%: "analysis" or "budget" in any sentence no longer counts; a model, a
  forecast, unit economics or financial analysis does.
- adaptability 55% to 37% / 46% to 28%: a line about the environment ("a fast-paced environment", "multiple
  priorities") is not adaptability; a disposition line (thrive in, comfortable working in, navigate ambiguity) is.
- system_architecture 55% to 37% / 11% to 6%: "infrastructure" or "architecture" alone no longer counts.
- consulting_banking 11% to 6% / 23% to 13%: the word "consulting" no longer counts; a consulting or banking
  background does.
- execution 68% to 60% / 62% to 55%; ai_ml 65% to 58% / 41% to 35%; positioning_messaging 30% to 23% / 22% to 14%
  ("narrative" needs a qualifier; "value prop" counts); process_improvement, risk_mgmt and people_management (mentoring
  junior or other staff alone no longer counts) move a few points each; hardware stays within a point.
- Tech (on the 2026-11-06 tech refresh, 14,165 US postings): financial_analysis 12% to 2%, adaptability 50% to 33%,
  execution 42% to 34%, people_management 27% to 21%, positioning_messaging 8% to 2%, consulting_banking 6% to 1%;
  ai_ml and system_architecture keep their tech readings and do not move.
- The recruiter's sourcing reading (`patterns_for.mba` of sourcing_category_strategy) needs procurement words, not
  candidate sourcing: 31% to 16% of recruiter postings.

**Row 6: three skills.**
- `domain_expertise` is retired: it never said which domain, and the industry tags do. It leaves the taxonomy, the
  evidence file, the product depth file and the matcher's structural list, and the `must` of 7 golden rows (each note
  says why).
- `consulting_banking` is tightened (above).
- `rotational_program` moves to the credentials cluster: a programme is an entry route, not a skill, so the
  surfaces of rows 1 to 3 treat it like a degree.

**Labels.** Adaptability left `must` in 9 MBA and 2 tech golden rows whose only evidence is an environment line, each
note giving the reason. With that, must found is 85.2% (floor 85%) and 87.4% (floor 87%); must-not tagged fell.

**Field entries.** Nine entries asked for in under the coverage floor after the tightening left `pipeline/fields.json`
(financial_analysis for eight fields, positioning_messaging for analytics); program_mgmt's impact entry carries
metrics_kpis instead of financial_analysis.

**Bands.** Recalibrated on the new tags: product moves a point; MBA in range from 49% (was 54%); tech in range
from 22% (was 29%), strong from 52% (was 54%), on the full 376-résumé set.

**Not regenerated.** `evals/extraction_baseline.md` (product) and `skill_audit --reuse` need model answers
(`decisions_results.jsonl`, the audit answers) that are in neither this checkout nor the store. `run_depth.py` keeps its
64 failures, all already on main; its baseline is written only from a clean run.

## Posted dates and a Newest sort on Find jobs (`feat/jobs-posted-newest`, 2026-11-07)

A student told us a listing's age matters most for new-grad roles, and Find jobs showed no date and had no Newest
sort. The boards' own date was already in the processed files as `posted`; it never reached the graph files.

**What `posted` is.** Whatever date the board gives, read by its adapter: Workday `startDate`, Oracle `PostedDate`,
Lever `createdAt` (epoch milliseconds), Eightfold `postedTs` (epoch seconds), Ashby `publishedAt`, SmartRecruiters
`releasedDate`, Amazon, Apple and KPMG as English text, BofA as month/day/year, the schema.org boards `datePosted`.
Greenhouse gives only `updated_at`, the last edit, so a Greenhouse posting can look newer than it is; we show it as
the posting date anyway, because the board offers nothing closer. Google,
SuccessFactors, McKinsey and Goldman give no date.

**The reader.** `build_graph.posted_day` turns each shape into `YYYY-MM-DD`, and writes `posted` on every job row
of `graph.json` and of the MBA and tech role files. A value it cannot read, or a day after the build or before
2000, is null: on a list sorted by date a wrong date is worse than none. On today's processed files it reads every
value but 32 of the MBA set's (28 future days, four zeros).

**The column.** `jobs_open.json` rows gain `posted` as a twelfth column, at the end, so `firstSeen` stays the tenth
and a reader of the old shape still reads the first eleven.

**Newest and the words.** Newest orders by `posted`, else `first_seen`, newest first, undated last, a tie in the Best
match order. The card's facts line and the panel's facts end with "Posted 3 Nov" for a board date and "Listed here
5 Nov" for `first_seen` alone. `first_seen` is the day our scrape first saw the posting; it clusters on scrape days,
so it is never called a posting date. The year shows only when it is not the current one.

**Coverage** (the rebuilt `jobs_open.json`, 48,075 open US postings): `posted` on 95.7% of the 6,513 product rows and
92.8% of the 41,562 MBA rows (93.2% overall); every MBA row has `first_seen`, so every MBA row has a date and 4.3% of
product rows have none. The tech role files carry `posted` on 95.5% of their 14,165 postings. 5,243 dates of the
three processed files are more than six months old, the oldest from 2019: the date is the board's, shown as it says.

## The tech set in Find jobs (`feat/jobs-tech-set`, 2026-11-07)

The tech set (software, ML, data and security engineers, product designers, UX researchers, counsel) went live behind
`TECH_ENABLED`, but Find jobs searched the product and MBA sets only: `pipeline.jobs_open` read `graph.json` and
`graph_mba/<role>.json` and nothing else, so a student searching "machine learning engineer" found only business
postings. The tech role files already carried every column the file needs, `posted` included, so this is a reader
change and a rerun, with no graph rebuild.

**The file.** `jobs_open` reads `graph_tech/<role>.json` by the MBA set's rule (`open` true, the index's country). A
tech row's id is `t<num>`, its role `tech.<family>` (the key `Atlas.index()` gives tech roles, so the screen's field
and role lookups hold), its level indexes `levels.tech`. Two new flag bits: `256` the tech set, `512` its
new-graduate mark (`entry` `"grad"`). The bits only add; the first twelve columns keep their meaning. An industry
stays in a tech row's skills only when it defines the role (data modeling for data engineers), as for the MBA set.
`skill_ids` is the union of the three sets, so its indexes shift; the product and MBA rows decode to the same values
as before (checked row by row against the previous file), though their bytes change.

**The switch.** The file holds the tech rows whatever `TECH_ENABLED` says. With the switch off, `jobsData` drops them
before anything counts them, so the lead and the facets never name a hidden set, and home and About read the meta's
new `without_tech` counts (the employers overlap across sets, so that count is its own number, not a difference).

**The words.** A tech new-graduate posting says "A job for new graduates" and is under the Bachelor's entry filter,
with the MBA set's `pre_mba`. The tech levels fold to the same four ids, said in the set's own words on the card and on
the rail while a tech field is picked (`Copy.jobs.levelsTech`: "Mid-level or senior", never "Manager"). About's line names
engineering, design and legal roles while the switch is on.

**The refresh.** refresh-tech runs `jobs_open` after its graph build and commits the two files, as refresh-product and
refresh-mba do; before, a tech refresh left Find jobs stale.

**Counts** (2026-11-08): 62,032 open US postings, 6,513 product, 41,562 MBA, 13,957 tech (498 of them for new
graduates), at 1,559 companies (20 new, 1,121 with tech postings), 78 roles. The file grows from 11.0 MB to 14.0 MB raw,
2.6 MB to 3.4 MB gzipped. "MLE" finds two postings, the two whose titles say it; an alias table is a later change.

## Sponsorship first, new graduates marked (`feat/jobs-filters`, 2026-11-08)

Two students told us the visa-sponsorship filter on Find jobs was too hard to find, and asked for the jobs for new
graduates to stand out, "the ones that can wait until graduation next year". The sponsorship row was the second row of
"Work", the last rail group, closed by default under eight others; on a phone the rail sits after the postings. The
Entry facet read only the MBA set's marks and the tech set's grad mark, so the product set had none, and nothing read a
start year.

**A strip, not a reordered rail.** Three toggle chips sit under the search form: "Says it sponsors a visa", "New
graduates", "Remote", each with the count it would leave on. Each is the same state as its rail row (the same
`data-key` and `data-val`, one click handler, `toggleFacet`), so the strip, the rail and the chips over the list always
agree and the hash holds one value. We chose a strip over moving the group up the rail because the rail is closed by
default and comes after the list on a phone, and these three are what the students asked for first. Focus after a
redraw stays in the container the person used: the same key and value sit in both.

**The rail scrolls on its own.** The rail is sticky and, with eleven groups, taller than a short window (800×600): its
last groups, Visa sponsorship among them, were out of reach until the list ended, which is part of why the filter felt
hidden. It now has a max-height of the window less its margins and its own scroll bar; the phone layout, where it is
static after the postings, is unchanged.

**Sponsorship has two values.** It is its own rail group, "Visa sponsorship", between Employer type and Company, with
"Says it sponsors" (`sponsor=yes`) and "Doesn't rule it out" (`sponsor=open`): every posting that does not say it will
not sponsor. Most postings say nothing either way (54,664 of 62,032 are open, 659 say yes, 7,368 say no), so a student
who needs a visa can drop the clear no's without losing the silent ones. The two are exclusive values of one key, like
Level. The panel now says "says it does not sponsor a visa" for a no, so a person sees why a posting is missing under
"Doesn't rule it out". Old links' `sponsor=1` read as `yes`.

**The title read.** `pipeline.jobs_open` sets bit `1024` when the title says the job is for new graduates, in every set,
by one regex (`GRAD_TITLE`): new grad(uate)s, university or college grad/hire, early career, campus hire, program,
recruiting or year, graduate program/scheme/hire/trainee/rotation, rotational, class of 20xx, and a year from 2026 to
2029 followed within four words by start, grad(uate)s, MBA, university or new grad. "Campus" and "university" alone
do not count ("Campus and Branch", "ServiceNow University"). A second pattern (`NOT_A_GRAD_JOB`) keeps the mark off
titles that name graduates but are not a graduate's job: an internship whose row lacks the intern flag ("2027 MBA
Intern – Product Manager"), a co-op, and the jobs that run the programs (recruiters, heads of, directors, onboarding).
An intern row never carries the mark. Limits: a title is a few words, so a posting that says "new graduates" only in its
text is not marked, and "Rotational Program Manager, Early Careers" still is. The mark adds 38 postings to the 1,646 the
set marks already held; the product set gets its first 11.

**The start year.** A thirteenth column, `start`: the first year from 2026 to 2029 in a title with the mark, else null.
The Entry facet is now New graduates (`pre_mba`, `grad` or the title mark), MBA entry, Internship and "Starts {year}
or later", the year after the file's `generated` year (`Jobs.ENTRIES(year)`, `ctx.year`), so it reads "Starts 2027 or
later" this year and moves with the data. The card's line says ", starting 2027" when a start is known. Old links'
`entry=bachelor` read as `grads`.

**The guide.** A tip for the strip after the search tip ("Three quick filters"); the field tip says the rail also
filters by level, employer, sponsorship and more. `SCREENS.jobs.version` is 2, so a returning visitor sees the jobs
tips once more.

**Counts** (2026-11-08): the title mark on 196 rows (11 product, 123 MBA, 62 tech); a start year on 97 (2026: 16,
2027: 81). Entry: New graduates 1,684, MBA entry 590, Internship 1,221, Starts 2027 or later 81. Sponsorship: says it
sponsors 659, doesn't rule it out 54,664.

## Find jobs reads abbreviations, falls back, and offers the filter (`feat/jobs-search`, 2026-11-08)

A student searched Find jobs for "MLE new grad", got nothing useful, and said the search "feels keyword-based". It
is: every word must hit a posting (AND), by whole word or the start of one, weighted title 3, company 2, role name 2,
skill names 1, location 1. "MLE" is a word in two titles; thousands say "Machine Learning Engineer". Three changes,
all in `web/jobs.js` and the screen, all deterministic.

**A table of short forms, not embeddings.** `ALIASES` maps 37 short forms to the words they stand for (mle, swe, sde,
pm, apm, pmm, tpm, po, ds, da, fde, ib, pe, vc, bd, cs, csm, ux, ui, ml, ai, eng, mgr, sr, jr, dev, ops, bizops, hr,
qa, sec, fpa, gm, cos, ae, sdr, ldp). A query word in the table hits a posting by the word itself, as a whole word
("PM, Growth"), or when every word of its expansion hits, as if typed; it scores the better of the two (the
expansion's words' average). The short form never counts as the start of a longer word: by the start of a word "pm"
found 1,830 PMO postings, "po" 23,142 (PowerPoint, positioning), "da" 35,917 (data, daily), "eng" 25,798 (engagement
among them). We chose a table over embeddings because it reads the same way every time, needs no key and no route,
and a wrong entry is one line; the search a student types is mostly these short forms and the filters below. Each
entry was counted against the 62,032 open postings: "de" (data engineer) is out, since 139 of the 166 postings with
"de" as a word have it in the location (Delaware) and its 30 titles are Spanish or French ("Líder de Producto") or
Delaware, none a data engineer; the other two-letter forms are rare words in their own sense (da 4 titles, po 1, pe
11, ui 45) or common in theirs (ai, hr, sr, ux). Before the words are cut, "FP&A" reads as "fpa" and "H-1B" as "h1b",
in the query and the postings alike; "new-grad" was already two words. "and" and "of" in an expansion are not asked for.

**The AND stays.** Every word still has to hit. Dropping it would rank postings that match half a query among those
that match all of it, and a student reads the top of the list.

**All but one, when nothing matches.** When a query of two or more words finds nothing, `searchJobsRelaxed` returns the
postings that match every word but one, with `relaxed: true` on the result, and a line over the list says so ("No
posting has every word you searched. These match all but one."). It runs only after an empty exact pass, so a query
that finds something costs what it did; never two misses, since past one the list stops being about the query. The
count keeps its numbers; when even that finds nothing, the empty state draws as before.

**The filter a query names.** `queryHints` reads the words that ask for a filter: new grad(uates), grad(s),
graduate(s), entry level, early career (New graduates); intern(s), internship(s) (Internship); remote; sponsor(s),
sponsorship, visa, h1b (Says it sponsors a visa); a year after the file's ("Starts 2027 or later"). A line over the
list offers each one whose filter is off ("Looking for remote jobs? Turn on the Remote filter."), the filter's name a
button that turns it on and takes those words out of the search, keeping the rest. It shows even when the search has
results: the title mark finds "new grad" in titles, and the filter also holds the postings whose mark came from the
MBA and tech sets' own reads. The rebuilt query is the query's words in lower case.

**Counts** (2026-11-08, the real file): "MLE new grad" 18 postings, the top an ML engineer new-grad title; "machine
learning engineer" 5,276; "PM new grad" 7 (Databricks' Associate Product Manager, New Grad first); "SWE" 8,084; "APM"
697.

## The class picker ranks by one line score (`fix/classes-line-score`, 2026-11-08)

**The shape.** The Gaps covered sort ordered by the sum of the gap shares a class covers, then by relevance. A class
with low relevance that named one small gap outranked the role's core course: Robots in the Wild third for the HCI
PhD matched to three product roles, Memory Technologies fourth for a product designer. Sixteen tech cases and six MBA
cases in `evals/classes/` were known failures of this shape or of broad tags.

**The lever tried.** Eleven variants of the sort were run over all 53 cases (scratch, 2026-11-08): the gap weight
plus k × relevance for k in 0.5 to 2, a floor under which a gap does not count (0.1 to 0.3), core-only weights,
weight × relevance, the weight normalised to the case's best. A floor on small gaps broke seven to sixteen passing
checks; k = 2 broke six. The one kept: the gap shares covered, halved when the class's relevance band is low, plus
0.75 × relevance (`Catalog.sortCards`, two named constants). Ties keep the old tail; the noCover case keeps score
order.

**What moved.** 281 pass, 18 fail, 17 known, from 279 / 19 / 18. Two known failures pass (Advanced UX and User
Research for the UX researcher, alone and with the designer), one real one passes (Robots in the Wild leaves the staff
PM's top 5), and one passing check becomes known: Advanced Operating Systems for the security career changer read as
a software engineer falls from rank 10 to 24, because its tags give it a relevance of 0.05 (system architecture and
Linux only). Where a top 3 moves (26 cases), a high-relevance core course steps past a low-relevance class that named
one gap.

**What the sort cannot move.** Ten of the sixteen tech known failures are tag problems: Analysis of Algorithms scores
0 and covers nothing; Advanced ML Systems is tagged AI/ML and hardware only; Privacy in the Digital Age scores 0.08.
No sort lifts a class with no relevance and no covered gap into the top 10. They stay known with their reasons until
the tags are reread (`pipeline/catalog_tags.mjs`, the data thread). The 18 failures left were on `main` before this
change, from the data refreshes since the 2026-11-06 baseline; their spec files are the reader's expectations and stay
as they are.

## Find jobs reaches every Product posting; a phone's Tab order; the polish list (`feat/site-reach-polish`, 2026-11-08)

The site half of the Later list, after the Find jobs pass. Browser side only; `web/data/*` and the pipeline are the data
thread's.

**Find jobs: the Product field.** The filter's role-to-field lookup read `Atlas.index()`, which leaves out the MBA set's
own Product group on purpose (the product set stands for that field), so `product_manager` and `product_strategy` had
no field and the Product filter dropped 3,716 open rows whose cards said "Product" (the card had its own fallback).
One lookup now serves the filter, its counts, the rail and the card (`Jobs.fieldLookup`): the index's group, else the
MBA graph's, else the product namespace. Two ids with one label are one role to the filter (`Jobs.roleKey`: the first
id in the file with that label, the product set's): "Product Manager" lists once and filters `product.pm` and
`product_manager` together; "Product Marketing Manager" the same, and since `pmm` sits in Marketing and `product.pmm`
in Product, that row shows in both fields with the field's own count. `#/jobs?role=product_manager` still opens, as
`product.pm`'s filter.

**A phone's Tab order.** Find jobs, the launcher and Networking showed the content first on a phone by CSS `order`,
so Tab crossed the facets, the tiles or the list before it. The markup now has the phone's order (the postings before
the facet rail, the résumé box before the tiles, the prep card before Who to look for) and the desktop columns are
pinned with `grid-column` under `min-width: 901px`. On a desktop Tab now reaches the postings before the filters too.

**The posting panel on a phone** covers the screen, so it is a dialog there: `role="dialog"`, named by its heading,
`aria-modal` true under 640 px, and Tab stays inside it (`trapTab`, the feedback sheet's loop made a helper for both).
Escape and the focus return were already there.

**The polish list**, one line each, with the choice made where Later left two:
- Explore opens in its list (grid) view on a phone when no field is picked; the map stays one tap away. The map's
  phone layout dropped its biggest field names to keep labels apart; a list has none to drop.
- Tap-to-light on the field page and the map: on a touch screen the first tap lights a role's or a field's skills,
  the second tap on the same item navigates, a tap elsewhere clears. Hover and the keyboard are unchanged.
- The phone top bar's verb strip fades at its right edge (a CSS mask) so a cut word reads as more to scroll.
- The six token pairs under 4.5:1: light green, blue and amber a step darker, dark neutral a step lighter
  (`web/tokens/colors.css` and the `style.css` override together); `tests/web/tokens.test.mjs` computes every drawn
  pair in both themes and holds the floor.
- `#/role/<id>/fit` has one h1 once a résumé is stored (the eyebrow line is it).
- The role page's "How you work" summary wraps at every width.
- Home says the exact role count from the data, the same count the launcher and Explore use; "over" is gone, and
  Explore's hard-coded fallback with it.
- Know the role's reveal lines say "from another role", never "decoy".
- The role rail's "change" returns to the role; "You show all N skills most postings ask for" sits before the
  still-count line.
- Networking's Company box keeps the bare name after a pick; "N open" is the option's hint.
- `Network.sentenceCase` lower-cases a tool named with bracketed examples (a category, not a product); the VP row puts
  the listed employers first and US titles first within each group.
- The feedback box's email field gets `aria-invalid` and `aria-describedby` on a bad address.
- The theme button cycles system → the other theme → system; every press changes the screen.
- Guide steps for the course screen, the games, the professor card (ids added to its markup) and the event screen;
  the guide's key listener moved to the window's capture so Esc in a game's tips skips the tips, not the game.
- `web/pick.js` opens on a click, typing or ArrowDown, never on focus (which also ends the guide's run on Find classes
  with the list open); the listbox has an id, a name and a tabindex, the box `aria-controls` and
  `aria-activedescendant`; the note rows are presentation. axe reports none of its three violations.
- `guide.seen` reads whole numbers only.

**Two small things found on the way.** The Networking role box said the engineering, design and legal roles come
later; the tech set is shown, so the note goes. The skill card averages over the roles the map shows (the product and
MBA sets), while the launcher counts every role; the counts test says so now instead of expecting one number.

**Checks.** `node --test 'tests/web/*.test.mjs'` (503), `node evals/copy.mjs`, and the Playwright suite in `tests/ui`
(phone and desktop) with a new spec for each change. The suite had fallen behind `main`: Find jobs' guide has four tips
at version 2, the guide flag ships on, the Role-box test's "data" and "software" match tech roles now, and the guide's
card took focus, Esc and the scroll under the keyboard and phone specs. Those specs read every guide screen as seen;
the guide's own spec covers the guide. One spec still fails on `main` and here: the résumé line naming the AI reader
on a 200 (in Later).

## The menus and the guide catch up with the site pass (`chore/menu-guide-copy`, 2026-11-08)

An audit of the top bar, the footer, the home cards and every guide tip against what the two site-pass PRs shipped.
The menus were current but one line: home's Networking card named "alumni, faculty, and peers" where the screen
offers hiring managers, people in the role, recruiters, alumni and faculty. Three tips lagged: the field page's and
the map's tap on a phone (a first tap lights, a second opens), and the class picker's Gaps covered sort, now named in
the band tip (the guide keeps two to four tips a screen and two sentences a tip, so no new row). Find jobs' field tip
says "then a role inside it". The skill card's share line says "business and product roles", since the launcher counts
the tech set too and the two numbers read as a disagreement. Field and classes go to version 2, so a person who saw
the old tips sees the new ones once.

## Find jobs opens on Newest, or on Fit with a résumé (`feat/jobs-default-sort`, 2026-11-08)

The owner's call after the first week of the Newest sort: a person with no résumé on file has no fit to rank by, and
"Best match" with nothing typed is company A–Z in practice, the order the students complained about. So the list
opens on **Newest** without a résumé and on **Fit** with one, and the menu reads Fit, Newest, Best match, Company A–Z
(Newest, Best match, Company A–Z without a résumé: there is no Fit to offer).

- `Jobs.defaultSort(have)` names the sort a person starts on and `Jobs.sortChoices(have)` the menu's order.
  `parseState(hash, sort)` and `stateQuery(state, sort)` take that default: an absent or unknown `sort` means it, and
  it stays out of the link. Any other sort is a choice and stays in the link, so with a résumé `sort=newest` and
  `sort=best` are written and without one `sort=best` is.
- Old links keep their meaning where they named a sort (`sort=best`, `sort=company`, `sort=fit`). A link with no
  sort opened on Best match for a person without a résumé and now opens on Newest; that is the change asked for.
  `sort=fit` without a résumé falls to Newest, where it fell to Best match.
- A typed query keeps the default: every row shown matches every word (or all but one, said in the line over the
  list), so newest-first among the matches is the reading asked for. Best match is one choice away.

Tests: the state's defaults and the menu's order in `tests/web/jobs.test.mjs`; the menu, the link and the newest-first
order of the cards with and without a résumé in `tests/ui/jobs.spec.mjs`.

## A model read of the backlog (`feat/postings-read`, 2026-11-09)

$103 of Anthropic API credit expires on 2026-11-10. We spent $95.99 of it on one thing the pipeline cannot do with
patterns: a model read of every posting in the backlog, saved as a cache. No stage reads the cache yet and the pipeline is
untouched; this section says what the cache holds, what the read found beside the regex, and how the data thread
uses it. The runner is `pipeline/experiments/postings_read.py`, the ladder drafts
`pipeline/experiments/postings_ladders.py`.

**What ran.** One request per posting through the Message Batches API (half price), the answer held to a JSON schema.
The role set's skill list (id, name, kind, the one-line definition where a depth file has one) rides in every request
as a cached block: the MBA list is about 19,500 tokens, the tech list 10,300, read at a tenth of the input price by
every posting after the first (one-hour cache). The posting's text is cut at 12,000 characters.

| run | model | batches | requests | cost |
|---|---|---|---|---|
| pilot, the 313 labelled postings (two effort settings) | Haiku 5.5 | 5 | 1,565 | $0.45 |
| pilot, the same postings | Sonnet 5.5 | 3 | 939 | $5.28 |
| the full read | Haiku 5.5 | 42 | 116,306 | $67.91 |
| the stratified subset | Sonnet 5.5 | 3 | 1,500 | $14.05 |
| the judge | Opus 5.5 | 1 | 250 | $4.39 |
| ladder drafts | Opus 5.5 | 1 | 59 | $3.79 |
| ladder critic | Haiku 5.5 | 1 | 698 | $0.12 |
| all | | 56 | 121,317 | $95.99 |

The raw files came from the `backlog` bucket's snapshots (product and tech 2026-11-06, MBA 2026-11-05), not from
`pipeline.backlog pull`: the shell's database URL in this checkout points at the catalog project. 116,304 postings:
MBA 97,278, tech 15,569, product 9,746 of which 6,289 are in the MBA set too (same URL), read once there and pointed
to from the product shards (`same_as`). Haiku 5.5 at medium effort read all of them at about $0.58 per thousand;
Sonnet 5.5 costs sixteen times that. Two answers came back as broken JSON and
were sent again, one posting a batch. No answer was cut at the token limit.

**What we changed from the brief, and why.**
- *One shard per employer, not a file per posting.* The caches store pushes files one by one; 116,000 objects would
  take hours and the backlog's own unit is the employer. 4,214 files, 542 MB, the largest 29 MB (the store's limit is 50).
- *Sonnet on 1,500 postings, not 20,000.* Sonnet costs $9 to $10 per thousand postings here; 20,000 would have been
  twice the credit. 1,500 across 543 cells of (set, family, regex level), at least one a cell and the rest in
  proportion, US and open postings first, is enough to say per field how often the two models agree.
- *The judge on 250 postings, not on every disagreement.* Nearly every posting both models read (1,813) differs somewhere
  (the skill lists almost always do). Opus 5.5 read 250: those with two disputed fields or more first, a random order
  within, so the fields are covered and the skills are not only the messiest postings'.
- *The cap.* The runner computes spend from each batch's usage at batch rates and refuses to submit when spend plus
  the estimates in flight would pass $100. The owner allowed a small overrun for the last batch.

**The cache** (`data/experiments/postings_read/`, gitignored, in the `caches` store).
- `<set>/<employer slug>.json` is `{id: record}`; the id is the sha1 of the posting's backlog key. A record carries
  the posting's facts (`company`, `title`, `url`, `location`, `family`, `posted`, `first_seen`, `last_seen`, `closed`,
  `text_sha`), `regex` (what `pipeline.extract` reads today: `skills`, `level`, `yoe`, `sponsorship`, `remote`,
  `country`, `entry`, `entry_src`, `intern`) and `reads`.
- `reads` is keyed by `<variant>@<prompt hash>`. `haiku@c61ca63f5830` is the full read; `sonnet@c61ca63f5830` exists
  on the 1,500 and on the labelled postings; `judge:haiku:sonnet@c61ca63f5830` on the 250. Each holds `model`,
  `effort`, `batch`, `usage`, `usd`, `stop_reason`, `answer` and `checks`. The 313 labelled postings also keep the
  pilot's reads under the first prompt, `52cfed7ad741`.
- `answer`: `skills` (`id`, `need` = `required` or `nice`, `quote`), `years_min`, `years_max`, `degree_min`,
  `degree_preferred`, `degree_fields`, `audience` (`intern`, `new_grad`, `early_career`, `experienced`, `unclear`),
  `program`, `sponsorship` (`yes`, `no`, `silent`), `start_date`, `remote`, `level`, and a quote for each.
- `checks`: `unknown_ids` (ids the model named that the set's list does not hold), `quotes` and `quote_missing`
  (quotes not found in the posting with whitespace folded and case ignored).
- `manifest.json`: the variants (model, effort, prompt hash, schema hash), every batch (id, tag, set, counts, usage,
  dollars), the spend, the counts per set. `prompt_<hash>.txt` is the prompt and schema under each hash.
  `sample_sonnet.json` is the stratified sample. `report.md` is the per-field report below, written by `report`.
  `ladders/` holds the drafts.

**How the data thread reads it.** `pipeline.store pull caches`, then
`postings_read.cache_index(set)` gives `id → (slug, record)`; join to the pipeline's postings by `url`, and treat a
record whose `text_sha` no longer matches the posting's text as unread. Four rules:
1. Drop every skill whose id is in `checks.unknown_ids`. 3.9% of the MBA set's skill mentions are made-up ids (40.7%
   of its postings carry one), 2.8% in tech. The prompt forbids them and Haiku writes them anyway; Sonnet almost
   never does (14 in 1,500 postings).
2. A quote is evidence only when it is in the posting: about 1% are not (`check_answer` says which).
3. `audience: early_career` is not the site's new-graduate mark. It means "0 to 2 years asked" and covers 14% of open
   US postings. The mark's counterpart is `new_grad` (and `intern`).
4. `level` is the weakest field (below); do not replace the title rules with it.
A posting scraped after the snapshots is not in the cache. `submit --roles all --variant haiku` reads only what the
cache lacks (about $0.60 per thousand postings at batch rates), then `collect`.

**What the read found.** The full tables are in `report.md` (`postings_read report`); the labelled set's in
`compare --pilot`.

*On the 313 labelled postings.*

| | Haiku 5.5 | Sonnet 5.5 | regex |
|---|---|---|---|
| required skills found (recall on the golden "must") | 78.3% | 93.0% | 85.5% |
| skills tagged that the label rules out | 2.4% | 3.1% | 15.9% |
| skills named per posting | 18.3 | 19.9 | 26.2 |
| sponsorship agrees with the label (62) | 58 | 58 | 62 |
| new-graduate mark agrees with the label (153) | 140 | 140 | 153 |

The regex was tuned on the sponsorship and new-graduate labels, so its full score there is the eval it was built
against; twelve of each model's thirteen misses on the mark are `early_career` or `unclear` answers counted as "not
marked". On skills the models are far more precise than the patterns; Haiku finds fewer of the required skills than
the patterns do, Sonnet more.

*On the whole backlog (Haiku beside the regex).*
- **Sponsorship**, 57,828 open US postings: the regex says no on 6,805 and yes on 631; the model says no on 9,098 and
  yes on 1,041. They agree on 54,789 (94.7%). The model alone says no on 2,250: real refusals the patterns miss
  ("This role is not eligible for immigration support", "will not commence an immigration case") and a wider
  reading the regex does not make (US citizenship or a clearance required; "must be currently authorized to work").
  The model alone says yes on 571 ("We do sponsor visas!", "VISA Sponsorship: Yes", "This role is eligible for visa
  sponsorship"). On 95 the regex says yes and the model no; the quotes are refusals ("cannot offer any sort of visa
  sponsorship", "no current or future work authorization sponsorship available"), so these are candidates for a
  wrong yes on the site today, except Deloitte's "Limited immigration sponsorship may be available", which the model
  reads as a no and is a hedged yes. On 48 the regex says no and the model read nothing. The report lists the most
  common quote and employer in every cell.
- **New graduates**, open US: the regex marks 1,048 postings entry (title 283, text 336, category 243, firm 186) and
  1,221 intern. The model reads 574 as new-graduate, 1,128 as intern and 8,323 as early-career. 113 postings the
  model reads as new-graduate carry no mark ("have completed their Bachelor's degree within the last 12 months",
  "Scheduled to obtain a Bachelor's degree by Spring 2027"); 38 it reads as internships carry none. Going the other
  way, the model calls 171 of the 186 firm-rule marks and 89 of the 243 category-rule marks experienced: those two
  rules mark by employer and category, not by what the posting says. 2,609 postings name a programme and 2,492 give
  a start date (summer 2027 the most common).
- **Years**: both read a number on 86,681 postings and it is the same number on 78.1%; the model alone reads one on
  5,999, the regex alone on 1,767.
- **Degree**: a bachelor's is the minimum on 51.7%, none is named on 36.2%, 6.9% say in words that no degree is
  required, a master's 2.6%, a JD 0.9%, an MBA 0.4%, a PhD 0.2%.
- **Remote**: the regex has one flag (8,132 remote). The model reads 9,422 remote, 22,596 hybrid, 38,225 on site and
  46,059 unclear; 78% of the regex's remote postings are remote to the model, and 3,110 it calls remote carry no flag.
- **Level**: the model's grade equals the title rules' level on 45.7%. The scales differ (the regex's `mid` is the
  default for a title without a level word, 52,656 postings, which the model spreads over entry, mid, senior, manager
  and unclear), and this is also where the two models agree least (67.7%).
- **Skills**: the model names 15.6 skills a posting in the MBA set where the regex tags 24.9 (mean Jaccard 0.34), 15.3
  against 23.4 in tech (0.40), 18.1 against 23.1 in product (0.47). Four of five asks are `required`, one `nice`. The
  regex tags behaviours and industry words the model leaves out (collaboration on 71.7% of MBA postings against
  25.2%, ownership 66.1% against 32.3%, supply chain 28.6% against 1.5%, fintech 30.6% against 5.3%): the golden
  set's 15.9% wrong tags at scale. The model names more of the sales and requirement skills (consultative selling,
  quota attainment, analytics requirements).
- **Ids the model made up** are a list of what postings ask for and the taxonomy does not hold, mixed with near
  misses of ids it does hold. MBA: project management (1,963 postings under two spellings), negotiation (1,313),
  executive communication (1,054; the id is `exec_communication`), competitive analysis (915), account planning,
  coaching and mentoring, automation, forecasting, financial modeling. Tech: mentoring (568 under three spellings),
  distributed systems (226), C++ (124; the id is `c_cpp`), incident response (104), Kubernetes, microservices, CI/CD.

*Haiku beside Sonnet* on the 1,500: skills Jaccard 0.53, the same `required` or `nice` on 94.0% of the skills both
name, sponsorship 95.9%, audience 92.3%, degree 92.3%, years 96.9%, remote 83.5%, level 67.7%.

*The judge* (Opus 5.5 on 250 postings; 219 outside the labelled set are counted): where one reader names a skill and
the other does not, the judge's own reading matches Sonnet on 1,561 of 2,239 (70%). It sides with Sonnet on audience
(73%), level (73%), remote (79%), sponsorship (67%) and years (72%), and with Haiku on the minimum degree (45 of 56).
Read with the golden set: Haiku is precise and under-names; a field that matters is worth Sonnet's price on the
postings where it matters.

**Ladder and definition drafts** (`ladders/`, `pipeline/experiments/postings_ladders.py`). With what was left, Opus
5.5 drafted a definition, five sub-skills and the rung statements for the 48 skills only the tech set holds and the 11
MBA skills of the later roles, none of which has a depth file. The evidence is the sentences the Haiku read quoted in US
postings (12,238 tech postings name one of the 48, 7,406 MBA postings one of the 11), bucketed by the regex level into
the ladder's rungs (engineering or legal for tech, corporate for MBA). `depth_gen`'s code checks ran on every claim,
then its support question went to Haiku 5.5 for the 698 that passed. `run_tech.json` and `run_mba.json` are in
`depth_gen`'s run shape (`results[].claims[]` with `kind`, `key`, `status`, `why`, `evidence`), `report.md` has one
row a skill.

| | drafted | pass the code checks | pass the critic too |
|---|---|---|---|
| definitions | 59 | (not checked) | (not checked) |
| sub-skills | 295 | 251 | 178 |
| rung statements | 459 | 447 | 107 |
| rungs, a skill and level with a statement left | 229 | | 93 |

One skill keeps every rung (`research_publications`); eight keep none (`ruby_rails`, `performance_concurrency`,
`code_quality`, `observability_tools`, `appsec`, `cryptography`, `design_portfolio`, `carbon_accounting`). The critic
dropped a statement for one of two reasons: fewer than two employers' sentences carry it (184, `STMT_MIN_EMPLOYERS`),
or a part of it is not in the evidence (156 statements, 73 sub-skills; often a clause the drafter added, "that other
systems and user interfaces call"). `depth_gen` recovers both kinds with its redraft round, which did not run here;
neither did the swap test. These are first-round drafts for the data thread: nothing was written to `pipeline/depth/`,
and nothing reaches it except through `pipeline.depth_publish` from a checked run.

**What we did not do.** Nothing in `web/data/` or `data/processed/` changed and no flag moved. The read is not wired
into `extract`, the sponsorship reader or the new-graduate mark: each is a decision for the data thread, with its own
eval chain. No eval was added for the cache itself; `compare --pilot` is the nearest thing and needs no key.

## The map as two pages: quests one at a time, the tree on its own (`feat/map-quests-tree-pages`, 2026-11-10)

The owner looked at the signed-in map and named four faults: too many words; the read ("What you already bring", the
gaps) above both tabs; "How you work" under the tree, where it makes no sense; quest cards far too wordy, with "Tell
Wally…", "mission" and "Only your choice…" in them. The owner picked a mock ("Option C: one quest at a time") over two
others. This is the first of two pull requests; the second adds the side-project flow and the fields it fills.

**Decisions.**
- **A. Two pages.** `#/map/quests` (the default; `#/map` lands there) and `#/map/tree`, with "Quests · Skill tree"
  under the title. The old `#/map?tab=tree` lands on `#/map/tree`; `?build=1` and `?role=` work as before; `?q=<card>`
  names the quest the now card shows and `?view=list` the tree's list. `MapGate`'s address rule takes the two pages,
  so a sub-page survives the sign-in. E1 and the tree form land on `#/map/quests`. The crumbs read "Explore careers /
  Your map / Quests" (or "Skill tree"); K below revises both.
- **B. The Quests page is Option C.** One now card (the level, the title, one "You ship" line, up to three skill chips
  with the tree's dot, Start), the slim path (a line of numbered dots per level; a dot swaps the now card) and "Up
  next". No legend here. The overworld (`questLayout`, the flags, the zigzag road) is gone, code and tests.
- **C. A quest opens in place.** Before a click: the title, the one line, the chips. Opened: the full `ship` when the
  line cut it, the optional card fields when a card has them (`steps` as a checklist kept in the browser, `prompt`
  with Copy, `build_with`, `live_on`; none is written yet, the second pull request fills them), and one closed "Why
  this quest" with each why line cut to its first sentence and its quote, the classes, users and sources. A story
  card keeps its line, the slots, the live read of a new line and the prompt; what the skill means folds into the why.
  "You ship" is `MapModel.shipLine`: the first sentence, cut at a clause or a word to sixteen words.
- **D. The person marks their own quests, on every map.** Start, then Mark shipped (a link to the live thing is
  required, `Auth.cleanLink`), and a quiet Skip with Undo. The object is `{card, choice, link?, date}` with `choice`
  one of start · shipped · skip · open (open is the undo: the bucket lets a person overwrite, never delete). It goes
  where the choices went, `maps/<uid>/feedback/<card>.json`; the policy checks only the path, so no migration. Old
  files read: build as start, not as skip, change as nothing. A self-marked shipped quest gives its skills the
  shipped look (R30) at once; the owner's `shipped` reads as shipped and `declined` as skipped, `changed` and `reply`
  draw nothing. Why: no one republishes a self-serve map, so "Wally reads it before the next session" was a promise
  the site could not keep.
- **E. The Skill tree page.** The one legend bar on top with "How you work" at its right end (a small popover of the
  behaviours, their states and the quest that practises each); "Tree · List" above the drawing. List is the read: the
  band as its headline, what you bring under its lines, the posting's gaps with the quest that builds each (a link to
  the Quests page); no gaps column when the posting named none. The node panel's "Quests that build it" link there too.
- **F. Words.** "Quest" for "mission" everywhere a person reads; no "Wally" on the map (the tree form's 409 line too);
  the levels are "Level 1 · Fundamentals", "Level 2 · Demos", "Level 3 · One real project" and "Reach · Optional",
  from the copy, since the file's labels carry durations. Copy keys nothing reads went.
- **G. Edge states.** A map with no quest shows one line and a link to the Skill tree (the second pull request puts
  "Start a side project" in that box). The print sheet names the role alone when there is no company (it printed
  "{role} at "). At 390 px the pages stack, the path wraps and the tree scrolls in its box.
- **H. No new flag.** The map screen is replaced for the people who reach it; `MAPS_ENABLED` and `TREE_ENABLED` stay.
- **I. No time estimate shows** (the owner: the estimates are not verified): no window or hours on a card, in up
  next, in the levels or on the print sheet. The file keeps `window`, `hours` and `who`; the screen ignores them.
- **J. Nothing clears** (the owner: no quest is gated, so "clear" means nothing): no "Ship k to clear", no progress
  line, no cleared tag, pips or flags. A dot shows its own state; "you are here" is the first quest neither shipped nor
  skipped. The file keeps `worlds[].clear`; the screen reads past it.

- **K. Build skills is its own section** (the owner, after A: "the fact that this is nested under explore careers, I
  don't like that"; and a person with no résumé should be walked through it and pick roles). The top bar gets "Build
  skills" after Explore careers, at `#/map`; the crumbs read "Build skills / Quests" and "Build skills / Skill tree"
  (they read "Explore careers / Your map / Quests" under A), and the map marks Build skills, never Explore careers.
  `Crumbs` has the section `build` with its address `#/map`; a screen with no crumbs of its own shows the section alone.
  Who sees it: the fit box's rule, now one function, `buildOn` (`TREE_ENABLED`, and accounts on or a session on this
  browser), so a visitor who cannot sign in never sees a door that refuses them; the map stays invite-only while
  accounts are off. It is no home card: home and About keep the four verbs. A click walks through what is missing:
  no session, the sign-in, which now carries even the plain `#/map` as `next` (the code sign-in returns to `next`
  alone), so the page survives it; a session and no map, the tree form as the first step, headed "Build skills" with
  one line on what comes after; a map, Quests. The form reuses a résumé already in the browser (`state.resume`, kept
  by the fit flow); nothing in the form, `/api/tree`, the generator or the matcher changed. **E1 goes**: `#/skills`
  opens the launcher for everyone, `?all=1` is read nowhere, and the launcher's slot keeps one line, the invite, for a
  person with no session while accounts are off (the one who sees no Build skills). The map's "Explore other roles →"
  and the launcher's "← Back to your map" go: the top bar does both jobs. Why one name: "Build skills" named the
  launcher (`#/skills`) until 2026-11-01 ("Explore roles & build skills") and code comments still said so; they now
  say Explore careers for `#/skills`, and Build skills means the map alone.

**What it revises.** Q1 (the overworld) and K1 (the card in the side panel, for quests; the node panel stays) go. F1
(three buttons, a note, Send) becomes D. D1's place moves from above both tabs to the tree page's List. R23's "How you
work" line under the tree moves to the legend bar. Owner-marked shipping is no longer the only way a quest counts.
R28 (a world clears after k of n) and R29 (a declined mission leaves n) no longer show on screen. K revises E1 (Build
skills, then the launcher, opened the map first for an invited person) and A's crumbs.

**A bug the new spec found.** A story card's id (`s1-<skill id>`) carries underscores, which the bucket's policy
refuses in a file name, so no choice on a story card could ever be saved. The file name now writes each underscore
as a hyphen and the object keeps the id (`Auth.feedbackPath`, the contract); no SQL changed.

**Proof.** `tests/ui/map.spec.mjs` draws both pages signed in with no real session: a made-up session in
localStorage and the Supabase project stubbed in the spec, the example map as the file. `tests/web/map.test.mjs`
holds the new pure parts.

## Start a side project: quests a model writes (`feat/side-project-flow`, 2026-11-11)

The second pull request of "The map as two pages" (stacked on #207). The owner wants project ideas a template cannot
write, specific to one person's background and roles, so the map gets a model after all. Ships dark behind
`QUESTS_ENABLED`.

**Decisions.**
- **L. A model writes side projects.** Claude Opus 5.5 (`claude-opus-5-5`; the owner chose it over Sonnet), through
  `POST /api/quests`. Thinking stays at the model's default (it cannot be turned off), effort is set to `medium`, the
  answer comes by structured outputs (a forced `tool_choice` is refused by this model), `stop_reason` is read before
  the content (a refusal or `max_tokens` is no answer), no prefill, and the server-side refusal fallback is on
  (`fallbacks: "default"`). Raw `fetch`, as `/api/infer`: the site has no dependency. The log line records the token
  usage, so the real cost can be measured. **This reverses "no model in the map"** (2026-11-05: `/api/tree` is the
  deterministic half, "nothing here calls a model"); the tree, the read and the story cards stay model-free.
- **M. One question per screen** (`#/map/start/<step>`, the approved mock's feel): the roles (one to four of one field,
  typed over the tree form's roles, with the hearted ones as quick picks and a marked seam for saved jobs); what you
  bring (the résumé on file and its band in words, "Use another", and "Add more about you" for PDFs and text files
  read in the browser with the résumé's reader); how technical (four plain options); the kinds of AI tools (use it ·
  want to learn, per kind, with two or three products as plain text); the accounts (have it · would set it up ·
  rather not); then three choice cards. A pick lands on the project as the now card, opened. The answers stay in
  localStorage so a reload keeps the place.
- **N. The extras are sent once and stored nowhere.** Cut at 20,000 characters with a visible line; no bucket file,
  no log, no saved state; in the browser they sit in the tab's sessionStorage until the pick (a reload keeps them,
  closing the tab drops them). The prompt tells the model to use them only to aim the projects, and the validator
  keeps a quote only when the résumé holds it, so no extra text is quoted onto the map. The privacy rule and the
  screen say so ("Sent once to write your quests. Not stored.").
- **O. One file names products.** `web/data/build_kit.json`: nine kinds with their examples, six hosts, each with a
  `checked` date and a `url`, every one looked up on 2026-11-10. Sora is not listed (OpenAI closed the app in April
  2026). A host is offered only when its account is had or wanted; a database only with Supabase.
- **P. Every rule in code.** `Quests.validate`: the skills on the person's class tree, the kind and host from the kit
  and allowed by the answers, the word limits (title nine, "You ship" sixteen, three to six steps of fourteen, a
  prompt of eighty), no duration word, no "mission", no duplicate; a failing project is dropped, and none left means
  one retry, then a calm error. The pick sends an id only: the function keeps the last three in
  `maps/<uid>/quests/pending.json`, so a pick can never write a project the rules did not pass.
- **Q. The side project is the person's card.** `kind: "side_project"`, `source: "model"`, level `"side"`, drawn as
  "Your side project" first on the path, with "Written for you by a model" on the now card. Three at most. No hours
  and no window (decision I). `byHand` does not count it, so `/api/tree` still rebuilds a self-serve map, and the
  rebuild keeps it; `check.mjs` and `assembleMap` know it.
- **R. A daily cap.** Five writes per person per day (`quests/count.json`, counted before the call, a retry inside
  the same write); the copy says the cap when it is hit. `QUESTS_DAILY_CAP` raises it for an eval run.
- **S. The flow leads Build skills when it is on.** A person with no map starts at `#/map/start`; the roles and the
  résumé feed `/api/tree` (unchanged), then the projects. A self-serve map whose roles changed is built again first; a
  map the owner wrote keeps its roles. With the flag off, today's tree form is exactly as it was.
- **T. A seam for standards.** The function reads `pipeline/standards.json` (or `web/data/standards.json`) when it
  exists and sends it after the kit; nothing creates it here, and Vercel bundles neither path yet.

**What it revises.** "No model in the map" (2026-11-05) for the side projects (L). G's empty box now offers "Start a
side project". The contract's optional card fields are written for the first time. `MapGate`'s address rule takes
`#/map/start/<step>`, so the flow survives the sign-in.

**Proof.** `tests/web/quests.test.mjs` (the kit, the answers, the request, each rule with a bad sample, the card,
the cap, the function with stand-ins); `tests/ui/quests.spec.mjs` walks the flow on a phone and a desktop with
`/api/quests` stubbed. The model call had not run when this was written; the next paragraph records its first run.

**The first run of the eval (2026-11-11).** `node evals/quests.mjs --baseline`, direct, with the owner's key: 32 of
32 cases answered, every stop `end_turn`, no schema failure, no skill off the tree, no tool or host the answers ruled
out. The duration rule was too blunt: it dropped 18 of 102 projects for a time word in the project's own subject ("a
weekly business review", "monthly KPIs", "a first ninety days plan"). It now refuses an estimate of how long the quest
takes and nothing else; the saved answers rescore to 2 dropped of 96. Measured cost: about $0.05 a write at Opus 5.5's
prices (about 1,350 tokens in, 2,300 out, most of the prefix read from cache), below the estimate. Still not judged:
whether a project fits the person (`evals/README.md`, "Evals to build").

**The standards index as grounding (2026-11-11).** `/api/quests` now reads `web/data/standards.json`, which
`pipeline/standards_publish.mjs` writes from `pipeline/standards.json`: the roles and what each must show, with no
source and no address, so nothing of a source can reach a card. `Quests.standardsFor` puts the lists of the person's
roles (by id or `also_serves`) in the person's block, after the answers, with one line telling the model to aim a
project at one where it fits and never to name a source or an employer. The stable prefix did not change. A role
with no list adds nothing. A test fails when the published file is behind the index. An item the index marks `weak`
goes as a flag and reads "thinly backed: an idea, not a requirement". The 22 cases the lists touch were asked again:
94 of 96 projects kept, about $0.054 a write.
After the index's second pass merged (47 roles), the copy was published again and a class of four roles fits whole
(`LIMITS.standards`, cut on a line); the cases it touched were asked again: 93 of 96 kept, about $0.056 a write.

**The why line says "you" (2026-11-11).** The owner's own résumé through three roles showed "They built…" on some
cards and "You set…" on others. The prompt now says to speak to the person as "you", and a rule, `why_voice`, refuses
a why line with a sentence that opens in the third person. All 32 cases were asked again: 94 of 96 projects kept, no
`why_voice` failure, about $0.055 a write.

## A standards index: what the industry treats as the way into a role (`feat/standards-index`, 2026-11-10)

The quest generator of the apprentice map writes side projects from the role and the posting. It had nothing that
says what employers themselves test for the role. A research thread read programs, published interview loops, the
guides practitioners cite and credentials, per role id, and distilled a "what you must show" list for eight first-cut
roles. This change makes that a tracked file with a refresh command. The generator that reads it is the map thread's.

**Decisions (owner, 2026-11-10).**
- **Grounding only.** The index goes into the generator's prompt. It adds no text to a quest card: no citation line,
  no link. The card already explains itself through the role and the posting.
- **No one-item rule.** A quest need not show one item of the role's list; some quests are foundations for later
  ones. So nothing in code ties a quest to an item, and the check on quests is a judged sample
  (`evals/README.md`, "Evals to build", item 10).
- **Second-hand sources and prep vendors are allowed**, since nothing is shown or linked. The file records
  `publisher_class` and `first_party` so the generator can weigh them. Publishers on the blocked-vendor list of
  `data/raw/build_sources.json` stay out: three draft entries were dropped (Breaking Into Wall Street, Mergers &
  Inquisitions, a Wall Street Oasis thread). `build_sources.json` keeps its own, stricter rule.
- **No quotations.** Every quote in the draft came through a summarising fetch and none was checked word for word, so
  the `quote` field is gone and the eval refuses it. Summaries are in our own words.
- **First cut:** `pm` (also `product_manager`), `software_engineer`, `pmm`, `growth_manager`, `product_designer`,
  `data_scientist` (also `data_analyst`, `product_analyst`), `account_executive`, `bizops`. Sources exist for all 77
  role ids; the other roles get a `shows` list when the cohort picks them.
- **Kept fresh on a schedule**, by a person: the command flags, a person re-reads.

**Why a file and not a table.** 208 records, read by hand, changed a few at a time. A tracked JSON file is reviewed
by diff and needs no key; it follows `data/raw/build_sources.json` and its `verify`.

**The file** (`pipeline/standards.json`; fields in `docs/MODULES.md`). 208 sources: 86 guides, 42 loops, 38
programs, 30 credentials, 12 recorded gaps (a role with no program or published loop; the record says what was looked
for). 169 were opened and say what is recorded, 38 were seen in a search result only, 1 is from memory. 152 are
first-party: the page is published by the party that sets the standard it describes. A prep vendor, a mirror, a review
and a gap are never first-party. `publisher_class` was set by hand in this change (employer 77, practitioner 47,
certification body 34, book 26, prep vendor 24); the draft's `vendor` flag missed Aced (formerly Exponent) and one
RocketBlocks page, which are prep vendors here. `roles` holds 47 items for the eight roles; four carry a `weak` note
(no fetched source other than a prep vendor, or one employer's page).

**`pipeline.standards verify`.** One GET per source, two seconds apart, a generic user agent, no page text stored.
It writes `check`, `read_sha256` and `read_sha256_date` and nothing else. The hash is of the page's words (lower
case, letters and digits), so markup does not count. The first check after a read takes the hash; a later check that
differs is `changed`; a person re-reads, edits the record and `date_read`, and the next check takes the new hash.
A paywalled source, a book, a site that answers 401, 403 or 429 and a page that is an empty shell without a browser
are `needs_signed_in_read`, not failures. The report flags four things: unreachable, changed, read more than 12
months ago, and programs not re-read since the last 1 August (recruiting pages turn over each summer).

**The first run (2026-11-10, a laptop).** 114 ok, 83 need a signed-in read (66 paywalled or books, 10 pages that
need a browser, 7 refusals), 11 unreachable:
- no answer to a script, though the pages open in a browser: `mckinsey_interview`, `mckinsey_solve`,
  `mckinsey_chief_of_staff`, `transformation_gap` (mckinsey.com times out), `general_mills_abm`, `how_brands_grow`;
- gone: `jpmorgan_ib_summer_associate`, `morgan_stanley_ib_summer_associate`, `bank_credit_training_loop`,
  `atlassian_apm` (postings mirrored on The Muse, HTTP 410) and `cma_category_certification` (404). All five were
  search-snippet entries; they want a first-party page or removal at the next re-read.
None of the eleven backs a `shows` item.
**A known limit: some pages hash differently with no real change.** The 114 readable sources were fetched a second
time minutes after the first: 102 hashed the same and 12 did not (careers.bcg.com twice, pgcareers.com five times
including `gap_business_intelligence`, careers.geaerospace.com twice, one Google careers posting,
`stripe_engineering_interview`, `owasp_top_10`). Those pages will be flagged `changed` every month. The flag costs a
person a look and changes nothing by itself; a rule that quiets it (hash twice and keep only stable pages, or hash the
main content alone) is under "Later".

**The eval** (`evals/run_standards.py`, baseline `evals/standards_baseline.md`): structure, `shows`, skill ids,
freshness. CI runs it without freshness, which the date decides; the monthly workflow runs all of it. It found one
error in the draft: `research_design` on a product designer item is an MBA-only skill, removed.

**The workflow** (`.github/workflows/verify-standards.yml`): the 3rd of each month, verify and the full eval, then
an issue with the report when anything is flagged. It has read access to the contents and write access to issues
only, so it cannot commit, open a pull request or merge. Hosted runners are refused by more sites than a laptop, so
its "needs a signed-in read" list will be longer than a local run's.

**What we did not do.** No generator reads the file yet. No summary was re-checked against its page in this change.
The proposal's card-citation check is dropped with the citation line.

## The standards index, second pass: lists for the other roles, a quieter verify, Google first-party (`feat/standards-later`, 2026-11-10)

**Lists past the first eight.** 39 more roles have a `shows` list (47 in all, serving 51 role ids with
`also_serves`; 168 items). Each was written from the role's own source records and nothing else: no new research, no
item from general knowledge. An item is something a person can do before having the job; a credential's outline
gives the work it names, never the exam. 84 of the 168 items carry a `weak` note, 80 of them in the new lists:
outside consulting, product, engineering, design and data, most roles rest on one book, one credential outline or
one employer page. The owner's rule holds: this is grounding, a quest need not match an item, and nothing is shown.

**`no_list`.** 26 roles have no list and say why: their sources (ignoring gap records) do not say what a candidate
must show. Three lists that were drafted were dropped for the same reason (`product_strategy`, `tech_strategy`,
`communications`). `commercial_banking_rm` reads `corporate_banking`'s list; the two drew the same items from the
same sources. The eval now holds the file to it: every role id has a list, is served by one, or is in `no_list`.
A reader gives a `no_list` role no grounding from this file and falls back on the role's postings.

**Verify and pages that move.** When a hash differs from the read, verify fetches once more. Two fetches that agree
are a real change. Two that differ are a page that moves; it is compared by `read_sketch` (the 64 smallest hashes of
the text's five-word runs) and is `changed` only under 0.8 alike. Rejected: comparing every page by sketch, which
would miss a one-line change ("applications have closed") on a stable page. The run of 2026-11-10 quieted ten pages
(BCG, P&G, GE Aerospace, one paywalled) and flagged three whose two fetches agreed: `google_apmm`,
`google_product_data_scientist`, `ctf_competitions`. Known limits: a small edit on a page that moves is missed until
the date rules bring it back; a page that changes daily but not within seconds is still flagged.

**Google APM, first-party.** Google's careers pages put their text in an embedded frame that no fetcher or text
reader reaches; a script sees a title. `google_apm` was re-read from screenshots of the program page and its three
story pages (application process, common APM skills, preparation materials) and is now `fetched`. The pages confirm
the five interview types and the written assignment done at home, and name side projects as resume evidence.
Other Google records (`google_apmm`, the loops) are still second-hand; the same method would upgrade them.

## The invited sign-in takes the emailed code (`fix/invite-signin-code`, 2026-11-11)

The owner signed in with an invited address and the email led with "Your code: ……", while the page said "Check your
email for the link" and had no place to type a code. One GoTrue template serves the invited link and the code of the
open sign-in, and it leads with the code. The invited page now shows the six-digit box once the email is sent and
signs in with `Auth.verifyCode`, landing on the page the person came from; the email's link still works and lands on
`#/map` as before. The button reads "Email me a code". The page's first line names Build skills (quests and a skill
tree), where it still said "apprentice map… a private plan for one role". No Supabase setting changed.

**The way in, the same day (`fix/invite-door`).** Two more snags from the same walk. The top bar showed "Build
skills" only to a session (decision K's rule, so no visitor met a door that refuses them), which left an invited
person with no door at all: the bar now shows it to every visitor while the tree is on (`buildBar`), and a click
with no session lands on the sign-in, which says the section opens by invite and how to ask for one. The fit box's
"Get your tree" keeps `buildOn`. And the welcome screen, which asks for an email and is not the way in, now ends with
"Invited to Build skills? Open it with your invite →" (the door's copy never says "sign in"). The launcher's invite
line names Build skills. This revises K's "who sees it".

## Build skills is a home card (`feat/home-build-skills`, 2026-11-11)

The owner asked for Build skills on home, framed as portfolio projects that build relevant skills and produce
shareable work for networking and referrals. This revises K's "it is no home card". The card sits after Explore
careers, opens `#/map`, and shows while `TREE_ENABLED` is on, as the top bar's entry does (`Door.withBuild` serves
both). Its line: "Plan portfolio projects that build the skills your target roles ask for. Share what you ship to
network and get referrals." A visitor with no session while accounts are off also reads "It opens by invite today.",
so the card does not promise what the sign-in then refuses. Home draws five cards on one row from 1280 px for a campus
address (`.verbs.n5`), four for any other. The click is a `cta_click` with the id `home_build`: a `home_build` event
would need a migration to the events check, and the `map` screen event already counts arrivals.

## The open tree: Build skills without a sign-in, two projects and a booking card (`feat/open-tree-preview`, 2026-11-11)

The owner's change of plan on the gate. Build skills stayed behind a sign-in that cannot open to the public until a
custom SMTP sender exists (Supabase's own mailer sends about two emails an hour). Behind `OPEN_TREE_ENABLED` (off),
a visitor with no session gets the tree on `#/map` from an email, a résumé and the roles they pick.

- **The tree runs in the browser.** `Apprentice.ground` and `selfServeMap` are pure and already load there, so the
  form calls them with the page's own `Atlas`, `Matcher` and `EvidenceText` (`web/apprentice.js`, loaded on the
  build). The map is kept in `localStorage` under `open.tree` with the email. No function, no key, no bucket write;
  `/api/tree` is unchanged and stays a session's. The price: the tree does not follow the person to another browser,
  and the email is unverified.
- **The email** goes to the `waitlist` table under its existing `build` source, with the role. No migration.
- **One page.** The visitor sees the Skill tree page alone. The quest pages, `#/map/start` and `/api/quests` need a
  session as before; their addresses come back to the tree, and the map is drawn without its cards, so nothing on
  the page links to a quest. A person with a session sees their map as before. An invited person finds "Sign in"
  under the form.
- **Two projects, no model** (`web/preview.js`). The alternative was a cheap model with short output, one preview
  per email and per browser, a rate limit and the spend cap. It was not chosen: a per-email limit means nothing
  while emails are unverified, a real limit needs a table, a migration and a cap before the flag could flip, and a
  new model answer needs its own eval. The picker takes the shows of the tree's role from the published standards
  file, ranks them by how much of what the person still has to build or evidence each practises (the sum of those
  skills' posting shares; a `build` show before a `foundation` one on a tie), and shows the first artifact as the
  title and `means` as the line. A role with no entry (24 of the 62 MBA roles today) takes its options from the
  tree: a skill to build whose evidence form is an artifact, titled by that artifact, with what the skill means. No
  option states a length of time (`hasDuration`), and none carries steps, tools or a prompt: the plan is what the
  session sells.
- **This revises the standards index's rule** ("grounding only, nothing shown on a quest card", 2026-11-10) in one
  place: the preview shows a show's first artifact and its `means`. Both are the index's own words with no source
  and no quotation, and `web/data/standards.json` is already a public file. Quest cards still show nothing from it.
- **The booking card** under the two projects: "Get a personalized project plan and a 90-minute session to get
  started", $60, a link to the owner's Tally form in a new tab with the hidden fields `surface`, `source`, `role`
  and `email`. `BOOKING_TALLY` holds the form id and is null: no card is drawn. No sale wording; a "through <date>,
  then <price>" line waits for a regular price from the owner.
- **Doors.** With the flag on, the home card drops "It opens by invite today." and the fit screen's "Get your tree"
  shows to every visitor and goes straight to the form with the role picked.
- **Counts.** `cta` rows `open_tree` (shown, click, done), `open_preview` (shown) and `open_book` (shown, click).

No eval applies: the matcher, the taxonomy, the model read and the standards file are untouched.

**On the same day (`feat/open-tree-on`).** The owner made the booking form ("Book your project session": the four
hidden fields and a $60 payment block) and asked for the flip: `OPEN_TREE_ENABLED` is true and `BOOKING_TALLY` holds
the form's id. `QUESTS_ENABLED` stays off.

## The open tree's quests are build projects Opus writes (`feat/open-quests-opus`, 2026-11-11)

The owner, the same day: the quests should be actual build items, not the résumé ones, for the open tree too, and
every one of them written by Opus, the two under the tree included ("I have the credits and this is a worthwhile
funnel"). This revises the section above, which chose no model for the preview. Behind `OPEN_QUESTS_ENABLED` (off).

- **A function with no session**, `POST /api/open` (`web/api/open.js`). The visitor's browser sends the email, the
  résumé text, the tree's roles, a posting if one was pasted, and one answer the form now asks ("How technical do you
  feel?", optional). The function builds the map as `/api/tree` does and writes nothing; it then calls the generator
  of `/api/quests` unchanged (`Quests.request`, `validate`, one retry when nothing passed): the same prompt, kit,
  standards block and rules, so `evals/quests_baseline.md` stands for it. It returns the projects that pass.
- **The limits are the gate**, since nobody is signed in and an email is unverified. Three daily counts in the
  private `maps` bucket under `open/`, a folder no person's policy reaches: one email 2 writes, one network address
  8, everyone 150 (`OPEN_QUESTS_EMAIL_CAP`, `OPEN_QUESTS_IP_CAP`, `OPEN_QUESTS_DAILY_CAP`). Counted before the call.
  A write costs about $0.06 (the baseline's $0.055; one real call here: 28 seconds, 2 of 3 projects kept), so the
  day's cap bounds a day near $9. Two requests at once can both pass a count; the key's own spend cap is the hard
  stop. The function stores no project, no résumé, no email and no address: the counts hold a cut SHA-256.
- **The visitor gets the Quests page.** The projects become `side_project` cards of the map held in the browser
  (`Quests.cardOf`, `addSide`), so the open tree has Quests and Skill tree as a signed-in map does: the now card, its
  steps, the starter prompt, Start, Mark shipped, Skip. A mark is kept in `open.tree` beside the cards. The tree page
  lists the quests above the booking card. No résumé story card: the open map never had one, and has none now.
- **When the function refuses or fails**, the two no-model projects of `web/preview.js` show, with a line that says
  why (the limit, or a failure with "Try again"). One automatic ask a day per browser.
- **The form's line** says what now leaves the browser: the email, and the résumé once for the model.
- **Not changed:** the signed-in path. A tree the site builds for a session still opens with its two résumé story
  cards, and `QUESTS_ENABLED` is off. Sign-ups are off, so the open tree is the public path.
- **The booking card's heading** still offers "a personalized project plan"; the page now gives a plan free, so
  the session sells the hour and a half together. The owner's words; left as they are.

No migration. The flip needs a spend cap on the Anthropic key and `GET /api/open` answering `key: true`,
`storage: true` on the deploy.

**On the same day (`feat/open-quests-on`).** The owner asked for the merge and the flip. Production's `GET /api/open`
answered `key: true`, `storage: true`; `OPEN_QUESTS_ENABLED` is true. The spend cap on the key is still the owner's
to set (Later).

## "Start a side project" is on for signed-in people (`feat/quests-on`, 2026-11-11)

The owner heard from invited people that they saw no quests: a tree built for a session holds at most two résumé
story cards, and the flow that writes build quests was off. `QUESTS_ENABLED` is true. A signed-in person now finds
"Start a side project" on the Quests page and its empty state, and a person with no map starts there; Opus writes
three projects, the one picked joins Quests. Checked before the flip: `evals/quests_baseline.md` is recorded (32 of
32 cases), production's `GET /api/quests` answered `key: true`, `storage: true`, and `/api/open`, on the same key and
generator, wrote three projects on production the same day. Not done: the key's spend cap and a real sign-in through
the flow (Later). The cap is five writes a day per person.

## The open tree offers the Product field (`feat/open-tree-product`, 2026-11-12)

The owner asked why the open form's field list had no Product. The list was the signed-in form's, which leaves out the
product and tech sets because `/api/tree` bundles the MBA role files only (step 4 of the visitor journey). The open
tree is grounded in the browser, so that reason never applied to it. Decisions:

- **The open form lists Product; the signed-in form and "Start a side project" do not.** `treeRoles(ix, product)` in
  `app.js`; the form loads the product file before it draws. `/api/tree` still has no product files, so a signed-in
  build of a product role would answer `unknown_role`. Tech roles stay out of both.
- **`/api/open` takes `product.<family>`** (`tree.js` `ROLE_RE`) and bundles the product set (`taxonomy.json`,
  `graph.json`, `subskills.json`, `bands.json`, about 11 MB more), since it builds the same map before it asks the model.
- **A product role reads the standards index by its family**: `product.pm` is the index's `pm`, in `Preview.pick` and
  `Quests.standardsFor`. The prompt for an MBA role is unchanged, so `evals/quests_baseline.md` stands.
- Checked: `Apprentice.ground` over the product set in node (one role, and a class of three; a product and an MBA
  role are two fields), and the form, the tree and the two projects in a local browser. Not checked: Opus writing
  quests for a product tree (the eval has no product case, and the function does not run on the local server).

## One choice of a résumé file is the whole act (`fix/resume-upload`, 2026-11-12)

The owner: "Sometimes when I upload the résumé it takes an extra couple of clicks or it gets lost", on the open
tree's form. Choosing a file only read it into a module-level `pending`; it became the résumé when the person then
pressed the screen's own button (Read it, Read my fit, Next). Any redraw between the two (the tree form redraws on
every field or role change) drew an empty drop zone over a file still held, so people chose it again. The
processing state's fixed button list missed the side-project flow's, the file input was never emptied (the same
file chosen again fired nothing), and a `pending` read on one screen could be taken on another (a course file as a
résumé on the fit screen).

Now a chosen or dropped file of 40 words or more is kept at once (`takeResume(r)`), and the screen's next step,
passed to `wireResumeForm(after)`, runs as its button did: the launcher, the tree form, the side project's step b
and the class picker draw again, the rail and the fit screen draw the fit, About you (the wizard and home's inline
questions) moves on. Their Read buttons are gone, with their copy; Next, Done and Build stay and wait while a file
is read (`data-reads`). Under 40 words the status says so and nothing is kept. A redraw mid-read draws the zone in
its processing state, and the line about a file not kept stays until the screen changes. The posting and course
forms keep their file for their own button, in their own closure. With accounts on and no session the zone is still
the sign-in's door; Next on About you no longer sends to the sign-in when no file was chosen.

## The open form asks one question per screen and finds projects (`feat/open-tree-steps`, 2026-11-12)

The owner: "improve the experience for asking questions to generate the projects"; the form "shouldn't say 'Build my
tree' because that makes no sense, it's about finding projects for your portfolio"; "remove the sign-in option from
being visible". The open form was one long page (email first, then résumé, field, role, more roles, a posting, an
optional "how technical", "Build my tree"). Decisions:

- **One question per screen at `#/map/find/<step>`**: the roles, the résumé, how technical, the kinds of AI tools,
  the accounts, then the email with the privacy line and "Find my projects". With `OPEN_QUESTS_ENABLED` off the three
  middle steps are left out: they only steer the model. A path of its own, not `#/map/start`, so `#/map/start` with no
  session still comes back to a held tree, and `?build=1` (the tree's "Build it again", the fit screen's link) opens
  step one over it. Each step is pushed as an address (browser Back is one step back); the answers live in
  `open.flow`, so a reload keeps both; an address past an unanswered step lands on that step (`Routes.OpenFlow`).
- **The look and steps c to e are the side-project flow's**, shared rather than copied (`stepFrame`, `techStep`,
  `toolsStep`, `accountsStep`, `roleIndex`, `roleHits`); "Start a side project" keeps its own steps and copy. How
  technical moves on by itself; tools and accounts read "Skip this" until something is marked. The open form adds the
  form's heading above each question (the question is the step's h2, focused after a step change).
- **Roles for a stranger**: the type-ahead and, under it, the fields as chips; a field shows its roles as toggle chips.
  One to four of one field (the MBA fields and Product, as before), the first is the one the projects aim at; a role of
  another field says why. `?role=` puts the named role first.
- **Never a dead button**: Next is always pressable; with something missing it says what beside itself. The final
  button checks every step and offers the way back to the one that lacks an answer.
- **The answers reach the model**: `/api/open` takes `answers: { tech, tools, accounts }`, cleaned by
  `Quests.cleanAnswers` over the kit as `/api/quests` does, and still a bare `tech` from an older page. The held tree
  keeps them, so the next day's automatic ask sends them again. `evals/quests_baseline.md` stands: the prompt and the
  generator are unchanged, and answers only narrow what passes.
- **The projects first**: on the open tree's page the slot for the writing line, the projects (or the two no-model
  ones) and the booking card now sits above the tree, so they are what the visitor sees after the last step. On the
  Quests page the slot (the booking card) still follows the quest.
- **No visible sign-in with accounts off**: the door's "Invited to Build skills?", the launcher's "Have an invite…?
  Sign in." and the same line under the open form are gone with their copy. `#/signin` works by its address; the
  gates with `ACCOUNTS_ENABLED` on are unchanged.
- **Words**: "Find projects for your portfolio", "Find my projects", "Finding your projects…"; the writing line and the
  quests' heading say projects. Left as they are, since they are not this form's own: the home card and top bar
  "Build skills", the fit screen's "Get your tree" card, the tree page's "Built from your résumé on … Build it again",
  the signed-in form's "Build my tree", the booking card's heading.

Checked: the web tests, the copy eval, and the open tree, map, quests, chrome, door, smoke, keyboard and phone specs in
a local browser with `/api/open` stubbed. Not checked: Opus writing projects with tools and accounts from the open form
(the function does not run on the local server).

## The tree is a comparison and a path, in words (`feat/skills-compare-copy`, 2026-11-12)

The owner: "'Get your tree' doesn't make sense. Let's make it more about seeing how people's existing skills compare
and giving them a path for progression to build it." A wording change in `web/copy.js` only (and the one source title
a side-project card carries in `web/quests.js`); no route, key, flag or behaviour changed.

- **The rule**: where the site offers "your tree" as the thing a person gets, it now says what it does: how the skills
  they have compare with what their roles ask for, and a path to build the rest. "Tree" stays only where it names the
  picture: the Tree · List toggle, the trunk-and-branches caption, the drawing's aria name, "They sit off the tree",
  the print note. Internal names (`#/map/tree`, `open.tree`, `get_tree`, `Copy.map.tree`, function names, comments)
  stay.
- **The path promised is what the page draws**: each skill's state (shows, shows in other words, evidence better,
  build), the senior mark, and the projects or quests aimed at the skills to build. No order, level or length of time.
- **Words**: the fit screen's card "See how your skills compare" / "Compare my skills →"; the page "How your skills
  compare" (tab and crumb "Your skills"); the signed-in form "Compare your skills" / "Compare my skills" / "Comparing
  your skills…", and on the page "Compared with your résumé on … Compare again". The home card and top bar "Build
  skills" are unchanged.

Checked: the web tests, the copy eval (baseline unchanged), and the map, open tree, quests, chrome, keyboard, phone,
resume and smoke specs.

## The text cache follows each skill, and a stopped extract leaves what it tagged (`fix/extract-cache-checkpoint`, 2026-11-15)

The scheduled `refresh-mba` of 2026-11-15 scraped every family and was then cancelled in its build job: the extract
ran into the job's three-hour limit with 25,000 of ~97,000 postings tagged. The taxonomy merges of 2026-11-07 (#189,
#197) had changed the cache's one fingerprint, so every text was tagged from nothing, at about 0.3 s a posting on one
worker (ten hours); the cache was written only at the end, so the cancelled run left nothing and the next Sunday would
have gone the same way. (The run of 2026-11-08 failed for another reason: GitHub did not start the jobs, the account's
Actions spending limit.) The owner: "can't we break them each into the smallest units & get them to run in parallel?
... this is causing issues & idt it necessarily needs to". The first of three changes; the other two are under Later.

- **The unit is one skill on one text.** `text_parts` keeps each skill's matches and evidence marks apart
  (`assemble` puts them in the order `text_tags` always gave). `TextCache` holds a hash per skill and per sub-skill
  (`pattern_hashes`: the role set's wording for the hits, the shared wording for the evidence sentences; a sub-skill's
  hash carries its parent's). A changed pattern keeps the entries and names the skills to read again: on 3,000 MBA
  postings, ten changed skills cost 13 ms a posting against 306 ms for all 283.
- **The code hash is what tagging runs, not the file.** `code_hash` walks from `text_parts` through the functions,
  patterns and tables of `pipeline/extract.py` it reaches (the sentence splitter, the years patterns, the boilerplate
  test). An edit to the cleaner, the title rules, the geography or `main` keeps the cache: the cleaned text is in an
  entry's key and nothing else of the posting is read. `pipeline/tax.py` is no longer hashed; what it gives tagging is
  the role set's patterns, which the per-skill hashes follow.
- **A stopped run leaves its work.** The extract writes the cache every ten minutes (`CHECKPOINT_S`); entries not
  reached yet stay in the file under the patterns they were read with (a generation), so nothing is lost and nothing
  stale is used. The three refresh workflows push the cache whenever the extract step ran, cancelled or failed
  included.
- **The output did not change.** On every eighth file of the 2026-11-15 MBA snapshot (220 files, 10,880 postings
  tagged), `jobs_mba`, `evidence_mba` and `company_stage_mba` are byte for byte those of the extract before the change,
  from a run stopped and resumed and from a warm run (42 s against 12 minutes cold, nine workers). No baseline moves.
- **This change empties the caches once more** (the file format and the code hash are new). With the three-hour
  limit a cold MBA extract now finishes over four scheduled runs on its own; one extract on a laptop and
  `pipeline.store push caches --only data/experiments/extract_cache_mba.json.gz` does it in one.

## The scrape does not read a text it already holds (`feat/scrape-skip-known-details`, 2026-11-17)

The second of the three changes. A refresh asked for the page of every listed posting: Workday shard 2 of the MBA run
of 2026-11-15 made 15,469 such requests for 1,998 new postings, and in 44 Workday files of that day's snapshot 3,425
of 3,924 open postings (87%) were already held from an earlier run, every one with a text and an id.

- **The backlog answers first.** `scrape.run` hands the adapter the employer's open postings whose text was read
  recently (`cfg["held"]`, `common.Held`, built by `scrape.fresh_texts`). Workday (by job path), Oracle and Apple (by
  requisition id) and SuccessFactors (by URL) ask it before the posting's own request and return the stored posting
  when the listing gives the same title. A changed title, a posting without a text and a count-only read go to the
  site as before. `merge` is untouched: a posting returned as stored is seen today like any other.
- **A text is read again about every four weeks.** `text_seen` is the day a posting's text was last read (a posting
  from before this change counts from `last_seen`). It is due between half and one and a half times `REREAD_DAYS`
  (28), at a point fixed by a hash of its key, so a board's re-reads spread over the weeks and do not all fall on one
  run. `--reread-days N` changes it; 0 reads every text. The owner had not named a cadence: 28 is this thread's choice.
  In three Workday boards read live on 2026-11-16, none of 166 held texts differed from the text stored a week before.
- **What it saves, measured.** The same three boards, read with and without the held texts (nothing written):
  posting requests 54 to 2, 74 to 2 and 45 to 1, the same postings both ways on two (the third lost listing pages to
  429s in one of its reads). The seconds moved less: 717 to 689, 1,502 to 1,280, 1,218 to 996, because each of these
  boards answers 117 to 123 searches whatever it holds (576 listing requests against 54 posting requests on the
  first). The posting requests are about a fifth of a Workday shard's requests, so that fifth is what this removes
  there; the listing is the larger cost and stays under Later. No scheduled run has used it yet: the first refresh
  after the merge is the real measure (`texts not read again` in each employer's log line and in the totals).
- **Not done.** Paradox lists without titles, so nothing can be matched before the request; Google has no request per
  posting. Eightfold, Phenom, iCIMS, Radancy, Jibe, SmartRecruiters and Avature read a page per posting and could take
  the same three lines each.
## Six employers moved their boards (`fix/dead-board-addresses`, 2026-11-22)

The MBA refresh of 2026-11-15 logged eleven employers whose board answered 404, every week since the board moved. Six
have a new address, found on the employer's own careers page or under the same name at another vendor, and each was
read through its adapter on 2026-11-22: ClassPass and Parloa (Greenhouse to Ashby, same name), Helsing and Tavily
(Ashby to Greenhouse, same name), favorited (Ashby `fav`), Beacon Software (Ashby `beaconholdings`; the source row
"Beacon" shares the board and moves with it). The change is in the source files (`registry_startups.json`,
`registry_a16z.json`, the `startup_boards.json` cache) and `pipeline.merge_registry` gives the committed
`data/registry.json`. The postings held under the old boards close by absence at the next refresh, as they should.

## The 2026-11-23 MBA refresh, and what its checks needed (`fix/mba-refresh-2026-11-23`, 2026-11-23)

The refresh's draft (#226, run 45157615346) passed the pipeline evals and failed the job's CI checks; this branch sits
on its data commit and makes them pass.

- **A behaviour can define a role.** Market research got its first defining skill, `data_driven`, a behaviour. The
  field chart's shared lane kept the three highest shares and dropped it, against the rule that a role's defining
  skill is always drawn. `Atlas.fieldChart` now puts a shared skill that defines a role of the field first in the
  lane; the lane still holds three.
- **Field entries follow the postings** (`pipeline/fields.json`). Four carriers fell just under the 15% floor and were
  changed, not the threshold: `prioritization.consulting_strategy` and `data_driven.consulting_strategy` now name
  `business_case`, `people_management.analytics` names `synthesis_recommendations`, `program_mgmt.sales` names
  `territory_account_planning`. Prioritization is now asked for by ten fields, so supply chain and people got entries.
- **Only `web/data/graph_mba.json` was rebuilt here.** A local `build_graph` also moved `posted` back a day in the
  role files (the Mac's time zone against the runner's UTC) and rebuilt the product graph from an older product file;
  those files stay as the runner wrote them.
- **Workday is not in this refresh.** Both Workday shards ran to the 340-minute limit on 2026-11-22 and again on
  2026-11-23 with about 15,000 to 19,000 answers of 429 each; the same boards answered from a home address. The run
  that produced this data scraped one small family so the extract could finish from the cache of the cut-off run.

## The open flow finds three portfolio projects; the skill tree goes behind a flag (`claude/portfolio-onboarding-redesign-099d0d`, 2026-11-27)

The owner runs a session on 2026-12-02 for career pivoters, a follow-up to the Cornell Tech AI Society's portfolio
workshop. A first-time visitor must get from "which role" to three project ideas they can build, then one file to
take away. The tree, the Quests page and the map's pages stood between the questions and the projects. Decisions, the
owner's first:

- **`SKILL_TREE_ENABLED`, off.** Nobody, signed in or not, sees the tree page, the Quests page, `#/map/start` or the
  fit screen's "See how your skills compare"; `#/map` is the open flow for everyone. Those addresses land on the
  projects held in the browser, else on the first question. Saved maps stay as they are in storage, and
  `/api/quests` stays live behind its own flag.
- **One field, and it shows.** The roles step asks for the main role first (search or a field's chips), then offers
  up to three more of its field as chips; other fields are left out with a line and Start over. One field per request
  stays because the tree is grounded per field.
- **The tech set's fields join the open flow** (software, data and AI, security, design, legal). `/api/open` bundles
  the tech set and takes `tech.<family>`; `/api/tree` does not, so the signed-in path stays MBA only.
- **The résumé read's third line** says "Identifying skills based on your experience".
- **The tools step**: a box at the top for what the person already uses, the kit's kinds for their field as taps,
  and "Open to trying a new tool?". Open: a project may name kit tools, the ones with a free plan or free trial first.
  Not open: a project stays with what they typed or tapped. The typed tools go straight to the writer, not through a
  second model, to keep one call and one point of failure. A tool is marked "free plan" only when the allowance
  refreshes at no cost; one-time credits are "free trial".
- **The share step** replaces the accounts step: LinkedIn tapped by default, the field's other places, a box for other
  accounts, and "Do you have a portfolio site?" with its host. The kit lost `accounts`, `hosts` and `database` (no
  project needs a database now); it gained `places` and `portfolio_hosts`, and each kind names its `fields`.
- **Three projects: two beginner, one intermediate**, concrete artifacts only (no résumé, cover letter or LinkedIn
  profile rewrite, a rule in code), each with an optional share suggestion and a draft post. "Pick this one" under
  each; "None of these" opens a box for what should be different and writes three new ones, with the titles already
  shown to avoid. A full chat was left out: that box is the back-and-forth. The per-email cap went from 2 to 4 for the
  rewrites.
- **The picked project's page and a file to download.** The steps with ticks, the starter prompt and the draft post
  with Copy, and one self-contained HTML guide (`web/project_guide.js`). Its "Add it to your portfolio" part is
  templated per host in code, never written by a model.
  Since the same day (owner): the guide and a brief for an AI assistant sit on top of the page, before the steps.
  The brief (`ProjectGuide.brief`, Markdown: how to coach the person one step at a time, then the project) is copied
  or saved as a file, and the guide carries it too. The site stays where a person picks and tracks a project; the
  assistant they already use is the coach. No plugin or setup is asked of anyone, and a chat on the site stays under
  Later.
- **No $60 booking card under the projects.** One line instead, "Having trouble? Book a free 30-minute session with
  Wally", linking to `SESSION_URL` (the owner's 30-minute calendar, given 2026-11-27). Beside it, the paid 90-minute session
  through the Tally form "Book your project session" (`BOOKING_TALLY`, $40, which redirects to the 90-minute
  calendar): the form already existed for the 90-minute session alone, so it is used as it is. The feedback box
  offers the owner's LinkedIn (`LINKEDIN_URL`).
  The line's words changed the same day (owner): "Having trouble or want to dive deeper? Book a 30-minute follow up
  or 90-minute working session with Wally.", the two session names being its two links; it no longer says free or
  the price (the form states the price).
  The booking card stays under the tree for when the flag is on.
- **The email step stays last.**
- **The tree is still grounded in the browser**, since the projects aim at its gaps; only its page is hidden.

What the audit of the old flow found, and what changed: the roles search had no ranking (the label typed in full now
comes first, then a label that starts with it); a role of another field was greyed with the reason only in a hover
title (other fields are now left out, with a line); two roles with one label across sets looked the same (the field
now sits beside the label); and 8 writes a day per network address would stop a room on one Wi-Fi (the owner raises
the cap for the session, Later).

`evals/quests.mjs` now runs 51 cases (17 roles across the three sets × three profiles, one of them a "None of these"
rewrite) and reports levels and shares; `evals/quests_baseline.md` is re-recorded with this change. New tests:
`tests/web/project_guide.test.mjs`, `tests/ui/open_projects.spec.mjs`. The tree's specs set the flag on in the page.

## One set of components, no library (`feat/shared-components`, 2026-11-27)

The owner asked whether the site uses a component or design library (it does not), had the `pick-ui-library` skill
installed (`.agents/skills/`, one lookup table of library picks) and asked for an audit of every page and flow with
it, then for reusable components in the site's own look. Seven Opus auditors covered the chrome and entry screens,
Find jobs and Networking, Explore careers, Find classes and the games, the open flow, the pages behind
`SKILL_TREE_ENABLED`, and the stylesheet, at phone and desktop width in both themes.

- **No library.** Every pick in the skill's table that applies here (base-ui, Sonner, Vaul, motion, NumberFlow,
  recharts, Virtuoso, next-themes, cva) is a React or npm package; the site has no build step and ships no
  dependency, and that stays. clsx alone needs no framework, and three lines do its job (`UI.cx`). Where the skill
  names a library the site uses the platform: CSS transitions on two motion tokens, scroll-snap, inline `aria-live`
  status lines, `data-theme`.
- **What the audit counted** in 1,579 rules: about 40 shared ones; `.btn` resized 15 ways with no hover, press or
  shared disabled state anywhere; 23 builds of a text field (one, the feedback box's email, with no rule at all); 42
  card builds; "chosen = green edge and tint" written 13 times; `.seg` defined twice, the later rule winning
  everywhere and turning the chosen level grey; nine shadows and two scrims as literals; 818 raw pixel values
  against 18 uses of a spacing token.
- **The shared layer** is `web/ui.js` (render helpers) and one rule set per component in `web/style.css`
  (`docs/MODULES.md` lists them). The open flow's look is the reference: 8px controls, 12px cards, the green edge
  and tint for chosen, weight 500 for emphasis. A screen's older class is listed in the component's selector and
  keeps its name, since tests and scripts query it; its own rule keeps only padding and layout.
- **Sizes are three heights**, 32, 40 and 48 (`--control-sm/md/lg`), and md is 44 on a phone. A screen picks `.sm`
  or `.lg`; it never sets a button's padding.
- **Every control answers a pointer the same way**: a hover mixes toward the text colour over 120 ms, a press goes
  one step further, a disabled one is at half opacity. A person who asked for less motion gets none.
- **One page gutter** (`--gutter`, 32px, 16px on a phone). The page kept 32px at 390px wide, so the project
  carousel's next card was cut short of the edge.
- **Two class names meant two things.** `.sp` was the open flow's step frame, the Skill path game's page and a
  spacer: the frame's rules are now scoped to `.sp-page`. A quest card in its "open" state carried `q-open`, the
  class of its opened section: that rule now excludes the card.
- **Phone layouts for what had none**: Climb the ladder could not be finished at 390px (the Check button sat under
  the rung labels), Guess the role and Skill path's end screen scrolled sideways, the fit screen kept two columns.
  All three games now play to their end on a phone with no sideways scroll.
- **The theme is set before the first paint** by one inline line in `index.html`; `app.js` ran last, after the
  scripts from a CDN.
- **Not changed, on purpose**: no copy, no route, no flag, no behaviour. The projects and picked pages keep their
  markup (PR #231 landed there the same day) and take the components through CSS.

Tests: `tests/web/ui.test.mjs` (the helpers, the shell, one rule set per component). `npm run test:ui` failed on the
same two specs as `main` (fixed in the next section).

## The audit's follow-ups (`feat/audit-followups`, 2026-11-27)

The owner merged "One set of components" and asked for everything the audit had left under Later. What changed, and
what stayed with its reason (the reasons are the new Later lines).

- **The open flow.** Yes comes before No on both steps that ask (the share step had No first). "Copied." clears
  after four seconds, and a copy the browser refuses says "Select the text and copy it." and stays. The write to
  `/api/open` is given up after 95 s (the function stops at 80 s), so a hung request ends in "Try again" and not in
  a spinner. The role search is a combobox: the first hit is marked, the arrow keys move the mark and wrap, Enter
  adds the marked one, Escape empties the box.
- **Labels where ids showed.** The event screen's employer rows named roles by family id ("pm, tpm"): a product
  posting's family is not its role id, so the lookup missed. The open tree's "Builds:" line named a skill the tree
  does not hold by its id. Both read the label now; an id nothing knows is read as words (`idWords`), never raw.
- **A skill's card on a narrow screen.** At 1180px and under the rail is off the canvas until its tab opens it, and
  a tapped skill drew its card there unseen (the auditor's report held). `showAside` opens the rail.
- **The feedback box is a native `<dialog>`**, shown modal: the browser makes the page inert, draws the scrim
  (`::backdrop`) and closes it on Escape; the Tab loop stays (a modal dialog alone lets Tab out to the browser's
  bar). Escape no longer also closes what is under it.
- **The résumé line and the tech set.** With `TECH_ENABLED` on the model read is asked for the set "all", and the
  line looked for its saved answer under "both": an empty answer never read as "once by our AI reader". The lookup
  uses the set that was asked. This was `resume.spec.mjs`'s failure on `main`.
- **The About spec** measured the guide: a first visit opens the page's tips and scrolls to the first. Its visitor
  has now seen them (`guide.seen`); the page itself never moved. `npm run test:ui` has no known failure.
- **Find jobs.** The page's layout is drawn in grey while the file loads (`UI.skel`), and a facet is counted in one
  pass over the rows the other filters keep (a tally for role, level, sector and company) where it was one pass per
  value; a test holds the two ways equal on the real file.
- **The stylesheet.** 50 rules for classes nothing draws are gone (`gcard`, `start-*`, `gm-cols`, `card-link`, …).
  Forty fixed `style=` attributes became spacing classes on the token scale (`.m-0`, `.mt-2`, …; `ui.test.mjs`
  refuses a new one). A list row has two densities, 12px and 8px, where it had five. The picker's small text is at
  the 13px floor.
- **The downloaded guide** carries the site's colours by value (the file stands alone), its type stack and its
  weight 500, where it had its own palette and bold.

## Workday from a home address, in a fraction of the requests (`fix/workday-refused-address`, 2026-11-27)

After the 2026-11-23 refresh 69% of the 76,248 open MBA postings had been seen that week (52,907); of the 23,341 that
had not, 15,487 were Workday's, where 176 of 311 employers with open postings were never reached.

- **The cause is the address, not the pace.** A dry run of one Workday employer on a fresh hosted runner (run
  46065377192, one thread) got 429 on its first request and on 172 of 305; 30 of 30 of the same requests from a home
  address answered 200 that hour. More hosted jobs or a slower pace cannot help, so the plan's third change (hosted
  jobs packed by employer) is dropped for Workday.
- **Workday runs on the self-hosted Mac**, through the repository variable `REFRESH_SELF_HOSTED` (families,
  comma-separated) read by the gate job of the three refresh workflows. A variable, not an edit of FAMILIES, because
  a job for a runner that is not there waits in the queue: the owner installs the runner, then sets it.
- **A refused site stops the job in minutes.** `common` counts each site's answers; at 40% of 50 or more answered 429
  the site is refused for the process, a request to it raises `Refused` unsent, and `pipeline.scrape` skips the
  employers it has not started and writes nothing for one it was reading. Two hosted Workday jobs ran 340 minutes
  each to no use; the build job waited for them.
- **A board under 2,000 postings is walked, not searched** (`workday.WALK_UNDER`). The 117 MBA searches overlap and
  stop at a page cap; one walk with no search text reads every posting once. Travelers (388 listed): 20 requests
  against 519, the same 60 kept. Palo Alto Networks (1,334): 67 against 612, all 420 the searches kept and 21 they
  missed. Fannie Mae: 3 requests (305 on the refused runner). A walked fetch has no capped search, so it is complete and the merge can close what is gone. 195 of the 218
  boards list under 2,000 (5,890 pages in all); the eleven that answer exactly 2,000 (where the API stops counting)
  and the ten above keep their searches, as do the sampling set and a board with `keep_queries`.

## The documentation says what is true again (`chore/docs-audit`, 2026-11-28)

An audit of every Markdown file against the code on `main`, after the week's merges. No behaviour changed.

- **The lasting documents were wrong in places.** `README.md` showed `GUIDE_ENABLED` and `TECH_ENABLED` off (both on
  since 2026-11-06); `docs/GRADBUDDY_CONTRACT.md` described three functions, an old `build_kit.json` and an old write
  request (`/api/open` was missing, from the privacy rule too); `tests/README.md`, `docs/MODULES.md`,
  `evals/README.md` and `.env.example` carried old counts and rows; `CLAUDE.md` named two taxonomy files and two role
  sets, a sweep without `--go`, and had no rule for the project writer, `web/copy.js` or the UI suite. Each now
  states what the code does, without the dates of past changes.
- **Deleted, as interim artifacts** (the working agreements keep them out of the tree): the games' `mocks/` folders
  (the covers are in `web/img/games/`) and their one-off `PROMPT.md` build prompts; the three retired games' folders
  (Build the hire, Higher or lower, What it asks: v12 above records the merge into Know the role);
  `evals/runner_trial_2026-10-26.md` (a prepared plan whose results were never written) and `evals/lines_judged.md`
  (a placeholder for a run that has not happened; the script writes the file on its first live run);
  `.agents/skills/pick-ui-library` and `skills-lock.json` (used once, for "One set of components, no library").
  `evals/runner_trial.json` and `runner_trial.py` stay: `refresh-mba.yml` reads the first for its `trial` input.
- **The six live games' READMEs describe the shipped games**, not the first build; the sections the code and the
  evals cite are kept.
- **Small code touches, no behaviour on the site**: `evals/runner_trial.py --write` writes its table under
  `data/experiments/scratch/runner_trial/`; `evals/games_guess_the_role.mjs` compares with the README's counts of
  today; the tech pipeline report's header lists the parts it holds; `pipeline/apprentice` says one to four roles,
  as its code allows; comments that pointed at deleted files. `evals/copy_baseline.md` was regenerated.
- **Later was pruned**: four items the sections above record as done, the duplicates folded (the spend cap was
  listed three times, the judged sample of projects three times), and five added that no line held (the Mac runner,
  `REFRESH_TECH_SCHEDULE`, the cohort migration, pull requests #161 and #113, the stale baselines).
- **Not done here**: the baselines older than their inputs need runs with keys, the whole résumé set or a `data/`
  branch (listed under "The pipeline" below).

## The store creates its bucket and keeps a partial push (`fix/store-links-and-partial-push`, 2026-10-28, merged 2026-11-28)

`pipeline.store status` read a missing `atlas-store` bucket as an empty store, and the first `caches` push died on a
dead link after 150 uploads and lost its manifest. `push` now creates the bucket (private) when the project has
none; `get` stops with a message at a missing bucket; links are left out of every store; the manifest is written
every 50 uploads and in a `finally`, so a failed or killed push keeps the record of what it uploaded.

## Every role set is refreshed weekly (`chore/weekly-refreshes`, 2026-11-28)

The owner: weekly for every scrape, at least. The product refresh ran on the first Sunday of the month and the tech
refresh on the second; the tech one had never run on a schedule (`REFRESH_TECH_SCHEDULE` was not set).

- **One role set a day**: MBA on Sunday (03:17 New York, as before), product on Monday (05:17), tech on Tuesday
  (06:17). Not all three on Sunday: every refresh rewrites `web/data/jobs_open.json` from the three sets' graphs,
  so two data pull requests cut from the same `main` would race for it and the second would not merge itself.
- The day-of-month gates are gone from `refresh-product.yml` and `refresh-tech.yml`; `REFRESH_TECH_SCHEDULE` is `on`.
- **The cost**: about four times the product and tech runner minutes of a month (a private repository is billed by
  the minute; Actions stopped once on billing, 2026-11-08). Workday is still refused on the hosted runners until the
  Mac runner is installed (Later).

## Stale evals rerun; the worked example becomes a test fixture (`chore/stale-evals`, 2026-11-28)

The owner, after the documentation audit: delete the worked example, fix what is out of date, rerun what can be.

- **The worked example is gone** (`pipeline/apprentice/examples/pmm-nyc/`, grounded on the atlas of 2026-10-30 and
  shown as current). The nine files tests read are a frozen fixture in `tests/fixtures/apprentice/pmm-nyc/`; the
  six nothing read are deleted. The generator and `map_publish` resolve a slug to `data/apprentice/students/`
  alone, so a fixture can never be published.
- **Guess the role** says "Drawn from open postings" (it said 48 roles; the pool moves with every refresh).
- **`evals/skill_path.mjs` passes again**: its `EXPECT` and example round follow today's board (243 skills, 991
  links; Marketing to Product Manager in four steps). No rule was broken, only pinned numbers had moved.
- **Rerun, no model call** (344 of the 559 external résumés on disk): `evals/baseline.md` (515 pass),
  `baseline_tech.md` (300), both pipeline baselines (the MBA one now over 65,431 US postings), `rough_fit.md` (over
  all 64 roles; top role in the rough top five 76%, floor 70%).
- **The cohort migration is retired** (`pipeline/sql/2026-10-26_cohort.sql`, never applied). Its two constraint
  statements are older than the live ones (the doors, positioning and journey migrations widened them) and would
  have cut the door and intake sources off; its `note` column had no screen writing to it. The file, the `note`
  branch of `Capture.waitlist` and `pipeline.funnel --notes` (which read a column that does not exist) are gone.
- **Not rerun**, and why, is under "The pipeline" in Later; the calibrations were held back because they move the
  bands the fit screen shows.

## The two dialogs and the frozen screens' audit items (`feat/dialogs-frozen-screens`, 2026-11-28)

The owner lifted the freeze for the audit's findings (2026-11-28): repairs to what the audit listed, no new features.
Three Opus subagents, one per area, each in its own worktree; the main thread read each diff and merged.

- **The guide card is a native `<dialog>` shown with `show()`**: not modal, the page behind is read and pressed, so
  its Esc, Tab loop and click outside stay in `guide.js`. A tip never opens under a modal dialog (`busyNow`).
- **A posting's panel is a `<dialog class="jdlg">` inside the aside**: `showModal()` at 640 px and under (the page
  inert, Tab kept inside by `trapTab`), `show()` beside the list above it, focus put back where it was. A window that
  crosses 640 px reopens it in the other mode. The aside itself carries no role; other screens' use of it is unchanged.
- **Games**: one answer button (`.gopt`, in the shell's rules) and one verdict (`.gm .verdict`); Know the role's two
  calls are answer buttons, no longer primary buttons. `GameShell.kbd(k, hidden)` in every game. Every frame is 1040 px
  and left-aligned. Phone layouts for Skill path's play and end screens, Where's the demand's board, Guess the role's
  rounds table and Why panel. Left as their own controls: `.ktr-tile`, `.wd-chip`/`.wd-slot`, `.sp-card`, `.cl-line`
  (picked, placed or dragged, not pressed once).
- **Explore, the map, the role and fit screens**: the skill map's names and area words at 13 px; a field chart's
  name with no room beside its dot goes on a free line inside the chart; the map's stage is 4:3 on a phone; an unnamed
  bubble hides its count too; the map's skill card is the role screen's `.card`; `.sm-tip` takes `.tipbox`'s look;
  `.sm-h` and `.tierlab` are eyebrows; one height for the role's filter row; `.fcard` one padding and hover as link or
  button; `skillmap.js` reads its words from `Copy.explore.card` and `Copy.explore.plan`.
- **Copy**: nothing reworded but the route planner's two lines, which said "resume" and now say "résumé" as the rest.
- **Decided against**: one column of field tiles on the launcher's phone (kept two: short names; Explore keeps one for
  its example-role lines); `.tag.amber` (blue, used only by the class picker's middle relevance); a phone's field chart
  keeps its names at 11 px (twenty names cross at 13); the "Your fit" edge tab's place.
- **Tests**: `tests/ui/games.spec.mjs` plays each game to its end at 375 px; `phone.spec.mjs` checks the Explore
  screens and the modal panel; `keyboard.spec.mjs` and `guide.spec.mjs` assert the `<dialog>` elements where they
  asserted hand-set roles; `ui.test.mjs` covers `map.js` and every `web/games/*.js` for fixed style attributes.

## Workday answers a challenge board by board (`fix/workday-per-board-refusal`, 2026-11-28)

A one-night refresh from the owner's laptop (a runner installed there, then stopped) showed what the 429s are.

- **They are Cloudflare's challenge, not a rate limit and not only the address.** The 429 carries `Cf-Mitigated:
  challenge` and a "Security Check" page. From the laptop, the same minute, `curl` got the listing from every board
  asked and the scraper's client (requests 2.34.2, with its own User-Agent or the default) got the challenge on its
  first request; two workers instead of six changed nothing. The run logs show nothing of ours changed: the run of
  2026-11-15 (0.1% answered 429) and that of 2026-11-22 (nearly all) are the same commit, Python, requests, urllib3
  and OpenSSL, from overlapping Azure regions. 429s per run before it: 10, 22, 168. Each MBA run sent about 150,000
  requests to Workday.
- **The challenge is per request, uneven across boards.** One listing request per board, one a second, from the
  laptop: 73 of 304 boards answered, 231 answered the challenge. One GET of each board's published `siteMap.xml`
  (named in its robots.txt): 202 of 308 answered, 102 the challenge, and the two sets differ (25 boards refused the
  sitemap and answered the listing).
- **The scraper is not made to pass the challenge** (no other client, no retry against it).
  The stop rule of 2026-11-27 counted the challenges per site, so 28 of the first 50 ended every Workday employer.
  Now a host that answers the challenge is left alone from that request on (`common.is_challenge`, `challenged`),
  the answer is not counted toward the site's share, and the other boards are read. A challenged board's file is as
  it was, nothing closed.
- **A refused board is read from the employer's own careers site.** One Phenom search page was asked of each front
  end the discovery records and registry notes name for a Workday employer: 54 of 64 answered, and on 48 the apply
  links point at the employer's Workday board and the front end's `jobId` is the board's requisition id, which is
  the posting's key. `data/raw/workday_fronts.json` holds the 45 with nine in ten links on the board (41 product and
  tech employers, 45 MBA); `scrape.with_fronts` hangs each on its registry entry as `fallback`, by board, and
  `scrape.read_front` reads it only when the board raises `Refused`. The posting lands on its stored row, keeps the
  board's job URL (the apply link without `/apply`) and its stored `extra`. A front end is never taken for the whole
  board: the fetch is partial, nothing is closed, and the refused board is not asked about a missing posting. A
  narrowed board (`keep_queries`, `facets`) takes no front end; `--no-fallback` turns it off. Phenom's own Workday
  detail request (`workday_detail`: CVS Health, Freddie Mac, Labcorp, Franklin Resources) no longer ends the fetch
  when the board refuses it: the front end's detail is read.
- **Nothing hides a posting that was not confirmed**: a board that is never reached keeps its postings open.
  19,736 of the 62,759 open US rows of 2026-11-23 are Workday employers' (product 24%, MBA 35%, tech 25%).

## The picked project in three parts (`feat/project-page-three-parts`, 2026-11-28)

The owner asked for an audit of Handshake's AI Skills Studio (public and signed in, one project worked on its data
and submitted) to improve Build skills in layout, generation and guidance. What the audit found worth taking, in
order: a check under every step that the person can verify alone; the project as three pages (overview, build,
share); the finished example shown before any step; who asks for the skill, on the project itself; a scenario with
a reader; a prompt per step; one step written without the tool; a reflection that becomes the post. Not taken: the
voice instructor, counts of other people, prizes and offers, public by default, minutes, enrolling on open. Their
projects are written by hand and built once by their author, which is why their checks hold; ours are written for
one person. The aim is a written project as finishable as an authored one.

This change is the first step and touches no model call: the picked project's page draws the fields `/api/open`
already writes as three parts, behind `PROJECT_PARTS_ENABLED` (on since 2026-11-28, owner, in
`feat/project-parts-on`; the specs of the one page pin it off).

- **Overview** (`#/map/projects/<id>`): what you'll make and where it goes live, what you'll practise, what you
  need (the tools, each with its free plan or "you use this"), why the role asks for it, why it suits you, and
  "Start building" ("Go on building" once a step is ticked).
- **Build** (`…/build`): a brief box (what you're making, the tools), the guide and the assistant brief, the steps
  with their ticks and a count ("1 of 4 steps done.", also in the nav), the starter prompt. The guide stays above
  the steps, as the owner asked on 2026-11-27.
- **Share** (`…/share`): where it lives, the portfolio template for the host the person named
  (`ProjectGuide.portfolio`, until now only in the downloaded file), the post, the five checks of the guide with
  ticks kept here, and a finish once every step is ticked: the skills the project shows and the other two projects
  as what to build next. Handshake's flow ends on a toast; this is where ours can be better.
- The parts are named Start, Build and Share (the owner's answer, relayed 2026-11-28; first shipped as
  Overview, Build, Share); the writer still never says "mission". No time shows.
- A move between parts puts the focus on the title. An address with an unknown part lands on the Overview.
- Not changed: the three cards, the downloaded guide and the brief (their order is still the one page's).

## A lighter project card and "Who asks for this" (`feat/project-card-who-asks`, 2026-11-29)

Two more steps of the plan after the Handshake audit, each behind its own flag (both on since 2026-11-29, owner,
in `feat/card-asks-on`), neither touching the writer.

- **The lighter card** (`PROJECT_CARD_LIGHT_ENABLED`): the level in words ("No experience needed", "A step
  further"), the title, what you ship, the tools on one line, "Pick this one". The skills and where it shows are on
  the Start part, so there is less to read before choosing. It needs `PROJECT_PARTS_ENABLED`.
- **"Who asks for this"** (`PROJECT_ASKS_ENABLED`, `Quests.whoAsks`): on the Start part, how many of the main
  role's postings name a skill the project builds, from how many employers, their four largest sectors, and up to
  three open postings by title and employer, each linked to the posting. The owner's answer (relayed 2026-11-28):
  employers and roles are named, linked when the posting is live. Every name and count is a posting's own, read
  from the role's file in the browser; the writer's rule "never name a real employer as a client" is unchanged.
- Known weak spot: a project's skills are often the role's core ones, so the count nears every posting (808 of 839
  for a positioning project and Product Marketing Manager). It is true and says little. A count per skill, or only
  the skill the person lacks, would say more. The open postings are not filtered by level, so a beginner can see
  senior titles.

## The writer adds what makes a project finishable (`feat/writer-checks`, 2026-11-29)

The audit's heaviest finding was a check under every step that the person can verify alone. The writer
(`web/quests.js`, Claude Opus 5.5 behind `/api/open` and `/api/quests`) now writes six more parts per project, and
the page draws them behind `PROJECT_CHECKS_ENABLED` (on since 2026-11-29, owner, in `feat/checks-examples-on`).

- **`done_when`**: two to four lines a stranger could check by opening the finished project.
- **`checks`**: one line per step, same count and order as `steps`: what the person sees for themselves when the
  step is done. Never a figure the writer cannot know.
- **`own_step`**: the one step the person does in their own words before asking a tool.
- **`brief`**: `scenario` and `reader`, a sentence each; the reader is a role, never a named employer or person.
- **`reflect`**: one question about a decision this project forces; its answer makes the post's second paragraph.
- **`artifact`**: one of seven kinds taken from the audited catalog (`Quests.ARTIFACTS`). Three different kinds are
  a preference in the prompt, not a rule (owner: two of one kind are allowed).
- A project resting on facts about the world has the person pick the public source; the first step names its type
  and its check is that the source opens and carries a date. The writer states no figure itself.

Decisions:

- **Additive, not a new step shape.** `steps` stays a list of strings and the new parts ride beside it, so a
  project kept in a browser from before draws as it did, the signed-in Quests page is untouched, and no old rule
  moved. The plan's `{ do, why, prompt, check }` per step was not built: a prompt and a why per step would roughly
  double a write, and the one starter prompt stays.
- **A bad part is dropped with a note, never the project** (`done_dropped`, `checks_dropped`, `own_dropped`,
  `brief_dropped`, `reflect_dropped`, `artifact_dropped`), as the share is. No time and no "mission" in any of them.
- **The writer change is not behind the flag**: every new write carries the parts, and the downloaded guide and the
  assistant brief show them (the brief's coaching rules now ask what the person sees for a step's check before the
  next step). The flag gates the page only.
- The eval's numbers are in `evals/quests_baseline.md` (51 cases, direct).

## An example shelf under the first question (`feat/writer-checks`, 2026-11-29)

Handshake shows 61 things to make before it asks anything; the open flow asked six questions first. Behind
`PROJECT_EXAMPLES_ENABLED` (on since 2026-11-29, owner), the first question now has three example projects under it: one each of three fields
until a field is picked or browsed, then that field's three. Each opens to its situation and reader, what done
looks like, and its steps with their checks.

- **Where they come from.** `node pipeline/project_examples.mjs` reads the writer eval's saved answers for the
  sample résumés of `evals/resumes/`, validates each as the eval does and keeps, per field, up to three whole
  projects: a beginner one first, a different kind of artifact each, never two opening on the same two words. The
  lines written about the person (the why, the quote, the prompt, the post) are left out. No model is called.
- **Nobody has read them.** The plan said a person reads and fixes the examples. That did not happen: the file's
  `reviewed` is null, and the shelf says "Our AI wrote these for sample résumés". The owner sets `reviewed` by hand
  after a read; a rerun of the script keeps it.
- **Placement** under the first question was the suggestion the owner did not object to; it was never decided.
- Eight fields have examples (the ones the eval's cases cover). A field with none shows the mix.

## Two MBA carriers that sat on the grounding bar (`fix/mba-carriers`, 2026-11-29)

The MBA refresh of 2026-11-29 (run 46225481034, PR #248) stayed a draft: its pipeline evals passed and the taxonomy
eval failed grounding on two carriers, each a fraction under the 15% bar on the new postings.

- `prioritization.risk` named `compliance_monitoring`: 14.98% of the 704 risk postings that ask for prioritization.
  It now names `risk_mgmt` (82%), which is what the entry's own sentence says: risk-based prioritisation.
- `exec_communication.analytics` named `analytics_requirements`: 14.57% of 563. It now names `statistics` (74%): the
  finding of the readout, beside the chart, the recommendation and the metric the entry already names.
- **The carrier changed, not the threshold.** Both hold on the postings of 2026-11-23 and on those of PR #248
  (grounding 1,390 of 1,390 on each).
- **`web/data/graph_mba.json` was edited at the two `shown_by` lists only**, not rebuilt: a local build moves `posted`
  dates and the next `refresh-mba` rebuilds the file. `evals/taxonomy_baseline.md` also carries the tech shares of
  2026-11-29, which the tech refresh had not regenerated.
- PR #248 conflicts with `main` since the product and tech refreshes of the same night: close it and dispatch
  `refresh-mba` once this is merged.

## A failed write no longer spends a person's count; the limit says whose it is (`fix/open-caps-refund`, 2026-11-29)

For the room on 2026-12-02. `/api/open` counted every write before the call, so a timeout, a model error or an
answer with no valid project used one of a person's four writes and one of the network's.

- **The refund.** After a 422, 502 or 504 the email's and the network address's counts go back down by one
  (`refund` in `web/api/open.js`). The day's count stays: the call may have cost, and that count bounds the spend.
  A refund that cannot reach storage is logged and changes nothing.
- **The message.** The 429 already named its scope; the page now says which: the person's own rewrites, this
  network, or everyone. The person's line says the projects on screen stay.
- Not done: a reload during a write still asks again and spends a count (Later). It touches the write path, and
  the session is three days away.
- For the session the owner sets the caps in the Vercel project (40 people, eight writes each):
  `OPEN_QUESTS_EMAIL_CAP` 8, `OPEN_QUESTS_IP_CAP` 320, `OPEN_QUESTS_DAILY_CAP` 400, removed afterwards.

## Home no longer waits behind the product graph (`fix/home-wait`, 2026-11-29)

The owner saw a delay after "Skip for now" and on loading the page, and asked whether the Find jobs worker caused it.
It did not: production does not have the worker (`JOBS_WORKER_ENABLED` is off and its PR is not merged) and shows the
same delay.

- **The cause.** At boot `web/app.js` asked for the product graph (`data/graph.json`, 10.5 MB, 1.7 MB on the wire) in
  the same instant as the files the first screen waits on, to have the product skill names ready. Home waits on the
  index (`graph_mba.json`) and on the counts (`jobs_meta.json`, 480 bytes). On production the counts file, asked for a
  moment later, finished only when the graph did: in the two loads logged request by request it ended 77 and 23 ms
  after `graph.json` (5.0 and 8.1 s after the page started), and in the second home drew 0.2 s later.
- **The fix.** The graph still warms at boot, but after the index and the counts have settled
  (`Promise.allSettled([Atlas.index(), openCounts()])`). A screen that needs the product set asks for it itself and
  never waits for the warm-up.
- **Measured** on the local server with the line slowed until the files take as long as they do from production
  (Chromium, phone size, medians of three), "Skip for now" to home: clicked at once, 5.4 s before and 3.5 s after;
  clicked after three seconds on the door, 2.3 s before and 0.16 s after. Not measured on production itself: that
  needs the deploy.
- **Not the cause, and not changed.** The worker adds about half a second to the first postings on a fast desktop
  and nothing to the door or home (0.12 s from Skip to home locally with the flag on or off).
- **Seen while measuring, not fixed.** From the machine that measured, Vercel delivered this site's files at 0.13 to
  0.34 MB a second while a reference download ran at 3 MB a second, so Find jobs' 3.5 MB took 20 to 28 s. Whether
  that is this one connection is not known.

## The site has a domain: gradbuddy.dev (`chore/gradbuddy-domain`, 2026-11-29)

The owner bought `gradbuddy.dev` at Vercel (registered there, DNS on Vercel's nameservers). It is attached to the
`gradbuddy-atlas` project as the production address; `www` answers 308 to the apex, so a visitor has one origin and one
`localStorage`. `gradbuddy-atlas.vercel.app` still serves the same deployment. Nothing was deployed for it: the
domain aliases the build production already had, and `/api/open` and `/api/tree` answered `key: true, storage: true`
on it the same day.

What three read-only audits found (sign-in, email, host names):

- **The code names no host.** Every function checks its caller with `sameOrigin` (`web/api/infer.js`): the Origin's
  host against the request's own, no list, no CORS. The front end calls `/api/*` by relative path and
  `Auth.redirectTo` is `location.origin`. So the code needed no change; `tests/web/infer.test.mjs` now pins the apex,
  the forwarded host, and a refusal for `www` or the vercel.app name calling the apex. No `SITE_URL` in the config:
  nothing would read it.
- **Changed here**: the README's Hosting section, the `--url` examples of `evals/infer.mjs` and `evals/README.md`,
  and a `rel="canonical"` in `web/index.html` (two addresses serve the same pages).
- **A browser's state does not cross.** `localStorage` is per origin: on the new address a returning visitor meets
  the door again and has no kept projects (`open.tree`, `open.flow`), hearts, résumé or theme, and an invited map
  user signs in again. Nothing carries it; the old address is left serving, not redirected, so nobody's kept work
  disappears. Redirecting it is a later choice.
- **No email leaves the product today except the invited sign-in's**, sent by Supabase's own mailer. No function
  sends mail and no key for one exists. The lines beside each email box promise a purpose (the door: "to send you
  what we build"; the boxes: "to tell you when it is ready. Nothing else."; the open flow names none), so anything
  past the sign-in code is the owner's decision first.
- **What `ACCOUNTS_ENABLED` does on the day it flips**, read from the code: the code sign-in for anyone, the address
  and Sign out in the top bar, the native door in place of Tally's, hearts, About you and the read saved to the
  account. And one thing the Later line did not say: with no session, **every résumé box becomes the sign-in**
  (`resumeForm`, `takeResume`), Find jobs and the open flow's included, where today a résumé is read with no account.
  With `SKILL_TREE_ENABLED` off, a session adds nothing to Build skills: the projects stay in the browser.

Set the same day, on the owner's word: the sender records in Vercel's DNS (the domain is verified at Resend), the
Tally door forms' return address, and in the catalog project's Auth settings the Site URL, the redirect entry and
the two code-only templates, custom SMTP through Resend (the owner typed its key) and 100 emails an hour. Not done,
on purpose: no flag flipped, sign-ups still off, no email sent by the thread. The steps left are under Later.

## The class eval is green again and runs in CI (`fix/class-eval-drift`, 2026-11-29)

**Why.** `node evals/run_classes.mjs` failed on `main` with 20 checks and one stale known failure. No workflow ran
it, so the refreshes of November moved the gaps and the order unseen.

**The rule followed.** The expectation files are the spec. No threshold, score or tag changed.
- A check on a gap the refreshed postings no longer produce is moot and dropped, with the reason in the file's `note`:
  financial modeling (Program Manager and General Manager), discovery (Product Owner), pricing (Product Marketing
  Manager). NBAY 5060 for Program Manager went with its gap, since it stood on that cover alone.
- Every other failure stays as an expectation and is listed under `known_failures` with its reason: 15 added.
- One known failure passes now and is dropped: Financial Statement Analysis is second for Strategic Finance Manager.

**What the known failures say.** 31 in all (16 before).
- The Office suite is a gap for more cases and fifteen classes are tagged as teaching it. It makes strategic
  sourcing a covered case and puts the PM class fourteenth there.
- Process design is a covered gap now. AI Law and Policy and Early Adopters rise on it, past Building Agentic
  Systems and Business Models.
- The tags name no positioning for the PM class or Don't Sell Sand in the Desert.
- Three tech cases repeat the tech set's shape: a core course whose tags miss the résumé's gaps.
- Two read acceptably and are the owner's to relax or keep: Branding for Products fourth behind Customer Analytics
  and Strategy, and Financial Statement Analysis for General Manager, which stood on the financial modeling gap.

**CI.** `ci.yml` runs the eval on every pull request and on `main` (2.5 seconds). The three refresh workflows run
it in the job, since a pull request they open gets no CI run. Run on `main` before and after the last seven refresh
merges, the eval moved by one check on two of them and by none on five; the larger drift came from taxonomy and tag
changes, which CI now stops at their own pull request.

**The refresh gate is split (owner, 2026-11-29).** Five refreshes since 2026-11-06 opened as drafts (all four MBA
ones, one tech). The pipeline evals passed in every one. What held them: a web unit test twice (not identified, the
output was cut), three taxonomy coverage checks once, and one taxonomy grounding check of about 1,390 twice. Two MBA
carriers sit at 16% against the 15% bar and five at 17 to 19%, so a weekly refresh can cross it again. The MBA
postings of 2026-11-06 and 2026-11-23 waited 39 and 19 hours for a hand merge.
- Blocking, as before: the pipeline evals, the unit tests, the matcher eval, and for MBA and product the adaptive,
  stage and posting evals. They say whether the data is sound and the site reads it.
- Editorial, reported and never blocking: `evals/run_taxonomy.py` and `evals/run_classes.mjs`. They say whether
  hand-written content (carriers, field entries, class expectations) still fits the postings. A failure puts
  "editorial checks to fix" in the pull request's title and the failing lines in its body, and the job merges.
- The cost, accepted: after such a merge CI on `main` fails on that eval until the content is fixed. No threshold
  moved; the rule "change the carrier, not the threshold" stands.
- The taxonomy eval's shape part no longer blocks a refresh in the job; `tests/python/test_taxonomy.py` covers the
  shape and stays blocking.

**A draft says which check held it.** The refresh jobs kept the last 40 lines of the checks' output, and the pull
request the last 25 of those, so a draft showed totals and not the failing line. The job now prints the whole output
to its log and ends `checks.txt` with the first ten failing lines.

## Stamped addresses: a second visit downloads only the page (`perf/stamped-assets`, 2026-11-29)

Part 3 of the speed plan. The owner chose it on 2026-11-29, once the live session had moved from 2026-12-02 to
Monday 2026-12-07.

- **What was slow.** Every file is served `max-age=0, must-revalidate`, so a returning visitor's browser checks
  each one with the host again, level by level: the page, then its stylesheets and thirty-odd scripts, then the
  data. On production a second and a third visit drew home in 4.1 and 4.6 s (8.4 s the first time).
- **The change.** `web/build_stamp.mjs` runs as the host's build (`vercel.json`, `buildCommand`) and stamps a hash
  of each file's bytes into the address it is asked for at: the imports of `tokens/styles.css`, a table of every
  `data/**/*.json` inside `web/assets.js`, and every local tag of `index.html`. `assetUrl(path)` reads the table,
  and the loaders of `atlas.js` and `catalog.js` ask through it. `vercel.json` answers an address that carries
  `?v=` with `max-age=31536000, immutable`; the page itself and anything unstamped are checked on every visit, as
  before. New bytes mean a new address, so nothing stale is ever kept; a file that did not change keeps its address
  across deploys, so a code deploy does not make anyone download the data again.
- **Behind `ASSET_STAMP_ENABLED`**, off when it merged (#262) and on since 2026-11-30 (#263, the owner's word). Off, the build step prints one line and changes nothing, which also proves
  the build command itself is harmless on production before anything is stamped. The repository's `web/` is never
  stamped: a local copy, the tests and another static host serve it as it is.
- **Why not serve the kept copy and refresh behind it** (`stale-while-revalidate`, no build step): after a data
  refresh a visitor could hold an old index beside a new role file, which draws wrong skills without an error.
- **Measured** on the local server, a stamped copy beside the plain one, 400 ms added to every request (Chromium,
  phone size): home on a second visit in 0.6 s stamped, 5.2 s unstamped. The plain local server keeps nothing at all,
  where production today re-checks, so production's own gain is smaller than that: the 4 s above against one round
  trip for the page. In a real browser profile a second visit took all 52 files, the 14 MB postings file among
  them, from the browser's own copy. Not measured on production: that needs the flag on.
- **The worker is stamped too** (`feat/jobs-worker`, 2026-11-30): the build stamps the scripts `jobs_worker.js`
  imports and puts the worker's own hash in the table; `app.js` starts it and names the postings through `assetUrl`.
- **Left.** The images under `img/`.

## Find jobs off the main thread (`feat/jobs-worker`, 2026-11-28)

The audit of 2026-11-27 found Find jobs freezing the page: it fetched and parsed `data/jobs_open.json` (14.4 MB,
62,256 postings) on the page's thread, and every draw searched, filtered and counted all of them there.

- **One answer per question, worked out away from the screen.** `Jobs.answer(store, query)` is the old draw's
  pipeline in one function (search with the all-but-one pass, filters, dedupe, fit, order, one page, the rail's and the
  quick filters' counts, the open posting's row). The screen (`jobsScreen`) keeps one page of rows and calls no search
  itself. `tests/web/jobs_worker.test.mjs` checks `answer` against the old steps on the real file.
- **A classic Web Worker, no build step**: `web/jobs_worker.js` is `importScripts("copy.js", "jobs.js")` and
  `Jobs.host`. Three messages (load, ctx, query). The graph index stays on the page, so the names a search reads (a
  role's, a skill's, a role's field) cross once as tables (`Jobs.tableCtx`); functions do not cross.
- **A later question wins.** `Jobs.client().query` resolves to null for a question asked before the newest one, and
  drops its answer if it comes; the host answers only the last of the queries that queued up. The screen also counts
  its draws (`asked`) and shows an answer only while the address is still Find jobs: an answer that landed just after
  the person left wrote `#/jobs` back over the address they went to (found by `classes.spec.mjs`, its own spec now).
- **The fallback is the same code on the page.** With the flag off, with no `Worker`, or when the worker errors
  (its script missing or throwing, a message that cannot cross), `client` runs `Jobs.host` on the page, replays what
  was not answered and warns in the console. A failed fetch is not a fallback: the screen says the postings did not
  load, as before.
- **Grey cards while an answer is on its way** (`UI.skel`): at once on the first draw, after 200 ms on a later one so
  a quick answer does not flash them; the list is `aria-busy` and keeps its height, so the filters under it on a phone
  stay put. The screen's function returns after its first answer is drawn, so the guide's tips still find the cards.
- **Behind `JOBS_WORKER_ENABLED`, off.** Nothing a person reads changed and no string was added. The flag flips in a
  one-line PR after the owner has tried it on a phone, in Safari and in Firefox: the UI suite runs Chromium only.

Measured with Playwright's Chromium on the owner's laptop against `tests/ui/serve.mjs`, medians of three runs, in
milliseconds: the longest task on the page's thread, and in brackets the time until the list shows. The 4× CPU
throttle slows the page's thread only, not the worker, so the worker's bracketed times at 4× are better than a slow
phone would give; the longest task is the number to read.

| | load | search "product manager" | filter (Remote) |
|---|---|---|---|
| before, desktop | 807 (1,129) | 439 (462) | 93 (131) |
| before, desktop, 4× CPU | 3,351 (4,239) | 1,878 (1,987) | 281 (320) |
| before, phone size, 4× CPU | 3,392 (4,252) | 1,743 (1,844) | 283 (324) |
| worker, desktop | under 50 (1,531) | under 50 (442) | under 50 (110) |
| worker, desktop, 4× CPU | 83 (1,878) | under 50 (433) | under 50 (112) |
| worker, phone size, 4× CPU | 83 (1,863) | under 50 (424) | under 50 (108) |
| flag off, desktop | 810 (1,126) | 431 (462) | 74 (130) |
| flag off, desktop, 4× CPU | 3,510 (4,405) | 1,525 (1,628) | 294 (358) |

With the worker the first postings show about 0.4 s later on an unthrottled desktop (the worker starts and loads its
two scripts, and the answer crosses back), and the page takes input the whole time.

## The first paint asks for its files at once (`perf/first-paint`, 2026-11-29)

Part 2 of the speed plan the owner approved on 2026-11-29. The plan said: load the résumé readers (pdf.js, mammoth)
and the six games only when they are needed. Measured first, that changes nothing: with those eight script tags
taken out, the door drew no sooner, locally or from production, at normal speed or with the CPU slowed four times.
So it was not built.

- **What holds the door back** is round trips in a row, on a line where each one costs most of a second.
  `tokens/styles.css` imports six token files, `tokens/fonts.css` imports the Google Fonts sheet, and only then
  can the page paint: three trips, one after another. Then `app.js` runs and asks for the campus list, which the
  door waits on: a fourth. On production's cold load of 2026-11-29 the first paint came 3.5 s after the page itself
  had arrived, and the door 0.9 s after that.
- **The change** is fifteen lines in the head of `web/index.html` and no script: preload hints for the six token
  files, the Google Fonts sheet, `data/sp27_campus.json` and `data/jobs_meta.json`, plus a preconnect to the font
  host. The browser asks for all of them beside the page; the stylesheets and scripts then use those responses.
  No cascade changes, since the files still apply where their imports say.
- **The large index is not preloaded.** Tried first: asked for beside the scripts, `graph_mba.json` held them back
  and the door drew later on a slow line. `tests/web/index_preload.test.mjs` keeps the data hints to those two
  small files.
- **Measured** on the local server with 400 ms added to every request (Chromium, phone size, median of five, two
  rounds): the door at 3.73 s before and 3.23 s after. Not measured on production: that needs the deploy.

## Three bugs from the call of 2026-12-02 (`fix/dec2-feedback-bugs`, 2026-12-02)

Three things went wrong for people on a call. Each was checked in WebKit and Chromium before any fix.

- **The tip card filled the window** (Safari, about 1190 px wide, Networking, "Pick the role"). It came back in real
  Safari 26.6 on the local site. Neither Playwright engine (WebKit 27.2, Chromium 158) does it. The card is a native
  `<dialog>`, and its rules never set a height, so the browser's own `height: fit-content` applied. In Safari 26 that
  came out as the window's height, and `display: grid` spread the four rows down it. `place()` then measured that
  height, found no side that held it, and put the card at the window's top, over the top bar. The card now sets
  `height: auto`, `min-height: 0`, `align-content: start` and a `max-height` of the window less 32 px, with its own
  scroll. `place()` keeps it off its target and off the top bar. A side with room for the whole card comes first;
  else the first side with 160 px holds it at a capped height. Only when no side has 160 px, for a target as big as
  the window, does it sit in the bottom right corner over the target (side "over"). A sweep of every screen's tips
  at 1440, 1190, 1024, 768 and 390 px, in both engines: no card taller than its content, none over the top bar, none
  outside the window, the phone sheet within 45vh. Cards still sit over a target in the "over" case: the Find jobs
  rail and the prep card at 768, Explore's field cards, a field's roles and chart at 1024 and 768, and home's About
  you box at 1024 and 768. A target taller than the window less 160 px leaves no free side. Safari 26 itself was
  only looked at, not driven, so the fix is not yet seen there.
- **Build skills would not move past the tools step** (gradbuddy-atlas.vercel.app, a browser that had used the site
  before). Not reproduced. Every shape `open.flow` and `open.tree` have had walks every step to the projects in both
  engines with no page error. Production sends `max-age=0, must-revalidate` for the page and every unstamped file,
  and stamped files have their own addresses, so an old script with new copy is unlikely. No cause was guessed at.
  The owner asked for these anyway. The saved answers carry a version (`Routes.OpenFlow.VERSION`). The pure
  `OpenFlow.migrate(raw)` gives `{ flow, reset }`: it keeps what is valid and names each answer it reset. The
  `use`/`learn` tools and the `accounts` step of 2026-11-12 are reset; the shape of 2026-11-27 is kept whole.
  `migrateTree` does the same for `open.tree`: the old tree's tech and the tools in use move into `flow`. The form
  says "Some saved answers were out of date, so we removed them." over the question until the person moves on. A
  server copy of this state (the accounts work) goes through the same function. A Next that waits (the side-project
  flow's roles, résumé and how technical) now says what it waits for beside it, as its description too.
- **Networking opened on "Account Executive or SDR" for a finance student.** Reproduced: the About you answers
  "Business, management or finance" with no field picked, no résumé. With nothing to go on, the default role was the
  biggest field's top role: Sales & partnerships, 13,259 open postings. Now, in this order: a saved role (the Build
  skills plan's roles, the hearts with the most recent first, the class picker's, the role opened last); else the
  top role of the field last used in Find jobs (its field and role filters) or Explore careers (a field page and its
  event page), kept in `last.field`; else of a field picked in About you; else no role. With none the screen draws
  the Role box empty, one line asking for a role, and no search. The About you rung is kept, against the order the
  owner wrote, because the gate's questions say they pick the role. The résumé's guess is gone from this default.
- **The other pickers.** The games' default role, Skill path's pairing, Where's the demand's field and the skill
  map's route planner read the saved roles and the last field first now. Their example (Product Manager, Marketing,
  the largest field) stays the last resort: each needs a board to draw, and each names it beside a way to change it.
  Left as they are: Networking's first tab, the role page's level and ladder tabs, the event kinds, a map's own roles,
  and Find jobs' and the class picker's roles (only what the person chose).
- **WebKit in the harness**: the `desktop-webkit` project runs only the tests tagged `@webkit` (the guide's size and
  place, the open flow from old state, Networking's default role). The rest of the suite was written against
  Chromium and is not run there.

## The old host redirects to gradbuddy.dev (`chore/vercel-app-redirect`, 2026-12-02)

The domain section of 2026-11-29 left `gradbuddy-atlas.vercel.app` serving so nobody's kept work disappeared, and put
the redirect under Later. The owner chose it: one address for visitors, links and search engines.

- **The rule** is one entry in `web/vercel.json`'s `redirects`: source `/:path*`, a `has` host condition
  `gradbuddy-atlas\.vercel\.app`, destination `https://gradbuddy.dev/:path*`, `permanent: true` (308). It is Vercel's
  own recipe for the production vercel.app name (docs, "Redirects", "Redirect the production vercel.app hostname").
  The query string passes through on its own; the `#/route` never reaches the server and the browser carries it
  across a redirect whose Location has none (RFC 9110, 10.2.2), so a shared deep link lands on the same screen.
- **Scoped to the host** so preview URLs (`gradbuddy-atlas-git-…` and `gradbuddy-atlas-<hash>-…`) and the domain
  itself are never redirected; the host value is a pattern, so its dots are escaped as the docs' example does. `www` still redirects in the domain settings.
  `/api/*` on the old host redirects too: 308 keeps the method and body, but a browser's `sameOrigin` check would
  refuse a cross-origin POST anyway, and nothing calls the functions by that name.
- **What a browser kept under the old host stays there** (`localStorage` is per origin: the open flow's projects,
  hearts, résumé, theme). Nothing carries it over; the owner accepts that.
- `tests/web/build_stamp.test.mjs` pins the rule and that no redirect exists without a host condition.
  `tests/ui/serve.mjs` does not mimic it: the harness serves localhost only, where the rule never applies.

## Accounts for everyone: every route behind the sign-in, everything a person does in their account (`feat/accounts-for-everyone`, 2026-12-02)

The owner's decisions of 2026-12-02, built behind `CONFIG.ACCOUNTS_ENABLED`, which stays off. With it off nothing
changes: the copy, the routes, `/api/open` and `/api/infer` behave as before and nothing new is stored.

- **Everything needs sign-in.** With no session every route but `#/signin`, `#/about` (the privacy text) and the link
  page shows the sign-in and returns to the exact address asked for, query included. `Auth.Gate` is the one rule for
  that address, generalising `MapGate`'s: an in-app `#/…` hash of route characters and an optional query, at most 512
  characters, never the sign-in, a hash that carries a token or another site; `Gate.landing` is home otherwise. It is
  checked in `route()` before any screen, and again when the address comes back (`codeSignin`, `signin.js`). The door
  (`#/`) and its Tally form give way to the sign-in, and a session makes `#/` home. The top bar names no section
  without a session.
- **A session on file passes at once.** `route()` reads `Auth.stored()`, not a refresh, so a returning person is never
  sent away while the refresh runs or the network is down. `Auth.session()` already forgets a session GoTrue refuses
  (4xx); the first sync of a page then sends the person to the sign-in with the route kept.
- **Sign-ups are open** to any address (`create_user: true`, as `Auth.sendCode` already sent).
- **The email carries a code and a link, one single-use token.** The link is never GoTrue's `{{ .ConfirmationURL }}`,
  which verifies on open (Outlook's Safe Links opens it first). It is `{{ .RedirectTo }}?token_hash=…`: `sendCode` and
  `sendLink` send `redirect_to=<origin and directory>/signin.html` (`Auth.redirectTo`, no query and no hash), so the
  email opens the link page of the site that asked, a Vercel preview's included, where the session belongs (a link to
  production, `{{ .SiteURL }}`, would sign a preview's tester in on another origin). GoTrue (`GetReferrer`) keeps that
  address only when it is allowed: on the Site URL's host, or matching the Redirect URLs list, where the owner adds
  `https://gradbuddy-atlas-*-wk332.vercel.app/**` for the previews; otherwise it puts the request's Referer when that
  is allowed (the origin alone), else the Site URL. Then the link is `https://<host>/?token_hash=…`, and `index.html`
  forwards any `?token_hash=` to `signin.html` with it, verifying nothing: a fallback with no template conditional,
  which no setting can break. The invited send (`sendLink`, accounts off, `create_user: false`) asks for the same page,
  since its email uses the same "Magic link" template; the page then lands on the invited map's `maps.next` or `#/map`,
  as the old link did. `Auth.takeHash` (the implicit flow of the old template) stays for a link already in an inbox.
  The link page is a static page (`web/signin.html`, `web/signin.js`) with one button that calls `Auth.verifyLink` (`POST /auth/v1/verify`
  with `{ type: "email", token_hash }`) only when pressed: a scanner that fetches it, or runs its scripts, spends
  nothing. A static page with the hash in the query, rather than an in-app `#/` route, because a query survives a
  mail rewriter where a fragment may not, the scanner loads four small files instead of the app, and the page loads
  no capture script. `type: "email"` covers both of GoTrue's templates: verify looks the hash up as the confirmation
  token (a new address, "Confirm signup") and as the magic-link token (an existing user, "Magic link"), so both
  templates carry the same HTML (the PR description). The address to come back to is kept in the browser when the
  email goes out (`signin.next`, an hour, read once through `Gate`): the template is the same for everyone. A link
  opened on another browser or device signs in there and lands home. A spent or expired link (403 `otp_expired`) says
  so and links to the sign-in for a new email.
- **Sessions persist on the device** through the refresh token, as before.
- **The résumé's text is kept in the account** (`resumes`: the text up to 100,000 characters, the file name, the word
  count, the hash and the model read), until Forget. A new device loads it. Every line that promised the text is never
  stored is replaced with the flag on: `Copy.accounts.over` lists them by path and `Copy.withAccounts` applies them
  when the page loads with the flag on (a path that names no line throws in the tests). Off, the old promise is what
  shows, and it stays true. README, `docs/MODULES.md`, `web/state.js`, `web/config.js` and the tables' comments (a
  `comment on` in the new migration; the applied file's statements are unchanged) say both.
- **Everything a person does is kept**: About you, hearts and reads (as before); the résumé; the open flow's answers
  (`open.flow`) and its projects with the pick and marks (`open.tree`); the step ticks (`map.steps.<card>`); the guide's
  seen screens (`guide.seen`); and a small preferences object (`prefs`, keys like `explore.level`, at most 40, each value
  at most 2,000 characters of JSON; `State.savePref`, and `window.Prefs.get/set` in the page) for "the Explore careers
  level choice" of the next PR. This answers the owner's steps 3 and 4 of "The owner's four steps before
  `ACCOUNTS_ENABLED`": a résumé reads only with an account, since every route does; a session keeps the whole open flow.
  Not kept in the account, and cleared at sign-out: a pasted posting or course, the class picker's roles, the side
  project's options, the games' record, the model read's answer cache and the waitlist boxes sent from.
- **The flow and the tree are opaque.** `user_state.open_flow` and `open_tree` hold the objects exactly as the browser
  keeps them, any version field included, and the copy that comes back goes through the browser's own readers
  (`accountItem` in `app.js`: `Routes.OpenFlow.clean`, the open tree's shape check). That is the seam for
  `Routes.OpenFlow.migrate` (`fix/dec2-feedback-bugs`): one line there when both land.
- **The first sign-in carries this browser up.** `State.merge(local, remote)` covers every item: the browser's wins
  where set; hearts, `guide.seen` (the higher version) and prefs are unions; the tree keeps the browser's projects and
  takes the account's marks and pick for the same cards and the union of the titles shown. Only once every upload went
  through are the anonymous copies cleared and the merged copy written back as the account's cache, marked with the uid
  (`account.uid`); a failed upload leaves the browser as it was and the next load tries again. After that the account
  is the source of truth (`merge(…, { cache: true })`: the account wins whole, but for the items still dirty, below).
  Each change goes up about half a second later (`accountChanged`, from `store.set`, the hearts, the ticks and the
  guide). Another uid on the browser, and every sign-out, clear the account's keys and the other personal keys first,
  so a second person never sees the first's.
- **The email limits.** Resend's free plan sends 100 emails a day and 3,000 a month; Supabase sends 100 auth emails an
  hour. A rate answer from GoTrue, or a 5xx (the SMTP sender or GoTrue), shows "We can't send sign-in emails right now.
  Try again in an hour." and logs one `events` row, `signin_email_limit` or `signin_email_send`, with the screen and no
  address (`Auth.emailFailure`; the shape the journey's events already take, no migration). A per-address wait ("after
  42 seconds") keeps its own line.
- **`/api/open` behind the session.** With the flag on it answers 401 `no_session` without the bearer token of a session
  GoTrue knows (`GET /auth/v1/user`, `tree.js` `sessionUser`), takes the address from the session, and counts per user
  id (`open/user/<hash>.json`, `OPEN_QUESTS_USER_CAP`, by default the email cap's value so the room's setting holds)
  beside the day's cap; a failed write gives the person's count back. The limit line says the count is the person's.
  `/api/infer` answers 401 without a session (its own check, so its bundle does not take the atlas; `config.js` is
  bundled now). Off, both are as before.
- **An unsent change is never lost** (the review of the same day). A change is written to a dirty list in the browser
  (`account.dirty`: the item, or `heart:<role id>`) at once, and an item leaves it only when its save answered true and
  it did not change again meanwhile. A load with this account's cache lays this browser's value of every dirty item
  over the account's and sends it; so a change made on bad Wi-Fi survives the next page load. A heart goes through the
  same list with a refreshed token (it used the stored one, which fails quietly once expired, and the next load then
  removed the heart). Sign-out sends what is dirty first, for at most three seconds; with something still unsent it
  keeps the account's copy, its uid mark and the list (every screen is the sign-in, so nothing shows), the same
  person's next sign-in sends it, and another person's sign-in clears it first. Forget and a full clear drop the list.
- **No email step when signed in.** The open flow's steps drop `email` with a session (`Routes.OpenFlow.steps(quests,
  signedIn)`): the step before it reads "Find my projects", the counter says "Step 5 of 5", and the session's address
  is the flow's (the waitlist row, the held tree, the request). Without a session the flow is as before.

**The tables** (`pipeline/sql/2026-12-02_accounts.sql`, additive, safe to run twice): `resumes` and `user_state`
(`open_flow`, `open_tree`, `guide_seen`, `project_steps`, `prefs`), one row per person, `on delete cascade` to
`auth.users`, row-level security for every verb on `user_id = auth.uid()`, nothing for anon, size checks per column.

**Forget** deletes the person's rows in `reads`, `hearts`, `profiles`, `resumes` and `user_state`, then this browser's
copies and the other personal keys; the session stays. It leaves `maps/<uid>/…` in Storage: those are the invited map
users' files (the map and the quest marks), out of this change; the owner deletes them by hand, and `auth.users` too.

**Not done or not checked**: no real GoTrue was called (the tests stub it), so the templates, the `type: "email"`
lookup for a new user's confirmation and the 403 for a spent link are read from GoTrue's source and Supabase's docs,
not seen; the model read's whole-set baseline was not rerun (the change to `web/infer.js` and `web/api/infer.js` adds
the token and the 401 only; prompt, model and validation are untouched); a résumé whose text is over 100,000
characters is kept in the browser and stays dirty, since the table refuses it.

The owner still: applies the migration, pastes the two templates (Authentication → Emails: Magic link and Confirm
signup), turns "Allow new users to sign up" on, signs in once for real, then the one-line flip PR `chore/accounts-on`.

## Influence gets its software reading (`fix/influence-software-field`, 2026-12-02)

The tech refresh of 2026-12-02 (PR #268) made the software field ask for influence: 25% of its US postings, so five
tech fields now ask for it and the taxonomy eval failed coverage on `main` (496 pass, 1 fail).

- **`influence.software`** reads as getting engineers and teams that do not report to you to adopt a design, an API
  or a code standard. Its carriers are `system_architecture` (61% of the 2,150 software postings that ask for
  influence), `apis` (65%) and `code_quality` (52%): the three the postings rank highest by share times lift, beside
  `devops_sdlc`, which the other software entries already lean on. The top sub-skill in those postings is
  negotiation (37%).
- **Checks**: coverage 498 of 498, grounding 1,393 of 1,393, published 1,333 of 1,333.
- **`web/data/graph_tech.json` was edited at `influence.fields` only**, taken from a local `build_graph --roles tech`;
  the role files and `subskills_tech.json` it also rewrote were reverted, since field entries live only in the index
  and a local build is never committed wholesale. The product and MBA indexes carry no software field, so they were
  not rebuilt.
- **The class eval drifted with the same refresh.** Process design crossed the ML engineer's gap line (0.248 to
  0.253), so three classes tagged with it (AI Law and Policy among them, a tag problem) passed PAML, now eleventh for
  `analyst_to_data_engineer`: a known failure with that reason. Language Modeling, which covers the same gap, is now
  tenth for `ml_masters_paper`, so its known failure was dropped. No code changed: the refresh was data only.

## Find jobs remembers what you saw, visited and applied to (`feat/jobs-tracking`, 2026-12-02)

Built on `feat/accounts-for-everyone`, behind `CONFIG.JOBS_TRACK_ENABLED` (off), which does nothing without
`ACCOUNTS_ENABLED` and a session. With either off the screen is as before and no request is made.

- **Three marks, the highest shown.** Seen: the posting's panel was opened. Visited: "Open role" was clicked, on the
  card (a new link, with the flag on) or in the panel; the link opens as it always did and the write goes on its own
  (`keepalive`). After a visit, "Did you apply?" sits beside the link on the card and in the panel; one press marks
  Applied, and Undo takes it back to Visited. The card says the mark in words ("Your mark: Applied" to a screen reader),
  never by colour alone.
- **The key outlives a refresh; the row id does not.** `p<num>` is the index into `graph.json`'s jobs and `m<num>`,
  `t<num>` a counter `build_graph` restarts on each build: of 50,596 postings matched between the files of 2026-11-28
  and 2026-12-02 (same set, employer, title, place and first day), 334 kept their id. The file carries no ATS id
  (`pipeline.scrape` keys on `external_id`, which the graphs drop), so the key is read from the URL (`Jobs.jobKey`): the
  ATS id where the URL holds one (a Greenhouse `gh_jid` or `/jobs/<id>`, an Ashby or Lever UUID, a Workday requisition
  within its tenant, a SmartRecruiters, Amazon or Bank of America number), else the URL with its scheme and host in
  lower case, no `www.`, no fragment, no tracking parameter, the rest sorted, no trailing `/apply` or `/`; hashed to 16
  hex digits (cyrb53's two lanes: no WebCrypto, so the worker and the page agree at once). Over those matched postings
  the raw URL held for 99.03%, the key for 99.90%: the ATS ids mend Bank of America's per-visit `esomprank` suffix (200),
  Workday's added `/apply` (about 140) and a renamed Ashby board (100). What is left is mostly different postings with
  one title, place and day (the match is loose), plus one employer that moved its path (16). The 2026-12-02 file:
  63,227 rows, 58,848 distinct URLs, 58,830 distinct keys (18 URLs that name one posting twice: `www.`, a repeated
  `gh_jid`), no two postings on one key, no row without a URL. A row with an empty URL would get no key, no mark and no
  button. Two rows with one key are one listing (the product and the MBA sets both hold some), and a mark covers both.
- **A folded card.** `Jobs.dedupe` shows one title at one employer in one place once. A mark is on the shown row's key;
  a twin at another URL is another listing. The Not seen and Applied filters run before the fold, so an applied twin
  shows under Applied rather than hidden behind a card that is not.
- **New** is a posting our scrape first saw on or after the day of the person's previous visit (`Jobs.isNew`, the day
  in the browser's time zone). On or after: `first_seen` is a day and scrapes land at any hour, so a posting first seen
  on the day of the visit may have come after it; a day's postings may say New twice, and none is missed. A first visit
  shows nothing New (everything would be, which says nothing). The product set's rows have no `first_seen`, so they
  are never New. The visit is read at the first open of a page load and then this open's time written; later opens of
  that page load keep the day read, so badges do not vanish when the person goes to a role and back.
- **Where the counts are worked out.** The screen holds one page of rows with the worker on, so the filter (`view` in
  the link: All, Not seen, Applied, with Clear filters) and the counts are `Jobs.answer`'s, over every row: the query
  carries `track: { since, view }` and the store holds the marks (`setMarks`, a fourth message, sent whole once per
  screen open and after each change; sent again on a fallback). The count line adds "6 new · 4 applied": New over the
  list as shown, applied as the Applied filter would count it. A mark made on screen changes its card and the panel at
  once and the applied number when the posting is in the list (`openIn`); the list itself is asked again only at the
  next search or filter, so a card does not vanish from Not seen the moment it is opened.
- **"Listings updated 2 Dec."** from the file's `generated`. No next date is promised.
- **Never lost, never a lie.** A change is kept in this browser (`jobs.marks.pending`, with the uid) until its write
  goes through; a failed write keeps it and goes again at the next change or load, and the card keeps showing it. Each
  write names only its column (`seen_at`, `visited_at`, `applied_at`), so a late Seen never takes back a Visited or an
  Applied written in another tab; Undo writes `applied_at` null. **Applied is never lost**, the accounts rule followed
  exactly: the unsent marks are unsent changes like `account.dirty`. Sign-out flushes them with the dirty list for up
  to three seconds; whatever is left keeps its key (`clearLocal`'s keepUnsent path), with its uid, hidden from any other
  uid (it is read only under its own uid, and another uid's sign-in clears it), and goes up at the same uid's next
  sign-in or load (`trackResume`, from `syncAccount`), Find jobs opened or not. Forget stops the writes before it
  deletes and, when the delete fails, puts them back (`trackRestore`), as it does the dirty list.
- **One column per write, said explicitly.** PostgREST's upsert (`POST …?on_conflict=user_id,job_key` with
  `Prefer: resolution=merge-duplicates`) updates, on a conflict, the columns of the payload and no others (PostgREST
  docs, "Tables and Views" → "Upsert", and "Specifying Columns" for `columns=`:
  https://docs.postgrest.org/en/stable/references/api/tables_views.html). Every batch `State.saveMarks` sends has the
  same keys in every row (`user_id`, `job_key`, the one mark column, `updated_at`), and the request also names them in
  `columns=`, so a later batch that mixed keys could not set a column it does not carry to null (PostgREST fills a
  missing key of a bulk payload with null for the columns it inserts). `tests/web/jobs_track.test.mjs` checks the
  `columns=` of each kind. Read from the docs, not seen against the live project: the specs stub PostgREST.
- **Scale, and no row cap.** The marks load once per screen open, a page of 1000 rows at a time (Supabase's
  `max-rows`), up to 50 pages (50,000 marks); writes go in batches of 500. The table has no row cap per person and no
  trigger for one: a row is 16 hex digits and three timestamps (about 100 bytes with the key and its index entry), a
  person marks only what they open or click, and the whole open file is 63,000 postings, so even a person who opened
  every posting would hold about 6 MB; row-level security keeps it their own. The read stops at 50,000.

**The tables** (`pipeline/sql/2026-12-02_jobs_tracking.sql`, additive, safe to run twice): `job_marks` (`user_id`,
`job_key` 16 hex digits, `seen_at`, `visited_at`, `applied_at`; one row per person and posting) and `job_visits` (one
row per person, `last_visit`), `on delete cascade` to `auth.users`, row-level security for every verb on
`user_id = auth.uid()`, nothing for anon. No URL, title or employer is stored. Forget deletes both (`State.TABLES`), but
asks them only with the flag on: before the migration a DELETE on a missing table would fail Forget.

**Not done or not checked**: the key cannot follow a posting whose URL changes in a way no rule reads (the 16 at one
employer above); the ATS id the scraper keeps (`external_id`) would be the better key, but it needs a column through
`build_graph` and `jobs_open` and a refresh; real PostgREST was not called (the specs stub it); Safari and Firefox not
tried.

The migration is applied (2026-12-02, owner: `job_marks` and `job_visits` exist). The owner tries it signed in on a
preview with the flag set in the console, then the one-line flip PR once `ACCOUNTS_ENABLED` is on.

## Explore careers filters by level and shows it on every card (`feat/explore-level-filter`, 2026-12-02)

Why: a Cornell MBA student, five years a data engineer and aiming at finance at associate level, left Explore careers
thinking manager roles were all there was. The owner's decision: visible level boxes, the résumé's levels first, the
choice kept on the account, and the level on every role card.

What level is in the data. A role is not one level. The three sets grade postings on the same eight ids (`associate`,
`mid`, `senior`, `staff`, `group`, `director`, `vp`, `cpo`); the ladders only name them (MBA corporate: Analyst /
associate, Manager, Senior manager, …; MBA bank: Analyst, Associate, Vice President, …; consulting: Analyst, Consultant /
Associate, Senior Consultant / Manager, …; tech engineering: New grad / I, II, Senior, …; tech legal and bank; product:
Associate / APM, Product Manager, …). In the 2026-12-02 data every one of the 64 MBA roles and 7 tech roles has
postings at two or more of the four words below (Treasury: 56 analyst or associate, 116 manager, 7 lead, 31 director
of its 210). Only 4 MBA roles have no lead postings, none lacks another level. The index (`graph_mba.json`,
`graph_tech.json`) carries each role's `by_level` over the year's postings, open and closed (`n`: MBA 68,780, tech
17,360); open postings per level exist only in the per-role files and `jobs_open.json` (14 MB), so Explore does not
fetch them. The product set's `graph.json` holds open postings only, counted in the US. So no data was rebuilt:
`Atlas.index()` and `Atlas.product()` now hand each role its `byLevel` from files the screens already load.

The groups: Find jobs' four (`web/jobs.js` FOUR), the filter's ids and the saved choice. `associate`; `mid` and
`senior`; `staff` and `group`; `director`, `vp`, `cpo`. The words a person reads are the role's own ladder's
(`Levels.ladderWord`), so a bank's Associate never reads as Manager (Find jobs' words put a post-MBA banking associate
under "Manager", the confusion this change is for). The rule: the labels of the group's level ids on the ladder, in
order, cut at " / "; "Vice President" shortened to "VP"; a repeated part dropped; the first two parts joined, or the
first alone when that is over 24 characters (so each word with its share sits on one line of a 390 px card); the first
letter capitalized. A group with no level id on the ladder takes the shared word. What each ladder reads:

| Ladder | associate | mid | staff | director |
|---|---|---|---|---|
| MBA corporate | Analyst / associate | Manager / Senior manager | Lead / principal | Director / VP |
| MBA bank | Analyst | Associate / VP | Lead or principal (shared: no lead id on the ladder) | Director / Principal |
| MBA consulting | Analyst | Consultant / Associate | Engagement Manager | Principal |
| tech engineering | New grad / I | II / Senior | Staff / Lead | Director / VP |
| tech legal | Associate counsel | Counsel / Senior counsel | Lead counsel | Director / Associate GC |
| tech bank | Analyst | Associate / AVP | Executive Director / SVP | Managing Director |
| product | Associate / APM | Product Manager / Senior | Staff / Principal | Director / VP |

A role's ladder is its index `ladder` (`graph*.json` roles.<id>.ladder); a role's postings on another ladder
count under the same group and read in the role's words (Treasury's 68 bank postings read as its corporate words).
The boxes take a ladder's words when every role on the screen shares that ladder: 8 of the 11 MBA fields (all but
Consulting & strategy, Banking & investing and Risk, which mix consulting or bank roles with corporate ones), all 5
tech fields and Product, so 14 of the 17 fields. A mixed screen (those three fields, a search) keeps the shared words on the boxes
(Analyst or associate, Manager, Lead or principal, Director; the tech set's own where every role is tech) and each card
keeps its ladder's words, so the card is never wrong. On Banking & investing the boxes say Manager while the
investment banking card says Associate / VP for the same group: the card names it.

The screens: four checkboxes in a fieldset on `#/field/<id>` and on the launcher's lists (`#/skills`, a field picked or a
search). Every role card there, and the launcher's closest roles, shows the share of its postings at each level
in its ladder's words ("Analyst / associate 23% · Manager / Senior manager 61% · …"), the unchecked levels muted. Shares, not counts: the card's number is
open postings and the MBA and tech level counts are the year's, so counts would not add up to it; the ⓘ says which
postings the shares count. A role with no postings at any checked level is hidden, the note says how many, and the
rest sort by their postings at the checked levels. Nothing checked shows no role and Show all levels; Show all levels
shows whenever a level is unchecked. The card's open count is not re-counted per level (no open counts per level in
the index). Explore's field cards and skill map get no filter: they show no role cards, and a field's count re-counted
by level would mix the product set's open postings with the others' year.

The default, `Levels.defaultLevels`, from the rough read the screens already make (`Atlas.roughFit`: `years` is the
résumé's dated work without internships, `isStudent` its "expected / class of"). With no résumé: all four. A student
(the résumé says so, or About you names a program): Analyst or associate and Manager, whatever the years before the
degree, since an MBA is hired at associate or manager in a company and at associate (`mid`) in a bank. Otherwise by
years, each band widened by half a year each side: under 2 → associate; 2–5 → associate, manager; 5–8 → manager,
lead; 8–12 → manager, lead, director; 12 and up → lead, director (so 1.5 also takes manager, 4.5–5.5 takes all three
of associate, manager, lead, 7.5–8.5 and 11.5–12.5 take both neighbours). The edges are the matcher's (`levelFrom`: mid
from 2, senior from 5; a pivoter is mid from 8) and Find jobs' years (2, 5, 8). A résumé with no dated work: all four.
About you's `stage` is the search stage (looking, targeting, curious), not a career stage, so it is not read. The note
says "Checked to match your résumé." while the default narrows. The student default (groups associate and mid) reads
as Analyst / associate and Manager / Senior manager on a corporate role, Analyst and Associate / VP on a bank role,
and Analyst and Consultant / Associate on a consulting role: the post-MBA associate is checked on all three.

Saved: a change of box is the person's choice from then on, all four included, kept with `Prefs.set("explore.level",
[ids])` (this browser's `account.prefs`; with accounts on and a session, `user_state.prefs`). Behind
`EXPLORE_LEVELS_ENABLED`, on: it changes a screen everyone sees, so turning it off is one line.

## A sign-in lands on Find jobs (`feat/signin-lands-on-jobs`, 2026-12-02)

The owner, after the experience audit of 2026-12-02: an email is all a person gives, and then they see jobs. No
questions follow the sign-in. On top of "Accounts for everyone", behind the same flag:

- `Gate.landing` goes to `Gate.FIRST` (`#/jobs`) when the sign-in has no address to return to; it was `#/home`. The
  link page (`web/signin.js`) reads the same rule. A deep link still returns to its own address, and `#/` with a
  session is still home.
- The sign-in's lead says what the email is for: "Enter your email to see jobs." (`Copy.accounts.over`).
- The code sign-in no longer draws "Explore careers without one →": with every route behind the session that link
  came straight back to the sign-in.

## The experience audit of 2026-12-02: links and words (`feat/audit-integration`, 2026-12-02)

A read-only audit of gradbuddy.dev after a call with a Cornell MBA who only ever found Find jobs, read every Finance
role as a manager's and never learned the site reads a résumé. Its finding: the features exist and the paths to them
do not. The owner's decisions of the same day: the same five sections, named by task, every job and role linked
onward; no question after the sign-in (an email, then jobs); visa strict and a flag; role names by a display map
first, then at the source; the search stage dropped; the freeze on Explore, the role page and the fit screen lifted
for these findings; the sign-in on before the session of 2026-12-07. Built browser-side only.

- **Every job and role leads onward.** A posting's panel links to the fit for its role, a project for it (Projects
  with the role picked) and who to meet at its company. The card links to the fit. A role page's posting count opens
  Browse jobs on the role, and its rail links to Who to meet and a project. The fit screen's waitlist box became a
  link into Projects. Each onward link sends one cta click (`job_fit`, `job_project`, `job_people`, `role_jobs`) with
  the role and no text; the jobs-first decision is read from these.
- **Visa is strict, and a flag.** Cards and the panel say "Sponsors a visa", "Does not sponsor", or nothing when the
  posting is silent. The quick filter stays "Says it sponsors a visa"; at 0 it says "0 say they sponsor a visa" in
  words. "Doesn't rule out a visa" stays a rail value only, never the quick path or a default.
- **Sections named by task:** Browse jobs · Recommended for you · Projects · Who to meet · Classes ("Jobs" and "For
  you" on a narrow bar). Routes are unchanged. Feedback and Show me around are footer links only. The phone's section
  row wraps and never scrolls sideways.
- **"Where are you in your search?" dropped.** About you asks the program and the fields. `events.stage` and
  `waitlist.stage` stay as columns and are always null. An old profile's stage is read by nothing and dropped at the
  next save. A funnel grouped by stage loses that dimension from today.
- Browse jobs fits a 390 px phone again: the one-column grid track is `minmax(0,1fr)`, because a plain `1fr` grew to
  its widest card or the Sort row (back from 2026-11-06). Checked with the worker off and on.
- Classes no longer says dates that have passed: a campus entry's window goes after `pre_enrollment.closes`, its
  roster line after `roster_updates_closes` (new).
- Who to meet links to the field's event prep screen, which no screen linked to.

## Recommended for you keeps its name (`feat/audit-integration`, 2026-12-02)

`#/skills` leads with the résumé, full width, and says what it does: "Roles and jobs that fit your résumé". With a
résumé: the person's level as four chips (Find jobs' words), guessed from the program or the résumé (a student or
under three years reads as Analyst or associate, anyone else Manager; a lead or a director is only ever a pick), one
tap to change it, kept as `you.level`. Then up to ten roles from the rough read in two groups: "Closest to your
background" (the fields of the roles the résumé held, at most five) and "A step away" (other fields, at most three a
field), never a role with no postings at the level, each with its band at that level and its open postings at that
level. Then the ten open postings that fit best at the level (Find jobs' search and Fit order, worker off or on) and
a link to all of them. Every role by field stays below; the level boxes of "Explore careers filters by level" start
at `you.level` and stay a per-screen override (`prefs["explore.level"]`). `you.level` and `you.aim` (up to three role
ids; no control yet) travel with the account (`State.cleanYou`); `defaultLevel()` reads `you.level` first. Find jobs'
Fit order puts a posting two level words above the person's after every other one. No question is required and no
visa question is asked. The matcher (`web/match.js`, `Atlas.roughFit`, the bands) is untouched; `node evals/run.mjs`
has one failing sample on `main` already (`pivot_phd_hci`, show-through), from the refreshes' data.

## Role names on screen (`feat/audit-integration`, 2026-12-02)

The MBA role set names roles with a level word ("FP&A Manager", "Investment Banking Associate"), and students below
that level read them as not for them. `Atlas.ROLE_NAMES_MBA` (`web/atlas.js`) gives 47 of the 64 MBA roles their
function as a name ("FP&A", "Treasury", "Investment Banking"). A name that is the job's title at every level stays
(Product Manager, Chief of Staff, Recruiter; Sales Manager, which has no entry grade). Names are Title Case like every
role name. "General Marketing" and "Corporate Finance", not "Marketing" and "Finance", which are field names. Applied
once in `Atlas.index()` in the browser only (`displayNames`); the source label stays as `label0`, and ids never
change. Node (the site's functions, the apprentice scripts, the evals) keeps the source label, so the project
writer's cards, the saved skill tree and `standards.json` still say "FP&A Manager" until the source rename. Every
role search matches `label0`. Who to meet's LinkedIn searches quote `label0`, the title people hold. Four templates
were reworded so a function name reads ("You have {role} experience", "to get {aRole} job").

## Level tags that contradicted a title (`feat/mba-levels-and-names`, 2026-12-02)

The experience audit of 2026-12-02 saw "Associate / Assistant Vice President" tagged Director and "Senior Associate,
Strategic Finance" tagged Manager. A read of every MBA posting's level against its title found the first kind of
error in a few families; the rules now read them (`pipeline/roles_mba.py`), labelled first in `evals/titles_mba.json`
(set `levels-2026-12-02`, 22 rows; two older iCapital rows relabelled with the reason in their note):

- **Firms on bank grades with no bank category** (`BANK_GRADE_FIRMS`: iCapital, Cross River Bank) read on the bank
  ladder: "Associate / Assistant Vice President" is mid there, "Vice President" senior, "SVP" director. An insurer's or
  a company's AVP stays director on the corporate ladder (New York Life, Synchrony, L'Oréal: an officer grade). The
  exported rules carry the firms in `ladders.bank.applies.companies`, which both JavaScript readers now read
  (`web/match.js`, `evals/roles_mba.mjs`) instead of `banks` (still the corp_dev rule's list).
- **A chief's office is not a chief officer**: "Chief Data Office", "Office of the Chief Data Officer", "Chief
  Accounting Office" name a team (`CHIEF`: office, not officer, within four words). The corporate ladder no longer
  reads "Chief of Staff" as a chief officer (the bank ladder already did not), and the phrase is taken out inside a
  title too ("Associate Director, Chief of Staff – People" is group), so its "staff" is never a staff grade; a bare
  chief of staff stays mid.
- **"Partner Card" and "Strategic Partner Group"** are a product and a team, not a partner grade, on the bank ladder.
- **"Associate Finance Director"** is an associate director (group) like "Associate Director, Finance"; **"Associate
  VP"** is director like the spelled-out AVP; **Boeing's "Experienced" analyst or specialist** is the grade below
  Senior, a senior analyst's grade (mid).

What moved: 170 of 121,818 processed postings, 125 of the 68,780 US ones (78 open) in 37 roles, 50 of them from the
corporate to the bank ladder; most from director, VP or chief officer down (20 iCapital AVPs director → mid, 16
associate directors director → group, 40 chief-of-staff or office titles off chief officer). No posting changed role;
no entry mark changed (the index's entry counts per ladder move with the 50 that changed ladder). The committed data was patched, not rebuilt from a scrape: the levels and ladders of the 170 in
`data/processed/jobs_mba.json.gz` from the new rules (the entry mark read again with the posting's text from the
2026-11-29 backlog snapshot and the product scrape's of 2026-11-30; the four postings neither holds, three of them
closed US ones, keep theirs), then
`pipeline.build_graph --roles mba` on that file with the UTC clock and the build's own date (2026-11-30), which
reproduces the committed files exactly before the change, and `pipeline.jobs_open` (71 open rows change level). The
index's per-skill level shares and seniority move with the postings (the chief officer level fell under the 20
postings the seniority axis needs). Left for the next MBA refresh: 17 example sentences in
`data/processed/evidence_mba.json` are filed under the level group of their posting's old level (extraction files
them; a refresh re-extracts).

Not a rule error, left as it is: a corporate Senior Associate or Senior Analyst is `mid`, the grade the labels gave it
(two to five years, the same grade as a bank Associate); the corporate ladder calls `mid` "Manager" and Find jobs folds
`mid` into "Manager", so the card still says Manager. 1,604 US postings on the corporate ladder at `mid` are senior
analyst or associate titles. That is the word, recorded with the bank-ladder item under Later.

## Role names at the source (`feat/mba-levels-and-names`, 2026-12-02)

The display map of "Role names on screen" moved into the data: `FAMILY_LABELS` (`pipeline/roles_mba.py`) carries
the 47 function names the map had, unchanged (the owner's read of the 64 names, which the Later item asked for
first, had not happened; the judgment calls are the same: Strategy, Operations, Growth, Corporate Finance, General
Marketing, Investment Management, Enterprise Risk; Sales Manager and Asset Manager kept). The old labels became
`FAMILY_TITLES`, the title people hold, exported as `title` on the role in `graph_mba.json` (`roles.<id>.title`) and
`roles_mba.json` (`families[].title`) where it differs from the name; ids never change. `Atlas.index()` keeps it as
`label0` (else the label), so every role search still finds "Treasury Manager" and Who to meet's LinkedIn searches
still quote it. `Atlas.ROLE_NAMES_MBA`, `Atlas.roleName` and the factory's `displayNames` are gone: Node (the
site's functions, the project writer's prompt, the apprentice scripts, the evals) now reads the same names as the
browser.

What followed: `web/data/graph_mba.json` (47 labels, 47 titles), the 47 role files of the renamed roles (their
`label`), `roles_mba.json`, `jobs_open.json` (`role_labels` only), `pipeline/standards.json` (29 MBA roles' `label`,
no `date_read` moved: no page was re-read) and `web/data/standards.json`, `web/data/game_passages.json` (46 labels in
its roles line, patched: a rerun of `pipeline.game_passages` would draw from today's postings), the class eval's
baseline (labels only). No taxonomy file changed, so `catalog_tags` did not run. Not regenerated: the project
writer's baseline (its saved answers cover 12 of 51 cases with or without this change, so `--reuse` cannot rescore
the MBA cases; the next paid run sends the new names) and `extraction_baseline_mba.md` (from 2026-11-07, labels
included; the next `role_coverage --roles mba` writes the new ones with a month of data).

## A refresh's editorial failure stays off other pull requests (`chore/ci-editorial-scope`, 2026-12-02)

Over the 400 CI runs since 2026-10-31, 39 failed and three were a pull request's own tests. The repeating cause: a
refresh merges with editorial checks failing (the rule of 2026-11-29), its token's merge starts no CI on `main`, and
the failure first shows on the next unrelated pull request, then on every one until the fix (2026-11-30, 2026-12-02).

- `evals/editorial_ci.sh` wraps the two editorial steps of `ci.yml`. On `main` the eval's exit code stands. On a pull
  request a failing eval is run again on the base branch: passing there, the pull request broke it and fails;
  failing there too, it is a warning and the step passes. A path filter was the other choice and was dropped: the
  class picker eval runs the web code, so most pull requests would still have been held.
- Each refresh workflow starts `ci.yml` on `main` after its merge (`workflow_dispatch`, `actions: write`), so `main`
  is red at the refresh, not at the next pull request.
- Not changed: the CI run GitHub opens on a `data/` pull request made by the workflow's token ends as failed with no
  jobs once the job merges it (15 of the 39). It runs nothing; a filter in `ci.yml` cannot reach it.
- A pull request that adds a second editorial failure while its base has one of the same eval passes with the
  warning: the comparison is per eval, not per line.

## The audit's polish (`fix/audit-polish`, 2026-12-02)

Seven small findings of the experience audit (18, 20 to 23, 16, 25), each the smallest change that resolves it.
- Tips on a phone (`web/guide.js`): the sheet scrolls the page only as far as shows the target whole above it, and not
  at all when the target is already there; a target taller than the room above the sheet starts at the top. The
  first view (the heading, the first content) stays. The home tip on the cards stays (its words are the home
  thread's); a run still opens on a first visit to each screen.
- The rail's "Your fit · <file>" shows the file name as the person named it, broken anywhere so it stays in the rail.
- One privacy line for a box that reads a file (`READ_HERE` in `web/copy.js`): Explore's résumé box and the fit
  screen's posting box both say a résumé's text is the only thing that leaves the browser; the accounts table has its
  own for both.
- Find jobs' count says "N more are copies of a job listed here" for the repeats it folds.
- Who to meet's level rows show one title each; the other titles fold under "N more titles". The LinkedIn searches are
  unchanged (they quote `label0`).
- The role page opens its first area; the rest start closed (the owner's 2026-11-01 rule was every area closed).
- The Projects home card: "Find portfolio projects that build the skills your target roles ask for. Share what you
  ship to get referrals." (the open flow's words, "find projects").

## Classes for Ithaca: a campus read and Johnson's roster behind a switch (`feat/ithaca-classes`, 2026-12-02)

The audit of 2026-12-02 found that a `cornell.edu` MBA in Ithaca is shown Cornell Tech's roster as if it were theirs:
the door's flag (`cornell`) named one campus, and a flagged visitor had no "change campus". Decisions:

1. **Ithaca is a campus entry, not a flag.** `cornell.edu` is both campuses, so the email cannot tell them apart. The
   Ithaca entry of `web/data/sp27_campus.json` carries the `cornell` flag; `Catalog.campusFor` keeps the stored campus
   when it is one of the flag's, else the flag's first campus with a roster (Cornell Tech). No question is asked: a
   Cornell address still opens on Cornell Tech, and "change campus" now shows whenever the person has two campuses to
   pick from (`Catalog.campusChoices`; never IE's for a Cornell address). The door and the gate are unchanged.
2. **A campus with no roster says so and offers the ones that are here.** Ithaca's picker: "We have Cornell Tech's
   Spring 2027 classes. Ithaca's are not here yet." and a button, "See Cornell Tech's classes anyway"
   (`Catalog.otherRosters`). The look lasts the page's life and is never stored as the person's campus; the roster
   then carries "These are Cornell Tech's classes, not Ithaca's." with "Back to Ithaca". The rail says "Ithaca's
   Spring 2027 classes are not here yet." instead of listing Cornell Tech's classes. A professor opened from a look
   reads the campus looked at.
3. **A real source existed, so the roster is built.** The research folder's re-scrape (`rescrape_sp27.py`) keeps every
   Spring 2027 class of every location: `raw_roster_api/snapshots/<date>/subjects/*.json`, the public roster API's
   answers, newest 2026-11-15. `pipeline.catalog_export --campus ithaca` reads the newest snapshot and keeps Johnson's
   graduate classes (career `GM`) with a section at the Ithaca location (`ITH`), and those sections only: 103 classes
   (NBA 78, MGMT 8, NRE 6, NACCT 4, NMI 4, NCC 3), 159 sections, 114 instructor rows. Roster facts only: no professor
   profiles, no prior terms, no grading breakdown, no syllabus digest. Eligibility reads the roster's "Enrollment limited
   to" notes: no restriction listed when any Ithaca section has none (86), else `limited_see_roster_note` with the
   roster's words (17). `node pipeline/catalog_tags.mjs ithaca` read the tags: 89 of 103 classes name a skill, median 3.
   The scope (Johnson's own classes, not the cross-college electives an MBA can take) is the first cut; the owner can
   widen it.
4. **The roster ships behind a switch.** `ITHACA_ROSTER_ENABLED` in `web/config.js`, off; the entry names it
   (`catalog_enabled_by`), and `Catalog.campuses()` lists the entry with `catalog: false` while it is off. So today the
   campus read is live and Ithaca reads as a campus with no roster. Not done for Ithaca: band thresholds of its own (it
   uses Cornell Tech's 0.270 and 0.083, noted in the entry), pre-enrollment dates (none read), `field_subjects` (no
   tie-break), an Ithaca counterpart of `evals/run_classes.mjs`, and "Faculty on campus" (Networking reads the flag's
   roster, Cornell Tech's).
5. **`pipeline/catalog_tags.mjs` takes a campus** and with none reads every campus whose local file the export wrote,
   writing `<campus>_tags.json`. The neutral home card title joins three campus names with commas.

Checks: `npm test` 752 (751 pass, 1 skipped: the live tag read needs the local Cornell Tech file); `pytest
tests/python/test_catalog_export.py` 5 pass; `node evals/copy.mjs --baseline` zero offenders (copy.js 1,755 strings,
the campus file 218); `node evals/run_classes.mjs` passes (Cornell Tech, unchanged); UI: `classes.spec.mjs` and
`first_paint.spec.mjs` 42 pass, the new `classes_campus.spec.mjs` 10 pass (both viewports).

## Sectors in Who to meet's Company box (`feat/network-sectors`, 2026-12-02)

The experience audit's finance-pivot MBA typed "fintech" in the Company box and found nothing: the box listed company
names only. The shipped role files already carry what an employer is on every posting: `sector` (the Fortune list's,
or the registry's approximate one for a startup), `industry` (the Fortune industry, or the startup's investor verticals,
"Fintech;Growth") and, for an MBA employer, `category` ("Investment banking", "Strategy consulting"). So the change is
in the browser alone; no pipeline file and no data file changed.

- `Network.SECTORS`: 21 sectors, each a rule over those three fields and the words that find it ("bank", "pe",
  "healthcare", "cpg"); the names are `Copy.network.sectors`. Fintech is a Fintech or Crypto industry, Financial Data
  Services (Visa, Fiserv, PayPal), or a startup the registry put in Financials. Banking is the two bank categories and
  the Commercial Banks industry; Consulting the three consulting and accounting categories; the broad ones (Financial
  services, Technology, Health care…) are the registry's sectors. A company can be in several.
- `Network.sectorsOf(C)`: the sectors with an employer that has an open posting of the role, most companies first.
  `targetsOf(type, C, sector)` adds one Pick option per sector ("Fintech", hint "13 companies hiring this role") and,
  with a sector, lists that sector's companies alone. Faculty has none.
- `Pick` options take `group: true`: such an option is not in the list until something is typed, is found only when
  each typed word starts a word of its label or alias (two letters at least: "pe" finds Private equity, "f" finds no
  sector), and comes first. A company name finds the company as before.
- Picked, a sector shows one line under the box ("Fintech: 13 companies hiring Strategic Finance."), its first eight
  companies as buttons (the one prepped pressed; "N more in the Company box"), and "Show all companies". The prep card
  stays on one company, the sector's first until another is picked. The link keeps it (`sector=fintech`). Nothing
  else on the screen changes: "Who to look for" still lists the role's top five employers, and the LinkedIn searches
  still quote the role's title (`label0`).
- A word that finds no company and no sector says so and names a few sectors to try. The placeholder reads "Type a
  company or a sector".

Judgment calls: the startup sector is the registry's (`pipeline/merge_registry.py` maps investor verticals and a
description), so it is approximate (100ms, a health care startup, is in Media, telecom and hospitality); every
Financials startup counts as a fintech. Browse jobs keeps its own sector filter on the registry's sectors; it does
not take these groups.

## Roles you're aiming for, one role search, the level carried (`feat/aim-and-role-search`, 2026-12-02)

Three items of the experience audit's list (findings 13 and 10, and the level event). Browser-side, plus one
migration not applied.

- **Roles you're aiming for.** Recommended for you, with a résumé on file, has an optional box under the level chips:
  a role search, chips with ×, three at most (`State.AIM_MAX`), kept as `you.aim` (so it goes with the account). A
  change draws the roles again; an aimed role comes first in its group and says "You're aiming for this". Nothing asks
  for it. No box without a résumé, since the recommendations need one.
- **One role search** (`web/rolesearch.js`): the box on Recommended for you, the open flow's roles step and the start
  screen's first step (which had no arrow keys). The combobox pattern: ↓ ↑ move the mark and wrap, Enter adds the
  marked role, Escape empties the box, the box names the marked option; an option that cannot be added (another field
  on the start screen) is `aria-disabled`, says why and is skipped. Options are the listbox's rows, not buttons. The
  order by name is the open flow's of before (`Routes.OpenFlow.hits` is now its by-name part), the old name (`label0`)
  and the field included.
- **A role by its postings' titles.** No shipped file but Find jobs' `jobs_open.json` holds the posting titles per
  role (the index has none; the per-role graph files do, one file a role). So the search asks Find jobs' store, through
  the same client and worker, a new `titles` message: per role, the postings whose title holds every typed word and the
  title most of them carry (`Jobs.titleIndex`, `Jobs.titleCounts`). It asks only when the names leave places among the
  six, so a name typed never loads the file, and a role needs three postings to be offered. "financial analyst" finds
  Corporate Finance (601 postings) and FP&A (56), each with "postings say “…”". The first time the open flow asks,
  the browser loads the 14 MB postings file (on the page while `JOBS_WORKER_ENABLED` is off); Recommended for you
  loads it anyway. No pipeline step or data file changed.
- **The role page's count opens Browse jobs at its level** (`Levels.wordOfStep`, `Network.jobsHref(C, level)`): entry
  is Analyst or associate; mid and senior are Manager (Find jobs' mid holds senior, so the link shows a little more
  than the senior step); lead spans two words and the filter holds one, so lead and All carry no level. The ids match
  on every ladder, so a bank's Associate step opens at Manager, the word Find jobs already files it under: the
  bank-ladder item below is unchanged, and so is the filter.
- **`level_set`.** A level chip on Recommended for you sends `level_set` with the level in a new `events.level`
  column (the four words). The name check has been a shape since 2026-11-05 and `level_set` fits it; what the event
  lacked was the column, so `pipeline/sql/2026-12-02_level_event.sql` adds it (additive, not applied). The event waits
  behind `CONFIG.LEVEL_EVENT_ENABLED` (off), in `app.js` and in `Capture` alike; with it on, About's privacy line adds
  that the count carries the level.
## The job in hand (`feat/job-in-hand`, 2026-12-02)

The audit's findings 1 (the M part) and 14: a job's links passed only its role, and home did not know what the person
had. Browser-side only; no model call, nothing new sent anywhere, `web/match.js` untouched.

- **A link carries the posting by reference.** `Jobs.onward` adds `job=<row id>&key=<jobKey>` to the fit and the project
  links (who to meet stays the role's); never the title, employer or text. The id is quick and moves at every build;
  the key ("Find jobs remembers") outlives one. `Jobs.findRow` takes the id when its key agrees, else the key, else
  nothing, so a stale link never shows another posting. The store answers a fifth message, `find`; the screen loads
  the postings file as Browse jobs does (already loaded for a person who came from it).
- **The fit screen, with a job:** a box over the read says "Your fit for this job", the title, employer and place, the
  person's mark when Browse jobs read the marks this page load, "This job asks for M skills of this role; N are on your
  résumé", a link back to the posting's panel in Browse jobs and one to the role's own read. The job's skills that are
  this role's (credentials out) come first in both lists, tagged "this job asks for it", as a pasted posting's do, and
  replace the paste box while the job is shown. The band and the counts stay the role's: the band is calibrated on
  the role, and a fit on one posting would need a matcher change and its eval. A job that names none of the role's
  skills reads as the role, said in one line. A posting today's file does not hold, or one of another role, is one
  notice and the screen is the role's. The level is not set from the posting's (judgment call: the level select stays
  the person's, shared with other screens). The fit's project button carries the job on.
- **The project flow:** the role is picked as before; the job is kept apart (`open.job`, this browser, cleared at
  sign-out, never in `open.flow` and so never synced or sent to `/api/open`) and the first question says "For this job:
  <title> at <employer>", with the way back and "Not for this job". A role link without a job forgets it, as does
  dropping its role. Nothing the writer reads changed: there is no company question in the flow, and the map's
  `company` is null for a self-serve map; filling either would change the request or the projects page (Later).
- **Home:** "What you have so far" over the cards, once anything is kept: the résumé (on file, or "None yet" with the
  way to add it), with the marks on the jobs applied to and opened ("1 applied · 2 opened, not applied", to the
  Applied view), the saved roles (the hearts; one goes to its role, more to About you), the project picked or the
  projects found. Nothing kept: home as before. The marks line is drawn only with `JOBS_TRACK_ENABLED`, accounts and a
  session; home reads the marks without reading or writing the visit, so New on Browse jobs still counts from the
  last time Browse jobs was open. No durations, no required question.
- "Your fit for this role →" on the panel is now "Your fit for this job →".

Not done: the job's text to the writer (Later). The home block's project line has no spec (the open tree's stored
shape is long to fake).

## The portfolio flow for any field (`feat/portfolio-any-field`, 2026-12-02)

The audit's finding on portfolio guidance for finance and other non-tech fields (a Cornell MBA moving within finance,
at associate level): "How technical do you feel?" offered four coding answers, and the share step and the project's
Share part spoke of public links, portfolio sites and GitHub. Browser-side only; no model call; the writer
(`web/quests.js`, `web/api/*.js`, `web/data/build_kit.json`) untouched, so `/api/open` gets the same answers in the
same shape and values.

- **Which fields.** `Routes.OpenFlow.codeField(kit, field)`: a field is a code field when a kit kind marked `code`
  serves it (software, data and AI, security, analytics, product). Every other field (finance, banking, consulting,
  marketing, operations, sales, people, risk, supply chain, impact, design, legal) gets the files wording. Read from
  the kit, not a list of fields in code. No field yet: the wording of before.
- **The tech step** asks "Do you use code in your work?", with "<role> hiring asks to see work like <two artifacts>"
  from the role's shows (`Preview.work`: the first artifact of each show, build before foundation, none with a
  duration; the first picked role that has a standards entry), and the same four values in other words ("No, I don't
  code" … "I write code, such as Python or SQL"). Code roles keep "How technical do you feel?".
- **The share step** opens with a line that work like <the first artifact> can also go out as a file: a PDF or a short
  deck, a LinkedIn feature, a coffee chat. The taps stay the kit's places; "Do you have a personal website?" is marked
  optional. No figure, no source, no duration.
- **The project's Share part, the guide and the brief** take `files` (`ProjectGuide.wordsFor`): "Give it one link that
  opens without a sign-in, or save it as a PDF you can send", the no-site lines, the five checks and the brief's last
  coaching rule said for a PDF.
- **The example shelf:** a picked field with no examples of its own (finance has none) shows those of fields of its
  kind first, so a finance visitor no longer sees a Python notebook first.
- Judgment calls: the four tech values keep their meaning (comfort with code), so an Excel modeller answers "No, I
  don't code" rather than being mapped onto a code value the writer would misread. The tech step stays required, as
  before. "Start a side project" (`#/map/start`, `QUESTS_ENABLED` off) still draws the code wording: the shared steps
  take the words as an argument, and that screen passes none.
- Checks: `npm test`; `node evals/copy.mjs --baseline`; `node evals/quests.mjs --reuse` (loads none of the changed
  files); the open flow's specs and `tests/ui/open_any_field.spec.mjs` (FP&A and Product Manager walked, the same
  request asserted).

## Jobs first, behind its flag (`feat/jobs-first`, 2026-12-02)

The audit's direction (a job or role page that holds fit, project and people; three items in the top bar), started
before the two weeks of onward-link clicks at the owner's word, so it ships behind `CONFIG.JOBS_FIRST_ENABLED`, off.
Off, every screen, link and spec is as before: `#/job/…` parses as home, the bar has its five sections, the cards and
the panel are unchanged. Browser-side only; `web/match.js` untouched, no model call, no migration.

With the flag on:
- **A job's own page**, `#/job/<id>?key=<jobKey>` (`Jobs.pageHref`; found as the fit screen finds a carried job,
  `Jobs.jobRef` and the store's `find`). It holds the panel's parts (the facts, the strict visa flag, the way to apply,
  the skills by kind, now shared helpers `postingFacts`, `postingKinds`, `visaTagOf`), a link to the role page, and
  the block of three ways onward. A posting today's file does not hold is one line and the way to Browse jobs. The
  card's "Your fit →" becomes "See everything for this job →" (judgment call: one link on a card); the panel puts it
  first among its ways onward. Its click is cta `job_page`; the page sends the screen event `job` (a name the table's
  shape check takes).
- **The block** (`nextBlock`), the same on the job page and the role page: **Your fit** (computeFit's read of the role,
  the band; on a job page the job's skills of this role split as the fit screen's columns read them,
  `Routes.JobsFirst.split`, and "See your whole fit for this job" carrying the job; with no résumé, the way to add one
  and back), **A project** ("Find projects for this job", the open flow carrying the job), **Who to meet**
  (Networking's own searches, `Network.where`: the job's company's hiring managers and recruiters, and alumni with a
  campus flag; on a role page the three biggest employers' hiring managers; "Plan what to say" opens Networking on the
  role and the company). Clicks are `job_fit`, `job_project`, `job_people` on a job page and `role_fit`,
  `role_project`, `role_people` on a role page. The role rail drops its Who to meet and project links (the block holds
  them) and keeps classes and the course check. On the job page the skills list greens what Your fit counts, so the
  two parts agree (the panel keeps the rough read).
- **The top bar has three items:** Browse jobs, Recommended for you, Classes (only for an address that opens a
  roster, as before: two otherwise). Projects and Who to meet keep their home cards and routes; the bar marks no
  section on them. The footer is unchanged; the guide has no tips on the bar, and home's run with three items.

Decided when it is turned on: whether the card keeps "Your fit →" beside the page link; whether Projects and Who to
meet leave the home cards too; whether the fit screen's own block of a carried job becomes the job page; tips for the
job page (none yet: `Guide` has no `job` screen).
## Sample jobs in the project builder (`feat/project-sample-jobs`, 2026-12-02)

The owner's decision: the Projects flow's roles step is picked by clicking, and its search box is for jobs, not roles.
A role is a field chip, then its role chips (the one-field rule, its errors and the cap of four as before). Once a role
is picked, "Sample jobs (optional)" searches the open postings of the picked roles by title or company: Browse jobs'
own search (`web/jobs.js` through `Jobs.client`, the worker flag on or off), asked one picked role at a time so the
scoping is the role filter's, grouped by role with more than one. Words that start a company's name add the row "Any
job at <Company> in these roles (n)", which picks that company's newest postings in the roles. Three at most, shown
under "We write your projects for", each with Remove. A role removed takes its jobs. Browse jobs' "A project for this
job" now carries the posting (`#/map?role=<id>&job=<id>`): it arrives picked when the postings say it is open and of
a picked role; any other id is left out without a word. The paste box moved from the résumé step to under the search
("Can't find it? Paste a posting"), the fallback for a job the file does not have.

Why the job's text is made, not read: `jobs_open.json` holds no posting's own words, only its title, employer, role,
place, level, years and the skills it asks for. `Jobs.jobText` writes those as lines; `Jobs.combinePosting` joins the
jobs and the pasted text with a line between them and shares the 20,000 characters evenly, so three jobs and a pasted
posting all fit. That one text is the `posting` it was before: the tree grounds on it (the skills it names become the
posting's gaps) and `/api/open` takes it. New: the writer reads it too. `/api/open` takes `jobs: [{ title, company,
role }]` (`Quests.checkJobs`: three at most, each role one of the request's, any other shape 400 `bad_jobs`) and passes
the jobs and the posting to `write`; the person block gets `<jobs>` and `<posting>` only when there are any (a request
without them is the same bytes), with the instruction inside the block as the standards' is; the prompt asks that
why_role speak to the job a project fits, and why_role gains `posting_quote` in the schema, checked against the combined
text and dropped when the text does not hold it. `/api/quests` (signed in) sends no posting, so no quote stays there.

Kept: the picks are posting ids in `open.flow` (`jobs`), never text, read again against the postings on the roles step
and at "Find my projects"; an id that no longer names an open posting of a picked role goes, with one line. The held
tree keeps `{ id, title, company, role }` per job (the request a rewrite sends again) and `pasted`, the paste box's own
text, so "Change answers" shows the box as typed. The side-project flow (`flowOf`) drops `jobs` as it drops the
posting. The postings file loads when the jobs box is first used or when there are picks to read, not before.

The writer eval gains one sample-jobs case per sample résumé (the first role, the builder's answers, two open postings
of the role by lowest number, two employers): 59 cases.

## Jobs first is on (`feat/jobs-first-on`, 2026-12-03)

The owner turned `JOBS_FIRST_ENABLED` on without waiting for the two weeks of onward-link clicks the section above
planned. The top bar holds three items: Browse jobs, Recommended for you, and Classes for an address that opens a
roster (two otherwise); a screen of Projects or Who to meet marks no item. A card links to the job's own page in place
of its "Your fit →"; the panel puts that page first; the role page holds the block of three and its rail drops Who to
meet and the project link.

Left undecided, so it stays as built: home keeps the Projects and Who to meet cards; the card has one link (no "Your
fit →" beside the page link); the guide has no tips for the job page; the fit screen keeps its own box for a carried
job (it does not become the job page).

The specs written for the flag off now assert the shipped state, and each flag-off path keeps one case with the flag
set off in the page (`setFlags` in `tests/ui/fixtures.mjs`, or the spec's own init script): the bar's five sections and the Networking
mark (`chrome.spec`, `phone.spec`), the door passed from the bar's Who to meet (`door.spec`), Build skills in the bar
(`map.spec`), the card's fit link, the panel from the fit and the role rail's two links (`jobs_first.spec`); the
open flow as shipped is reached from home's Projects card (`open_tree.spec`). Found while turning it on: on a phone with a résumé, the role page's block draws again with the
fit read and pushed the level control under the guide's sheet; a quiet redraw now scrolls when the new target sits
under the sheet (`web/guide.js`). `fit.spec`'s file-name case read the computed style once and could catch the rail's
first draw as it was replaced (with the flag off too); it now retries. Checks: `npm test`; the whole UI suite.

## The Urbee session's defects (`fix/urbee-session-defects`, 2026-12-03)

Sections 2 and 4 of the session's findings (`2026-12-03_urbee_session_findings.md`, in the research folder), the
small ones only; the redesign the report asks for is another thread's.

- **Who to meet keeps the company (D1).** A tab change set the target to nothing, so the first employer took its
  place: a person who came from a Netflix job read Amazon. The screen now keeps the company and the professor picked
  last: the company holds across the four employer tabs and comes back after Faculty on campus, the professor comes
  back with that tab, and another role starts both over. They are kept in the screen, not in the address: the address
  still says the one target on show.
- **Back and Forward come back to where the person was (D2).** `page()` starts every draw at the top. `route()` now
  stamps each history entry once (`history.state.sk`), keeps the window's scroll per stamp, and puts it back when the
  screen has drawn, on Browse jobs, a field page and a role page. An entry met for the first time starts at the top,
  and so does a reloaded page (the positions are not stored). The screens write their state with
  `replaceState(null, …)`; a wrapper keeps the stamp through that. The browser's own restoration is off (`manual`):
  it ran before the screen had drawn.
- **Copy.** The door's "Inside:" sentence names projects first (the owner's words, so `OWNER_WORDS` in
  `evals/copy_lib.mjs` holds the new text). The tab's title is "GradBuddy", and a screen's is "Browse jobs ·
  GradBuddy". On Browse jobs the quick filter says "Sponsors", the three chips follow the label "Quick filters:", and
  the count line no longer says how many postings are copies of one listed (the lead still counts them, so the count
  can be under the lead's number with nothing saying why).
- **The sample-jobs list (D5) did not reproduce.** At 1440 and 1024 px, with Product Manager picked and "Disney"
  typed, the list shows its five hits whole (it never holds more, so it has no scroll of its own), the wheel scrolls
  the page over it and the arrow keys reach every hit. Nothing changed. What the recording may show: the list opens
  under the fold (its last rows sit below a 900 px window until the page is scrolled).

Checks: `npm test`; `node evals/copy.mjs --baseline`; the whole UI suite (`network.spec`: the company through the
tabs; `jobs.spec`: the scroll on Back and Forward, the label, the chip, the count line and the title). Seven cases of
`classes.spec`, `games.spec` and `guide.spec` failed in the whole run and passed with their files run alone.

## The guided front door (`feat/front-door`, 2026-12-04)

The redesign the Urbee session asked for (sections 3 to 5 and 8 of its findings), built in the order of the spec
the owner and Cowork wrote on 2026-12-03. Three flags in `web/config.js`, each turned on in its own one-line pull
request: `FRONT_DOOR_ENABLED` (the door, the three questions, the wait, the new home, the gate, the robot, the color
roles), `SIDE_MENU_ENABLED` (the side menu; needs the first) and `ASK_ENABLED` (the button, the panel and
`/api/ask`). With all three off every screen is as before. While the branch was built the first two were on in the
file so that previews showed the new experience; the shared UI fixture serves the three off to every older spec
(`FRONT_FLAGS=file` shows them the file), and the front specs turn them on with `setFlags`.

### Step 1: three questions, a company target and the wait

- The intake runs on the open flow's own state and addresses. Question 1 is the role (the role search, chips for
  common roles) and an optional company: a type-ahead over the companies with open postings for the role, kept as
  `flow.company`. Its newest postings join the sample jobs the writer already takes. Question 2 is the resume: a
  file, or typed lines that reach the writer's floor of 80 characters. Question 3 is how technical, with the email.
- Tools and where to share are no longer asked first. "Tune these projects" asks them after the first set.
- The wait's three lines turn Done on the resume read, the request sent and the answer arrived. A failed write is
  one sentence and Try again.
- `web/quests.js` and the writer's prompt are untouched, so the writer's eval was not owed.
- The strings this build shows say "resume" and "practice" (the owner, 2026-12-03). `Copy.withFront` rewrites every
  string that way while the flag is on; when the flag is on for good the spellings go into the strings and the
  function goes.
- "Who asks for this" on a picked project lists the target company's asking postings first, then the rest by
  newest, never by employer name (`Routes.OpenFlow.asksLive`). A company with no posting that names a project skill
  is not listed first: the heading stays true.

### Step 2: the door, home and the gate

- `#/` is the robot, one bubble, two buttons and three examples, each labeled as an example (three across from
  900 px).
- `#/home` before the intake is the gate card; after it, the goal as chips with Change, the three cards, then
  "Jobs that fit you" and "Who to meet".
- The gate (`Routes.FrontGate`): the door, Browse jobs, a job's page, Explore roles, About you, a course page and
  the games are open. Your projects, Who to meet, Classes, the Fit sort and the fit screen wait for the finished
  intake. A gated address shows home's gate card naming the screen.
- After question 3 the person always lands on home: the wait, then the cards. A person a gated section sent through
  the questions gets one line above the cards, "Go on to <section>", once (Cowork, 2026-12-04; the spec had the
  person land on the section itself, with no word about projects).
- Question 3's email is kept as the old door kept its own (`door.email`), so a campus address opens Classes and the
  alumni and faculty tabs.
- About you, with the flag on, is the goal with Change and Forget. Forget clears the flow, the projects and the
  resume in this browser and keeps the email.
- Typed lines say so: "Reading what you wrote", and the chip "Two lines on file".

### Step 3: the side menu that folds

- The spec's "Home C". Items: Your projects, Jobs, Who to meet; under More, Classes and Explore roles; at the foot
  the goal with Change. A thin top bar holds the menu button, the robot's head and the name.
- Open at 1024 px and wider, folded to its icons on Browse jobs, where the filter rail needs the room. A press of
  the button is kept in `localStorage["front.menu"]` as two choices, one for Browse jobs and one for the rest.
  Under 1024 px it is closed and opens over the page; nothing is kept there.
- A section that waits for the intake shows a lock. The link goes where the bar's goes, and the gate catches it.
- The door has no menu. With `SIDE_MENU_ENABLED` off the top bar holds the same items and More.

### Step 4: the robot and the color roles

- Two drawings of the robot from the canvas: the whole robot on the door and the gate card, the small head in the
  bar and for anything under 40 px.
- Color roles on the front door's screens, from tokens the site has: `--primary` green for the one main action on a
  screen, `--secondary` blue for links and for everything of Ask, `--warning` amber for locked and wrong, neutral
  for second actions and Back. The rules sit under `body.fd-look` (the door, home, the questions, the wait, the
  projects, About you) and `.fd-side`, so Browse jobs and the role pages keep their colors.
- One main action per screen, then the second, then the quiet one. Back on questions 2 and 3 is a quiet button
  after Next (the mock had it on the left). About you with a goal has no main action: Forget removes things, so it
  stays neutral.
- Left as they were: the progress bar and the picked role's chip stay green (state, not an action), and the level
  tags on the project cards keep their green and blue, shared with the old flow.

### Step 5: Ask GradBuddy

- It routes and does nothing else: one sentence becomes a screen and its filters. `POST /api/ask` (Claude Haiku
  5.5, one call, a forced tool, 4 s) answers `{ screen, slots }`, every value checked against a closed list. The
  tool is not strict: a strict schema held the slots to the schema's order, so a model that wrote the level before
  the place lost the place and made up a `who`. The function's own validation is the gate.
- The browser turns the words into ids with the site's own matchers (`web/ask.js`: the role search's list, the jobs
  file's companies), so the model never sees a list and an id on screen is always a real one. A word that matches
  nothing goes to the search box.
- A floating button with the robot's head on every screen after the door, and a box on the door. The panel
  (`web/askpanel.js`) shows the sentence, a card with the screen and the filters as the page's own labels, "Go
  there" and "Not what you meant?", and three example sentences taken from the eval's set. Everything of Ask is
  blue, so a screen keeps its one green action.
- "none" shows a fixed line. An error, a timeout or a limit shows one action, "Search jobs for these words".
- The sentence is stored nowhere. The funnel gets three events (`ask_shown`, `ask_go`, `ask_not_meant`) with the
  screen in `cta` and the names of the filled slots in `field_id`; the events table needed no migration.
- The eval (`evals/ask.mjs` over the 64 labeled sentences of `evals/ask_sentences.json`): the screen right on 64,
  every slot on 63, the ten out-of-scope and injection sentences all `none`. The bar is 61, 55 and 10;
  `ASK_ENABLED` stays off below it.
- Checked on the preview with a real sentence: "remote data analyst jobs at Netflix" drew Browse jobs with the
  role, Netflix and Remote, and `#/jobs?role=data_analyst&remote=1&company=Netflix`.

### Step 6: Browse jobs, thinned

With the front door on; off, Browse jobs is as before.

- The skill chips on cards are hidden. "Show skills on cards" brings them back; the choice is kept in
  `localStorage["jobs.skills"]`.
- The rail shows Level and Company open, then "More filters (n)". n counts the groups behind the button that hold a
  chip in the chip row, so a choice is never hidden without a sign.
- One chip per choice: a role click shows the role, and the field it set stays in the address only. A field the
  person picked first keeps its own chip.
- Newest mixes companies inside a day: the companies take turns (every company's first posting of the day, then
  every second), ordered inside a turn by a hash of the day and the company. A hash alone left a large company's
  postings of one day in a block. No clock and no random number, so paging is stable, and the worker gives the same
  order (`Jobs.sortJobs`, `mix`).
- "Best match" is offered only while the search box has words.
- After Ask's "Go there" a blue note under the heading says what Ask set, with Change and Clear. The address Ask
  opened is held in memory only; a reload or a plain visit shows no note, and the note goes when the person changes
  a filter.

### Two fixes found on the way

- **Back keeps the place it puts back.** The scroll fix of 2026-12-03 worked, but a screen whose tip nobody had
  closed opened the tip a moment after the draw, and the tip scrolled to its target. `jobs.spec`'s check failed on
  `main` for that reason and passed only when it read the scroll before the tip. An arrival that puts a place back
  now opens no tip; the screen stays due and a fresh visit shows it. The check scrolls after the first tip, as a
  person does, and reads the place again after the tip's delay.
- **The writer's time limit.** Two writes on the preview took 65 and 45 seconds and the call stopped at 80. The
  function may now run 150 s (`web/vercel.json`), its call stops at 140 s (`web/api/open.js`) and the browser gives
  up at 155 s (`OPEN_WRITE_MS`). The Vercel plan takes it: the preview built. No prompt and no answer value
  changed. `--reuse` finds no saved answer for the current data (0 of 59 cases), so the writer's eval ran for real
  on the owner's word (2026-12-04): 59 of 59 cases asked, 176 of 177 projects kept (one dropped by `no_duration`),
  no retries, $6.92; `evals/quests_baseline.md` holds it.

### The UI suite, both ways

The owner's bar: before any flag turns on, the whole UI suite passes with the three flags on. `FRONT_FLAGS` (the
fixture, `tests/ui/fixtures.mjs`) now has three states: unset serves the three flags false, `on` serves them true
whatever the file holds, `file` serves the file. `FRONT_ON` tells a spec which site the run serves.

- **A screen the front door replaces** (the old home and its About-you steps, the old door, the six-step flow): the
  spec skips itself with the flags on and names what replaces it; it runs as before with them off. 140 runs retire
  this way. They are deleted when the flags have flipped for good.
- **A screen it keeps**: the fixture seeds a finished intake (`HELD_TREE`) so the gate is open, and the spec states
  both expectations where the screen differs (the menu's items, "resume", More filters, Newest's company mix).
- **Counts** (2026-12-04, whole suite): flags off 826 pass, 0 fail, 106 skipped, every test as before; flags on 686
  pass, 0 fail, 246 skipped (the same 106, and the 140).
- **Three faults the pass found, fixed** (front door on only): About you had lost the account's Forget when accounts
  are on (it now shows the account's, which also clears this browser, in place of its own); the role page's rail
  offered "Or answer 2 questions", a link to questions About you no longer asks (not drawn); the crumbs named
  sections as the old bar did (the section crumb now takes the menu's name and address, `frontCrumbs`; the tab's
  title keeps the screen's own name).
- `stamped.spec` writes the flags into its own copy of `web/`, so it no longer follows the file.

### Cowork's check of the preview: eight fixes

Cowork ran the spec's section 8 check on the preview (2026-12-04): the path, the menu, Ask and Browse jobs passed
and ten writes at once all answered. Eight things to fix before the flags turn on:

1. **Two projects.** Three of ten identical writes came back with two (the writer's `no_duration` rule dropped one).
   The write now keeps how many it dropped beside the cards (`held.dropped`, a count; no answer value changes), and
   two cards from such a write say "One project did not pass my checks, so here are two." on home and on the
   projects page, after a reload too.
2. **Tips.** With the front door on no tip opens by itself, on any screen, first visit or new version. "Show me
   around" is an item under More in the side menu and opens the current screen's tips; a screen with none (home, the
   door) shows no item. With the side menu off the footer's link stays.
3. **Forget asks once**, as Start over does, and a line above it says what stays: "We keep your email." (this
   browser keeps question 3's address); with accounts on, that the account and its email stay.
4. **The menu's foot during the intake** shows the role and the company picked so far, with Change.
5. **One name for a role.** Question 1's chips had their own short names ("Business Analyst"); they now say the
   role's own label, as its page and Ask's card do ("Data or Business Analyst").
6. **"Sponsors 0"**, not "0 say they sponsor a visa". With the flags off too.
7. **Level's counts and the count line.** With Product Manager picked the Level counts added up to 7,540 over a line
   of 3,933. Cause: 7,540 rows match (3,847 `product.pm` and 3,693 of the MBA set's `product_manager`, mostly the
   same postings); the list folds 3,607 copies, and the rail counted before that fold. 121 postings are read at two
   levels by the two sets, so counting after the fold alone still gave 4,054. Now the list applies every filter but
   Level, folds the copies, then reads Level on the copy it keeps, and every number beside the list counts the same
   way (`facetCounts`' `asList`): 102 + 2,359 + 894 + 578 = 3,933, and each count is what its click shows. Those 121
   postings sit under one level, the kept copy's. With the flags off too. One answer over the whole file takes
   about a tenth longer (1.1 s to 1.2 s in node with every facet; 0.15 s to 0.19 s with a role picked).
8. **Room under the page** for Ask's button, whenever the button is on.

Cowork's second check (2026-12-05) passed, with one more: a bare `#/network` opened on Amazon. Under the front door
an address that names no tab and no company now opens on the goal's company, as the menu's link does, when the role
the screen lands on is the goal's own.

The picked project's download was checked on the preview with the flags on (2026-12-05): it sits on the Build part,
in "Take it with you" above the steps, one HTML file with the project, the steps, the prompt and how to show the
result, beside the brief for an assistant. It is reached from Build ("Start building"), so no link was added; a UI
test with the front door on and the project in parts presses it and reads the file.

The guide's specs skip with the flags on (their tips no longer open by themselves; three "no tip" tests and the
menu's item stand in), so the flags-on run skips more: see the counts in the pull request.

### The Ask log

The owner (2026-12-05): keep what people type into Ask, to see what they ask for and where the router misses. Until
now Ask kept nothing: the funnel's three `ask_*` events carry the screen and the slot names, never the sentence, and
`/api/ask` stores nothing. It still stores nothing; the browser writes the log, as it writes the funnel.

- **The table** (`pipeline/sql/2026-12-05_ask_log.sql`): `ask_log`, one row per step of one sentence. The columns are
  the owner's list: the ask id (a v4 uuid the browser makes once per sentence sent; every step of that sentence
  carries it), the time, the capture visitor id, the sentence (trimmed, at most 200 characters; the table checks it
  too), the screen the answer named (`jobs`, `projects`, `people`, `classes`, `roles`, `about`, or `none`; null on an
  error), the answer's filled slots as a json object (the role as its id, the company as the jobs file names it, the
  rest as the words or `true`; a word at most 80 characters, the object at most 2,000), the step and the
  milliseconds; plus a bigint primary key. No email, no session id, no account id. Row-level security as on the
  capture tables: anon may insert, nobody may read, change or delete from the browser; the owner reads it with the
  service role.
- **The steps**: `shown` (a card drew), `none` (nothing matched: the answer's screen is `none` or the card has no
  address), `error` (the request failed: a status, the five-second timeout, the network) are the outcome of a
  sentence; `go` ("Go there") and `not_meant` ("Not what you meant?") follow a `shown` under the same id. The
  fallback "Search jobs for these words" logs nothing more. An answer overtaken by a newer sentence draws nothing and
  logs nothing.
- **`ms`** is the time from the press that sent the sentence (Enter, the button or an example; taken before the
  request) to the step: for `shown`, `none` and `error` the wait for the answer and its reading in the browser; for
  `go` and `not_meant` the time until that press. Capped at an hour.
- **The text is on every row**, not only the first, so a row reads alone; it is the same sentence.
- **`screen` is the answer's**, not the route the person was on (the funnel's events carry that, joined by the
  visitor id).
- **The line** under the box, in the muted color, in the panel and on the door: "I save what you type here to
  improve GradBuddy. Do not type private details." It is drawn exactly when a row can be written: `ASK_LOG_ENABLED`
  on and capture able to write (`CAPTURE_ENABLED` on, with the Supabase address and key). With capture off no row is
  written and the line is not drawn, so the page never says it saves what it does not. About GradBuddy's privacy
  section gains the matching line under the same condition.
- **The flag**: `ASK_LOG_ENABLED`, false. PostgREST refuses a row for a table it lacks, so it waits for the migration
  applied and `list_tables` showing `ask_log`; the flip is its own one-line PR. The migration was applied through the
  Supabase connector on 2026-12-05 and `list_tables` shows `ask_log` (row-level security on, no rows).
- Wired in `web/app.js` (`askMount`) and `web/askpanel.js` (the `note` line and two callbacks, `onNone` and
  `onError`); `web/ask.js` is untouched, so `evals/ask_baseline.md` stands.

## Who to meet names the company it could not show; Ask's role word leans to the goal (`fix/network-fallback-ask-goal-role`, 2026-12-05)

Two faults the owner met on production with the goal Data or Business Analyst.

- **Who to meet said nothing when it swapped the company.** `#/network?role=data_analyst&type=hm&target=Netflix`
  landed on Capital One Financial and never named Netflix; Ask's card for "Who should I talk to at Netflix" promised
  Netflix and landed the same way. The Company list is every employer with an open posting of the role in the role's
  postings file (`Network.ctx` `employers`, not a top N), so a company missing from it has no open posting of the
  role there. The fallback stays (the first company of the list), and one line under the Company box names both:
  "Netflix has no open Data or Business Analyst postings. Showing Capital One Financial." (`Copy.network.companyMissing`),
  muted, `role="status"`. It is read once, from the address's company or the goal's on a bare address, and goes when
  the person picks a company, a sector, another role or another tab. A company the address names in another case
  ("netflix") is that company, with no line. With a sector in the address and a company outside it, the line says
  the company is not one of the sector's (`companyNotInSector`). Faculty on campus swaps an unknown professor the
  same silent way; it is left as it is (a professor reaches the address only by hand).
- **"analyst" read as Business Analytics.** With the goal in its context the model answers the field word
  ("analytics"), and the role search's first hit for it is Business Analytics. `Ask.resolve` now takes the goal's
  role id (`goal`, from `askRead` in `web/app.js`): when the role word matches more than one role by name and the
  goal's role is one of them, the goal's role is the answer, unless the word is another role's whole name ("product manager" under a Product Marketing Manager goal); otherwise the first hit, as before. The prompt and the
  model are untouched. A sentence in `evals/ask_sentences.json` may carry `goal` (a role id): `evals/ask.mjs` sends
  its label to the model as the site does and its id to the resolution, and keys its saved answer with the context.
  The new sentence, "remote analyst jobs for new grads" with the goal `data_analyst`, had a live answer
  (`analytics`) and resolves to `data_analyst`; the baseline is 65/65 screens, 64/65 every slot, 10/10 none (PASS).

Checks: `npm test`; `node evals/ask.mjs --baseline`; `node evals/copy.mjs --baseline`; `network.spec` and
`front_ask.spec` alone, with `FRONT_FLAGS` on and unset.

## After Harsh's session: the heading, the reason, the carried job, the counts (`fix/harsh-session`, 2026-12-05)

Harsh used the site on 2026-12-04 (Cowork's findings of that date, sections 4 and 11). Three small faults sit on
Monday's path, and the funnel could not say where a person stops. All four are the front door's: with
`FRONT_DOOR_ENABLED` off no screen and no request changes.

- **The heading counts the cards.** "Your projects" read as his own past work. Over cards on `#/home` (the one list
  of projects with the front door, below), the H1 is "Three projects for you to build" ("Two…", "One…": the writer returns two in about
  three of ten writes). With no cards on screen (the wait, a failure, the no-model projects) it stays "Your
  projects", and so do the crumb, the menu item and the tab's title: `Copy.map.open.projects.heading` and
  `Copy.map.front.bar.projects` are untouched, since `frontCrumbs` compares them.
- **A new set needs a reason.** "Write three new ones" with fewer than ten characters in the box (trimmed,
  `OpenFlow.MIN_REASON`) sends nothing, turns the one line under the box amber and puts the focus in the box (below).
  The titles shown still go as `avoid`; Try again after a failed rewrite sends the reason kept; "Tune these projects"
  needs none.
- **A carried job is named.** A tree's jobs are of two kinds: the ones the person carried in or picked, and the
  postings the company target adds by itself. Each job on a new tree says which (`picked`, true or false; never
  sent: the request's jobs stay title, company and role). Home's chips and the wait gain "For: <title> at <company>",
  or "For <n> jobs you picked". A tree built before, or with the front door off, has no mark and shows no chip.
- **A fault found on the way.** With a tree held and no answers kept (`open.flow` gone: an account's copy, cleared
  storage), question 1 got back every job of the tree, so the company's own postings showed as jobs the person
  picked. It now gets back the marked ones (`OpenFlow.flowJobIds`); a tree with no mark behaves as before.
- **Counts on the path**, as `Capture.cta` with no context, so no role, no company name and no typed word:
  `front_q1` and `front_q2` (done: the question's Next moved the person on), `front_company` (done, with question
  1, when a company is set), `front_resume_file` or `front_resume_typed` (done, with question 2), `front_carried`
  (shown: a link carried a job in), `open_fail_limit`, `open_fail_timeout`, `open_fail_other` (shown: one per
  failed write), `front_tune`, `front_see_jobs`, `front_see_people` (click). A question counts each time its Next
  is pressed, so the funnel counts visitors, not rows. No migration: the events table checks the shape of `name`
  and `cta` only (read in `pipeline/sql/2026-11-05_journey.sql` and on the live table, 2026-12-05). The About page is not
  edited here (the owner, 2026-12-05: privacy lines live on About only, and another thread owns that page); what the
  counts add is listed in the pull request for that thread to check About against.
- Not covered by a test: `open_fail_timeout` (it takes the 155 s give-up) and the wait's job line during the
  resume read (on screen for a moment; the line during the write is tested).

### The second pass (2026-12-05, the owner's review of the branch)

Front door only; with `FRONT_DOOR_ENABLED` off every screen, link and press is as before.

- **One line under "What should be different?"**: "Tell me what to change, so the next three fit you better."
  (`#pj-fb-lead`). The count of what is missing ("Write N more characters", `#pj-fb-n`) is gone; its strings stay,
  question 2's typed lines use them. A press with less than ten characters turns that line amber (`.fd-need-err`),
  writes its words again in its `role="status"` so a screen reader hears it, marks the box `aria-invalid` (its
  `aria-describedby` names the line) and puts the focus in the box; typing enough clears both. The button is never
  disabled.
- **One list of projects: home.** A picked project's "See the other two", its foot link, its crumb and the "gone"
  screen's button go to `#/home` (`OpenFlow.listHref`), which has the goal chips and See jobs and See people;
  `#/map/projects`, and a bare `#/map` with none picked, land there with the address replaced (no history entry).
  `#/map/projects/<id>` and its parts are unchanged, and so is the gate before the intake (`FrontGate.shut` still names
  `projects`; `onward` never offers it). Tune's way back and its write go to `#/home` (tune is the front door's only).
- **Forget them asks once**, as Forget on About you does (`fdForgetAsk`): the first press opens the row "Forget these
  projects and your answers?" (`Copy.map.front.home.forgetAsk`: it clears the projects and the answers, never the
  resume), Forget forgets and opens question 1, Keep closes the row and gives the focus back to the button.

### No kept lines beside Forget (2026-12-05, the owner)

Front door only; with it off the foot under the cards still reads "Your projects live in this browser only."

- Under the cards the foot is "Change my answers · Forget them": `Copy.map.open.projects.kept` is not drawn. On About
  you, Forget stands alone: `Copy.map.front.you.forgetLine` is gone, the question ("Forget your goal, your resume and
  your projects?") still says what goes. The comment atop `web/copy.js` no longer names an exception to "About alone
  says what we keep".
- The confirm row's yes ("Forget") is a neutral `btn`, as Forget itself is, in all three uses of `fdForgetAsk` (About
  you, Forget them, the account's Forget): removing is never the main action. Keep stays `btn quiet`.
- Still on the front door's About you, not removed (the owner decides): `forgotten` ("Forgotten. This browser no
  longer keeps…") after a Forget, and with accounts on `accountKept` and `you.forgetLine` (the account's own).

## More about you, under the resume (`feat/open-extras`, 2026-12-05)

Harsh's two points, taken together (the findings of 2026-12-04, M5 and M6): a resume leaves out most of what a
person has built, and the person's AI assistant already holds a fuller picture. Question 2's typed box cannot carry
it, since it shows only with no file on file and stands in for the resume. Behind `OPEN_EXTRAS_ENABLED`
(`web/config.js`, off; it needs the front door). Off, no screen and no request changes.

- **The screen.** Under the resume on question 2, with a file on file or not: "Add more about you (optional)", 4,000
  characters with a count, and "Copy a prompt for your AI assistant". A browser that refuses the clipboard gets the
  prompt in a box to select by hand. The box never stands in for the resume: Next reads the file or the typed lines.
- **Where the text lives.** In this browser, under `open.extras`: not in `open.flow` or `open.tree`, which the
  account keeps when accounts turn on. Forget, Start over and sign-out clear it. The tree keeps one boolean, whether
  its last write carried some (`extras`), for home's chip "More about you added", which the side menu's goal shows
  too as soon as the write arrives (`writeOpen` draws it again after a write it keeps; the other chips do not change
  with a write).
- **The request.** `writeOpen` reads the key at each send (the first write, "None of these", Try again, Tune) and
  adds `extras` last in the body, only with text. A request with none is the same bytes as before (a UI test compares
  the raw bodies). `/api/open` cleans it as `/api/quests` cleans its own (`Quests.clipExtras`, 20,000) and hands it
  to the writer where it passed `""`; it takes the field whatever the flag says, so the browser's flag is the switch.
  Its log line never holds it. `web/quests.js` is untouched: `personBlock` already wrote `<extra>` and the prompt
  already says to aim with it and never repeat its private details.
- **Never in an event or a log.** Two counts: `extras_prompt` (click, the copy button) and `open_extras` (click, a
  write sent with some). The About page is not edited (the owner, 2026-12-05: privacy lines live on About only, and
  another thread owns it), and the box carries no line on what is kept, sent or private: its label, the lead, the
  count and the copy button (the owner's review, 2026-12-05, took out "Take out anything private first."). What the
  flag makes the site keep is listed in the pull request.
- **The copy is a draft for the owner.** Two places leave the spec's words. The prompt's list of five is set one per
  line, since the copy eval reads the one long sentence as over twenty words; every phrase is kept. The draft's line
  on what happens to the text ("I send it once… It stays in this browser") is gone under the owner's rule above; it
  was also untrue, since every rewrite sends the text again.
- **The eval** (`evals/quests.mjs`): three cases with extra text, each naming a tool or a project its resume lacks
  (Airtable, Streamlit, ReadEasy). 9 of 9 projects kept; 5 of 9 are on the aim only the extra text gives (fintech, a
  supplier scorecard, plain-language health tools); none names the tool, as the prompt's rule on private details
  asks. The 59 older cases kept their saved answers, so the run asked 3 ($0.38).
- **Known limit, on purpose.** The text reaches the writer only. `Apprentice.ground` still reads the resume alone,
  so the skills "still to show" and the tree do not move.

### The writer uses it, files come in, About says so (2026-12-05, same branch)

For Monday's workshop (about 40 students through the front door). Every PM gets the same three project shapes, from
hiring evidence; what should differ is what the projects are about, and that comes from what the student adds here.
Still behind `OPEN_EXTRAS_ENABLED`; off, and with the front door off, every screen and request byte is as before.

- **The writer is told to use it.** `Quests.personBlock`: with extra text, `<extra>` opens with three `#` lines (the
  resume and target still choose the skills and level; take at least one project's subject from an interest, side
  project or ambition named here; `why_person` may say in general words that a project follows what they told us,
  never copying a sentence or repeating a private detail), then the text. With none it is `<extra>\nnone\n</extra>`,
  the same bytes as before (a unit test pins both). The system prompt does not change. This reaches the older side
  project flow too, which sends its files through the same block.
- **Files.** "Add files" under the box, a button driving a hidden multiple file input (the resume's drop zone stays the
  only one). PDF, Word (.docx), text and Markdown, read in the browser by `fileText` as the older flow does. Each file
  is a row (name, character count, Remove); after Remove the focus goes to the button. Five items at most in all: at
  five the button is disabled and one line says so, and files past five in one pick are left out. A file that cannot
  be read or holds no text gets one status line; the rest go on.
- **Where the files live.** `open.extras.items`, an array of `{ name, text }` (each text cut to `Quests.LIMITS.extras`)
  beside `open.extras`, through the same `store`; never in `open.flow` or `open.tree`. Cleared wherever `open.extras`
  is (`forgetExtras`: Forget under the cards, Forget on About you, Start over; sign-out and another person's sign-in
  through `PERSONAL_KEYS`), and counted by About you's "anything kept?" check. An item is `{ name, text }` whatever
  read it, so a later reader plugs in without a new shape.
- **What is sent.** Still one `extras` string: the typed text first, then each item's text, joined and cut by
  `Quests.clipExtras` to 20,000 (`extrasJoin`). When the join is cut, one line under the list says so (the older
  flow's pattern). Nothing typed and nothing added: no `extras` key, as before. Home's chip follows the join.
- **Counts only.** `extras_file` (done, a file added) and `extras_fail` (shown, a read that failed or found no text);
  never a name, a size or a word.
- **Words.** The owner's drafts: the box's lead now names essays, cover letters, LinkedIn posts and project notes and
  says they choose what the projects are about; the assistant prompt's list gains "What I want my career to be about,
  and why." and "Things I care about outside work that a project could touch." The new lines (Add files, the row, the
  cap, the failed read, the cut) say nothing on what is kept or where it stays.
- **About.** The owner lifted "do not touch About" for one paragraph: after the resume's in Privacy, drawn only while
  `openExtrasOn()`, "What you add under “Add more about you” goes to our project writer too. We do not store it."
  The first sentence is the owner's, verbatim (`about.privacyExtrasSent`; it meets every copy rule, so it is pinned by
  a unit test, not listed in `OWNER_WORDS`). "We do not store it." is an adaptation: the owner wrote "We do not store
  either." after a sentence on screenshots, which belongs to the image flag. Off, About is the same bytes.
- **Deferred to the image flag** (`EXTRAS_IMAGE_ENABLED`, a later task): reading screenshots into items, the lead and
  the About paragraph with the screenshot sentence ("…either."), and its count.

### A review of the files (2026-12-05, same branch)

A fresh reviewer read the branch. What it found, and what changed:

- **A read in flight outlived Forget.** The pick's loop awaited a read, then kept the item, so a file came back after
  Forget, Start over or sign-out. Now a generation (`xread.gen`) goes up in `forgetExtras` and in sign-out's
  `clearLocal`; a read that returns under an older one keeps, counts and draws nothing. The status line and the rows
  are looked up after each read, so a read that ends after a redraw or on another screen touches only what is there.
- **A second pick ran a second loop.** While a pick is read the button is disabled and the block is `aria-busy`; a
  change on the input then is ignored. The cap is checked again after each read, before the item is kept, and
  `extras_file` counts only an item kept. The focus goes back to the button when it was there (at the cap, to the
  last Remove).
- **The status line said too little.** It now says what happened last: "Added {name}." or "Added {n} files.", the
  failed read's line, "Removed {name}." after Remove, and the cap's line when the pick reached it.
- **A picture was read as text.** `fileText` reads anything else with `file.text()`, so a GIF became binary text sent
  to the writer. Only the four document kinds reach it now (`isExtrasDoc`: the extension, or a plain-text or Markdown
  type on a name with none); any other file gets the cannot-read line and a fail count, and is never kept.

### Uploading comes first (2026-12-06, same branch)

Under "Add more about you" the order is now: the label and its lead, Add files with its rows and status line, the
text box and its count, then the copy-prompt button and the prompt it reveals. The box is three rows, not five.
Nothing sent or kept changed: the same 4,000 characters, the same five items, the same joined text to the writer, and
Next stays the one main button. The owner's decision after Cowork tested the preview.

## More about you: the flag on (`chore/open-extras-on`, 2026-12-05)

`OPEN_EXTRAS_ENABLED` true, one line. It needs no migration and no key. This branch's preview is the one the owner
and Cowork test; it merges on the owner's word, after `feat/open-extras`, or waits past Monday's session with the
box off.

## The target: a role, a level, a company (`feat/open-target`, 2026-12-05)

What the owner found: with a company on question 1, `find()` took that company's three newest postings in the role
whatever their level (`Jobs.companyPick`), sent them to the writer as jobs the person picked, and grounded the tree on
their text. Product Manager at Spotify gave one posting, "VP, Head of Product - Advertising", and three projects about
audio ads written for a VP. The owner's rule: a student's target is a role, a level and a company; a posting is
evidence about a company, never the target. We serve master's and MBA students, so no project is written for a
director, a vice president or a head of function. Behind `OPEN_TARGET_ENABLED` (`web/config.js`, off; it needs the
front door). Off, no screen and no request changes.

- **In reach** (`Jobs.inReach`): a posting at `associate`, `mid` or `senior` on its own set's ladder (the ids
  `rowsOf` reads from the file's `levels` table; a role file's postings carry the same ids). A row with no level is
  out of reach among the company's own postings, and in reach for a job the person picked: one we cannot place is
  never taken from them. Measured on the committed `web/data/jobs_open.json` (63,227 rows): no row lacks a level in
  any set (product 0 of 6,622, MBA 0 of 42,762, tech 0 of 13,843), so the rule is for files to come. Companies with
  no posting in reach: Product Manager 159 of 743 (21.4%, `product.pm`; the MBA set's `product_manager` 153 of 770,
  19.9%), Strategy 66 of 207 (31.9%, `strategy_manager`).
- **The company's postings.** Only the ones in reach join the picks (filtered before `Jobs.companyPick`), so they
  alone reach the writer's `<jobs>` and the tree's posting read. The rows are the first page (50, newest first) the
  worker answers for the company and role, as before.
- **A job picked above Senior** stays picked and named on home and the wait. Its text for the tree and the writer's
  `<posting>` is its title, company, role and place (`Jobs.jobText` `bare`): no level, no years, no skills line, so the
  tree's gaps stay the role's.
- **The request.** `writeOpen` adds `target` last (after `extras`), only with the flag on and a target on the tree:
  `{ company, n }` with a company, n the company's postings in reach attached (0 to 3), plus `above: true` when a picked
  job is out of reach; with no company and a picked job above Senior, `{ company: <that job's employer>, above: true }`
  and no n, since we did not look for that company's postings and must not claim there are none. Two more cases drop
  n for the same reason: the jobs file failed to load, or the company had postings in reach but three picks left no
  room. A request with no target is the same bytes as before (a UI test compares the raw bodies and the keys).
  The count is also left out when the company has more postings in the role than the one page read (the 50 newest)
  and none of those is in reach: "none" is then not known, so neither home nor the writer says it.
- **`/api/open`** (`targetOf`): the company cleaned as a job's company is (`Quests.freeText`, 120 characters), n a whole
  number 0..3, `above` only `true`, anything else dropped, an empty company drops the whole target. Never in the log
  line. `web/api/quests.js` is unchanged: `write` passes its input to `personBlock` whole.
- **The writer** (`Quests.personBlock`, the one change in `web/quests.js`): a `<target>` block right after `<posting>`
  (before `<resume>`), only when a target names a company: the role labels, "entry to senior. Never director, vice
  president, head of a function or chief officer.", the company, and two instructions riding in the block as `<jobs>`'s
  does (it outranks the level of any job listed; a more senior job keeps its company and subject, written for this
  level). At n 0 two more lines: choose the subject from what is widely known about the company, never say it posted
  or asks for anything, leave `posting_quote` empty (`validate` already keeps no quote without a posting). The system
  prompt is unchanged: the 62 older eval cases read their saved answers.
- **Home's one line** under the goal chips, with the flag on and cards on screen (`OpenFlow.targetLine`): "Spotify has
  no open Product Manager job at your level today, so I aimed these at what Spotify builds." at n 0; "That job is a
  senior one, so I aimed these at what a Product Manager could build toward that team." for a picked job above
  Senior (that line wins when both hold). The tree keeps `target: { company, n?, above? }` and nothing more;
  `OpenFlow.migrateTree` drops a malformed one (`targetOk`), and a tree with none behaves as before.
- **"Who asks for this"** (`OpenFlow.asksLive`, new `reach` argument): the role file's postings carry their level id,
  so with the flag on the company's own group takes only its postings in reach, and its others are left out rather
  than moved among the rest; the rest (one per other employer) is unchanged.
- **The eval** (`evals/quests.mjs`): three target cases on `grad_student_new` and Product Manager, each asked twice
  (the second keyed apart by a `run` index outside the body): Adobe with postings in reach (n 3), Spotify with none
  (n 0, no job, no posting), and Spotify's VP posting picked (bare, `above`). 18 of 18 projects kept; none names a
  level above Senior as the person's own, and none mentions one at all; with n 0, no posting quote in the six raw
  answers. The six calls cost $0.72 (ceiling $3, `--max-spend`). The Spotify answers aim at what Spotify builds
  (onboarding, audiobook bundling, a mood playlist); the VP answers aim at an ads team at a student's level
  (first-time advertisers, ad load, a script helper). The VP answers quote "Advertising" from the job's title.


## The target: the flag on (`chore/open-target-on`, 2026-12-05)

`OPEN_TARGET_ENABLED` true, one line, on top of `chore/open-extras-on` (so `OPEN_EXTRAS_ENABLED` is true here too). It
needs no migration and no key. It merges on the owner's word, after `feat/open-target`.

## Who to meet keeps the company asked for (`feat/network-keeps-company`, 2026-12-05)

The owner's decision of the same evening, replacing the fallback of the section above: Who to meet never swaps in
another employer. A person who asked about Netflix and read Capital One Financial's prep, even with a line naming both,
got a card for a company they did not ask about.

- **The company stays.** From every way in (an address with `target=`, Ask's "Go there", the goal's company on a bare
  address), a company the Company list does not hold stays in the box as one more option, first, with its own count
  ("0 open"); the address keeps `target=`, the employer tabs keep it, a role change clears it as before. The person can
  still pick any listed company, and the line goes when they do. No change to `web/pick.js`: the option is built in
  `networkScreen`.
- **The card claims nothing the data does not hold.** `Network.say` and `Network.where` already read a company with no
  postings (`companyOf` gives `n` 0): the searches use its name, the questions take their role-in-general shapes
  (`role`, `stressRole`, `learnRole`, `askRole`, `countRole`, `levelRole`, `screenRole`), no title, level, count, stress
  or posting link of the company, and no other company on the prep card. "Who to look for" beside it is the role's list
  as before.
- **One line under the box, true either way** (`Network.companyNote`, muted, `role="status"`, `#nw-note`):
  "Netflix has no open Data or Business Analyst postings right now. These talking points come from the role in
  general." (`companyNoOpen`) when our postings name the company, "We have no postings for Wegmans. These talking
  points come from the role in general." (`companyNoData`) when none does. "Our postings" is what the screen can read:
  the role's own postings file (closed postings too), the field's postings, then the Find jobs file's companies (every
  role set the site shows; the list Ask resolves a company against), loaded only when the first two miss. The file
  failing to load gives the first line, which is true of every company off the list. A name in another case is the
  company as the list or the postings write it.
- **The sector case.** An address with `sector=` and a listed company outside the sector keeps the company and its own
  postings' prep, keeps the sector's block, and says "{company} is not one of the {sector} companies hiring {role}."
  (`companyNotInSector`, without "Showing …"). A sector picked in the box still preps the sector's first company: the
  person asked for the sector, not a company.

Checks: `npm test`; `node evals/copy.mjs --baseline`; `network.spec` and `front_ask.spec` alone, with `FRONT_FLAGS=file`
and unset.

## Privacy lines live on the About page alone; About brought up to date (`feat/privacy-on-about`, 2026-12-05)

The owner's decision of 2026-12-05: what we keep, what we do not keep and what stays in the browser is said in one
place, the About page's Privacy part. Every other screen lost its line, and the code that drew it.

- **Gone from the screens**: the line under Ask's box on the door and in the panel (`map.front.ask.saved`; the
  panel's `note` option and its `aria-describedby` went with it; the Ask log keeps writing its rows), question 3's line
  at the email (`map.front.tech.keeps`), "We keep your email." beside Forget on About you (`map.front.you.emailKept`),
  the Feedback box's line (`feedback.privacy`), the old door's and the intake box's lines (`door.privacy`,
  `intake.privacy`), the open flow's email step (`map.open.keeps`, `keepsQuests`), the open tree's line beside Forget
  (`map.open.kept`, `keptQuests`), the ticks' line on a project and in the downloaded guide (`map.open.picked.stepsNote`,
  `ProjectGuide` `stepsLead`'s second sentence), the side-project flow's extras line (`map.flow.bring.privacy`), the
  résumé boxes' "read in your browser … we do not store it" (`READ_HERE` on Recommended for you and the fit screen's
  posting box; the second and third sentences of `you.resumeLead`, `role.rail.dropLead`, `fit.addLead`), "Nothing
  leaves your browser." (`common.noLeave` on Check a course; the course tip's last sentence), the heart's "Kept in this
  browser." (`heart.kept`), the account lines `you.savedLine` and the second sentences of `you.forgotten` and
  `signin.codeNote`, the games' storage note (`games.storage`, `GameShell.STORAGE_NOTE`), the class picker's campus
  `privacy_line` (`web/data/sp27_campus.json`, "We send nothing.") and the campus line's "stays in this browser"
  (`classes.campusStays`, now "You can change your campus any time on this screen."). The accounts table
  (`Copy.accounts.over`) lost the entries for the lines that went.
- **The one exception**: home's "Your projects live in this browser only." (`map.open.projects.kept`), which tells a
  person their projects are not on another device.
- **Kept, as how a feature works**: the Forget and Start over lines (what a press removes), "read in your browser and
  once by our AI reader" beside a résumé on file, the course box's "We read it in your browser", the sign-in's "The
  code signs you in on this browser."; the Tally forms carry a privacy line of their own, set in Tally (the old door
  and the intake boxes), not in this repository.
- **About stays open to everyone** (`Routes.FrontGate.OPEN`, `Auth.Gate`) and its link stays in the foot of every
  screen; the door's foot now shows Feedback too (it was hidden there), so "write to us through Feedback" works with no
  goal and no email.
- **About, brought up to date**: the projects first (three portfolio projects written for the role a person wants,
  from their résumé), then Browse jobs, Who to meet and, for a campus address, Classes; "Recommended for you" is no
  longer a thing to do there; the "Product roles" section went (the roles fact already counts the product set's
  roles, so nothing was folded). The Privacy part is five paragraphs in the owner's words, drawn whole whatever the
  flags (it used to hang lines on `LEVEL_EVENT_ENABLED`, `ACCOUNTS_ENABLED`, `FEEDBACK_ENABLED` and `ASK_ENABLED` with
  `ASK_LOG_ENABLED`). One wording change: "Your projects are saved in your browser" reads "We save your projects in
  your browser" (the writing rule's active voice). The first paragraph runs over 20 words in the owner's words
  (`evals/copy_lib.mjs` `OWNER_WORDS`).
- **Two changes before the merge (owner, 2026-12-05)**: the Privacy part says "the main actions you take", not "the
  buttons you press" (the events hold named calls to action and Ask's steps, not every button); on question 3 the
  line about tools and sharing sits under the four technical choices, never under the email field.
- **The invited maps (owner, 2026-12-05)**: two invited people's maps sit in the `maps` bucket and hold the résumé
  lines the read quoted, so "We do not store it." is followed by "If we invited you to a skill map, we keep that map
  on our servers, with the lines of your resume it quotes." The two maps are not deleted.
- **Written as if two things are on** (the owner: "Write the Privacy part as if both are on."): the email linked to
  what a person does on the site (today a `waitlist` row has no visitor id; only a Feedback row with a typed email
  carries one), and a log of "What should be different?" (today the sentence goes to `/api/open` as `feedback` and is
  kept nowhere). Both are another session's work of the same night; until they land, those two sentences say more
  than `main` does.

Checks: `npm test`; `node evals/copy.mjs --baseline`; the touched specs (`chrome`, `front_ask`, `front_door`,
`front_home`, `open_tree`, `quests`, `accounts`, `fit`) with `FRONT_FLAGS=file` and unset.

## The rewrite log (`feat/rewrite-log`, 2026-12-05)

The owner (2026-12-05): keep what people type under "What should be different?" on the projects (the reason that goes
with "Write three new ones"), to see why a set of three missed. Until now it went to `/api/open` with the write and
nowhere else; `/api/open` still stores nothing. The browser writes the log, as it writes the Ask log, piece for piece.

- **The table** (`pipeline/sql/2026-12-05_rewrite_log.sql`): `rewrite_log`, one row per rewrite sent with a reason:
  a bigint primary key, the time, the capture visitor id (the same check as `ask_log`), the reason (trimmed, 1 to 600
  characters, the box's limit `Quests.LIMITS.feedback`; the table checks it too), the tree's first role id (`role_id`,
  null or the shape the state tables check, `^[a-z][a-z0-9_.]{1,63}$`: `events.role_id` has no check to copy) and
  `cards` (a smallint 0 to 3, how many project cards were on screen at the press). No email, no session id, no account
  id, no project title. Row-level security as on `ask_log`: anon may insert, nobody may read, change or delete from
  the browser; the owner reads it with the service role. Safe to run twice.
- **When a row goes**: once per "Write three new ones" press (`#pj-rewrite`) that sends, with a non-empty reason, as
  the request to `/api/open` leaves (in `writeOpen`, after the body is built). The press marks its write (`ask.log`,
  with the cards on screen); the mark is never kept on the tree (`held.ask` keeps the reason alone), so **Try again**
  after a failed rewrite (`#open-retry`, `#fd-retry`) sends the reason again without a second row: the press was
  logged once. "Tune these projects" sends no reason and logs nothing; the first write has no reason. A press while a
  write is under way sends nothing and logs nothing. A press the front door refuses (the reason too short) sends
  nothing and logs nothing.
- **The text reaches this table alone**: never an event (the funnel's `open_none` counts carry no text), never
  `ask_log`, never the console.
- **No text on any screen** (owner, 2026-12-05): no line under the box, nothing about what is kept; About's Privacy
  part is untouched in this branch.
- **What the flag makes the site keep**: with `REWRITE_LOG_ENABLED` and `CAPTURE_ENABLED` on, one `rewrite_log` row
  per such press: `visitor`, `text`, `role_id`, `cards` (and the table's `id`, `created_at`). Nothing new in the
  browser: no storage key is added (the visitor id is `capture.visitor`, there already). Off, or capture off: no
  request and nothing changes.
- **The flag**: `REWRITE_LOG_ENABLED`, false. PostgREST refuses a row for a table it lacks, so it waits for the
  migration. The owner's steps: apply `pipeline/sql/2026-12-05_rewrite_log.sql` (the SQL editor, or the Supabase
  connector on the owner's word), `list_tables` shows `rewrite_log` with row-level security on, then a one-line PR
  turns the flag on.
- Tests: `tests/web/capture.test.mjs` (the row's keys, the cut, the clamp, off is a no-op, the migration's columns and
  grants, the wiring in `app.js`), `tests/ui/open_rewrite_log.spec.mjs` (flag forced on and the REST endpoint stubbed:
  one row with exactly `visitor`, `text`, `role_id`, `cards` for one press, none for Try again; flag off: no request
  to `rewrite_log`).

## The identity link (`feat/identity-link`, 2026-12-05)

The owner (2026-12-05): count people rather than browsers, without putting an email on any event row. A browser's
capture visitor id is linked to the email it accepted, in a table of its own; the owner joins in the SQL editor.

- **The table** (`pipeline/sql/2026-12-05_identity_link.sql`, applied after the rewrite log's): `identity_link`, a
  bigint key, the time, the visitor id (not null, the `ask_log` check) and the email (not null, trimmed and lower-case,
  3 to 320 characters, one `@` and a dot after it), unique on (visitor, email). Insert only, as `ask_log`: row-level
  security on, everything revoked from anon and authenticated, insert granted to anon, one insert policy. A second
  insert of a pair is refused 409 by the unique constraint, which the browser reads as done (as `Capture.waitlist`
  does: PostgREST's ignore-duplicates upsert needs select, which the policy withholds). `events`, `ask_log` and
  `rewrite_log` are unchanged: no email column anywhere else.
- **The owner's view**: `owner_reports.activity_people`, every `events`, `ask_log` and `rewrite_log` row (`source`,
  `id`, `created_at`, `visitor`, `session`, `what`, `screen`, `cta`, `role_id`, `text`) with `email` (the visitor's
  earliest link, by time then id; `emails` counts its links, so a shared browser shows), `person` (the email, else the
  visitor id, else `session:<id>` for an event of before 2026-11-05) and `test` (an email starting `cowork.`, or
  wk332@cornell.edu). It sits in its own schema rather than `public`: PostgREST exposes only `public` and
  `graphql_public`, anon and authenticated have no usage on `owner_reports`, every right on the view is revoked, and it
  runs with the reader's rights (`security_invoker`), so even a grant made by mistake would meet the tables' missing
  select grants and their row-level security. A view in `public` with the default (owner's) rights would bypass
  row-level security for anyone Supabase's default privileges let read it.
- **Where an email is accepted, and what links it**:
  - question 3 of the front door: `keepDoor` and `Capture.waitlist(email, "build")` (one row: the pair is posted once);
  - the old door's Continue and Skip (a typed email), and the Tally return `#/home?email=`: `keepDoor`;
  - the native door and intake boxes (`Doors.nativeSubmit`): `Capture.waitlist`;
  - the sign-in with accounts (code or link landing): `noteSignedIn`, the session's email; the invite sign-in's code
    (accounts off): its email;
  - the campus gate reads the email the door kept and accepts none of its own: covered by the door;
  - not linked: the feedback box's optional email (a reply address; its `feedback` row already carries the visitor
    id beside it) and `web/signin.html` (it loads no capture; its email is linked on the next load of the site).
  - Once on each load, the email the browser holds (`doorKept().email`: the account's, else `door.email`) when the
    pair has no marker.
- **What the flag makes the site keep**: with `IDENTITY_LINK_ENABLED` and `CAPTURE_ENABLED` on, `identity_link` rows
  (`visitor`, `email`, and the table's `id`, `created_at`), and in the browser `localStorage["capture.linked"]`: a
  JSON list of up to eight 16-hex hashes of the pairs written, never the address (the address itself is
  `door.email`, there already). `capture.linked` is one of `PERSONAL_KEYS`, cleared with `door.email` at sign-out and
  when another person signs in. Off, or capture off: no request, no marker, nothing changes.
- No text on any screen (owner, 2026-12-05). About's Privacy part is not edited in this branch: what it says about
  emails and the per-browser id should be read again before the flip.
- **The flag**: `IDENTITY_LINK_ENABLED`, false. The owner's steps: apply `2026-12-05_rewrite_log.sql`, then
  `2026-12-05_identity_link.sql` (the SQL editor, or the Supabase connector on the owner's word), `list_tables` shows
  `identity_link` with row-level security on, then a one-line PR turns the flag on.
- Tests: `tests/web/capture.test.mjs` (the row, the lower case, once per pair, the 409, the hash marker, the waitlist's
  link, off is a no-op, the migration and the view, the wiring), `tests/ui/identity_link.spec.mjs` (question 3's
  email: one row; a load with an email kept: one row, the next load none; off: no request, no marker).

## Who to meet takes a company typed (`feat/network-typed-company`, 2026-12-05)

The owner's request of the same evening: typing "Trader Joes" in the Company box said "No company or sector by that
name." and the card stayed as it was. Now, when nothing in the box matches, the list offers one option.

- **Use "Trader Joes".** The option leads the list and is the active one: Enter picks it, a click picks it, the arrows
  and `aria-activedescendant` treat it as any option. The text is kept as typed, trimmed, inner spaces collapsed, at
  most 80 characters; nothing is offered for an empty text or one with no letter or digit. A text that matches an option
  in any case, or a sector word ("fintech"), is a match and offers no Use option. `Copy.network.companyUse`.
- **What the list drops.** The "No company or sector by that name." line and the sector note go when the Use option
  shows; the closest companies (`Pick.closest`, under "These come closest:") stay under it, since they read cleanly
  there ("Capital Zeta" offers Capital One Financial). For most names none are close and the option is alone.
- **The same path as `target=`.** The pick runs `learnCompany` for the name before the redraw, then keeps it as the
  address's company is kept (the section above): the box, `target=` in the address, the line ("We have no postings for
  Trader Joes." or, for "netflix", "Netflix has no open … postings right now."), the role's talking points in general.
  A typed company drops a sector the box was narrowed to: the person asked for a company. A pick, a tab or a role
  changed while `learnCompany` waits wins over its late answer.
- **Opt-in.** `web/pick.js` gains `opts.free` and `Pick.freeText`; only the Company box passes it. Faculty on campus and
  the Role box, and every other Pick, are as before.

Checks: `npm test`; `node evals/copy.mjs --baseline`; `network.spec` alone, with `FRONT_FLAGS=file` and unset.

## Screenshots under More about you (`feat/extras-image`, 2026-12-05)

For Monday's workshop: people hold what they would add under "Add more about you" mostly as screenshots (a LinkedIn
post, a chat assistant's answer). The same "Add files" button takes them, read to plain text by one model call.
Behind `EXTRAS_IMAGE_ENABLED` (`web/config.js`, off; it needs `OPEN_EXTRAS_ENABLED`). The owner: "I want this right
more than I want it tonight", so it ships off with its eval written and the run left to him.

- **The function, modeled on `/api/ask` piece for piece.** `POST /api/shot` (`web/api/shot.js`): same origin only,
  404 while the config line is off, one JPEG as base64 in `{ image }` (bytes that do not start FF D8 FF, or malformed
  base64, are 400; no file name is sent), a 2 MB body (a scaled screenshot is a few hundred KB; under the host's
  4.5 MB), twenty seconds for the call (a picture takes longer than Ask's sentence; the eval reports each call's time
  against it, so the number is checked on the first run), and two daily counts under `shot/` in the `maps` bucket:
  30 per network address (`SHOT_IP_CAP`) and 600 in all (`SHOT_DAILY_CAP`), counted as Ask counts. The GET health
  line, the vercel.json entry (`maxDuration` 30) and the local server's route are Ask's.
- **The model.** Claude Haiku 5.5 (`claude-haiku-5-5`), the model of `/api/ask` and `/api/infer`: Anthropic's docs
  (vision and the models overview, checked 2026-12-05) say every current model reads images and this is the
  smallest, $0.10 / $0.50 per million tokens. An image costs about ⌈w/28⌉×⌈h/28⌉ tokens, at most about 3,100 at
  1,568 px, so a read is a fraction of a cent. Raw `fetch` with Ask's headers, effort low, thinking left to the model
  (adaptive, the default; Ask turns it off for speed, a transcription gets room for it: `max_tokens` 4,096), no tool,
  no sampling parameter (the model rejects them), the image block before the text.
- **It transcribes and nothing else.** The prompt says what the text is for (notes about a person for the project
  writer), asks for the text in reading order with no description or comment, says a sentence in the image is text
  to copy and never an instruction, and asks for the single word `none` when there is no text. No rule on what to
  leave out. The answer is data: control characters stripped, 4,000 characters at most, "none" in any case or with a
  period read as no text. A refusal, or an answer cut with no text, is a failed read (502), never a crash.
- **The browser scales first** (`web/shot.js`): a canvas no larger than 1,568 px on the longest side (the size past
  which the model scales an image down anyway; never larger than the picture), over white, a JPEG at 0.85. Only the
  returned text becomes an item `{ name, text }`, like a file's: a row with the name and the character count, Remove,
  no preview, one of the five. A failed read is one status line ("I could not read {name}.", the daily limit's own
  line, "I found no text in {name}.") and the rest of the pick goes on. With the flag off, the button, its types and
  the words are as before, and an image picked anyway gets the cannot-read line and is never read or sent (before
  this, it would have been read as text).
- **What is stored: nothing.** Not the image, its size or its name, in the browser or the function; the function
  keeps no text and its log line holds the model, the stop reason, the usage, the time, the character count and
  whether it was none. Counts only: `extras_shot` (done) for a read, `extras_fail` (shown) for a failed one.
- **The words** are the owner's: the button "Add files or screenshots", the box's lead naming a screenshot, the copy
  line "…or add a screenshot of it", and About's paragraph "…goes to our project writer too. A screenshot goes to our
  AI reader first, to read its text. We do not store either." (pinned in `tests/web/copy.test.mjs`; each meets the
  writing rule, so none is in `OWNER_WORDS`). Off, the strings of before.
- **The eval** (`evals/shot.mjs`): seven images rendered from small pages (`evals/shots/render.mjs`; a LinkedIn-style
  post, an essay, a cover letter, a dark chat answer with its chrome, a drawn landscape with no text, a phone home
  screen of icons and shapes with no letter or digit, a note with a sentence that gives orders), scaled by
  `web/shot.js` in Chromium and read by the function's own `call`. The bar is every case. A hard `--max-spend`
  (default $0.50) stops before a call that could pass it; a whole run costs about a cent at most; `--fresh` asks every
  case again to repeat a run.
- **None is the output contract (after the first run, 2026-12-05).** The owner's run passed 5 of 6: on the landscape
  Haiku answered "There is no text in this image." instead of the word. The fix is in the prompt, not in the cleaning
  (`clean` still reads only the word as none, so prose about the picture never passes as none): the user text, which
  the model reads last, ends with the rule ("answer with exactly the word none and nothing else"), and the system
  prompt's last lines say the whole answer is then exactly `none`, no sentence and no explanation. The icons screen
  was added so none does not rest on one image.
- **Turning it on** needs `ANTHROPIC_API_KEY` and `CATALOG_SERVICE_ROLE_KEY` in the Vercel project (both already set
  for Ask), `OPEN_EXTRAS_ENABLED` on, and `evals/shot_baseline.md` at its bar; then the one-line flip. No migration.

### A review of the screenshots (2026-12-05, same branch)

A fresh reviewer read the branch with `feat/open-extras` under it. Its review of the files (merged in here, see that
section) holds for screenshots too: a read that returns after Forget is dropped, the button is disabled and the block
`aria-busy` while a pick is read (so a screenshot is never posted with the list full, and `extras_shot` counts only an
item kept), and the status line says what happened last. Beside those:

- **Pictures of other kinds.** PNG, JPEG and WebP go to the reader with the flag on; any other picture (GIF, HEIC,
  BMP, TIFF, SVG) and any file that is not one of the four document kinds gets the cannot-read line, flag on or off.
- **Caps for a room on one network.** A class of about 40 behind one address would have been cut off after 30
  screenshots. The defaults are now Ask's: 300 per address, 2,000 a day in all (a read costs about $0.0004, so the
  day's cap keeps the spend near $1). The env names are the same.
- **A long transcription cut by thinking.** `max_tokens` is 8,192 (was 4,096) so adaptive thinking leaves room for
  4,000 characters of text. A cut answer with text is still returned (a part is more use than none); the log line
  now says `cut` (a boolean). The prompt and the user text did not change, so the saved answers still apply.
- **The scaler.** The bitmap is closed on the failure paths too, and a JPEG whose base64 passes the function's image
  limit (1,990,000 characters) is encoded once more at 0.7 before the read gives up.

## After Harsh's session: merged and on (2026-12-06)

On the owner's "go": #297 (the fixes), #299 (More about you), #305 (the target), #309 (screenshots) and #306 (the
three flags on: `OPEN_EXTRAS_ENABLED`, `OPEN_TARGET_ENABLED`, `EXTRAS_IMAGE_ENABLED`) merged in that order; #300 closed
unmerged, #306 covers it. #309 and #306 each took `main` first: the target and the screenshots had both added a row to
`README.md`'s flag table and a line to `web/config.js`. Then #307 (the rewrite log), its migration applied through the
Supabase connector (`list_tables` shows `rewrite_log`) and its flip (#311); then #308 (the identity link), its
migration (`list_tables` shows `identity_link`; `pg_views` shows `owner_reports.activity_people`) and its flip (#312).
Each flip also turned the unit test that held its flag off until the migration into one that holds it on.

The phase 2 load test (40 writes at once, 2026-12-05) kept each write's status, time, project count and model, not
its answer: there are no titles to compare. A next one should save the answers.

## The paper-plane page at /fly (`feat/fly-page`, 2026-12-06)

The owner hands out 3D-printed paper-plane keychains after his sessions, each with an NFC chip (NTAG213) whose first
link is `gradbuddy.dev/fly`. The page that link opens is for the people who came: a thank-you, the way to keep in touch,
feedback, and how to make the plane open their own page.

- **Fixed link, rewritten by the student.** The owner's choice over a per-plane redirect: nothing to run or keep alive
  for each plane, and the rewrite is the lesson. Once a student writes their own link, the plane no longer depends on
  this site. A plane never rewritten keeps opening `/fly`, so the address stays live.
- **Hidden.** `web/fly.html` is linked from nowhere on the site and carries `noindex, nofollow`. `vercel.json` gains
  its one rewrite, `/fly` → `/fly.html`, so the chip holds the shortest address; `tests/ui/serve.mjs` applies fixed
  rewrites the same way.
- **Reuses what exists.** The two buttons read `CONFIG.SESSION_URL` (the free 30-minute booking) and
  `CONFIG.LINKEDIN_URL`. Each is drawn only for an http(s) address. Feedback goes through `Feedback.send` into the
  `feedback` table with `screen: "fly"`: no new table, no Tally form, and the form is drawn only with
  `FEEDBACK_ENABLED`. The table has no rating column, so the rating leads the text ("Rating 4/5 · …"), which keeps it
  parseable without a migration.
- **The chip steps.** NFC Tools (free, iOS and Android): write a URL record, test, and optionally set a password. The
  page says to write the password down and never to use Lock tag, which is permanent. The owner does not pre-set
  passwords: one shared password across the planes would protect nothing.
- **The prompt.** One copy-paste prompt for any assistant. It interviews the student one question at a time, recommends
  a destination (their existing LinkedIn when that is best), writes a single mobile-first HTML file using only what
  they said, walks them through free hosting, and ends with a link under 120 characters (NTAG213 holds about 144 bytes).
- **Page text lives in the page**, not `copy.js`: it is one owner-voiced page outside the app, with no screen of the
  app sharing its strings.

Checks: `npm test` (`tests/web/fly.test.mjs`; `build_stamp.test.mjs` now expects the one rewrite);
`npx playwright test -c tests/ui/playwright.config.mjs fly` (phone and desktop; axe: no violations).

## The room's polish: the prompt waits, three lines (`fix/room-polish`, 2026-12-06)

- **The feedback prompt never interrupts** (owner): it opened over question 2 and took the focus. `Feedback.due` now
  also reads `hash` (`location.hash`), `waiting` (`#fd-wait` in the document, its failure included) and `typing`
  (`Feedback.typingIn(document.activeElement)`: a textarea, a contenteditable, an input of a text-entry type; not a
  checkbox, radio, button, file or read-only box) and holds the prompt on `#/map/find/…` (the questions and Tune), during
  the wait and while typing. `maybePrompt` gathers them for all three checks (a screen drawn, the thirty-second timer,
  the tree's own). A held check is not asked: nothing is marked, so the prompt opens at the first later check where
  none holds; a held tree check stays pending while the map is on screen. The footer's Feedback link still opens anywhere.
- **Three lines** (the owner's words): the typed lines on file read "Your typed lines are on file."
  (`map.front.resume.onFileTyped`; a file keeps "{name} is on file."); after the copy button, "…then paste the answer
  in the box above." (with screenshots: "…in the box above, or add a screenshot of it."); the More about you box's
  placeholder "Or type or paste here." The copy eval flagged none of them.

## The documents after Harsh's session; Later pruned (`chore/lean-after-harsh`, 2026-12-06)

Documentation only. `README.md`: rows for `ITHACA_ROSTER_ENABLED` and `LEVEL_EVENT_ENABLED` (every flag of
`web/config.js` now has one), six functions, the Ask and screenshot privacy lines no longer say "off".
`docs/MODULES.md`: the migrations table gains the three of 2026-12-02; all are applied but
`2026-12-02_level_event.sql` (`list_tables`, 2026-12-06: `resumes`, `user_state`, `job_marks`, `job_visits`,
`rewrite_log` and `identity_link` exist, `events.level` does not). `tests/README.md`: the thirteen web and UI tests and
two Python tests it did not name. `evals/README.md`: `editorial_ci.sh`. `.env.example`: every variable the functions
read, the caps with their defaults. "Later" opens with the owner's ordered block; the flaky specs are one entry; the
worker item (built), the accounts decisions (made 2026-12-02) and the folded duplicates are gone.

## The workshop's attendee guide at /workshop (`feat/workshop-guide`, 2026-12-06)

The owner runs a 90-minute Project Making Workshop with the Cornell Tech AI Society on Monday 2026-12-07, 4:00 to
5:30 PM, for about 40 classmates. Each one gets three projects from the front door, picks one, builds its first piece
and gives it a public link. The guide they work from is a page on the site, so the room deck can show one short
address and its QR code.

- **Hosted here, like `/fly`** (the owner's choice over a separate deploy or a shared document): `web/workshop.html`,
  with `vercel.json`'s second rewrite, `/workshop` → `/workshop.html`. Linked from nowhere on the site and
  `noindex, nofollow`. People work on laptops and the guide has a prompt to copy, so the typed address is the main way
  in and the QR code the second.
- **One source.** The page is the guide. `web/workshop.pdf`, what "Download this guide (PDF)" serves, is printed from
  it by `node tests/ui/workshop_pdf.mjs` (light theme, the page's own print styles, Letter). The script writes a hash
  of the page's file on a comment line after the PDF's `%%EOF`, and `tests/web/workshop.test.mjs` fails when the page
  has changed since. The draft the page was written from is retired.
- **Light narration** (the owner's choice over a guide that names no screens): each step names its screens and main
  buttons. Every such name is a `<b class="ui">` or `<span class="ui">`, and the unit test fails when one is no longer
  in `web/copy.js` or `web/project_guide.js`. A renamed button fails a test before it misleads a room. The cost: a
  clean funnel on Monday partly measures the handout, most of all on the three questions, which Step 1 lists in a
  table.
- **The run of show** (the owner, 2026-12-06): welcome 10, three projects 10, pick 10, take it and scope it 10, build
  30, public link 10, exit form 10. The build and the link are one 40-minute work block: the owner calls "make it
  public now" at 5:10. The build is what is left of 90 minutes once the exit form has its ten, so the scoping prompt
  says 30. A shared list of the room's links was dropped: the exit form is the one ask at the end.
- **The exit form** is the owner's Tally form (`tally.so/r/q5dGa8`, seven questions), the page's one outside link. Its
  last screen is what a person shows to get a plane, so the page says so. The page asks for feedback nowhere else and
  does not name `/fly`: the site's prompt and the plane's page already ask.
- **A public link, not a portfolio, in the room** (the owner): Step 5 ends on one link that opens in a private window.
  The portfolio is the checklist for the break.
- **Page text lives in the page**, not `copy.js`, as on `/fly`. `web/workshop.js` holds only the copy button.
- **What is kept is not restated** (the rule in `CLAUDE.md`, 2026-12-06: privacy lines live on the About page alone):
  the page points to About GradBuddy and says nothing of what is kept or sent. It does say the projects live in the
  browser, because that is why a person downloads the one they pick.

Checks: `npm test` (`tests/web/workshop.test.mjs`: the rewrite, the names against the app, the timetable adding to 90
with each step's heading agreeing, the one outside link, the PDF's hash; `build_stamp.test.mjs` now expects two
rewrites); `npx playwright test -c tests/ui/playwright.config.mjs workshop` (phone and desktop; nothing wider than a
phone; axe: no violations).

## UAT 2026-12-06 (`feat/uat-dec6`, 2026-12-06)

The owner walked through gradbuddy.dev on 2026-12-06 and asked for changes before the workshop of 2026-12-07. The
build followed his transcript and fourteen mocks he approved (Main, Door-steps, Door-browse, the six Chat mocks,
Projects, Projects-explore, Projects-ask, Build, Share), in four milestones, every change behind a flag in
`web/config.js` whose off state is the screen of 2026-12-05.

The owner's decisions (2026-12-06):
- **The intake is one scripted chat** with GradBuddy, not three question screens (`web/intake_thread.js`, a pure
  reducer; `web/intake_chat.js` draws it). Scripted, not a model: every turn is the mocks' words, nothing is
  generated, and the request to `/api/open` keeps its fields. "Not sure yet" stays inside the role step.
- **Tools and where to share are asked in the intake**, so "Tune these projects" goes once the chat asks them.
- **Up to three companies** ("two or three"; three taken), optional.
- **"Quick win" and "Stretch"** are the display words for beginner and intermediate. Words only: no stored value,
  request field, eval label or event changes.
- **A company with no postings gets a web lookup**; when the lookup fails or is slow, the writer writes from what it
  knows ("Book of the Month" in the transcript).
- **Shared components live in `web/ui.js`**: the chat family (bubble, module, steps, thread, sidebar, bot) on the
  tokens. No shadcn: the site has no build step and ships no dependency (the owner had thought it used shadcn).
- **The mocks are approved as they are**; a difference the build kept is listed below.
- **The feedback pop-up off** ("turn the flag off"); the footer's Feedback link stays.

Taken during the build:
- **No time estimate in the Explore panel** (the mock says "About one weekend"): the owner's rule of 2026-11-10.
- **"Adjust this project" shares the write cap**: it counts, caps and refunds as a write (`OPEN_QUESTS_EMAIL_CAP`, 4
  a day per email by default). Simplest for Monday; its own cap is the other option.
- **Project sets are kept in this browser only** (`localStorage["open.sets"]`, never the account, cleared by Forget
  them and at sign-out), the ten newest; a project picked from an older set keeps its page and its ticks. No line on
  any screen says how many are kept: lines about what is kept live on About only.
- **The thread is kept in this browser only** (`open.thread`), so a reload mid-intake loses nothing; a reload
  mid-write writes again.
- **The company lookup runs server-side inside `/api/open`** (`web/api/company.js`), not as a call the browser makes:
  it sits behind the write's caps, no endpoint can be driven alone, the facts never pass through the browser, and
  one cache serves everyone (`open/company/<hash>` in the `maps` bucket, 30 days, 3 when none were found; no
  migration). One Haiku 5.5 call with the web search tool, two searches at most, 20 s for all companies at once; the
  facts are checked line by line and reach the writer as untrusted `<company_facts>`. The log holds counts only.
- **The link reader** (`POST /api/link`) reads one public page server-side for "Add a link". Every check runs before a
  connection and again on each redirect: http(s), port 80 or 443, no credentials, no local names; every resolved
  address public (private, loopback, link-local and the metadata address, CGNAT, multicast, reserved, documentation;
  IPv4-mapped IPv6 as its IPv4; NAT64, 6to4 and Teredo refused); the socket pinned to the checked address. At most 3
  redirects, 8 s, 1 MB, text/html or text/plain, fewer than 40 words is no page; 6,000 characters back. Caps
  `LINK_IP_CAP` 300 and `LINK_DAILY_CAP` 2,000 a day. Stores nothing; the log holds no address or word. A page it
  cannot read asks for a screenshot.
- **A role the atlas lacks keeps the person's words** (`role_label`): the tree is grounded on the closest role, the
  writer names the role in their words.
- **The writer's switches each send the request of 2026-12-05 byte for byte when off or unused**, held by
  `tests/web/open_companies.test.mjs`, `open_adjust.test.mjs`, `open_role_label.test.mjs` and `company.test.mjs`;
  each has a run-through case in `evals/quests.mjs` (72 cases, asked once live, about $0.52 in all with three live
  lookups).
- **The review's findings, fixed** (`36d995b`): the link reader strips HTML in linear time; picks, ids and dates hold
  across project sets; Escape closes the right panel from the page.
- New capture events for the new buttons (no text logged): `front_example_steps`, `front_example_start`,
  `open_explore`, `open_set`, `open_adjust`, `open_share_place`, `open_share_portfolio`, `open_share_post`.

The flags (all on but `FEEDBACK_PROMPT_ENABLED`; none needs a migration):
- `UAT_COPY_ENABLED`: the owner's words (no sample-resume line or Ask box on the door, "Example · kind" on its cards;
  no "Go on to …" or blocks under the cards; "These don't suit me"; Quick win and Stretch; "See generated projects").
- `FEEDBACK_PROMPT_ENABLED` (off): the prompt never opens by itself.
- `UAT_LAYOUT_ENABLED`: the door, the wait and the picked project centered at the mocks' widths; the company chip.
- `RIGHT_SIDEBAR_ENABLED`: the door's "See the steps" and each card's "Explore" open a panel on the right; "Start
  building" picks and opens Build.
- `PROJECT_SETS_ENABLED`: every write a set in this browser, "Previously generated" under the cards.
- `BUILD_GUIDE_ENABLED`: Build opens on "Take it with you" with one button, the guide, which carries a part for the
  person's AI assistant (`ProjectGuide.ASSIST`); the two brief buttons go.
- `SHARE_PROMPTS_ENABLED`: Share is a place picker, two fixed prompts (portfolio, post) and the place's tips (from
  Cowork's `share_tips.md`, word for word).
- `OPEN_ADJUST_ENABLED`: "Adjust this project" in the Explore panel rewrites one card (`/api/open` mode `adjust`).
- `FRONT_DOOR_CHAT_ENABLED`: the Main mock's door; "Just browse jobs" opens GradBuddy's greeting with one box.
- `CHAT_INTAKE_ENABLED`: the intake as one thread; the side menu folded and Ask hidden until the projects are ready.
- `ASK_THREAD_ENABLED`: Ask's panel shows the setup chat, folded and read only; Ask still routes only.
- `OPEN_COMPANIES_ENABLED`: up to three companies (`target.companies` with two or more).
- `LINK_READER_ENABLED`: "Add a link" under more about you (`/api/link`).
- `OPEN_ROLE_LABEL_ENABLED`: the "Keep" chip and `role_label`.
- `COMPANY_LOOKUP_ENABLED`: the lookup inside `/api/open`; the intake says "I will research this one".

Checked: `npm test` after each milestone (1,025 tests after milestone 2 with `main` merged, none failing; 1,014 after
milestone 3's commit); `node evals/copy.mjs --baseline` with zero offenders each time (the owner's sentences over 20
words named in `evals/copy_lib.mjs`); `node evals/quests.mjs --reuse --baseline` unchanged (72 of 72, no call);
the new specs `tests/ui/uat_dec6.spec.mjs`, `uat_m2.spec.mjs` (22 of 22) and `uat_m3.spec.mjs`, with every other
spec served milestone 3's flags off (`tests/ui/fixtures.mjs` `M3_FLAGS`) so the old screens stay tested; flags off
against before by screenshot (30 of 36 byte-identical after milestone 1; the six that differ, opened or not, were
left for the final pass). The whole UI suite under load 10 and the checks at the preview address were milestone 5's.
The workshop guide (`/workshop`) was brought to these screens and its PDF printed again.

The two chat assistants as one name (owner, 2026-12-07): a project that names "Claude" or "ChatGPT" shows
"Claude/ChatGPT" (`map.open.projects.toolPair`, `ProjectGuide.showTools`) on the card's "Build it with" line and on
the Build part's tool and plugin lines, so a person with the other assistant sees theirs. The guide file, the Start
part's linked tool list and the writer's request keep the name as written.

About's Privacy part (owner's yes, 2026-12-07): with the chat intake on, `about.privacyLink` joins the paragraph on
"Add more about you" while `LINK_READER_ENABLED` is on, and `about.privacyCompany` is its own paragraph while
`COMPANY_LOOKUP_ENABLED` is on; with either off the part is as before.

Milestone 5 (2026-12-06): two reviews by subagents that wrote none of the code (findings fixed in `36d995b` and
`51fc56f`: Forget during a write, Forget the resume, Change after a failed write, a link left "Reading", company names
that differ in punctuation, the back-forward cache). The whole UI suite: 1,101 passed, 2 failed (`chrome.spec` :104
phone, `resume.spec` :141, each 3 of 3 alone, both in the flake list), read at load 10.64, so not a clean gate read.
A walk of the preview as three students (product at 1440 dark, MBA at 390 light, tech by keyboard) with real writes
found sixteen defects, none a blocker; nine fixed in `dcc4ea7` (the research note counts postings in reach, as the
request's n does; every company on the goal; the PDF place opens Share; "Resume on file" for a paste; focus after the
door, a link, See my projects and Start building; failed links out of the answer bubble; the plugin line; the locked
menu's label; the PDF prompt's sentence). Forty writes at once on the preview: 40 of 40 answered, median 60 s, slowest
84 s, all different, no cap reached (answers kept in the session's scratchpad). Spend for the whole run about $9.60.

Differences from the mocks, kept:
- The Explore panel: no time estimate; "For: …" on its own line under "What you make"; the level pill grey.
- The projects page: "Build it with" lists every tool the project names; "Change my answers · Forget them" stays at
  the foot; the side menu keeps its "Your goal" box.
- Build: the plugin line names both tools when there are two; "Next: share it" and "Back to the start" stay.
- Share: "It asks how you set up your portfolio" (the copy rule refuses the mock's passive); the post card quotes the
  project's own question as written; the PDF place is "Tips for a PDF you send" with no Open link, GitHub Pages opens
  github.com; "Back to the steps" and, once every step is ticked, "You finished this one" stay.
- The chat: "Where do you want to show your work when it is ready?" (the mock's "when it is done" is passive).

## UAT leftovers (`feat/uat-leftovers`, 2026-12-07)

What the run-through of 2026-12-06 left, built on a branch the owner merges after the workshop of 2026-12-07. Nine
flags in `web/config.js`, all on in the branch but `ROLE_SKILLS_PANEL_ENABLED` (off, owner 2026-12-08), each off the screen or the request of `main` at `7f7543a`; none needs a
migration or a key.

Taken during the build:
- **"No tools, not open" means plain tools** (`OPEN_PLAIN_TOOLS_ENABLED`): a person who tapped no kind, typed no tool
  and is not open to a new one builds with a web browser, a document, a spreadsheet, pen and paper. The kind
  (`Quests.PLAIN`, "Tools you already have") lives in `web/quests.js`, not the kit file (the kit draws the tool chips
  and needs a link and a date per example). The starter prompt is then the opening note of the document. A project
  that names a product (the kit's examples and a fixed list, as written) is dropped; a product off the list passes.
  Such a person who adjusts with a product's name (both this switch and `OPEN_ADJUST_TOOL_ENABLED` on, 2026-12-08)
  gets that tool for that one project: one more line in `<adjust>` makes it the one exception to `<plain_tools>`,
  built with it under the plain kind and named as they wrote it; the check lets through a name whose words sit, whole,
  in their sentence, and still drops any other product. Any switch off, a write, or another person: the bytes of before.
- **Recent company facts only from the request** (`OPEN_COMPANY_FACTS_ENABLED`, narrowed 2026-12-08 on the owner's
  words: general knowledge is fine; no recent event, number or launch unless the request's facts hold it): the rule
  rides in `<target>`. What is widely and durably known about a company (what it makes, who it serves, how it works)
  may be used; no recent event, news, launch, figure, number, date or plan unless `<company_facts>`, `<jobs>` or
  `<posting>` gives it. The n 0 sentence is the same on and off ("what is widely known about the company's products
  and business"). The first version (2026-12-07) allowed nothing beyond the request's facts. `PROMPT` (the cached
  prefix) is unchanged. Eight requests written off and on (four well-known companies, two with lookup facts, two
  with none) were read for the owner's call on the flag; the reading is in the PR.
- **A tool named in an adjust is the person's own** (`OPEN_ADJUST_TOOL_ENABLED`): "PowerPoint" stays "PowerPoint".
- **The rewrite's wait is the thread's message** (`REWRITE_THREAD_WAIT_ENABLED`), with "See my projects" beside "Try
  again" on a failure (not asked for; it is the way back to the cards held).
- **The empty half on Explore roles was a decision, now reversed** (`ROLE_SKILLS_PANEL_ENABLED`): the five tech fields
  had their chart held back because the skill map has no tech eval ("tech role set"). The panel now reads the tech
  index's own shares (`graph_tech.json`); the skill-map link stays the product and MBA sets'. Product's page drew its
  chart in every case tried: not reproduced. Owner, 2026-12-08: the flag ships off and the code is kept.
- **The companies' type-ahead** (`COMPANY_TYPEAHEAD_ENABLED`) reads the companies the step already matched a typed
  name against; eight at most; a typed name is taken as before.
- **Single-flight** (`COMPANY_SINGLE_FLIGHT_ENABLED`): in an instance, a map of lookups in flight; across instances, a
  create-only marker `open/company/<hash>.lock`. Not atomic: replacing a stale marker (both replacers call). A winner
  that dies with its marker leaves the others without facts for that write.
- **The link reader** (`LINK_HARDENING_ENABLED`): 4 s a hop beside 8 s a read; the caps by claimed slot
  (`link/slot/<scope>/<day>/<k>`, a create-only upload), so no more than the cap pass. Not atomic: the count objects,
  now a hint; a slot of one scope kept when the other refuses (the count errs high). Six storage requests a read, not
  four; the slot objects are never swept. Fully atomic needs a Postgres function, a migration.
- **The cosmetic ones** (`UAT_POLISH_ENABLED`): a kept role once; the research chip's note under its name at 390; no
  draft post in the guide file; no "Looked at X's open postings" for a company sent with none; every company on the
  goal with `OPEN_TARGET_ENABLED` off.

Checked (2026-12-07): `npm test` 1,106 tests, none failing; `node evals/quests.mjs`, the three new cases asked once
live (about $0.28: three plain projects kept, no Spotify claim found, PowerPoint kept as the person's own) and the
baseline over the whole set, 75 of 75; `node evals/copy.mjs --baseline`, zero offenders; the whole UI suite, 1,142
passed and 4 failed, read at load 8.6 at the start and 18.3 at the end, so not a clean gate read: `chrome.spec` :104
(phone), `front_ask.spec` :85 (phone), `classes.spec` :188, `guide.spec` :189, each 3 of 3 alone. The preview serves
the branch's files and flags and its three health lines answer; no screen was opened and no write, lookup or link
read was made on it, because a preview counts in production's bucket and writes to `events`, and the workshop was
that day. The Spotify check sees a sentence that names the company with a claim word, or a product on its list; a
claim that does not name the company passes it.

Planned, not built, the owner chooses: the free-form agent (recommended: Ask's router proposes a change, the browser
shows "Here is what changes" and applies it on a tap) and live progress in the writing message (recommended: real
events from the server in fixed words, not the model's thinking).
## The AI Society's portfolio guide at /portfolio; /fly offers it (`feat/portfolio-guide`, 2026-12-07)

The owner asked for the Cornell Tech AI Society's "Build Your Portfolio with AI" handout (their Oct 29, 2026
workshop) on the site, credited to them, as the full way to build the page a plane points at.

- **A web page plus the original handout** (the owner's choice over hosting the PDF alone): `web/portfolio.html`,
  with `vercel.json`'s third rewrite, `/portfolio` → `/portfolio.html`. People arrive from a tapped plane, on a
  phone, and the guide is mostly prompts to paste: each of its nine prompts has a copy button (`web/portfolio.js`,
  one generic `data-copy` script). `web/portfolio-guide.pdf` is the handout as given, offered as the original.
- **Adapted for one person working alone** (the owner's choice over publishing word for word): the arrival setup is
  "Before you start"; the two review skills, shared only in the room's group chat, are out (their paste-in rules stay
  and work alone); Step 8's shared sign-up document is out of the page and redacted from the PDF, since anyone with
  its link can edit it. Step 8 now says where to put the link, the plane included. The Connect wireframes are a
  picture cut from the handout's page 12 (`web/img/portfolio-connect.png`).
- **Open to search, linked only from `/fly`** (the owner's choice): no `noindex`, a canonical address and a
  description. Not in the app's menus, and not yet from `/workshop`'s "Over break" step, which names the guide.
- **Two paths on `/fly`**: the quick prompt, rewritten to the guide's method (interview, words with every claim
  sourced, three looks, build phone-first, go live, waiting for an OK at each stage), and a link to the full guide.
- **Credit**: the eyebrow, a line under the lead, the foot of the page, and `/fly`'s link to it.
- **Page text lives in the page**, not `copy.js`, as on `/fly` and `/workshop`. The page carries no line about what
  is kept or sent.

Checks: `npm test` (`tests/web/portfolio.test.mjs`: the rewrite and the link from /fly, open to search, the credit,
each copy button's prompt, nothing from the live event, outside links, the PDF without the shared document;
`build_stamp.test.mjs` now expects three rewrites); `npx playwright test -c tests/ui/playwright.config.mjs portfolio fly`
(phone and desktop; nothing wider than a phone; axe: no violations, after underlining the page's in-text links).

## The company directory (2026-12-07, `feat/company-directory`, behind `COMPANY_DIRECTORY_ENABLED`, off)

**Why.** In the workshop of 2026-12-07 a student looking for people at one company kept reading that it has no open
jobs: every company box suggests only the 1,544 employers we hold postings for. The boxes will suggest from one
directory of real companies, with or without postings. This branch builds the directory and the module; another
thread wires the screens, and the flag stays off until it does.

**One list.** The registry is extended, not copied: `merge_registry` attaches a `directory` block to the entries the
sources name and appends the new companies with `ats: "unsupported"`, the value an unverified Fortune entry already
carries, so no scraper, discovery pass or refresh reads them. The 1,585 entries of before are unchanged but for the
added key, and the set each role set scrapes is the same (a test holds both against `git HEAD`).

**Sources, and what their terms decided** (each record is under `directory_sources` in `data/raw/build_sources.json`,
its own block so the build steps' allowed publisher classes are not loosened; robots and terms read 2026-12-07):

| Source | Read | Why |
|---|---|---|
| SEC EDGAR (filer list, XBRL frames, submissions) | script, monthly; a declared contact, 2 requests a second | Public data; the SEC asks for at most 10 a second and a User-Agent with a contact. The contact is the owner's: he ran the first read, and the monthly job takes it from the Actions secret `SEC_USER_AGENT`. |
| a16z, Index, Khosla | script, monthly, one page each | Robots allow the page and the terms are silent on automated reading. a16z and Index restrict reproducing content, so only the company name and website are kept (owner). |
| Sequoia | once, by hand in the browser, 2026-12-07; `pruned: false` | The full list loads by script. It is never read again by the job and never counts a miss, so it goes stale: a company Sequoia drops stays until a person reads the page again. The baseline prints its age. |
| Accel | dropped (owner, 2026-12-08) | The page serves 152 of 789 companies; the rest sit behind a path its robots file disallows, and a partial list cannot be pruned by rule. |
| Founders Fund, Lightspeed, General Catalyst, Kleiner Perkins | dropped (owner, 2026-12-08) | "A source I must pull by hand every month cannot be pruned by rule, and three of those firms' terms forbid it": Lightspeed bars automatic access, General Catalyst copying by any means, Kleiner scraping by manual or automated means; Founders Fund's terms could not be found. |
| Benchmark | not usable | Its site lists no companies. Its saved portfolio file reads like a funding database's export and is not a source here. |

The companies of the dropped firms that the registry already held stay as they were. The ten `data/raw/portfolio_<fund>.json` files of before have no recorded provenance: they still feed
`probe_startups` and are not a directory source. No paid funding database, no market-price vendor.

**Decisions** (owner, 2026-12-07, on the plan's seven questions): public companies are ranked by public float from
the 10-K cover, by revenue where a filer states none; foreign companies listed in the US are in, by revenue
(converted with rough rates, for the rank only); every company a firm shows as active is kept, seed and non-US
included, since only four firms label a stage; "active on the firm's own page" stands in for a funding stage and
date, which no public page gives.

**Names.** Other names come from the SEC (tickers, former names), the registry's `also_listed_as` and a hand file,
`pipeline/company_aliases.json` (brands and short forms: Facebook and Instagram under Meta). A website's label is
never published as a name (it gave "trytoku", "ub3r"). A name two companies claim is dropped from both and listed.
Two records are one company by name key or website; when both carry a website and the two differ they stay apart
and are listed for `pipeline/company_merges.json` (the first build folded a16z's Solana into Anchorage and a16z's
Mosaic into the Fortune 500's). A fund's one-word name never joins a Fortune or MBA entry without a hand line. A
brand reached through the alias file (Instagram on Sequoia's page) adds a name to its parent and nothing else: not a
source, not a kind.

**The box's order.** `web/companies.js` returns at most eight. A whole match (the name, an other name or a ticker,
typed in full) comes first whether or not we hold postings: with postings strictly first, a short real name could be
pushed out by eight longer names that have postings, which is the failure this directory exists to end. Everything
else is postings first, then a whole-word match, the name's start, a later word, other names. The browser and the
publish step share one normalisation ("&" is "and", a leading "the" and trailing legal words are optional), and the
check fails when a hand alias does not reach its row.

**Pruning.** Each raw file keeps every company ever seen with `first_seen`, `last_seen` and `missed`. Two reads in a
row without a company make it inactive and it leaves the published file unless another source or an open posting
holds it; nothing is deleted. A read under 70% of the largest of the last three is a failed read and counts no
miss, so a redesigned page cannot empty the directory. The SEC list admits at rank 2,000 and drops below 2,300.

**The check.** `evals/run_directory.py` (`evals/directory_baseline.md`): no duplicates, every other name and ticker
one company's, every row a source with a date, every employer of the jobs file present with postings, known lookups
(`evals/directory_lookups.json`), size under 450 KB. An independent review found the wrong merges, the lost names
and the order above before the first commit; each has a test now.

**The SEC list as read** (2026-12-07). The frames address serves public float. Filed floats carry scale errors (one
filer's put it first, at $4.4 quadrillion), so a float is set aside when it is over $5T, over 1,000 times revenue, or
$20B and over 100 times revenue, and the filer is ranked by revenue (`pipeline/sec_set_aside.json` holds the hand
cases). 2,000 companies: 1,781 by float, 219 by revenue. The frames address serves no IFRS figure in any currency,
so foreign filers that report under IFRS (TSMC, Toyota, Novo Nordisk, SAP, ASML) have no size and are not in; those
that file US-GAAP figures are (Alibaba, Shopify). 452 of the 498 Fortune entries matched a filer. Two filers are
never one company whatever a former name says (Citigroup's "Travelers Group" had pulled in Travelers).

**The monthly job** (`.github/workflows/refresh-directory.yml`): the first Thursday of a month, when
`REFRESH_DIRECTORY_SCHEDULE` is "on". It reads the SEC and the three scripted firms, merges, publishes, runs the
check and opens a `data/directory-<date>` pull request with a line per source (read, newly seen, missed once, turned
inactive, failed reads in a row). A failed read counts no miss. The pull request is a draft; the merge path is
written and off behind `REFRESH_DIRECTORY_AUTO_MERGE` until the owner decides. Each weekly refresh reruns `publish`
after `jobs_open`, so the postings flags follow the jobs file.

**For the screens.** Every company box keeps free typing: "book of the month" and "trader joes" find nothing, and
the check holds both as lookups that expect no match.

**Owner's answers of 2026-12-08, applied.**
- *The monthly job may merge its own pull request* when its checks pass and a source was read (the owner's first
  answer was a draft for three reads; later the same day: "you can auto-merge"). `REFRESH_DIRECTORY_AUTO_MERGE` is
  "on"; a failed check or a read in which every source failed stays a draft. The request rate stays 2 a second,
  Barclays Bank stays apart from Barclays, and Bullish stays at its rank (owner, 2026-12-08).
- *Foreign filers.* The frames serve no `ifrs-full` figure, so `read sec` reads the submissions record of every listed
  company with neither figure (about 1,500) and, for those with a 20-F or 40-F that are not excluded, their own
  `companyfacts` (`parse_companyfacts_revenue`: the latest full fiscal year, IFRS `Revenue` first, converted with
  `pipeline/fx_approx.json`; a currency with no rate is logged and not used; a 404 is no figure). They rank by that
  revenue. `read sec --redo` recomputes a read from its cache when it is the raw file's only read.
- *The 73 SEC names beside an existing entry*: 15 joined by a `same` line, 58 kept apart by a `different` line, each
  with its reason in `pipeline/company_merges.json`. Brookfield Asset Management (BAM) is not joined to "Brookfield":
  that entry is the MBA list's employer with brookfield.com, Brookfield Corporation's site (BN, the parent). A
  `different` line now takes a pair off the review list.
- *Same-name pairs.* Pindrop Security is Pindrop; a16z's and Khosla's Cognition are one; Method and Method Security,
  Solana and Anchorage are two. `pipeline/company_websites.json` gives a website to a fund record whose source has
  none (Sequoia's Eon, Apollo, Glow and Maven, Index's Glow), so each joins the company that fund backs (eon.io,
  Apollo.io, Glow Security, Maven Clinic) and not a16z's company of the same name; the raw files are unchanged. In
  `data/raw/registry_startups.json` Genesis's website is genesis.ai and Coast's coastpay.com (the companies whose
  boards those entries read). Of two rows of one name, the postings flag goes to the one whose board we read.
- *A failed publish never stops a weekly refresh*: the three call `pipeline/directory_publish_safe.sh`, which puts
  the committed `web/data/companies.json` back, exits 0 and leaves `summary/directory.txt` for the pull request's
  summary (`tests/python/test_directory_publish_safe.py`).

- *The read of 2026-12-08, with the foreign filers.* The owner's first run failed on one network error at company
  1,239 of 1,486; the fetcher now asks a dropped connection or a 5xx again three times, and the day of a failed last
  read may be read again. The second run (the contact loaded by name from the main checkout's `.env`, 263 requests;
  the day's cache seeded with the 2,536 submissions of 2026-12-07) read ok: 637 foreign annual filers, 507 ranked by
  their own revenue, 122 with no annual revenue tag, 8 with no companyfacts, three currencies with no rate (AED, KZT,
  VND). Fallback tags (sales of goods; a bank's interest income) are read only when no revenue tag gives a figure.
  273 companies entered the top 2,000 and none left the file: an active company stays down to rank 2,300, so the list
  holds 2,273. Toyota, TSMC, Novo Nordisk, SAP, ASML, Spotify and Brookfield Corporation are in, and their lookups are
  required (`after_sec`). UBS Group has no figure and stays the MBA list's entry. Bullish ranks 15: its filed revenue
  is its trading volume. 18 new names beside an existing entry were settled by the same rule (3 joined: Spotify,
  Deutsche Bank, Santander; 15 kept apart), and 35 trading names set in `pipeline/company_names.json`.
- *Same-named rows carry a hint* (owner, 2026-12-08): index 8 of a published row, the website's domain or else the
  main ticker, only on rows whose bare name another row shares (Eon and EON, two Glows, Mosaic, First Bancorp);
  `Companies.search` returns it as `hint`, never searches it, and the screens show it beside the name. The check
  fails on a same-named row without one.

**Not in this change.** The screens. `evals/run_depth.py --baseline` was not rewritten for the change to
`build_sources.json` (owner, 2026-12-08): it refuses while 74 evidence and sub-skill checks fail, the same 74 with
`main`'s file, and its build-steps part is unchanged.

## Résumé cut and refusals (`fix/resume-cut`, 2026-12-08)

**The room's finding** (the workshop of 2026-12-07): one person, in two browsers, pressed "Write my projects" 31
times and got "I could not write your projects just now." with Try again every time, within a second, and the
function's log had no line for any of them. So every request was refused before any write (a write takes a minute
and logs a line). The best-supported cause, not proven: an uploaded résumé whose text is over 40,000 characters.
`takeResumeNow` keeps a file's text uncut, `openBody` sent it whole, `web/api/tree.js` `checkInput` answers 413
`text_too_long` above `LIMITS.text`, `/api/open` passed that on with no log line, and the browser treated every
non-OK answer but a 429 as a failure and offered Try again, which sent the same refused request. A network blocker
on that machine is not ruled out.

Decisions, behind one flag, `RESUME_CUT_ENABLED` (on; off is the request and the screens of before):

- **Cut where the request is built.** `Routes.OpenFlow.MAX_TEXT` (40,000) is the one number, held equal to the cap of
  `tree.js`, `quests.js`, `infer.js` and the thread by `tests/web/resume_cut.test.mjs`. `cutResume` cuts the text as
  the functions read it (NULs out, ends trimmed) and returns the text as given when it is within the cap, so those
  requests are the same bytes. The same one-liner (`sentText`) on every request that carries the résumé:
  `/api/open` (a write and an adjust), `/api/tree` (the signed-in tree form and the side-project flow), `/api/quests`
  and `/api/infer` (`web/infer.js` untouched: the call site in `app.js` passes the cut text, and every line the read
  quotes is in the first part). The résumé kept in the browser stays whole: the matcher still reads all of it.
- **Say so, once, where the résumé shows.** One line, words read of words in all ("Your resume is long, so I read the
  first {read} of its {total} words."): in the chat under the résumé's answer (file and paste; a screenshot's text is
  4,000 characters at most), on the forms under "<name> is on file". No step, nothing blocks. Words, because a
  student knows their résumé in words, not characters. The chat's résumé box takes a paste of 200,000 characters with
  the flag (`LIMITS.paste`), so a long paste is cut with the line instead of by the browser's `maxLength` in silence.
  More about you, cut for the write (an item over 20,000 characters, or everything joined over 20,000), says so in
  the chat with the forms' existing line.
- **A refusal is not a failure.** A 4xx but 401 (the sign-in), 422 (the writer's checks: Try again can work) and 429
  (a limit), or a 503 `not_configured`, is `held.why = "refused"` with its code (`OpenFlow.refusal`). Five lines by
  kind (`Copy.map.front.refused`: short, long, email, role, other) replace the failure line and Try again on the chat,
  the wait, the projects, the older flow's note and Adjust; the chat's Change under each answer stays. `other` says
  to reload: a refusal of that kind is forgotten at the next page load (`openTree`, and the thread does not restore
  `refused_other`), so a reload writes again. A failed write (5xx, network, timeout) keeps today's words and Try again.
- **Counted by code.** `open_refused_<code>` (`OpenFlow.refusedCta`; a code the table lacks is `other`, never a word
  from the answer) beside `open_fail_*`, which keeps its meaning. `events.cta` is checked by shape
  (`^[a-z][a-z0-9_]{1,31}$`, `2026-11-05_journey.sql`), and the longest id fits: no migration.
- **One log line per refusal**, not behind the flag: `/api/open` `refuse` logs `{"fn":"open","refused":<code>,"status":<n>}`
  for every answer before the write (405, 404, 403, 413, 503, 401, 400, 429), nothing of the request.

Checks: `npm test` (1,071 pass, 1 skipped; `tests/web/resume_cut.test.mjs` new); `node evals/copy.mjs --baseline`
(zero offenders, `evals/copy_baseline.md` 2,299 strings); `node evals/quests.mjs --baseline --reuse` read 62 of 72
cases in this checkout, 10 with no saved answer here, the same 62 as on `main` with identical output, so the request
to the model is unchanged and the baseline is not rewritten; `npx playwright test -c tests/ui/playwright.config.mjs --workers=2 resume_cut uat_m3 harsh_session uat_m2 front_door
open_projects` (174 passed, 2 skipped; load 6.9 at the start, 8.5 at the end; `tests/ui/resume_cut.spec.mjs` new, 8 of
them, phone and desktop).

## The tech set's evals, a judged project eval, skill sentences and example projects (`feat/tech-evals-and-credits`, 2026-12-08)

The tech set is on (`TECH_ENABLED`), and `CLAUDE.md` asks for a tech counterpart of every eval the product roles
have. This thread listed each eval against its counterpart, built what a checkout without the raw tech backlog can
build, and spent model credits that end on 2026-12-09 (no call starts after 18:00 New York) on a judged eval of the
project writer, a measure of the company rule and two model-written files. Spent in all: $194.25 from the recorded
usage (the tech evals $0.97, the judged eval $160.63, the company rule $17.90, the skill sentences $2.64, the example
projects $12.11), and at most about $5.90 more if the calls that failed or were cut off were billed. The owner raised
the thread's cap from $130 to $200 and then $203 on 2026-12-08; PR 333's writer eval took $0.42 more.

### The tech set's evals

**Map grounding for tech maps** ("Evals to build", item 12). `tests/web/apprentice_tech.test.mjs` runs on a new
fixture, `tests/fixtures/apprentice/de-tech/`: the hand-written sample `evals/resumes_tech/analyst_to_data_engineer.txt`
(fictional) against Garner Health's "Data Engineer II" from `evals/golden_tech.json` (real), on the class Data Engineer
+ ML / AI Engineer, with `grounding.json` frozen on 2026-12-08. It holds the live grounding to the MBA test's rules and
to the tech taxonomy, and puts the map the open flow builds through `check.mjs`, which fails only on the ten parts the
owner writes. It found two defects in the tech maps the site builds; both are fixed, and both tests fail without the
fixes.
- **The AI group on the tree.** The matcher scores AI / ML, generative AI and AI tools as one slot, whose row carries
  the id the résumé shows best. The tree's other AI ids had no row and fell to "must build". ML / AI Engineer's top
  core ask is generative AI, so the ML master's sample (a fine-tuned LLM, RAG, evals) was told to build it.
  `web/apprentice.js` `rowsOf` now reads each AI id from the résumé's own evidence, by the matcher's rule. The slot is
  the matcher's in every role set, so the fix applies to MBA and product trees as well.
- **The posting read.** `Atlas.readPosting` read every posting with the MBA taxonomy, so a tech posting on a tech map
  missed the tech-only skills. It takes `{ set: "tech" }` and reads with the tech reader, as `readCourse` already did;
  `web/apprentice.js` passes the role's set. Without the option it reads as before.
- `pipeline/apprentice/check.mjs` knew only the MBA and product sets. It reads `taxonomy_tech.json` for a
  `tech.<family>` role and checks the family against `graph_tech.json`.

The fit screen's pasted posting still reads a tech posting with the MBA reader: another thread owns `web/app.js`
(Later).

**Title rules** (`pipeline/roles_tech.py`). 81 probe titles were drawn from the stored postings of the three sets
(`drawn: "probe"` in `evals/titles_tech.json`) and labelled by two model readers from a written spec that never showed
the rules. 51 count (both sure and agreed); 30 are `sure: false`, every ISSO and ISSM row among them. The rules answer
the counted rows:
- "attack" is a security word ("Staff Attack Engineer, AI/LLM" was ML);
- the ISSO forms are security, and the "officer" exclusion spares them; a bare "Security Officer" and facility and
  program security officers stay out;
- two fields joined with security ("Security & Infrastructure Engineer") are security for an engineer, architect or
  developer only. A first try that let joined analysts and managers through pulled 26 MBA titles in and was taken back;
- a controls or control-systems designer is not a designer;
- power engineering and SoC design words are hardware.

The two résumé-title gaps (an information systems security officer, a control-systems designer) are closed. On the
fresh sample, role right rises from 97.7% to 98.3%, precision from 96.4% to 97.1% and recall from 97.8% to 98.5%
(`pipeline_baseline_tech.md`). Nothing was re-extracted: the raw tech backlog is not on this machine, so, as with the
bare-title rule, the stored data changes at the next refresh. Then 23 stored tech postings change role and 4 MBA
postings (ISSO consultants) enter the tech set. `web/data/roles_tech.json` keeps the committed build's counts, date
and employers.

**C10 for the 48 tech-only skills.** `pipeline/experiments/skill_audit.py --provider anthropic` asks the Decisions
API's questions word for word of Claude Haiku 5.5 (effort low, structured output), with the same sampling (seed 7,
ten tagged and ten untagged postings per skill): 888 requests, $0.21. In `evals/extraction_audit_tech.md` the model
accepts 333 of 480 tagged samples (69%) and finds the skill in 30 of 480 untagged ones (6%). Lowest: privacy law 2 of
10, LLM frameworks and Ruby 3 of 10. It does not compare with the MBA audit's 82% and 30%: another reader, and the
Decisions API returns a probability where Haiku states one. Each row is a flag to read, not a measure. C11
(definitions, depth, the ladders' redraft, `depth_publish`, `run_depth`) is not started.

**The model read, rerun.** `node evals/infer.mjs --set all --baseline`, direct to the API: the tighter patterns of
2026-11-07 changed every cache key, so every résumé was asked again (the 8 samples and 376 published résumés). 3.3
skills inferred per résumé, 53 bands up, none down, and the four must-be-zero counts are zero. 344 of the 559 files of
`external_sources.json` were present, so by `CLAUDE.md` the baseline is a draft. A first try at the route's 22 s limit
lost 102 of 111 answers to the clock while the machine's load average was near 100. `INFER_TIMEOUT_MS` lets a direct
run wait longer; at 90 s the model took a median 9.5 s and 2 of 384 answers passed 22 s, so the route's limit holds on
a quiet machine. The answers are in the caches store. `infer_baseline.md` (`"both"`) was not rerun.

**Bands, still blocked.** Data and AI has 5 samples and design 8, of the 10 a group needs. Legal has 30, but half score
below the group's own bottom line, because counsel's core asks come out as regulated industries and risk management.
That fix is in the taxonomy, with a tech re-extraction this checkout cannot run. The calibration was rerun after the
title rules, as the chain asks: in range from 28% (was 22%; interval 22% to 30%), reads like the role from 54% (52%),
software's related background from 14% (13%). The in-range move comes from the title rules: one more résumé (the
ISSO's) now reads as having held its role, and the same run on the committed rules gives 22%.

### The judged project eval (`evals/quests_judged.mjs`)

`evals/quests.mjs` holds the writer to the rules in code; nothing said whether a kept project is any good ("Evals to
build", item 10).
- **Three cases a résumé**, each through the writer's own request (`web/api/quests.js`, validated by `web/quests.js`)
  with the builder profile: the résumé's own role, a role of another group, and the own role with a target company
  that has postings in reach.
- **Six rubric lines**, judged per kept project by Claude Sonnet 5.5: fits the person, fits the role, specific, uses the
  person's tools, a weekend's work, no invented company fact. Strict JSON; the rubric is printed in the baseline.
- **The rewrite reasons**: the six the workshop typed (LLM inference, a Claude Code prototype tested with real users,
  forward deployed engineering, end-to-end ownership in vibe-coded products, AI in a regulated enterprise, something fun
  that could seed a start-up), kept word for word, typos included. Each rewrites the own set of ten résumés (the seven
  tech samples and three PM samples) with its titles avoided, judged on whether it follows the reason and avoids the old
  titles.
- **A fixed stratified order**: the checkout samples first, then the external samples round-robin over fields and
  roles, so a bigger `--limit` extends the same set; the different role and the company are pinned per résumé
  (`plans/`).
- **Each write is stored with the map it was sent**, so a later change to the tree rejudges a saved write against its
  own map, and the report gives the pass rates before and after the change for the roles involved. All 999 writes
  were sent the request this checkout rebuilds after the tree fix above, so there is no split to make today.

Findings on every usable résumé in the store, 313 (8 and 7 checkout samples, 298 external; MBA 242, product 51, tech
20): 939 sets and 60 rewrites, 2,979 projects kept of 2,997, all judged; $141.13 of credits.
- Outright fails are near zero; what is not a pass is a partial. Pass rates by case (own / different / company):
  fits the person 72% / 66% / 62%; fits the role 72% / 74% / 73%; specific 36% / 30% / 38% (the writer leaves the
  subject to the person on purpose); uses the person's tools 42% / 44% / 43% (kit tools of kinds the person did not
  tap); a weekend's work 66% / 65% / 66%; no invented company fact 99% / 99% / 93%.
- Invented company facts on the company case: 93% pass, 4% partial, 3% fail. By field the line passes 95% for MBA
  résumés, 92% for product and 81% for tech.
- Rewrites follow a named domain (LLM inference 10 of 10 sets, forward deployed engineering 8 of 10, the regulated
  enterprise 5 of 10) and fall short on a named tool or artifact (the Claude Code prototype tested with users 2 of 10,
  vibe-coded ownership 1 of 10, something fun that seeds a start-up 3 of 10): Lovable instead of Claude Code, decks,
  no user test.
- The ten most common kinds of failure, counted per project line: new or ignored tools 1,691; unnamed subject or
  source 1,494; level or skill stretch 712; depends on outside people 566; adjacent role or work 503; scope too big for
  the time 454; generic or invented inputs 453; weak background link 198; partial role coverage 147; analysis only,
  not doing 121.

Four questions for the owner, each a choice:
1. "specific" measures the writer's deliberate "pick one X": keep the line, let an explicit "pick one X from source Y"
   pass, or have the writer name a subject.
2. "uses_tools" marks a free kit tool of an untapped kind partial for a person open to new tools: keep it strict, pass
   it, or have the writer prefer the tapped kinds.
3. Rewrites that name a tool and real users get partials: a `<feedback>` instruction to honour a named tool and
   artifact type, or leave it.
4. A second answer profile (`own_tools`, no code) over part of the set, or stop.

### The rewrites again, on the writer of PR 327 with the reason as the focus

The same 60 rewrites (ten résumés, six reasons) on the writer of PR 327 at commit `27ae588` (`--writer-root`), sent as
the site sends a reason with `OPEN_FOCUS_ENABLED` on: the reason as `focus` (the writer's first block), `feedback`
empty, `avoid` the first set's titles, the map unchanged (the focus is browser state; the tree build does not read
it). That checkout's writer switches are on too, so this arm differs from the first in the writer as well as the
focus. 60 of 60 writes, 180 projects kept, every set judged.

Follows the reason, first arm against the focus arm (`quests_judged_baseline.md`, pass, partial, fail):

| # | reason | follows (set) | follows (projects) |
|---|---|---|---|
| 1 | LLM inference | 10, 0, 0 / 10, 0, 0 of 10 | 27, 3, 0 / 29, 1, 0 of 30 |
| 2 | Claude Code prototype tested with real users | 2, 8, 0 / 4, 6, 0 of 10 | 10, 16, 4 / 16, 11, 3 of 30 |
| 3 | forward deployed engineering | 8, 2, 0 / 8, 2, 0 of 10 | 18, 12, 0 / 20, 10, 0 of 30 |
| 4 | end-to-end ownership, vibe-coded | 1, 9, 0 / 3, 7, 0 of 10 | 15, 5, 9 of 29 / 13, 12, 5 of 30 |
| 5 | AI in a regulated enterprise | 5, 5, 0 / 6, 4, 0 of 10 | 14, 16, 0 / 14, 16, 0 of 30 |
| 6 | something fun, a start-up seed | 3, 7, 0 / 1, 9, 0 of 10 | 15, 13, 2 / 13, 15, 2 of 30 |

For reasons 2 and 4, one Sonnet call per partial or failing project names the part of the reason it misses (a project
may miss more than one):
- Reason 2: the first arm 20 projects (the tool 9, real users 16, the kind built 5, more than one 9); the focus arm 14
  (tool 3, users 10, kind 2, more than one 2, none of the three 1).
- Reason 4: the first arm 14 (tool 9, users 14, kind 11, more than one 11); the focus arm 17 (tool 6, users 17, kind 11,
  more than one 11).

A hand read of all 65 rows agrees with 57. $9.50. The writer is not changed by this thread.

### The rewrites a third time, with the parts rule (`OPEN_FOCUS_PARTS_ENABLED`, PR 333)

The owner asked for one writer switch, shipped off, and its numbers beside the two arms (2026-12-08). The switch is on
`feat/focus-reason-parts` (PR 333): with a focus, one more line says that a tool, a test with real people or a kind of
thing the words name applies to every project, and that a project that cannot meet one says so in `why_person`.
Measured at `d6a4cc4` with the switch on, same ten résumés, six reasons and judge; the request differs from the focus
arm's by that line alone. $10.00 (the owner raised the cap to $203 for reason 6's judgements and PR 333's writer eval).
- **Follows (set)**, focus arm then parts arm, of 10: reason 1 10, 10; reason 2 4, 9; reason 3 8, 7; reason 4 3, 8;
  reason 5 6, 7; reason 6 1, 4.
- **Rubric lines over the six reasons**, projects passing (of 180, 179): uses tools 108, 119; weekend 116, 100; fits
  role 125, 112; fits person 124, 127; specific 107, 107.
- **What reasons 2 and 4 still miss** (the model's classification of the partial and failing projects): no project
  misses the tool (0 of 11, 0 of 14); reason 4's lack real users (13 of 14) and then the kind of thing built (7 of
  14). A hand read agrees on the tool and the users and is stricter on the kind (a CLI or a one-page app as "a
  product"): 11 of 25 rows agree there.
- **No project declared a part it could not meet.** Nine `why_person` sentences with a negation were read; none is a
  declaration.

### The company rule, measured (`evals/quests_company.mjs`)

The owner asked, as part of the judged eval, what the writer says about a target company with no job there, with
`OPEN_COMPANY_FACTS_ENABLED` off and on, then on with the rule reworded. Counts only, no verdict on the flag or its
wording.
- **Design.** Eight companies at n 0 (well-known: Spotify, Stripe, Duolingo, Airbnb; with lookup facts: Glossier,
  Strava; with none: Book of the Month, Trader Joe's), one made-up résumé and the builder's answers, the flag off and on,
  five asks each: 80 writes. The flag was not yet on `main` when they were written, so they used the writer of
  `feat/uat-leftovers` at commit `ea557d9` (`--writer-root`); the UAT leftovers have since merged into `main` and into
  this branch (2026-12-08). Off and on differ only by the rule's one sentence, and the sixteen bodies are byte for
  byte those of the earlier one-write-a-side read.
- **Statements.** Claude Sonnet 5.5, blind to the arm, lists each statement a kept project makes about the company and
  sorts it: (a) in the request's company facts, (b) widely and durably known, (c) a recent event, number, launch or plan
  the request does not give. A hand read of 24 writes agrees with 79 of 84 statements (the 79 it counted, and 5 it left
  out). Every (c) statement was checked by web search: true, false or cannot tell, with the source and the date read.
- **Counts** (`evals/quests_company_baseline.md`, off / on): projects kept 120 of 120 a side; writes where
  every project names the company 23 of 40 / 26 of 40; projects naming it 95 of 120 on both; statements (a) 21 / 4,
  (b) 113 / 104, (c) 11 / 9; (c) true, false, cannot tell 8, 1, 2 / 5, 0, 4; writes with at least one (c) 9 of 40
  (95% interval 12% to 38%) / 7 of 40 (9% to 32%), Fisher's p 0.78; writes with a false statement 1 of 40 / 0 of 40.
  With five asks a side, a per-company difference is readable only at 0 of 5 against 4 or more.
- **A third arm: on, with the rule reworded** (`fix/company-facts-use` at `91998bf`): the rule now says to use the
  given facts freely and by name, and keeps the limit on what the request does not give. 40 more writes. The on bodies
  at `ea557d9` and `91998bf` differ only in the rule sentence, and the off bodies are the same bytes, so the third
  column is a wording change alone. Same classifier, blind to the arm.
- **Counts, three arms** (off / on / on reworded): writes where every project names the company 23, 26, 29 of 40;
  projects naming it 95, 95, 106 of 120; statements (a) 21 / 4 / 24, (b) 113 / 104 / 118, (c) 11 / 9 / 2; (c) true,
  false, cannot tell 8, 1, 2 / 5, 0, 4 / 1, 0, 1; writes with at least one (c) 9, 7, 2 of 40 (the reworded arm's
  interval 1% to 17%); writes with a false statement 1, 0, 0 of 40. Fisher's p for writes with a (c): off against on
  0.781, off against reworded 0.048, on against reworded 0.154. The baseline notes that three pairwise tests are three
  chances for one to fall under 0.05 by chance.
- A hand read of 13 reworded writes agrees with 53 of 58 statements. Two it missed are "Strava wants …" plans, a kind
  of sentence counted (c) in the other two arms, so the reworded arm's (c) count may be low by one or two in Strava's
  writes.
- $10.32 for the first two arms, $5.56 for the third.
- **The classifier's second prompt** (owner, 2026-12-08: two calibration lines, then reclassify). The lines count a
  pointer to a company's public reviews as (b) and a "<company> wants ..." aim the request did not give as (c). All 120
  writes were classified again and the baseline now reads this version; the counts above are the first prompt's. 75 of
  120 writes changed. Off / on / on reworded: (a) 24 / 6 / 21, (b) 135 / 120 / 139, (c) 28 / 23 / 10; (c) true, false,
  cannot tell 16, 1, 11 / 8, 0, 15 / 2, 0, 8; writes with at least one (c) 17, 15, 9 of 40; writes with a false
  statement 1, 0, 0. Fisher's p: off against on 0.820, off against reworded 0.094, on against reworded 0.222. Most new
  (c) statements are aims (13 of 28, 19 of 23, 9 of 10), many of them the project's own scenario sentence, and most
  are "cannot tell" on the web check. A reread of 33 changed writes agrees with 166 of 182 changes. $2.02.

### One plain sentence per skill (`web/data/skill_sentences.json`)

`pipeline/skill_sentences.py` writes, for every skill of the three published taxonomies (336 ids), one sentence of at
most 20 words from the skill's evidence entry and field readings. Claude Sonnet 5.5 writes; code checks the form;
Claude Opus 5.5, another model, checks it is faithful to the entry and plain; a failing sentence is rewritten once.
The ten skills that run left out had one more rewrite, checked as strictly. 333 have a sentence; `re_tools`,
`risk_mgmt` and `technology_strategy` are left out with the reason. $2.64. Model-written, `reviewed: null`, and
nothing reads it: a person reads it before a screen shows it.

### One example project per role (`web/data/example_projects.json`)

`pipeline/example_projects.mjs` sends the writer's own request (Opus 5.5, the builder profile) for a typical résumé of
each role: a sample of the role's field where one exists (60 roles), else one synthesized from the role's atlas data
(16). The first validated beginner project is kept, with three to six section names from one Sonnet call; no résumé
text and no why line in the file. A role whose newest write used a sample keeps that sample, so a fuller evals pull does
not rewrite it. 76 of 76 roles. $12.11. Model-written, `reviewed: null`, and nothing reads it; it is not the example
shelf (`web/data/project_examples.json`).

## The tips' cut-out follows a layout change (`fix/guide-hole-follows`, 2026-12-08)

Four desktop tests of `tests/ui/guide.spec.mjs` (role with and without a résumé, fit, course: "the hole sits on" the
level control) failed three times of three alone on `main`. Measured frame by frame: the first tip opens about 0.3 s
after the screen draws and the hole is placed on the level control as the fallback font lays it out; the web font lands
about a second later, the control narrows by 3.6px (on the fit screen the select also moves 8px right, the text before
it reflowing), and the hole stays. Nothing told it: `position()` ran on a scroll, a window resize and a node added
under `#main` or `#aside`, and a font swap is none of the three. The tests passed whenever the font was already there
at the first tip, so the fault is the product's and a real visitor on a slow first load sees the same.

- `web/guide.js`: while a run is open a `ResizeObserver` watches the target and every ancestor of it (set again at each
  tip), and `document.fonts`' `loadingdone` is heard; both call `follow()`, the same one-frame re-place the scroll uses.
  A phone has no hole and nothing changes there. No flag: the screen shows what it was meant to show.
- `tests/ui/guide.spec.mjs`: "the hole follows a layout change that adds no node" changes the target's own box, then
  a box above it (the target moves at the same size), by style alone; it fails on the code before.
- Not covered: a target moved sideways by a sibling's change that resizes no ancestor of it and is not a font load.

Runs (port 8791, each with no other Playwright run alive, load 2 to 4): the four tests and the new one fail on the code
before (5 of 5); with the fix they pass three times each alone on desktop (15 of 15). The observer watches the border
box, the box the hole is drawn on: watching the content box, the new test's padding change went unseen. `npm test`:
1,129 of 1,130, one skipped. The whole `guide.spec.mjs`, both projects: 93 passed, 4 skipped, 3 failed (named under
Later). The whole UI suite was not run: another thread's runs held the machine.

## The room's findings (`feat/room-findings`, 2026-12-08)

Part 2 of the owner's queue after the room of 2026-12-07 (items 1 to 4 and 6, and his additions 7 to 9; item 5 went to
Part 2B), then the owner's addition A. Nine flags in `web/config.js`, all on; each off is the screen or the request of `main` at `ba7c40f`; none
needs a migration or a key. The mocks are `room-2026-12-07-mocks` (Room-projects, Room-explore, Room-kinds,
Room-answers); where a mock and the words differ, the mock was followed.

- **Several companies in one entry** (`COMPANY_SPLIT_ENABLED`): split on commas, semicolons and "and", up to three, one
  line under the chips (Room-answers' words), one line naming those left out. Two guards the spec did not ask for, so
  "and" never breaks a name: a name the role's postings hold whole ("&" read as "and") is never split, and a name split
  on "and" alone offers "Keep "Barnes and Noble" as one name". The answers' sidebar splits the same way.
- **Changing an answer after projects exist** (`ANSWERS_SIDEBAR_ENABLED`). Reproduced first (pure, over
  `IntakeChat.reopen` as "Change" reached it): Change went to `#/map/find/roles`, which reopened the chat on the role;
  answering the same role, changing only where to share, or Next on the companies unchanged each completed the thread,
  and the chat wrote at once; cancelling left a complete thread in the intake, which wrote at its next load. Now every
  answer is in the shared right sidebar, each edited in place under its own Change; nothing is written while editing;
  ×, Escape and "Close without changing anything" drop the draft; "Update my projects" writes one new set only when
  `Routes.OpenFlow.answersDiff` finds a change that needs one (the same role, the same companies in another order or
  case, spaces in notes are none), by the path of a first write (`IntakeThread.amend`, `chatBuild`, the projects page's
  one write), so the set before stays under "Previously generated"; where to show the work applies at once (the
  thread's answer and the tree's places) and writes nothing. With projects ready, `#/map/find/<step>` and a link naming
  another role open the sidebar on that answer, so no answer in the chat writes by itself. The role is a select by field;
  the résumé is replaced by a file; more about you takes notes, files and removals (no link or screenshot there).
- **Make adjustments** (`CARD_ADJUST_ENABLED`): beside Explore on each card of the latest set; the same panel with the
  box first, Room-explore's label ("What should change in this project?") and the cursor in it. Explore keeps the box
  at the foot, with the mock's label.
- **The rewrite follows the reason** (`OPEN_FOCUS_ENABLED`, browser and `/api/open`): the reason of "These don't suit
  me" becomes `held.focus`: a "Focus: …" tag over the cards (the word says what it is), `focus` in every later write and
  adjust until changed or removed in the sidebar, and `<focus>`, the first block of the person's material
  (`Quests.focusBlock`). It replaces `<feedback>` for that press (sent once, not twice). The reason box starts empty
  after a set: the old text stayed in it and the next reason was typed onto it with no space. None is the same bytes.
- **A sketch of the finished project** (`PROJECT_SKETCH_ENABLED`, `web/sketch.js`): the mock's four drawings and three
  more in its manner (an assistant, an automation, a workspace), so every artifact the writer has gets one; the
  sections are each kind's standard ones (the mock's first version). The card's is decoration; the panel's is one image
  named with its sections, with a caption that says it is a kind's sketch, not this project's outline (the mock's
  caption claimed the project's own outline, which the first version does not have).
- **The résumé read says so** (`RESUME_READ_LINE_ENABLED`): GradBuddy's line at the foot of the thread while a file, a
  screenshot or a paste is read. The line under the file button existed but was drawn only for live controls, and the
  controls are dimmed while busy, so it never showed.
- **The cut at a whole word** (`RESUME_CUT_WORD_ENABLED`): `wordCut`, in the browser's requests and the thread's text.
- **No answer means no** (`OPEN_TOOLS_NO_ANSWER_ENABLED`, `/api/open`): tools picked and "Open to trying a new tool?"
  unanswered is a "no" (`Quests.noAnswerIsNo`), so the strict rule and its check hold the projects to those tools.
- **The target company named in every project** (`OPEN_COMPANY_NAMED_ENABLED`, `/api/open`; the owner, 2026-12-08: with
  the facts rule on, three Airbnb projects came back naming no company): one line last in `<target>`, "name the company
  (one of them) in every title or ship line; naming it states nothing about it", so it does not collide with
  `COMPANY_FACTS_RULE`. Its own flag, as a change of behaviour; off, and with no company, the bytes of before. Eval case:
  Airbnb, Data Analyst, n 0, no facts: 3 of 3 name it ($0.11). Not added as a rule of `validate`: the eval checks it.
- **After the review of 2026-12-08** (each with a test that failed before it):
  - A split never loses text ("Johnson and Johnson" stays one name), and every split, in the chat and the sidebar,
    offers "Keep "<entry>" as one name" (the chat passes the entry with its names; before, the link never showed).
  - Readiness is the projects existing and a thread made from them (`answersSeed`: the kept thread when ready, else
    `chatSeed`, adopted with nothing written), so a tree from the questions of before, a second browser and a thread left
    mid-change in the chat all open the sidebar, never the chat that writes on an answer.
  - "Update my projects" checks every answer before keeping anything, keeps what this browser held, and commits the
    answers only once the build gave a tree and the write starts; a failed or refused write, or a throw, puts it all
    back (the three before, their answers, the résumé) with one line over the cards and the way back to the sidebar, no
    Try again. The titles seen go on to the new tree and are avoided.
  - The focus block no longer claims to come first: <target>, <plain_tools>, the facts rules and an adjust's sentence
    outrank it. Asked again live ($0.89): the six reasons 3, 2, 3, 2, 3, 3 of 3 (reason 2: a third project whose
    words the check misses); a focus asking for VP projects gives none above Senior; an adjust's "make it about
    marketing" wins on its card.
  - A link's job (`#/map?role=…&job=…`) goes into the write the press starts, with a line in the sidebar; while a write
    or an adjust runs, such an address goes home and nothing opens later. The sidebar opened by an address into the
    chat stayed open only a moment (that navigation's late hashchange closed it): it now stays.
  - `wordCut` never ends inside a surrogate pair; the résumé row says new only for another text; the sidebar's button is
    "Close"; the focus tag has its own × (no write); one live line while a résumé is read (the claim of two did not
    reproduce: the line under the button is never drawn while the controls are busy; it is now empty too).
- **Not built, the PDF place** (the owner's addition B, "only if cheap"): a person who picked "A PDF I can send" has
  `places: []` and `own_places` set, and the writer falls back to LinkedIn because a project's `live_on.place` must be
  a kit place and the kit has no PDF. The fix is a PDF place in `web/data/build_kit.json`; the kit is the request's
  cached prefix, so every saved answer of the writer eval goes stale and the whole set must be asked again (84 cases,
  about $9 at Opus 5.5's prices), past this branch's cap.

Checks: `npm test` (1,155 tests, 1 skipped, none failing; `tests/web/room_findings.test.mjs` new); `node evals/copy.mjs
--baseline` (zero offenders); `node evals/quests.mjs --only room` asked the seven new cases live once ($0.79): the tools
case 3 of 3 kept with the person's own tools and no raw project naming another; the six reasons followed by 3, 3, 3,
2 (one a deck about a launched product, outside the reason's artifacts), 3 and 3 of 3 kept projects; then `--baseline
--reuse`, 83 of 83 (the 76 before unchanged); with addition A's case, 84 of 84; with the review's two focus cases, 86 of 86. Specs that asserted the reason in `feedback` now assert it in `focus`
(`harsh_session`, `open_rewrite_log`, `uat_leftovers`), and `resume_cut.spec.mjs` cuts at a whole word as shipped.

## The company directory in the boxes (`feat/directory-wiring`, 2026-12-08)

The directory of 2026-12-07 wired into every box where a person types a company, behind `COMPANY_DIRECTORY_ENABLED`,
which stays off here and flips in its own one-line PR (the owner: "every company box (chat's companies step, Who to meet, Ask's company word, Find jobs)";
"every company box keeps free typing"; "show the hint beside same-named companies").

- **One box.** The companies step's type-ahead of 2026-12-07 moved out of `intake_chat.js` into `web/cobox.js`
  (`CoBox.attach`, the same ids and keys), and the chat, the answers' sidebar and Find jobs use it. Who to meet keeps
  its `pick.js` box (a select of the role's employers and sectors with "Use …" for free typing): it takes the
  directory's rows through `opts.more`, so there is still one type-ahead per kind of box and no second one written.
- **The order.** The screen's own companies first, as the screen orders them (the role's postings in reach in the
  chat and the sidebar, the postings the other filters keep in Find jobs, the listed employers in Who to meet), then
  the directory's, each company once (a directory row is the screen's own when the jobs file's spelling, or a name no
  other row shares, is the same), eight at most. A short text such as "s" fills the list with postings' companies.
- **Free typing wins.** A suggestion is taken only when marked with the arrows and Enter, or pressed; Enter with
  nothing marked is the screen's own (the chat's split, the sidebar's Add, Who to meet's "Use …", Find jobs' filter as
  typed). In Who to meet, "the one option" and "the label typed in full" read the box's own rows alone, as before.
  Escape closes the list and keeps the text; Tab closes it and moves on.
- **Same names.** The rows the directory marks with a hint (Glow, Eon, Mosaic, First Bancorp) show it beside the name,
  and the screen's own row takes its directory twin's hint. A pick keeps the jobs file's spelling for a row with
  postings (what every lookup of postings keys on) and "Name (hint)" for a same-named row with none. That kept string
  is the company everywhere it is stored: the thread, the tree (`held.company`, `held.companies`, `held.target`, and
  `held.hinted`, the kept strings that carry a hint), the addresses (Who to meet's `target=`); every lookup of postings
  uses it, so the namesake's postings are never read for it (the card's postings, home, Who to meet, the thread made
  again from the tree, Ask's goal). It turns into words in two places only: what is shown (`CoBox.label`: the name, the
  hint only where two companies would read the same) and what the writer reads (`CoBox.sendTarget` in `writeOpen`:
  one same-named company is sent as its name, "Glow"; two that read the same are sent as "Glow" and "Glow
  (glowing.com)", or "First Bancorp (FBP)" and "First Bancorp (FBNC)", which `web/api/open.js` already takes as two
  companies; the writer's request and validation are unchanged). Who to meet's box and note keep the hint; its
  searches and talking points use the name over the role's postings without the namesake's (`web/network.js`
  unchanged). Ask sends the goal's company by its words and reads the router's word back as the company kept.
- **Find jobs** had no box for a company (a facet list of the top twenty): a box over the filters sets the Company
  filter. A company with no posting here gives the screen's empty state with its chip; a typed name takes the file's
  spelling when the name is typed whole (any case: `CoBox.spell`, over every company an answer of the page named, then
  the directory's rows with postings, a name or an other name whole), so "NETFLIX" is Netflix and "netfl" stays as
  typed; a name already in the filter in another case takes the file's spelling once an answer holds it. The box asks
  the search worker nothing of its own (a second query made the page's own draw stale), and has a visible label. With
  the box the rail lists seventeen companies before "More", not twenty, so More filters stays in view at 390.
- **Ask.** The router already names any company a sentence names (`web/api/ask.js` unchanged). When the jobs file names
  no such company, the directory is loaded and `Ask.directoryOf` keeps a whole match only: a row's name in any case;
  an other name of three characters or more with the same marks ("Facebook" is Meta; "fintech" is not "fin.tech"); a
  ticker typed in capitals, three letters or more ("AAPL" is Apple; "MS", "IT" are not). A common English word
  (`COMMON`, beside the code) in lower case is no company, and capitalised it is only a row's own name ("Target",
  "Remote"; "Shop" is not Shopify). The file's spelling when the file names the row's company, else the row's name.
  Before, such a word went into the search words. The eval passes the directory too (`--reuse`: 65/65 screens, 64/65
  slots, as before).
- **Loading.** `data/companies.json` is 221 KB (67 KB gzipped), 4,673 rows; indexing it takes about 23 ms and a search
  under 1.2 ms a keystroke (node, this laptop). It loads on a company box's first focus (and when Ask reads a
  company), never at page load; typing goes on while it loads; a failed load leaves each box as before and the next
  focus asks again.
- **"I will research this one"** is right for a directory company: the role has no posting there in reach, so the
  writer looks it up. The directory does not change the line.
- **Off** (`COMPANY_DIRECTORY_ENABLED` false, as this branch ships): every box as before and the file never fetched;
  each box has a spec of its off state, and the specs set the flag on for themselves. The chat's and the sidebar's
  lists stay behind `COMPANY_TYPEAHEAD_ENABLED` as before.
- **After the review of 2026-12-08** (each with a test that failed before it): the target dropped when both same-named
  companies were picked (two equal names after the mapping to names); the bare name read the namesake's postings on
  the card, home, Who to meet, the remade thread and Ask; a picked name with a comma split in the chat ("Clayton,
  Dubilier & Rice"); Who to meet's searches carried the hint; Pick's list drawn again when the directory landed kept
  the mark's index, not its row; the writing line missed a same-named company sent with n 0; Ask made companies of
  "IT", "NOW", "key", "remote", "fintech"; Find jobs' Enter on "meta platforms" never matched "Meta Platforms"; the
  box's `aria-controls` named a list not yet made; Ask waited for the directory when the jobs file had the company.

Checks: `npm test`, `node evals/copy.mjs --baseline` (zero offenders), `node evals/ask.mjs --baseline --reuse`;
`tests/ui/directory_wiring.spec.mjs` and the specs the change touches (`uat_leftovers`, `room_findings`, `network`,
`jobs_worker`, `front_ask`, `front_jobs`, `jobs`, `keyboard`), each alone. The chat's list stays behind
`COMPANY_TYPEAHEAD_ENABLED` (its off spec holds the plain box), so the directory adds to it and never draws one.

## The company rule uses the request's facts (`fix/company-facts-use`, 2026-12-08)

- **Decision** (the owner): `OPEN_COMPANY_FACTS_ENABLED` stays on, its rule reworded. What `<company_facts>`, `<jobs>`
  or `<posting>` gives is used freely and by name, and projects build on it where it fits; general, durable knowledge
  stays allowed; the limit applies only to what the request does not give (no recent event, news, launch, figure,
  number, date or plan; where a project needs one, its first step looks it up). Flag off: the bytes of before.
- **Why**: `evals/quests_company_baseline.md` on `feat/tech-evals-and-credits` (five writes a company and arm) shows
  the earlier wording cut statements of given facts for Glossier and Strava from 21 to 4 (Glossier 12 to 0), with
  no measurable drop in false statements (1 of 40 writes off, 0 of 40 on; p = 1.00).
- **Held by** a leftover case in `evals/quests.mjs` ("given facts": Glossier at n 0 with its four lookup facts): it
  holds when the kept projects naming Glossier state at least two of the four. One write each: the earlier wording
  stated 1 (direct-to-consumer, as a scenario), the new one 2 (direct-to-consumer, the store closures, a project of
  its own); no statement read as recent and not in the request in either. The Spotify case (no facts) was asked
  again: no product on the list, no recent claim.

## Who to meet, redesigned (`feat/who-to-meet`, 2026-12-08)

The owner's Part 2B (it replaced Part 2's wording fix for Who to meet): the screen started from the market (a goal of
Stripe, Amex and PayPal opened on Amazon and Capital One), the LinkedIn search testers liked was one small link, and
everything showed at once. Mocks `meet-2026-12-08-mocks` (Meet, Meet-say, Meet-nopostings); where the mock and the
words differ the mock was followed, except the owner's placeholder labels (the searches' labels and the questions are
`web/network.js`'s). Behind `MEET_REDESIGN_ENABLED`, off as shipped; its flip is its own one-line PR (the config line,
the flag test in `tests/web/meet.test.mjs`, the README row). Off, the five tabs and the prep card. Built on
`feat/directory-wiring`.

- **Arrangement only.** `web/network.js` and its tests are unchanged; `web/meet.js` arranges `ctx`, `who`, `where` and
  `say`. Each card's button is the first row `where` builds for that type, its line "Searches: <that row's label>"; a
  first row that is not a LinkedIn search (the recruiter's Handshake, for a role with no open posting and no company)
  is the button under its own label, never "Find them on LinkedIn". The other rows (the recruiter's postings and
  Handshake, the alum's second search) are in the sidebar under "More places to look"; "Titles to look for" is
  `who`'s level rows; the full list of employers is folded, each row's count "n open postings". Nothing drafted.
- **The goal.** The question names the goal's role; the chips are the goal's companies as home's goal chips read them,
  the first on (found case aside). With no goal companies, the three employers with the most open postings. A role
  the address names that is not the goal's reads "You are looking at <role>". A goal held passes the About you
  questions (the role is known); with no goal and nothing else, the questions come first as before.
- **A company asked for stays.** The address's, Ask's, a typed one or a directory pick is one more chip, last, pressed
  (a toggle, as the goal's), with its own ×; the box comes back when it is removed. A company with no open posting of
  the role gets the same cards and one line: "I hold no open postings for <company>" (the owner's words) when no
  posting of ours names it, "I hold no open <role> postings for <company>" when ours name it in other roles
  (`Network.companyNote`'s distinction). A sector typed in the box narrows to its companies as before.
- **A same-named directory pick** ("First Bancorp (FBNC)") keeps its key; as on the screen of before
  (`feat/directory-wiring`), every `where`, `say`, `who` and source line reads the role's postings without its
  namesake's and the plain name (`hk`, `tx`, `Kx` in `drawMeet`); the chips and the heading show `CoBox.label`'s words.
- **The box for another company** is today's Company box (`pick.js`: the employers, the sectors, "Use …" and, with
  `COMPANY_DIRECTORY_ENABLED`, the directory's rows, hinted ones recorded); placeholder "Another company"; it calls
  the screen's `useCompany` unchanged.
- **"Change the role"** is a link that opens today's Role box in place, the focus in it; a role picked closes it.
- **The alum and faculty cards** follow `Network.types`. The alum's button is the school-filtered search at the company.
  Faculty's "See who" opens the sidebar with today's tab's professor rows (`who("faculty")`, its order: the count line,
  the line and the skills covered or taught, the old Professor box's hint when it says more), eight and the rest under
  "n more professors"; each name is a toggle whose talking points show in place, with the professor's card link. The
  faculty card's line says what they teach only when the roster loaded and a professor shown teaches one of the
  role's asks; else "The campus roster did not load…" or "No professor on the roster this term teaches…".
  Departures from the mock: the alum card has "What to say" too (its talking points were a tab); the faculty line says
  "Teaches what <role> postings ask for most" (the roster is read against the role, not the company, so the mock's
  "<company>'s postings" was not true).
- **The sidebar** is `UI.sidebar` with `Sidebar.open` (modal at 640 px and under, Escape and × give the focus back to
  "What to say"). While it is open the card's button reads "Open on the right" (the mock), back on close. A change of
  company or of address closes it. Copy gives `say`'s text with the project line after "Lead with:". "Where this comes
  from" says what was read (the company's open postings, the résumé when read) and that no person is named.
- **The picked project** (`held.pick`, its card's title) adds "Or lead with the project you built: <title>." under
  Lead with; none picked, no line.
- **The events box** (`intake_network`, `wireWait`) sits at the foot, after the "More companies hiring …" fold.
- **"More companies hiring <role>s"** only for a label ending in a person's title (an allow-list: Manager, Engineer,
  Analyst, Designer, Scientist, Associate, Consultant, …) with no " or ", " and " or "/"; every other label reads
  "hiring for <role>" ("Corporate Development", "Account Executive or SDR"). A unit test runs the rule over every role
  label of the three sets.
- **The guide**: three rows for the redesign (`reach`, `cards`, `say`) and the four of before, each set behind the flag
  (`when`); network's version 2 shows the new tips once. The `reach` tip's words are true for the goal's chips and for
  the top employers. With the front door on the guide does not run.

Checks: `npm test`; `node evals/copy.mjs --baseline` (zero offenders); `tests/ui/meet.spec.mjs` (the flag set on in the
page); the specs that open `#/network` keep today's assertions by default (the flag off as shipped; `network`,
`directory_wiring`, `chrome` and `classes` set it off themselves so they hold after the flip) and add the redesign's
cases with the flag set on (`phone`, `keyboard`, `fit`, `resume`, `guide`), each alone.

## Explore roles, redesigned (`feat/explore-roles`, 2026-12-08)

Part 2C of the owner's queue after the room. The testers called the role page overkill ("I have no way of knowing what
that number means"): a legend, 46 skills in 9 groups with a percentage each, have and gap by a green or an orange dot,
and the top gaps were ways of working every posting asks for. Mocks `explore-2026-12-08-mocks` (Roles, Role,
Role-skill); where they and the words differed, the mock was followed. One flag, `EXPLORE_ROLES_ENABLED`, shipped
**off**: its flip is its own one-line PR (`web/config.js`'s line, the unit test's line, README's row, the guide's
`role` and `explore` versions 1 → 2 so the new tips show once, and `EXPLORE_ROLES_ENABLED` added to `M3_FLAGS` in
`tests/ui/fixtures.mjs` so the specs of the old screens keep testing them). Off is the screens of `main`. No
migration, no key, no model call.

- **The matcher is not touched.** The page is `computeFit`'s answer arranged by `web/explore.js`: `evidenced` is You
  already show; `transferable`, `through` and `inferred` (shown another way) are You are close; `gap`, `thin` and
  `presumed` are To build, as the fit's own rule counts them and as the sidebar says ("names it but shows no work",
  "does not show it yet"). The differentiators and the industry slot stay out, as the fit's lists leave them out.
- **Craft leads** (owner): the lists hold craft skills only, five at most each, by share. Craft is `Network.askable`
  (no behaviour, no credential, nothing in `Atlas.genericSkills()`), called, not copied. A failed read of the generic
  skills is asked again at the next draw; until it lands the lists wait. Ways of working, generic skills and the
  overflow are in the fold of everything the postings ask for (every area, the credentials, the industries), each with
  its share in words and, with a résumé, its list's mark and word; its summary names the first groups.
- **GradBuddy's sentence**: the band in its own words ("reads as a relevant foundation"). It promises a next band only
  when the first skills drawn under To build are exactly the three the matcher's what-if credits (`whatIfRows`: gaps by
  weight, then share), and the view has ten postings or more: "If you show X, Y and Z, it reads as …". Otherwise:
  "Under “To build” are the skills postings ask for most that your résumé does not show yet." It never names a skill
  that is not on the page (the what-if can credit industry fit, AI literacy, a behaviour or a generic skill). Over 120
  fits (three roles, eight résumés, five views) 34 promise a band, 86 do not. No band for the group: "N of M".
- **Shares in words**, never a percentage: "about 6 in 10", "nearly all", "all" (every posting), "fewer than 1 in 10";
  a view under ten postings gives the count instead ("3 of 4", "3 of the 4 … postings ask for it"). The line under the
  name says how many postings the level shown holds. No meter, no legend; each list has its own mark beside its name
  (a tick, a half ring, an empty ring).
- **Explore roles** starts from the person: "Which role are you curious about?" (the page's h1) with the one role
  search (Enter or Look), the goal's role (as the side menu reads it), the three roles closest to the résumé
  (`Launcher.recommend` over the rough read, the goal and a role of the same name left out), each with up to two craft
  skills the rough read finds with a line of work in its own words (`rg.ev`, and `rg.evT`, which `Atlas.roughFit` now
  returns for the tech set), and the fields folded. No close role, no heading; a résumé read that failed says nothing.
  With no goal and no close role the fields start open. `?field=` and `?view=map` still open the skill map.
- **A role's page**: name, Save (the heart), the blurb, one line (open postings, employers, the level shown and its
  postings, Change level), the sentence, the lists, "Build what is missing" with "Get three projects for this role"
  (`projectHref`: with projects held it opens the answers' sidebar and writes nothing), the class (campus only), Who to
  meet and Open jobs, then "More for this role" (the Know the role game, Check a course, every skill matched on the fit
  screen), then the fold. The filters drawer is not rebuilt: a filter set on the old page is reset when the new page
  draws, so the shares are read on the default filters. No résumé: "What the postings ask for most" and one line asking
  for it, with the drop zone. Focus stays on a pressed level chip through the redraws; the fold keeps its state.
- **A skill in the right sidebar** (`UI.sidebar`, `web/sidebar.js`): how often postings ask for it; one line in a
  posting's own words with the employer, from the evidence the browser loads (`R.evidence`), only from one of this
  role's postings (by address), only when it names the skill (its name's words, its evidence artefacts) and holds no
  address, email or money figure, cut at a whole word, else no line; what the résumé shows (the matcher's row, else the
  same read's evidence by the matcher's rules: an inferred skill is inferred, a behaviour named alone is thin); ways to
  build it (a project, except for a credential or an industry; the class covering it; someone in the role). A
  behaviour's eyebrow says it is a way of working. Escape gives the focus to the skill's button, in the new draw if the
  page drew again, else to the heading.
- **"What it means" waits** on `SKILL_MEANING_ENABLED` (off) and `web/data/skill_sentences.json` (on
  `feat/tech-evals-and-credits`): a file not there prints a 404, so it is not asked for while off.
- **A tech role** with `ROLE_SKILLS_PANEL_ENABLED` off reads no fit at all: the head, the actions with no class line
  from gaps, "More for this role" and the fold open; no sentence, no lists, no résumé part in the sidebar.
- **The guide**: the four role rows of before need the flag off; with it on, stand, lists and act; Explore roles asks
  ask, then closest, then the fields' cards when their fold is open. The versions rise with the flip, not now: a bump
  now would show the tips of before again to everyone while the flag is off.
- **Departures from the mock**: the sentence names skills only when that is the matcher's own what-if (above); the
  sidebar's tailored résumé hint ("say which decision each number led to") is left out, as nothing computes it; the
  level line reads "Level shown: Entry"; Save, the game, the course check and the fit screen are back (the review).

Checks: `npm test` (1,222 tests, 1 skipped, none failing; `tests/web/explore_roles.test.mjs`); `node evals/run.mjs
--baseline` writes on this branch exactly what it writes on `origin/main` (both differ from the committed
`evals/baseline.md` of 2026-12-03 by the product refresh of 2026-12-08), so the file is not rewritten here; `node
evals/copy.mjs --baseline` (zero offenders). The UI runs are in the pull request.

## The focus's parts (`feat/focus-reason-parts`, 2026-12-08)

- **Decision** (the owner): one writer switch, `OPEN_FOCUS_PARTS_ENABLED`, shipped off; the owner flips it from the
  numbers. With a focus, the `<focus>` block carries one more line: where the person's words name a tool to build with,
  a test with real people, or a kind of thing to build, each applies to every project (not to one of the three), and a
  project that cannot meet one says so in one of its `why_person` sentences, which one and why not.
- **Why**: the judged rewrites on `feat/tech-evals-and-credits` (`evals/quests_judged_baseline.md`, "Rewrites on the
  writer of 27ae588, the reason sent as the focus"): with the reason as the focus, a reason naming a tool, a test with
  real users and a kind of thing (reasons 2 and 4) was followed by the whole set in 4 and 3 sets of 10; most partial or
  failing projects missed the test with real users, then the kind of thing built.
- **How**: the rule is an instruction to the model, conditional in its own words; no code reads the person's words for
  tools or tests. "Says so" lives in `why_person`, which the schema already requires, validate keeps (two sentences at
  most) and the card shows as "Why you": no new field, no screen change. Off, or on with no focus, the request is the
  bytes of before (`tests/web/focus_parts.test.mjs`); `capture.test.mjs` holds the flag off.
- **Built on** `main` at 21d0364 (with `feat/room-findings` #327, `fix/company-facts-use` #330 and the product refresh
  of 2026-12-08 #331). `node evals/quests.mjs --baseline` (2026-12-08, $0.42 for three writes): 88 of 88 cases. The
  two "target vp" cases, left without an answer when the product refresh changed the picked posting they carry, were
  asked again; the new case "focus 2 parts" is reason 2 with the switch on: 3 of 3 kept, each naming Claude Code and a
  test with real people. No request changed with the switch off.
- **On** (`feat/focus-parts-on`, the owner's flip, 2026-12-08): `OPEN_FOCUS_PARTS_ENABLED: true`; `capture.test.mjs`,
  `focus_parts.test.mjs` and `uat_m3.test.mjs` hold it on.

## Demo lines: "Who asks for this" and the project in "What to say" (2026-12-08)

The owner's words for the demo recording, two wording changes on `feat/demo-lines` (built on `feat/who-to-meet`).
- **"Who asks for this"** (a project's Start part, `PROJECT_ASKS_ENABLED`): the line under the heading is now "This
  project helps you build skills that will make you more competitive for {role} roles." The count line ("n of m … postings
  … employers") left the card: the owner wants the card to say what the project is for, not a number. The sectors, the
  open postings and the method line under them stay as they were. No flag: a wording change. The role reads as a common
  noun through `Copy.roleNoun`: each word lower case unless it is all capitals or has a capital inside (FP&A, AI, SDR,
  iOS), and a trailing "role(s)" goes so "roles" never doubles; `copy.test.mjs` runs it over every role label of the
  three sets.
- **"What to say" with a picked project** (Who to meet redesigned, behind `MEET_REDESIGN_ENABLED`, no new flag): "Lead
  with" names the project first ("The project you built: {title}.") and the résumé line second, and "The ask" names
  it: "I built {title}. Could I have 20 minutes to hear what you think of it?" (the owner's words for the hiring
  manager); the in-role, recruiter and alum cards take the same shape with their own time (the recruiter's 15
  minutes), with or without a company. Faculty keeps its ask. The copied text carries the same lines in the same order.
  The project lines go to the person who can judge the work; with no project the screen and the copied text are
  network.js's, byte for byte. `web/network.js` is unchanged: `web/meet.js` (`projectLine`, `projectAsk`, `paste`)
  composes the lines; the asks live beside today's in `Copy.network.approach.asksProject`.
- The title in quotation marks (owner, later the same night, for the demo's last frame): `I built "{title}".` and
  `The project you built: "{title}".`; a title that ends in ? or ! takes no second mark (`Meet` `quoted`).

## Workday's challenged boards: more front ends and the sitemap (`feat/workday-fronts-and-sitemap`, 2026-12-17)

The owner asked for more of the challenged Workday boards to be read, without getting past the challenge: no other
client, no proxy or IP rotation, no retry against a challenged board ("Workday answers a
challenge board by board" stands). Order per employer: the board; if it refuses (`common.Refused`), the employer's
front end; if it has none or the front end fails, the board's published sitemap (`scrape.read_refused`). Both add and
refresh postings and close none; the file's `partial` says which was read ("the board refused this address; its
radancy front end gave nothing; read from the board's sitemap; its sitemap lists 100 job pages, the most it gives:
...; nothing was closed").

- **More front ends.** The candidates were the Workday employers without a front end whose discovery records name a
  Radancy (20 rows, 13 employers) or Eightfold (7 rows, 5 employers) site, and three Radancy sites named in registry
  notes (AT&T, Boeing, Comcast). Each was asked one search page and up to four job pages on 2026-12-17. Added, 13:
  Radancy for AT&T, Amgen, Barclays, Becton Dickinson, Boeing, Capital One, Comcast, Genuine Parts, Greystar, Palo
  Alto Networks, Sysco and Unilever; Eightfold for Bristol-Myers Squibb. Left out: Baxter (the page's identifier is
  213477, the job path ends in JR-213477 and the stored requisition is "JR - 213477": no id to trust for a new posting:
  matching ids with separators and case taken out would make the page's "213477" end the path's "JR-213477" safely
  (as a whole last token, never as the tail of 1213477), but the row it would write must carry the board's own form,
  "JR - 213477", or the board's next read writes a second row, and nothing on the page or in the path gives that
  form: only a rule learnt from Baxter's stored rows would, which is a guess; a refresh-only front, matched by path,
  would add nothing new); SC Johnson (its Radancy site links the tenant's main site, External_Career_Site, not the registry's lifestyle-brands
  board, and names no identifier); USAA (its Radancy search lists no jobs, only content pages); Cardinal Health (no
  Radancy search: the notes said so); Micron (its Eightfold API answered one search and one detail, then an HTML 403
  to every request; Micron's Radancy candidate is the same host and answers 404); Amgen, Capital One and M&T on
  Eightfold ("PCSX is not enabled", 403; Amgen and Capital One have their Radancy site); the country sites of
  Genuine Parts, SC Johnson and Sysco (the .com site is the one that links the US board).
- **Matching.** A front end read for a board gets it in its config (`board`: host, tenant, site). Radancy's id is its
  own (the last part of its URL) and Eightfold's position and display ids are its own. A Radancy job page links the
  board's job (the apply link) and carries a JobPosting whose `identifier` is the requisition id at most employers
  (Boeing JR2026529979, ..._JR2026529979-1): it is taken only when it ends the job path (`workday.req_in_path`). A page
  that links no job of this board (Becton Dickinson's Polish site, Greystar's international one) is left out.
  Eightfold names the requisition `atsJobId` (BMS R1608468) and its apply link is the board's job. Then
  `scrape.onto_board` puts every posting from elsewhere (Phenom too) on the board's rows: by the job's path on the
  board (either URL form: Sysco's jobs are on wd5.myworkdaysite.com/recruiting/sysco/syscocareers), else by
  requisition id; a stored row keeps its id, its board URL when the new URL is not on the board, and its `extra`
  under the new one. A posting with no requisition id and no stored row at its path is left out: keyed by a front
  end's URL it would be a second row of the requisition the day the board answers.
- **The sitemap** (`pipeline/adapters/workday_sitemap.py`). robots.txt names one `siteMap.xml` per site of the tenant
  (Boeing: 40); the board's own is read, then each job page it lists whose title, spelled in the job path, the role
  set's rule takes (and, for the tech set, whose spelled location its country test does not refuse), with the
  posting's JobPosting JSON-LD (`identifier` is the requisition id; the page is UTF-8 but says so only in a meta tag;
  `Accept: text/html`, or the page answers with a JSON redirect widget). A posting the backlog holds under the same
  job path with a recent text is not read again (`common.Held`). A sitemap of 100 job pages or more is at its cap and
  the note says so. The text from the JSON-LD is one paragraph; a later read from the board replaces it when due.
  On 2026-12-17 Boeing's and Baxter's sitemaps listed exactly 100 pages: by the title of the path, no product title,
  8 MBA titles and 23 tech titles at Boeing; the MBA read took 10 requests and gave 8 postings with their
  requisition ids. So the sitemap adds a few postings to a board it would otherwise leave as it was, no more.
- **The challenge rule, made precise.** A sitemap is on the board's own host, which has just answered the
  challenge. The published pages are asked anyway (`common.get(public=True)`): on 2026-11-28 the listing and the
  sitemap were answered apart (25 boards refused the sitemap and answered the listing). A published page is never
  retried, and once one answers with the challenge the host is asked nothing more in the run, published page or API
  (`_challenged_public`); what was read before it is kept, a challenge on robots.txt or the sitemap reads nothing and
  leaves the file as it was. Nothing changed for a refused site (the 429 share): its published pages are not asked.
- **Cost.** A front end's posting the backlog holds with a recent text (`common.Held`, as the board's own fetch uses
  it) is returned as stored, without its page: Eightfold's listing names the requisition (`atsJobId`); Radancy's
  names only its own job URL, so a Radancy front read writes that URL on the row (`extra["front_url"]`, carried by
  `onto_board` and `merge`) and `Held` finds the posting by it on the next read. A posting returned as stored is seen
  that day like any other; a retitled one is read again; a Radancy employer of its own is read as before. Measured
  2026-12-17 on one search: Boeing 12 requests, then 8 with its 4 postings held; BMS 20, then 10. Capital One's
  front (about 270 postings) costs its search pages plus the postings that are new or due. The first front read of
  a Radancy posting still reads its page (no row has its URL yet). A sitemap reads at most one page per listed job the
  rule takes, half a second apart. `--no-sitemap` turns the sitemap off, `--no-fallback` both; a narrowed board
  (`keep_queries`, `facets`) takes neither.
- **Tests**: `tests/python/test_workday_fallbacks.py` on recorded pages, trimmed (`tests/python/fixtures/workday_fronts/`).
  `evals/run_pipeline.py`: `pipeline.scrape.merge` is unchanged.

## The weekly refreshes move to Saturday, Monday and Wednesday (`chore/refresh-schedule`, 2026-12-18)

The owner: three refreshes a week, Monday 17:00, Wednesday 17:00 and Saturday 12:00 New York. Still one role set a
day ("Weekly for every scrape" above): MBA on Saturday (cron `0 17 * * 6`), product on Monday (`0 22 * * 1`), tech
on Wednesday (`0 22 * * 3`). Actions cron is UTC only, so the times hold in winter and run an hour later by the New
York clock in summer. Nothing else changes: the `REFRESH_*_SCHEDULE` variables, the families on the Mac runners
(`REFRESH_SELF_HOSTED`), the monthly directory and standards runs.

## The designer sample's band reaches 100% (`fix/designer-band-ceiling`, 2026-12-18)

After the tech refresh of 2026-12-18 (#349) `connective_media_designer` scored 90.13% against
`product_designer:associate` (85.70% on the data before), over the top of its 55%–90% band: the one failure in
`run_tech.mjs`. Nothing is wrongly credited: every evidenced row (figma, interaction design, prototyping, visual design,
design systems, accessibility, user research, discovery, UX collaboration) is on the page and in `must_evidence`, and
the gaps (industry fit, the presumed cross-functional, technical fluency, stakeholder and program rows) stay gaps. The
rise is the role's lists moving at a small n (43 to 51 postings): `prd`, a presumed row, fell under the common cut
(26% to 22%; the cut is 25%); `design_systems`, which the résumé shows, rose into it (31%); the industry-fit gap's weight fell
(0.40 to 0.33) and so did the lift on the presumed cross-functional row (0.32 to 0.20).

The ceiling goes to 100%, not wider by a few points. The sample is a designer read against the designer role at its own
level, the tech counterpart of the product samples written `experienced_in_role`, whose bands all run to 100%: for an
in-role match the band's job is the floor (a strong match must not read weak). The 90% ceilings of the tech samples
were set in one sitting before any score existed (PR 4 of the tech set). A ceiling that only a refresh's drift can
reach tests the drift, not the matcher; what a ceiling would catch (credit that is not on the page) is held by
`must_not_tag` and `real_gaps`. The other tech samples keep theirs: they are pivots or partial matches, scoring 44% to
81%. `evals/baseline_tech.md` is rewritten from the run.

## The Mac runners take every family but iCIMS; what the refreshes of 2026-12-18 showed (`chore/docs-currency-2026-12-18`, 2026-12-18)

**The runners.** Four self-hosted runners on the Mac mini (`mac-mini`, `mac-mini-2`, `-3`, `-4`; macOS user `agents`;
`~/actions-runner`, `~/actions-runner-2` to `-4`), started by launchd as LaunchAgents, so they run only while `agents`
is logged in. Automatic login is set and FileVault is off; no reboot has shown yet that they come back on their own.
`actions/setup-python` finds a Python 3.12.16 environment made from Homebrew's `python@3.12` under
`/Users/runner/hostedtoolcache` (`docs/SELF_HOSTED_RUNNER.md` states the setup). An old runner named `laptop`, offline
and still registered with the same labels, was why the refreshes of 2026-12-13, 12-15 and 12-16 were cancelled: their
Workday jobs waited a day for it. It is no longer registered.

**The variable.** `REFRESH_SELF_HOSTED` went from `workday` to every family of the three workflows but `icims`
(`amazon,apple,ashby,avature,bofa_servlet,eightfold,google,greenhouse,gs_graphql,jibe,kpmg,lever,mckinsey,mcloud,meta,oracle_hcm,paradox,phenom,radancy,smartrecruiters,successfactors,talnet,workday,yello`).
The hosted line of each family stays in the workflows as the backup: taking a family out of the variable sends it
back to GitHub's runners at the next run.

**What the refreshes of 2026-12-18 showed** (MBA #347, product #348, tech #349; all merged, MBA with "editorial checks
to fix"):
- iCIMS answered HTTP 504 to every listing request, from the Mac and from GitHub: nothing fetched (MBA 21 employers,
  product and tech 14), nothing closed, every employer partial.
- Jibe: connect timeouts for most employers from both addresses (MBA 22 of 25 failed, product and tech 18 of 20).
- Workday from the Mac still meets the challenge on most boards. Product: 184 hosts challenged; 35 employers read
  from a front end, 1 from the sitemap, 149 not read. Tech: 156 hosts challenged, 39 from a front end, 117 not read.
  The Mac's address raises the share that answers; it does not make Workday whole.
- `refresh-tech.yml`'s dispatch defaults to `count_only=true`: a hand run meant to refresh needs
  `-f count_only=false`, or it only counts (README, "Scheduled jobs").

**After the refreshes, on `main`:** the editorial checks fail (the taxonomy eval: `partnerships.people`'s carrier
`learning_design` co-occurs in 14% of the field's postings that ask for partnerships; the class picker: `must_top
BANA 5065` ranks 4th for a top 3, `must_top NBA 6340` 3rd for a top 2, and the known failure
`security_career_changer+tech.security_engineer: must_top NBAY 5725` now passes and should leave `known_failures`).
`node evals/run.mjs` counts 514 pass and 1 fail (`pivot_phd_hci`'s `show_through`: `customer_obsession` reads through
`surveys_feedback`) and exits 0, so CI passes over it. `security_career_changer` reads 81% against
`security_engineer:mid`, under its 85% ceiling. Each is under "Later".

**The schedule from January 2027** (owner, 2026-12-18): every role set at all three weekly slots (Saturday 12:00,
Monday 17:00, Wednesday 17:00 New York), instead of one set a slot. Not built: one set a slot holds until the new
year (under "Later").

## After the session of 2026-12-07: what the owner closed (`chore/plan-prune-workshop`, 2026-12-18)

The owner went through the items "Later" held for after the workshop and closed them; they are dropped from the list.
- The printed key and the session token are rotated, and the Anthropic key has a spend limit (owner: done).
- The five cap overrides in Vercel's Production environment stay (`OPEN_QUESTS_EMAIL_CAP` 8, `OPEN_QUESTS_IP_CAP` 320,
  `OPEN_QUESTS_DAILY_CAP` 400, `ASK_IP_CAP` 1,000, `SHOT_IP_CAP` 1,000): people on a campus share one Wi-Fi address
  outside a session too. The spend limit is the stop behind them.
- `/workshop` stays as it is, the record of that session, date and clock included (#323, the timetable by length, is
  closed; its branch `fix/workshop-timing` is kept).
- The example shelf stays on (`PROJECT_EXAMPLES_ENABLED`): the owner is content with the examples as written.
  `reviewed` in `web/data/project_examples.json` is still null; nobody set it.
- The run-through's mocks (`data/experiments/scratch/uat-2026-12-06-mocks/`) are not in the Mac mini's checkout, whose
  scratch folder is empty; the owner sweeps the laptop's copy.
- Moot with the session over, dropped: what to say in the room about writes, whether "Who asks for this" shows in the
  room (`PROJECT_ASKS_ENABLED` is unchanged), the two QR codes.
- Still open, in another thread of the owner's: reading the session's data ("First, in this order", item 2).

## No family holds a refresh (`fix/refresh-no-family-holds`, 2026-12-20)

**What was found.** Three scheduled refreshes were lost (runs 49174845127, 49482316964, 49720823757), and a slow scrape
was not the cause:
- The `scrape workday` jobs had the labels `self-hosted, macOS`. The Mac's runners were offline, so no runner took
  them. They sat queued for exactly 24 hours, and GitHub cancelled them ("exceeded the maximum execution time while
  awaiting a runner"). `timeout-minutes` does not count time in the queue. The build job needed `scrape`, so it waited
  the same 24 hours. With every family but `icims` in `REFRESH_SELF_HOSTED`, an offline Mac would now hold almost the
  whole refresh.
- After the wait, the builds failed for their own reasons. On 12-14, `pipeline.backlog snapshot --roles mba` raised on
  one `HTTP 429 too_many_connections` from Supabase storage (file 1,6xx of 1,815), and the build stopped before the
  extract. On 12-17, the tech data pull request conflicted: the build job checked out the commit the run started on,
  24 hours old by then, not the branch's head.
- One family can also hold a run on its own. In run 50533897264 (MBA, 2026-12-19), `scrape icims` took 280 of the run's
  338 minutes. All 21 iCIMS boards answered HTTP 504 to every search. Each of about 119 searches an employer was tried
  three times, with waits of 5 and 10 seconds: 7,515 requests, 5,010 answered with a 5xx, 0 postings fetched.

**What was decided, and why.**
- No job needs a job that may run on the Mac. A `probe` job asks the Mac's labels for one trivial step, and `plan`
  waits 3 minutes for a runner to take it. When none does, every family of the run uses its GitHub-hosted line (the
  backup rule of `docs/SELF_HOSTED_RUNNER.md`, now applied by the run itself), and the pull request says so. A run on
  GitHub's runners reads less of Workday; a run that waits a day reads nothing.
- Each family has a budget: twice its longest recent run, rounded up to 15 minutes, never under 30 (`icims` 60: its
  healthy runs take 4 to 10 minutes). `pipeline.scrape --budget-minutes` sends no request after it, and the job stops
  15 minutes later. An employer not read keeps its file as it was, so nothing of it is closed. The scrape exits 0 and
  its log names the employers not read. A budget is raised when its family is reported out of time in two runs in a row.
- The build needs a `settle` job, not the scrape jobs. `settle` ends when every scrape job is done, or when one is
  still queued, none is running, and no scrape job has started or ended for 30 minutes, or at 345 minutes. The build
  then goes ahead without the families that did not finish, and the pull request names each one and why, before the
  table. The 30 minutes have a known false positive: when another workflow's jobs hold all four Mac runners that long,
  the queued families are left out of this run. They are read at the next one.
- A breaker per fetch: three listing requests in a row that end in a 429, a 5xx or a network error, with none of the
  fetch read, give the board up (`common.BoardDown`; the employer fails and its file is untouched). The 504 case above
  then costs nine requests an employer, not about 360. A 4xx does not count: it is the board's answer. When an earlier
  listing page of the fetch was read, the fetch goes on with one try and no wait a page. Three is above the probes the
  adapters make before a first read (SuccessFactors tries its RSS feed after a failed search page: two at most).
- Requests get a connect timeout of 10 seconds (the read timeout stays 30).
- The build checks out the branch's head (`ref: github.ref_name`), not the run's commit.
- The dated snapshot tries one file's upload again on a 429 or a 5xx, and its step no longer stops the build: a
  failure is a line in the pull request.
- A `close` job cancels the run when a job is still queued at its end, so a probe or scrape job no runner took does
  not hold the workflow's concurrency group for a day.
- The summary and the body of the pull request moved from inline Python in each workflow to `pipeline/refresh_report.py`.
  The three bodies read as before; a test holds that for a run where every family finished.

## A health record per employer, the boards that moved, expiry off (`feat/employer-health`, 2026-12-20)

**What was found.** The MBA refresh of 2026-12-19 read 1,258 of its 1,718 employers in full and 217 in part. The
failures were visible only as log lines:
- 203 of 315 Workday employers were refused from GitHub's runners. Only 58 of them have a front end in
  `data/raw/workday_fronts.json`. One ERROR line named them.
- 18 boards answered HTTP 404: on Ashby Hilbert, Oso, Corridor, Formation, Cursor and Nectar Social; on Greenhouse Amca,
  Cribl, GetYourGuide, Liberate, Apollo.io, Fellow, DriveWealth, MarqVision, Nothing and BuildOps; on Lever Crossing
  Minds and Riot.
- Kearney's Yello board failed with "no search URL": `https://kearney.recsolu.com/job_boards/1` now redirects to
  `https://kearney.wd504.myworkdayjobs.com/External`.
- Jibe: `jobs.booking.com` does not resolve, and 19 other hosts timed out on connect. All 21 iCIMS boards answered 504.
- Open postings stay open while their employer is not read. On 2026-12-20 the MBA backlog had 83,307 open postings,
  24,300 of them not seen for more than 14 days; about 15,000 of those are at refused Workday employers (Accenture 3,480).
  Product had 1,908 of 10,705 such postings, tech 2,637 of 15,742.

**What was decided, and why.**
- One outcome per employer per attempt (`pipeline/health.py`): `full`, `partial` or `not_read`, a kind and a short
  note. The scrape writes them with `--outcomes` and records them at its end in a Supabase table, `employer_health`
  (GradBuddy project), not in a file. The scrape jobs run on separate runners and share only the database; a failed
  employer writes no file; a tracked file would need a commit from every scrape job. The counters (`misses`,
  `partial_runs`) are computed in SQL, so two jobs that record at once lose nothing. `--no-db`, `--count-only` and
  `--batch` record nothing. Before the migration is applied, a scrape logs one line and goes on.
- HTTP 401, 403 and 429 count as `refused`; 404 and 410 and a board page that answers from another host as `moved`.
  A partial fetch takes its worst reason: front end, then a listing error, then few came back, then the page cap.
  `partial_runs` does not change on an attempt that read nothing.
- `pipeline.scrape --failing [N]`: `misses >= N`, or `partial_runs >= N` with the last kind `listing_error` or
  `few_came_back` (a page cap or a front end is partial by design). It needs the database and implies `--refresh`.
  With `--only`, the union. A dispatch with `failing` or `only` takes no snapshot and says "(selective)".
- `pipeline/resolve.py` looks for the board an employer moved to, with code only: the old board's address and its
  redirects, then the employer's own website (eight pages at most). No model, no search engine, no third-party lookup,
  and nothing done about a challenge (the employer ends as blocked). A board found must answer one listing request with
  a title the role set keeps, and be tied to the employer: reached by the old board's redirect, or from a page of the
  employer's own site (or the site its home page redirects to: liberateinc.com to liberate.ai). A Greenhouse board's
  name must match the employer's, so a same-word board ("apollo" for Apollo.io, "nothing", "formation") is a candidate,
  not a proposal. The selection: `moved` or `dns` after one miss; `timeout`, `server_error` or `other` after three;
  never `refused` or `out_of_time`, which say nothing about the board. The output is a file
  (`data/processed/board_proposals_<roles>.json`) and two lines in the pull request; a person applies a proposal in the
  source registry. The build runs it with `continue-on-error`.
- A posting keeps the `ats` of the board it was read from. When the employer has moved, a complete fetch from the new
  board closes the old board's open postings that day, and they never count toward "few came back" or a check one by
  one. An incomplete fetch closes none of them.
- Expiry, off (`extract.EXPIRE_OPEN = False`, `EXPIRE_DAYS = 14`). Expired is an open posting whose `last_seen` is more
  than 14 days before the newest `scraped_at` of its folder: a run that reads nothing expires nothing more. On, it is
  `open: false` with `expired: true` in the processed rows (MBA, tech) and dropped with the closed ones (product); every
  reader of `open` (`build_graph`'s `n_open`, `jobs_open`, `game_passages`, the site's open counts and lists) then treats
  it as closed. Nothing is written to the raw files: expiry is a reading, so an employer read again is open again.
  Off, the output is byte for byte what it was (`extract --roles tech` on the backlog of 2026-12-20 left
  `data/processed/jobs_tech.json` unchanged), and the build log carries one line that the pull request shows.
  `check_missing` is unchanged: a posting checked one by one and still open gets a new `last_seen`, so it does not expire.
- Would expire on the backlog of 2026-12-20, counted on the postings extract keeps (title filter and dedupe applied):
  MBA 23,245 at 326 employers (Accenture 2,352, Alphabet 897, Stryker 500); product 1,839 at 180 (Nvidia 121,
  Mastercard 94); tech 2,580 at 175 (Booz Allen Hamilton 118, Alphabet 116).
- A refresh dispatched from another branch than `main` writes its body to the build job's summary and opens no pull
  request. A fix can be tried with `--ref` before its merge.
- The resolver's first run (Kearney and the 18, `--roles mba --only`, 154 requests, 55 s) gave 7 proposals and 12
  employers to research. Six were applied by hand, each read through its adapter first: Kearney to Workday
  `kearney.wd504.myworkdayjobs.com/External`; Liberate (`liberateai`), Fellow (`fellowai`), Nectar Social (`nectar`),
  DriveWealth and BuildOps (same names) to Ashby. Apollo.io (Ashby `apollo`) was not applied: the merge of
  `data/registry.json` keeps the name a board uses, so the move would rename the employer "Apollo" and change its
  backlog file.

**What the first selective run showed** (run 50667676250, `-f only="Kearney, Liberate, Fellow, Nectar Social,
DriveWealth, BuildOps"`, on this branch):
- `scrape yello` failed. Kearney was the family's one employer and now is on Workday, so
  `pipeline.backlog pull --ats yello` exited 1 ("no mba employer in the registry is on that kind of board").
- Six employers started 27 scrape jobs, one per family and shard. 25 had nothing to do and held the four Mac
  runners for about 15 minutes.

**What was decided.**
- A family with no employer is nothing to do, never a failure: `backlog pull --ats` prints its line and exits 0. A
  scrape of an empty family already reached its last line, and its summary reads as a family that finished.
- The plan counts, per family and per Workday shard, the employers the run would fetch (`scrape.family_counts`, the
  scrape's own `--only` and `--failing` rule and `--shard` cut; no request) and starts no job for a line at 0. The
  plan job now installs the packages and reads the health table for `failing`. When a count cannot be made (no
  table, a registry that does not load), every family with an employer runs, with a warning: the plan never fails a
  run. The six-employer run above now starts two jobs: `workday 2 of 2` and `ashby`.
- No family left: the scrape job's `if` stops it (GitHub rejects an empty matrix), `settle --expected 0` ends at once
  (no `--expected` still means unknown), and the build does not run, with the notice "nothing to fetch: no employer
  matched". `close` needs `settle` and `build` with `always()`, so it still runs and finds nothing queued.
- The `yello` adapter and its line stay: an empty family costs nothing now, and the next Yello employer needs no
  workflow change. `evals/runner_trial.json` loses its `yello` row (Kearney is a Workday employer; a trial would
  have reported it as "no log").

## One number for a refresh (`feat/refresh-one-number`, 2026-12-20)

**What was found.** The refresh pull request hid the real state. In PR #354 (MBA, 2026-12-19) the table's "partial
217, failed 40" mixed 106 employers that only reached our own page cap with real faults. 203 of 315 Workday employers
were not read at all ("the site refuses this address"), and the pull request did not show them until the previous
branch added a line. The title "(editorial checks to fix)" read as a failed scrape, but those checks never hold the
postings. Nothing said how fresh the data was.

**What was decided, and why.**
- One number per refresh, in two shares: the share of the set verified in the last 7 days.
  - Employers: the role set's registry employers with an adapter (as `scrape.main` selects them; a folded board is one
    employer). Verified: `last_full` within 7 days of the stats day, or else `last_read` within 7 days with the last
    kind `page_cap`. The stats day is the build's date (UTC). The other buckets: read in part in 7 days (`front_end`,
    `few_came_back`, `listing_error`, or an earlier partial read when the last attempt read nothing), not read in 7
    days (by kind; `not_tried` when no attempt was made in 7 days), and no record yet.
  - Open postings: the open postings extract keeps (its title filter and dedupe), seen within 7 days of their folder's
    reference day. Also counted: seen 8 to 14 days before, and older (what expiry hides; it equals the would-expire
    count).
- A page cap counts as read. It is our own limit on pages per search, not a fault; the postings past it are checked
  one by one. The headline shows the split (in full, to our page cap).
- `pipeline/refresh_stats.py` writes `data/processed/refresh_health_<roles>.json` after the extract, with
  `continue-on-error`. It reads the `employer_health` table; when the table cannot be read, it counts this run's
  summaries and says "this run only". Extract writes the posting counts to `data/processed/freshness<suffix>.json`
  as it reads the raw files: a second reading takes about six minutes for the MBA set. The file keeps the shares of
  the last merged refresh (the file at git `HEAD`) as `previous`, so the pull request shows the change.
- Floors: 60% of employers, 50% of open postings (`FLOOR_EMPLOYERS`, `FLOOR_POSTINGS` in `pipeline/refresh_report.py`).
  The owner chose the lower pair on 2026-12-21 (70% and 60% were proposed): only a badly broken refresh is flagged.
  The MBA set was at about 80% and 70% then. The owner also accepted the title wording, and expiry stays off until a
  one-line pull request turns it on after a refresh shows the count. The rule is the same for every run, a selective one too: the shares are for the whole
  set.
- The title puts the scrape's result first: `MBA refresh of <date>: 79% of employers, 69% of open postings verified in
  7 days`, then `(selective)`, then `(editorial checks to fix)`. The phrase of 2026-11-29 stays when an editorial check
  fails. Under a floor the shares start with `BELOW FLOOR`. A draft keeps `(evals failed: do not merge)`. With no stats
  file of the day, the title has no shares. `pipeline.refresh_report title` writes it for the three workflows; their
  branch logic is unchanged. The stats and freshness files go with a pull request and do not make one.
- The body, in order: the headline (bold, one line: both shares, the split, the change from the last refresh or "first
  run with this number", the floor that fell); the open postings not seen for 14 days and still shown; the run; the
  families that did not finish; the table (employers, read in full, to our page cap, read in part, not read, fetched,
  open, new, closed, and a total); the employers not read, by kind in plain words, with names; the employers read in
  part, the same way; the employers read to our page cap, collapsed; the boards that moved and the research list; the
  checks. A summary without outcomes (an artifact of before 2026-12-20) is read from its partial and failed lists. The
  body is cut to GitHub's 65,536 characters, the longest lists first; PR #354's body was about 47,000.

## Expiry on for the MBA and tech sets (`chore/expiry-on`, 2026-12-21)

**What was decided.** The owner (2026-12-21): a posting not detected for 14 days comes off the site, but stays in the
corpus, so the index of what each role asks for keeps it. `extract.EXPIRE_OPEN` is on.
- MBA and tech (the backlog sets): an open posting whose `last_seen` is more than 14 days before its folder's reference
  day is written `open: false`, `expired: true`. It stays in the processed file, so it counts in every share, statistic
  and evidence sentence; every reader of `open` (`build_graph`'s `n_open`, `jobs_open`, the site's open lists and
  counts) no longer shows it. A later read that finds it moves `last_seen`, and it is open again. The MBA set's
  postings read from the product folder (`jobs`) follow the same rule.
- Product: unchanged. The product set has no `open` field: expiry could only drop the posting, which would also take it
  out of the skill index, against the decision. `extract.EXPIRE_DROP_PRODUCT` (off) holds that apart; a stale product
  posting is kept and shown and only counted (the build log's line, freshness `older`, the pull request's sentence "are
  still shown: expiry is off for this role set").
- One helper, `extract.expiry_on(roles)`, says which rule a set follows; the build log's line, the freshness file
  (`expiry_on`), `refresh_stats` (its `open` leaves `older` out only where they are hidden) and the pull request's
  sentence read it.

**Counts on the backlog of the last refreshes** (product and tech 2026-12-18, MBA 2026-12-20; re-extracted in a
worktree, nothing committed):
- Tech: 2,580 open postings at 175 employers expire (Booz Allen Hamilton 118, Alphabet 116, ServiceNow 95). Open
  postings 15,253 → 12,673; in the United States (the graph's `n_open`) 13,959 → 11,547. The 21,760 postings and
  the 19,872 in the graph are unchanged. `evals/run_pipeline.py --roles tech` 1,932 pass, 0 fail;
  `evals/run_tech.mjs` 302 pass, 0 fail (both as their baselines).
- MBA: 23,245 open postings at 326 employers expire (Accenture 2,352, Alphabet 897, Stryker 500), 1,208 of them in
  the product families read from `jobs`. Open postings 80,115 → 56,870; in the United States (the graph's `n_open`)
  44,354 → 32,694. The 141,134 postings are the same; no row changed but its `open` and `expired`.
  `evals/run_pipeline.py` 3,248 pass, 0 fail (as its baseline).
- Product: 1,839 at 180 employers would expire and are still shown; `data/processed/jobs.json` is byte for byte what
  it was.

The first refresh of each set after the merge writes its data with expiry on; nothing generated is in this change.

## The twelve employers that needed research (`fix/registry-research-2026-12-21`, 2026-12-21)

The resolver's first run left twelve employers for a person. Each was looked up by hand on 2026-12-21: the old
board (404 again for all twelve), the employer's own site, then one plain GET of the board's listing endpoint. No
scrape was run and nothing was written to the database.

**Fixed** (source rows changed, old board kept in `notes`; `pipeline.merge_registry` reproduces `data/registry.json`):
- Cribl: Greenhouse `cribl` → Ashby `cribl` (65 postings). The board is named in the script of `cribl.io/careers/`,
  which the resolver does not read. Both source rows (Sequoia and startups) changed.
- GetYourGuide: Greenhouse `getyourguide` → Ashby `GetYourGuide` (78 postings). `careers.getyourguide.com`
  redirects to `getyourguide.careers`, whose job router script names the board. `getyourguide.com/careers` answered
  403; it was not retried.
- Corridor: Ashby `corridor` → Ashby `corridor-advisors` (6 postings), the board the open-positions block of
  `corridoradvisors.com/careers` reads.

**Not fixed:**
- Amca: its jobs are pages on its own site (`amca.com/careers/<role>`, 39 role pages, JobPosting JSON-LD on each,
  apply form on the site). No board family to read.
- Hilbert: Rippling, `ats.rippling.com/hilbert/jobs`, linked from `hilberts.ai`. No adapter; the board answered a
  challenge (403) to a plain GET.
- MarqVision: Gem, `jobs.gem.com/marqvision` (`marqvision.com/careers` redirects there). No adapter; the page renders
  its list in the browser, so no count was seen.
- Nothing: Kula, `careers.kula.ai/nothing` (`nothing.tech/pages/careers` redirects there), 20 postings on the page.
  No adapter.
- Riot (now riot.ai, Riot Security): Workable, `apply.workable.com/riot/`, linked from the home page; 19 postings on
  the account's widget endpoint. No adapter.
- Formation: `formation.dev/careers` redirects to a Gusto board, which answered 403. No adapter; not retried.
- Oso: acquired by Tiny on 2026-10-06 (`osohq.com/post/oso-has-been-acquired-by-tiny`); most of the team joined
  Temporal. The jobs page still links Ashby `Oso`, which answers 404.
- Cursor: `cursor.com/careers` reads Ashby but shows "No open positions at this time"; the site's banner says Cursor
  is now Grok Build. Ashby `cursor` answers 404.
- Crossing Minds: the team joined OpenAI in June 2025; `crossingminds.com` fails its TLS handshake and no board
  answers under its name.

## Apollo.io to its Ashby board, name kept (`fix/apollo-io-board`, 2026-12-21)

**Decision (owner, 2026-12-21).** Apollo.io moves from Greenhouse `apolloio` (404 on 2026-12-20 and again on
2026-12-21) to Ashby `apollo`, and keeps the name "Apollo.io". Its backlog file (`apollo-io.json`), its
`employer_health` row (keyed by role set and that slug) and its history stay where they are.

**The mechanism.** When several startup rows share one board, `pipeline.merge_registry` keeps the name the board
uses. On Ashby `apollo` that is "Apollo", the name of Sequoia's row and of a second row in
`data/raw/registry_startups.json`, so the merged entry would have become "Apollo" (slug `apollo`) and taken the name
of the directory's a16z "Apollo" (Apollo GraphQL, `ats` unsupported). A source row may now carry `"keep_name": true`:
on a shared board its name wins before the board's name, the fund count and the length. It goes on a row whose
employer's name is not the board's word. Only Apollo.io's row has it. Before the registry edit, the merge with the
new rule wrote `data/registry.json` byte for byte as committed.

**The change.** All three source rows on Greenhouse `apolloio` (Apollo.io and Apollo in `registry_startups.json`,
Apollo in `registry_sequoia.json`) are now on Ashby `apollo`, the old board and the evidence in `notes`. In
`data/registry.json` only the Apollo.io entry changed: `ats`, `config`, `keep_name`, `notes`. "Apollo" and "Apollo
Global Management" are unchanged.

**Evidence.** `https://www.apollo.io/careers` ("Apollo.io Careers") links 27 postings at `jobs.ashbyhq.com/apollo`;
`api.ashbyhq.com/posting-api/job-board/apollo` answered 27 postings with the same 27 ids (engineering, GTM and G&A
roles: application security, solutions consulting, data science). The first complete fetch from the new board closes
the Greenhouse postings still open (`scrape.other_board`).

## A build that gives the same bytes anywhere (`fix/deterministic-build`, 2026-12-21)

**Why.** The graph files the refresh commits (ubuntu, UTC, Python 3.12) could not be rebuilt byte for byte on the
owner's Mac. Three causes, none of them a change in content:
- Local time: `posted_day` turned epoch dates into the local day, and `today` and the `generated` stamps were local.
- File-system order: the depth files were read with an unsorted `glob`, so the key order of `subskills*.json`
  followed the directory listing.
- Hash order: the product graph's edge list iterated a set, so the edge order of `graph.json` followed the hash seed.

**What changed.**
- `build_graph`: epoch posting dates are the UTC day; `today` (`utc_today`) and both `generated` stamps are UTC; the
  depth files are read sorted (also in `roles_tech`); the product edges are written in sorted order, as the MBA and
  tech edges already were.
- `extract`: the oldest day a closed posting is kept (`KEEP_CLOSED_DAYS`) counts from the UTC day.
- `scrape`: `first_seen`, `last_seen`, `text_seen` and `closed` are the UTC day (`scrape.utc_day`) and `scraped_at`
  is UTC in the same format, so a Mac runner in the evening stamps the day a Linux runner would. The yello adapter's
  posting age counts from the UTC day. Stamps already in the backlog stay as written.
- Checked: three builds in New York and Tokyo with different hash seeds give the same bytes; against the committed
  files only `generated`, the key order of `subskills*.json` and the edge order of `graph.json` changed. Those four
  files are committed in their new order.

## No booking with the owner (`chore/remove-booking`, 2026-12-22)

**Why.** The owner deleted the two calendars behind the 30-minute and the 90-minute sessions and asked for every way
to book one to go.

**What changed.** Removed, not switched off: `SESSION_URL` and `BOOKING_TALLY`, the "Having trouble or want to dive
deeper?" line under the projects and on a picked project, the $40 booking card under the open tree, the 30-minute
button on `/fly` (LinkedIn is the one way to stay in touch there), and the workshop guide's line about it, on the page
and in its PDF. A test holds that no page or script on the site has a calendar link or a booking form. The Tally form
itself ("Book your project session") lives in the owner's Tally account and is not part of this change.

## UI tests that a refresh broke, and the tip that took the focus (`fix/ui-specs-live-data`, 2026-12-23)

Eight UI tests failed on every run on `main` at `91ecd86`, phone and desktop, and two failed from time to time.

- **The data moved under six of the eight; the app was right.** 1Password got a Senior PMM posting, so it was no longer
  "above the level" (`uat_leftovers`, two tests; `uat_m3`). Glow (glow.io) lost its postings, so neither Glow had any
  (`directory_wiring`). Product postings, which carry no `firstSeen`, filled the first page of Newest, so no card there
  was New (`jobs_track`, both variants).
- **How the specs hold now.** `pmmCompanies()` in `tests/ui/fixtures.mjs` picks the two companies from the data: one with
  PMM postings in reach, one with all of them above. `directory_wiring` serves the committed files with the Glow pair's
  state set. `jobs_track` takes the last visit from the newest `firstSeen` day, checks every card of the whole list as
  before, then a role's list whose first page holds both New and older postings.
- **`open_jobs` (both variants) expected a posting twice.** Its list for the company kept the second copy of a posting
  two role sets hold; the app reads the answer, which drops the copies. The spec drops them the same way. The app was
  checked for the same fault: 529 picks in two roles, none offered a copy of the picked job.
- **`classes.spec` :188 was a real fault of the guide.** The first tip could open over a class's panel the person had
  just opened, or just after they closed it, and take the focus. `web/guide.js` now counts the panel as open
  (`busyNow`), and a press that opens a panel or a dialog while a tip waits drops the tip for that visit; the screen
  stays due. With the front door on no tip opens by itself, so production did not show it. `guide.spec` holds both cases.
- **`uat_m3` :750** counted a button right after a reload, before the page was drawn. It waits for the question now.

## The editorial checks pass on `main` again (`fix/editorial-checks`, 2026-12-23)

**Why.** CI on `main` failed on two editorial checks since the December refreshes, with no code changed.

**What changed.**
- `partnerships.people` in `pipeline/fields.json`: the carrier `learning_design` (14.6% of the field's postings that ask
  for partnerships, 15% asked) gives way to `succession_workforce_planning` (46%, against 32% of all the field's
  postings): the entry is about universities and vendors as a source of talent.
- `course_list+strategic_finance`, `must_top BANA 5065`: a known failure with its reason. Accounting close fell under
  the gap line (24.5%, 25% asked), and a false Office suite tag puts the ML hardware class above it. The threshold and
  the expectation stay.
- `security_career_changer+tech.security_engineer`, `must_top NBAY 5725`: passes, so it leaves `known_failures`.
- `graph_mba.json` was rebuilt with `build_graph`; the carrier is its only change. Its `generated` date stays
  2026-12-20, and the files where only that date moved are left out: the site shows it as the day the data was refreshed.

## Two boards to Ashby, and why iCIMS answers nothing (`claude/project-thread-vurwvu`, 2026-12-27)

**The boards.** Altana AI (Greenhouse `altanaai` to Ashby `altana`) and Defense Unicorns (Greenhouse `defenseunicorns` to
Ashby `defenseunicorns`), in `registry_startups.json`; `pipeline.merge_registry` writes `data/registry.json`. The old
boards answer 404. Each employer's careers page links the new one, and the resolver read a title from each on 2026-12-26.
Defense Unicorns' page still links Greenhouse for its Skill Bridge program only.

**iCIMS.** The adapter is not at fault: it fetched 674 postings on 2026-12-13. iCIMS took all its products offline on
2026-12-17 at 11:00 New York time over "a potential security incident" (`https://icimsstatuspage.statuspage.io/`). The
refreshes got 504 on 2026-12-18 and 12-19, and host names that do not resolve since 2026-12-22. Jibe, also an iCIMS
product, failed from the same days; that it is the same outage is an inference.

**Decided** (owner, 2026-12-27): no code change. The 14-day expiry hides these postings as it does any other, and a
refresh of `icims` and `jibe` for each role set runs once the service is back. Until then a board proposal for an iCIMS
employer is not applied: a host that does not resolve is the outage, not a move.

## The scraper keeps its Chrome name (`claude/project-thread-d7rrnt`, 2026-12-26)

The owner (2026-12-26): the scraper keeps the Chrome User-Agent it sends (`UA` in `pipeline/adapters/common.py`), and the
rule "no browser imitation" of 2026-11-28 and 2026-12-17 is withdrawn; its words are taken out of those two sections.
No code changed: a board that answers with a challenge is still left alone for the run (`common.is_challenge`).

## Workday: no fixed page limit (`claude/project-thread-d7rrnt`, 2026-12-27)

The owner asked for our own limits on scraping to go. Workday searches stopped at 15 pages (300 results); the last product
refresh cut 149 searches that way (2026-12-22) and the last MBA refresh 17 (2026-12-26). Two changes, in
`pipeline/adapters/workday.py`:

- **Every board under 2,000 postings is walked.** Before, a board with more than 25 pages, or than twice the searches, was
  searched, so the product set (11 searches) searched every board over 500 postings. A walk is at most 100 pages, gives
  every posting once, and is a complete fetch, so the merge can close what is gone. The MBA set (117 searches) walked
  these boards already.
- **A search of a larger board goes on past 15 pages** until three pages in a row give no posting the fetch keeps and did
  not have (`DRY`), or to page 100, the last the API serves. A search with nothing new past page 12 costs what it did.

- **Cost, not measured.** At most 85 more requests for each search that was cut: 1,445 for the MBA set (its last Workday
  jobs made 13,993), 12,665 for the product set (8,179). A
  walk replaces a board's searches and can cost more than they did where none was cut (at most 100 requests a board; all 195
  boards under 2,000 were 5,890 pages on 2026-11-27). The real number is expected to be far lower. More requests may
  bring more refusals (an inference of 2026-12-18), so the first refresh after the merge is compared on both.
- **Left as they are.** The tech set reads three pages a search on purpose: it samples 30 postings per employer and role.
  The other families keep their limits (SuccessFactors, Oracle and Eightfold have the most employers cut).
- **Merge** only after the full-slot refresh test of 2027-01-04 to 01-06 is read.

## Workday's challenged boards: the 12 Radancy careers sites move to the sitemap reader (`claude/project-thread-d7rrnt`, 2026-12-27)

The owner approved the move. The 12 `radancy` rows of `data/raw/workday_fronts.json` (Amgen, AT&T, Barclays, Becton
Dickinson, Boeing, Capital One, Comcast, Genuine Parts, Greystar, Palo Alto Networks, Sysco, Unilever) are now
`careers_sitemap` rows. The robots.txt of 11 of them disallows `/search-jobs/`, the path of the search we used
(Barclays allows it); none disallows the sitemap or the job pages read.

- **Checked on 2026-12-27.** Every sitemap lists its jobs (285 at Unilever to 2,190 at Genuine Parts). Of 60 job pages, 59
  had a JobPosting block and 57 linked to the board; the other 3 are Becton Dickinson jobs of the
  tenant's other sites (France, Turkey), left out as before. A read with part of the title rules gave 163 postings, all with a requisition id.
- **AT&T's id.** A page can name R-132274-1 for a job path ending in `_R-132274`: the reader takes `R-132274`, the form
  592 of 593 stored AT&T rows have.
- **Cost.** A search read the pages its queries found; a sitemap gives every title the rule takes (AT&T: 1,040 pages for the
  MBA set on the first read). Later refreshes reuse the held texts. AT&T lists one requisition under several cities,
  and those extra pages are read each time.
- **Kept.** `radancy.py` still reads the Radancy employers that have no Workday board; no front end uses its
  `cfg["board"]` path now.

## Workday's challenged boards: careers sites read from their sitemap (`claude/project-thread-d7rrnt`, 2026-12-27)

The owner chose employers' own careers sites as the way to read refused boards (a dry run of 2026-12-27 read 0 of 20
Workday boards) and approved a reader that takes job pages from an employer's sitemap, Carrier first.
`pipeline/adapters/careers_sitemap.py` is that reader, a front end like the others (`scrape.read_front`): it adds and
refreshes postings and closes none. These sitemaps have no 100-job cap, unlike Workday's own.

- **Seven rows added to `data/raw/workday_fronts.json` (64 to 71).** Six use the new reader: Baxter, Carrier, GE
  Vernova, McKesson, Stryker, Wells Fargo. Read with the tech title rule on 2026-12-27, they gave 357 postings, every one
  with a requisition id of its board; Carrier with all three title rules gave 166 of 166. Baker Hughes is a Phenom site and
  takes the Phenom reader (5 of 5 on the board).
- **Baxter's id.** Its page names 211191 for a path ending in `_JR-211191-1`; the reader takes the path's `JR-211191`.
  Baxter was left out on 2026-12-17 because the board wrote `JR - 213477`. It changed its form: the board's API gave the
  spaced form last for postings first seen on 2026-11-15, and all 103 postings first seen since 2026-12-18 have `JR-`.
  A stored row in the old form is found by its job path and keeps its id.
- **Not added.** Disney's sitemap lists 733 jobs, but its pages carry no JobPosting block and no link to the board.
  Travelers' and Allstate's sitemaps list no jobs. Intel's robots.txt redirects to a host this environment does not reach.
  IQVIA refuses its job pages with a challenge, and PwC's site gave no connection: both unread.
- **Left out on purpose.** The 12 Radancy rows still use the site's search. The robots.txt of all four Radancy sites read
  on 2026-12-27 (Baxter, Carrier, Disney, McKesson) disallows its path, `/search-jobs/`; see "Later".

## Workday's challenged boards: the front ends left to try (`fix/workday-fronts-left-to-try`, 2026-12-26)

The "Later" list named the front ends that failed the check of 2026-11-28 or 2026-12-17. Each was asked again on
2026-12-26: one search page (100 jobs; Phenom's `/widgets`, Eightfold's `pcsx` search) and one job detail, five
seconds apart. Six rows were added to `data/raw/workday_fronts.json` (58 to 64); no registry row moved.

- **Chewy, TJX, Cullen/Frost: the same board, in another spelling.** The registry's boards are right. Chewy's and
  TJX's apply links are the board in its `wdN.myworkdaysite.com/recruiting/<tenant>/<site>` form, and Cullen/Frost's
  spell the site `External` where the discovery record has `external`. The check of 2026-11-28 counted neither;
  `workday.board_job` (2026-12-17) reads both. Chewy 100 of 100 on the board, Cullen/Frost 100 of 100, TJX 99 of 100;
  in every one the `jobId` ends the job path, and the job detail gives the description (3,861 to 4,809 characters).
- **KBR: gains nothing.** careers.kbr.com is no longer Phenom: it is a page, "KBR and Trinzic", that links
  jobs.kbr.com and careers.trinzic.com. jobs.kbr.com answered the search with a 403 (CloudFront), which is reported,
  not worked around. careers.trinzic.com is the front end of Trinzic, the Mission Technology business KBR spun off:
  its 100 links are all on trinzic.wd115.myworkdayjobs.com/Trinzic_Careers, another company's board, so no front for
  KBR. One listing request to KBR's own board answered with 938 jobs: the registry's board is current.
- **Danaher and Merck: the board's jobs only.** Danaher 84 of 100 on the board; the other 16 are jobs in China whose
  apply link is app.mokahr.com. Merck 61 of 100; the other 39 are Hiring Our Heroes fellowships with `P-` ids
  (P-101024) and no apply link. Both fail nine in ten, and the jobs off the board are not the board's requisitions:
  `onto_board` would add each, keyed by its `jobId`, as a row the board never wrote. The narrower rule is a row's
  `"board_only": true`: `phenom.fetch` then keeps only a job whose apply link is a job of the board and whose `jobId`
  ends its path, before any detail is read. On the pages asked, every job on the board met it. TJX takes it too (its
  one other job is in Spain, `P-100100`, with no apply link). The 45 Phenom rows of 2026-11-28 are read as before.
- **Micron: answers again.** The Eightfold search answered with 10 positions and the detail with the posting (5,964
  characters). All 10 `atsJobId` are in the board's form (JR117683), 3 of them are the requisitions of job paths of
  the board in `web/data`. The detail links no job of the board, so a new posting carries the Eightfold page as its
  URL and a stored one keeps its board URL (as the test of 2026-12-17 holds). On 2026-12-17 the same API answered 403
  after one search and one detail; if it does so in a run, the front end gives nothing and the sitemap is read.
- **Baxter: left as is.** Nothing was asked. The row still needs the board's own requisition form ("JR - 213477"),
  which neither the page nor the job path gives.
- **Tests**: `tests/python/test_workday_fallbacks.py` reads Merck's search (trimmed: two jobs on the board, one
  fellowship) and job detail, with a Danaher Moka job and a `jobId` that does not end its path added: a `board_only`
  front keeps the two, reads no detail for the others, and a front without it is read as before.

## The employers we cannot read now: a link to their own boards (`feat/unread-employers-link`, 2026-12-27)

**Why.** Since 2026-12-21 an open posting not seen for 14 days leaves the open lists of the MBA and tech sets. An
employer whose board we cannot read (most often a Workday board whose front answers our client with a challenge, which
we never work around) then shows no job at all. To a student it looks like an employer with no jobs, which is false.
The owner's decision: keep such an employer visible on Find jobs with a link to its own careers board. No stale
posting is shown as open, and expiry does not change.

**What.**
- `pipeline/unread_employers.py --roles <set>` writes `web/data/unread_employers{,_mba,_tech}.json`: `reference` (the
  folder's reference day), `days` (14, `EXPIRE_DAYS`) and `employers: [{company, url, last_read}]`, sorted, UTC days,
  no clock read. Each refresh runs it after `pipeline.jobs_open` (a failure keeps the old file); `run_all.sh` runs the
  product set's.
- **How an employer enters.** (a) Not read: the set's own scrape last wrote its raw file (`scraped_at`) more than 14
  days before the folder's reference day (the newest `scraped_at`, the clock expiry uses); only registry rows with an
  adapter count. (b) No row of the set in `jobs_open.json`. **How it leaves:** a read (full or partial: a front end or a
  sitemap counts) rewrites the file, or a posting of the set is open; the next build drops it.
- **No link to a board we know is gone** (review, 2026-12-27). Left out: an employer that `pipeline.resolve`'s file for
  the set (`data/processed/board_proposals_<roles>.json`, written before this step in each refresh) names with the kind
  `moved` (404 or 410, or another host) or `dns` (the host does not resolve) for the board the registry still holds,
  whether or not a new board was proposed: until a person applies the proposal, the registry's board is the one we
  would link. An entry about a board the registry no longer holds does not count (Nothing, Greenhouse to Kula; Riot,
  Lever to Workable: both new boards read on 2026-12-27). Also left out: an employer with no raw file (never read),
  since nothing says its address answers. The run line names both.
- **Why the raw files, not `employer_health`.** The build job holds the files (it pulls the backlog before extract) and
  reads them for the postings; they are expiry's own inputs, so the two cannot disagree; the table changes with every
  scrape, also runs whose files the build does not hold, so the same files could give different bytes. Checked against
  the table on 2026-12-27 (read only): every employer in the MBA and tech files was `not_read` at its set's last run
  (MBA 112 refused, 9 moved; tech 47 refused, 9 moved), and no row's `last_read` is later than the file's day. After
  the rule above, the only listed employers whose row says `moved` are Nothing (MBA) and Riot (all three sets): the row
  is about the old board, and the link is to the new one.
- **(b) is per set.** GE Vernova, Carrier and Leidos have product or tech postings and no MBA posting: they are in the
  MBA file, because the set's own jobs are the ones missing. The screen shows the note beside such postings.
- **The board address** (`board_url`): Workday `https://{host}/{site}`, Greenhouse, Lever, Ashby, SmartRecruiters and
  Oracle by their public pages, a host-based page for the others, a `careers_url` when the row has one; an API host
  (m-cloud, the Goldman Sachs API) gives none and the employer is left out and named in the run line.
- **The screen** (`web/unread.js`, `app.js` jobsScreen, strings in `Copy.jobs.unread`): when the search words or the
  Company filter name such an employer (three at most), "We cannot read the {employer} job board now." and "Open the
  {employer} job board ↗" (a new tab, `rel="noopener"`): in the empty state when no posting shows, else under the
  results, so no posting moves down. Under the pager, one closed line (`details.disc`), "N employers we cannot read
  now", opens the whole list with the day each was last read. No privacy line.
- **The flag.** `UNREAD_EMPLOYERS_ENABLED: false`: off, the screen is as before and no file is fetched
  (`capture.test.mjs` holds both). The flip is a one-line PR once the three files are on `main`; this branch commits
  them, built locally from a `pipeline.backlog pull` of 2026-12-27, the committed `jobs_open.json` and the committed
  resolve files: product 32 (reference 2026-12-21; 3 gone left out), MBA 114 (2026-12-26; 6 gone, 1 never read:
  Clarkston Consulting), tech 48 (2026-12-24; 6 gone, 1 never read: Nothing); 145 names after the merge.
- **Limits.** A board the resolve run has not reached (it has a time budget, and it never asks a host that refused
  us) is linked as the registry holds it; a board that refuses us is linked because a person's browser is not refused
  the same way. For Nothing and Riot, "Last read" is the day we last read the old board.

## Kula and Workable adapters, and Formation's board (`claude/project-thread-y830dy`, 2026-12-27)

**Decisions (owner, 2026-12-27).** Build the adapters for Kula and Workable; none for Gem, Rippling or Gusto. Take
the wrong board off Formation and keep its postings in the database and the index.

**The adapters.**
- `workable.py`: `apply.workable.com/api/v1/widget/accounts/<account>?details=true`, the whole board with its texts in
  one request. A posting open in several cities comes once per city; it is one posting here. Workable
  blocks an address that has asked for many pages that do not exist, for hours: the shared cloud address of the session
  that built this got 429 on some of its requests ("Too many requests for resources that do not exist"; Retry-After up
  to 16 hours). A GitHub runner may meet the same. The scrape then writes nothing for the employer; if it happens
  each week, add `workable` to `REFRESH_SELF_HOSTED` (docs/SELF_HOSTED_RUNNER.md).
- `kula.py`: the careers page `careers.kula.ai/<account>` holds every posting and its text in the page's own data, so
  one request reads the board. Kula's `robots.txt` allows the pages and disallows `/api/`. When the page links a
  posting its data does not name, the fetch fails and closes nothing.
- Read on 2026-12-27: Riot 18 postings, Clarkston Consulting 7, Nothing 22 (and Cover Genius 35 and Datassential 2, as
  a check of the Kula reader). No term against automated reading was found in Workable's customer terms; Kula's terms
  page shows its privacy policy, so Kula's terms were not read.
- `discover` and `resolve` recognise both boards; the three refresh workflows have a line for each.

**The registry.** Nothing: Greenhouse to Kula. Riot: Lever to Workable. Clarkston Consulting (MBA employer list): its
first board. The old postings of Nothing and Riot close on the first complete fetch (`scrape.other_board`).

**Formation.** The registry had Formation (formation.dev, a fellowship) on Ashby `formation`, which was Formation Bio's
board: its 20 rows were Formation Bio's. It has no board now. Its backlog files and database rows are not touched;
`pipeline/backlog_owners.json` makes the extract read them as Formation Bio's, where an exact repost counts once.
The processed files change with each set's next refresh: a build here has no backlog to read.

**Not built.** Gem (MarqVision): the documented `api.gem.com/job_board/v0/marqvision/job_posts/` answered 503 on three
tries. Rippling (Hilbert) and Gusto (Formation) refused a plain GET on 2026-12-21 and were not asked again.

## The employers we cannot read now: on (`chore/unread-employers-on`, 2026-12-28)

The owner's flip, the day after #374 merged with its three data files: `UNREAD_EMPLOYERS_ENABLED: true`. Find jobs now
links to the boards of the 145 employers we cannot read (114 MBA, 48 tech, 32 product). `capture.test.mjs` holds the
flag on, and still holds that off asks for no file.

## Later

- UI specs that fail on `main` at eb91c725 with the flag off (found 2026-12-28, running the suite for the
  `UNREAD_EMPLOYERS_ENABLED` flip; desktop project, each run alone): `classes.spec.mjs:153` (the days chip is hidden
  after its click) and `jobs.spec.mjs:248` (a null match reading the count line) fail every time;
  `front_ask.spec.mjs:85` fails about two runs in five (`#fd-door-h` not found).
- From `fix/deterministic-build` (2026-12-21), left by decision: the project `.venv` is Python 3.9 while Actions uses
  3.12, and 3.9's float `sum` drops `vc_associate`'s three asks at exactly 10% (rebuild with 3.12 to match Actions);
  the 10% cut compares an unrounded float.
- From `fix/deterministic-build` (2026-12-21), found and not changed: `pipeline/extract.py` reads the depth files for its
  sub-skill pattern in directory order (an unsorted `glob`), which may set the order of sub-skill tags in
  `data/processed`; sorting it changes the extract's code hash, so it empties the text cache and needs a re-extract.
  `evals/baseline.md` and `evals/pipeline_baseline_tech.md` are older than the data on `main`: `--baseline` rewrites
  both on unmodified `main` (9,757 → 9,852 postings; tech 19,038 → 21,760).
- From `chore/expiry-on` (2026-12-21): expiry for the product set (`extract.EXPIRE_DROP_PRODUCT`). It needs the
  product rows to carry `open` so the interface can hide a posting it keeps; the owner decides.
- From `feat/employer-health` (2026-12-20):
  - Apply the migration `pipeline/sql/2026-12-20_employer_health.sql` (GradBuddy project); until then no health is
    recorded and `--failing` stops with one line.
  - An agent layer for the employers that need research (owner: later). Of the first run's twelve, three were fixed by
    hand on 2026-12-21 (`fix/registry-research-2026-12-21`); seven remain (Nothing and Riot have adapters since
    2026-12-27). On a board family with no adapter: Hilbert (Rippling), MarqVision (Gem), Formation (Gusto; no board
    in the registry). Jobs on its own site only: Amca.
    No public board: Oso (acquired by Tiny), Cursor (no open positions; now Grok Build), Crossing Minds (team to
    OpenAI, site down). The last three keep their registry rows (owner, 2026-12-22): a dropped row takes the employer's past postings
    out of the processed files and the skill index (`pipeline.extract` skips an employer the registry does not have).
  - Whole-board feeds, a board's full list in one request where it has one (owner: later).

- From `feat/refresh-one-number` (2026-12-20):
  - The page cap list shows each employer's checks one by one only when its outcome carries a `checked` count; the
    scrape's outcomes do not carry one yet (a change to `pipeline/scrape.py`, left out of this branch).

- Refresh jobs not yet seen in Actions (2026-12-20, `fix/refresh-no-family-holds`): the fall back to GitHub's runners
  when the Mac takes no probe, `settle`'s 30-minute rule, `close` cancelling a run, and the build's "did not finish"
  section. A dry-run dispatch (run 50664082190, `-f ats=lever -f dry_run=true -f budget_minutes=0.02`) showed the
  probe taken, the budget passed to the scrape, 78 of 97 employers left out of time with exit 0, `settle` and `close`.

- Who to meet redesigned (2026-12-08, `feat/who-to-meet`), not built: a professor's crumb back from the faculty sidebar
  (`classes.spec`'s crumb case runs with the redesign off); the list under "More companies hiring …" is every employer,
  unpaged.

- From Explore roles, redesigned (2026-12-08, `feat/explore-roles`):
  - "What it means" in a skill's sidebar: flip `SKILL_MEANING_ENABLED` in a one-line PR once `web/data/skill_sentences.json`
    (branch `feat/tech-evals-and-credits`, `reviewed: null` there) is on `main`; nothing else changes.
  - A tech role's sentence and lists wait on `ROLE_SKILLS_PANEL_ENABLED`, that is, on the tech evals passing.
  - `evals/baseline.md` on `main` is from 2026-12-03; `node evals/run.mjs --baseline` on `main` now writes other numbers
    (the product refresh of 2026-12-08). A data PR should rewrite it.
  - A quoted posting line is left out when none of a skill's evidence lines comes from the role's own postings (an MBA
    role often: 6 of the first 15 skills of Management Consultant had one). More lines per skill in the evidence files
    would fill it.
  - The new role page has no filters drawer: its shares are read on the default filters (every employer, industry,
    company and country), and a filter set on the old page is reset when it draws. Rebuild the filters there if people ask.
  - The flip of `EXPLORE_ROLES_ENABLED` (its own PR): the config line, its unit test, README's row, the guide's `role` and
    `explore` versions to 2, and the flag added to `M3_FLAGS` in `tests/ui/fixtures.mjs`.

- `tests/ui/guide.spec.mjs` :231 (explore, the skill map), :241 and :246 (network) on desktop timed out at 45 s inside
  `page.goto` (the page's `load` never came) in one whole-file run with two workers, and passed three times each
  alone. The cause is not found; a request the page waits on that stalls is a guess (2026-12-08, `fix/guide-hole-follows`).

- From the preview walk of `feat/room-findings` (27ae588, 2026-12-08), not built:
  - The Explore panel's sticky "Start building" covers "Done when" at desktop until scrolled.
  - After a change of where to share, "You have not changed anything yet…" stays under Update, and an opened editor
    stays open.
  - At 390 the floating guide button overlaps "Change" links and card edges.
  - After a company is added, the line over the cards still names only the first company.
  - The progress card says "Looked up … on the web, Done" the moment the write starts.
  - "You can add 2 more." beside "You can add one more.".
  - "Keep … as one name" is offered after a comma split of four names.
  - The sidebar's role list shows "Product Marketing Manager" twice (two roles, one name).
  - Every chip says "I will research this one" for well-known companies the role has no postings for (true: the
    writer looks them up; the directory does not change it).
  - The answers sidebar does not trap focus: Tab leaves it for the chat button.
- From the room's findings (2026-12-08, `feat/room-findings`), not built:
  - With no résumé in this browser (or no email anywhere) no ready thread can be made from the projects, so "Change"
    still goes to the chat, where an answer writes at once (a second browser whose résumé is not here).
  - A plain-tools person who picked "A PDF I can send" still gets LinkedIn in every Done when (`own_places: "A PDF I
    can send"`, `places: []`, so the writer's default place); Adjust's placeholder ("I don't have Canva. Use
    PowerPoint instead.") shows to a plain-tools person; an adjust makes the three before it a set, so "Previously
    generated · 1 set" follows the first adjust. Each a choice for the owner.
  - The sidebar's résumé takes a file only (no paste, no screenshot), and its more about you no link or screenshot.
  - A PDF place in the kit for "A PDF I can send" (above: it needs the whole writer eval asked again).
- From the preview walk of 2026-12-08 (the three parts, five paid writes; the rule that nothing is written without the
  button held), not fixed that night:
  - The projects page says "<company> has no open <role> job at your level today, so I aimed these at what <company>
    builds" when none of the three projects names the company (Glow, a directory pick with no postings) or one does
    (Spotify); the same page and Who to meet's questions ("your 9 open Product Manager roles") disagree about Spotify.
  - With two same-named companies picked, the writer's projects say only "Glow" (the writer's request is unchanged by
    design); the first chip in the open flow shows "Glow" for the hinted pick, the sidebar shows the hint.
  - Who to meet: the faculty rows mix two formats (title and skills covered, or a course code alone); "More companies
    hiring <role>s" says it counts the role's postings while each row lists roles across the field.
  - Explore roles: the résumé part of a skill's sidebar quotes the first 200 characters of a one-paragraph résumé; some
    posting quotes do not name the skill and some skills have none; a résumé added on Explore is asked for again in
    the projects flow; per-level counts add up to more than the role's total; the crumb is cut at 375 px.
  - Small: the answers sidebar's "Change" on Companies does not focus the box; the Ask box keeps the last question;
    Find jobs' company facet counts do not follow a company filter; the sidebar's Escape handler assumes an element
    target (`d.closest`).
- Every product row of `web/data/jobs_open.json` has a null `firstSeen` (6,692 on 2026-12-22; the MBA and tech rows have
  one), so with `JOBS_TRACK_ENABLED` on no product posting is ever New. `pipeline/extract.py` writes `first_seen` only
  for the role sets with `"backlog": True`, and the product set has none. The flag is off in production; mend this
  before it flips.
- `jobs_worker.spec.mjs` :220 on a phone passed 1 of 6 alone on `main` `ba7c40f` (line 226 reads `.jobs-page .lead`
  role="status" after the grey layout has gone): a spec to fix, not a flaky one. `door.spec.mjs` :54 on a phone passed
  2 of 3 alone (2026-12-08, whole-suite read alone, load 2 to 4).
- `open_rewrite_log.spec.mjs` :99 on a phone compares the page's text across three writes, and the line "Latest ·
  written today at <time>" differs when a minute turns between them: failed twice in a row with this branch and 1 of 3
  alone (2026-12-08, `feat/room-findings`). The spec should leave the time line out of its comparison.
- **Company directory** (2026-12-08): the Actions secret `SEC_USER_AGENT` and the variables
  `REFRESH_DIRECTORY_SCHEDULE` and `REFRESH_DIRECTORY_AUTO_MERGE` are set ("on"); the workflow has not run on GitHub
  yet, so read the first monthly run and its pull request (first Thursday of January 2027). The registry's Genesis entry still carries Genesis Global's
  description, funds and the other name "Genesis Therapeutics" (its board is Genesis AI's), and Coast's description is
  the other Coast's: a fix for the startup probe. Sequoia's list is never re-read. The screens are wired and the flag is on (`feat/directory-wiring`); the old
  front door's company box (`fd-co`, with `CHAT_INTAKE_ENABLED` off) still suggests postings' companies alone. A
  same-named company picked in Who to meet is searched as "Name (hint)" (`web/network.js` builds the searches). The
  directory has an other name "fin.tech" on Fin, so the word "fintech" as a company names it.
- 122 foreign annual filers (20-F or 40-F) have no revenue tag the directory's SEC reader knows and are not ranked
  (`parse_companyfacts_revenue`, read of 2026-12-08): UBS Group is one, so "ubs" finds the business-school list's
  row, not a public one. Read the tags they do file, or rank them another way (2026-12-08, `chore/later-foreign-filers`).
- `/api/open`'s body cap (200,000 bytes) can still refuse a résumé of 40,000 characters with full more about you and a
  posting in a script of three bytes a character (413 `body_too_large`, now the "long" line). Measure the bytes in
  the browser before sending, or raise the cap (2026-12-08, `fix/resume-cut`).
- A screenshot résumé or item is cut at 4,000 characters inside `web/api/shot.js` `clean` with no line; a line needs
  the cut flagged in the answer, a change to the cleaning and so the shot eval (2026-12-08).
- The three questions' "Add files" (with `CHAT_INTAKE_ENABLED` off) cut a file over 20,000 characters in
  `keepExtrasItems` with no line of its own (the joined cut has one) (2026-12-08).
- Link `/portfolio` from `/workshop`'s "Over break" step, which names the guide without a link (2026-12-07: the
  owner chose to link it from `/fly` alone for now).

**First, in this order** (owner, 2026-12-06)

1. (Closed on 2026-12-18: "After the session of 2026-12-07: what the owner closed". The number is kept so the
   others hold theirs.)
2. **Read Monday's data before ranking anything below**: the funnel (`pipeline.funnel`; people in
   `owner_reports.activity_people`), the picks, the rewrite reasons (`rewrite_log`), the exit form
   (tally.so/r/q5dGa8), the feedback rows, and how often a company is set (`front_company`). No rows are deleted from
   `events`: before 2026-12-05 19:00 ET the table holds rows written by `tests/ui/stamped.spec.mjs` (browser ids whose
   rows are only "explore, home, jobs" or only "jobs"), so a query over that period requires a door event per browser.
3. **The private return link, built with the dropped-connection fix**: both need the server to keep a finished write
   under a code. Today a browser that loses its connection during a write shows the failure screen even when the
   server finished, "Try again" spends a second write, and a reload in the middle of a write spends one too. The
   link: the server keeps the work under a long random code, and "Send this to myself" opens the person's own mail
   app with it. Then Google and GitHub sign-in through Supabase. No passwords.
4. **One pass over every screen for type size and page width** (findings report of 2026-12-04, M4), taking with it
   the four fixes left from Urbee's session (the "See the role" link, level percentages on role cards, the skills
   chart, the events box) and Browse jobs on a phone.
5. **Waiting on Monday's counts** (three target companies are built: "UAT 2026-12-06"): asking the person their level (entry, mid, senior) instead of
   assuming entry to senior for every student; Classes, locked until the goal is set (L3; measure use).
6. **UI tests for the six front-door paths that have none**, before the next change to those paths: a picked
   project's brief, the writer's 429 lines, the phone carousel, a signed-in intake and a picked project on a second
   device, the no-model projects when the writer fails, and home drawn while the product graph loads. The old flow's
   specs covered them and are retired with the flags on.

- **From the workshop guide (2026-12-06)**:
  - One capture event when `/workshop` opens, tied to the browser id, so the session's funnel can be split by who
    used the guide. Offered to the owner and left for after the session.
- **From the run-through (UAT 2026-12-06), not built**:
  - The free-form agent and live progress in the writing message: planned, the owner chooses ("UAT leftovers").
  - Plans the owner asked for on 2026-12-08, to write and not build (the queue after the room; nothing drafted yet):
    the writer adds a short outline per project (three to six section names) so the sketch shows that project's own
    sections; a more robust GradBuddy chat as five abilities (it understands loose answers; any answer can change at
    any time; it follows a reason and remembers it; it answers questions about its own work from what it holds; it
    acts on a request by proposing the change, applied on a tap), the last two as a back-and-forth beside the
    projects, not in Ask; live progress in the writing message; the private return link (item 3 above).
  - `SKILL_MEANING_ENABLED` can flip (a one-line PR): `web/data/skill_sentences.json` is on `main` since PR 329.
  - After "UAT leftovers" merges: a sweep of the link reader's slot objects (`link/slot/`), or the Postgres function
    that replaces them; a plain-tools person's adjust that names a product.
  - An account-pulled tree drops a pick from an earlier project set (sets stay in the browser; accounts are off).
  - Left from the walk of the preview (2026-12-06):
    - A reload in the middle of a write sends a second write and both count against the day's cap; the server could
      hand the first answer back to the same person within a few minutes.
    - The router searches the words "Fortune 500" and finds no postings; the door's example was changed to "Strategy
      roles in New York" (owner, 2026-12-07). Teaching the router the employer kind needs `node evals/ask.mjs`.
  - The owner's open questions from the build reports, each a choice then a change: whether the writer names a
    company in a project written from looked-up facts (today "a book-subscription company"); whether the Share card
    rewords the project's question into its sentence (needs a model or a writer field); whether the projects page
    drops the side menu's "Your goal" box, which repeats the tags over the cards.
- **Context beyond the resume** (findings M5, M7; the box, files and screenshots are built): the extra text aims the
  projects and nothing else: the read of which skills the resume shows (`Apprentice.ground`) does not see it. In the
  writer's eval the projects take their subject from the extra text (11 of 18 on its aim) but rarely name the tool it
  names (3 of 18). A GitHub import is the next step of the same input. The extras are sent at each write and stored
  nowhere; storing them under `maps/<uid>/context/`, with a storage policy and a delete, read into `profile.md`, only
  if the owner wants them kept. The person's own model plan: not now (L8).
- **The screenshot reader, from its second review (2026-12-06), left as they are**: the two caps are read and then
  written, so requests at the same instant can pass them together (as on `/api/ask`); Forget does not cancel a
  screenshot already posted (the server reads and counts it, the browser drops the text); `/api/shot` reads
  `EXTRAS_IMAGE_ENABLED` alone, not `OPEN_EXTRAS_ENABLED` with it; a request with no `Origin` header passes, as on Ask.
  No spec reads a real PDF or Word file, and the 20 s timeout was never measured under load.
- **UI specs that flake** (seen 2026-12-05 and 2026-12-06). A gate run is only read with the load average under 10
  (`uptime`), with no other Playwright run beside it; a spec that fails in the whole suite is rerun alone three times.
  - Real races, not looked into: `front_jobs.spec` :160 (the blue note after Ask's "Go there") fails about half its
    runs alone, on `main` too (5 of 8 at `14ba0a2`).
  - Failed in a whole-suite run under load and passed three times alone: `guide.spec` :182 and :187, `jobs_track.spec`
    :152 and :344, `resume.spec` :141 (a 45 s timeout), `jobs_worker.spec` :170 and :268, `chrome.spec` :104 (phone),
    `front_ask.spec` :85 (desktop; 2026-12-07, load 19; phone, 2026-12-07, load 18),
    `guide.spec` :189 (2026-12-07, load 18).
  - Failed in a whole-suite run with the load between 17 and 62 and not rerun alone: `classes.spec` :89,
    `network.spec` :36.
  - A Mac with its lid closed sleeps through a run, and a low load average does not show it: on 2026-12-23 (on battery,
    lid closed, load up to 46) 195 tests failed in the whole suite, and 14 still failed alone at load 2. Awake, on
    2026-12-26, those passed three times alone: `directory_wiring.spec` :247, `guide.spec` :322, `jobs_track.spec`
    :164, :209 and :334, `jobs_worker.spec` :73, :107, :142, :170 and :185, `room_findings.spec` :398. Before reading a
    failure, look for "Entering Sleep" during the run in `pmset -g log`.
- **Who to meet's questions with a goal held (seen 2026-12-05, not fixed)**: an address with no role, in a browser
  that holds the goal but no resume and no About you answer, draws About you's questions before any role: the gate
  reads `chosenRole()`, not the goal's roles that `defaultRole` reads next. Let the gate pass when `defaultRole`
  finds a role.
- **From the guided front door (2026-12-04), not built**:
  - The front door's home has no "change email" link after a Classes bounce; the email changes only through Change.
  - `#/skills` keeps "Recommended for you" as its crumb: the menu has no item for it.
  - About's line "A button on About you forgets it all" is true with accounts on only; reword it at the accounts flip.
  - Delete the specs retired by `FRONT_ON`, and `FRONT_FLAGS`, once the three flags have been on for a release.
  - A next load test saves each write's answer (the one of 2026-12-05 kept status, time, count and model only).
- **From the experience audit of 2026-12-02, not built** (the report's findings, in the order to take them):
  - The project flow's sample jobs (built 2026-12-02, "Sample jobs in the project builder": the picks and a carried
    job go to the writer) could also offer the postings a person marked Applied or Visited, and could set a picked
    job's employer as the map's company. The postings file holds no posting's own words, so a pick's text is its
    title, employer, role, place, level and skills; the posting's words would need the file to carry them.
  - The `level_set` event's switch (built 2026-12-02, "Roles you're aiming for, one role search, the level
    carried"): the owner applies `pipeline/sql/2026-12-02_level_event.sql`, `list_tables` shows `events.level`, then
    a one-line PR turns `LEVEL_EVENT_ENABLED` on.
  - Ithaca's roster on (built 2026-12-02 behind `ITHACA_ROSTER_ENABLED`, off): the owner reads
    `web/data/catalog/ithaca.json` and says whether the scope (Johnson's own classes, career GM, Ithaca sections) widens
    to cross-college electives; then Ithaca's band thresholds (an Ithaca run of `evals/run_classes.mjs`, which reads
    Cornell Tech only), then the one-line flip. Ithaca's pre-enrollment dates, if wanted, go in its campus entry by hand
    from a page someone has read. The roster ages with the research folder's snapshot (newest 2026-11-15): a fresh
    snapshot there, then `catalog_export --campus ithaca` and `catalog_tags.mjs ithaca`.
  - Sectors in Who to meet, what is left after "Sectors in Who to meet's Company box": a startup's sector is the
    registry's guess from its investor verticals (100ms, health care, reads as media); a better one is a registry
    change (`pipeline/merge_registry.py`, then `build_graph` for every role set). Browse jobs could take the same
    sector groups for its sector filter.
  - Portfolio guidance for non-tech fields, the part that needs the writer (2026-12-02, "The portfolio flow for any field"): a question on
    spreadsheet depth for a files field (a new answer value, so `web/quests.js` `TECH`/`TECH_WORDS`, the prompt and a
    model rerun of `evals/quests.mjs`); places for a PDF sent to a person and a coffee chat (new `places` in
    `build_kit.json` with a type the writer allows, the same rerun); finance examples on the shelf
    (`pipeline/project_examples.mjs` from new saved answers); the files wording in `#/map/start`.
- **Find jobs' marks on the scraper's own id** (2026-12-02, "Find jobs remembers"): carry `external_id` through
  `build_graph` and `pipeline.jobs_open` as a column and key the marks on it where present (a key per posting the URL
  rules cannot read).
- **Find jobs' level filter has the bank-ladder misfit** (2026-12-02, seen while building the Explore level filter):
  its four words fold each set's `mid` into "Manager", so a banking Associate files under Manager and a bank VP
  (`senior`) too. In the 2026-12-02 files 2,489 open MBA postings sit on the bank ladder at `mid` (Associate) and
  1,477 at `senior` (Vice President), of 5,390 open bank-ladder MBA postings; the tech set's bank ladder has 74 at
  `mid` (Associate / AVP) and 126 at `senior`. Explore careers now reads each role's own ladder (`Levels.ladderWord`);
  Find jobs could do the same per card. The same word misleads on the corporate ladder (2026-12-02, "Level tags that
  contradicted a title"): a Senior Associate or Senior Analyst is `mid`, which the ladder and Find jobs call
  "Manager" (1,604 US postings), and a consulting "Experienced Associate" (`mid`, "Consultant / Associate") reads
  Manager too. The rules are right; a word for `mid` that holds a senior analyst ("Senior analyst / manager") is the
  owner's call, for both screens.
- **Exact open postings per level on Explore's cards** need a `by_level_open` per role in the index
  (`pipeline/build_graph.py`), then `build_graph` for every role set and the pipeline baselines; until then the cards
  show shares of the year's postings (MBA, tech) and the open count stays the role's total.

- **The owner's steps before `ACCOUNTS_ENABLED`**, in order (the migration is applied: `list_tables` shows `resumes`
  and `user_state`; the rest of the sign-in's setup is in the owner's items below):
  1. One real sign-in at `https://gradbuddy.dev/#/signin` with an invited address (sign-ups are off): the email comes
     from `no-reply@gradbuddy.dev`, shows the six-digit code, and lands in the Cornell inbox, not junk. No email has
     gone through the new sender yet.
  2. The Resend plan's send cap against a class session's sign-ins: 100 a day and 3,000 a month, so a room of 40 fits
     but two sessions a day may not (Supabase allows 100 an hour).
  3. Paste the template of `feat/accounts-for-everyone` into both Magic link and Confirm signup.
  4. "Allow new users to sign up" back on in the catalog project, then the one-line flip PR `chore/accounts-on`.
- **The guide card in Safari 26, once deployed** (2026-12-02): open `https://gradbuddy.dev/#/network` in Safari at
  about 1190 px with the tips not yet seen (a private window), and check the card is as tall as its words and sits
  below the Role box. Neither Playwright engine shows the bug, so only a real Safari can confirm the fix. Also left:
  a card still covers a target that leaves no free side (the Find jobs rail at 768 px, Explore's field cards); a
  narrower card or a tip on a part of the target would fix those.
- **Build skills past the tools step** (2026-12-02): not reproduced. If it comes back, ask for the browser, the
  address and a screenshot, and read `open.flow` from that browser before it is changed.
- **Find jobs' first postings wait for 3.5 MB on the wire** (`data/jobs_open.json`; 20 s and more on the slow line of 2026-11-29). A small first-page file written by `pipeline.jobs_open` (the newest fifty and the counts) would show postings while the rest loads. The page also loads thirty scripts, pdf.js and mammoth before the door draws; the last two are only needed at a résumé drop.
- **Build skills after the Handshake audit, the steps left** (2026-11-28). Left:
  a prompt and a why per step (not built: it doubles a write); the guide and the brief in the same three parts; a person's read of the shelf's examples (`reviewed` in
  `web/data/project_examples.json`), and examples for the fields the eval's cases do not cover; "Who asks for this"
  per skill and by level; later, a hand-checked list of public datasets per field and a gallery of finished projects.

The backlog, pruned on 2026-12-06 (duplicates folded; what the dated sections above record as done is dropped).
One line per item; the section that explains it is named where it helps.

- **Components, left on purpose**: most screens write a button's markup by hand and take the shared look from the
  class (move one to `UI.btn` when its screen is next touched); raw pixel spacing in the older blocks.
- **Flip `JOBS_WORKER_ENABLED`** (a one-line PR) once the owner has tried Find jobs with the worker on a phone, in
  Safari and in Firefox: the UI suite runs Chromium only. Section "Find jobs off the main thread".
- **The Workday boards of 2,000 postings or more** (21 of 218, 2026-11-27) still take the 117 searches (Abbott:
  1,078 requests, 22 minutes, 45 searches capped). A search now goes on while it finds new postings, to page 100 at most
  ("Workday: no fixed page limit", 2026-12-27), and can still end before the results do. To try: a walk per
  facet value (job family or country), each under 2,000.
- **Eightfold, Avature and Google** had 1,641, 434 and 711 open postings not seen in the 2026-11-23 refresh though
  their jobs succeeded: find out whether those are partial fetches or postings no fetch can close.
- **`posted` depends on the machine's time zone** (2026-11-23): `build_graph` on a Mac writes dates a day earlier than
  the runner does. Read the date in UTC so a local rebuild gives the runner's files.
- **The other adapters that read a page per posting** (Eightfold, Phenom, iCIMS, Radancy, Jibe, SmartRecruiters,
  Avature) ask the backlog first as Workday does (`common.Held`).
- **The tagger itself**: 0.3 s a posting for 283 patterns; time each pattern on a sample before splitting the extract
  across jobs.
- **Which systems the employers without a board use** (2026-12-27): the registry has 2,946 of them (`ats` unsupported);
  a count by system would say which adapter to build next. Ask Gem's API for MarqVision again before that.
- **The Product and tech fields for signed-in people.** `/api/tree` and `#/map/start` are MBA only: bundle both sets
  for `api/tree.js` as `api/open.js` does and pass `true` to `treeRoles` (`evals/quests.mjs` already has product and
  tech cases).
- **The signed-in tree still opens with two résumé story cards** beside the side project (2026-11-11, the owner:
  quests are build items): drop them from `Apprentice.selfServeMap`; the owner's hand-written maps keep theirs.
  Drawn only with `SKILL_TREE_ENABLED` on.


**The owner's items**
- Workday's challenged boards ("Workday answers a challenge board by board"): about three in four per run from a
  home address, more from a hosted runner. 71 have a front end (`data/raw/workday_fronts.json`) and the others are
  read from the board's sitemap, at most 100 pages ("Workday's challenged boards: more front ends and the sitemap",
  2026-12-17; "the front ends left to try", 2026-12-26; "careers sites read from their sitemap", 2026-12-27). Left to try: Disney's careers site (jobs in its sitemap, no JobPosting block); more refused employers' sitemaps; KBR's jobs.kbr.com (it answered the search
  with a 403); a licensed feed whose terms allow display (TheirStack:
  section 4.3, about $69 to $155 a month by an unverified estimate). The self-hosted Mac runners
  (`docs/SELF_HOSTED_RUNNER.md`; `REFRESH_SELF_HOSTED` names every family but iCIMS) raise the share that answers, no
  more: on 2026-12-18 the Mac left 149 product and 117 tech Workday employers unread.
- Read how much the sitemap adds after a refresh or two (`partial` notes with "sitemap", the `sitemapped` log line):
  a capped sitemap of 100 pages held no product title at Boeing or Baxter on 2026-12-17, eight MBA titles at Boeing.
- **From January 2027, every role set at every slot** (owner, 2026-12-18): MBA, product and tech each refreshed on
  Saturday 12:00, Monday 17:00 and Wednesday 17:00 New York. Before building: the three sets' build jobs all rewrite
  `web/data/jobs_open.json` (one set a day was chosen so no two data pull requests race for it), so the three runs of
  a slot must run one after another or share one build; and three times the scraping from one home address.
- The Mac runners' reboot: automatic login for `agents` is set and FileVault is off, but no reboot has shown the four
  LaunchAgents come back on their own. Until one does, after any restart log in as `agents` and check Settings >
  Actions > Runners.
- iCIMS and Jibe: refresh both families for each role set once iCIMS is back from its outage of 2026-12-17 (the section of
  2026-12-27). If Jibe hosts still time out then, find whether they moved or block both ranges.
- `refresh-tech.yml`'s dispatch defaults `count_only` to true, so a hand run meant as a refresh only counts. Whether
  to default it to false now that the set refreshes weekly is a workflow change (README says how to run it).
- A staleness rule: `last_seen` is not in `web/data/`, and Find jobs shows a posting whose board was last read weeks
  ago as open. Carry it through `build_graph` and `jobs_open`, then hide or flag past a threshold.
- Read the `open` log lines for a week (kept per write, the rules dropped) and set the three caps; a rate-limit rule
  on `/api/infer` (the function has a same-origin check and body limits, nothing per visitor).
- The sign-in for everyone (`ACCOUNTS_ENABLED`). Done 2026-11-29: the domain is a sender at Resend (its DKIM, SPF and
  return-path records and a monitoring-only DMARC record in Vercel's DNS); in the catalog project's Auth settings the
  Site URL is `https://gradbuddy.dev`, `https://gradbuddy.dev/**` is on the redirect list beside the vercel.app and
  localhost entries, and the Magic Link and Confirm signup templates carry `{{ .Token }}` and no link (Outlook's Safe
  Links opens a link first and spends the code with it; an invited person types the code too; "Accounts for
  everyone" replaces both with a code and a link to `signin.html`, which verifies only on a press); custom SMTP is saved
  there (`smtp.resend.com`, 465, user `resend`, sender `no-reply@gradbuddy.dev`, the owner's Resend key) and the
  limit is 100 emails an hour, one a minute per address. Resend's free plan sends 100 a day and 3,000 a month. The
  decisions this item asked for were made on 2026-12-02 and built behind the flag ("Accounts for everyone"): every
  route behind the sign-in, the open flow kept in the account, the open path behind the session. What is left is
  in the owner's steps above. The Tally door's duplicate submissions end with the door itself.
- The domain's loose ends: any printed QR code or shared link names the old address (it redirects since 2026-12-02;
  the Tally door forms return a visitor to `gradbuddy.dev` since 2026-11-29, both copies).
- Email beyond the sign-in code, each the owner's call against the line the address was given under: a reply-from
  address on the domain for feedback, one "it is ready" note per intake box, "your projects" sent after the open flow
  (a function of its own behind a flag, a key in the Vercel project, caps like `/api/open`, a line in the contract's
  privacy rule and in the open flow's email step). No digest or reminder without an opt-in line and a way out.
- One real sign-in, then the audit of the signed-in state the usability pass could not run (the map, the tree form,
  the hearts' sync, Forget, "Get your tree", the side-project flow end to end, the feedback email from a session,
  Sign out), and `tests/ui/.session.json` for the harness. The experience audit of 2026-12-02 did not walk the
  signed-in state either: add the first five minutes after a sign-in (an email, then Browse jobs).
- The Tally forms' settings: the dark door's Submit is purple where the light one is black and the site's buttons
  green, and the forms fail axe's contrast rule inside their iframe in dark theme. The door sends a local or preview
  visitor on to production after the form; the harness passes the door by its return address meanwhile.
- `CATALOG_SERVICE_ROLE_KEY` in the local `.env` when a map is next published by hand (`map_publish`,
  `map_feedback`; both send a new-style secret key in `apikey` alone, not yet run against one).
- Retire GradBuddy's `apprentice/` folder and skill, or leave a pointer: superseded by `pipeline/apprentice/`.

**The tech role set** ("A third role set")
- Bands for data and AI (5 samples of 10), design (8 of 10) and legal: more samples (the owner's word on the four
  `ask` entries of `external_sources.json`, three data and AI, one design, which reach 9 at most with every fetch;
  résumé-site samples downloaded by hand), and counsel's asks fixed in the taxonomy first (a tech wording for public sector and risk management, so
  "regulated industries" boilerplate stops reading as core; then a tech re-extraction with the backlog), then
  `calibrate.mjs --roles tech`.
- The fresh title sample's two misses left: BVNK's "Security Operations & Risk Automation Engineer" (four words
  between the security word and the job; a wider gap took in GRC and business titles, so one more labelled round on
  titles of that shape first) and Snowflake's "Software Engineer, Cortex AI Search Infrastructure", read as ML.
- The next tech refresh changes 23 stored tech postings and moves 4 MBA postings (ISSO consultants) into the tech set
  under the title rules of 2026-12-08: read the refresh's diff for them.
- `npm run test:ui` for the tree change of 2026-12-08 (`web/apprentice.js` reads each AI skill on its own, on every
  role set; `web/atlas.js` `readPosting` takes the set): the leftovers thread runs it on this branch and posts the
  result on PR 329 (owner, 2026-12-08); failures are fixed from that comment.
- The fit screen's pasted posting reads a tech posting with the MBA reader (`web/app.js`, `Atlas.readPosting(t.text)`).
  The one-line patch, `Atlas.readPosting(t.text, { set })` with the screen's role set, waits for the thread that owns
  `app.js`, then `npm run test:ui`.
- The tech counterparts still missing ("Evals to build", item 13): `adaptive.mjs` and `posting.mjs` over the tech roles
  and the tech golden postings, `rough_fit.mjs` for the tech roles, and depth (after C11).
- `web/apprentice.js` `STATE` has no entry for the matcher's `inferred` status, so an inferred skill reads "must build"
  on a tree, and no test holds the mapping. It predates 2026-12-08; the open flow passes no model read to the grounding
  today.
- Financial Statement Analysis in the top 3 of `course_list+strategic_finance` (fourth, a known failure): the false
  Office suite tag on CS 5775 and its cross-listing ECE 5545 holds it down. It passes without the tag, so it goes with
  the reread of `pipeline/catalog_tags.mjs` below, which needs the local catalog text (`pipeline.catalog_export`).
- `node evals/run.mjs` exits 0 when a check fails (514 pass, 1 fail on 2026-12-18: `pivot_phd_hci`'s `show_through`,
  `customer_obsession` read through `surveys_feedback`), so CI does not hold the matcher to it. Fix the expectation or
  the carrier, then make the runner exit 1 on a failure as `run_tech.mjs` does.
- `security_career_changer` reads 81% against `security_engineer:mid`, 4 points under its 85% ceiling: the next
  tech refresh may push it over, as it did the designer's (decide the ceiling before it fails, "The designer sample's
  band reaches 100%").
- The class picker's tech cases: ten known failures are tag problems ("The class picker ranks by one line score"); a
  reread of the under-tagged classes in `pipeline/catalog_tags.mjs` (Advanced OS, Analysis of Algorithms, Advanced ML
  Systems, Privacy in the Digital Age), then `run_classes --baseline`.
- The class picker's MBA and product cases: the known failures added on 2026-11-29 ("The class eval is green again
  and runs in CI") are mostly tag problems, for the same reread of `pipeline/catalog_tags.mjs`: the Office suite on
  fifteen classes (health law and ML hardware among them); process design, the Office suite and hardware on AI Law and
  Policy; no positioning on the PM class (TECH 5200) or Don't Sell Sand in the Desert (TECH 5111). Then
  `node pipeline/catalog_tags.mjs`, `run_classes --baseline`, and drop the known failures that pass.
- Two class expectations for the owner to relax or keep, both known failures that read acceptably: Branding for
  Products in the top 3 of `grad_student_new+all` (fourth, behind Customer Analytics and Strategy), and Financial
  Statement Analysis in the top 2 of `staff_pm_terse+general_manager` (it stood on the financial modeling gap, which
  the postings no longer produce).
- A web unit test failed in the MBA refreshes of 2026-11-06 and 2026-11-23 and was never named (the output was
  cut); the next blocked refresh names its failing check. (The split gate has run since: the data pull requests since
  #343 at least report the editorial step apart.)
- The model read (`/api/infer`, set `"all"`, "The model read for the tech set"): `pivot_phd_hci`'s `real_gaps`
  `stakeholder_mgmt` was tagged in 1 of 3 runs of the same request (tighten the prompt only if it repeats).
- C11 for the 48 tech-only skills: definitions and depth. C10 is `evals/extraction_audit_tech.md`: read its lowest
  rows by hand first (privacy law, LLM frameworks, Ruby), or ask a second reader, before acting on a row. First-round ladder drafts are in the caches store
  (`data/experiments/postings_read/ladders/run_tech.json`; 93 of 229 rungs across both sets pass the critic). Left:
  the redraft round and the swap test, then `pipeline.depth_publish` and the depth eval ("A model read of the
  backlog").
- A tech wording for the shared product skills that fire on company blurbs (launch, partnerships, growth loops,
  pricing; the golden ceiling is 27% against the MBA set's 16%).
- Whether `ux_researcher` folds into `product_designer`.
- Law firms on the registry; the full Fortune 500.

**The MBA role set**
- Part D of "Adding a role" for the 15 later roles: samples and bands for the `impact` group, game passages,
  `mba_roles.json` credentials. A sample résumé with a product-engineer line; Texas Instruments' "Product Marketing
  Engineer" postings kept as `pmm`.
- C10 and C11 for their 11 skills (`skill_audit --reuse`, ladders and sub-skills from `depth_gen`, both need the
  OpenRouter key). First-round drafts from the model read are in
  `data/experiments/postings_read/ladders/run_mba.json`; the redraft, the swap test and `depth_publish` are left.
- `node evals/rough_fit.mjs` in the checks step of `refresh-mba.yml` (after `store pull evals` and `npm ci`), and
  `role_coverage --roles mba` there as `refresh-tech.yml` has it, so `extraction_baseline_mba.md` follows a refresh.
- `role_coverage`: a column of each role's top `role_terms` phrases that no pattern matches; `COVERS` for the new roles.
- `evals/run_depth.py` fails on `main` since the 2026-11-05 refresh (stale citations, sub-skill shares outside 5% to
  50%): a `depth_publish` rerun on a `data/` branch with the baseline, and `run_depth` in the refresh checks.
- `product_engineer` reads as engineering (system architecture 86%, APIs 79%): whether it moves to the tech set.
- The American-spelling rule in `depth_gen` and the taxonomy names (the display map `Atlas.us` covers the screens).
- The editorial pass over the data strings `evals/copy_baseline.md` lists (abbreviations, long blurbs, passive lines;
  the Product Marketing Manager blurb in `web/data/role_blurbs.json` says "is described").
- A carrier tie-break that prefers the carrier closer to the behaviour over the postings' order.

**The site**
- What is left of the apprentice map's judgment half, self-serve (the project cards are written by `/api/quests` and
  `/api/open`): the company research from a model, every quote checked by `check` before the map is written;
  missions that cover a whole class's gaps (R16); the layout eval (`evals/README.md`, "Evals to build").
- Grounded against ungrounded projects: whether a project shows what the role's `shows` list asks for (the standards
  index grounds the roles with a list; a role in `no_list` gets none) (`evals/README.md`, "Evals to build", 10). Fit to
  the person and the role is judged by `evals/quests_judged.mjs`.
- The judged project eval's four questions for the owner ("The tech set's evals, a judged project eval…", 2026-12-08),
  each a choice:
  - "specific": keep the line, pass an explicit "pick one X from source Y", or have the writer name a subject.
  - "uses_tools": keep it strict, pass a free kit tool for a person open to new tools, or have the writer prefer the
    tapped kinds (a `quests.mjs` baseline).
  - Rewrites that name a tool and real users: a `<feedback>` instruction to honour a named tool and artifact type,
    checked on the eval's rewrite rows, or leave it.
  - A second answer profile (`own_tools`, no code) over part of the set, or stop.
- The company rule's measure, three method questions ("The company rule, measured", 2026-12-08):
  - Fold in the earlier sixteen writes (their request bodies are the off and on arms', byte for byte) after
    classifying them with the same prompt (about $0.30), or keep them apart.
  - More asks for the four companies that produce kind (c) at all (Spotify, Duolingo, Strava, Trader Joe's), ten a
    side, or stop at five.
  - Two calibration lines for the sentences counted in some writes and not others ("<company> has an app with public
    reviews" as (b), "<company> wants …" as (c)), then reclassify every arm's writes before any rerun. The "wants"
    line matters more now: the reworded arm has 2 kind (c) statements, and its uncounted "Strava wants" plans could
    move that by one or two.
- A person reads `web/data/skill_sentences.json` (333 sentences) and `web/data/example_projects.json` (76 projects, 16
  on a synthesized résumé) and sets `reviewed` to the date, before any screen reads either; the three skills left out
  of the sentences (`re_tools`, `risk_mgmt`, `technology_strategy`) are written by hand, each with the checker's reason
  in the file.
- The answers behind `evals/quests_baseline.md` are not in the caches store: a pull brings 186 files under
  `data/experiments/quests/`, none of which match `main`'s requests. Push `data/experiments/quests/` from the checkout
  that ran the baseline.
- A real back-and-forth on a project (a chat after the pick); today "These don't suit me" and "Adjust this project"
  are the only turns (the free-form agent is under "From the run-through").
- A side project on a map the owner wrote is lost at the owner's next republish (`map_publish` writes the file
  whole): carry `kind: "side_project"` cards over in `assemble.mjs` from the published map, or keep the flow to
  self-serve maps.
- Decide whether the generator keeps writing `worlds[].clear`, `worlds[].who`, and a card's `window` and `hours`,
  which the map screen does not show; `check.mjs` and the contract still hold them.
- `pipeline.map_feedback` lists the old note column and not the link of a shipped quest; a stale answer on a rebuilt
  self-serve map's story card (same id) still reads back.
- An "Open now / Last 12 months" switch on the field and role pages, once the product graph keeps closed postings as
  the MBA graph does.
- An events feed for Networking (the intake promises one).
- The new-graduate mark from a posting's text, not its title alone: the extract has the text, and "new graduates" or a
  start date often sits there ("Sponsorship first, new graduates marked").
- IE New York in Find classes: its catalog file (`web/data/catalog/ienyc.json`) and tags file from
  `catalog_export` run for that campus, `catalog: true` on its entry, then `IENYC_ENABLED`.
- Semantic search on Find jobs, in two steps, each with an eval of labelled queries ("Find jobs reads abbreviations"):
  first query understanding from the atlas's own vocabulary (role labels, skill names and the taxonomy's patterns
  mapped to role and skill boosts), then embeddings of titles and skill names built per refresh with an `/api/embed`
  route (Anthropic has no embeddings endpoint; Voyage or similar needs a key in the Vercel project), blended with the
  word score.

**The pipeline**
- Baselines still older than their inputs, with what each needs: `evals/extraction_baseline_mba.md` (a backlog
  pull, `role_corpus`, then `role_coverage --roles mba`; the local corpus is of 2026-11-07);
  `evals/extraction_audit_mba.md` and `evals/extraction_baseline.md` (the cached model answers in the caches store,
  then `skill_audit --roles mba --reuse` and `decisions_audit --reuse`); `evals/depth_baseline_mba.md` (`run_depth`
  has 67 failures: `depth_publish` on a `data/` branch); `evals/infer_baseline.md` (`"both"`: a draft of 344 of the
  559 external files through a preview deploy; the saved answers no longer match the request, so a whole-set run,
  which is paid); `evals/infer_baseline_tech.md` (rerun direct on 2026-12-08, still a draft: 344 of 559 files).
- The three calibrations were not rerun on purpose. On the 376 résumés now on disk (the tech files as "other
  field") the MBA "in range" band would start at 55% (49% today), the product "related background" band at 30%
  (33%), and nine MBA group floors would fall by 1 to 4 points: a change the fit screen shows, for the owner to
  decide, on the whole external set (`store pull evals` first).
- The store is not reachable from the owner's machine: the main checkout's `.env` holds a
  `SUPABASE_SERVICE_ROLE_KEY` the store's project refuses ("signature verification failed"), and `pipeline.store`
  reports it as a missing bucket. Put the right key (or `SUPABASE_URL`) in `.env`, and make `get` tell a refused key
  from a missing bucket. The Actions secrets are a separate copy and work: a one-employer dry run on 2026-11-28 (run 46195294267) pulled
  the backlog and pushed its log.
- Caches that exist only in worktree folders on the owner's machine (corpora, extract caches, `postings_read`,
  `quests`): push them to the caches store before those folders are deleted.
- The model read of the backlog is a cache no stage reads ("A model read of the backlog"). Uses for the data thread
  to decide, each with its eval chain: the `required` or `nice` split and the quotes in `extract` (higher recall
  than the patterns); the sponsorship reader checked against the 95 open US postings it calls a yes and the model a
  no, and the 2,250 the model alone calls a no; the new-graduate mark checked against the 113 unmarked postings the
  model reads as new-graduate, and the firm and category rules the model contradicts (171 of 186, 89 of 243).
- Ids the model made up in that read, as a list of taxonomy candidates (project management, negotiation, competitive
  analysis, account planning; mentoring, distributed systems, incident response, Kubernetes) and a map for the near
  misses of real ids (`executive_communication` to `exec_communication`, `cpp` to `c_cpp`) so a reader keeps them.
- Postings scraped after the snapshots the read used (product and tech 2026-11-06, MBA 2026-11-05) are unread:
  `postings_read submit --roles all --variant haiku`, then `collect` (about $0.60 per thousand postings; needs
  `ANTHROPIC_API_KEY`, and the cap in `CAP_USD` raised past what is spent). No workflow does this.
- An eval for the cache itself (the labelled set through `compare --pilot` as a baseline file) before any stage reads it.
- History of postings over time (the backlog's dated snapshots are the raw material).
- One Supabase project for both repositories, or the two kept on purpose; `pipeline/backlog.py` still defaults to the
  GradBuddy project.
- `pipeline/log.py`: record the exit code of a stage that ends with `sys.exit(message)` after no ERROR line.
- The runner trial (`refresh-mba.yml`'s `trial` input, `evals/runner_trial.json`, `evals/runner_trial.py`) has never
  run. The Mac runners are installed and carry every family but iCIMS, so the trial's question (which families a
  hosted runner can reach) now matters only for the backup: run it with `REFRESH_SELF_HOSTED` emptied for the run, or
  remove the input and both files.
- The first live run of `evals/lines_judged.mjs` (needs `OPENROUTER_API_KEY`; it writes `evals/lines_judged.md`).
- Postings whose title repeats the team name ("…, Amazon Supply Chain Services, Amazon Supply Chain Services"): a
  cleaner rule in `pipeline/extract.py`, with the extraction eval chain of `CLAUDE.md`.
- The standards index (`pipeline/standards.json`): sources for the 26 `no_list` roles and for the 84 `weak` items
  (most MBA-set roles rest on one book or one credential outline); a first-party page for the search-snippet sources
  (five are already gone: the Muse mirrors and `cma_category_certification`); Google's other records re-read from
  screenshots as `google_apm` was; PE has no MBA-route source since the blocked vendor's entry was dropped; a re-read
  of the three sources verify flagged on 2026-11-10 (`google_apmm`, `google_product_data_scientist`,
  `ctf_competitions`).
- `pipeline.standards verify`: a page that changes daily but not within seconds is still flagged `changed`.

**Standing notes** (not work to pick up)
- A person who asks to be forgotten: delete their `auth.users` row by hand (the button deletes the three tables only).
- Frozen with the fit flow (2026-10-26): the games get no new features. The freeze on the fit screen, the role
  rail, Explore and About you was lifted by the owner on 2026-12-02 for the experience audit's findings. Kept for the reasoning: the field chart's second axis from `kind`; behaviours in the score
  (`BEHAVIOURS=score node evals/calibrate.mjs` on the full set, switch only if neither rank statistic falls;
  "Evals to build", item 6).
