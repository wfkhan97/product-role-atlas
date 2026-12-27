"""The Workable and Kula adapters, on answers cut down from the boards read on 2026-12-27 (Clarkston Consulting's
widget answer; Nothing's careers page and its page data), and the hand file that gives a backlog file to the employer
whose board it was read from. No network."""
import json

import pytest
import requests

from pipeline import discover, extract, resolve, scrape
from pipeline.adapters import CHECKS, kula, workable


def answer(body, status=200):
    r = requests.Response()
    r.status_code = status
    r._content = body.encode("utf-8")
    r.encoding = "utf-8"
    return r


def serve(monkeypatch, module, pages):
    """The module's get() answers from {url: (body, status)}; returns the list of URLs it asked."""
    asked = []

    def get(url, **kw):
        asked.append(url)
        return answer(*pages[url])
    monkeypatch.setattr(module, "get", get)
    return asked


# -- Workable ----------------------------------------------------------------------------------------------------------

def row(title, code, city, state):
    return {"title": title, "shortcode": code, "url": f"https://apply.workable.com/j/{code}", "city": city, "state": state,
            "country": "United States", "department": "Data", "employment_type": "Full-time", "telecommuting": False,
            "published_on": "2026-11-25", "description": "<p>Lead &amp; build</p>"}


CLARKSTON = "https://apply.workable.com/api/v1/widget/accounts/clarkston-consulting?details=true"


def test_workable_joins_the_cities_of_one_posting(monkeypatch):
    jobs = [row("Data Engineering Consultant", "7343776ADE", "Austin", "Texas"),
            row("Data Engineering Consultant", "7343776ADE", "Raleigh", "North Carolina"),
            row("Office Manager", "C853F1981B", "Durham", "North Carolina")]
    asked = serve(monkeypatch, workable, {CLARKSTON: (json.dumps({"name": "Clarkston Consulting", "jobs": jobs}), 200)})
    out = workable.fetch("Clarkston Consulting", {"account": "clarkston-consulting"}, lambda t: "Engineering" in t)
    assert asked == [CLARKSTON]
    assert [(j["external_id"], j["location"], j["description"], j["posted"]) for j in out] == [
        ("7343776ADE", "Austin, Texas, United States; Raleigh, North Carolina, United States", "Lead & build", "2026-11-25")]


def test_workable_an_account_that_is_gone_fails_the_fetch(monkeypatch):
    serve(monkeypatch, workable, {CLARKSTON: ("{}", 404)})
    with pytest.raises(requests.HTTPError):
        workable.fetch("Clarkston Consulting", {"account": "clarkston-consulting"}, lambda t: True)


# -- Kula --------------------------------------------------------------------------------------------------------------

BASE = "https://careers.kula.ai/nothing"
VP, PM = "58877-vice-president-of-engineering-ai", "59045-product-manager-subscription-products"


def post(jid, title, text, *places):
    return {"id": jid, "account_id": 1558, "title": title, "listed": True, "launch_at": "2026-07-17T10:59:17.000Z",
            "ats_job": {"job_description": text, "workplace": "office", "work_type_name": "Full time",
                        "ats_department": {"id": 1, "name": "Labs"}, "offices": [{"location": p} for p in places]}}


def kula_page(posts, texts, slugs):
    """The page as Kula writes it: a link per posting, and the data in script pushes, cut at any character. A text row
    has no line break after it, so the next row starts right behind the text."""
    rows = "1:\"$Sreact.fragment\"\n" + "".join(f"{k}:T{len(v.encode()):x},{v}" for k, v in texts.items())
    rows += "5:" + json.dumps({"jobs": posts}, separators=(",", ":"), ensure_ascii=False) + "\n"
    cut = len(rows) // 2
    pushes = "".join(f"<script>self.__next_f.push([1,{json.dumps(p)}])</script>" for p in (rows[:cut], rows[cut:]))
    return "".join(f'<a href="/nothing/{s}">Apply Now</a>' for s in slugs) + pushes


def test_kula_reads_the_board_and_its_texts_from_one_page(monkeypatch):
    # the first text ends in a hex digit and names another row: a search for "29:T" would go wrong, the walk does not
    page = kula_page([post(58877, "Vice President of Engineering (AI)", "$28", "London, England, United Kingdom", "San Francisco, California, United States"),
                      post(59045, "Product Manager, Subscription Products", "$29", "London, England, United Kingdom")],
                     {"28": "<p>We’re “Nothing” 29:T3,abc</p> cafe", "29": "<p>Own subscriptions</p>"}, [VP, PM])
    asked = serve(monkeypatch, kula, {BASE: (page, 200)})
    out = kula.fetch("Nothing", {"account": "nothing"}, lambda t: True)
    assert asked == [BASE]
    assert [j["external_id"] for j in out] == ["58877", "59045"]
    assert out[0]["location"] == "London, England, United Kingdom; San Francisco, California, United States"
    assert out[0]["url"] == f"{BASE}/{VP}" and out[0]["extra"]["department"] == "Labs"
    assert out[0]["description"].startswith("We’re “Nothing”") and out[0]["description"].endswith("cafe")
    assert out[1]["description"] == "Own subscriptions"


