"""How much of a role set the refreshes verified in the last 7 days, kept from run to run.

usage: python -m pipeline.refresh_stats --roles mba|product|tech [--out FILE] [--summary DIR] [--date YYYY-MM-DD]
                                        [--health-file FILE] [--recount]

Each refresh's build job runs it after the extract (continue-on-error) and commits the file with the data pull request:
data/processed/refresh_health_<roles>.json. pipeline.refresh_report reads it for the title and the body's first line.

employers: the role set's registry employers with an adapter (scrape.load_registry, filtered as scrape.main filters
it), counted from the employer_health table (pipeline.health.load) against the stats day (the build's date, UTC):
  full_7d      last_full within DAYS days
  cap_7d       else last_read within DAYS days and last_kind page_cap (read to our own page cap: read as designed)
  part_7d      else last_read within DAYS days (front_end, few_came_back, listing_error; "partial_earlier" when the
               last attempt read nothing but an earlier one in the window read part)
  not_read_7d  a row, but nothing read within DAYS days (by last_kind; "not_tried" when no attempt in the window)
  no_record    no row yet
When the table cannot be read (no database, no table, an error), the same buckets come from this run's family
summaries (<summary>/*.json, their outcomes) and "source" says "this run only".
postings: the open postings extract keeps, by how recently they were seen against their folder's reference day, as
pipeline.extract wrote them (data/processed/freshness<suffix>.json); --recount (or no such file) reads the raw files
again with extract's own reading (slow: minutes for the MBA set). "older" is what expiry hides (the backlog sets), or
would (the product set: pipeline.extract.expiry_on).
previous: the shares of the file as it is at git HEAD (the last merged refresh), or null.
"""
import argparse
import datetime
import glob
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pipeline import log  # noqa: E402

logger = log.get(__name__)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAYS = 7
PARTIAL_KINDS = ("front_end", "few_came_back", "listing_error")
NOT_READ_KINDS = ("moved", "dns", "timeout", "server_error", "refused", "out_of_time", "other")
SUFFIX = {"product": "", "mba": "_mba", "tech": "_tech"}


def out_path(roles):
    return os.path.join(ROOT, "data", "processed", f"refresh_health_{roles}.json")


def registry(roles):
    """slug -> company for the role set's employers a scrape reads (an adapter, not "unsupported")."""
    from pipeline.scrape import ADAPTERS, load_registry, slug
    return {slug(e["company"]): e["company"] for e in load_registry(roles)
            if e.get("ats") not in (None, "unsupported") and e["ats"] in ADAPTERS}


def _age(day, iso):
    if not iso:
        return None
    return (day - datetime.date.fromisoformat(str(iso)[:10])).days


def _within(day, iso):
    a = _age(day, iso)
    return a is not None and 0 <= a <= DAYS


def bucket(row, day):
    """(bucket, kind) of one employer_health row on the stats day; kind is None for full_7d and cap_7d."""
    if _within(day, row.get("last_full")):
        return "full_7d", None
    if _within(day, row.get("last_read")):
        if row.get("last_status") == "partial":
            return ("cap_7d", None) if row.get("last_kind") == "page_cap" else ("part_7d", row.get("last_kind") or "other")
        if row.get("last_status") == "full":   # a full read is also last_full: only a row written by hand gets here
            return "full_7d", None
        return "part_7d", "partial_earlier"
    if not _within(day, row.get("last_attempt")):
        return "not_read_7d", "not_tried"
    return "not_read_7d", row.get("last_kind") or "other"


def _empty(source, total):
    return {"source": source, "total": total, "full_7d": 0, "cap_7d": 0, "part_7d": 0, "not_read_7d": 0, "no_record": 0,
            "verified_share": None, "partial_kinds": {}, "not_read_kinds": {}}


def _finish(e):
    e["partial_kinds"] = dict(sorted(e["partial_kinds"].items()))
    e["not_read_kinds"] = dict(sorted(e["not_read_kinds"].items()))
    e["verified_share"] = round((e["full_7d"] + e["cap_7d"]) / e["total"], 4) if e["total"] else None
    return e


def _add(e, b, kind):
    e[b] += 1
    if b == "part_7d":
        e["partial_kinds"][kind] = e["partial_kinds"].get(kind, 0) + 1
    elif b == "not_read_7d":
        e["not_read_kinds"][kind] = e["not_read_kinds"].get(kind, 0) + 1


def employers_from_health(rows, reg, day):
    e = _empty("employer_health", len(reg))
    for s in reg:
        row = rows.get(s)
        if row is None:
            e["no_record"] += 1
            continue
        _add(e, *bucket(row, day))
    return _finish(e)


