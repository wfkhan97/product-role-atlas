"""The company directory (pipeline/company_directory.py): the bookkeeping of a source's reads, the SEC parsers on small
payloads shaped like the real answers, names and matching, the readers' refusals, the registry it extends and the
published file. No network: the readers get a fake fetcher, and a refusal is checked before any fetch."""
import copy
import json
import os

import pytest

from pipeline import company_directory as cd

ROOT = cd.ROOT


def fresh(source="fund_x"):
    return {"source": source, "reads": [], "companies": []}


def names(*ns):
    return [{"name": n} for n in ns]


# ---------------------------------------------------------------- bookkeeping

def test_a_first_read_sets_first_and_last_seen():
    doc = fresh()
    assert cd.apply_read(doc, "2026-01-01", names("Acme", "Globex"), cd.fund_ident) == "ok"
    acme = doc["companies"][0]
    assert (acme["first_seen"], acme["last_seen"], acme["missed"], acme["active"]) == ("2026-01-01", "2026-01-01", 0, True)
    assert doc["reads"] == [{"date": "2026-01-01", "status": "ok", "n": 2}]


def test_a_company_missing_from_two_ok_reads_in_a_row_is_inactive_and_never_deleted():
    doc = fresh()
    many = [f"Co {i}" for i in range(10)]
    cd.apply_read(doc, "2026-01-01", names(*many), cd.fund_ident)
    cd.apply_read(doc, "2026-02-01", names(*many[1:]), cd.fund_ident)
    gone = doc["companies"][0]
    assert (gone["missed"], gone["active"], gone["last_seen"]) == (1, True, "2026-01-01"), "one miss is not enough"
    cd.apply_read(doc, "2026-03-01", names(*many[1:]), cd.fund_ident)
    assert (gone["missed"], gone["active"]) == (2, False)
    assert len(doc["companies"]) == 10, "nothing is deleted"
    assert doc["companies"][1]["last_seen"] == "2026-03-01"


def test_a_company_that_comes_back_is_active_again_with_missed_zero():
    doc = fresh()
    many = [f"Co {i}" for i in range(10)]
    cd.apply_read(doc, "2026-01-01", names(*many), cd.fund_ident)
    cd.apply_read(doc, "2026-02-01", names(*many[1:]), cd.fund_ident)
    cd.apply_read(doc, "2026-03-01", names(*many[1:]), cd.fund_ident)
    cd.apply_read(doc, "2026-04-01", names(*many), cd.fund_ident)
    back = doc["companies"][0]
    assert (back["missed"], back["active"], back["first_seen"], back["last_seen"]) == (0, True, "2026-01-01", "2026-04-01")


def test_a_read_under_70_percent_of_the_last_ok_read_is_failed_and_changes_nothing():
    doc = fresh()
    many = [f"Co {i}" for i in range(10)]
    cd.apply_read(doc, "2026-01-01", names(*many), cd.fund_ident)
    before = copy.deepcopy(doc["companies"])
    assert cd.apply_read(doc, "2026-02-01", names(*many[:6]), cd.fund_ident) == "failed"
    assert doc["companies"] == before
    assert doc["reads"][-1] == {"date": "2026-02-01", "status": "failed", "n": 6}
    # the next read compares with the last ok read, not the failed one
    assert cd.apply_read(doc, "2026-03-01", names(*many[:7]), cd.fund_ident) == "ok"
    assert doc["companies"][9]["missed"] == 1


def test_an_empty_read_is_failed_even_the_first():
    doc = fresh()
    assert cd.apply_read(doc, "2026-01-01", [], cd.fund_ident) == "failed"
    assert doc["companies"] == []


def test_a_read_dated_at_or_before_the_last_read_is_refused_whatever_its_status():
    doc = fresh()
    cd.apply_read(doc, "2026-01-01", names("Acme"), cd.fund_ident)
    with pytest.raises(ValueError):
        cd.apply_read(doc, "2026-01-01", names("Acme"), cd.fund_ident)
    cd.apply_read(doc, "2026-02-01", [], cd.fund_ident)          # failed
    with pytest.raises(ValueError):
        cd.apply_read(doc, "2026-01-15", names("Acme"), cd.fund_ident)
    assert cd.apply_read(doc, "2026-02-02", names("Acme"), cd.fund_ident) == "ok"


def test_the_day_of_a_failed_last_read_may_be_read_again_and_only_that_day(tmp_path):
    doc = fresh()
    cd.apply_read(doc, "2026-01-01", names("Acme", "Bolt"), cd.fund_ident)
    cd.record_failed(doc, "2026-02-01", str(tmp_path))
    cd.record_failed(doc, "2026-02-01", str(tmp_path))            # the retry failed too: one record
    assert [r["status"] for r in doc["reads"]] == ["ok", "failed"]
    with pytest.raises(ValueError):
        cd.apply_read(doc, "2026-01-01", names("Acme"), cd.fund_ident)
    assert cd.apply_read(doc, "2026-02-01", names("Acme", "Bolt"), cd.fund_ident) == "ok"
    assert [(r["date"], r["status"]) for r in doc["reads"]] == [("2026-01-01", "ok"), ("2026-02-01", "failed"), ("2026-02-01", "ok")]
    with pytest.raises(ValueError):
        cd.apply_read(doc, "2026-02-01", names("Acme"), cd.fund_ident)   # the day was read: not again


def test_a_dropped_connection_or_a_5xx_is_asked_again_and_a_fourth_failure_raises(monkeypatch, tmp_path):
    import requests
    calls = []

    class R:
        def __init__(self, code): self.status_code, self.text = code, '{"ok": 1}'
        def raise_for_status(self):
            if self.status_code >= 400: raise requests.HTTPError(str(self.status_code))

    def get(url, **kw):
        calls.append(url)
        step = script.pop(0)
        if isinstance(step, Exception): raise step
        return R(step)
    monkeypatch.setattr(requests, "get", get)
    monkeypatch.setattr(cd.time, "sleep", lambda s: None)
    script = [requests.ConnectionError("reset"), 503, 200]
    f = cd.Fetcher("ua", 0, str(tmp_path))
    assert f.get_json("https://x.test/a.json") == {"ok": 1} and len(calls) == 3
    script = [requests.Timeout("slow")] * 4
    with pytest.raises(requests.Timeout):
        f.get_json("https://x.test/b.json")
    assert len(calls) == 7 and not list(tmp_path.glob("*b.json*")), "nothing is cached for an answer that never came"


def test_fallback_revenue_tags_are_read_only_when_no_revenue_tag_gives_a_figure():
    def facts(**tags):
        return {"facts": {"ifrs-full": {t: {"units": {"USD": [{"start": "2025-01-01", "end": "2025-12-31", "val": v, "fp": "FY", "form": "20-F", "filed": "2026-03-01"}]}} for t, v in tags.items()}}}
    assert cd.parse_companyfacts_revenue(facts(RevenueFromInterest=90), {}, "2026-12-08")[0] == 90
    assert cd.parse_companyfacts_revenue(facts(RevenueFromInterest=90, Revenue=40), {}, "2026-12-08")[0] == 40


def test_the_70_percent_rule_compares_with_the_largest_of_the_last_three_ok_reads():
    doc = fresh()
    cd.apply_read(doc, "2026-01-01", names(*[f"Co {i}" for i in range(10)]), cd.fund_ident)
    cd.apply_read(doc, "2026-02-01", names(*[f"Co {i}" for i in range(8)]), cd.fund_ident)
    cd.apply_read(doc, "2026-03-01", names(*[f"Co {i}" for i in range(7)]), cd.fund_ident)
    assert cd.apply_read(doc, "2026-04-01", names(*[f"Co {i}" for i in range(6)]), cd.fund_ident) == "failed", \
        "6 is under 70% of 10, though not of the last read's 7"
    cd.apply_read(doc, "2026-05-01", names(*[f"Co {i}" for i in range(7)]), cd.fund_ident)
    cd.apply_read(doc, "2026-06-01", names(*[f"Co {i}" for i in range(7)]), cd.fund_ident)
    assert cd.apply_read(doc, "2026-07-01", names(*[f"Co {i}" for i in range(6)]), cd.fund_ident) == "ok", "10 is no longer among the last three"


def test_read_all_goes_on_after_a_failure_and_reports_each_source():
    srcs = sources_with(**{f"fund_{f}": dict(FILLED, url=f"https://{f}.example") for f in cd.FUNDS})
    srcs["fund_sequoia"]["fetch"] = "hand"

    def reader(which, date, sources):
        if which == "sec":
            raise SystemExit("read sec: refused: no record")
        if which == "a16z":
            raise ValueError("a16z: page changed shape")
        if which == "accel":
            raise ValueError("fund_accel: a read on 2026-12-08 is not after the last read")
        return "ok"
    out = cd.read_all("2026-12-08", srcs, reader)
    assert list(out) == ["sec"] + list(cd.FUNDS)
    assert out["sec"].startswith("refused") and out["a16z"].startswith("error: ValueError") and out["accel"].startswith("error")
    assert out["sequoia"].startswith("skipped") and out["khosla"] == "ok"


def test_a_page_whose_shape_changed_is_a_failed_read_and_the_next_read_still_counts(tmp_path):
    srcs = sources_with(fund_a16z=dict(FILLED, url="https://a16z.example"))
    assert cd.read("a16z", "2026-12-08", sources=srcs, folder=str(tmp_path), fetcher=FakeFetcher({"https://a16z.example": "<html>new</html>"})) == "failed"
    assert cd.load_raw("fund_a16z", str(tmp_path))["reads"] == [{"date": "2026-12-08", "status": "failed", "n": 0}]


