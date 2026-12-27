"""A Workday board that answers the challenge is read from elsewhere, in order: the employer's own front end
(Phenom, Radancy, Eightfold; data/raw/workday_fronts.json), then the board's published sitemap. Both add and refresh
postings and close none. Recorded pages, trimmed (tests/python/fixtures/workday_fronts/: Boeing's Radancy job page, its
Workday robots.txt, sitemap and job page, Bristol-Myers Squibb's and Micron's Eightfold details, 2026-12-17; Merck's
Phenom search and job detail, 2026-12-26); no network, no database."""
import json
import os
import sys

import pytest
import requests
from requests.structures import CaseInsensitiveDict

from pipeline import scrape
from pipeline.adapters import careers_sitemap, common, eightfold, phenom, radancy, workday, workday_sitemap

FIX = os.path.join(os.path.dirname(__file__), "fixtures", "workday_fronts")
BOEING = {"host": "boeing.wd1.myworkdayjobs.com", "tenant": "boeing", "site": "EXTERNAL_CAREERS"}
BMS = {"host": "bristolmyerssquibb.wd5.myworkdayjobs.com", "tenant": "bristolmyerssquibb", "site": "BMS"}
MICRON = {"host": "micron.wd1.myworkdayjobs.com", "tenant": "micron", "site": "External"}
MERCK = {"host": "msd.wd5.myworkdayjobs.com", "tenant": "msd", "site": "SearchJobs"}
JOB = "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/USA---El-Segundo-CA/Industrial-Security-Manager---Millennium-Space-Systems_JR2026523939-1"


def fixture(name, mode="r"):
    with open(os.path.join(FIX, name), mode) as f:
        return f.read()


def answer(body, status=200, headers=None, encoding=None):
    r = requests.Response()
    r.status_code = status
    r._content = body.encode("utf-8") if isinstance(body, str) else body
    r.headers = CaseInsensitiveDict(headers or {})
    r.encoding = encoding
    return r


CHALLENGE = dict(status=429, headers={"Cf-Mitigated": "challenge"})


@pytest.fixture(autouse=True)
def fresh_hosts():
    common._answers.clear()
    common._challenged.clear()
    common._challenged_public.clear()
    yield
    common._answers.clear()
    common._challenged.clear()
    common._challenged_public.clear()


# -- the board's own job URLs ------------------------------------------------------------------------------------------

def test_a_job_on_the_board_is_read_in_both_url_forms_without_its_apply_tail():
    url, path = workday.board_job(
        "https://bristolmyerssquibb.wd5.myworkdayjobs.com/BMS/job/Otemachi-JP/Product-Manager--MM-Marketing_R1608468/apply?source=Eightfold&utm_campaign=", BMS)
    assert url == "https://bristolmyerssquibb.wd5.myworkdayjobs.com/BMS/job/Otemachi-JP/Product-Manager--MM-Marketing_R1608468"
    assert path == "/job/Otemachi-JP/Product-Manager--MM-Marketing_R1608468"
    sysco = {"host": "sysco.wd5.myworkdayjobs.com", "tenant": "sysco", "site": "syscocareers"}
    assert workday.board_job("https://wd5.myworkdaysite.com/recruiting/sysco/syscocareers/job/Sysco-Corporate/Manager_R273124/apply", sysco)[1] == \
        "/job/Sysco-Corporate/Manager_R273124", "the tenant named in the path"
    unilever = {"host": "unilever.wd3.myworkdayjobs.com", "tenant": "unilever", "site": "Unilever_Experienced_Professionals"}
    assert workday.board_job("https://unilever.wd3.myworkdayjobs.com/en-US/Unilever_Experienced_Professionals/job/Nairobi/Procurement-Manager_R-1192806-1/apply",
                             unilever)[1] == "/job/Nairobi/Procurement-Manager_R-1192806-1", "a locale before the site"
    bd = {"host": "bdx.wd1.myworkdayjobs.com", "tenant": "bdx", "site": "EXTERNAL_CAREER_SITE_USA"}
    assert workday.board_job("https://bdx.wd1.myworkdayjobs.com/EXTERNAL_CAREER_SITE_POLAND/job/POL-Wroclaw/HR-Manager_R-560580-1/apply", bd) is None, \
        "another site of the tenant is another board"
    assert workday.board_job("https://other.wd1.myworkdayjobs.com/BMS/job/X/Y_R1", BMS) is None
    assert workday.board_job("https://jobs.bms.com/careers/job/137484438959", BMS) is None


def test_a_front_ends_id_is_the_requisition_only_when_it_ends_the_job_path():
    assert workday.req_in_path("JR2026529979", "/job/USA---Wichita-KS/Production-Manager_JR2026529979-1")
    assert workday.req_in_path("R26_0000041085", "/job/Atlanta/Analyst_R26_0000041085")
    assert workday.req_in_path("R-1192806", "/job/Nairobi/Procurement-Manager_R-1192806-1")
    assert not workday.req_in_path("213477", "/job/Prague/Manager_JR-213477-1"), "Baxter: Radancy's id is part of it"
    assert not workday.req_in_path(None, "/job/X/Y_R1")


