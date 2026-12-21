"""pipeline/refresh_report.py: the summaries of the scrape jobs, the refresh pull request's body and its title. A run
where every family finished keeps, in order, every line the workflows' inline code printed before
(tests/python/fixtures/refresh_body_old/, copied from the three workflows of 2026-12-20) but the table and its
"Partial fetches and failed employers" list, which the outcomes replaced on purpose (2026-12-20, "One number for a
refresh"); a run with a family out of time and one with no summary names both. No network."""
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


def _kept(old):
    """The old body's lines that are meant to stay: all but the table, the partial and failed list, and blank lines."""
    out, skip = [], False
    for line in old.splitlines():
        if line == "Partial fetches and failed employers:":
            skip = True
            continue
        if skip and (line.startswith("- ") or not line):
            continue
        skip = False
        if line and not line.startswith("|"):
            out.append(line)
    return out


def test_a_run_where_every_family_finished_keeps_what_the_old_code_printed_but_the_table(tmp_path):
    d = _fixture(tmp_path)
    for roles, env in (("mba", {"DATE": "2026-12-19", "ONLY": "", "TRIAL": "false"}),
                       ("mba", {"DATE": "2026-12-19", "ONLY": "Acme, Beta", "TRIAL": "true"}),
                       ("product", {"DATE": "2026-12-21", "ONLY": ""}),
                       ("tech", {"DATE": "2026-12-23", "RUN_URL": RUN, "EVALS_OK": "success", "CHECKS_OK": "success",
                                 "EDITORIAL_OK": "failure"})):
        new = rr.body(roles, str(d), RUN, "success", "success", "failure", env["DATE"], env.get("ONLY", ""),
                      env.get("TRIAL") == "true", FAMILIES, DONE, runners="self-hosted", snapshot="success")
        lines = new.splitlines()
        kept = _kept(_old(tmp_path, roles, env))
        assert all(k in lines for k in kept), (roles, [k for k in kept if k not in lines])
        rest = iter(lines)
        assert all(k in rest for k in kept), ("the kept lines in their old order", roles)
        assert "did not finish" not in new
        assert lines[0] == rr.NO_STATS, "no stats file: the first line says so"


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
    assert i < lines.index(rr.table([])[0]), "before the table"
    # no outcomes (a summary of before 2026-12-20): the counts from the lists, the employers from the scrape's count
    assert "| workday_1of2 | 150 | 0 | 0 | 1 | 0 | 700 | 900 | 20 | 12 |" in lines, "the other families' rows"
    assert "| workday_2of2 | 150 | 0 | 0 | 0 | 2 | 300 | 880 | 3 | 0 |" in lines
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
    names = [f"Employer {i:02d}" for i in range(17)]
    oc.write_text(json.dumps([{"company": n, "slug": n, "ats": "workday", "status": "not_read", "kind": "refused", "note": "", "counts": {}}
                              for n in names] + [{"company": "Acme", "slug": "acme", "ats": "workday", "status": "full", "kind": "ok", "note": "", "counts": {}}]))
    s = rr.summarise("workday_1of2", str(p), 90, str(oc))
    assert len(s["outcomes"]) == 18
    assert rr.summarise("lever", str(p), 30, str(tmp_path / "none.json")).get("outcomes") is None
    d = _fixture(tmp_path)
    (d / "workday_1of2.json").write_text(json.dumps(dict(json.loads((d / "workday_1of2.json").read_text()), outcomes=s["outcomes"])))
    line = "- the site refuses our address (17): " + ", ".join(names[:15]) + " and 2 more"
    out = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", families=FAMILIES, jobs=DONE)
    assert line in out.splitlines() and out.index("**Not read: 18 employers.**") < out.index(line)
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
    log.write_text("2026-12-20 18:00:00 INFO    pipeline.extract: expiry on: 24300 open postings at 400 employers expired "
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
    assert any(x.startswith("Expiry (open postings not seen for 14 days, pipeline.extract expiry_on): expiry on: 24300") for x in out)
    plain = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", families=FAMILIES, jobs=DONE,
                    proposals=str(tmp_path / "absent.json"), build_log=str(tmp_path / "absent.log"))
    assert "Boards that moved" not in plain and "Expiry" not in plain


def test_a_selective_run_says_so(tmp_path):
    d = _fixture(tmp_path)
    out = rr.body("product", str(d), RUN, "success", "success", "success", "2026-12-21", only="Cursor", failing=True)
    assert "Only: Cursor. Selective run: the employers whose health record is failing (pipeline.scrape --failing)." in out


def _dir(p):
    p.mkdir()
    return p


