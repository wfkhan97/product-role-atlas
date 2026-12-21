"""pipeline/refresh_report.py: the summaries of the scrape jobs and the refresh pull request's body. A run where every
family finished prints what the workflows' inline code printed before (tests/python/fixtures/refresh_body_old/,
copied from the three workflows of 2026-12-20); a run with a family out of time and one with no summary names both.
No network."""
import json
import os
import subprocess
import sys

from pipeline import refresh_report as rr

OLD = os.path.join(os.path.dirname(__file__), "fixtures", "refresh_body_old")
RUN = "https://github.com/o/r/actions/runs/1"
LOG = """\
2026-12-19 17:01:02 INFO    pipeline.scrape: scrape --roles mba: 1815 employers in the registry, 3 to fetch, 0 cached or skipped
2026-12-19 17:02:00 WARNING pipeline.adapters.common: 504 from GET https://a.icims.com/jobs/search; waiting 5s
2026-12-19 17:03:00 INFO    pipeline.scrape: Acme (icims): fetched 12, kept 40 (20 open), new 2, reopened 0, closed 1, folded 0, texts not read again 0, 3.0s
2026-12-19 17:03:01 WARNING pipeline.scrape: Acme: partial fetch, 1 listing page(s) not read (GET x: HTTP 504); nothing was closed
2026-12-19 17:04:00 ERROR   pipeline.scrape: Beta (icims) failed after 61.2s: BoardDown: 3 listing pages in a row answered HTTP 504 and none was read (beta.icims.com)
2026-12-19 17:05:00 INFO    pipeline.scrape: scrape done in 240.0s: 3 employers fetched (1 failed), postings fetched 12, kept 40 (20 open), new 2, reopened 0, closed 1, folded 0, incomplete 1, checked one by one 0, texts not read again 0; 90 requests, 0 answered 429, 60 answered a 5xx, 0 retried after a network error
2026-12-19 17:05:00 ERROR   pipeline.scrape: failed employers: Beta
2026-12-19 17:05:00 ERROR   pipeline.scrape: out of time after 60 min (the budget): 1 of 3 employers not read; their files are as they were: Gamma, Inc.
"""


def test_summarise_reads_the_counts_the_failures_and_the_out_of_time_line(tmp_path):
    p = tmp_path / "x.log"
    p.write_text(LOG)
    s = rr.summarise("icims", str(p), 60)
    assert s["counts"]["employers"] == 3 and s["counts"]["postings fetched"] == 12 and s["counts"]["closed"] == 1
    assert s["warnings"] == 2 and s["errors"] == 3 and s["done"]
    assert s["partial"] == ["Acme (1 listing page(s) not read (GET x: HTTP 504); nothing was closed)"]
    assert s["failed"] == ["Beta: BoardDown 3 listing pages in a row answered HTTP 504 and none was read (beta.icims.com)"]
    assert s["employers"] == [{"name": "Acme", "fetched": 12, "kept": 40, "open": 20, "new": 2, "closed": 1}]
    assert s["out_of_time"] == {"minutes": 60.0, "not_read": ["Gamma, Inc."], "of": 3} and s["budget_minutes"] == 60
    assert rr.summarise("lever", str(tmp_path / "none.log"))["done"] is False


def _summary(tag, counts=None, partial=(), failed=(), **kw):
    out = {"family": tag, "counts": counts or {}, "warnings": 0, "errors": 0, "partial": list(partial),
           "failed": list(failed), "employers": [], "done": bool(counts), "budget_minutes": 30, "out_of_time": None}
    out.update(kw)
    return out


def _fixture(tmp_path):
    d = tmp_path / "summary"
    d.mkdir()
    rows = [_summary("greenhouse", {"employers": 300, "postings fetched": 900, "kept": 5000, "open": 1200, "new": 40, "closed": 31}),
            _summary("workday_1of2", {"employers": 150, "postings fetched": 700, "kept": 4000, "open": 900, "new": 20, "closed": 12},
                     partial=["Acme (1 listing page(s) not read (x); nothing was closed)"]),
            _summary("workday_2of2", {"employers": 150, "postings fetched": 650, "kept": 3900, "open": 880, "new": 18, "closed": 9},
                     failed=["Beta: BoardDown 3 listing pages in a row answered HTTP 504"])]
    for r in rows:
        (d / f"{r['family']}.json").write_text(json.dumps(r, indent=1))
    (d / "evals.txt").write_text("".join(f"eval line {i}\n" for i in range(40)))
    (d / "checks.txt").write_text("ok\n")
    (d / "editorial.txt").write_text("- carriers: 2 to fix\n")
    (d / "directory.txt").write_text("the directory was not republished\n")
    return d


FAMILIES = [{"family": "greenhouse", "runner": "ubuntu-latest", "minutes": 30, "timeout": 45},
            {"family": "workday", "shard": 1, "shards": 2, "runner": ["self-hosted", "macOS"], "minutes": 90, "timeout": 105},
            {"family": "workday", "shard": 2, "shards": 2, "runner": ["self-hosted", "macOS"], "minutes": 90, "timeout": 105}]