# -- Radancy and Eightfold as front ends --------------------------------------------------------------------------------

def _radancy(monkeypatch, pages):
    links = "".join(f'<a href="{href}"><span>{title}</span></a>' for href, title, _ in pages)
    by_href = {href: page for href, _, page in pages}

    def fake_get(url, **kw):
        if "/search-jobs/results" in url:
            return answer(json.dumps({"results": links if "CurrentPage=1&" in url else ""}))
        return answer(by_href[url.split("jobs.boeing.com", 1)[1]])
    monkeypatch.setattr(radancy, "get", fake_get)
    monkeypatch.setattr(radancy.time, "sleep", lambda s: None)


def test_a_radancy_front_names_the_board_job_and_its_requisition(monkeypatch):
    page = fixture("radancy_boeing_job.html")
    other_site = page.replace("/EXTERNAL_CAREERS/job/", "/EXTERNAL_CAREERS_POLAND/job/")
    own_id = page.replace('"value": "JR2026529979"', '"value": "103438599664"')
    _radancy(monkeypatch, [("/job/wichita/production-manager/185/1", "Production Manager", page),
                           ("/job/wroclaw/production-manager/185/2", "Production Manager", other_site),
                           ("/job/wichita/production-manager/185/3", "Production Manager", own_id)])
    jobs = radancy.fetch("Boeing", {"host": "jobs.boeing.com", "board": BOEING, "queries": ["manager"]}, lambda t: True)
    assert [(j["url"], j["external_id"]) for j in jobs] == [
        ("https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/USA---Wichita-KS/Production-Manager_JR2026529979-1", "JR2026529979"),
        ("https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/USA---Wichita-KS/Production-Manager_JR2026529979-1", None),
    ], "the Polish site's job is left out; an identifier that does not end the job path is not taken for the requisition"
    jobs = radancy.fetch("Boeing", {"host": "jobs.boeing.com", "queries": ["manager"]}, lambda t: True)
    assert jobs[0]["url"] == "https://jobs.boeing.com/job/wichita/production-manager/185/1" and jobs[0]["external_id"] == "1", \
        "a Radancy employer of its own is read as before"


def test_an_eightfold_front_names_the_requisition_by_its_ats_id(monkeypatch):
    details = {"137484438959": fixture("eightfold_bms_detail.json"), "137484441263": fixture("eightfold_micron_detail.json")}
    search = json.loads(fixture("eightfold_bms_search.json"))
    search["data"]["positions"][1].update(id=137484441263, positionUrl="/careers/job/137484441263")   # Micron's detail stands in

    def fake_get(url, **kw):
        if "/api/pcsx/search" in url:
            return answer(json.dumps(search if "start=0" in url else {"data": {"positions": []}}))
        return answer(details[url.split("position_id=")[1].split("&")[0]])
    monkeypatch.setattr(eightfold, "get", fake_get)
    monkeypatch.setattr(eightfold.time, "sleep", lambda s: None)
    jobs = eightfold.fetch("Bristol-Myers Squibb", {"host": "jobs.bms.com", "domain": "bms.com", "board": BMS, "queries": ["pm"]}, lambda t: True)
    assert (jobs[0]["external_id"], jobs[0]["url"]) == (
        "R1608468", "https://bristolmyerssquibb.wd5.myworkdayjobs.com/BMS/job/Otemachi-JP/Product-Manager--MM-Marketing_R1608468")
    assert (jobs[1]["external_id"], jobs[1]["url"]) == ("JR115863", "https://jobs.bms.com/careers/job/137484441263"), \
        "no link to the board: the Eightfold page, and read_front keeps a stored posting's board URL"


def test_a_phenom_front_marked_board_only_keeps_the_boards_jobs_alone(monkeypatch):
    search = json.loads(fixture("phenom_merck_search.json"))
    moka = dict(search["refineSearch"]["data"]["jobs"][1], jobId="R1314820", jobSeqNo="DANAR1314820",
                applyUrl="https://app.mokahr.com/ex-web/danaher_com/main/careersite?reqId=R1314820")   # Danaher's Chinese jobs
    other_site = dict(search["refineSearch"]["data"]["jobs"][1], jobId="R5", jobSeqNo="MERCR5",
                      applyUrl="https://msd.wd5.myworkdayjobs.com/SearchJobs/job/X/Y_R6/apply")   # a jobId that does not end the path
    search["refineSearch"]["data"]["jobs"] += [moka, other_site]
    search["refineSearch"]["totalHits"] = 5
    detail = json.loads(fixture("phenom_merck_detail.json"))
    asked = []

    def fake_post(url, **kw):
        body = kw["json"]
        if body.get("ddoKey") == "refineSearch":
            return answer(json.dumps(search))
        asked.append(body["jobId"])
        return answer(json.dumps(detail))
    monkeypatch.setattr(phenom, "post", fake_post)
    monkeypatch.setattr(phenom, "get", lambda *a, **kw: pytest.fail("no page is read"))
    monkeypatch.setattr(phenom.time, "sleep", lambda s: None)
    cfg = {"host": "jobs.merck.com", "board": MERCK, "queries": [""]}
    jobs = phenom.fetch("Merck", dict(cfg, board_only=True), lambda t: True)
    assert [j["external_id"] for j in jobs] == ["R426657", "R428346"] and asked == ["R426657", "R428346"], \
        "a fellowship with no apply link, a job on another ATS and a jobId that does not end the path are left out, unread"
    assert len(phenom.fetch("Merck", cfg, lambda t: True)) == 5, "a front end not marked board_only is read as before"