def _stats(emp=(1258, 106, 1718), post=(57235, 83307, 24300), previous=("2026-12-13", 0.77, 0.70), source="employer_health",
           date="2026-12-19", expiry_on=True):
    full, cap, total = emp
    seen, open_, older = post
    return {"date": date, "roles": "mba",
            "employers": {"source": source, "total": total, "full_7d": full, "cap_7d": cap, "part_7d": 0, "not_read_7d": 0,
                          "no_record": 0, "verified_share": round((full + cap) / total, 4), "partial_kinds": {}, "not_read_kinds": {}},
            "postings": {"open": open_, "seen_7d": seen, "seen_8_14d": open_ - seen - older, "older": older,
                         "verified_share": round(seen / open_, 4), "expiry_on": expiry_on, "reference": {}},
            "previous": None if previous is None else {"date": previous[0], "employers_verified_share": previous[1],
                                                       "postings_seen_7d_share": previous[2]}}


def test_the_headline_is_the_first_line_with_the_change_from_the_last_refresh(tmp_path):
    d = _fixture(tmp_path)
    log = tmp_path / "build.log"
    log.write_text("2026-12-20 18:00:00 INFO    pipeline.extract: expiry on: 24300 open postings at 400 employers expired "
                   "(not seen for more than 14 days before the reference day: jobs_mba 2026-12-20); largest: Accenture 3480; Alpha 2\n")
    out = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", stats=_stats(), build_log=str(log)).splitlines()
    assert out[0] == ("**Verified in the last 7 days: 79% of employers (1,258 in full, 106 to our page cap, of 1,718) and 69% of "
                      "open postings (57,235 of 83,307). Change from the refresh of 2026-12-13: +2 points employers, -1 point "
                      "postings.**")
    assert out[2] == ("24,300 open postings were not seen for more than 14 days and expired (open postings not seen for 14 "
                      "days, pipeline.extract expiry_on). Largest: Accenture 3480; Alpha 2.")
    assert out[4].startswith("MBA refresh of 2026-12-19 by the refresh-mba workflow")
    first = rr.headline(_stats(previous=None, source="this run only"))
    assert first.endswith("Employers counted from this run only: the health table could not be read. First run with this number.**")
    assert rr.headline(_stats(previous=("2026-12-13", 0.794, 0.687))).endswith("0 points employers, 0 points postings.**")


def test_the_product_sets_expiry_sentence_says_they_are_still_shown():
    line = ("expiry off: 900 open postings at 40 employers would expire (not seen for more than 14 days before the reference "
            "day: jobs 2026-12-20); largest: Acme 30")
    assert rr.expiry_sentence({"postings": dict(_stats(expiry_on=False)["postings"], older=900)}, line) == (
        "900 open postings were not seen for more than 14 days and are still shown: expiry is off for this role set (open "
        "postings not seen for 14 days, pipeline.extract expiry_on). Largest: Acme 30.")
    assert rr.expiry_sentence(None, line) == f"Expiry (open postings not seen for 14 days, pipeline.extract expiry_on): {line}"


def test_below_a_floor_the_headline_and_the_title_say_which_share_fell(tmp_path):
    low = _stats(emp=(800, 145, 1718))   # 55%
    assert rr.headline(low).startswith("**Below the floor: employers under 60%. Verified in the last 7 days: 55% of employers")
    both = _stats(emp=(800, 145, 1718), post=(40000, 83307, 24300))   # 55%, 48%
    assert rr.headline(both).startswith("**Below the floor: employers under 60% and open postings under 50%. Verified")
    edge = _stats(emp=(930, 101, 1718), post=(41670, 83307, 24300))   # 60.01% and 50.02%: at the floor, not under it
    assert rr.below(edge) == []
    assert rr.title("mba", "2026-12-19", "success", "success", "success", low) == \
        "MBA refresh of 2026-12-19: BELOW FLOOR, 55% of employers, 69% of open postings verified in 7 days"


def test_the_title_in_every_case():
    t = lambda *a, **k: rr.title("mba", "2026-12-19", *a, **k)
    s = _stats()
    assert t("failure", "success", "failure", s, True) == "MBA refresh of 2026-12-19 (evals failed: do not merge)"
    assert t("success", "failure", "success", s) == "MBA refresh of 2026-12-19 (evals failed: do not merge)"
    assert t("success", "success", "success", s) == "MBA refresh of 2026-12-19: 79% of employers, 69% of open postings verified in 7 days"
    assert t("success", "success", "failure", s, True) == ("MBA refresh of 2026-12-19: 79% of employers, 69% of open postings "
                                                          "verified in 7 days (selective) (editorial checks to fix)")
    assert t("success", "success", "failure", None, True) == "MBA refresh of 2026-12-19 (selective) (editorial checks to fix)"
    assert t("success", "success", "success", None) == "MBA refresh of 2026-12-19"
    assert rr.title("tech", "2026-12-23", "success", "success", "success", s).startswith("Tech refresh of 2026-12-23: 79%")
    assert rr.title("product", "2026-12-21", "failure", "success", "success") == "Product refresh of 2026-12-21 (evals failed: do not merge)"


