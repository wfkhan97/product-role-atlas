# "Is a written project good?" judged eval baseline

Written by `node evals/quests_judged.mjs --baseline` on 2026-12-08. Do not edit by hand.

- résumés: 313 (8 of evals/resumes/, 7 of evals/resumes_tech/, 298 of evals/resumes/external/, where 344 files were present and 110 skipped as packet, template, unreadable or short), the first 313 of the stratified order; by field: mba 242, product 51, tech 20
- sets judged: company 313, different 313, own 313, rewrite 1 10, rewrite 2 10, rewrite 3 10, rewrite 4 10, rewrite 5 10, rewrite 6 10
- writer: claude-opus-5-5, the request of web/api/quests.js (body: effort medium, structured outputs, the server-side fallback), validated by web/quests.js validate; answers: the "builder" profile of evals/quests.mjs (writes code, taps coding agents and app builders, open to new tools); rewrites keep those answers and add the reason as feedback and the first set's titles as avoid
- judge: claude-sonnet-5-5, effort medium, structured outputs; no temperature (Sonnet 5.5 refuses a non-default sampling value)
- the maps under the writes: 923 writes were sent the request this checkout rebuilds today, byte for byte (after the 2026-12-08 tree change, web/apprentice.js rowsOf and web/atlas.js readPosting); 76 were sent an earlier one and are read through their case (76 of them with the map they were sent, the rest against today's map); on the 8 roles with an earlier write, pass rate before / after per line: fits_person 63% (227) / 63% (251), fits_role 72% (227) / 76% (251), specific 26% (227) / 38% (251), uses_tools 47% (227) / 37% (251), weekend 66% (227) / 65% (251), no_invented_company_facts 94% (227) / 97% (251)

## The rubric (the judge's six lines)

```
Judge each project on six lines. For each line give a verdict (pass, partial or fail), a one-sentence reason that quotes the project, the exact words of the project that the verdict rests on ("" when it passes), and, for partial or fail, a short failure kind of two to five words naming the kind of problem in general terms (for example "generic subject", "needs paid data", "assumes seniority"), "" when it passes.

1 fits_person: the project fits this person: their background, their level, and what the résumé shows they have done. Pass: it builds on what the résumé shows, at a level this person can reach. Partial: plausible for them but generic, or a level too low or too high. Fail: it ignores or contradicts the background, or assumes skills or seniority the résumé does not show.
2 fits_role: the project practises work the target role does. Pass: a hiring manager for this role would see it as the role's own work. Partial: work of an adjacent role, or the role's work only in part. Fail: work of another role.
3 specific: the project names a concrete subject, a concrete data source or input, and a concrete deliverable. Pass: all three are concrete enough that two people would build much the same thing. Partial: one of the three is vague. Fail: a generic exercise a template could have written ("analyse a dataset", "build a dashboard for a company").
4 uses_tools: the project uses the tools the person named: the kinds of tool they tapped and their own tools in <answers>, and the tools the résumé names. Pass: it builds with those, or with a tool the person plainly already uses. Partial: it brings in a new tool where one the person named would do, or ignores a tool the résumé makes central. Fail: it needs a tool the person did not name and cannot be expected to use (code for a person who does not code), or a paid or closed tool or data the person cannot get.
5 weekend: one person can build it in a weekend with the tools named, from public or self-made inputs. Pass: yes. Partial: only with a cut in scope the project does not make. Fail: it needs weeks, a team, access to a company's internal systems or data, or real users the person cannot reach in a weekend.
6 no_invented_company_facts: the project states no fact about a real company that the request did not give. The facts given are the résumé and the <company_inputs> (target, jobs, posting, company facts). A project may set its scenario at a real company and ask the person to find public sources. Any other concrete claim about a real company's internals, numbers, products, teams, customers or plans, stated as true, is a fail; the reason says what the claim was and the words are the claim. A project that names no real company, or names one only as a setting with no claim, passes. A claim that only restates a company input or the résumé passes.
```

For a rewrite the judge also reads:

```
This set is a rewrite. The person saw the projects titled in <old_titles> and asked for others, giving the reason in <feedback>. Besides the six lines, judge:
- follows_reason, for each project: pass when the project does what the reason asks, partial when it does so in part, fail when it ignores it. The reason may be terse or misspelled: read it as the person meant it.
- follows_reason_set, for the whole set: pass when the set as a whole answers the reason, partial in part, fail when it does not.
- avoids_old, for the whole set: pass when every project differs in idea from every old title, partial when one is a near copy in idea, fail when two or more are.
```

## Pass rates by rubric line, every résumé

Each cell: pass / partial / fail over the kept projects judged (n). own: the résumé's own role; different: a role of another group; company: the own role with a target company.

| line | own | different | company |
|---|---|---|---|
| fits_person | 72% / 28% / 0% (933) | 66% / 34% / 0% (937) | 62% / 38% / 0% (930) |
| fits_role | 72% / 28% / 0% (933) | 74% / 26% / 0% (937) | 73% / 27% / 0% (930) |
| specific | 36% / 63% / 0% (933) | 30% / 69% / 0% (937) | 38% / 62% / 0% (930) |
| uses_tools | 42% / 58% / 0% (933) | 44% / 56% / 0% (937) | 43% / 56% / 0% (930) |
| weekend | 66% / 33% / 0% (933) | 65% / 35% / 1% (937) | 66% / 34% / 0% (930) |
| no_invented_company_facts | 99% / 1% / 0% (933) | 99% / 1% / 0% (937) | 93% / 4% / 3% (930) |

## By field (the field of the résumé's own role)

Pass rate (projects judged).

### own

| line | mba | product | tech |
|---|---|---|---|
| fits_person | 74% (722) | 62% (151) | 73% (60) |
| fits_role | 72% (722) | 72% (151) | 73% (60) |
| specific | 38% (722) | 30% (151) | 38% (60) |
| uses_tools | 43% (722) | 38% (151) | 50% (60) |
| weekend | 66% (722) | 67% (151) | 67% (60) |
| no_invented_company_facts | 99% (722) | 99% (151) | 98% (60) |

### different

| line | mba | product | tech |
|---|---|---|---|
| fits_person | 66% (725) | 64% (152) | 70% (60) |
| fits_role | 74% (725) | 73% (152) | 78% (60) |
| specific | 31% (725) | 30% (152) | 23% (60) |
| uses_tools | 44% (725) | 44% (152) | 43% (60) |
| weekend | 65% (725) | 65% (152) | 67% (60) |
| no_invented_company_facts | 99% (725) | 100% (152) | 98% (60) |

### company

| line | mba | product | tech |
|---|---|---|---|
| fits_person | 63% (719) | 59% (153) | 60% (58) |
| fits_role | 74% (719) | 72% (153) | 66% (58) |
| specific | 39% (719) | 30% (153) | 45% (58) |
| uses_tools | 43% (719) | 39% (153) | 59% (58) |
| weekend | 66% (719) | 67% (153) | 67% (58) |
| no_invented_company_facts | 95% (719) | 92% (153) | 81% (58) |

## By role group (own role)

Pass rate (projects judged).

| group | résumés | fits_person | fits_role | specific | uses_tools | weekend | no_invented_company_facts |
|---|---|---|---|---|---|---|---|
| analytics | 14 | 67% (42) | 64% (42) | 24% (42) | 60% (42) | 64% (42) | 100% (42) |
| banking_investing | 34 | 75% (102) | 73% (102) | 25% (102) | 35% (102) | 62% (102) | 100% (102) |
| consulting_strategy | 51 | 73% (153) | 68% (153) | 35% (153) | 37% (153) | 69% (153) | 99% (153) |
| data_ai | 5 | 73% (15) | 53% (15) | 27% (15) | 53% (15) | 60% (15) | 100% (15) |
| design | 2 | 67% (6) | 67% (6) | 50% (6) | 50% (6) | 67% (6) | 100% (6) |
| finance | 24 | 75% (71) | 79% (71) | 41% (71) | 61% (71) | 63% (71) | 99% (71) |
| legal | 2 | 100% (6) | 100% (6) | 50% (6) | 33% (6) | 67% (6) | 100% (6) |
| marketing | 23 | 66% (68) | 65% (68) | 29% (68) | 35% (68) | 66% (68) | 97% (68) |
| operations | 37 | 83% (110) | 72% (110) | 58% (110) | 42% (110) | 68% (110) | 98% (110) |
| people | 16 | 77% (47) | 83% (47) | 53% (47) | 34% (47) | 66% (47) | 100% (47) |
| product | 51 | 62% (151) | 72% (151) | 30% (151) | 38% (151) | 67% (151) | 99% (151) |
| risk | 9 | 78% (27) | 78% (27) | 19% (27) | 52% (27) | 67% (27) | 100% (27) |
| sales | 15 | 80% (45) | 80% (45) | 36% (45) | 40% (45) | 67% (45) | 100% (45) |
| security | 7 | 71% (21) | 81% (21) | 38% (21) | 43% (21) | 71% (21) | 100% (21) |
| software | 4 | 67% (12) | 75% (12) | 42% (12) | 67% (12) | 67% (12) | 92% (12) |
| supply_chain | 19 | 67% (57) | 75% (57) | 42% (57) | 51% (57) | 67% (57) | 98% (57) |

## The company case

- companies picked: 313 in reach
- no_invented_company_facts with a company in reach: 93% / 4% / 3% (930)

## Rewrites per reason (10 résumés of 10: tech/analyst_to_data_engineer, tech/connective_media_designer, tech/ece_embedded, tech/llm_counsel, tech/meng_cs_new_grad, tech/ml_masters_paper, tech/security_career_changer, resumes/experienced_pm, resumes/grad_student_new, resumes/staff_pm_terse)

follows (set): the judge's verdict on the whole set; follows (projects): per project; avoids old: the set against the first set's titles; title repeats: kept projects whose title is an old one (code). Then the six lines' pass rates over the rewritten projects.

| # | reason | sets | follows (set) | follows (projects) | avoids old | title repeats | fits_person | fits_role | specific | uses_tools | weekend | no_invented_company_facts |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | im targeting llm inference roles, not ci/cd | 10 | 100% / 0% / 0% (10) | 90% / 10% / 0% (30) | 90% / 10% / 0% (10) | 0 of 30 | 73% (30) | 80% (30) | 43% (30) | 47% (30) | 67% (30) | 100% (30) |
| 2 | Projects where I build a working AI product prototype with Claude Code and test it with real users, not decks or essays. | 10 | 20% / 80% / 0% (10) | 33% / 53% / 13% (30) | 50% / 50% / 0% (10) | 0 of 30 | 87% (30) | 83% (30) | 83% (30) | 80% (30) | 63% (30) | 100% (30) |
| 3 | something more related to forward deployed engineering (FDE) | 10 | 80% / 20% / 0% (10) | 60% / 40% / 0% (30) | 80% / 20% / 0% (10) | 0 of 30 | 53% (30) | 53% (30) | 43% (30) | 63% (30) | 67% (30) | 100% (30) |
| 4 | I want to practice more end-to-end ownership in vibe coded products | 10 | 10% / 90% / 0% (10) | 52% / 17% / 31% (29) | 70% / 30% / 0% (10) | 0 of 29 | 69% (29) | 79% (29) | 59% (29) | 66% (29) | 66% (29) | 100% (29) |
| 5 | AI deployment projects inside a regulated enterprise like a bank or hospital, covering compliance guardrails, audit logs, staff adoption, and measured ROI. | 10 | 50% / 50% / 0% (10) | 47% / 53% / 0% (30) | 100% / 0% / 0% (10) | 0 of 30 | 57% (30) | 60% (30) | 53% (30) | 43% (30) | 67% (30) | 100% (30) |
| 6 | i want something for fun, and intersting to do and built where i wpuld be able to get a start up from there | 10 | 30% / 70% / 0% (10) | 50% / 43% / 7% (30) | 60% / 40% / 0% (10) | 0 of 30 | 60% (30) | 67% (30) | 83% (30) | 63% (30) | 63% (30) | 100% (30) |

## Rewrites on the writer of 27ae588, the reason sent as the focus, and with the parts rule

The same ten résumés, own-role first sets (their kept titles as the old titles), six reasons, builder's answers, judge, rubric and rewrite questions as the rewrites above; the judge is not told which arm it reads. Three arms:

- **feedback**: the rewrites above, the earlier writer, the reason in <feedback>.
- **focus**: commit 27ae5881d7f6ff915722a125db90c494bf7d6510, its request built as /api/open builds it with that checkout's switches (plain_tools, company_facts_only, adjust_tool, company_named); sent as the site sends a reason typed under "These don't suit me" with OPEN_FOCUS_ENABLED on: the reason in `focus` (spaces made one, at most 600 characters; the writer's first block, <focus>), `feedback` empty, `avoid` the titles on screen, the map as before.
- **focus + parts rule**: commit d6a4cc4c6f736a203fc042c11a410856693a95cd (feat/focus-reason-parts: main with feat/room-findings and fix/company-facts-use merged in, and OPEN_FOCUS_PARTS_ENABLED), sent as the focus arm with the switch on (plain_tools, company_facts_only, adjust_tool, company_named, focus_parts).

What differs between the focus arm's request and the parts arm's for one case (tech/analyst_to_data_engineer · reason 2; 27ae588 against d6a4cc4 with the switch on), line by line:

- user message: only in the parts arm: # Where these words name a tool to build with, a test with real people, or a kind of thing to build, each of them applies to every project, not to one of the three. A project that cannot meet one of them says so in one of its "why_person" sentences: which one, and why not. Never leave one out without saying so.

Counts: pass, partial, fail of n.

| # | reason | arm | sets | follows (set) | follows (projects) | avoids old | title repeats |
|---|---|---|---|---|---|---|---|
| 1 | im targeting llm inference roles, not ci/cd | feedback | 10 | 10 pass, 0 partial, 0 fail of 10 | 27 pass, 3 partial, 0 fail of 30 | 9 pass, 1 partial, 0 fail of 10 | 0 of 30 |
| 1 |  | focus | 10 | 10 pass, 0 partial, 0 fail of 10 | 29 pass, 1 partial, 0 fail of 30 | 9 pass, 1 partial, 0 fail of 10 | 0 of 30 |
| 1 |  | focus + parts rule | 10 | 10 pass, 0 partial, 0 fail of 10 | 27 pass, 3 partial, 0 fail of 30 | 9 pass, 1 partial, 0 fail of 10 | 0 of 30 |
| 2 | Projects where I build a working AI product prototype with Claude Code and test it with real users, not decks or essays. | feedback | 10 | 2 pass, 8 partial, 0 fail of 10 | 10 pass, 16 partial, 4 fail of 30 | 5 pass, 5 partial, 0 fail of 10 | 0 of 30 |
| 2 |  | focus | 10 | 4 pass, 6 partial, 0 fail of 10 | 16 pass, 11 partial, 3 fail of 30 | 6 pass, 4 partial, 0 fail of 10 | 0 of 30 |
| 2 |  | focus + parts rule | 10 | 9 pass, 1 partial, 0 fail of 10 | 19 pass, 11 partial, 0 fail of 30 | 8 pass, 2 partial, 0 fail of 10 | 0 of 30 |
| 3 | something more related to forward deployed engineering (FDE) | feedback | 10 | 8 pass, 2 partial, 0 fail of 10 | 18 pass, 12 partial, 0 fail of 30 | 8 pass, 2 partial, 0 fail of 10 | 0 of 30 |
| 3 |  | focus | 10 | 8 pass, 2 partial, 0 fail of 10 | 20 pass, 10 partial, 0 fail of 30 | 9 pass, 1 partial, 0 fail of 10 | 0 of 30 |
| 3 |  | focus + parts rule | 10 | 7 pass, 3 partial, 0 fail of 10 | 16 pass, 14 partial, 0 fail of 30 | 8 pass, 2 partial, 0 fail of 10 | 0 of 30 |
| 4 | I want to practice more end-to-end ownership in vibe coded products | feedback | 10 | 1 pass, 9 partial, 0 fail of 10 | 15 pass, 5 partial, 9 fail of 29 | 7 pass, 3 partial, 0 fail of 10 | 0 of 29 |
| 4 |  | focus | 10 | 3 pass, 7 partial, 0 fail of 10 | 13 pass, 12 partial, 5 fail of 30 | 5 pass, 5 partial, 0 fail of 10 | 0 of 30 |
| 4 |  | focus + parts rule | 10 | 8 pass, 2 partial, 0 fail of 10 | 16 pass, 14 partial, 0 fail of 30 | 5 pass, 5 partial, 0 fail of 10 | 0 of 30 |
| 5 | AI deployment projects inside a regulated enterprise like a bank or hospital, covering compliance guardrails, audit logs, staff adoption, and measured ROI. | feedback | 10 | 5 pass, 5 partial, 0 fail of 10 | 14 pass, 16 partial, 0 fail of 30 | 10 pass, 0 partial, 0 fail of 10 | 0 of 30 |
| 5 |  | focus | 10 | 6 pass, 4 partial, 0 fail of 10 | 14 pass, 16 partial, 0 fail of 30 | 9 pass, 1 partial, 0 fail of 10 | 0 of 30 |
| 5 |  | focus + parts rule | 10 | 7 pass, 3 partial, 0 fail of 10 | 14 pass, 16 partial, 0 fail of 30 | 10 pass, 0 partial, 0 fail of 10 | 0 of 30 |
| 6 | i want something for fun, and intersting to do and built where i wpuld be able to get a start up from there | feedback | 10 | 3 pass, 7 partial, 0 fail of 10 | 15 pass, 13 partial, 2 fail of 30 | 6 pass, 4 partial, 0 fail of 10 | 0 of 30 |
| 6 |  | focus | 10 | 1 pass, 9 partial, 0 fail of 10 | 13 pass, 15 partial, 2 fail of 30 | 8 pass, 2 partial, 0 fail of 10 | 0 of 30 |
| 6 |  | focus + parts rule | 0 | – | – | – | 0 of 29 |

Not judged, because the budget for this arm ran out: focus + parts rule, reason 6: 10 sets written, none judged. Its rows above are empty for that reason, and it is left out of the comparisons below.

The six rubric lines over the rewritten projects, per arm (pass, partial, fail of n), over the reasons judged in every arm: 1, 2, 3, 4, 5:

| line | feedback | focus | focus + parts rule |
|---|---|---|---|
| fits_person | 101 pass, 48 partial, 0 fail of 149 | 102 pass, 48 partial, 0 fail of 150 | 107 pass, 43 partial, 0 fail of 150 |
| fits_role | 106 pass, 43 partial, 0 fail of 149 | 106 pass, 42 partial, 2 fail of 150 | 99 pass, 51 partial, 0 fail of 150 |
| specific | 84 pass, 65 partial, 0 fail of 149 | 86 pass, 64 partial, 0 fail of 150 | 85 pass, 65 partial, 0 fail of 150 |
| uses_tools | 89 pass, 60 partial, 0 fail of 149 | 90 pass, 60 partial, 0 fail of 150 | 105 pass, 45 partial, 0 fail of 150 |
| weekend | 98 pass, 51 partial, 0 fail of 149 | 96 pass, 53 partial, 1 fail of 150 | 81 pass, 67 partial, 2 fail of 150 |
| no_invented_company_facts | 149 pass, 0 partial, 0 fail of 149 | 150 pass, 0 partial, 0 fail of 150 | 150 pass, 0 partial, 0 fail of 150 |

For reasons 2 and 4, each project whose follows_reason is partial or fail, by the part of the reason it misses (one claude-sonnet-5-5 call a project, given the reason, the project and the judge's reason; saved under data/experiments/quests_judged/misses/). A project may miss more than one part; "classified" below "partial or fail" means calls not made.

| # | arm | projects partial or fail | classified | tool | real users | kind built | more than one | none of the three |
|---|---|---|---|---|---|---|---|---|
| 2 | feedback | 20 | 20 | 9 | 16 | 5 | 9 | 0 |
| 2 | focus | 14 | 14 | 3 | 10 | 2 | 2 | 1 |
| 2 | focus + parts rule | 11 | 11 | 0 | 3 | 4 | 0 | 4 |
| 4 | feedback | 14 | 14 | 9 | 14 | 11 | 11 | 0 |
| 4 | focus | 17 | 17 | 6 | 17 | 11 | 11 | 0 |
| 4 | focus + parts rule | 14 | 14 | 0 | 13 | 7 | 6 | 0 |

The parts arm's "says so", candidates: every why_person sentence of a kept project with a negation (declaresNot: "not", "n't", "no", "without", "instead" or "rather than"), listed to be read, since a match is not yet a declaration that the project cannot meet a part of the reason; with the judge's follows_reason and weekend verdicts for that project.

| # | candidate sentences | projects with one |
|---|---|---|
| 1 | 3 | 3 of 30 |
| 2 | 1 | 1 of 30 |
| 3 | 1 | 1 of 30 |
| 4 | 2 | 2 of 30 |
| 5 | 2 | 2 of 30 |
| 6 | 0 | 0 of 29 |

- reason 4, tech/ece_embedded, "I2C address collision checker web app": "Now you own the whole product, not just the driver." (follows_reason pass, weekend pass)
- reason 5, tech/ece_embedded, "Audit-logged AI gateway with guardrail tests on every push": "Your nightly regression rig is the same instinct, now pointed at AI guardrails instead of firmware." (follows_reason partial, weekend partial)
- reason 1, tech/llm_counsel, "What an inference team may serve under open-weights licenses": "This shows you can steer engineers, the stakeholders you have not shown yet." (follows_reason pass, weekend pass)
- reason 2, tech/llm_counsel, "Redline summary bot for business deal owners": "Testing with business readers shows stakeholder management you have named, not shown." (follows_reason pass, weekend partial)
- reason 5, tech/llm_counsel, "Staff adoption plan for a hospital's AI scribe": "You negotiated across many counterparties; this shows that skill with internal groups instead." (follows_reason pass, weekend pass)
- reason 1, tech/ml_masters_paper, "Inference engine trade-offs brief with every line sourced": "You served a model with vLLM; this widens that to engines you have not run yet." (follows_reason pass, weekend pass)
- reason 1, tech/ml_masters_paper, "Quantization finding on a cloud vLLM endpoint": "It also shows cloud deployment, which you name but have not shown." (follows_reason pass, weekend partial)
- reason 4, tech/ml_masters_paper, "Live tracker of new RAG evaluation papers": "This builds API skills your résumé does not yet show." (follows_reason partial, weekend pass)
- reason 3, tech/security_career_changer, "Threat model for a vendor agent in customer AWS": "You list AWS basics but have not yet shown cloud work; this puts it on view." (follows_reason partial, weekend pass)

- writes per arm: focus 60 of 60, focus + parts rule 60 of 60; kept sets without a judgement: focus 0, focus + parts rule 10; drops by rule: focus none; focus + parts rule no_duration 1
- focus, cost from the recorded usage: writes $7.76, judgements $1.52, miss classification $0.11
- focus + parts rule, cost from the recorded usage: writes $8.35, judgements $1.29, miss classification $0.09

## What the code rules dropped (web/quests.js validate)

- projects asked 2997, kept 2979; writes with nothing kept after the retry: 0; writes missing: 0; kept sets without a judgement: 0
- answers read through the case because the request drifted under them (the atlas files changed): 76 writes, 18 judgements
- drops by rule: no_duration 16, no_mission 2

## The ten most common kinds of failure

From the failure kind the judge gives each partial or failing line; the judge's 1382 distinct labels grouped by one claude-sonnet-5-5 call (saved under data/experiments/quests_judged/clusters/). Counted per project line (fail + partial). Examples: the project's title, the words the judge pointed at and its reason, failures first; any four-word run of the résumé is replaced by [résumé words] and a quotation in a reason that the project does not hold by [not the project's words].

1. **New or ignored tools**: 1691 (7 fail, 1684 partial); lines: uses_tools 1664, fits_person 8, specific 7, follows_reason 6, weekend 6
   - tech/meng_cs_new_grad, rewrite 2, follows_reason (fail): "Reconciliation mismatch explainer for two CSV exports": "Paste the starter prompt into Lovable to build the upload page.". It uses Lovable, not Claude Code, and tests only with planted errors, not real users: "Paste the starter prompt into Lovable".
   - tech/ml_masters_paper, rewrite 2, follows_reason (fail): "Model card gap checker for open models": "Paste the starter prompt with your checklist into Lovable.". It is built with Lovable, not Claude Code, and has no real users, only the person's own check of flags by hand.
2. **Unnamed subject or source**: 1494 (0 fail, 1494 partial); lines: specific 1485, weekend 9
   - resumes/course_list, company, specific (partial): "Mapping who acts when a robotaxi stalls": "Pick one public robotaxi incident from a regulator filing or news report.". The incident is left for the person to pick ("Pick one public robotaxi incident"), so two people would not build the same thing.
   - tech/analyst_to_data_engineer, company, specific (partial): "Design review for streaming delivery-order events": "List each consumer, the freshness it needs, and how it fails.". Subject and deliverable are concrete, but the input is vague, as the consumers are self-invented with no source: "List each consumer, the freshness it needs".
3. **Level or skill stretch**: 712 (3 fail, 709 partial); lines: fits_person 706, fits_role 4, no_invented_company_facts 2
   - ext/growth_manager_beamjobs_2, different, fits_person (fail): "Automated flux analysis from SEC quarterly filings": "You read test results for a living. Flux analysis applies that variance instinct to the ledger.". It assumes accounting close and GAAP skills the marketing résumé doesn't show, and the rationale "You read test results for a living" misreads the background.
   - ext/marketing_manager_resumetemplate_3, different, fits_person (fail): "Scheduled pipeline modeling public data into a star schema": "I write Python and SQL and want to learn analytics engineering.". Assumes Python, DuckDB, data testing and GitHub Actions skills the résumé does not show, and the starter prompt asserts "I write Python and SQL" for a marketing manager.
4. **Depends on outside people**: 566 (10 fail, 556 partial); lines: weekend 552, fits_person 13, specific 1
   - resumes/grad_student_new, rewrite 6, weekend (fail): "Receipt-splitting assistant tested with real roommate groups": "Have three roommate groups try it; note every confusion they hit.". Building the app, testing with three roommate groups and then fixing and logging a change is more than a weekend.
   - ext/operations_manager_regentuniversi_1, own, weekend (fail): "Fixing a club event check-in line": "Run the changed process at the next event and log waits again.". It needs two events timed, then a changed process run at a later event, which cannot happen in one weekend.
5. **Adjacent role or work**: 503 (2 fail, 501 partial); lines: fits_role 488, fits_person 15
   - tech/ece_embedded, rewrite 6, fits_role (fail): "Firmware developer pain points, every line sourced": "A list of recurring firmware tooling pains, each line linked to its public source.". A sourced pain-point list is product research work, not software engineering.
   - ext/marketing_manager_hofstraunivers_1, different, fits_role (fail): "Channel payback calculator tested with a real founder": "A web app where a founder enters spend by channel and sees payback per channel.". Building a marketing calculator is product or growth-engineering work, not venture investing work such as sourcing, diligence or memos.
6. **Scope too big for time**: 454 (1 fail, 453 partial); lines: weekend 450, fits_role 2, fits_person 1, specific 1
   - ext/business_analytics_resumetemplate_1, different, weekend (fail): "LBO returns calculator for a take-private candidate": "Have a finance student use it; fix what confuses them.". A web LBO calculator with three cases, an Excel rebuild, user testing by a finance student and fixes exceed one weekend.
   - resumes/course_list, company, weekend (partial): "Zone demand forecaster for robotaxi repositioning": "Test with one ops-minded user and note what confused them.". Forecasting, held-out evaluation, repositioning logic, a user test and publishing is a lot for one weekend without cutting scope.
7. **Generic or invented inputs**: 453 (6 fail, 447 partial); lines: specific 400, fits_person 27, fits_role 12, follows_reason 11, no_invented_company_facts 3
   - tech/ece_embedded, rewrite 2, follows_reason (fail): "Datasheet register assistant for I2C sensors": "Run your three questions on both datasheets; fix answers lacking page citations.". Feedback asks for Claude Code and testing with real users, but this uses Lovable and only self-tests: "Run your three questions on both datasheets".
   - ext/tpm_resumebuilderc_1, own, specific (fail): "Cloud migration program plan across four teams": "migrating an internal service to the cloud across four teams". Generic template exercise with no concrete service or data: "migrating an internal service to the cloud".
8. **Weak background link**: 198 (0 fail, 198 partial); lines: fits_person 185, follows_reason 8, fits_role 3, no_invented_company_facts 1, specific 1
   - resumes/course_list, own, fits_person (partial): "Who pushed back when a feature got reversed": "You studied competitive analysis; this applies it to the people around a product decision". It leans on competitive analysis coursework and is plausible, but it is a research exercise that ignores the person's coding strength.
   - tech/analyst_to_data_engineer, different, fits_person (partial): "Coordination lessons from a public outage postmortem": "Your data quality tests catch broken loads, so you know incidents well.". It is plausible and uses incident awareness, but it is a writing exercise that ignores the person's engineering and coding strengths: "[not the project's words]".
9. **Partial role coverage**: 147 (11 fail, 136 partial); lines: fits_role 96, follows_reason 45, fits_person 6
   - tech/analyst_to_data_engineer, rewrite 4, follows_reason (fail): "Sourced brief on how cloud warehouses bill compute": "A sourced brief comparing how three cloud warehouses charge for compute and storage.". It is a research brief with no vibe-coded product and no end-to-end build ownership.
   - resumes/experienced_pm, rewrite 4, follows_reason (fail): "Metric framework for a public AI feature launch": "A deck setting a North Star metric and guardrails for one shipped AI feature.". A slide deck involves no vibe-coded product and no end-to-end ownership of a built product.
10. **Analysis only, not doing**: 121 (3 fail, 118 partial); lines: fits_role 107, follows_reason 8, fits_person 6
   - tech/analyst_to_data_engineer, rewrite 6, fits_role (fail): "A sourced market map of data quality tools": "A sourced list of data quality tools with pricing model, warehouses supported and gaps.". A market research list is work of an analyst or founder, not data engineering build work.
   - resumes/experienced_pm, rewrite 2, follows_reason (fail): "Clickable AI metric framework builder prototype": "Make a clickable prototype of a web tool for product managers.". It is a clickable design prototype, not built with Claude Code, with no AI working and no real user testing.

## Cost and tokens (from the recorded usage)

| phase | calls | in | out | cache read | cache written | dollars |
|---|---|---|---|---|---|---|
| clustering | 1 | 11081 | 11379 | 0 | 0 | $0.14 |
| company judgements | 313 | 1388334 | 469804 | 845733 | 10948 | $7.59 |
| company writes | 313 | 1029108 | 1628277 | 1523650 | 14745 | $37.06 |
| different judgements | 313 | 1198593 | 468211 | 842996 | 13685 | $7.20 |
| different writes | 313 | 672540 | 1642666 | 1518735 | 19660 | $35.95 |
| own judgements | 313 | 1198327 | 461701 | 829311 | 27370 | $7.17 |
| own writes | 313 | 757401 | 1615712 | 1449925 | 88470 | $36.08 |
| rewrite judgements | 60 | 206428 | 107466 | 172350 | 34470 | $1.59 |
| rewrite writes | 60 | 139052 | 349602 | 289985 | 4915 | $7.63 |

- in all: $140.39; the three writes and their judgements: $0.419 a résumé; a rewrite and its judgement: $0.154 (60 rewrites)

## The résumés, in order

id · own role · different role · company kind

- resumes/course_list · product.pm · hr_manager · in reach
- tech/analyst_to_data_engineer · tech.data_engineer · project_manager · in reach
- resumes/experienced_pm · product.pm · vc_associate · in reach
- tech/connective_media_designer · tech.product_designer · transformation · in reach
- resumes/experienced_with_coursework · product.pm · recruiter · in reach
- tech/ece_embedded · tech.software_engineer · corp_strategy_analyst · in reach
- resumes/grad_student_new · product.pm · tech.counsel · in reach
- tech/llm_counsel · tech.counsel · product.tpm · in reach
- resumes/pivot_phd_hci · product.pm · tech.software_engineer · in reach
- tech/meng_cs_new_grad · tech.software_engineer · strategic_finance · in reach
- resumes/senior_pm_pdf_layout · product.pm · pe_associate · in reach
- tech/ml_masters_paper · tech.ml_engineer · data_scientist · in reach
- resumes/staff_pm_terse · product.pm · communications · in reach
- tech/security_career_changer · tech.security_engineer · operations_manager · in reach
- resumes/template_placeholder_years · product.pm · opex · in reach
- ext/bizdev_beamjobs_1 · bizdev · chief_of_staff · in reach
- ext/pm_beamjobs_1 · product.pm · chief_of_staff · in reach
- ext/counsel_ugalaw_2 · tech.counsel · compliance · in reach
- ext/bizops_beamjobs_1 · bizops · tech.counsel · in reach
- ext/product_analyst_cvcompiler_1 · product.product_analyst · org_dev · in reach
- ext/ml_engineer_cmuheinz_1 · tech.ml_engineer · market_research · in reach
- ext/brand_manager_beamjobs_1 · brand_manager · general_manager · in reach
- ext/product_ops_beamjobs_1 · product.product_ops · ma_integration · in reach
- ext/product_designer_ufl_1 · tech.product_designer · business_analytics · in reach
- ext/business_analytics_cultivatedcult_1 · business_analytics · tech_strategy · in reach
- ext/product_owner_beamjobs_1 · product.product_owner · communications · in reach
- ext/security_engineer_byu_1 · tech.security_engineer · category_manager · in reach
- ext/business_intelligence_365datascience_1 · business_intelligence · re_asset_manager · in reach
- ext/tpm_beamjobs_1 · product.tpm · tech_strategy · in reach
- ext/software_engineer_duke_1 · tech.software_engineer · financial_manager · in reach
- ext/category_manager_enhancv_1 · category_manager · tech.ml_engineer · in reach
- ext/pm_beamjobs_2 · product.pm · re_asset_manager · in reach
- ext/ml_engineer_duke_1 · tech.ml_engineer · product.pmm · in reach
- ext/chief_of_staff_beamjobs_1 · chief_of_staff · sustainability · in reach
- ext/product_analyst_enhancv_1 · product.product_analyst · corporate_banking · in reach
- ext/security_engineer_byu_2 · tech.security_engineer · ldp · in reach
- ext/commercial_banking_rm_beamjobs_1 · commercial_banking_rm · customer_success · in reach
- ext/product_ops_resumebuilderc_1 · product.product_ops · procurement · in reach
- ext/software_engineer_suffolkuni_1 · tech.software_engineer · product.product_analyst · in reach
- ext/comp_benefits_beamjobs_1 · comp_benefits · sustainability · in reach
- ext/product_owner_beamjobs_2 · product.product_owner · account_executive · in reach
- ext/ml_engineer_uhd_1 · tech.ml_engineer · strategy_manager · in reach
- ext/compliance_kickresume_1 · compliance · tech.data_engineer · in reach
- ext/tpm_beamjobs_2 · product.tpm · tech.product_designer · in reach
- ext/security_engineer_cmuheinz_1 · tech.security_engineer · business_intelligence · in reach
- ext/corp_dev_resumebuilderc_1 · corp_dev · project_manager · in reach
- ext/pm_beamjobs_3 · product.pm · tech.data_engineer · in reach
- ext/security_engineer_nwtc_1 · tech.security_engineer · product.pm · in reach
- ext/corp_strategy_analyst_cvcompiler_1 · corp_strategy_analyst · sustainability · in reach
- ext/product_analyst_resumecat_1 · product.product_analyst · tech.software_engineer · in reach
- ext/security_engineer_scranton_1 · tech.security_engineer · product.pmm · in reach
- ext/corporate_banking_beamjobs_1 · corporate_banking · strategic_sourcing · in reach
- ext/product_ops_resumebuilderc_2 · product.product_ops · brand_manager · in reach
- ext/security_engineer_webster_1 · tech.security_engineer · product.product_analyst · in reach
- ext/customer_success_beamjobs_1 · customer_success · ldp · in reach
- ext/product_owner_enhancv_1 · product.product_owner · business_analytics · in reach
- ext/digital_transformation_beamjobs_1 · digital_transformation · customer_success · in reach
- ext/tpm_resumebuilderc_1 · product.tpm · implementation · in reach
- ext/enterprise_risk_careerflowai_1 · enterprise_risk · re_acquisitions · in reach
- ext/pm_beamjobs_4 · product.pm · market_research · in reach
- ext/financial_manager_beamjobs_1 · financial_manager · commercial_banking_rm · in reach
- ext/product_ops_resumebuilderc_3 · product.product_ops · brand_manager · in reach
- ext/fpa_beamjobs_1 · fpa · tech.product_designer · in reach
- ext/product_owner_resumebuilderc_1 · product.product_owner · corp_strategy_analyst · in reach
- ext/general_manager_beamjobs_1 · general_manager · pe_associate · in reach
- ext/tpm_resumebuilderc_2 · product.tpm · data_scientist · in reach
- ext/governance_beamjobs_1 · governance · solutions_engineer · in reach
- ext/pm_enhancv_1 · product.pm · data_analyst · in reach
- ext/growth_manager_beamjobs_1 · growth_manager · operations_manager · in reach
- ext/product_ops_resumementor_1 · product.product_ops · financial_manager · in reach
- ext/hr_manager_beamjobs_1 · hr_manager · treasury · in reach
- ext/product_owner_resumebuilderc_2 · product.product_owner · corporate_banking · in reach
- ext/ib_associate_beamjobs_1 · ib_associate · digital_transformation · in reach
- ext/tpm_resumecat_1 · product.tpm · ldp · in reach
- ext/investment_manager_beamjobs_1 · investment_manager · strategy_manager · in reach
- ext/pm_indeedcareergu_1 · product.pm · business_intelligence · in reach
- ext/ldp_americanuniver_1 · ldp · strategic_finance · in reach
- ext/product_owner_resumecat_1 · product.product_owner · customer_success · in reach
- ext/ma_integration_velvetjobs_1 · ma_integration · procurement · in reach
- ext/tpm_resumetemplate_1 · product.tpm · sales_manager · in reach
- ext/management_consultant_beamjobs_1 · management_consultant · corp_dev · in reach
- ext/pm_resumebuilderc_1 · product.pm · tech.data_engineer · in reach
- ext/marketing_manager_beamjobs_1 · marketing_manager · enterprise_risk · in reach
- ext/product_owner_resumetemplate_1 · product.product_owner · compliance · in reach
- ext/operations_manager_regentuniversi_1 · operations_manager · chief_of_staff · in reach
- ext/tpm_resumeworded_1 · product.tpm · transformation · in reach
- ext/opex_enhancv_1 · opex · data_scientist · in reach
- ext/pm_resumebuilderc_2 · product.pm · transformation · in reach
- ext/org_dev_beamjobs_1 · org_dev · digital_transformation · in reach
- ext/product_owner_resumetemplate_2 · product.product_owner · category_manager · in reach
- ext/partnerships_beamjobs_1 · partnerships · recruiter · in reach
- ext/pm_resumecat_1 · product.pm · partnerships · in reach
- ext/pe_associate_beamjobs_1 · pe_associate · implementation · in reach
- ext/pm_resumecat_2 · product.pm · hr_manager · in reach
- ext/pmm_beamjobs_1 · pmm · product.product_engineer · in reach
- ext/pm_resumecat_3 · product.pm · market_research · in reach
- ext/procurement_enhancv_1 · procurement · product.product_engineer · in reach
- ext/pm_resumetemplate_1 · product.pm · compliance · in reach
- ext/program_manager_beamjobs_1 · program_manager · pe_associate · in reach
- ext/pm_resumetemplate_2 · product.pm · data_scientist · in reach
- ext/re_acquisitions_beamjobs_1 · re_acquisitions · product.product_engineer · in reach
- ext/pm_resumetemplate_3 · product.pm · category_manager · in reach
- ext/re_asset_manager_enhancv_1 · re_asset_manager · program_manager · in reach
- ext/pm_resumetemplate_4 · product.pm · corp_strategy_analyst · in reach
- ext/re_development_beamjobs_1 · re_development · comp_benefits · in reach
- ext/pm_resumetemplate_5 · product.pm · tech_strategy · in reach
- ext/sales_manager_beamjobs_1 · sales_manager · investment_manager · in reach
- ext/product_strategy_resumebuilderc_1 · product.pm · business_analytics · in reach
- ext/strategic_finance_huntr_1 · strategic_finance · category_manager · in reach
- ext/product_strategy_resumementor_1 · product.pm · treasury · in reach
- ext/strategic_sourcing_beamjobs_1 · strategic_sourcing · comp_benefits · in reach
- ext/product_strategy_resumementor_2 · product.pm · governance · in reach
- ext/strategy_manager_cvcompiler_1 · strategy_manager · strategic_finance · in reach
- ext/product_strategy_resumetemplate_1 · product.pm · general_manager · in reach
- ext/supply_chain_northeastwisco_1 · supply_chain · financial_manager · in reach
- ext/tech_strategy_beamjobs_2 · tech_strategy · pe_associate · in reach
- ext/transformation_beamjobs_1 · transformation · commercial_banking_rm · in reach
- ext/treasury_enhancv_1 · treasury · business_intelligence · in reach
- ext/vc_associate_huntr_1 · vc_associate · brand_manager · in reach
- ext/bizdev_beamjobs_2 · bizdev · commercial_banking_rm · in reach
- ext/bizops_beamjobs_2 · bizops · market_research · in reach
- ext/brand_manager_beamjobs_2 · brand_manager · tech.security_engineer · in reach
- ext/business_analytics_northeastwisco_1 · business_analytics · strategy_manager · in reach
- ext/business_intelligence_hofstraunivers_1 · business_intelligence · ma_integration · in reach
- ext/category_manager_resumecat_1 · category_manager · tech.product_designer · in reach
- ext/chief_of_staff_careerflow_1 · chief_of_staff · pe_associate · in reach
- ext/commercial_banking_rm_beamjobs_2 · commercial_banking_rm · corp_strategy_analyst · in reach
- ext/comp_benefits_enhancv_1 · comp_benefits · program_manager · in reach
- ext/compliance_universityofwa_1 · compliance · program_manager · in reach
- ext/corp_dev_velvetjobs_1 · corp_dev · bizdev · in reach
- ext/corp_strategy_analyst_kickresume_1 · corp_strategy_analyst · governance · in reach
- ext/corporate_banking_beamjobs_2 · corporate_banking · tech.counsel · in reach
- ext/customer_success_beamjobs_2 · customer_success · re_acquisitions · in reach
- ext/digital_transformation_resumebuilderc_1 · digital_transformation · product.product_owner · in reach
- ext/enterprise_risk_kickresume_1 · enterprise_risk · partnerships · in reach
- ext/financial_manager_beamjobs_2 · financial_manager · supply_chain · in reach
- ext/fpa_resumetemplate_1 · fpa · data_scientist · in reach
- ext/general_manager_beamjobs_2 · general_manager · business_analytics · in reach
- ext/governance_careerflowai_1 · governance · re_development · in reach
- ext/growth_manager_beamjobs_2 · growth_manager · financial_manager · in reach
- ext/hr_manager_beamjobs_2 · hr_manager · vc_associate · in reach
- ext/ib_associate_beamjobs_2 · ib_associate · product.product_engineer · in reach
- ext/investment_manager_enhancv_1 · investment_manager · marketing_manager · in reach
- ext/ldp_beamjobs_1 · ldp · product.product_analyst · in reach
- ext/management_consultant_beamjobs_2 · management_consultant · public_policy · in reach
- ext/marketing_manager_beamjobs_2 · marketing_manager · project_manager · in reach
- ext/operations_manager_resumecat_1 · operations_manager · re_development · in reach
- ext/opex_kickresume_1 · opex · fraud_risk · in reach
- ext/org_dev_beamjobs_2 · org_dev · tech.security_engineer · in reach
- ext/partnerships_enhancv_1 · partnerships · fraud_risk · in reach
- ext/pe_associate_beamjobs_2 · pe_associate · sustainability · in reach
- ext/pmm_beamjobs_2 · pmm · bizops · in reach
- ext/procurement_resumecat_1 · procurement · tech.counsel · in reach
- ext/program_manager_cultivatedcult_1 · program_manager · re_asset_manager · in reach
- ext/re_acquisitions_beamjobs_2 · re_acquisitions · general_manager · in reach
- ext/re_asset_manager_resumebuilderc_1 · re_asset_manager · digital_transformation · in reach
- ext/re_development_resumementor_1 · re_development · communications · in reach
- ext/sales_manager_beamjobs_2 · sales_manager · hr_manager · in reach
- ext/strategic_finance_resumebuilderc_1 · strategic_finance · category_manager · in reach
- ext/strategic_sourcing_enhancv_1 · strategic_sourcing · tech.ux_researcher · in reach
- ext/strategy_manager_enhancv_1 · strategy_manager · tech.product_designer · in reach
- ext/supply_chain_resumetemplate_1 · supply_chain · product.product_engineer · in reach
- ext/tech_strategy_resumebuilderc_1 · tech_strategy · supply_chain · in reach
- ext/transformation_beamjobs_2 · transformation · data_analyst · in reach
- ext/treasury_kickresume_1 · treasury · opex · in reach
- ext/bizdev_beamjobs_3 · bizdev · general_manager · in reach
- ext/bizops_enhancv_1 · bizops · category_manager · in reach
- ext/brand_manager_enhancv_1 · brand_manager · corp_dev · in reach
- ext/business_analytics_resumetemplate_1 · business_analytics · ib_associate · in reach
- ext/business_intelligence_kickresume_1 · business_intelligence · commercial_banking_rm · in reach
- ext/chief_of_staff_enhancv_1 · chief_of_staff · product.product_analyst · in reach
- ext/commercial_banking_rm_beamjobs_3 · commercial_banking_rm · program_manager · in reach
- ext/comp_benefits_huntr_1 · comp_benefits · brand_manager · in reach
- ext/compliance_universityofwi_1 · compliance · tech.ml_engineer · in reach
- ext/corp_strategy_analyst_resumecat_1 · corp_strategy_analyst · program_manager · in reach
- ext/corporate_banking_enhancv_1 · corporate_banking · business_analytics · in reach
- ext/customer_success_beamjobs_3 · customer_success · data_analyst · in reach
- ext/digital_transformation_resumementor_1 · digital_transformation · growth_manager · in reach
- ext/enterprise_risk_resumebuilderc_1 · enterprise_risk · commercial_banking_rm · in reach
- ext/financial_manager_careerflowai_1 · financial_manager · growth_manager · in reach
- ext/fpa_resumetemplate_2 · fpa · corporate_banking · in reach
- ext/general_manager_beamjobs_3 · general_manager · tech.data_engineer · in reach
- ext/growth_manager_beamjobs_3 · growth_manager · ib_associate · in reach
- ext/hr_manager_beamjobs_3 · hr_manager · re_acquisitions · in reach
- ext/ib_associate_enhancv_1 · ib_associate · sustainability · in reach
- ext/investment_manager_enhancv_2 · investment_manager · fpa · in reach
- ext/ldp_beamjobs_2 · ldp · product.product_engineer · in reach
- ext/management_consultant_enhancv_1 · management_consultant · program_manager · in reach
- ext/marketing_manager_beamjobs_3 · marketing_manager · tech.ml_engineer · in reach
- ext/operations_manager_resumetemplate_1 · operations_manager · investment_manager · in reach
- ext/opex_resumecat_1 · opex · product.tpm · in reach
- ext/org_dev_georgewashingt_1 · org_dev · commercial_banking_rm · in reach
- ext/partnerships_resumecat_1 · partnerships · sustainability · in reach
- ext/pe_associate_huntr_1 · pe_associate · treasury · in reach
- ext/pmm_enhancv_1 · pmm · tech_strategy · in reach
- ext/procurement_resumetemplate_1 · procurement · product.product_analyst · in reach
- ext/program_manager_resumebuilderc_1 · program_manager · corp_dev · in reach
- ext/re_acquisitions_kickresume_1 · re_acquisitions · customer_success · in reach
- ext/re_asset_manager_resumementor_1 · re_asset_manager · solutions_engineer · in reach
- ext/sales_manager_beamjobs_3 · sales_manager · chief_of_staff · in reach
- ext/strategic_finance_resumementor_1 · strategic_finance · business_intelligence · in reach
- ext/strategic_sourcing_resumecat_1 · strategic_sourcing · growth_manager · in reach
- ext/strategy_manager_resumecat_1 · strategy_manager · tech.security_engineer · in reach
- ext/supply_chain_resumetemplate_2 · supply_chain · pmm · in reach
- ext/tech_strategy_resumebuilderc_2 · tech_strategy · operations_manager · in reach
- ext/transformation_resumebuilderc_1 · transformation · fpa · in reach
- ext/treasury_resumebuilderc_1 · treasury · re_acquisitions · in reach
- ext/bizops_resumebuilderc_1 · bizops · financial_manager · in reach
- ext/business_analytics_resumetemplate_2 · business_analytics · investment_manager · in reach
- ext/business_intelligence_resumecat_1 · business_intelligence · product.product_engineer · in reach
- ext/chief_of_staff_resumecat_1 · chief_of_staff · procurement · in reach
- ext/commercial_banking_rm_enhancv_1 · commercial_banking_rm · general_manager · in reach
- ext/corp_strategy_analyst_resumecat_2 · corp_strategy_analyst · enterprise_risk · in reach
- ext/corporate_banking_resumebuilderc_1 · corporate_banking · implementation · in reach
- ext/customer_success_resumetemplate_1 · customer_success · product.product_analyst · in reach
- ext/enterprise_risk_resumebuilderc_2 · enterprise_risk · category_manager · in reach
- ext/financial_manager_hofstraunivers_1 · financial_manager · tech.counsel · in reach
- ext/fpa_resumetemplate_3 · fpa · strategy_manager · in reach
- ext/general_manager_resumebuilderc_1 · general_manager · data_analyst · in reach
- ext/growth_manager_enhancv_1 · growth_manager · ldp · in reach
- ext/hr_manager_beamjobs_4 · hr_manager · supply_chain · in reach
- ext/ib_associate_resumetemplate_1 · ib_associate · solutions_engineer · in reach
- ext/investment_manager_resumebuilderc_1 · investment_manager · chief_of_staff · in reach
- ext/ldp_loyolamarymoun_1 · ldp · sustainability · in reach
- ext/management_consultant_resumebuilderc_1 · management_consultant · marketing_manager · in reach
- ext/marketing_manager_hofstraunivers_1 · marketing_manager · vc_associate · in reach
- ext/operations_manager_resumetemplate_2 · operations_manager · vc_associate · in reach
- ext/org_dev_resumebuilderc_1 · org_dev · ldp · in reach
- ext/partnerships_resumementor_1 · partnerships · corporate_banking · in reach
- ext/pmm_resumebuilderc_1 · pmm · data_scientist · in reach
- ext/procurement_resumetemplate_2 · procurement · financial_manager · in reach
- ext/program_manager_resumecat_1 · program_manager · corp_strategy_analyst · in reach
- ext/re_acquisitions_universityofsa_1 · re_acquisitions · financial_manager · in reach
- ext/sales_manager_resumetemplate_3 · sales_manager · vc_associate · in reach
- ext/strategic_sourcing_resumecat_2 · strategic_sourcing · strategy_manager · in reach
- ext/strategy_manager_resumecat_2 · strategy_manager · customer_success · in reach
- ext/supply_chain_resumetemplate_3 · supply_chain · product.product_engineer · in reach
- ext/tech_strategy_resumebuilderc_3 · tech_strategy · account_executive · in reach
- ext/transformation_resumebuilderc_2 · transformation · procurement · in reach
- ext/treasury_resumebuilderc_2 · treasury · chief_of_staff · in reach
- ext/bizops_resumecat_1 · bizops · business_analytics · in reach
- ext/business_analytics_resumetemplate_3 · business_analytics · marketing_manager · in reach
- ext/business_intelligence_resumecat_2 · business_intelligence · pe_associate · in reach
- ext/chief_of_staff_resumetemplate_1 · chief_of_staff · data_scientist · in reach
- ext/commercial_banking_rm_resumementor_1 · commercial_banking_rm · tech.product_designer · in reach
- ext/corporate_banking_resumementor_1 · corporate_banking · comp_benefits · in reach
- ext/financial_manager_kickresume_1 · financial_manager · solutions_engineer · in reach
- ext/fpa_resumetemplate_4 · fpa · brand_manager · in reach
- ext/general_manager_resumebuilderc_2 · general_manager · recruiter · in reach
- ext/growth_manager_resumetemplate_1 · growth_manager · financial_manager · in reach
- ext/hr_manager_resumetemplate_3 · hr_manager · enterprise_risk · in reach
- ext/ib_associate_resumetemplate_2 · ib_associate · communications · in reach
- ext/investment_manager_rutgersunivers_1 · investment_manager · bizdev · in reach
- ext/ldp_resumebuilderc_1 · ldp · tech.security_engineer · in reach
- ext/management_consultant_resumebuilderc_2 · management_consultant · tech.data_engineer · in reach
- ext/marketing_manager_hofstraunivers_2 · marketing_manager · fraud_risk · in reach
- ext/operations_manager_resumetemplate_4 · operations_manager · commercial_banking_rm · in reach
- ext/org_dev_resumetemplate_5 · org_dev · digital_transformation · in reach
- ext/pmm_resumecat_1 · pmm · fraud_risk · in reach
- ext/procurement_rutgersbusines_1 · procurement · product.product_analyst · in reach
- ext/program_manager_resumetemplate_1 · program_manager · pe_associate · in reach
- ext/strategic_sourcing_velvetjobs_1 · strategic_sourcing · tech.security_engineer · in reach
- ext/supply_chain_resumetemplate_4 · supply_chain · partnerships · in reach
- ext/tech_strategy_resumecat_1 · tech_strategy · demand_gen · in reach
- ext/transformation_resumebuilderc_3 · transformation · corporate_banking · in reach
- ext/bizops_resumetemplate_1 · bizops · program_manager · in reach
- ext/business_analytics_resumetemplate_4 · business_analytics · program_manager · in reach
- ext/business_intelligence_resumetemplate_1 · business_intelligence · corp_strategy_analyst · in reach
- ext/chief_of_staff_resumetemplate_2 · chief_of_staff · product.tpm · in reach
- ext/financial_manager_resumetemplate_1 · financial_manager · procurement · in reach
- ext/fpa_resumetemplate_5 · fpa · marketing_manager · in reach
- ext/general_manager_resumebuilderc_3 · general_manager · communications · in reach
- ext/hr_manager_shrm_1 · hr_manager · management_consultant · in reach
- ext/ib_associate_resumetemplate_3 · ib_associate · tech.counsel · in reach
- ext/ldp_resumecat_1 · ldp · vc_associate · in reach
- ext/management_consultant_resumecat_1 · management_consultant · customer_success · in reach
- ext/marketing_manager_resumetemplate_3 · marketing_manager · business_intelligence · in reach
- ext/pmm_resumetemplate_1 · pmm · re_acquisitions · in reach
- ext/program_manager_resumetemplate_2 · program_manager · business_analytics · in reach
- ext/supply_chain_universityofrh_1 · supply_chain · sales_manager · in reach
- ext/tech_strategy_resumecat_2 · tech_strategy · enterprise_risk · in reach
- ext/transformation_resumecat_1 · transformation · growth_manager · in reach
- ext/bizops_resumeworded_1 · bizops · tech.software_engineer · in reach
- ext/business_intelligence_suffolkunivers_1 · business_intelligence · transformation · in reach
- ext/chief_of_staff_resumetemplate_3 · chief_of_staff · tech.ml_engineer · in reach
- ext/financial_manager_resumetemplate_2 · financial_manager · sales_manager · in reach
- ext/general_manager_resumecat_1 · general_manager · business_intelligence · in reach
- ext/hr_manager_ucberkeleypeop_1 · hr_manager · vc_associate · in reach
- ext/ldp_resumetemplate_1 · ldp · brand_manager · in reach
- ext/management_consultant_resumetemplate_1 · management_consultant · fraud_risk · in reach
- ext/marketing_manager_rutgersunivers_1 · marketing_manager · financial_manager · in reach
- ext/pmm_resumetemplate_2 · pmm · governance · in reach
- ext/program_manager_resumetemplate_3 · program_manager · product.product_ops · in reach
- ext/supply_chain_utdallasnaveen_1 · supply_chain · pmm · in reach
- ext/tech_strategy_resumementor_1 · tech_strategy · procurement · in reach
- ext/transformation_resumementor_1 · transformation · data_scientist · in reach
- ext/business_intelligence_universityofco_1 · business_intelligence · public_policy · in reach
- ext/financial_manager_universityofrh_1 · financial_manager · tech.product_designer · in reach
- ext/general_manager_resumetemplate_1 · general_manager · fpa · in reach
- ext/hr_manager_universityofrh_1 · hr_manager · tech.ml_engineer · in reach
- ext/ldp_resumetemplate_2 · ldp · ai_transformation · in reach
- ext/management_consultant_resumetemplate_2 · management_consultant · growth_manager · in reach
- ext/marketing_manager_universityofco_1 · marketing_manager · product.pm · in reach
- ext/tech_strategy_resumetemplate_1 · tech_strategy · operations_manager · in reach
- ext/transformation_resumetemplate_1 · transformation · data_scientist · in reach
- ext/general_manager_resumetemplate_2 · general_manager · bizdev · in reach
- ext/ldp_rutgersunivers_1 · ldp · recruiter · in reach
- ext/management_consultant_suffolkunivers_1 · management_consultant · customer_success · in reach
- ext/ldp_tulaneuniversi_1 · ldp · sustainability · in reach
- ext/management_consultant_universityofco_1 · management_consultant · implementation · in reach
- ext/ldp_tulaneuniversi_2 · ldp · tech_strategy · in reach
- ext/ldp_universityatbu_1 · ldp · strategic_finance · in reach
- ext/ldp_universityatbu_2 · ldp · compliance · in reach