def test_a_radancy_front_does_not_read_again_a_page_the_backlog_holds(monkeypatch):
    page = fixture("radancy_boeing_job.html")
    asked = []
    _radancy(monkeypatch, [("/job/wichita/production-manager/185/1", "Production Manager", page),
                           ("/job/wichita/production-manager/185/2", "Production Manager", page)])
    fake = radancy.get
    monkeypatch.setattr(radancy, "get", lambda url, **kw: (asked.append(url), fake(url, **kw))[1])
    stored = {"external_id": "JR2026529979", "title": "Production Manager", "description": "stored text",
              "url": "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/USA---Wichita-KS/Production-Manager_JR2026529979-1",
              "extra": {"timeType": "Full time", "front_url": "https://jobs.boeing.com/job/wichita/production-manager/185/1"}}
    common.start_fetch()
    jobs = radancy.fetch("Boeing", {"host": "jobs.boeing.com", "board": BOEING, "queries": ["manager"], "held": common.Held([stored])},
                         lambda t: True)
    assert jobs[0] == stored and common.texts_reused() == 1, "returned as stored: the board's URL and id, its text"
    assert [u for u in asked if "/search-jobs/" not in u] == ["https://jobs.boeing.com/job/wichita/production-manager/185/2"]
    assert jobs[1]["extra"] == {"front_url": "https://jobs.boeing.com/job/wichita/production-manager/185/2"}, \
        "a page read is remembered by the front end's URL for the next refresh"
    asked.clear()
    retitled = dict(stored, title="Production Manager II")
    radancy.fetch("Boeing", {"host": "jobs.boeing.com", "board": BOEING, "queries": ["manager"], "held": common.Held([retitled])}, lambda t: True)
    assert len([u for u in asked if "/search-jobs/" not in u]) == 2, "a retitled posting is read again"
    asked.clear()
    jobs = radancy.fetch("Boeing", {"host": "jobs.boeing.com", "queries": ["manager"], "held": common.Held([stored])}, lambda t: True)
    assert len([u for u in asked if "/search-jobs/" not in u]) == 2 and jobs[0]["extra"] == {}, "a Radancy employer of its own is read as before"


# -- an employer's own careers site read from its sitemap ---------------------------------------------------------------

SITE = "https://jobs.boeing.com"
PM = SITE + "/en/job/wichita/production-manager/185/1"
FRONT = {"host": "jobs.boeing.com", "board": BOEING}


def _urlset(*urls):
    return answer("<urlset>" + "".join(f"<url><loc>{u}</loc></url>" for u in urls) + "</urlset>")


def _boeing_page(req="JR2026529979", ident=None):
    """The recorded Boeing page as the page of requisition `req`, whose JSON-LD names it `ident`."""
    page = fixture("radancy_boeing_job.html").replace('"value": "JR2026529979"', f'"value": "{ident or req}"')
    return answer(page.replace("_JR2026529979-1", f"_{req}-1"))


def test_a_careers_sitemap_gives_the_boards_jobs_and_never_asks_a_search(monkeypatch):
    welder = SITE + "/en/job/wichita/welder/185/2"
    asked = _session(monkeypatch, {f"{SITE}/sitemap.xml": _urlset(SITE, SITE + "/en/category/x-jobs/185/7/1", PM.replace("/en/", "/fr/"), PM,
                                                                  welder, "https://other.com/en/job/wichita/manager/185/3"), PM: _boeing_page()})
    monkeypatch.setattr(careers_sitemap.time, "sleep", lambda s: None)
    common.start_fetch()
    jobs = careers_sitemap.fetch("Boeing", dict(FRONT), lambda t: "manager" in t.lower())
    assert asked == [f"{SITE}/sitemap.xml", PM], "one page per job, the English one, on this host, whose spelled title the rule takes"
    assert [(j["external_id"], j["url"], j["extra"]) for j in jobs] == [
        ("JR2026529979", "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/USA---Wichita-KS/Production-Manager_JR2026529979-1",
         {"front_url": PM})] and common.listing_failures() == []


