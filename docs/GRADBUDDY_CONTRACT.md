# What GradBuddy reads from the atlas

One page for another program (GradBuddy, its jobs back end, an agent) that reads the atlas's files and functions.
The frame: **the atlas states facts and matches; GradBuddy synthesizes and acts.** Everything below is a fact or a
match. The files and the node functions here run no model; the site's four serverless functions (`/api/infer`,
`/api/tree`, `/api/quests`, `/api/open`) and what a person's text or counts leave the browser for are in the privacy
rule at the end.

## Stable and not

**Stable** (a change is a new version and a PLAN.md section): skill ids, sub-skill ids, role ids, field (group) ids,
the kinds table and the forms table, the row statuses, the tier names, the band names, the file paths below, the
function signatures below, the column order and the flag bits of a posting row in `jobs_open.json`, the class and
professor columns of the catalog file. **Not stable** (they move with every data refresh and every editorial pass):
shares and counts, the generated dates, the postings in a role file, the rows of the open postings file, the roster
rows, the tag lists, the editorial strings (`what`, `reads_as`, `line`, ladders, build steps, blurbs), the patterns,
the band cut points. Read ids and statuses as keys; read numbers and sentences as today's values.

## The MBA index: `web/data/graph_mba.json`

Always loaded, about 2 MB. Keys: `meta`, `clusters`, `families`, `levels`, `level_labels`, `ladders`, `groups`,
`roles`, `skills`, `edges`, `skill_ids`, `sub_ids`, `sectors`, `funds`; `jobs` is empty (the postings are in the role
files). US postings only; a closed posting stays in the statistics for a year and carries `open: false`.

- `meta`: `role_set` (`mba`), `generated` (date), `country`, `n_jobs`, `n_open`, `n_companies`, `companies`, `kinds`
  (the kinds table: `method`, `practice`, `behaviour`, `technical`, `knowledge`, `tool`, `credential`, each with
  `label`, `form`, `meaning`, `how`), `forms`, `entry` (the words of the entry mark), `evidence` (the path of the
  evidence sentences file), `files` (the role ids that have a role file), `backlog` (the rule for a closed posting, in
  words), `shares` (how the shares are balanced: `balanced`, `cap`, `small`, `defining_share`, `defining_lift`,
  `note`), `seniority_ticks`, `seniority_range`.
