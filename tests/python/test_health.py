"""pipeline/health.py: what one attempt to read a board was (classify), on the strings the MBA run of 2026-12-19 logged,
and the employer_health record: nothing at all without a database or before the migration, one upsert per employer,
and the rule scrape --failing selects by. A fake connection; no network, no database."""
import logging

import pytest
import requests

from pipeline import health
from pipeline.adapters import common


@pytest.mark.parametrize("error, kind", [
    (requests.HTTPError("404 Client Error: Not Found for url: https://api.ashbyhq.com/posting-api/job-board/cursor?includeCompensation=true"), "moved"),
    (requests.HTTPError("404 Client Error: Not Found for url: https://boards-api.greenhouse.io/v1/boards/amca/jobs?content=true"), "moved"),
    (requests.HTTPError("404 Client Error: Not Found for url: https://api.lever.co/v0/postings/tryriot?mode=json"), "moved"),
    (("HTTPError", "410 Client Error: Gone for url: https://x.example/jobs"), "moved"),
    (common.Moved("https://kearney.recsolu.com/ redirects to https://kearney.wd504.myworkdayjobs.com/External"), "moved"),
    (requests.exceptions.ConnectTimeout("HTTPSConnectionPool(host='careers.example.com', port=443): Max retries exceeded with url: "
                                        "/api/jobs (Caused by ConnectTimeoutError(<urllib3.connection.HTTPSConnection object at 0x1>, "
                                        "'Connection to careers.example.com timed out. (connect timeout=10)'))"), "timeout"),
    (requests.exceptions.ConnectionError("HTTPSConnectionPool(host='jobs.booking.com', port=443): Max retries exceeded with url: "
                                         "/api/jobs?keywords=strategy (Caused by NameResolutionError(\"<urllib3.connection."
                                         "HTTPSConnection object at 0x1>: Failed to resolve 'jobs.booking.com' ([Errno 8] "
                                         "nodename nor servname provided, or not known)\"))"), "dns"),
    (requests.exceptions.ReadTimeout("HTTPSConnectionPool(host='careers.bankofamerica.com', port=443): Read timed out. (read timeout=30)"), "timeout"),
    (common.BoardDown("3 listing pages in a row answered HTTP 504 and none was read (a.icims.com)"), "server_error"),
    (requests.HTTPError("503 Server Error: Service Unavailable for url: https://x/jobs"), "server_error"),
    (common.Refused("myworkdayjobs.com refuses this address"), "refused"),
    (requests.HTTPError("403 Client Error: Forbidden for url: https://x/jobs"), "refused"),
    (common.OutOfTime("the run was out of time before GET https://x"), "out_of_time"),
    (RuntimeError("no search URL on https://kearney.recsolu.com/job_boards/1"), "other"),
    (ValueError("Expecting value: line 1 column 1 (char 0)"), "other"),
])
def test_an_attempt_that_read_nothing_is_not_read_with_its_kind(error, kind):
    status, k, note = health.classify(error)
    assert (status, k) == ("not_read", kind)
    assert note and len(note) <= health.NOTE_MAX


@pytest.mark.parametrize("partial, kind", [
    (["workday: stopped at the page cap for 'strategy'"], "page_cap"),
    (["the board refused this address; read from the employer's phenom front end"], "front_end"),
    (["the board refused this address; read from the board's sitemap; 3 left out with no requisition id"], "front_end"),
    ("0 of 80 open postings came back; nothing was closed", "few_came_back"),
    (["12 postings came back of 80 open"], "few_came_back"),
    (["POST https://x/wday/cxs/x/y/jobs: HTTP 405"], "listing_error"),
    (["workday: stopped at the page cap for 'strategy'", "GET https://x/jobs?page=4: HTTP 502"], "listing_error"),
])
def test_an_attempt_that_read_part_is_partial_and_the_kind_follows_the_worst_reason(partial, kind):
    status, k, note = health.classify(partial=partial)
    assert (status, k) == ("partial", kind)
    assert note == (partial if isinstance(partial, str) else partial[0])


def test_an_attempt_with_no_error_and_no_partial_reason_is_full():
    assert health.classify() == ("full", "ok", "")
    assert health.classify(partial=[]) == ("full", "ok", "")


def test_the_note_is_one_short_line_with_no_token():
    note = health.note_of("GET https://x/jobs?api_key=abc123&page=2\nfailed " + "x" * 400)
    assert "abc123" not in note and "api_key=***" in note and "\n" not in note and len(note) == health.NOTE_MAX


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn

    def executemany(self, sql, rows):
        if self.conn.fail:
            raise self.conn.fail
        self.conn.sql, self.conn.rows = sql, list(rows)

    def execute(self, sql, args):
        if self.conn.fail:
            raise self.conn.fail
        self.conn.sql = sql

    def fetchall(self):
        return self.conn.got


class FakeConn:
    def __init__(self, fail=None, got=()):
        self.fail, self.got, self.closed, self.rows = fail, list(got), False, None

    def transaction(self):
        import contextlib
        return contextlib.nullcontext()

    def cursor(self):
        return FakeCursor(self)

    def close(self):
        self.closed = True


