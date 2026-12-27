"""An employer's own careers site read from its sitemap: a front end of a Workday board that refuses this address
(data/raw/workday_fronts.json, pipeline.scrape.read_front). cfg: {"host", "board"}, and optionally "sitemap" (a path;
/sitemap.xml by default). It never asks a site's search: Radancy's robots.txt disallows it (/search-jobs/).

The sitemap gives each job page's URL, and the URL spells the title. A page is read only when the role set's title rule
takes that title (the page's own title is tested again), and not at all when the backlog holds the posting under this
URL with a text read recently (cfg["held"]; a retitled posting gets another URL). A page is taken only when it carries
a JobPosting JSON-LD block and links to its job on the board; the requisition id is the JobPosting's identifier, when
the board's job path ends in it.

Checked on 2026-12-27: 15 Radancy sites (Amgen to Unilever), GE Vernova, Stryker and Wells Fargo."""
import html
import re
import time
from urllib.parse import unquote

from pipeline import log

from .common import Refused, get, held, job, listing_failed, strip_html
from .jsonld import job_posting, location
from .workday import board_jobs, req_in_path

NESTED = 20    # the most sitemaps of a sitemap index read
PAUSE = 0.3    # seconds between two job pages
HTML = {"Accept": "text/html"}
LOC_RE = re.compile(r"<loc>\s*(?:<!\[CDATA\[)?\s*([^<\s\]]+)")
LOCALE_RE = re.compile(r"^/([a-z]{2})(?:-[a-z]{2})?(?=/)", re.I)
# How a job page's path names the job and its title, after the locale.
JOB_PATHS = (
    re.compile(r"^/job/[^/]+/(?P<title>[^/]+)/\d+/(?P<id>\d+)/?$"),    # Radancy: /job/{city}/{title}/{site}/{id}
    re.compile(r"^/(?P<title>[^/]+)/job/(?P<id>[^/]+)/?$"),            # /{title}/job/{id}  (GE Vernova, Stryker)
    re.compile(r"^/jobs/(?P<id>[^/]+)/(?P<title>[^/]+)/?$"),           # /jobs/{id}/{title}-{city}/  (Wells Fargo)
)
logger = log.get(__name__)


def job_of_path(path):
    """(the job's id on the site, the title its path spells, its language or "") of a job page's path, else None."""
    m = LOCALE_RE.match(path)
    lang, rest = (m.group(1).lower(), path[m.end():]) if m else ("", path)
    for p in JOB_PATHS:
        j = p.match(rest)
        if j:
            return j.group("id"), re.sub(r"\s+", " ", unquote(j.group("title")).replace("-", " ")).strip(), lang
    return None


def job_pages(urls, prefix):
    """{job id: (URL, spelled title)} of the job pages among a sitemap's URLs on this host. A site in several languages
    lists a job once in each: the English page is taken, else the first."""
    out, langs = {}, {}
    for u in urls:
        j = job_of_path(u[len(prefix) - 1:]) if u.startswith(prefix) else None
        if not j:
            continue
        rid, title, lang = j
        if rid not in out or (lang in ("", "en") and langs[rid] not in ("", "en")):
            out[rid], langs[rid] = (u, title), lang
    return out


def _sitemap(url, prefix):
    """Every URL the sitemap lists; an index is followed one level, on this host only."""
    def locs(u):
        r = get(u, listing=True)
        return ([html.unescape(x) for x in LOC_RE.findall(r.text)], "<sitemapindex" in r.text[:600]) if r.status_code == 200 else ([], False)
    urls, index = locs(url)
    if not index:
        return urls
    parts = [u for u in urls if u.startswith(prefix)]
    if len(parts) > NESTED:
        listing_failed(f"careers sitemap: {url} is an index of {len(parts)} sitemaps, {NESTED} read")
    return [u for p in parts[:NESTED] for u in locs(p)[0]]


def _requisition(p, path):
    """The JobPosting's identifier when the board's job path ends in it; Baxter's page gives 211191 for a path ending
    in _JR-211191-1, and the requisition is then the path's JR-211191; AT&T's gives R-132274-1 for a path ending in
    _R-132274, and the requisition is R-132274. None: the page names no requisition."""
    ident = p.get("identifier")
    ident = str((ident.get("value") if isinstance(ident, dict) else ident) or "").strip()
    if req_in_path(ident, path):
        return ident
    base = re.sub(r"-\d+$", "", ident)
    if re.search(r"\d", base) and req_in_path(base, path):
        return base
    m = re.search(rf"_([A-Z]+-{re.escape(ident)})(?:-\d+)?$", path) if ident.isdigit() else None
    return m.group(1) if m else None


def fetch(company, cfg, title_ok):
    host, board = cfg["host"], cfg["board"]
    prefix = f"https://{host}/"
    pages = job_pages(_sitemap(prefix + cfg.get("sitemap", "/sitemap.xml").lstrip("/"), prefix), prefix)
    if not pages:
        listing_failed(f"careers sitemap: {host} lists no job page")
    known, out, seen, read_n = held(cfg), [], set(), 0
    for url, spelled in pages.values():
        if not title_ok(spelled):
            continue
        o = known.by_url.get(url)
        o = known.take(o.get("title"), url=url) if o else None
        if o:
            out.append(o)
            continue
        if read_n:
            time.sleep(PAUSE)
        read_n += 1
        try:
            r = get(url, headers=HTML)
        except Refused:
            if not out:
                raise
            listing_failed(f"careers sitemap: {host} refused a job page after {read_n - 1} read; it is asked nothing more")
            break
        p = job_posting(r.text) if r.status_code == 200 else None
        links = board_jobs(r.text, board) if p else None
        if not links:   # no posting, or a job of another board of the tenant
            continue
        title, (on_board, path) = html.unescape(str(p.get("title") or "")).strip() or spelled, links[0]
        if path in seen or not title_ok(title):
            continue
        seen.add(path)
        out.append(job(company, title, on_board, strip_html(p.get("description") or ""), location=location(p),
                       posted=str(p.get("datePosted") or "")[:10] or None, external_id=_requisition(p, path), extra={"front_url": url}))
    logger.info("%s: the sitemap of %s lists %d job pages; %d taken (%d pages read)", company, host, len(pages), len(out), read_n)
    return out
