"""What the refresh workflows (.github/workflows/refresh-*.yml) wait on, read from the run's own jobs.

usage: python3 -m pipeline.refresh_wait probe --job NAME [--minutes 3]
       python3 -m pipeline.refresh_wait settle [--expected N]
       python3 -m pipeline.refresh_wait queued

GitHub keeps a job queued for up to a day when no runner has its labels, and a job that `needs` it waits that day.
So no job of a refresh needs a job that may run on the Mac's runners. Instead:
- probe: the plan job asks whether the probe job (one trivial step on the Mac's labels) left the queue within
  --minutes. Writes runners=self-hosted when it did, runners=hosted-fallback when not: the families then keep their
  GitHub-hosted lines.
- settle: the settle job polls the run's jobs once a minute and ends when every job named "scrape ..." is completed;
  or when one is still queued, none is in progress and no scrape job started or ended for STALL_S (no runner is
  taking them); or at LIMIT_S. The build job needs settle, not the scrape jobs, and goes ahead without the families
  that did not finish. Writes case= and jobs= (each scrape job's status and conclusion, for pipeline.refresh_report).
  --expected N is how many scrape jobs the plan made: 0 ends at once (the plan left out every family), absent means
  unknown (at least one is to come).
- queued: the close job lists the jobs of the run still queued (queued=, names joined by "; "), so it can cancel the
  run instead of letting those jobs hold the workflow's concurrency group for a day.

Standard library only: the jobs run it with the runner's own python3, after actions/checkout and nothing else.
Reads GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID and GITHUB_OUTPUT from the environment. Every command exits 0
unless its arguments are wrong: a wait that cannot read the API ends and says so.
"""
import argparse
import datetime
import json
import os
import sys
import time
import urllib.request

STALL_S = 30 * 60    # no scrape job started or ended for this long, one queued and none running: the runners take nothing
LIMIT_S = 345 * 60   # the settle job's own limit (its timeout-minutes is 355)
WAITING = ("queued", "waiting", "pending", "requested")   # statuses of a job no runner has taken
API_FAILURES = 10    # the jobs API failed this many times in a row: the wait ends


def epoch(stamp):
    """An API time ("2026-12-19T17:03:01Z") as seconds since 1970, or None."""
    if not stamp:
        return None
    return datetime.datetime.fromisoformat(stamp.replace("Z", "+00:00")).timestamp()


def scrape_jobs(jobs):
    return [j for j in jobs if (j.get("name") or "").startswith("scrape ")]


def decide(jobs, last_change, now, started, expected=None, stall=STALL_S, limit=LIMIT_S):
    """Whether the build may start. jobs: the run's jobs as the API lists them (name, status, started_at,
    completed_at). last_change: when the poller last saw a scrape job change status (seconds). started: when the wait
    began. expected: how many scrape jobs the plan made; one not listed yet counts as queued. None: unknown (at least
    one is to come). 0: the plan made none (nothing to fetch), and the wait ends at once.
    Returns (done, case, left): case is "all done", "stalled", "time limit" or "waiting"; left names the scrape jobs
    not completed."""
    if expected == 0:
        return True, "no scrape job", []
    scrape = scrape_jobs(jobs)
    left = sorted(j["name"] for j in scrape if j.get("status") != "completed")
    unlisted = max((expected or 0) - len(scrape), 0 if scrape else 1)   # none listed yet: at least one is to come
    if not left and not unlisted and scrape:
        return True, "all done", []
    if now - started >= limit:
        return True, "time limit", left
    queued = unlisted + sum(1 for j in scrape if j.get("status") in WAITING)
    running = sum(1 for j in scrape if j.get("status") == "in_progress")
    stamps = [epoch(j.get(k)) for j in scrape for k in ("started_at", "completed_at")]
    last = max([last_change, started] + [s for s in stamps if s])
    if queued and not running and now - last >= stall:
        return True, "stalled", left
    return False, "waiting", left


def probe_taken(jobs, name):
    """Whether a runner took the job named `name`: it is in progress, or it ended with success."""
    for j in jobs:
        if j.get("name") == name:
            return j.get("status") == "in_progress" or (j.get("status") == "completed" and j.get("conclusion") == "success")
    return False


