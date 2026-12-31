import re
import time
from .common import get, post, strip_html, job, SEARCH_QUERIES, listing_failed, held

HDR = {"Accept": "application/json", "Content-Type": "application/json"}


# A board that lists fewer postings than this in all is walked once, page by page, with no search text, instead of
# searched once per query. Measured 2026-11-27 from a home address: Travelers (388 listed) 20 requests against 519 for
# the 117 MBA searches, the same 60 postings kept; Palo Alto Networks (1,334) 67 against 612, every posting the
# searches kept and 21 they missed, and no search cut at the page cap. Of the registry's 218 boards 195 list under
# 2,000 (median 405). 2,000 is also where the API stops counting: eleven boards answer exactly that.
WALK_UNDER = 2000
# A search of a larger board has no fixed page limit: past max_pages it goes on while its pages still give postings the
# fetch did not have, and stops after DRY pages in a row that give none, or at the last page the API serves (LAST_PAGE).
DRY = 3
LAST_PAGE = WALK_UNDER // 20


def _pages(base, cfg, q, max_pages, take, start=0, last=None):
    """Read the listing for search text q from page `start`, 20 a page, calling take(posting) for each; take answers
    True for a posting it kept. `last`: read on past max_pages, to page `last` at most, until DRY pages in a row kept
    nothing. Returns (how, total): how is "done" (every result read), "capped" (stopped and more remain) or "failed" (a page
    was not answered, which post() has recorded as a failed listing page; or a walk, q == "", ran dry before the
    board's total, recorded here). Past the first page the API gives no total: a caller that starts at a later page
    (start > 0) took the total from page 0 and sets max_pages to the board's last page."""
    total = dry = 0
    for page in range(start, last or max_pages):
        if page >= max_pages and dry >= DRY:
            break
        body = {"appliedFacets": cfg.get("facets", {}), "limit": 20, "offset": page * 20, "searchText": q}
        r = post(f"{base}/jobs", listing=True, json=body, headers=HDR)
        if r.status_code != 200:
            return "failed", total
        data = r.json()
        posts = data.get("jobPostings", [])
        dry = 0 if sum(bool(take(p)) for p in posts) else dry + 1
        # the API gives the total on the first page only (0 on later pages); reading it per page stopped every
        # search after 40 postings
        total = data.get("total") or total
        if start == 0 and (page + 1) * 20 >= total:
            return "done", total
        if not posts:
            if q == "" and page + 1 < max_pages:   # a walk that runs dry before its last page is not the whole board
                listing_failed(f"workday: the walk of the board ran dry at page {page + 1} of {max_pages}")
                return "failed", total
            return "done", total
        time.sleep(0.3)
    return ("done" if start else "capped"), total


