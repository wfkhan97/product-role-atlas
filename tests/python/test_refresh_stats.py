"""pipeline/refresh_stats.py: the shares a refresh verified in the last 7 days. The employers from employer_health rows
(a fake table, no database) on a fixed stats day, each bucket and the 7-day edges; the fallback to this run's
summaries when the table cannot be read; the open postings by freshness from small raw fixtures (extract's own
reading) and from extract's file; the previous shares from an earlier file. No network."""
import datetime
import json

from pipeline import extract as E
from pipeline import refresh_stats as RS
from pipeline import scrape

DAY = datetime.date(2026, 12, 20)
REG = {s: s.title() for s in ("full", "full7", "full8", "cap", "front", "few", "listing", "earlier", "refused", "old",
                              "moved", "none")}


def _row(**kw):
    out = {"last_attempt": "2026-12-20", "last_full": None, "last_read": None, "misses": 0, "partial_runs": 0,
           "last_status": "full", "last_kind": "ok", "last_note": None}
    out.update(kw)
    return out


ROWS = {
    "full": _row(last_full="2026-12-20", last_read="2026-12-20"),
    "full7": _row(last_full="2026-12-13", last_read="2026-12-13", last_attempt="2026-12-20", last_status="not_read",
                  last_kind="refused", misses=1),   # read in full 7 days before: still verified
    "full8": _row(last_full="2026-12-12", last_read="2026-12-12", last_attempt="2026-12-19", last_status="not_read",
                  last_kind="timeout", misses=1),   # 8 days: not
    "cap": _row(last_full="2026-11-01", last_read="2026-12-19", last_status="partial", last_kind="page_cap"),
    "front": _row(last_read="2026-12-20", last_status="partial", last_kind="front_end"),
    "few": _row(last_read="2026-12-20", last_status="partial", last_kind="few_came_back"),
    "listing": _row(last_read="2026-12-14", last_attempt="2026-12-14", last_status="partial", last_kind="listing_error"),
    "earlier": _row(last_read="2026-12-15", last_status="not_read", last_kind="server_error", misses=1),
    "refused": _row(last_status="not_read", last_kind="refused", misses=4),
    "old": _row(last_full="2026-11-20", last_read="2026-11-20", last_attempt="2026-11-20"),   # not tried since
    "moved": _row(last_full="2026-12-01", last_read="2026-12-01", last_status="not_read", last_kind="moved", misses=2),
    "gone": _row(last_full="2026-12-20"),   # a row for an employer no longer in the registry: not counted
}


def test_each_bucket_and_the_seven_day_edges():
    e = RS.employers_from_health(ROWS, REG, DAY)
    assert (e["source"], e["total"]) == ("employer_health", 12)
    assert (e["full_7d"], e["cap_7d"], e["part_7d"], e["not_read_7d"], e["no_record"]) == (2, 1, 4, 4, 1)
    assert e["partial_kinds"] == {"few_came_back": 1, "front_end": 1, "listing_error": 1, "partial_earlier": 1}
    assert e["not_read_kinds"] == {"moved": 1, "not_tried": 1, "refused": 1, "timeout": 1}
    assert e["verified_share"] == round(3 / 12, 4), "read in full or to our page cap"
    assert list(e) == ["source", "total", "full_7d", "cap_7d", "part_7d", "not_read_7d", "no_record", "verified_share",
                       "partial_kinds", "not_read_kinds"], "a stable key order"


def test_the_bucket_of_a_partial_read_seven_and_eight_days_before():
    assert RS.bucket(_row(last_read="2026-12-13", last_status="partial", last_kind="page_cap"), DAY) == ("cap_7d", None)
    assert RS.bucket(_row(last_read="2026-12-12", last_attempt="2026-12-12", last_status="partial", last_kind="page_cap"),
                     DAY) == ("not_read_7d", "not_tried")


def _summary(d, family, outcomes=None, **old):
    r = {"family": family, "counts": {"employers": 1}, "partial": [], "failed": [], "employers": [], "done": True}
    r.update(old)
    if outcomes is not None:
        r["outcomes"] = outcomes
    (d / f"{family}.json").write_text(json.dumps(r))