def test_the_three_forms_of_a_careers_sites_job_path():
    of = careers_sitemap.job_of_path
    assert of("/en/job/round-lake/intern-r-and-d/152/104895522480") == ("104895522480", "intern r and d", "en")
    assert of("/de/government-affairs-director/job/R5061681") == ("R5061681", "government affairs director", "de")
    assert of("/wind-hub-manager/job/R5062195") == ("R5062195", "wind hub manager", "")
    assert of("/fr/jobs/r-593422/personal-banker-little-silver/") == ("r-593422", "personal banker little silver", "fr")
    assert of("/en/job/k%c3%b6ln/gro%c3%9fhandel-manager/1/2") == ("2", "gro\u00dfhandel manager", "en")
    assert of("/en/category/engineering-jobs/29289/72261/1") is None and of("/en/jobs/") is None


def test_a_careers_sitemap_index_is_followed_and_an_empty_one_is_a_failed_listing(monkeypatch):
    index = f"<sitemapindex><sitemap><loc>{SITE}/s1.xml</loc></sitemap><sitemap><loc>https://other.com/s.xml</loc></sitemap></sitemapindex>"
    asked = _session(monkeypatch, {f"{SITE}/sitemap.xml": answer(index), f"{SITE}/s1.xml": _urlset(PM), PM: _boeing_page()})
    assert len(careers_sitemap.fetch("Boeing", dict(FRONT), lambda t: True)) == 1 and asked == [f"{SITE}/sitemap.xml", f"{SITE}/s1.xml", PM]
    _session(monkeypatch, {f"{SITE}/sitemap.xml": _urlset()})
    common.start_fetch()
    assert careers_sitemap.fetch("Boeing", dict(FRONT), lambda t: True) == []
    assert common.listing_failures() == ["careers sitemap: jobs.boeing.com lists no job page"]


def test_a_careers_page_names_its_requisition_or_none(monkeypatch):
    pages = {PM[:-1] + "1": _boeing_page("JR-211191", "211191"), PM[:-1] + "2": _boeing_page("JR7", "999"),
             PM[:-1] + "4": _boeing_page("R-132274", "R-132274-2"), PM[:-1] + "5": _boeing_page("JR-9", "JR-5"),
             PM[:-1] + "3": answer(_boeing_page("JR8").text.replace("/EXTERNAL_CAREERS/job/", "/EXTERNAL_CAREERS_POLAND/job/"))}
    _session(monkeypatch, {f"{SITE}/sitemap.xml": _urlset(*pages), **pages})
    monkeypatch.setattr(careers_sitemap.time, "sleep", lambda s: None)
    jobs = careers_sitemap.fetch("Boeing", dict(FRONT), lambda t: True)
    assert [j["external_id"] for j in jobs] == ["JR-211191", None, "R-132274", None], "Baxter's form; an unrelated identifier; AT&T's form; another number; another site's job left out"


def test_a_careers_page_with_its_address_in_a_list_keeps_its_place_and_the_day_it_was_posted(monkeypatch):
    ld = {"@type": "JobPosting", "title": "Manager", "identifier": "JR9", "description": "text", "datePosted": "2026-12-21T00:00:00+00:00",
          "jobLocation": [{"address": [{"addressLocality": "FORT MYERS", "addressRegion": "Florida", "addressCountry": "United States of America"}]}]}
    link = "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/Fort-Myers/Manager_JR9"
    page = f'<script type="application/ld+json">{json.dumps(ld)}</script><a href="{link}/apply">Apply</a>'
    _session(monkeypatch, {f"{SITE}/sitemap.xml": _urlset(PM), PM: answer(page)})
    j = careers_sitemap.fetch("Boeing", dict(FRONT), lambda t: True)[0]
    assert (j["location"], j["posted"], j["external_id"]) == ("FORT MYERS, Florida, United States of America", "2026-12-21", "JR9")


def test_a_held_careers_page_is_not_read_again(monkeypatch):
    stored = {"external_id": "JR1", "title": "Production Manager, Pay & Benefits", "description": "stored text", "url": JOB, "extra": {"front_url": PM}}
    asked = _session(monkeypatch, {f"{SITE}/sitemap.xml": _urlset(PM)})
    common.start_fetch()
    assert careers_sitemap.fetch("Boeing", dict(FRONT, held=common.Held([stored])), lambda t: True) == [stored]
    assert asked == [f"{SITE}/sitemap.xml"] and common.texts_reused() == 1


