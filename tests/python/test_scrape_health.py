"""pipeline/scrape.py and the employer health: one outcome per employer tried on every path (written in full, written in
part, failed, board down, refused before and during the fetch, out of time before and during), written by --outcomes,
recorded only with the database on; --failing selects by the health rows, with any --only names; an employer that
moved to another family closes its old board's postings on a complete fetch from the new one. Fake adapters; no
network, no database."""
import json
import logging
import sys

import pytest
import requests

from pipeline import health, scrape
from pipeline.adapters import common


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    monkeypatch.setattr(common.SESSION, "request", lambda *a, **kw: pytest.fail("no request leaves a test"))
    common._answers.clear()
    common._challenged.clear()
    common._challenged_public.clear()
    yield
    common.set_deadline(None)
    common._challenged.clear()


def _jobs(name, keys, ats=None):
    out = [common.job(name, f"Product Manager {k}", f"https://x/{name}/{k}", "", external_id=k) for k in keys]
    return out


def _setup(tmp_path, monkeypatch, adapters, argv=(), old_ats=None, configs=None):
    """One employer per (name, adapter), each with a file of twelve open postings."""
    (tmp_path / "data" / "raw" / "jobs").mkdir(parents=True, exist_ok=True)
    reg = [{"company": name, "ats": f"fake_{name.lower()}", "config": (configs or {}).get(name, {})} for name, _ in adapters]
    (tmp_path / "data" / "registry.json").write_text(json.dumps(reg))
    paths = {}
    for name, adapter in adapters:
        old = [{"company": name, "title": f"Product Manager {k}", "url": f"https://x/{name}/{k}", "external_id": k,
                "description": "", "ats": old_ats or f"fake_{name.lower()}", "first_seen": "2026-10-01", "last_seen": "2026-10-20"}
               for k in "abcdefghijkl"]
        p = tmp_path / "data" / "raw" / "jobs" / f"{name.lower()}.json"
        p.write_text(json.dumps({"company": name, "scraped_at": "2026-10-20T00:00:00", "jobs": old}))
        paths[name] = p
        monkeypatch.setitem(scrape.ADAPTERS, f"fake_{name.lower()}", adapter)
    monkeypatch.setattr(scrape, "ROOT", str(tmp_path))
    out = tmp_path / "outcomes.json"
    monkeypatch.setattr(sys, "argv", ["scrape", "--refresh", "--no-db", "--workers", "1", "--outcomes", str(out), *argv])
    return paths, out


def _capped(name, cfg, ok):
    common.listing_failed("fake: stopped at the page cap for 'product manager'")
    return _jobs(name, "abcdefghijkl")


def _gone(name, cfg, ok):
    raise requests.HTTPError(f"404 Client Error: Not Found for url: https://api.ashbyhq.com/posting-api/job-board/{name.lower()}")


def _down(name, cfg, ok):
    raise common.BoardDown("3 listing pages in a row answered HTTP 504 and none was read (x.icims.com)")


def _refused(name, cfg, ok):
    raise common.Refused("acme.wd5.myworkdayjobs.com answered with a challenge")


def _late(name, cfg, ok):
    common.set_deadline(-1)
    common.get("https://slow.example/jobs?page=2", listing=True)


def test_every_employer_tried_has_one_outcome_on_every_path(tmp_path, monkeypatch):
    paths, out = _setup(tmp_path, monkeypatch, [
        ("Alpha", lambda n, c, o: _jobs(n, "abcdefghijkl")), ("Beta", _capped), ("Gamma", _gone), ("Delta", _down),
        ("Epsilon", _refused), ("Zeta", _late), ("Eta", lambda n, c, o: pytest.fail("not started after the budget"))])
    scrape.main()
    got = {o["company"]: (o["status"], o["kind"]) for o in json.loads(out.read_text())}
    assert got == {"Alpha": ("full", "ok"), "Beta": ("partial", "page_cap"), "Gamma": ("not_read", "moved"),
                   "Delta": ("not_read", "server_error"), "Epsilon": ("not_read", "refused"),
                   "Zeta": ("not_read", "out_of_time"), "Eta": ("not_read", "out_of_time")}
    first = json.loads(out.read_text())[0]
    assert first["company"] == "Alpha" and first["slug"] == "alpha" and first["counts"]["fetched"] == 12


