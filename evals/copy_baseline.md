# Copy baseline

Written by `node evals/copy.mjs --baseline` (evals/README.md, "The copy eval"). The rule: sentences of at most
20 words, active voice, none of utilize, leverage, facilitate, in order to, via. The three gated files must show zero; the editorial data files
are reported for the editorial pass (PLAN.md, "Later"). A quoted posting sentence (_evidence.json) is a posting's own words.

| file | strings | long | passive | stoplist |
|---|---:|---:|---:|---:|
| web/copy.js (gated) | 2542 | 0 | 0 | 0 |
| web/data/sp27_campus.json (gated) | 215 | 0 | 0 | 0 |
| web/data/games.json (gated) | 54 | 0 | 0 | 0 |
| web/data/graph_mba.json | 13820 | 72 | 52 | 17 |
| web/data/role_blurbs.json | 79 | 2 | 5 | 0 |
| web/data/graph_mba/_evidence.json | 4524 | 1994 | 138 | 141 |
| web/data/subskills_mba.json | 1590 | 0 | 0 | 3 |
| web/data/subskills.json | 325 | 0 | 0 | 1 |

## The gated files

### web/copy.js (gated)

2542 strings · 0 long · 0 passive · 0 stoplist

### web/data/sp27_campus.json (gated)

215 strings · 0 long · 0 passive · 0 stoplist

### web/data/games.json (gated)

54 strings · 0 long · 0 passive · 0 stoplist

## The editorial data files

### web/data/graph_mba.json

13820 strings · 72 long · 52 passive · 17 stoplist

**sentences over 20 words** (72, first 20)

- `skills.product_strategy.what`: 21 words: Choosing where to play and how to win: which customers, which problems, which bets, and what you will deliberately not do
- `skills.product_vision.what`: 22 words: Painting a credible picture of where the product is going in 2–5 years, vivid enough that teams can make decisions against it
- `skills.prioritization.what`: 23 words: Deciding what to do first, what to defer, and what to kill, with a rationale others can check, under constraints you don't control
- `skills.prioritization.fields.product.line`: 21 words: Prioritised a backlog of 200 requests into 4 quarterly themes with a scoring model; said no to 150 with written reasons
- `skills.prioritization.fields.supply_chain.line`: 22 words: Ranked 30 spend categories by value and supply risk into a 3-wave sourcing plan; the first wave covered 60% of addressable spend
- `skills.prd.what`: 24 words: Writing the document that tells engineering and design exactly what problem to solve, for whom, with what constraints, and how we'll know it worked
- `skills.product_lifecycle.build[0]`: 21 words: Project: ship something real end to end (a side project, a no-code tool, an internal tool) and write up each stage
- `skills.feature_definition.what`: 21 words: Deciding what's in and out of a feature so it solves the problem without ballooning: the minimum that proves the idea
- `skills.product_sense.what`: 21 words: Judgment about what makes a product good: spotting the right problem, the elegant solution, and the detail that will annoy users
- `skills.ux_design_collab.what`: 22 words: Working with designers as a partner: framing the problem, reviewing work with specifics, and understanding enough of the craft to be useful
- `skills.problem_solving.fields.people.line`: 21 words: Analysed attrition in a 500-person unit, found 2 manager spans driving 60% of exits, and fixed the structure in a quarter
- `skills.problem_solving.fields.role:ma_integration.line`: 22 words: Traced a 6-week slip in the systems migration to 2 vendor dependencies; re-planned and recovered the date for 3 of 4 sites
- `skills.problem_solving.fields.role:corp_dev.reads_as`: 21 words: Breaking a deal question into the analyses that answer it: is this target worth it, at what price, with what risks
- `skills.problem_solving.fields.role:treasury.line`: 23 words: Traced a $6M cash forecast miss to 2 collection accounts in a week; the fix held forecast error under 3% for the year
- `skills.pricing_packaging.what`: 23 words: Deciding what to charge, how to bundle features into tiers, and how the model shapes who buys and how they use the product
- `skills.gtm.fields.supply_chain.line`: 21 words: Took a new category strategy to 12 business units with a buying guide and preferred suppliers; 85% compliance in a year
- `skills.market_research.fields.role:commercial_banking_rm.line`: 22 words: Mapped 120 mid-market companies in 3 industries for the region's calling plan; 15 became clients with $40M of loans in a year
- `skills.sales_enablement.what`: 21 words: Giving sales and customer-facing teams what they need to sell and support the product: training, materials, and a feedback channel back
- `skills.customer_interviews.what`: 23 words: Talking to users one-on-one to learn how they actually behave and what they struggle with, without leading them to the answer you want
- `skills.personas_jtbd.what`: 26 words: Describing who you are building for in a way that is specific enough to change decisions: segments, personas, and the jobs they hire the product for

