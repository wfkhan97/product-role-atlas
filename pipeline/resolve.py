"""Where did a board go? Proposals for employers whose board moved, from public pages only. Code, no model.

usage: python -m pipeline.resolve --roles mba|product|tech [--only NAME ...] [--from-health] [--out FILE]
                                  [--budget-minutes 10]

Whom. With --from-health, the employers whose employer_health row (pipeline/health.py) says the last attempt read
nothing because the board moved (404 or 410, or its page sends us to another host) or its name does not resolve, and
those whose board timed out, answered server errors or failed otherwise three attempts in a row. With --only, the
named employers, whatever their row says. Never an employer whose last kind is `refused` or `out_of_time`: a block is
reported, not worked around, and a host that challenged us is not asked again.

How, in order, stopping at the first candidate that is verified and tied to the employer:
(a) the old board's public URL (board_urls), its redirects followed one at a time: pipeline.discover.detect on each
    address it passes through and on the page it ends on;
(b) the employer's own careers pages: the website on record (the registry row's `website` or `domain`, else the
    role set's employer list, else its discovery record), the page's careers links on the same site, then
    pipeline.discover.candidates for the domain; at most MAX_PAGES pages. No third-party lookup: an employer with no
    website on record goes to the research list.
A candidate is another board than the registry's (another family, or the same family under another key). It is
verified with the role set's own title filter (verify: one listing request for Greenhouse, Lever, Ashby and Workday,
else the adapter through pipeline.discover.verify). It is tied to the employer only when it was reached from the old
board's own redirect, or from a page on the employer's own site (the website's registrable domain); a Greenhouse
board's own name must also match the employer's (normalised, one inside the other). A candidate that is verified and
tied is a proposal. Any other is noted under the employer in the research list: a board under a common word ("nothing",
"formation", "apollo") reached any other way may be another company's.

Requests: one try each, 20-second timeouts, redirects followed by hand (at most MAX_HOPS), one employer at a time (so
one employer a host at a time), and a deadline for the run (--budget-minutes). A challenge page (Cf-Mitigated), a 403 or
a 429 ends that employer: "blocked" in what was tried. An employer not reached before the deadline keeps its entry of
the last file.

Output (default data/processed/board_proposals_<roles>.json): {"date", "proposals": [...], "needs_research": [...]},
sorted by company. The file is rewritten only when its content other than the date changes, so a run that finds the
same keeps it byte for byte. Nothing here edits the registry: a person applies a proposal by hand (PLAN.md).
"""
import argparse
import datetime
import glob
import json
import os
import re
import sys
import time
from urllib.parse import urljoin, urlparse

import requests

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pipeline import discover, health, log, scrape  # noqa: E402
from pipeline.adapters import ADAPTERS, common  # noqa: E402

logger = log.get(__name__)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TIMEOUT = 20
MAX_PAGES = 8      # pages of the employer's own site per employer (step b)
MAX_HOPS = 5       # redirects followed from one address
LINKS = 3          # careers links taken from one page of the employer's site
MOVED_KINDS = ("moved", "dns")
RETRY_KINDS = ("timeout", "server_error", "other")
RETRY_MISSES = 3
NEVER = ("refused", "out_of_time")
REDIRECT = "redirect of the old board URL"
LISTED = ("greenhouse", "lever", "ashby", "workday")   # verified here with one listing request


class Blocked(Exception):
    """A challenge page, a 403 or a 429: the employer is left to a person."""


class OutOfBudget(Exception):
    """The run's deadline has passed."""