def fetch(company, cfg, title_ok, max_pages=15):
    """A sampling role set (pipeline.scrape, the tech set) passes in cfg: max_pages (pages read per query),
    per_role (at most that many listing hits kept per value of title_ok, which then returns the role), keep_location
    (a test on the listing's location: a posting outside the set's country is never fetched) and count_only (return
    the listing hits without fetching a detail page). A listed posting the backlog holds under the same job path and
    title, with a text read recently (cfg["held"], common.Held), is returned as stored: no detail request. max_pages is a limit for a
    sampling set only; for the others a search past it stops once its pages give nothing new (DRY).
    A board under WALK_UNDER postings is walked whole instead of searched (above), unless the set samples (max_pages,
    per_role: which postings a budget takes depends on the searches' order) or the board is narrowed by its own
    search text (keep_queries: a board shared with a parent company)."""
    host, tenant, site = cfg["host"], cfg["tenant"], cfg["site"]
    base = f"https://{host}/wday/cxs/{tenant}/{site}"
    walk = "max_pages" not in cfg and not cfg.get("per_role") and not cfg.get("keep_queries")
    max_pages = cfg.get("max_pages", max_pages)
    per_role, keep_location = cfg.get("per_role"), cfg.get("keep_location")
    taken = {}
    seen = {}

    def take(p):
        path = p.get("externalPath")
        role = title_ok(p.get("title", "")) if path and path not in seen else None
        if not role or (keep_location and not keep_location(p.get("locationsText", ""))):
            return
        if per_role:
            if taken.get(role, 0) >= per_role:
                return
            taken[role] = taken.get(role, 0) + 1
        seen[path] = p
        return True

    queries = cfg.get("queries", SEARCH_QUERIES)
    if walk:
        # the first page says how many the board lists: a board under WALK_UNDER is walked from there, whatever the
        # number of searches (at most 100 pages, every posting once), the others are searched
        first = []
        how, total = _pages(base, cfg, "", 1, first.append)
        pages = -(-total // 20)
        if how == "failed":
            queries = []   # the board did not answer: recorded by post(), the fetch is incomplete
        elif total < WALK_UNDER:
            for p in first:
                take(p)
            if pages > 1:
                _pages(base, cfg, "", pages, take, start=1)
            queries = []
    last = None if "max_pages" in cfg else LAST_PAGE   # a sampling set keeps its page limit
    for q in queries:
        how, _ = _pages(base, cfg, q, max_pages, take, last=last)
        if how == "capped":  # the search was left, not finished: what lies past it may be open
            listing_failed(f"workday: stopped at the page cap for {q!r}", sampled="max_pages" in cfg)
    if cfg.get("count_only"):
        return [job(company, p.get("title", ""), f"https://{host}/{site}{path}", "", location=p.get("locationsText", ""),
                    external_id=(p.get("bulletFields") or [None])[0]) for path, p in seen.items()]
    out, known = [], held(cfg)
    for path, p in seen.items():
        o = known.take(p.get("title"), path=path)
        if o:
            out.append(o)
            continue
        r = get(f"{base}{path}", headers=HDR)
        if r.status_code != 200:
            continue
        info = r.json().get("jobPostingInfo", {})
        out.append(job(company, info.get("title") or p.get("title"), info.get("externalUrl") or f"https://{host}/{site}{path}",
                       strip_html(info.get("jobDescription", "")), location=info.get("location") or p.get("locationsText", ""),
                       posted=info.get("startDate"), external_id=info.get("jobReqId") or (p.get("bulletFields") or [None])[0],
                       extra={"timeType": info.get("timeType"), "remoteType": info.get("remoteType")}))
        time.sleep(0.2)
    return out


# A job on a board, in either of the two URL forms Workday gives (an optional locale, an /apply tail, a query):
# https://{tenant}.wdN.myworkdayjobs.com/{site}/job/...   https://wdN.myworkdaysite.com/recruiting/{tenant}/{site}/job/...
JOB_URL_RE = re.compile(r"https?://([a-z0-9.-]+\.myworkday(?:jobs|site)\.com)/(?:[a-z]{2}(?:-[A-Z]{2})?/)?"
                        r"(?:recruiting/([^/\s\"'<>]+)/)?([^/\s\"'<>]+)(/job/[^?#\s\"'<>\\]+)")


def board_job(url, board):
    """(the job's URL on the board, its /job/ path) when `url` is a job on this board ({host, tenant, site}), else None.
    The URL loses its /apply tail and its query (a front end links the apply form, ?source=...). The site is compared
    without case, the host by its tenant: Sysco's board is sysco.wd5.myworkdayjobs.com and its jobs link to
    wd5.myworkdaysite.com/recruiting/sysco/syscocareers."""
    m = JOB_URL_RE.match(url or "")
    if not m:
        return None
    host, tenant, site, path = m.group(1).lower(), m.group(2), m.group(3), re.sub(r"/apply(?:/.*)?$|/$", "", m.group(4))
    tenant = tenant or (host.split(".")[0] if host.endswith("myworkdayjobs.com") else None)
    if (tenant or "").lower() != (board.get("tenant") or "").lower() or site.lower() != (board.get("site") or "").lower():
        return None
    base = m.group(0)[: m.end(3) - m.start(0)]
    return base + path, path


def board_jobs(text, board):
    """Every distinct job on this board that a page links to, as board_job gives it, in the page's order."""
    out = {}
    for m in JOB_URL_RE.finditer(text or ""):
        b = board_job(m.group(0), board)
        if b and b[1] not in out:
            out[b[1]] = b
    return list(out.values())


def req_in_path(req, path):
    """Whether a job path ends in this requisition id: Workday names a job ..._{jobReqId}, with -1, -2 for a
    requisition posted again. A front end's id is taken as the board's only when it is."""
    return bool(req) and re.search(rf"_{re.escape(str(req))}(?:-\d+)?$", path or "") is not None


def detail_open(host, tenant, site, path):
    """Ask a Workday board's detail API about one job path (/job/...). True: it answers with the posting. False: it
    answers in its own JSON error shape that the posting is gone: 404 "S21" (not found) or 403 "S22" (the posting
    exists but is no longer posted; every unposted job checked answers this way). None: anything else: a wrong tenant
    gives 422; a bare 404 "HTTP_404" also met a job that was still listed, so it is not trusted; a block or a server
    error gives no Workday error body."""
    path = re.sub(r"/apply(?:/[^/]*)?/?$|/$", "", path)  # Phenom stores the apply link: .../job/<loc>/<id>/apply
    r = get(f"https://{host}/wday/cxs/{tenant}/{site}{path}", headers=HDR)
    try:
        body = r.json()
    except ValueError:
        return None
    if not isinstance(body, dict):
        return None
    if r.status_code == 200:
        info = body.get("jobPostingInfo")
        return True if isinstance(info, dict) and info.get("title") and info.get("posted") is not False else None
    if (r.status_code, body.get("errorCode")) in ((404, "S21"), (403, "S22")):
        return False
    return None


def still_open(company, cfg, posting):
    """True: the posting's detail answers with the job. False: Workday says the posting is not found or no longer
    posted. None: cannot tell (see detail_open), or the URL is not a Workday job URL."""
    url = posting.get("url") or ""
    # https://wd1.myworkdaysite.com/recruiting/{tenant}/{site}/job/... names the tenant in the path
    m = re.match(r"https://([^/]+\.myworkdaysite\.com)/(?:[a-z]{2}-[A-Z]{2}/)?recruiting/([^/]+)/([^/]+)(/job/[^?#]+)", url)
    if m:
        return detail_open(m.group(1), m.group(2), m.group(3), m.group(4))
    # https://{tenant}.wdN.myworkdayjobs.com/{site}/job/...: the tenant is the registry's for its host, else the
    # first label (a wrong guess gets a 422, which is None)
    m = re.match(r"https://([^/]+\.myworkdayjobs\.com)/(?:[a-z]{2}-[A-Z]{2}/)?([^/]+)(/job/[^?#]+)", url)
    if not m:
        return None
    host = m.group(1)
    tenant = cfg.get("tenant") if cfg.get("host") == host and cfg.get("tenant") else host.split(".")[0]
    return detail_open(host, tenant, m.group(2), m.group(3))
