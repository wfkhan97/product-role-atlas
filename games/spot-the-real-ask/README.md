# Spot the real ask

Route: `#/play/spot-the-real-ask`. Code: `web/games/spot-the-real-ask.js` (`logic`: the lines, the deal and the
scoring, pure; then the screens). Data: `web/data/game_passages.json`, written by `pipeline/game_passages.py`, which
takes this file as its spec. Card: `web/data/games.json` ("Mark what a posting really asks for", group `read`, cover
`img/games/spot-the-real-ask.png`).

## The idea

A short excerpt from a real posting, one line at a time: real ask or filler? The atlas answers at once with how it
read the line. The fact it teaches: how to read a posting past the filler, the way the atlas does.

## Rules

- A run is three postings: one easy, one medium, one hard, of different roles and employers (`deal`), from the
  field chosen on the start screen ("All fields" or one field; the default is the profile's first field that has
  passages). Passages not seen lately come first.
- A **line** is one ask or filler chunk, shown inside its bullet with the phrase marked. Two answers: Real ask (1),
  Filler (2). "Other" chunks, the phrases the atlas has no rule for, are never asked about and show as plain text.
- The verdict comes in place: the skill and the share of the role's postings that ask for it, or the kind of filler
  and what the atlas makes of it. "3 of 7 asks found so far" is the meter.
- The whole posting, coloured (found, called filler, called an ask, let pass), ends each posting, with one fact
  about the top missed ask and "Say it on your resume": for up to three found asks (`SAY`), one evidence sentence
  showing how a posting says it.
- No clock, no rank titles. Keys: 1 real ask, 2 filler, Enter goes on, Esc quits. A coachmark on the first line of a
  first run.

## Scoring

Each chunk carries one label from the answer key: **ask**, **filler** or **other**.

- **Found**: an ask called a real ask. **Missed**: an ask called filler.
- **False alarm**: filler called a real ask. **Let pass**: filler called filler.

A posting's read weighs the two halves of the job equally (`readOf`):

    read = ½ · (found / asks) + ½ · (filler let pass / filler)

A read with no ask found is 0. Every passage has at least one ask and one filler chunk, so neither half divides by
zero. The run's read is the mean over its postings (`runRead`). The screen says the halves in plain words: "4 of 5
asks found", "2 of 3 filler lines let pass".

`node evals/game_spot_scoring.mjs` simulates five readers answering every line (4,000 runs each, seed 7) and checks
the rule's fixed points and the readers' order, which a data refresh must keep: perfect reads 1, a careful reader
above a keyword reader, calling every line an ask exactly 0.5, calling every line filler 0.

## The end screen

"12 of 17 asks found · 5 of 7 filler lines let pass", the change since last time and the best, the read as a
percentage in one takeaway, the three postings with the top missed ask of each and a link to each role.

## The record