def board_urls(ats, cfg):
    """The human-facing address(es) of a board, from its registry config; [] when there is none to ask."""
    cfg = cfg or {}
    b, host = cfg.get("board"), cfg.get("host")
    if ats == "greenhouse" and b:
        return [f"https://job-boards.greenhouse.io/{b}", f"https://boards.greenhouse.io/{b}"]
    if ats == "lever" and b:
        return [f"https://jobs.lever.co/{b}"]
    if ats == "ashby" and b:
        return [f"https://jobs.ashbyhq.com/{b}"]
    if ats == "smartrecruiters" and cfg.get("company"):
        return [f"https://careers.smartrecruiters.com/{cfg['company']}"]
    if ats == "workable" and cfg.get("account"):
        return [f"https://apply.workable.com/{cfg['account']}/"]
    if ats == "kula" and cfg.get("account"):
        return [f"https://careers.kula.ai/{cfg['account']}"]
    if ats == "yello" and host:
        return [f"https://{host}/job_boards/{cfg.get('board', 1)}"]
    if ats == "workday" and host and cfg.get("site"):
        return [f"https://{host}/{cfg['site']}"]
    if ats == "oracle_hcm" and host and cfg.get("siteNumber"):
        return [f"https://{host}/hcmUI/CandidateExperience/en/sites/{cfg['siteNumber']}"]
    if ats == "taleo" and host and cfg.get("careersection"):
        return [f"https://{host}/careersection/{cfg['careersection']}/jobsearch.ftl"]
    if host:
        return [f"https://{host}/"]
    return []


_TWO_LEVEL = {"co", "com", "net", "org", "ac", "gov", "edu"}


def site_of(url):
    """The registrable domain of an address or host: the last two labels, three under a two-level suffix (co.uk)."""
    host = urlparse(url if "//" in str(url) else "//" + str(url)).netloc.split(":")[0].lower().strip(".")
    host = host[4:] if host.startswith("www.") else host
    parts = host.split(".")
    if len(parts) >= 3 and parts[-2] in _TWO_LEVEL and len(parts[-1]) == 2:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def clean_url(url):
    """An address as a page names it, without its default port (Kearney's redirect says ...myworkdayjobs.com:443/External)
    and without a "./" step."""
    p = urlparse(url)
    netloc = p.netloc
    if (p.scheme == "https" and netloc.endswith(":443")) or (p.scheme == "http" and netloc.endswith(":80")):
        netloc = netloc.rsplit(":", 1)[0]
    path = re.sub(r"/(\./)+", "/", p.path)
    return p._replace(netloc=netloc, path=path).geturl()


def career_links(html, base, own, limit=LINKS):
    """The careers links of a page that stay on the employer's own sites (a set of registrable domains), absolute and in
    page order."""
    out = []
    for m in discover.CAREER_LINK.finditer(html):
        u = clean_url(urljoin(base, m.group(1).split("#")[0].strip()))
        if u.startswith("http") and site_of(u) in own and not re.search(r"\.(pdf|png|jpe?g|gif|webp|svg|ico|css|js|ttf|otf|woff2?|mp4)(\?|$)", u, re.I) and u not in out:
            out.append(u)
        if len(out) >= limit:
            break
    return out


def norm_name(s):
    return re.sub(r"[^a-z0-9]", "", str(s or "").lower())


def _cfg_key(ats, cfg):
    """What identifies a board within its family (so a detected config equals the registry's when it is that board)."""
    cfg = cfg or {}
    keys = {"workday": ("host", "site"), "greenhouse": ("board",), "lever": ("board",), "ashby": ("board",),
            "smartrecruiters": ("company",), "oracle_hcm": ("host", "siteNumber"), "taleo": ("host", "careersection"),
            "yello": ("host",), "workable": ("account",), "kula": ("account",)}.get(ats, ("host",))
    return (ats,) + tuple(str(cfg.get(k) or "").lower() for k in keys)


def employer_lists(roles):
    """company -> domain from the role set's employer list and discovery records (data/raw, tracked)."""
    out = {}
    for p in sorted(glob.glob(os.path.join(ROOT, "data", "raw", f"discovery_{roles}", "*.json"))):
        try:
            d = json.load(open(p))
        except ValueError:
            continue
        for r in d if isinstance(d, list) else [d]:
            if r.get("domain"):
                out.setdefault(r["company"], r["domain"])
    p = os.path.join(ROOT, "data", "raw", f"{roles}_employers.json")
    if os.path.exists(p):
        for r in json.load(open(p)):
            if r.get("domain"):
                out[r["company"]] = r["domain"]
    return out


