"""Scrape product-related postings for every company in the registry.

usage: python -m pipeline.scrape [--only COMPANY ...] [--refresh] [--roles product|mba|tech] [--batch N] [--count-only FILE]
                                 [--budget-minutes N] [--failing [N]] [--outcomes FILE]
       python -m pipeline.scrape --roles mba --list-families [--only ...] [--failing] [--ats X] [--shards workday=2]
                                 (prints {family: employers this run would fetch}; no request; pipeline/refresh_plan.py)
Raw results are kept per company in data/raw/jobs/<slug>.json (data/raw/jobs_mba/ for --roles mba, jobs_tech/ for tech).

The file is a backlog, not a snapshot. A company that has a file is skipped unless --refresh (or --force, the
old name) is given. A refresh never drops a posting: one the board still shows gets a new "last_seen", a new one
is added with "first_seen", and one the board no longer shows gets "closed" (the date we first missed it). A
closed posting is no longer listed as open, and it still counts in shares and statistics (pipeline/extract.py
sets how long). A fetch is incomplete when a listing page could not be read or a search ran into its page cap
(pipeline/adapters/common.py), and also when it returns far fewer postings than were open (the board or a search
probably failed). An incomplete fetch closes nothing by absence: each open posting that did not come back is asked
about one by one (the adapter's still_open), and only one the board says is gone is closed; a family without a
check closes nothing. A posting is its requisition id (external_id), or its URL on a board that gives none:
the URL alone is not stable (Bank of America puts a per-session token in every job URL; a retitled or moved
requisition gets a new one). One that comes back takes the board's current title, URL and text.
The text of a posting is not read on every refresh. On the boards that cost one request a posting for it (Workday,
Oracle, SuccessFactors, Apple) a listed posting the backlog holds open under the same title keeps its stored text, and is
read again once that text is about REREAD_DAYS old ("text_seen" is the day it was read; --reread-days N, 0 to read
every text). The listing still says it is open: "last_seen" moves as before.
The files are not in git: the Supabase backlog is the store. When SUPABASE_DB_URL is set (.env) each file is pushed
as it is written and a full run ends with a storage snapshot (pipeline/backlog.py; --no-db to leave the database
alone, --no-snapshot to push the files without the dated copy). Run pipeline.backlog pull before a scrape on a checkout whose files are behind the database.
The MBA roles were scraped in batches; --batch N fetches only that batch's roles for companies already
cached without it and adds them to the company's file (companies with no file get every role).

The tech set (engineering, design, legal; PLAN.md "A third role set") samples instead of keeping every posting: its
roles are posted by the thousand. A posting outside the United States is dropped (on Workday before its detail is
fetched); at most CAP_PER_ROLE open postings per employer and role are kept, the ones the backlog holds first, then the
newest, and the file records under "sampled" how many were seen and not kept; search boards read three pages a query.
Nothing is ever deleted. --count-only FILE lists the boards with these rules and writes the counts to FILE, with no
detail fetch on Workday and nothing written to the backlog (Greenhouse, Lever, Ashby and Workday only).

--budget-minutes N ends the run's requests N minutes after the start (adapters/common.py, set_deadline). An employer
not started by then, or whose fetch meets the end, keeps its file as it was; the checks one by one of a fetch already
read stop, and the fetch is written. The run ends with one ERROR line that names the employers not read, and exits 0.
A board whose first listing pages all answer server errors is given up (common.BoardDown): its employer fails, and
its file stays as it was.

Every employer the run tries gets one outcome (pipeline/health.py classify): read in full, in part (and why), or not
read (and why: failed, refused, board down, out of time, moved). With the database on, the run ends by recording them
in the employer_health table (not with --no-db, --count-only or --batch); --outcomes FILE also writes them as JSON
(pipeline.refresh_report summarise --outcomes puts them in the pull request). --failing [N] tries only the employers
whose health row is failing (health.is_failing: the last N or more attempts read nothing, or read only part for a
reason that can pass; N defaults to 1), together with any --only names; it implies --refresh and needs the database.
An employer that moved to another family keeps its file. On a complete fetch from the new board, a stored open posting
of the old family that did not come back is closed that day, and such postings do not count in the few-came-back rule
(FEW); an incomplete fetch does not ask the new board about them.
"""
import argparse
import collections
import datetime
import glob
import hashlib
import json
import os
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pipeline.adapters import ADAPTERS, CHECKS, common
from pipeline import backlog, geo, health, log, roles, roles_mba, roles_tech

logger = log.get(__name__)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# role set -> (title filter, cache dir)
ROLE_SETS = {
    "product": (roles.title_ok, "jobs"),
    "mba": (roles_mba.title_ok, "jobs_mba"),
    "tech": (roles_tech.title_ok, "jobs_tech"),
}
# Sampling role sets: at most this many open postings per employer and role (pipeline/balance.py already holds an
# employer to 5% of a role's weight, so a 31st posting at one employer adds rows, not information).
CAP_PER_ROLE = {"tech": 30}
PAGES = {"tech": 3}           # pages a search board reads per query
COUNTED = ("greenhouse", "lever", "ashby", "workday")  # the boards --count-only can list without detail fetches


def in_country(location, country="United States"):
    """False only for a posting the location places in another country; no location, or one that cannot be read, is
    kept (extraction reads it again with the posting's text and URL)."""
    c = geo.country(location)[0]
    return c in (None, geo.OTHER, country)