DONE = {"scrape greenhouse": {"status": "completed", "conclusion": "success"},
        "scrape workday 1 of 2": {"status": "completed", "conclusion": "success"},
        "scrape workday 2 of 2": {"status": "completed", "conclusion": "success"}}


def _old(tmp_path, roles, env):
    """What the inline code of the workflow printed, run in the directory that holds summary/."""
    env = dict(os.environ, **env)
    if roles == "tech":
        r = subprocess.run(["bash", os.path.join(OLD, "tech.sh")], cwd=tmp_path, env=env, capture_output=True, text=True, check=True)
    else:
        r = subprocess.run([sys.executable, os.path.join(OLD, f"{roles}.py"), RUN, "success", "success", "failure"],
                           cwd=tmp_path, env=env, capture_output=True, text=True, check=True)
    return r.stdout


def test_a_run_where_every_family_finished_prints_what_the_old_code_printed(tmp_path):
    d = _fixture(tmp_path)
    for roles, env in (("mba", {"DATE": "2026-12-19", "ONLY": "", "TRIAL": "false"}),
                       ("mba", {"DATE": "2026-12-19", "ONLY": "Acme, Beta", "TRIAL": "true"}),
                       ("product", {"DATE": "2026-12-21", "ONLY": ""}),
                       ("tech", {"DATE": "2026-12-23", "RUN_URL": RUN, "EVALS_OK": "success", "CHECKS_OK": "success",
                                 "EDITORIAL_OK": "failure"})):
        new = rr.body(roles, str(d), RUN, "success", "success", "failure", env["DATE"], env.get("ONLY", ""),
                      env.get("TRIAL") == "true", FAMILIES, DONE, runners="self-hosted", snapshot="success")
        assert new == _old(tmp_path, roles, env), roles
        assert "did not finish" not in new


def test_a_family_out_of_time_and_one_with_no_summary_are_named_with_their_reason(tmp_path):
    d = _fixture(tmp_path)
    late = _summary("workday_2of2", {"employers": 150, "postings fetched": 300, "kept": 3900, "open": 880, "new": 3, "closed": 0},
                    out_of_time={"minutes": 90.0, "not_read": ["X", "Y"], "of": 150})
    (d / "workday_2of2.json").write_text(json.dumps(late))
    (d / "greenhouse.json").unlink()
    jobs = dict(DONE, **{"scrape greenhouse": {"status": "queued", "conclusion": None}})
    out = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", families=FAMILIES, jobs=jobs,
                  runners="hosted-fallback", snapshot="failure")
    lines = out.splitlines()
    i = lines.index("Families that did not finish:")
    assert lines[i + 2:i + 4] == ["- greenhouse: did not run: no runner took the job",
                                  "- workday_2of2: ran out of time after 90 min: 2 of 150 employers not read"]
    assert lines[i + 5].startswith("The employers of these families that were not read keep their postings as they were")
    assert i < lines.index("| family | employers | fetched | kept | open | new | closed | partial | failed |"), "before the table"
    assert "| workday_1of2 | 150 | 700 | 4000 | 900 | 20 | 12 | 1 | 0 |" in lines, "the other families' rows"
    assert "| workday_2of2 | 150 | 300 | 3900 | 880 | 3 | 0 | 0 | 0 |" in lines
    assert "The Mac's runners took no job in 3 minutes, so this run used GitHub's runners for every family." in lines
    assert "The dated snapshot of the backlog was not written (see the run)." in lines


def test_the_reason_for_a_family_with_no_summary_follows_its_job(tmp_path):
    d = _fixture(tmp_path)
    (d / "greenhouse.json").unlink()
    (d / "workday_1of2.json").unlink()
    stopped = _summary("workday_2of2", out_of_time=None)   # the scrape never wrote its last line
    (d / "workday_2of2.json").write_text(json.dumps(stopped))
    jobs = {"scrape greenhouse": {"status": "completed", "conclusion": "cancelled"},
            "scrape workday 1 of 2": {"status": "in_progress", "conclusion": None}}
    out = rr.body("tech", str(d), RUN, "success", "success", "success", "2026-12-23", families=FAMILIES, jobs=jobs)
    assert "- greenhouse: the job failed or was stopped before it wrote a summary" in out
    assert "- workday_1of2: still running when the build started" in out
    assert "- workday_2of2: the scrape stopped before its end (it failed, or the job reached its time limit)" in out
    assert out.index("did not finish") < out.index("Evals: success.")


