# Extraction baseline: the TECH role set

Produced by `pipeline/experiments/role_coverage.py` on 2026-12-17 from `data/processed/jobs_tech.json` (18,818 postings, United States; 158 skills, 61 of them specific to this role set). Shares are the fraction of a role's postings whose title or cleaned description matches a skill's patterns, with each employer held to 5% of a role. "Defines the role" lists skills on at least 80% of the role's postings and at least 2.5 times as common as in other roles: the role's own field. Roles marked * have fewer than 60 postings. Regenerate after any taxonomy change.

## Per role

| # | role | postings | employers | skills per posting (median) | role-set skills per posting (median) | defines the role | most asked beyond that |
|---|---|---|---|---|---|---|---|
| 1 | Software Engineer | 9,217 | 1033 | 22 | 4 | – | Ownership & bias for action 75%, Collaboration & teamwork 73%, CS / engineering degree or background 66%, Written & verbal communication 64%, APIs & integrations 63%, SDLC, DevOps & CI/CD 59%, Cloud platforms 58%, Technical fluency 56%, Bachelor's degree 55%, Systems & architecture 49%, Cross-functional leadership 46%, Python / R / scripting 45% |
| 2 | ML / AI Engineer | 3,088 | 608 | 24 | 5 | – | Generative AI / LLMs & agents 83%, Ownership & bias for action 78%, AI / machine learning 76%, CS / engineering degree or background 70%, Collaboration & teamwork 69%, Python / R / scripting 69%, Technical fluency 64%, Written & verbal communication 58%, Cloud platforms 57%, APIs & integrations 54%, SDLC, DevOps & CI/CD 49%, Bachelor's degree 49% |
| 3 | Data Engineer | 1,270 | 422 | 26 | 5 | Data modeling & pipelines 98% | Ownership & bias for action 77%, Cloud platforms 74%, SQL 73%, Python / R / scripting 71%, Written & verbal communication 69%, Collaboration & teamwork 68%, CS / engineering degree or background 63%, Bachelor's degree 59%, Technical fluency 59%, SDLC, DevOps & CI/CD 56%, Stakeholder management 55%, APIs & integrations 53% |
| 4 | Security Engineer | 2,532 | 597 | 24 | 5 | Security & privacy 97% | Ownership & bias for action 77%, Cloud platforms 72%, Written & verbal communication 71%, Collaboration & teamwork 67%, SDLC, DevOps & CI/CD 65%, Bachelor's degree 57%, Technical fluency 56%, CS / engineering degree or background 53%, Risk & dependency management 52%, Detection and incident response 52%, Python / R / scripting 50%, APIs & integrations 46% |
| 5 | Product / UX Designer | 1,139 | 413 | 21 | 4 | – | Written & verbal communication 78%, Collaboration & teamwork 77%, Ownership & bias for action 70%, Prototyping 66%, Cross-functional leadership 61%, Product sense & judgment 59%, Interaction design 56%, Design systems 52%, Stakeholder management 48%, Visual design 47%, Figma / design tools 45%, AI tooling in daily work 44% |
| 6 | UX Researcher | 86 | 48 | 22 | 1 | User research 90%, Data-driven decision making 87% | Cross-functional leadership 82%, Written & verbal communication 81%, Surveys & feedback loops 70%, Collaboration & teamwork 68%, Stakeholder management 64%, Ownership & bias for action 59%, Influence without authority 56%, Customer obsession / user empathy 56%, AI tooling in daily work 52%, Adaptability & fast-paced environments 46%, Prioritization & trade-offs 45%, Generative AI / LLMs & agents 44% |
| 7 | In-house Counsel | 1,486 | 483 | 17 | 4 | JD / law degree 92% | Written & verbal communication 84%, Collaboration & teamwork 81%, Influence without authority 75%, Ownership & bias for action 67%, Stakeholder management 59%, Regulated industries & compliance 55%, Cross-functional leadership 47%, Risk & dependency management 45%, Litigation and disputes 45%, Commercial contracts 41%, Managing outside counsel 41%, Structured problem solving 39% |

## Per skill

