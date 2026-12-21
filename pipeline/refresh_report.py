"""The refresh workflows' report (.github/workflows/refresh-*.yml): one summary per scrape job, one pull request body.

usage: python -m pipeline.refresh_report summarise --family TAG --log PATH [--out summary] [--budget-minutes N] [--outcomes FILE]
       python -m pipeline.refresh_report body --roles mba|product|tech --run-url URL --evals O --checks O --editorial O
                                          [--dir summary] [--runners R] [--snapshot O] [--proposals FILE] [--build-log PATH]

summarise (each scrape job, also when the scrape failed) reads the job's pipeline.scrape log into <out>/<TAG>.json:
the counts of the "scrape done in" line, the warnings and errors, the partial fetches, the failed employers, one row
per employer read, and "out_of_time" ({minutes, not_read, of}) from the line the scraper writes when its budget ended.
"done" says whether the scrape reached its last line. --outcomes adds the scraper's outcome per employer
(pipeline.scrape --outcomes) as "outcomes".

body (the build job) prints the pull request's body from every <dir>/*.json summary and the files the build wrote
there (evals.txt, checks.txt, editorial.txt, directory.txt). Before the table it names each family that did not
finish and why: from its summary (out of time, or stopped before its end), or, with no summary, from the scrape job's
status that the settle job saw (pipeline.refresh_wait). FAMILIES (the plan's family rows, JSON) says which families
were expected; SCRAPE_JOBS (name -> {status, conclusion}, JSON) gives the jobs' statuses. DATE, ONLY and TRIAL are
read from the environment as the workflows set them. --runners hosted-fallback adds the line that the Mac's runners
took no job; --snapshot failure the line that the dated snapshot was not written. Each family's employers not read
because the site refuses this address are named from its outcomes (count, first ten). --proposals names the boards
that moved (pipeline.resolve's file) and the employers that need research; --build-log reads the extract's line on
the open postings that would expire (pipeline.extract, EXPIRE_OPEN).

Standard library only (and pipeline.log, which is too).
"""
import argparse
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pipeline import log  # noqa: E402

PARTIAL_RE = re.compile(r"pipeline\.scrape: (.+?): partial fetch, (.+)$")
FAILED_RE = re.compile(r"pipeline\.scrape: (.+?) \(\w+\) failed after [^:]+: (\w+): (.{0,80})")
FETCHED_RE = re.compile(r"pipeline\.scrape: (.+?) \((\w+)\): fetched (\d+), kept (\d+) \((\d+) open\), new (\d+), reopened (\d+), closed (\d+)")
OUT_OF_TIME_RE = re.compile(r"pipeline\.scrape: out of time after ([\d.e+-]+) min \(the budget\): (\d+) of (\d+) employers not "
                            r"read; their files are as they were: (.*)$")
WAITING = ("queued", "waiting", "pending", "requested")


def summarise(tag, path, budget=None, outcomes=None):
    out = {"family": tag, "counts": {}, "warnings": 0, "errors": 0, "partial": [], "failed": [], "employers": [],
           "done": False, "budget_minutes": budget, "out_of_time": None}
    if outcomes and os.path.exists(outcomes):
        try:
            out["outcomes"] = json.load(open(outcomes))
        except ValueError:   # a file cut by a stopped job: the summary goes on without it
            out["outcomes"] = []
    if not os.path.exists(path):
        return out
    for line in open(path, encoding="utf-8", errors="replace"):
        line = line.rstrip()
        if " WARNING " in line:
            out["warnings"] += 1
            m = PARTIAL_RE.search(line)
            if m:
                out["partial"].append(f"{m.group(1)} ({m.group(2)})")
        elif " ERROR " in line:
            out["errors"] += 1
            m = FAILED_RE.search(line)
            if m:
                out["failed"].append(f"{m.group(1)}: {m.group(2)} {m.group(3)}")
            m = OUT_OF_TIME_RE.search(line)
            if m:
                out["out_of_time"] = {"minutes": float(m.group(1)), "not_read": [x for x in m.group(4).split("; ") if x],
                                      "of": int(m.group(3))}
        elif "scrape done in" in line:
            out["counts"] = log.counts_of(line.split("pipeline.scrape: ", 1)[-1])
            out["done"] = True
        elif " INFO " in line and ": fetched " in line:
            m = FETCHED_RE.search(line)
            if m:
                out["employers"].append({"name": m.group(1), "fetched": int(m.group(3)), "kept": int(m.group(4)),
                                         "open": int(m.group(5)), "new": int(m.group(6)), "closed": int(m.group(8))})
    return out


