"""The employers we cannot read now (pipeline.unread_employers): who is in the file (not read for EXPIRE_DAYS before
the folder's reference day, and no open posting of the set), who leaves it (read again, or a posting open), the public
board address of each kind of board, and the same bytes for the same inputs."""
import json
import random

from pipeline import unread_employers as U

DAYS = 14


def wd(name, host="x.wd1.myworkdayjobs.com", site="External"):
    return {"company": name, "ats": "workday", "config": {"host": host, "tenant": "x", "site": site}}


def build(reg, read_days, open_names=(), days=DAYS):
    return U.build("mba", reg, read_days, set(open_names), days)


def names(data):
    return [e["company"] for e in data["employers"]]


def test_an_employer_not_read_for_more_than_the_days_and_with_no_open_posting_is_in_with_its_board_and_last_read():
    data, _ = build([wd("Guidehouse", "guidehouse.wd1.myworkdayjobs.com", "External"), wd("Read")],
                    {"Guidehouse": "2026-11-15", "Read": "2026-12-26"})
    assert data["reference"] == "2026-12-26" and data["days"] == DAYS and data["roles"] == "mba"
    assert data["employers"] == [{"company": "Guidehouse", "url": "https://guidehouse.wd1.myworkdayjobs.com/External",
                                  "last_read": "2026-11-15"}]


def test_the_days_count_back_from_the_newest_file_not_from_today():
    # the newest scraped_at is the reference: fourteen days before it is still read (expiry's rule: more than the days)
    data, _ = build([wd("A"), wd("B"), wd("C")], {"A": "2026-12-12", "B": "2026-12-11", "C": "2026-12-26"})
    assert names(data) == ["B"]


def test_an_employer_with_an_open_posting_of_the_set_is_out_even_when_not_read():
    data, _ = build([wd("Stale but shown"), wd("Gone"), wd("Fresh")],
                    {"Stale but shown": "2026-10-01", "Gone": "2026-10-01", "Fresh": "2026-12-26"}, open_names={"Stale but shown"})
    assert names(data) == ["Gone"]


def test_an_employer_leaves_the_file_when_it_is_read_again_or_has_a_posting():
    reg = [wd("Leidos"), wd("TD"), wd("Fresh")]
    first, _ = build(reg, {"Leidos": "2026-11-15", "TD": "2026-11-15", "Fresh": "2026-12-26"})
    assert names(first) == ["Leidos", "TD"]
    later, _ = build(reg, {"Leidos": "2027-01-02", "TD": "2026-11-15", "Fresh": "2027-01-02"}, open_names={"TD"})
    assert names(later) == []


def test_an_employer_of_the_registry_with_no_file_was_never_read():
    data, _ = build([wd("New"), wd("Fresh")], {"Fresh": "2026-12-26"})
    assert data["employers"] == [{"company": "New", "url": "https://x.wd1.myworkdayjobs.com/External", "last_read": None}]


def test_an_employer_with_no_adapter_is_not_one_we_tried_to_read():
    data, _ = build([{"company": "Walmart", "ats": "unsupported", "config": {"careers_url": "https://careers.walmart.com/"}},
                     wd("Fresh")], {"Fresh": "2026-12-26"})
    assert names(data) == []


def test_an_employer_whose_board_has_no_public_address_is_left_out_and_named():
    reg = [{"company": "Home Depot", "ats": "mcloud", "config": {"host": "jobsapi-internal.m-cloud.io", "path": "/api/job"}},
           wd("Fresh")]
    data, no_url = build(reg, {"Fresh": "2026-12-26"})
    assert names(data) == [] and no_url == ["Home Depot"]


def test_no_file_at_all_gives_an_empty_list_and_no_reference():
    data, _ = build([wd("A")], {})
    assert data["employers"] == [] and data["reference"] is None