- `groups`: the fields, `{ id, label, families: [role ids] }`. The field named `product` opens the product set.
- `roles.<role id>`: `label` (an MBA role's function: "FP&A"), `title` (MBA only, where it differs: the title people hold, "FP&A Manager"), `group`, `n`, `n_open`, `n_companies`, `small`, `file` (the role file's path), `bytes`
  (its size), `skills_per_posting`, `ladder`
  (`corporate` · `bank` · `consulting`), `by_level`, `by_ladder`, `defining` (`[{ id, share, elsewhere }]`: on most of
  the role's postings and rare elsewhere), `asks` (`[{ id, share }]`, the rest, most asked first, credentials apart),
  `credentials`, `entry` (per ladder: `mba`, `mba_intern`, `pre_mba`, `pre_mba_intern`, each `{ n, posted }`),
  `sponsorship` (`{ yes, no, silent }`, postings that say they sponsor a visa, say they do not, say nothing; present once
  the data carries the fact), `covers`, `covered_by`, `depth` (per ladder: `asks`, the licences and degrees five
  employers name at entry, and `build`).
- `skills[]`: `id`, `name`, `cluster` (the skill area), `kind`, `share`, `n`, `by_family` (share per role),
  `by_level`, `by_ladder`, `by_group` (per employer group), `by_sector`, `role_set_only` (true on a skill only this
  role set tags), `what` (one sentence), `subskills` (`[{ id, name, example,
  share }]`), `ladder` (rungs keyed by industry ladder then level; a rung the postings do not support is absent),
  `build` (steps per ladder, each `{ kind, text, source_title, url, grounding }`), `how_shown` (the evidence entry:
  `form`, `artefacts`, `counterparts`, `measures`, `verbs`, `shown_by`), `fields` (per field id, and per role as
  `role:<role id>` where the role has an override: `reads_as`, `shown_by`, `line`, plus the postings' side `share`, `n`,
  `with`, `subs`), `signals` (the product skills' hand-written lines, a fallback), `axes`.
- `edges[]`: `{ source, target, n, lift, jaccard }`, skills asked for together.
- `skill_ids`, `sub_ids`: the arrays a role file's integer lists index into.

## A role's postings: `web/data/graph_mba/<role id>.json`

`{ family, label, generated, n_jobs, jobs }`. Each posting: `id`, `company`, `group` (employer group), `title`,
`family`, `level` (one scale: `associate` · `mid` · `senior` · `staff` · `group` · `director` · `vp` · `cpo`),
`ladder`, `entry` (`mba` · `pre_mba` · null), `intern`, `entry_src`, `w` (the company-balanced weight: one employer is
at most 5% of a role), `open`, `first_seen` (the day the scrape first saw it), `posted` (the board's own date, or
null), `location`, `country`, `remote`, `sector`, `industry`, `category`, `stage`, `investors`, `rank`, `specs`,
`url`, `yoe`, `sponsorship` (`yes` · `no` · null), `skills` (integers into `skill_ids`), `sub` (integers into
`sub_ids`), `snippet`. `graph_mba/_evidence.json` holds example sentences per skill and level group, quoted from
postings as the employer wrote them (never through the spelling map).

## The tech set: `web/data/graph_tech.json`, `graph_tech/<role id>.json`

The same two shapes as the MBA index and its role files (`meta.role_set` is `tech`), for the engineering, data,
security, design and legal roles. Its `groups` are its own fields; its ladders are `engineering` · `legal` · `bank`;
a posting's `entry` is `grad` (a new-graduate job) or null. In the atlas its roles are addressed as `tech.<role id>`.
The site shows the set only while `CONFIG.TECH_ENABLED` is on; the files are published either way.

## The product set: `web/data/graph.json`

One file: `meta` (`generated`, `n_jobs`, `n_companies`, `companies`, `kinds`, `forms`, `seniority_ticks`,
`seniority_range`), `clusters`, `families` (`{ <family id>: label }`), `levels`, `level_labels`, `skills`, `edges`,
`skill_ids`, `sub_ids`, `sectors`, `funds` and its `jobs` inline (worldwide, open postings only, decoded the same way
through `skill_ids` and `sub_ids`). It has no `groups`, `roles` or `ladders`. Seven families (`pm`, `tpm`, `pmm`,
`product_owner`, `product_analyst`, `product_ops`, `product_engineer`); in the atlas they are addressed as
`product.<family>`. A skill has the index's keys without `by_ladder` and `role_set_only`, plus `evidence` inline. Its
field entries are the `product` key only. A job: `id`, `company`, `group`, `title`, `family`, `level`, `location`,
`country`, `remote`, `sector`, `industry`, `stage`, `investors`, `rank`, `specs`, `url`, `yoe`, `posted`,
`sponsorship`, `skills`, `sub`, `snippet` (no `open`, `first_seen`, `ladder`, `entry` or `w`).

## The taxonomy and the sub-skills: `web/data/taxonomy_mba.json`, `taxonomy.json`, `taxonomy_tech.json`, `subskills_mba.json`, `subskills.json`, `subskills_tech.json`

`taxonomy*.json`: `{ clusters, skills: [{ id, name, cluster, kind, patterns }] }`, the part of `pipeline/taxonomy.json`
each role set tags with; the patterns are case-insensitive regular expressions, the same ones the pipeline runs.
`subskills*.json`: `{ <skill id>: [{ id, name, patterns, example }] }`. The web files are written by the graph build;
`pipeline/taxonomy.json`, `evidence.json` and `fields.json` are the sources.

## The matcher in node: `web/match.js`

```js
const Matcher = require("web/match.js");
const m = Matcher.createMatcher({ taxonomy, subskills, graph, roles, distinct, behaviours });
```
`graph` is the index with the role's postings in `jobs` (skills decoded to ids); `roles` is `web/data/roles_mba.json`
for the MBA set and `roles_tech.json` for the tech set (omit for the product set); `distinct` and `behaviours` come
from the bands file's `scoring` so the bands hold. Then:

- `m.match(resumeText, { jobs, familyJobs, label }, { level, ladder, inferred })` → `{ overall, core, common, breadth,
  depth, rows, gaps, whatIf, whatIfSkills, creds, industries, soft, behaviours, targetLevel, standing, profile, parsed,
  unmapped, extras, covered, subs, evidence, ai, req }`. `inferred` is the model read's answer for the résumé
  (`[{ id, line, why }]` from `/api/infer`), or absent. `overall` is a score in [0, 1] that is **never shown as a
  percentage**; show `Matcher.bandOf(overall, bands, group)` instead.
- A row of `rows`: `id`, `slot` (the id, or `__domain` · `__ai` for the two grouped asks), `name`, `slotName`, `kind`,
  `tier` (`core` · `common` · `diff`), `w` (the share that weighs it), `status`, `strength`, `credit`, `depth`, `subs`,
  `via`, `inferred` (the model's line and reason on an `inferred` row, else null), `lines` (the resume lines that
  showed it), `hintLines`, `carriers`, `through`, `throughName`, `carriersFallback`, `build`, `signals`.
  **Statuses**: `evidenced` (a line of work shows it) · `transferable` (shown in another field's words) · `inferred`
  (the model read saw it in a line that does not name it; part credit) · `presumed` (from a role the person held at or
  above the level; part credit) · `thin` (named, not shown) · `through` (a behaviour, shown through a carrier the
  resume evidences) · `gap`.
- `m.tag(m.parseResume(text))` → `{ <skill id>: { strength, lines, subs, via, direct } }`, the raw read of a resume.
- `m.tagPosting(text)` → `{ found: { <skill id>: hits }, subs, lines }`, a posting read as the pipeline reads one.
- `Matcher.pickCarriers(skill, jobs, keys, isCarrier)` → `{ ids, shares, fallback, field, source }`, the carriers of a
  behaviour or a practice on a set of postings; `keys` is `["role:<role id>", <group id>]`; `source` is `role` ·
  `field` · `any` · `none`.
- `Matcher.bandOf(score, bands, group)` → `different` · `related` · `in_range` · `strong` · `null` (a group with no bands).

**The bands**: `web/data/bands_mba.json`, `bands.json`, `bands_tech.json`, written by `evals/calibrate.mjs`: `scoring`
(`distinct`, `behaviours`), `in_range` and `strong` (two lines shared by every role), `related` (one line per group;
one number in the product file), `no_bands` and `group_of` (the MBA and tech files). On screen the bands read New to
the field · Relevant foundation · Qualified for the role · Strong match.

## The sentences: `web/evidence_text.js`

```js
const T = require("web/evidence_text.js").create({ kinds });   // kinds: meta.kinds of the index
T.line(skill, keys)   // { text, source: "field" | "signals" | "template", field, role }
T.reads(skill, keys)  // what the skill means in the field, or null
T.gap(row, skill, { shown, nameOf })   // what to do about a gap, by kind
T.thin(skill)         // "add a number"
T.summary(skill)      // one sentence for a skill with no field entry
T.how(kind)           // the kind's one rule
```
`keys` is `["role:<role id>", <group id>]`: the role's override first, then its field. Every sentence is built from the
data; none is written in a screen.

## The readers in the browser: `web/atlas.js`

`Atlas.index()`, `Atlas.product()`, `Atlas.role(id)` (one role: `{ role, set, jobs, skills, skillById, subs, edges,
ladders, kinds, evidence }`), `Atlas.grid(R, jobs)` (rows by share tier: over half, a quarter to a half, one in ten to
a quarter; two columns, asked at every level or more at senior levels), `Atlas.areas(R, jobs)` (the grid by skill
area with the behaviours in one last panel), `Atlas.carriers(R, jobs, skillId)`, `Atlas.readCourse(text, { set })` →
`{ found, teaches, named, other, ev, lines }` (`set: "tech"` reads with the tech taxonomy) and
`Atlas.readPosting(text)` → `{ found, teaches, named, other, subs, hits, lines }` (sets of ids, split by kind: only
`method`, `technical`, `knowledge` and `tool` skills can be taught or covered; a `behaviour` or a `practice` the text
names is `named`),
`Atlas.roughFit(text)` (a resume against every role from the index alone), `Atlas.us(text)` (American spelling on
screen; `web/data/spelling_us.json`), `Atlas.fieldKeys(R)`. In node: `require("web/atlas.js")({ load, Matcher })`.

## The open postings: `web/data/jobs_open.json`, `jobs_meta.json`

Every open US posting of the three role sets in one file, for Find jobs (`#/jobs`). Written by
`.venv/bin/python -m pipeline.jobs_open` from the committed graphs after `build_graph`; `run_all.sh` and the refresh
workflows run it. No network, no model: the same graphs give the same bytes. Only `#/jobs` loads the file (14 MB
raw, 3.4 MB gzipped); home reads `jobs_meta.json`, the counts alone.

**What is in it.** Every product posting is open: `graph.json` drops closed ones. A product posting is in when its
country is `United States`. An MBA posting is in when its row in `graph_mba/<role id>.json` has `open` true and the
country of the index's `meta`. A tech posting is in by the same rule on `graph_tech/<role id>.json`. The file holds
the tech rows whatever `CONFIG.TECH_ENABLED` says; the site drops them when the switch is off. `jobs_meta.json` holds
the current counts (rows, companies, roles). No pay (no posting carries one), no snippet, no sub-skills.

**Skills and requirements.** A row's `skills` are what a person can learn or show. Credentials (years, degrees,
licences, clearance; kind `credential`) are never in them: the years asked are the `yoe` column and a clearance ask is
flag `128`. An industry (cluster `domain`) is in them only when it defines the posting's MBA or tech role
(`graph_mba.json` or `graph_tech.json` `roles.<id>.defining`); the employer's industry is `companies[].sector`.

**The shape.** Column-oriented. The tables are lists, and a row indexes into them:

- `companies[]`: `{ name, group, sector, url_prefix }` (`url_prefix` is the longest common prefix of the company's
  URLs, cut at a `/`; `""` when there is none).
- `locations[]`, `titles[]`: strings. `roles[]`: the site's role ids (`product.<family>` for the product set,
  `tech.<family>` for the tech set);
  `role_labels` names each one.
- `skill_ids[]`: the union of the three sets' ids, sorted, so a row's skills decode without the graphs.
- `levels` (`product`, `mba`, `tech`: the eight level ids of each set), `level_labels` (the same, with words), `flags` (the bit
  names below), `generated`, `country`.
- `rows[]`, sorted by set then by number. Each row is, in this order:
  `[num, companyIdx, roleIdx, titleIdx, levelIdx, locationIdx, flags, skills, url, firstSeen, yoe, posted, start]`. `levelIdx`
  indexes `levels[<set>]`; `skills` are indexes into `skill_ids`, sorted; `url` is the posting's URL after its
  company's `url_prefix`; `firstSeen` is the day our scrape first saw the posting (`YYYY-MM-DD`) or null; `yoe` is the
  years of experience the posting asks for, or null; `posted` is the board's own posting date (`YYYY-MM-DD`, never
  after `generated`) or null; `start` is the year a graduate title says the job starts (an integer from 2026 to 2029,
  set only on a row with bit `1024`) or null.
