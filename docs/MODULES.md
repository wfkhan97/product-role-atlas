# Modules

What each part of the repository does: inputs, outputs, the rules it holds. The entry point is `README.md`; the
decisions behind each module and their dates are in `PLAN.md`.

## Pipeline

### Role sets

Three sets share one pipeline (`--roles product|mba|tech`) and one taxonomy.

- `pipeline/roles.py` — the product set: which titles are product roles, seven families (`pm`, `pmm`, `tpm`, … and
  `product_engineer`: Product Engineer, Forward Deployed Engineer), level and specialisation. A product engineer title
  that names a hardware discipline is dropped (`HARDWARE_RE`); a bare one is settled by its posting text at
  extraction (`software_build`). The scrape's searches are `SEARCH_QUERIES` in `pipeline/adapters/common.py`.
- `pipeline/roles_mba.py` — the MBA set: the 50 roles of mbapreferred.com's "50 MBA Career Options", `ai_transformation`,
  and 13 business roles Cornell Tech and IE graduates take (`ADDED` records the day each joined). An employer's category
  selects its title rules, searches and ladder (corporate, bank or consulting grades; `FORTUNE_CATEGORIES` for banks
  and investors of the Fortune list). Campus and programme titles and the analyst and associate grades count; three
  roles have no entry level (`NO_ENTRY_LEVEL`). Extra employers outside the Fortune list and the fund portfolios come
  from `data/raw/mba_employers.json` (`pipeline.discover --list … --roles mba` → `data/raw/discovery_mba/`; verified
  configs in `data/raw/registry_mba_employers_*.json`, group `mba_employer`, not in `data/registry.json`).
- `pipeline/entry_mba.json`, `roles_mba.entry()` — the entry mark as data: which title each firm gives MBA hires and
  bachelor's hires (nine firms with sources), two category defaults, the words read in titles and texts. Every MBA
  posting gets `entry` (`mba`, `pre_mba`, null), `intern` and `entry_src` (`title`, `text`, `firm`, `category`). Levels
  are not changed by the mark. Copied into `web/data/roles_mba.json` under `entry`.
- `pipeline/roles_tech.py`, `pipeline/entry_tech.json` — the tech set: seven roles in five fields (`software_engineer`;
  `ml_engineer`, `data_engineer`; `security_engineer`; `product_designer`, `ux_researcher`; `counsel`), US only. Each
  set reads every title on its own (`product_gate` keeps product titles in the product set). A bare title ("Senior
  Engineer", "Designer") is the role only at a software employer, unless the rest of the title names software work
  (`BARE`, `software_employer(industry)`; an unknown employer, as on a résumé, counts as software). Three ladders on one
  level scale (`engineering`, `legal`, `bank` when a bank grade is in the title); entry mark `grad` or none, plus
  `intern`. `python -m pipeline.roles_tech` writes `web/data/roles_tech.json`. The scrape samples 30 open postings per
  employer and role (`--count-only` measures first). Shown only with `CONFIG.TECH_ENABLED`.
- `web/data/roles_mba.json`, `roles_tech.json` — the title rules as data for the browser (labels, groups, patterns,
  employer rules, ladders), written by the graph build; `evals/roles_mba.mjs` and `roles_tech.mjs` are reference readers.

### Taxonomy

- `pipeline/taxonomy.json` — the skills: clusters, regex patterns, one vocabulary for every set. `"only": ["mba"]`
  or `["tech"]` restricts a skill to a set; `"patterns_for": {"mba": [...]}` gives a shared skill stricter wording
  for one set. Every skill has a `kind` (`pipeline/tax.py`, `KINDS`): `method`, `practice`, `behaviour`, `technical`,
  `knowledge`, `tool`, `credential`. The kind decides how a résumé shows the skill and how the interface treats it,
  never how a posting is tagged. `tax.py` hands each set its part; `build_graph` writes `web/data/taxonomy*.json`.
  Patterns are tuned for precision against model judgment (`evals/extraction_baseline*.md`); avoid bare everyday words.
- `pipeline/evidence.json` — how a résumé shows each skill: `form` (`through`, `scope`, `artefact`, `outcome`, `built`,
  `context`, `named`), the `artefacts`, `counterparts`, `measures` and `verbs` a line carries, and `shown_by`, the
  concrete skills whose evidence counts for a behaviour or a practice.
- `pipeline/fields.json` — what the skills four or more fields ask for mean in each field: `reads_as`, `shown_by`
  (carriers that co-occur with the skill in at least 15% of the field's postings that ask for it) and `line` (one
  résumé line in the field's words, with a number). `role:<id>` keys are role overrides of the same shape.
  `tax.validate` checks both files; `evals/run_taxonomy.py` checks them against the postings. The graph publishes
  `kind`, `how_shown` and `fields` on every skill node.
- `pipeline/depth/*.json` — editorial depth per skill: definition, sub-skills (patterns, examples), a level ladder,
  how to build it, résumé lines that show it. Product files are hand-written. MBA files (`mba_*.json`) are written by
  `pipeline.depth_publish` from posting evidence: `ladder` keyed by industry ladder, `build` by ladder, `provenance`
  (posting ids, employers, quoted phrases) under every statement; a rung the postings do not support is absent.
  `mba_roles.json` holds per role and ladder the licences, exams and degrees five employers name at entry level.
- `pipeline/depth_gen.py`, `build_steps.py`, `build_sources.py`, `depth_publish.py` — the depth from postings.
  `depth_gen` drafts sub-skills and rungs with one model and keeps what code checks and a second model support
  (every statement asked by two employers, quoting its evidence). `build_steps` writes "how to build it" steps on a
  target postings name (the targets are `pipeline/build_lexicon.json`) and a source on the allow-list (`data/raw/build_sources.json`: government, regulators,
  certification bodies; course vendors never). `build_sources verify` hashes every source and marks each passage
  found or not. Needs `OPENROUTER_API_KEY`; answers cache in `data/experiments/depth/`; `--dry-run` states the cost.
- `pipeline/sponsorship.py`, `sponsorship.json` — visa sponsorship as a posting fact: `yes`, `no` or null per posting,
  patterns anchored on visa and work-authorization words; a no wins over a yes. Counted per role in the MBA index.
- `pipeline/experiments/` — taxonomy tooling. Drafting: `role_corpus.py` (cleaned postings of a set), `role_terms.py`
  (phrases that set a role apart), `skill_probe.py` (try draft skills on postings). Checking: `role_coverage.py`
  (writes `evals/extraction_baseline_<roles>.md`), `skill_audit.py` (model judgment per skill), `decisions_audit.py`,
  `decisions_report.py`, `decisions_compare.py` (the product audit). `OPENAI_API_KEY` for a live run;
  `skill_audit --provider anthropic` asks Claude Haiku 5.5 the same questions with `ANTHROPIC_API_KEY` and names the
  reader in the report's header (`evals/extraction_audit_tech.md`). `--reuse` recomputes against saved answers. Output
  in `data/experiments/`.
- `pipeline/experiments/postings_read.py` — a model read of every posting in the backlog, kept as a cache the
  pipeline does not read yet. One request per posting through the Message Batches API: the taxonomy skill ids asked
  (required or nice-to-have, each with a quoted phrase), years, degree, audience (intern, new graduate, early career),
  sponsorship, start date, remote, level. `submit` sends what the cache lacks, `collect` folds ended batches in,
  `sample` and `judge` run a second model on a stratified subset and a third on their disagreements, `compare --pilot`
  scores model and regex on the labelled postings, `report` writes the per-field tables. Cache:
  `data/experiments/postings_read/<set>/<employer>.json` plus `manifest.json` (model, prompt hash, batch ids, spend).
  Needs `ANTHROPIC_API_KEY` to send; refuses to submit past `CAP_USD`.
- `pipeline/experiments/postings_ladders.py` — definition, sub-skill and ladder drafts for skills without a depth
  file, from the sentences the model read quoted (`packs`, `draft`, `check`, `finish`). Runs `depth_gen`'s code checks
  and its support question; writes run files in `depth_gen`'s shape under `data/experiments/postings_read/ladders/`.
  Drafts only: nothing reaches `pipeline/depth/` except through `depth_publish`.

### Stages and stores

- `pipeline/scrape.py`, `extract.py`, `build_graph.py` — the three stages. Scrape and extract share one path: title
  filter, cleaning, repost and repeated-URL dedupe, tagging in worker processes, evidence sentences per skill and
  level. Extract keeps what each skill's patterns find in each text (`TextCache`,
  `data/experiments/extract_cache_<set>.json.gz`, in the caches store): a changed pattern reads that skill again, a
  change to the tagging code (`code_hash`) reads everything again, and the file is written every ten minutes so a
  stopped run leaves its work. Build_graph carries each posting's board date as `posted` (`posted_day`: YYYY-MM-DD from each board's
  shape, null when unreadable or not between 2000 and today; epoch values, today and `generated` are UTC; depth files
  and edges are written in sorted order, so a rebuild with Python 3.12 gives the bytes Actions commits), computes shares (company-balanced for the MBA set: `pipeline/balance.py`, one employer at most
  5% of a role), levels per ladder, the axis positions, and writes the index plus one file per role.
- `data/raw/jobs*/` — the backlog, one file per employer, not in git. A refresh never drops a posting: one still shown
  gets `last_seen`, a new one `first_seen`, one no longer shown `closed`. A posting is its requisition id (its URL on a
  board that gives none). An incomplete fetch (a listing page unread, a search at its page cap, under 30% returned)
  closes nothing by absence: each missing open posting is asked about one by one (`still_open`); the file says
  `partial`. `--recheck-closed DATE` reopens postings closed since DATE that the board still shows. MBA closed postings
  stay in the statistics for 12 months (`KEEP_CLOSED_DAYS`) with `open: false`; the product set drops them. A posting
  keeps the `ats` of the board it was read from: when the employer moves to another board, a complete fetch from the new
  one closes the old board's open postings, which never count toward the 30% rule or a check one by one.
- Expiry (`extract.EXPIRE_OPEN`, on; `EXPIRE_DAYS` 14; `extract.expiry_on(roles)` says which rule a set follows) — an
  open posting whose `last_seen` is more than 14 days before its folder's reference day (the newest `scraped_at` of the
  folder's files) is expired. The MBA and tech sets (`backlog`) keep it with `open: false` and `expired: true`: no
  longer open on the site, still counted in every share, statistic and evidence sentence; the MBA set's postings read
  from `jobs` follow the same rule. The product set keeps and shows it as before (`EXPIRE_DROP_PRODUCT`, off: on, it
  would drop it with the closed ones). A later read that finds the posting makes it open again. Extract logs one line
  per run: how many expired (or would, for the product set), at how many employers, the largest. Nothing is written to
  the raw files.
  Extract also writes `data/processed/freshness<suffix>.json`: the open postings it keeps, seen in the last 7 days,
  8 to 14 days before, or earlier (`older`, which equals the expired count), and `expiry_on` for the set, for
  `pipeline.refresh_stats` (its `open` leaves `older` out where expiry is on).
- `pipeline/backlog.py` — the backlog's store: the `backlog_files` and `postings` tables (GradBuddy project).
  `push` (the scrape pushes each file as it writes it), `pull`, `verify`, `status`, `snapshot`; a full scrape keeps the
  newest four dated snapshots in the `backlog` bucket. Push never deletes; pull never overwrites a local posting the database lacks. A snapshot tries one
  file's upload again on 429 or a 5xx (`upload`, at most 50 seconds of waits a file).
- `pipeline/adapters/common.py` — every board request (`get`, `post`): three tries, waits of 5 and 10 seconds on a
  429 or a 5xx, 10 seconds to connect and 30 to read. The run's budget (`set_deadline`, `scrape --budget-minutes`):
  after it no request is sent and no retry waits (`OutOfTime`); the scrape leaves the employer's file as it was. The
  breaker: three listing requests of one fetch in a row that end in a 429, a 5xx or a network error, with none of the
  fetch read, raise `BoardDown` (the employer fails, its file untouched); after a read, the fetch goes on with one try
  a page. Also the refusal rules (`Refused`), the listing failures that make a fetch incomplete, and `Held`.