def test_the_board_address_is_a_page_a_person_opens_for_every_kind_of_board():
    url = lambda ats, **c: U.board_url({"ats": ats, "config": c})
    assert url("workday", host="td.wd3.myworkdayjobs.com", tenant="td", site="TD_Bank_Careers") == "https://td.wd3.myworkdayjobs.com/TD_Bank_Careers"
    assert url("greenhouse", board="stripe") == "https://job-boards.greenhouse.io/stripe"
    assert url("lever", board="shieldai") == "https://jobs.lever.co/shieldai"
    assert url("ashby", board="openai") == "https://jobs.ashbyhq.com/openai"
    assert url("smartrecruiters", company="AECOM2") == "https://careers.smartrecruiters.com/AECOM2"
    assert url("oracle_hcm", host="jpmc.fa.oraclecloud.com", siteNumber="CX_1001") == "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/requisitions"
    assert url("successfactors", host="jobs.exxonmobil.com") == "https://jobs.exxonmobil.com/search/"
    assert url("phenom", host="jobs.cvshealth.com") == "https://jobs.cvshealth.com/"
    assert url("gs_graphql", host="api-higher.gs.com", careers_url="https://higher.gs.com/results") == "https://higher.gs.com/results"
    assert url("amazon") == "https://www.amazon.jobs/"
    # an API host is never a page: only a careers_url names such a board
    assert url("mcloud", host="jobsapi-internal.m-cloud.io") is None
    assert url("gs_graphql", host="api-higher.gs.com") is None
    assert url("workday", host="x.wd1.myworkdayjobs.com") is None


def test_the_same_inputs_give_the_same_bytes_whatever_the_registry_order(tmp_path):
    reg = [wd(n) for n in ["zeta", "Alpha", "beta", "Émile", "TD", "td bank"]]
    days = {n["company"]: "2026-11-15" for n in reg}
    days["Fresh"] = "2026-12-26"
    reg.append(wd("Fresh"))
    outs = []
    for seed in range(3):
        r = reg[:]
        random.Random(seed).shuffle(r)
        data, _ = build(r, dict(sorted(days.items(), key=lambda kv: random.Random(seed).random())))
        p = tmp_path / f"out{seed}.json"
        U.write(str(p), data)
        outs.append(p.read_bytes())
    assert outs[0] == outs[1] == outs[2]
    assert [e["company"] for e in json.loads(outs[0])["employers"]] == ["Alpha", "beta", "TD", "td bank", "zeta", "Émile"]   # case folded, then by code point
    assert outs[0].endswith(b"}\n")


def test_open_names_are_read_per_set_from_the_flag_bits(tmp_path):
    F = {"mba": 1, "tech": 256}
    rows = [[0, 0, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0, 1], [2, 2, 0, 0, 0, 0, 256 | 2]]
    p = tmp_path / "jobs_open.json"
    p.write_text(json.dumps({"flags": F, "companies": [{"name": "P"}, {"name": "M"}, {"name": "T"}], "rows": rows}))
    assert U.open_names_of(str(p), "product") == {"P"}
    assert U.open_names_of(str(p), "mba") == {"M"}
    assert U.open_names_of(str(p), "tech") == {"T"}


def test_the_read_day_is_the_files_scraped_at_by_the_registry_slug(tmp_path):
    (tmp_path / "guidehouse.json").write_text(json.dumps({"company": "Guidehouse", "scraped_at": "2026-11-15T21:04:00", "jobs": []}))
    (tmp_path / "t-rowe-price.json").write_text(json.dumps({"company": "T. Rowe Price", "scraped_at": "2026-12-26T01:00:00", "jobs": []}))
    got = U.read_days_of([wd("Guidehouse"), wd("T. Rowe Price"), wd("Never")], str(tmp_path))
    assert got == {"Guidehouse": "2026-11-15", "T. Rowe Price": "2026-12-26"}


def test_the_file_of_each_set_follows_the_per_set_naming():
    assert U.out_path("product").endswith("web/data/unread_employers.json")
    assert U.out_path("mba").endswith("web/data/unread_employers_mba.json")
    assert U.out_path("tech").endswith("web/data/unread_employers_tech.json")