def test_kula_reads_the_job_page_when_the_text_is_not_in_the_data(monkeypatch):
    ld = '<script type="application/ld+json">' + json.dumps({"@type": "JobPosting", "description": "<p>From the page</p>"}) + "</script>"
    page = kula_page([post(59045, "Product Manager, Subscription Products", "$77")], {}, [PM])
    serve(monkeypatch, kula, {BASE: (page, 200), f"{BASE}/{PM}": (ld, 200)})
    assert kula.fetch("Nothing", {"account": "nothing"}, lambda t: True)[0]["description"] == "From the page"


@pytest.mark.parametrize("page", ["<html>a new page</html>", kula_page([post(58877, "VP", "$28")], {}, [VP, PM])])
def test_kula_a_page_it_cannot_read_fails_and_is_not_an_empty_board(monkeypatch, page):
    serve(monkeypatch, kula, {BASE: (page, 200)})
    with pytest.raises(RuntimeError):
        kula.fetch("Nothing", {"account": "nothing"}, lambda t: True)


def test_kula_only_a_missing_job_page_says_a_posting_is_gone(monkeypatch):
    url = f"{BASE}/{PM}"
    for status, said in ((404, False), (200, None), (500, None)):
        serve(monkeypatch, kula, {url: ("", status)})
        assert CHECKS["kula"]("Nothing", {"account": "nothing"}, {"url": url}) is said
    assert CHECKS["kula"]("Nothing", {"account": "nothing"}, {"url": "https://boards.greenhouse.io/nothing/jobs/1"}) is None


# -- finding the boards ------------------------------------------------------------------------------------------------

def test_both_boards_are_found_on_a_careers_page():
    text = ('<a href="https://apply.workable.com/clarkston-consulting/">Jobs</a> <a href="https://careers.kula.ai/nothing">Jobs</a>'
            ' https://apply.workable.com/api/v1/widget https://apply.workable.com/j/7343776ADE')
    found = [f for f in discover.detect(text, "https://example.com/careers") if f[0] in ("workable", "kula")]
    assert found == [("workable", {"account": "clarkston-consulting"}), ("kula", {"account": "nothing"})]
    assert resolve.board_urls("workable", {"account": "riot"}) == ["https://apply.workable.com/riot/"]
    assert resolve.board_urls("kula", {"account": "nothing"}) == [BASE]


# -- a file read from another employer's board -------------------------------------------------------------------------

@pytest.mark.parametrize("ats, names", [("unsupported", {"Formation Bio"}), ("ashby", {"Formation", "Formation Bio"})])
def test_a_file_read_from_another_employers_board_is_that_employers(monkeypatch, tmp_path, ats, names):
    text = "Formation Bio runs clinical trials with software and data. " * 10
    folder = tmp_path / "data" / "raw" / "jobs"
    folder.mkdir(parents=True)
    job = lambda title, n: {"title": title, "url": f"https://x.test/{n}", "external_id": str(n), "description": text, "location": ""}
    (folder / "formation-bio.json").write_text(json.dumps({"company": "Formation Bio", "scraped_at": "2026-12-27", "jobs": [job("Product Manager, Trials", 1)]}))
    (folder / "formation.json").write_text(json.dumps({"company": "Formation", "scraped_at": "2026-12-27", "jobs": [job("Product Manager, Trials", 2), job("Senior Product Manager", 3)]}))
    monkeypatch.setattr(extract, "ROOT", str(tmp_path))
    monkeypatch.setattr(extract, "BACKLOG_OWNERS", {"Formation": "Formation Bio"})
    monkeypatch.setattr(scrape, "load_registry", lambda roles="product": [
        {"company": "Formation Bio", "ats": "greenhouse"}, {"company": "Formation", "ats": ats}])
    got = [(c, j["title"]) for c, _, j, _, _ in extract.postings("product")]
    assert {c for c, _ in got} == names
    if ats == "unsupported":   # the repost is one posting, and the one only this file has is kept
        assert got == [("Formation Bio", "Product Manager, Trials"), ("Formation Bio", "Senior Product Manager")]