def website_of(entry, domains):
    """The employer's website on record: the row's website, else its domain, else the employer lists'. None if none."""
    w = entry.get("website") or entry.get("domain") or domains.get(entry["company"])
    if not w:
        return None
    w = str(w).strip()
    return w if re.match(r"^https?://", w) else "https://" + w.lstrip("/")


class Page:
    def __init__(self, chain, status=None, text="", error=None):
        self.chain, self.status, self.text, self.error = chain, status, text or "", error

    @property
    def final(self):
        return self.chain[-1]

    def describe(self):
        if self.error:
            return self.error
        hop = f" via {len(self.chain) - 1} redirect(s) to {self.final}" if len(self.chain) > 1 else ""
        return f"HTTP {self.status}{hop}"


def _network_error(e):
    s = f"{type(e).__name__}: {e}"
    if any(k in s for k in ("NameResolutionError", "Failed to resolve", "Name or service not known", "nodename nor servname",
                            "getaddrinfo failed")):
        return "the name does not resolve"
    if "timed out" in s or isinstance(e, requests.Timeout):
        return "timed out"
    return type(e).__name__


def polite_session():
    s = requests.Session()
    s.headers.update({"User-Agent": discover.UA, "Accept-Language": "en-US,en;q=0.9"})
    return s


class Fetcher:
    """GET with one try, a 20-second timeout and redirects followed by hand, under the run's deadline."""

    def __init__(self, session=None, deadline=None):
        self.session = session or polite_session()
        self.deadline = deadline
        self.requests = 0

    def out_of_time(self):
        return self.deadline is not None and time.monotonic() >= self.deadline

    def _check(self, r, url):
        if common.is_challenge(r) or r.status_code in (403, 429):
            raise Blocked(f"{url} → HTTP {r.status_code}" + (" (a challenge page)" if common.is_challenge(r) else "") + ": blocked")

    def get(self, url):
        chain, cur = [url], url
        for _ in range(MAX_HOPS + 1):
            if self.out_of_time():
                raise OutOfBudget()
            self.requests += 1
            try:
                r = self.session.get(cur, allow_redirects=False, timeout=TIMEOUT)
            except requests.RequestException as e:
                return Page(chain, error=_network_error(e))
            self._check(r, cur)
            loc = (getattr(r, "headers", None) or {}).get("Location") or (getattr(r, "headers", None) or {}).get("location")
            if r.status_code in (301, 302, 303, 307, 308) and loc:
                cur = clean_url(urljoin(cur, loc))
                chain.append(cur)
                continue
            ctype = (getattr(r, "headers", None) or {}).get("Content-Type", "text/html")
            return Page(chain, r.status_code, r.text if ("html" in ctype or "text" in ctype or "json" in ctype) else "")
        return Page(chain, error="too many redirects")

    def json(self, method, url, **kw):
        """One API request: (status, parsed body or None). Blocked as get()."""
        if self.out_of_time():
            raise OutOfBudget()
        self.requests += 1
        try:
            r = getattr(self.session, method)(url, timeout=TIMEOUT, **kw)
        except requests.RequestException as e:
            return None, _network_error(e)
        self._check(r, url)
        try:
            return r.status_code, r.json()
        except ValueError:
            return r.status_code, None


def title_filter(roles):
    ok = scrape.ROLE_SETS[roles][0]
    return lambda t: bool(ok(t or ""))