def test_a_read_keeps_the_latest_fields_and_one_row_per_identity():
    doc = fresh("sec_company_tickers_exchange")
    cd.apply_read(doc, "2026-01-01", [{"name": "ACME CORP", "cik": 1, "rank": 5}, {"name": "ACME CORP", "cik": 1, "rank": 5}], cd.sec_ident)
    cd.apply_read(doc, "2026-02-01", [{"name": "ACME HOLDINGS CORP", "cik": 1, "rank": 3}], cd.sec_ident)
    assert len(doc["companies"]) == 1
    assert doc["companies"][0]["name"] == "ACME HOLDINGS CORP" and doc["companies"][0]["rank"] == 3


def test_save_raw_round_trips_in_field_order(tmp_path):
    doc = fresh()
    cd.apply_read(doc, "2026-01-01", [{"name": "Acme", "website": "https://acme.com"}], cd.fund_ident)
    cd.save_raw(doc, str(tmp_path))
    back = cd.load_raw("fund_x", str(tmp_path))
    assert back == doc
    assert list(back["companies"][0]) == ["name", "website", "first_seen", "last_seen", "missed", "active"]


def sub(cik, sic=3571, entity="operating"):
    return {"cik": cik, "name": f"CO {cik}", "sic": sic, "entity_type": entity, "tickers": [f"T{cik}"], "former_names": [], "foreign": False}


def test_the_sec_list_enters_at_2000_and_leaves_only_below_2300():
    ranked = [(cik, "float") for cik in range(1, 2401)]
    kept, _ = cd.select(ranked, sub)
    assert len(kept) == cd.KEEP_RANK
    doc = fresh("sec_company_tickers_exchange")
    present = cd.sec_present(kept, doc)
    assert len(present) == cd.ENTER_RANK, "a new company enters at rank 2000 or better"
    cd.apply_read(doc, "2026-01-01", [cd.sec_company(r, by, s, {}) for r, by, s in present], cd.sec_ident)
    # next read: company 1990 falls to rank 2100 (still held), company 1995 to rank 2350 (gone), a newcomer at 2050 stays out
    moved = [c for c in range(1, 2401) if c not in (1990, 1995)]
    order = moved[:2049] + [99999] + moved[2049:2098] + [1990] + moved[2098:2347] + [1995] + moved[2347:]
    kept, _ = cd.select([(c, "float") for c in order], sub, limit=2400)
    rank = {s["cik"]: r for r, _, s in kept}
    assert rank[1990] == 2100 and rank[99999] == 2050 and rank[1995] == 2350
    present = {s["cik"] for _, _, s in cd.sec_present(kept, doc)}
    assert 1990 in present and 99999 not in present and 1995 not in present


# ---------------------------------------------------------------- the SEC parsers

TICKERS = {"fields": ["cik", "name", "ticker", "exchange"], "data": [
    [1652044, "Alphabet Inc.", "GOOGL", "Nasdaq"], [1652044, "Alphabet Inc.", "GOOG", "Nasdaq"],
    [19617, "JPMORGAN CHASE & CO", "JPM", "NYSE"], [111, "TINY CO", "TINY", "OTC"], [222, "NOX CORP", "NOX", None],
    [333, "AMERICAN CO", "AMC", "NYSE American"], [444, "OPTIONS CO", "OPT", "CBOE"]]}


def test_tickers_file_keeps_listed_companies_and_collapses_tickers_per_cik():
    u = cd.parse_tickers_exchange(TICKERS)
    assert set(u) == {1652044, 19617, 333, 444}, "OTC and no exchange are left out"
    assert u[1652044]["tickers"] == ["GOOGL", "GOOG"] and u[1652044]["exchange"] == "Nasdaq"
    assert u[333]["exchange"] == "NYSE American"


def frame(rows, tag="EntityPublicFloat"):
    return {"taxonomy": "dei", "tag": tag, "ccp": "CY2025Q2I", "uom": "USD", "pts": len(rows),
            "data": [{"accn": "0000", "cik": c, "entityName": f"CO {c}", "loc": "US-CA", "end": e, "val": v} for c, e, v in rows]}


def test_frames_keep_each_companys_latest_value():
    q2 = cd.parse_frame(frame([(1, "2025-06-30", 100), (2, "2025-06-30", 50)]))
    q4 = cd.parse_frame(frame([(1, "2025-12-31", 120)]))
    assert cd.latest([q2, q4]) == {1: 120, 2: 50}
    assert cd.parse_frame(None) == {}


def test_companyfacts_float_is_the_latest_figure():
    facts = {"cik": 5, "facts": {"dei": {"EntityPublicFloat": {"units": {"USD": [
        {"end": "2024-06-30", "val": 10, "filed": "2025-02-01"}, {"end": "2025-06-30", "val": 30, "filed": "2026-02-01"}]}}}}}
    assert cd.parse_companyfacts_float(facts) == 30
    assert cd.parse_companyfacts_float({"facts": {}}) is None


SUBMISSION = {"cik": "0001326801", "entityType": "operating", "sic": "7370", "sicDescription": "Services-Computer Programming",
              "name": "Meta Platforms, Inc.", "tickers": ["META"], "exchanges": ["Nasdaq"], "website": "",
              "formerNames": [{"name": "FACEBOOK INC", "from": "2004-07-30", "to": "2021-10-28"}],
              "filings": {"recent": {"form": ["10-Q", "10-K", "8-K"]}}}


def test_a_submission_gives_sic_former_names_and_tickers():
    s = cd.parse_submission(SUBMISSION)
    assert (s["cik"], s["sic"], s["tickers"], s["former_names"], s["foreign"], s["website"]) == \
        (1326801, 7370, ["META"], ["FACEBOOK INC"], False, None)


def test_a_20f_filer_is_flagged_foreign():
    s = cd.parse_submission(dict(SUBMISSION, filings={"recent": {"form": ["6-K", "20-F"]}}))
    assert s["foreign"] is True


def test_rank_by_float_and_a_company_without_one_takes_its_revenue_slot():
    floats = {1: 900, 2: 500, 3: 100}
    revenues = {1: 50, 2: 40, 9: 45, 3: 10}   # 9 has no float; its revenue rank is 2nd
    assert cd.rank_companies(floats, revenues) == [(1, "float"), (9, "revenue"), (2, "float"), (3, "float")]
    assert cd.rank_companies({}, {5: 1}) == [(5, "revenue")]


def test_blank_checks_trusts_funds_and_non_operating_filers_are_dropped_and_ranks_recounted():
    subs = {1: sub(1), 2: sub(2, sic=6770), 3: sub(3, sic=6221), 4: sub(4, sic=6726), 5: sub(5, entity="other"), 6: sub(6, sic=6722), 7: sub(7)}
    kept, dropped = cd.select([(c, "float") for c in range(1, 8)], subs.get)
    assert [(r, s["cik"]) for r, _, s in kept] == [(1, 1), (2, 7)]
    assert sum(dropped.values()) == 5


# ---------------------------------------------------------------- names and matching

@pytest.mark.parametrize("a,b", [
    ("Alphabet", "Alphabet Inc."), ("JPMorgan Chase", "JPMORGAN CHASE & CO"), ("Costco Wholesale", "COSTCO WHOLESALE CORP /NEW/"),
    ("Walt Disney", "The Walt Disney Company"), ("Lowe’s", "Lowe's"), ("L'Oréal", "LOreal"), ("CBRE Group", "CBRE"),
    ("J.M. Smucker", "The J.M. Smucker Company"), ("Spotify Technology S.A.", "Spotify Technology"),
])
def test_names_of_one_company_share_a_key(a, b):
    assert cd.key(a) == cd.key(b)


@pytest.mark.parametrize("a,b", [("Bain & Company", "Bain Capital"), ("Nuveen", "Nuveen Real Estate"), ("Group", "Holdings"), ("Meta", "Metal")])
def test_names_of_different_companies_keep_different_keys(a, b):
    assert cd.key(a) != cd.key(b)


def test_trailing_legal_words_are_removed_while_a_word_is_left():
    assert cd.key("Goldman Sachs Group Inc") == cd.key("Goldman Sachs Group") == "goldmansachs"
    assert cd.key("Amazon Com Inc") == cd.key("Amazon"), "the SEC's 'Com'"
    assert cd.key("Lowes Companies Inc") == cd.key("Lowe’s") and cd.key("Travelers Companies Inc") == cd.key("Travelers")
    assert cd.key("Holdings Inc") == "holdings", "one word is always left"


def test_the_secs_inverted_personal_names_rotate_for_matching_only():
    assert cd.rotated_key("SCHWAB CHARLES CORP") == cd.key("Charles Schwab")
    assert cd.rotated_key("Apple Inc.") is None
    assert cd.display_name("SCHWAB CHARLES CORP") == "Schwab Charles", "never rotated for display"


def test_the_caser_keeps_mc_and_and_co():
    assert cd.display_name("MCDONALDS CORP") == "McDonalds" and cd.display_name("MCKESSON CORP") == "McKesson"
    assert cd.display_name("JPMORGAN CHASE & CO") == "Jpmorgan Chase", "the trailing '& Co' goes; camel case brands go in company_names.json"
    assert cd.display_name("PROCTER & GAMBLE CO") == "Procter & Gamble"


