# Working agreements

- `main` is protected by convention: never commit to it directly. Every change goes on a branch
  (`feat/…`, `fix/…`, `data/…`, `chore/…`) and lands through a pull request.
- Open the PR with the GitHub CLI (`gh`, from Homebrew). Merge only when the
  user says so. The one standing exception (owner, 2026-11-01): a refresh workflow merges its own `data/` PR when
  the pipeline evals and the blocking checks pass in the job; a failing refresh stays a draft for the user. The monthly
  directory refresh (`refresh-directory.yml`; owner, 2026-12-08) merges its own `data/directory-` PR on the same terms:
  its checks pass in the job and a source was read. The
  editorial checks (owner, 2026-11-29: `evals/run_taxonomy.py`, `evals/run_classes.mjs`) are reported in the PR and
  never hold it: when one fails the PR's title says "editorial checks to fix", CI on `main` fails on it (the refresh starts
  that run), and the fix (the carrier, the field entry, the expectation file) is the next thing done. Other pull requests
  are not held to a failure their base already has (owner, 2026-12-02: `evals/editorial_ci.sh`).
- Commits end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Data refreshes (`./run_all.sh`) are code-free and can land as `data/` branches.
- Touching the matcher (`web/match.js`, `web/app.js` match panel) or the taxonomy (`pipeline/taxonomy.json`)
  means running `node evals/run.mjs --baseline` and committing the updated `evals/baseline.md`; a taxonomy
  change also means re-extracting (`.venv/bin/python -m pipeline.extract && .venv/bin/python -m pipeline.build_graph`)
  and regenerating `evals/extraction_baseline.md` with the reuse mode described in `evals/README.md`.
- Touching the model read (`web/api/infer.js`: the prompt, the model, the validation; `web/infer.js`; the `inferred`
  status or its credit in `web/match.js`) means running it over the WHOLE résumé set, never the eight samples alone:
  `.venv/bin/python -m pipeline.store pull evals` first (the external set lives in the `atlas-store` bucket; a
  checkout without the key holds only what was copied by hand), then `node evals/infer.mjs --baseline --url
  <deploy>/api/infer` (a preview deploy needs `INFER_COOKIE` from its share link; `--reuse` reruns from the saved
  answers without a call), and committing `evals/infer_baseline.md`. The baseline's header says how many of the
  external files were present; a run on a partial set is a draft, say so in the commit.
  Expectation files in `evals/resumes/*.json` are the spec; change them only with a reason in the commit.
- Every skill in `pipeline/taxonomy.json` has a `kind` (`pipeline/tax.py`, `KINDS`), an entry in
  `pipeline/evidence.json` and, when four or more fields ask for it, an entry per asking field in
  `pipeline/fields.json`. Adding or renaming a skill, or touching either file, means `.venv/bin/python -m pytest
  tests/python/test_taxonomy.py`, `.venv/bin/python evals/run_taxonomy.py --baseline` and committing `evals/taxonomy_baseline.md`;
  a carrier a field entry names must co-occur with the skill in the field's postings, so when the eval fails, change the
  carrier, not the threshold. The kind says nothing to extraction: a change to kinds, evidence or fields alone needs no
  re-extraction, only `pipeline.build_graph` for every role set.
- The taxonomy serves every role set (`product`, `mba`, `tech`; the tech set has its own chain: `pipeline.extract
  --roles tech`, `role_coverage --roles tech`, `evals/run_pipeline.py --roles tech`, `node evals/run_tech.mjs`,
  `calibrate.mjs --roles tech`). A change to a shared skill, to an MBA skill, to the
  cleaner in `pipeline/extract.py` or to the title rules in `pipeline/roles_mba.py` also means
  `.venv/bin/python -m pipeline.extract --roles mba`, then `pipeline.experiments.role_corpus --roles mba` and
  `pipeline.experiments.role_coverage --roles mba`, and committing the updated `evals/extraction_baseline_mba.md`;
  when model answers exist, `pipeline.experiments.skill_audit --roles mba --reuse` as well. Steps are in
  `evals/README.md`.
