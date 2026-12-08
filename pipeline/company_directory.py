"""The company directory: the real companies a company box can suggest, with or without postings.

    .venv/bin/python -m pipeline.company_directory read sec                 # the SEC's filer list, sizes and records (SEC_USER_AGENT)
    .venv/bin/python -m pipeline.company_directory read a16z                # one venture firm's portfolio page
    .venv/bin/python -m pipeline.company_directory read all                 # every source whose record says fetch "script"
    .venv/bin/python -m pipeline.company_directory import sequoia FILE      # a list read by hand: [{name, website?}]
    .venv/bin/python -m pipeline.company_directory publish                  # registry + MBA employers -> web/data/companies.json

Sources. Every source has a record in `directory_sources` of data/raw/build_sources.json (the form of `sources`, plus
`fetch`: script, hand or not_usable). A reader refuses to run until its record has `date_read`, `terms_note` and
`fetch` filled and `fetch` is "script"; `import` wants "hand". The SEC reader also wants SEC_USER_AGENT (a name and a
contact address, never written in code) and sends at most two requests a second; a portfolio page is one request
every two seconds under a User-Agent that names the project. Raw answers are cached under
data/experiments/company_directory/cache/<date>/, so a rerun on the same day fetches nothing; but a source's raw file
takes one read a day (a date at or before its last read is refused), so a same-day rerun of a finished read stops.

Raw records: data/raw/directory/<source_id>.json, {source, reads: [{date, status, n}], companies: [...]}. Nothing is
deleted from them. A company missing from two ok reads in a row is `active: false`; one that comes back is active
again with `missed` 0. A read that returns under FAIL_SHARE of the largest of the last three ok reads (or nothing) is
recorded as "failed" and changes no company; so is a fetch that was refused or a page the parser no longer reads. The SEC list: a company enters at rank ENTER_RANK or better and counts as gone only
below KEEP_RANK or when it left the filer list.

Ranking the SEC's companies (owner, 2026-12-07): by public float (dei:EntityPublicFloat, the 10-K cover) from the
frames API's instant frames of the latest full year; a filer with no float figure (a 20-F or 40-F filer among them,
flagged `foreign`) takes the slot its revenue rank gives it (us-gaap Revenues, then
RevenueFromContractWithCustomerExcludingAssessedTax, then ifrs-full Revenue, all in USD). The frames serve no
ifrs-full figures, so a listed company with neither figure whose own record shows a 20-F or 40-F gets its revenue
from its companyfacts (the latest full fiscal year, converted with pipeline/fx_approx.json; owner, 2026-12-08).
Blank checks, trusts and funds (EXCLUDED_SIC) and filers with no annual report are dropped when their record is read.

`pipeline.merge_registry` adds the directory's companies to data/registry.json (`attach`); `publish` writes the
browser's file from the registry and the MBA employer lists. Names are matched by `key` (plan section 4): lower
case, "&" as "and", punctuation and a leading "the" dropped, trailing legal words removed; a website domain on both
sides that differs keeps two names apart. What the browser compares is `web_norm`. Hand files:
pipeline/company_aliases.json (brand and short names), pipeline/company_merges.json (key collisions settled),
pipeline/sic_sectors.json (SIC ranges to the site's sectors). The check is evals/run_directory.py.
"""
import argparse
import collections
import datetime
import glob
import json
import os
import re
import sys
import time
import unicodedata
from urllib.parse import urlparse

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pipeline import log  # noqa: E402

logger = log.get(__name__)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
DIRECTORY = os.path.join(RAW, "directory")
SOURCES = os.path.join(RAW, "build_sources.json")
CACHE = os.path.join(ROOT, "data", "experiments", "company_directory", "cache")
REGISTRY = os.path.join(ROOT, "data", "registry.json")
JOBS_OPEN = os.path.join(ROOT, "web", "data", "jobs_open.json")
OUT = os.path.join(ROOT, "web", "data", "companies.json")
ALIASES = os.path.join(ROOT, "pipeline", "company_aliases.json")
MERGES = os.path.join(ROOT, "pipeline", "company_merges.json")
SIC_SECTORS = os.path.join(ROOT, "pipeline", "sic_sectors.json")
SECTORS = os.path.join(ROOT, "pipeline", "sectors.json")

FAIL_SHARE = 0.7      # a read under this share of the last ok read's count is a failed read
MISSES = 2            # consecutive ok reads a company is absent from before it is inactive
ENTER_RANK = 2000     # the SEC list: a company enters at this rank or better ...
KEEP_RANK = 2300      # ... and is absent only below this one
SEC_PAUSE = 0.5       # at most two requests a second (the SEC's fair-access policy allows ten)
PAGE_PAUSE = 2.0      # a portfolio page: one request every two seconds
BACKOFF = 600         # after a 403 or 429 from the SEC: ten minutes (its rate limit lifts after ten minutes under the threshold)
SEC_SOURCES = ("sec_company_tickers_exchange", "sec_xbrl_frames", "sec_submissions")
SEC_RAW = "sec_company_tickers_exchange"   # the raw file of the SEC list is named after its universe
TICKERS_URL = "https://www.sec.gov/files/company_tickers_exchange.json"
FRAMES_URL = "https://data.sec.gov/api/xbrl/frames/{taxonomy}/{tag}/{unit}/{period}.json"
FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json"
SUBMISSIONS_URL = "https://data.sec.gov/submissions/CIK{cik:010d}.json"
EXCHANGES = {"nyse": "NYSE", "nasdaq": "Nasdaq", "nyse american": "NYSE American", "nyse mkt": "NYSE American", "cboe": "CBOE"}
REVENUE_TAGS = (("us-gaap", "Revenues"), ("us-gaap", "RevenueFromContractWithCustomerExcludingAssessedTax"), ("ifrs-full", "Revenue"),
                ("ifrs-full", "RevenueFromContractsWithCustomers"))
FOREIGN_REVENUE_TAGS = (("ifrs-full", "Revenue"), ("ifrs-full", "RevenueFromContractsWithCustomers"), ("us-gaap", "Revenues"))
FX = os.path.join(ROOT, "pipeline", "fx_approx.json")
NAMES = os.path.join(ROOT, "pipeline", "company_names.json")
WEBSITES = os.path.join(ROOT, "pipeline", "company_websites.json")
SET_ASIDE = os.path.join(ROOT, "pipeline", "sec_set_aside.json")
# 6770 blank checks (SPAC shells); 6221 commodity trusts; 6722 open-end funds; 6726 unit trusts and closed-end funds
EXCLUDED_SIC = {6770, 6221, 6722, 6726}
FOREIGN_FORMS = {"20-F", "20-F/A", "40-F", "40-F/A"}
FUNDS = ("a16z", "sequoia", "accel", "benchmark", "founders_fund", "general_catalyst", "index", "lightspeed", "kleiner", "khosla")
FETCH_KINDS = ("script", "hand", "not_usable")
PAGE_UA = "GradBuddy company directory (gradbuddy.dev); one page every two seconds"
COMPANY_FIELDS = ("name", "website", "cik", "tickers", "exchange", "sic", "sic_description", "former_names", "rank",
                  "rank_by", "foreign", "first_seen", "last_seen", "missed", "active")
KINDS = ("public", "venture-backed", "other")
# the published sources of entries that were in the registry before the directory
LEGACY_SOURCES = {"fortune": "fortune500_2026", "startup": "fund_portfolio_legacy", "mba": "mba_employers"}
# hosts that serve many companies' pages: a website there names no company
SHARED_HOSTS = {"linkedin.com", "medium.com", "github.com", "github.io", "notion.site", "linktr.ee", "twitter.com", "x.com",
                "facebook.com", "instagram.com", "crunchbase.com", "angel.co", "wellfound.com", "substack.com",
                "webflow.io", "wixsite.com", "squarespace.com", "vercel.app", "herokuapp.com", "carrd.co", "sites.google.com"}
MBA_SECTOR = {  # an MBA employer's category -> the site's sector
    "Real estate": "Financials", "Investment banking": "Financials", "Private equity": "Financials", "Asset management": "Financials",
    "Venture capital": "Financials", "Commercial and corporate banking": "Financials", "Consumer goods": "Consumer Goods & Food",
    "Consulting and advisory": "Wholesale & Business Services", "Strategy consulting": "Wholesale & Business Services",
    "Big Four and accounting": "Wholesale & Business Services",
}


# ---------------------------------------------------------------- names

LEGAL = {"inc", "incorporated", "corp", "corporation", "co", "company", "companies", "com", "ltd", "limited", "plc", "llc",
         "lp", "llp", "holdings", "holding", "group", "nv", "sa", "ag"}
STATE_MARK = re.compile(r"\s*[/\\]\s*[A-Za-z]{2,4}\s*[/\\]?\s*$")   # the SEC's "/DE/", "/NEW", "\MD\"


ABBREV = {"intl": "international"}   # the Fortune list's "Expeditors Intl. of Washington"