def _o(company, status, kind):
    return {"company": company, "slug": scrape.slug(company), "ats": "x", "status": status, "kind": kind, "note": "", "counts": {}}


def test_when_the_table_cannot_be_read_this_runs_outcomes_count(tmp_path):
    _summary(tmp_path, "workday", [_o("Full", "full", "ok"), _o("Cap", "partial", "page_cap"), _o("Front", "partial", "front_end"),
                                   _o("Refused", "not_read", "refused")])
    # a summary of before 2026-12-20: its lists stand in for outcomes
    _summary(tmp_path, "lever", None, employers=[{"name": "Few", "fetched": 1, "kept": 9, "open": 9, "new": 0, "closed": 0}],
             partial=["Few (1 of 9 open postings came back; nothing was closed)"], failed=["Moved: HTTPError 404 Client Error"])
    (tmp_path / "count_lever.json").write_text("{}")
    e = RS.employers_from_run(str(tmp_path), REG)
    assert e["source"] == "this run only"
    assert (e["full_7d"], e["cap_7d"], e["part_7d"], e["not_read_7d"], e["no_record"]) == (1, 1, 2, 2, 6)
    assert e["partial_kinds"] == {"few_came_back": 1, "front_end": 1} and e["not_read_kinds"] == {"moved": 1, "refused": 1}


def test_load_health_falls_back_when_the_table_raises(monkeypatch):
    from pipeline import health

    def boom(roles):
        raise RuntimeError("connection refused")
    monkeypatch.setattr(health, "load", boom)
    assert RS.load_health("mba") is None
    monkeypatch.setattr(health, "load", lambda roles: None)   # no database or no table
    assert RS.load_health("mba") is None


DESC = ("You will design, build and run the services behind our payments platform. You will write Python and Go, own "
        "the reliability of what you ship, review code and mentor engineers. Five years of experience with distributed "
        "systems, SQL and cloud infrastructure. You will work with product managers to plan the roadmap and measure it.")


def _posting(k, last_seen, **more):
    return {"title": "Senior Software Engineer", "url": f"https://x.example/jobs/{k}", "external_id": k,
            "location": "New York, NY", "description": DESC + f" Requisition {k}.", "first_seen": "2026-11-01",
            "last_seen": last_seen, **more}


def _raw(tmp_path, monkeypatch, files):
    d = tmp_path / "data" / "raw" / "jobs_tech"
    d.mkdir(parents=True)
    for company, scraped, jobs in files:
        (d / f"{company.lower()}.json").write_text(json.dumps({"company": company, "scraped_at": scraped, "jobs": jobs}))
    monkeypatch.setattr(E, "ROOT", str(tmp_path))
    monkeypatch.setattr(RS, "ROOT", str(tmp_path))
    reg = [{"company": c, "ats": "greenhouse", "group": "startup"} for c, _, _ in files]
    monkeypatch.setattr(scrape, "load_registry", lambda roles_name="product": reg)


RAW = [("Acme", "2026-12-20T03:00:00", [_posting("d0", "2026-12-20"), _posting("d7", "2026-12-13"), _posting("d8", "2026-12-12"),
                                        _posting("d14", "2026-12-06"), _posting("d15", "2026-12-05"),
                                        _posting("closed", "2026-12-01", closed="2026-12-02")]),
       ("Beta", "2026-12-10T03:00:00", [_posting("b30", "2026-11-20")])]


def test_the_open_postings_by_freshness_from_extracts_own_reading(tmp_path, monkeypatch):
    _raw(tmp_path, monkeypatch, RAW)
    p = RS.postings_counts("tech", recount=True)
    assert (p["open"], p["seen_7d"], p["seen_8_14d"], p["older"]) == (4, 2, 2, 2), "7 in, 8 out; 14 in, 15 out; closed not open; older hidden"
    assert p["older"] == sum(E.postings.expired.values()), "older is what expiry hides"
    assert p["verified_share"] == round(2 / 4, 4) and p["expiry_on"] is True and p["reference"] == {"jobs_tech": "2026-12-20"}


