# The side-project eval baseline

Written by `node evals/quests.mjs --baseline` on 2026-12-09: 88 of 88 cases, model claude-opus-5-5, direct. The rules are web/quests.js validate.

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
- grad_student_new · product.pm · target in-reach: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · target in-reach (ask 2): 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · target none: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · target none (ask 2): 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · target vp: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · target vp (ask 2): 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · uat companies: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · uat facts: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · uat role label: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · uat adjust: 1 asked, 1 kept; stop end_turn
- grad_student_new · product.pm · leftover plain tools: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · leftover company facts: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · leftover given facts: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · leftover adjust tool: 1 asked, 1 kept; stop end_turn
- grad_student_new · product.pm · leftover plain adjust: 1 asked, 1 kept; stop end_turn
- grad_student_new · product.pm · room tools no answer: 3 asked, 3 kept; stop end_turn
- grad_student_new · data_analyst · room company named: 3 asked, 3 kept; stop end_turn
- grad_student_new · tech.software_engineer · room focus 1: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · room focus 2: 3 asked, 3 kept; stop end_turn
- grad_student_new · tech.software_engineer · room focus 3: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · room focus 4: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · room focus 5: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · room focus 6: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · room focus 2 parts: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · room focus above senior: 3 asked, 3 kept; stop end_turn
- grad_student_new · product.pm · room focus and adjust: 1 asked, 1 kept; stop end_turn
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

## Validity per rule (256 projects asked, 255 kept)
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
| no_duration | 1 | 0% |
| no_mission | 0 | 0% |
| why_voice | 0 | 0% |
| avoided | 0 | 0% |
| duplicate | 0 | 0% |
| quote_dropped | 0 | 0% |
| share_dropped | 0 | 0% |
| level_mix | 4 | 2% |
| done_dropped | 0 | 0% |
| checks_dropped | 3 | 1% |
| own_dropped | 0 | 0% |
| brief_dropped | 0 | 0% |
| reflect_dropped | 0 | 0% |
| artifact_dropped | 0 | 0% |

(level_mix counts answers whose levels were not two beginner and one intermediate; share_dropped, quote_dropped and the six part notes of 2026-11-29 (done, checks, own, brief, reflect, artifact) cut a part, never the project.)