def _words(name):
    s = unicodedata.normalize("NFKD", name or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    while STATE_MARK.search(s):
        s = STATE_MARK.sub("", s)
    s = re.sub(r"[’'`]", "", s.lower())
    s = s.replace("&", " and ").replace("+", " and ").replace(".", "")
    return [ABBREV.get(w, w) for w in re.sub(r"[^a-z0-9]+", " ", s).split()]


def key_words(name):
    """The words of a name's key: a leading "the" dropped, then trailing legal words (inc, corp, com, companies,
    group, holdings, ...) and a dangling "and" removed while a word is left: "Amazon Com Inc" -> amazon,
    "Lowes Companies Inc" -> lowes, "JPMorgan Chase & Co" -> jpmorgan chase."""
    w = _words(name)
    if len(w) > 1 and w[0] == "the":
        w = w[1:]
    while len(w) > 1 and (w[-1] in LEGAL or w[-1] == "and"):
        w = w[:-1]
    return w


def key(name):
    """The name a match compares: lower case, accents and punctuation gone, "&" as "and", the words of key_words joined."""
    return "".join(key_words(name))


def rotated_keys(name):
    """The SEC's inverted personal-name style, for matching an existing entry only, never for display: the first word
    moved to the end ("SCHWAB CHARLES CORP" -> charlesschwab) or after the initials that follow it ("HUNT J B TRANSPORT
    SERVICES" -> jbhunttransportservices). Empty for a one-word name."""
    w = key_words(name)
    if len(w) < 2:
        return []
    out = ["".join(w[1:] + w[:1])]
    i = 1
    while i < len(w) and len(w[i]) == 1:
        i += 1
    if 1 < i < len(w):
        out.append("".join(w[1:i] + w[:1] + w[i:]))
    return out


def rotated_key(name):
    r = rotated_keys(name)
    return r[0] if r else None


# the browser's normalisation and match (web/companies.js: norm, bare, LEGAL, SQUASH_MIN), mirrored exactly
WEB_LEGAL = ("inc", "incorporated", "corp", "corporation", "co", "company", "companies", "ltd", "limited", "llc", "plc", "lp", "llp")
SQUASH_MIN = 4
WEB_MAX = 8


def web_norm(s):
    """norm: NFD, combining marks off, lower case; "&" and "+" the word "and"; "." and apostrophes (' and the curly ’)
    deleted; any other run that is not a letter or a digit one space; trimmed."""
    s = unicodedata.normalize("NFD", "" if s is None else str(s))
    s = "".join(c for c in s if not unicodedata.category(c).startswith("M")).lower()
    s = re.sub(r"[&+]", " and ", s)
    s = re.sub(r"[.'\u2019]", "", s)
    return re.sub(r"[^\w]+|_+", " ", s).strip()


def web_bare(n):
    """bare: a normalised name without a leading "the" and without trailing complete legal words, repeatedly, each with
    an "and" just before it, while something is left ("eli lilly and company" -> "eli lilly")."""
    w = [x for x in (n or "").split(" ") if x]
    if len(w) > 1 and w[0] == "the":
        w = w[1:]
    while len(w) > 1 and w[-1] in WEB_LEGAL:
        w = w[:-1]
        if len(w) > 1 and w[-1] == "and":
            w = w[:-1]
    return " ".join(w)


def web_strip(s):
    return web_bare(web_norm(s))


def web_forms(s):
    n = web_norm(s)
    if not n:
        return []
    b = web_bare(n)
    return [n, b] if b and b != n else [n]


def redundant(other, name):
    """An other name the browser finds from the company's name alone: norm or bare of it equals norm or bare of the name."""
    return bool(set(web_forms(other)) & set(web_forms(name)))


def web_index(rows):
    """The published rows as web/companies.js indexes them."""
    out = []
    for r in rows:
        out.append({"name": r[0], "postings": r[6] == 1, "fName": web_forms(r[0]), "fOthers": [f for o in r[1] for f in web_forms(o)],
                    "nTickers": [t for t in (web_norm(x) for x in r[2]) if t]})
    return out


def _rank(r, qs):
    best = -1
    for q in qs:
        if q in r["fName"]:
            return 0
        if q in r["fOthers"]:
            best = 1
            break
        if best < 0 and q in r["nTickers"]:
            best = 2
            break
    if best >= 0:
        return best
    for q in qs:
        word, start, sq = " " + q + " ", " " + q, q.replace(" ", "")
        k = -1
        for f in r["fName"]:
            p = " " + f + " "
            m = 0 if word in p else 1 if p.startswith(start) else 2 if start in p else -1
            if m >= 0 and (k < 0 or m < k):
                k = m
        if k < 0:
            for f in r["fOthers"]:
                p = " " + f + " "
                m = 3 if word in p else 4 if start in p else -1
                if m >= 0 and (k < 0 or m < k):
                    k = m
        if k < 0 and len(sq) >= SQUASH_MIN:
            if any(f.replace(" ", "").startswith(sq) for f in r["fName"]) or any(f.replace(" ", "").startswith(sq) for f in r["fOthers"]):
                k = 5
        if k >= 0 and (best < 0 or 3 + k < best):
            best = 3 + k
    return best


def web_search(index, text, limit=WEB_MAX):
    """search(): at most eight names, in the browser's order (whole matches first, postings first in each group)."""
    q = web_norm(text)
    if not q:
        return []
    b = web_bare(q)
    qs = [q, b] if b != q else [q]
    buckets = [[] for _ in range(2 * 3 + 2 * 6)]
    for r in index:
        k = _rank(r, qs)
        if k < 0:
            continue
        has = r["postings"]
        i = ((0 if has else 3) + k) if k < 3 else (6 + (0 if has else 6) + (k - 3))
        if len(buckets[i]) < limit:
            buckets[i].append(r["name"])
    return [n for bk in buckets for n in bk][:limit]


def strip_suffix(name):
    """The name without its SEC state mark and one trailing legal word, as a person would write it:
    "Goldman Sachs Group, Inc." -> "Goldman Sachs Group", "JPMORGAN CHASE & CO" -> "JPMORGAN CHASE"."""
    s = (name or "").strip()
    while STATE_MARK.search(s):
        s = STATE_MARK.sub("", s).strip()
    toks = s.split()
    if len(toks) > 1 and re.sub(r"[^a-z]", "", toks[-1].lower()) in LEGAL:
        toks = toks[:-1]
    while len(toks) > 1 and toks[-1].strip(",") in ("&", "and", ""):
        toks = toks[:-1]
    return " ".join(toks).rstrip(",").strip()


# legal forms a fund page leaves on a name ("CodeSignal, Inc.", "Warbler Labs, Incorporated"): taken off for display.
# Not "company", "group" or "holdings": "The Boring Company" is the name.
DISPLAY_LEGAL = {"inc", "incorporated", "corp", "corporation", "ltd", "limited", "llc", "plc", "lp", "llp", "gmbh", "sa", "ag", "nv", "bv", "pbc"}


def page_name(name):
    """A fund page's name as the directory shows it: entities decoded, a trailing legal form and its punctuation off."""
    import html as _html
    s = re.sub(r"\s+", " ", _html.unescape(name or "")).strip()
    while True:
        m = re.match(r"^(.*?\S)(,?)\s+([A-Za-z.]+)\.?$", s)
        word = re.sub(r"[^a-z]", "", m.group(3).lower()) if m else ""
        # after a comma any legal form goes; without one only the forms that are never part of a name ("News Corp")
        if not m or word not in DISPLAY_LEGAL or (not m.group(2) and word not in ("inc", "incorporated", "llc", "gmbh")):
            break
        s = m.group(1)
    return s.rstrip(" ,;")


ACRONYMS = {"IBM", "AMD", "AES", "AIG", "UPS", "EOG", "USA", "US", "UBS", "BNY", "AMC", "IAC", "ADT", "AMN", "ABM", "API", "AI",
            "IT", "TE", "HP", "GE", "GM", "BP", "NOV", "ON", "UFP", "WEX", "EVI", "IDT", "ICU", "IPG", "LKQ", "NCR", "NOW", "RPM",
            "SEI", "SM", "TPG", "UGI", "UMB", "VF", "WD", "AGCO", "EPAM", "AECOM", "IQVIA", "ASML", "SAP", "AB", "TJX", "CVS",
            "ADP", "AMETEK", "CBRE", "CDW", "CSX", "DTE", "EQT", "FMC", "HCA", "KLA", "NRG", "PPG", "PPL", "PTC", "RTX", "SBA",
            "TD", "UDR", "WEC", "AON", "MSCI", "NVR", "PG&E", "S&P", "AT&T", "LPL", "DXC", "ICF", "MKS", "TTM", "MDU", "OGE",
            "CME", "ITT", "ATI", "AAR", "AZZ", "HNI", "RLI", "RXO", "VSE", "QXO", "NIO", "AAON", "AGNT", "DNOW", "ESAB", "GATX",
            "HUYA", "IDEX", "IMAX", "IREN", "ORIX", "XPEL", "HEICO", "STERIS", "ICON", "IDEXX", "VICI", "GRAIL", "CRH", "MPLX",
            "SLB", "SLM", "FNB", "CTS", "BXP", "RH", "UWM", "EPR", "NNN", "CNO", "CNX", "OUTFRONT", "USANA", "NCR", "BRP"}
# a short word that is a word, not an acronym: cased ("BOX INC" is Box)
COMMON = {"BOX", "SEA", "OIL", "GAS", "AIR", "NEW", "ONE", "SUN", "BIG", "RED", "CAR", "LAB", "MAX", "TWO", "TEN", "ART", "BIO",
          "WEB", "NET", "PAY", "BAY", "KEY", "FOX", "OAK", "ICE", "JET", "AGE", "ACE", "ALL", "OLD", "HUB", "SKY", "POP", "TOP",
          "OWL", "PET", "CAT", "DOG", "BEE", "ARC", "AXE", "EGO", "EYE", "FUN", "GEM", "HOT", "INK", "LUX", "MOM", "OWN", "RAY", "ROW"}
SEC_DISPLAY_LEGAL = {"inc", "incorporated", "corp", "corporation", "co", "company", "ltd", "limited", "plc", "llc", "lp", "nv", "sa",
                     "ag", "se", "public"}


def sec_strip(name):
    """An SEC name without its state mark and its trailing legal forms, repeatedly ("CRH PUBLIC LTD CO" -> "CRH",
    "DONALDSON Co INC" -> "DONALDSON", "Eaton Corp plc" -> "Eaton"); "group" and "holdings" stay."""
    s = (name or "").strip()
    while STATE_MARK.search(s):
        s = STATE_MARK.sub("", s).strip()
    toks = s.split()
    while len(toks) > 1 and (re.sub(r"[^a-z]", "", toks[-1].lower()) in SEC_DISPLAY_LEGAL or toks[-1].strip(",") in ("&", "and", "")):
        toks = toks[:-1]
    return " ".join(toks).rstrip(",").strip()


SMALL = {"OF", "AND", "THE", "FOR", "DE", "DEL", "LA", "IN", "ON", "AT", "&"}
_hand_names = None


def hand_names():
    global _hand_names
    if _hand_names is None:
        _hand_names = {k: v for k, v in load_hand(NAMES, {}).items() if not k.startswith("_")}
    return _hand_names


def display_name(name, cik=None, hand=None):
    """A legal name as the directory shows it: pipeline/company_names.json first (by CIK, then by the SEC's name);
    else the name without its suffix, as the SEC writes it when that is mixed case; an all-capitals name is cased word
    by word: an acronym (ACRONYMS, a word with "&" or digits, three letters or fewer unless a COMMON word, four letters or
    fewer with no vowel) stays in capitals, a small word (of, and, the) is lower case after the first word, a "MC" word is
    "Mc...", every other word is capitalised. Camel-case brands (MercadoLibre) are in company_names.json."""
    hand = hand_names() if hand is None else hand
    for k in (str(cik) if cik else None, name):
        if k and k in hand:
            return hand[k]
    s = sec_strip(name)
    if s != s.upper():
        return s
    out = []
    for i, w in enumerate(s.split()):
        letters = re.sub(r"[^A-Za-z]", "", w)
        bare = w.strip(",.")
        if bare in ACRONYMS or "&" in w or re.search(r"\d", w) or (len(letters) <= 4 and not re.search(r"[AEIOUY]", letters)) \
                or (len(letters) <= 3 and bare not in COMMON and bare not in SMALL):
            out.append(w)
        elif i and bare in SMALL:
            out.append(w.lower())
        elif re.match(r"^MC[A-Z]{2,}", w):
            out.append("Mc" + w[2:3] + w[3:].lower())
        else:
            out.append("-".join(p[:1].upper() + p[1:].lower() for p in w.split("-")))
    return " ".join(out)


def domain(url):
    """The registered domain of a website ("https://www.block.xyz/about" -> "block.xyz"), or None."""
    if not url:
        return None
    u = url if "//" in url else "//" + url
    host = (urlparse(u).hostname or "").lower()
    host = host[4:] if host.startswith("www.") else host
    parts = [p for p in host.split(".") if p]
    if len(parts) < 2:
        return None
    n = 3 if len(parts) >= 3 and len(parts[-1]) == 2 and parts[-2] in ("co", "com", "org", "net", "ac") else 2
    d = ".".join(parts[-n:])
    return None if d in SHARED_HOSTS or host in SHARED_HOSTS else d


# ---------------------------------------------------------------- source records

def load_sources(path=None):
    with open(path or SOURCES) as f:
        return {s["id"]: s for s in json.load(f).get("directory_sources", [])}


def not_ready(rec, fetch):
    """Why a reader may not read this source (None when it may): the record is missing, a field is empty, or the
    record says the source is read another way."""
    if rec is None:
        return "no record in directory_sources of data/raw/build_sources.json"
    empty = [k for k in ("date_read", "terms_note", "fetch") if rec.get(k) in (None, "")]
    if empty:
        return f"record {rec['id']}: {', '.join(empty)} not filled (read the terms and robots rules first)"
    if rec["fetch"] not in FETCH_KINDS:
        return f"record {rec['id']}: fetch is {rec['fetch']!r}, not one of {FETCH_KINDS}"
    if rec["fetch"] != fetch:
        return f"record {rec['id']}: fetch is {rec['fetch']!r}, this command needs {fetch!r}"
    return None


# ---------------------------------------------------------------- raw records and their bookkeeping

def raw_path(source_id):
    return os.path.join(DIRECTORY, f"{source_id}.json")


def load_raw(source_id, folder=None):
    p = os.path.join(folder, f"{source_id}.json") if folder else raw_path(source_id)
    if os.path.exists(p):
        with open(p) as f:
            return json.load(f)
    return {"source": source_id, "reads": [], "companies": []}


def save_raw(doc, folder=None):
    folder = folder or DIRECTORY
    os.makedirs(folder, exist_ok=True)
    doc = {"source": doc["source"], "reads": doc["reads"],
           "companies": [{k: c[k] for k in COMPANY_FIELDS if k in c} for c in doc["companies"]]}
    with open(os.path.join(folder, f"{doc['source']}.json"), "w") as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
        f.write("\n")


def fund_ident(c):
    return key(c["name"])


def sec_ident(c):
    return int(c["cik"])


def check_date(doc, date):
    """A read is dated after the last one. The one exception (2026-12-08): the day of a failed last read may be read
    again, since a failed read changed no company (a network error at company 1,239 of 1,486 must not cost a day)."""
    last = doc["reads"][-1] if doc["reads"] else None
    if last and last["status"] == "failed" and date == last["date"] == max(r["date"] for r in doc["reads"]):
        return
    if doc["reads"] and date <= max(r["date"] for r in doc["reads"]):
        raise ValueError(f"{doc['source']}: a read on {date} is not after the last read ({max(r['date'] for r in doc['reads'])})")


def record_failed(doc, date, folder=None):
    """A read that was attempted and came to nothing (a refused or changed page, a network error): recorded, no company
    changed. Nothing is recorded when the date is not after the last read."""
    try:
        check_date(doc, date)
    except ValueError:
        return
    if doc["reads"] and doc["reads"][-1] == {"date": date, "status": "failed", "n": 0}:
        return   # a retry of a failed day that failed again: one record
    doc["reads"].append({"date": date, "status": "failed", "n": 0})
    save_raw(doc, folder)


def apply_read(doc, date, found, ident, pruned=True):
    """Record one read of a source in its raw document (in place). `found`: the companies the read returned (dicts
    with `name` and the source's fields); `ident`: what identifies a company across reads (the CIK, the name's key).
    Returns the read's status. A failed read (under FAIL_SHARE of the largest of the last three ok reads, or nothing)
    changes no company. A date at or before the last read's date, of any status, is refused (ValueError): a second
    read the same day would count a miss twice. `pruned` False (a source read once by hand, never refreshed by rule):
    a company absent from the read keeps its state; no miss is counted."""
    check_date(doc, date)
    recent = [r["n"] for r in doc["reads"] if r["status"] == "ok"][-3:]
    uniq = {}
    for c in found:
        uniq.setdefault(ident(c), c)
    n = len(uniq)
    if n == 0 or (recent and n < FAIL_SHARE * max(recent)):
        doc["reads"].append({"date": date, "status": "failed", "n": n})
        return "failed"
    doc["reads"].append({"date": date, "status": "ok", "n": n})
    held = {ident(c): c for c in doc["companies"]}
    for k, f in uniq.items():
        c = held.get(k)
        if c is None:
            c = {"name": f["name"], "first_seen": date}
            doc["companies"].append(c)
            held[k] = c
        for field in COMPANY_FIELDS:
            if field in ("first_seen", "last_seen", "missed", "active"):
                continue
            if f.get(field) not in (None, "", []):
                c[field] = f[field]
        c.update(last_seen=date, missed=0, active=True)
    for k, c in held.items():
        if k not in uniq and pruned:   # a source read once by hand (pruned: false) never counts a miss
            c["missed"] = c.get("missed", 0) + 1
            if c["missed"] >= MISSES:
                c["active"] = False
    return "ok"


# ---------------------------------------------------------------- fetching

RETRIES, RETRY_WAIT = 3, 20   # a transient fetch error: three more tries, 20, 40 and 60 seconds apart


class Fetcher:
    """GET with a declared User-Agent, a pause between requests and a day's cache: a cached answer is never fetched
    again, a 404 included (kept as an empty .404 marker). With `backoff` (the SEC), a 403 or 429 stops the run for
    BACKOFF seconds and the rest goes at one request a second; a second refusal raises. Without it a refusal raises at
    once: a site that refuses the declared agent is not asked again under another."""

    def __init__(self, user_agent, pause, cache_dir, backoff=False):
        self.ua, self.pause, self.cache_dir, self.last, self.requests = user_agent, pause, cache_dir, 0.0, 0
        self.backoff, self.refused = backoff, 0

    def _path(self, url, ext):
        return os.path.join(self.cache_dir, re.sub(r"[^A-Za-z0-9._-]+", "_", url.split("//", 1)[-1])[:180] + ext)

    def get(self, url, ext=".json"):
        p = self._path(url, ext)
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                return f.read()
        if os.path.exists(p + ".404"):
            return None
        import requests
        tries = 0
        while True:
            wait = self.pause - (time.time() - self.last)
            if wait > 0:
                time.sleep(wait)
            self.last = time.time()
            self.requests += 1
            try:
                r = requests.get(url, headers={"User-Agent": self.ua, "Accept-Encoding": "gzip, deflate"}, timeout=60)
                transient = r.status_code >= 500
            except (requests.ConnectionError, requests.Timeout) as e:
                r, transient = e, True
            if transient and tries < RETRIES:   # a dropped connection or a 5xx: wait and ask again, RETRIES times
                tries += 1
                logger.warning("%s: %s; try %d of %d in %d s", url, getattr(r, "status_code", type(r).__name__), tries, RETRIES, RETRY_WAIT * tries)
                time.sleep(RETRY_WAIT * tries)
                continue
            if isinstance(r, Exception):
                raise r
            if r.status_code in (403, 429) and self.backoff and not self.refused:
                self.refused += 1
                logger.warning("%s answered %d: waiting %d s, then one request a second", url, r.status_code, BACKOFF)
                time.sleep(BACKOFF)
                self.pause = max(self.pause, 1.0)
                continue
            break
        os.makedirs(self.cache_dir, exist_ok=True)
        if r.status_code == 404:
            open(p + ".404", "w").close()
            return None
        if r.status_code in (403, 429):
            raise RuntimeError(f"{url} refused the declared User-Agent ({r.status_code})")
        r.raise_for_status()
        with open(p, "w", encoding="utf-8") as f:
            f.write(r.text)
        return r.text

    def get_json(self, url):
        t = self.get(url, ".json")
        return None if t is None else json.loads(t)


# ---------------------------------------------------------------- the SEC: parsers (pure) and the reader

def parse_tickers_exchange(payload):
    """company_tickers_exchange.json ({fields: [cik, name, ticker, exchange], data: [[...], ...]}) -> {cik: {name,
    tickers, exchange}} for companies listed on NYSE, Nasdaq, NYSE American or CBOE; one company per CIK, its tickers
    in file order (the first is the main one)."""
    idx = {f: i for i, f in enumerate(payload["fields"])}
    out = {}
    for row in payload["data"]:
        ex = EXCHANGES.get(str(row[idx["exchange"]] or "").strip().lower())
        if ex is None:
            continue
        cik = int(row[idx["cik"]])
        c = out.setdefault(cik, {"cik": cik, "name": row[idx["name"]], "tickers": [], "exchange": ex})
        t = row[idx["ticker"]]
        if t and t not in c["tickers"]:
            c["tickers"].append(t)
    return out


def parse_frame(payload):
    """A frames answer ({taxonomy, tag, ccp, data: [{cik, end, val, ...}]}) -> {cik: (end, val)}."""
    out = {}
    for d in (payload or {}).get("data", []):
        out[int(d["cik"])] = (d.get("end") or "", d["val"])
    return out


def latest(frames):
    """Several parsed frames -> {cik: val}, the value with the latest `end` for each company."""
    best = {}
    for fr in frames:
        for cik, (end, val) in fr.items():
            if cik not in best or end > best[cik][0]:
                best[cik] = (end, val)
    return {cik: v for cik, (_, v) in best.items()}


def parse_companyfacts_float(payload):
    """The fallback when frames does not serve dei: a company's companyfacts -> its latest EntityPublicFloat in USD."""
    units = (((payload or {}).get("facts", {}).get("dei", {}).get("EntityPublicFloat") or {}).get("units") or {}).get("USD") or []
    vals = [(u.get("end") or "", u.get("filed") or "", u["val"]) for u in units if u.get("val") is not None]
    return max(vals)[2] if vals else None


def parse_submission(payload):
    """data.sec.gov/submissions/CIK##########.json -> the fields the directory keeps."""
    recent = (payload.get("filings") or {}).get("recent") or {}
    forms = set(recent.get("form") or [])
    sic = payload.get("sic")
    return {
        "cik": int(payload["cik"]), "name": payload.get("name"), "entity_type": payload.get("entityType"),
        "sic": int(sic) if str(sic or "").isdigit() else None, "sic_description": payload.get("sicDescription") or None,
        "tickers": [t for t in payload.get("tickers") or [] if t], "exchanges": payload.get("exchanges") or [],
        "former_names": [f["name"] for f in payload.get("formerNames") or [] if f.get("name")],
        "foreign": bool(forms & FOREIGN_FORMS) and not ({"10-K", "10-K/A"} & forms),
        "annual": bool(forms & (FOREIGN_FORMS | {"10-K", "10-K/A"})),
        "foreign_annual": bool(forms & FOREIGN_FORMS),
        "website": payload.get("website") or None,
    }


FACTS_REVENUE_TAGS = (("ifrs-full", "Revenue"), ("ifrs-full", "RevenueFromContractsWithCustomers"),
                      ("us-gaap", "Revenues"), ("us-gaap", "RevenueFromContractWithCustomerExcludingAssessedTax"))
# read only when none of the above gives a figure: a filer that tags its sales by kind (Sanofi) and the banks, whose
# interest income stands in for revenue (HSBC); for the rank only
FACTS_FALLBACK_TAGS = (("ifrs-full", "RevenueFromSaleOfGoods"), ("us-gaap", "RevenueFromContractWithCustomerIncludingAssessedTax"),
                       ("ifrs-full", "InterestRevenueCalculatedUsingEffectiveInterestMethod"), ("ifrs-full", "RevenueFromInterest"),
                       ("us-gaap", "InterestAndDividendIncomeOperating"))
ANNUAL_FORMS = FOREIGN_FORMS | {"10-K", "10-K/A"}


def parse_companyfacts_revenue(payload, fx, date, missing=None):
    """A foreign filer's own companyfacts -> (revenue in USD, currency, fiscal year end) of its latest full fiscal
    year, or None. Annual figures only (an annual report's fiscal-year fact covering 300 to 400 days, ending on or
    before `date` and in the 24 months before it); the latest end wins, then the tag order of FACTS_REVENUE_TAGS (IFRS
    Revenue first). A unit other than USD is converted with `fx` (pipeline/fx_approx.json, approximate, ranking only);
    a currency with no rate is added to `missing` (a set) and its figure is not used."""
    facts = (payload or {}).get("facts") or {}
    floor = (datetime.date.fromisoformat(date) - datetime.timedelta(days=730)).isoformat()
    best = None
    for tags in (FACTS_REVENUE_TAGS, FACTS_FALLBACK_TAGS):
        if best is not None:
            break
        for order, (taxonomy, tag) in enumerate(tags):
            units = ((facts.get(taxonomy) or {}).get(tag) or {}).get("units") or {}
            for unit, rows in units.items():
                rate = 1.0 if unit == "USD" else fx.get(unit)
                for r in rows:
                    start, end, val = r.get("start"), r.get("end"), r.get("val")
                    if not (start and end and val and val > 0) or r.get("form") not in ANNUAL_FORMS or r.get("fp") not in (None, "FY"):
                        continue
                    days = (datetime.date.fromisoformat(end) - datetime.date.fromisoformat(start)).days
                    if not 300 <= days <= 400 or not floor <= end <= date:
                        continue
                    if rate is None:
                        if missing is not None:
                            missing.add(unit)
                        continue
                    cand = (end, -order, r.get("filed") or "", val * rate, unit)
                    if best is None or cand[:3] > best[:3]:
                        best = cand
    return (best[3], best[4], best[0]) if best else None


def foreign_revenues(ciks, get_submission, get_facts, fx, date):
    """Revenue for the listed companies the frames gave no figure: the cheap test first (their submissions record:
    a 20-F or 40-F among the recent forms, and not excluded), then the companyfacts of those alone. A companyfacts
    404 is no figure, not a failure. Returns ({cik: USD}, {cik: currency}, counts) for the log."""
    out, cur, missing = {}, {}, set()
    counts = collections.Counter()
    for cik in sorted(ciks):
        sub = get_submission(cik)
        counts["submissions read"] += 1
        if not sub or not sub.get("foreign_annual") or excluded(sub):
            continue
        counts["foreign annual filers"] += 1
        facts = get_facts(cik)
        counts["companyfacts read"] += 1
        if facts is None:
            counts["no companyfacts (404)"] += 1
            continue
        r = parse_companyfacts_revenue(facts, fx, date, missing)
        if r:
            out[cik], cur[cik] = r[0], r[1]
        else:
            counts["no annual revenue"] += 1
    if missing:
        logger.warning("companyfacts revenue in currencies with no rate in pipeline/fx_approx.json (not used): %s",
                       ", ".join(sorted(missing)))
    counts["missing currencies"] = len(missing)
    return out, cur, counts


MAX_FLOAT = 5e12   # above the largest company's market value: a filing's scale error


def plausible_float(v, revenue, fortune):
    """Whether a filed public float can be a real one. XBRL filings carry scale errors (a float filed in dollars where
    the filer meant thousands: Cabot Corp's 2025 cover says $4.4 quadrillion). A float is set aside, and the company
    ranked by its revenue if it has one, when it is over MAX_FLOAT, over 1,000 times the revenue, $20B or more and over
    100 times the revenue, or $100B or more with no revenue to compare unless the company is on the Fortune 500 (the
    banks file no "Revenues")."""
    if v > MAX_FLOAT:
        return False
    if revenue:
        return not (v > 1000 * revenue or (v >= 2e10 and v > 100 * revenue))
    return v < 1e11 or fortune


def rank_companies(floats, revenues):
    """[(cik, rank_by)] in rank order. Companies with a public float are ordered by it; a company with none takes the
    slot its rank among all revenues gives it (owner, 2026-12-07). Neither figure: not ranked."""
    order = [c for c, _ in sorted(floats.items(), key=lambda kv: (-kv[1], kv[0]))]
    out = [(c, "float") for c in order]
    by_rev = [c for c, _ in sorted(revenues.items(), key=lambda kv: (-kv[1], kv[0]))]
    for pos, c in enumerate(by_rev):
        if c in floats:
            continue
        out.insert(min(pos, len(out)), (c, "revenue"))
    return out


def excluded(sub):
    """Why a filer is not a company the directory keeps (None when it is): a blank check, a trust or fund (by SIC), or a
    filer that is not an operating company and files no 10-K, 20-F or 40-F."""
    if sub.get("sic") in EXCLUDED_SIC:
        return f"SIC {sub['sic']}"
    # a foreign private issuer's record says "other" (Alibaba, ARM, MUFG): it stays when it files an annual report
    if sub.get("entity_type") and sub["entity_type"] != "operating" and not sub.get("annual"):
        return f"entity type {sub['entity_type']}, no annual report"
    return None


def select(ranked, submission, limit=KEEP_RANK):
    """Walk the ranked filers, read each one's record (`submission(cik)` -> parsed record or None) and keep the
    operating companies until `limit` are kept; ranks are recounted over the kept. Returns [(rank, rank_by, sub)]
    and the count dropped by reason."""
    kept, dropped = [], collections.Counter()
    for cik, by in ranked:
        if len(kept) >= limit:
            break
        sub = submission(cik)
        if sub is None:
            dropped["no record"] += 1
            continue
        why = excluded(sub)
        if why:
            dropped[why] += 1
            continue
        kept.append((len(kept) + 1, by, sub))
    return kept, dropped


def sec_present(kept, doc):
    """The hysteresis of the SEC list: the companies a read counts as present. A company enters at rank ENTER_RANK or
    better; one active in the raw file stays present down to KEEP_RANK."""
    active = {int(c["cik"]) for c in doc["companies"] if c.get("active")}
    return [(r, by, s) for r, by, s in kept if r <= ENTER_RANK or (s["cik"] in active and r <= KEEP_RANK)]


def sec_company(rank, by, sub, universe):
    u = universe.get(sub["cik"], {})
    legal = sub.get("name") or u.get("name")
    return {"name": legal, "cik": sub["cik"], "tickers": sub["tickers"] or u.get("tickers") or [], "exchange": u.get("exchange"),
            "sic": sub.get("sic"), "sic_description": sub.get("sic_description"), "former_names": sub.get("former_names") or [],
            "rank": rank, "rank_by": by, "foreign": bool(sub.get("foreign")), "website": sub.get("website")}


def frame_url(taxonomy, tag, period, unit="USD"):
    return FRAMES_URL.format(taxonomy=taxonomy, tag=tag, unit=unit, period=period)


def revenues_in_usd(get_frame, year, need, fx):
    """Revenue for the latest full year: USD frames first (REVENUE_TAGS in order), then, for the companies in `need`
    still without one, the frames in each other reporting currency, converted with the approximate rates of
    pipeline/fx_approx.json (for ranking only, never shown). `get_frame(taxonomy, tag, period, unit)` -> parsed frame.
    Returns ({cik: usd}, {cik: currency} for the converted ones)."""
    rev, converted = {}, {}
    for taxonomy, tag in REVENUE_TAGS:
        for cik, v in latest([get_frame(taxonomy, tag, f"CY{year}", "USD")]).items():
            rev.setdefault(cik, v)
    missing = set(need) - set(rev)
    for cur, rate in sorted(fx.items()):
        for taxonomy, tag in FOREIGN_REVENUE_TAGS:
            if not missing:
                return rev, converted
            for cik, v in latest([get_frame(taxonomy, tag, f"CY{year}", cur)]).items():
                if cik in missing and v and v > 0:
                    rev[cik] = v * rate
                    converted[cik] = cur
                    missing.discard(cik)
    return rev, converted


def read_sec(date, fetcher, folder=None, allow_facts=False):
    """One read of the SEC list into data/raw/directory/sec_company_tickers_exchange.json. When frames serves no
    EntityPublicFloat the read stops, unless `allow_facts` (about 6,000 companyfacts requests) was asked for. A fetch
    or parse error is recorded as a failed read."""
    doc = load_raw(SEC_RAW, folder)
    check_date(doc, date)
    try:
        return _read_sec(date, fetcher, folder, allow_facts)
    except SystemExit:
        raise
    except Exception as e:
        logger.warning("sec: %s: %s; recorded as a failed read", type(e).__name__, e)
        record_failed(load_raw(SEC_RAW, folder), date, folder)
        return "failed"


def _read_sec(date, fetcher, folder, allow_facts):
    universe = parse_tickers_exchange(fetcher.get_json(TICKERS_URL))
    logger.info("SEC filer list: %d exchange-listed companies", len(universe))
    year = int(date[:4]) - 1   # the latest full calendar year

    def get_frame(taxonomy, tag, period, unit="USD"):
        return parse_frame(fetcher.get_json(frame_url(taxonomy, tag, period, unit)))
    frames = [get_frame("dei", "EntityPublicFloat", f"CY{year}Q{q}I") for q in (1, 2, 3, 4)]
    if not any(frames):
        if not allow_facts:
            raise SystemExit(f"read sec: frames serves no dei EntityPublicFloat for {year}; the companyfacts fallback "
                             f"(one request per listed company) runs only with --facts")
        logger.warning("frames serves no dei EntityPublicFloat for %d: reading each company's companyfacts instead", year)
        floats = {}
        for cik in sorted(universe):
            v = parse_companyfacts_float(fetcher.get_json(FACTS_URL.format(cik=cik)))
            if v:
                floats[cik] = v
    else:
        floats = latest(frames)
    floats = {c: v for c, v in floats.items() if c in universe and v and v > 0}
    fx = load_hand(FX, {}).get("usd_per", {})
    revenues, converted = revenues_in_usd(get_frame, year, set(universe), fx)
    revenues = {c: v for c, v in revenues.items() if c in universe and v and v > 0}
    with open(os.path.join(RAW, "fortune500_2026.json")) as f:
        fortune = {key(r["company"]) for r in json.load(f)}
    aside = {int(k) for k in load_hand(SET_ASIDE, {}) if not k.startswith("_")}
    floats = {c: v for c, v in floats.items() if c not in aside}
    revenues = {c: v for c, v in revenues.items() if c not in aside}
    # the frames serve no ifrs-full figures: a foreign filer with neither figure gets its revenue from its own record
    need = [c for c in universe if c not in floats and c not in revenues and c not in aside]

    def get_submission(cik):
        p = fetcher.get_json(SUBMISSIONS_URL.format(cik=cik))
        return parse_submission(p) if p else None
    found, cur, counts = foreign_revenues(need, get_submission, lambda cik: fetcher.get_json(FACTS_URL.format(cik=cik)), fx, date)
    revenues.update(found)
    converted.update({c: u for c, u in cur.items() if u != "USD"})
    logger.info("foreign filers with no figure in the frames: %d listed companies checked; %s; %d ranked by their own "
                "revenue (%s)", len(need), dict(counts), len(found), ", ".join(sorted(collections.Counter(cur.values()))))
    bad = {c: v for c, v in floats.items() if not plausible_float(v, revenues.get(c), key(universe[c]["name"]) in fortune)}
    floats = {c: v for c, v in floats.items() if c not in bad}
    ranked = rank_companies(floats, revenues)
    logger.info("ranked: %d (%d by float, %d by revenue, %d of them converted from another currency); %d floats set aside "
                "as a filing's scale error (%s); %d listed companies have neither figure", len(ranked), len(floats),
                len(ranked) - len(floats), len([c for c in converted if c not in floats]), len(bad),
                ", ".join(universe[c]["name"] for c in sorted(bad, key=lambda c: -bad[c])[:8]), len(universe) - len(ranked))

    kept, dropped = select(ranked, get_submission)
    logger.info("kept %d operating companies; dropped %s", len(kept), dict(dropped))
    doc = load_raw(SEC_RAW, folder)
    present = sec_present(kept, doc)
    status = apply_read(doc, date, [sec_company(r, by, s, universe) for r, by, s in present], sec_ident)
    save_raw(doc, folder)
    logger.info("sec: read %s, %d present, %d SEC requests", status, len(present), fetcher.requests)
    return status


# ---------------------------------------------------------------- portfolio pages

EXIT_STAGES = {"m&a", "ipo", "spac", "dpo", "exit", "acquired"}


def parse_a16z(html, url):
    """a16z.com/portfolio: the list is a JSON array in `window.a16z_portfolio_companies`. A company whose stages name an
    exit (M&A, IPO, SPAC, DPO, EXIT) or that names an acquirer is an exit and is left out. Name and website only."""
    m = re.search(r"window\.a16z_portfolio_companies\s*=\s*", html)
    if not m:
        raise ValueError("a16z: no window.a16z_portfolio_companies in the page")
    rows, _ = json.JSONDecoder().raw_decode(html, m.end())
    out = []
    for r in rows:
        stages = {str(x).strip().lower() for x in (r.get("stages") or [])}
        if stages & EXIT_STAGES or (r.get("acquirer") or "").strip():
            continue
        name = unescape_html((r.get("title") or "").strip())
        if name:
            out.append({"name": name, "website": (r.get("web") or "").strip() or None})
    return out


def parse_index(html, url):
    """indexventures.com/companies: one <li class="... js-company"> per company, its name the link's text (a public
    company's ticker span removed). The page has no exit mark and no website, so every company is kept, by name."""
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(html, "html.parser")
    out = []
    for li in soup.select("li.js-company"):
        for t in li.select(".ticker-symbol"):   # "NASDAQ: DIBS" beside a public company's name
            t.decompose()
        a = li.find("a")
        name = a.get_text(" ", strip=True) if a else ""
        if name:
            out.append({"name": name})
    return out


def parse_khosla(html, url):
    """khoslaventures.com/portfolio: Webflow cards, the name in .back-company-title and the website the card's link. No
    exit mark: every card is kept (a card with a stock ticker is a public company; the SEC list decides its kind)."""
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(html, "html.parser")
    out = []
    for a in soup.select("a.company-card-wrapper"):
        t = a.select_one(".back-company-title")
        name = t.get_text(" ", strip=True) if t else ""
        href = (a.get("href") or "").strip()
        if name:
            out.append({"name": name, "website": href if href.startswith("http") else None})
    return out


def unescape_html(s):
    import html as _html
    return _html.unescape(s)


def _hand_only(fund_id):
    def parse(html, url):
        raise NotImplementedError(f"{fund_id} is read by hand (its record says fetch hand or not_usable); no parser")
    parse.__name__ = f"parse_{fund_id}"
    return parse


# One parser per firm: the page's HTML -> [{name, website?}], names and websites only (owner, 2026-12-07). The firms read
# by hand or not at all have none.
PARSERS = {f: _hand_only(f) for f in FUNDS}
PARSERS.update(a16z=parse_a16z, index=parse_index, khosla=parse_khosla)


def page_user_agent():
    contact = os.environ.get("DIRECTORY_CONTACT")
    return PAGE_UA + (f"; contact {contact}" if contact else "")


def read_fund(fund_id, date, rec, fetcher, folder=None):
    """One read of a firm's page. A page that refuses the declared User-Agent, or is gone, is a failed read."""
    doc = load_raw(rec["id"], folder)
    check_date(doc, date)
    try:
        html = fetcher.get(rec["url"], ".html")
        if not html:
            raise RuntimeError(f"{rec['url']} answered 404")
        found = PARSERS[fund_id](html, rec["url"])
    except NotImplementedError:
        raise
    except Exception as e:   # a refused or gone page, a network error, a page whose shape changed (the parser's ValueError)
        logger.warning("%s: %s: %s; recorded as a failed read", fund_id, type(e).__name__, e)
        record_failed(doc, date, folder)
        return "failed"
    status = apply_read(doc, date, found, fund_ident)
    save_raw(doc, folder)
    logger.info("%s: read %s, %d companies on the page", fund_id, status, len(found))
    return status


def read_hand_list(path):
    """A list read by hand: JSON, [{name, website?}]."""
    with open(path, encoding="utf-8") as f:
        rows = json.load(f)
    return [{"name": r["name"].strip(), "website": (r.get("website") or "").strip() or None} for r in rows if (r.get("name") or "").strip()]


def import_hand(fund_id, path, date, sources=None, folder=None):
    """A list read by hand (`read_hand_list`) for a source whose record says fetch "hand"."""
    sources = load_sources() if sources is None else sources
    rec = sources.get(f"fund_{fund_id}")
    why = not_ready(rec, "hand")
    if why:
        raise SystemExit(f"import {fund_id}: refused: {why}")
    found = read_hand_list(path)
    doc = load_raw(rec["id"], folder)
    status = apply_read(doc, date, found, fund_ident, pruned=rec.get("pruned", True))
    save_raw(doc, folder)
    logger.info("import %s: read %s, %d companies", fund_id, status, len(found))
    return status


def read(which, date, sources=None, folder=None, fetcher=None, allow_facts=False, redo=False):
    """`read sec`, `read <fund_id>`: refuse unless the source's record is filled and says fetch "script". `redo`
    (sec only): recompute the read of `date` from its cached answers plus whatever is missing, when every read the raw
    file holds is of that date (so starting it afresh loses nothing); otherwise refused."""
    sources = load_sources() if sources is None else sources
    if which == "sec":
        for sid in SEC_SOURCES:
            why = not_ready(sources.get(sid), "script")
            if why:
                raise SystemExit(f"read sec: refused: {why}")
        ua = os.environ.get("SEC_USER_AGENT")
        if not ua:
            raise SystemExit("read sec: refused: SEC_USER_AGENT is not set (a name and a contact address, as the SEC asks)")
        if redo:
            doc = load_raw(SEC_RAW, folder)
            others = sorted({r["date"] for r in doc["reads"]} - {date})
            if others:
                raise SystemExit(f"read sec --redo: refused: the raw file holds reads of {', '.join(others)}; --redo only "
                                 f"recomputes a file whose every read is of {date}")
            p = os.path.join(folder or DIRECTORY, f"{SEC_RAW}.json")
            if os.path.exists(p):
                os.remove(p)
            logger.info("read sec --redo: the read of %s is recomputed from its cache (%s)", date, os.path.join(CACHE, date))
        return read_sec(date, fetcher or Fetcher(ua, SEC_PAUSE, os.path.join(CACHE, date), backoff=True), folder, allow_facts)
    if which not in PARSERS:
        raise SystemExit(f"read {which}: no such source (sec, all, or one of {', '.join(FUNDS)})")
    rec = sources.get(f"fund_{which}")
    why = not_ready(rec, "script")
    if why:
        raise SystemExit(f"read {which}: refused: {why}")
    return read_fund(which, date, rec, fetcher or Fetcher(page_user_agent(), PAGE_PAUSE, os.path.join(CACHE, date)), folder)


# ---------------------------------------------------------------- the directory into the registry

def read_all(date, sources=None, reader=None):
    """Every source read by script, one after another: a source that fails, for any reason, is recorded (by its
    reader, where a fetch was attempted) and the next one is read. Returns {source: ok | failed | refused: why |
    error: why | skipped: by hand}; one summary line per source is logged."""
    sources = load_sources() if sources is None else sources
    reader = reader or read
    out = {}
    for which in ("sec",) + FUNDS:
        rec = sources.get("fund_" + which) if which != "sec" else sources.get(SEC_SOURCES[0])
        if rec and (rec.get("fetch") in ("hand", "not_usable") or rec.get("pruned") is False):
            out[which] = "skipped: " + ("not pruned (read once by hand)" if rec.get("pruned") is False else
                                        "read by hand" if rec["fetch"] == "hand" else "not usable")
        else:
            try:
                out[which] = reader(which, date, sources)
            except SystemExit as e:
                out[which] = f"refused: {e}"
            except Exception as e:   # a date already read, a parser not written, anything else: the next source goes on
                out[which] = f"error: {type(e).__name__}: {e}"
        logger.info("read all: %s: %s", which, out[which])
    return out


def load_hand(path, default):
    if not os.path.exists(path):
        return default
    with open(path) as f:
        return json.load(f)


def load_directory(folder=None, websites=None):
    """Every company record of data/raw/directory/*.json: [(source_id, company)]. A record its source gives no website
    takes the one pipeline/company_websites.json names for it ("<source id>:<name>"), so a fund's website-less "Eon"
    joins the Eon it funds and not another fund's company of that name; the raw file is not changed, and a website
    the source does give always stands."""
    websites = load_hand(WEBSITES, {}) if websites is None else websites
    out = []
    for p in sorted(glob.glob(os.path.join(folder or DIRECTORY, "*.json"))):
        with open(p) as f:
            doc = json.load(f)
        for c in doc["companies"]:
            w = websites.get(f"{doc['source']}:{c['name']}")
            if w and not c.get("website"):
                c = {**c, "website": w}
            out.append((doc["source"], c))
    return out


def record_names(src, c):
    """(the name a record is shown under, its other names) for a raw record."""
    if src.startswith("sec_"):
        legal = c["name"]
        others = [legal, strip_suffix(legal)] + list(c.get("former_names") or [])
        return display_name(legal, c.get("cik")), others
    shown = page_name(c["name"])
    return shown, ([c["name"].strip()] if c["name"].strip() != shown else [])


class _Sets:
    def __init__(self, n):
        self.p = list(range(n))

    def find(self, i):
        while self.p[i] != i:
            self.p[i] = self.p[self.p[i]]
            i = self.p[i]
        return i


def mba_employers(raw=None):
    """The MBA employers by name, first file first: {name: {category, website}} from data/raw/mba_employers.json,
    data/raw/discovery_mba/ and data/raw/registry_mba_employers_*.json (the lists pipeline.scrape reads)."""
    out, raw = {}, raw or RAW
    paths = [os.path.join(raw, "mba_employers.json")] + sorted(glob.glob(os.path.join(raw, "discovery_mba", "*.json"))) \
        + sorted(glob.glob(os.path.join(raw, "registry_mba_employers_*.json")))
    for p in paths:
        if not os.path.exists(p):
            continue
        with open(p) as f:
            rows = json.load(f)
        for r in rows if isinstance(rows, list) else [rows]:
            e = out.setdefault(r["company"], {"category": None, "website": None})
            e["category"] = e["category"] or r.get("category")
            e["website"] = e["website"] or r.get("domain") or r.get("website")
    return out


def entry_keys(e):
    return {key(e["company"])} | {key(n) for n in e.get("also_listed_as") or []}


def different_domains(merges):
    """`different` lines that name a website on one side (["mosaic.us", "Mosaic"]): {(domain, key of the name)}. They
    keep the company at that website apart from the named one, where two companies share a name."""
    out = set()
    for a, b in merges.get("different", []):
        for d, n in ((a, b), (b, a)):
            if re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", d):
                out.add((d, key(n)))
    return out


def cluster(records, merges):
    """Group the raw records into companies: the same CIK, equal keys, an other-name key of one equal to the key of
    the other, or the same website domain. Equal keys or other names do not join two groups whose websites are known
    and differ (two companies named Bounce); a `same` line of pipeline/company_merges.json joins and a `different`
    line keeps apart. Returns [[record index, ...]] and the pairs kept apart, each with its reason."""
    names = [record_names(s, c) for s, c in records]
    mkey = [key(n) for n, _ in names]
    okeys = [{key(o) for o in others} - {mkey[i]} for i, (_, others) in enumerate(names)]
    doms = [domain(c.get("website")) for _, c in records]
    ciks = [int(c["cik"]) if c.get("cik") else None for _, c in records]
    different = {frozenset((key(a), key(b))) for a, b in merges.get("different", [])}
    diff_dom = different_domains(merges)
    same = [(key(a), key(b)) for a, b in merges.get("same", [])]
    sets = _Sets(len(records))
    members = {i: {i} for i in range(len(records))}
    kept_apart = []

    def union(i, j, force=False):
        a, b = sets.find(i), sets.find(j)
        if a == b:
            return
        ka, kb = {mkey[x] for x in members[a]}, {mkey[x] for x in members[b]}
        if any(frozenset((x, y)) in different for x in ka for y in kb):
            kept_apart.append((records[i][1]["name"], records[j][1]["name"], "a different line"))
            return
        if any((d, mkey[y]) in diff_dom for d in {doms[x] for x in members[a]} for y in members[b]) or \
                any((d, mkey[y]) in diff_dom for d in {doms[x] for x in members[b]} for y in members[a]):
            kept_apart.append((records[i][1]["name"], records[j][1]["name"], "a different line naming a website"))
            return
        ca, cb = {ciks[x] for x in members[a]} - {None}, {ciks[x] for x in members[b]} - {None}
        if ca and cb and not ca & cb:   # two SEC filers are two companies, whatever a former name says
            kept_apart.append((records[i][1]["name"], records[j][1]["name"], "two CIKs"))
            return
        da, db = {doms[x] for x in members[a]} - {None}, {doms[x] for x in members[b]} - {None}
        if not force and da and db and not da & db:
            kept_apart.append((records[i][1]["name"], records[j][1]["name"], f"websites differ ({', '.join(sorted(da))} / {', '.join(sorted(db))})"))
            return
        sets.p[b] = a
        members[a] |= members.pop(b)

    by = collections.defaultdict(list)
    for i, (s, c) in enumerate(records):
        by[("key", mkey[i])].append(i)
        if c.get("cik"):
            by[("cik", int(c["cik"]))].append(i)
        if doms[i]:
            by[("domain", doms[i])].append(i)
    for (kind, _), idx in by.items():   # one CIK or one website is one company, whatever the names say
        if kind in ("cik", "domain"):
            for j in idx[1:]:
                union(idx[0], j, force=True)
    for a, b in same:
        for i in by.get(("key", a), []):
            for j in by.get(("key", b), []):
                union(i, j, force=True)
    for i in range(len(records)):
        for k in okeys[i]:
            for j in by.get(("key", k), []):
                union(i, j)
    for (kind, _), idx in by.items():
        if kind == "key":
            for j in idx[1:]:
                union(idx[0], j)
    groups = collections.defaultdict(list)
    for i in range(len(records)):
        groups[sets.find(i)].append(i)
    return sorted(groups.values(), key=lambda g: g[0]), kept_apart


def sic_sector(sic, table=None):
    """The site's sector for a SIC code (pipeline/sic_sectors.json: the first range that holds it)."""
    table = table if table is not None else load_hand(SIC_SECTORS, {"ranges": []})["ranges"]
    if sic is None:
        return "Other"
    for lo, hi, sector, _ in table:
        if lo <= sic <= hi:
            return sector
    return "Other"


def main_tickers(tickers):
    """The tickers a person types: the first (the SEC's main listing, BRK-B included) and any other without a series
    mark ("JPM-PC" is a preferred share) or a warrant, unit or right suffix on a five-letter symbol ("GTENW")."""
    out = []
    for i, t in enumerate(tickers):
        if i == 0 or ("-" not in t and not (len(t) >= 5 and t[-1] in "WUR")):
            if t not in out:
                out.append(t)
    return out


def block(group, records):
    """The `directory` block of one company: where it was seen and what the sources say of it."""
    recs = [records[i] for i in group]
    sec = [c for s, c in recs if s.startswith("sec_")]
    sources = sorted({s for s, _ in recs})
    inactive = sorted({s for s, _ in recs} - {s for s, c in recs if c.get("active")})
    names = sorted({record_names(s, c)[0] for s, c in recs})
    b = {"sources": sources, "inactive_in": inactive or None,
         "first_seen": min(c["first_seen"] for _, c in recs), "last_seen": max(c["last_seen"] for _, c in recs),
         "active": any(c.get("active") for _, c in recs)}
    if sec:
        s = min(sec, key=lambda c: (not c.get("active"), c.get("rank") or 10 ** 9))
        b.update(tickers=main_tickers(s.get("tickers") or []) or None, cik=s.get("cik"), legal_name=s["name"], former_names=s.get("former_names") or None,
                 rank=s.get("rank"), rank_by=s.get("rank_by"), foreign=s.get("foreign") or None, sic=s.get("sic"))
    web = next((c["website"] for _, c in recs if c.get("website") and domain(c["website"])), None)
    b.update(website=web, names=names or None)
    return {k: v for k, v in b.items() if v is not None}


def entry_domain(e):
    return domain(e.get("website") or e.get("domain"))


def near_names(new_words, old_words):
    """Pairs of names where one key's words begin, or sit word-wise inside, the other's ("Robinhood Markets" and
    "Robinhood"): [(new, old)]. new_words, old_words: {name: [key words]}."""
    sub = collections.defaultdict(set)
    for name, w in old_words.items():
        for i in range(len(w)):
            for j in range(i + 1, len(w) + 1):
                sub[tuple(w[i:j])].add(name)
    full = {tuple(w): name for name, w in old_words.items()}
    out = []
    for name, w in new_words.items():
        hits = {o for o in sub.get(tuple(w), set()) if old_words[o] != w}        # the new name inside an old one
        for i in range(len(w)):
            for j in range(i + 1, len(w) + 1):
                if (j - i) < len(w) and tuple(w[i:j]) in full:                  # an old name inside the new one
                    hits.add(full[tuple(w[i:j])])
        out += [(name, o) for o in sorted(hits)]
    return out


def attach(reg, records, mba=None, merges=None, sic_table=None, aliases=None):
    """Add the directory's companies to the registry list `reg`, in place. A company already there (or an MBA
    employer) gets a `directory` block and nothing else changes; a new one is appended as {company, group: public |
    startup, ats: unsupported, config: {}, verified: false, sector, industry, directory}. A new company that is an MBA
    employer takes the employer's own name, so pipeline.scrape's MBA list replaces it as it replaces any registry row
    of that name.

    A source's company joins an entry by name key, an `also_listed_as`, an SEC former name, the SEC's inverted name
    ("Schwab Charles"), the same website, or a `same` line, with three guards: websites known on both sides that differ
    keep them apart; a one-word name on a fund page joins a Fortune or MBA entry only through the alias file or a
    `same` line (a16z's Mosaic is not the Fortune 500's); a `different` line keeps them apart. A company that reaches an
    entry only through pipeline/company_aliases.json (Sequoia's Instagram) adds its name to the entry's `brands` and is
    neither a source nor a new entry. A company that matches two entries is added nowhere. Every such case is in the
    returned report for review."""
    mba = mba or {}
    merges = merges or {}
    groups, kept_apart = cluster(records, merges)
    different = {frozenset((key(a), key(b))) for a, b in merges.get("different", [])}
    diff_dom = different_domains(merges)
    same = collections.defaultdict(set)
    for a, b in merges.get("same", []):
        same[key(a)].add(b)
        same[key(b)].add(a)
    names = {e["company"]: i for i, e in enumerate(reg)}
    by_main, by_also, by_dom = collections.defaultdict(set), collections.defaultdict(set), collections.defaultdict(set)
    tname, tdom = {}, {}
    for i, e in enumerate(reg):
        t = ("reg", i)
        tname[t], tdom[t] = e["company"], entry_domain(e)
        by_main[key(e["company"])].add(t)
        for n in e.get("also_listed_as") or []:
            by_also[key(n)].add(t)
        if tdom[t]:
            by_dom[tdom[t]].add(t)
    for n, m in mba.items():
        k = key(n)
        if any(x[0] == "reg" for x in by_main.get(k, set())) or any(o in names for o in same.get(k, ())):
            continue   # the MBA employer is that registry entry (by name, or by a same line)
        t = ("mba", n)
        tname[t], tdom[t] = n, domain(m.get("website"))
        by_main[k].add(t)
        if tdom[t]:
            by_dom[tdom[t]].add(t)
    by_alias = collections.defaultdict(set)
    for target, a in (aliases or {}).items():
        if target.startswith("_"):
            continue
        owner = {x for x in by_main.get(key(target), set())}
        if ("reg", names.get(target)) in owner:
            owner = {("reg", names[target])}
        if len(owner) == 1:
            for n in a.get("names", []):
                by_alias[key(n)] |= owner
    big = lambda t: t[0] == "mba" or (reg[t[1]].get("group") or "").startswith("fortune")
    report = {"attached": 0, "added": 0, "collisions": [], "kept_apart": kept_apart, "alias_matches": [],
              "apart_websites": [], "one_word_review": [], "rotation_matches": [], "sec_near_names": [],
              "attached_website_conflicts": []}
    targets, brands, apart = {}, collections.defaultdict(list), collections.defaultdict(set)
    for g in groups:
        recs = [records[i] for i in g]
        shown = [record_names(s_, c) for s_, c in recs]
        label = " / ".join(sorted({n for n, _ in shown}))
        mkeys = {key(n) for n, _ in shown}
        okeys = {key(o) for _, others in shown for o in others} - mkeys
        doms = {domain(c.get("website")) for _, c in recs} - {None}
        sec = any(s_.startswith("sec_") for s_, _ in recs)
        cand = {}
        for k in mkeys:
            for t in by_main.get(k, ()):
                cand.setdefault(t, "key")
            for t in by_also.get(k, ()):
                cand.setdefault(t, "also_listed_as")
        for k in okeys:
            for t in by_main.get(k, ()):
                cand.setdefault(t, "other name")
        if sec and not cand:
            for s_, c in recs:
                for rk in rotated_keys(c["name"]) if s_.startswith("sec_") else ():
                    for t in by_main.get(rk, ()):
                        cand.setdefault(t, "inverted name")
        for d in doms:
            for t in by_dom.get(d, ()):
                cand[t] = "website"
        for k in mkeys:
            for other in same.get(k, ()):
                t = ("reg", names[other]) if other in names else ("mba", other) if ("mba", other) in tname else None
                if t:
                    cand[t] = "same"
        aliased = set()
        for k in mkeys:
            aliased |= by_alias.get(k, set())
        if not cand:
            cand = {t: "alias" for t in aliased}
        for t, how in list(cand.items()):
            if any(frozenset((k, key(tname[t]))) in different for k in mkeys) or any((d, key(tname[t])) in diff_dom for d in doms):
                del cand[t]
                apart[g[0]].add(tname[t])
                continue
            if how in ("same", "website", "alias"):
                continue
            if doms and tdom.get(t) and tdom[t] not in doms:
                del cand[t]
                apart[g[0]].add(tname[t])
                report["apart_websites"].append(f"{label} ({', '.join(sorted(doms))}) / {tname[t]} ({tdom[t]}), by {how}")
                continue
            one_word = all(len(key_words(n)) == 1 for n, _ in shown)
            if not sec and big(t) and one_word and t not in aliased:
                del cand[t]
                apart[g[0]].add(tname[t])
                report["one_word_review"].append(f"{label} ({', '.join(sorted(doms)) or 'no website'}; {', '.join(sorted({s_ for s_, _ in recs}))}) / {tname[t]}")
        # the strongest evidence decides: a same line, then the website, then the name, then a former or other name
        for level in (("same",), ("website",), ("key", "also_listed_as"), ("other name",), ("inverted name",), ("alias",)):
            top = {t: how for t, how in cand.items() if how in level}
            if top:
                cand = top
                break
        if len(cand) > 1:
            report["collisions"].append({"directory": sorted({n for n, _ in shown}), "matches": sorted(tname[t] for t in cand)})
            continue
        if cand:
            t, how = next(iter(cand.items()))
            if how == "alias":
                report["alias_matches"].append(f"{label} -> {tname[t]}")
                if not sec:   # a fund's brand (Instagram) is a name of the entry; an SEC filer the alias file names is the entry
                    if t[0] == "reg":
                        brands[t] += sorted({n for n, _ in shown})
                    continue
            if how == "inverted name":
                report["rotation_matches"].append(f"{label} -> {tname[t]}")
            targets.setdefault(t, []).extend(g)
        else:
            targets.setdefault(("new", g[0]), []).extend(g)
    # several companies on the sources can be one entry (Google and YouTube are Alphabet): one block from all of them
    new, unmatched_sec = [], set()
    for t, idx in targets.items():
        b = block(sorted(idx), records)
        if t[0] == "reg":
            e = reg[t[1]]
            rd = {domain(records[i][1].get("website")) for i in idx} - {None}
            if entry_domain(e) and rd and entry_domain(e) not in rd:
                report["attached_website_conflicts"].append(f"{e['company']} ({entry_domain(e)}): {', '.join(sorted(rd))}")
            if entry_domain(e):
                b.pop("website", None)   # the entry's own website wins
            if brands.get(t):
                b["brands"] = sorted(set(brands.pop(t)))
            e["directory"] = b
            report["attached"] += 1
            continue
        recs = [records[i] for i in idx]
        public = "cik" in b
        name = t[1] if t[0] == "mba" else min((record_names(s_, c)[0] for s_, c in recs), key=lambda n: (len(n), n))
        if t[0] == "new" and apart.get(t[1]):
            b["apart_from"] = sorted(apart[t[1]])
        sic = b.get("sic")
        sector = sic_sector(sic, sic_table) if public else (MBA_SECTOR.get((mba.get(name) or {}).get("category")) or "Startup (unclassified)")
        industry = next((c.get("sic_description") for s_, c in recs if c.get("sic_description")), None)
        new.append({"company": name, "group": "public" if public else "startup", "ats": "unsupported", "config": {},
                    "verified": False, "sector": sector, "industry": industry, "directory": b})
        if t[0] == "new" and public:
            unmatched_sec.add(name)
    # two new companies of one name kept apart by their websites or CIKs (two firms' Bounce, two First Bancorps): each names the other
    same_name = collections.defaultdict(list)
    for e in new:
        same_name[key(e["company"])].append(e)
    for es in same_name.values():
        for x in es:
            for y in es:
                dx, dy = domain(x["directory"].get("website")), domain(y["directory"].get("website"))
                cx, cy = x["directory"].get("cik"), y["directory"].get("cik")
                if x is not y and ((dx and dy and dx != dy) or (cx and cy and cx != cy)):
                    x["directory"]["apart_from"] = sorted(set(x["directory"].get("apart_from", [])) | {y["company"]})
    for t, bs in brands.items():   # an entry reached only through the alias file: its brands, nothing else
        reg[t[1]]["directory"] = {"brands": sorted(set(bs))}
    new.sort(key=lambda e: (e["group"] != "public", e["directory"].get("rank") or 10 ** 9, e["company"].casefold()))
    old_words = {tname[t]: web_strip(tname[t]).split() for t in tname}   # whole words: "Capital Group" is two
    report["sec_near_names"] = [f"{a} / {b}" for a, b in near_names({n: web_strip(n).split() for n in unmatched_sec}, old_words)
                                if frozenset((key(a), key(b))) not in different]   # a `different` line settles a pair
    reg.extend(new)
    report["added"] = len(new)
    return report


# ---------------------------------------------------------------- publish

def jobs_companies(path=None):
    path = path or JOBS_OPEN
    if not os.path.exists(path):
        return []
    with open(path) as f:
        return [c["name"] for c in json.load(f).get("companies", [])]


def build(reg, mba, jobs, sources, aliases, merges, sectors):
    """The published rows, the sources table and a report. Pure: every input is passed in.

    reg: data/registry.json; mba: mba_employers(); jobs: employer names with open postings; sources: the
    directory_sources records by id; aliases: company_aliases.json; merges: company_merges.json; sectors: names."""
    report = collections.defaultdict(list)
    rows = []
    for e in reg:
        d = e.get("directory") or {}
        g = e.get("group") or ""
        src = []
        if g.startswith("fortune"):
            src.append(LEGACY_SOURCES["fortune"])
        elif g == "startup" and e.get("funds"):
            src.append(LEGACY_SOURCES["startup"])
        # a directory source counts while the company is active there; an entry seen nowhere now keeps where it was seen
        live = [s for s in d.get("sources", []) if s not in (d.get("inactive_in") or [])] if d.get("active") else []
        src += live or ([] if src else list(d.get("sources", [])))
        # other names: the registry's, the SEC's legal and former names, the spellings of the sources, the brands a
        # source listed under the alias file's names; never a website's label (block.xyz) (2026-12-07)
        others = list(e.get("also_listed_as") or [])
        others += [n for n in [d.get("legal_name"), strip_suffix(d["legal_name"]) if d.get("legal_name") else None] if n]
        others += list(d.get("former_names") or []) + list(d.get("names") or []) + list(d.get("brands") or [])
        rows.append({"name": e["company"], "others": others, "tickers": list(d.get("tickers") or []),
                     "sector": e.get("sector"), "sources": src, "fortune": e.get("rank") if g.startswith("fortune") else None,
                     "sec_rank": d.get("rank") if live else None, "funds": bool(e.get("funds")), "jobs": None,
                     "held": bool(live) or not d.get("sources"), "scraped": e.get("ats") not in (None, "unsupported"),
                     "domain": entry_domain(e) or domain(d.get("website"))})
    # two rows of one name (two companies named Glow): the postings belong to the one whose job board we read
    by_name = {}
    for r in rows:
        if r["name"] not in by_name or (r["scraped"] and not by_name[r["name"]]["scraped"]):
            by_name[r["name"]] = r
    by_key = collections.defaultdict(list)
    for r in rows:
        by_key[key(r["name"])].append(r)
    same = {}
    for a, b in merges.get("same", []):
        same[a], same[b] = b, a
    for n, m in mba.items():
        r = by_name.get(n)
        if r is None:
            hit = by_key.get(key(n), []) or ([by_name[same[n]]] if same.get(n) in by_name else [])
            if len(hit) > 1:
                report["collisions"].append(f"{n}: matches {', '.join(h['name'] for h in hit)}")
            r = hit[0] if len(hit) == 1 else None
        if r is not None:
            if LEGACY_SOURCES["mba"] not in r["sources"]:
                r["sources"].append(LEGACY_SOURCES["mba"])
            if r["name"] != n:
                r["others"].append(n)
            continue
        r = {"name": n, "others": [], "tickers": [], "sector": MBA_SECTOR.get(m.get("category")),
             "sources": [LEGACY_SOURCES["mba"]], "fortune": None, "sec_rank": None, "funds": False, "jobs": None, "held": True,
             "domain": domain(m.get("website"))}
        rows.append(r)
        by_name[n] = r
        by_key[key(n)].append(r)
    # postings: the jobs file's own spelling, by exact name, else by key, else by an other name's key
    other_key = collections.defaultdict(list)
    for r in rows:
        for o in r["others"]:
            other_key[key(o)].append(r)
    for j in jobs:
        r = by_name.get(j)
        if r is None:
            hit = by_key.get(key(j)) or other_key.get(key(j)) or []
            r = hit[0] if len(hit) == 1 else None
        if r is None:
            report["jobs_unmatched"].append(j)
            continue
        if r["jobs"] is not None and r["jobs"] != j:
            report["jobs_conflicts"].append(f"{r['name']}: {r['jobs']} and {j}")
            continue
        r["jobs"] = j
    # inactive directory entries are left out unless we hold postings for them or another source holds them
    kept = []
    for r in rows:
        legacy = any(s in LEGACY_SOURCES.values() for s in r["sources"])
        if not r["held"] and not legacy and r["jobs"] is None:
            report["inactive_left_out"].append(r["name"])
            continue
        if not r["sources"]:
            report["no_source"].append(r["name"])
            continue
        kept.append(r)
    rows = kept
    # order: Fortune rank, then SEC rank, then the unranked with postings, then the rest; alphabetical within
    def tier(r):
        if r["fortune"] is not None:
            return (0, r["fortune"], "")
        if r["sec_rank"] is not None:
            return (1, r["sec_rank"], "")
        return (2 if r["jobs"] is not None else 3, 0, r["name"].casefold())
    rows.sort(key=tier)
    # other names: one company each, judged as the browser compares them (web_norm); the hand file settles a name two
    # companies claim; a name the browser finds from the company's own name is dropped as redundant
    primary = collections.defaultdict(list)
    for i, r in enumerate(rows):
        primary[web_norm(r["name"])].append(i)
    hand = {}
    for target, a in aliases.items():
        if target.startswith("_"):
            continue
        hit = [i for i, r in enumerate(rows) if r["name"] == target] or [i for i, r in enumerate(rows) if key(r["name"]) == key(target)]
        if len(hit) != 1:
            report["alias_keys_unmatched"].append(target)
            continue
        for n in a.get("names", []):
            hand.setdefault(web_norm(n), (hit[0], n))   # the first spelling the file gives
    claims = collections.defaultdict(dict)   # web_norm of an other name -> {row: the spelling}
    for i, r in enumerate(rows):
        for o in r["others"]:
            o = o.strip()
            if not o:
                continue
            if redundant(o, r["name"]):
                report["redundant"].append(f"{o} ({r['name']})")
                continue
            claims[web_norm(o)].setdefault(i, o)
    for k, (i, n) in hand.items():
        if redundant(n, rows[i]["name"]):
            report["redundant"].append(f"{n} ({rows[i]['name']}, alias file)")
            claims.pop(k, None)
            continue
        if any(j != i for j in primary.get(k, [])):
            report["alias_conflicts"].append(f"{n} ({rows[i]['name']}) is the name of {', '.join(rows[j]['name'] for j in primary[k] if j != i)}")
            continue
        claims[k] = {i: n}
    others = collections.defaultdict(list)
    for k, owners in sorted(claims.items()):
        if k in hand and hand[k][0] in owners and len(owners) == 1:
            pass
        elif len(owners) > 1 or any(j not in owners for j in primary.get(k, [])):
            report["ambiguous"].append(f"{sorted(owners.values())[0]}: {', '.join(sorted({rows[j]['name'] for j in owners} | {rows[j]['name'] for j in primary.get(k, [])}))}")
            continue
        for i, n in owners.items():
            others[i].append(n)
    tick = collections.defaultdict(set)
    for i, r in enumerate(rows):
        for t in r["tickers"]:
            tick[t.upper()].add(i)
    for t, owners in sorted(tick.items()):
        if len(owners) > 1:
            report["ambiguous_tickers"].append(f"{t}: {', '.join(sorted(rows[i]['name'] for i in owners))}")
            for i in owners:
                rows[i]["tickers"] = [x for x in rows[i]["tickers"] if x.upper() != t]
    # duplicates left by name keys the merges file has not settled
    different = {frozenset((key(a), key(b))) for a, b in merges.get("different", [])}
    apart = {frozenset((e["company"], o)) for e in reg for o in (e.get("directory") or {}).get("apart_from", [])}
    by_key = collections.defaultdict(list)
    for i, r in enumerate(rows):
        by_key[key(r["name"])].append(i)
    for k, idx in by_key.items():
        if len(idx) > 1:
            pair = {rows[i]["name"] for i in idx}
            settled = all(frozenset((rows[a]["name"], rows[b]["name"])) in apart or frozenset((key(rows[a]["name"]), key(rows[b]["name"]))) in different
                          for a in idx for b in idx if a < b)
            report["kept_apart_rows" if settled else "duplicate_keys"].append(" / ".join(sorted(pair)))
    used = sorted({s for r in rows for s in r["sources"]}, key=lambda s: (s not in LEGACY_SOURCES.values(), s))
    missing = [s for s in used if not (sources.get(s) or {}).get("date_read")]
    if missing:
        report["sources_without_date"] = missing
    src_index = {s: i for i, s in enumerate(used)}
    sector_index = {s: i for i, s in enumerate(sectors)}
    out = []
    for i, r in enumerate(rows):
        # kind: public with an SEC source; venture-backed when a fund lists the company itself (registry funds, or a fund
        # source matched by name or website: a brand reached through the alias file is not a source); else other
        kind = 0 if any(s.startswith("sec_") for s in r["sources"]) else 1 if r["funds"] or any(s.startswith("fund_") for s in r["sources"]) else 2
        row = [r["name"], sorted(others.get(i, []), key=str.casefold), r["tickers"], kind, sector_index.get(r["sector"], -1),
               sorted(src_index[s] for s in dict.fromkeys(r["sources"])), 1 if r["jobs"] is not None else 0]
        if r["jobs"] is not None and r["jobs"] != r["name"]:
            row.append(r["jobs"])
        out.append(row)
    # rows a person cannot tell apart by name ("Glow" twice, "Eon" and "EON") carry a hint at index 8: the website's
    # domain, else the main ticker. Only those rows, so the file stays small; index 7 is 0 when there is no jobs name.
    shown = collections.defaultdict(list)
    for i, r in enumerate(rows):
        shown[web_bare(web_norm(r["name"]))].append(i)
    report["same_name_without_hint"] = []
    for group in shown.values():
        if len(group) < 2:
            continue
        for i in group:
            hint = rows[i].get("domain") or (rows[i]["tickers"][0] if rows[i]["tickers"] else None)
            if not hint:
                report["same_name_without_hint"].append(rows[i]["name"])
                continue
            out[i] += [0] * (8 - len(out[i])) + [hint]
    report["same_name_groups"] = sorted(" / ".join(f"{rows[i]['name']} ({out[i][8] if len(out[i]) > 8 else 'no hint'})" for i in g)
                                        for g in shown.values() if len(g) > 1)
    table = [{"id": s, "name": (sources.get(s) or {}).get("title") or s, "url": (sources.get(s) or {}).get("url"),
              "date_read": (sources.get(s) or {}).get("date_read")} for s in used]
    report["different_pairs"] = sorted(" / ".join(sorted(p)) for p in different)
    return out, table, report


def publish(today=None, out_path=OUT):
    with open(REGISTRY) as f:
        reg = json.load(f)
    with open(SECTORS) as f:
        sectors = list(json.load(f))
    rows, table, report = build(reg, mba_employers(), jobs_companies(), load_sources(), load_hand(ALIASES, {}),
                                load_hand(MERGES, {}), sectors)
    doc = {"generated": today or datetime.date.today().isoformat(), "kinds": list(KINDS), "sectors": sectors,
           "sources": table, "companies": rows}
    old = None
    if os.path.exists(out_path):
        with open(out_path, encoding="utf-8") as f:
            try:
                old = json.load(f)
            except ValueError:
                old = None
    if old and {k: v for k, v in old.items() if k != "generated"} == {k: v for k, v in doc.items() if k != "generated"}:
        # nothing but the date would change: the file stays as it is, so a refresh with no news commits nothing
        logger.info("companies.json unchanged (%d rows); not rewritten", len(rows))
        return rows, report
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(text)
    size = len(text.encode("utf-8"))
    for k in ("alias_keys_unmatched", "alias_conflicts", "ambiguous", "ambiguous_tickers", "collisions", "duplicate_keys",
              "jobs_unmatched", "jobs_conflicts", "no_source", "sources_without_date"):
        if report.get(k):
            logger.warning("%s (%d): %s", k, len(report[k]), "; ".join(report[k][:12]))
    logger.info("companies.json: %d rows, %d bytes (%.0f KB); %d with postings; %d sources", len(rows), size, size / 1024,
                sum(r[6] for r in rows), len(table))
    return rows, report


def source_summary(date, sources=None, folder=None):
    """What one monthly read did to each source, for the pull request's body: [{source, status, n, new, missed_once,
    turned_inactive, failed_in_a_row, note}]. `status` is the read of `date`: ok, failed, or not read (skipped: by
    hand, not usable, not pruned). failed_in_a_row counts the failed reads at the end of the source's history: three
    deserve a person's look (a site that refuses a datacenter address, a page that changed shape)."""
    sources = load_sources() if sources is None else sources
    out = []
    for sid in (SEC_RAW,) + tuple(f"fund_{f}" for f in FUNDS):
        rec = sources.get(sid) or {}
        doc = load_raw(sid, folder)
        if not doc["reads"] and rec.get("fetch") != "script":
            continue
        read = next((r for r in doc["reads"] if r["date"] == date), None)
        streak = 0
        for r in reversed(doc["reads"]):
            if r["status"] != "failed":
                break
            streak += 1
        cs = doc["companies"]
        row = {"source": sid, "status": read["status"] if read else "not read", "n": read["n"] if read else None,
               "new": sum(1 for c in cs if c["first_seen"] == date) if read and read["status"] == "ok" else 0,
               "missed_once": sum(1 for c in cs if c.get("missed") == 1) if read and read["status"] == "ok" else 0,
               "turned_inactive": sum(1 for c in cs if not c.get("active") and c.get("missed") == MISSES) if read and read["status"] == "ok" else 0,
               "failed_in_a_row": streak,
               "note": ("read once by hand, never pruned; last read " + str(rec.get("date_read")) if rec.get("pruned") is False else
                        "not read by script (" + str(rec.get("fetch")) + ")" if rec.get("fetch") != "script" else "")}
        out.append(row)
    return out


def summary_markdown(rows, before=None, after=None):
    """The per-source table of the monthly pull request, and the published file's size before and after."""
    lines = ["| source | read | companies read | newly seen | missed once | turned inactive | failed reads in a row | note |",
             "|---|---|---|---|---|---|---|---|"]
    for r in rows:
        lines.append(f"| {r['source']} | {r['status']} | {r['n'] if r['n'] is not None else '-'} | {r['new']} | {r['missed_once']} | "
                     f"{r['turned_inactive']} | {r['failed_in_a_row']} | {r['note']} |")
    if any(r["failed_in_a_row"] >= 3 for r in rows):
        lines += ["", "**A source has failed three reads in a row or more: it needs a person's look.**"]
    if before or after:
        b, a = before or {}, after or {}
        lines += ["", f"web/data/companies.json: {b.get('rows', '-')} rows, {b.get('bytes', '-')} bytes before; "
                      f"{a.get('rows', '-')} rows, {a.get('bytes', '-')} bytes after."]
    return "\n".join(lines)


def file_size(path=None):
    path = path or OUT
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        text = f.read()
    return {"rows": len(json.loads(text)["companies"]), "bytes": len(text.encode("utf-8"))}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("read", help="read a source: sec, a fund id, or all")
    r.add_argument("which")
    r.add_argument("--date", default=datetime.date.today().isoformat())
    r.add_argument("--facts", action="store_true", help="sec: read each company's companyfacts when frames serves no public float")
    r.add_argument("--redo", action="store_true", help="sec: recompute the read of --date from its cache when it is the only read")
    i = sub.add_parser("import", help="a list read by hand for a source whose record says fetch hand")
    i.add_argument("fund_id")
    i.add_argument("file")
    i.add_argument("--date", default=datetime.date.today().isoformat())
    sub.add_parser("publish", help="write web/data/companies.json")
    sm = sub.add_parser("summary", help="the monthly pull request's per-source table (markdown on stdout)")
    sm.add_argument("--date", default=datetime.date.today().isoformat())
    sm.add_argument("--before", help="a JSON file {rows, bytes}: the published file before the run")
    sm.add_argument("--json", help="also write the rows here")
    sub.add_parser("size", help="print {rows, bytes} of web/data/companies.json as JSON")
    a = ap.parse_args()
    if a.cmd == "publish":
        publish()
    elif a.cmd == "size":
        print(json.dumps(file_size()))
    elif a.cmd == "summary":
        rows = source_summary(a.date)
        before = json.load(open(a.before)) if a.before and os.path.exists(a.before) else None
        print(summary_markdown(rows, before, file_size()))
        if a.json:
            with open(a.json, "w") as f:
                json.dump(rows, f, indent=1)
    elif a.cmd == "import":
        import_hand(a.fund_id, a.file, a.date)
    elif a.which == "all":
        failed = [w for w, st in read_all(a.date).items() if st != "ok" and not st.startswith("skipped")]
        if failed:
            sys.exit(f"read all: not ok for {', '.join(failed)}")
    else:
        read(a.which, a.date, allow_facts=a.facts, redo=a.redo)


if __name__ == "__main__":
    log.setup()
    main()
