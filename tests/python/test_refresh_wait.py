"""pipeline/refresh_wait.py: when the refresh's build stops waiting for the scrape jobs, whether the Mac's runners took
the probe job, and which jobs are still queued. The jobs lists are shaped as GitHub's API gives them; no network."""
import datetime
import json

from pipeline import refresh_wait as rw

T0 = 1_800_000_000.0   # the wait began
MIN = 60


def job(name, status, started=None, completed=None, conclusion=None):
    def stamp(t):
        return None if t is None else datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {"name": name, "status": status, "conclusion": conclusion, "started_at": stamp(started), "completed_at": stamp(completed)}


OTHERS = [job("secrets and schedule", "completed", T0 - 600, T0 - 590, "success"),
          job("plan the run", "completed", T0 - 500, T0 - 300, "success"),
          job("wait for the scrape jobs", "in_progress", T0)]


def test_all_scrape_jobs_completed_ends_the_wait():
    jobs = OTHERS + [job("scrape lever", "completed", T0, T0 + 5 * MIN, "success"),
                     job("scrape workday 1 of 2", "completed", T0, T0 + 50 * MIN, "failure")]
    assert rw.decide(jobs, T0, T0 + 51 * MIN, T0, expected=2) == (True, "all done", [])


def test_a_scrape_job_not_listed_yet_is_waited_for():
    jobs = OTHERS + [job("scrape lever", "completed", T0, T0 + 5 * MIN, "success")]
    assert rw.decide(jobs, T0, T0 + 6 * MIN, T0, expected=2)[:2] == (False, "waiting")
    assert rw.decide(OTHERS, T0, T0 + 1 * MIN, T0)[:2] == (False, "waiting"), "no scrape job listed yet"


def test_a_queue_that_nothing_takes_for_30_minutes_ends_the_wait():
    jobs = OTHERS + [job("scrape lever", "completed", T0 + MIN, T0 + 5 * MIN, "success"),
                     job("scrape workday", "queued")]
    assert rw.decide(jobs, T0, T0 + 34 * MIN, T0, expected=2)[:2] == (False, "waiting"), "29 minutes since lever ended"
    assert rw.decide(jobs, T0, T0 + 35 * MIN, T0, expected=2) == (True, "stalled", ["scrape workday"])


def test_a_queued_job_while_another_runs_keeps_the_wait():
    jobs = OTHERS + [job("scrape apple", "in_progress", T0 + MIN), job("scrape workday", "queued")]
    assert rw.decide(jobs, T0, T0 + 200 * MIN, T0, expected=2)[:2] == (False, "waiting")


def test_the_poller_s_last_change_counts_too():
    jobs = OTHERS + [job("scrape workday", "queued")]
    assert rw.decide(jobs, T0 + 10 * MIN, T0 + 35 * MIN, T0, expected=1)[:2] == (False, "waiting")
    assert rw.decide(jobs, T0 + 10 * MIN, T0 + 40 * MIN, T0, expected=1)[:2] == (True, "stalled")


def test_the_hard_limit_ends_the_wait():
    jobs = OTHERS + [job("scrape apple", "in_progress", T0 + MIN), job("scrape workday", "queued")]
    assert rw.decide(jobs, T0, T0 + 345 * MIN, T0, expected=2) == (True, "time limit", ["scrape apple", "scrape workday"])


def test_the_probe_is_taken_when_it_runs_or_ended_well():
    assert rw.probe_taken([job("probe self-hosted runners", "in_progress", T0)], "probe self-hosted runners")
    assert rw.probe_taken([job("probe self-hosted runners", "completed", T0, T0, "success")], "probe self-hosted runners")
    assert not rw.probe_taken([job("probe self-hosted runners", "queued")], "probe self-hosted runners")
    assert not rw.probe_taken(OTHERS, "probe self-hosted runners")


def test_probe_falls_back_to_github_s_runners_after_the_minutes(tmp_path, monkeypatch, capsys):
    out = tmp_path / "out"
    monkeypatch.setenv("GITHUB_OUTPUT", str(out))
    clock = [T0]
    rw.main_probe("probe self-hosted runners", 3, fetch=lambda: [job("probe self-hosted runners", "queued")],
                  sleep=lambda s: clock.__setitem__(0, clock[0] + s), clock=lambda: clock[0])
    assert out.read_text() == "runners=hosted-fallback\n" and clock[0] == T0 + 180
    assert "::warning::the Mac's runners took no job in 3 minutes" in capsys.readouterr().out
    out.unlink()
    rw.main_probe("probe self-hosted runners", 3, fetch=lambda: [job("probe self-hosted runners", "in_progress", T0)],
                  sleep=lambda s: None, clock=lambda: T0)
    assert out.read_text() == "runners=self-hosted\n"


def test_settle_polls_until_done_and_writes_each_scrape_job_s_status(tmp_path, monkeypatch):
    out = tmp_path / "out"
    monkeypatch.setenv("GITHUB_OUTPUT", str(out))
    clock = [T0]
    polls = [OTHERS + [job("scrape lever", "in_progress", T0)],
             RuntimeError("HTTP Error 502"),
             OTHERS + [job("scrape lever", "completed", T0, T0 + MIN, "success")]]

    def fetch():
        p = polls.pop(0)
        if isinstance(p, Exception):
            raise p
        return p
    rw.main_settle(1, fetch=fetch, sleep=lambda s: clock.__setitem__(0, clock[0] + s), clock=lambda: clock[0])
    lines = dict(line.split("=", 1) for line in out.read_text().splitlines())
    assert lines["case"] == "all done"
    assert json.loads(lines["jobs"]) == {"scrape lever": {"status": "completed", "conclusion": "success"}}


def test_queued_names_the_jobs_no_runner_took():
    jobs = OTHERS + [job("probe self-hosted runners", "queued"), job("scrape workday", "queued"),
                     job("scrape lever", "completed", T0, T0, "success")]
    assert rw.queued_jobs(jobs) == ["probe self-hosted runners", "scrape workday"]


def test_zero_expected_jobs_ends_at_once_and_unknown_still_waits():
    """The plan left out every family (a selective run that matched no employer): no scrape job will appear, so the
    wait ends at once, not after 30 minutes. Without --expected the number is unknown and one job is still awaited."""
    assert rw.decide(OTHERS, T0, T0, T0, expected=0) == (True, "no scrape job", [])
    assert rw.decide(OTHERS, T0, T0 + 29 * MIN, T0)[:2] == (False, "waiting")
    assert rw.decide(OTHERS, T0, T0 + 30 * MIN, T0)[:2] == (True, "stalled")


def test_settle_with_zero_expected_asks_nothing_and_writes_its_case(tmp_path, monkeypatch):
    out = tmp_path / "out"
    monkeypatch.setenv("GITHUB_OUTPUT", str(out))
    rw.main_settle(0, fetch=lambda: (_ for _ in ()).throw(AssertionError("no API call")), sleep=lambda s: None)
    assert dict(line.split("=", 1) for line in out.read_text().splitlines()) == {"case": "no scrape job", "jobs": "{}"}