`games["spot-the-real-ask"]` in the shared record (`GameShell.record`): `best` (`{ read, date }`), `lastRead`,
`runs` (the last five, each with the scoring rule's number, `RULE`), `seen` (the last 30 passage ids), `played`.
Each posting writes the Know-your-role record of its role: the posting as read, its asks as *met*, the found ones as
*known*. Nothing a player does leaves the browser.

## Data sources

The site ships no posting text but this file. `pipeline/game_passages.py` builds it from the raw postings and
commits it; the browser does no tagging.

### What the file holds

```json
{
  "generated": "2026-11-07", "n_jobs": 54792, "seed": 7,
  "roles": { "brand_manager": { "label": "Brand Manager", "group": "marketing", "set": "mba", "n_open": 512 } },
  "passages": [
    {
      "id": "Keurig Dr Pepper::1305714505445",
      "set": "mba", "role": "brand_manager", "group": "marketing", "difficulty": "medium",
      "company": "Keurig Dr Pepper",
      "title": "Summer 2027 Intern - Associate Brand Manager - MBA (Emeryville, CA)",
      "url": "https://app.eightfold.ai/careers/job/1305714505445",
      "section": "Requirements",
      "blocks": [
        { "kind": "list", "text": "…", "chunks": [ ["Currently enrolled in a two-year", "o"], [", ", null], ["full-time MBA program", "a", ["masters_mba"], 0.4009] ] },
        { "kind": "gap" },
        { "kind": "para", "text": "…", "chunks": [ ["We offer robust benefits to support your health and wellness as well as your personal and financial well-being.", "f", "benefits"] ] }
      ]
    }
  ]
}
```

A chunk is one array per phrase:

| Chunk | Meaning |
|---|---|
| `[text, "a", [skill ids, primary first], share]` | an ask; the share of the role's postings asking for the primary skill, absent when unknown |
| `[text, "f", kind]` | filler by the cleaner's rules; `kind` is `benefits`, `legal` or `about` |
| `[text, "f", "filler", phrase]` | filler by the phrase list |
| `[text, "f", "filler", phrase, skill id, share]` | the same, when the atlas counts the phrase as a skill |
| `[text, "o"]` | other: not on the atlas's list, neutral |
| `[text, null]` | a separator (`", "`, `"; "`, `" — "`, `"\n"` between list items) |

Each block carries its full `text`, and its chunks join back to it. Skill names come from
`web/data/taxonomy_mba.json` and `taxonomy.json`, which the game loads. The file stays under 1 MB (`BUDGET`) and
loads only on this route.

### How passages are sampled and kept short

For each role set (`mba`, then `product`):

1. Iterate `extract.postings(roleset)`: the same title rules, repost dedupe and registry. Keep postings whose
   processed row says US and open.
2. Work on the **raw** description, not `extract.clean()`: the cleaner deletes the boilerplate lines this game
   needs. Normalise whitespace. Skip a posting with mojibake, or with letters split by the scraper ("L earn").
3. Find a headed block: a short line matching the section heads (`HEAD_RE`: Requirements, Qualifications, with
   Basic, Minimum, Required, Preferred and the like before them, What you'll bring / do / need, About you, Who you
   are, What we're looking for). Take the next 4 to 6 lines (`BLOCK_LINES`); stop at the next head, at a line that
   looks like a heading, at a bare comma list, or at a line over 260 characters (`LINE_MAX`). Keep 300 to 650
   characters (`BLOCK_CHARS`). A duties block ("What you'll do") is read only as a hard passage.
4. For medium and hard passages, append one fragment from the same posting after a "…" gap: a line the boilerplate
   rules or the filler list match, cut to its first sentence, at most 200 characters (`FRAGMENT_MAX`).
5. Chunk, label, and keep the passage when it has 3 or more ask chunks (at least 2 outside the generic skills), at
   least 1 filler chunk, at most 25 chunks and at most 700 characters (`MAX_CHARS`).
6. Pick at most 12 per role (`MAX_PER_ROLE`), one per employer, with a seeded shuffle (seed 7) and an even split of
   difficulties where the pool allows; trim to the size budget from the roles with the most.
7. Drop any passage id listed in `pipeline/game_passages_deny.json`, a hand-kept veto list with a reason per id.
   Write a review sheet to `data/experiments/game_passages_review.md` (gitignored): every passage with its labels,
   for a person to read before a release.

### Difficulty

`difficulty()` in the builder:

- **Hard**: a duties block, a block of prose, filler mixed into an ask's line ("Self-starter with strong Excel
  skills"), half or more of the asks generic, more than 18 chunks or more than 5 asks. With a fragment it needs two
  filler chunks.
- **Easy**: no fragment, at most 5 asks, at most 2 filler chunks, at most 12 chunks.
- **Medium**: a fragment, at least 2 filler chunks, at most 18 chunks.
- Anything else is not kept.

### Chunking

1. Split at `, ; : — – ( )` and at sentence ends. Keep the punctuation as separator chunks.
2. Inside a piece, split again around a tagged or filler span when 3 or more untagged words sit on one side of it.
   Keep a leading preposition with the span ("in a cross-functional").
3. Merge a one-word piece into its neighbour unless that would put an ask and a filler span in one chunk.
4. Never cut through a tagged span. If a span crosses a punctuation split, merge the pieces. A pattern matches a
   word stem ("communicat"); a chunk grows to whole words.
5. A whole sentence the boilerplate rules match (benefits, EEO, pay range) is one filler chunk.

## The answer key

**Asks.** Every match of the role set's patterns (`extract.skills_for`), minus `yoe_*` skills, plus the
`years_required()` span from `YOE_RE` / `YOE_WORD_RE`, labelled as the `yoe_*` bucket extraction would give. A chunk
that overlaps a match is an ask chunk, unless filler wins (below). When one word tags two skills, the first id is
the primary and the only one named.

**Filler.** Two sources, in order:

1. Sentences that `extract.BOILER_RE` matches (benefits, EEO, pay, legal, privacy) or `ABOUT_RE` and the employer
   self-description rule: the lines the atlas deletes before tagging.
2. The phrase list `FILLER` in the builder, for stock phrases inside requirement lines that describe a temperament,
   not something a candidate can show: fast-paced, passion, dynamic environment or team, self-starter, team player,
   growth mindset, work ethic, wear many hats, can-do or positive attitude, hard-working, highly or self-motivated,
   high-energy, roll up your sleeves, go-getter, hit the ground running, enthusiasm, team-oriented, sense of humour,
   no task is too small, hustle.

Not filler: "attention to detail", "strong communication skills" and "ambiguity". The first two are asks a student
can show, and communication is a tagged skill; "ambiguity" is tagged as adaptability and stays an ask.

**Neutral.** A work-authorisation or sponsorship line is neither a skill nor filler for a student on a visa: it is
"other". So is everything else.

### Filler the atlas counts

Some filler phrases are skills in the atlas: `adaptability` matches "fast-paced", "dynamic environment" and "wear
many hats"; `ownership` matches "self-starter", "self-motivated" and "hustle"; `collaboration` matches "team
player". **Filler wins** for the listed phrases, and the verdict says so: the chunk carries the skill and its share,
and the line reads "The atlas counts it, as <skill>: N% of <role> postings use a phrase like it; it tells
you little." The share is the skill's, which counts all of its patterns, so the wording says "a phrase like".

### What the key gets wrong

The key is the taxonomy's patterns, so it has the taxonomy's misses: a real ask with no pattern shows as "other"
(neutral, never counted against the player), and a false positive would make a careful skip a "missed ask". The
review sheet is where a false positive is caught; the passage goes on the veto list. The taxonomy is not changed
for the game.

## Edge cases

- The data file does not load: the page a game not yet built shows.
- A field with too few passages for three difficulties: `deal` falls back to seen passages, then to any difficulty.
- Storage blocked: the game plays the same and remembers nothing.

## Evals and tests

- `node evals/game_passages.mjs`: the file itself (labels valid, every ask a skill of its set's taxonomy, chunks
  join back to the text, at most 700 characters, at most 12 a role, one employer once per role, under 1 MB, every
  role id known).
- `node evals/game_spot_scoring.mjs`: the scorer (above).
- `tests/web/spot-the-real-ask.test.mjs`: the lines, the deal and the scoring on small inline passages.
