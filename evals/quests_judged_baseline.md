# "Is a written project good?" judged eval baseline

Written by `node evals/quests_judged.mjs --baseline` on 2026-12-08. Do not edit by hand.

- résumés: 167 (8 of evals/resumes/, 7 of evals/resumes_tech/, 152 of evals/resumes/external/, where 344 files were present and 110 skipped as packet, template, unreadable or short), the first 167 of the stratified order; by field: mba 96, product 51, tech 20
- sets judged: company 167, different 167, own 167, rewrite 1 10, rewrite 2 10, rewrite 3 10, rewrite 4 10, rewrite 5 10, rewrite 6 10
- writer: claude-opus-5-5, the request of web/api/quests.js (body: effort medium, structured outputs, the server-side fallback), validated by web/quests.js validate; answers: the "builder" profile of evals/quests.mjs (writes code, taps coding agents and app builders, open to new tools); rewrites keep those answers and add the reason as feedback and the first set's titles as avoid
- judge: claude-sonnet-5-5, effort medium, structured outputs; no temperature (Sonnet 5.5 refuses a non-default sampling value)
- the maps under the writes: 561 writes were sent the request this checkout rebuilds today, byte for byte (after the 2026-12-08 tree change, web/apprentice.js rowsOf and web/atlas.js readPosting); 0 were sent an earlier one and are read through their case (0 of them with the map they were sent, the rest against today's map): no score split to make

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
| fits_person | 70% / 30% / 0% (498) | 65% / 34% / 0% (499) | 60% / 40% / 0% (494) |
| fits_role | 73% / 27% / 0% (498) | 75% / 25% / 0% (499) | 71% / 29% / 0% (494) |
| specific | 33% / 67% / 0% (498) | 30% / 70% / 0% (499) | 39% / 61% / 0% (494) |
| uses_tools | 43% / 56% / 0% (498) | 43% / 56% / 0% (499) | 44% / 56% / 1% (494) |
| weekend | 66% / 33% / 0% (498) | 65% / 35% / 0% (499) | 67% / 33% / 0% (494) |
| no_invented_company_facts | 99% / 1% / 0% (498) | 99% / 1% / 0% (499) | 94% / 5% / 2% (494) |

## By field (the field of the résumé's own role)

Pass rate (projects judged).

### own

| line | mba | product | tech |
|---|---|---|---|
| fits_person | 74% (287) | 62% (151) | 73% (60) |
| fits_role | 74% (287) | 72% (151) | 73% (60) |
| specific | 33% (287) | 30% (151) | 38% (60) |
| uses_tools | 45% (287) | 38% (151) | 50% (60) |
| weekend | 66% (287) | 67% (151) | 67% (60) |
| no_invented_company_facts | 99% (287) | 99% (151) | 98% (60) |

### different

| line | mba | product | tech |
|---|---|---|---|
| fits_person | 65% (287) | 64% (152) | 70% (60) |
| fits_role | 76% (287) | 73% (152) | 78% (60) |
| specific | 32% (287) | 30% (152) | 23% (60) |
| uses_tools | 43% (287) | 44% (152) | 43% (60) |
| weekend | 64% (287) | 65% (152) | 67% (60) |
| no_invented_company_facts | 99% (287) | 100% (152) | 98% (60) |

### company

| line | mba | product | tech |
|---|---|---|---|
| fits_person | 60% (283) | 59% (153) | 60% (58) |
| fits_role | 72% (283) | 72% (153) | 66% (58) |
| specific | 42% (283) | 30% (153) | 45% (58) |
| uses_tools | 43% (283) | 39% (153) | 59% (58) |
| weekend | 67% (283) | 67% (153) | 67% (58) |
| no_invented_company_facts | 97% (283) | 92% (153) | 81% (58) |

## By role group (own role)

Pass rate (projects judged).

| group | résumés | fits_person | fits_role | specific | uses_tools | weekend | no_invented_company_facts |
|---|---|---|---|---|---|---|---|
| analytics | 4 | 75% (12) | 58% (12) | 8% (12) | 67% (12) | 67% (12) | 100% (12) |
| banking_investing | 17 | 73% (51) | 75% (51) | 25% (51) | 33% (51) | 65% (51) | 100% (51) |
| consulting_strategy | 17 | 67% (51) | 65% (51) | 31% (51) | 35% (51) | 69% (51) | 98% (51) |
| data_ai | 5 | 73% (15) | 53% (15) | 27% (15) | 53% (15) | 60% (15) | 100% (15) |
| design | 2 | 67% (6) | 67% (6) | 50% (6) | 50% (6) | 67% (6) | 100% (6) |
| finance | 11 | 81% (32) | 81% (32) | 34% (32) | 63% (32) | 63% (32) | 100% (32) |
| legal | 2 | 100% (6) | 100% (6) | 50% (6) | 33% (6) | 67% (6) | 100% (6) |
| marketing | 8 | 67% (24) | 71% (24) | 21% (24) | 42% (24) | 63% (24) | 100% (24) |
| operations | 10 | 87% (30) | 80% (30) | 53% (30) | 53% (30) | 70% (30) | 93% (30) |
| people | 6 | 78% (18) | 83% (18) | 56% (18) | 39% (18) | 67% (18) | 100% (18) |
| product | 51 | 62% (151) | 72% (151) | 30% (151) | 38% (151) | 67% (151) | 99% (151) |
| risk | 6 | 72% (18) | 78% (18) | 28% (18) | 50% (18) | 67% (18) | 100% (18) |
| sales | 9 | 81% (27) | 78% (27) | 33% (27) | 37% (27) | 67% (27) | 100% (27) |
| security | 7 | 71% (21) | 81% (21) | 38% (21) | 43% (21) | 71% (21) | 100% (21) |
| software | 4 | 67% (12) | 75% (12) | 42% (12) | 67% (12) | 67% (12) | 92% (12) |
| supply_chain | 8 | 67% (24) | 67% (24) | 38% (24) | 58% (24) | 67% (24) | 100% (24) |

## The company case

- companies picked: 167 in reach
- no_invented_company_facts with a company in reach: 94% / 5% / 2% (494)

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

## What the code rules dropped (web/quests.js validate)

- projects asked 1683, kept 1670; writes with nothing kept after the retry: 0; writes missing: 0; kept sets without a judgement: 0
- answers read through the case because the request drifted under them (the atlas files changed): 0 writes, 0 judgements
- drops by rule: no_duration 11, no_mission 2

## The ten most common kinds of failure

From the failure kind the judge gives each partial or failing line; the judge's 932 distinct labels grouped by one claude-sonnet-5-5 call (saved under data/experiments/quests_judged/clusters/). Counted per project line (fail + partial). Examples: the project's title, the words the judge pointed at and its reason, failures first; any four-word run of the résumé is replaced by [résumé words] and a quotation in a reason that the project does not hold by [not the project's words].

1. **Unnamed or open subject**: 978 (0 fail, 978 partial); lines: specific 978
   - resumes/course_list, company, specific (partial): "Mapping who acts when a robotaxi stalls": "Pick one public robotaxi incident from a regulator filing or news report.". The incident is left for the person to pick ("Pick one public robotaxi incident"), so two people would not build the same thing.
   - tech/analyst_to_data_engineer, company, specific (partial): "Design review for streaming delivery-order events": "List each consumer, the freshness it needs, and how it fails.". Subject and deliverable are concrete, but the input is vague, as the consumers are self-invented with no source: "List each consumer, the freshness it needs".
2. **New or ignored tools**: 919 (7 fail, 912 partial); lines: uses_tools 888, fits_person 25, follows_reason 6
   - tech/meng_cs_new_grad, rewrite 2, follows_reason (fail): "Reconciliation mismatch explainer for two CSV exports": "Paste the starter prompt into Lovable to build the upload page.". It uses Lovable, not Claude Code, and tests only with planted errors, not real users: "Paste the starter prompt into Lovable".
   - tech/ml_masters_paper, rewrite 2, follows_reason (fail): "Model card gap checker for open models": "Paste the starter prompt with your checklist into Lovable.". It is built with Lovable, not Claude Code, and has no real users, only the person's own check of flags by hand.
3. **Level and skill mismatch**: 457 (0 fail, 457 partial); lines: fits_person 405, fits_role 33, follows_reason 18, no_invented_company_facts 1
   - resumes/course_list, company, fits_person (partial): "Zone demand forecaster for robotaxi repositioning": "fits two forecasts: a seasonal average baseline and a simple regression". It uses Python and regression from coursework, but an intermediate forecasting build with a user test stretches an intro-level coder.
   - tech/analyst_to_data_engineer, company, fits_person (partial): "Pull request checks for a public-data dbt project": "Create one staging model, one fact table and one dimension". Builds on dbt and testing but is a low-level beginner setup for someone running 120 dbt models: "Create one staging model, one fact table and one dimension".
4. **Adjacent or partial role**: 353 (1 fail, 352 partial); lines: fits_role 343, fits_person 6, follows_reason 4
   - tech/ece_embedded, rewrite 6, fits_role (fail): "Firmware developer pain points, every line sourced": "A list of recurring firmware tooling pains, each line linked to its public source.". A sourced pain-point list is product research work, not software engineering.
   - resumes/course_list, company, fits_role (partial): "Zone demand forecaster for robotaxi repositioning": "Use Cursor to build the forecast and repositioning view in Python.". A forecast fits network flows work in part, but building the model is closer to data science than PM framing and decisions.
5. **Needs outside people**: 326 (7 fail, 319 partial); lines: weekend 313, follows_reason 10, fits_person 3
   - tech/ece_embedded, rewrite 2, follows_reason (fail): "Datasheet register assistant for I2C sensors": "Run your three questions on both datasheets; fix answers lacking page citations.". Feedback asks for Claude Code and testing with real users, but this uses Lovable and only self-tests: "Run your three questions on both datasheets".
   - resumes/grad_student_new, rewrite 6, weekend (fail): "Receipt-splitting assistant tested with real roommate groups": "Have three roommate groups try it; note every confusion they hit.". Building the app, testing with three roommate groups and then fixing and logging a change is more than a weekend.
6. **Scope and time overload**: 247 (1 fail, 246 partial); lines: weekend 246, fits_person 1
   - ext/operations_manager_regentuniversi_1, own, weekend (fail): "Fixing a club event check-in line": "Run the changed process at the next event and log waits again.". It needs two events timed, then a changed process run at a later event, which cannot happen in one weekend.
   - resumes/course_list, company, weekend (partial): "Zone demand forecaster for robotaxi repositioning": "Test with one ops-minded user and note what confused them.". Forecasting, held-out evaluation, repositioning logic, a user test and publishing is a lot for one weekend without cutting scope.
7. **Generic or hypothetical scenario**: 115 (2 fail, 113 partial); lines: fits_person 66, specific 48, no_invented_company_facts 1
   - ext/tpm_resumebuilderc_1, own, specific (fail): "Cloud migration program plan across four teams": "migrating an internal service to the cloud across four teams". Generic template exercise with no concrete service or data: "migrating an internal service to the cloud".
   - ext/pm_resumecat_3, different, specific (fail): "Go-to-market deck for a challenger in one category": "a new brand entering [category]". Category, brand and competitors are all left as placeholders, so it reads as a template: "entering [category]".
8. **Deliverable not built**: 111 (12 fail, 99 partial); lines: fits_role 76, follows_reason 28, fits_person 7
   - tech/analyst_to_data_engineer, rewrite 4, follows_reason (fail): "Sourced brief on how cloud warehouses bill compute": "A sourced brief comparing how three cloud warehouses charge for compute and storage.". It is a research brief with no vibe-coded product and no end-to-end build ownership.
   - resumes/experienced_pm, rewrite 2, follows_reason (fail): "Clickable AI metric framework builder prototype": "Make a clickable prototype of a web tool for product managers.". It is a clickable design prototype, not built with Claude Code, with no AI working and no real user testing.
9. **Invented or assumed claims**: 99 (11 fail, 88 partial); lines: no_invented_company_facts 39, fits_person 34, specific 24, uses_tools 1, weekend 1
   - ext/pm_beamjobs_1, own, no_invented_company_facts (fail): "How AI chatbots reshaped a homework-help company's strategy": "How AI chatbots reshaped a homework-help company's strategy". The title states as fact that chatbots reshaped a company's strategy, and the brief says AI tools pressure paid study-help products, a claim given nowhere in the request.
   - ext/counsel_ugalaw_2, company, no_invented_company_facts (fail): "Legal request intake page for product teams": "Cohere's counsel serves many teams at once and must set clear routes for their requests.". It claims a fact about Cohere's internals that the request did not give: "Cohere's counsel serves many teams at once."
10. **Weak background or startup link**: 47 (2 fail, 45 partial); lines: fits_person 32, follows_reason 13, fits_role 1, no_invented_company_facts 1
   - tech/ml_masters_paper, rewrite 6, follows_reason (fail): "Sourced cloud hosting sheet for a 7B model startup": "A sourced list of cloud options for serving a quantized 7B model.". A pricing spreadsheet is neither fun nor a path to a startup: "A sourced list of cloud options".
   - tech/security_career_changer, rewrite 6, follows_reason (fail): "Threat model of a public serverless reference architecture": "A one-page threat model of a public cloud reference architecture with ranked fixes.". A diagram and write-up is neither especially fun nor a startup seed, as in "A one-page threat model."

## Cost and tokens (from the recorded usage)

| phase | calls | in | out | cache read | cache written | dollars |
|---|---|---|---|---|---|---|
| clustering | 1 | 7521 | 12688 | 0 | 0 | $0.14 |
| company judgements | 167 | 731716 | 249437 | 451605 | 5474 | $4.02 |
| company writes | 167 | 546276 | 875025 | 820805 | 0 | $19.85 |
| different judgements | 167 | 629140 | 249768 | 451605 | 5474 | $3.81 |
| different writes | 167 | 348312 | 877938 | 820805 | 0 | $19.12 |
| own judgements | 167 | 630170 | 245342 | 440657 | 16422 | $3.80 |
| own writes | 167 | 400181 | 861828 | 791315 | 29490 | $19.14 |
| rewrite judgements | 60 | 206428 | 107466 | 172350 | 34470 | $1.59 |
| rewrite writes | 60 | 139052 | 349602 | 289985 | 4915 | $7.63 |

- in all: $79.10; the three writes and their judgements: $0.418 a résumé; a rewrite and its judgement: $0.154 (60 rewrites)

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
