"""pipeline/refresh_plan.py and pipeline.scrape.family_counts: a refresh starts a scrape job only for a family (or a
shard of one) with an employer to fetch in this run. No network, no database."""
import json
import sys

import pytest

from pipeline import health, refresh_plan as rp, scrape


def _reg():
    wd = [{"company": f"W{i}", "ats": "workday", "config": {"host": f"w{i}.wd5.myworkdayjobs.com"}} for i in range(5)]
    return wd + [{"company": "Kearney", "ats": "workday", "config": {"host": "kearney.wd504.myworkdayjobs.com"}},
                 {"company": "Acme", "ats": "greenhouse", "config": {"board": "acme"}},
                 {"company": "Beta", "ats": "ashby", "config": {"board": "beta"}},
                 {"company": "Gone", "ats": "unsupported", "config": {}}]


ROWS = [{"family": "workday", "shard": 1, "shards": 2, "runner": "ubuntu-latest", "minutes": 90},
        {"family": "workday", "shard": 2, "shards": 2, "runner": "ubuntu-latest", "minutes": 90},
        {"family": "greenhouse", "runner": "ubuntu-latest", "minutes": 30},
        {"family": "ashby", "runner": "ubuntu-latest", "minutes": 30},
        {"family": "yello", "runner": "ubuntu-latest", "minutes": 30}]


def test_family_counts_follow_the_scrapes_own_rule_and_its_shards():
    reg = _reg()
    full = scrape.family_counts(reg, shards={"workday": 2})
    assert full == {"ashby": 1, "greenhouse": 1, "workday": 6, "workday 1/2": 3, "workday 2/2": 3}
    only = scrape.family_counts(reg, only=["Kearney"], shards={"workday": 2})
    assert only == {"ashby": 0, "greenhouse": 0, "workday": 1, "workday 1/2": 0, "workday 2/2": 1}
    # the part is the one scrape --shard 2/2 reads
    assert "Kearney" in {e["company"] for e in scrape.shard([e for e in reg if e["ats"] == "workday"], "2/2")}
    assert scrape.family_counts(reg, only=["Acme"], failing={"beta"}) == {"ashby": 1, "greenhouse": 1, "workday": 0}
    assert scrape.family_counts(reg, failing=set()) == {"ashby": 0, "greenhouse": 0, "workday": 0}


def test_the_plan_leaves_out_an_empty_family_always_and_unselected_ones_on_a_selective_run():
    reg = _reg()
    registry = scrape.family_counts(reg, shards={"workday": 2})
    kept, left = rp.plan(ROWS, None, registry)
    assert [rp.label(r) for r in kept] == ["workday 1/2", "workday 2/2", "greenhouse", "ashby"]
    assert left == [("yello", "no employer in the registry")]
    selected = scrape.family_counts(reg, only=["Kearney"], shards={"workday": 2})
    kept, left = rp.plan(ROWS, selected, registry)
    assert [rp.label(r) for r in kept] == ["workday 2/2"]
    assert left == [("workday 1/2", "no named or failing employer"), ("greenhouse", "no named or failing employer"),
                    ("ashby", "no named or failing employer"), ("yello", "no employer in the registry")]
    kept, left = rp.plan(ROWS, scrape.family_counts(reg, failing=set(), shards={"workday": 2}), registry)
    assert kept == [] and len(left) == 5


def test_unknown_counts_keep_every_family_and_the_runner_budget_and_timeout_are_set():
    kept, left = rp.plan(ROWS, None, None, runners="self-hosted", self_hosted=["workday"], budget="0.5")
    assert len(kept) == 5 and left == []
    assert kept[0]["runner"] == ["self-hosted", "macOS"] and kept[2]["runner"] == "ubuntu-latest"
    assert kept[0]["minutes"] == 0.5 and kept[0]["timeout"] == 16
    assert ROWS[0]["runner"] == "ubuntu-latest", "the input rows are not changed"
    with pytest.raises(SystemExit, match="no family 'nope'"):
        rp.plan(ROWS, None, None, ats="nope")
    assert [r["family"] for r in rp.plan(ROWS, None, None, count_only=True)[0]] == ["workday", "workday", "greenhouse", "ashby"]


def _env(monkeypatch, tmp_path, **kw):
    out = tmp_path / "out"
    env = {"FAMILIES": "\n".join(json.dumps(r) for r in ROWS), "ATS": "all", "RUNNERS": "hosted", "SELF_HOSTED": "",
           "BUDGET": "", "ONLY": "", "FAILING": "", "TRIAL": "", "GITHUB_OUTPUT": str(out)}
    env.update(kw)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    monkeypatch.setattr(scrape, "load_registry", lambda roles: _reg())
    return out


