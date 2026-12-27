"""The employers we cannot read now, per role set, for Find jobs: a link to each one's own careers board.

    .venv/bin/python -m pipeline.unread_employers --roles mba|product|tech

Since 2026-12-21 an open posting not seen for EXPIRE_DAYS leaves the site's open lists (pipeline/extract.py,
expiry_on). An employer whose board we cannot read (most often a Workday board whose front answers our client with a
challenge, which we never work around) then shows no job at all, which is false. This step lists such employers so the
screen can link to their own boards (web/jobs.js unread*, CONFIG.UNREAD_EMPLOYERS_ENABLED). No stale posting is shown
as open, and expiry does not change.

An employer of the set is in the file when both hold:
  (a) not read: its board was not read in the last EXPIRE_DAYS days. "Read" is the day the set's own scrape last wrote
      the employer's raw file (`scraped_at`, data/raw/<the set's scrape folder>/<slug>.json): pipeline.scrape writes
      it after a full or a partial read (a front end or a sitemap counts) and leaves the file as it was when it reads
      nothing. The days count back from the folder's reference day, the newest `scraped_at` of its files, the clock
      expiry uses (extract.reference_day), never today: a rebuild a week later gives the same bytes. An employer of
      the registry with an adapter and no file was never read (last_read null).
  (b) no open posting of the set on the site: its name has no row of the set in web/data/jobs_open.json
      (pipeline.jobs_open runs before this step; a row's set is its flag bits). An employer with postings of another
      set only is in: the jobs of this set that it has are not on the site, and that is the false signal.
An employer that is read again, or that has an open posting, leaves the file on the next build. The product set has
no expiry (extract.EXPIRE_DROP_PRODUCT), so its stale postings stay open and few or none of its employers are in.

Why the raw files and not the employer_health table (pipeline/health.py): the build job has the files (it pulls the
backlog before extract) and reads nothing else for the postings; the files are the same inputs extract and expiry
read, so the two cannot disagree about what was read; and the table changes with every scrape, including runs whose
files this build does not hold, so the same files could give different bytes.

The file, web/data/unread_employers<suffix>.json (the suffix of extract.ROLE_SETS: "", "_mba", "_tech"):
  {"_note", "roles", "reference": the folder's reference day, "days": EXPIRE_DAYS,
   "employers": [{"company", "url": the public careers board a person opens, "last_read": YYYY-MM-DD or null}]}
sorted by company (case folded, then as written), UTC days only, no clock read: the same inputs give the same bytes.
An employer whose board has no public address we can name (board_url None) is left out and counted in the run line.
"""
import argparse
import datetime
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pipeline import log  # noqa: E402

logger = log.get(__name__)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "web", "data")
NOTE = ("The employers of this role set whose job board we did not read in the last `days` days before `reference` "
        "(the newest day the set's scrape read any board) and that have no open posting of this set on the site. url is the "
        "employer's own careers board, a page a person opens; last_read is the day we last read it (null: never). "
        "Written by pipeline.unread_employers; web/unread.js reads it while CONFIG.UNREAD_EMPLOYERS_ENABLED is on.")

# Boards with one public address, whatever the registry row holds
FIXED = {
    "amazon": "https://www.amazon.jobs/",
    "apple": "https://jobs.apple.com/",
    "google": "https://www.google.com/about/careers/applications/jobs/results",
    "meta": "https://www.metacareers.com/jobs",
    "kpmg": "https://www.kpmguscareers.com/",
    "mckinsey": "https://www.mckinsey.com/careers/search-jobs",
}
# Boards whose `host` is an API a person cannot open: only a careers_url names their board
API_ONLY = ("mcloud", "gs_graphql")


def board_url(entry):
    """The public careers board of a registry row, a page a person opens (never an API address), or None."""
    ats, c = entry.get("ats"), entry.get("config") or {}
    if ats in FIXED:
        return FIXED[ats]
    if c.get("careers_url"):
        return c["careers_url"]
    board, host = c.get("board"), c.get("host")
    if ats == "workday":
        return f"https://{host}/{c['site']}" if host and c.get("site") else None
    if ats == "greenhouse":
        return f"https://job-boards.greenhouse.io/{board}" if board else None
    if ats == "lever":
        return f"https://jobs.lever.co/{board}" if board else None
    if ats == "ashby":
        return f"https://jobs.ashbyhq.com/{board}" if board else None
    if ats == "smartrecruiters":
        return f"https://careers.smartrecruiters.com/{c['company']}" if c.get("company") else None
    if ats in API_ONLY or not host:
        return None
    if ats == "oracle_hcm":
        return f"https://{host}/hcmUI/CandidateExperience/en/sites/{c['siteNumber']}/requisitions" if c.get("siteNumber") else None
    path = {"avature": c.get("search") or "/", "icims": "/jobs/search", "jibe": "/jobs", "paradox": "/jobs",
            "radancy": "/search-jobs", "successfactors": "/search/", "eightfold": "/careers"}.get(ats, "/")
    return f"https://{host}{path if path.startswith('/') else '/' + path}"