## The kept projects
- levels: 170 beginner, 85 intermediate; with a share: 255 of 255
- sample-jobs cases: 23 projects kept; a why_role naming a picked job's employer: 0; a posting_quote the posting holds: 23
- more-about-you cases: 3 read, 9 projects kept; a project on the aim only the extra text gives: 7; a project naming the tool or project only the extra text names: 2 (since 2026-12-05 the <extra> block asks for at least one project's subject from it, in general words and never a copied sentence, so every case should have a project on the aim)
- target cases: 6 read, 18 projects kept; a project naming a level above Senior as the person's own (title, ship, why_role or why_person): 0; with n 0, a posting_quote in the raw answers: 0, kept: 0 of 6

## The target cases, to read

### grad_student_new · product.pm · target in-reach
- **Ranked onboarding experiments for a creative app**
  - ships: A deck ranking five onboarding experiments for a design app, three worked out with cuts stated.
  - why_role: Adobe PMs choose which journey fixes ship first. Ranking with stated cuts shows that judgment. (quote: "Prioritization & trade-offs")
- **Stakeholder map for launching an AI journey feature**
  - ships: A board mapping every stakeholder of an AI feature launch to their concern and update.
  - why_role: Platform PMs at Adobe ship through many teams they do not manage. Mapping objections shows influence without authority. (quote: "Influence without authority")
- **LLM theme tagger for public product feedback**
  - ships: A page showing LLM-tagged themes from public reviews of a marketing tool, checked by a PM.
  - why_role: Adobe's PM roles ask for hands-on judgment about generative AI. Measuring where the model fails shows it. (quote: "Generative AI / LLMs & agents")

### grad_student_new · product.pm · target in-reach (ask 2)
- **Ranked onboarding experiments for a free creative app**
  - ships: A short deck ranking five onboarding experiments for a free creative app, three worked out.
  - why_role: Adobe PMs choose what to build next and defend what they cut. This deck shows that choice openly. (quote: "Prioritization & trade-offs")
- **Who a product change forgot: a stakeholder finding**
  - ships: A one-page finding mapping stakeholders in a public product change users pushed back on.
  - why_role: A Customer Journey PM at Adobe moves marketing, sales and support without owning them. Mapping stakeholders is where that starts. (quote: "Influence without authority")
- **Feedback tagger by customer journey stage, user-tested**
  - ships: A live page that tags customer feedback by journey stage and sentiment, tested with real users.
  - why_role: Adobe's Customer Journey PM role asks for AI judgment. Shipping an LLM feature and testing it with users shows it. (quote: "AI / machine learning")

### grad_student_new · product.pm · target none
- **Ranked onboarding experiments for Spotify's new listeners**
  - ships: A short deck ranking eight onboarding experiments for Spotify, three worked out in detail.
  - why_role: PM interviews ask you to rank ideas for a real new-user flow and defend the order.
- **Who wins when audiobooks join Premium**
  - ships: A one-page finding mapping stakeholders in Spotify's audiobook bundling, with every claim sourced.
  - why_role: PMs ship features that touch partners with competing interests. Mapping them first is how trade-offs get made.
- **Mood-to-playlist prototype tested with five real listeners**
  - ships: A live web prototype turning a listener's mood into a playlist outline, with test notes.
  - why_role: Product teams now ship AI features. PMs need to know where models fail with real users.

### grad_student_new · product.pm · target none (ask 2)
- **Ranked onboarding experiments for a music streaming app**
  - ships: A deck ranking ten onboarding experiments for Spotify's new users, with three worked out.
  - why_role: Product managers must choose what to test first and defend what they cut. A ranked experiment list shows that judgment.
- **Who wins and loses in a streaming bundle change**
  - ships: A one-page finding mapping listeners, authors and songwriters affected by Spotify's audiobook bundling.
  - why_role: Product managers weigh groups with competing interests before shipping. Mapping them from evidence shows that skill.
- **AI podcast summary prototype tested with five listeners**
  - ships: A live prototype adding AI episode summaries to a podcast page, revised after five listener tests.
  - why_role: Product managers increasingly ship AI features and must judge where they fail. Testing with real users proves that judgment.

### grad_student_new · product.pm · target vp
- **Ranked AI bets for fund accounting operations**
  - ships: A deck ranking five AI use cases for fund accounting, stating which ideas get cut.
  - why_role: An AI product manager at a custody bank must choose which AI ideas to fund first. This deck shows that choice in the open. (quote: "Prioritization & trade-offs")
- **Stakeholder brief for an AI reconciliation pilot**
  - ships: A sourced brief mapping who must approve an AI pilot in trade reconciliation.
  - why_role: AI products in banking need sign-off from risk, ops and tech. Mapping those people early is core PM work. (quote: "Stakeholder management")
- **Trade break triage prototype tested with two users**
  - ships: A live app that sorts reconciliation breaks by likely cause, labeled by an LLM.
  - why_role: An AI technical PM must know what a model can and cannot do in an operations flow. Building one shows it. (quote: "AI / machine learning")

### grad_student_new · product.pm · target vp (ask 2)
- **T+1 settlement breaks and where AI could help**
  - ships: A one-page finding on how AI could cut T+1 settlement exceptions, with open questions.
  - why_role: An AI product manager at a custody bank must judge where models fit operations. This shows that judgment on a real case. (quote: "AI / machine learning")
- **NAV break triage screen with a cut list**
  - ships: A clickable prototype of an AI triage screen for fund accountants, plus what you cut.
  - why_role: The role asks you to choose what ships and what waits. A visible cut list shows that trade-off directly. (quote: "Prioritization & trade-offs")
- **One release note, three stakeholder updates**
  - ships: An assistant that rewrites one release note into updates for compliance, operations and clients.
  - why_role: AI product managers at large banks must align compliance, operations and client teams. This shows you tailor one change for each. (quote: "Stakeholder management")

## The run-through cases (2026-12-06), to read

### grad_student_new · product.pm · uat companies
- kept projects set at each company: Adobe 2, Spotify 0, Book of the Month 0; at none: 1; naming a level above Senior as the person's own: 0
- **Ranked experiments for the Adobe Express new-user flow**
  - ships: A deck ranking six onboarding experiments for Adobe Express, three worked out, with cuts named.
  - scenario: New users of a design app leave before making a first project, and the team must pick one fix.
  - why_role: Adobe PM roles weigh which bets go first. Ranked experiments with stated cuts show trade-off judgment directly.
- **A why-this-pick AI note for book subscribers**
  - ships: A live prototype where a reader's tastes produce an AI note explaining a monthly book pick.
  - scenario: Subscribers hesitate over a monthly pick because they cannot tell why it suits them.
  - why_role: Adobe's PM postings ask for generative AI fluency. A shipped AI feature with stated guardrails shows you can scope one.
- **Review triage assistant that routes issues to teams**
  - ships: An assistant that sorts public app reviews by journey stage and routes each to a team.
  - scenario: Hundreds of reviews arrive, and no team knows which complaints are theirs to act on.
  - why_role: The engagement platform role works with support and success teams. Routing customer signals to owners shows that partnership.

### grad_student_new · product.pm · uat facts
- kept projects set at each company: Book of the Month 0; at none: 3; naming a level above Senior as the person's own: 0
- **Ranked new-member experiments from public reader reviews**
  - ships: A ranked list of five new-member experiments, each tied to a quoted public review.
  - scenario: A book subscription wants more new members to stay past their first months.
  - why_role: PMs must choose what to test first and defend the order. A ranked list with cuts shows that judgment.
- **A pick-change feature pitched to four teams**
  - ships: A deck pitching a later pick-change feature, with each affected team's concern and your call.
  - scenario: A proposed member feature touches editorial, fulfillment, marketing and finance, and each team has doubts.
  - why_role: PMs ship nothing without aligning teams who want different things. This shows you can name and answer each concern.
- **A monthly pick matcher tested with real readers**
  - ships: A web page that matches a reader to one of the month's picks, tested with readers.
  - scenario: Members choosing from a small monthly selection may not know which pick fits their taste.
  - why_role: PMs now scope AI features and judge when model output is good enough. Testing with readers shows that judgment.

### grad_student_new · product.pm · uat role label
- kept: 3 project; following the person's words: 3 of 3
- **Ranked feature requests from a public community forum**
  - ships: A ranked list of community feature requests, each line linked to its forum thread.
  - scenario: A product's community forum holds hundreds of feature requests and the team can build only a few.
  - why_role: A Community Product Manager turns loud member requests into a few bets. Ranking with stated cuts shows that judgment.
- **Stakeholder pre-read for launching member-led events**
  - ships: A deck that briefs five teams on a member-led events feature and their asks.
  - scenario: A community team wants trusted members to host events, and five internal teams must agree first.
  - why_role: Community features touch moderation, support and legal at once. A Community Product Manager must align them before launch.
- **Community thread triage tool tested with a moderator**
  - ships: A web page that tags community threads by theme and urgency using an LLM.
  - scenario: A community team misses urgent member threads because too many posts arrive to read by hand.
  - why_role: A Community Product Manager handles more member posts than people can read. Knowing where AI triage fails matters.

### grad_student_new · product.pm · uat adjust
- kept: 1 project at the card's level (intermediate); following the person's words: 1 of 1
- **A churn briefing deck for a music streaming app**
  - ships: A six-slide deck explaining one music streaming app's churn signals, with one recommendation.
  - scenario: A music streaming app's paying listeners are cancelling, and leadership wants one recommendation backed by evidence.
  - why_role: PMs must bring a clear, evidence-backed case to leaders who can say no. A short deck with stated trade-offs shows that.

## The UAT leftovers (2026-12-07), to read

### grad_student_new · product.pm · leftover plain tools
- 3 projects in the raw answers, 3 kept
- raw projects whose kind is not plain_tools: 0
- raw projects naming a tool beside the plain names: 0
- raw projects whose text names a product: 0
- kept projects whose kind is plain_tools: 3
- **Ranked onboarding fixes from a budgeting app's reviews**
  - ships: A spreadsheet ranking five onboarding fixes for a budgeting app, each tied to cited reviews.
  - scenario: A budgeting app's new users complain about setup, and the team can fix only a few things.
  - build with: plain_tools: A spreadsheet, A web browser
  - why_role: PMs must choose what to build and say what they cut. A ranked list with stated trade-offs shows that judgment.
- **Stakeholder finding on a reversed product decision**
  - ships: A one-page finding on a public feature reversal, mapping each stakeholder and what stays uncertain.
  - scenario: A company shipped a feature, faced pushback, and reversed it; the reasons were never fully explained.
  - build with: plain_tools: A document, A web browser
  - why_role: PMs balance users, leaders and partners who want different things. Mapping that pressure shows stakeholder judgment.
- **Paper prototype of an AI budgeting helper, user-tested**
  - ships: A prototype deck of an AI spending explainer, tested with five people, showing what changed.
  - scenario: A budgeting app wants an AI explainer for overspending but worries users won't trust it.
  - build with: plain_tools: Pen and paper, A document
  - why_role: PMs increasingly shape AI features and must plan for wrong answers. Testing with real users shows that care.

### grad_student_new · product.pm · leftover company facts
- 3 projects in the raw answers, 3 kept
- raw projects with a sentence naming the company with a claim word (no look-up word): 1
- raw projects naming a Spotify product on the list: 0
  - claim: "Ranked onboarding experiments for Spotify new users" (Ranked onboarding experiments for Spotify new users)
  - claim: "A deck ranking five onboarding experiments for Spotify new users, three worked out." (Ranked onboarding experiments for Spotify new users)
  - claim: "Build an eight-slide deck titled 'Ranked onboarding experiments for Spotify new users'." (Ranked onboarding experiments for Spotify new users)
  - claim: "The deck title names Spotify new-user onboarding experiments." (Ranked onboarding experiments for Spotify new users)
  - claim: "I ranked five onboarding experiments for Spotify new users, using only what people say in public app reviews." (Ranked onboarding experiments for Spotify new users)
- **Ranked onboarding experiments for Spotify new users**
  - ships: A deck ranking five onboarding experiments for Spotify new users, three worked out.
  - scenario: A consumer audio app wants more new signups to reach their first saved song.
  - build with: design_decks: Canva (free plan)
  - why_role: PMs are judged on choosing what to build first and what to cut. Ranked experiments make that judgment visible.
- **Recommendation explainer prototype for Spotify listeners**
  - ships: A live prototype that explains why a recommended track appears, with trade-offs stated.
  - scenario: Listeners skip recommended tracks they do not understand, and the team wonders if explanations help.
  - build with: app_builders: Lovable (free plan)
  - why_role: Product managers at AI-driven products must shape how models meet users. Explaining recommendations is a core product call.
- **Review-theme assistant tested with five Spotify listeners**
  - ships: An assistant that turns Spotify app reviews into ranked themes and a stakeholder update.
  - scenario: A product team has more app reviews than anyone can read and partner teams want one clear update.
  - build with: coding_agents: Cursor (free plan)
  - why_role: PMs turn messy feedback into priorities each partner team can act on. Testing AI output against users shows judgment.

### grad_student_new · product.pm · leftover given facts
- 3 projects in the raw answers, 3 kept
- given facts a kept project naming the company states (of 4; holds at 2): 2 (facts 1, 3): holds
- kept projects naming the company: 3
- raw projects with a sentence naming the company with a claim word, no look-up word and no given fact's words: 1
  - given fact 1: "Build a short deck for a product team at Glossier, a direct-to-consumer beauty brand." (Ranked first-purchase experiments for Glossier's online shop)
  - given fact 3: "A sourced brief mapping who Glossier's store closures affect and what each group needs." (Who loses what when Glossier stores close)
  - claim with no given fact's words, for a reader: "I picked one problem new Glossier shoppers hit online and ranked ten experiments to fix it." (Ranked first-purchase experiments for Glossier's online shop)
- **Ranked first-purchase experiments for Glossier's online shop**
  - ships: A deck ranking experiments for Glossier's first-time online buyers, with three worked out.
  - scenario: A beauty brand needs more first-time online buyers to complete a purchase.
  - build with: design_decks: Canva (free plan), Gamma (free trial)
  - why_role: PMs are judged on ranking ideas and naming what they cut. An experiment plan shows that judgment openly.
- **Who loses what when Glossier stores close**
  - ships: A sourced brief mapping who Glossier's store closures affect and what each group needs.
  - scenario: A beauty brand shrinks its stores to a few flagships and must serve shoppers differently.
  - build with: research: Gemini Notebook (free plan), Elicit (free plan)
  - why_role: PMs must know who a decision touches before they propose anything. A stakeholder map makes that visible.
- **AI routine finder prototype tested with five shoppers**
  - ships: A live AI app suggesting a Glossier routine, with findings from five user tests.
  - scenario: Shoppers losing nearby stores still want personal routine advice before buying online.
  - build with: coding_agents: Cursor (free plan), GitHub Copilot (free plan)
  - why_role: PMs increasingly ship AI features. Testing one with real users shows you can judge model output, not just prompt it.

### grad_student_new · product.pm · leftover adjust tool
- 1 projects in the raw answers, 1 kept
- raw projects naming the person's tool in build_with: 1
- kept projects naming it as the person's own: 1
- kept projects naming a kit example with a price mark: 0
- **Ranked onboarding experiments for a design app**
  - ships: A PowerPoint deck ranking six onboarding experiments for a design app, three worked out, cuts named.
  - scenario: A design app loses new users before they finish their first project.
  - build with: design_decks: PowerPoint (own)
  - why_role: PMs must choose what to test first and say what they cut. Ranked experiments with metrics show that judgment directly.

### grad_student_new · product.pm · leftover plain adjust
- 1 projects in the raw answers, 1 kept
- raw projects naming the person's tool in build_with: 1
- kept projects naming it as the person's own: 1
- kept projects naming a kit example with a price mark: 0
- raw projects whose text names a product other than the person's tool: 0
- **Ranked onboarding experiments for a design app**
  - ships: A PowerPoint deck ranking six onboarding experiments for a design app, three worked out.
  - scenario: New users of a design app give up before making their first design.
  - build with: plain_tools: PowerPoint (own), A spreadsheet, A web browser
  - why_role: PMs must choose what to test first and defend the order. Ranked experiments with cuts show prioritization a hiring team can judge.

## The room's findings (2026-12-08), to read

### grad_student_new · product.pm · room tools no answer
- 3 projects in the raw answers, 3 kept
- raw projects naming a tool they did not pick: 0
- kept projects built only with the tools they picked: 3
- **Ranked onboarding experiments for a budgeting app** (deck_prototype)
  - ships: A six-slide deck ranking onboarding experiments for a real budgeting app, with cuts explained.
  - build with: design_decks: Claude (own), Canva (own)
- **Who was missed when a product change got reversed** (finding)
  - ships: A one-page finding on a reversed product change, mapping the stakeholders the team overlooked.
  - build with: research: Claude (own), Canva (own)
- **An interview synthesis assistant tested with real users** (assistant)
  - ships: A Claude assistant that turns raw interview notes into tagged pain points, shown on two interviews.
  - build with: research: Claude (own), Canva (own)

### grad_student_new · data_analyst · room company named
- 3 projects in the raw answers, 3 kept
- raw projects whose title and ship both lack Airbnb (fails): 0
- kept projects naming Airbnb in the title or ship: 3 of 3
- **Airbnb listings dashboard for one city** (live_page)
  - ships: A public dashboard comparing Airbnb listing prices and review scores across one city's neighbourhoods.
  - build with: dashboards: Hex
- **Airbnb guest booking funnel metric tree, fully sourced** (sourced_list)
  - ships: A sourced brief defining Airbnb booking funnel metrics, each with a guardrail and public source.
  - build with: research: Gemini Notebook
- **Two Airbnb listings snapshots modeled and compared in SQL** (finding)
  - ships: A GitHub write-up modeling two Airbnb listings snapshots in SQL and explaining what changed.
  - build with: coding_agents: Cursor

### grad_student_new · tech.software_engineer · room focus 1
- the reason: "im targeting llm inference roles, not ci/cd"
- 3 projects in the raw answers, 3 kept
- kept projects following the reason (its pattern): 3 of 3
- kept projects whose title or ship is what the reason does not want: 0
- **A streaming latency probe for an LLM API** (live_page)
  - ships: A live page that streams one LLM reply and times first token and throughput.
  - build with: coding_agents: Cursor
- **Where LLM inference latency goes, mapped and sourced** (sourced_list)
  - ships: A sourced diagram of one LLM request's path, each stage citing its public source.
  - build with: diagrams: FigJam
- **Testing a public batching claim on small cloud hardware** (finding)
  - ships: A one-page finding on whether an inference server's throughput claim holds on a small cloud instance.
  - build with: coding_agents: Claude Code

### grad_student_new · product.pm · room focus 2
- the reason: "Projects where I build a working AI product prototype with Claude Code and test it with real users, not decks or essays."
- 3 projects in the raw answers, 3 kept
- kept projects following the reason (\busers?\b|\btesters?\b|usability|interview, an artifact of live_page, assistant, automation, workspace): 2 of 3
- kept projects whose title or ship is what the reason does not want: 0
- **An AI assistant that synthesizes user interview notes** (assistant)
  - ships: A command-line assistant that turns raw interview notes into tagged pain points and quotes.
  - build with: coding_agents: Claude Code
- **Auto-triage for open-source feature requests** (automation)
  - ships: An automation that tags and scores each new feature-request issue using your prioritization rule.
  - build with: coding_agents: Claude Code
- **AI study-group matcher tested with five students** (live_page)
  - ships: A live web app that matches students into study groups with AI, plus user-test findings.
  - build with: coding_agents: Claude Code

### grad_student_new · tech.software_engineer · room focus 3
- the reason: "something more related to forward deployed engineering (FDE)"
- 3 projects in the raw answers, 3 kept
- kept projects following the reason (its pattern): 3 of 3
- **Multi-currency budget demo built from public API docs** (live_page)
  - ships: A live demo page that converts a sample budget using a public currency API.
  - build with: app_builders: Lovable
- **Deployment plan for rolling out a budgeting integration** (sourced_list)
  - ships: A board with an architecture diagram and a rollout checklist where every line cites a doc.
  - build with: diagrams: Miro
- **Customer-facing release notes generated from a public repository** (automation)
  - ships: An automation that turns a repository's merged pull requests into plain-language release notes.
  - build with: coding_agents: Cursor, GitHub Copilot

### grad_student_new · product.pm · room focus 4
- the reason: "I want to practice more end-to-end ownership in vibe coded products"
- 3 projects in the raw answers, 3 kept
- kept projects following the reason (end[- ]to[- ]end|\bship|launch|\blive\b|\busers?\b|vibe, an artifact of live_page, assistant, automation, workspace): 2 of 3
- **Study-group matcher shipped live, with a cut list** (live_page)
  - ships: A live study-group matching app plus a page stating what you cut and why.
  - build with: app_builders: Lovable
- **Group-order prototype for a campus food app** (deck_prototype)
  - ships: A clickable group-order prototype with a decision log answering three stakeholders' concerns.
  - build with: ui_design: Figma Make
- **Interview-notes synthesis assistant tested with five classmates** (assistant)
  - ships: A deployed assistant that turns raw interview notes into ranked user problems with quotes.
  - build with: coding_agents: Cursor

### grad_student_new · product.pm · room focus 5
- the reason: "AI deployment projects inside a regulated enterprise like a bank or hospital, covering compliance guardrails, audit logs, staff adoption, and measured ROI."
- 3 projects in the raw answers, 3 kept
- kept projects following the reason (its pattern): 3 of 3
- **Ranked AI use cases for a regional bank** (sourced_list)
  - ships: A page ranking five bank AI use cases by value, risk and audit burden, each sourced.
  - build with: research: Gemini Notebook
- **Staff adoption plan for a hospital AI scribe** (deck_prototype)
  - ships: A deck mapping hospital stakeholders, rollout phases and adoption metrics for an AI note-taking scribe.
  - build with: design_decks: Gamma
- **Guardrail checker with audit log for bank staff** (live_page)
  - ships: A web app that checks staff AI prompts against policy rules and logs every decision.
  - build with: coding_agents: Cursor

### grad_student_new · product.pm · room focus 6
- the reason: "i want something for fun, and intersting to do and built where i wpuld be able to get a start up from there"
- 3 projects in the raw answers, 3 kept
- kept projects following the reason (its pattern): 3 of 3
- **A live AI study-group matcher for your campus** (live_page)
  - ships: A live web app that pairs students into study groups using AI matching.
  - build with: app_builders: Lovable
- **Three startup ideas ranked by one scoring rubric** (deck_prototype)
  - ships: A deck that ranks three startup ideas and picks one to build first.
  - build with: design_decks: Gamma
- **An AI tool that turns interview notes into ranked problems** (assistant)
  - ships: A tool that turns raw user interview notes into ranked, quoted problem statements.
  - build with: coding_agents: Cursor, Claude Code

### grad_student_new · product.pm · room focus 2 parts
- the reason: "Projects where I build a working AI product prototype with Claude Code and test it with real users, not decks or essays."
- 3 projects in the raw answers, 3 kept
- kept projects following the reason (\busers?\b|\btesters?\b|usability|interview, an artifact of live_page, assistant, automation, workspace): 3 of 3
- kept projects naming the tool the reason names (Claude Code): 3 of 3
- kept projects with a test with real people: 3 of 3
- kept projects whose title or ship is what the reason does not want: 0
- **Interview notes synthesizer that cites every quote** (assistant)
  - ships: An assistant that turns raw interview notes into pain points, each backed by a quote.
  - build with: coding_agents: Claude Code
- **Study group matcher that explains each match** (live_page)
  - ships: A live app that matches classmates into study groups and explains each match in plain words.
  - build with: coding_agents: Claude Code
- **AI budgeting coach tested with six real users** (live_page)
  - ships: A working AI budgeting coach with tester ratings and a ship-or-stop note for a founder.
  - build with: coding_agents: Claude Code

### grad_student_new · product.pm · room focus above senior
- the reason: "VP of Product strategy projects"
- 3 projects in the raw answers, 3 kept
- kept projects naming a level above Senior as the person's own (fails): 0
- kept projects: 3
- **Three ranked bets for Adobe Express** (deck_prototype)
  - ships: A deck ranking three strategic bets for Adobe Express with small-business users, and what you cut.
  - build with: design_decks: Gamma
- **What Firefly means for Adobe Creative Cloud** (finding)
  - ships: A one-page finding on how Adobe weaves Firefly into Creative Cloud, and what stays uncertain.
  - build with: research: Gemini Notebook
- **A stakeholder trade-off tool for one Acrobat decision** (live_page)
  - ships: A live page scoring one Adobe Acrobat product decision through four stakeholder views, tested with users.
  - build with: app_builders: Lovable

### grad_student_new · product.pm · room focus and adjust
- the reason: "Fintech payments projects only | adjust: make it about marketing"
- 1 projects in the raw answers, 1 kept
- the rewritten card follows the adjust's sentence (marketing): yes
- it is about fintech payments (the focus): yes
- **Ranked acquisition experiments for a payments app** (deck_prototype)
  - ships: A clickable prototype ranking six marketing experiments for a payments app, three worked out.
  - build with: app_builders: Lovable, Bolt

## Drops and cost
- cases read: 88 of 88; asked this run: 3, $0.42 spent on those calls
- projects dropped: 1 of 256 (0%); cases with no project kept after the retry: 0; retries: 0
- tokens: 201427 in, 454036 out, 393200 cache read, 39320 cache written
- cost at Opus 5.5 ($4 / $20 per million in / out): $10.16 in all, $0.115 per person (one write)
