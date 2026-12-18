"""pipeline/scrape.py: an employer whose Workday board refuses this address is read from its own careers front end
(data/raw/workday_fronts.json), onto the same file and the same rows, and nothing is closed. Fake adapters and a fake
sitemap reader (tests/python/test_scrape_sitemap.py has the sitemap's own tests); no network, no database."""
import json
import sys

import pytest

from pipeline import scrape
from pipeline.adapters import common, workday_sitemap

BOARD = {"host": "acme.wd5.myworkdayjobs.com", "tenant": "acme", "site": "External"}


def _setup(tmp_path, monkeypatch, board_adapter, front_adapter, fronts=True, config=BOARD, argv=()):
    (tmp_path / "data" / "raw" / "jobs").mkdir(parents=True, exist_ok=True)
    (tmp_path / "data" / "registry.json").write_text(json.dumps([{"company": "Acme", "ats": "workday", "config": config}]))
    (tmp_path / "data" / "raw" / "workday_fronts.json").unlink(missing_ok=True)
    if fronts:
        (tmp_path / "data" / "raw" / "workday_fronts.json").write_text(json.dumps(
            [{"company": "Acme", "board": BOARD, "ats": "phenom", "config": {"host": "careers.acme.example"}, "verified": "2026-11-28"}]))
    path = tmp_path / "data" / "raw" / "jobs" / "acme.json"
    old = [{"company": "Acme", "title": f"Product Manager {k}", "url": f"https://{BOARD['host']}/External/job/NY/PM_{k}",
            "external_id": k, "description": "stored text", "extra": {"timeType": "Full time"}, "ats": "workday",
            "first_seen": "2026-10-01", "last_seen": "2026-10-20"} for k in "abcdefghijkl"]
    path.write_text(json.dumps({"company": "Acme", "scraped_at": "2026-10-20T00:00:00", "jobs": old}))
    monkeypatch.setattr(scrape, "ROOT", str(tmp_path))
    monkeypatch.setitem(scrape.ADAPTERS, "workday", board_adapter)
    monkeypatch.setitem(scrape.ADAPTERS, "phenom", front_adapter)
    monkeypatch.setitem(scrape.CHECKS, "workday", lambda c, cfg, p: pytest.fail("a refused board is not asked about a posting"))
    monkeypatch.setattr(sys, "argv", ["scrape", "--refresh", "--no-db", "--only", "Acme", "--workers", "1", *argv])
    monkeypatch.setattr(workday_sitemap, "read", lambda name, cfg, ok: ([], ["robots.txt names no sitemap for External (HTTP 404)"]))
    common._answers.clear()
    common._challenged.clear()
    common._challenged_public.clear()
    return path


def _refuses(name, cfg, ok):
    raise common.Refused("acme.wd5.myworkdayjobs.com answered with a challenge")


def _front(keys, seen=None):
    def adapter(name, cfg, ok):
        if seen is not None:
            seen.append(cfg)
        return [common.job("Acme", f"Senior Product Manager {k}", f"https://{BOARD['host']}/External/job/NY/PM_{k}/apply",
                           "text from the front end", external_id=k, extra={"category": "Product"}) for k in keys]
    return adapter


def test_the_registry_gives_a_workday_board_its_front_end_and_a_narrowed_board_none(tmp_path, monkeypatch):
    _setup(tmp_path, monkeypatch, _refuses, _front("a"))
    assert scrape.load_registry()[0]["fallback"] == {"ats": "phenom", "config": {"host": "careers.acme.example"}}
    _setup(tmp_path, monkeypatch, _refuses, _front("a"), config=dict(BOARD, keep_queries=["Acme Labs"]))
    assert "fallback" not in scrape.load_registry()[0]
    _setup(tmp_path, monkeypatch, _refuses, _front("a"), config=dict(BOARD, site="Other"))
    assert "fallback" not in scrape.load_registry()[0], "matched by the whole board, not the host"


def test_a_refused_board_is_read_from_the_front_end_onto_the_same_rows_and_nothing_is_closed(tmp_path, monkeypatch):
    seen = []
    path = _setup(tmp_path, monkeypatch, _refuses, _front("abcdefgh" + "z", seen))
    scrape.main()
    blob = json.loads(path.read_text())
    rows = {j["external_id"]: j for j in blob["jobs"]}
    assert len(rows) == 13 and not any(j.get("closed") for j in blob["jobs"]), "four did not come back: still open"
    a = rows["a"]
    assert a["title"] == "Senior Product Manager a" and a["first_seen"] == "2026-10-01" and a["last_seen"] != "2026-10-20"
    assert a["url"] == f"https://{BOARD['host']}/External/job/NY/PM_a", "the board's job page, not its apply form"
    assert a["extra"] == {"timeType": "Full time", "category": "Product"} and a["description"] == "text from the front end"
    assert rows["i"]["last_seen"] == "2026-10-20" and rows["z"]["ats"] == "workday" and rows["z"]["first_seen"] == a["last_seen"]
    assert blob["partial"] == "the board refused this address; read from the employer's phenom front end; nothing was closed"
    assert [{k: v for k, v in c.items() if k != "held"} for c in seen] == [{"host": "careers.acme.example", "board": BOARD}], \
        "the front end's config, and the board it fronts"
    assert isinstance(seen[0]["held"], common.Held), "and the postings it may return as stored"


def test_a_front_end_that_returns_nothing_leaves_the_file_as_it_was(tmp_path, monkeypatch):
    path = _setup(tmp_path, monkeypatch, _refuses, _front(""))
    before = path.read_text()
    scrape.main()
    assert path.read_text() == before


def test_no_fallback_and_no_front_leave_a_refused_board_as_it_was(tmp_path, monkeypatch):
    path = _setup(tmp_path, monkeypatch, _refuses, lambda *a: pytest.fail("not read"), argv=["--no-fallback"])
    before = path.read_text()
    scrape.main()
    assert path.read_text() == before
    path = _setup(tmp_path, monkeypatch, _refuses, lambda *a: pytest.fail("not read"), fronts=False)
    scrape.main()
    assert path.read_text() == before


def test_a_board_that_answers_is_read_from_the_board(tmp_path, monkeypatch):
    def board(name, cfg, ok):
        return [common.job("Acme", f"Product Manager {k}", f"https://{BOARD['host']}/External/job/NY/PM_{k}", "", external_id=k) for k in "abcdefghij"]
    path = _setup(tmp_path, monkeypatch, board, lambda *a: pytest.fail("the front end is not read when the board answers"))
    scrape.main()
    blob = json.loads(path.read_text())
    assert sorted(j["external_id"] for j in blob["jobs"] if j.get("closed")) == ["k", "l"] and "partial" not in blob