def test_web_norm_mirrors_the_browser():
    assert cd.web_norm("J.P. Morgan & Co.") == "jp morgan and co"
    assert cd.web_norm("L’Oréal") == "loreal" and cd.web_norm("McDonald's") == "mcdonalds"
    assert cd.web_norm("  Ernst + Young / EY-Parthenon ") == "ernst and young ey parthenon"
    assert cd.web_strip("The Goldman Sachs Group, Inc.") == "goldman sachs group"
    assert cd.web_strip("Lowe's Companies Inc") == "lowes"


def test_an_other_name_is_redundant_only_when_the_browser_finds_the_name_anyway():
    assert cd.redundant("Goldman Sachs Group, Inc.", "Goldman Sachs Group")
    assert cd.redundant("The Walt Disney Company", "Walt Disney")
    assert not cd.redundant("Goldman Sachs", "Goldman Sachs Group"), "key() would call it equal; the browser does not"
    assert not cd.redundant("ExxonMobil", "Exxon Mobil") and not cd.redundant("Disney", "Walt Disney")


def test_page_names_lose_a_trailing_legal_form_but_not_their_words():
    assert cd.page_name("CodeSignal, Inc.") == "CodeSignal" and cd.page_name("EPAL, INC.") == "EPAL"
    assert cd.page_name("Warbler Labs, Incorporated") == "Warbler Labs" and cd.page_name("Acme, Corp.") == "Acme"
    assert cd.page_name("News Corp.") == "News Corp." and cd.page_name("Acme Inc") == "Acme", "Corp without a comma can be the name"
    assert cd.page_name("The Boring Company") == "The Boring Company" and cd.page_name("Fixture &amp; Beta") == "Fixture & Beta"


def test_display_names_of_sec_filers():
    assert cd.display_name("NVIDIA CORP") == "Nvidia"
    assert cd.display_name("META PLATFORMS, INC.") == "Meta Platforms"
    assert cd.display_name("AT&T INC.") == "AT&T"
    assert cd.display_name("Apple Inc.") == "Apple"
    assert cd.display_name("BANK OF AMERICA CORP /DE/") == "Bank of America", "a small word stays lower case"
    assert cd.display_name("CSX CORP") == "CSX" and cd.display_name("PG&E CORP") == "PG&E" and cd.display_name("3M CO") == "3M"
    assert cd.display_name("INTERNATIONAL BUSINESS MACHINES CORP", 51143, {"51143": "IBM"}) == "IBM", "the hand file wins, by CIK"
    assert cd.display_name("NVIDIA CORP", None, {"NVIDIA CORP": "NVIDIA"}) == "NVIDIA", "or by the SEC's name"


def test_website_domains():
    assert cd.domain("https://www.block.xyz/about") == "block.xyz"
    assert cd.domain("bbc.co.uk") == "bbc.co.uk"
    assert cd.domain("https://medium.com/acme") is None, "a shared host names no company"
    assert not hasattr(cd, "domain_name"), "a website's label is never published as an other name"


def rec(name, **kw):
    return dict({"name": name, "first_seen": "2026-01-01", "last_seen": "2026-01-01", "missed": 0, "active": True}, **kw)


def test_records_cluster_by_cik_key_other_name_and_domain_and_a_different_line_keeps_them_apart():
    records = [("sec_company_tickers_exchange", rec("META PLATFORMS, INC.", cik=1326801, former_names=["FACEBOOK INC"])),
               ("fund_a", rec("Facebook")),                                      # an other-name key of the SEC record
               ("fund_a", rec("Anduril Industries", website="https://anduril.com")),
               ("fund_b", rec("Anduril", website="https://www.anduril.com/")),   # same domain
               ("fund_b", rec("Acme")), ("fund_c", rec("Acme Inc"))]             # equal keys
    groups, apart = cd.cluster(records, {})
    assert sorted(map(sorted, groups)) == [[0, 1], [2, 3], [4, 5]]
    groups, apart = cd.cluster(records, {"different": [["Acme", "Acme Inc"]]})
    assert [4] in groups and [5] in groups


# ---------------------------------------------------------------- the readers refuse

def sources_with(**recs):
    return {k: dict({"id": k}, **v) for k, v in recs.items()}


FILLED = {"date_read": "2026-12-08", "terms_note": "read", "fetch": "script"}


def test_read_sec_refuses_without_a_filled_record(monkeypatch):
    monkeypatch.setenv("SEC_USER_AGENT", "test agent test@example.com")
    with pytest.raises(SystemExit, match="refused"):
        cd.read("sec", "2026-12-08", sources={})
    half = sources_with(**{s: FILLED for s in cd.SEC_SOURCES})
    half["sec_xbrl_frames"]["terms_note"] = None
    with pytest.raises(SystemExit, match="terms_note"):
        cd.read("sec", "2026-12-08", sources=half)


def test_read_sec_refuses_without_sec_user_agent(monkeypatch, tmp_path):
    monkeypatch.delenv("SEC_USER_AGENT", raising=False)
    with pytest.raises(SystemExit, match="SEC_USER_AGENT"):
        cd.read("sec", "2026-12-08", sources=sources_with(**{s: FILLED for s in cd.SEC_SOURCES}), folder=str(tmp_path))


def test_a_fund_read_by_hand_is_refused_by_the_script_reader_and_the_reverse(tmp_path):
    hand = sources_with(fund_a16z=dict(FILLED, fetch="hand"))
    with pytest.raises(SystemExit, match="needs 'script'"):
        cd.read("a16z", "2026-12-08", sources=hand, folder=str(tmp_path))
    p = tmp_path / "list.json"
    p.write_text(json.dumps([{"name": "Acme", "website": "https://acme.com"}, {"name": " "}]))
    with pytest.raises(SystemExit, match="needs 'hand'"):
        cd.import_hand("a16z", str(p), "2026-12-08", sources=sources_with(fund_a16z=FILLED), folder=str(tmp_path))
    assert cd.import_hand("a16z", str(p), "2026-12-08", sources=hand, folder=str(tmp_path)) == "ok"
    assert [c["name"] for c in cd.load_raw("fund_a16z", str(tmp_path))["companies"]] == ["Acme"]


class FakeFetcher:
    requests = 0

    def __init__(self, answers):
        self.answers = answers

    def get(self, url, ext=".json"):
        return self.answers.get(url)

    def get_json(self, url):
        a = self.answers.get(url)
        return None if a is None else json.loads(a)


FIXTURES = os.path.join(os.path.dirname(__file__), "fixtures", "company_directory")


def page(name):
    with open(os.path.join(FIXTURES, name), encoding="utf-8") as f:
        return f.read()


def test_a16z_parser_keeps_active_companies_name_and_website_only():
    rows = cd.parse_a16z(page("a16z.html"), "")
    assert rows == [{"name": "Fixture Alpha", "website": "https://alpha.example/"}, {"name": "Fixture & Beta", "website": None}], \
        "M&A, an acquirer and an IPO are exits; no description is kept"


def test_index_parser_reads_the_cards_without_the_ticker():
    assert cd.parse_index(page("index.html"), "") == [{"name": "Fixture Shop"}, {"name": "Fixture.ai"}, {"name": "Fixture Labs"}]


def test_khosla_parser_reads_every_card_with_its_link():
    assert cd.parse_khosla(page("khosla.html"), "") == [{"name": "Fixture Dash", "website": "https://www.fixturedash.example/"},
                                                        {"name": "Fixture Sleep", "website": None}]


def test_a_firm_read_by_hand_has_no_parser_and_every_firm_has_an_entry(tmp_path):
    assert set(cd.PARSERS) == set(cd.FUNDS)
    srcs = sources_with(fund_sequoia=dict(FILLED, url="https://sequoia.example"))
    with pytest.raises(NotImplementedError, match="read by hand"):
        cd.read("sequoia", "2026-12-08", sources=srcs, folder=str(tmp_path), fetcher=FakeFetcher({"https://sequoia.example": "<html></html>"}))


def test_a_page_that_refuses_the_declared_agent_is_a_failed_read(tmp_path):
    class Refusing(FakeFetcher):
        def get(self, url, ext=".json"):
            raise RuntimeError(f"{url} refused the declared User-Agent (403)")
    srcs = sources_with(fund_khosla=dict(FILLED, url="https://khosla.example"))
    assert cd.read("khosla", "2026-12-08", sources=srcs, folder=str(tmp_path), fetcher=Refusing({})) == "failed"
    assert cd.load_raw("fund_khosla", str(tmp_path))["reads"] == [{"date": "2026-12-08", "status": "failed", "n": 0}]


def test_a_source_read_once_by_hand_counts_no_miss():
    doc = fresh("fund_sequoia")
    cd.apply_read(doc, "2026-01-01", names("Acme", "Globex"), cd.fund_ident, pruned=False)
    cd.apply_read(doc, "2026-02-01", names("Acme", "Initech"), cd.fund_ident, pruned=False)
    cd.apply_read(doc, "2026-03-01", names("Acme", "Initech"), cd.fund_ident, pruned=False)
    globex = next(c for c in doc["companies"] if c["name"] == "Globex")
    assert (globex["missed"], globex["active"], globex["last_seen"]) == (0, True, "2026-01-01")


