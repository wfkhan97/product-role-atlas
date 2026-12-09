# Extraction audit: the TECH role set, regex against model judgment

Produced by `pipeline/experiments/skill_audit.py` on 2026-12-08. For each skill, a sample of postings the patterns tagged (accepted = the model agrees the posting asks for it) and a sample from the skill's three most common roles that the patterns did not tag (missed = the model says the posting asks for it). Model answers at probability 0.5 or more count as yes. The samples are small, so read each row as a flag, not a measurement. After a taxonomy change rerun with `--reuse` to recompute the regex side without new model calls. Reader: claude-haiku-5-5.

Across 48 skills: the model accepts 333 of 480 tagged samples (69%) and finds the skill in 30 of 480 untagged samples from the same roles (6%).

| skill | cluster | tagged: accepted | untagged: missed |
|---|---|---|---|
| Privacy and data protection law | legal | 2/10 (20%) | 0/10 |
| LLM frameworks and vector stores | tools | 3/10 (30%) | 3/10 |
| Ruby / Rails | tools | 3/10 (30%) | 0/10 |
| C# / .NET | tools | 4/10 (40%) | 0/10 |
| Design critique and rationale | design | 4/10 (40%) | 1/10 |
| Intellectual property | legal | 4/10 (40%) | 0/10 |
| Litigation and disputes | legal | 4/10 (40%) | 0/10 |
| Streaming data | data_ml | 4/10 (40%) | 0/10 |
| Accessibility | design | 5/10 (50%) | 0/10 |
| Algorithms and data structures | engineering | 5/10 (50%) | 0/10 |
| Corporate and securities law | legal | 5/10 (50%) | 0/10 |
| Design systems | design | 5/10 (50%) | 2/10 |
| Model training and fine-tuning | data_ml | 5/10 (50%) | 0/10 |
| Product counseling | legal | 5/10 (50%) | 0/10 |
| Cryptography | security | 6/10 (60%) | 0/10 |
| Workflow orchestration (Airflow, Dagster) | tools | 6/10 (60%) | 1/10 |
| Inference and GPU optimization | data_ml | 6/10 (60%) | 0/10 |
| Lakehouse and table formats | tools | 6/10 (60%) | 0/10 |
| MLOps and model serving | data_ml | 6/10 (60%) | 3/10 |
| Penetration testing and red teaming | security | 6/10 (60%) | 0/10 |
| Contract management tools | tools | 7/10 (70%) | 0/10 |
| Code review and code quality | engineering | 7/10 (70%) | 2/10 |
| Detection and incident response | security | 7/10 (70%) | 3/10 |
| Model evaluation (evals) | data_ml | 7/10 (70%) | 0/10 |
| Research publications | credentials | 7/10 (70%) | 0/10 |
| C / C++ | tools | 8/10 (80%) | 0/10 |
| Databases | engineering | 8/10 (80%) | 3/10 |
| Infrastructure as code | tools | 8/10 (80%) | 0/10 |
| Java / JVM languages | tools | 8/10 (80%) | 0/10 |
| JavaScript / TypeScript | tools | 8/10 (80%) | 1/10 |
| Linux and systems programming | engineering | 8/10 (80%) | 0/10 |
| Observability tools | tools | 8/10 (80%) | 2/10 |
| Performance and concurrency | engineering | 8/10 (80%) | 1/10 |
| Visual design | design | 8/10 (80%) | 1/10 |
| Application security | security | 9/10 (90%) | 1/10 |
| Deep learning frameworks | tools | 9/10 (90%) | 0/10 |
| Frontend web development | engineering | 9/10 (90%) | 2/10 |
| Go | tools | 9/10 (90%) | 1/10 |
| Interaction design | design | 9/10 (90%) | 0/10 |
| Security certifications | credentials | 9/10 (90%) | 0/10 |
| Threat modeling | security | 9/10 (90%) | 0/10 |
| Vulnerability management | security | 9/10 (90%) | 0/10 |
| Backend services | engineering | 10/10 (100%) | 2/10 |
| Commercial contracts | legal | 10/10 (100%) | 0/10 |
| Design portfolio | credentials | 10/10 (100%) | 1/10 |
| Managing outside counsel | legal | 10/10 (100%) | 0/10 |
| Prototyping | design | 10/10 (100%) | 0/10 |
| Rust | tools | 10/10 (100%) | 0/10 |
