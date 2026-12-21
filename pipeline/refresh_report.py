"""The refresh workflows' report (.github/workflows/refresh-*.yml): one summary per scrape job, one pull request body
and its title.

usage: python -m pipeline.refresh_report summarise --family TAG --log PATH [--out summary] [--budget-minutes N] [--outcomes FILE]
       python -m pipeline.refresh_report body --roles mba|product|tech --run-url URL --evals O --checks O --editorial O
                                          [--dir summary] [--runners R] [--snapshot O] [--proposals FILE] [--build-log PATH]
                                          [--stats FILE]
       python -m pipeline.refresh_report title --roles mba|product|tech --evals O --checks O --editorial O
                                          [--selective] [--stats FILE]

summarise (each scrape job, also when the scrape failed) reads the job's pipeline.scrape log into <out>/<TAG>.json:
the counts of the "scrape done in" line, the warnings and errors, the partial fetches, the failed employers, one row
per employer read, and "out_of_time" ({minutes, not_read, of}) from the line the scraper writes when its budget ended.
"done" says whether the scrape reached its last line. --outcomes adds the scraper's outcome per employer
(pipeline.scrape --outcomes) as "outcomes".

body (the build job) prints the pull request's body from every <dir>/*.json summary, the stats file
(pipeline.refresh_stats, data/processed/refresh_health_<roles>.json; read only when its date is DATE) and the files
the build wrote in <dir> (evals.txt, checks.txt, editorial.txt, directory.txt). In order: the headline (the shares
verified in the last 7 days, against the floors and the last merged refresh), the open postings expiry hides (or
would, for a role set it is off for), the run, the families that did not finish and why (from the summary, or from the
scrape job's status that the settle job saw: FAMILIES and SCRAPE_JOBS, JSON, from the environment), the table by family
(from each summary's outcomes, or from its partial and failed lists when it has none), the employers not read, read in
part and read to our page cap, the boards that moved and the employers that need research (--proposals,
pipeline.resolve's file), and the checks.
DATE, ONLY, TRIAL and FAILING are read from the environment as the workflows set them. --runners hosted-fallback adds
the line that the Mac's runners took no job; --snapshot failure the line that the dated snapshot was not written;
--build-log reads the extract's line on the open postings that expire or would (pipeline.extract, expiry_on). The body
is cut to GitHub's limit, the longest lists first.

title prints the pull request's title: "(evals failed: do not merge)" when the evals or the blocking checks failed;
else the two shares (BELOW FLOOR first when one is under its floor), then "(selective)", then "(editorial checks to
fix)" when the editorial checks failed (owner, 2026-11-29). With no stats file of the day: the form without shares.

Standard library only (and pipeline.log, which is too; pipeline.health, also standard library, for an old summary).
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
EXPIRE_NOTE = "open postings not seen for 14 days, pipeline.extract expiry_on"
FALLBACK = "The Mac's runners took no job in 3 minutes, so this run used GitHub's runners for every family."
CARRIED = ("The employers of these families that were not read keep their postings as they were; nothing of theirs was "
           "closed.")
RESEARCH_NAMES = 20
EXPIRE_RE = re.compile(r"pipeline\.extract: (expiry (?:off|on): .*)$")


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


# The floors of the headline and the title (owner, 2026-12-21; PLAN.md, "One number for a refresh"): low on purpose, so
# only a badly broken refresh is flagged. The MBA set was at about 80% of employers and 70% of open postings when they
# were set. They are whole percents, compared with the shown values.
FLOOR_EMPLOYERS = 60
FLOOR_POSTINGS = 50
DAYS = 7          # pipeline.refresh_stats.DAYS
NAMES = 15        # names listed per kind; the rest are counted
NOTE_CHARS = 90
MAX_BODY = 65536  # GitHub's limit on a pull request body, in characters
CUT = "… truncated, see the run"
READ_IN_PART = ("front_end", "few_came_back", "listing_error")
NOT_READ = ("moved", "dns", "timeout", "server_error", "refused", "out_of_time", "other")
NOT_READ_WORDS = {"moved": "the board moved or is gone (404)", "dns": "the host does not resolve", "timeout": "timed out",
                  "server_error": "server error", "refused": "the site refuses our address", "out_of_time": "out of time",
                  "other": "other"}
IN_PART_WORDS = {"front_end": "read from the employer's own careers site or the board's sitemap after the board refused; "
                              "nothing was closed",
                 "few_came_back": "far fewer postings came back than were open",
                 "listing_error": "a listing page failed"}
NOTED = {"moved", "dns", "timeout", "server_error", "other", "few_came_back", "listing_error"}   # names with their note
PAGE_CAP = ("This is our own limit on pages per search, not a fault: postings beyond it are checked one by one.")
NOT_READ_NOTE = "Their postings stay as they were; nothing of theirs was closed."
NO_STATS = "The verified shares were not computed this run (pipeline.refresh_stats failed or did not run; see the run)."


def scrape_slug(name):
    """pipeline.scrape.slug, which this module does not import (the scraper's adapters are not standard library)."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _partial_line(p):
    """(name, reason) of an old summary's partial entry "Name (reason)"."""
    m = re.match(r"(.+?) \((.*)\)$", p)
    return (m.group(1), m.group(2)) if m else (p, "")


OLD_UNREAD = re.compile(r"\d+ listing page\(s\) not read \((.*?)\); (?=nothing was closed|\d+ missing postings|no open posting|the check)")
OLD_CHECKED = re.compile(r"(\d+) missing postings checked one by one")


def _old_partial(text):
    """(reasons, checked) of an old partial line. pipeline.scrape wrote "N listing page(s) not read (first reason); how
    the missing postings were checked", or a reason alone ("4 of 39 open postings came back; nothing was closed"): the
    first reason stands for all, and the check is not a reason."""
    m = OLD_UNREAD.match(text or "")
    c = OLD_CHECKED.search(text or "")
    return ([m.group(1)] if m else [text or "a listing page failed"]), (int(c.group(1)) if c else None)


def outcomes_of(r):
    """A family summary's outcomes; for a summary written before outcomes existed (an old artifact), the same records
    rebuilt from its lists: each employer read is full, or partial with the reason of its partial line; each failed
    employer and each one out of time is not_read. Kinds by pipeline.health.classify; an old partial line holds only
    its first reason, so its kind is a close reading, not the scrape's own."""
    if r.get("outcomes") is not None:
        return r["outcomes"]
    from pipeline import health
    part = dict(_partial_line(p) for p in r.get("partial") or [])
    out = []
    for e in r.get("employers") or []:
        counts = {k: e.get(k, 0) for k in ("fetched", "kept", "open", "new", "closed")}
        st, kind, note = "full", "ok", ""
        if e["name"] in part:
            reasons, checked = _old_partial(part[e["name"]])
            st, kind, note = health.classify(partial=reasons)
            if checked is not None:
                counts["checked"] = checked
        out.append(health.outcome(e["name"], scrape_slug(e["name"]), None, st, kind, note, counts))
    read = {e["name"] for e in r.get("employers") or []}
    for name, reason in part.items():   # a partial line with no row read (a log cut before it)
        if name not in read:
            st, kind, note = health.classify(partial=_old_partial(reason)[0])
            out.append(health.outcome(name, scrape_slug(name), None, st, kind, note))
    for f in r.get("failed") or []:
        name, _, rest = f.partition(": ")
        err, _, msg = rest.partition(" ")
        st, kind, note = health.classify(error=(err, msg))
        out.append(health.outcome(name, scrape_slug(name), None, st, kind, note))
    for name in (r.get("out_of_time") or {}).get("not_read") or []:
        out.append(health.outcome(name, scrape_slug(name), None, "not_read", "out_of_time", "the run was out of time"))
    return out


def pct(share):
    """A share (0..1) as a whole percent, half up; None stays None."""
    return None if share is None else int(share * 100 + 0.5)


def load_stats(path, date):
    """The stats file of pipeline.refresh_stats when it was written for this date; None otherwise (absent, unreadable,
    or the last merged refresh's file left in the checkout by a failed stats step)."""
    if not path or not os.path.exists(path):
        return None
    try:
        s = json.load(open(path))
        if s.get("date") != date or s["employers"].get("verified_share") is None or s["postings"].get("verified_share") is None:
            return None
        return s
    except (ValueError, KeyError, TypeError, AttributeError):
        return None


def shares(stats):
    return pct(stats["employers"]["verified_share"]), pct(stats["postings"]["verified_share"])


def below(stats):
    """The shares under their floor, as words: [] when none is."""
    es, ps = shares(stats)
    return ([f"employers under {FLOOR_EMPLOYERS}%"] if es < FLOOR_EMPLOYERS else []) + \
        ([f"open postings under {FLOOR_POSTINGS}%"] if ps < FLOOR_POSTINGS else [])


def _points(n, what):
    return f"{n:+d} point{'' if abs(n) == 1 else 's'} {what}" if n else f"0 points {what}"


def headline(stats):
    """The body's first line: bold, one line."""
    e, p = stats["employers"], stats["postings"]
    es, ps = shares(stats)
    low = below(stats)
    s = (f"Below the floor: {' and '.join(low)}. " if low else "") + \
        (f"Verified in the last {DAYS} days: {es}% of employers ({e['full_7d']:,} in full, {e['cap_7d']:,} to our page cap, "
         f"of {e['total']:,}) and {ps}% of open postings ({p['seen_7d']:,} of {p['open']:,}).")
    if e.get("source") == "this run only":
        s += " Employers counted from this run only: the health table could not be read."
    prev = stats.get("previous")
    if prev and prev.get("employers_verified_share") is not None and prev.get("postings_seen_7d_share") is not None:
        s += (f" Change from the refresh of {prev['date']}: {_points(es - pct(prev['employers_verified_share']), 'employers')}, "
              f"{_points(ps - pct(prev['postings_seen_7d_share']), 'postings')}.")
    else:
        s += " First run with this number."
    return f"**{s}**"


def expiry_sentence(stats, line):
    """The open postings not seen for 14 days that expired (expiry on for the role set: the backlog sets) or are still
    shown (off: the product set, pipeline.extract EXPIRE_DROP_PRODUCT); None without data."""
    largest = ""
    if line and "; largest: " in line:
        largest = " Largest: " + line.split("; largest: ", 1)[1] + "."
    if stats:
        p = stats["postings"]
        if p.get("expiry_on"):
            return f"{p['older']:,} open postings were not seen for more than 14 days and expired ({EXPIRE_NOTE}).{largest}"
        return (f"{p['older']:,} open postings were not seen for more than 14 days and are still shown: expiry is off "
                f"for this role set ({EXPIRE_NOTE}).{largest}")
    return f"Expiry ({EXPIRE_NOTE}): {line}" if line else None


def _group(rows):
    """Every family's outcomes, by bucket: full, page cap, in part, not read."""
    g = {"full": [], "page_cap": [], "part": [], "not_read": []}
    for r in rows:
        for o in outcomes_of(r):
            if o["status"] == "full":
                g["full"].append(o)
            elif o["status"] == "partial":
                g["page_cap" if o["kind"] == "page_cap" else "part"].append(o)
            else:
                g["not_read"].append(o)
    return g


def table(rows):
    head = ["| family | employers | read in full | to our page cap | read in part | not read | fetched | open | new | closed |",
            "|---|---|---|---|---|---|---|---|---|---|"]
    lines, tot = [], [0] * 9
    for r in rows:
        g = _group([r])
        c = r["counts"]
        outs = outcomes_of(r)
        n = [len(outs) if r.get("outcomes") is not None else c.get("employers", 0), len(g["full"]), len(g["page_cap"]),
             len(g["part"]), len(g["not_read"]), c.get("postings fetched", 0), c.get("open", 0), c.get("new", 0),
             c.get("closed", 0)]
        tot = [a + b for a, b in zip(tot, n)]
        lines.append(f"| {r['family']} | " + " | ".join(str(x) for x in n) + " |")
    return head + lines + ["| **total** | " + " | ".join(f"**{x}**" for x in tot) + " |"]


def employers(n):
    return f"{n:,} employer" + ("" if n == 1 else "s")


def _names(outs, noted):
    names = sorted(outs, key=lambda o: o["company"].lower())
    shown = [o["company"] + (f" ({o['note'][:NOTE_CHARS]})" if noted and o.get("note") else "") for o in names[:NAMES]]
    more = f" and {len(names) - NAMES} more" if len(names) > NAMES else ""
    return ", ".join(shown) + more


def kind_lists(rows):
    """The not read, read in part and page cap sections, as blocks (title lines, list lines)."""
    g = _group(rows)
    blocks = []
    if g["not_read"]:
        lines = []
        for k in NOT_READ:
            outs = [o for o in g["not_read"] if (o["kind"] if o["kind"] in NOT_READ else "other") == k]
            if outs:
                lines.append(f"- {NOT_READ_WORDS[k]} ({len(outs):,}): {_names(outs, k in NOTED)}")
        blocks.append(([f"**Not read: {employers(len(g['not_read']))}.** {NOT_READ_NOTE}", ""], lines))
    if g["part"]:
        lines = []
        for k in READ_IN_PART:
            outs = [o for o in g["part"] if (o["kind"] if o["kind"] in READ_IN_PART else "listing_error") == k]
            if outs:
                lines.append(f"- {IN_PART_WORDS[k]} ({len(outs):,}): {_names(outs, k in NOTED)}")
        blocks.append(([f"**Read in part: {employers(len(g['part']))}.**", ""], lines))
    if g["page_cap"]:
        lines = []
        for o in sorted(g["page_cap"], key=lambda o: o["company"].lower()):
            c = o.get("counts") or {}
            what = [f"{k} {c[k]:,}" for k in ("checked", "fetched", "open") if c.get(k) is not None]
            lines.append(f"- {o['company']}" + (f": {', '.join(what)}" if what else ""))
        blocks.append(([f"Read to our page cap: {employers(len(g['page_cap']))}. {PAGE_CAP}", "",
                        f"<details><summary>{employers(len(g['page_cap']))}, with what was fetched and checked</summary>", ""], lines + ["", "</details>"]))
    return blocks


def _cap(blocks):
    """Join the blocks [(fixed lines, cuttable lines)] into a body of at most MAX_BODY characters: the longest cuttable
    list loses half its lines (and says so) until the body fits; a body still too long is cut at the limit."""
    blocks = [(list(a), list(b), False) for a, b in blocks]

    def text():
        out = []
        for a, b, cut in blocks:
            out += a + b + ([f"- {CUT}"] if cut else [])
        return "\n".join(out) + "\n"

    while len(text()) > MAX_BODY:
        i = max(range(len(blocks)), key=lambda k: sum(len(x) + 1 for x in blocks[k][1]))
        a, b, _ = blocks[i]
        if len(b) <= 1:
            t = text()
            return t[:MAX_BODY - len(CUT) - 2] + "\n" + CUT + "\n"
        blocks[i] = (a, b[:len(b) // 2], True)
    return text()


def body(roles, d, run_url, evals_ok, checks_ok, editorial_ok, date, only="", trial=False, families=None, jobs=None,
         runners="", snapshot="", proposals=None, build_log=None, failing=False, stats=None):
    rows = []
    for p in sorted(glob.glob(os.path.join(d, "*.json"))):
        r = json.load(open(p))
        if isinstance(r, dict) and "family" in r and "counts" in r:   # not a count-only file (count_<family>.json)
            rows.append(r)
    blocks = []   # (fixed lines, lines a cut may shorten)
    top = [headline(stats) if stats else NO_STATS, ""]
    exp = expiry_sentence(stats, expiry_line(build_log))
    if exp:
        top += [exp, ""]
    blocks.append((top, []))
    if roles == "tech":
        blocks.append((["Tech role set refresh of " + date + f" by the refresh-tech workflow: [the run]({run_url}). Opened by "
                        "the job, and merged by it when the set's evals and the blocking checks pass (REFRESH_AUTO_MERGE=off "
                        "leaves it open); otherwise a draft for the owner. The editorial checks (taxonomy eval, class picker "
                        "eval) are reported and never hold the postings. The set is not shown until CONFIG.TECH_ENABLED."
                        + (f" Only: {only}." if only else "") + (f" {FAILING}" if failing else ""), ""], []))
    else:
        name, workflow = {"mba": ("MBA", "refresh-mba"), "product": ("Product", "refresh-product")}[roles]
        blocks.append(([f"{name} refresh of {date} by the {workflow} workflow: [the run]({run_url}). "
                        + ("Trial run (one employer per family). " if trial else "")
                        + (f"Only: {only}. " if only else "")
                        + (f"{FAILING} " if failing else "")
                        + AUTO, ""], []))
    if runners == "hosted-fallback":
        blocks.append(([FALLBACK, ""], []))
    late = unfinished(rows, families, jobs)
    if late:
        blocks.append((["Families that did not finish:", ""], [f"- {tag}: {why}" for tag, why in late]))
        blocks.append((["", CARRIED, ""], []))
    has_outcomes = any(r.get("outcomes") is not None for r in rows)
    if rows and (roles != "tech" or has_outcomes):
        t = table(rows)
        blocks.append((t[:2], t[2:]))
        blocks.append(([""], []))
    for fixed, lines in kind_lists(rows) if roles != "tech" or has_outcomes else []:
        blocks.append((fixed, lines))
        blocks.append(([""], []))
    tail = proposal_lines(proposals)
    if tail:
        # proposal_lines: a header, its list, a blank line, per part; the lists are what a cut shortens
        part = []
        for line in tail:
            if line.startswith("- "):
                part.append(line)
                continue
            if part:
                blocks.append(([], part))
                part = []
            blocks.append(([line], []))
        if part:
            blocks.append(([], part))
    checks = ("Evals" if roles == "tech" else "Pipeline evals") + \
        f": {evals_ok}. Blocking checks in the job: {checks_ok}. Editorial checks: {editorial_ok}."
    blocks.append(([checks, ""], []))
    if snapshot == "failure":
        blocks.append(([SNAPSHOT, ""], []))
    if editorial_ok != "success":
        blocks.append(([EDITORIAL, ""], []))
    if os.path.exists(os.path.join(d, "directory.txt")):
        blocks.append(([DIRECTORY, ""], []))
    for block in details(d):
        blocks.append((block[:3], block[3:-3]))
        blocks.append((block[-3:] + [""], []))
    return _cap(blocks)


SELECTIVE = " (selective)"
EDITORIAL_TITLE = " (editorial checks to fix)"   # owner, 2026-11-29: the phrase stays in the title when they fail


def title(roles, date, evals_ok, checks_ok, editorial_ok, stats=None, selective=False):
    """The pull request's title (the module's docstring has the rules)."""
    name = {"mba": "MBA", "product": "Product", "tech": "Tech"}[roles]
    if evals_ok != "success" or checks_ok != "success":
        return f"{name} refresh of {date} (evals failed: do not merge)"
    t = f"{name} refresh of {date}"
    if stats:
        es, ps = shares(stats)
        t += ": " + ("BELOW FLOOR, " if below(stats) else "") + \
            f"{es}% of employers, {ps}% of open postings verified in {DAYS} days"
    if selective:
        t += SELECTIVE
    if editorial_ok != "success":
        t += EDITORIAL_TITLE
    return t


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
    p.add_argument("--stats", help="pipeline.refresh_stats's file (default data/processed/refresh_health_<roles>.json)")
    p = sub.add_parser("title")
    p.add_argument("--roles", choices=("mba", "product", "tech"), required=True)
    p.add_argument("--evals", required=True)
    p.add_argument("--checks", required=True)
    p.add_argument("--editorial", required=True)
    p.add_argument("--selective", action="store_true", help="a run with --only or --failing")
    p.add_argument("--stats", help="pipeline.refresh_stats's file (default data/processed/refresh_health_<roles>.json)")
    args = ap.parse_args(argv)
    if args.cmd == "summarise":
        os.makedirs(args.out, exist_ok=True)
        out = summarise(args.family, args.log, args.budget_minutes, args.outcomes)
        with open(os.path.join(args.out, f"{args.family}.json"), "w") as f:
            json.dump(out, f, indent=1)
        print(json.dumps(out["counts"]))
        return
    date = os.environ.get("DATE", "")
    stats = load_stats(args.stats or os.path.join("data", "processed", f"refresh_health_{args.roles}.json"), date)
    if args.cmd == "title":
        print(title(args.roles, date, args.evals, args.checks, args.editorial, stats, args.selective))
        return
    sys.stdout.write(body(args.roles, args.dir, args.run_url, args.evals, args.checks, args.editorial,
                          date, os.environ.get("ONLY", ""), os.environ.get("TRIAL") == "true",
                          _json_env("FAMILIES"), _json_env("SCRAPE_JOBS"), args.runners, args.snapshot, args.proposals,
                          args.build_log, os.environ.get("FAILING") == "true", stats))


if __name__ == "__main__":
    main()
