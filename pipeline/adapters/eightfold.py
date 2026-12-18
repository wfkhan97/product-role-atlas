import re
import time
from urllib.parse import quote
from .common import get, held, strip_html, job, SEARCH_QUERIES, listing_failed


def fetch(company, cfg, title_ok, max_pages=10):
    host, domain = cfg["host"], cfg["domain"]
    api = cfg.get("api", "pcsx")
    seen = {}
    for q in cfg.get("queries", SEARCH_QUERIES):
        for page in range(max_pages):
            start = page * 10 if api == "pcsx" else page * 20
            if api == "pcsx":
                url = f"https://{host}/api/pcsx/search?domain={domain}&query={quote(q)}&location=&start={start}&sort_by=relevance"
            else:
                url = f"https://{host}/api/apply/v2/jobs?domain={domain}&query={quote(q)}&start={start}&num=20"
            r = get(url, listing=True)
            if r.status_code != 200:
                break
            data = r.json()
            posts = data.get("data", {}).get("positions", []) if api == "pcsx" else data.get("positions", [])
            for p in posts:
                if title_ok(p.get("name", "")):
                    seen[p["id"]] = p
            if not posts or len(posts) < (10 if api == "pcsx" else 20):
                break
            time.sleep(0.3)
        else:  # the page cap ended the search, not the results: what lies past it may be open
            listing_failed(f"eightfold: stopped at the page cap for {q!r}")
    out = []
    known = held(cfg) if cfg.get("board") else None
    for pid, p in seen.items():
        if known and p.get("atsJobId"):   # a front end's listing names the requisition: a held posting is not read again
            o = known.take(p.get("name"), external_id=p["atsJobId"])
            if o:
                out.append(o)
                continue
        if api == "pcsx":
            r = get(f"https://{host}/api/pcsx/position_details?position_id={pid}&domain={domain}&hl=en")
            d = r.json().get("data", {}) if r.status_code == 200 else {}
        else:
            r = get(f"https://{host}/api/apply/v2/jobs/{pid}?domain={domain}")
            d = r.json() if r.status_code == 200 else {}
        desc = d.get("jobDescription") or d.get("job_description") or ""
        if not desc:
            continue
        locs = d.get("locations") or p.get("locations") or []
        url = f"https://{host}{p.get('positionUrl')}" if p.get("positionUrl") else f"https://{host}/careers/job/{pid}"
        rid = d.get("displayJobId") or pid
        if cfg.get("board"):
            # the front end of a Workday board (pipeline.scrape.read_front): the posting is the board's requisition,
            # which Eightfold names atsJobId (Micron JR115863, Bristol-Myers Squibb R1608468); its position id and
            # display id are its own. The job's board URL when the detail links to it (BMS's apply link,
            # positionUserActions.applyAction.applyUrl), else the Eightfold page; read_front keeps a stored posting's
            # board URL.
            from .workday import board_job
            rid = d.get("atsJobId") or p.get("atsJobId")
            if not rid:
                continue
            apply = ((d.get("positionUserActions") or {}).get("applyAction") or {}).get("applyUrl") or ""
            on_board = board_job(apply, cfg["board"]) if isinstance(apply, str) else None
            url = on_board[0] if on_board else url
        out.append(job(company, d.get("name") or p.get("name"), url, strip_html(desc), location="; ".join(locs[:3]),
                       posted=d.get("postedTs") or p.get("postedTs"), external_id=rid,
                       extra={"department": d.get("department") or p.get("department")}))
        time.sleep(0.2)
    return out


def still_open(company, cfg, posting):
    """Ask the detail API the fetch uses about the position id in the posting's URL (/careers/job/<id>; external_id is
    the display id). pcsx boards: True when position_details answers with the position, False on its JSON 404
    "Position not found". The older apply API answers 200 with the full record for positions that left the search, so
    there a 200 is None and only its JSON 404 ("Job with ID ... not found") is False. None: anything else (a wrong
    domain gives an HTML 404)."""
    m = re.search(r"/careers/job/(\d+)", posting.get("url") or "")
    if not m or not cfg.get("host") or not cfg.get("domain"):
        return None
    pid, host, domain = m.group(1), cfg["host"], cfg["domain"]
    pcsx = cfg.get("api", "pcsx") == "pcsx"
    if pcsx:
        r = get(f"https://{host}/api/pcsx/position_details?position_id={pid}&domain={domain}&hl=en")
    else:
        r = get(f"https://{host}/api/apply/v2/jobs/{pid}?domain={domain}")
    try:
        body = r.json()
    except ValueError:
        return None
    if not isinstance(body, dict):
        return None
    if r.status_code == 404:
        msg = (body.get("error") or {}).get("message") if pcsx else body.get("message")
        return False if isinstance(msg, str) and "not found" in msg.lower() else None
    if pcsx and r.status_code == 200:
        d = body.get("data") or {}
        return True if isinstance(d, dict) and str(d.get("id")) == pid else None
    return None
