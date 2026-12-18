# Extraction baseline: the TECH role set

Produced by `pipeline/experiments/role_coverage.py` on 2026-12-18 from `data/processed/jobs_tech.json` (19,872 postings, United States; 158 skills, 61 of them specific to this role set). Shares are the fraction of a role's postings whose title or cleaned description matches a skill's patterns, with each employer held to 5% of a role. "Defines the role" lists skills on at least 80% of the role's postings and at least 2.5 times as common as in other roles: the role's own field. Roles marked * have fewer than 60 postings. Regenerate after any taxonomy change.

## Per role

| # | role | postings | employers | skills per posting (median) | role-set skills per posting (median) | defines the role | most asked beyond that |
|---|---|---|---|---|---|---|---|
| 1 | Software Engineer | 9,684 | 1038 | 22 | 4 | – | Ownership & bias for action 75%, Collaboration & teamwork 73%, CS / engineering degree or background 66%, Written & verbal communication 65%, APIs & integrations 63%, SDLC, DevOps & CI/CD 59%, Cloud platforms 58%, Technical fluency 57%, Bachelor's degree 56%, Systems & architecture 50%, Cross-functional leadership 46%, Python / R / scripting 45% |
| 2 | ML / AI Engineer | 3,254 | 618 | 24 | 5 | – | Generative AI / LLMs & agents 83%, Ownership & bias for action 78%, AI / machine learning 75%, CS / engineering degree or background 71%, Collaboration & teamwork 70%, Python / R / scripting 69%, Technical fluency 64%, Written & verbal communication 58%, Cloud platforms 57%, APIs & integrations 55%, Bachelor's degree 49%, SDLC, DevOps & CI/CD 49% |
| 3 | Data Engineer | 1,346 | 431 | 26 | 5 | Data modeling & pipelines 98% | Ownership & bias for action 76%, Cloud platforms 74%, SQL 73%, Python / R / scripting 72%, Written & verbal communication 69%, Collaboration & teamwork 69%, CS / engineering degree or background 64%, Bachelor's degree 60%, Technical fluency 59%, SDLC, DevOps & CI/CD 57%, Stakeholder management 55%, APIs & integrations 53% |
| 4 | Security Engineer | 2,736 | 608 | 24 | 5 | Security & privacy 97% | Ownership & bias for action 76%, Cloud platforms 71%, Written & verbal communication 71%, Collaboration & teamwork 68%, SDLC, DevOps & CI/CD 65%, Bachelor's degree 58%, Technical fluency 56%, CS / engineering degree or background 54%, Risk & dependency management 52%, Detection and incident response 52%, Python / R / scripting 49%, APIs & integrations 46% |
| 5 | Product / UX Designer | 1,194 | 421 | 21 | 4 | – | Written & verbal communication 78%, Collaboration & teamwork 77%, Ownership & bias for action 70%, Prototyping 67%, Cross-functional leadership 61%, Product sense & judgment 59%, Interaction design 56%, Design systems 52%, Stakeholder management 49%, Visual design 47%, Figma / design tools 45%, AI tooling in daily work 44% |
| 6 | UX Researcher | 95 | 50 | 22 | 1 | User research 90%, Data-driven decision making 87% | Written & verbal communication 81%, Cross-functional leadership 78%, Collaboration & teamwork 69%, Surveys & feedback loops 68%, Stakeholder management 62%, Ownership & bias for action 60%, Customer obsession / user empathy 57%, Influence without authority 53%, AI tooling in daily work 53%, Adaptability & fast-paced environments 46%, Generative AI / LLMs & agents 45%, Master's / MBA 45% |
| 7 | In-house Counsel | 1,563 | 492 | 17 | 4 | JD / law degree 92% | Written & verbal communication 84%, Collaboration & teamwork 81%, Influence without authority 76%, Ownership & bias for action 67%, Stakeholder management 59%, Regulated industries & compliance 55%, Cross-functional leadership 47%, Risk & dependency management 45%, Litigation and disputes 45%, Managing outside counsel 42%, Commercial contracts 41%, Structured problem solving 40% |

## Per skill