- `pipeline/refresh_wait.py` — what the refresh workflows wait on, from the run's jobs (the REST API, standard library
  only): `probe` (did a Mac runner take the probe job in 3 minutes), `settle` (wait for the `scrape …` jobs: all done,
  or one queued with none running and nothing started or ended for 30 minutes, or 345 minutes; `decide` is the pure
  rule; `--expected 0` ends at once, no `--expected` means unknown), `queued` (the jobs no runner took, for `close`).
- `pipeline/refresh_plan.py` — the plan job of the three refreshes: the matrix of scrape jobs (runner, budget, time
  limit), without a job for a family or a Workday shard with no employer to fetch in this run (none in the registry;
  none named or failing on a selective run), counted with `scrape.family_counts`, the scrape's own selection rule, and
  no request. Counts it cannot make (no health table for `failing`, a registry that does not load) keep every family
  with an employer, with a warning. `pipeline.scrape --list-families [--shards workday=2]` prints the same counts.
- `pipeline/refresh_report.py` — `summarise` (each scrape job: its log into `summary/<family>.json`: counts, partial
  fetches, failed employers, the out-of-time line, whether the scrape reached its end, and with `--outcomes` the
  scrape's outcome per employer) and `body` (the build: the data pull request's body for `--roles mba|product|tech`,
  with the families that did not finish and why, before the table; the employers a site refused, per family; the
  resolver's proposals and research list, `--proposals`; the extract's expiry line, `--build-log`; a selective run).
  The body starts with the headline from `--stats` (the shares verified in the last 7 days, against the floors
  `FLOOR_EMPLOYERS` and `FLOOR_POSTINGS` and the last merged refresh), then the open postings expiry hid (or, product, would hide); its
  table and its lists (not read, read in part, read to our page cap) come from the outcomes, or from an old summary's
  lists (`outcomes_of`); it is cut to GitHub's 65,536 characters, the longest lists first. `title` prints the pull
  request's title for the three workflows.
- `pipeline/refresh_stats.py` — the shares a refresh verified in the last 7 days, written to
  `data/processed/refresh_health_<roles>.json` by each build job after the extract: the registry employers by bucket
  (`full_7d`, `cap_7d`, `part_7d`, `not_read_7d`, `no_record`) from the `employer_health` table, or from this run's
  summaries when the table cannot be read; the open postings by freshness (extract's file); the shares of the file at
  git `HEAD` as `previous`.
- `pipeline/health.py` — the outcome of each attempt to read an employer's board (`classify`: `full`, `partial` or
  `not_read`, a kind and a short note) and the `employer_health` table (GradBuddy project, one row per role set and
  employer): `record` (one upsert per employer; `misses` and `partial_runs` computed in SQL), `load`, `failing` (the
  rule of `scrape --failing`). Without a database or before the migration, each does nothing and logs one line. CLI:
  `status`, `export --out FILE`.
- `pipeline/resolve.py` — where a failing board went, with no model and no third-party lookup: the old board's address
  and its redirects, then up to eight pages of the employer's own website (`discover.detect` on each). A board found is
  verified with one listing request and the role set's title filter, and kept only when tied to the employer (the old
  board's redirect, the employer's own site or the site its home page redirects to; a Greenhouse board's name must
  match). One request at a time, 20 s each, no retry; a challenge, 403 or 429 ends the employer as blocked. Writes
  `data/processed/board_proposals_<roles>.json` (`proposals`, `needs_research` with what was tried) when more than its
  date changed; an employer not reached before `--budget-minutes` keeps its previous entry. It never edits a registry.
- `pipeline/store.py` — the `atlas-store` bucket, one manifest per store (`evals`, `caches`, `logs`). `push` uploads
  changed files and never deletes; `pull` writes differing files and keeps a newer local one; `status`; `bootstrap`.
  `pipeline/env.py` is the one reader of `.env`.
- `pipeline/processed.py` — reads and writes `data/processed/`; a file over 50 MB of JSON is kept gzipped.
- `pipeline/geo.py` — the country reader for the MBA and tech sets ("US - Remote", country codes, SuccessFactors URLs).
- `pipeline/log.py`, `pipeline/runs.py` — every stage logs INFO per stage with counts and seconds, WARNING for a
  skipped record, ERROR with the traceback; `.env` values are masked. With `SUPABASE_DB_URL` set each run inserts one
  row into `runs` (`pipeline/sql/002_runs.sql`); `pipeline.runs` prints them. `PIPELINE_LOG` names a log file,
  `PIPELINE_LOG_LEVEL=DEBUG` shows more, `PIPELINE_RUNS=off` skips the row.
- `pipeline/jobs_open.py` — every open US posting of the three sets (product, MBA, tech) → `web/data/jobs_open.json`
  (column-oriented: companies, locations, roles, titles, skill ids as lists; each row `[num, companyIdx, roleIdx,
  titleIdx, levelIdx, locationIdx, flags, skills, url, firstSeen, yoe, posted, start]`; `flags` is a bit field the file
  names, with one bit for the MBA set, one for the tech set, one for the tech set's new-graduate mark and one for a
  title that says the job is for new graduates (`GRAD_TITLE`, any set, never an internship), `yoe` the years asked,
  `firstSeen` the day our scrape first saw the posting (MBA and tech sets), `posted` the board's own posting date,
  `start` the year 2026 to 2029 a graduate title names) and `jobs_meta.json` (the counts, per set and without the tech set). A row's skills leave out credentials and
  the industries that do not define its MBA or tech role. No snippet, no sub-skills. Runs after `build_graph` of any
  set, no network; refresh-product, refresh-mba and refresh-tech all run it.
- `pipeline/unread_employers.py` — the employers we cannot read now, per role set → `web/data/unread_employers{,_mba,_tech}.json`
  (`{reference, days, employers: [{company, url, last_read}]}`). An employer of the set's registry with an adapter is
  in when its raw file in the set's own scrape folder was last written (`scraped_at`) more than `EXPIRE_DAYS` before
  the folder's reference day and it has no row of the set in `jobs_open.json`. Left out: a board that
  `data/processed/board_proposals_<roles>.json` (pipeline.resolve) names `moved` or `dns` while the registry still holds
  it (`gone_of`), and an employer with no raw file (never read). `board_url` names
  each kind of board's public careers page (Workday `https://{host}/{site}`; an API host gives none). Sorted, UTC days,
  no clock: the same inputs give the same bytes. Runs after `jobs_open` in each refresh; no network, no secret.
