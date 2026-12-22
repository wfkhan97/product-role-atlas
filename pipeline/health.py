"""How the refreshes read each employer's board: the `employer_health` table (pipeline/sql/2026-12-20_employer_health.sql).

usage: python -m pipeline.health status --roles mba|product|tech     # employers by status and kind, the longest misses
       python -m pipeline.health export --roles mba [--out FILE]     # every row as JSON

pipeline.scrape builds one outcome per employer it tried (classify: full, partial or not_read, and the kind) and
records them at the end of a run (record) when the database is on. One upsert per employer computes the counters in
SQL, so two jobs that record at once lose no update. `misses` counts the attempts in a row that read nothing; any read
sets it to 0. `partial_runs` counts the attempts in a row that read only part; a full read sets it to 0, and an attempt
that read nothing leaves it. Nothing deletes a row.

With no database (SUPABASE_DB_URL unset) or no table yet (the migration not applied), every function here does
nothing and says so in one INFO line: a scrape never fails on it. load and failing return None then.
"""
import argparse
import collections
import datetime
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pipeline import backlog, log  # noqa: E402

logger = log.get(__name__)
TABLE = "public.employer_health"
STATUSES = ("full", "partial", "not_read")
KINDS = ("ok", "page_cap", "front_end", "few_came_back", "listing_error", "moved", "dns", "timeout", "server_error",
         "refused", "out_of_time", "other")
NOTE_MAX = 300
# kinds of a partial read that can pass by the next run; a page cap or a front end read for a refused board is partial
# by design (scrape --failing leaves them out)
PASSING = ("listing_error", "few_came_back")
MIGRATION = "pipeline/sql/2026-12-20_employer_health.sql"


_SECRET = re.compile(r"(?i)((?:token|key|secret|password|sig|signature|auth)=)[^&\s]+")


def note_of(text):
    """The short note kept in the table: one line, at most NOTE_MAX characters, any token-like query value masked."""
    s = _SECRET.sub(r"\1***", re.sub(r"\s+", " ", str(text or "")).strip())
    return s[:NOTE_MAX]


_DNS = ("NameResolutionError", "Failed to resolve", "Name or service not known", "nodename nor servname",
        "getaddrinfo failed", "No address associated with hostname", "Temporary failure in name resolution")


def _error_kind(name, msg):
    if name == "OutOfTime":
        return "out_of_time"
    if name == "Refused":
        return "refused"
    if name == "Moved":
        return "moved"
    if name == "BoardDown":
        return "server_error"
    if name == "HTTPError":
        m = re.match(r"\s*(\d{3})\b", msg)
        code = int(m.group(1)) if m else 0
        if code in (404, 410):
            return "moved"
        if code in (401, 403, 429):
            return "refused"
        if code >= 500:
            return "server_error"
        return "other"
    if name in ("ConnectTimeout", "ReadTimeout", "Timeout") or "timed out" in msg:
        return "timeout"
    if any(k in msg for k in _DNS):
        return "dns"
    return "other"


def _reason_kind(r):
    r = str(r)
    if "refused this address" in r:
        return "front_end"
    if "came back" in r:
        return "few_came_back"
    if "page cap" in r:
        return "page_cap"
    return "listing_error"


def classify(error=None, partial=None):
    """(status, kind, note) of one attempt, from what pipeline.scrape.run knows of it.

    error: the exception that ended the attempt, or (type name, message). partial: the reasons the fetch read only part
    of the board (pipeline.scrape's listing failures, its front end note, merge's note), a string or a list; the first
    one is the note. Neither: a full read. Of several partial reasons the kind is the first of front_end (the board
    refused, a front end or the sitemap was read), listing_error (a listing page failed: worth a retry), few_came_back,
    page_cap."""
    if error is not None:
        name, msg = error if isinstance(error, tuple) else (type(error).__name__, str(error))
        return "not_read", _error_kind(name, msg or ""), note_of(f"{name}: {msg}")
    reasons = [partial] if isinstance(partial, str) else [r for r in (partial or []) if r]
    if not reasons:
        return "full", "ok", ""
    kinds = {_reason_kind(r) for r in reasons}
    kind = next(k for k in ("front_end", "listing_error", "few_came_back", "page_cap") if k in kinds)
    return "partial", kind, note_of(reasons[0])


def outcome(company, slug, ats, status, kind, note="", counts=None):
    return {"company": company, "slug": slug, "ats": ats, "status": status, "kind": kind, "note": note_of(note),
            "counts": counts or {}}


UPSERT = f"""
insert into {TABLE} as h
  (role_set, slug, company, ats, last_attempt, last_full, last_read, misses, partial_runs, last_status, last_kind,
   last_note, updated_at)
values (%(role_set)s, %(slug)s, %(company)s, %(ats)s, %(day)s,
        case when %(status)s = 'full' then %(day)s end,
        case when %(status)s <> 'not_read' then %(day)s end,
        case when %(status)s = 'not_read' then 1 else 0 end,
        case when %(status)s = 'partial' then 1 else 0 end,
        %(status)s, %(kind)s, %(note)s, now())
on conflict (role_set, slug) do update set
  company = excluded.company, ats = excluded.ats, last_attempt = excluded.last_attempt,
  last_full = coalesce(excluded.last_full, h.last_full),
  last_read = coalesce(excluded.last_read, h.last_read),
  misses = case when excluded.last_status = 'not_read' then h.misses + 1 else 0 end,
  partial_runs = case excluded.last_status when 'partial' then h.partial_runs + 1 when 'full' then 0
                 else h.partial_runs end,
  last_status = excluded.last_status, last_kind = excluded.last_kind, last_note = excluded.last_note,
  updated_at = now()
"""