def cap_new(old, fetched, family_of, cap):
    """The fetched postings a sampling set keeps: every one the backlog already holds, then new ones, newest first,
    while the role has fewer than `cap` open postings at the employer. Returns (kept, {role: seen and not kept})."""
    held = {posting_key(j): j for j in (old or {}).get("jobs", [])}
    open_n = collections.Counter(family_of(j["title"]) for j in held.values() if not j.get("closed"))
    kept, sampled = [], collections.Counter()
    new = []
    for j in fetched:
        (kept if posting_key(j) in held else new).append(j)
    for j in sorted(new, key=lambda j: str(j.get("posted") or ""), reverse=True):
        role = family_of(j["title"])
        if open_n[role] < cap:
            open_n[role] += 1
            kept.append(j)
        else:
            sampled[role] += 1
    return kept, dict(sampled)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


FRONTS = os.path.join("data", "raw", "workday_fronts.json")


def narrowed(cfg):
    """A board narrowed to part of a board shared with a parent company (keep_queries, facets): neither its front end
    nor its sitemap is read for it, both list the whole parent company."""
    return bool(cfg.get("keep_queries") or cfg.get("facets"))


def board_of(cfg):
    return {"host": cfg.get("host"), "tenant": cfg.get("tenant"), "site": cfg.get("site")}


def with_fronts(reg):
    """Give a Workday employer its second source: `fallback` = {ats, config} of the employer's own careers front end,
    from data/raw/workday_fronts.json (rows {board: {host, tenant, site}, ats, config, verified, ...}), matched by
    board. run() reads it only when the board refuses this address (common.Refused). A narrowed board takes none."""
    path = os.path.join(ROOT, FRONTS)
    if not os.path.exists(path):
        return reg
    board = lambda c: (c.get("host"), c.get("tenant"), c.get("site"))
    with open(path) as f:
        fronts = {board(r["board"]): {"ats": r["ats"], "config": r["config"]} for r in json.load(f) if r.get("ats") in ADAPTERS}
    out = []
    for e in reg:
        c = e.get("config") or {}
        if e.get("ats") == "workday" and board(c) in fronts and not narrowed(c):
            e = dict(e, fallback=fronts[board(c)])
        out.append(e)
    return out


def onto_board(jobs, board, old):
    """Put postings read from somewhere other than the board's API (a front end, the sitemap) on the rows the board's
    own reads wrote. A posting is found by its requisition id (posting_key) or, failing that, by its /job/ path on the
    board: Radancy and Eightfold give their own ids, and a Radancy page or a sitemap page names the requisition only
    when its identifier ends the job path (workday.req_in_path). One found keeps its stored row's id and `extra` (under
    the new values), and its stored URL when the new one is not a job on the board (an Eightfold page). One not found
    is added only with a requisition id: a posting keyed by a front end's URL would be a second row of the requisition
    the day the board answers. Returns (postings, left out)."""
    from pipeline.adapters.workday import board_job
    held = (old or {}).get("jobs", [])
    stored = {posting_key(j): j for j in held}
    by_path = {}
    for j in held:
        b = board_job(j.get("url"), board)
        if b:
            by_path.setdefault(b[1], j)
    out, left = [], 0
    for j in jobs:
        b = board_job(j.get("url"), board)
        if b:
            j["url"] = b[0]
        elif "myworkday" in (j.get("url") or ""):
            j["url"] = re.sub(r"/apply/?$", "", j["url"])
        o = by_path.get(b[1]) if b else None
        if o is not None:
            j["external_id"] = o.get("external_id")
            if not o.get("external_id"):
                j["url"] = o.get("url")   # a row keyed by its URL keeps it
        elif j.get("external_id"):
            o = stored.get(posting_key(j))
        if o is None and not j.get("external_id"):
            left += 1
            continue
        if o is not None:
            if not b and o.get("url"):
                j["url"] = o["url"]
            j["extra"] = {**(o.get("extra") or {}), **(j.get("extra") or {})}
        out.append(j)
    return out, left


def read_front(name, fb, cfg, ok, old):
    """The postings of an employer whose board refused this address, from its own front end (entry["fallback"]).
    The front end's adapter gets the board ({host, tenant, site}) and the searches, limits and held postings
    (common.Held: Radancy and Eightfold return one as stored, without reading its page) the board's fetch had.
    A posting lands on its stored row (onto_board): it keeps the board's job URL (without /apply) and the stored
    `extra` under the front end's. Nothing came back: Refused, and the file stays as it was."""
    common.start_fetch()
    carried = {k: cfg[k] for k in ("queries", "max_pages", "per_role", "keep_location", "held") if k in cfg}
    jobs = ADAPTERS[fb["ats"]](name, dict(fb["config"], board=board_of(cfg), **carried), ok)
    jobs, left = onto_board(jobs, board_of(cfg), old)
    if left:
        logger.info("%s: %d postings of the %s front end left out: no requisition id and no stored posting at their job path", name, left, fb["ats"])
    if not jobs:
        raise common.Refused(f"{name}: the board refused this address and its {fb['ats']} front end returned nothing")
    return jobs


def read_sitemap(name, cfg, ok, old):
    """The postings of an employer whose board refused this address, from the board's published sitemap
    (adapters/workday_sitemap.py), on their stored rows (onto_board). Returns (postings, notes). Nothing came back:
    Refused, and the file stays as it was."""
    from pipeline.adapters import workday_sitemap
    common.start_fetch()
    jobs, notes = workday_sitemap.read(name, cfg, ok)
    jobs, left = onto_board(jobs, board_of(cfg), old)
    if left:
        notes = notes + [f"{left} left out with no requisition id"]
    if not jobs:
        raise common.Refused(f"{name}: the board refused this address and its sitemap gave nothing ({'; '.join(notes) or 'no posting the title rule takes'})")
    return jobs, notes


