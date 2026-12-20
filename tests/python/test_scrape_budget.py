"""pipeline/scrape.py --budget-minutes: an employer not read before the budget ends keeps its file byte for byte, the
others are written, one ERROR line names the employers not read, and the run ends cleanly. The checks one by one of
a fetch already read stop at the end of the budget, and the fetch is still written. Fake adapters; no network, no
database."""
import json
import logging
import sys

import pytest

from pipeline import scrape
from pipeline.adapters import common


class Answer:
    status_code = 200
    headers = {}
    text = ""


@pytest.fixture(autouse=True)
def no_budget_after(monkeypatch):
    monkeypatch.setattr(common.SESSION, "request", lambda *a, **kw: pytest.fail("no request is sent after the budget"))
    yield
    common.set_deadline(None)


def _setup(tmp_path, monkeypatch, adapters, budget="30"):
    """One employer per (name, adapter); each has a file of twelve open postings."""
    (tmp_path / "data" / "raw" / "jobs").mkdir(parents=True, exist_ok=True)
    reg = [{"company": name, "ats": f"fake_{name.lower()}", "config": {}} for name, _ in adapters]
    (tmp_path / "data" / "registry.json").write_text(json.dumps(reg))
    paths = {}
    for name, adapter in adapters:
        old = [{"company": name, "title": f"Product Manager {k}", "url": f"https://x/{name}/{k}", "external_id": k,
                "description": "", "first_seen": "2026-10-01", "last_seen": "2026-10-20"} for k in "abcdefghijkl"]
        p = tmp_path / "data" / "raw" / "jobs" / f"{name.lower()}.json"
        p.write_text(json.dumps({"company": name, "scraped_at": "2026-10-20T00:00:00", "jobs": old}))
        paths[name] = p
        monkeypatch.setitem(scrape.ADAPTERS, f"fake_{name.lower()}", adapter)
    monkeypatch.setattr(scrape, "ROOT", str(tmp_path))
    monkeypatch.setattr(sys, "argv", ["scrape", "--refresh", "--no-db", "--workers", "1", "--budget-minutes", budget])
    return paths


def _jobs(name, keys):
    return [common.job(name, f"Product Manager {k}", f"https://x/{name}/{k}", "", external_id=k) for k in keys]


def _ends_now():
    common.set_deadline(-1)   # the budget ends while this fetch runs


def test_a_fetch_that_outlasts_the_budget_leaves_its_file_and_the_others_are_written(tmp_path, monkeypatch, caplog):
    def slow(name, cfg, ok):
        _ends_now()
        common.get("https://slow.example/jobs?page=2", listing=True)   # raises OutOfTime before it is sent
        return _jobs(name, "ab")
    paths = _setup(tmp_path, monkeypatch, [("Alpha", lambda n, c, o: _jobs(n, "abcdefgh")),
                                           ("Gamma", lambda n, c, o: _jobs(n, "abcdefghijkl")),
                                           ("Beta", slow)])
    before = paths["Beta"].read_bytes()
    caplog.set_level(logging.INFO, logger="pipeline")
    scrape.main()   # returns: the run ends cleanly
    assert paths["Beta"].read_bytes() == before, "the employer the budget cut off keeps its file byte for byte"
    alpha = json.loads(paths["Alpha"].read_text())
    assert sorted(j["external_id"] for j in alpha["jobs"] if j.get("closed")) == list("ijkl"), "a complete fetch, merged"
    assert json.loads(paths["Gamma"].read_text())["scraped_at"] != "2026-10-20T00:00:00"
    line = [r.getMessage() for r in caplog.records if r.getMessage().startswith("out of time")]
    assert line == ["out of time after 30 min (the budget): 1 of 3 employers not read; their files are as they were: Beta"]
    assert [r.levelname for r in caplog.records if r.getMessage().startswith("out of time")] == ["ERROR"]


