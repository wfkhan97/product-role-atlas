"""pipeline/adapters/common.py: the HTML stripper every adapter uses, and the retry loop around every request.
No network: the session's request method is replaced by a fake."""
import logging

import pytest
import requests

from pipeline.adapters import common
from pipeline.adapters.common import strip_html


# ---------- strip_html ----------
def test_strip_html_decodes_entities_and_drops_nested_tags():
    assert strip_html("<p>Hello &amp; <b>welcome</b> to <a href='x'>Acme</a></p>") == "Hello & welcome to Acme"


def test_strip_html_turns_breaks_and_list_items_into_lines():
    assert strip_html("one<br>two<br/>three") == "one\ntwo\nthree"
    assert strip_html("<ul><li>one</li><li>two</li></ul>") == "- one\n- two"
    assert strip_html("<p>a</p><p>b</p><div>c</div>") == "a\nb\nc"


def test_strip_html_drops_script_and_style_with_their_content():
    assert strip_html("start<script type='text/javascript'>alert(1)</script> middle <STYLE>p { color: red }</style>end") == "start middle end"


def test_strip_html_decodes_a_doubly_encoded_posting():
    assert strip_html("&lt;p&gt;double &amp;amp; encoded&lt;/p&gt;") == "double & encoded"


def test_strip_html_collapses_blank_lines_and_spaces():
    assert strip_html("  a   b \n\n\n\n c  ") == "a b\n\nc"


def test_strip_html_of_nothing_is_an_empty_string():
    assert strip_html(None) == "" and strip_html("") == ""


# ---------- get and post: retries, 429s, what is logged ----------
class Answer:
    def __init__(self, status, headers=None):
        self.status_code = status
        self.headers = headers or {}


CHALLENGE = (429, {"Cf-Mitigated": "challenge"})   # Cloudflare's "Security Check" page, as Workday's front sends it


@pytest.fixture
def no_sleep(monkeypatch):
    waits = []
    monkeypatch.setattr(common.time, "sleep", waits.append)
    common.STATS.clear()
    common._answers.clear()
    common._challenged.clear()
    return waits


def fake_request(script):
    """A session method that plays `script` in order: an int is a status code, a (status, headers) pair an answer
    with those headers, an exception class is raised."""
    calls = []

    def request(method, url, **kw):
        calls.append((method, url, kw))
        step = script[len(calls) - 1]
        if isinstance(step, type) and issubclass(step, Exception):
            raise step("connection reset")
        return Answer(*step) if isinstance(step, tuple) else Answer(step)
    return request, calls