class UndefinedTable(Exception):
    pass


def _outcomes():
    return [health.outcome("Acme", "acme", "greenhouse", "full", "ok"),
            health.outcome("Beta", "beta", "ashby", "not_read", "moved", "HTTPError: 404 Client Error")]


def test_record_upserts_one_row_per_employer_and_counts_in_sql():
    conn = FakeConn()
    assert health.record("mba", _outcomes(), day="2026-12-20", connect=lambda: conn) == 2
    assert [r["slug"] for r in conn.rows] == ["acme", "beta"] and conn.closed
    assert conn.rows[1]["status"] == "not_read" and str(conn.rows[1]["day"]) == "2026-12-20"
    # the counters are the database's: two jobs that record at once lose no update
    assert "misses = case when excluded.last_status = 'not_read' then h.misses + 1 else 0 end" in conn.sql
    assert "on conflict (role_set, slug) do update" in conn.sql and "delete" not in conn.sql.lower()


def test_record_does_nothing_quietly_without_a_database(monkeypatch, caplog):
    monkeypatch.setattr(health.backlog, "configured", lambda: False)
    monkeypatch.setattr(health.backlog, "connect", lambda *a, **k: pytest.fail("no connection without a database"))
    caplog.set_level(logging.INFO, logger="pipeline")
    assert health.record("mba", _outcomes()) is None
    assert health.load("mba") is None and health.failing("mba") is None
    assert all(r.levelname == "INFO" for r in caplog.records)


def test_a_table_not_there_yet_is_one_info_line_never_a_failure(caplog):
    caplog.set_level(logging.INFO, logger="pipeline")
    missing = UndefinedTable('relation "public.employer_health" does not exist')
    assert health.record("mba", _outcomes(), connect=lambda: FakeConn(fail=missing)) is None
    assert health.load("mba", connect=lambda: FakeConn(fail=missing)) is None
    assert [r.levelname for r in caplog.records] == ["INFO", "INFO"]
    assert "does not exist yet" in caplog.records[0].getMessage()


def test_any_other_database_error_is_a_warning_and_the_scrape_goes_on(caplog):
    caplog.set_level(logging.INFO, logger="pipeline")
    assert health.record("mba", _outcomes(), connect=lambda: FakeConn(fail=OSError("connection reset"))) is None
    assert [r.levelname for r in caplog.records] == ["WARNING"]


def _row(**kw):
    out = {"slug": "x", "company": "X", "ats": "greenhouse", "misses": 0, "partial_runs": 0, "last_status": "full", "last_kind": "ok"}
    out.update(kw)
    return out


@pytest.mark.parametrize("row, n, want", [
    (_row(misses=1, last_status="not_read", last_kind="moved"), 1, True),
    (_row(misses=1, last_status="not_read", last_kind="refused"), 1, True),     # retried: the next runner may be let in
    (_row(misses=1, last_status="not_read", last_kind="timeout"), 2, False),
    (_row(misses=2, last_status="not_read", last_kind="timeout"), 2, True),
    (_row(partial_runs=1, last_status="partial", last_kind="listing_error"), 1, True),
    (_row(partial_runs=1, last_status="partial", last_kind="few_came_back"), 1, True),
    (_row(partial_runs=5, last_status="partial", last_kind="page_cap"), 1, False),   # partial by design
    (_row(partial_runs=5, last_status="partial", last_kind="front_end"), 1, False),
    (_row(), 1, False),
])
def test_the_failing_rule(row, n, want):
    assert health.is_failing(row, n) is want


def test_load_gives_rows_by_slug_with_iso_dates():
    import datetime
    got = [("acme", "Acme", "greenhouse", datetime.date(2026, 12, 20), None, datetime.date(2026, 12, 13), 1, 0, "not_read", "moved", "HTTPError: 404")]
    rows = health.load("mba", connect=lambda: FakeConn(got=got))
    assert rows == {"acme": {"slug": "acme", "company": "Acme", "ats": "greenhouse", "last_attempt": "2026-12-20", "last_full": None,
                             "last_read": "2026-12-13", "misses": 1, "partial_runs": 0, "last_status": "not_read",
                             "last_kind": "moved", "last_note": "HTTPError: 404"}}
    assert set(health.failing("mba", rows=rows)) == {"acme"}
    assert "not_read: 1 (moved 1)" in "\n".join(health.status_lines(rows))


def test_the_migration_names_every_kind_and_status_the_code_writes():
    import os
    sql = open(os.path.join(os.path.dirname(health.__file__), "sql", "2026-12-20_employer_health.sql")).read()
    for k in health.KINDS + health.STATUSES:
        assert f"'{k}'" in sql
    assert "enable row level security" in sql and "create table if not exists public.employer_health" in sql
    assert "delete from" not in sql.lower() and "drop table" not in sql.lower() and "on delete" not in sql.lower()