- `pipeline/catalog_export.py`, `catalog_tags.mjs` — the Spring 2027 catalog as public files, one pair per campus.
  `catalog_export` runs the course catalog's loader dry and writes `web/data/catalog/cornell_tech.json` (committed) and
  `web/data/local/catalog_full.json` (this machine; the only copy with the syllabus digest); `--campus ithaca` reads the
  newest public-roster snapshot of the same research folder instead and writes `ithaca.json` (Johnson's graduate
  classes, career GM, with their Ithaca sections; roster facts only) and `catalog_full_ithaca.json`. `catalog_tags`
  reads each local file (or the campus named), runs `Atlas.readCourse` per class twice (the MBA taxonomy into `tags`,
  the tech set's into `tags_tech`) and writes `<campus>_tags.json` with the three taxonomy files' hashes; the picker
  joins the two readings when a tech role is chosen (`Catalog.tagsFor`);
  `tests/web/catalog_files.test.mjs` fails when a hash is stale.
- `pipeline/funnel.py` — the funnel from the catalog project's tables for a date range: sessions and the share
  reaching each event, applications by source, the door funnel, drop-off by day and screen, calls to action
  (shown, clicked, done), the guide's tips by screen (`guide(rows)`: sessions shown, completed, skipped), returns,
  visible time by screen, feedback counts (never the sentences). Reads `CAPTURE_DB_URL`, else `SUPABASE_DB_URL`. Pure parts in `tests/python/test_funnel.py`.
- `pipeline/map_publish.py`, `map_feedback.py` — upload a student's checked map to `maps/<uid>/map.json`; list the
  feedback files. Read `CATALOG_URL` and `CATALOG_SERVICE_ROLE_KEY` from `.env`; exit 0 without the key.
- `pipeline/build_artifact.py` — the single-file build of the site (`web/artifact.html`, gitignored).
- `pipeline/game_passages.py` — `web/data/game_passages.json` for Spot the real ask; a passage named in
  `pipeline/game_passages_deny.json` (id and reason) is left out.

### Employers and discovery

- `data/raw/fortune500_2026.json` — the 2026 Fortune 500 with industry labels; `pipeline/sectors.json` groups the 66
  industries into 11 sectors.
- `pipeline/discover.py` — careers-site discovery for Fortune companies (domain, careers-link crawl, ATS signature,
  Workday tenant guessing, adapter verification) → `data/raw/discovery/`; unresolved companies go to research agents
  (`data/raw/registry_fortune_agents_*.json`). `pipeline/verify_one.py` verifies one ATS config.
- `data/raw/funds.json`, `portfolio_<fund>.json`, `pipeline/probe_startups.py` — 52 venture funds and their portfolios;
  the probe finds each active company's Greenhouse, Lever or Ashby board and writes `data/raw/registry_startups.json`.
- `data/raw/registry_*.json`, `pipeline/merge_registry.py` → `data/registry.json` — per-company ATS configs merged
  (hand-verified over agents over auto) with tier, industry and sector. One job board is one employer: of the startup
  rows on one board, the merged entry takes the name of a row with `"keep_name": true`, else the name the board uses,
  else the one most funds use.
- `pipeline/company_directory.py`, `data/raw/directory/<source>.json` — the company directory: companies with or
  without postings, for the company boxes. Scripted and pruned sources: the SEC (`read sec`: exchange-listed filers
  ranked by public float from the XBRL frames, by revenue where a filer states none or files a float at the wrong
  scale; a foreign 20-F or 40-F filer the frames give no figure is ranked by the revenue of its own companyfacts,
  converted; the first 2,000 kept, a company leaves below rank 2,300) and the a16z, Index Ventures and Khosla Ventures portfolio pages (`read <fund>`, names and websites
  only, exits left out). Sequoia's list was read once by hand (`import sequoia <file>`) and is never pruned
  (`pruned: false`). Accel, Founders Fund, Lightspeed, General Catalyst, Kleiner Perkins and Benchmark are not
  sources. A reader runs only when its record under `directory_sources` in `data/raw/build_sources.json` carries the
  date read, the terms note and `fetch: script`. Each raw file keeps every company ever seen with `first_seen`,
  `last_seen` and `missed`; two ok reads in a row without a company make it inactive, a read under 70% of the largest
  of the last three is a failed read, and nothing is deleted. `read all` reads every scripted source and goes on past
  a failure; `summary` gives the monthly pull request's per-source table. `merge_registry` attaches a `directory` block
  to the registry's entries and adds the new companies with `ats: "unsupported"`, so no scraper reads them; names
  join by key, website, a former or inverted SEC name or a hand line, never across two websites or two CIKs.
  `publish` writes `web/data/companies.json` from the registry, the MBA employers and the open jobs file (unchanged
  when only the date would change); the three weekly refreshes rerun it for the postings flags. Hand files:
  `company_aliases.json` (names people type), `company_merges.json` (one company or two), `company_websites.json` (the website of a fund record whose
  source gives none, so it joins the right company of that name), `company_names.json`
  (display names), `sic_sectors.json` (SIC code to sector), `fx_approx.json` (rough rates, for ranking foreign filers
  only), `sec_set_aside.json` (filers whose size figure is a filing error). `.github/workflows/refresh-directory.yml`
  runs it monthly.
  `pipeline/directory_publish_safe.sh` is the weekly refreshes' publish: a failure puts the committed
  `web/data/companies.json` back, exits 0 and leaves `summary/directory.txt` for the pull request's summary.
- `pipeline/backlog_owners.json` — a backlog file whose postings were read from another employer's board, and the
  employer they belong to. `pipeline.extract` reads the file under that employer once the named one has no board; the
  file and its database rows stay as they are.
- `pipeline/adapters/` — one module per ATS (28: Greenhouse, Lever, Ashby, Workable, Kula, Workday, Eightfold, Phenom, Oracle HCM,
  SmartRecruiters, SuccessFactors, iCIMS, Avature, Jibe, Radancy, Paradox, Amazon, Apple, Google, Meta, McKinsey,
  KPMG, Goldman Sachs, Bank of America, a JSON-LD reader, and others; `workday_sitemap.py` is a second reader of a Workday board, not an ATS); `common.py` holds the session, the retry loop
  and `strip_html`, and `Held`: the open postings of an employer's backlog whose text was read recently
  (`scrape.fresh_texts`, `REREAD_DAYS`), which Workday, Oracle HCM, SuccessFactors and Apple ask before the one
  request a posting costs, so a refresh reads the text of new, retitled and due postings only. `common.py` also counts
  each site's answers: a site that answers 429 to 40% of 50 requests or more refuses this address (`refused`,
  `Refused`), is not asked again in that process, and `pipeline.scrape` skips its remaining employers without writing
  or closing anything. A board host that answers with its front's challenge (`is_challenge`: Cloudflare's
  `Cf-Mitigated: challenge`) is refused alone, at once and without a retry (`challenged`); the site's other boards go on.
  A Workday employer with a row in `data/raw/workday_fronts.json` (its own Phenom or Eightfold careers site, or
  a site whose sitemap lists its job pages, `careers_sitemap.py`: a page is read when the title its URL spells passes,
  and taken when it carries JobPosting JSON-LD and links to the board; it never asks a site's search;
  each checked to link to the board and to name its requisition ids) is then read from there (`scrape.with_fronts`,
  `read_front`); one with none, or whose front end fails, from the board's published sitemap and the JobPosting JSON-LD
  of each job page it lists (`workday_sitemap.py`, `scrape.read_sitemap`; at most 100 pages, read with
  `common.get(public=True)`, asked even of a host whose API answered the challenge until a page of its own does). Either
  way the same file, the same rows (`scrape.onto_board`: by requisition id, else by the job's path on the board), a
  partial fetch that closes nothing. Radancy and Eightfold read as a front end (`cfg["board"]`) give the board's job URL
  and requisition id (`workday.board_job`, `req_in_path`; Eightfold's `atsJobId`), and return a held posting as stored
  without its page (Radancy finds it by the front end's own job URL, kept in `extra["front_url"]`). A Phenom front end
  whose row says `board_only` (Danaher, Merck, TJX) keeps only the jobs whose apply link is a job of the board ending in
  their `jobId`. `workday.py` walks a board that lists under 2,000 postings whole, with no search text
  (`WALK_UNDER`), and searches only the larger boards, the sampling set and a board narrowed by its own search text; past 15 pages a search goes on until three pages in a row give nothing new (`DRY`), but the sampling set stops at its page limit. `talnet.py` reads tal.net (Oleeo) boards from
  the public Atom feed (`…/candidate/jobboard/vacancy/<n>/feed/structured`); a firm names its boards in the config
  (`{"host": "lek.tal.net", "boards": [{"name", "path", "vacancy"}]}`); a board behind a captcha returns nothing and
  says so. `yello.py` reads Yello (recsolu.com) boards: the search URL from the board page, 25 cards a page, then each
  job page; `posted` is approximate. Configs in `data/raw/registry_mba_employers_talnet_yello.json`.

### The standards index

- `pipeline/standards.json` — what the industry treats as the standard path into each role, as grounding for the
  quest generator's prompt; nothing in it is shown or linked on a quest card. `sources`: one record per page a
  person read (`kind`: program, loop, guide, credential, gap; `publisher_class`: employer, practitioner, book,
  certification_body, prep_vendor; `verified`, `access`, `first_party`, `status` on programs; `why_standard`,
  `what_they_test`, `artifacts` and `notes` in our own words, no quotations). Publishers on the blocked-vendor list of
  `data/raw/build_sources.json` are left out. `roles`: per role with a list (`also_serves` names the roles that read the
  same list) a `shows` list: `stage` (foundation or build), `means`, `artifacts`, `sources`
  (ids), `skills` (taxonomy ids), `weak`, a note, when no fetched source other than a prep vendor backs the item or the backing is thin for a stated reason. `no_list`: the roles whose
  sources do not say what a candidate must show, each with the reason; a reader gives those roles no grounding from
  this file. A reader takes `roles`; `sources` is there to weigh an item (first-party, fetched, fresh).
- `pipeline/standards_publish.mjs` — writes `web/data/standards.json` (the roles and their `shows`, no sources) for
  `/api/quests`; `--check` exits 1 when it is behind. `Quests.standardsFor` (`web/quests.js`) renders the lists of a
  person's roles into the prompt.
- `pipeline/standards.py` — `verify`: one GET per source, two seconds apart, a generic user agent. Writes only
  `check` (date, outcome, HTTP status, hash of the page's words, note), `read_sha256`, `read_sha256_date` and
  `read_sketch` (64 short hashes of the text's five-word runs) on a source; never a summary. Outcomes: `ok`,
  `changed` (the hash differs from the read's and a second fetch agrees with the first; a page whose two fetches
  differ is compared by sketch and is changed only under 0.8 alike), `unreachable`,
  `needs_signed_in_read` (paywalled, a book, a site that refuses scripts, a page that needs a browser; not a
  failure). The report also flags sources read more than 12 months ago and programs not re-read since the last
  1 August. After a re-read a person edits the record and `date_read`; the next verify takes the new hash.
  `citable` is the freshness rule the eval shares. `evals/run_standards.py` checks the file;
  `.github/workflows/verify-standards.yml` runs both monthly and opens an issue.

### The apprentice map

`pipeline/apprentice/` (its own README), `.claude/skills/apprentice-map/SKILL.md`, `data/apprentice/` (gitignored).
Node scripts run from the root: `new.mjs <slug> [--import]`, `ground.mjs`, `assemble.mjs`, `check.mjs`, `render.mjs`.
`check.mjs` holds a map to its role set's taxonomy: MBA, product, or the tech set's for a `tech.<family>` role (the
family checked against `graph_tech.json`).
The pure part is `web/apprentice.js` (`Apprentice.ground`, `storyCards`, `assembleMap`, `selfServeMap`, `byHand`),
which the site's `/api/tree` and `/api/open` run. A tree node is one skill, so `rowsOf` gives each skill of the
matcher's AI group (AI / ML, generative AI, AI tools: one slot in the score) its own read from the résumé's evidence;
the posting is read with the role's own set (`Atlas.readPosting(text, { set })`). The tests read a frozen map,
`tests/fixtures/apprentice/pmm-nyc/`, a fictional person against a real posting, and a frozen tech grounding,
`tests/fixtures/apprentice/de-tech/`; no script resolves either.

### Model-written libraries

Files a model wrote once, for a screen to use later. Each says `reviewed: null` until a person has read it, then the
date of that read; nothing on the site reads them yet. Both need `ANTHROPIC_API_KEY`, save every answer under
`data/experiments/<name>/` (a pipeline cache, in the caches store) keyed by the request so a rerun sends only new
requests, stop at a budget counted over every saved answer, and make no call after 2026-12-09 18:00 New York.

- `pipeline/skill_sentences.py` → `web/data/skill_sentences.json` — one plain sentence of at most 20 words per skill of
  the three published taxonomies, grounded on the skill's evidence entry and up to four field readings. Claude Sonnet
  5.5 writes twelve at a time; code checks the form (one sentence, no em dash, semicolon or banned word); Claude Opus
  5.5 checks each is faithful to the entry and plain; a failing sentence is rewritten once (the skills of
  `SECOND_PASS` a second time) and otherwise listed under `left_out` with the reason. `--ids`, `--sample N`, `--all`,
  `--publish` (saved answers only), `--spent`. Checked by `tests/python/test_skill_sentences.py`.
- `pipeline/example_projects.mjs` → `web/data/example_projects.json` — one example project per role of the three sets,
  written through the project writer's own request (`web/api/quests.js`, Opus 5.5, the builder profile of
  `evals/quests.mjs`, validated by `web/quests.js`) for a typical résumé of the role: a repository or external sample of
  the role's field (`resume_kind: "sample"`, never `evals/resumes/private/`), else one Claude Sonnet 5.5 synthesizes
  from the role's atlas data (`"synthesized"`). The first validated beginner project is kept, without `why_person`, a
  quote or any field that repeats six words of the résumé; one Sonnet call names three to six sections of the finished
  thing, checked in code. A role whose newest write used a sample keeps it. `--roles a,b`, `--all`, `--publish`,
  `--spent`. Checked by `tests/web/example_projects.test.mjs`.

## Site

All of `web/` is static. Classic scripts load in the browser and in node (`require("web/<file>.js")`), so the tests
and evals run the code the site runs.

- `index.html` — the shell: the brand, breadcrumbs, the verbs, the theme switch, the Feedback link; the footer's
  About GradBuddy, Feedback and Show me around; the scripts in load order (`config.js`, `copy.js`, … `feedback.js`,
  `guide.js`, … `app.js`, `gameshell.js`, the games). `tests/web/assets.test.mjs` checks every
  named script exists and the remote ones pin a version.
- `config.js` — the flags (README, "The switches"), the catalog project's URL and publishable key, `CAMPUS_DOMAINS`
  (flag → email domains), `CATALOG_TERM`, the Tally form ids, `LINKEDIN_URL` (the feedback box).
- `copy.js` — every string a screen owns, one table grouped by screen (`Copy.door`, `.home`, `.intake`, `.you`,
  `.explore`, `.role`, `.fit`, `.jobs`, `.skills`, `.network`, `.classes`, `.signin`, `.heart`, `.feedback`, `.map`,
  `.about`, `.games`, `.guide`, `.common`; the front door's under `.map.front`, the intake chat's under
  `.map.front.intake` (`web/intake_thread.js` reads it as its `COPY`) and the chat door's and Ask thread's under `.map.front.chat`). `Copy.fill(template, vars)` fills
  `{slots}`. `Copy.withFront(table)` rewrites every string in place to "resume" and "practice"; the file runs it at
  load when `CONFIG.FRONT_DOOR_ENABLED` is on, as it runs `withAccounts` for `ACCOUNTS_ENABLED`. Checked by `evals/copy.mjs` and
  `tests/web/copy.test.mjs`: sentences of at most 20 words, active voice, no utilize, leverage, facilitate, via,
  in order to; never a percentage about a fit.
- `assets.js` — `assetUrl(path)`: the address a static file is asked for at, the path itself or the path with
  `?v=<hash>` once the host's build has stamped the table in this file. The loaders of `atlas.js` and `catalog.js`
  and `app.js`'s own fetches of a data file ask through it. Empty in the repository.
- `build_stamp.mjs` — the host's build step (`vercel.json`), not a page script: with `ASSET_STAMP_ENABLED` on it
  stamps the imports of `tokens/styles.css` and of `jobs_worker.js`, writes the hashes of `data/**/*.json` and of
  the worker into `assets.js`, then stamps every local tag of `index.html`. In place on the build's checkout; never run on the repository's `web/`.
- `atlas.js` — the data layer over both role sets: `Atlas.index()` (fields, roles), `Atlas.product()`, `Atlas.role(id)`
  (one role's postings, skills, sub-skills, evidence), `Atlas.grid()`, `Atlas.matcher(R)` (the matcher with the bands
  it was calibrated with), `Atlas.roughFit`, `Atlas.readPosting` (a pasted posting, with the MBA reader; `{ set:
  "tech" }` reads with the tech set's taxonomy and wordings, as `readCourse` can), `Atlas.readCourse`, `Atlas.fieldChart`,
  `Atlas.carriers`, `Atlas.genericSkills`, `Atlas.us(text)` (American spelling at load, `web/data/spelling_us.json`,
  never on a quoted sentence or a pattern), `Atlas.useInferred` (binds the model read to one résumé text). Each MBA role carries `label0`, the title people hold (the index's `title`, `pipeline/roles_mba.py` `FAMILY_TITLES`: "FP&A Manager" for FP&A), else its label: role searches match it and Who to meet's LinkedIn searches quote it.
- `match.js` — the résumé matcher, pure: per-line evidence with strength, tiered requirements, persona and level,
  transfer vocabulary, skills presumed from a role held. A behaviour is credited through its carriers (`pickCarriers`),
  status `through`. `createMatcher({ behaviours })` is `"show"` or `"score"` as the bands files record. The model
  read's skills merge as status `inferred`, credit 0.75. `Matcher.bandOf(score, bands, group)` reads
  `web/data/bands*.json` (written by `evals/calibrate.mjs`; cut points, never round numbers). A résumé's job titles
  are read with the role set's rules, plus a few only résumés need: a law-firm "Associate", a judicial internship, an
  internship named by its field ("Embedded Software Intern"), and `RESUME_TITLE` for families the set holds.
- `evidence_text.js` — every sentence a screen shows about a skill, built from the data: the example line, what the
  skill means in the field, the gap sentence by kind, the measures to add. Checked by `evals/adaptive.mjs`.
- `app.js` — the screens (README table), the pure tables `Routes.parseRoute`, `Stage` (what each stage leads with),
  `Intake` (the one call to action), `Door` (the door's copy and rules: `campus`, `opens`, `reach`, `bounce`; `pass`,
  so a click on the door's own chrome counts as Skip), `You` (`You.back`: a `next` is a hash of this site, never the
  sign-in; the résumé step returns to it), `FitCounts` (the rail's "N of M" and the fit screen's lists from one fit),
  `CourseCore`, `Crumbs` (one breadcrumb rule: the section as the top bar names it, then the screen; Build skills is
  the section `build` at `#/map`), `Theme`, `OpenFlow` (the open flow's steps, its stored answers with their version and `migrate`/`migrateTree` for older ones, what a step lacks,
  the fit screen's role put first, the roles' type-ahead `hits` and `named`, the field's kinds and places, the
  answers as `/api/open` takes them; with the front door, `FRONT` (roles, résumé, tech, the email on the third),
  `TUNE` (tools, share, after the first set), `ROLE_CHIPS`, `MIN_TEXT` (80, the writer's floor; `typedShort`), `MAX_TEXT`
  (40,000, the functions' cap) and `cutResume` (the text a request sends, and the words read and in all), `REFUSED`,
  `refusal(status, error)`, `refusedKind` and `refusedCta` (a write the function refused, its line's kind and its
  funnel id; `RESUME_CUT_ENABLED`), `land`
  (the first question without an answer), `companyHits` (the company box), `roleFacts` (the wait's counts and top
  skills from a role file), `typedResume` (typed lines, not a file), `flow.company` kept by `clean` and `migrate`
  (`companyOk`), `targetOk` and `targetLine` (the tree's `target` and home's one line), and `asksLive`: "Who asks for
  this" with the target company's postings first (with `reach`, only those it passes), then one per employer in an
  order that follows no name), `FrontGate` (with `FRONT_DOOR_ENABLED`: `OPEN` and `SHUT`, the screens a finished
  intake opens and what each `NEEDS`; `shut(hash, done)`, `back(hash, nextOf)` the gated address kept in
  `sessionStorage["front.next"]` through `Gate.nextOf`, `onward` the line over home's cards), `FrontMenu` (with
  `SIDE_MENU_ENABLED` too: `ITEMS`, `items(done, on)` with locks and the current one, `shown`, `place`, `read` and
  `keep` for `localStorage["front.menu"]`, `open(width, name, kept)`: from `WIDE` 1024 px, open, folded on Browse
  jobs, else the kept choice; `people(roleId, company)` Who to meet's address for the goal), `RoleFilters`, `JobsFirst` (with `JOBS_FIRST_ENABLED`, on as shipped: `bar`, the top bar's three
  items; `split`, a fit read on one job's skills as the fit screen's two columns read it; `#/job/<id>` parses as
  `job` only while the flag is on); the job page (`jobScreen`) and the block of three ways onward it shares with the
  role page (`nextBlock`: Your fit, A project, Who to meet from `Network.where`); the guided front door (`frontDoor`,
  `frontHome`, `frontYou`, `frontGate` once per route after `Door.reach`, `frontBar` and `frontSide`, `frontLook` for
  `body.fd-on` and `body.fd-look`, `robot`) and Ask's chrome (`askOn`: `ASK_ENABLED` with the front door; `askChrome`
  the button and its non-modal panel, `askDoor` the door's box, both bodies `AskPanel.mount` through `askMount`, `askEvent` the funnel's three events, and with `ASK_LOG_ENABLED` the Ask log's rows and line); the role screen's rail, the fit screen, the course screen, the event screen, the apprentice map's
  screens (with `SKILL_TREE_ENABLED` off, `mapScreen` hands every `#/map` address to `openScreen`), the open flow's
  projects (`projectsScreen`: the three cards, "None of these"; `pickedScreen`: the picked project and its download, one page or, with `PROJECT_PARTS_ENABLED`, the three parts Start, Build and Share drawn by its `partsPage`, with the writer's parts (done-when, checks, the brief, the own-words step, the question) behind `PROJECT_CHECKS_ENABLED` and "Who asks for this" from `Quests.whoAsks` behind `PROJECT_ASKS_ENABLED`; the lighter card behind `PROJECT_CARD_LIGHT_ENABLED`; with the run-through's flags of 2026-12-06: the Explore panel (`explore`, through `UI.sidebar` and `Sidebar`; "Start building" picks, "Adjust this project" posts mode `adjust`), the project sets (`keepSet`, `setLine`, `setsList` over `Quests.setOf`/`syncSets`/`findCard`, `localStorage["open.sets"]`), Build's "Take it with you" (`guideAssistant` for the guide's assistant part) and Share's place picker and two prompts), the chat door (`chatDoor`, `FRONT_DOOR_CHAT_ENABLED`), the intake chat (`chatScreen` mounts `IntakeChat`, `chatBuild` grounds the tree and calls `writeOpen`; `CHAT_INTAKE_ENABLED`), Ask's setup chat (`askThread`, `askBuild`; `ASK_THREAD_ENABLED`), the hearts (`heartHtml`, `toggleHeart`), the feedback box (`openFeedback`, `maybePrompt`), the tree form,
  one drop zone with a real "choose a file" button (a chosen résumé of 40 words or more is kept at once; each
  screen passes the step that follows to `wireResumeForm`). `route()` calls `Guide.after` once a screen draws (the feedback
  prompt waits while a tip is due or open); Back and Forward put the scroll back on Browse jobs, a field and a role
  page (`RESTORES`), and an arrival that puts a place back opens no tip (the screen stays due); `topBar` draws "Show me around" beside Feedback.
- `jobs_worker.js` — Find jobs' Web Worker, a classic script the page starts with `new Worker` (it is not a script of
  `index.html`): it loads `copy.js` and `jobs.js` and hands every message to `Jobs.host`, so `data/jobs_open.json` is
  fetched, parsed and searched off the page's thread. The messages and both ends are in `jobs.js`: `openStore` (the
  file, less the tech set while it is hidden), `tableCtx` (the role and skill names the page sends as tables),
  `answer` (one question whole: search, filters, dedupe, fit, order, one page, the rail's and the quick filters'
  counts, the open posting's row; with `query.track`, the filter over the person's marks before the dedupe, each shown
  row's key, `nNew`, `nApplied` and `openIn`), `findRow` (the row a link's `{ job, key }` names: the id when its key
  agrees, else the key, else none), `host` (load, ctx, marks, query, titles, find; queued queries are answered
  `stale` but the last; titles answers `titleCounts` over `titleIndex`, the role search's posting titles) and `client`
  (`load`, `setCtx`, `setMarks`, `query`, `titles`, `find`, each a promise; a later query wins and the earlier one
  resolves to null; a fallback sends the last marks again). `jobs.js` also has the Projects flow's sample jobs
  (`sampleQuery` one picked role's question, `sampleResults` grouped by role with the company the words name,
  `sampleCompany`, `addPick`, `companyPick`, `resolvePicks`, `jobText` (`bare`: title, employer, role and place only), `combinePosting`, and `inReach`: a posting at associate, mid or senior, a row with no level only when the person picked it); `app.js` `openForm` asks
  them through the same client, one question at a time. With
  `JOBS_WORKER_ENABLED` off, in a browser with no `Worker`, or when the worker errors, `client` runs the same host on
  the page. `app.js` (`jobsSearch`, `jobsData`, `jobsScreen`) holds one page of rows and never calls the search itself;
  `tests/web/jobs_worker.test.mjs` fails if it does.
- `levels.js` — the level filter of Explore careers (`window.Levels`, loads after `jobs.js`): a role's postings by
  level id (`Atlas.index()` `byLevel`) folded to Find jobs' four words (`fold`, `countsOf`), a card's shares per level
  (`cardLevels`) in the role's own ladder's words (`ladderWord`, `roleWords`; the boxes' `boxWords`: a shared ladder's,
  else the shared words), the roles a choice shows (`filterRoles`), the default from the résumé's years or a student's two
  levels (`forYears`, `defaultLevels`) and the kept choice under the pref `explore.level` (`clean`, `choose`).
  `wordOfStep` gives a role page's level step as Find jobs' word (entry associate, mid and senior mid, lead and all
  none), so the role page's posting count opens Browse jobs at that level (`Network.jobsHref(C, level)`).
- `rolesearch.js` — the one role search (`window.RoleSearch`, loads before `app.js`): `hits(roles, q, { picked, field,
  titles, max })` by name, old name (`alias`, the source label) and field first, then by the titles of the roles'
  postings when places are left (`titles` from `Jobs.titleCounts`, at least `TITLE_MIN` postings); `mount(el, opts)`
  draws the combobox (↓ ↑ wrap, Enter adds the marked role, Escape empties, `aria-activedescendant`, options that
  cannot be added are `aria-disabled` and skipped). `app.js` `roleSearch` mounts it on Recommended for you ("Roles
  you're aiming for", `you.aim`), the start screen's first step and the front door's question 1 (the open flow's roles step has none: its box
  searches jobs), with the titles asked
  through `jobsSearch().titles(q)` (the `titles` message) only when the names leave places. `Routes.OpenFlow.hits` is
  its by-name part.
  `app.js` draws it (`levelBox`, `levelNote`, `levelLine`, `wireLevelBox`) on `#/field/<id>` and the launcher's lists.
- `launcher.js`, `network.js`, `jobs.js`, `pick.js`, `skillmap.js` — the pure parts of Explore careers, Networking
  (`Network.sentenceCase`: skill names in lower case mid-sentence, acronyms and proper nouns kept; `Network.defaultRole`:
  a saved role, else the field last used in Find jobs or Explore careers (`localStorage["last.field"]`), else a field
  picked in About you, else none; `Network.SECTORS`, `sectorsOf`, `targetsOf(type, C, sector)`: the Company box's
  sectors, each a rule over the role's postings' `sector`, `industry` and `category` with the words that find it, offered
  as Pick group options that narrow the box to their companies; `listedOf`, `postedAs`, `companyNote`: a company asked
  for and not on the list stays the company, with the line under the box that says what is true of it), Find jobs
  (`searchJobs`, `filterJobs`, `facetCounts`; the search reads the short forms in `ALIASES` ("mle", "pm", "swe") by
  their own word or the words they stand for, `searchJobsRelaxed` gives the rows that match all but one word when none
  match every word, and `queryHints` names the filters a query's words ask for ("new grad", "remote", "visa"); `fitOf`,
  `fitLine`, `sortJobs`, `dedupe`, `pageOf`, `parseState`,
  `cardFacts`, `dateOf`, `dateLine`; the Fit sort ranks by `fitShare`, N / max(M, 15), so a long posting does not win
  on its count alone; Newest orders by `posted`, else `first_seen`, shown as "Posted 3 Nov" or "Listed here 5 Nov";
  the list opens on Fit with a résumé on file and on Newest without one (`defaultSort`; the menu's order is
  `sortChoices`), and that default stays out of the link;
  `sponsor` is `yes` or `open` (every posting that does not say it will not sponsor), and `ENTRIES(year)` gives New
  graduates, MBA entry, Internship and "Starts {year+1} or later" from the file's year; old links' `sponsor=1` and
  `entry=bachelor` read as `yes` and `grads`; the person's marks, behind `JOBS_TRACK_ENABLED`: `jobKey(url)` is the
  key a mark is kept on, `canonicalUrl` (an ATS id: Greenhouse, Ashby, Lever, Workday, SmartRecruiters, Amazon, Bank of
  America; else the URL with its host in lower case, no `www.`, fragment, tracking parameter, trailing `/apply` or `/`)
  hashed by `hash64` to 16 hex digits, never the row's id, which a refresh renumbers; `MARK` (seen 1, visited 2,
  applied 3), `VIEWS` and `viewHit` (All, Not seen, Applied; `view` in the link), `isNew(row, since)` (first seen on or
  after the day of the previous visit), `visitDay`, `marksOf`),
  the role picker (`Pick.distinct` names two roles with one title apart by field; `Pick.closest` offers the nearest
  roles when nothing matches), and the skill map (the fields on a ring, skills near the fields that ask for them,
  `SkillMap.chart` for one field, `thinNames` drops a label that would overlap, the route planner). Since 2026-12-02: `Launcher.recommend` and the level helpers (`LEVEL_CHOICES`, `FOUR_OF`, `STEP_OF`, `levelFromResume`, `atLevel`) for Recommended for you; `Jobs.visaFlag`, `Jobs.onward` (a posting's onward links; the fit and the project carry the posting as `?job=<id>&key=<jobKey>`, read back by `Jobs.jobRef`; `Jobs.pageHref`, the job page's address `#/job/<id>?key=<jobKey>`, for Jobs first) and `Jobs.farAbove` with `sortJobs(…, { me })` (the person's level in the Fit order); `Pick` options take an `alias`, matched and never shown (a role's source label), and `group: true` (an option that stands for many, such as a sector: listed only once something is typed, found when each typed word starts a word of its label or alias, two letters at least, and listed first). A mount may
  take `free: { label(text), pick(text), max }` (Who to meet's Company box alone): a text no option matches is offered
  as one option, `label(text)` ("Use “Trader Joes”"), first and active, then the closest options under `help.lead`
  without the no-match line; Enter or a click hands `pick` the text as `Pick.freeText` keeps it (trimmed, inner spaces
  collapsed, at most `max`, 80). A mount without `free` behaves as before.
- `explore.js` — Explore roles, redesigned (`window.Explore`, `CONFIG.EXPLORE_ROLES_ENABLED`; loads after `network.js`):
  the pure part. `lists(rows, { skillById, generic })` turns computeFit's matcher rows into You already show
  (evidenced), You are close (transferable, through, inferred) and To build (gap, thin, presumed): craft skills only
  (`isCraft`, `Network.askable`'s rule with `Atlas.genericSkills()`), five at most each, by share; the differentiators
  and the industry slot left out, the rest in `more` (they stay in the fold of everything). `mostAsked` (no résumé),
  `shareWords` ("about 6 in 10", "all") and `shareText` (under ten postings, "3 of 4"), `standing` (GradBuddy's sentence in the band's words; a next band only when the first skills
  drawn under To build are the matcher's what-if three, `whatIfRows`, from ten postings or more; N of M with no band), `rowFor`/`resumeLine` (what the résumé shows of a skill), `pickQuote` (a line
  from one of the role's own postings, matched by address, naming the skill (`quoteTerms`, `quoteOk`: no address,
  email or money figure), cut at a whole word by `cutQuote`, with its employer),
  `meaningOf` (`web/data/skill_sentences.json`, read only with `SKILL_MEANING_ENABLED`), `closestLine`, `listsShown` (a
  tech role's lists wait on `ROLE_SKILLS_PANEL_ENABLED`), and the markup (`mark`: a tick, a half ring, a ring). The
  screens are `app.js` `exploreStart` (from `explore()`), `renderExplore` (from `renderRole()`'s first line),
  `exploreResume` and `exploreSkill` (the right sidebar, `UI.sidebar` with `web/sidebar.js`).
- `catalog.js`, `classes.js`, `data/sp27_campus.json` — the class picker. `catalog.js` is the reads and the pure
  functions (cross-list collapsing, eligibility, the relevance score and band, the gaps a class covers,
  `combineRoles`, the sorts, `datesLine`: the pre-enrollment dates from the campus entry); `classes.js` draws the
  screens. Every campus-specific string is data in
  `sp27_campus.json`, one entry per campus: a new campus is a new entry, never a code change. `enabled_by` names the
  flag that lists a campus, `catalog_enabled_by` the flag that shows its roster (off, it reads as a campus with no
  roster); `catalog_file` and `tags_file` the two public files. Campuses can share a door flag (cornell: Cornell Tech
  and Ithaca): `Catalog.campusFor` keeps the stored campus when it is the flag's, "change campus" shows whenever
  `campusChoices` holds two, and a campus with no roster offers the others' (`otherRosters`) as a look for the page's
  life, under a line that says whose classes they are. No sign-in; the picker reads the
  person's gaps for the chosen roles and says which each class covers. `evals/run_classes.mjs` checks the matching. `Catalog.datesLine(campus, today)` drops a window or roster line whose date has passed (`roster_updates_closes`).
- `doors.js` — the door and the intake boxes as Tally forms with the native form as the fallback: `Doors.mount(el,
  kind, opts)` (a light and a dark form per kind in `CONFIG.TALLY`, swapped on a theme change), `returnQuery`,
  `nativeSubmit` (through `Capture.waitlist`).
- `capture.js` — `Capture.event(name, ctx)` posts one event (name from the closed list `EVENTS`; the session and
  visitor ids; stage, program, role or field id, screen, cta, ms; the signed-in id when there is one) to `events` with
  the publishable key; `Capture.waitlist(email, source, ctx)` one application row; `screen(name)`, `cta(id, step)`
  (`cta_shown`, `cta_click`, `cta_done`), `action()` (a count in localStorage), `visible()` (visible milliseconds,
  summed from the heartbeats), `watch()` (the heartbeat every thirty seconds of visible, active time). Never a
  résumé, a posting, a skill id or a file name. `CONFIG.CAPTURE_ENABLED` off makes every call a no-op. `level_set`
  (`LEVEL_EVENTS`; Recommended for you's level chip) carries the level picked in its own `level` column, one of
  `LEVEL_VALUES`, and is sent only with `CONFIG.LEVEL_EVENT_ENABLED` on (off until `pipeline/sql/2026-12-02_level_event.sql`
  is applied). The `stage` field is always null since 2026-12-02 (the question is gone; the columns stay).
  `Capture.ask(step, screen, slots)` sends `ask_shown`, `ask_go` or `ask_not_meant` (`ASK_EVENTS`) with the screen in
  `cta` (one of `ASK_SCREENS`) and the filled slots' names in `field_id` (`ASK_SLOTS` order, joined by `+`), never a
  value or the sentence; no migration. `Capture.askLog({ id, event, text, screen, slots, ms })` posts one row to
  `ask_log` (`ASK_LOG_EVENTS`: `shown`, `go`, `not_meant`, `none`, `error`; the sentence trimmed and cut at
  `ASK_LOG_TEXT`, 200; the screen one of `ASK_SCREENS` or `none`, else null; `askSlots` keeps `ASK_SLOTS` keys with a
  word or true; `ms` capped at an hour; the visitor id), only while `askLogOn()` (`CONFIG.ASK_LOG_ENABLED` and capture
  on); `askId()` a v4 uuid per sentence. `Capture.rewriteLog({ text, role, cards })` posts one row to `rewrite_log`
  (the reason trimmed and cut at `REWRITE_LOG_TEXT`, 600; `role_id` the role id when it has the state tables' shape,
  else null; `cards` 0 to 3; the visitor id), only while `rewriteLogOn()` (`CONFIG.REWRITE_LOG_ENABLED` and capture
  on); `app.js` calls it from `writeOpen`, once per "Write three new ones" press that sends a reason.
  `Capture.link(email)` posts `{ visitor, email }` (trimmed, lower-cased) to `identity_link` once per pair, only while
  `linkOn()` (`CONFIG.IDENTITY_LINK_ENABLED` and capture on): `localStorage["capture.linked"]` keeps up to eight
  16-hex hashes of the pairs written, a 409 reads as written, two calls in one page post once. `Capture.waitlist`
  calls it; `app.js` calls it through `linkEmail` from `keepDoor`, `noteSignedIn`, the invite sign-in's code and once
  on load with `doorKept().email`; `capture.linked` is one of `PERSONAL_KEYS`.
- `feedback.js` — `Feedback.due(input)`, the prompt's rule (twelve actions or six minutes of visible time; never on
  the door or the sign-in, nor within a minute of signing in; never on the questions or Tune (`#/map/find/…`), while
  the wait (`#fd-wait`) is on screen or while the focus is in a text field (`typingIn`), a held check not counting as
  asked; again after thirty days with new actions; once at the first self-serve tree); `emailOk` (empty, or one well-formed address); `offer` (the address on file, offered as one
  press: the box opens empty); `Feedback.send(row)` into the insert-only `feedback` table; the marks in localStorage.
- `guide.js` — the tips per screen: on a visitor's first visit to a screen, two to four spotlight steps on its
  controls; the door and the open flow (`#/map`) have none, nor, with the front door, home. `Guide.STEPS` is the step table (screen, step id, the selectors tried in order, the state
  a step needs); a step whose target is not in the page is skipped. `Guide.place` keeps the card off its target and
  the top bar (a capped height when only a smaller card fits). The seen-state is `localStorage["guide.seen"]`
  (screen → version). A run is due when the flag is on, nothing else is open and the screen is unseen or its version
  is higher; a class's panel counts as open, and a press that opens a panel or a dialog while the tip waits drops it for
  that visit. Calls to action: `guide_<screen>` shown, click, done; `guide_skip` done; `guide_relaunch` click. On a
  phone (640 px and under) the card is a bottom sheet and the target gets a ring; a screen that draws again with
  the target under the sheet scrolls it back above. On a desktop the cut-out follows its target: on a scroll, a
  window resize, a node added, a size change of the target or an ancestor (`ResizeObserver`) and a font load. The card is a non-modal dialog:
  focus moves in, Tab stays among its buttons, Esc skips. Off with `CONFIG.GUIDE_ENABLED`: nothing draws.
- `auth.js` — the sign-in with no library: `Auth.sendLink(email)` (an invited address only, `create_user: false`; the email carries a code and a link, and the invited page takes the code with `verifyCode`),
  `Auth.sendCode` and `verifyCode` (the six-digit code for anyone; `create_user: true`, so the catalog project's
  "Allow new users to sign up" must be on), `redirectTo(location)` (`<origin and directory>/signin.html`, sent as `redirect_to` by both sends, so the template's `{{ .RedirectTo }}?token_hash=…` opens the asking site's link page), `takeHash` (an old implicit-flow link's landing, kept for links already sent), `stored`, `session` (refreshes),
  `readMap`, `readFeedback`, `writeFeedback` (the person's own mark on a quest: `feedbackObject`, `cleanLink`), `signOut`. The session lives in `localStorage` under `maps.session`. `MapGate.next` is
  the route table for `#/map` (Build skills); `MapGate.signinHash` and `landing` carry the map's own address through
  the sign-in and back. `app.js` `buildBar` shows the top bar's Build skills and its home card (`Door.withBuild`) to every visitor while the tree is on; `buildOn` decides who sees the other door into the map (the fit
  screen's "See how your skills compare"): `TREE_ENABLED`, and accounts on or a session on this browser.
  For accounts (`ACCOUNTS_ENABLED`): `Auth.Gate` (`nextOf`: the in-app hash a sign-in may return to, at most 512
  characters, never the sign-in, a token or another site; `signinHash`, `landing`, `open`: the sign-in and About need no
  session), `verifyLink(tokenHash)` (the email's link: `POST /auth/v1/verify` with `{ type: "email", token_hash }`),
  `rememberNext`/`takeNext` (`signin.next`, an hour), and `emailFailure` (a failed send as `limit` or `send`, logged as
  the capture events `signin_email_limit`/`signin_email_send` through `deps.onEmailFailure`, never with the address).
- `fly.html` + `fly.js` — the paper-plane page at `/fly` (`vercel.json`'s one rewrite), opened by the NFC chips in the
  owner's 3D-printed planes; `noindex`, linked from nowhere. The thanks, the LinkedIn
  button (`CONFIG.LINKEDIN_URL`), a feedback form sent through `Feedback.send` with `screen: "fly"` (`Fly.text`:
  "Rating n/5 · the line"), the steps to rewrite the chip, and a prompt with a copy button. Loads `config.js`,
  `feedback.js`, `fly.js`; not stamped by `build_stamp.mjs`.
- `workshop.html` + `workshop.js` — the attendee guide of the owner's Project Making Workshop at `/workshop`
  (`vercel.json`'s second rewrite), the address on the room deck and in its QR code; `noindex`, linked from nowhere.
  The timetable, what to bring, six steps that name the app's screens and buttons (each a `class="ui"` element, held
  to `copy.js` and `project_guide.js` by `tests/web/workshop.test.mjs`), the exit form's link, the checklist for the
  break and a table of snags. `workshop.js` wires the one copy button. `workshop.pdf` is the same page printed by
  `tests/ui/workshop_pdf.mjs`, which stamps it with a hash of the page. Loads no other script; not stamped by
  `build_stamp.mjs`.
- `portfolio.html` + `portfolio.js` — the Cornell Tech AI Society's "Build Your Portfolio with AI" at `/portfolio`
  (`vercel.json`'s third rewrite), adapted for working alone, open to search and linked from `/fly`. Each
  `button[data-copy="<id>"]` copies `#<id>` and says so in `[data-said="<id>"]`. `portfolio-guide.pdf` is the original
  handout (the shared sign-up document's link removed); `img/portfolio-connect.png` its Connect wireframes. Loads
  `portfolio.js` alone; not stamped by `build_stamp.mjs`.
- `signin.html` + `signin.js` — the email link's landing (`signin.html?token_hash=…`), reached directly or through `index.html`, which forwards a `?token_hash=` landing (GoTrue fell back to the site's address) to it without verifying: one "Sign me in" button that
  calls `Auth.verifyLink` only when pressed (nothing on load, so a mail scanner spends nothing), then the address kept
  by `rememberNext`, else home (with accounts off: the invited map's `maps.next`, else `#/map`); a spent link says so
  and links to `#/signin`. Loads `config.js`, `copy.js`, `auth.js` and nothing else; not stamped by `build_stamp.mjs`.
- `state.js` — a signed-in person's account (own rows under row-level security): `profiles`, `hearts`, `reads`
  (`pipeline/sql/2026-11-05_state.sql`), and `resumes` and `user_state` (`2026-12-02_accounts.sql`). `State.hash(text)`
  (a SHA-256 of the normalized résumé), `readRows(fit)`, `saveProfile`, `saveRead`, `heart`, `saveResume` (the text,
  name, words, hash and model read; null deletes), `saveItem(session, "flow" | "tree" | "guide" | "steps" | "prefs",
  value)` (opaque jsonb, bounded), `savePref(session, key, value)` and `prefs()`, `load` (every item; null when any read
  fails), `forget` (every table of `TABLES`; the two of Find jobs, `JOB_TABLES`, only with `JOBS_TRACK_ENABLED` on),
  Find jobs' marks (`2026-12-02_jobs_tracking.sql`): `loadMarks` (every mark as `{ key: level }`, a page of 1000 rows
  at a time), `saveMarks(session, "seen" | "visited" | "applied" | "unapplied", keys, { keepalive })` (one column per
  write, batches of 500), `loadVisit`, `saveVisit`; `merge(local, remote, { cache })` (a first sign-in: the browser's items
  win, hearts, `guide.seen` and prefs are unions, the tree keeps the browser's projects and takes the account's marks;
  `up` lists what goes up; with `cache` the account wins whole). Runs only with `CONFIG.ACCOUNTS_ENABLED` and a session.
  `app.js`'s account block (`syncAccount`, `accountChanged`, `clearLocal`, `accountItem`) keeps the browser's copy as a
  cache marked `account.uid`, pushes each change through a dirty list kept across reloads (`account.dirty`, cleared
  per item on a true save, laid over the account's copy at a load; hearts too, with a refreshed token), flushes it for
  up to three seconds at sign-out (what is left stays, with the cache and the uid mark, for the same uid), and clears
  every personal key at sign-out or when another uid signs in;
  `window.Prefs.get/set` is the page's preferences. Find jobs' marks (`trackOn`, `trackOpen`, `trackMark`,
  `trackFlush`, `trackResume`, `trackStop`, `trackRestore`): the marks and the last visit read at a screen open (the
  visit once per page load, then this one written), each change shown at once, sent to the store and kept in
  `jobs.marks.pending` (with the uid) until its write goes through. They are unsent changes like the dirty list:
  sign-out flushes them in the same three seconds and keeps what is left for the same uid (sent at its next sign-in or
  load, `trackResume`), another uid's sign-in clears them, and Forget puts them back if its delete fails. `State.cleanYou` keeps `level` (one of `LEVELS`) and `aim` (up to `AIM_MAX` role ids) beside the program and the fields.
- `map.js` — `MapModel`, the pure part of `#/map/quests` and `#/map/tree`: the class tree's places and layout, the
  levels and each quest's state from the file and the person's own marks (`worlds`, `ownChoice`, `questState`), the now
  quest and up next, the one-line "You ship" (`shipLine`), the read's lines, the co-asked skills; the level `side`
  (the side projects picked) has a head and no number. `apprentice.js` — the generator's pure part (above).
- `preview.js` — `Preview`, the no-model projects (`app.js` `projectsScreen` when `/api/open` is off or refuses;
  `openScreen`, `drawOpenNext` with `SKILL_TREE_ENABLED` on; behind `OPEN_TREE_ENABLED`): `pick(map, { standards,
  skillById })` gives up to two projects, a title and a line each, from the role's shows in `data/standards.json`
  ranked by the tree's unshown skills, then from the tree's own artifact skills; `hasDuration` keeps out any line that
  states a length of time; `work(standards, roleIds, n)` names what a role's hiring asks to see (the first artifact of
  each show, build shows first, cut at a comma), for the open flow's tech and share steps in a field whose work is
  files. No
  model, no network.
- `unread.js` — `Unread`, the employers we cannot read now on Find jobs (`UNREAD_EMPLOYERS_ENABLED`). `load({config,
  tech, getJson})` fetches the product and MBA files (and the tech file with the tech set shown) only with the flag on and
  merges them (one row per name by `Companies.norm`/`bare`, the newest `last_read`); `matches(list, {q, company})` gives
  the three at most that the Company filter or the search words name; `noteHtml` and `listHtml` draw the note and the
  closed list (`details.disc`), each link in a new tab with `rel="noopener"`. Pure, loads in node.
- `companies.js` — `Companies`, the company directory for the company boxes (`COMPANY_DIRECTORY_ENABLED`; read
  through `cobox.js` and `ask.js`). `load(getJson)` fetches `data/companies.json` once, on first use; `search(index, text, opts)`
  gives at most eight companies whose name or other name matches the text from the start of a word, a ticker only as
  the whole text, the companies with open postings first; `opts.open` (the live jobs file's employers) replaces the
  file's flag. Pure, loads in node.
- `cobox.js` — `CoBox`, the one type-ahead of the company boxes (the chat's companies step, the answers' sidebar,
  Find jobs' company box; Who to meet's `pick.js` box takes its rows through `opts.more`). `suggest` puts the
  screen's own companies first, then the directory's, each company once, eight at most; `keepOf` is what a pick keeps
  (the jobs file's spelling with postings, the name without, "Name (hint)" for a same-named row with none);
  `nameOf` and `label` give the name to send and to show. `attach(input, opts)` makes the box a combobox: the
  directory loads on its first focus, a suggestion is taken only when marked or pressed, Enter with nothing marked
  is the screen's (the text as typed). Pure but `attach`, loads in node.
- `meet.js` — `Meet`, Who to meet redesigned (`MEET_REDESIGN_ENABLED`): the arrangement of what `network.js` builds,
  never a search or a talking point of its own. `goalOf(held, { polish })` the goal's role and companies (as home's
  goal chips read them); `choices({ goal, employers, key })` the chips (the goal's companies, else the three employers
  with the most open postings) and the company on, a company asked for kept as one more chip; `cards(K, target)` the
  three cards, each `Network.where`'s first row as its button and the rest for the sidebar; `closer(K, target, types)`
  the alum and faculty cards under `Network.types` (`facultyState`: the faculty line true in each case; `profRows`:
  today's faculty rows); `noPostings` (the two lines), `projectLine`, `paste` (the Copy text with the
  project line), `moreLabel`, `source`, `titles` (`Network.who`'s rows); `reachHtml`, `cardsHtml`, `moreHtml`,
  `sideHtml` the markup (`UI` chips, bubble, buttons; the sidebar is `UI.sidebar`). `app.js` `networkScreen` draws
  with it (`drawMeet`) and wires the controls. Pure, loads in node.
- `quests.js` — `Quests`, the pure part of the project writer: what the open flow and "Start a side project"
  (`#/map/start`, `app.js` `startScreen`; both draw steps c to e with `stepFrame`, `techStep`, `toolsStep`,
  `shareStep`) send, and of `/api/open` and `/api/quests`. `cleanAnswers` (`{ tech, tools, own_tools, try_new, places,
  own_places, portfolio }`: unknown ids dropped, only "use" counts, free text cut and stripped, LinkedIn the default
  place) and `cleanAsk` ("None of these": `feedback` cut at 600 characters, `avoid` at six titles); what they allow
  (`fieldKinds`: a kind whose `fields` is "all" or holds the field, a `code` kind only for a person who reads or writes
  code; `allowedKinds`: the tapped kinds, plus the field's unless `strictTools`, not open to new tools with something
  named; `allowedPlaces`: the tapped places, plus `portfolio` with a host; `matchTools`: a name is a kit example of
  the kind or a tool the person typed); the class tree the projects aim at (`treeOf`; the field is the map's, never
  the request's); the request (`PROMPT` and `kitBlock` the stable prefix with the cache breakpoint after the kit,
  `personBlock` the person's material, typed text as data, with `<target>` after `<posting>` only when a target names a
  company, `request`, `SCHEMA`); `validate` (every rule by id in
  `RULES`: `level` and `artifact_only` among them, so no résumé, cover letter or LinkedIn profile rewrite; a failing
  project is dropped; a quote the résumé lacks is cut, as is a share whose place is not allowed or that states a
  duration; `level_mix` notes a mix other than two beginner and one intermediate, never refuses; `avoided` drops a
  title already shown); `LEVELS`; `cardOf` (kind `side_project`, level `side`, the project's level as
  `project_level`, `build_with` with each tool's `url`, `free` and `own`, `live_on` with the place's label and note,
  `share`) and `addSide` (in the world `side` first on the path), `keepSide` (a rebuild keeps them), the daily cap.
  The parts of 2026-12-06, each absent from the request when unused: `targetCompanies` (two or three companies, a
  many-company `<target>`), `roleLabelOf` (the person's own role name, a `<role_name>` block), `factsBlock` (the
  lookup's `<company_facts>`, untrusted), `cleanAdjust`, `cleanCard` and `adjustBlock` (mode `adjust`: one card and
  a sentence, an `<adjust>` block last; `api/quests.js` `rewriteOne` validates the one project as a write's); and the
  project sets the browser keeps (`SETS_MAX` 10, `setOf`, `cleanSets`, `addSet`, `syncSets`, `takenIds`, `findCard`,
  `setWhen`).
  The kit is `data/build_kit.json`, the one file that names products: `kinds` (`fields`, `code`, `examples` each with
  `url`, `checked` and `free`: "free plan" when the allowance refreshes at no cost, "free trial" for one-time credits,
  else null), `places` (`type` social, page or portfolio; `default` on LinkedIn) and `portfolio_hosts`. File order is
  the order of relevance.
- `data/skill_sentences.json`, `data/example_projects.json` — model-written, `reviewed: null`, read by nothing yet
  ("Model-written libraries" above). `example_projects.json` (one project per role) is not `project_examples.json`
  (the shelf below).
- `data/project_examples.json` — the example shelf's projects per field, written by `pipeline/project_examples.mjs` from the writer eval's saved answers (`data/experiments/quests/`); drawn by `app.js` `shelfHtml` under the open flow's first question.
- `project_guide.js` — `ProjectGuide`, the project guide the picked project's page downloads: `html(card, { kit, role,
  answers, date, skills })` is one self-contained HTML document (inline CSS, a small script for the ticks and the
  Copy buttons, no request; reads on a phone, prints, follows the device's theme); `brief(card, opts)` is the same
  project as Markdown for an AI assistant, coaching rules first (the page copies it or saves it as `.md`, and the
  guide carries it); `filename(card, ext)`; `portfolio` writes
  "Add it to your portfolio" from the host's template in `HOSTS` (code, builder, other; a code host gets a prompt),
  never from a model; `WORDS` holds every fixed sentence; `files: true` (a role whose field has no code kind in the
  kit, `Routes.OpenFlow.codeField`) takes `WORDS.files` through `wordsFor`: a PDF, LinkedIn and a coffee chat where a
  code role reads a public link; `levels` the screen's level words (Quick win, Stretch); with `assistant` (`BUILD_GUIDE_ENABLED`) the
  file opens on "For your AI assistant" (`ASSIST`, `assistantText`: the coaching rules, the target, the code answer,
  the tools, the skill names the resume read showed, the plugin question; never the resume's text or the email) in
  place of the folded brief; `SHARE_PLACES` (five places, each with its address and tips) and `placeFor(answers)`,
  and `portfolioPrompt`/`postPrompt` (`PROMPTS`, fixed templates filled from the project and the place; the post
  prompt asks the project's question first) for Share (`SHARE_PROMPTS_ENABLED`); `esc` and `safeUrl` guard every
  value. Pure, no network.
- `infer.js` — the browser side of the model read: `Infer.read(text, found, set)` calls `/api/infer`, keeps the answer per
  résumé text and set, `Infer.forget()`. The set is `"both"`, or `"all"` with `TECH_ENABLED` on: the route's list then
  adds the tech set's own skills, and `found` adds what the tech patterns found (`Atlas.roughFit`'s `shownT`).
- `ask.js` — `Ask`, the browser's half of Ask GradBuddy, pure (a classic script after `rolesearch.js` and `jobs.js`,
  before `askpanel.js`): `resolve(answer, { roles, companies, goal })` turns `/api/ask`'s words into ids, the role
  through `RoleSearch.hits` (its first hit; the goal's role when the word matches several roles, it is one, and the word is not another role's whole name), the company through the jobs file's names (`companyOf`: whole, then a prefix,
  then whole words in a row, more postings first; a few short forms such as "amex"); a word that matches nothing
  moves into `q`, so no id is made up. `href(resolved)` the screen's address with the parameters it reads (Browse
  jobs' `Jobs.stateQuery`, the level folded to its four words; `#/network?role=&type=&target=`, no company for faculty;
  `#/classes?role=`; `#/role/<id>` or `#/explore`; `#/home` for the projects; `#/you`); `slotNames` the filled slots'
  names for the funnel.
- `askpanel.js` — `AskPanel`, Ask's box and card (behind `ASK_ENABLED` with the front door; `app.js` mounts it in the
  panel and on the door): `card(resolved, Copy)` names the screen and each filter its address carries (`CARRIES`) by
  the page's own words, escaping the slot words it shows; `fallbackHref(text)` Browse jobs with the sentence searched,
  the one action of any error; `request(text, ctx)` the POST, given up after 5 s; `cardHtml`, `outcomeHtml` (the card,
  the fixed line of `none`, the error's action); `mount(el, opts)` wires the box, the examples, "Go there" and
  "Not what you meant?", with hooks `app.js` turns into the three `Capture.ask` events and the Ask log's rows
  (`onShown`, `onGo`, `onRedo`, `onNone`, `onError`; only the latest sentence's outcome calls back); no line under
  the box (About alone says what we keep). The browser stores no sentence: no storage, no address but the search words of Browse
  jobs (the Ask log, when on, is `app.js` and `capture.js`).
- `intake_thread.js` — `IntakeThread`, the intake as one scripted chat (`CHAT_INTAKE_ENABLED`), pure: no DOM,
  network or model. A reducer over a plain state (`create`, `act`, `answer`, `send`, `add`, `remove`, `set`, `skip`,
  `change`, `cancel`, `draft`, `closest`, `suggest`, `writing`, `ready`) and `view(state)`, what to draw. `STEPS`:
  role, companies (up to `LIMITS.companies`, one with `deps.maxCompanies` 1), resume, extras, code, tools, share,
  email; then the phases writing and ready. A change to an earlier answer re-asks that step alone. `serialize` and
  `restore` (versioned; an old or garbled blob is a fresh thread), `flow` (the answers as `open.flow`), `payload` (the
  body `writeOpen` sends; for an intake that uses none of the new steps, the body of before), `validate`; `COPY` is
  `Copy.map.front.intake`, `SOURCES` says which mock each string came from.
- The flags of 2026-12-07 in these modules: `intake_thread.js` `rewriting` (a ready thread as it reads while a rewrite
  runs, never stored) and `writingItems`; `intake_chat.js` `writingHtml`, `companyMatches` (the companies' type-ahead:
  word prefix, then substring, eight at most) and `sentNone`; `skillmap.js` `chartOf`/`chartRows`/`techCard` (a tech
  field's chart from `graph_tech.json`); `quests.js` `PLAIN`, `plainCase`, `kindOf`, `productsNamed`, `COMPANY_FACTS_RULE` (in `<target>`: the request's facts
  used freely and by name, general knowledge of a company yes, nothing recent the request does not give) and `adjustBlock`'s `plain` line (a plain-tools person's
  adjust: the tool their sentence names is the one exception).
  `Copy.map.front.intake`, `SOURCES` says which mock each string came from. With `deps.resumeCut`
  (`RESUME_CUT_ENABLED`): a résumé over `LIMITS.text` keeps its `total` and `words` and gets one line under its answer,
  more about you cut for the write one line in its step, the résumé's box takes `LIMITS.paste`, and a write's fail may
  be `refused_<kind>` (`REFUSED`), whose line replaces Try again; `refused_other` is not restored, so a reload writes again.
- `intake_chat.js` — `IntakeChat`, the intake thread's screen: `create(deps)` gets from `app.js` the roles, the
  role search, the readers, the resume takers, the link reader, the company counts, the build, the write and the
  chrome, and calls no network itself; `mount` draws the log (`role="log"`, each message patched in place so the
  focus stays) and the box; keeps the thread in `localStorage["open.thread"]` (`IntakeThread.KEY`) with `at`, `co`
  and `jobs` beside it. `STEP_OF` (the old step names to the thread's), `reopen`, `setup` (the saved chat for Ask's
  panel), `research` (the companies with no open posting in the role), `itemHtml`.
- `sidebar.js` — `Sidebar`, the right panel's behavior (`UI.sidebar` draws it): `open(el, opener, opts)`, `close`,
  `current`; non-modal beside the page, modal at 640 px and under (`NARROW`: a scrim, Tab kept inside by the pure
  `nextFocus`); Escape (from the page too, `pageEscape`, unless another dialog took it), the × and the scrim close it
  and the focus goes back to the opener. One panel at a time.
- `sketch.js` — `Sketch` (`PROJECT_SKETCH_ENABLED`): one fixed drawing per kind of project (`KINDS`, every one of
  `Quests.ARTIFACTS`), boxes and bars in the tokens. `card(kind)` the small one on a card (decoration, `aria-hidden`,
  no words); `side(kind)` the larger one in the Explore panel, the kind's standard sections drawn in it
  (`Copy.map.open.projects.sketch.sections`), one `role="img"` named with every section (`labelOf`), and a caption. No
  model; the writer is unchanged.
- The flags of 2026-12-08 (the room's findings) in these modules: `intake_thread.js` `wordCut` (`RESUME_CUT_WORD_ENABLED`,
  `deps.resumeWord`), `splitCompanies`, `add`'s list of names with `state.note` and `unsplit` (`COMPANY_SPLIT_ENABLED`,
  `deps.companySplit`), `amend` (a ready thread with some answers replaced, still ready: the answers' sidebar);
  `intake_chat.js` `typedCompanies` (a name the role's postings hold whole is never split), `readingHtml`
  (`RESUME_READ_LINE_ENABLED`: GradBuddy's line while a résumé is read) and the controller's `replace`; `app.js`
  `Routes.OpenFlow.wordCut`, `focusShort`, `answersDiff`/`answersWrite` (`ANSWERS_SIDEBAR_ENABLED`) and `answersSide`
  (the sidebar), `focusOn` (`OPEN_FOCUS_ENABLED`: `held.focus`, the "Focus:" tag, `focus` in every write's body),
  `cardAdjustOn` (`CARD_ADJUST_ENABLED`: "Make adjustments"); `quests.js` `noAnswerIsNo`
  (`OPEN_TOOLS_NO_ANSWER_ENABLED`) and `focusBlock` (the writer's first block), both read by `api/open.js`;
  `focusBlock(focus, { parts })` adds `FOCUS_PARTS_LINE` with the writer switch `focus_parts` (`OPEN_FOCUS_PARTS_ENABLED`,
  on): a named tool, test with real people or kind of thing applies to every project, a project that cannot meet one
  says so in `why_person`.
- `shot.js` — `Shot`, the browser's half of the screenshot reader (behind `EXTRAS_IMAGE_ENABLED` with
  `OPEN_EXTRAS_ENABLED`: `app.js` `extrasImageOn`): `isImage` (PNG, JPEG, WebP by type or name), `fit` and `scale`
  (a canvas no larger than `SIDE` 1,568 px, over white, a JPEG at `QUALITY` 0.85, as base64; once more at
  `RETRY_QUALITY` 0.7 when it passes the function's `MAX_IMAGE`), `request` (the POST to
  `/api/shot`, given up after 26 s: text, none or one status), `read` (scale, then request). Keeps nothing; `app.js`
  `readShot` turns the outcome into an item or one status line. `evals/shot.mjs` runs `scale` in Chromium.
- `api/ask.js` — Ask GradBuddy's router (README, "Hosting"): `PROMPT` and `TOOL` (one constant each, so the eval sends
  what the site sends), `anthropicBody` (Haiku 5.5, the forced tool, no thinking, effort low, the prompt cached),
  `userMessage` (the sentence wrapped as data), `checkInput`, `validate` (the screen one of `SCREENS`, `level` of
  `LEVELS`, `who` of `WHO`, the word slots short with no control characters or angle brackets, the three flags only
  when true; screen none clears the slots), `call` and `route` (what `evals/ask.mjs` runs), `count` (the two daily
  caps under `ask/` in the `maps` bucket, hashed names, before the call). Reads `ASK_ENABLED` from `config.js`; the
  model never sees a role or company list.
- `api/company.js` — the company lookup, run inside `api/open.js` (README, "Hosting"): `PROMPT`, `anthropicBody`
  (Haiku 5.5, `TOOL` web_search_20250305 with `max_uses` 2), `answerText` (the text after the last search result),
  `validateFacts` (one sentence a fact, five and 600 characters at most, addresses, markup, first person, questions and
  instruction-like lines out), `lookup` (the cache under `open/company/` in the `maps` bucket first, then the call; 20 s;
  never throws; with `COMPANY_SINGLE_FLIGHT_ENABLED` one call for concurrent lookups of a company: `inflight`, and the
  marker `takeLock`/`readLock` at `open/company/<hash>.lock`), `factsFor` (up to three at once, with counts for the log). Reads `COMPANY_LOOKUP_ENABLED` from
  `config.js` for its health line; `api/open.js` reads it for the lookup.
- `api/link.js` — the link reader (README, "Hosting"): `checkUrl` (scheme, port, credentials, local names; a literal
  IP judged by `publicAddress`), `parseIPv4`/`parseIPv6`/`publicV4`/`publicV6` (the non-public ranges), `resolveChecked`
  (every address of the host public), `transport` (node http(s) with a lookup pinned to the checked address),
  `readCapped` (1 MB, gzip/deflate/br), `htmlToText` and `tidy` (scripts, styles, nav, footer and tags out, entities
  decoded, angle brackets and control characters out, 6,000 characters), `read` (at most 3 redirects, each checked
  again; 8 s), `count` (two daily caps under `link/` in the `maps` bucket). Reads `LINK_READER_ENABLED` from
  `config.js`.
- `api/shot.js` — the screenshot reader (README, "Hosting"): `PROMPT` and `USER_TEXT` (so the eval sends what the
  site sends), `anthropicBody` (Haiku 5.5, the image block before the text, effort low, no tool, no sampling),
  `checkInput` (base64 whose bytes start FF D8 FF), `clean` (control characters out, 4,000 characters at most, "none"
  in any case read as no text), `call` (what `evals/shot.mjs` runs; a refusal or a cut answer with no text is a
  failed read; `max_tokens` 8,192), `count` (the two daily caps under `shot/` in the `maps` bucket, before the call: 300
  per address, 2,000 in all, as Ask's), `logLine` (no image, size, name or text; `cut` when a long answer stopped at
  `max_tokens`). Reads `EXTRAS_IMAGE_ENABLED` from `config.js`.
- `api/open.js` — the open flow's project writer with no session (README, "Hosting"): `checkInput` (with
  `answersOf`: the answers cleaned by `Quests.cleanAnswers`, a bare `tech` taken from an older page; `feedback` and
  `avoid` by `Quests.cleanAsk`; `targetOf`: the front door's `target`, a company or nothing, for the writer's `<target>`), `count` (the three daily caps as counts under `open/` in the `maps` bucket, hashed
  names), then `tree.js` `buildMap` (MBA, product and tech roles, one field per request) and `quests.js` `write`, which
  gets the sample jobs (`Quests.checkJobs`) and the posting, so `<jobs>` and `<posting>` reach the writer and a
  `posting_quote` is checked against that posting. It adds no prompt and no rule of its own. `FLAG_NAMES`: the
  writer's switches it reads from `config.js` (2026-12-06): the target's companies, `role_label`, the company lookup
  (`company.js` `factsFor` after the write is counted, for the companies with `n` 0) and mode `adjust` (`quests.js`
  `rewriteOne`, counted as a write; 404 off). `refuse`: every answer before the write that is not a 2xx, a 422 or a
  failure upstream logs one line, `{"fn":"open","refused":<code>,"status":<n>}`, and nothing of the request.
- `api/infer.js`, `api/tree.js`, `api/quests.js` — the other three functions (README, "Hosting"). `quests.js` authenticates
  as `tree.js` does and reuses its Storage calls; raw `fetch` to the Messages API, as `infer.js`. `tree.js` identifies the caller through
  GoTrue (`/auth/v1/user` with the session's token), reads the existing map with the service key, refuses to
  overwrite one with a build card (409), writes with `x-upsert`. `serviceHeaders(key)` puts an `sb_` key in `apikey`
  alone. `ROLE_RE` takes a bare MBA id, `product.<family>` and `tech.<family>`; `theAtlas` reads the tech set only when
  its index is on disk, which `web/vercel.json` bundles for `open.js` and not for `tree.js`. Limits: 40,000
  characters of text, four roles, 8 s upstream.
- `gameshell.js`, `games/` — the shell every game draws inside (`frame`, `foot`, `results`, `keys`, `start`,
  `picker`, the one `localStorage` record under `games`) and the six built games (`climb-the-ladder.js`, `guess-the-role.js`,
  `know-the-role.js`, `skill-path.js`, `spot-the-real-ask.js`, `wheres-the-demand.js`). `games/README.md` lists them
  and says how a game plugs in.
- `tokens/`, `style.css` — the GradBuddy design tokens and the one stylesheet written on them; look changes go
  through tokens only. `colors.css` (oklch, dark and light), `typography.css`, `spacing.css` (the spacing scale, the
  radii with `--radius-full`, the control heights `--control-sm/md/lg` 32/40/48 with md 44 on a phone, the page's
  `--gutter` 32, 16 on a phone), `motion.css` (`--duration-fast/base/slow`, `--ease-standard/out`, the shadows
  `--shadow-panel/pop/dialog`, `--scrim`), `fonts.css` (Geist and Geist Mono), `base.css` (the colour scheme and the
  body), `styles.css` (imports the others in order). No component or design library: the site has no build step and ships no
  dependency.
- `ui.js` — the shared components as render helpers (`window.UI`), each returning an HTML string for a template
  literal: `cx`, `attrs`, `btn`, `linkBtn`, `close`, `chip`, `pill`, `eyebrow`, `spinner`, `skel`, `callout`, `status`,
  `field`, and the chat family (2026-12-06): `bot` (the robot's head), `bubble` (one message, GradBuddy's on the left
  or the person's on the right, each with a hidden "GradBuddy:" / "You:"; a Change button under an answer), `module`
  (a block of controls in a message, or a fold), `steps` (a long job's steps, a glyph and a word per state), `thread`
  (the log and the box under it) and `sidebar` (the right panel; `sidebar.js` gives it its behavior). Each has one rule set in `style.css`, and a screen places a component, never draws it:
  `.btn` (`.primary`, `.quiet`; `.sm`, `.lg`; hover, press, disabled), `button.close`, `.icon`, the field (every
  text input, select and text area through one `:where()` rule; `.input-sm`, `.input-lg`; `.field`), `.chip` (`.on`
  or `aria-pressed`; `.lg`; `.dead`), `.seg` (`.lg`), `.pill` (`.blue`, `.amber`, `.neutral`), `.callout` (`.wait`
  is its first name; `.busy`, `.amber`, `.plain`), `.spinner`, `.status` (`.error`, `.done`), `.eyebrow`, the card
  (`.surface`: one edge, corner and fill), the tile (`.tile`: one answer among a few), `.skel` (a grey line or box
  while content loads), `.sr-only`, and the spacing classes (`.m-0`, `.mt-1` to `.mt-5`, `.mb-1`, `.p-4`: the token
  scale on one element, in place of a `style` attribute). A list row (`.list .r`) has two densities: 12px, and 8px
  in a panel or a box (`.list.dense`). The feedback box is a native `<dialog>` (`.fb-box`, its scrim `::backdrop`). So are the guide card (shown non-modal) and a posting's panel on Find jobs (`.jdlg`: modal at 640 px and under, beside the list above it). The games share one answer button (`.gopt`) and one verdict (`.gm .verdict`). A screen's older
  class for the same thing (`.jcard`, `.pj-card`, `.sp-opt`, `.gopt`, `.pj-level`, …) is listed in the component's
  selector, so it keeps its name and only its own padding and layout. New markup uses the helper and the
  component's class.
- `data/` — the published files: `graph.json` (product), `graph_mba.json` + `graph_mba/<role>.json` (the MBA index and
  one file per role, loaded on demand; `_evidence.json` the example sentences), `graph_tech*` (the tech set),
  `taxonomy*.json`, `subskills*.json`, `bands*.json`, `roles_mba.json`, `roles_tech.json`, `role_blurbs.json` (one
  sentence per role), `jobs_open.json`, `jobs_meta.json`, `catalog/`, `games.json`, `game_passages.json`,
  `build_kit.json`, `standards.json`, `sp27_campus.json`, `spelling_us.json`, `project_examples.json`, and the two
  model-written files no screen reads yet, `skill_sentences.json` and `example_projects.json`. `local/` is this
  machine only.

## Database

`pipeline/sql/` holds every migration of the catalog project, dated, each safe to run twice:

| File | Creates |
|---|---|
| `002_runs.sql` | `runs` (GradBuddy project): one row per stage run, service role only. |
| `2026-12-20_employer_health.sql` | `employer_health` (GradBuddy project): one row per role set and employer, the last outcome of a scrape and its counters; service role only. Not applied. |
| `2026-10-25_capture.sql`, `2026-10-31_doors.sql`, `2026-11-01_positioning.sql` | `events` and `waitlist`: anonymous insert only, a unique index on email and source, the `note` and `surface` columns, the door and intake sources. |
| `2026-11-03_maps.sql` | The private `maps` bucket and the policies on a person's own folder. |
| `2026-11-05_journey.sql` | `visitor`, `user_id`, `screen`, `cta`, `ms` on `events`; the event name's shape only. |
| `2026-11-05_state.sql` | `profiles`, `hearts`, `reads`: own rows for every verb, nothing for anon. |
| `2026-11-05_feedback.sql` | `feedback`: anon and authenticated insert, never select. |
| `2026-12-05_ask_log.sql` | `ask_log`: one row per step of an Ask sentence (ask id, visitor, text, screen, slots, event, ms); anon insert, never select. |
| `2026-12-05_rewrite_log.sql` | `rewrite_log`: one row per rewrite sent with a reason (visitor, text, role_id, cards); anon insert, never select. |
| `2026-12-05_identity_link.sql` | `identity_link`: one row per (visitor, email), unique; anon insert, never select. The schema `owner_reports` (not exposed, no usage for anon or authenticated) and its view `activity_people` (security invoker, no grant): every events, ask_log and rewrite_log row with `person` and `test`. |
| `2026-12-02_accounts.sql` | `resumes` and `user_state`: a signed-in person's own rows for every verb, nothing for anon. |
| `2026-12-02_jobs_tracking.sql` | `job_marks` and `job_visits`: a signed-in person's own rows for every verb, nothing for anon. |
| `2026-12-02_level_event.sql` | The `level` column on `events`. Not applied. |

All are applied but `2026-12-02_level_event.sql` and `2026-12-20_employer_health.sql`. The Vercel project's environment holds `ANTHROPIC_API_KEY` and `CATALOG_SERVICE_ROLE_KEY`
(Production).
