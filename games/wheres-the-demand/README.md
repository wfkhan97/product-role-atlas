# Where's the demand

Route: `#/play/wheres-the-demand` (`?seed=<n>` deals a repeatable game). Code: `web/games/wheres-the-demand.js`
(`logic`: `entities`, `dealFields`, `dealRoles`, `scoreOrder`, `gapLine`, `takeaway`, pure; then the screens). Card:
`web/data/games.json` ("Guess where the open jobs are", group `jobs`, cover `img/games/wheres-the-demand.png`).

## The idea

Put fields, then roles, in order of open US postings. The fact it teaches: where the open jobs are this week, and
how far apart two fields or roles that sound alike can be.

## Rules

- A game is two rounds (`ROUNDS`) of five cards (`N`).
- **Round one: the fields.** Five fields, the player's own among them, shown shuffled. Most open postings at the
  top.
- **Round two: the roles.** The five largest roles of the player's field. A field with fewer than five is topped
  up with the largest roles of other fields; every card shows its field, and the round is then called "the roles".
- No two cards on a board have the same count, so "in place" means one thing.
- Place the cards by clicking them in order or pressing 1 to 5; Backspace takes the last one back; a placed card
  can be dragged to another position. Enter checks once all five are placed.
- No clock, no rank titles.

The field is the profile's first field that has a board, else the one chosen last time, else the largest. The start
screen offers every field as a chip. A coachmark on the first board of a first game.

## The reveal and the end

- **The reveal.** "3 of 5 in place"; the real order as the role list's own bars (`GameShell.ranked`), each card
  marked "in place" or "you had it 4th", with the date of the counts; one takeaway, the gap line (`takeaway`): the
  card the player put furthest from its place against the card that sits there ("You had Treasury Manager 2nd; it is
  5th. FP&A Manager has 6× the open postings of Treasury Manager: … against …, from … and … employers."). The why
  is the employer count for roles and the role count for fields. With everything in place, the top two cards. One
  link: the card of the takeaway.
- **The end.** "7 of 10 in place", the change since last time and the best, one takeaway (the open US postings and
  the roles counted, with the date), both rounds' orders, one link (Explore), "Play again" and "Change field".

## Scoring and the record

A card is in place when the player put it where the counts put it (`scoreOrder`): up to 5 a round, 10 a game.

`games["wheres-the-demand"]` in the shared record (`GameShell.record`): `best`, `lastScore`, `field`, `played`. Each
role on a round-two board gets one demand count seen in its Know-your-role record (`saveRole`, `demand: 1`).

## Data sources

`Atlas.index()` only: `graph_mba.json`. No role file and no product data is loaded.

| What | Field | Rule |
|---|---|---|
| Fields | `Atlas.index().groups` | The MBA fields with open postings; never Product (`entities`). A field's count is `nOpen`, its why the number of its roles. |
| Roles | `ix.M.roles[id]` (`label`, `n_open`, `n_companies`, `small`) | The roles of those fields that are not small and have open postings. Read from `ix.M.roles`, not `ix.roles`. |
| The date | `ix.M.meta.generated` | Shown on every reveal and on the end screen. |

The counts are open postings as of the last refresh, not live, and the date is always on screen. When the data is
more than 10 days old (`STALE_DAYS`) the start screen adds "The counts were last refreshed N days ago." Closed
postings stay in the atlas's skill shares but are never counted here.

## Edge cases

- A field with fewer than five playable roles: the board is topped up from other fields (above).
- Two cards with the same count: the later one is left off the board.
- The index does not load: an error screen with a way back.
- A second mount (a hash change) stops the first game.
- Storage blocked: the game plays the same and remembers nothing.

## Tests

`tests/web/wheres-the-demand.test.mjs`: the entities, the two deals, the scorer and the takeaway on the real
`web/data/` files. The game has no eval of its own.
