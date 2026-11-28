# Climb the ladder

Route: `#/play/climb-the-ladder` (`?role=<id>` opens on a role). Code: `web/games/climb-the-ladder.js`. Card:
`web/data/games.json` ("What senior actually means", group `senior`, cover `img/games/climb-the-ladder.png`).

## The idea

One skill, four sentences that describe it at Entry, Mid, Senior and Lead, shuffled. The player puts each on its
rung, checks, and sees what changes as the level goes up. The fact it teaches: the same skill is four different jobs.

## A game, step by step

A game is five skills on one role (`PER_GAME`). The role is the shared default (the role in the address, else the
profile's first field's largest role, else Product Manager, among the roles the game can play); "Change role" is the
shared picker, with the player's best on the role as the second line.

1. **Start.** One sentence, Play on the default role, "Change role", and the player's best when there is one.
2. **Sort.** The skill's name, its area and its source ("written by the atlas" or "from postings, <industry>
   ladder"). Four rungs, Lead at the top; a pile of sentences. Drag a sentence onto a rung, or select it and press 1
   to 4. The pile is never in the right order and never the ladder's order reversed (`shuffleOrder`). The first skill
   of a game comes with its Entry sentence already placed as the example, and a coachmark the first time.
3. **Check** (Enter). "3 of 4 on the right rung", the points, the ladder in the right order with each misplaced
   sentence marked ("You put it on Mid, one rung down · +1"), and under "What changes as you move up" the first word
   of each rung as a chain (`verbChain`), a note written from the chain (`verbNote`: whether the first word alone
   settles the rung) and the words new at each rung in bold (`newWords`). Behind "More": the industry's grade names
   for a postings ladder, the skill's build steps where it has them, and the three roles whose postings ask for it
   most.
4. **End.** The Know-your-role line, the measure ("31 of 40 · 14 of 20 sentences on the right rung"), the change
   since last time and the best, one takeaway, the five skills with a square per sentence and the two roles that ask
   for each most, one link (open the role), "Play again" and "Change role".

Untimed. Keys: select a sentence, 1 to 4 place it, Enter checks or goes on, Esc quits.

## Scoring and the record

A sentence on its rung earns 2 points, one rung off earns 1, further off earns 0 (`pointsFor`): 8 a skill, 40 a game
(`MAX_SCORE`). No rank titles. The header's round marks: 6 or more of 8 is a good round, 3 to 5 is done, under 3 a
miss.

The record is the shared one (`GameShell.record`, one `localStorage` key, `games`): `games["climb-the-ladder"]` holds
`lastRole`, `lastScore`, `best` (`{ score, role, roleId, date }`), `played` and `clean`. The Know-your-role record of
the role (`saveRole`) gets every skill of the game as *met*, and a skill with all four sentences right as *known* and
as a ladder sorted.

## Data sources

All in `web/data/`, read through `ctx.Atlas` (`index()`, `product()`, `genericSkills()`); no postings are loaded.

| What | File · field | Notes |
|---|---|---|
| Atlas-written ladders | `graph.json` · `skills[].ladder` = `{associate, mid, senior, lead}` (strings) | Written in `pipeline/depth/`. The shared skills carry the same ladder in `graph_mba.json`; they count once, from `graph.json`. |
| Postings ladders | `graph_mba.json` · `skills[].ladder` = `{corporate\|bank\|consulting: {associate, mid, senior, lead}}` | Written by `pipeline.depth_publish`. A rung the postings do not support is absent; a ladder plays only with all four. |
| Build steps | `skills[].build` | A list of strings, or for a few MBA skills an object keyed by industry ladder (`buildSteps`). |
| Share for a role | `skills[].by_family[role]`, of the role's own set | A ladder is a candidate for a role when at least 10% of the role's postings ask for the skill (`MIN_SHARE`). |
| Grade names per industry | `graph_mba.json` · `ladders.<l>.levels` (associate, mid, senior); the lead rung and any gap from `RUNG_NAMES` | `RUNG_NAMES` is copied from `pipeline/depth_gen.py`; `web/data` has no copy. |
| Skill area | `clusters[skill.cluster].label` | Text only. |
| Generic skills | `Atlas.genericSkills()` | Left out of every draw: they say nothing about a role. |

### The pool and the draw

- A ladder is in the pool when it has all four rungs and no two neighbouring rungs are near-identical: Jaccard
  overlap on content words under 0.35 (`MAX_OVERLAP`).
- A role is playable when it is not small and has at least one candidate ladder.
- A game on a role is the role's most-asked candidate first, then four more drawn with the share as the weight, at
  most two postings ladders a game (`MAX_POSTINGS`), never two ladders of one skill; after the first, the skills run
  from the least to the most alike rungs. When a role has fewer than five candidates, the rest come from the ladders
  of every field (`anyCandidates`).
- Each ladder is shown as written: atlas-written rungs have no subject ("Owns the risk register…"), postings rungs
  start with "You".

### Counts

`README_COUNTS` in `web/games/climb-the-ladder.js` pins these; on a local address the game prints the pool it built
and warns in the console when the counts differ. When a data refresh moves them, update this table and the constant
together.

| Source | Ladders in the pool |
|---|---|
| Atlas-written | 64 |
| From postings, corporate | 11 |
| From postings, banks and investment firms | 4 |
| From postings, consulting firms | 1 |
| **From postings, total** | **16** |

The 16 postings ladders: corporate: operating_cadence, financial_statements, debt_capital_structure,
campaign_management, warehouse_fulfillment, rfx_bid_mgmt, employee_relations, succession_workforce_planning,
comp_design, regulator_exams, data_governance. Bank: special_projects, debt_capital_structure, ma_execution,
regulator_exams. Consulting: client_engagement. Two postings ladders have all four rungs and are left out as
near-identical: engagement_culture and earned_value_mgmt, both corporate.

## Edge cases

- No ladder qualifies for the role: the game says so and offers the picker.
- Fewer than five candidates for the role: ladders from other fields fill the game.
- Storage blocked: the game plays the same and remembers nothing.
- Leaving the route ends the game; there is no resume.

## Tests

The pure parts (`buildPool`, `roleCandidates`, `draw`, `drawForRole`, `shuffleOrder`, `score`, `verbChain`,
`verbNote`, `newWords`) touch no DOM and are exported for node. The game has no test file and no eval of its own;
the shared shell is covered by `tests/web/gameshell.test.mjs`.