def test_a_challenge_on_a_careers_page_ends_the_read_and_keeps_what_was_read(monkeypatch):
    two, three = PM[:-1] + "2", PM[:-1] + "3"
    listed = {f"{SITE}/sitemap.xml": _urlset(PM, two, three)}
    asked = _session(monkeypatch, {**listed, PM: _boeing_page(), two: answer("Security Check", **CHALLENGE)})
    monkeypatch.setattr(careers_sitemap.time, "sleep", lambda s: None)
    common.start_fetch()
    assert len(careers_sitemap.fetch("Boeing", dict(FRONT), lambda t: True)) == 1
    assert asked[1:] == [PM, two] and common.listing_failures() == [
        "careers sitemap: jobs.boeing.com refused a job page after 1 read; it is asked nothing more"]
    common._challenged.clear()
    asked = _session(monkeypatch, {**listed, PM: answer("Security Check", **CHALLENGE)})
    with pytest.raises(common.Refused):
        careers_sitemap.fetch("Boeing", dict(FRONT), lambda t: True)
    assert asked[1:] == [PM]


def test_an_eightfold_front_does_not_read_again_a_detail_the_backlog_holds(monkeypatch):
    search = json.loads(fixture("eightfold_bms_search.json"))
    asked = []

    def fake_get(url, **kw):
        asked.append(url)
        if "/api/pcsx/search" in url:
            return answer(json.dumps(search if "start=0" in url else {"data": {"positions": []}}))
        return answer(fixture("eightfold_bms_detail.json"))
    monkeypatch.setattr(eightfold, "get", fake_get)
    monkeypatch.setattr(eightfold.time, "sleep", lambda s: None)
    first = search["data"]["positions"][0]
    stored = {"external_id": first["atsJobId"], "title": first["name"], "description": "stored text", "extra": {},
              "url": "https://bristolmyerssquibb.wd5.myworkdayjobs.com/BMS/job/Otemachi-JP/Product-Manager--MM-Marketing_R1608468"}
    jobs = eightfold.fetch("Bristol-Myers Squibb", {"host": "jobs.bms.com", "domain": "bms.com", "board": BMS, "queries": ["pm"],
                                                    "held": common.Held([stored])}, lambda t: True)
    assert jobs[0] == stored and len([u for u in asked if "position_details" in u]) == 1, "one detail read, for the other position"


def test_postings_from_elsewhere_land_on_the_rows_the_board_wrote():
    base = "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/USA---Seattle-WA/"
    old = {"jobs": [{"external_id": "JR1", "url": base + "PM_JR1-1", "title": "PM", "extra": {"timeType": "Full time"}},
                    {"external_id": "JR2", "url": base + "PO_JR2", "title": "PO", "extra": {}},
                    {"external_id": None, "url": base + "Old_X9", "title": "Old", "extra": {}}]}
    jobs = [common.job("Boeing", "PM", base + "PM_JR1-1/apply", "t", external_id=None, extra={"category": "Product"}),
            common.job("Boeing", "PO", "https://jobs.boeing.com/careers/job/55", "t", external_id="JR2"),
            common.job("Boeing", "Old", base + "Old_X9", "t", external_id=None),
            common.job("Boeing", "New", base + "New_JR3", "t", external_id="JR3"),
            common.job("Boeing", "Unknown", base + "Unknown_77", "t", external_id=None)]
    out, left = scrape.onto_board(jobs, BOEING, old)
    assert left == 1 and [scrape.posting_key(j) for j in out] == ["JR1", "JR2", base + "Old_X9", "JR3"]
    assert out[0]["url"] == base + "PM_JR1-1" and out[0]["extra"] == {"timeType": "Full time", "category": "Product"}, "found by its job path"
    assert out[1]["url"] == base + "PO_JR2", "an Eightfold page does not replace the board's job URL"


# -- the sitemap -------------------------------------------------------------------------------------------------------

def _session(monkeypatch, routes):
    """common.SESSION answers from routes (URL -> answer or callable); every request is logged in the returned list."""
    asked = []

    def request(method, url, **kw):
        asked.append(url)
        a = routes.get(url)
        if a is None:
            return answer("", status=404)
        return a() if callable(a) else a
    monkeypatch.setattr(common.SESSION, "request", request)
    monkeypatch.setattr(workday_sitemap.time, "sleep", lambda s: None)
    return asked


def _sitemap(paths):
    return ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
            + "".join(f"<url><loc>https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS{p}</loc></url>" for p in paths) + "</urlset>")


ROBOTS = "https://boeing.wd1.myworkdayjobs.com/robots.txt"
SITEMAP = "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/siteMap.xml"


def test_the_sitemap_names_the_jobs_and_each_page_its_requisition(monkeypatch):
    page = fixture("workday_job.html", "rb")
    asked = _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt")), SITEMAP: answer(fixture("workday_sitemap_3.xml")),
                                   JOB: answer(page, headers={"Content-Type": "text/html"}, encoding="ISO-8859-1")})
    common._challenged.add(BOEING["host"])   # the board's API answered the challenge: its published pages are still asked
    jobs, notes = workday_sitemap.read("Boeing", dict(BOEING), lambda t: "manager" in t.lower())
    assert notes == [] and len(jobs) == 1
    j = jobs[0]
    assert (j["external_id"], j["url"], j["posted"]) == ("JR2026523939", JOB, "2026-12-17")
    assert j["title"] == "Industrial Security Manager \u2013 Millennium Space Systems", "read as UTF-8"
    assert j["location"] == "USA - El Segundo, CA, United States of America" and j["description"].startswith("Industrial Security Manager")
    assert asked == [ROBOTS, SITEMAP, JOB], "the two job pages whose titles the rule refuses are not read"