def tag_of(row):
    """The summary's name for a family row of the plan (a shard of a family has its own)."""
    return row["family"] + (f"_{row['shard']}of{row['shards']}" if row.get("shards") else "")


def job_of(row):
    """The scrape job's name for a family row, as the workflows name it."""
    return f"scrape {row['family']}" + (f" {row['shard']} of {row['shards']}" if row.get("shards") else "")


def unfinished(rows, families, jobs):
    """(tag, why) for each expected family that did not finish."""
    by_tag = {r["family"]: r for r in rows}
    out = []
    for f in families or []:
        tag = tag_of(f)
        r = by_tag.get(tag)
        if r is not None:
            oot = r.get("out_of_time")
            if oot:
                out.append((tag, f"ran out of time after {oot['minutes']:g} min: {len(oot['not_read'])} of {oot['of']} employers not read"))
            elif not r.get("done", bool(r.get("counts"))):
                out.append((tag, "the scrape stopped before its end (it failed, or the job reached its time limit)"))
            continue
        if jobs is None:
            out.append((tag, "no summary: the job did not run or did not end (see the run)"))
            continue
        st = jobs.get(job_of(f)) or {}
        if not st or st.get("status") in WAITING:
            out.append((tag, "did not run: no runner took the job"))
        elif st.get("status") == "in_progress":
            out.append((tag, "still running when the build started"))
        else:
            out.append((tag, "the job failed or was stopped before it wrote a summary"))
    return out


def details(d):
    """One block of lines per file the build wrote, each its last 25 lines."""
    blocks = []
    for name in ("evals.txt", "checks.txt", "editorial.txt", "directory.txt"):
        if os.path.exists(os.path.join(d, name)):
            tail = open(os.path.join(d, name), errors="replace").read().splitlines()[-25:]
            blocks.append([f"<details><summary>{name}</summary>", "", "```", *tail, "```", "", "</details>"])
    return blocks


AUTO = ("Opened by the job, and merged by it when the pipeline evals and the blocking checks pass (the repository variable "
        "REFRESH_AUTO_MERGE set to off turns that off); otherwise a draft for the owner. The editorial checks (taxonomy eval, "
        "class picker eval) are reported and never hold the postings.")
EDITORIAL = ("**The editorial checks failed.** The postings are sound and merge; the hand-written content needs a fix "
             "(editorial.txt below), and CI on main fails on it until then.")
DIRECTORY = ("**The company directory was not republished.** The old web/data/companies.json is kept; the postings are not "
             "affected (directory.txt below).")
SNAPSHOT = "The dated snapshot of the backlog was not written (see the run)."
FAILING = "Selective run: the employers whose health record is failing (pipeline.scrape --failing)."
EXPIRE_NOTE = "open postings not seen for 14 days, pipeline.extract EXPIRE_OPEN"
FALLBACK = "The Mac's runners took no job in 3 minutes, so this run used GitHub's runners for every family."
CARRIED = ("The employers of these families that were not read keep their postings as they were; nothing of theirs was "
           "closed.")
REFUSED_NAMES = 10   # names listed per family; the rest are counted
RESEARCH_NAMES = 20
EXPIRE_RE = re.compile(r"pipeline\.extract: (expiry (?:off|on): .*)$")


