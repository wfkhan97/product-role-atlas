"""pipeline/resolve.py: where a board went, from trimmed copies of public pages served by a fake session. A redirect of
the old board to Workday is a proposal (the Kearney shape); a careers page that links a renamed Greenhouse board is
one; a site with nothing, a challenge, a board reached from a page that does not tie it to the employer and a board
named for another company go to the research list. No network."""
import json

import pytest
import requests

from pipeline import resolve


class Answer:
    def __init__(self, status=200, text="", headers=None, body=None):
        self.status_code, self.text, self.headers, self._body = status, text, headers or {"Content-Type": "text/html"}, body

    def json(self):
        if self._body is None:
            raise ValueError("no JSON")
        return self._body


class FakeSession:
    """url -> Answer; any other address does not resolve. Records every request."""

    def __init__(self, pages):
        self.pages, self.asked = pages, []

    def _answer(self, url):
        self.asked.append(url)
        if url not in self.pages:
            raise requests.ConnectionError(f"HTTPSConnectionPool(host='x', port=443): Max retries exceeded (Caused by "
                                           f"NameResolutionError(\"Failed to resolve '{url}'\"))")
        return self.pages[url]

    def get(self, url, allow_redirects=True, timeout=None, **kw):
        assert allow_redirects is False or "boards-api" in url or "api." in url, "redirects are followed by hand"
        assert timeout == resolve.TIMEOUT
        return self._answer(url)

    def post(self, url, timeout=None, **kw):
        return self._answer("POST " + url)


def _api(body):
    return Answer(body=body, headers={"Content-Type": "application/json"})


def _run(entry, pages, roles="mba", domains=None, row=None):
    s = FakeSession(pages)
    got = resolve.Employer(entry, roles, {"last_kind": "moved", "misses": 1} if row is None else row, resolve.Fetcher(session=s), domains or {}).run()
    return got, s


KEARNEY = {"company": "Kearney", "ats": "yello", "config": {"host": "kearney.recsolu.com", "board": 1}}


def test_an_old_board_that_redirects_to_workday_is_a_workday_proposal():
    got, s = _run(KEARNEY, {
        # as answered on 2026-12-20: the default port in the address
        "https://kearney.recsolu.com/job_boards/1": Answer(302, headers={"Location": "https://kearney.wd504.myworkdayjobs.com:443/External"}),
        "https://kearney.wd504.myworkdayjobs.com/External": Answer(200, "<html><title>Careers</title></html>"),
        "POST https://kearney.wd504.myworkdayjobs.com/wday/cxs/kearney/External/jobs":
            _api({"total": 2, "jobPostings": [{"title": "Office Assistant"}, {"title": "Manager, Corporate Strategy"}]}),
    })
    assert got["new"] == {"ats": "workday", "config": {"host": "kearney.wd504.myworkdayjobs.com", "tenant": "kearney", "site": "External"}}
    assert got["found"] == resolve.REDIRECT and got["verified"] == "Manager, Corporate Strategy"
    assert got["old"] == {"ats": "yello", "config": KEARNEY["config"], "url": "https://kearney.recsolu.com/job_boards/1"}
    assert got["health"] == {"kind": "moved", "misses": 1}
    assert not any("kearney.com" in u for u in s.asked), "the first verified candidate ends the search"


NOTHING = {"company": "Nothing", "ats": "greenhouse", "config": {"board": "nothing"}, "website": "https://www.nothing.tech"}
GONE = {"https://job-boards.greenhouse.io/nothing": Answer(404, "<html>Page not found</html>"),
        "https://boards.greenhouse.io/nothing": Answer(301, headers={"Location": "https://job-boards.greenhouse.io/nothing"})}


def test_a_careers_page_on_the_employers_site_that_links_a_renamed_greenhouse_board_is_a_proposal():
    got, s = _run(NOTHING, dict(GONE, **{
        "https://www.nothing.tech": Answer(200, '<a href="./careers">Careers</a><a href="https://www.linkedin.com/company/x/jobs">Jobs</a>'),
        "https://www.nothing.tech/careers": Answer(200, '<p>Join us</p><a href="https://boards.greenhouse.io/nothingtechnology">Open roles</a>'),
        "https://boards-api.greenhouse.io/v1/boards/nothingtechnology/jobs": _api({"jobs": [{"title": "Product Manager, Subscriptions"}]}),
        "https://boards-api.greenhouse.io/v1/boards/nothingtechnology": _api({"name": "Nothing Technology"}),
    }), roles="product")
    assert got["new"] == {"ats": "greenhouse", "config": {"board": "nothingtechnology"}}
    assert got["found"] == "https://www.nothing.tech/careers" and got["verified"] == "Product Manager, Subscriptions"