- The flag bits: `1` MBA set, `2` internship, `4` remote, `8` MBA entry, `16` bachelor's entry (`pre_mba`), `32` says
  it sponsors a visa, `64` says it does not, `128` asks for a security clearance, `256` tech set, `512` tech entry for
  new graduates (`grad`), `1024` the title says the job is for new graduates (any set; never on a row with `2`). A row with neither `1` nor `256` is the product set's; a reader that took every row without
  `1` for a product row reads the tech rows wrong.

`Jobs.rowsOf(file)` (`web/jobs.js`; `require("web/jobs.js")` in node) expands the file once into row objects:
`{ id, set, role, title, company, group, sector, level, entry, intern, location, remote, sponsorship, url, skills,
first_seen, yoe, clearance, posted, grad, start }`. The id is `p<num>` for a product posting, where `num` is its index into `graph.json` `jobs`. It is
`m<num>` for an MBA posting and `t<num>` for a tech posting, where `num` is its row id in the role file. So a row
joins back to the graphs. `set` is `product`, `mba` or `tech`; `entry` is `mba` · `pre_mba` · `grad` (tech) · null; `sponsorship` is `yes` · `no` · null; `grad` is bit `1024` and `start` the year or null; `url` is whole again;
`skills` stay indexes into `file.skill_ids`. `first_seen` is set on the MBA and tech rows and null on the product
rows (the product extract does not carry it); `posted` is set on about nine rows in ten of every set.
`Jobs.dateOf(row)` gives `{ date, kind }`, `kind` `posted` or `listed` (first_seen), or null, and the `newest` sort
orders by it.