def _outputs(out):
    return dict(line.split("=", 1) for line in out.read_text().splitlines())


def test_main_writes_the_matrix_for_a_full_run_and_a_named_one(tmp_path, monkeypatch, capsys):
    out = _env(monkeypatch, tmp_path)
    rp.main(["--roles", "mba"])
    assert _outputs(out)["count"] == "4" and "left out: no employer in the registry: yello" in capsys.readouterr().out
    out.unlink()
    _env(monkeypatch, tmp_path, ONLY=" Kearney ,")
    rp.main(["--roles", "mba"])
    o = _outputs(out)
    assert o["count"] == "1" and [rp.label(r) for r in json.loads(o["families"])] == ["workday 2/2"]
    assert ("left out: no named or failing employer: workday 1/2, greenhouse, ashby; no employer in the registry: yello"
            in capsys.readouterr().out)


def test_failing_with_no_readable_table_keeps_every_family_with_an_employer(tmp_path, monkeypatch, capsys):
    out = _env(monkeypatch, tmp_path, FAILING="true", ONLY="Kearney")
    monkeypatch.setattr(rp, "counts", rp.counts)   # the real one
    from pipeline import backlog
    monkeypatch.setattr(backlog, "configured", lambda: False)
    rp.main(["--roles", "mba"])
    assert _outputs(out)["count"] == "4"
    assert "::warning::the employer_health table cannot be read" in capsys.readouterr().out


def test_failing_with_nothing_failing_starts_no_job(tmp_path, monkeypatch, capsys):
    out = _env(monkeypatch, tmp_path, FAILING="true")
    from pipeline import backlog
    monkeypatch.setattr(backlog, "configured", lambda: True)
    monkeypatch.setattr(health, "failing", lambda roles, n: {})
    rp.main(["--roles", "mba"])
    o = _outputs(out)
    assert o["count"] == "0" and o["families"] == "[]"
    assert "no family: nothing to fetch" in capsys.readouterr().out


def test_a_registry_that_does_not_load_keeps_every_family(tmp_path, monkeypatch, capsys):
    out = _env(monkeypatch, tmp_path, ONLY="Kearney")
    monkeypatch.setattr(scrape, "load_registry", lambda roles: (_ for _ in ()).throw(OSError("no file")))
    rp.main(["--roles", "mba"])
    assert _outputs(out)["count"] == "5" and "every family is kept" in capsys.readouterr().out


def test_scrape_list_families_prints_the_counts_and_asks_nothing(monkeypatch, capsys):
    monkeypatch.setattr(scrape, "load_registry", lambda roles: _reg())
    monkeypatch.setattr(scrape.common.SESSION, "request", lambda *a, **k: pytest.fail("no request"))
    monkeypatch.setattr(sys, "argv", ["scrape", "--roles", "mba", "--list-families", "--only", "Kearney", "--shards", "workday=2"])
    scrape.main()
    assert json.loads(capsys.readouterr().out) == {"ashby": 0, "greenhouse": 0, "workday": 1, "workday 1/2": 0, "workday 2/2": 1}
    from pipeline import backlog
    monkeypatch.setattr(backlog, "configured", lambda: False)
    monkeypatch.setattr(sys, "argv", ["scrape", "--roles", "mba", "--list-families", "--failing", "--only", "Kearney"])
    scrape.main()
    assert json.loads(capsys.readouterr().out) == {"ashby": 1, "greenhouse": 1, "workday": 6}


def test_a_scrape_of_a_family_with_nothing_to_fetch_ends_and_reads_as_an_empty_family(tmp_path, monkeypatch):
    """scrape --ats yello with no Yello employer: it reaches its last line, and the summary the body reads is a
    family with no employer, not one that stopped before its end."""
    from pipeline import log, refresh_report as rr
    (tmp_path / "data" / "raw").mkdir(parents=True)
    monkeypatch.setattr(scrape, "ROOT", str(tmp_path))
    monkeypatch.setattr(scrape, "load_registry", lambda roles: _reg())
    logfile = tmp_path / "scrape.log"
    log.setup(logfile=str(logfile), runs=False)
    oc = tmp_path / "outcomes.json"
    monkeypatch.setattr(sys, "argv", ["scrape", "--roles", "mba", "--refresh", "--no-db", "--ats", "yello", "--outcomes", str(oc)])
    scrape.main()
    s = rr.summarise("yello", str(logfile), 30, str(oc))
    assert s["done"] is True and s["counts"].get("employers fetched", 0) == 0 and s["outcomes"] == []
    assert rr.unfinished([s], [{"family": "yello"}], {}) == []