| skill | cluster | all postings | asked most by |
|---|---|---|---|
| Roadmapping (shared) | craft | 17.4% | UX Researcher 41%, ML / AI Engineer 20%, Software Engineer 18%, Data Engineer 18% |
| Product strategy (shared) | craft | 10.3% | UX Researcher 41%, Product / UX Designer 27%, In-house Counsel 14%, Security Engineer 11% |
| Product vision (shared) | craft | 3.7% | Product / UX Designer 16%, UX Researcher 4%, Data Engineer 3%, ML / AI Engineer 3% |
| Prioritization & trade-offs (shared) | craft | 28.9% | UX Researcher 45%, Security Engineer 34%, Product / UX Designer 31%, Data Engineer 30% |
| PRDs & requirements writing (shared) | craft | 17.0% | Data Engineer 29%, Software Engineer 20%, Product / UX Designer 18%, ML / AI Engineer 13% |
| End-to-end product lifecycle (shared) | craft | 9.6% | Product / UX Designer 35%, UX Researcher 20%, Software Engineer 9%, ML / AI Engineer 8% |
| Product launches (shared) | craft | 9.4% | Product / UX Designer 21%, UX Researcher 16%, Software Engineer 11%, In-house Counsel 9% |
| Feature definition & scoping (shared) | craft | 2.1% | Software Engineer 2%, Product / UX Designer 2%, ML / AI Engineer 2%, Security Engineer 2% |
| Customer obsession / user empathy (shared) | craft | 17.6% | UX Researcher 56%, Product / UX Designer 41%, Software Engineer 18%, ML / AI Engineer 16% |
| Product sense & judgment (shared) | craft | 15.0% | Product / UX Designer 59%, UX Researcher 43%, Software Engineer 14%, Security Engineer 11% |
| UX & design collaboration (shared) | craft | 2.8% | UX Researcher 31%, Product / UX Designer 14%, Software Engineer 3%, ML / AI Engineer 1% |
| Structured problem solving (shared) | craft | 40.2% | Data Engineer 45%, Software Engineer 42%, Product / UX Designer 41%, Security Engineer 40% |
| OKRs & goal setting (shared) | craft | 1.4% | UX Researcher 3%, Product / UX Designer 2%, Software Engineer 2%, Security Engineer 1% |
| Pricing & packaging (shared) | gtm | 4.9% | In-house Counsel 7%, UX Researcher 6%, Software Engineer 6%, Product / UX Designer 5% |
| Go-to-market strategy (shared) | gtm | 3.7% | In-house Counsel 10%, Data Engineer 6%, UX Researcher 5%, Product / UX Designer 4% |
| Market & competitive analysis (shared) | gtm | 4.0% | UX Researcher 22%, Product / UX Designer 10%, Data Engineer 4%, In-house Counsel 4% |
| Positioning & messaging (shared) | gtm | 1.7% | UX Researcher 15%, Product / UX Designer 7%, In-house Counsel 2%, Software Engineer 1% |
| Sales enablement & field partnership (shared) | gtm | 2.3% | In-house Counsel 9%, Product / UX Designer 3%, UX Researcher 3%, ML / AI Engineer 2% |
| Customer success & support partnership (shared) | gtm | 4.5% | UX Researcher 6%, Software Engineer 5%, Data Engineer 4%, Product / UX Designer 4% |
| Partnerships & ecosystem (shared) | gtm | 9.7% | In-house Counsel 27%, Security Engineer 10%, UX Researcher 10%, Product / UX Designer 9% |
| Business cases & ROI (shared) | gtm | 1.5% | Data Engineer 2%, ML / AI Engineer 2%, UX Researcher 2%, Software Engineer 1% |
| P&L / revenue ownership (shared) | gtm | 2.1% | Data Engineer 4%, In-house Counsel 3%, Software Engineer 2%, ML / AI Engineer 2% |
| Growth, funnels & retention (shared) | gtm | 6.6% | UX Researcher 14%, Data Engineer 12%, Product / UX Designer 11%, In-house Counsel 6% |
| Customer interviews (shared) | discovery | 1.0% | UX Researcher 9%, Product / UX Designer 5%, Software Engineer 1%, ML / AI Engineer 1% |
| User research (shared) | discovery | 3.3% | UX Researcher 90%, Product / UX Designer 31%, ML / AI Engineer 3%, Security Engineer 1% |
| Product discovery & validation (shared) | discovery | 12.6% | UX Researcher 41%, Product / UX Designer 28%, ML / AI Engineer 17%, In-house Counsel 16% |
| Personas & segmentation (shared) | discovery | 4.7% | UX Researcher 35%, Security Engineer 10%, Product / UX Designer 10%, ML / AI Engineer 5% |
| Surveys & feedback loops (shared) | discovery | 5.8% | UX Researcher 70%, Product / UX Designer 13%, ML / AI Engineer 9%, Software Engineer 5% |
| Metrics & KPIs (shared) | analytics | 21.7% | Data Engineer 37%, UX Researcher 30%, ML / AI Engineer 26%, Security Engineer 25% |
| Data-driven decision making (shared) | analytics | 17.1% | UX Researcher 87%, Data Engineer 42%, ML / AI Engineer 22%, Product / UX Designer 17% |
| A/B testing & experimentation (shared) | analytics | 15.6% | UX Researcher 39%, ML / AI Engineer 36%, Product / UX Designer 22%, Data Engineer 14% |
| SQL (shared) | technical | 16.0% | Data Engineer 73%, Software Engineer 16%, UX Researcher 15%, ML / AI Engineer 13% |
| Python / R / scripting (shared) | technical | 45.4% | Data Engineer 71%, ML / AI Engineer 69%, Security Engineer 50%, Software Engineer 45% |
| Data modeling & pipelines (shared) | technical | 31.6% | Data Engineer 98%, ML / AI Engineer 42%, Software Engineer 30%, Security Engineer 17% |
| Statistics & forecasting (shared) | analytics | 13.4% | UX Researcher 40%, ML / AI Engineer 28%, Data Engineer 24%, Software Engineer 12% |
| Financial modeling & analysis (shared) | analytics | 1.8% | Data Engineer 6%, ML / AI Engineer 2%, Software Engineer 2%, In-house Counsel 1% |
| Technical fluency (shared) | technical | 51.6% | ML / AI Engineer 64%, Data Engineer 59%, Software Engineer 56%, Security Engineer 56% |
| APIs & integrations (shared) | technical | 51.9% | Software Engineer 63%, ML / AI Engineer 54%, Data Engineer 53%, Security Engineer 46% |
| Systems & architecture (shared) | technical | 37.3% | Software Engineer 49%, ML / AI Engineer 42%, Data Engineer 38%, Security Engineer 21% |
| Cloud platforms (shared) | technical | 53.9% | Data Engineer 74%, Security Engineer 72%, Software Engineer 58%, ML / AI Engineer 57% |
| AI / machine learning (shared) | technical | 28.2% | ML / AI Engineer 76%, Data Engineer 42%, Software Engineer 19%, Security Engineer 17% |
| Generative AI / LLMs & agents (shared) | technical | 46.3% | ML / AI Engineer 83%, UX Researcher 44%, Data Engineer 44%, Product / UX Designer 43% |
| Mobile platforms (shared) | technical | 12.1% | Product / UX Designer 24%, Software Engineer 14%, Security Engineer 11%, ML / AI Engineer 9% |
| Security & privacy (shared) | technical | 38.2% | Security Engineer 97%, Data Engineer 44%, Software Engineer 31%, ML / AI Engineer 28% |
| SDLC, DevOps & CI/CD (shared) | technical | 49.8% | Security Engineer 65%, Software Engineer 59%, Data Engineer 56%, ML / AI Engineer 49% |
| Hardware, devices & embedded (shared) | technical | 29.8% | Security Engineer 40%, ML / AI Engineer 37%, Software Engineer 32%, Product / UX Designer 13% |
| Networking & connectivity (shared) | technical | 11.9% | Security Engineer 25%, Software Engineer 13%, Data Engineer 7%, ML / AI Engineer 6% |
| Automotive, autonomy & robotics (shared) | domain | 12.6% | ML / AI Engineer 17%, Security Engineer 14%, Software Engineer 14%, Data Engineer 8% |
| Payments, fintech & banking (shared) | domain | 24.2% | In-house Counsel 37%, Security Engineer 29%, Product / UX Designer 23%, Software Engineer 23% |
| Healthcare & life sciences (shared) | domain | 20.8% | Data Engineer 28%, In-house Counsel 24%, Software Engineer 21%, ML / AI Engineer 20% |
| E-commerce, retail & marketplaces (shared) | domain | 9.4% | Product / UX Designer 15%, UX Researcher 14%, In-house Counsel 11%, Software Engineer 9% |
| Supply chain, logistics & operations (shared) | domain | 17.2% | Data Engineer 40%, In-house Counsel 26%, Security Engineer 20%, UX Researcher 17% |
| Advertising & media (shared) | domain | 10.1% | ML / AI Engineer 13%, Data Engineer 11%, Software Engineer 11%, Security Engineer 8% |
| Enterprise SaaS & B2B (shared) | domain | 18.5% | Product / UX Designer 27%, Security Engineer 24%, UX Researcher 21%, ML / AI Engineer 17% |
| Consumer products & B2C (shared) | domain | 7.0% | Product / UX Designer 19%, UX Researcher 15%, ML / AI Engineer 7%, In-house Counsel 7% |
| Energy, industrial & manufacturing (shared) | domain | 14.9% | Product / UX Designer 20%, Software Engineer 17%, In-house Counsel 14%, Security Engineer 11% |
| Telecommunications (shared) | domain | 3.3% | Software Engineer 4%, In-house Counsel 4%, Data Engineer 4%, Security Engineer 2% |
| Developer tools & infrastructure products (shared) | domain | 21.4% | Data Engineer 31%, ML / AI Engineer 28%, Software Engineer 23%, Security Engineer 17% |
| Regulated industries & compliance (shared) | domain | 24.1% | In-house Counsel 55%, Security Engineer 41%, Data Engineer 22%, Software Engineer 19% |
| Cross-functional leadership (shared) | leadership | 46.8% | UX Researcher 82%, Product / UX Designer 61%, Data Engineer 51%, In-house Counsel 47% |
| Stakeholder management (shared) | leadership | 37.5% | UX Researcher 64%, In-house Counsel 59%, Data Engineer 55%, Product / UX Designer 48% |
| Influence without authority (shared) | leadership | 31.4% | In-house Counsel 75%, UX Researcher 56%, Product / UX Designer 43%, Security Engineer 29% |
| Written & verbal communication (shared) | leadership | 67.0% | In-house Counsel 84%, UX Researcher 81%, Product / UX Designer 78%, Security Engineer 71% |
| Executive communication & reviews (shared) | leadership | 7.5% | UX Researcher 19%, In-house Counsel 16%, Security Engineer 12%, Product / UX Designer 9% |
| People management & coaching (shared) | leadership | 21.2% | Software Engineer 24%, UX Researcher 21%, Data Engineer 21%, Product / UX Designer 20% |
| Ownership & bias for action (shared) | leadership | 74.7% | ML / AI Engineer 78%, Security Engineer 77%, Data Engineer 77%, Software Engineer 75% |
| Adaptability & fast-paced environments (shared) | leadership | 32.6% | UX Researcher 46%, Product / UX Designer 34%, Software Engineer 33%, Security Engineer 33% |
| Collaboration & teamwork (shared) | leadership | 72.1% | In-house Counsel 81%, Product / UX Designer 77%, Software Engineer 73%, ML / AI Engineer 69% |
| Customer & executive-facing engagement (shared) | leadership | 12.5% | ML / AI Engineer 18%, UX Researcher 14%, Security Engineer 13%, In-house Counsel 13% |
| Agile / Scrum (shared) | delivery | 18.4% | Data Engineer 27%, Software Engineer 24%, ML / AI Engineer 13%, Product / UX Designer 12% |
| Program & project management (shared) | delivery | 26.5% | UX Researcher 37%, Product / UX Designer 33%, Security Engineer 30%, In-house Counsel 28% |
| Risk & dependency management (shared) | delivery | 26.5% | Security Engineer 52%, In-house Counsel 45%, Software Engineer 22%, Data Engineer 22% |
| Execution & delivery (shared) | delivery | 33.8% | Product / UX Designer 43%, In-house Counsel 37%, Data Engineer 35%, Software Engineer 35% |
| Process design & operational rigor (shared) | delivery | 30.2% | Data Engineer 36%, Software Engineer 33%, Security Engineer 32%, In-house Counsel 27% |
| Quality, testing & acceptance (shared) | delivery | 16.6% | Software Engineer 24%, Data Engineer 18%, ML / AI Engineer 13%, Security Engineer 6% |
| Vendor, budget & contract management (shared) | delivery | 8.9% | In-house Counsel 23%, Security Engineer 11%, Data Engineer 11%, UX Researcher 9% |
| Jira / Confluence / Asana / Linear (shared) | tools | 7.4% | Data Engineer 9%, Software Engineer 9%, Security Engineer 8%, ML / AI Engineer 6% |
| Figma / design tools (shared) | tools | 3.4% | Product / UX Designer 45%, UX Researcher 13%, Software Engineer 1%, ML / AI Engineer 1% |
| Analytics tools (Amplitude, Mixpanel, GA, Looker, Tableau) (shared) | tools | 6.6% | Data Engineer 39%, UX Researcher 9%, Security Engineer 5%, Software Engineer 5% |
| Experimentation & feature-flag tools (shared) | tools | 1.0% | Software Engineer 2%, ML / AI Engineer 1%, Product / UX Designer 1%, Security Engineer 0% |
| Office suite (Excel, PowerPoint, Google Workspace) (shared) | tools | 5.9% | UX Researcher 11%, In-house Counsel 11%, Product / UX Designer 11%, Security Engineer 7% |
| CRM & GTM tools (Salesforce, HubSpot, Gong) (shared) | tools | 5.1% | In-house Counsel 7%, Data Engineer 6%, Product / UX Designer 6%, ML / AI Engineer 5% |
| AI tooling in daily work (shared) | tools | 28.3% | UX Researcher 52%, Product / UX Designer 44%, ML / AI Engineer 30%, Data Engineer 30% |
| Prior product management experience (shared) | credentials | 0.4% | Product / UX Designer 1%, ML / AI Engineer 0%, Data Engineer 0%, Software Engineer 0% |
| Bachelor's degree (shared) | credentials | 49.8% | Data Engineer 59%, Security Engineer 57%, Software Engineer 55%, ML / AI Engineer 49% |
| Master's / MBA (shared) | credentials | 23.8% | UX Researcher 41%, ML / AI Engineer 41%, Data Engineer 23%, Software Engineer 23% |
| PhD / research background (shared) | credentials | 11.6% | UX Researcher 31%, ML / AI Engineer 31%, In-house Counsel 12%, Security Engineer 9% |
| CS / engineering degree or background (shared) | credentials | 56.8% | ML / AI Engineer 70%, Software Engineer 66%, Data Engineer 63%, Security Engineer 53% |
| Startup / scale-up experience (shared) | credentials | 14.0% | Product / UX Designer 17%, Software Engineer 16%, ML / AI Engineer 13%, In-house Counsel 12% |
| Large-scale / big-tech experience (shared) | credentials | 18.8% | ML / AI Engineer 22%, Security Engineer 19%, Software Engineer 19%, Data Engineer 18% |
| Consulting / banking / finance background (shared) | credentials | 1.2% | UX Researcher 7%, ML / AI Engineer 2%, Product / UX Designer 2%, In-house Counsel 2% |
| Security clearance / citizenship (shared) | credentials | 7.6% | Security Engineer 13%, Software Engineer 8%, Data Engineer 7%, ML / AI Engineer 6% |
| Employment law & HR compliance | people | 2.5% | In-house Counsel 11%, Security Engineer 3%, ML / AI Engineer 2%, Data Engineer 2% |
| Third-party & vendor risk | risk | 1.1% | Security Engineer 6%, In-house Counsel 2%, Software Engineer 0%, ML / AI Engineer 0% |
| Regulatory analysis & change management | risk | 3.2% | In-house Counsel 25%, Security Engineer 4%, Data Engineer 1%, Software Engineer 1% |
| Policy development & management | risk | 4.2% | In-house Counsel 14%, Security Engineer 12%, UX Researcher 4%, Data Engineer 2% |
| Security compliance frameworks (SOC 2, ISO 27001, NIST) | risk | 8.5% | Security Engineer 37%, Software Engineer 5%, ML / AI Engineer 3%, In-house Counsel 3% |
| Data governance & stewardship | risk | 8.2% | Data Engineer 48%, ML / AI Engineer 8%, Security Engineer 7%, Software Engineer 5% |
| AI governance & responsible AI | risk | 7.1% | ML / AI Engineer 17%, Security Engineer 9%, In-house Counsel 9%, UX Researcher 6% |
| Technology & cyber risk | risk | 4.8% | Security Engineer 24%, Software Engineer 2%, In-house Counsel 2%, ML / AI Engineer 2% |
| Board & committee governance | risk | 1.6% | In-house Counsel 13%, Security Engineer 1%, Data Engineer 1%, Software Engineer 1% |
| Dashboards & data visualisation | analytics | 10.6% | Data Engineer 29%, UX Researcher 23%, Product / UX Designer 11%, Software Engineer 10% |
| GRC platforms (Archer, ServiceNow GRC, OneTrust, Vanta) | tools | 0.7% | Security Engineer 4%, UX Researcher 1%, In-house Counsel 0%, Product / UX Designer 0% |
| BI development tools (DAX, Power Query, SSRS, Qlik) | tools | 2.2% | Data Engineer 19%, ML / AI Engineer 2%, Software Engineer 1%, Product / UX Designer 0% |
| JD / law degree | credentials | 7.7% | In-house Counsel 92%, Security Engineer 1%, Data Engineer 1%, ML / AI Engineer 0% |
| Java / JVM languages | tools | 19.6% | Software Engineer 27%, Data Engineer 26%, ML / AI Engineer 17%, Security Engineer 12% |
| JavaScript / TypeScript | tools | 18.2% | Software Engineer 28%, ML / AI Engineer 16%, Security Engineer 10%, Data Engineer 6% |
| Go | tools | 10.8% | Security Engineer 15%, Software Engineer 14%, ML / AI Engineer 10%, Data Engineer 5% |
| C / C++ | tools | 14.2% | ML / AI Engineer 19%, Software Engineer 19%, Security Engineer 10%, Data Engineer 5% |
| Rust | tools | 5.1% | Software Engineer 7%, Security Engineer 5%, ML / AI Engineer 4%, Data Engineer 2% |
| Ruby / Rails | tools | 2.8% | Software Engineer 4%, Security Engineer 3%, Data Engineer 2%, ML / AI Engineer 1% |
| C# / .NET | tools | 6.3% | Software Engineer 9%, ML / AI Engineer 5%, Security Engineer 5%, Data Engineer 3% |
| Frontend web development | engineering | 18.5% | Software Engineer 26%, Product / UX Designer 19%, ML / AI Engineer 13%, Security Engineer 12% |
| Backend services | engineering | 24.4% | Software Engineer 36%, ML / AI Engineer 24%, Data Engineer 18%, Security Engineer 11% |
| Databases | engineering | 18.9% | Data Engineer 36%, Software Engineer 27%, ML / AI Engineer 16%, Security Engineer 5% |
| Algorithms and data structures | engineering | 11.1% | ML / AI Engineer 23%, Data Engineer 12%, Software Engineer 12%, Security Engineer 4% |
| Performance and concurrency | engineering | 18.0% | Data Engineer 24%, ML / AI Engineer 24%, Software Engineer 23%, Security Engineer 6% |
| Linux and systems programming | engineering | 18.8% | Security Engineer 27%, Software Engineer 23%, ML / AI Engineer 16%, Data Engineer 10% |
| Code review and code quality | engineering | 31.9% | Software Engineer 43%, Data Engineer 39%, ML / AI Engineer 33%, Security Engineer 19% |
| Infrastructure as code | tools | 15.4% | Security Engineer 22%, Data Engineer 19%, Software Engineer 19%, ML / AI Engineer 11% |
| Observability tools | tools | 8.3% | Software Engineer 11%, Security Engineer 10%, Data Engineer 7%, ML / AI Engineer 6% |
| Workflow orchestration (Airflow, Dagster) | tools | 5.7% | Data Engineer 33%, ML / AI Engineer 7%, Software Engineer 4%, Security Engineer 2% |
| Streaming data | data_ml | 10.9% | Data Engineer 39%, Software Engineer 13%, ML / AI Engineer 9%, Security Engineer 2% |
| Lakehouse and table formats | tools | 2.9% | Data Engineer 26%, ML / AI Engineer 2%, Software Engineer 1%, Security Engineer 1% |
| Deep learning frameworks | tools | 6.1% | ML / AI Engineer 29%, Software Engineer 2%, Data Engineer 1%, Security Engineer 1% |
| Model training and fine-tuning | data_ml | 9.3% | ML / AI Engineer 37%, Data Engineer 6%, Software Engineer 4%, Security Engineer 4% |
| Model evaluation (evals) | data_ml | 12.3% | ML / AI Engineer 43%, UX Researcher 17%, Software Engineer 7%, Data Engineer 7% |
| MLOps and model serving | data_ml | 10.3% | ML / AI Engineer 37%, Data Engineer 11%, Security Engineer 6%, Software Engineer 6% |
| Inference and GPU optimization | data_ml | 5.2% | ML / AI Engineer 19%, Software Engineer 4%, Security Engineer 2%, Data Engineer 1% |
| LLM frameworks and vector stores | tools | 7.5% | ML / AI Engineer 25%, Data Engineer 8%, Security Engineer 5%, Software Engineer 4% |
| Research publications | credentials | 1.4% | ML / AI Engineer 7%, Security Engineer 1%, Software Engineer 0%, Data Engineer 0% |
| Threat modeling | security | 4.4% | Security Engineer 27%, Software Engineer 1%, ML / AI Engineer 1%, Product / UX Designer 0% |
| Application security | security | 6.5% | Security Engineer 28%, Software Engineer 4%, ML / AI Engineer 3%, Data Engineer 2% |
| Detection and incident response | security | 8.6% | Security Engineer 52%, Software Engineer 2%, In-house Counsel 2%, ML / AI Engineer 2% |
| Penetration testing and red teaming | security | 4.1% | Security Engineer 25%, UX Researcher 1%, ML / AI Engineer 1%, Software Engineer 1% |
| Vulnerability management | security | 5.6% | Security Engineer 29%, Software Engineer 3%, ML / AI Engineer 1%, Data Engineer 1% |
| Cryptography | security | 6.4% | Security Engineer 24%, Data Engineer 6%, Software Engineer 5%, ML / AI Engineer 1% |
| Security certifications | credentials | 4.9% | Security Engineer 32%, Software Engineer 1%, Data Engineer 1%, ML / AI Engineer 0% |
| Interaction design | design | 4.7% | Product / UX Designer 56%, UX Researcher 20%, ML / AI Engineer 2%, Software Engineer 2% |
| Visual design | design | 3.8% | Product / UX Designer 47%, UX Researcher 5%, Software Engineer 1%, ML / AI Engineer 1% |
| Prototyping | design | 14.9% | Product / UX Designer 66%, ML / AI Engineer 26%, UX Researcher 24%, Software Engineer 11% |
| Design systems | design | 5.4% | Product / UX Designer 52%, UX Researcher 6%, Software Engineer 4%, ML / AI Engineer 2% |
| Accessibility | design | 8.1% | Product / UX Designer 30%, UX Researcher 19%, Data Engineer 10%, Software Engineer 8% |
| Design critique and rationale | design | 2.1% | Product / UX Designer 27%, UX Researcher 3%, Software Engineer 1%, ML / AI Engineer 0% |
| Design portfolio | credentials | 2.3% | Product / UX Designer 34%, UX Researcher 11%, Software Engineer 0%, ML / AI Engineer 0% |
| Commercial contracts | legal | 3.5% | In-house Counsel 41%, Security Engineer 0%, Software Engineer 0%, Product / UX Designer 0% |
| Product counseling | legal | 2.1% | In-house Counsel 11%, Security Engineer 3%, Software Engineer 1%, ML / AI Engineer 1% |
| Privacy and data protection law | legal | 6.1% | In-house Counsel 15%, Security Engineer 10%, Data Engineer 9%, ML / AI Engineer 5% |
| Intellectual property | legal | 4.1% | In-house Counsel 21%, ML / AI Engineer 5%, Security Engineer 3%, Software Engineer 2% |
| Corporate and securities law | legal | 2.3% | In-house Counsel 22%, Security Engineer 1%, Software Engineer 1%, Product / UX Designer 0% |
| Litigation and disputes | legal | 4.1% | In-house Counsel 45%, UX Researcher 1%, Security Engineer 1%, Software Engineer 1% |
| Managing outside counsel | legal | 3.3% | In-house Counsel 41%, Security Engineer 0%, Data Engineer 0%, Software Engineer 0% |
| Contract management tools | tools | 0.6% | In-house Counsel 5%, Data Engineer 0%, Software Engineer 0%, Product / UX Designer 0% |

## Skills no role asks for in 3% of its postings

Feature definition & scoping, OKRs & goal setting, Business cases & ROI, Experimentation & feature-flag tools, Prior product management experience