def employers_from_run(summary_dir, reg):
    """The fallback: this run's outcomes (pipeline.refresh_report.outcomes_of, which also reads an old summary's lists)."""
    from pipeline import refresh_report
    outs = {}
    for p in sorted(glob.glob(os.path.join(summary_dir, "*.json"))):
        try:
            r = json.load(open(p))
        except ValueError:
            continue
        if isinstance(r, dict) and "family" in r and "counts" in r:
            for o in refresh_report.outcomes_of(r):
                outs[o["slug"]] = o
    e = _empty("this run only", len(reg))
    for s in reg:
        o = outs.get(s)
        if o is None:
            e["no_record"] += 1
        elif o["status"] == "full":
            e["full_7d"] += 1
        elif o["status"] == "partial":
            _add(e, *(("cap_7d", None) if o["kind"] == "page_cap" else ("part_7d", o["kind"])))
        else:
            _add(e, "not_read_7d", o["kind"])
    return _finish(e)


def postings_counts(roles, recount=False):
    """The open postings extract keeps, by freshness: extract's own file, or (--recount, or no file) extract.postings."""
    path = os.path.join(ROOT, "data", "processed", f"freshness{SUFFIX[roles]}.json")
    if not recount and os.path.exists(path):
        f = json.load(open(path))
    else:
        from pipeline import extract
        for _ in extract.postings(roles):
            pass
        f = extract.freshness(roles, extract.postings.freshness, extract.postings.reference, extract.postings.expired)
    if f["older"] != f["would_expire"]:
        raise ValueError(f"freshness: older {f['older']} is not the would-expire count {f['would_expire']}")
    # with expiry on for the role set (extract.expiry_on), the older ones are no longer shown as open: the share is of
    # the postings still shown; with it off (the product set) they are shown and stay in the count
    shown = f["open"] - (f["older"] if f["expiry_on"] else 0)
    return {"open": shown, "seen_7d": f["seen_7d"], "seen_8_14d": f["seen_8_14d"], "older": f["older"],
            "verified_share": round(f["seen_7d"] / shown, 4) if shown else None,
            "expiry_on": f["expiry_on"], "reference": f["reference"]}


def _git_show(rel):
    r = subprocess.run(["git", "show", f"HEAD:{rel}"], cwd=ROOT, capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def previous_of(path, show=None):
    """The shares of the file as it is at git HEAD (the last merged refresh), or None."""
    text = (show or _git_show)(os.path.relpath(os.path.abspath(path), ROOT))
    if not text:
        return None
    try:
        p = json.loads(text)
        return {"date": p["date"], "employers_verified_share": p["employers"]["verified_share"],
                "postings_seen_7d_share": p["postings"]["verified_share"]}
    except (ValueError, KeyError, TypeError):
        return None


def compute(roles, day, reg, health_rows, summary_dir, postings, previous):
    if health_rows is not None:
        emp = employers_from_health(health_rows, reg, day)
    else:
        emp = employers_from_run(summary_dir, reg)
    return {"date": day.isoformat(), "roles": roles, "employers": emp, "postings": postings, "previous": previous}


def load_health(roles, health_file=None):
    """The employer_health rows by slug, or None when they cannot be read (then the fallback counts this run)."""
    if health_file:
        rows = json.load(open(health_file))
        return {r["slug"]: r for r in rows} if isinstance(rows, list) else rows
    from pipeline import health
    try:
        return health.load(roles)
    except Exception as e:   # a report: it never fails on the database
        logger.warning("refresh stats: employer_health not read (%s: %s); counting this run only", type(e).__name__, str(e)[:200])
        return None


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--roles", choices=sorted(SUFFIX), required=True)
    ap.add_argument("--out", help="default data/processed/refresh_health_<roles>.json")
    ap.add_argument("--summary", default="summary", help="this run's family summaries, for the fallback")
    ap.add_argument("--date", help="the stats day (default: today, UTC)")
    ap.add_argument("--health-file", help="a pipeline.health export to read instead of the database")
    ap.add_argument("--recount", action="store_true", help="read the raw files again instead of extract's freshness file")
    a = ap.parse_args(argv)
    day = datetime.date.fromisoformat(a.date) if a.date else datetime.datetime.now(datetime.timezone.utc).date()
    out = a.out or out_path(a.roles)
    prev = previous_of(out)
    stats = compute(a.roles, day, registry(a.roles), load_health(a.roles, a.health_file), a.summary,
                    postings_counts(a.roles, a.recount), prev)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, "w") as f:
        json.dump(stats, f, indent=1)
        f.write("\n")
    e, p = stats["employers"], stats["postings"]
    logger.info("refresh stats --roles %s (%s): employers %s of %d verified in %d days (%d in full, %d to our page cap; "
                "source: %s); open postings %d of %d seen in %d days -> %s", a.roles, stats["date"],
                e["full_7d"] + e["cap_7d"], e["total"], DAYS, e["full_7d"], e["cap_7d"], e["source"], p["seen_7d"],
                p["open"], DAYS, os.path.relpath(os.path.abspath(out), ROOT))


if __name__ == "__main__":
    log.setup()
    main()
