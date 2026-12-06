# The side-project eval baseline

Written by `node evals/quests.mjs --baseline` on 2026-12-06: 62 of 62 cases, model claude-opus-5-5, direct. The rules are web/quests.js validate.

## The cases
- course_list · business_analytics · own_tools: 3 asked, 3 kept; stop end_turn
- course_list · business_analytics · builder: 3 asked, 3 kept; stop end_turn
- course_list · business_analytics · rewrite: 3 asked, 3 kept; stop end_turn
- course_list · pmm · own_tools: 3 asked, 3 kept; stop end_turn
- course_list · pmm · builder: 3 asked, 3 kept; stop end_turn
- course_list · pmm · rewrite: 3 asked, 3 kept; stop end_turn
- course_list · business_analytics · jobs: 3 asked, 2 kept; dropped: no_duration; stop end_turn
- experienced_pm · pmm · own_tools: 3 asked, 3 kept; stop end_turn
- experienced_pm · pmm · builder: 3 asked, 3 kept; stop end_turn
- experienced_pm · pmm · rewrite: 3 asked, 3 kept; stop end_turn
- experienced_pm · product.pm · own_tools: 3 asked, 3 kept; stop end_turn
- experienced_pm · product.pm · builder: 3 asked, 3 kept; stop end_turn
- experienced_pm · product.pm · rewrite: 3 asked, 3 kept; stop end_turn
- experienced_pm · pmm · jobs: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · pmm · own_tools: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · pmm · builder: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · pmm · rewrite: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · bizops · own_tools: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · bizops · builder: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · bizops · rewrite: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · pmm · jobs: 3 asked, 3 kept; stop end_turn
- experienced_with_coursework · pmm · extras: 3 asked, 3 kept; stop end_turn
- grad_student_new · pmm · own_tools: 3 asked, 3 kept; stop end_turn
- grad_student_new · pmm · builder: 3 asked, 3 kept; stop end_turn
- grad_student_new · pmm · rewrite: 3 asked, 3 kept; stop end_turn
- grad_student_new · data_analyst · own_tools: 3 asked, 3 kept; stop end_turn
- grad_student_new · data_analyst · builder: 3 asked, 3 kept; stop end_turn
- grad_student_new · data_analyst · rewrite: 3 asked, 3 kept; stop end_turn
- grad_student_new · tech.data_engineer · own_tools: 3 asked, 3 kept; stop end_turn
- grad_student_new · tech.data_engineer · builder: 3 asked, 3 kept; stop end_turn
- grad_student_new · tech.data_engineer · rewrite: 3 asked, 3 kept; stop end_turn
- grad_student_new · pmm · jobs: 3 asked, 3 kept; stop end_turn
- grad_student_new · pmm · extras: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · market_research · own_tools: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · market_research · builder: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · market_research · rewrite: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · tech.ux_researcher · own_tools: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · tech.ux_researcher · builder: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · tech.ux_researcher · rewrite: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · market_research · jobs: 3 asked, 3 kept; stop end_turn
- pivot_phd_hci · market_research · extras: 3 asked, 3 kept; stop end_turn
- senior_pm_pdf_layout · general_manager · own_tools: 3 asked, 3 kept; stop end_turn
- senior_pm_pdf_layout · general_manager · builder: 3 asked, 3 kept; stop end_turn
- senior_pm_pdf_layout · general_manager · rewrite: 3 asked, 3 kept; stop end_turn
- senior_pm_pdf_layout · strategy_manager · own_tools: 3 asked, 3 kept; stop end_turn
- senior_pm_pdf_layout · strategy_manager · builder: 3 asked, 3 kept; stop end_turn
- senior_pm_pdf_layout · strategy_manager · rewrite: 3 asked, 3 kept; stop end_turn
- senior_pm_pdf_layout · general_manager · jobs: 3 asked, 3 kept; stop end_turn
- staff_pm_terse · general_manager · own_tools: 3 asked, 3 kept; stop end_turn
- staff_pm_terse · general_manager · builder: 3 asked, 3 kept; stop end_turn
- staff_pm_terse · general_manager · rewrite: 3 asked, 3 kept; stop end_turn
- staff_pm_terse · tech.software_engineer · own_tools: 3 asked, 3 kept; stop end_turn
- staff_pm_terse · tech.software_engineer · builder: 3 asked, 3 kept; stop end_turn
- staff_pm_terse · tech.software_engineer · rewrite: 3 asked, 3 kept; stop end_turn
- staff_pm_terse · general_manager · jobs: 3 asked, 3 kept; stop end_turn
- template_placeholder_years · marketing_manager · own_tools: 3 asked, 3 kept; stop end_turn
- template_placeholder_years · marketing_manager · builder: 3 asked, 3 kept; stop end_turn
- template_placeholder_years · marketing_manager · rewrite: 3 asked, 3 kept; stop end_turn
- template_placeholder_years · business_analytics · own_tools: 3 asked, 3 kept; stop end_turn
- template_placeholder_years · business_analytics · builder: 3 asked, 3 kept; stop end_turn
- template_placeholder_years · business_analytics · rewrite: 3 asked, 3 kept; stop end_turn
- template_placeholder_years · marketing_manager · jobs: 3 asked, 3 kept; stop end_turn

## Validity per rule (186 projects asked, 185 kept)
| rule | projects failing | share of projects |
|---|---|---|
| schema | 0 | 0% |
| level | 0 | 0% |
| artifact_only | 0 | 0% |
| skills_on_tree | 0 | 0% |
| kind_in_kit | 0 | 0% |
| kind_allowed | 0 | 0% |
| tools_allowed | 0 | 0% |
| place_in_kit | 0 | 0% |
| place_allowed | 0 | 0% |
| title_words | 0 | 0% |
| ship_words | 0 | 0% |
| steps_count | 0 | 0% |
| step_words | 0 | 0% |
| prompt_words | 0 | 0% |
| no_duration | 1 | 1% |
| no_mission | 0 | 0% |
| why_voice | 0 | 0% |
| avoided | 0 | 0% |
| duplicate | 0 | 0% |
| quote_dropped | 0 | 0% |
| share_dropped | 0 | 0% |
| level_mix | 0 | 0% |
| done_dropped | 0 | 0% |
| checks_dropped | 3 | 2% |
| own_dropped | 0 | 0% |
| brief_dropped | 0 | 0% |
| reflect_dropped | 0 | 0% |
| artifact_dropped | 0 | 0% |

(level_mix counts answers whose levels were not two beginner and one intermediate; share_dropped, quote_dropped and the six part notes of 2026-11-29 (done, checks, own, brief, reflect, artifact) cut a part, never the project.)

## The kept projects
- levels: 123 beginner, 62 intermediate; with a share: 185 of 185
- sample-jobs cases: 23 projects kept; a why_role naming a picked job's employer: 0; a posting_quote the posting holds: 23
- more-about-you cases: 3 read, 9 projects kept; a project on the aim only the extra text gives: 6; a project naming the tool or project only the extra text names: 2 (since 2026-12-05 the <extra> block asks for at least one project's subject from it, in general words and never a copied sentence, so every case should have a project on the aim)

## Drops and cost
- cases read: 62 of 62; asked this run: 0
- projects dropped: 1 of 186 (1%); cases with no project kept after the retry: 0; retries: 0
- tokens: 127969 in, 334806 out, 294900 cache read, 9830 cache written
- cost at Opus 5.5 ($4 / $20 per million in / out): $7.32 in all, $0.118 per person (one write)