`jobs_meta.json`: `{ generated, n_open, n_companies, by_set: { product: { n_open, n_companies }, mba: { … }, tech: { … } },
without_tech: { n_open, n_companies }, n_roles }`. `without_tech` is what a site with `CONFIG.TECH_ENABLED` off counts.

**Stable**: the two paths, the key names of both files, the order of a row's thirteen columns (a new column goes at the
end), the flag bits and their names, the id forms `p<n>`, `m<n>` and `t<n>`, the keys of a `rowsOf` row. **Not stable**: the
counts, the order of the tables (first-seen order), `generated`, the strings in `titles` and `locations`, and
`first_seen` and `posted`, which a rebuild can turn from null to a date or back.

## The catalog as public files: `web/data/catalog/cornell_tech.json`, `cornell_tech_tags.json`

The Spring 2027 roster the class picker reads (`#/classes`). Two static files, committed; no
database, no session. The campus entry in `sp27_campus.json` names them (`catalog_file`, `tags_file`). A second
campus is a second pair of files, never a code change: `web/data/catalog/ithaca.json` and `ithaca_tags.json` are
Ithaca's, in the same shape. Ithaca's rows are Johnson's graduate classes (career GM) with their Ithaca sections, read
from the research folder's newest public-roster snapshot: `location_scope` is `ithaca`, `also_in_ithaca` null,
`eligibility_category` is `no_enrollment_restriction_listed` or `limited_see_roster_note` (with the roster's words in
`enrollment_limited_to`), and `professors` and `priors` are empty.

**`cornell_tech.json`** (about 660 KB): `_note`, `campus`, `term`, `generated`, `rosterDate` (the last rescrape), and
the tables:

- `classes[]`, one row per class code, with the columns the picker selects (`Catalog.CLASS_COLS`), in this order:
  `code`, `subject`, `catalog_nbr`, `title`, `career`, `description`, `outcomes`, `prereq`, `credits`,
  `grading_basis`, `location_scope`, `eligibility_category`, `enrollment_limited_to`, `also_in_ithaca`, `roster_url`,
  `roster_syllabus_read`, `sp27_instructor_matches_syllabus`, `grading_summary`, `last_scraped`.
- `crosslists[]`: `{ code, other_code }` (an `other_code` outside the file can occur; the picker drops it).
- `sections[]`: `class_nbr`, `class_code`, `component`, `section`, `location`, `instruction_mode`, `topic`,
  `open_status`, `start_dt`, `end_dt`, `session`, `credits`, `notes`. `meetings[]`: `id`, `class_nbr`, `pattern`,
  `time_start`, `time_end`, `facility`.
- `instructors[]`: `{ class_code, instructor_name, professor_slug, term }` (`professor_slug` null when the person has no
  profile). `priors[]`: `{ class_code, term, title, instructors, locations, sections }`, the earlier offerings.
- `professors[]` (`Catalog.PROF_COLS`): `slug`, `name`, `identity`, `title`, `affiliation`, `expertise`,
  `official_profile_url`, `personal_site_url`, `scholar_url`, `linkedin_url`, `profile_md`.