def queued_jobs(jobs):
    return sorted(j["name"] for j in jobs if j.get("status") in WAITING)


def statuses(jobs):
    """name -> {status, conclusion} of the scrape jobs, for the report."""
    return {j["name"]: {"status": j.get("status"), "conclusion": j.get("conclusion")} for j in scrape_jobs(jobs)}


def fetch_jobs():
    """Every job of this run (the latest attempt), from the REST API, 100 a page."""
    repo, run = os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_RUN_ID"]
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    out, page = [], 1
    while True:
        req = urllib.request.Request(f"{api}/repos/{repo}/actions/runs/{run}/jobs?per_page=100&page={page}", headers={
            "Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"})
        with urllib.request.urlopen(req, timeout=30) as r:
            body = json.load(r)
        jobs = body.get("jobs") or []
        out += jobs
        if len(jobs) < 100 or len(out) >= body.get("total_count", 0):
            return out
        page += 1


def output(**values):
    path = os.environ.get("GITHUB_OUTPUT")
    lines = [f"{k}={v}" for k, v in values.items()]
    if path:
        with open(path, "a") as f:
            f.write("\n".join(lines) + "\n")
    for line in lines:
        print(line)


def main_probe(job, minutes, fetch=fetch_jobs, sleep=time.sleep, clock=time.time):
    end = clock() + minutes * 60
    while True:
        try:
            if probe_taken(fetch(), job):
                print(f"the Mac's runners took {job!r}")
                return output(runners="self-hosted")
        except Exception as e:
            print(f"jobs API: {type(e).__name__}: {e}"[:300])
        if clock() >= end:
            print(f"::warning::the Mac's runners took no job in {minutes:g} minutes: this run uses GitHub's runners for every family")
            return output(runners="hosted-fallback")
        sleep(10)


def main_settle(expected, fetch=fetch_jobs, sleep=time.sleep, clock=time.time):
    if expected == 0:   # the plan left out every family: no job to wait for, and none will appear
        print("settled (no scrape job): the plan made none")
        return output(case="no scrape job", jobs="{}")
    started = last_change = clock()
    seen, failures, jobs = None, 0, []
    while True:
        try:
            jobs = fetch()
            failures = 0
        except Exception as e:
            failures += 1
            print(f"jobs API: {type(e).__name__}: {e}"[:300])
            if failures >= API_FAILURES:
                case, left = "the jobs API did not answer", sorted(statuses(jobs))
                break
            sleep(60)
            continue
        now = clock()
        snap = {j["name"]: j.get("status") for j in scrape_jobs(jobs)}
        if snap != seen:
            seen, last_change = snap, now
        done, case, left = decide(jobs, last_change, now, started, expected)
        print(f"{(now - started) / 60:.0f} min: {case}; not completed: {', '.join(left) or 'none'}", flush=True)
        if done:
            break
        sleep(60)
    print(f"settled ({case}); scrape jobs not completed: {', '.join(left) or 'none'}")
    output(case=case, jobs=json.dumps(statuses(jobs), sort_keys=True))


def main(argv=None):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("probe", help="whether a runner took the probe job within --minutes")
    p.add_argument("--job", required=True)
    p.add_argument("--minutes", type=float, default=3)
    p = sub.add_parser("settle", help="wait for the scrape jobs (see the module's docstring)")
    p.add_argument("--expected", type=int, default=None, help="how many scrape jobs the plan made (0: none, the wait "
                   "ends at once; absent: unknown, at least one is to come)")
    sub.add_parser("queued", help="the jobs of the run still queued")
    args = ap.parse_args(argv)
    if args.cmd == "probe":
        main_probe(args.job, args.minutes)
    elif args.cmd == "settle":
        main_settle(args.expected)
    else:
        try:
            names = queued_jobs(fetch_jobs())
        except Exception as e:
            print(f"jobs API: {type(e).__name__}: {e}"[:300])
            names = []
        output(queued="; ".join(names))


if __name__ == "__main__":
    sys.exit(main())