def test_an_employer_not_started_before_the_end_is_not_fetched(tmp_path, monkeypatch, caplog):
    def first(name, cfg, ok):
        jobs = _jobs(name, "abcdefghijkl")
        _ends_now()   # the budget ends after this fetch returned
        return jobs
    paths = _setup(tmp_path, monkeypatch, [("Alpha", first),
                                           ("Beta", lambda n, c, o: pytest.fail("an employer not started is not fetched"))])
    before = paths["Beta"].read_bytes()
    caplog.set_level(logging.INFO, logger="pipeline")
    scrape.main()
    assert json.loads(paths["Alpha"].read_text())["scraped_at"] != "2026-10-20T00:00:00", "the fetch read in time is written"
    assert paths["Beta"].read_bytes() == before
    assert "out of time after 30 min (the budget): 1 of 2 employers not read; their files are as they were: Beta" in caplog.text


def test_an_adapter_that_goes_on_after_the_end_writes_nothing(tmp_path, monkeypatch):
    def swallows(name, cfg, ok):
        _ends_now()
        try:
            common.get("https://slow.example/jobs?page=2", listing=True)
        except common.OutOfTime:
            pass   # an adapter that catches it returns less than the board shows
        return _jobs(name, "ab")
    paths = _setup(tmp_path, monkeypatch, [("Beta", swallows)])
    before = paths["Beta"].read_bytes()
    scrape.main()
    assert paths["Beta"].read_bytes() == before, "ten postings would have been closed"


def test_no_budget_means_no_deadline(tmp_path, monkeypatch):
    paths = _setup(tmp_path, monkeypatch, [("Alpha", lambda n, c, o: _jobs(n, "abcdefghijkl"))], budget="0")
    scrape.main()
    assert not common.out_of_time()
    assert json.loads(paths["Alpha"].read_text())["scraped_at"] != "2026-10-20T00:00:00"


def test_checks_one_by_one_stop_at_the_end_and_the_fetch_is_written(tmp_path, monkeypatch, caplog):
    def adapter(name, cfg, ok):
        common.listing_failed("fake: stopped at the page cap")
        return _jobs(name, "abcdefgh")   # i, j, k, l missing: asked one by one
    asked, sleeps = [], []

    def still_open(company, cfg, posting):
        asked.append(posting["external_id"])
        if posting["external_id"] == "j":
            _ends_now()
            common.get(posting["url"])   # OutOfTime: never sent
        return posting["external_id"] != "i"   # i is gone
    paths = _setup(tmp_path, monkeypatch, [("Alpha", adapter)])
    monkeypatch.setitem(scrape.CHECKS, "fake_alpha", still_open)
    monkeypatch.setattr(scrape.time, "sleep", sleeps.append)
    caplog.set_level(logging.INFO, logger="pipeline")
    scrape.main()
    blob = json.loads(paths["Alpha"].read_text())
    assert asked == ["a", "b", "c", "i", "j"], "three controls, then i, then j meets the end; k and l are not asked"
    assert len(sleeps) == 1, "no wait after the end"
    rows = {j["external_id"]: j for j in blob["jobs"]}
    assert rows["i"].get("closed") and not any(rows[k].get("closed") for k in "jkl")
    assert rows["a"]["last_seen"] != "2026-10-20", "the fetch is merged and written"
    assert "4 missing postings checked one by one: 0 still open, 1 gone, 3 unknown (3 not checked: the run was out of time)" in blob["partial"]
    assert "out of time after" not in caplog.text, "an employer whose fetch was written is not among those not read"


def test_check_missing_out_of_time_in_the_controls_checks_nothing():
    old = {"jobs": [{"external_id": k, "url": f"https://x/{k}", "title": "PM"} for k in "abcd"]}
    fetched = [{"external_id": k} for k in "ab"]

    def still_open(company, cfg, posting):
        raise common.OutOfTime("the run was out of time")
    checked, note = scrape.check_missing(still_open, "Acme", {}, old, fetched)
    assert checked == {} and note == "the run was out of time before the check; 2 not checked"
