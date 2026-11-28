# Skill path

Route: `#/play/skill-path` (`?role=<id>` sets the target). Code: `web/games/skill-path.js`: `logic` (pure, loads in
node) and the screens; it also registers `window.SkillPath = { logic, tools }` for the route planner on Explore's map
(`SkillMap.planner` in `web/skillmap.js`), which shows the shortest route from a field to a role with the skills the
resume shows ticked, unscored. Card: `web/data/games.json` ("Hop from your field to a new role", group `links`, cover
`img/games/skill-path.png`).

## The idea

Get from where you are (a field, or a role you hold) to a role you want by hopping between linked skills. Two skills
are linked when postings ask for both. The fact it teaches: which skills link the player's field to the target role,
and which of them the player can already show.

## Rules

1. The route is set for the player: from the profile's field (else Marketing) to the role they came from (else
   Product Manager). "Change route" opens the form: a field or a role held, a target role, or a random pairing.
2. The round starts on one skill, the start's most distinctive (see Data). It ends on any of the target's **three
   arrival skills**, the three that most set the target apart. A card that ends the round carries a ★.
3. Each turn shows **up to four linked skills** not yet visited (`CHOICES`), as cards with the share of the target's
   postings that ask for each. Picking one is a hop. A hop is **good** when that share is 25% or more (`GOOD`).
4. The **hop budget** is the shortest route plus two (`MARGIN`). When it runs out the round ends where the player
   stands. No difficulty levels, no clock, no rank titles.
5. The skills most roles ask for (`Atlas.genericSkills()`) are not hops: they go everywhere, so they move the
   player nowhere.

Keys: 1 to 4 hop, Enter goes on, Esc quits. A coachmark on the first hop of a first game.

## A round, step by step

1. **Start.** One line ("From Marketing to Product Manager in N hops. You start on …") and Go; "Change route" behind
   it. Go waits for the product set to load.
2. **Play.** A strip of the hops so far and a row of up to four cards, strongest link first. When no linked skill is
   unvisited, "Step back" returns to the skill before; it costs a hop.
3. **End.** The measure ("Arrived in 4 hops · 2 of 4 good", or "2 hops short of Product Manager · 1 of 3 good"), the
   record line, one takeaway, the strip, the skill map drawn once with the route, the shortest route and the arrival
   skills on it, and beside it the route as a list to **tick the hops you can already show** (pre-ticked from the
   resume on file, as the fit page reads it) with **Build next**: the skill on the route the target asks for most
   that the player cannot show yet; else the arrival skill reached, or, out of hops, the arrival skill nearest to
   where the round stopped. One link (open the target role), "Play again" and "Change route".

## Scoring and the record

No points. A round's result is `{ arrived, used, hops, good, short }`. A pairing's best is ordered: arrived first,
then fewer hops (not arrived: fewer hops short), then more good hops, then the most recent; ending a round early
never ranks higher.

`games["skill-path"]` in the shared record (`GameShell.record`) holds `played`, `rounds` (the last 20,
`KEEP_ROUNDS`) and `best` (one row per pairing, each with the data's generated date; a best on older data is
replaced by the first round on newer data). The Know-your-role record of the target gets every skill on the route as
*met* and the ticked ones as *known*.

## Data sources

All read through `web/atlas.js` and `web/skillmap.js` (`SkillMap.board()`: the map's own positions and field
shares); the game adds no data file.

| What | From | Rule |
|---|---|---|
| The board | `graph_mba.json` `skills[]`, `edges[]` (`source`, `target`, `jaccard`) | `buildBoard`: no credentials (the cluster, the kind, `yoe_*`), no generic skills, an industry (`domain`) only where it defines an MBA role. A skill left with fewer than two links drops off, again until none is (`MIN_LINKS`), so the board has no dead end and is one connected piece. |
| Start skill, from a field | the map's field shares | The skill with the highest `w × min(4, w / mean over the fields)`, `w ≥ 0.05`, not `domain`, on the board (`START`). |
| Start skill, from a role | role shares | The role's first arrival skill. |
| Target share (the blue number) | MBA role: `skills[].by_family[<role>]` in `graph_mba.json`; product role: the same in `graph.json` | The number the role screen shows. An MBA-only skill has no share for a product role: the card says "not read". |
| Arrival skills | target shares, `Atlas.index().baseline` | The three skills with the highest `share × min(4, share / baseline)`, share ≥ 0.25, not `domain`, on the board (`ARRIVE`). |
| Shortest route | the board | Breadth-first from the three arrival skills, so `dist[s]` is the hops left from any skill; par is `dist[start]`. Of the routes with par hops, the one with the highest sum of target shares ("not read" counts 0), then of Jaccard. |
| Choices at a hop | the board, `dist` | Unvisited neighbours. First a neighbour one hop closer (the highest target share; if none is unvisited, the neighbour with the smallest `dist`), then the strongest links up to four. |
| Build steps | `skills[].build` | A list, or an object keyed by ladder shown when the target's ladder matches; else "Build steps for this skill are not written yet." |
| The random pool | every start × target | A shortest route of 2 to 6 hops (`POOL`), no small role. |

The numbers these rules give on today's data (the board's size, Product Manager's arrival skills, the example round
from Marketing, the pool's size, the pickable roles) are `EXPECT` in `evals/skill_path.mjs`. A data refresh moves
them: the eval prints the new values and fails until `EXPECT` is updated.

## Edge cases

- **Role ids.** The product families are `product.<family>` in `ix.roles` after `Atlas.product()`; the MBA
  Marketing field has its own `pmm`. Each id opens its own `#/role/<id>`.
- **"Not read"** skills count 0 when choosing between equal shortest routes, are left out of the route's fit and are
  never "build next".
- **Small roles** are never dealt at random; picked by hand they play.
- **Refused pairings** (`refusal`): a field start cannot target one of its own roles, a role cannot target itself, a
  start already on an arrival skill (par 0), and a pairing with no route.
- **Storage blocked:** the game plays the same and remembers nothing.

## Evals and tests

`node evals/skill_path.mjs`: the board, the example round, the random pool, that every pickable role has three
arrival skills, that no simulated player is left with no choice and no step back, and that a perfect player always
arrives. `tests/web/skill-path.test.mjs`: the logic on small inline boards.