def verify(fetcher, company, ats, cfg, roles):
    """(True, a sample title or '(board reachable: …)') or (False, why). One listing request for the families in
    LISTED, else the adapter through pipeline.discover.verify (the mba or product title rules and searches)."""
    ok = title_filter(roles)
    if ats in ("greenhouse", "lever", "ashby"):
        url = {"greenhouse": f"https://boards-api.greenhouse.io/v1/boards/{cfg.get('board')}/jobs",
               "lever": f"https://api.lever.co/v0/postings/{cfg.get('board')}?mode=json",
               "ashby": f"https://api.ashbyhq.com/posting-api/job-board/{cfg.get('board')}"}[ats]
        status, body = fetcher.json("get", url)
        if status != 200 or body is None:
            return False, f"HTTP {status}" if isinstance(status, int) else str(body)
        rows = body if ats == "lever" else body.get("jobs") or []
        titles = [r.get("text") if ats == "lever" else r.get("title") for r in rows]
    elif ats == "workday":
        status, body = fetcher.json("post", f"https://{cfg['host']}/wday/cxs/{cfg['tenant']}/{cfg['site']}/jobs",
                                    json={"appliedFacets": {}, "limit": 20, "offset": 0, "searchText": ""},
                                    headers={"Accept": "application/json", "Content-Type": "application/json"})
        if status != 200 or not isinstance(body, dict):
            return False, f"HTTP {status}" if isinstance(status, int) else str(body)
        rows = body.get("jobPostings") or []
        titles = [r.get("title") for r in rows]
        if not rows:
            return False, "the board lists no posting"
    else:
        if ats not in ADAPTERS:
            return False, "no adapter for this family"
        discover.VERIFY_ROLES = roles if roles in discover.VERIFY else "mba"
        good, info, _ = discover.verify(company, ats, cfg)
        return bool(good), info
    hit = next((t for t in titles if t and ok(t)), None)
    if hit:
        return True, hit
    if titles:
        return True, f"(board reachable: {len(titles)} postings on the first page, none of the set's titles)"
    return False, "the board lists no posting"


def gh_name(fetcher, board):
    status, body = fetcher.json("get", f"https://boards-api.greenhouse.io/v1/boards/{board}")
    return body.get("name") if status == 200 and isinstance(body, dict) else None


def names_match(a, b):
    a, b = norm_name(a), norm_name(b)
    return bool(a and b and (a in b or b in a))