**Never in it**: `roster_syllabus_md` (the prior-term syllabus digest, matcher input only) and `research_note_md`. The
export asserts that neither name appears in the public text, and `tests/web/catalog_files.test.mjs` checks it again.
The digest lives only in `web/data/local/catalog_full.json`, gitignored, on the machine that ran the export.

**`cornell_tech_tags.json`** (about 75 KB): `_note`, `campus`, `term`, `generated`, `rule`, `taxonomy_sha256`,
`taxonomy_product_sha256`, `taxonomy_tech_sha256`, `tags` and `tags_tech`: each per class code,
`{ found: [skill ids], teaches: [skill ids] }`. `tags` is the class read with the MBA taxonomy; `tags_tech` the same
class read with the tech set's, and the picker joins the two when a tech role is chosen. `found` is every
skill the class text (description, outcomes and the digest) names outright. `teaches` is the subset of a kind a class
can teach: `method`, `technical`, `knowledge`, `tool`, as `Atlas.readCourse` splits them. So a behaviour or a practice
the text names is in `found` and never in `teaches`. The strength rule: a skill stays only when the text names it
(strength 1 or more); a sub-skill hint alone does not count. The three hashes are the sha256 of
`web/data/taxonomy_mba.json`, `web/data/taxonomy.json` and `web/data/taxonomy_tech.json`, in that order, at the time
of the tags run. A mismatch with the files on disk means the taxonomy changed
after that run. The test then fails ("stale tags: rerun node pipeline/catalog_tags.mjs"). A reader should treat the
tag lists as stale, since an id may have moved or gone.

**Rebuilt by** two commands, in this order, never by hand (CLAUDE.md). `.venv/bin/python -m pipeline.catalog_export
[--campus ithaca] [path to SP27_cornell_tech]` runs the catalog's own loader in its dry-run mode on the research
folder (Ithaca: reads its newest roster snapshot) and writes both catalog files. Then `node pipeline/catalog_tags.mjs
[campus]` reads the local copy and writes the tags. The tags also need a
rerun after any taxonomy change.

**Stable**: the two paths, the table names, the class, section, meeting, instructor, prior and professor columns, class
codes as keys, `tags` and `tags_tech`, `found` and `teaches`, the three hash keys. **Not stable**: the rows (a rescrape), `rosterDate`,
`generated`, the tag lists (a taxonomy change), the hashes, the text of `profile_md`.

## The classes: `web/catalog.js`, `web/data/sp27_campus.json`

