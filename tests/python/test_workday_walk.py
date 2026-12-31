"""The Workday adapter walks a small board whole instead of searching it once per query (pipeline/adapters/workday.py,
WALK_UNDER; PLAN.md "Workday from a home address, in a tenth of the requests"): which boards are walked, what a walk
that fails leaves, and that the sampling set and a board narrowed by its own search text keep their searches."""
from pipeline.adapters import common, workday

CFG = {"host": "h", "tenant": "t", "site": "s", "queries": [f"q{i}" for i in range(20)]}


class Board:
    """A Workday listing of n postings titled "Analyst <i>"; `total` overrides what page 0 reports, `dry_from` makes
    pages from that one come back empty, `status` answers every request with that code."""
    def __init__(self, n, total=None, dry_from=None, status=200):
        self.n, self.total, self.dry_from, self.status, self.asked = n, total, dry_from, status, []

    def post(self, url, listing=False, json=None, headers=None):
        self.asked.append((json["searchText"], json["offset"] // 20))
        if self.status != 200:
            common.listing_failed(f"POST {url}: HTTP {self.status}")
            return Resp({}, self.status)
        page = json["offset"] // 20
        ids = [] if self.dry_from is not None and page >= self.dry_from else range(json["offset"], min(self.n, json["offset"] + 20))
        return Resp({"jobPostings": [{"externalPath": f"/job/{i}", "title": f"Analyst {i}", "locationsText": "New York, NY"} for i in ids],
                     "total": (self.total or self.n) if page == 0 else 0})

    def get(self, url, headers=None):
        return Resp({"jobPostingInfo": {"title": "t", "jobDescription": "d"}})


class Resp:
    def __init__(self, body, status=200):
        self.body, self.status_code = body, status

    def json(self):
        return self.body


def fetch(monkeypatch, board, cfg=None, title_ok=lambda t: True):
    monkeypatch.setattr(workday, "post", board.post)
    monkeypatch.setattr(workday, "get", board.get)
    monkeypatch.setattr(workday.time, "sleep", lambda s: None)
    common.start_fetch()
    return workday.fetch("X", {**CFG, **(cfg or {})}, title_ok), common.listing_failures()


def test_a_small_board_is_walked_once_and_no_search_is_made(monkeypatch):
    board = Board(45)
    out, failed = fetch(monkeypatch, board)
    assert board.asked == [("", 0), ("", 1), ("", 2)], "three pages with no search text, page 0 read once"
    assert len(out) == 45 and not failed, "every posting, and the fetch is complete"


def test_the_walk_keeps_only_the_titles_the_role_set_wants(monkeypatch):
    out, _ = fetch(monkeypatch, Board(45), title_ok=lambda t: t.endswith("7"))
    assert len(out) == 4   # Analyst 7, 17, 27, 37


def test_a_board_at_the_counting_limit_or_over_is_searched(monkeypatch):
    board = Board(40, total=workday.WALK_UNDER)
    fetch(monkeypatch, board)
    assert board.asked[0] == ("", 0) and {q for q, _ in board.asked[1:]} == set(CFG["queries"]), "one question, then the searches"


def test_a_board_under_the_limit_is_walked_however_few_its_searches(monkeypatch):
    board = Board(900)
    out, failed = fetch(monkeypatch, board, {"queries": ["a", "b"]})
    assert board.asked == [("", p) for p in range(45)] and len(out) == 900 and not failed


def big(n):
    """A board of 2,000 or more: its one question with no text says so, and each search gives n results."""
    board = Board(n)
    post = board.post

    def answer(url, listing=False, json=None, headers=None):
        r = post(url, listing, json, headers)
        if json["searchText"] == "":
            r.body["total"] = workday.WALK_UNDER
        return r
    board.post = answer
    return board


def pages(board, q):
    return [p for asked, p in board.asked if asked == q]


def under(n):
    return lambda t: int(t.split()[1]) < n


def test_a_search_goes_on_past_fifteen_pages_while_it_finds_new_postings(monkeypatch):
    board = big(600)
    out, failed = fetch(monkeypatch, board, {"queries": ["a"]})
    assert pages(board, "a") == list(range(30)) and len(out) == 600 and not failed, "every result read: a complete fetch"


def test_a_search_stops_after_three_pages_that_give_nothing_new(monkeypatch):
    board = big(1600)
    out, failed = fetch(monkeypatch, board, {"queries": ["a"]}, title_ok=under(400))
    assert pages(board, "a") == list(range(23)) and len(out) == 400, "20 pages with postings to keep, then three without"
    assert failed == ["workday: stopped at the page cap for 'a'"], "results remain: the fetch is incomplete"


def test_a_search_with_nothing_new_reads_fifteen_pages_as_before(monkeypatch):
    board = big(1600)
    fetch(monkeypatch, board, {"queries": ["a", "b"]}, title_ok=under(100))
    assert pages(board, "a") == pages(board, "b") == list(range(15))


def test_a_search_ends_at_the_last_page_the_api_serves(monkeypatch):
    board = big(5000)
    _, failed = fetch(monkeypatch, board, {"queries": ["a"]})
    assert pages(board, "a") == list(range(workday.LAST_PAGE)) and len(failed) == 1


def test_the_sampling_set_keeps_its_page_limit(monkeypatch):
    board = big(600)
    _, failed = fetch(monkeypatch, board, {"queries": ["a"], "max_pages": 3, "per_role": 40})
    assert pages(board, "a") == [0, 1, 2] and len(failed) == 1


def test_a_walk_that_runs_dry_before_the_total_is_an_incomplete_fetch(monkeypatch):
    board = Board(100, dry_from=2)
    out, failed = fetch(monkeypatch, board)
    assert len(out) == 40 and len(failed) == 1 and "ran dry" in failed[0]
    assert all(q == "" for q, _ in board.asked), "no search is made after a failed walk"


def test_a_board_that_does_not_answer_is_not_searched_either(monkeypatch):
    board = Board(100, status=429)
    out, failed = fetch(monkeypatch, board)
    assert out == [] and board.asked == [("", 0)] and len(failed) == 1


def test_the_sampling_set_and_a_board_with_its_own_search_text_keep_their_searches(monkeypatch):
    for cfg in ({"max_pages": 2}, {"per_role": 5}, {"keep_queries": True}):
        board = Board(45)
        fetch(monkeypatch, board, cfg)
        assert ("", 0) not in board.asked and {q for q, _ in board.asked} == set(CFG["queries"]), cfg
