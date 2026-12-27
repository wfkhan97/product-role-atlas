"""Kula career pages (careers.kula.ai/<account>). The page names every open posting, with its text, in the data its own
script reads (Next.js "flight" rows pushed onto self.__next_f), so one request reads a board. robots.txt allows the
pages and disallows /api/: only pages are read."""
import json
import re
from .common import get, strip_html, job
from . import jsonld

PUSH_RE = re.compile(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)')
POST_RE = re.compile(r'\{"id":\d+,"account_id":\d+,"title":"')
ROW_RE = re.compile(rb"([0-9a-f]+):T([0-9a-f]+),")
LINK_RE = re.compile(r'href="/[^/"]+/((\d+)-[^"/?]*)"')


def _data(page):
    """The page's own data, its pushes joined."""
    return "".join(json.loads(s) for s in PUSH_RE.findall(page))


def _texts(data):
    """The long texts of the page's data, by row id. A posting holds "$28" for the row "28:T<bytes, in hex>,<text>",
    which ends after that many bytes with no line break; every other row ends at one. So the rows are walked in order."""
    raw, at, out = data.encode("utf-8", "surrogatepass"), 0, {}
    while at < len(raw):
        m = ROW_RE.match(raw, at)
        if m:
            at = m.end() + int(m.group(2), 16)
            out[m.group(1).decode()] = raw[m.end():at].decode("utf-8", "ignore")
        else:
            at = raw.find(b"\n", at) + 1 or len(raw)
    return out


def fetch(company, cfg, title_ok):
    """config: account ("nothing" in careers.kula.ai/nothing)."""
    base = f"https://careers.kula.ai/{cfg['account']}"
    r = get(base, listing=True, headers={"Accept": "text/html"})
    r.raise_for_status()
    data = _data(r.text)
    slugs = {jid: slug for slug, jid in LINK_RE.findall(r.text)}
    posts = {}
    for m in POST_RE.finditer(data):
        p, _ = json.JSONDecoder().raw_decode(data, m.start())
        posts[str(p["id"])] = p
    if set(slugs) - set(posts) or not data:
        # the page lists postings its data does not name: the page changed, and what is read here is not the board
        raise RuntimeError(f"{base}: {len(slugs)} postings linked, {len(posts)} in the page's data")
    texts, out = _texts(data), []
    for jid, p in posts.items():
        if jid not in slugs or not title_ok(p["title"]):   # one without a link is not shown to a visitor
            continue
        url, ats = f"{base}/{slugs[jid]}", p.get("ats_job") or {}
        text = ats.get("job_description") or ""
        desc = strip_html(texts.get(text[1:]) if re.fullmatch(r"\$[0-9a-f]+", text) else text)
        if not desc:
            page = get(url, headers={"Accept": "text/html"})
            desc = strip_html((jsonld.job_posting(page.text) or {}).get("description")) if page.status_code == 200 else ""
        out.append(job(company, p["title"], url, desc,
                       location="; ".join(o["location"] for o in ats.get("offices") or [] if o.get("location")),
                       posted=p.get("launch_at"), external_id=jid,
                       extra={"department": (ats.get("ats_department") or {}).get("name"),
                              "type": ats.get("work_type_name"), "workplace": ats.get("workplace")}))
    return out


def still_open(company, cfg, posting):
    """False: the job page answers 404, as Kula does for a job it does not have. None otherwise: that a page renders
    does not say the board still lists it."""
    url = posting.get("url") or ""
    if not url.startswith("https://careers.kula.ai/"):
        return None
    return False if get(url, headers={"Accept": "text/html"}).status_code in (404, 410) else None
