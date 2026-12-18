"""A Workday board's published sitemap: the second source for a board whose job API answers the challenge and whose
employer has no front end, or one that failed (pipeline.scrape.read_refused). Not an adapter of its own: it reads the
same board as adapters/workday.py, from the pages the board publishes for anyone.

robots.txt names one siteMap.xml per site of the tenant; the board's own site's lists its job pages, at most CAP of
them (118 of 202 sitemaps read on 2026-11-28 listed exactly 100: the board's other postings are not in it). Each job
page carries the posting as a JobPosting JSON-LD block whose identifier is the requisition id, the posting's key. A
page is read only when the title in its URL passes the role set's title rule (the sitemap gives nothing else; the
page's own title is tested again) and, for a sampling set, its location the set's country test, and not at all when the backlog holds the posting under that job path with a text
read recently (cfg["held"]).

Every request is a published page (common.get(public=True)): asked even of a host whose API answered the challenge,
never retried against it, and a challenge here ends the read and every later request to the host. A sitemap is never
the whole board: pipeline.scrape adds and refreshes what it gives and closes nothing."""
import html
import re
import time

from pipeline import log

from .common import Refused, get, job, strip_html
from .jsonld import job_posting, location
from .workday import board_job, req_in_path

CAP = 100          # the most job pages a Workday sitemap lists
NESTED = 10        # the most sitemaps of a sitemap index read
PAUSE = 0.5        # seconds between two job pages
HTML = {"Accept": "text/html"}   # the session asks for JSON first, and a job page then answers with a redirect widget
SITEMAP_RE = re.compile(r"(?im)^\s*sitemap:\s*(\S+)")
LOC_RE = re.compile(r"<loc>\s*([^<\s]+)\s*</loc>")
logger = log.get(__name__)


def title_of_path(path):
    """The title a job path spells: /job/USA---Seattle-WA/Senior-Product-Manager---Payments_JR123-1 gives
    "Senior Product Manager Payments" (punctuation is gone; the requisition id follows the first underscore)."""
    last = (path or "").rstrip("/").rsplit("/", 1)[-1]
    return re.sub(r"\s+", " ", last.split("_", 1)[0].replace("-", " ")).strip()


def place_of_path(path):
    """The location a job path spells: /job/USA---Seattle-WA/... gives "USA Seattle WA"; "" when the path has none."""
    parts = (path or "").strip("/").split("/")
    return re.sub(r"\s+", " ", parts[1].replace("-", " ")).strip() if len(parts) == 3 else ""


def _norm(s):
    return re.sub(r"[^a-z0-9]+", "", (s or "").lower())


def _text(r):
    """The body as UTF-8: Workday's job pages name their charset only in a meta tag, so requests reads them as Latin-1."""
    try:
        return r.content.decode("utf-8")
    except (UnicodeDecodeError, AttributeError):
        return r.text


def sitemap_urls(robots, host, site):
    """The sitemaps robots.txt names for this site of the board."""
    want = re.compile(rf"^https?://{re.escape(host)}/{re.escape(site)}/sitemap\.xml$", re.I)
    return [u for u in SITEMAP_RE.findall(robots or "") if want.match(u)]


def job_pages(xml, board):
    """The job pages of this board a sitemap lists, as (URL, /job/ path), once each, in its order."""
    out = {}
    for loc in LOC_RE.findall(xml or ""):
        b = board_job(html.unescape(loc), board)
        if b and b[1] not in out:
            out[b[1]] = b
    return list(out.values())


def read(company, cfg, title_ok):
    """The postings of the board cfg names ({host, tenant, site}, and "held") that its sitemap lists and title_ok
    takes. Returns (postings, notes): notes say how the read fell short of the board (the sitemap's cap, a challenge
    met on a job page). A posting whose page names no requisition id ending its job path has external_id None:
    pipeline.scrape finds it by its job path in the backlog or leaves it out. Raises Refused when robots.txt or the
    sitemap answered with the challenge (nothing was read)."""
    host, site = cfg["host"], cfg["site"]
    board = {"host": host, "tenant": cfg.get("tenant"), "site": site}
    notes = []
    r = get(f"https://{host}/robots.txt", public=True)
    maps = sitemap_urls(r.text if r.status_code == 200 else "", host, site)
    if not maps:
        return [], [f"robots.txt names no sitemap for {site} (HTTP {r.status_code})"]
    r = get(maps[0], public=True)
    if r.status_code != 200:
        return [], [f"the sitemap answered HTTP {r.status_code}"]
    xml = _text(r)
    if "<sitemapindex" in xml[:500]:   # an index of sitemaps: each is read, on the board's host only
        parts = [u for u in LOC_RE.findall(xml) if u.split("/")[2:3] == [host]][:NESTED]
        xml = ""
        for u in parts:
            r = get(u, public=True)
            xml += _text(r) if r.status_code == 200 else ""
    pages = job_pages(xml, board)
    if len(pages) >= CAP:
        notes.append(f"its sitemap lists {len(pages)} job pages, the most it gives: the board's other postings were not read")
    known, keep_location = cfg.get("held"), cfg.get("keep_location")   # keep_location: a sampling set's country test
    out, read_n = [], 0
    for url, path in pages:
        spelled = title_of_path(path)
        if not title_ok(spelled) or (keep_location and not keep_location(place_of_path(path))):
            continue
        o = known.by_path.get(path) if known else None
        if o is not None and _norm(o.get("title")) == _norm(spelled):
            kept = known.take(o.get("title"), path=path)
            if kept:
                out.append(kept)
                continue
        if read_n:
            time.sleep(PAUSE)
        read_n += 1
        try:
            r = get(url, public=True, headers=HTML)
        except Refused:
            notes.append(f"a job page answered with the challenge after {read_n - 1} read: the host is asked nothing more")
            break
        if r.status_code != 200:
            continue
        p = job_posting(_text(r))
        if not p:
            continue
        title = html.unescape(str(p.get("title") or "")).strip()
        if not title or not title_ok(title):
            continue
        ident = p.get("identifier")
        ident = ident.get("value") if isinstance(ident, dict) else ident
        ident = str(ident).strip() if ident is not None else None
        out.append(job(company, title, url, strip_html(p.get("description") or ""), location=location(p),
                       posted=p.get("datePosted"), external_id=ident if req_in_path(ident, path) else None,
                       extra={"employmentType": p.get("employmentType")}))
    logger.info("%s: the board's sitemap lists %d job pages; %d taken (%d pages read)", company, len(pages), len(out), read_n)
    return out, notes