def test_read_all_skips_hand_not_usable_and_not_pruned_sources_without_failing():
    srcs = sources_with(**{f"fund_{f}": dict(FILLED, url=f"https://{f}.example") for f in cd.FUNDS})
    srcs["fund_sequoia"].update(fetch="hand", pruned=False)
    srcs["fund_accel"]["fetch"] = "not_usable"
    srcs["fund_khosla"]["pruned"] = False
    srcs["sec_company_tickers_exchange"] = dict(FILLED, id="sec_company_tickers_exchange")
    out = cd.read_all("2026-12-08", srcs, lambda which, date, sources: "ok")
    assert out["sequoia"].startswith("skipped: not pruned") and out["khosla"].startswith("skipped: not pruned")
    assert out["accel"] == "skipped: not usable" and out["a16z"] == "ok" and out["sec"] == "ok"


def test_the_sec_reader_end_to_end_on_fixture_payloads(monkeypatch, tmp_path):
    monkeypatch.setenv("SEC_USER_AGENT", "test agent test@example.com")
    answers = {cd.TICKERS_URL: json.dumps(TICKERS)}
    answers[cd.frame_url("dei", "EntityPublicFloat", "CY2025Q2I")] = json.dumps(frame([(1652044, "2025-06-30", 2e12), (19617, "2025-06-30", 6e11)]))
    answers[cd.frame_url("us-gaap", "Revenues", "CY2025")] = json.dumps(frame([(333, "2025-12-31", 9e11), (1652044, "2025-12-31", 3e11), (19617, "2025-12-31", 2e11), (444, "2025-12-31", 1e6)], "Revenues"))
    for cik, name, sic in ((1652044, "Alphabet Inc.", 7370), (19617, "JPMORGAN CHASE & CO", 6021), (333, "AMERICAN CO", 6770), (444, "OPTIONS CO", 6211)):
        answers[cd.SUBMISSIONS_URL.format(cik=cik)] = json.dumps(dict(SUBMISSION, cik=str(cik), name=name, sic=str(sic), tickers=[], formerNames=[]))
    status = cd.read("sec", "2026-12-08", sources=sources_with(**{s: FILLED for s in cd.SEC_SOURCES}), folder=str(tmp_path), fetcher=FakeFetcher(answers))
    assert status == "ok"
    doc = cd.load_raw(cd.SEC_RAW, str(tmp_path))
    got = [(c["cik"], c["rank"], c["rank_by"], c["tickers"]) for c in doc["companies"]]
    assert got == [(1652044, 1, "float", ["GOOGL", "GOOG"]), (19617, 2, "float", ["JPM"]), (444, 3, "revenue", ["OPT"])], "the blank check is dropped"


def test_a_float_filed_at_the_wrong_scale_is_set_aside():
    assert not cd.plausible_float(4.4e15, 3.7e9, False), "Cabot's 2025 cover: $4.4 quadrillion"
    assert not cd.plausible_float(6.8e12, 6.5e8, False), "over the largest company's value"
    assert not cd.plausible_float(2.4e11, 1.3e9, False), "Crawford & Co: $240B on $1.3B of revenue"
    assert not cd.plausible_float(9.6e11, None, False), "a bank-sized float with no revenue, not on the Fortune 500"
    assert cd.plausible_float(2.6e11, None, True), "Wells Fargo files no Revenues tag"
    assert cd.plausible_float(3.0e11, 4.5e9, False), "Palantir: 67 times revenue"
    assert cd.plausible_float(3.0e9, 1e5, False) is False and cd.plausible_float(3.0e9, 1e7, False), "1,000 times revenue is the limit"


def test_a_foreign_private_issuers_record_is_kept_a_fund_without_an_annual_report_is_not():
    alibaba = cd.parse_submission(dict(SUBMISSION, entityType="other", filings={"recent": {"form": ["6-K", "20-F"]}}))
    assert alibaba["annual"] and cd.excluded(alibaba) is None
    fund = cd.parse_submission(dict(SUBMISSION, entityType="other", sic="", filings={"recent": {"form": ["N-CSR", "485BPOS"]}}))
    assert cd.excluded(fund).startswith("entity type other")


def test_main_tickers_drop_preferred_series_and_warrants():
    assert cd.main_tickers(["JPM", "JPM-PC", "JPM-PD"]) == ["JPM"]
    assert cd.main_tickers(["BRK-B", "BRK-A"]) == ["BRK-B"], "the first is the main listing, whatever its form"
    assert cd.main_tickers(["GTEN", "GTENU", "GTENW"]) == ["GTEN"] and cd.main_tickers(["GOOGL", "GOOG"]) == ["GOOGL", "GOOG"]


def test_sec_display_names_lose_every_trailing_legal_form():
    assert cd.sec_strip("CRH PUBLIC LTD CO") == "CRH" and cd.sec_strip("Eaton Corp plc") == "Eaton"
    assert cd.display_name("DONALDSON Co INC", hand={}) == "Donaldson" and cd.display_name("BOX INC", hand={}) == "Box"
    assert cd.display_name("AAR CORP", hand={}) == "AAR" and cd.display_name("CME GROUP INC.", hand={}) == "CME Group"
    assert cd.display_name("MERCADOLIBRE INC", 1099590) == "MercadoLibre", "pipeline/company_names.json"


def test_inverted_names_with_initials_and_abbreviations():
    assert cd.key("HUNT J B TRANSPORT SERVICES INC") in cd.rotated_keys("HUNT J B TRANSPORT SERVICES INC") or \
        cd.key("J.B. Hunt Transport Services") in cd.rotated_keys("HUNT J B TRANSPORT SERVICES INC")
    assert cd.key("Expeditors Intl. of Washington") == cd.key("EXPEDITORS INTERNATIONAL OF WASHINGTON INC")


def test_a_different_line_can_name_a_website():
    reg = [entry("Mosaic", group="fortune500", rank=300)]
    records = [("sec_company_tickers_exchange", rec("MOSAIC CO", cik=1285785, rank=600)), ("fund_a16z", rec("Mosaic", website="https://mosaic.us"))]
    cd.attach(reg, records, {}, {"different": [["mosaic.us", "Mosaic"]]})
    assert reg[0]["directory"]["sources"] == ["sec_company_tickers_exchange"], "the SEC's Mosaic joins; a16z's stays apart"
    assert [e["company"] for e in reg[1:]] == ["Mosaic"] and reg[1]["directory"]["apart_from"] == ["Mosaic"]


def test_two_cik_never_join_through_a_former_name():
    reg = [entry("Citigroup", group="fortune50", rank=24), entry("Travelers", group="fortune100", rank=99)]
    records = [("sec_company_tickers_exchange", rec("CITIGROUP INC", cik=831001, rank=40, former_names=["TRAVELERS GROUP INC"])),
               ("sec_company_tickers_exchange", rec("TRAVELERS COMPANIES, INC.", cik=86312, rank=150))]
    report = cd.attach(reg, records, {}, {})
    assert reg[0]["directory"]["cik"] == 831001 and reg[1]["directory"]["cik"] == 86312 and not report["collisions"]


FX = {"JPY": 0.0067, "EUR": 1.1, "GBP": 1.3}


def facts_fixture(name):
    with open(os.path.join(os.path.dirname(__file__), "fixtures", "company_directory", name)) as f:
        return json.load(f)


def test_companyfacts_revenue_is_the_latest_full_fiscal_year_converted():
    usd, cur, end = cd.parse_companyfacts_revenue(facts_fixture("companyfacts_ifrs_jpy.json"), FX, "2026-12-08")
    assert (cur, end) == ("JPY", "2026-03-31"), "the fiscal year ended March 2026, not the half-year after it"
    assert usd == 50_000_000_000_000 * 0.0067, "IFRS Revenue before RevenueFromContractsWithCustomers"
    assert cd.parse_companyfacts_revenue(facts_fixture("companyfacts_ifrs_jpy.json"), FX, "2026-03-15")[2] == "2025-03-31", \
        "a year that ends after the read date is not yet a full year"


def test_companyfacts_revenue_in_a_currency_with_no_rate_is_logged_and_not_used():
    missing = set()
    usd, cur, end = cd.parse_companyfacts_revenue(facts_fixture("companyfacts_usgaap_eur.json"), FX, "2026-12-08", missing)
    assert (usd, cur, end) == (17_000_000_000 * 1.1, "EUR", "2025-12-31") and missing == {"XAU"}
    assert cd.parse_companyfacts_revenue(facts_fixture("companyfacts_usgaap_eur.json"), {}, "2026-12-08", missing) is None


def test_companyfacts_with_no_recent_annual_revenue_or_none_at_all_give_no_figure():
    assert cd.parse_companyfacts_revenue(facts_fixture("companyfacts_stale.json"), FX, "2026-12-08") is None, "last filed for 2021"
    assert cd.parse_companyfacts_revenue(None, FX, "2026-12-08") is None and cd.parse_companyfacts_revenue({"facts": {}}, FX, "2026-12-08") is None


def sub_payload(cik, forms, entity="other", sic="3711", name="FIXTURE"):
    return dict(SUBMISSION, cik=str(cik), name=name, entityType=entity, sic=sic, tickers=[], formerNames=[], filings={"recent": {"form": forms}})


def test_only_foreign_annual_filers_get_their_companyfacts_read_and_a_404_is_no_figure():
    subs = {1: sub_payload(1, ["20-F", "6-K"]), 2: sub_payload(2, ["10-K"], entity="operating"), 3: sub_payload(3, ["40-F"]),
            4: sub_payload(4, ["20-F"], sic="6770"), 5: None, 6: sub_payload(6, ["20-F"])}
    facts = {1: facts_fixture("companyfacts_ifrs_jpy.json"), 6: facts_fixture("companyfacts_stale.json")}
    asked = []

    def get_facts(cik):
        asked.append(cik)
        return facts.get(cik)   # 3: a 404
    get_sub = lambda cik: cd.parse_submission(subs[cik]) if subs[cik] else None
    out, cur, counts = cd.foreign_revenues([1, 2, 3, 4, 5, 6], get_sub, get_facts, FX, "2026-12-08")
    assert asked == [1, 3, 6], "no companyfacts for a 10-K filer, a blank check or a filer with no record"
    assert set(out) == {1} and cur == {1: "JPY"}
    assert counts["no companyfacts (404)"] == 1 and counts["no annual revenue"] == 1 and counts["submissions read"] == 6