def read_refused(name, fb, cfg, ok, old, sitemap=True):
    """An employer whose Workday board refused this address, read from elsewhere, in order: its own front end
    (fb, data/raw/workday_fronts.json), then, when it has none or it failed, the board's sitemap. Returns (postings,
    what they were read from, for the file's partial note). Neither gave anything: Refused, the file stays as it was."""
    why = []
    if fb:
        try:
            return read_front(name, fb, cfg, ok, old), f"read from the employer's {fb['ats']} front end"
        except common.Refused as e:
            why.append(f"its {fb['ats']} front end gave nothing")
            logger.warning("%s: %s", name, e)
        except common.OutOfTime:   # the run's budget is spent: the file stays as it was
            raise
        except Exception as e:   # a front end that breaks (BoardDown too) is a front end that failed: the sitemap is next
            why.append(f"its {fb['ats']} front end failed ({type(e).__name__})")
            logger.error("%s: the %s front end failed: %s: %s", name, fb["ats"], type(e).__name__, e, exc_info=True)
    if not sitemap:
        raise common.Refused(f"{name}: the board refused this address; " + ("; ".join(why) or "no front end"))
    jobs, notes = read_sitemap(name, cfg, ok, old)
    return jobs, "; ".join(why + ["read from the board's sitemap"] + notes)


def load_registry(roles_name="product"):
    return with_fronts(_load_registry(roles_name))


def _load_registry(roles_name="product"):
    with open(os.path.join(ROOT, "data", "registry.json")) as f:
        reg = json.load(f)
    if roles_name == "product":
        return reg
    # Employers added for this role set only (consulting firms, banks, funds): discovery records, then
    # hand- or agent-verified rows, which win. They stay out of data/registry.json so the product map is unchanged.
    extra = {}
    paths = sorted(glob.glob(os.path.join(ROOT, "data", "raw", f"discovery_{roles_name}", "*.json")))
    paths += sorted(glob.glob(os.path.join(ROOT, "data", "raw", f"registry_{roles_name}_employers*.json")))
    for p in paths:
        with open(p) as f:
            rows = json.load(f)
        for r in rows if isinstance(rows, list) else [rows]:
            if r.get("verified") and r.get("ats") in ADAPTERS:
                extra[r["company"].lower()] = {k: v for k, v in r.items() if k not in ("candidates", "seconds")}
    have = {e["company"].lower() for e in reg if e.get("ats") in ADAPTERS}
    reg = [e for e in reg if e["company"].lower() not in extra or e["company"].lower() in have]
    # A Fortune company that is also on the employer list keeps the list's category; Fortune banks and investors
    # get theirs from roles_mba.FORTUNE_CATEGORIES. The category selects title rules, searches and the ladder.
    cat = dict(roles_mba.FORTUNE_CATEGORIES) if roles_name == "mba" else {}
    emp_path = os.path.join(ROOT, "data", "raw", f"{roles_name}_employers.json")
    if os.path.exists(emp_path):
        with open(emp_path) as f:
            cat.update({e["company"]: e["category"] for e in json.load(f) if e.get("category")})
    reg = [dict(e, category=cat[e["company"]]) if e["company"] in cat and not e.get("category") else e for e in reg]
    reg = reg + [dict(r, group=f"{roles_name}_employer") for k, r in extra.items() if k not in have]
    # One job board is one employer: an entry whose board an earlier entry already has is the same employer under
    # another name ("The J.M. Smucker Company") or a wrong lookup, and its postings would be read twice.
    seen, out = set(), []
    for e in reg:
        board = (e.get("ats"), json.dumps(e.get("config", {}), sort_keys=True))
        if e.get("ats") in ADAPTERS and e.get("config") and board in seen:
            continue
        seen.add(board)
        out.append(e)
    return out


def posting_key(j):
    """What identifies a posting across refreshes: its requisition id, or its URL on a board that gives none.
    The URL alone is not stable: Bank of America puts a per-session token in every job URL, and a board that
    retitles or moves a requisition gives it a new URL. pipeline.extract reads postings by the same key."""
    return j.get("external_id") or j.get("url")


FEW = 0.3  # under this share of the open postings back from a full fetch, the board or a search failed


def other_board(j, ats):
    """A stored posting read from another family than the employer's board now (`ats`): the employer moved boards,
    and the new board will never return it. A posting with no family recorded is not one."""
    return bool(ats and j.get("ats") and j["ats"] != ats)


def few_came_back(old, fetched, ats=None):
    """merge's test for a failed board, before the merge: ten or more open postings and under FEW of them back. The
    postings of another family's board (other_board) are left out of both counts."""
    back = {posting_key(j) for j in fetched}
    was_open = {posting_key(j) for j in old.get("jobs", []) if not j.get("closed") and not other_board(j, ats)}
    return len(was_open) >= 10 and len(was_open & back) < FEW * len(was_open)


def utc_day(now=None):
    """The day a scrape stamps (first_seen, last_seen, text_seen, closed) as YYYY-MM-DD in UTC, on any runner's clock.
    `now` is seconds since the epoch, else the current time."""
    return time.strftime("%Y-%m-%d", time.gmtime(now))


REREAD_DAYS = 28  # a held posting's text is read from the board again when it is about this old