def test_a_host_refused_before_the_fetch_is_an_outcome_too(tmp_path, monkeypatch):
    paths, out = _setup(tmp_path, monkeypatch, [("Acme", lambda *a: pytest.fail("a refused host is not asked"))],
                        configs={"Acme": {"host": "acme.wd5.myworkdayjobs.com"}})
    common._challenged.add("acme.wd5.myworkdayjobs.com")
    scrape.main()
    assert [(o["company"], o["status"], o["kind"]) for o in json.loads(out.read_text())] == [("Acme", "not_read", "refused")]


def test_no_database_no_record_and_with_it_one_record_at_the_end(tmp_path, monkeypatch):
    seen = []
    monkeypatch.setattr(health, "record", lambda roles, outcomes, **kw: seen.append((roles, [o["company"] for o in outcomes])))
    _setup(tmp_path, monkeypatch, [("Alpha", lambda n, c, o: _jobs(n, "abcdefghijkl"))])
    scrape.main()
    assert seen == [], "--no-db records nothing"
    monkeypatch.setattr(scrape.backlog, "configured", lambda: True)
    monkeypatch.setattr(scrape.backlog, "push_file_safely", lambda path, roles: (True, "[db] saved"))
    monkeypatch.setattr(scrape.backlog, "snapshot", lambda roles: None)
    monkeypatch.setattr(sys, "argv", [a for a in sys.argv if a != "--no-db"])
    scrape.main()
    assert seen == [("product", ["Alpha"])]


def test_failing_without_a_database_ends_with_one_clear_line(tmp_path, monkeypatch):
    _setup(tmp_path, monkeypatch, [("Alpha", lambda *a: pytest.fail("not fetched"))], argv=["--failing"])
    monkeypatch.setattr(scrape.backlog, "configured", lambda: False)
    with pytest.raises(SystemExit) as e:
        scrape.main()
    assert "SUPABASE_DB_URL" in str(e.value)


def test_failing_takes_the_failing_rows_and_the_only_names(tmp_path, monkeypatch):
    fetched = []

    def fake(name, cfg, ok):
        fetched.append(name)
        return _jobs(name, "abcdefghijkl")
    _setup(tmp_path, monkeypatch, [("Alpha", fake), ("Beta", fake), ("Gamma", fake)], argv=["--failing", "2", "--only", "Gamma"])
    monkeypatch.setattr(scrape.backlog, "configured", lambda: True)
    asked = []
    monkeypatch.setattr(health, "failing", lambda roles, n: asked.append(n) or {"beta": {"misses": 2}})
    monkeypatch.setattr(health, "record", lambda *a, **k: None)
    scrape.main()
    assert asked == [2] and sorted(fetched) == ["Beta", "Gamma"]


def test_failing_before_the_migration_ends_with_one_clear_line(tmp_path, monkeypatch):
    _setup(tmp_path, monkeypatch, [("Alpha", lambda *a: pytest.fail("not fetched"))], argv=["--failing"])
    monkeypatch.setattr(scrape.backlog, "configured", lambda: True)
    monkeypatch.setattr(health, "failing", lambda roles, n: None)
    with pytest.raises(SystemExit) as e:
        scrape.main()
    assert "2026-12-20_employer_health.sql" in str(e.value)


def test_an_employer_that_moved_boards_closes_its_old_boards_postings_on_a_complete_fetch(tmp_path, monkeypatch, caplog):
    """Kearney moved from Yello to Workday: the stored open postings of the Yello board never come back from the new
    one. A complete fetch from the new board closes them that day (never deletes them), and they do not make the fetch
    look failed ("0 of 12 open postings came back")."""
    paths, out = _setup(tmp_path, monkeypatch, [("Kearney", lambda n, c, o: [common.job(n, "Strategy Manager", "https://k.wd504/job/1", "", external_id="R1")])],
                        old_ats="yello")
    caplog.set_level(logging.INFO, logger="pipeline")
    scrape.main()
    blob = json.loads(paths["Kearney"].read_text())
    assert "partial" not in blob
    assert len(blob["jobs"]) == 13, "nothing is deleted"
    assert sum(1 for j in blob["jobs"] if j.get("closed")) == 12 and all(j["ats"] == "yello" for j in blob["jobs"] if j.get("closed"))
    assert [r.getMessage() for r in caplog.records if "moved boards" in r.getMessage()] == [
        "Kearney: 12 postings of the old yello board closed: the employer moved boards"]
    assert json.loads(out.read_text())[0]["status"] == "full"