| skill | cluster | all postings | asked most by |
|---|---|---|---|
| Roadmapping (shared) | craft | 17.4% | UX Researcher 40%, ML / AI Engineer 20%, Software Engineer 18%, Product / UX Designer 18% |
| Product strategy (shared) | craft | 10.4% | UX Researcher 40%, Product / UX Designer 28%, In-house Counsel 14%, Security Engineer 11% |
| Product vision (shared) | craft | 3.8% | Product / UX Designer 17%, UX Researcher 4%, Data Engineer 3%, Software Engineer 3% |
| Prioritization & trade-offs (shared) | craft | 29.0% | UX Researcher 43%, Security Engineer 34%, Product / UX Designer 32%, Data Engineer 29% |
| PRDs & requirements writing (shared) | craft | 17.4% | Data Engineer 29%, Software Engineer 20%, Product / UX Designer 18%, ML / AI Engineer 14% |
| End-to-end product lifecycle (shared) | craft | 9.6% | Product / UX Designer 35%, UX Researcher 18%, Software Engineer 9%, ML / AI Engineer 8% |
| Product launches (shared) | craft | 9.3% | Product / UX Designer 21%, UX Researcher 16%, Software Engineer 11%, In-house Counsel 8% |
| Feature definition & scoping (shared) | craft | 2.1% | Product / UX Designer 3%, Software Engineer 2%, ML / AI Engineer 2%, Data Engineer 2% |
| Customer obsession / user empathy (shared) | craft | 17.7% | UX Researcher 57%, Product / UX Designer 42%, Software Engineer 18%, ML / AI Engineer 17% |
| Product sense & judgment (shared) | craft | 14.8% | Product / UX Designer 59%, UX Researcher 41%, Software Engineer 14%, Security Engineer 11% |
| UX & design collaboration (shared) | craft | 2.8% | UX Researcher 33%, Product / UX Designer 14%, Software Engineer 3%, ML / AI Engineer 1% |
| Structured problem solving (shared) | craft | 40.9% | Data Engineer 45%, Software Engineer 43%, Product / UX Designer 41%, Security Engineer 40% |
| OKRs & goal setting (shared) | craft | 1.4% | Product / UX Designer 3%, UX Researcher 3%, Software Engineer 2%, Security Engineer 1% |
| Pricing & packaging (shared) | gtm | 4.9% | In-house Counsel 7%, UX Researcher 6%, Software Engineer 6%, Product / UX Designer 5% |
| Go-to-market strategy (shared) | gtm | 3.6% | In-house Counsel 9%, Data Engineer 6%, UX Researcher 5%, Product / UX Designer 4% |
| Market & competitive analysis (shared) | gtm | 4.0% | UX Researcher 20%, Product / UX Designer 10%, Data Engineer 4%, In-house Counsel 4% |
| Positioning & messaging (shared) | gtm | 1.7% | UX Researcher 14%, Product / UX Designer 7%, In-house Counsel 2%, Software Engineer 1% |
| Sales enablement & field partnership (shared) | gtm | 2.3% | In-house Counsel 9%, Product / UX Designer 3%, UX Researcher 3%, ML / AI Engineer 2% |
| Customer success & support partnership (shared) | gtm | 4.4% | UX Researcher 6%, Software Engineer 5%, Data Engineer 4%, Product / UX Designer 4% |
| Partnerships & ecosystem (shared) | gtm | 9.8% | In-house Counsel 27%, Security Engineer 10%, UX Researcher 10%, Product / UX Designer 9% |
| Business cases & ROI (shared) | gtm | 1.6% | Data Engineer 2%, ML / AI Engineer 2%, Product / UX Designer 2%, UX Researcher 2% |
| P&L / revenue ownership (shared) | gtm | 2.1% | Data Engineer 4%, In-house Counsel 2%, Software Engineer 2%, ML / AI Engineer 2% |
| Growth, funnels & retention (shared) | gtm | 6.5% | UX Researcher 13%, Data Engineer 12%, Product / UX Designer 11%, In-house Counsel 6% |
| Customer interviews (shared) | discovery | 0.9% | UX Researcher 9%, Product / UX Designer 5%, Software Engineer 1%, ML / AI Engineer 1% |
| User research (shared) | discovery | 3.3% | UX Researcher 90%, Product / UX Designer 32%, ML / AI Engineer 3%, Security Engineer 1% |
| Product discovery & validation (shared) | discovery | 12.6% | UX Researcher 42%, Product / UX Designer 28%, ML / AI Engineer 17%, In-house Counsel 16% |
| Personas & segmentation (shared) | discovery | 4.6% | UX Researcher 34%, Security Engineer 9%, Product / UX Designer 9%, ML / AI Engineer 5% |
| Surveys & feedback loops (shared) | discovery | 5.8% | UX Researcher 68%, Product / UX Designer 13%, ML / AI Engineer 9%, Software Engineer 5% |
| Metrics & KPIs (shared) | analytics | 21.7% | Data Engineer 36%, UX Researcher 31%, ML / AI Engineer 26%, Security Engineer 25% |
| Data-driven decision making (shared) | analytics | 17.3% | UX Researcher 87%, Data Engineer 42%, ML / AI Engineer 21%, Product / UX Designer 18% |
| A/B testing & experimentation (shared) | analytics | 15.4% | UX Researcher 39%, ML / AI Engineer 36%, Product / UX Designer 23%, Data Engineer 13% |
| SQL (shared) | technical | 16.0% | Data Engineer 73%, Software Engineer 16%, UX Researcher 15%, ML / AI Engineer 13% |
| Python / R / scripting (shared) | technical | 45.4% | Data Engineer 72%, ML / AI Engineer 69%, Security Engineer 49%, Software Engineer 45% |
| Data modeling & pipelines (shared) | technical | 31.6% | Data Engineer 98%, ML / AI Engineer 42%, Software Engineer 30%, Security Engineer 17% |
| Statistics & forecasting (shared) | analytics | 13.4% | UX Researcher 41%, ML / AI Engineer 28%, Data Engineer 24%, Software Engineer 11% |
| Financial modeling & analysis (shared) | analytics | 1.8% | Data Engineer 6%, ML / AI Engineer 3%, Software Engineer 2%, In-house Counsel 1% |
| Technical fluency (shared) | technical | 52.0% | ML / AI Engineer 64%, Data Engineer 59%, Software Engineer 57%, Security Engineer 56% |
| APIs & integrations (shared) | technical | 52.0% | Software Engineer 63%, ML / AI Engineer 55%, Data Engineer 53%, Security Engineer 46% |
| Systems & architecture (shared) | technical | 37.3% | Software Engineer 50%, ML / AI Engineer 43%, Data Engineer 39%, Security Engineer 21% |
| Cloud platforms (shared) | technical | 54.1% | Data Engineer 74%, Security Engineer 71%, Software Engineer 58%, ML / AI Engineer 57% |
| AI / machine learning (shared) | technical | 28.1% | ML / AI Engineer 75%, Data Engineer 42%, Software Engineer 19%, Security Engineer 17% |
| Generative AI / LLMs & agents (shared) | technical | 46.2% | ML / AI Engineer 83%, UX Researcher 45%, Data Engineer 44%, Product / UX Designer 42% |
| Mobile platforms (shared) | technical | 12.0% | Product / UX Designer 24%, Software Engineer 14%, Security Engineer 11%, ML / AI Engineer 9% |
| Security & privacy (shared) | technical | 38.7% | Security Engineer 97%, Data Engineer 44%, Software Engineer 31%, ML / AI Engineer 29% |
| SDLC, DevOps & CI/CD (shared) | technical | 50.1% | Security Engineer 65%, Software Engineer 59%, Data Engineer 57%, ML / AI Engineer 49% |
| Hardware, devices & embedded (shared) | technical | 29.6% | Security Engineer 40%, ML / AI Engineer 37%, Software Engineer 32%, Product / UX Designer 13% |
| Networking & connectivity (shared) | technical | 12.2% | Security Engineer 26%, Software Engineer 13%, Data Engineer 7%, ML / AI Engineer 6% |
| Automotive, autonomy & robotics (shared) | domain | 12.5% | ML / AI Engineer 17%, Security Engineer 14%, Software Engineer 14%, Data Engineer 8% |
| Payments, fintech & banking (shared) | domain | 24.4% | In-house Counsel 37%, Security Engineer 30%, Product / UX Designer 23%, Software Engineer 23% |
| Healthcare & life sciences (shared) | domain | 21.1% | Data Engineer 28%, In-house Counsel 24%, Software Engineer 21%, ML / AI Engineer 20% |
| E-commerce, retail & marketplaces (shared) | domain | 9.4% | Product / UX Designer 15%, UX Researcher 14%, In-house Counsel 11%, Software Engineer 9% |
| Supply chain, logistics & operations (shared) | domain | 17.1% | Data Engineer 40%, In-house Counsel 26%, Security Engineer 20%, UX Researcher 15% |
| Advertising & media (shared) | domain | 10.2% | ML / AI Engineer 13%, Data Engineer 12%, Software Engineer 11%, Security Engineer 8% |
| Enterprise SaaS & B2B (shared) | domain | 18.5% | Product / UX Designer 27%, Security Engineer 24%, UX Researcher 22%, ML / AI Engineer 18% |
| Consumer products & B2C (shared) | domain | 7.1% | Product / UX Designer 18%, UX Researcher 15%, ML / AI Engineer 7%, In-house Counsel 7% |
| Energy, industrial & manufacturing (shared) | domain | 15.1% | Product / UX Designer 20%, Software Engineer 18%, In-house Counsel 15%, Security Engineer 12% |
| Telecommunications (shared) | domain | 3.5% | Software Engineer 4%, In-house Counsel 4%, Data Engineer 4%, Security Engineer 2% |
| Developer tools & infrastructure products (shared) | domain | 21.2% | Data Engineer 30%, ML / AI Engineer 28%, Software Engineer 23%, Security Engineer 17% |
| Regulated industries & compliance (shared) | domain | 24.5% | In-house Counsel 55%, Security Engineer 41%, Data Engineer 23%, Software Engineer 20% |
| Cross-functional leadership (shared) | leadership | 46.9% | UX Researcher 78%, Product / UX Designer 61%, Data Engineer 50%, In-house Counsel 47% |
| Stakeholder management (shared) | leadership | 37.9% | UX Researcher 62%, In-house Counsel 59%, Data Engineer 55%, Product / UX Designer 49% |
| Influence without authority (shared) | leadership | 31.5% | In-house Counsel 76%, UX Researcher 53%, Product / UX Designer 44%, Security Engineer 30% |
| Written & verbal communication (shared) | leadership | 67.2% | In-house Counsel 84%, UX Researcher 81%, Product / UX Designer 78%, Security Engineer 71% |
| Executive communication & reviews (shared) | leadership | 7.6% | UX Researcher 17%, In-house Counsel 16%, Security Engineer 13%, Product / UX Designer 10% |
| People management & coaching (shared) | leadership | 21.3% | Software Engineer 24%, Data Engineer 21%, Product / UX Designer 21%, Security Engineer 20% |
| Ownership & bias for action (shared) | leadership | 74.7% | ML / AI Engineer 78%, Security Engineer 76%, Data Engineer 76%, Software Engineer 75% |
| Adaptability & fast-paced environments (shared) | leadership | 32.7% | UX Researcher 46%, Product / UX Designer 35%, Software Engineer 33%, Security Engineer 33% |
| Collaboration & teamwork (shared) | leadership | 72.5% | In-house Counsel 81%, Product / UX Designer 77%, Software Engineer 73%, ML / AI Engineer 70% |
| Customer & executive-facing engagement (shared) | leadership | 12.6% | UX Researcher 18%, ML / AI Engineer 18%, Security Engineer 13%, In-house Counsel 13% |
| Agile / Scrum (shared) | delivery | 18.7% | Data Engineer 27%, Software Engineer 24%, ML / AI Engineer 14%, Product / UX Designer 13% |
| Program & project management (shared) | delivery | 26.8% | UX Researcher 36%, Product / UX Designer 33%, Security Engineer 30%, In-house Counsel 28% |
| Risk & dependency management (shared) | delivery | 27.1% | Security Engineer 52%, In-house Counsel 45%, Software Engineer 23%, Data Engineer 22% |
| Execution & delivery (shared) | delivery | 34.0% | Product / UX Designer 43%, In-house Counsel 37%, Data Engineer 35%, Software Engineer 35% |
| Process design & operational rigor (shared) | delivery | 30.7% | Data Engineer 36%, Software Engineer 33%, Security Engineer 32%, In-house Counsel 27% |
| Quality, testing & acceptance (shared) | delivery | 16.7% | Software Engineer 25%, Data Engineer 18%, ML / AI Engineer 14%, Security Engineer 6% |
| Vendor, budget & contract management (shared) | delivery | 8.9% | In-house Counsel 23%, Security Engineer 11%, Data Engineer 11%, Software Engineer 8% |
| Jira / Confluence / Asana / Linear (shared) | tools | 7.3% | Data Engineer 9%, Software Engineer 9%, Security Engineer 7%, ML / AI Engineer 6% |
| Figma / design tools (shared) | tools | 3.5% | Product / UX Designer 45%, UX Researcher 13%, Software Engineer 1%, ML / AI Engineer 1% |
| Analytics tools (Amplitude, Mixpanel, GA, Looker, Tableau) (shared) | tools | 6.6% | Data Engineer 39%, UX Researcher 9%, Security Engineer 5%, Software Engineer 5% |
| Experimentation & feature-flag tools (shared) | tools | 0.9% | Software Engineer 1%, ML / AI Engineer 1%, Product / UX Designer 1%, Data Engineer 0% |
| Office suite (Excel, PowerPoint, Google Workspace) (shared) | tools | 5.9% | Product / UX Designer 11%, In-house Counsel 11%, UX Researcher 10%, Security Engineer 7% |
| CRM & GTM tools (Salesforce, HubSpot, Gong) (shared) | tools | 5.2% | In-house Counsel 7%, Data Engineer 6%, Product / UX Designer 6%, ML / AI Engineer 5% |
| AI tooling in daily work (shared) | tools | 28.4% | UX Researcher 53%, Product / UX Designer 44%, ML / AI Engineer 30%, Data Engineer 30% |
| Prior product management experience (shared) | credentials | 0.4% | Product / UX Designer 1%, ML / AI Engineer 0%, Data Engineer 0%, Software Engineer 0% |
| Bachelor's degree (shared) | credentials | 50.5% | Data Engineer 60%, Security Engineer 58%, Software Engineer 56%, ML / AI Engineer 49% |
| Master's / MBA (shared) | credentials | 24.3% | UX Researcher 45%, ML / AI Engineer 42%, Data Engineer 24%, Software Engineer 24% |
| PhD / research background (shared) | credentials | 11.7% | UX Researcher 33%, ML / AI Engineer 31%, In-house Counsel 12%, Security Engineer 9% |
| CS / engineering degree or background (shared) | credentials | 57.1% | ML / AI Engineer 71%, Software Engineer 66%, Data Engineer 64%, Security Engineer 54% |
| Startup / scale-up experience (shared) | credentials | 13.6% | Product / UX Designer 16%, Software Engineer 16%, ML / AI Engineer 13%, In-house Counsel 12% |
| Large-scale / big-tech experience (shared) | credentials | 18.8% | ML / AI Engineer 22%, Security Engineer 19%, Software Engineer 19%, Data Engineer 18% |
| Consulting / banking / finance background (shared) | credentials | 1.2% | UX Researcher 6%, ML / AI Engineer 2%, Data Engineer 2%, In-house Counsel 2% |
| Security clearance / citizenship (shared) | credentials | 7.6% | Security Engineer 13%, Software Engineer 8%, Data Engineer 8%, ML / AI Engineer 7% |
| Employment law & HR compliance | people | 2.5% | In-house Counsel 11%, Security Engineer 3%, Data Engineer 2%, ML / AI Engineer 2% |
| Third-party & vendor risk | risk | 1.2% | Security Engineer 6%, In-house Counsel 2%, Software Engineer 0%, ML / AI Engineer 0% |
| Regulatory analysis & change management | risk | 3.2% | In-house Counsel 25%, Security Engineer 4%, Data Engineer 1%, Software Engineer 1% |
| Policy development & management | risk | 4.2% | In-house Counsel 14%, Security Engineer 12%, UX Researcher 4%, Data Engineer 2% |
| Security compliance frameworks (SOC 2, ISO 27001, NIST) | risk | 8.6% | Security Engineer 37%, Software Engineer 5%, ML / AI Engineer 3%, In-house Counsel 3% |
| Data governance & stewardship | risk | 8.2% | Data Engineer 48%, ML / AI Engineer 8%, Security Engineer 7%, Software Engineer 5% |
| AI governance & responsible AI | risk | 7.2% | ML / AI Engineer 17%, Security Engineer 9%, In-house Counsel 9%, Data Engineer 6% |
| Technology & cyber risk | risk | 5.0% | Security Engineer 25%, Software Engineer 2%, ML / AI Engineer 2%, In-house Counsel 2% |
| Board & committee governance | risk | 1.6% | In-house Counsel 13%, Security Engineer 1%, Data Engineer 1%, Software Engineer 1% |
| Dashboards & data visualisation | analytics | 10.5% | Data Engineer 29%, UX Researcher 23%, Product / UX Designer 11%, Security Engineer 10% |
| GRC platforms (Archer, ServiceNow GRC, OneTrust, Vanta) | tools | 0.7% | Security Engineer 3%, UX Researcher 1%, In-house Counsel 0%, Product / UX Designer 0% |
| BI development tools (DAX, Power Query, SSRS, Qlik) | tools | 2.2% | Data Engineer 19%, ML / AI Engineer 2%, Software Engineer 1%, Security Engineer 0% |
| JD / law degree | credentials | 7.7% | In-house Counsel 92%, Data Engineer 1%, Security Engineer 1%, Software Engineer 1% |
| Java / JVM languages | tools | 19.7% | Software Engineer 28%, Data Engineer 26%, ML / AI Engineer 17%, Security Engineer 11% |
| JavaScript / TypeScript | tools | 18.1% | Software Engineer 27%, ML / AI Engineer 16%, Security Engineer 10%, Data Engineer 6% |
| Go | tools | 10.7% | Security Engineer 15%, Software Engineer 14%, ML / AI Engineer 11%, Data Engineer 5% |
| C / C++ | tools | 14.0% | ML / AI Engineer 19%, Software Engineer 19%, Security Engineer 10%, Data Engineer 5% |
| Rust | tools | 4.9% | Software Engineer 7%, Security Engineer 5%, ML / AI Engineer 4%, Data Engineer 2% |
| Ruby / Rails | tools | 2.7% | Software Engineer 4%, Security Engineer 3%, Data Engineer 2%, ML / AI Engineer 1% |
| C# / .NET | tools | 6.3% | Software Engineer 9%, ML / AI Engineer 5%, Security Engineer 4%, Data Engineer 3% |
| Frontend web development | engineering | 18.3% | Software Engineer 26%, Product / UX Designer 19%, ML / AI Engineer 13%, Security Engineer 12% |
| Backend services | engineering | 24.4% | Software Engineer 36%, ML / AI Engineer 24%, Data Engineer 18%, Security Engineer 11% |
| Databases | engineering | 18.8% | Data Engineer 36%, Software Engineer 27%, ML / AI Engineer 16%, Security Engineer 4% |
| Algorithms and data structures | engineering | 11.0% | ML / AI Engineer 22%, Data Engineer 12%, Software Engineer 12%, Security Engineer 4% |
| Performance and concurrency | engineering | 17.8% | Data Engineer 24%, ML / AI Engineer 24%, Software Engineer 23%, Security Engineer 6% |
| Linux and systems programming | engineering | 18.7% | Security Engineer 26%, Software Engineer 23%, ML / AI Engineer 16%, Data Engineer 10% |
| Code review and code quality | engineering | 32.0% | Software Engineer 43%, Data Engineer 40%, ML / AI Engineer 33%, Security Engineer 18% |
| Infrastructure as code | tools | 15.4% | Security Engineer 22%, Data Engineer 19%, Software Engineer 19%, ML / AI Engineer 11% |
| Observability tools | tools | 8.3% | Software Engineer 11%, Security Engineer 9%, Data Engineer 7%, ML / AI Engineer 6% |
| Workflow orchestration (Airflow, Dagster) | tools | 5.7% | Data Engineer 33%, ML / AI Engineer 7%, Software Engineer 4%, Security Engineer 1% |
| Streaming data | data_ml | 10.9% | Data Engineer 38%, Software Engineer 13%, ML / AI Engineer 9%, Security Engineer 2% |
| Lakehouse and table formats | tools | 2.9% | Data Engineer 26%, ML / AI Engineer 2%, Software Engineer 1%, Security Engineer 1% |
| Deep learning frameworks | tools | 6.0% | ML / AI Engineer 29%, Software Engineer 2%, Data Engineer 1%, Security Engineer 1% |
| Model training and fine-tuning | data_ml | 9.2% | ML / AI Engineer 37%, Data Engineer 5%, Software Engineer 4%, Security Engineer 4% |
| Model evaluation (evals) | data_ml | 12.3% | ML / AI Engineer 43%, UX Researcher 18%, Software Engineer 7%, Data Engineer 7% |
| MLOps and model serving | data_ml | 10.2% | ML / AI Engineer 37%, Data Engineer 10%, Security Engineer 6%, Software Engineer 5% |
| Inference and GPU optimization | data_ml | 5.2% | ML / AI Engineer 19%, Software Engineer 4%, Security Engineer 2%, Data Engineer 1% |
| LLM frameworks and vector stores | tools | 7.6% | ML / AI Engineer 25%, Data Engineer 8%, Security Engineer 5%, Software Engineer 4% |
| Research publications | credentials | 1.4% | ML / AI Engineer 7%, Security Engineer 1%, Software Engineer 0%, Data Engineer 0% |
| Threat modeling | security | 4.5% | Security Engineer 27%, Software Engineer 1%, ML / AI Engineer 1%, Product / UX Designer 0% |
| Application security | security | 6.6% | Security Engineer 28%, Software Engineer 4%, ML / AI Engineer 3%, Data Engineer 2% |
| Detection and incident response | security | 8.8% | Security Engineer 52%, Software Engineer 2%, In-house Counsel 2%, ML / AI Engineer 2% |
| Penetration testing and red teaming | security | 4.3% | Security Engineer 26%, UX Researcher 1%, ML / AI Engineer 1%, Software Engineer 1% |
| Vulnerability management | security | 5.8% | Security Engineer 30%, Software Engineer 3%, ML / AI Engineer 1%, Data Engineer 1% |
| Cryptography | security | 6.6% | Security Engineer 24%, Data Engineer 6%, Software Engineer 5%, ML / AI Engineer 1% |
| Security certifications | credentials | 5.1% | Security Engineer 33%, Software Engineer 1%, Data Engineer 1%, ML / AI Engineer 0% |
| Interaction design | design | 4.6% | Product / UX Designer 56%, UX Researcher 18%, ML / AI Engineer 2%, Software Engineer 2% |
| Visual design | design | 3.8% | Product / UX Designer 47%, UX Researcher 4%, Software Engineer 1%, ML / AI Engineer 1% |
| Prototyping | design | 14.9% | Product / UX Designer 67%, ML / AI Engineer 26%, UX Researcher 22%, Software Engineer 11% |
| Design systems | design | 5.3% | Product / UX Designer 52%, UX Researcher 5%, Software Engineer 4%, ML / AI Engineer 2% |
| Accessibility | design | 8.2% | Product / UX Designer 31%, UX Researcher 20%, Data Engineer 11%, Software Engineer 8% |
| Design critique and rationale | design | 2.1% | Product / UX Designer 27%, UX Researcher 3%, Software Engineer 1%, ML / AI Engineer 0% |
| Design portfolio | credentials | 2.3% | Product / UX Designer 35%, UX Researcher 10%, Software Engineer 0%, ML / AI Engineer 0% |
| Commercial contracts | legal | 3.5% | In-house Counsel 41%, Security Engineer 1%, Software Engineer 0%, Product / UX Designer 0% |
| Product counseling | legal | 2.0% | In-house Counsel 10%, Security Engineer 3%, Software Engineer 1%, ML / AI Engineer 1% |
| Privacy and data protection law | legal | 6.1% | In-house Counsel 14%, Security Engineer 10%, Data Engineer 9%, ML / AI Engineer 5% |
| Intellectual property | legal | 4.1% | In-house Counsel 21%, ML / AI Engineer 5%, Security Engineer 3%, Software Engineer 2% |
| Corporate and securities law | legal | 2.3% | In-house Counsel 22%, Security Engineer 1%, Software Engineer 1%, Product / UX Designer 0% |
| Litigation and disputes | legal | 4.1% | In-house Counsel 45%, UX Researcher 1%, Security Engineer 1%, Software Engineer 1% |
| Managing outside counsel | legal | 3.3% | In-house Counsel 42%, Security Engineer 0%, Data Engineer 0%, Software Engineer 0% |
| Contract management tools | tools | 0.6% | In-house Counsel 5%, Data Engineer 0%, Software Engineer 0%, Product / UX Designer 0% |

## Skills no role asks for in 3% of its postings

Feature definition & scoping, OKRs & goal setting, Business cases & ROI, Experimentation & feature-flag tools, Prior product management experience
