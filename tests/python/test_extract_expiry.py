"""pipeline/extract.py expiry: an open posting not seen for more than EXPIRE_DAYS before its folder's reference day (the
newest scraped_at of the folder's files) is treated as a closed one when EXPIRE_OPEN is on, and only counted when it
is off. Nothing is written to the raw files. Fixture files in a temporary directory."""
import json

import pytest

from pipeline import extract as E
from pipeline import scrape

DESC = ("You will design, build and run the services behind our payments platform. You will write Python and Go, own "
        "the reliability of what you ship, review code and mentor engineers. Five years of experience with distributed "
        "systems, SQL and cloud infrastructure. You will work with product managers to plan the roadmap and measure it.")


def _posting(k, last_seen, title="Senior Software Engineer", **more):
    return {"title": title, "url": f"https://x.example/jobs/{k}", "external_id": k, "location": "New York, NY",
            "description": DESC + f" Requisition {k}.", "first_seen": "2026-11-01", "last_seen": last_seen, **more}


def _files(tmp_path, monkeypatch, folder, files):
    d = tmp_path / "data" / "raw" / folder
    d.mkdir(parents=True)
    for company, scraped, jobs in files:
        (d / f"{company.lower()}.json").write_text(json.dumps({"company": company, "scraped_at": scraped, "jobs": jobs}))
    monkeypatch.setattr(E, "ROOT", str(tmp_path))
    reg = [{"company": c, "ats": "greenhouse", "group": "startup"} for c, _, _ in files]
    monkeypatch.setattr(scrape, "load_registry", lambda roles_name="product": reg)


TECH = [("Acme", "2026-12-20T03:00:00", [_posting("a15", "2026-12-05"), _posting("a14", "2026-12-06"),
                                         _posting("closed", "2026-11-01", closed="2026-11-08"), _posting("today", "2026-12-20")]),
        ("Beta", "2026-12-10T03:00:00", [_posting("b30", "2026-11-20")])]


def _rows(roleset, on, monkeypatch):
    monkeypatch.setattr(E, "EXPIRE_OPEN", on)
    out = []
    for company, r, j, fam, cleaned in E.postings(roleset):
        job = E.tag_posting((roleset, company, r, j, fam, cleaned, None))[0]
        out.append(job)
    return out


def test_the_reference_day_is_the_newest_scraped_at_of_the_folder(tmp_path, monkeypatch):
    _files(tmp_path, monkeypatch, "jobs_tech", TECH)
    list(E.postings("tech"))
    assert E.postings.reference == {"jobs_tech": "2026-12-20"}, "not today, and not Beta's older file"


def test_on_an_open_posting_last_seen_15_days_before_expires_and_at_14_does_not(tmp_path, monkeypatch):
    _files(tmp_path, monkeypatch, "jobs_tech", TECH)
    rows = {j["id"].split("::")[1]: j for j in _rows("tech", True, monkeypatch)}
    assert (rows["a15"]["open"], rows["a15"].get("expired")) == (False, True)
    assert (rows["a14"]["open"], rows["a14"].get("expired")) == (True, None)
    assert (rows["today"]["open"], rows["today"].get("expired")) == (True, None), "seen again: open, with no step"
    assert (rows["closed"]["open"], rows["closed"].get("expired")) == (False, None), "a closed posting stays closed"
    assert (rows["b30"]["open"], rows["b30"].get("expired")) == (False, True), "measured from the folder's day, not the file's"
    assert dict(E.postings.expired) == {"Acme": 1, "Beta": 1}


def test_off_the_rows_are_what_they_were_and_the_count_is_still_made(tmp_path, monkeypatch):
    _files(tmp_path, monkeypatch, "jobs_tech", TECH)
    off = _rows("tech", False, monkeypatch)
    assert dict(E.postings.expired) == {"Acme": 1, "Beta": 1}
    monkeypatch.setattr(E, "expired", lambda *a, **k: False)   # the code before expiry
    before = _rows("tech", False, monkeypatch)
    assert json.dumps(off) == json.dumps(before)
    assert not any("expired" in j for j in off)


def test_the_raw_files_are_not_written(tmp_path, monkeypatch):
    _files(tmp_path, monkeypatch, "jobs_tech", TECH)
    p = tmp_path / "data" / "raw" / "jobs_tech" / "acme.json"
    before = p.read_bytes()
    _rows("tech", True, monkeypatch)
    assert p.read_bytes() == before


def test_the_product_set_drops_an_expired_posting_as_it_drops_a_closed_one(tmp_path, monkeypatch):
    files = [("Acme", "2026-12-20T03:00:00", [_posting("a15", "2026-12-05", title="Senior Product Manager"),
                                             _posting("a1", "2026-12-19", title="Product Manager")])]
    _files(tmp_path, monkeypatch, "jobs", files)
    on = [j["id"] for j in _rows("product", True, monkeypatch)]
    assert on == ["Acme::a1"] and dict(E.postings.expired) == {"Acme": 1}
    off = [j["id"] for j in _rows("product", False, monkeypatch)]
    assert off == ["Acme::a15", "Acme::a1"] and dict(E.postings.expired) == {"Acme": 1}
    assert not any("open" in j for j in _rows("product", False, monkeypatch))


def test_a_file_from_before_the_backlog_dates_its_postings_from_its_scraped_at(tmp_path, monkeypatch):
    old = _posting("p", None)
    del old["last_seen"]
    _files(tmp_path, monkeypatch, "jobs_tech", [("Acme", "2026-12-20T03:00:00", [_posting("t", "2026-12-20")]),
                                                ("Gamma", "2026-11-01T00:00:00", [old])])
    rows = {j["id"]: j for j in _rows("tech", True, monkeypatch)}
    assert rows["Gamma::p"]["expired"] is True


@pytest.mark.parametrize("ref, seen, want", [("2026-12-20", "2026-12-05", True), ("2026-12-20", "2026-12-06", False),
                                             (None, "2026-01-01", False)])
def test_expired(ref, seen, want):
    assert E.expired({"last_seen": seen}, ref) is want
    assert E.expired({"last_seen": seen, "closed": "2026-12-01"}, ref) is False


def test_the_line_names_the_count_the_employers_and_the_largest():
    import collections
    line = E.expiry_line(collections.Counter({"Accenture": 3480, "Beta": 2, "Alpha": 2}), {"jobs_mba": "2026-12-20", "jobs": "2026-12-18"}, on=False)
    assert line == ("expiry off: 3484 open postings at 3 employers would expire (not seen for more than 14 days before the "
                    "reference day: jobs 2026-12-18, jobs_mba 2026-12-20); largest: Accenture 3480; Alpha 2; Beta 2")
    assert E.expiry_line(collections.Counter(), {"jobs_tech": None}, on=True).startswith("expiry on: 0 open postings at 0 employers expired")