def test_the_cli_writes_the_summary_and_prints_the_body(tmp_path, monkeypatch, capsys):
    p = tmp_path / "x.log"
    p.write_text(LOG)
    rr.main(["summarise", "--family", "icims", "--log", str(p), "--out", str(tmp_path / "s"), "--budget-minutes", "60"])
    assert json.loads((tmp_path / "s" / "icims.json").read_text())["out_of_time"]["of"] == 3
    capsys.readouterr()
    monkeypatch.setenv("DATE", "2026-12-19")
    monkeypatch.setenv("FAMILIES", json.dumps([{"family": "icims", "minutes": 60}, {"family": "lever", "minutes": 30}]))
    monkeypatch.setenv("SCRAPE_JOBS", "")
    rr.main(["body", "--roles", "product", "--dir", str(tmp_path / "s"), "--run-url", RUN, "--evals", "success",
             "--checks", "success", "--editorial", "success"])
    out = capsys.readouterr().out
    assert "- icims: ran out of time after 60 min: 1 of 3 employers not read" in out
    assert "- lever: no summary: the job did not run or did not end (see the run)" in out


def test_summarise_keeps_the_scrapers_outcomes_and_the_body_names_the_refused_employers(tmp_path):
    p = tmp_path / "x.log"
    p.write_text(LOG)
    oc = tmp_path / "outcomes.json"
    names = [f"Employer {i:02d}" for i in range(12)]
    oc.write_text(json.dumps([{"company": n, "slug": n, "ats": "workday", "status": "not_read", "kind": "refused", "note": "", "counts": {}}
                              for n in names] + [{"company": "Acme", "slug": "acme", "ats": "workday", "status": "full", "kind": "ok", "note": "", "counts": {}}]))
    s = rr.summarise("workday_1of2", str(p), 90, str(oc))
    assert len(s["outcomes"]) == 13
    assert rr.summarise("lever", str(p), 30, str(tmp_path / "none.json")).get("outcomes") is None
    d = _fixture(tmp_path)
    (d / "workday_1of2.json").write_text(json.dumps(dict(json.loads((d / "workday_1of2.json").read_text()), outcomes=s["outcomes"])))
    line = ("- workday_1of2: 12 not read, the site refuses this address: " + ", ".join(names[:10]) + " and 2 more")
    out = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", families=FAMILIES, jobs=DONE)
    assert line in out.splitlines() and out.index("Partial fetches and failed employers:") < out.index(line)
    tech = rr.body("tech", str(d), RUN, "success", "success", "success", "2026-12-23", families=FAMILIES, jobs=DONE)
    assert line in tech.splitlines()


def test_the_body_lists_the_resolvers_proposals_and_research_and_the_expiry_line(tmp_path):
    d = _fixture(tmp_path)
    prop = tmp_path / "board_proposals_mba.json"
    research = [{"company": f"Co {i:02d}", "old": {"ats": "ashby", "config": {"board": f"co{i}"}, "url": f"https://jobs.ashbyhq.com/co{i}"},
                 "kind": "moved", "misses": 1, "tried": [f"https://jobs.ashbyhq.com/co{i} → HTTP 404", "no website on record"], "candidates": []}
                for i in range(23)]
    prop.write_text(json.dumps({"date": "2026-12-20", "proposals": [
        {"company": "Kearney", "old": {"ats": "yello", "config": {"host": "kearney.recsolu.com", "board": 1}, "url": "https://kearney.recsolu.com/job_boards/1"},
         "new": {"ats": "workday", "config": {"host": "kearney.wd504.myworkdayjobs.com", "tenant": "kearney", "site": "External"}},
         "found": "redirect of the old board URL", "verified": "Strategy Manager", "health": {"kind": "moved", "misses": 1}}],
        "needs_research": research}))
    log = tmp_path / "build.log"
    log.write_text("2026-12-20 18:00:00 INFO    pipeline.extract: expiry off: 24300 open postings at 400 employers would expire "
                   "(not seen for more than 14 days before the reference day: jobs_mba 2026-12-20); largest: Accenture 3480\n")
    out = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", families=FAMILIES, jobs=DONE,
                  proposals=str(prop), build_log=str(log)).splitlines()
    assert "Boards that moved: 1 proposals (apply by hand in the registry):" in out
    assert ("- Kearney: yello/kearney.recsolu.com/1 → workday/kearney.wd504.myworkdayjobs.com/External, found: redirect of "
            "the old board URL") in out
    assert "Needs research: 23 employers" in out
    assert "- Co 00 (https://jobs.ashbyhq.com/co0): https://jobs.ashbyhq.com/co0 → HTTP 404; no website on record" in out
    assert "- Co 20 (https://jobs.ashbyhq.com/co20): https://jobs.ashbyhq.com/co20 → HTTP 404; no website on record" not in out
    assert "- and 3 more in board_proposals_mba.json" in out
    assert any(x.startswith("Expiry (open postings not seen for 14 days, pipeline.extract EXPIRE_OPEN): expiry off: 24300") for x in out)
    plain = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", families=FAMILIES, jobs=DONE,
                    proposals=str(tmp_path / "absent.json"), build_log=str(tmp_path / "absent.log"))
    assert "Boards that moved" not in plain and "Expiry" not in plain


def test_a_selective_run_says_so(tmp_path):
    d = _fixture(tmp_path)
    out = rr.body("product", str(d), RUN, "success", "success", "success", "2026-12-21", only="Cursor", failing=True)
    assert "Only: Cursor. Selective run: the employers whose health record is failing (pipeline.scrape --failing)." in out