def test_a_foreign_filer_ranks_among_us_companies_by_its_converted_revenue(monkeypatch, tmp_path):
    monkeypatch.setenv("SEC_USER_AGENT", "test agent test@example.com")
    tickers = {"fields": ["cik", "name", "ticker", "exchange"], "data": [
        [10, "BIG US CORP", "BIG", "NYSE"], [20, "SMALL US CORP", "SML", "Nasdaq"], [900001, "FIXTURE MOTOR CORP", "FXM", "NYSE"]]}
    answers = {cd.TICKERS_URL: json.dumps(tickers),
               cd.frame_url("dei", "EntityPublicFloat", "CY2025Q2I"): json.dumps(frame([(10, "2025-06-30", 9e11), (20, "2025-06-30", 1e9)])),
               cd.frame_url("us-gaap", "Revenues", "CY2025"): json.dumps(frame([(10, "2025-12-31", 5e11), (20, "2025-12-31", 1e8)], "Revenues")),
               cd.FACTS_URL.format(cik=900001): json.dumps(facts_fixture("companyfacts_ifrs_jpy.json"))}
    answers[cd.SUBMISSIONS_URL.format(cik=900001)] = json.dumps(sub_payload(900001, ["20-F", "6-K"], name="FIXTURE MOTOR CORP"))
    for cik in (10, 20):
        answers[cd.SUBMISSIONS_URL.format(cik=cik)] = json.dumps(sub_payload(cik, ["10-K"], entity="operating", name=f"CO {cik}"))
    fetcher = FakeFetcher(answers)
    assert cd.read("sec", "2026-12-08", sources=sources_with(**{s: FILLED for s in cd.SEC_SOURCES}), folder=str(tmp_path), fetcher=fetcher) == "ok"
    got = {c["cik"]: (c["rank"], c["rank_by"], c["foreign"]) for c in cd.load_raw(cd.SEC_RAW, str(tmp_path))["companies"]}
    assert got == {10: (1, "float", False), 900001: (2, "revenue", True), 20: (3, "float", False)}, \
        "$335B of yen revenue ranks second, between the two US floats (revenue ranks: big, fixture, small)"


def test_redo_recomputes_a_read_only_when_every_read_is_of_that_date(monkeypatch, tmp_path):
    monkeypatch.setenv("SEC_USER_AGENT", "test agent test@example.com")
    srcs = sources_with(**{s: FILLED for s in cd.SEC_SOURCES})
    doc = fresh(cd.SEC_RAW)
    cd.apply_read(doc, "2026-12-07", [{"name": "OLD", "cik": 1, "rank": 1}], cd.sec_ident)
    cd.save_raw(doc, str(tmp_path))
    fetcher = FakeFetcher({cd.TICKERS_URL: json.dumps(TICKERS),
                           cd.frame_url("dei", "EntityPublicFloat", "CY2025Q2I"): json.dumps(frame([(1652044, "2025-06-30", 2e12)]))})
    fetcher.answers[cd.SUBMISSIONS_URL.format(cik=1652044)] = json.dumps(sub_payload(1652044, ["10-K"], entity="operating", name="Alphabet Inc."))
    with pytest.raises(ValueError):
        cd.read("sec", "2026-12-07", sources=srcs, folder=str(tmp_path), fetcher=fetcher)
    assert cd.read("sec", "2026-12-07", sources=srcs, folder=str(tmp_path), fetcher=fetcher, redo=True) == "ok"
    redone = cd.load_raw(cd.SEC_RAW, str(tmp_path))
    assert [c["cik"] for c in redone["companies"]] == [1652044] and redone["reads"] == [{"date": "2026-12-07", "status": "ok", "n": 1}]
    cd.apply_read(redone, "2027-01-07", [{"name": "Alphabet Inc.", "cik": 1652044, "rank": 1}], cd.sec_ident)
    cd.save_raw(redone, str(tmp_path))
    with pytest.raises(SystemExit, match="--redo only"):
        cd.read("sec", "2027-01-07", sources=srcs, folder=str(tmp_path), fetcher=fetcher, redo=True)


def test_a_filer_with_revenue_only_in_another_currency_is_converted_for_the_rank():
    frames = {("us-gaap", "Revenues", "USD"): {1: ("2025-12-31", 500)},
              ("ifrs-full", "Revenue", "JPY"): {2: ("2026-03-31", 100_000), 1: ("2025-12-31", 9)},
              ("ifrs-full", "Revenue", "EUR"): {3: ("2025-12-31", 200)}}
    get = lambda taxonomy, tag, period, unit="USD": frames.get((taxonomy, tag, unit), {})
    rev, conv = cd.revenues_in_usd(get, 2025, {1, 2, 3, 4}, {"JPY": 0.0067, "EUR": 1.1})
    assert rev == {1: 500, 2: 100_000 * 0.0067, 3: 200 * 1.1} and conv == {2: "JPY", 3: "EUR"}, "a USD figure wins; 4 has none"


def test_read_sec_stops_when_frames_serves_no_public_float(monkeypatch, tmp_path):
    monkeypatch.setenv("SEC_USER_AGENT", "test agent test@example.com")
    with pytest.raises(SystemExit, match="--facts"):
        cd.read("sec", "2026-12-08", sources=sources_with(**{s: FILLED for s in cd.SEC_SOURCES}), folder=str(tmp_path),
                fetcher=FakeFetcher({cd.TICKERS_URL: json.dumps(TICKERS)}))


def test_the_fx_table_covers_the_reporting_currencies():
    fx = cd.load_hand(cd.FX, {})
    assert set(fx["usd_per"]) >= {"EUR", "JPY", "CNY", "TWD", "GBP", "CAD", "KRW", "INR", "CHF", "BRL", "HKD", "AUD", "MXN", "SEK", "DKK", "NOK", "ILS", "SGD", "ZAR"}
    assert all(0 < v < 2 for v in fx["usd_per"].values()) and "never shown" in fx["note"]


# ---------------------------------------------------------------- the registry it extends

@pytest.fixture(scope="module")
def registry_now():
    from pipeline import merge_registry
    return merge_registry.build()


def fixture_records():
    return [
        ("sec_company_tickers_exchange", rec("Alphabet Inc.", cik=1652044, tickers=["GOOGL", "GOOG"], rank=4, rank_by="float", sic=7370)),
        ("sec_company_tickers_exchange", rec("Accenture plc", cik=1467373, tickers=["ACN"], rank=40, rank_by="float", sic=7389)),
        ("sec_company_tickers_exchange", rec("ACME WIDGETS CORP /DE/", cik=99, tickers=["ACMW"], rank=1999, rank_by="revenue", sic=3714,
                                             sic_description="Motor Vehicle Parts")),
        ("fund_a16z", rec("Stripe", website="https://stripe.com")),
        ("fund_a16z", rec("Zebra Robotics Fixture", website="https://zebrarobotics.example")),
        ("fund_sequoia", rec("Gone Fixture Co", active=False, missed=2)),
        ("fund_sequoia", rec("Instagram")),   # a name of Meta Platforms in pipeline/company_aliases.json
    ]


ALIASES = {"Meta Platforms": {"names": ["Facebook", "Instagram"], "why": "brands"}}


def test_the_committed_registry_is_the_merge_before_the_directory_plus_the_directory_only(registry_now):
    """data/registry.json minus the directory's blocks and the entries it added is, byte for byte, what the merge
    wrote before the directory existed."""
    with open(cd.REGISTRY) as f:
        committed = json.load(f)
    before = [{k: v for k, v in e.items() if k != "directory"} for e in committed[:len(registry_now)]]
    assert json.dumps(before, indent=1) == json.dumps(registry_now, indent=1)
    assert all(e["ats"] == "unsupported" and "directory" in e for e in committed[len(registry_now):])


def test_existing_entries_change_only_by_the_directory_block_and_the_boards_are_the_same(registry_now):
    reg = copy.deepcopy(registry_now)
    report = cd.attach(reg, fixture_records(), cd.mba_employers(), {}, aliases=ALIASES)
    n = len(registry_now)
    for old, new in zip(registry_now, reg[:n]):
        assert json.dumps({k: v for k, v in new.items() if k != "directory"}, indent=1) == json.dumps(old, indent=1)
    boards = lambda r: [(e["company"], e["ats"], json.dumps(e.get("config"), sort_keys=True)) for e in r if e["ats"] != "unsupported"]
    assert boards(reg) == boards(registry_now)
    alphabet = next(e for e in reg if e["company"] == "Alphabet")
    assert alphabet["directory"]["tickers"] == ["GOOGL", "GOOG"] and alphabet["directory"]["sources"] == ["sec_company_tickers_exchange"]
    assert next(e for e in reg if e["company"] == "Stripe")["directory"]["sources"] == ["fund_a16z"]
    added = {e["company"]: e for e in reg[n:]}
    assert set(added) == {"Accenture", "Acme Widgets", "Zebra Robotics Fixture", "Gone Fixture Co"}, "the MBA employer keeps its own name"
    for e in added.values():
        assert e["ats"] == "unsupported" and e["config"] == {} and "rank" not in e and e["group"] in ("public", "startup")
    assert added["Acme Widgets"]["sector"] == "Automotive & Transportation" and added["Acme Widgets"]["directory"]["rank"] == 1999
    assert added["Gone Fixture Co"]["directory"]["active"] is False
    assert next(e for e in reg if e["company"] == "Meta Platforms")["directory"] == {"brands": ["Instagram"]}, \
        "a brand reached through the alias file is a name, not a source"
    assert report["alias_matches"] == ["Instagram -> Meta Platforms"]
    assert report["attached"] == 2 and report["added"] == 4