def days_between(a, b):
    return (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days


def build(roles, registry, read_days, open_names, days):
    """The file for one role set. registry: its rows (scrape.load_registry); read_days: {company: the day its file
    was last written, YYYY-MM-DD} for the employers that have a file in the set's scrape folder; open_names: the
    employers with a row of the set in jobs_open.json; days: EXPIRE_DAYS. Returns (the file as a dict, employers left out for
    want of a public board address)."""
    from pipeline.scrape import ADAPTERS
    reference = max(read_days.values()) if read_days else None
    out, no_url, seen = [], [], set()
    for e in registry:
        name = e.get("company")
        if not name or e.get("ats") not in ADAPTERS or name in seen:
            continue
        seen.add(name)
        last = read_days.get(name)
        if reference is None or name in open_names:
            continue
        if last is not None and days_between(last, reference) <= days:
            continue   # read in the last `days` days: its postings are as the board says
        url = board_url(e)
        if not url:
            no_url.append(name)
            continue
        out.append({"company": name, "url": url, "last_read": last})
    out.sort(key=lambda r: (r["company"].casefold(), r["company"]))
    return {"_note": NOTE, "roles": roles, "reference": reference, "days": days, "employers": out}, sorted(no_url)


def read_days_of(registry, folder):
    """{company: the UTC day its raw file in `folder` was last written} for the registry's employers that have one."""
    from pipeline.extract import scraped_day
    from pipeline.scrape import slug
    got = {}
    for e in registry:
        p = os.path.join(folder, slug(e["company"]) + ".json")
        if e["company"] not in got and os.path.exists(p):
            d = scraped_day(p)
            if d:
                got[e["company"]] = d
    return got


def open_names_of(path, roles):
    """The employers with a row of the role set in jobs_open.json (pipeline.jobs_open FLAGS: the tech bit, else the
    MBA bit, else the product set)."""
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    cos, F = d.get("companies") or [], d.get("flags") or {}
    set_of = lambda r: "tech" if r[6] & F.get("tech", 256) else "mba" if r[6] & F.get("mba", 1) else "product"
    return {cos[r[1]]["name"] for r in d.get("rows") or [] if r[1] < len(cos) and set_of(r) == roles}


def out_path(roles):
    from pipeline.extract import ROLE_SETS
    return os.path.join(DATA, f"unread_employers{ROLE_SETS[roles]['suffix']}.json")


def write(path, data):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write("\n")
    os.replace(path + ".tmp", path)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--roles", choices=["product", "mba", "tech"], required=True)
    a = ap.parse_args(argv)
    from pipeline.extract import EXPIRE_DAYS
    from pipeline.scrape import ROLE_SETS, load_registry
    folder = os.path.join(ROOT, "data", "raw", ROLE_SETS[a.roles][1])
    if not os.path.isdir(folder) or not any(n.endswith(".json") for n in os.listdir(folder)):
        sys.exit(f"unread_employers: no raw files in {os.path.relpath(folder, ROOT)} (pipeline.backlog pull --roles {a.roles} first)")
    reg = load_registry(a.roles)
    data, no_url = build(a.roles, reg, read_days_of(reg, folder), open_names_of(os.path.join(DATA, "jobs_open.json"), a.roles), EXPIRE_DAYS)
    path = out_path(a.roles)
    write(path, data)
    never = sum(1 for r in data["employers"] if r["last_read"] is None)
    logger.info("unread employers %s: %d not read in the %d days before %s and with no open posting (%d never read) -> %s; "
                "%d left out with no public board address%s", a.roles, len(data["employers"]), EXPIRE_DAYS, data["reference"],
                never, os.path.relpath(path, ROOT), len(no_url), (": " + ", ".join(no_url)) if no_url else "")
    return 0


if __name__ == "__main__":
    log.setup()
    sys.exit(main())