def refused_lines(rows):
    """One line per family whose outcomes hold employers not read because the site refuses this address."""
    out = []
    for r in rows:
        names = sorted(o["company"] for o in r.get("outcomes") or [] if o.get("kind") == "refused")
        if names:
            more = f" and {len(names) - REFUSED_NAMES} more" if len(names) > REFUSED_NAMES else ""
            out.append(f"- {r['family']}: {len(names)} not read, the site refuses this address: "
                       f"{', '.join(names[:REFUSED_NAMES])}{more}")
    return out


def _key(cfg):
    """A board's config in a few characters: host/board, host/site, or the host alone."""
    cfg = cfg or {}
    host = cfg.get("host")
    for k in ("board", "company", "site", "careersection", "siteNumber"):
        if cfg.get(k) not in (None, ""):
            return f"{host}/{cfg[k]}" if host else str(cfg[k])
    return host or "-"


def proposal_lines(path):
    """The resolver's file (pipeline.resolve) as lines for the pull request; none when the file is absent."""
    if not path or not os.path.exists(path):
        return []
    try:
        d = json.load(open(path))
    except ValueError:
        return []
    props, research = d.get("proposals") or [], d.get("needs_research") or []
    lines = []
    if props:
        lines += [f"Boards that moved: {len(props)} proposals (apply by hand in the registry):", ""]
        for p in props:
            lines.append(f"- {p['company']}: {p['old']['ats']}/{_key(p['old'].get('config'))} → {p['new']['ats']}/"
                         f"{_key(p['new'].get('config'))}, found: {p.get('found')}")
        lines.append("")
    if research:
        lines += [f"Needs research: {len(research)} employers", ""]
        for r in research[:RESEARCH_NAMES]:
            tried = "; ".join(r.get("tried") or [])
            lines.append(f"- {r['company']} ({(r.get('old') or {}).get('url') or '-'}): {tried[:200]}")
        if len(research) > RESEARCH_NAMES:
            lines.append(f"- and {len(research) - RESEARCH_NAMES} more in {os.path.basename(path)}")
        lines.append("")
    return lines


def expiry_line(path):
    """The extract's line on the open postings not seen for EXPIRE_DAYS (pipeline.extract), or None."""
    if not path or not os.path.exists(path):
        return None
    found = None
    for line in open(path, encoding="utf-8", errors="replace"):
        m = EXPIRE_RE.search(line.rstrip())
        if m:
            found = m.group(1)
    return found