def test_the_scrapers_registry_is_unchanged_for_every_role_set(registry_now, tmp_path, monkeypatch):
    """pipeline.scrape.load_registry, which scrape, backlog, extract, build_graph and the evals read: the same employers
    with a board, in the same order, for product, mba and tech; the MBA employer's list still replaces a same-named row."""
    from pipeline import scrape
    reg = copy.deepcopy(registry_now)
    cd.attach(reg, fixture_records(), cd.mba_employers(), {}, aliases=ALIASES)
    (tmp_path / "data").mkdir()
    os.symlink(os.path.join(ROOT, "data", "raw"), tmp_path / "data" / "raw")
    sets = {}
    for label, r in (("before", registry_now), ("after", reg)):
        (tmp_path / "data" / "registry.json").write_text(json.dumps(r))
        monkeypatch.setattr(scrape, "ROOT", str(tmp_path))
        for rs in ("product", "mba", "tech"):
            sets[(label, rs)] = [(e["company"], e.get("ats"), json.dumps(e.get("config"), sort_keys=True), e.get("category"))
                                 for e in scrape.load_registry(rs) if e.get("ats") in scrape.ADAPTERS]
        if label == "after":
            assert not [e for e in scrape.load_registry("mba") if e["company"] == "Accenture" and e.get("directory")]
    for rs in ("product", "mba", "tech"):
        assert sets[("after", rs)] == sets[("before", rs)], rs


def merged_startups(tmp_path, monkeypatch, rows):
    """pipeline.merge_registry.build over a raw folder holding only these registry_startups.json rows."""
    from pipeline import merge_registry
    (tmp_path / "fortune500_2026.json").write_text("[]")
    (tmp_path / "funds.json").write_text(json.dumps([{"id": "a16z", "name": "a16z"}, {"id": "yc", "name": "Y Combinator"},
                                                     {"id": "sequoia", "name": "Sequoia Capital"}]))
    (tmp_path / "registry_startups.json").write_text(json.dumps(rows))
    monkeypatch.setattr(merge_registry, "RAW", str(tmp_path))
    return {e["company"]: e for e in merge_registry.build()}


def test_two_names_on_one_board_keep_the_boards_name_unless_a_row_says_keep_name(tmp_path, monkeypatch):
    def rows(keep):
        own = {"company": "Acme Labs", "ats": "ashby", "config": {"board": "acme"}, "verified": True, "funds": ["yc"]}
        if keep:
            own["keep_name"] = True
        other = {"company": "Acme", "ats": "ashby", "config": {"board": "acme"}, "verified": True, "funds": ["a16z", "sequoia"]}
        return [own, other]
    before = merged_startups(tmp_path, monkeypatch, rows(False))
    assert list(before) == ["Acme"] and before["Acme"]["also_listed_as"] == ["Acme Labs"], "the name the board uses"
    assert before["Acme"]["funds"] == ["a16z", "sequoia", "yc"]
    after = merged_startups(tmp_path, monkeypatch, rows(True))
    assert list(after) == ["Acme Labs"] and after["Acme Labs"]["also_listed_as"] == ["Acme"]
    assert after["Acme Labs"]["funds"] == ["yc", "a16z", "sequoia"] and after["Acme Labs"]["keep_name"] is True
    assert after["Acme Labs"]["config"] == {"board": "acme"}


def entry(name, group="startup", **kw):
    return dict({"company": name, "group": group, "ats": "unsupported", "config": {}}, **kw)


def test_websites_that_differ_keep_two_companies_apart():
    reg = [entry("Maven Clinic", website="https://mavenclinic.com", also_listed_as=["Maven"]),
           entry("Apollo.io", website="https://apollo.io", also_listed_as=["Apollo"]),
           entry("Genesis", website="https://genesis.global")]
    records = [("fund_a16z", rec("Maven", website="https://maven.com")), ("fund_a16z", rec("Apollo", website="https://apollographql.com")),
               ("fund_khosla", rec("Genesis", website="https://genesis.ai")),
               ("fund_a16z", rec("Bounce", website="https://bounce.com")), ("fund_accel", rec("Bounce", website="https://bounceinfinity.com"))]
    report = cd.attach(reg, records, {}, {})
    assert [e["company"] for e in reg[3:]] == ["Apollo", "Bounce", "Bounce", "Genesis", "Maven"]
    assert all("directory" not in e for e in reg[:3]), "no entry took a company with another website"
    assert next(e for e in reg[3:] if e["company"] == "Genesis")["directory"]["apart_from"] == ["Genesis"]
    assert [e["directory"]["apart_from"] for e in reg[3:] if e["company"] == "Bounce"] == [["Bounce"], ["Bounce"]]
    assert len(report["apart_websites"]) == 3 and any("websites differ" in k[2] for k in report["kept_apart"])
    reg2 = [entry("Genesis", website="https://genesis.global")]
    cd.attach(reg2, [records[2]], {}, {"same": [["Genesis", "Genesis"]]})
    assert "directory" in reg2[0], "a same line overrides the websites"


def test_a_key_match_joins_when_only_one_side_has_a_website():
    reg = [entry("Notion", website="https://notion.so")]
    cd.attach(reg, [("fund_sequoia", rec("Notion"))], {}, {})
    assert reg[0]["directory"]["sources"] == ["fund_sequoia"] and len(reg) == 1


def test_a_one_word_fund_name_joins_a_fortune_or_mba_entry_only_by_alias_or_same():
    reg = [entry("Mosaic", group="fortune500", rank=300), entry("Apple", group="fortune50", rank=4)]
    report = cd.attach(reg, [("fund_a16z", rec("Mosaic", website="https://mosaic.us")), ("fund_sequoia", rec("Apple"))], {}, {})
    assert [e["company"] for e in reg[2:]] == ["Apple", "Mosaic"] and len(report["one_word_review"]) == 2
    reg = [entry("Apple", group="fortune50", rank=4)]
    cd.attach(reg, [("fund_sequoia", rec("Apple"))], {}, {"same": [["Apple", "Apple"]]})
    assert reg[0]["directory"]["sources"] == ["fund_sequoia"] and len(reg) == 1
    reg = [entry("Cisco Systems", group="fortune100", rank=80)]
    cd.attach(reg, [("fund_sequoia", rec("Cisco"))], {}, {}, aliases={"Cisco Systems": {"names": ["Cisco"]}})
    assert reg[0]["directory"] == {"brands": ["Cisco"]}


def test_an_entrys_own_website_wins():
    reg = [entry("Stripe", website="https://stripe.com")]
    cd.attach(reg, [("fund_a16z", rec("Stripe", website="https://stripe.com/us"))], {}, {})
    assert "website" not in reg[0]["directory"] and reg[0]["website"] == "https://stripe.com"


def test_an_sec_name_matches_by_the_inverted_name_and_new_near_names_are_listed():
    reg = [entry("Charles Schwab", group="fortune250", rank=170), entry("Robinhood", funds=["a16z"])]
    records = [("sec_company_tickers_exchange", rec("SCHWAB CHARLES CORP", cik=316709, rank=50)),
               ("sec_company_tickers_exchange", rec("Robinhood Markets, Inc.", cik=1783879, rank=200))]
    report = cd.attach(reg, records, {}, {})
    assert reg[0]["directory"]["cik"] == 316709 and report["rotation_matches"] == ["Schwab Charles -> Charles Schwab"]
    assert report["sec_near_names"] == ["Robinhood Markets / Robinhood"]


def test_near_names_both_ways():
    old = {"Marsh & McLennan": cd.key_words("Marsh & McLennan"), "Robinhood": ["robinhood"]}
    new = {"Marsh & McLennan Companies Inc": cd.key_words("Marsh & McLennan Companies Inc"), "Marsh": ["marsh"], "Robin": ["robin"]}
    assert ("Marsh", "Marsh & McLennan") in cd.near_names(new, old)
    assert not [p for p in cd.near_names(new, old) if p[0] == "Robin"], "a word's start is not a word"


def test_the_real_registry_scrapes_what_git_head_scrapes(tmp_path, monkeypatch):
    """data/registry.json as it is now against the committed one: the same employers with a board, in the same order,
    for every role set (the directory adds no board). Skipped where git is not available."""
    import shutil
    import subprocess
    from pipeline import scrape
    if not shutil.which("git"):
        pytest.skip("git is not available")
    try:
        head = json.loads(subprocess.run(["git", "show", "HEAD:data/registry.json"], cwd=ROOT, capture_output=True, check=True).stdout)
    except (subprocess.CalledProcessError, ValueError):
        pytest.skip("no committed data/registry.json")
    with open(cd.REGISTRY) as f:
        now = json.load(f)
    (tmp_path / "data").mkdir()
    os.symlink(os.path.join(ROOT, "data", "raw"), tmp_path / "data" / "raw")
    monkeypatch.setattr(scrape, "ROOT", str(tmp_path))
    sets = {}
    for label, r in (("head", head), ("now", now)):
        (tmp_path / "data" / "registry.json").write_text(json.dumps(r))
        for rs in ("product", "mba", "tech"):
            sets[(label, rs)] = [(e["company"], e.get("ats"), json.dumps(e.get("config"), sort_keys=True), e.get("category"))
                                 for e in scrape.load_registry(rs) if e.get("ats") in scrape.ADAPTERS]
    for rs in ("product", "mba", "tech"):
        assert sets[("now", rs)] == sets[("head", rs)], rs