class Employer:
    """One employer's search: candidates met, what was tried."""

    def __init__(self, entry, roles, row, fetcher, domains, verify_fn=None):
        self.entry, self.roles, self.row, self.fetcher = entry, roles, row or {}, fetcher
        self.verify_fn = verify_fn or (lambda company, ats, cfg: verify(fetcher, company, ats, cfg, roles))
        self.website = website_of(entry, domains)
        self.own = site_of(self.website) if self.website else None
        # the employer's own sites: the website's registrable domain, and the one its home page redirects to (a
        # rename: liberateinc.com to liberate.ai, tryriot.com to riot.ai)
        self.owns = {self.own} if self.own else set()
        self.tried, self.candidates, self.seen = [], [], set()
        self.current = _cfg_key(entry["ats"], entry.get("config"))

    def old(self):
        urls = board_urls(self.entry["ats"], self.entry.get("config"))
        return {"ats": self.entry["ats"], "config": self.entry.get("config") or {}, "url": urls[0] if urls else None}

    def health(self):
        """The health record's kind and misses; None when the employer has no record (a run with --only and no database)."""
        if not self.row:
            return None
        return {"kind": self.row.get("last_kind"), "misses": self.row.get("misses")}

    def _consider(self, found, ats, cfg, tied):
        """Check one detected board. Returns a proposal or None; a candidate that is not one is noted."""
        k = _cfg_key(ats, cfg)
        if ats not in ADAPTERS or k == self.current or k in self.seen:
            return None
        self.seen.add(k)
        good, info = self.verify_fn(self.entry["company"], ats, cfg)
        why = None
        if not good:
            why = f"not verified: {info}"
        elif not tied:
            why = "verified, but reached from a page that does not tie it to the employer"
        elif ats == "greenhouse":
            name = gh_name(self.fetcher, cfg.get("board"))
            if name and not names_match(name, self.entry["company"]):
                why = f"verified, but the board is named {name!r}"
        if why:
            self.candidates.append({"ats": ats, "config": cfg, "found": found, "why": why})
            return None
        return {"company": self.entry["company"], "old": self.old(), "new": {"ats": ats, "config": cfg}, "found": found,
                "verified": info, "health": self.health()}

    def _page(self, page, from_old):
        """Candidates of one page: each address it went through, then its text."""
        first = page.chain[0]
        for hop in page.chain[1:]:
            for ats, cfg in discover.detect("", hop):
                tied = from_old or site_of(first) in self.owns
                p = self._consider(REDIRECT if from_old else first, ats, cfg, tied)
                if p:
                    return p
        if page.text:
            tied = (not from_old) and site_of(page.final) in self.owns and site_of(first) in self.owns
            for ats, cfg in discover.detect(page.text, page.final):
                p = self._consider(page.final if not from_old else first, ats, cfg, bool(tied))
                if p:
                    return p
        return None

    def run(self):
        """A proposal dict, or a research dict."""
        try:
            for url in board_urls(self.entry["ats"], self.entry.get("config")):
                page = self.fetcher.get(url)
                self.tried.append(f"{url} → {page.describe()}")
                p = self._page(page, from_old=True)
                if p:
                    return p
            if not self.website:
                self.tried.append("no website on record")
                return self.research()
            queue = [self.website]
            if self.own:
                queue += [u for u in discover.candidates(self.own)[:6] if u.rstrip("/") != self.website.rstrip("/")]
            asked = set()
            pages = 0
            while queue and pages < MAX_PAGES:
                url = queue.pop(0)
                if url.rstrip("/") in asked:
                    continue
                asked.add(url.rstrip("/"))
                pages += 1
                page = self.fetcher.get(url)
                if url == self.website and not page.error and (page.status or 0) < 400 and page.final:
                    self.owns.add(site_of(page.final))
                p = self._page(page, from_old=False)
                if p:
                    self.tried.append(f"{url} → {page.describe()}: {p['new']['ats']} board found")
                    return p
                self.tried.append(f"{url} → {page.describe()}" + ("" if page.error or (page.status or 0) >= 400 else ": no known board found"))
                if page.text and site_of(page.final) in self.owns:
                    links = [u for u in career_links(page.text, page.final, self.owns, limit=12) if u.rstrip("/") not in asked][:LINKS]
                    queue = links + [u for u in queue if u not in links]
        except Blocked as e:
            self.tried.append(str(e))
        return self.research()

    def research(self):
        return {"company": self.entry["company"], "old": self.old(), "kind": self.row.get("last_kind"),
                "misses": self.row.get("misses"), "tried": self.tried, "candidates": self.candidates}


def chosen(reg, rows, only=None, from_health=False):
    """(entry, health row) of the employers to look for, by company; and the names left out by NEVER."""
    out, never = [], []
    only = set(only or ())
    for e in reg:
        if e.get("ats") not in ADAPTERS or not e.get("config"):
            continue
        row = (rows or {}).get(scrape.slug(e["company"])) or {}
        kind, misses = row.get("last_kind"), row.get("misses") or 0
        want = e["company"] in only or (from_health and misses >= 1 and (
            kind in MOVED_KINDS or (kind in RETRY_KINDS and misses >= RETRY_MISSES)))
        if not want:
            continue
        if kind in NEVER:
            never.append(e["company"])
            continue
        out.append((e, row))
    return sorted(out, key=lambda x: x[0]["company"].lower()), never


def stable_write(path, blob):
    """Write blob unless the file holds the same apart from its date. Returns True when written."""
    if os.path.exists(path):
        try:
            old = json.load(open(path))
            if {k: v for k, v in old.items() if k != "date"} == {k: v for k, v in blob.items() if k != "date"}:
                return False
        except ValueError:
            pass
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path + ".tmp", "w") as f:
        json.dump(blob, f, indent=1, ensure_ascii=False, sort_keys=False)
        f.write("\n")
    os.replace(path + ".tmp", path)
    return True