def test_a_held_posting_is_not_read_again_from_its_page(monkeypatch):
    asked = _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt")), SITEMAP: answer(fixture("workday_sitemap_3.xml"))})
    held = common.Held([{"external_id": "JR2026523939", "url": JOB, "title": "Industrial Security Manager \u2013 Millennium Space Systems",
                         "description": "stored text"}])
    common.start_fetch()
    jobs, _ = workday_sitemap.read("Boeing", dict(BOEING, held=held), lambda t: "manager" in t.lower())
    assert [j["description"] for j in jobs] == ["stored text"] and asked == [ROBOTS, SITEMAP] and common.texts_reused() == 1


def test_a_sitemap_at_its_cap_says_so(monkeypatch):
    paths = [f"/job/USA---Seattle-WA/Engineer-{k}_JR{k}" for k in range(100)]
    _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt")), SITEMAP: answer(_sitemap(paths))})
    jobs, notes = workday_sitemap.read("Boeing", dict(BOEING), lambda t: False)
    assert jobs == [] and notes == ["its sitemap lists 100 job pages, the most it gives: the board's other postings were not read"]
    _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt")), SITEMAP: answer(_sitemap(paths[:99]))})
    assert workday_sitemap.read("Boeing", dict(BOEING), lambda t: False)[1] == []


def test_a_challenge_on_a_job_page_ends_every_request_to_the_host(monkeypatch):
    paths = [f"/job/USA---Seattle-WA/Product-Manager-{k}_JR{k}" for k in range(5)]
    url = lambda k: f"https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS{paths[k]}"
    ld = lambda k: ('<script type="application/ld+json">' + json.dumps({"@type": "JobPosting", "title": f"Product Manager {k}",
                    "identifier": {"value": f"JR{k}"}, "description": "text"}) + "</script>")
    asked = _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt")), SITEMAP: answer(_sitemap(paths)),
                                   url(0): answer(ld(0)), url(1): answer("Security Check", **CHALLENGE), url(2): answer(ld(2))})
    jobs, notes = workday_sitemap.read("Boeing", dict(BOEING), lambda t: True)
    assert [j["external_id"] for j in jobs] == ["JR0"], "what was read before the challenge is kept"
    assert notes == ["a job page answered with the challenge after 1 read: the host is asked nothing more"]
    assert asked == [ROBOTS, SITEMAP, url(0), url(1)], "not retried, and no later page asked"
    with pytest.raises(common.Refused):
        common.get(ROBOTS, public=True)
    with pytest.raises(common.Refused):
        common.get("https://boeing.wd1.myworkdayjobs.com/wday/cxs/boeing/EXTERNAL_CAREERS/jobs")
    assert len(asked) == 4, "nothing more was sent to the host"


def test_a_challenge_on_robots_or_the_sitemap_reads_nothing(monkeypatch):
    asked = _session(monkeypatch, {ROBOTS: answer("Security Check", **CHALLENGE)})
    with pytest.raises(common.Refused):
        workday_sitemap.read("Boeing", dict(BOEING), lambda t: True)
    assert asked == [ROBOTS] and common.refused(ROBOTS, public=True)
    common._challenged.clear(), common._challenged_public.clear()
    asked = _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt")), SITEMAP: answer("Security Check", **CHALLENGE)})
    with pytest.raises(common.Refused):
        workday_sitemap.read("Boeing", dict(BOEING), lambda t: True)
    assert asked == [ROBOTS, SITEMAP]


def test_a_site_robots_does_not_name_has_no_sitemap(monkeypatch):
    asked = _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt"))})
    jobs, notes = workday_sitemap.read("Boeing", dict(BOEING, site="INTERN_ONLY"), lambda t: True)
    assert jobs == [] and notes == ["robots.txt names no sitemap for INTERN_ONLY (HTTP 200)"] and asked == [ROBOTS]


def test_the_title_in_a_job_path():
    assert workday_sitemap.title_of_path("/job/USA---Seattle-WA/Senior-Product-Manager---Payments_JR123-1") == "Senior Product Manager Payments"
    assert workday_sitemap.title_of_path("/job/Atlanta-GA/Product-Analyst_R26_0000041085") == "Product Analyst"
    assert workday_sitemap.place_of_path("/job/USA---Seattle-WA/PM_JR1") == "USA Seattle WA"


