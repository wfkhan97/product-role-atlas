import glob, json, os, sys
run_url, evals_ok, checks_ok, editorial_ok = sys.argv[1:5]
rows = [json.load(open(p)) for p in sorted(glob.glob("summary/*.json"))]
lines = [f"MBA refresh of {os.environ['DATE']} by the refresh-mba workflow: [the run]({run_url}). "
         + ("Trial run (one employer per family). " if os.environ.get("TRIAL") == "true" else "")
         + (f"Only: {os.environ['ONLY']}. " if os.environ.get("ONLY") else "")
         + "Opened by the job, and merged by it when the pipeline evals and the blocking checks pass (the repository variable REFRESH_AUTO_MERGE set to off turns that off); otherwise a draft for the owner. The editorial checks (taxonomy eval, class picker eval) are reported and never hold the postings.", "",
         "| family | employers | fetched | kept | open | new | closed | partial | failed |", "|---|---|---|---|---|---|---|---|---|"]
for r in rows:
    c = r["counts"]
    lines.append(f"| {r['family']} | {c.get('employers', 0)} | {c.get('postings fetched', 0)} | {c.get('kept', 0)} | {c.get('open', 0)} | {c.get('new', 0)} | {c.get('closed', 0)} | {len(r['partial'])} | {len(r['failed'])} |")
notes = [f"- {r['family']}: partial {'; '.join(r['partial'])}" for r in rows if r["partial"]] + [f"- {r['family']}: failed {'; '.join(r['failed'])}" for r in rows if r["failed"]]
if notes: lines += ["", "Partial fetches and failed employers:", ""] + notes
lines += ["", f"Pipeline evals: {evals_ok}. Blocking checks in the job: {checks_ok}. Editorial checks: {editorial_ok}.", ""]
if editorial_ok != "success": lines += ["**The editorial checks failed.** The postings are sound and merge; the hand-written content needs a fix (editorial.txt below), and CI on main fails on it until then.", ""]
if os.path.exists("summary/directory.txt"): lines += ["**The company directory was not republished.** The old web/data/companies.json is kept; the postings are not affected (directory.txt below).", ""]
for name in ("evals.txt", "checks.txt", "editorial.txt", "directory.txt"):
    if os.path.exists(f"summary/{name}"):
        tail = open(f"summary/{name}", errors="replace").read().splitlines()[-25:]
        lines += [f"<details><summary>{name}</summary>", "", "```", *tail, "```", "", "</details>", ""]
print("\n".join(lines))