def body(roles, d, run_url, evals_ok, checks_ok, editorial_ok, date, only="", trial=False, families=None, jobs=None,
         runners="", snapshot="", proposals=None, build_log=None, failing=False):
    rows = []
    for p in sorted(glob.glob(os.path.join(d, "*.json"))):
        r = json.load(open(p))
        if isinstance(r, dict) and "family" in r and "counts" in r:   # not a count-only file (count_<family>.json)
            rows.append(r)
    head = []
    if runners == "hosted-fallback":
        head += [FALLBACK, ""]
    late = unfinished(rows, families, jobs)
    if late:
        head += ["Families that did not finish:", ""] + [f"- {tag}: {why}" for tag, why in late] + ["", CARRIED, ""]
    refused = refused_lines(rows)
    tail = proposal_lines(proposals)
    expiry = expiry_line(build_log)
    if expiry:
        tail += [f"Expiry ({EXPIRE_NOTE}): {expiry}", ""]
    if roles == "tech":
        lines = ["Tech role set refresh of " + date + f" by the refresh-tech workflow: [the run]({run_url}). Opened by the job, "
                 "and merged by it when the set's evals and the blocking checks pass (REFRESH_AUTO_MERGE=off leaves it open); "
                 "otherwise a draft for the owner. The editorial checks (taxonomy eval, class picker eval) are reported and "
                 "never hold the postings. The set is not shown until CONFIG.TECH_ENABLED."
                 + (f" Only: {only}." if only else "") + (f" {FAILING}" if failing else ""), "", *head,
                 f"Evals: {evals_ok}. Blocking checks in the job: {checks_ok}. Editorial checks: {editorial_ok}."]
        if refused:
            lines += ["", "Not read, the site refuses this address:", "", *refused]
        if tail:
            lines += ["", *tail[:-1]]
        if snapshot == "failure":
            lines += ["", SNAPSHOT]
        if editorial_ok != "success":
            lines += ["", EDITORIAL]
        if os.path.exists(os.path.join(d, "directory.txt")):
            lines += ["", DIRECTORY]
        for block in details(d):
            lines += [""] + block
        return "\n".join(lines) + "\n"
    name, workflow = {"mba": ("MBA", "refresh-mba"), "product": ("Product", "refresh-product")}[roles]
    lines = [f"{name} refresh of {date} by the {workflow} workflow: [the run]({run_url}). "
             + ("Trial run (one employer per family). " if trial else "")
             + (f"Only: {only}. " if only else "")
             + (f"{FAILING} " if failing else "")
             + AUTO, "", *head,
             "| family | employers | fetched | kept | open | new | closed | partial | failed |", "|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        c = r["counts"]
        lines.append(f"| {r['family']} | {c.get('employers', 0)} | {c.get('postings fetched', 0)} | {c.get('kept', 0)} | {c.get('open', 0)} | {c.get('new', 0)} | {c.get('closed', 0)} | {len(r['partial'])} | {len(r['failed'])} |")
    notes = [f"- {r['family']}: partial {'; '.join(r['partial'])}" for r in rows if r["partial"]] + [f"- {r['family']}: failed {'; '.join(r['failed'])}" for r in rows if r["failed"]] + refused
    if notes:
        lines += ["", "Partial fetches and failed employers:", ""] + notes
    if tail:
        lines += [""] + tail[:-1]
    lines += ["", f"Pipeline evals: {evals_ok}. Blocking checks in the job: {checks_ok}. Editorial checks: {editorial_ok}.", ""]
    if snapshot == "failure":
        lines += [SNAPSHOT, ""]
    if editorial_ok != "success":
        lines += [EDITORIAL, ""]
    if os.path.exists(os.path.join(d, "directory.txt")):
        lines += [DIRECTORY, ""]
    for block in details(d):
        lines += block + [""]
    return "\n".join(lines) + "\n"


def _json_env(name):
    v = os.environ.get(name, "").strip()
    return json.loads(v) if v else None


def main(argv=None):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("summarise")
    p.add_argument("--family", required=True, help="the summary's name: the family, or family_KofN for a shard")
    p.add_argument("--log", required=True)
    p.add_argument("--out", default="summary")
    p.add_argument("--budget-minutes", type=float)
    p.add_argument("--outcomes", help="the scraper's outcomes file (pipeline.scrape --outcomes)")
    p = sub.add_parser("body")
    p.add_argument("--roles", choices=("mba", "product", "tech"), required=True)
    p.add_argument("--dir", default="summary")
    p.add_argument("--run-url", required=True)
    p.add_argument("--evals", required=True)
    p.add_argument("--checks", required=True)
    p.add_argument("--editorial", required=True)
    p.add_argument("--runners", default="")
    p.add_argument("--snapshot", default="")
    p.add_argument("--proposals", help="pipeline.resolve's file (data/processed/board_proposals_<roles>.json)")
    p.add_argument("--build-log", help="the build job's log, for the extract's expiry line")
    args = ap.parse_args(argv)
    if args.cmd == "summarise":
        os.makedirs(args.out, exist_ok=True)
        out = summarise(args.family, args.log, args.budget_minutes, args.outcomes)
        with open(os.path.join(args.out, f"{args.family}.json"), "w") as f:
            json.dump(out, f, indent=1)
        print(json.dumps(out["counts"]))
        return
    sys.stdout.write(body(args.roles, args.dir, args.run_url, args.evals, args.checks, args.editorial,
                          os.environ.get("DATE", ""), os.environ.get("ONLY", ""), os.environ.get("TRIAL") == "true",
                          _json_env("FAMILIES"), _json_env("SCRAPE_JOBS"), args.runners, args.snapshot, args.proposals,
                          args.build_log, os.environ.get("FAILING") == "true"))


if __name__ == "__main__":
    main()