def test_a_sampling_set_reads_no_page_its_country_test_refuses(monkeypatch):
    paths = ["/job/Prague-Praha/Product-Manager_JR1", "/job/USA---Seattle-WA/Product-Manager_JR2"]
    asked = _session(monkeypatch, {ROBOTS: answer(fixture("workday_robots.txt")), SITEMAP: answer(_sitemap(paths))})
    workday_sitemap.read("Boeing", dict(BOEING, keep_location=scrape.in_country), lambda t: True)
    assert asked == [ROBOTS, SITEMAP, "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS" + paths[1]]


# -- the order, through pipeline.scrape --------------------------------------------------------------------------------

BASE = "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/USA---Seattle-WA/"


def _setup(tmp_path, monkeypatch, front=None, config=BOEING, argv=(), sitemap=None):
    (tmp_path / "data" / "raw" / "jobs").mkdir(parents=True, exist_ok=True)
    (tmp_path / "data" / "registry.json").write_text(json.dumps([{"company": "Boeing", "ats": "workday", "config": config}]))
    fronts = [{"company": "Boeing", "board": BOEING, "ats": "radancy", "config": {"host": "jobs.boeing.com"}, "verified": "2026-12-17"}]
    (tmp_path / "data" / "raw" / "workday_fronts.json").write_text(json.dumps(fronts if front else []))
    path = tmp_path / "data" / "raw" / "jobs" / "boeing.json"
    old = [{"company": "Boeing", "title": f"Product Manager {k}", "url": f"{BASE}Product-Manager-{k}_JR{k}", "external_id": f"JR{k}",
            "description": "stored", "extra": {"timeType": "Full time"}, "ats": "workday", "first_seen": "2026-10-01",
            "last_seen": "2026-10-20"} for k in range(12)]
    path.write_text(json.dumps({"company": "Boeing", "scraped_at": "2026-10-20T00:00:00", "jobs": old}))

    def board(name, cfg, ok):
        raise common.Refused("boeing.wd1.myworkdayjobs.com answered with a challenge")
    monkeypatch.setattr(scrape, "ROOT", str(tmp_path))
    monkeypatch.setitem(scrape.ADAPTERS, "workday", board)
    monkeypatch.setitem(scrape.ADAPTERS, "radancy", front or (lambda *a: pytest.fail("no front end")))
    monkeypatch.setitem(scrape.CHECKS, "workday", lambda c, cfg, p: pytest.fail("a refused board is not asked about a posting"))
    monkeypatch.setattr(workday_sitemap, "read", sitemap or (lambda *a: pytest.fail("the sitemap is not read")))
    monkeypatch.setattr(sys, "argv", ["scrape", "--refresh", "--no-db", "--only", "Boeing", "--workers", "1", *argv])
    return path


def _sitemap_gives(seen=None):
    def read(name, cfg, ok):
        if seen is not None:
            seen.append(cfg)
        return ([common.job("Boeing", "Product Manager 0", f"{BASE}Product-Manager-0_JR0", "page text", external_id="JR0"),
                 common.job("Boeing", "Product Manager 1", f"{BASE}Product-Manager-1_JR1", "page text", external_id=None),
                 common.job("Boeing", "Product Manager 99", f"{BASE}Product-Manager-99_JR99", "page text", external_id="JR99"),
                 common.job("Boeing", "Product Manager x", f"{BASE}Product-Manager-x_77", "page text", external_id=None)],
                ["its sitemap lists 100 job pages, the most it gives: the board's other postings were not read"])
    return read


def test_a_refused_board_with_no_front_end_is_read_from_its_sitemap_and_nothing_is_closed(tmp_path, monkeypatch):
    seen = []
    path = _setup(tmp_path, monkeypatch, sitemap=_sitemap_gives(seen))
    scrape.main()
    blob = json.loads(path.read_text())
    rows = {j["external_id"]: j for j in blob["jobs"]}
    assert len(rows) == 13 and not any(j.get("closed") for j in blob["jobs"]), "a new posting added, the posting without an id left out"
    assert rows["JR1"]["description"] == "page text" and rows["JR1"]["last_seen"] != "2026-10-20", "found by its job path"
    assert rows["JR1"]["extra"] == {"timeType": "Full time"} and rows["JR5"]["last_seen"] == "2026-10-20"
    assert rows["JR99"]["first_seen"] == rows["JR0"]["last_seen"] and rows["JR99"]["ats"] == "workday"
    assert blob["partial"] == ("the board refused this address; read from the board's sitemap; its sitemap lists 100 job pages, the most it "
                               "gives: the board's other postings were not read; 1 left out with no requisition id; nothing was closed")
    assert seen[0]["host"] == BOEING["host"] and isinstance(seen[0]["held"], common.Held)


def test_a_front_end_that_answers_is_read_and_the_sitemap_is_not(tmp_path, monkeypatch):
    def front(name, cfg, ok):
        assert cfg["board"] == BOEING
        return [common.job("Boeing", "Product Manager 2", f"{BASE}Product-Manager-2_JR2", "front text", external_id="JR2")]
    path = _setup(tmp_path, monkeypatch, front=front)
    scrape.main()
    blob = json.loads(path.read_text())
    assert blob["partial"] == "the board refused this address; read from the employer's radancy front end; nothing was closed"


