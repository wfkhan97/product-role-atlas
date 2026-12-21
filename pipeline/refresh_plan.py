"""The plan job of the refresh workflows: which scrape jobs a run starts, on which runner, with which budget.

    python -m pipeline.refresh_plan --roles mba     # reads its inputs from the environment (below), writes GITHUB_OUTPUT

A family (or a shard of one) with no employer to fetch in this run starts no job: a family the registry no longer
uses (Yello since Kearney moved to Workday), and on a selective run (`only`, `failing`) every family with no named or
failing employer. One line names the families left out and why. The counts come from pipeline.scrape.family_counts,
the rule the scrape itself applies, with no request to any board. When the counts cannot be made (the registry does
not load, the health table cannot be read), every family with an employer is kept and one line says so: the plan
never fails a run for that.

Environment: FAMILIES (one JSON object per line: family, runner, minutes, and shard/shards for a split family), ATS
(a family or "all"), SELF_HOSTED (REFRESH_SELF_HOSTED), RUNNERS (self-hosted, hosted-fallback or hosted), BUDGET (one
budget for every family), ONLY (comma-separated names), FAILING ("true"), TRIAL ("true": every family with an
employer, each reads its trial employer), COUNT_ONLY ("true", tech: the four families a count can read).
Outputs: families (the matrix rows, JSON), count, runners.
"""
import argparse
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

COUNTED = ("workday", "greenhouse", "ashby", "lever")   # what a tech count-only run can read


def label(row):
    return f"{row['family']} {row['shard']}/{row['shards']}" if row.get("shards") else row["family"]


def names(only):
    return [n.strip() for n in (only or "").split(",") if n.strip()]


def left_line(left):
    """One line for the families left out, grouped by reason, in plan order."""
    why = {}
    for k, w in left:
        why.setdefault(w, []).append(k)
    return "; ".join(f"{w}: {', '.join(ks)}" for w, ks in why.items())


def plan(rows, selected, registry, ats="all", runners="hosted", self_hosted=(), budget="", count_only=False):
    """The matrix rows a run starts, and the rows left out with their reason.

    rows: the workflow's family lines. selected: {family or "family K/N": employers this run fetches} (None: unknown,
    every family with an employer is kept). registry: the same counts with no name applied (None: unknown, every
    row is kept). Raises SystemExit for an `ats` the workflow does not list, as before."""
    rows = [dict(r) for r in rows]
    if count_only:
        rows = [r for r in rows if r["family"] in COUNTED]
    if ats != "all":
        rows = [r for r in rows if r["family"] == ats]
        if not rows:
            raise SystemExit(f"::error::no family {ats!r} in this workflow")
    kept, left = [], []
    for r in rows:
        key = label(r)
        if registry is not None and not registry.get(key, registry.get(r["family"], 0)):
            left.append((key, "no employer in the registry"))
            continue
        if selected is not None and not selected.get(key, selected.get(r["family"], 0)):
            left.append((key, "no named or failing employer"))
            continue
        kept.append(r)
    mine = set(self_hosted)
    for r in kept:
        if r["family"] in mine and runners == "self-hosted":
            r["runner"] = ["self-hosted", "macOS"]
        if budget:
            r["minutes"] = float(budget)
        r["timeout"] = math.ceil(r["minutes"]) + 15   # GitHub's expressions cannot add
    return kept, left


def counts(roles, rows, only=None, failing=False, trial=False):
    """(selected, registry, note): pipeline.scrape.family_counts for this run, with "family K/N" keys for the split
    families. A count that cannot be made is None, with a note."""
    from pipeline import backlog, health, scrape
    shards = {r["family"]: r["shards"] for r in rows if r.get("shards")}
    try:
        reg = scrape.load_registry(roles)
    except Exception as e:   # the plan never fails a run on this: every family is kept
        return None, None, f"the registry did not load ({type(e).__name__}: {e}); every family is kept"
    registry = scrape.family_counts(reg, shards=shards)
    if trial:   # each family reads its own trial employer (evals/runner_trial.json), or all of it when it has none
        return None, registry, None
    note, fail_set = None, None
    if failing:
        fail_set = health.failing(roles, 1) if backlog.configured() else None
        if fail_set is None:
            return None, registry, "the employer_health table cannot be read; every family with an employer is kept"
    if not only and fail_set is None:
        return None, registry, None
    return scrape.family_counts(reg, only=only, failing=fail_set, shards=shards), registry, note


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--roles", choices=["product", "mba", "tech"], required=True)
    a = ap.parse_args(argv)
    env = os.environ
    rows = [json.loads(line) for line in env.get("FAMILIES", "").splitlines() if line.strip()]
    only = names(env.get("ONLY"))
    selected, registry, note = counts(a.roles, rows, only, env.get("FAILING") == "true", env.get("TRIAL") == "true")
    if note:
        print(f"::warning::{note}")
    runners = env.get("RUNNERS", "hosted")
    mine = [x.strip() for x in env.get("SELF_HOSTED", "").split(",") if x.strip()]
    kept, left = plan(rows, selected, registry, env.get("ATS", "all"), runners, mine, env.get("BUDGET", "").strip(),
                      env.get("COUNT_ONLY") == "true")
    if left:
        print("left out: " + left_line(left))
    print(f"{runners}: " + (", ".join(f"{label(r)} ({r['minutes']:g} min)" for r in kept) or "no family: nothing to fetch"))
    out = env.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write("families=" + json.dumps(kept) + "\n")
            f.write(f"count={len(kept)}\nrunners={runners}\n")
    return kept, left


if __name__ == "__main__":
    main()