def _missing_table(e):
    return type(e).__name__ == "UndefinedTable" or f'relation "{TABLE}" does not exist' in str(e) \
        or 'relation "public.employer_health" does not exist' in str(e) or "employer_health\" does not exist" in str(e)


def _connect():
    """A connection, or None (one INFO line) when the database is not configured."""
    if not backlog.configured():
        logger.info("employer health: SUPABASE_DB_URL is not set; nothing recorded or read")
        return None
    return backlog.connect()


def record(role_set, outcomes, day=None, connect=None):
    """Upsert one row per outcome. Returns the number recorded, or None when nothing was (no database, no table, or
    an error: a warning, never an exception)."""
    rows = [o for o in outcomes if o.get("status") in STATUSES and o.get("kind") in KINDS]
    if not rows:
        return 0
    day = day or datetime.datetime.now(datetime.timezone.utc).date()   # the UTC day, as the scrape stamps (scrape.utc_day)
    if isinstance(day, str):
        day = datetime.date.fromisoformat(day)
    try:
        conn = (connect or _connect)()
        if conn is None:
            return None
        try:
            with conn.transaction():
                cur = conn.cursor()
                cur.executemany(UPSERT, [{"role_set": role_set, "slug": o["slug"], "company": o["company"],
                                          "ats": o.get("ats"), "day": day, "status": o["status"], "kind": o["kind"],
                                          "note": note_of(o.get("note")) or None} for o in rows])
        finally:
            conn.close()
    except Exception as e:  # the record is a report: it never fails a scrape
        if _missing_table(e):
            logger.info("employer health: the table %s does not exist yet (apply %s); nothing recorded", TABLE, MIGRATION)
        else:
            logger.warning("employer health: not recorded (%s: %s)", type(e).__name__, str(e)[:200])
        return None
    logger.info("employer health: %d employers recorded for %s", len(rows), role_set)
    return len(rows)


COLUMNS = ("slug", "company", "ats", "last_attempt", "last_full", "last_read", "misses", "partial_runs", "last_status",
           "last_kind", "last_note")


def load(role_set, connect=None):
    """slug -> row (dates as ISO strings) for the role set, or None (no database or no table)."""
    try:
        conn = (connect or _connect)()
        if conn is None:
            return None
        try:
            cur = conn.cursor()
            cur.execute(f"select {', '.join(COLUMNS)} from {TABLE} where role_set = %s order by slug", (role_set,))
            got = cur.fetchall()
        finally:
            conn.close()
    except Exception as e:
        if _missing_table(e):
            logger.info("employer health: the table %s does not exist yet (apply %s)", TABLE, MIGRATION)
            return None
        raise
    out = {}
    for r in got:
        row = {c: (v.isoformat() if isinstance(v, (datetime.date, datetime.datetime)) else v) for c, v in zip(COLUMNS, r)}
        out[row["slug"]] = row
    return out


def is_failing(row, min_misses=1):
    """scrape --failing's rule: the last min_misses or more attempts read nothing (whatever the kind: failed, refused,
    out of time, moved), or the last min_misses or more read only part for a reason that can pass (PASSING: a listing
    page failed, or few postings came back). A page cap and a refused board read from its front end are partial by
    design and are not retried."""
    if (row.get("misses") or 0) >= min_misses:
        return True
    return (row.get("last_status") == "partial" and row.get("last_kind") in PASSING
            and (row.get("partial_runs") or 0) >= min_misses)


def failing(role_set, min_misses=1, rows=None, connect=None):
    """The rows of the employers is_failing selects, by slug; None when there is no database or no table."""
    rows = load(role_set, connect) if rows is None else rows
    if rows is None:
        return None
    return {s: r for s, r in rows.items() if is_failing(r, min_misses)}


def status_lines(rows):
    by = collections.Counter((r["last_status"], r["last_kind"]) for r in rows.values())
    lines = [f"{len(rows)} employers recorded"]
    for st in STATUSES:
        n = sum(v for (s, _), v in by.items() if s == st)
        if n:
            lines.append(f"{st}: {n} (" + ", ".join(f"{k} {v}" for (s, k), v in sorted(by.items(), key=lambda x: -x[1]) if s == st) + ")")
    worst = sorted((r for r in rows.values() if r.get("misses")), key=lambda r: (-r["misses"], r["company"]))[:20]
    if worst:
        lines.append("longest misses:")
        lines += [f"  {r['misses']:>3}  {r['company']} ({r['ats']}, {r['last_kind']}): {r.get('last_note') or ''}"[:200] for r in worst]
    return lines


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("command", choices=["status", "export"])
    ap.add_argument("--roles", choices=["product", "mba", "tech"], required=True)
    ap.add_argument("--out", help="export: write here instead of standard output")
    a = ap.parse_args(argv)
    rows = load(a.roles)
    if rows is None:
        sys.exit("employer health: no database or no table (see the INFO line above)")
    if a.command == "status":
        print(f"{a.roles}: " + "\n".join(status_lines(rows)))
        return
    text = json.dumps([rows[s] for s in sorted(rows)], indent=1, ensure_ascii=False) + "\n"
    if a.out:
        with open(a.out, "w") as f:
            f.write(text)
        print(f"{len(rows)} rows -> {a.out}")
    else:
        sys.stdout.write(text)


if __name__ == "__main__":
    log.setup()
    main()