def test_a_held_front_end_posting_counts_as_seen_and_keeps_its_row(tmp_path, monkeypatch):
    path = _setup(tmp_path, monkeypatch, front=radancy.fetch)
    blob = json.loads(path.read_text())
    row = blob["jobs"][3]
    row.update(title="Production Manager", text_seen="2026-12-16",
               extra={"timeType": "Full time", "front_url": "https://jobs.boeing.com/job/wichita/production-manager/185/1"})
    path.write_text(json.dumps(blob))
    asked = []

    def fake_get(url, **kw):
        asked.append(url)
        return answer(json.dumps({"results": '<a href="/job/wichita/production-manager/185/1"><span>Production Manager</span></a>'
                                  if "CurrentPage=1&" in url else ""}))
    monkeypatch.setattr(radancy, "get", fake_get)
    monkeypatch.setattr(radancy.time, "sleep", lambda s: None)
    monkeypatch.setitem(scrape.ROLE_SETS, "product", (lambda t: True, "jobs"))
    monkeypatch.setattr(scrape, "fresh_texts", lambda old, today, days=None: [dict(j, text_seen=j.get("text_seen") or j["last_seen"])
                                                                              for j in old["jobs"] if j.get("text_seen")])
    scrape.main()
    after = json.loads(path.read_text())
    got = {j["external_id"]: j for j in after["jobs"]}["JR3"]
    assert not any("/job/" in u for u in asked), "the held posting's page was not read"
    assert got["last_seen"] != "2026-10-20" and (got["url"], got["description"]) == (row["url"], "stored"), "seen today, its row unchanged"
    assert len(after["jobs"]) == 12 and not any(j.get("closed") for j in after["jobs"])
    assert after["partial"] == "the board refused this address; read from the employer's radancy front end; nothing was closed"


@pytest.mark.parametrize("how", ["nothing", "breaks"])
def test_a_front_end_that_fails_gives_way_to_the_sitemap(tmp_path, monkeypatch, how):
    def front(name, cfg, ok):
        if how == "breaks":
            raise ValueError("the search answered HTML")
        return []
    path = _setup(tmp_path, monkeypatch, front=front, sitemap=_sitemap_gives())
    scrape.main()
    blob = json.loads(path.read_text())
    said = "gave nothing" if how == "nothing" else "failed (ValueError)"
    assert blob["partial"].startswith(f"the board refused this address; its radancy front end {said}; read from the board's sitemap; ")
    assert not any(j.get("closed") for j in blob["jobs"])


def test_a_sitemap_that_gives_nothing_leaves_the_file_as_it_was(tmp_path, monkeypatch):
    path = _setup(tmp_path, monkeypatch, sitemap=lambda *a: ([], ["robots.txt names no sitemap for EXTERNAL_CAREERS (HTTP 404)"]))
    before = path.read_text()
    scrape.main()
    assert path.read_text() == before


def test_a_challenged_sitemap_leaves_the_file_as_it_was(tmp_path, monkeypatch):
    def read(*a):
        raise common.Refused("boeing.wd1.myworkdayjobs.com answered with a challenge")
    path = _setup(tmp_path, monkeypatch, sitemap=read)
    before = path.read_text()
    scrape.main()
    assert path.read_text() == before


@pytest.mark.parametrize("argv, config", [(["--no-sitemap"], BOEING), (["--no-fallback"], BOEING),
                                          ([], dict(BOEING, keep_queries=["Millennium"]))])
def test_no_sitemap_when_turned_off_or_for_a_narrowed_board(tmp_path, monkeypatch, argv, config):
    path = _setup(tmp_path, monkeypatch, argv=argv, config=config)
    before = path.read_text()
    scrape.main()
    assert path.read_text() == before


# -- the list of front ends --------------------------------------------------------------------------------------------

def test_every_front_end_fronts_a_workday_board_of_the_registry():
    with open(os.path.join(scrape.ROOT, scrape.FRONTS)) as f:
        fronts = json.load(f)
    boards = {(e["config"]["host"], e["config"].get("tenant"), e["config"].get("site"))
              for rs in ("product", "mba") for e in scrape._load_registry(rs) if e.get("ats") == "workday"}
    seen = set()
    for r in fronts:
        b = (r["board"]["host"], r["board"]["tenant"], r["board"]["site"])
        assert b in boards, f"{r['company']}: no Workday board {b} in the registry"
        assert b not in seen, f"{r['company']}: two front ends for one board"
        seen.add(b)
        assert r["ats"] in ("phenom", "radancy", "eightfold", "careers_sitemap") and r["config"].get("host") and r.get("verified")
        if r["ats"] == "eightfold":
            assert r["config"].get("domain")