def test_get_waits_on_429_twice_then_returns_the_answer(monkeypatch, no_sleep):
    request, calls = fake_request([429, 429, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    assert common.get("https://board.example/jobs").status_code == 200
    assert len(calls) == 3 and no_sleep == [5, 10], "5 seconds, then 10"
    assert common.STATS["429"] == 2 and common.STATS["requests"] == 3 and common.STATS["retries"] == 0


def test_get_returns_the_third_429_rather_than_wait_again(monkeypatch, no_sleep):
    request, calls = fake_request([429, 429, 429])
    monkeypatch.setattr(common.SESSION, "request", request)
    assert common.get("https://board.example/jobs").status_code == 429
    assert len(calls) == 3 and common.STATS["429"] == 2


def test_post_retries_a_network_error_twice_then_raises(monkeypatch, no_sleep):
    request, calls = fake_request([requests.ConnectionError, requests.ConnectionError, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    assert common.post("https://board.example/search", json={"q": "x"}).status_code == 200
    assert calls[0][0] == "POST" and calls[0][2]["json"] == {"q": "x"} and calls[0][2]["timeout"] == (10, 30)
    assert common.STATS["retries"] == 2 and no_sleep == [2, 2]
    request, calls = fake_request([requests.ConnectionError] * 3)
    monkeypatch.setattr(common.SESSION, "request", request)
    with pytest.raises(requests.ConnectionError):
        common.get("https://board.example/jobs")
    assert len(calls) == 3


def test_retry_warnings_name_the_url_and_never_the_headers(monkeypatch, no_sleep, caplog):
    request, _ = fake_request([429, requests.ConnectionError, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    caplog.set_level(logging.WARNING, logger="pipeline")
    common.get("https://board.example/jobs", headers={"Authorization": "Bearer SECRET-TOKEN-VALUE", "X-Api-Key": "SECRET-KEY-VALUE"})
    assert [r.levelname for r in caplog.records] == ["WARNING", "WARNING"]
    assert "https://board.example/jobs" in caplog.text
    assert "SECRET" not in caplog.text and "Authorization" not in caplog.text


def test_a_5xx_is_waited_on_like_a_429(monkeypatch, no_sleep):
    request, calls = fake_request([503, 502, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    assert common.get("https://board.example/jobs").status_code == 200
    assert no_sleep == [5, 10] and common.STATS["5xx"] == 2


def test_a_listing_page_that_fails_is_recorded_and_a_detail_page_is_not(monkeypatch, no_sleep):
    common.start_fetch()
    request, _ = fake_request([404, 500, 500, 500, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    common.get("https://board.example/job/1")                      # a detail page: its 404 decides nothing
    common.post("https://board.example/search", listing=True)      # three 500s: the page is not read
    common.get("https://board.example/search?page=2", listing=True)
    assert common.listing_failures() == ["POST https://board.example/search: HTTP 500"]
    common.listing_failed("phenom: no jobs key for 'analyst'")
    assert len(common.listing_failures()) == 2
    common.start_fetch()
    assert common.listing_failures() == [], "each employer's fetch starts clean"


def test_listing_failures_are_kept_per_thread():
    import threading
    common.start_fetch()
    common.listing_failed("this thread")
    seen = []
    t = threading.Thread(target=lambda: (common.start_fetch(), seen.append(common.listing_failures())))
    t.start(); t.join()
    assert seen == [[]] and common.listing_failures() == ["this thread"]


# ---------- a site that refuses this address ----------
def test_a_site_that_answers_429_to_most_requests_is_refused_and_no_longer_asked(monkeypatch, no_sleep):
    request, calls = fake_request([429] * 200)
    monkeypatch.setattr(common.SESSION, "request", request)
    for _ in range(16):   # three tries each: 48 answers, all 429, under REFUSE_MIN
        assert common.get("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/jobs").status_code == 429
    assert not common.refused("acme.wd5.myworkdayjobs.com")
    with pytest.raises(common.Refused):   # the 50th answer tips it: the third try is not made
        common.get("https://other.wd1.myworkdayjobs.com/wday/cxs/other/jobs")
    assert len(calls) == 50 and common.refused("https://third.wd3.myworkdayjobs.com/x")
    with pytest.raises(common.Refused):
        common.post("https://third.wd3.myworkdayjobs.com/x")
    assert len(calls) == 50, "a refused site is not asked again"
    assert common.refusals() == {"myworkdayjobs.com": (50, 50)}
    assert not common.refused("https://boards.greenhouse.io/acme"), "another site is not touched"


def test_a_site_with_some_429s_among_many_answers_is_not_refused(monkeypatch, no_sleep):
    request, _ = fake_request(([429] + [200] * 9) * 30)   # one in ten, as a home address meets on a long run
    monkeypatch.setattr(common.SESSION, "request", request)
    for _ in range(200):
        common.get("https://acme.wd5.myworkdayjobs.com/jobs")
    assert not common.refused("https://acme.wd5.myworkdayjobs.com/jobs") and common.refusals() == {}


def test_a_challenge_ends_that_board_host_at_once_and_leaves_the_other_boards_of_the_site(monkeypatch, no_sleep):
    request, calls = fake_request([CHALLENGE, 200, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    with pytest.raises(common.Refused):
        common.post("https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/External/jobs", listing=True)
    assert len(calls) == 1 and no_sleep == [], "a challenge is not waited on and not asked again"
    assert common.refused("acme.wd5.myworkdayjobs.com") and common.challenged() == ["acme.wd5.myworkdayjobs.com"]
    with pytest.raises(common.Refused):
        common.get("https://acme.wd5.myworkdayjobs.com/External/job/x")
    assert len(calls) == 1, "the challenged host is not asked again"
    assert not common.refused("other.wd1.myworkdayjobs.com"), "another board of the same site goes on"
    assert common.get("https://other.wd1.myworkdayjobs.com/wday/cxs/other/jobs").status_code == 200
    assert common.refusals() == {} and common.STATS["challenged"] == 1 and common.STATS["429"] == 0


def test_challenges_do_not_count_toward_refusing_the_whole_site(monkeypatch, no_sleep):
    request, calls = fake_request([CHALLENGE] * 60 + [200])
    monkeypatch.setattr(common.SESSION, "request", request)
    for i in range(60):
        with pytest.raises(common.Refused):
            common.get(f"https://t{i}.wd1.myworkdayjobs.com/wday/cxs/t{i}/jobs")
    assert len(common.challenged()) == 60 and common.refusals() == {}
    assert common.get("https://answers.wd1.myworkdayjobs.com/wday/cxs/answers/jobs").status_code == 200


def test_a_plain_429_is_not_a_challenge(monkeypatch, no_sleep):
    request, calls = fake_request([429, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    assert common.get("https://acme.wd5.myworkdayjobs.com/jobs").status_code == 200
    assert common.challenged() == [] and no_sleep == [5]


def test_site_of_is_the_last_two_labels_of_the_host():
    assert common.site_of("https://acme.wd5.myworkdayjobs.com/wday/cxs") == "myworkdayjobs.com"
    assert common.site_of("acme.wd5.myworkdayjobs.com") == "myworkdayjobs.com"
    assert common.site_of("https://Boards.Greenhouse.io:443/x") == "greenhouse.io"
    assert common.site_of("") == ""



def test_an_adapters_own_timeout_is_kept(monkeypatch, no_sleep):
    request, calls = fake_request([200])
    monkeypatch.setattr(common.SESSION, "request", request)
    common.get("https://board.example/jobs", timeout=90)
    assert calls[0][2]["timeout"] == 90


# ---------- the breaker: a board whose listing pages all answer server errors ----------
@pytest.fixture
def fetch(no_sleep):
    common.start_fetch()
    yield no_sleep
    common.start_fetch()


def test_three_listing_pages_in_a_row_that_fail_with_none_read_raise_board_down(monkeypatch, fetch):
    request, calls = fake_request([504] * 9)
    monkeypatch.setattr(common.SESSION, "request", request)
    for q in ("a", "b"):
        assert common.get(f"https://acme.icims.com/jobs/search?q={q}", listing=True).status_code == 504
    with pytest.raises(common.BoardDown, match=r"3 listing pages in a row answered HTTP 504 and none was read \(acme.icims.com\)"):
        common.get("https://acme.icims.com/jobs/search?q=c", listing=True)
    assert len(calls) == 9 and fetch == [5, 10] * 3, "each page had its three tries"
    with pytest.raises(common.BoardDown):
        common.get("https://acme.icims.com/jobs/1")   # nothing more is asked in this fetch
    assert len(calls) == 9 and common.board_down()
    common.start_fetch()
    assert common.board_down() is None, "the next employer's fetch starts clean"


def test_a_board_that_dies_mid_fetch_goes_on_with_one_try_and_no_wait(monkeypatch, fetch):
    request, calls = fake_request([200] + [504] * 9 + [504, 504] + [200] + [504, 504, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    common.get("https://b.example/search?page=1", listing=True)          # read
    for page in (2, 3, 4):
        common.get(f"https://b.example/search?page={page}", listing=True)  # three tries each, then the third in a row
    assert len(calls) == 10 and fetch == [5, 10] * 3
    del fetch[:]
    for page in (5, 6):
        assert common.get(f"https://b.example/search?page={page}", listing=True).status_code == 504
    assert len(calls) == 12 and fetch == [], "one try a page, no wait"
    assert common.get("https://b.example/search?page=7", listing=True).status_code == 200
    assert common.get("https://b.example/search?page=8", listing=True).status_code == 200
    assert len(calls) == 16 and fetch == [5, 10], "a page read resets the count: page 8 has its tries again"
    assert common.board_down() is None


def test_a_4xx_or_a_detail_page_does_not_count(monkeypatch, fetch):
    request, calls = fake_request([500] * 6 + [404] + [500] * 6 + [500] * 6 + [500] * 3)
    monkeypatch.setattr(common.SESSION, "request", request)
    for q in "ab":
        common.get(f"https://b.example/search?q={q}", listing=True)   # two failed in a row
    common.get("https://b.example/search?q=c", listing=True)           # a 404: the board answered, the run ends
    for q in "de":
        common.get(f"https://b.example/search?q={q}", listing=True)   # two in a row again
    for k in (1, 2):
        common.get(f"https://b.example/job/{k}")                       # detail pages: not listing pages
    with pytest.raises(common.BoardDown):
        common.get("https://b.example/search?q=f", listing=True)      # the third in a row


def test_network_errors_count_as_failed_listing_pages(monkeypatch, fetch):
    request, calls = fake_request([requests.ConnectTimeout] * 9)
    monkeypatch.setattr(common.SESSION, "request", request)
    for q in "ab":
        with pytest.raises(requests.ConnectTimeout):
            common.get(f"https://b.example/search?q={q}", listing=True)
    with pytest.raises(common.BoardDown, match="answered ConnectTimeout"):
        common.get("https://b.example/search?q=c", listing=True)


def test_a_failed_endpoint_then_one_that_answers_is_not_a_board_down(monkeypatch, fetch):
    # SuccessFactors: the search page, then the RSS feed of the same query; the feed answers
    request, calls = fake_request([500] * 6 + [200] + [500] * 6 + [200])
    monkeypatch.setattr(common.SESSION, "request", request)
    for q in "ab":
        common.get(f"https://sf.example/search/?q={q}", listing=True)
        common.get(f"https://sf.example/search/?q={q}&page=2", listing=True)
        common.get(f"https://sf.example/services/rss/job/?keywords={q}", listing=True)
    assert common.board_down() is None


# ---------- the budget ----------
@pytest.fixture
def budget(no_sleep):
    common.start_fetch()
    yield no_sleep
    common.set_deadline(None)
    common.start_fetch()


def test_no_request_is_sent_after_the_end_of_the_budget(monkeypatch, budget):
    request, calls = fake_request([200])
    monkeypatch.setattr(common.SESSION, "request", request)
    common.set_deadline(-1)
    assert common.out_of_time()
    with pytest.raises(common.OutOfTime):
        common.get("https://b.example/jobs")
    assert calls == [] and common.fetch_timed_out()


def test_a_retry_wait_that_would_end_after_the_budget_is_not_started(monkeypatch, budget):
    request, calls = fake_request([503, 503, 200])
    monkeypatch.setattr(common.SESSION, "request", request)
    common.set_deadline(7)   # time for the first wait (5 s), not for the second (10 s)
    t = [common.time.monotonic()]
    monkeypatch.setattr(common.time, "monotonic", lambda: t[0])
    monkeypatch.setattr(common.time, "sleep", lambda s: (budget.append(s), t.__setitem__(0, t[0] + s)))
    with pytest.raises(common.OutOfTime):
        common.get("https://b.example/jobs")
    assert len(calls) == 2 and budget == [5]
    common.set_deadline(None)
    assert not common.out_of_time()


def test_a_yello_board_that_answers_from_another_host_has_moved(monkeypatch):
    """Kearney's Yello board answered from its Workday board on 2026-12-19: the employer moved, not a broken page."""
    import pytest
    from pipeline.adapters import common, yello

    class Answer:
        status_code = 200
        url = "https://kearney.wd504.myworkdayjobs.com/External"
        text = "<html>Workday</html>"

        def raise_for_status(self):
            pass
    monkeypatch.setattr(yello, "get", lambda *a, **k: Answer())
    with pytest.raises(common.Moved, match="redirects to https://kearney.wd504.myworkdayjobs.com/External"):
        yello.fetch("Kearney", {"host": "kearney.recsolu.com", "board": 1}, lambda t: True)
    Answer.url = "https://kearney.recsolu.com/job_boards/1"
    with pytest.raises(RuntimeError, match="no search URL"):   # the same host: the page itself is read as before
        yello.fetch("Kearney", {"host": "kearney.recsolu.com", "board": 1}, lambda t: True)