def resolve_all(picked, roles, fetcher, domains, previous=None, verify_fn=None):
    """Run each employer in order. Returns (proposals, needs_research, not reached)."""
    props, research, late = [], [], []
    prev = {}
    for key in ("proposals", "needs_research"):
        for x in (previous or {}).get(key, []):
            prev[x["company"]] = (key, x)
    for entry, row in picked:
        if fetcher.out_of_time():
            late.append(entry["company"])
            if entry["company"] in prev:   # keeps its entry of the last file
                key, x = prev[entry["company"]]
                (props if key == "proposals" else research).append(x)
            continue
        try:
            got = Employer(entry, roles, row, fetcher, domains, verify_fn).run()
        except OutOfBudget:
            late.append(entry["company"])
            if entry["company"] in prev:
                key, x = prev[entry["company"]]
                (props if key == "proposals" else research).append(x)
            continue
        (props if "new" in got else research).append(got)
        logger.info("%s: %s", entry["company"], f"{got['new']['ats']} {got['found']}" if "new" in got else
                    "needs research (" + "; ".join(got["tried"])[:160] + ")")
    by = lambda x: x["company"].lower()
    return sorted(props, key=by), sorted(research, key=by), late


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--roles", choices=sorted(scrape.ROLE_SETS), required=True)
    ap.add_argument("--only", nargs="*", help="these employers, whatever their health row says")
    ap.add_argument("--from-health", action="store_true", help="the employers whose health row says the board moved or keeps failing")
    ap.add_argument("--out", help="default data/processed/board_proposals_<roles>.json")
    ap.add_argument("--budget-minutes", type=float, default=10)
    a = ap.parse_args(argv)
    if not a.only and not a.from_health:
        sys.exit("name employers with --only, or use --from-health")
    out = a.out or os.path.join(ROOT, "data", "processed", f"board_proposals_{a.roles}.json")
    rows = {}
    if a.from_health:
        rows = health.load(a.roles)
        if rows is None:
            logger.info("resolve: no employer health to read; %s left as it was", os.path.relpath(out, ROOT))
            if not a.only:
                return
            rows = {}
    elif backlog_configured():
        rows = health.load(a.roles) or {}
    reg = scrape._load_registry(a.roles)
    picked, never = chosen(reg, rows, a.only, a.from_health)
    if a.only:
        unknown = sorted(set(a.only) - {e["company"] for e in reg})
        if unknown:
            logger.warning("resolve: not in the %s registry with a board: %s", a.roles, ", ".join(unknown))
    if never:
        logger.info("resolve: left out, their last attempt was refused or out of time (a block is reported, not worked around): %s",
                    ", ".join(sorted(never)))
    deadline = time.monotonic() + a.budget_minutes * 60 if a.budget_minutes else None
    common.set_deadline(a.budget_minutes * 60 if a.budget_minutes else None)   # the adapters discover.verify runs
    fetcher = Fetcher(deadline=deadline)
    previous = None
    if os.path.exists(out):
        try:
            previous = json.load(open(out))
        except ValueError:
            previous = None
    t = log.Timer()
    logger.info("resolve --roles %s: %d employers to look for", a.roles, len(picked))
    props, research, late = resolve_all(picked, a.roles, fetcher, employer_lists(a.roles), previous)
    blob = {"date": datetime.date.today().isoformat(), "proposals": props, "needs_research": research}
    wrote = stable_write(out, blob)
    logger.info("resolve done in %s: %d proposals, %d need research, %d not reached before the deadline, %d requests; %s %s",
                t, len(props), len(research), len(late), fetcher.requests, "written to" if wrote else "unchanged:",
                os.path.relpath(out, ROOT) if out.startswith(ROOT) else out)
    if late:
        logger.info("not reached: %s", ", ".join(late))


def backlog_configured():
    from pipeline import backlog
    return backlog.configured()


if __name__ == "__main__":
    log.setup()
    main()