**passive constructions** (52, first 20)

- `kinds.practice.how`: were trusted — "Say who you worked with, how many, and what you were trusted with."
- `kinds.behaviour.meaning`: was done — "A way of working that every field asks for and no one lists. Shown through how the other work was done."
- `skills.prioritization.fields.people.line`: were filled — "Sorted 45 open requisitions with business leaders into 3 tiers; the 12 critical roles were filled within a quarter."
- `skills.prd.subskills[4].example`: is written — "Walk engineering through the doc before a line of code is written."
- `skills.feature_definition.build[2]`: is being planned — "At work: propose the smaller first release of whatever is being planned."
- `skills.feature_definition.build[2]`: being planned — "At work: propose the smaller first release of whatever is being planned."
- `skills.ux_design_collab.subskills[3].example`: is justified — "Know when a new pattern is justified versus reusing the system."
- `skills.problem_solving.fields.impact.reads_as`: be costed — "Breaking a regulatory or climate question into parts that can be costed, argued and acted on."
- `skills.positioning_messaging.what`: is described — "Deciding how the product is described: to whom, against what alternative, and why it is better, in words customers repeat."
- `skills.positioning_messaging.fields.product.reads_as`: is described — "How the product is described: the value proposition and the narrative marketing and sales repeat."
- `skills.business_case.fields.finance.line`: were cut — "Reviewed 25 capital requests a year; 6 were cut, saving $12M."
- `skills.business_case.fields.product.reads_as`: be measured — "The case for a product bet: the size of the prize, the cost and how it will be measured."
- `skills.business_case.fields.product.line`: was funded — "Wrote the business case for a new pricing tier; it was funded and added $4M ARR in a year."
- `skills.customer_interviews.ladder.lead`: is funded — "Ensures continuous discovery is funded and practiced across teams."
- `skills.personas_jtbd.build[2]`: are backed — "At work: audit whether the current personas are backed by data; propose fixes."
- `skills.metrics_kpis.fields.consulting_strategy.reads_as`: is tracked — "The scorecard a transformation is tracked on: baseline, targets and the value delivered."
- `skills.metrics_kpis.fields.finance.reads_as`: are defined — "Management reporting KPIs: the numbers in the monthly package and how they are defined."
- `skills.data_modeling.what`: is structured — "Understanding how data is structured, moved, and governed: pipelines, warehouses, schemas, quality, and ownership."
- `skills.technical_fluency.what`: is built — "Understanding how software is built well enough to make good trade-offs with engineers, without needing to write the code yourself."
- `skills.technical_fluency.subskills[1].example`: is handled — "Read the PR to check the edge case is handled instead of asking."

**stoplist words (utilize, leverage, facilitate, in order to, via)** (17)

- `skills.launch.signals[0]`: via — "Launched the new onboarding to 100% in 3 weeks with no P1 incidents via a staged rollout."
- `skills.growth_loops.signals[0]`: via — "Owned activation; day-7 retention rose from 31% to 44% via onboarding redesign."
- `skills.communication.subskills[4].name`: facilitate — "Listening & facilitation"
- `skills.collaboration.fields.banking_investing.line`: leverage — "Coordinated a 9-person deal team across M&A, leveraged finance and counsel to close a $350M acquisition in 4 months."
- `skills.figma.signals[1]`: facilitate — "Facilitated journey-mapping workshops in Miro with 20 stakeholders."
- `skills.credit_analysis.build.bank[0]`: leverage — "Read "The Credit Risk Evaluation Process" in the OCC handbook Rating Credit Risk. Note cash flow, liquidity and leverage."
- `skills.client_coverage.build.bank[1]`: leverage — "Read "The Credit Risk Evaluation Process" in the OCC handbook Rating Credit Risk. Note cash flow, liquidity and leverage."
- `skills.lean_six_sigma.subskills[4].example`: facilitate — "You facilitate Kaizen events with employees, customers, and suppliers."
- `skills.succession_workforce_planning.subskills[8].example`: facilitate — "You facilitate talent review and calibration sessions to identify high-potential talent for succession planning."
- `skills.learning_design.what`: facilitate — "Designing and delivering training: needs analysis, curricula, facilitation and measuring whether it worked."
- `skills.learning_design.subskills[0].name`: facilitate — "Workshop and session facilitation"
- `skills.learning_design.subskills[8].example`: facilitate — "You design curricula, facilitator guides, and job aids using instructional-design principles."
- `skills.leadership_dev_coaching.how_shown.verbs[3]`: facilitate — "facilitated"
- `skills.leadership_dev_coaching.subskills[0].example`: facilitate — "You facilitate talent reviews and succession planning."
- `skills.leadership_dev_coaching.subskills[6].example`: facilitate — "You facilitate leadership assessments and development planning."
- `skills.governance_design.subskills[5].name`: facilitate — "Decision forum facilitation"
- `skills.resource_planning.how_shown.measures[1]`: utilize — "utilisation"