- A change to the title rules or levels (`pipeline/roles_mba.py`), to the country reader (`pipeline/geo.py`), to the
  MBA path of `pipeline/extract.py` or to the role-set part of `pipeline/build_graph.py` also means
  `.venv/bin/python -m pipeline.build_graph --roles mba`, then `.venv/bin/python evals/run_pipeline.py --baseline`, and
  committing `web/data/*mba*` and `evals/pipeline_baseline_mba.md`. Labels in `evals/titles_mba.json`,
  `evals/countries.json` and `evals/golden_mba.json` are the spec; change one only with the reason in its note.
- The MBA depth files (`pipeline/depth/mba_*.json`) are written by `pipeline.depth_publish` from checked runs, never by
  hand. A change to them, to `pipeline/build_steps.py`, to `pipeline/build_lexicon.json` or to
  `data/raw/build_sources.json` means `.venv/bin/python evals/run_depth.py --baseline` and committing
  `evals/depth_baseline_mba.md`; a change to the sub-skills also means the MBA extract chain above (sub-skills are
  tagged at extraction). A source record changes only through `pipeline.build_sources verify` (hashes) or by hand
  with its `date_read` and `terms_note` updated.
- The standards index (`pipeline/standards.json`) is grounding for the quest generator's prompt only: nothing in it is
  shown or linked on a quest card. The one exception (owner, 2026-11-11): the open flow's two no-model projects
  (`web/preview.js`, drawn when `/api/open` is off or refuses) show a show's first artifact and its `means` from `web/data/standards.json`, never a source. A record changes by hand, after a person re-reads the page, with its `date_read`
  updated and no quotation kept; `pipeline.standards verify` writes only its check fields. A change to the file or to
  `pipeline/standards.py` means `.venv/bin/python evals/run_standards.py --baseline` and committing
  `evals/standards_baseline.md`, then `node pipeline/standards_publish.mjs` and committing `web/data/standards.json`
  (the roles and their `shows`, no sources: what `/api/quests`, `/api/open` and `web/preview.js` read). No source from the blocked-vendor list of
  `data/raw/build_sources.json`.
- The raw posting files are a backlog. Never replace one with a fresh scrape and never delete postings from it:
  `pipeline.scrape --refresh` merges. A change to `pipeline.scrape.merge` needs `evals/run_pipeline.py --only backlog`.
  The files are not in git: the Supabase backlog (`pipeline/backlog.py`) is the store, and a fresh checkout runs
  `pipeline.backlog pull` before `extract` or a scrape. Never delete rows from
  `backlog_files` or `postings`, run `verify` after a change to push or pull, and never run a scrape with a
  `data/raw/jobs*/` that is behind the database (`pull` first).
- A new role, in any role set, follows "Adding a role (the checklist)" in `evals/README.md`: rules and labels first,
  then the refresh that gives it postings, then its own skills drafted from those postings (`role_terms`, `skill_probe`)
  and put in context (taxonomy, evidence, fields, depth, credentials). Title rules alone are not a role added; a role
  with boxes left stays under "Later" in PLAN.md until they are ticked.
- Every eval that exists for the product roles gets its counterpart for a new role set before that role set is
  shown in the interface. New kinds of evals are listed in `evals/README.md` under "Evals to build".
- Two kinds of writing, kept apart. **Lasting documentation** is what a future session needs to understand the
  project: `README.md` (what exists and how to run it), `docs/MODULES.md` (what each module does), `PLAN.md` (the
  decisions and why, one dated section per change), `evals/README.md`, `evals/NOTES.md`, `tests/README.md`,
  `games/README.md`, `pipeline/apprentice/README.md`, `docs/GRADBUDDY_CONTRACT.md` (the interface another program
  reads), `docs/SELF_HOSTED_RUNNER.md`. Every one but `PLAN.md` and `evals/NOTES.md` (the changelogs) states what is
  true now, tersely, without history. **Interim artifacts** are what one
  thread needs while it works: plans under review, mockups, audits, scratch scripts, notes to self. They never go in
  the tree: put them in the session scratchpad or under `data/experiments/scratch/<topic>/` (gitignored), and name
  them so another session can tell what they were for.
