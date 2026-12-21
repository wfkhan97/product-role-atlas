"""pipeline/directory_publish_safe.sh: a failed publish keeps the committed companies.json, says so, and exits 0."""
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "pipeline" / "directory_publish_safe.sh"
OLD = '{"generated":"old","companies":[]}'


def repo(tmp_path):
    env = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.test",
           "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.test"}
    (tmp_path / "web" / "data").mkdir(parents=True)
    (tmp_path / "web" / "data" / "companies.json").write_text(OLD)
    for cmd in (["git", "init", "-q"], ["git", "add", "."], ["git", "commit", "-q", "-m", "x"]):
        subprocess.run(cmd, cwd=tmp_path, env=env, check=True)
    return env


def run(tmp_path, env, *cmd):
    return subprocess.run(["bash", str(SCRIPT), *cmd], cwd=tmp_path, env=env, capture_output=True, text=True)


def test_a_failed_publish_keeps_the_old_file_and_the_step_passes(tmp_path):
    env = repo(tmp_path)
    # the publish dies after it has half-written the file
    r = run(tmp_path, env, "bash", "-c", "printf '{\"gen' > web/data/companies.json; echo boom >&2; exit 3")
    assert r.returncode == 0
    assert (tmp_path / "web" / "data" / "companies.json").read_text() == OLD
    assert subprocess.run(["git", "status", "--porcelain", "--", "web"], cwd=tmp_path, capture_output=True,
                          text=True).stdout == ""
    note = (tmp_path / "summary" / "directory.txt").read_text()
    assert "not republished (exit 3)" in note and "is kept, unchanged" in note and "boom" in note


def test_the_real_command_failing_is_held_the_same_way(tmp_path):
    env = repo(tmp_path)  # no pipeline package here: `python -m pipeline.company_directory publish` cannot run
    r = run(tmp_path, env)
    assert r.returncode == 0
    assert (tmp_path / "web" / "data" / "companies.json").read_text() == OLD
    assert (tmp_path / "summary" / "directory.txt").exists()


def test_a_publish_that_works_keeps_its_file_and_leaves_no_note(tmp_path):
    env = repo(tmp_path)
    (tmp_path / "summary").mkdir()
    (tmp_path / "summary" / "directory.txt").write_text("stale")
    r = run(tmp_path, env, "bash", "-c", "printf new > web/data/companies.json")
    assert r.returncode == 0
    assert (tmp_path / "web" / "data" / "companies.json").read_text() == "new"
    assert not (tmp_path / "summary" / "directory.txt").exists()


def test_the_three_weekly_refreshes_call_the_script_and_print_its_note():
    for name in ("product", "mba", "tech"):
        text = (ROOT / ".github" / "workflows" / f"refresh-{name}.yml").read_text()
        assert not re.search(r"run: python -m pipeline\.company_directory publish", text), name
        step = text.split("run: bash pipeline/directory_publish_safe.sh")[0].rsplit("- name:", 1)[1]
        assert "continue-on-error: true" in step, name
        assert "pipeline.refresh_report body" in text, name   # the body prints the note (pipeline/refresh_report.py)
    report = (ROOT / "pipeline" / "refresh_report.py").read_text()
    assert '"directory.txt"' in report and "was not republished" in report