### web/data/role_blurbs.json

79 strings · 2 long · 5 passive · 0 stoplist

**sentences over 20 words** (2)

- `_note`: 25 words: One sentence per role on what the person does, shown under the title on the role page and under each role on a field page
- `product.product_engineer`: 21 words: Builds the feature end to end, spec to shipped code, with AI coding tools; owns what it does to the numbers

**passive constructions** (5)

- `_note`: are keyed — "One sentence per role on what the person does, shown under the title on the role page and under each role on a field page. Hand-written 202…"
- `pmm`: is described — "Decides how a product is described and sold: positioning, launches, what sales says."
- `governance`: is run — "Runs the policies, committees and controls that decide how the company is run."
- `product.pmm`: is described — "Decides how a product is described and sold: positioning, launches, what sales says."
- `product.product_analyst`: is used — "Measures how a product is used and tells the team what to change."

### web/data/graph_mba/_evidence.json

4524 strings · 1994 long · 138 passive · 141 stoplist

**sentences over 20 words** (1994, first 20)

- `roadmap.staff[0]`: 38 words: Act as a key contributor to the roadmap for all categories of Qualcomm Snapdragon chipsets: - Participate in synchronizing the Technology IP roadmaps…
- `roadmap.staff[2]`: 21 words: Product strategy and roadmap: Define the vision, strategy and roadmap for developer experiences across Business Applications in Work IQ and Dataverse
- `roadmap.senior[0]`: 22 words: Define the roadmap to deliver technology that supports industry efforts to save children, including owning the roadmap for the Child Safety toolkit
- `roadmap.senior[1]`: 22 words: Product Strategy & Roadmap: Own the end-to-end product strategy, vision, and 12-18 month roadmap for Muon Space’s Information Systems and internal to…
- `roadmap.senior[3]`: 23 words: Provides input into GARS product roadmaps and takes an active role in agile planning and documentation for minimum viable products and long-term road…
- `roadmap.early[0]`: 26 words: Business Case Analyses, Business Needs, Business Outcomes, Business Processes, Collaboration, Cross-Functional Teamwork, Product Discovery, Product M…
- `roadmap.early[1]`: 24 words: Inform the roadmap: Share fraud patterns, product gaps and pricing signals from AI platforms with Product and leadership to shape our AI fraud roadmap
- `roadmap.early[3]`: 22 words: Developing technology roadmaps in conjunction with product lines within the company, and executing IRAD, CRAD, and programs in support of those roadm…
- `roadmap.lead[0]`: 21 words: Drive dual-roadmap alignment: translate Microsoft's capability and platform changes into internal roadmap asks, and translate ServiceNow's platform r…
- `roadmap.lead[3]`: 22 words: Vision and roadmap: set the multi-year roadmap and investment plan for People products, grounded in business outcomes, employee experience and data q…
- `product_strategy.early[1]`: 23 words: Lead commercial transformation in support of broader product strategy - Collaborate with leadership to shape commercial strategy including GTM narrat…
- `product_strategy.early[3]`: 32 words: As a Product Strategy Associate on the Asset Management Product Strategy and Development team you will collaborate with the Americas Product Strategy…
- `product_strategy.senior[0]`: 21 words: 6+ years of management consulting experience in corporate strategy, business unit strategy, strategic planning, growth strategy, commercial strategy,…
- `product_strategy.senior[2]`: 39 words: The Senior Manager of Product Strategy , will lead product strategy initiatives and act as the main point of contact for the Product Strategy team fo…
- `product_strategy.senior[3]`: 21 words: Communicate and gain support for product vision and strategy and drive organizational alignment to drive execution of product strategies and roadmaps
- `product_strategy.staff[0]`: 21 words: Experience developing business strategy, portfolio strategy, pricing strategy, product strategy, or growth strategies within technology, devices, har…
- `product_strategy.staff[1]`: 25 words: Strategic Thinking: Strong strategic planning and market analysis skills, with the ability to synthesize customer insights, competitive dynamics, and…
- `product_strategy.staff[2]`: 22 words: We're looking for a Principal Product Manager – Technical to set the long-term vision and technical product strategy for these SPS seller experiences
- `product_strategy.staff[3]`: 21 words: Drive the data strategy and execution; maintain keen awareness of industry landscape and directly inform FIS go-to-market efforts and product strategy
- `product_strategy.lead[1]`: 28 words: The Strategic Planning Senior Director is a senior leadership role responsible for driving enterprise strategic planning and ensuring alignment of st…