def text_due(key, read, today, days=REREAD_DAYS):
    """Whether a text read on `read` is read again on `today`: at an age between half of `days` and one and a half,
    fixed per posting by its key, so the postings first read in one run do not all come due in one later run."""
    spread = int(hashlib.sha256(str(key).encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    age = (datetime.date.fromisoformat(today) - datetime.date.fromisoformat(read[:10])).days
    return age >= days * (0.5 + spread)


def fresh_texts(old, today, days=REREAD_DAYS):
    """The postings of a company's file an adapter may return as stored (adapters.common.Held): open, with a text,
    and that text not due again. A posting from before "text_seen" existed had its text read on the day it was last
    seen (every fetch read every text). days 0 or None: none."""
    out = []
    for j in (old or {}).get("jobs", []) if days else []:
        read = j.get("text_seen") or j.get("last_seen")
        if j.get("closed") or not j.get("description") or not read or text_due(posting_key(j), read, today, days):
            continue
        out.append(dict(j, text_seen=read))
    return out


def shard(entries, spec):
    """The Kth of N parts of `entries` ("K/N"): every Nth entry from the (K-1)th, so the largest employers, which the
    registry lists near each other, spread over the parts."""
    k, n = (int(x) for x in spec.split("/"))
    if not 1 <= k <= n:
        raise ValueError(f"--shard {spec}: K must be between 1 and N")
    return entries[k - 1::n]


def chosen_by_name(name, only=None, failing=None):
    """The --only and --failing rule of a run: with failing (a set of slugs), the failing employers and the --only names
    together; else the --only names; else everyone."""
    if failing is not None:
        return name in (only or ()) or slug(name) in failing
    return not only or name in only


def family_counts(reg, only=None, failing=None, ats=None, shards=None):
    """{family: employers a run with these arguments would fetch}, with no request. Only families with an adapter;
    a family with no employer selected is 0 when the registry has it. shards: {family: N} adds "family K/N" keys,
    each part cut as `shard` cuts it (over the family's registry rows, before the names are applied)."""
    fam = collections.defaultdict(list)
    for e in reg:
        if e.get("ats") in ADAPTERS and (not ats or e["ats"] == ats):
            fam[e["ats"]].append(e)
    out = {}
    for f, rows in sorted(fam.items()):
        out[f] = sum(1 for e in rows if chosen_by_name(e["company"], only, failing))
        for k in range(1, (shards or {}).get(f, 0) + 1):
            part = shard(rows, f"{k}/{shards[f]}")
            out[f"{f} {k}/{shards[f]}"] = sum(1 for e in part if chosen_by_name(e["company"], only, failing))
    return out


def list_families(args):
    """scrape --list-families: print {family: employers to fetch} as JSON. With --failing and no readable health
    table, every employer counts (the plan keeps every family that has one) and one line says so; never a failure."""
    failing = None
    if args.failing is not None:
        failing = health.failing(args.roles, args.failing) if backlog.configured() else None
        if failing is None:
            logger.warning("--list-families --failing: the employer_health table cannot be read; every family with an "
                           "employer is listed")
            args = argparse.Namespace(**dict(vars(args), only=None))
    shards = {}
    for spec in args.shards or ():
        f, _, n = spec.partition("=")
        shards[f] = int(n)
    counts = family_counts(load_registry(args.roles), args.only, failing, args.ats, shards)
    print(json.dumps(counts, sort_keys=True))
    return counts


def merge(old, fetched, entry, today, full=True, checked=None):
    """Add what a board shows today to a company's backlog. Returns (postings, note when nothing was closed).

    old: the company's file as read (None for a new company). fetched: the postings the adapter returned.
    full: every search was run, so a posting that did not come back is closed; with one batch of searches
    (full False) nothing is closed. checked: with full False, posting_key -> what the board said about an open
    posting that did not come back, asked one by one (check_missing): True keeps it open and seen today, False
    closes an open one (a closed one keeps its date); a key that is absent or None stays as it was.
    One row per posting_key. A posting that comes back takes the board's current title, URL and text (the row
    seen last is the posting) and keeps its first_seen. Two rows of one requisition in the file (written before
    the key was the id) fold into one the same way: the one seen last wins, the first keeps its place.
    An open posting of another family's board (other_board: the employer moved boards) that did not come back is
    closed by a full fetch whose own postings pass the FEW test, and it does not count in that test.
    """
    was = (old.get("scraped_at") or today)[:10] if old else today
    uniq, by_key = [], {}
    for j in (old["jobs"] if old else []):
        j.setdefault("first_seen", was)  # files from before the backlog: seen on the day they were scraped
        j.setdefault("last_seen", was)
        o = by_key.get(posting_key(j))
        if o is None:
            by_key[posting_key(j)] = j
            uniq.append(j)
        elif j["last_seen"] >= o["last_seen"]:
            first = min(o["first_seen"], j["first_seen"])
            o.pop("closed", None)
            o.update(j, first_seen=first)
        else:
            o["first_seen"] = min(o["first_seen"], j["first_seen"])
    open_before = [j for j in uniq if not j.get("closed")]
    cat = entry.get("category")
    for j in fetched:
        k = posting_key(j)
        if k in by_key:
            o = by_key[k]
            text = o.get("description")
            o.update(j, last_seen=today)  # the board's current title, URL and text
            if text and not j.get("description"):
                o["description"] = text  # a fetch that lost the text keeps the stored one
            o.pop("closed", None)  # a posting that comes back is open again
            if cat:
                o["category"] = cat
            continue
        by_key[k] = j
        j["group"] = entry.get("group")
        j["investor"] = entry.get("investor")
        j["ats"] = entry["ats"]
        j["first_seen"] = j["last_seen"] = today
        if cat:
            j["category"] = cat
        uniq.append(j)
    partial = None
    if old and full:
        own = [j for j in open_before if not other_board(j, entry.get("ats"))]
        still = sum(1 for j in own if j["last_seen"] == today)
        if len(own) >= 10 and still < FEW * len(own):
            # far fewer than were open: the board or a search failed, more likely than seven in ten jobs closing
            partial = f"{still} of {len(own)} open postings came back; nothing was closed"
        else:
            for j in open_before:
                if j["last_seen"] != today:
                    j["closed"] = today
    elif old and checked:
        for j in uniq:
            said = checked.get(posting_key(j))
            if j["last_seen"] == today or said is None:
                continue
            if said:
                j["last_seen"] = today
                j.pop("closed", None)  # a posting closed before that the board still shows is open again
            elif not j.get("closed"):
                j["closed"] = today
    return uniq, partial


CONTROLS = 3  # postings that did come back, asked the same way first: a check that calls one of them gone is not trusted


def check_missing(still_open, company, cfg, old, fetched, closed_since=None, ats=None):
    """Ask the board about each open posting of `old` that the incomplete fetch did not return, and with
    closed_since also each posting closed on or after that date that it did not return (--recheck-closed: closures
    before 2026-10-29 treated a capped search as complete). Returns (checked, note): checked as merge takes it, empty
    when the controls fail. still_open(company, cfg, posting) answers True (on the board), False (the board says it is
    gone) or None (cannot tell); an exception counts as None. The controls are postings this fetch returned, so they
    are open now: a check that calls one of them gone is not trusted. When the run's budget ends (common.OutOfTime)
    the postings not yet asked are not asked: they stay as they were, and the fetch is kept. A posting of another
    family's board (other_board with `ats`) is not asked: this board cannot answer for it."""
    def ask(j):
        try:
            return still_open(company, cfg, j)
        except (common.Refused, common.OutOfTime):  # the site refuses this address, or the run is out of time
            raise
        except Exception as e:  # a check never fails the fetch
            logger.debug("%s: check of %s failed: %s: %s", company, j.get("url"), type(e).__name__, e)
            return None

    back = {posting_key(j) for j in fetched}
    missing, keys = [], set()
    for j in old.get("jobs", []):
        k = posting_key(j)
        asked = not j.get("closed") or (closed_since and j["closed"] >= closed_since)
        if asked and k not in back and k not in keys and not other_board(j, ats):
            keys.add(k)
            missing.append(j)
    if not missing:
        return {}, "no open posting was missing"
    controls = [j for j in old.get("jobs", []) if posting_key(j) in back and not j.get("closed")][:CONTROLS]
    if not controls:  # nothing came back to test the check on (a board that is down answers every check alike)
        return {}, f"no open posting came back to test the check on; {len(missing)} not checked"
    try:
        for j in controls:
            if ask(j) is False:
                return {}, f"the check called a posting that came back gone ({j.get('url')}); {len(missing)} not checked"
    except common.OutOfTime:
        return {}, f"the run was out of time before the check; {len(missing)} not checked"
    checked, late = {}, 0
    for j in missing:
        if late or common.out_of_time():
            checked[posting_key(j)] = None
            late += 1
            continue
        try:
            checked[posting_key(j)] = ask(j)
        except common.OutOfTime:
            checked[posting_key(j)] = None
            late += 1
            continue
        time.sleep(0.3)  # one request a posting, at the pace of the adapters' own detail requests
    said = collections.Counter(checked.values())
    note = f"{len(missing)} missing postings checked one by one: {said[True]} still open, {said[False]} gone, {said[None]} unknown"
    if late:
        note += f" ({late} not checked: the run was out of time)"
    reopened = sum(1 for j in missing if j.get("closed") and checked[posting_key(j)])
    return checked, note + (f" ({reopened} of them closed before and reopened)" if closed_since else "")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--refresh", "--force", dest="force", action="store_true", help="fetch again and merge into the backlog")
    ap.add_argument("--group")
    ap.add_argument("--ats", help="only employers on this kind of board (workday, greenhouse, ...)")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--rank-from", type=int)
    ap.add_argument("--rank-to", type=int)
    ap.add_argument("--roles", choices=sorted(ROLE_SETS), default="product")
    ap.add_argument("--count-only", metavar="FILE", help="list the boards with the set's rules and write the counts to FILE; "
                    "no detail fetches on Workday, nothing written (Greenhouse, Lever, Ashby, Workday)")
    ap.add_argument("--batch", type=int, choices=sorted(roles_mba.BATCH_QUERIES))
    ap.add_argument("--no-db", action="store_true", help="do not push the files to the Supabase backlog")
    ap.add_argument("--shard", metavar="K/N", help="the Kth of N equal parts of the selected employers, in registry order "
                    "(a refresh job too long for one runner: pipeline.backlog pull --ats takes the same --shard)")
    ap.add_argument("--recheck-closed", metavar="DATE", help="on an incomplete fetch, also ask about postings closed on "
                    "or after DATE and reopen the ones the board still shows (repairs closures made before 2026-10-29)")
    ap.add_argument("--reread-days", type=int, default=REREAD_DAYS, help="read a held posting's text from the board again when it "
                    "is about this many days old (Workday, Oracle, SuccessFactors, Apple); 0 reads every text on every refresh")
    ap.add_argument("--no-fallback", action="store_true", help="a board that refuses this address is left as it was; neither its "
                    "employer's own front end (data/raw/workday_fronts.json) nor the board's sitemap is read instead")
    ap.add_argument("--no-sitemap", action="store_true", help="a refused Workday board with no front end, or one that failed, "
                    "is left as it was; its published sitemap is not read")
    ap.add_argument("--no-snapshot", action="store_true", help="push the files but skip the dated storage snapshot (a job that runs one ATS family at a time snapshots once at the end)")
    ap.add_argument("--budget-minutes", type=float, default=0, help="stop asking the boards this many minutes after the start: an "
                    "employer not read by then keeps its file as it was (0: no budget)")
    ap.add_argument("--failing", nargs="?", type=int, const=1, metavar="N", help="only the employers whose employer_health row "
                    "is failing (pipeline.health.is_failing, N attempts in a row; default 1), and any --only names; implies --refresh")
    ap.add_argument("--list-families", action="store_true", help="print {family: employers this run would fetch} as JSON "
                    "(the same --roles, --ats, --only and --failing) and stop; no request to any board")
    ap.add_argument("--shards", nargs="*", metavar="FAMILY=N", help="with --list-families: also count each of the N "
                    "parts of FAMILY as --shard K/N cuts it")
    ap.add_argument("--outcomes", metavar="FILE", help="write one outcome per employer tried (status, kind, note, counts) to FILE as JSON")
    args = ap.parse_args()
    if args.list_families:
        list_families(args)
        return
    common.set_deadline(args.budget_minutes * 60)
    count = {} if args.count_only else None
    db = not args.no_db and backlog.configured() and count is None
    if not db:
        logger.info("SUPABASE_DB_URL not set or --no-db: the files stay local only")
    failing = None
    if args.failing is not None:
        if not backlog.configured():
            sys.exit("--failing reads the employer_health table: SUPABASE_DB_URL is not set (.env)")
        failing = health.failing(args.roles, args.failing)
        if failing is None:
            sys.exit(f"--failing: the employer_health table is not there yet (apply {health.MIGRATION})")
        args.force = True   # a failing employer is fetched again whether or not it has a file
        logger.info("--failing %d: %d %s employers have a failing health record", args.failing, len(failing), args.roles)
    all_batches = sorted(roles_mba.BATCH_QUERIES)
    title_ok, cache = ROLE_SETS[args.roles]
    RAW = os.path.join(ROOT, "data", "raw", cache)
    if count is None:
        os.makedirs(RAW, exist_ok=True)
    reg = load_registry(args.roles)
    summary = []
    todo = []
    picked = None
    if args.shard:
        picked = {e["company"] for e in shard(
            [e for e in reg if not args.ats or e.get("ats") == args.ats], args.shard)}
    for entry in reg:
        name = entry["company"]
        if picked is not None and name not in picked:
            continue
        if not chosen_by_name(name, args.only, failing):   # with --failing, the failing employers and the --only names
            continue
        if args.group and not entry.get("group", "").startswith(args.group):
            continue
        if args.ats and entry.get("ats") != args.ats:
            continue
        if args.rank_from and (entry.get("rank") is None or entry["rank"] < args.rank_from):
            continue
        if args.rank_to and (entry.get("rank") is None or entry["rank"] > args.rank_to):
            continue
        if entry.get("ats") in (None, "unsupported") or entry["ats"] not in ADAPTERS or (count is not None and entry["ats"] not in COUNTED):
            summary.append((name, entry.get("ats"), "skipped"))
            continue
        path = os.path.join(RAW, slug(name) + ".json")
        old = None
        if os.path.exists(path):
            with open(path) as f:
                old = json.load(f)
            # files from before the batches existed hold batch 1 only
            if count is None and not args.force and not (args.batch and args.batch not in old.get("batches", [1])):
                summary.append((name, entry["ats"], f"cached {len(old.get('jobs', []))}"))
                continue
        todo.append((entry, path, old))

    logger.info("scrape --roles %s: %d employers in the registry, %d to fetch, %d cached or skipped", args.roles, len(reg), len(todo), len(summary))
    run_timer = log.Timer()
    totals = collections.Counter()
    failed = []
    refused = []   # employers not read because their site refuses this address (common.Refused)
    fronted = []   # employers whose board refused and whose own front end was read instead (read_front)
    sitemapped = []   # employers whose board refused and whose board's sitemap was read instead (read_sitemap)
    timed_out = []   # employers not read, or not read to the end, before the budget ended (common.OutOfTime)
    outcomes = []   # one per employer tried (pipeline/health.py): what the run read of its board, and why not all
    lock = threading.Lock()

    def tried(entry, error=None, partial=None, counts=None):
        status, kind, note = health.classify(error, partial)
        with lock:
            outcomes.append(health.outcome(entry["company"], slug(entry["company"]), entry.get("ats"), status, kind, note, counts))

    def run(item):
        entry, path, old = item
        batch = args.batch if old and not args.force else None  # add one batch to an existing file, or fetch everything
        today = utc_day()
        name = entry["company"]
        t = log.Timer()
        fb = entry.get("fallback") if count is None and not args.no_fallback else None
        # a Workday board that refuses this address is read from its front end (fb), else from its published sitemap
        sitemap = (count is None and not args.no_fallback and not args.no_sitemap and entry.get("ats") == "workday"
                   and not narrowed(entry.get("config", {})))
        host = entry.get("config", {}).get("host", "")
        if common.out_of_time():
            with lock:  # the budget is spent: the file stays as it was
                timed_out.append(name)
            tried(entry, ("OutOfTime", "the run was out of time before this employer was started"))
            return (name, entry["ats"], "not fetched: the run was out of time")
        if common.refused(host) and not fb and not (sitemap and not common.refused(host, public=True)):
            with lock:  # the site refuses this address: see common.Refused
                refused.append(name)
            tried(entry, ("Refused", f"{common.site_of(host)} refuses this address; not asked"))
            return (name, entry["ats"], "not fetched: the site refuses this address")
        try:
            cfg, ok, cat = entry.get("config", {}), title_ok, entry.get("category")
            if args.roles == "mba":  # some title rules and searches depend on the kind of employer
                # a board shared with a parent company is narrowed by its own search text (keep_queries)
                cfg = cfg if cfg.get("keep_queries") else dict(cfg, queries=roles_mba.queries(cat, batch))
                ok = lambda t: roles_mba.title_ok(t, cat, batch)
            cap = CAP_PER_ROLE.get(args.roles)
            if cap:  # a sampling set: its own searches, a few pages, a budget per role, nothing fetched abroad
                ok = roles_tech.family   # returns the role: the Workday adapter keeps a budget per role
                if not cfg.get("keep_queries"):
                    cfg = dict(cfg, queries=roles_tech.SEARCH_QUERIES)
                cfg = dict(cfg, max_pages=PAGES[args.roles], per_role=cap + 10, keep_location=in_country, count_only=count is not None)
            if old and count is None:  # what the backlog holds with a recent text is not asked for again
                cfg = dict(cfg, held=common.Held(fresh_texts(old, today, args.reread_days)))
            common.start_fetch()
            front = None   # what a refused board's postings were read from instead (read_refused)
            try:
                jobs = ADAPTERS[entry["ats"]](name, cfg, ok)
            except common.Refused:  # the board refuses this address: the employer's own front end, then the sitemap
                if not fb and not sitemap:
                    raise
                jobs, front = read_refused(name, fb, cfg, ok, old, sitemap)
                with lock:
                    (sitemapped if "sitemap" in front else fronted).append(name)
            # an adapter that went on after either returned less than the board shows: the file stays as it was
            if common.fetch_timed_out():
                raise common.OutOfTime(f"{name}: the run was out of time during the fetch")
            if common.board_down():
                raise common.BoardDown(common.board_down())
            reused = common.texts_reused()
            for j in jobs:
                if j.get("description"):
                    j.setdefault("text_seen", today)  # a posting returned as stored keeps the day its text was read
            sampled = None
            if cap:
                jobs = [j for j in jobs if in_country(j.get("location"))]
                seen = collections.Counter(roles_tech.family(j["title"]) for j in jobs)
                jobs, sampled = cap_new(old, jobs, roles_tech.family, cap)
                if count is not None:
                    with lock:
                        count[name] = {"ats": entry["ats"], "group": entry.get("group"), "seen": dict(seen),
                                       "kept": dict(collections.Counter(roles_tech.family(j["title"]) for j in jobs)),
                                       "page_cap": len(common.listing_failures())}
                    return (name, entry["ats"], f"counted {sum(seen.values())} seen, {len(jobs)} kept")
            unread = common.listing_failures()
            key = posting_key
            before = {key(j): bool(j.get("closed")) for j in (old or {}).get("jobs", [])}
            # a listing page that could not be read makes the fetch incomplete: what did not come back may be open, so
            # it is closed only when the board says so for that posting
            checked, how = None, "nothing was closed"
            if front:  # a front end or a sitemap is never the whole board: nothing is closed, the refused board is not asked
                unread = [f"the board refused this address; {front}"] + unread
            if not front and not unread and old and batch is None and entry["ats"] in CHECKS and few_came_back(old, jobs, entry["ats"]):
                # a complete-looking fetch that returned under 30% of the open postings: merge would close nothing
                # and leave them open with no end, so they are asked one by one as for a capped search
                unread = [f"{len(jobs)} postings came back of {sum(1 for j in old['jobs'] if not j.get('closed') and not other_board(j, entry['ats']))} open"]
            if not front and unread and old and batch is None and entry["ats"] in CHECKS:
                checked, how = check_missing(CHECKS[entry["ats"]], name, cfg, old, jobs, args.recheck_closed, entry["ats"])
                with lock:
                    totals["checked"] += len(checked)
            uniq, partial = merge(old, jobs, entry, today, full=batch is None and not unread, checked=checked)
            reasons = list(unread) + ([partial] if partial else [])   # why the fetch read only part of the board
            if unread and old:
                partial = f"{len(unread)} listing page(s) not read ({unread[0]}); {how}"
            if front and old:
                partial = f"{unread[0]}; nothing was closed"
            if unread:
                with lock:
                    totals["incomplete"] += 1
            blob = {"company": name, "scraped_at": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()), "jobs": uniq}
            if partial:
                blob["partial"] = partial
            if sampled:
                blob["sampled"] = sampled  # role -> postings seen today and not kept (the cap)
            if args.roles == "mba":
                blob["batches"] = sorted(set(old.get("batches", [1])) | {batch}) if old and batch else all_batches
            # the file is the backlog: write beside it and swap, so a failure cannot leave it empty
            with open(path + ".tmp", "w") as f:
                json.dump(blob, f)
            os.replace(path + ".tmp", path)
            counts = {"fetched": len(jobs), "kept": len(uniq), "new": sum(1 for j in uniq if key(j) not in before),
                      "reopened": sum(1 for j in uniq if before.get(key(j)) and not j.get("closed")),
                      "closed": sum(1 for j in uniq if j.get("closed") == today and before.get(key(j)) is False),
                      "open": sum(1 for j in uniq if not j.get("closed")),
                      "folded": len((old or {}).get("jobs", [])) - len(before),  # rows of one requisition the file held twice
                      "reused": reused}
            with lock:
                totals.update(counts)
            logger.info("%s (%s): fetched %d, kept %d (%d open), new %d, reopened %d, closed %d, folded %d, texts not read again %d, %s", name, entry["ats"], counts["fetched"],
                        counts["kept"], counts["open"], counts["new"], counts["reopened"], counts["closed"], counts["folded"], reused, t)
            moved = collections.Counter(j["ats"] for j in uniq if j.get("closed") == today and before.get(key(j)) is False
                                        and other_board(j, entry["ats"]))
            for was_ats, n in sorted(moved.items()):
                logger.info("%s: %d postings of the old %s board closed: the employer moved boards", name, n, was_ats)
            tried(entry, partial=reasons, counts=counts)
            if partial:
                logger.warning("%s: partial fetch, %s", name, partial)
            if db:
                saved, note = backlog.push_file_safely(path, args.roles)
                (logger.info if saved else logger.error)("%s", note)
            return (name, entry["ats"], f"{len(uniq)} jobs in {t.seconds:.0f}s" + (f"; PARTIAL: {partial}" if partial else ""))
        except common.OutOfTime as e:  # met mid-fetch: the file is as it was, nothing closed
            with lock:
                timed_out.append(name)
            tried(entry, e)
            return (name, entry["ats"], "not fetched: the run was out of time")
        except common.Refused as e:  # met mid-fetch: the file is as it was, nothing closed
            with lock:
                refused.append(name)
            tried(entry, e)
            return (name, entry["ats"], "not fetched: the site refuses this address")
        except common.BoardDown as e:  # the board answers server errors only: the file is as it was, nothing closed
            logger.error("%s (%s) failed after %s: BoardDown: %s", name, entry["ats"], t, e)
            with lock:
                failed.append(name)
            tried(entry, e)
            return (name, entry["ats"], f"ERROR BoardDown: {e}")
        except Exception as e:
            logger.error("%s (%s) failed after %s: %s: %s", name, entry["ats"], t, type(e).__name__, e, exc_info=True)
            with lock:
                failed.append(name)
            tried(entry, e)
            return (name, entry["ats"], f"ERROR {type(e).__name__}: {e}")

    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        summary.extend(ex.map(run, todo))
    for s in summary:
        logger.debug("%s %s %s", s[0], s[1], s[2])
    logger.info("scrape done in %s: %d employers fetched (%d failed), postings fetched %d, kept %d (%d open), new %d, reopened %d, closed %d, "
                "folded %d, incomplete %d, checked one by one %d, texts not read again %d; %d requests, %d answered 429, %d answered a 5xx, %d retried after a network error", run_timer,
                len(todo), len(failed), totals["fetched"], totals["kept"], totals["open"], totals["new"], totals["reopened"], totals["closed"],
                totals["folded"], totals["incomplete"], totals["checked"], totals["reused"], common.STATS["requests"], common.STATS["429"], common.STATS["5xx"], common.STATS["retries"])
    if failed:
        logger.error("failed employers: %s", ", ".join(sorted(failed)))
    if fronted:
        logger.info("read from the employer's own front end, the board refused this address: %d employers: %s",
                    len(fronted), ", ".join(sorted(fronted)))
    if sitemapped:
        logger.info("read from the board's published sitemap, the board refused this address: %d employers: %s",
                    len(sitemapped), ", ".join(sorted(sitemapped)))
    if refused:
        why = [f"{s} answered 429 to {n429} of {n} requests" for s, (n, n429) in common.refusals().items()]
        if common.challenged():
            why.append(f"{len(common.challenged())} board host(s) answered with a challenge")
        logger.error("not fetched, the site refuses this address (%s): %d employers: %s",
                     "; ".join(why), len(refused), ", ".join(sorted(refused)))
    if timed_out:  # pipeline.refresh_report reads this line: keep its words
        logger.error("out of time after %s min (the budget): %d of %d employers not read; their files are as they were: %s",
                     f"{args.budget_minutes:g}", len(timed_out), len(todo), "; ".join(sorted(timed_out)))
    if count is not None:
        roles_seen, roles_kept = collections.Counter(), collections.Counter()
        for c in count.values():
            roles_seen.update(c["seen"]), roles_kept.update(c["kept"])
        with open(args.count_only, "w") as f:
            json.dump({"roles": args.roles, "date": time.strftime("%Y-%m-%d"), "cap": CAP_PER_ROLE.get(args.roles),
                       "seen": dict(roles_seen), "kept": dict(roles_kept), "employers": count}, f, indent=1)
        logger.info("count-only: %d employers counted; seen %s; kept %s; written to %s", len(count), dict(roles_seen), dict(roles_kept), args.count_only)
    outcomes.sort(key=lambda o: o["company"])
    if args.outcomes:
        with open(args.outcomes, "w") as f:
            json.dump(outcomes, f, indent=1)
        logger.info("%d employer outcomes written to %s", len(outcomes), args.outcomes)
    if db and outcomes and not args.batch:   # a batch run reads part of each board on purpose: not a health record
        health.record(args.roles, outcomes)
    if db and todo and not args.only and not args.batch and failing is None and not args.no_snapshot:  # a full run: keep a dated copy of the files
        try:
            backlog.snapshot(args.roles)
        except Exception as e:
            logger.error("snapshot failed: %s: %s", type(e).__name__, e)


if __name__ == "__main__":
    log.setup()
    main()
