# pmm-nyc · the tracked example

**What is fictional:** the person. Priya Natarajan does not exist. Her background (three years of business development at
an unnamed B2B logistics-software reseller in Mumbai, the partner program, the 4,000-member WhatsApp community and its
weekly brief, the Johnson Cornell Tech MBA class of 2027, twelve hours a week) was invented for this
example, so the repository can be public and the tests have a map that is no real student's. `intake.md`,
`profile.md` and the page itself say so.

**What is not fictional:** the company (Agentio, New York), the posting ("Product Marketing Manager, Narrative",
published on Agentio's Ashby board on 2026-10-20 and quoted in `posting.md` as published), every source in
`research/` and on every card (each with its URL and the date it was read, 2026-10-26), the Spring 2027 Cornell Tech
roster the classes come from, and the job atlas the role's skills and the person's read come from (postings as of
2026-10-25).

This example is held to every rule in `pipeline/apprentice/check.mjs`, and `tests/web/apprentice.test.mjs` checks it
in CI. Rebuild it from the repo root with
`node pipeline/apprentice/ground.mjs pmm-nyc && node pipeline/apprentice/assemble.mjs pmm-nyc && node pipeline/apprentice/check.mjs pmm-nyc && node pipeline/apprentice/render.mjs pmm-nyc`.

The intake names a class of four marketing roles (`roles: pmm, marketing_manager, growth_manager, brand_manager`),
Product Marketing Manager first; `map.json` is version 2 and its class tree has 19 nodes (3 trunk, 6 shared, 10 own).
The build cards are the skill's, edited by hand; `assemble.mjs` wrote the tree, the read and the worlds from
`grounding.json`.