`sp27_campus.json` is a list under `campuses`; each campus has `id`, `label`, `term`, `term_label`, `pre_enrollment`,
`programs` (each with its v15 group), `eligibility` (the words per category), `relevance` (the thresholds `high` and
`medium`: the share of the chosen roles' core and common asks a class names; 0.270 and 0.083 for Cornell Tech),
`field_subjects` (per field id, the roster subjects whose classes belong to that field: the sorts' tie-break, data not
code), `catalog` (true once its files exist), `catalog_enabled_by` (optional: a `web/config.js` switch that must also be
on, else the site treats the campus as one with no roster; Ithaca's is `ITHACA_ROSTER_ENABLED`), `catalog_file` and
`tags_file` (the two public files above). Several campuses can share a `flag` (Cornell Tech and Ithaca are both
`cornell`). There is no
`signin_domains`: the classes path has no sign-in and no database. The picker reads the two files and nothing else;
`CONFIG.CATALOG_SOURCE` is `"files"`. The Supabase URL and publishable key in `web/config.js` serve capture, feedback,
the sign-in and the saved state, never the catalog.

The pure functions load in node with `require("web/catalog.js")({})`:

- `Catalog.relevanceScore(found, rows, generic)` → `{ score, matched }`: the share of the roles' core and common asks
  (`rows`, `[{ id, name, tier, w }]`) that the tags' `found` names, the generic skills (`Atlas.genericSkills`) at half
  weight. The screen shows the score as a band, never as a number.
- `relevanceBand(score, thresholds)` → `low` · `medium` · `high`, by the campus entry's `relevance`.
- `gapsCovered(teaches, gaps, generic)` → the gap rows the class's `teaches` covers, generic skills left out, core
  first, then by share.
- `combineRoles(fits)` → `{ gaps, rows, labels }` for "Match to roles" with several roles: a skill is a gap when any
  role leaves it open, its weight the sum of those roles' shares over the number of roles, core when core for any;
  `gaps` is null with no résumé on file.
- `inField(card, subjects)` and `fieldSubjects(campus, groupIds)`: the field tie-break from `field_subjects`.
- `sortCards(cards, mode, info, subjects)`: `code` (the roster's order); `relevance` (band, score, field, code); `gaps`
  (the share of the gaps covered, score, field, code; by score alone when no card covers a gap).
- `topCovering(cards, info, n, subjects)`: the n classes covering the most gap weight, none that covers nothing.
- Also `collapse` (cross-lists into one card), `cardTags`, `gradingChip`, `eligibilityLabel`, `matchField`,
  `instructorList`, `instructorCards`, `instructorGaps`, `meetingLines` and `matcherText`.

The ratings, the roles chosen and the campus stay in the browser.

## Consumers

The apprentice map generator (`pipeline/apprentice/`) is a consumer inside this repository; it reads the files below.
They are the files any outside reader of the role sets needs:

- `web/data/roles_mba.json`: the MBA roles (`families`) with their labels (and `title`, the title people hold, where it differs), groups, title rules and ladders, to
  name the role and its grades. `roles_tech.json` is the tech set's.
- `web/data/taxonomy_mba.json`: the skills the postings are tagged with (id, name, area, kind, patterns), the
  vocabulary every level of the ladder is written in.
- `web/data/graph_mba/<role>.json`: one role's postings with their skills, levels and employers, the evidence of what
  the role asks for at each grade.
- `web/data/subskills_mba.json`: the sub-skills per skill, so a project can be aimed at the specific part postings
  name.
- `web/data/sp27_campus.json`: the campuses, their programs and pre-enrollment dates, so a ladder can point at the
  term's classes.

The generator also loads `web/atlas.js`, `web/match.js`, `web/catalog.js` and `web/evidence_text.js` in node, the way
the tests do. A consumer reads ids and statuses as keys and numbers and sentences as today's values ("Stable and not"
above), and inherits the privacy rule below.

## The apprentice map: what the generator writes and the atlas reads

The private part of the site. The generator (`pipeline/apprentice/`, the `/apprentice-map` skill in
`.claude/skills/`) writes one `map.json` per student, by hand and offline, into `data/apprentice/students/<slug>/`,
which is gitignored. The owner publishes it to the private bucket `maps` under the person's user id
(`pipeline.map_publish`). The atlas reads it with the person's own session on `#/map` (`web/auth.js`, `web/map.js`)
and draws it. The site writes to it in two cases. `/api/tree` builds a self-serve map (the tree, the read and the
story cards, `student.self_serve: true`) for a signed-in person from their résumé and the one to four roles of one
field they pick; it never overwrites a map that holds a build card, and a rebuild keeps the side projects.
`/api/quests` adds a side project the person picked. A map is never in a repository: it quotes one person's résumé.
The one tracked map is the tests' fixture, `tests/fixtures/apprentice/pmm-nyc/map.json`, a fictional person against a real
posting, frozen: it is not regrounded when the atlas is refreshed.

**The open flow writes no map.** `/api/open` builds the same map in memory for a visitor with no session, writes
three projects from it and returns them; the browser keeps them (localStorage, `open.tree`). Its projects have the
shape `/api/quests` returns (below).

**What GradBuddy still holds.** The `students/` folder under `gradbuddyPath` in `pipeline/apprentice/config.json` (a
path outside this repository) is the read-only source of the intake material of students taken in there.
`node pipeline/apprentice/new.mjs <slug> --import` copies one folder from it, once, and never overwrites a folder
here. Nothing in the atlas writes to GradBuddy.

**The file, version 2.** The keys the atlas reads; anything else is the generator's and ignored.

- `version` (2), `published`, `atlas_generated` (dates).
- `student`: `slug`, `name_on_page` (made up; the only name on a page), `campus`, `program`, `fictional` (the
  example only).
- `role_class`: `id`, `label`, `field`, `roles[]` (`id`, `label`, `first`). `role` (`id`, `label`), `company`
  (`name`, `url`), `posting` (`url`, `title`, `names`: the skill ids the posting names), `gap_sentence`.
- `tree`: `nodes[]` (`id`, `name`, `area`, `place` trunk · shared · own, `roles`, `state` one of `shows` ·
  `shows in other words` · `must evidence better` · `must build`, `line` (the résumé line that showed it, or
  absent), `through`, `grows`, `posting_names`), `behaviours[]` (the same shape), `more[]` (`id`, `name`, `state`).
- `read`: `band` (the matcher's band id), `band_label` (its words), `brings[]` (`id`, `name`, `state`, `line`),
  `marked_gaps` (skill ids, at most eight).
- The generator writes, and `check.mjs` requires, three things the screen ignores: `worlds[].who`, `worlds[].clear`
  and a build card's `window` and `hours`. No quest is gated and no time estimate shows.
- `worlds[]`: `n` (1, 2, 3, `"reach"` or `"side"`), `label`, `who`, `clear` (k), `missions` (card ids). A `release`
  label is ignored.
- `cards[]`: `id`, `level` (1, 2, 3 or `"reach"`), `track`, `title`, `ship`, `hours`, `window`, `why_role` (`text`,
  `posting_quote`), `why_company` (`text`, `research_file`, `url`), `why_person` (`text`, `profile_quote`),
  `atlas_skills` (skill ids), `classes` (roster codes), `users`, `sources[]` (`title`, `url`, `read`), and, set by the
  owner at a republish, `shipped` (a date), `changed` (a date), `declined` (true), `reply` (`text`, `date`). The screen
  draws the owner's `shipped` as shipped and `declined` as skipped; `changed` and `reply` draw nothing.
- optional on any card, drawn only when present: `steps` (short strings, a checklist the person ticks; the ticks stay
  in the browser), `prompt` (plain text with a Copy button), `build_with` and `live_on` (each a list of objects with
  `name` and `note`). A side project fills all four.
- a **side project** (`kind: "side_project"`, `source: "model"`, written by `/api/quests` when the person picks one
  of three; three at most per map; `Quests.cardOf` in `web/quests.js`):
  - `id` (`side-<title words>`), `level` `"side"`, `project_level` (`beginner` · `intermediate`), `track`, `model`,
    `written` (a date).
  - `title` (twelve words at most), `ship` (twenty), `steps` (three to six, eighteen words each), `prompt` (a hundred
    words). The limits are `Quests.LIMITS`; the prompt asks the model for a little less.
  - `build_with`: one object, `{ name` (the kit kind's label), `note` (the tool names, joined), `kind` (the kit kind's
    id), `tools: [{ name, url, free, own }] }`. `free` is the kit's mark (`free plan`, `free trial`) or null; `own` is
    true for a tool the person typed.
  - `live_on`: one object, `{ name` (the place's label), `note`, `place` (the kit place's id), `url }`.
  - `share`: `{ place, label, url, how, post }` (where and how to tell people, and a draft post), or null.
  - `why_role` (`text`, `posting_quote` null), `why_person` (`text`, `profile_quote`: a phrase the résumé holds, or
    null), `atlas_skills` (one to three ids on the class tree), `classes` (empty), `users` (null), `sources`.
  - No `hours`, `window` or `why_company`.

  They sit in the world `{ n: "side", label: "Your side project", missions }`, first in `worlds`; the screen draws it
  as "Your side project" with no number. `check.mjs` checks the kind, the level, the source, the step count and the
  absence of a time estimate; `assembleMap` and a rebuild by `/api/tree` keep them; `byHand` does not count them as the
  owner's.
- a **project as the functions return it** (`/api/quests` `write` and `/api/open`, before a pick): `id` (`p1` to
  `p3`), `level` (`beginner` · `intermediate`), `title`, `ship`, `atlas_skills`, `steps`, `prompt`, `build_with`
  (`{ kind, examples: [names], tools: [{ name, url, free, own }] }`), `live_on` (`{ place }`), `share`
  (`{ place, how, post }` or null), `why_role` (`{ text, posting_quote }`), `why_person` (`{ text, resume_quote }`).
- **the build kit**, `web/data/build_kit.json`, the one file that names products: `checked` (a date); `kinds[]` of
  `id`, `label`, `fields` (career field ids, or `"all"`), `code` (true when the kind needs code; absent otherwise),
  `examples[]` of `name`, `url`, `checked`, `free`; `places[]` of `id`, `label`, `type` (`social` · `page` ·
  `portfolio`), `fields`, `default`, `note`, `url`, `checked`; `portfolio_hosts[]` of `id`, `label`, `url`, `checked`.
- a **story card** (`kind: "story"`, World 1, at most two, written by the generator): the keys above without
  `why_company`, `posting_quote`, `classes` and `users`, plus `skill` (one id on the tree), `state` (`must evidence
  better` or `shows in other words`), `line` (the résumé line as it stands), `what`, `reads_as`, `shown_by`
  (`artefacts`, `verbs`, `measures`, `counterparts`: lists of words) and `prompt` (the practice prompt, plain text).
  The atlas draws the line, the slots and the prompt, and reads a new line the person types with the matcher of the
  map's role, in the browser; nothing of it goes up but the person's own mark (below).

The atlas resolves a skill's `what` and what it means in the field, an area's label and a class's title from its
own index by id; a node carries `name` so an id the taxonomy no longer has still draws.

**Stable**: the key names above, the four states, the three places, the world ids, the card id form (lower-case
letters, digits, hyphens and underscores; a story card is `s1-<skill id>`), the bucket path `maps/<uid>/map.json` and
the side-project files `maps/<uid>/quests/count.json` (`{ date, n }`, the daily cap) and `quests/pending.json` (the
last three projects written, so a pick names one by `id`; never the résumé or the extras), written by the function
with the service role and readable by the person alone, the feedback path `maps/<uid>/feedback/<card id>.json` with each underscore of the id written as a hyphen (the
bucket's policy takes `[a-z0-9-]` in a file name; the object's `card` keeps the id), the feedback object. The site
writes `card`, `choice` one of `start` · `shipped` · `skip` · `open` (the undo), `link` (with
`shipped` only: an http or https link to the live thing, at most 500 characters) and `date`. It also reads three
older choices: `build` as start, `not` as skip, `change` as nothing; their `note` is ignored. **Not stable**:
every value, the k defaults, the example's cards.

**The privacy rule for maps.** A map quotes one person's résumé and names their target company; only that person
reads it, with their own session, from their own folder; the owner writes it with the service role. What goes up
from the atlas is one feedback file per card: the card id, the choice, the link the person typed for a shipped quest,
the date. Never the résumé, a skill list or a file. A side project picked goes into the map through `/api/quests`, which writes it with the service role; the extras that helped write it are never in the map or the bucket. The policies are `pipeline/sql/2026-11-03_maps.sql`; the two scripts need the service-role key of the
project the site points at and never run without it.

## The privacy rule

What never leaves a browser, but for the requests listed below: a syllabus, a pasted posting, every skill list and
skill id, every file name, the roles chosen, the networking list and its drafts. (The exceptions: `/api/infer` takes
the ids the patterns already credited; `/api/tree` and `/api/open` take the roles chosen and an optional pasted
posting.) No screen asks for a password; the sign-in is an email and a six-digit
code.

What leaves it, and only this:

- **A résumé's text**, stored by none of the functions: to `/api/infer` once per upload (the model read; the
  function sends it to the model and keeps nothing), to `/api/tree` once per build (grounded in the function and
  dropped), with `CONFIG.QUESTS_ENABLED` to `/api/quests` once per write and, with `CONFIG.OPEN_TREE_ENABLED` and
  `CONFIG.OPEN_QUESTS_ENABLED`, to `/api/open` once per write (both sent to the model and dropped). The map that comes
  back holds the lines the read found, never the file.
- **The side-project request** (`/api/quests`, `mode: "write"`, a signed-in person): the résumé text, the answers
  and `extras`, the text of the files a person added under "Add more about you" (a LinkedIn PDF, essays, other PDFs
  or text), read in the browser and cut at 20,000 characters. The answers, as `Quests.cleanAnswers` keeps them:
  `tech` (one of `no_code` · `ai_tools` · `read_code` · `write_code`, or null), `tools` (`{ <kit kind id>: "use" }`),
  `own_tools` (text, 300 characters), `try_new` (true · false · null), `places` (kit place ids; the kit's defaults
  when empty), `own_places` (text, 200 characters), `portfolio` (`{ host: <kit portfolio host id or null>, note }`).
  A "none of these" rewrite adds `feedback` (text, 600 characters) and `avoid` (the titles already shown, six at
  most). **The extras are sent once to write the projects and stored nowhere**: no bucket file, no log line, no saved
  state; in the browser they live in the tab's sessionStorage until the pick or the tab closes. The function's log
  holds the model, the stop reasons, the token usage and the rule counts. `mode: "pick"` sends one id (`p1` to `p3`).
- **The open flow's request** (`/api/open`, no session): an email, the résumé text, `roles` (one to four role ids of
  one field, the first the main role), an optional pasted `posting`, the same `answers`, and `feedback` and `avoid`
  on a rewrite. No extras. The function stores none of it: the map is built in memory, and the projects go back to the
  browser, which keeps them. What it writes, with the service role, is three counts in the `maps` bucket under
  `open/`, a folder no person can read: `email/<hash>.json`, `ip/<hash>.json` and `day.json`, each `{ date, n }`. The
  hash is a cut SHA-256 of the lowercased email or of the caller's network address; neither is stored in the clear.
  The log holds what the `/api/quests` log holds, never the email.
- **The door email and the intake email**, one `waitlist` row each: the email, the `source` (`door`, `intake_<surface>`,
  the six older sources), the `surface`, the role on screen, and the stage and program group when the screen knows
  them. A second click with the same email and source is not a second row.
- **Events**, one `events` row each (`web/capture.js`, the closed list `EVENTS`): a name, a random id per browser
  session, a random id per browser (`capture.visitor`, so a return visit reads as one), the signed-in person's id when
  the browser holds a session, the screen, a call-to-action id, the heartbeat's milliseconds, the stage, the program
  group, a role or field id and the surface. An event carries no text and no skill id.
- **The feedback box** (`web/feedback.js`), one `feedback` row on Send: the sentence (at most 500 characters), an
  email only if typed, the screen, whether the prompt opened the box, the two ids above and the person's id with a
  session. Insert only; the owner reads it in the catalog project's SQL editor.
- **The Tally forms** (`web/doors.js`, the ids in `CONFIG.TALLY`, a light and a dark copy per kind): the door and the
  intake boxes are Tally embeds. The site fills four hidden fields in the embed's address (`Doors.HIDDEN`: `surface`,
  `source`, `role`, `email`; empty when unknown); the forms also hold a `variant` field the site does not fill. The
  answer posts to Tally. With no id or no load in three seconds, the native form sends the same `waitlist` row. The
  booking form (`CONFIG.BOOKING_TALLY`) opens in a new tab with the same four fields.
- **With a sign-in** (`CONFIG.ACCOUNTS_ENABLED`; `web/state.js`, own rows under row-level security): `profiles` (the
  About-you answers, the campus flag, a SHA-256 of the résumé's normalized text), `hearts` (role ids), `reads` (per
  résumé hash and role: the band, the skill ids with their state and one résumé line each, the gaps, the model read's
  ids). A button on About you deletes all three.
- **The apprentice map**: read by its person alone with their session; written by the owner, or by `/api/tree` and
  `/api/quests` for the person's own folder; a feedback file goes back.

A program that reads the atlas inherits the rule: nothing it builds on these files may send a person's text anywhere
the atlas does not.