**passive constructions** (138, first 20)

- `prioritization.early[1]`: are prioritized — "Oversee division-wide portfolio governance, including the global prioritization process and Resource Prioritization Management (RPM), to en…"
- `prioritization.early[1]`: are deployed — "Oversee division-wide portfolio governance, including the global prioritization process and Resource Prioritization Management (RPM), to en…"
- `feature_definition.senior[2]`: is fast paced — "Our work is fast paced and dynamic, driving engagement across product architecture, feature definition and program execution across multipl…"
- `feature_definition.staff[2]`: be hosted — "Define requirements for our unified deployment platform, including the capabilities needed before tenants can be hosted in a unified deploy…"
- `gtm.early[2]`: is not required — "1+ years of experience and strong interest in pharmaceutical, MedTech, or biotech commercial topics such as launch planning, market access,…"
- `customer_success.early[3]`: is composed — "The Customer Success organization is composed of four teams: pre-sales, customer success management, account management and support."
- `partnerships.early[2]`: be a trusted — "This candidate will be a trusted advisor for our OEM and ISV partnerships and will be focusing on driving a successful GTM business strateg…"
- `partnerships.early[2]`: be measured — "This candidate will be a trusted advisor for our OEM and ISV partnerships and will be focusing on driving a successful GTM business strateg…"
- `customer_interviews.early[1]`: is written — "Communication is written first: clear, brief updates in Slack and Salesforce, with live time reserved for account strategy and customer con…"
- `user_research.senior[2]`: are well-organized — "Support the execution of qualitative research (e.g., ethnographies, co-creation, exploratory studies), ensuring outputs are well-organized,…"
- `discovery.senior[1]`: be done — "Document customer workflows, jobs to be done, pain points, buying criteria, regulatory expectations, personas, and willingness-to-pay hypot…"
- `technical_fluency.senior[3]`: is highly valued — "An MBA or a mandatory computer science degree (though a technical background is highly valued, we care about what you can build, not your c…"
- `technical_fluency.staff[0]`: is also valued — "Bachelor’s or Master’s degree in Computer Science, Engineering, or a related technical discipline; an MBA, advanced technical degree, or eq…"
- `technical_fluency.early[1]`: be considered — "An R&D Engineering background is beneficial, though candidates with a non-technical background, including Software/Computer Science, may al…"
- `automotive_autonomy.senior[0]`: be kept — "Experience in environments where physical asset state and software state must be kept reconciled, in autonomous vehicles, automotive, EV, r…"
- `consumer.early[0]`: is preferred — "Experience in consumer technology, mobile apps, subscriptions, gaming, entertainment, or other B2C digital products is preferred"
- `energy_industrial.early[3]`: is strongly preferred — "A&D and manufacturing exposure: Experience in aerospace, defense, or industrial manufacturing (Primes, OEMs, Tier 1/2 suppliers, or large i…"
- `influence.staff[1]`: are skilled — "You are skilled at influencing without authority, building trust with Product, Policy, Legal, Investigations, and regional partners to driv…"
- `communication.early[0]`: is preferred — "Effective communication skills including clear and concise written and oral communication • Excellent written and verbal communication/pres…"
- `exec_communication.staff[3]`: are realized — "QBR Cadence & Account Growth: Lead structured Quarterly Business Reviews (QBRs) and executive steering committees to ensure joint milestone…"