def test_a_stats_file_of_another_day_is_not_read_and_the_cli_prints_the_title(tmp_path, monkeypatch, capsys):
    p = tmp_path / "refresh_health_mba.json"
    p.write_text(json.dumps(_stats(date="2026-12-13")))
    assert rr.load_stats(str(p), "2026-12-19") is None, "the last merged refresh's file, left by a failed stats step"
    assert rr.load_stats(str(p), "2026-12-13")["date"] == "2026-12-13"
    assert rr.load_stats(str(tmp_path / "absent.json"), "2026-12-19") is None
    (tmp_path / "bad.json").write_text("{")
    assert rr.load_stats(str(tmp_path / "bad.json"), "2026-12-19") is None
    monkeypatch.setenv("DATE", "2026-12-13")
    rr.main(["title", "--roles", "mba", "--evals", "success", "--checks", "success", "--editorial", "failure", "--selective",
             "--stats", str(p)])
    assert capsys.readouterr().out == ("MBA refresh of 2026-12-13: 79% of employers, 69% of open postings verified in 7 days "
                                       "(selective) (editorial checks to fix)\n")


def _outs():
    o = lambda c, st, k, note="", **counts: {"company": c, "slug": c.lower(), "ats": "workday", "status": st, "kind": k, "note": note,
                                             "counts": counts}
    return ([o(f"Refused {i:02d}", "not_read", "refused", "x.myworkdayjobs.com refuses this address; not asked") for i in range(18)]
            + [o("Hilbert", "not_read", "moved", "HTTPError: 404 Client Error: Not Found for url"),
               o("Booking", "not_read", "dns", "ConnectionError: Failed to resolve jobs.booking.com"),
               o("Slow", "not_read", "timeout", "ConnectTimeout: timed out"),
               o("Late", "not_read", "out_of_time", "OutOfTime: the run was out of time"),
               o("Accenture", "partial", "front_end", "the board refused this address; read from its front end", fetched=900, open=3000),
               o("Few", "partial", "few_came_back", "1 of 40 open postings came back; nothing was closed", fetched=1, open=40),
               o("Listing", "partial", "listing_error", "1 listing page(s) not read (GET x: HTTP 504)", fetched=5, open=9),
               o("Stryker", "partial", "page_cap", "stopped at the page cap", fetched=500, open=800, checked=120),
               o("Apple", "partial", "page_cap", "stopped at the page cap", fetched=651, open=684),
               o("Acme", "full", "ok", fetched=12, open=20)])


def test_the_table_and_the_three_lists_come_from_the_outcomes(tmp_path):
    d = _fixture(tmp_path)
    r = json.loads((d / "workday_1of2.json").read_text())
    (d / "workday_1of2.json").write_text(json.dumps(dict(r, outcomes=_outs())))
    out = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", stats=_stats(), families=FAMILIES, jobs=DONE)
    lines = out.splitlines()
    assert "| workday_1of2 | 28 | 1 | 2 | 3 | 22 | 700 | 900 | 20 | 12 |" in lines, "employers: the outcomes"
    assert "| **total** | **478** | **1** | **2** | **3** | **23** | **2250** | **2980** | **78** | **52** |" in lines, \
        "the old summaries count their lists: workday_2of2's failed employer"
    i = lines.index("**Not read: 23 employers.** Their postings stay as they were; nothing of theirs was closed.")
    assert lines[i + 2:i + 8] == [
        "- the board moved or is gone (404) (1): Hilbert (HTTPError: 404 Client Error: Not Found for url)",
        "- the host does not resolve (1): Booking (ConnectionError: Failed to resolve jobs.booking.com)",
        "- timed out (1): Slow (ConnectTimeout: timed out)",
        "- server error (1): Beta (BoardDown: 3 listing pages in a row answered HTTP 504)",
        "- the site refuses our address (18): " + ", ".join(f"Refused {k:02d}" for k in range(15)) + " and 3 more",
        "- out of time (1): Late"]
    j = lines.index("**Read in part: 3 employers.**")
    assert lines[j + 2:j + 5] == [
        "- read from the employer's own careers site or the board's sitemap after the board refused; nothing was closed (1): Accenture",
        "- far fewer postings came back than were open (1): Few (1 of 40 open postings came back; nothing was closed)",
        "- a listing page failed (1): Listing (1 listing page(s) not read (GET x: HTTP 504))"]
    k = lines.index("Read to our page cap: 2 employers. This is our own limit on pages per search, not a fault: postings "
                    "beyond it are checked one by one.")
    assert lines[k + 2] == "<details><summary>2 employers, with what was fetched and checked</summary>"
    assert lines[k + 4:k + 6] == ["- Apple: fetched 651, open 684", "- Stryker: checked 120, fetched 500, open 800"]
    order = [lines.index(rr.table([])[0]), i, j, k, lines.index("Pipeline evals: success. Blocking checks in the job: success. "
                                                                "Editorial checks: success.")]
    assert order == sorted(order), "table, not read, in part, page cap, checks"
    tech = rr.body("tech", str(d), RUN, "success", "success", "success", "2026-12-23", stats=_stats(), families=FAMILIES, jobs=DONE)
    assert tech.splitlines()[0].startswith("**Verified in the last 7 days") and "**Not read: 23 employers.**" in tech
    assert "| **total** |" in tech, "the tech body has the table when its summaries have outcomes"
    plain = rr.body("tech", str(_fixture(_dir(tmp_path / "t"))), RUN, "success", "success", "success", "2026-12-23")
    assert "| family |" not in plain and "Not read:" not in plain, "and none without (count-only wording kept)"


