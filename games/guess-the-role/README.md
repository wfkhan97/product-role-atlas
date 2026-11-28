# Guess the role

Route: `#/play/guess-the-role`. Code: `web/games/guess-the-role.js` (the data rules are the pure functions in
`rules`; the screens follow them). Card: `web/data/games.json` ("Name the job from its skills", group `asks`, cover
`img/games/guess-the-role.png`).

## The idea

Skills from one real, open posting appear one at a time, the giveaway last. The player names the role from four. The
fact it teaches: the one skill that gives each role away, and how alike the roles next to it are.

## Rules

- A game is five rounds (`ROUNDS`), one role from each of five fields, the player's own fields first (the profile's
  `fields`), the rest in a random order.
- A round shows up to three clues (`CLUES`). The player answers with 1 to 4 at any clue, or takes the next clue
  with Enter.
- A wrong answer leaves one more guess (`GUESSES` is 2) for half the points; a second wrong answer scores 0.
- Untimed. The Speed round, on offer once an untimed game ends with at least half the rounds right, gives 20 seconds
  a clue (`TIMER_S`), then the next clue appears by itself. The clock alone: no lives.

### The three clues

For a posting of role r with distractors D, from the posting's eligible skills:

- **Typical skills**: those at least a quarter of the role's postings ask for (`Atlas.TIER.common`, 0.25).
- **The giveaway**: the typical skill with the highest disc, where disc(s) = ln share(r, s) − the highest
  ln share(d, s) over the distractors (shares floored at 0.005). It must be above 0: the role asks for it more than
  every distractor does. Ties go to the higher share, then the skill id.
- **Candidates**: the other typical skills that are not red herrings (disc at least −ln 1.5), ordered by lift, least
  distinctive first.
- **Clue 1** comes from the more distinctive half of the candidates, so it is never the skill every role asks for;
  **clue 2** is the most distinctive candidate; **clue 3** is the giveaway.
- When fewer than two candidates pass, the red-herring floor relaxes once to −ln 2 (`RED_HERRING`); a posting that
  still has fewer is not playable.

## A round, step by step

1. The first clue, four roles with their fields, and the points the round still keeps. A coachmark the first time.
2. Enter shows the next clue; 1 to 4 answers. Neither the company nor the title is shown before the reveal.
3. **The reveal.** The verdict and the points; "The posting was for <role> · <field>"; "<skill> gave it away" with
   one sentence and one bar (the role's share of the giveaway against the average over all roles); the posting
   itself as the link (company and title, to the posting when it has an address); behind "Why not <the roles
   answered>?": the close calls (where each distractor came nearest, and its share of the giveaway) and the three
   clues with the role's share and the all-roles share. "Next round"; "Open this role" as the quiet action.
4. **The end.** "3 of 5 right · 900 of 1,500 points", the roles read and the asks now known, the change since last
   time and the best, one takeaway (the skills read against the open postings the atlas reads), the five rounds as a
   table, the roles met for the first time, one link (Explore), "Play again".

## How the game is built from the data

### Terms

- **share(r, s)**: `skills[s].by_family[r]` in `graph_mba.json`, the share of role r's postings that ask for skill s.
- **average(s)**: `Atlas.index().baseline[s]`, the mean of share(r, s) over the MBA roles. The reveal labels it "all
  roles".
- **lift(r, s)** = share(r, s) / max(average(s), 0.01).
- **Eligible skill**: not in the `credentials` cluster, id not starting with `yoe_`, and not generic
  (`Atlas.genericSkills()`). Generic skills make no clue: most postings of most roles ask for them.

### The pool: which roles and postings

- **Roles**: the roles of the MBA fields in `Atlas.index().groups`. The product and tech sets are not played.
- **Postings**: open only (`job.open`), with at least 8 distinct eligible skills (`MIN_SKILLS`).
- **Playable postings**: those the clue rule above gives three clues.

### Sampling

- One role per field. Within a field every role is equally likely, not weighted by postings, so the game surfaces
  the roles a student has not heard of; roles not yet met in this browser (`seen`) are drawn first.
- Within the role, one playable posting at random; never two postings of one company in a game, and never the same
  company and title as in the game before.
- A game is seeded (`rng`), so a seed reproduces it.

### The three distractors: fair but not trivial

Each role has a skill profile: its share vector over the eligible skills. Similarity is the cosine between two
profiles. The distractors for role r:

1. Leave out every role with similarity above 0.90 (`CAP`): telling such a pair apart from three skills is luck.
2. **Pattern 2 + 2**: the nearest role of the same field, plus the two nearest roles of one other field (the field
   whose two nearest roles have the highest mean similarity). The four options are then two pairs of fields, so the
   field labels never single out the answer.
3. **Pattern 1 + 1 + 1 + 1** when the field has no other role under the cap: the nearest role from each of three
   other fields.

Distractors depend only on the index and are computed once a session.

### Scoring

300 points for a right answer after one clue, 200 after two, 100 after three (`points`); a second guess keeps half.
1,500 a game (`MAX`). No rank titles.

### Counts

`node evals/games_guess_the_role.mjs` checks every rule above over every role and prints these counts; a change is a
warning, not a failure, because a data refresh moves them. On the data of 2026-11-23:

| What | Count |
|---|---|
| Roles in the pool | 62, in 11 fields |
| Eligible skills | 253 of 288 (7 generic) |
| Open postings | 38,544 |
| Playable postings | 34,338 (89.1%) |
| Open postings with fewer than 8 eligible skills | 2,435 |
| Playable under the relaxed red-herring floor | 743 |
| Roles with the 2 + 2 pattern | 62 |

## Data sources

| What | File and field | How |
|---|---|---|
| Fields and their roles | `graph_mba.json` → `groups[]` | `Atlas.index().groups`, the MBA ones |
| Role label, field, open postings, role file | `graph_mba.json` → `roles[id]` | `Atlas.index().M.roles[id]` |
| Skill names, areas, shares | `graph_mba.json` → `skills[]`, `clusters[id].label` | `ix.skillById[id]`, `ix.M.clusters` |
| Average across the roles | computed from `skills[].by_family` | `ix.baseline[id]` |
| Generic skills | computed | `await Atlas.genericSkills()` |
| A role's postings | `graph_mba/<role>.json` → `jobs[]` (skills as indices into `skill_ids`) | one role file per round, loaded when the round starts |

Everything the clue and distractor rules need except the posting itself is in the index, so a role file is needed
only to pick the posting. `graph.json` is never loaded by the game.

## The record

`games["guess-the-role"]` in the shared record (`GameShell.record`): `best` (points), `lastScore`, `seen` (role ids
met), `speed` (the round chosen last), `clean` (the Speed round unlocked), `played`. Each round writes the
Know-your-role record of its role: the clues shown are *met*, and *known* when the answer was right; the posting
counts as read.

## Edge cases

- The title would give the role away: neither title nor company is rendered before the reveal.
- HTML entities in titles (`&amp;` occurs in the data): decoded, then escaped.
- A role with no playable posting left after the same-company rule, or a role file that does not load: another role
  of the same field.
- Leaving mid-game: the state is in memory; coming back starts over.
- Storage blocked: the game plays the same and remembers nothing.

## Evals and tests

`evals/games_guess_the_role.mjs` (above). `tests/web/guess-the-role.test.mjs`: the rules on small inline data.