def test_a_site_with_no_board_goes_to_research_with_what_was_tried():
    got, s = _run(NOTHING, dict(GONE, **{"https://www.nothing.tech": Answer(200, "<p>Phones and earbuds</p>")}))
    assert "new" not in got and got["kind"] == "moved" and got["candidates"] == []
    assert got["tried"][:3] == ["https://job-boards.greenhouse.io/nothing → HTTP 404",
                                "https://boards.greenhouse.io/nothing → HTTP 404 via 1 redirect(s) to https://job-boards.greenhouse.io/nothing",
                                "https://www.nothing.tech → HTTP 200: no known board found"]
    assert "https://careers.nothing.tech → the name does not resolve" in got["tried"]
    assert len([u for u in s.asked if "nothing.tech" in u]) <= resolve.MAX_PAGES


def test_a_challenge_ends_the_employer_as_blocked():
    got, s = _run(NOTHING, dict(GONE, **{"https://www.nothing.tech": Answer(403, "<html>Just a moment</html>", {"Cf-Mitigated": "challenge"})}))
    assert "new" not in got and got["tried"][-1] == "https://www.nothing.tech → HTTP 403 (a challenge page): blocked"
    assert s.asked[-1] == "https://www.nothing.tech", "nothing more is asked of the employer"


def test_a_board_reached_from_a_page_that_does_not_tie_it_to_the_employer_is_not_a_proposal():
    """Formation's Ashby board is gone; the 404 page of the board host names another company's board."""
    entry = {"company": "Formation", "ats": "ashby", "config": {"board": "formation"}}
    got, s = _run(entry, {
        "https://jobs.ashbyhq.com/formation": Answer(404, '<a href="https://jobs.ashbyhq.com/formationbio">Formation Bio</a>'),
        "https://api.ashbyhq.com/posting-api/job-board/formationbio": _api({"jobs": [{"title": "Product Manager"}]}),
    }, roles="product")
    assert "new" not in got and got["tried"][-1] == "no website on record"
    assert got["candidates"] == [{"ats": "ashby", "config": {"board": "formationbio"}, "found": "https://jobs.ashbyhq.com/formation",
                                  "why": "verified, but reached from a page that does not tie it to the employer"}]


def test_a_greenhouse_board_named_for_another_company_is_not_a_proposal():
    entry = {"company": "Apollo.io", "ats": "greenhouse", "config": {"board": "apolloio"}, "website": "https://www.apollo.io/"}
    got, s = _run(entry, {
        "https://job-boards.greenhouse.io/apolloio": Answer(404), "https://boards.greenhouse.io/apolloio": Answer(404),
        "https://www.apollo.io/": Answer(200, '<a href="https://job-boards.greenhouse.io/apollo">Jobs</a>'),
        "https://boards-api.greenhouse.io/v1/boards/apollo/jobs": _api({"jobs": [{"title": "Senior Product Manager"}]}),
        "https://boards-api.greenhouse.io/v1/boards/apollo": _api({"name": "Apollo Global Management"}),
    }, roles="product")
    assert "new" not in got
    assert got["candidates"][0]["why"] == "verified, but the board is named 'Apollo Global Management'"


def test_the_website_comes_from_the_row_else_the_employer_lists():
    assert resolve.website_of({"company": "Cursor", "website": "cursor.com/home"}, {}) == "https://cursor.com/home"
    assert resolve.website_of({"company": "Kearney"}, {"Kearney": "kearney.com"}) == "https://kearney.com"
    assert resolve.website_of({"company": "X"}, {}) is None
    assert resolve.site_of("https://careers.example.co.uk/jobs") == "example.co.uk" and resolve.site_of("www.nothing.tech") == "nothing.tech"