**stoplist words (utilize, leverage, facilitate, in order to, via)** (141, first 20)

- `product_vision.early[1]`: leverage — "Strategic Vision: Ability to develop and articulate a strategic vision for leveraging Marketing Cloud capabilities to drive business outcom…"
- `prioritization.early[0]`: via — "Drive impact via ruthless prioritization by clearly defining problems, solution options forward, clarity on both business & technical trade…"
- `prioritization.staff[3]`: utilize — "Ambiguity to Execution: A demonstrated ability to lead ambiguous product spaces from zero to strategy, through execution, utilizing data an…"
- `feature_definition.senior[1]`: leverage — "Warehouse MVP: Deliver a WMS MVP focused on highest-leverage workflows: receiving, putaway, replenishment, pick/pack, ship confirmation, cy…"
- `ux_design_collab.early[3]`: facilitate — "Rapid Prototyping: Figma or Balsamiq for UI and UX wireframing; Retool or Appsmith for low-code functional prototype development; Miro or F…"
- `problem_solving.senior[2]`: utilize — "Proven business analytical skills (ability to utilize critical thinking and analytical skills to identify issues and trends, develop soluti…"
- `user_research.lead[3]`: leverage — "Leverage quantitative and qualitative insights, customer research, and financial analysis to find opportunities, prioritize investments, an…"
- `discovery.early[3]`: facilitate — "Facilitate discovery sessions, stakeholder interviews, and process reviews to understand operating needs, pain points, controls, and desire…"
- `surveys_feedback.staff[3]`: leverage — "Leverage AI to draft PRDs, map user flows, validate product launch readiness, synthesize research and customer feedback, produce competitiv…"
- `metrics_kpis.early[2]`: utilize — "Dashboards and metrics: Build and maintain dashboards and interactive tools covering portfolio KPIs (cost per seat, cost per sq ft, utiliza…"
- `metrics_kpis.lead[2]`: leverage — "KPIs and dashboards: Develop and refine KPIs, scorecards, dashboards, and analytical frameworks that highlight trends, track operating leve…"
- `data_driven.staff[1]`: leverage — "You will be responsible for driving innovation and leveraging data and insights to develop fair, and data informed compensation solutions, …"
- `ab_testing.lead[2]`: leverage — "Experimentation : Establish and scale a culture of experimentation by leveraging A/B testing, customer research, and analytics to validate …"
- `sql.lead[2]`: in order to — "Experience with SQL, ETL/data pipelines, excel, and BI Tools (Looker or equivalent in order to properly query data sets for data cleanlines…"
- `data_modeling.lead[3]`: utilize — "Enterprise data architecture utilizing Snowflake, Databricks, data lakes, data warehouses, master data management, metadata management, AI …"
- `statistics.early[2]`: utilize — "Monitor and Review historical usage trends, research demand drivers, utilize forecast data ad statistical forecast models, analyze auto gen…"
- `financial_analysis.early[0]`: utilize — "Creates and utilizes analytical financial models, including financial projections, discounted cash flow analysis, leveraged buyout analysis…"
- `financial_analysis.early[0]`: leverage — "Creates and utilizes analytical financial models, including financial projections, discounted cash flow analysis, leveraged buyout analysis…"
- `financial_analysis.early[1]`: leverage — "Experience building and analyzing financial models, such as Discounted Cash Flows (DCF), Leveraged Buyout (LBO) models, 13-Week Cash Flow f…"
- `genai_llm.early[2]`: leverage — "You'll design and implement GenAI/LLM solutions leveraging models such as Claude, GPT, Gemini, Llama, and Mistral — selecting the right app…"

### web/data/subskills_mba.json

1590 strings · 0 long · 0 passive · 3 stoplist

**stoplist words (utilize, leverage, facilitate, in order to, via)** (3)

- `learning_design[0].name`: facilitate — "Workshop and session facilitation"
- `communication[4].name`: facilitate — "Listening & facilitation"
- `governance_design[5].name`: facilitate — "Decision forum facilitation"

### web/data/subskills.json

325 strings · 0 long · 0 passive · 1 stoplist

**stoplist words (utilize, leverage, facilitate, in order to, via)** (1)

- `communication[4].name`: facilitate — "Listening & facilitation"