def test_the_python_search_mirrors_the_browser_order():
    rows = [["Alphabet", ["Google", "YouTube"], ["GOOG"], 2, 0, [0], 1], ["Goodwin", [], [], 2, 0, [0], 0],
            ["GoodRx", [], [], 2, 0, [0], 1], ["JPMorgan Chase", ["JP Morgan"], [], 2, 0, [0], 1], ["Eli Lilly", [], [], 2, 0, [0], 1]]
    ix = cd.web_index(rows)
    assert cd.web_search(ix, "goog") == ["Alphabet"], "a whole ticker match"
    assert cd.web_search(ix, "goo") == ["GoodRx", "Alphabet", "Goodwin"], "postings first: a name's start, then an other name's"
    assert cd.web_search(ix, "jpmorgan")[0] == "JPMorgan Chase" and cd.web_search(ix, "eli lilly and company") == ["Eli Lilly"]


# ---------------------------------------------------------------- publish

SOURCES = {"fortune500_2026": {"id": "fortune500_2026", "title": "Fortune 500, 2026", "url": "u", "date_read": "2026-12-02"},
           "fund_portfolio_legacy": {"id": "fund_portfolio_legacy", "title": "legacy", "url": None, "date_read": "2026-12-02"},
           "mba_employers": {"id": "mba_employers", "title": "MBA", "url": None, "date_read": "2026-10-13"},
           "sec_company_tickers_exchange": {"id": "sec_company_tickers_exchange", "title": "SEC", "url": "s", "date_read": "2026-12-08"},
           "fund_a16z": {"id": "fund_a16z", "title": "a16z", "url": "a", "date_read": "2026-12-08"}}
SECTORS = ["Technology", "Financials", "Automotive & Transportation"]


def small_registry():
    return [
        {"company": "Bigco", "rank": 2, "group": "fortune50", "ats": "workday", "config": {}, "sector": "Technology",
         "directory": {"sources": ["sec_company_tickers_exchange"], "active": True, "tickers": ["BIG"], "legal_name": "BIGCO HOLDINGS INC", "rank": 7}},
        {"company": "Firstco", "rank": 1, "group": "fortune50", "ats": "unsupported", "config": {}, "sector": "Financials"},
        {"company": "Zeta AI", "group": "startup", "ats": "ashby", "config": {}, "sector": "Technology", "funds": ["a16z"], "also_listed_as": ["Zeta"]},
        {"company": "Alpha Labs", "group": "startup", "ats": "ashby", "config": {}, "sector": "Startup (unclassified)", "funds": ["a16z"]},
        {"company": "Midco", "group": "public", "ats": "unsupported", "config": {}, "sector": "Automotive & Transportation",
         "directory": {"sources": ["sec_company_tickers_exchange"], "active": True, "tickers": ["MID"], "rank": 3}},
        {"company": "Oldco", "group": "public", "ats": "unsupported", "config": {}, "sector": "Technology",
         "directory": {"sources": ["sec_company_tickers_exchange"], "inactive_in": ["sec_company_tickers_exchange"], "active": False, "rank": 2500}},
        {"company": "Newstart", "group": "startup", "ats": "unsupported", "config": {}, "sector": "Startup (unclassified)",
         "directory": {"sources": ["fund_a16z"], "active": True, "names": ["Newstart", "Newstart Inc"], "website": "https://ns.io"}},
    ]


def test_publish_rows_order_kinds_sources_postings_and_jobs_names():
    mba = {"Consultco": {"category": "Strategy consulting", "website": None}, "Bigco": {"category": "Consumer goods", "website": None}}
    jobs = ["Bigco", "Zeta AI", "Consultco", "Alpha Labs", "Oldco"]
    rows, table, report = cd.build(small_registry(), mba, jobs, SOURCES, {}, {}, SECTORS)
    assert [r[0] for r in rows] == ["Firstco", "Bigco", "Midco", "Alpha Labs", "Consultco", "Oldco", "Zeta AI", "Newstart"], "an inactive entry has no SEC rank"
    assert [s["id"] for s in table] == ["fortune500_2026", "fund_portfolio_legacy", "mba_employers", "fund_a16z", "sec_company_tickers_exchange"]
    by = {r[0]: r for r in rows}
    assert by["Bigco"] == ["Bigco", ["BIGCO HOLDINGS", "BIGCO HOLDINGS INC"], ["BIG"], 0, 0, [0, 2, 4], 1], \
        "public, Fortune and MBA sources, the legal names (the browser does not drop 'holdings')"
    assert by["Zeta AI"][1] == ["Zeta"] and by["Zeta AI"][3] == 1
    assert by["Alpha Labs"][4] == -1, "an unclassified startup has no sector"
    assert by["Consultco"][3] == 2 and by["Consultco"][4] == -1, "a consulting firm's sector is not among these three"
    assert by["Newstart"][1] == [], "Newstart Inc is redundant; a website's label (ns) is never an other name"
    assert by["Newstart"][3] == 1, "a company from a venture source is venture-backed"
    assert by["Oldco"][6] == 1, "an inactive entry stays while we hold its postings"
    rows, _, report = cd.build(small_registry(), mba, ["Bigco"], SOURCES, {}, {}, SECTORS)
    assert "Oldco" not in [r[0] for r in rows] and report["inactive_left_out"] == ["Oldco"]


def test_a_jobs_name_spelled_differently_is_kept_on_the_row():
    rows, _, _ = cd.build(small_registry(), {}, ["Bigco Inc."], SOURCES, {}, {}, SECTORS)
    assert next(r for r in rows if r[0] == "Bigco")[6:] == [1, "Bigco Inc."]


def test_an_other_name_two_companies_claim_is_dropped_unless_the_hand_file_assigns_it():
    reg = small_registry()
    reg[2]["also_listed_as"] = ["Shared"]
    reg[3]["also_listed_as"] = ["Shared", "Bigco"]
    rows, _, report = cd.build(reg, {}, [], SOURCES, {}, {}, SECTORS)
    by = {r[0]: r for r in rows}
    assert "Shared" not in by["Zeta AI"][1] and "Shared" not in by["Alpha Labs"][1]
    assert "Bigco" not in by["Alpha Labs"][1], "another company's own name is never an other name"
    assert len(report["ambiguous"]) == 2
    rows, _, report = cd.build(reg, {}, [], SOURCES, {"Zeta AI": {"names": ["Shared", "Midco"], "why": "test"}, "Nobody": {"names": ["X"]}}, {}, SECTORS)
    by = {r[0]: r for r in rows}
    assert "Shared" in by["Zeta AI"][1] and "Shared" not in by["Alpha Labs"][1]
    assert "Midco" not in by["Zeta AI"][1] and report["alias_conflicts"]
    assert report["alias_keys_unmatched"] == ["Nobody"]


def test_a_same_line_merges_an_mba_employer_into_a_registry_entry():
    rows, _, _ = cd.build(small_registry(), {"Big Company": {"category": None, "website": None}}, [], SOURCES, {},
                          {"same": [["Bigco", "Big Company"]]}, SECTORS)
    assert "Big Company" in next(r for r in rows if r[0] == "Bigco")[1]
    assert "Big Company" not in [r[0] for r in rows]


def test_publish_writes_compact_json(tmp_path, monkeypatch):
    reg = tmp_path / "registry.json"
    reg.write_text(json.dumps(small_registry()))
    srcs = tmp_path / "build_sources.json"
    srcs.write_text(json.dumps({"sources": [], "directory_sources": list(SOURCES.values())}))
    sectors = tmp_path / "sectors.json"
    sectors.write_text(json.dumps({s: [] for s in SECTORS}))
    monkeypatch.setattr(cd, "REGISTRY", str(reg))
    monkeypatch.setattr(cd, "SOURCES", str(srcs))
    monkeypatch.setattr(cd, "SECTORS", str(sectors))
    monkeypatch.setattr(cd, "JOBS_OPEN", str(tmp_path / "none.json"))
    monkeypatch.setattr(cd, "RAW", str(tmp_path))
    out = tmp_path / "companies.json"
    cd.publish(today="2026-12-08", out_path=str(out))
    text = out.read_text()
    doc = json.loads(text)
    assert text == json.dumps(doc, ensure_ascii=False, separators=(",", ":")), "compact: no indent, no spaces"
    assert list(doc) == ["generated", "kinds", "sectors", "sources", "companies"]
    assert [r[0] for r in doc["companies"]] == ["Firstco", "Bigco", "Midco", "Alpha Labs", "Newstart", "Zeta AI"]
    assert doc["generated"] == "2026-12-08" and doc["kinds"] == ["public", "venture-backed", "other"] and doc["sectors"] == SECTORS


# ---------------------------------------------------------------- the hand files