def test_an_old_summary_without_outcomes_is_read_from_its_lists():
    # partial lines as pipeline.scrape wrote them on 2026-12-19 (run 50533897264): the first reason, then the check
    r = {"family": "lever", "counts": {"employers": 6},
         "partial": ["Amazon (8 listing page(s) not read (amazon: stopped at the page cap for 'integration'); 940 missing "
                     "postings checked one by one: 39 still open, 0 gone, 901 unknown)",
                     "StoneX (117 listing page(s) not read (GET https://x.icims.com/jobs/search: HTTP 504); no open posting "
                     "came back to test the check on; 20 not checked)",
                     "Dash0 (4 of 39 open postings came back; nothing was closed)"],
         "failed": ["Beta: HTTPError 404 Client Error"],
         "employers": [{"name": n, "fetched": 3, "kept": 9, "open": 5, "new": 0, "closed": 0} for n in ("Amazon", "StoneX", "Dash0", "Gamma Co")],
         "out_of_time": {"minutes": 30, "not_read": ["Delta"], "of": 6}}
    outs = rr.outcomes_of(r)
    got = {(o["company"], o["slug"], o["status"], o["kind"]) for o in outs}
    assert got == {("Amazon", "amazon", "partial", "page_cap"), ("StoneX", "stonex", "partial", "listing_error"),
                   ("Dash0", "dash0", "partial", "few_came_back"), ("Gamma Co", "gamma-co", "full", "ok"),
                   ("Beta", "beta", "not_read", "moved"), ("Delta", "delta", "not_read", "out_of_time")}
    assert next(o for o in outs if o["company"] == "Amazon")["counts"]["checked"] == 940, "the page cap list shows the checks"


def test_the_body_fits_githubs_limit_the_longest_lists_cut_first(tmp_path):
    d = _fixture(tmp_path)
    many = [{"company": f"Employer with a long name number {i:05d}", "slug": f"e{i}", "ats": "workday", "status": "partial",
             "kind": "page_cap", "note": "", "counts": {"fetched": i, "open": i}} for i in range(4000)]
    r = json.loads((d / "workday_1of2.json").read_text())
    (d / "workday_1of2.json").write_text(json.dumps(dict(r, outcomes=many + _outs())))
    (d / "evals.txt").write_text("".join("x" * 3000 + "\n" for _ in range(40)))
    out = rr.body("mba", str(d), RUN, "success", "success", "success", "2026-12-19", stats=_stats())
    assert len(out) <= rr.MAX_BODY
    lines = out.splitlines()
    assert lines[0].startswith("**Verified in the last 7 days"), "the headline is never cut"
    assert "- the site refuses our address (18): " + ", ".join(f"Refused {k:02d}" for k in range(15)) + " and 3 more" in lines
    assert "- … truncated, see the run" in lines
    assert "</details>" in lines and "Pipeline evals: success. Blocking checks in the job: success. Editorial checks: success." in lines
    small = rr.body("mba", str(_fixture(_dir(tmp_path / "s"))), RUN, "success", "success", "success", "2026-12-19", stats=_stats())
    assert "truncated" not in small