def test_extract_writes_the_same_counts_and_refresh_stats_reads_them(tmp_path, monkeypatch):
    _raw(tmp_path, monkeypatch, RAW)
    list(E.postings("tech"))
    f = E.freshness("tech", E.postings.freshness, E.postings.reference, E.postings.expired)
    assert f == {"roles": "tech", "reference": {"jobs_tech": "2026-12-20"}, "expiry_on": True, "expire_days": 14, "open": 6,
                 "seen_7d": 2, "seen_8_14d": 2, "older": 2, "would_expire": 2}
    (tmp_path / "data" / "processed").mkdir(parents=True)
    (tmp_path / "data" / "processed" / "freshness_tech.json").write_text(json.dumps(dict(f, seen_7d=1, open=5)))
    assert RS.postings_counts("tech")["seen_7d"] == 1, "the file, not a second reading"


def test_with_expiry_off_the_older_ones_are_still_open_and_in_the_share(tmp_path, monkeypatch):
    _raw(tmp_path, monkeypatch, RAW)
    monkeypatch.setattr(E, "EXPIRE_OPEN", False)
    p = RS.postings_counts("tech", recount=True)
    assert (p["open"], p["seen_7d"], p["seen_8_14d"], p["older"]) == (6, 2, 2, 2), "still shown: still open"
    assert p["verified_share"] == round(2 / 6, 4) and p["expiry_on"] is False


def test_the_product_sets_older_postings_are_still_shown_and_stay_in_the_count(tmp_path, monkeypatch):
    d = tmp_path / "data" / "processed"
    d.mkdir(parents=True)
    monkeypatch.setattr(RS, "ROOT", str(tmp_path))
    f = E.freshness("product", {"seen_7d": 2, "seen_8_14d": 2, "older": 2}, {"jobs": "2026-12-20"}, {"Acme": 2})
    assert f["expiry_on"] is False, "EXPIRE_DROP_PRODUCT is off"
    (d / "freshness.json").write_text(json.dumps(f))
    p = RS.postings_counts("product")
    assert (p["open"], p["older"], p["verified_share"], p["expiry_on"]) == (6, 2, round(2 / 6, 4), False)


def _prev(date, emp, post):
    return json.dumps({"date": date, "roles": "mba", "employers": {"verified_share": emp}, "postings": {"verified_share": post}})


def test_previous_comes_from_the_file_at_head_and_is_null_without_one(tmp_path):
    path = str(tmp_path / "refresh_health_mba.json")
    seen = []
    prev = RS.previous_of(path, show=lambda rel: seen.append(rel) or _prev("2026-12-13", 0.77, 0.7))
    assert prev == {"date": "2026-12-13", "employers_verified_share": 0.77, "postings_seen_7d_share": 0.7}
    assert RS.previous_of(path, show=lambda rel: None) is None
    assert RS.previous_of(path, show=lambda rel: "not json") is None


def test_compute_and_the_cli_write_a_stable_file(tmp_path, monkeypatch):
    _raw(tmp_path, monkeypatch, RAW)
    monkeypatch.setattr(RS, "registry", lambda roles: REG)
    monkeypatch.setattr(RS, "_git_show", lambda rel: _prev("2026-12-13", 0.2, 0.5))
    health = tmp_path / "health.json"
    health.write_text(json.dumps([dict(r, slug=s) for s, r in ROWS.items()]))
    out = tmp_path / "out.json"
    RS.main(["--roles", "tech", "--out", str(out), "--date", "2026-12-20", "--health-file", str(health), "--recount"])
    s = json.loads(out.read_text())
    assert list(s) == ["date", "roles", "employers", "postings", "previous"]
    assert s["date"] == "2026-12-20" and s["employers"]["full_7d"] == 2 and s["postings"]["seen_7d"] == 2
    assert s["previous"] == {"date": "2026-12-13", "employers_verified_share": 0.2, "postings_seen_7d_share": 0.5}