def test_every_sic_code_of_a_division_maps_to_a_site_sector():
    with open(cd.SECTORS) as f:
        sectors = set(json.load(f))
    table = cd.load_hand(cd.SIC_SECTORS, {})["ranges"]
    assert {s for _, _, s, _ in table} <= sectors | {"Other"}
    divisions = [(100, 999), (1000, 1499), (1500, 1799), (2000, 3999), (4000, 4999), (5000, 5199), (5200, 5999), (6000, 6799), (7000, 8999)]
    unmapped = [c for lo, hi in divisions for c in range(lo, hi + 1) if cd.sic_sector(c, table) == "Other"
                and not (300 <= c < 700 or 1100 <= c < 1200 or 4300 <= c < 4400 or 6412 <= c < 6500 or 7100 <= c < 7200 or 7400 <= c < 7500 or 7700 <= c < 7800 or 8500 <= c < 8600 or 6600 <= c < 6700)]   # no such major groups
    assert not unmapped, f"SIC codes with no sector: {unmapped[:10]}"
    assert cd.sic_sector(9995, table) == "Other" and cd.sic_sector(None, table) == "Other"
    assert (cd.sic_sector(2834, table), cd.sic_sector(7372, table), cd.sic_sector(6324, table), cd.sic_sector(3711, table)) == \
        ("Health Care", "Technology", "Health Care", "Automotive & Transportation")


def test_the_alias_file_gives_each_name_to_one_company():
    aliases = cd.load_hand(cd.ALIASES, {})
    seen = {}
    for target, a in aliases.items():
        if target.startswith("_"):
            continue
        assert isinstance(a["names"], list) and a["names"] and a.get("why"), target
        for n in a["names"]:
            k = cd.key(n)
            assert seen.setdefault(k, target) == target, f"{n} is given to {seen[k]} and {target}"


# ---------------------------------------------------------------- the monthly job's summary

def test_the_monthly_summary_counts_new_missed_inactive_and_failed_streaks(tmp_path):
    folder = str(tmp_path)
    a = fresh("fund_a16z")
    cd.apply_read(a, "2026-01-01", names(*[f"Co {i}" for i in range(10)]), cd.fund_ident)
    cd.apply_read(a, "2026-02-01", names(*[f"Co {i}" for i in range(1, 10)]), cd.fund_ident)
    cd.apply_read(a, "2026-03-01", names(*[f"Co {i}" for i in range(2, 10)], "Newco"), cd.fund_ident)
    cd.save_raw(a, folder)
    k = fresh("fund_khosla")
    cd.apply_read(k, "2026-01-01", names("Acme"), cd.fund_ident)
    for d in ("2026-02-01", "2026-03-01"):
        cd.record_failed(k, d, folder)
    srcs = sources_with(fund_a16z=FILLED, fund_khosla=FILLED, fund_sequoia=dict(FILLED, fetch="hand", pruned=False, date_read="2026-01-05"))
    rows = {r["source"]: r for r in cd.source_summary("2026-03-01", srcs, folder)}
    assert rows["fund_a16z"] == {"source": "fund_a16z", "status": "ok", "n": 9, "new": 1, "missed_once": 1, "turned_inactive": 1,
                                 "failed_in_a_row": 0, "note": ""}
    assert rows["fund_khosla"]["status"] == "failed" and rows["fund_khosla"]["failed_in_a_row"] == 2
    assert "fund_sequoia" not in rows, "a source with no raw file and no script is not listed"
    md = cd.summary_markdown(list(rows.values()), {"rows": 10, "bytes": 100}, {"rows": 11, "bytes": 110})
    assert "| fund_khosla | failed | 0 |" in md and "10 rows, 100 bytes before; 11 rows, 110 bytes after" in md
    cd.record_failed(k, "2026-04-01", folder)
    assert "three reads in a row" in cd.summary_markdown(cd.source_summary("2026-04-01", srcs, folder))


def test_publish_leaves_the_file_alone_when_only_the_date_would_change(tmp_path, monkeypatch):
    reg = tmp_path / "registry.json"
    reg.write_text(json.dumps(small_registry()))
    srcs = tmp_path / "build_sources.json"
    srcs.write_text(json.dumps({"sources": [], "directory_sources": list(SOURCES.values())}))
    sectors = tmp_path / "sectors.json"
    sectors.write_text(json.dumps({s: [] for s in SECTORS}))
    for k, v in (("REGISTRY", reg), ("SOURCES", srcs), ("SECTORS", sectors), ("JOBS_OPEN", tmp_path / "none.json"), ("RAW", tmp_path)):
        monkeypatch.setattr(cd, k, str(v))
    out = tmp_path / "companies.json"
    cd.publish(today="2026-12-08", out_path=str(out))
    cd.publish(today="2027-01-07", out_path=str(out))
    assert json.loads(out.read_text())["generated"] == "2026-12-08", "no news, no change: a refresh commits nothing"


def test_a_different_line_takes_a_pair_off_the_sec_review_list():
    reg = [entry("Robinhood", funds=["a16z"]), entry("Block", funds=["a16z"])]
    records = [("sec_company_tickers_exchange", rec("Robinhood Markets, Inc.", cik=1783879, rank=200)),
               ("sec_company_tickers_exchange", rec("H&R Block, Inc.", cik=12659, rank=300))]
    report = cd.attach(copy.deepcopy(reg), records, {}, {"different": [["H&R Block", "Block"]]})
    assert report["sec_near_names"] == ["Robinhood Markets / Robinhood"]


def test_a_website_from_the_hand_file_fills_a_record_that_has_none_and_never_replaces_one(tmp_path):
    doc = {"source": "fund_s", "reads": [], "companies": [{"name": "Eon"}, {"name": "Apollo", "website": "https://own.example"}]}
    (tmp_path / "fund_s.json").write_text(json.dumps(doc))
    got = dict((c["name"], c.get("website")) for _, c in cd.load_directory(
        str(tmp_path), {"fund_s:Eon": "https://eon.io", "fund_s:Apollo": "https://other.example", "why": {}}))
    assert got == {"Eon": "https://eon.io", "Apollo": "https://own.example"}
    assert json.loads((tmp_path / "fund_s.json").read_text()) == doc, "the raw file is not changed"


def test_the_website_file_names_records_that_exist_and_have_no_website_of_their_own():
    hand = {k: v for k, v in cd.load_hand(cd.WEBSITES, {}).items() if ":" in k}
    held = {f"{s}:{c['name']}": c for s, c in cd.load_directory(websites={})}
    assert hand and all(k in held and not held[k].get("website") and k in cd.load_hand(cd.WEBSITES, {})["why"] for k in hand)


def test_a_website_less_fund_record_joins_the_same_named_company_the_hand_file_points_to():
    reg = [entry("Eon", ats="greenhouse", website="https://eon.io", funds=["sequoia"])]
    records = [("fund_a", rec("EON", website="https://endeavornetworks.com/")), ("fund_s", rec("Eon", website="https://eon.io"))]
    cd.attach(reg, records, {}, {})
    assert reg[0]["directory"]["sources"] == ["fund_s"]
    assert [e["company"] for e in reg[1:]] == ["EON"] and reg[1]["directory"]["sources"] == ["fund_a"]


def test_of_two_rows_of_one_name_the_postings_go_to_the_one_whose_board_we_read():
    reg = [{"company": "Glow", "group": "startup", "ats": "ashby", "config": {}, "sector": "Technology", "funds": ["sequoia"]},
           {"company": "Glow", "group": "startup", "ats": "unsupported", "config": {}, "sector": "Startup (unclassified)",
            "directory": {"sources": ["fund_a16z"], "active": True, "website": "https://glowing.com/"}}]
    for order in (reg, reg[::-1]):
        rows, table, _ = cd.build(copy.deepcopy(order), {}, ["Glow"], SOURCES, {}, {}, SECTORS)
        assert sorted((r[6], [table[i]["id"] for i in r[5]]) for r in rows) == [(0, ["fund_a16z"]), (1, ["fund_portfolio_legacy"])]


def test_rows_of_one_name_carry_a_hint_and_no_other_row_does():
    reg = [{"company": "Glow", "group": "startup", "ats": "ashby", "config": {}, "sector": "Technology", "funds": ["sequoia"], "website": "https://glow.io"},
           {"company": "Glow", "group": "startup", "ats": "unsupported", "config": {}, "sector": "Startup (unclassified)",
            "directory": {"sources": ["fund_a16z"], "active": True, "website": "https://www.glowing.com/"}},
           {"company": "EON", "group": "startup", "ats": "unsupported", "config": {}, "sector": "Startup (unclassified)",
            "directory": {"sources": ["fund_a16z"], "active": True, "website": "https://endeavornetworks.com/"}},
           {"company": "Eon", "group": "public", "ats": "unsupported", "config": {}, "sector": "Technology",
            "directory": {"sources": ["sec_company_tickers_exchange"], "active": True, "tickers": ["EONX"], "rank": 9}},
           {"company": "Alone", "group": "startup", "ats": "ashby", "config": {}, "sector": "Technology", "funds": ["a16z"], "website": "https://alone.io"}]
    rows, _, report = cd.build(reg, {}, ["Glow"], SOURCES, {}, {}, SECTORS)
    got = sorted((r[0], r[6], r[7:]) for r in rows)
    assert got == [("Alone", 0, []), ("EON", 0, [0, "endeavornetworks.com"]), ("Eon", 0, [0, "EONX"]),
                   ("Glow", 0, [0, "glowing.com"]), ("Glow", 1, [0, "glow.io"])], "a domain, else the main ticker; 0 where there is no jobs name"
    assert report["same_name_without_hint"] == []