def test_the_public_board_url_of_each_family():
    assert resolve.board_urls("greenhouse", {"board": "amca"}) == ["https://job-boards.greenhouse.io/amca", "https://boards.greenhouse.io/amca"]
    assert resolve.board_urls("lever", {"board": "tryriot"}) == ["https://jobs.lever.co/tryriot"]
    assert resolve.board_urls("ashby", {"board": "cursor"}) == ["https://jobs.ashbyhq.com/cursor"]
    assert resolve.board_urls("yello", {"host": "kearney.recsolu.com", "board": 1}) == ["https://kearney.recsolu.com/job_boards/1"]
    assert resolve.board_urls("jibe", {"host": "jobs.booking.com"}) == ["https://jobs.booking.com/"]
    assert resolve.board_urls("workday", {"host": "a.wd5.myworkdayjobs.com", "tenant": "a", "site": "Ext"}) == ["https://a.wd5.myworkdayjobs.com/Ext"]
    assert resolve.board_urls("google", {}) == []


def test_whom_from_health_and_never_a_block():
    reg = [{"company": n, "ats": "greenhouse", "config": {"board": n.lower()}} for n in ("A", "B", "C", "D", "E", "F")]
    rows = {"a": {"last_kind": "moved", "misses": 1}, "b": {"last_kind": "timeout", "misses": 2},
            "c": {"last_kind": "timeout", "misses": 3}, "d": {"last_kind": "refused", "misses": 5},
            "e": {"last_kind": "dns", "misses": 1}, "f": {"last_kind": "ok", "misses": 0}}
    picked, never = resolve.chosen(reg, rows, from_health=True)
    assert [e["company"] for e, _ in picked] == ["A", "C", "E"] and never == []
    picked, never = resolve.chosen(reg, rows, only=["B", "D", "F"])
    assert [e["company"] for e, _ in picked] == ["B", "F"] and never == ["D"], "a refused employer is never probed"


def test_the_file_is_rewritten_only_when_more_than_its_date_changed(tmp_path):
    p = str(tmp_path / "board_proposals_mba.json")
    assert resolve.stable_write(p, {"date": "2026-12-20", "proposals": [], "needs_research": [{"company": "X"}]})
    before = open(p, "rb").read()
    assert not resolve.stable_write(p, {"date": "2026-12-27", "proposals": [], "needs_research": [{"company": "X"}]})
    assert open(p, "rb").read() == before
    assert resolve.stable_write(p, {"date": "2026-12-27", "proposals": [], "needs_research": []})
    assert json.load(open(p))["date"] == "2026-12-27"


def test_an_employer_not_reached_before_the_deadline_keeps_its_last_entry():
    prev = {"proposals": [{"company": "B", "new": {"ats": "lever"}}], "needs_research": []}
    reg = [({"company": n, "ats": "greenhouse", "config": {"board": n.lower()}}, {}) for n in ("A", "B")]
    fetcher = resolve.Fetcher(session=FakeSession({}), deadline=0)   # already past
    props, research, late = resolve.resolve_all(reg, "mba", fetcher, {}, prev)
    assert late == ["A", "B"] and props == prev["proposals"] and research == []


def test_the_cli_needs_names_or_the_health(monkeypatch):
    with pytest.raises(SystemExit):
        resolve.main(["--roles", "mba"])


def test_a_website_that_redirects_to_a_new_domain_ties_that_domain_to_the_employer():
    """Liberate's website on record (liberateinc.com) answers from liberate.ai: its careers page there is the employer's."""
    entry = {"company": "Liberate", "ats": "greenhouse", "config": {"board": "liberate"}, "website": "https://www.liberateinc.com/"}
    got, s = _run(entry, {
        "https://job-boards.greenhouse.io/liberate": Answer(404), "https://boards.greenhouse.io/liberate": Answer(404),
        "https://www.liberateinc.com/": Answer(301, headers={"Location": "https://www.liberate.ai/"}),
        "https://www.liberate.ai/": Answer(200, '<a href="/careers">Careers</a><a href="/fonts/x.woff2">f</a>'),
        "https://www.liberate.ai/careers": Answer(200, '<a href="https://jobs.ashbyhq.com/liberateai">Open roles</a>'),
        "https://api.ashbyhq.com/posting-api/job-board/liberateai": _api({"jobs": [{"title": "Product Manager, Claims"}]}),
    }, roles="product", row={})
    assert got["new"] == {"ats": "ashby", "config": {"board": "liberateai"}} and got["found"] == "https://www.liberate.ai/careers"
    assert got["health"] is None, "no health record: a run with --only and no database"
    assert not any(u.endswith(".woff2") for u in s.asked)