- When a thread ends (the PR is open, or the work is dropped): move what lasts into the documentation above (a PLAN.md
  section for the decisions, README lines for anything new to run or a layout change, a backlog line under "Later" in
  PLAN.md for what was deferred), then run `./sweep_scratch.sh --go` to move the thread's scratch folder to
  `data/experiments/_trash/<date>/` (without `--go` it only lists; a sweep deletes trash older than 14 days). Nothing interim survives in the tree, the scratchpad
  or `data/experiments/scratch/` after the thread. Pipeline caches under `data/experiments/` (model answers, corpora)
  are not scratch and are never swept.
- The catalog rows in `web/data/catalog/cornell_tech.json` and `web/data/catalog/ithaca.json` change only by rerunning
  `.venv/bin/python -m pipeline.catalog_export` (`--campus ithaca` for Ithaca's) from the research folder, never by hand. A change to any taxonomy file (`web/data/taxonomy.json`, `web/data/taxonomy_mba.json`, `web/data/taxonomy_tech.json`)
  also means `node pipeline/catalog_tags.mjs` and committing `web/data/catalog/cornell_tech_tags.json` and
  `web/data/catalog/ithaca_tags.json`.
- Touching the project writer (`web/quests.js`, `web/api/quests.js`, `web/api/open.js`, `web/data/build_kit.json`) means
  `node evals/quests.mjs --baseline` (`--reuse` rescores a rule change from the saved answers without a call) and
  committing `evals/quests_baseline.md`.
- Touching Ask GradBuddy's router (`web/api/ask.js`: the prompt, the model, the validation; `web/ask.js`) means
  `node evals/ask.mjs --baseline` (`--reuse` rescores a change to the validation or the resolution from the saved
  answers without a call) and committing `evals/ask_baseline.md`. `ASK_ENABLED` goes off when a baseline falls
  below the bar it states. Labels in `evals/ask_sentences.json` are the spec; change one only with the reason in the commit.
- Touching the screenshot reader (`web/api/shot.js`: the prompt, the model, the cleaning; `web/shot.js`: the scaling)
  means `node evals/shot.mjs --baseline` (`--reuse` rescores a change to the cleaning from the saved answers without a
  call; `--max-spend` caps a run) and committing `evals/shot_baseline.md`. `EXTRAS_IMAGE_ENABLED` stays off below the
  bar the baseline states. Labels in `evals/shot_cases.json` are the spec; change one only with the reason in the commit.
- Touching `web/copy.js` means `node evals/copy.mjs --baseline` and committing `evals/copy_baseline.md`.
- A change a screen shows means `npm run test:ui` (`tests/README.md`). No Playwright run beside another: the check
  answers yes or no and never prints a command line (`pgrep -f playwright >/dev/null && echo running`; never
  `pgrep -fl` or `ps`: a process listing prints other processes' environments). A gate run is read only with the load
  average under 10 (`uptime`); a spec that fails in the whole suite is rerun alone three times and, if it passes, named
  under "Later" in PLAN.md.
- Privacy lines live on the About page alone: no other screen carries a line about what is kept or sent.
- No rows are deleted from `events`; a query leaves test rows out (a door event per browser, or the `test` column of
  `owner_reports.activity_people`).
- A new block in the writer's request is the same bytes when absent: a flag on with nothing to send equals the flag
  off, and a test holds that.
- Touching the screenshot reader (`web/api/shot.js`, `web/shot.js`) means `node evals/shot.mjs --baseline` and
  committing `evals/shot_baseline.md`. Labels in `evals/shot_cases.json` are the spec; change one only with the reason
  in the commit.
- Secrets go in `.env` (gitignored), the repository's Actions secrets, or the Vercel project's environment; never in
  code, docs or chat, and a thread never reads or types a secret's value. An environment's variables are read by name only (`vercel env ls`
  into a file, the names printed, the file deleted).
- A feature ships behind its flag in `web/config.js` and flips in a one-line PR once what it needs exists; a flag never
  runs ahead of its migration. The flip also turns the unit test that holds the flag off (`tests/web/capture.test.mjs`)
  into one that holds it on. Migrations (`pipeline/sql/`) are applied through the Supabase connector (its
  `apply_migration` tool, allowed in `.claude/settings.local.json`) or by the owner in the SQL editor, never by a
  browser session; `list_tables` confirms before a flip.
