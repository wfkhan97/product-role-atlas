"""Checks of the company directory (web/data/companies.json), with no model and no network.

    .venv/bin/python evals/run_directory.py              # all parts; exit 1 when a check fails
    .venv/bin/python evals/run_directory.py --baseline   # also rewrite evals/directory_baseline.md

What is checked (evals/README.md, "The company directory"):

structure  the file's shape: kinds and sectors as pipeline/company_directory.py and pipeline/sectors.json say; every
           row [name, otherNames, tickers, kind, sector or -1, [sources], postings 0/1, jobsName?] with every index
           in range; a jobsName only on a row with postings, and only when it differs from the name
names      no two rows share a name key (pipeline.company_directory.key), unless company_merges.json keeps the pair
           apart; every other name and every ticker resolves to exactly one company
sources    every row has a source; every source it names has a directory_sources record in
           data/raw/build_sources.json with date_read, terms_note and fetch filled; every raw file under
           data/raw/directory/ has a record and well-formed bookkeeping
jobs       every employer in web/data/jobs_open.json `companies` is a row with postings 1, under its own name or its
           jobsName, and no other row has postings
size       the file is under MAX_BYTES

Reported, not failing: counts by kind, source and sector; rows with and without postings; other names dropped because
two companies claim them; alias-file keys that match no company; directory companies that match two registry entries
(the review list for pipeline/company_merges.json); inactive companies in the raw files.
"""
import argparse
import collections
import datetime
import glob
import json
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
from pipeline import company_directory as cd  # noqa: E402

MAX_BYTES = 450 * 1024
PARTS = ("structure", "names", "lookups", "sources", "jobs", "size")
LOOKUPS = os.path.join(HERE, "directory_lookups.json")
lines, totals = [], collections.Counter()


def out(s=""):
    lines.append(s)
    print(s)


def check(part, ok, msg):
    totals[(part, "pass" if ok else "fail")] += 1
    if not ok:
        out(f"  FAIL {msg}")


def structure(doc, sectors):
    out("\n== structure")
    check("structure", set(doc) == {"generated", "kinds", "sectors", "sources", "companies"}, f"top-level keys: {sorted(doc)}")
    check("structure", doc.get("kinds") == list(cd.KINDS), f"kinds {doc.get('kinds')} are not {list(cd.KINDS)}")
    check("structure", doc.get("sectors") == sectors, "sectors are not the keys of pipeline/sectors.json in order")
    ns, nk, nsec = len(doc["sources"]), len(doc["kinds"]), len(doc["sectors"])
    bad = []
    for r in doc["companies"]:
        ok = (len(r) in (7, 8, 9) and isinstance(r[0], str) and r[0].strip() == r[0] and r[0]
              and isinstance(r[1], list) and all(isinstance(x, str) and x for x in r[1])
              and isinstance(r[2], list) and all(isinstance(x, str) and x for x in r[2])
              and isinstance(r[3], int) and 0 <= r[3] < nk
              and isinstance(r[4], int) and -1 <= r[4] < nsec
              and isinstance(r[5], list) and all(isinstance(i, int) and 0 <= i < ns for i in r[5])
              and r[6] in (0, 1)
              and (len(r) == 7 or (r[6] == 1 and isinstance(r[7], str) and r[7] != r[0]) or (len(r) == 9 and r[7] == 0))
              and (len(r) < 9 or (isinstance(r[8], str) and 0 < len(r[8]) <= 40)))   # the hint of a same-named row
        if not ok:
            bad.append(r[:1])
    check("structure", not bad, f"{len(bad)} rows malformed or with an index out of range: {bad[:5]}")
    out(f"  {totals[('structure', 'pass')]} pass, {totals[('structure', 'fail')]} fail")


def apart_pairs(reg, merges):
    """Pairs of names kept as two companies on purpose: a `different` line, or websites that differ (`apart_from`)."""
    pairs = {frozenset((cd.key(a), cd.key(b))) for a, b in merges.get("different", [])}
    for e in reg:
        for o in (e.get("directory") or {}).get("apart_from", []):
            pairs.add(frozenset((cd.key(e["company"]), cd.key(o))))
    return pairs


def names(doc, merges, reg, aliases):
    out("\n== names")
    rows = doc["companies"]
    apart = apart_pairs(reg, merges)
    by_key = collections.defaultdict(list)
    for i, r in enumerate(rows):
        by_key[cd.key(r[0])].append(i)
    shared = [[rows[i][0] for i in idx] for idx in by_key.values() if len(idx) > 1]
    dup = [g for g in shared if not (len({cd.key(n) for n in g}) == 1 and frozenset((cd.key(g[0]),)) in apart)
           and not all(frozenset((cd.key(a), cd.key(b))) in apart for a in g for b in g if a != b)]
    check("names", not dup, f"{len(dup)} name keys shared by two rows not kept apart on purpose: {dup[:5]}")
    names.kept_apart = [" / ".join(g) for g in shared if g not in dup]
    claim = collections.defaultdict(set)   # judged as the browser compares names
    for i, r in enumerate(rows):
        claim[cd.web_norm(r[0])].add(i)
        for o in r[1]:
            claim[cd.web_norm(o)].add(i)
    amb = sorted({o for r in rows for o in r[1] if len(claim[cd.web_norm(o)]) != 1})
    check("names", not amb, f"{len(amb)} other names resolve to more than one company: {amb[:8]}")
    tick = collections.defaultdict(set)
    for i, r in enumerate(rows):
        for t in r[2]:
            tick[t.upper()].add(i)
    amb_t = sorted(t for t, s in tick.items() if len(s) > 1)
    check("names", not amb_t, f"{len(amb_t)} tickers held by more than one company: {amb_t[:8]}")
    # every name of the alias file is on its company's row, or the browser finds the company from its name anyway
    by_name = {r[0]: r for r in rows}
    lost = []
    for target, a in aliases.items():
        if target.startswith("_") or target not in by_name:
            continue
        r = by_name[target]
        held = {cd.web_norm(o) for o in r[1]}   # "JP Morgan" and "J.P. Morgan" are one name to the browser
        lost += [f"{n} ({target})" for n in a.get("names", []) if cd.web_norm(n) not in held and not cd.redundant(n, r[0])]
    check("names", not lost, f"{len(lost)} alias-file names missing from their company's row: {lost[:8]}")
    # published names: no entity, no ticker text, nothing empty or one character
    bad = [r[0] for r in rows if len(r[0].strip()) < 2 or re.search(r"&[a-z]+;|&#\d+;", r[0])
           or re.search(r"\b(NASDAQ|NYSE)\s*:", r[0])]
    check("names", not bad, f"{len(bad)} published names empty, one character, with an HTML entity or ticker text: {bad[:8]}")
    # rows a person cannot tell apart by name (the name as the browser compares it): each carries a hint, no two alike,
    # and no other row carries one
    shown = collections.defaultdict(list)
    for r in rows:
        shown[cd.web_bare(cd.web_norm(r[0]))].append(r)
    twins = [g for g in shown.values() if len(g) > 1]
    no_hint = sorted({r[0] for g in twins for r in g if len(r) < 9 or not r[8]})
    check("names", not no_hint, f"{len(no_hint)} rows share their name with another and have no hint: {no_hint[:8]}")
    alike = sorted(g[0][0] for g in twins if len({r[8] for r in g if len(r) > 8}) < len([r for r in g if len(r) > 8]))
    check("names", not alike, f"{len(alike)} same-named rows carry the same hint: {alike[:8]}")
    stray = sorted(r[0] for g in shown.values() if len(g) == 1 for r in g if len(r) > 8)
    check("names", not stray, f"{len(stray)} rows carry a hint and share their name with no row: {stray[:8]}")
    names.twins = sorted(" / ".join(f"{r[0]} ({r[8] if len(r) > 8 else 'no hint'})" for r in g) for g in twins)
    names.caps = sorted(r[0] for r in rows if re.fullmatch(r"[A-Z0-9&.\- ]{6,}", r[0]) and len(re.sub(r"[^A-Z]", "", r[0])) > 5)
    names.punct = sorted(r[0] for r in rows if re.search(r"[,;:.\-]$", r[0]) and not r[0].endswith((".ai", ".io", ".com")))
    out(f"  {totals[('names', 'pass')]} pass, {totals[('names', 'fail')]} fail")


def lookups(doc, spec, has_sec):
    """What a person types finds the company: the browser's search mirrored (company_directory.web_search)."""
    out("\n== lookups")
    index = cd.web_index(doc["companies"])

    def one(typed, want):
        got = cd.web_search(index, typed)
        if isinstance(want, str):
            want = {"is": want}
        if "is" in want:
            check("lookups", want["is"] in got, f"{typed!r} does not find {want['is']} (got {got})")
        if "not" in want:
            check("lookups", want["not"] not in got, f"{typed!r} finds {want['not']}, which it must not (got {got})")
        if "contains" in want:
            check("lookups", any(want["contains"].lower() in g.lower() for g in got), f"{typed!r} finds nothing with {want['contains']!r} (got {got})")
    for typed, want in spec.get("lookups", {}).items():
        one(typed, want)
    if has_sec:
        for typed, want in spec.get("after_sec", {}).items():
            one(typed, want)
    else:
        out(f"  skipped {len(spec.get('after_sec', {}))} lookups that need the SEC list (no data/raw/directory/{cd.SEC_RAW}.json yet)")
    for typed, why in spec.get("none", {}).items():   # the directory does not hold every company: nothing comes back
        got = cd.web_search(index, typed)
        check("lookups", not got, f"{typed!r} must find nothing ({why}) but finds {got}")
    lookups.not_yet = []
    for typed, want in spec.get("needs_ifrs", {}).items():   # reported, not failed: no source ranks these yet
        got = cd.web_search(index, typed)
        found = (want.get("is") in got) if "is" in want else any(want["contains"].lower() in g.lower() for g in got)
        if not found:
            lookups.not_yet.append(typed)
    if lookups.not_yet:
        out(f"  not yet found (IFRS filers, no size source yet): {', '.join(lookups.not_yet)}")
    out(f"  {totals[('lookups', 'pass')]} pass, {totals[('lookups', 'fail')]} fail")


def sources(doc, records):
    out("\n== sources")
    rows = doc["companies"]
    check("sources", all(r[5] for r in rows), f"rows with no source: {[r[0] for r in rows if not r[5]][:5]}")
    for s in doc["sources"]:
        rec = records.get(s["id"])
        filled = rec is not None and all(rec.get(k) not in (None, "") for k in ("date_read", "terms_note", "fetch"))
        check("sources", filled, f"source {s['id']}: no directory_sources record with date_read, terms_note and fetch")
        check("sources", bool(s.get("date_read")) and rec is not None and s["date_read"] == rec.get("date_read"),
              f"source {s['id']}: the published date_read is not the record's")
    for p in sorted(glob.glob(os.path.join(cd.DIRECTORY, "*.json"))):
        raw = json.load(open(p))
        sid = raw.get("source")
        check("sources", sid in records and os.path.basename(p) == f"{sid}.json", f"{os.path.relpath(p, ROOT)}: no record for its source")
        reads_ok = all(r.get("status") in ("ok", "failed") and r.get("date") and isinstance(r.get("n"), int) for r in raw.get("reads", []))
        comp_ok = all(c.get("name") and c.get("first_seen") and c.get("last_seen") and isinstance(c.get("missed"), int)
                      and isinstance(c.get("active"), bool) and c["first_seen"] <= c["last_seen"] for c in raw.get("companies", []))
        check("sources", reads_ok and comp_ok, f"{os.path.relpath(p, ROOT)}: a read or a company lacks its bookkeeping fields")
    out(f"  {totals[('sources', 'pass')]} pass, {totals[('sources', 'fail')]} fail")


def jobs(doc, employers):
    out("\n== jobs")
    rows = doc["companies"]
    held = {}
    for r in rows:
        if r[6] == 1:
            held[r[7] if len(r) > 7 and r[7] else r[0]] = r[0]   # 0 there: a hint and no jobs name
    missing = sorted(set(employers) - set(held))
    check("jobs", not missing, f"{len(missing)} employers with open postings are not in the directory with postings 1: {missing[:8]}")
    extra = sorted(set(held) - set(employers))
    check("jobs", not extra, f"{len(extra)} rows have postings but are not in jobs_open.json: {extra[:8]}")
    out(f"  {totals[('jobs', 'pass')]} pass, {totals[('jobs', 'fail')]} fail")


def size(n):
    out("\n== size")
    check("size", n < MAX_BYTES, f"companies.json is {n} bytes, over {MAX_BYTES}")
    out(f"  {totals[('size', 'pass')]} pass, {totals[('size', 'fail')]} fail")


def report(doc, n, publish_report, attach_report):
    rows = doc["companies"]
    md = []
    kinds = collections.Counter(doc["kinds"][r[3]] for r in rows)
    md += ["## Size", "", f"{len(rows)} companies, {n} bytes ({n / 1024:.0f} KB); {sum(r[6] for r in rows)} with postings, "
           f"{sum(1 for r in rows if not r[6])} without; {sum(len(r[1]) for r in rows)} other names, {sum(len(r[2]) for r in rows)} tickers.", ""]
    md += ["## By kind", "", "| Kind | Companies | With postings |", "|---|---|---|"]
    md += [f"| {k} | {kinds[k]} | {sum(1 for r in rows if doc['kinds'][r[3]] == k and r[6])} |" for k in doc["kinds"]]
    md += ["", "## By source", "", "| Source | Read | Companies |", "|---|---|---|"]
    by_src = collections.Counter(i for r in rows for i in r[5])
    md += [f"| {s['id']} | {s['date_read']} | {by_src[i]} |" for i, s in enumerate(doc["sources"])]
    md += ["", "## By sector", "", "| Sector | Companies |", "|---|---|"]
    by_sec = collections.Counter(r[4] for r in rows)
    md += [f"| {s} | {by_sec[i]} |" for i, s in enumerate(doc["sectors"])] + [f"| (none) | {by_sec[-1]} |"]
    inactive = collections.Counter()
    for p in sorted(glob.glob(os.path.join(cd.DIRECTORY, "*.json"))):
        raw = json.load(open(p))
        inactive[raw["source"]] = sum(1 for c in raw["companies"] if not c.get("active"))
    md += ["", "## Sources read once, never pruned", "",
           "Read by a person once; no miss is ever counted, so a company that left the list stays until someone reads it again.", "",
           "| Source | Read | Age in days |", "|---|---|---|"]
    for sid, rec in sorted(cd.load_sources().items()):
        if rec.get("pruned") is False:
            age = (datetime.date.today() - datetime.date.fromisoformat(rec["date_read"])).days if rec.get("date_read") else "-"
            md.append(f"| {sid} | {rec.get('date_read')} | {age} |")
    md += ["", "## Review", ""]
    md.append(f"- Inactive companies in the raw files: {sum(inactive.values())}" + (f" ({', '.join(f'{k} {v}' for k, v in sorted(inactive.items()))})" if inactive else "")
              + f"; left out of the file: {len(publish_report.get('inactive_left_out', []))}.")
    for label, k in (("Other names dropped because two companies claim them", "ambiguous"),
                     ("Tickers dropped because two companies hold them", "ambiguous_tickers"),
                     ("Alias-file keys that match no company", "alias_keys_unmatched"),
                     ("Alias-file names that are another company's own name (dropped)", "alias_conflicts"),
                     ("MBA employers whose key matches two entries", "collisions"),
                     ("Employers with postings two rows could take", "jobs_conflicts")):
        items = publish_report.get(k, [])
        md.append(f"- {label}: {len(items)}" + (":" if items else "."))
        md += [f"  - {x}" for x in items]
    def listed(label, items):
        md.append(f"- {label}: {len(items)}" + (":" if items else "."))
        md.extend(f"  - {x}" for x in items)
    ar = attach_report or {}
    listed("Directory companies that match two entries (settle in `pipeline/company_merges.json`)",
           [f"{' / '.join(c['directory'])}: {', '.join(c['matches'])}" for c in ar.get("collisions", [])])
    listed("Kept apart because the websites differ (a `same` line joins them)", ar.get("apart_websites", []))
    listed("One-word fund names kept off a Fortune or MBA entry (an alias or a `same` line joins them)", ar.get("one_word_review", []))
    listed("Source records kept apart from each other (websites differ, or a `different` line)", [f"{a} / {b}: {why}" for a, b, why in ar.get("kept_apart", [])])
    listed("Rows that share a name, kept apart on purpose", getattr(names, "kept_apart", []))
    listed("Registry entries whose own website differs from an attached record's (should be none)", ar.get("attached_website_conflicts", []))
    listed("Companies reached only through `pipeline/company_aliases.json` (a brand, not a source; check each)", ar.get("alias_matches", []))
    listed("SEC names matched by the inverted personal name (check each)", ar.get("rotation_matches", []))
    listed("Rows of one name, told apart by the hint the screens show beside the name", getattr(names, "twins", []))
    listed("New SEC rows whose name begins, or sits inside, an existing entry's (settle before publishing)", ar.get("sec_near_names", []))
    listed("Published names in capitals, six letters or more (fix in `pipeline/company_names.json` if wrong)", getattr(names, "caps", []))
    listed("Published names ending in punctuation", getattr(names, "punct", []))
    listed("Lookups not yet found: IFRS filers the SEC frames do not rank", getattr(lookups, "not_yet", []))
    listed("Other names dropped as redundant (the browser finds the company from its name)", publish_report.get("redundant", []))
    return md


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--baseline", action="store_true")
    args = ap.parse_args()
    with open(cd.OUT, encoding="utf-8") as f:
        text = f.read()
    doc = json.loads(text)
    n = len(text.encode("utf-8"))
    sectors = list(json.load(open(cd.SECTORS)))
    merges = cd.load_hand(cd.MERGES, {})
    records = cd.load_sources()
    employers = cd.jobs_companies()
    reg = json.load(open(cd.REGISTRY))
    aliases = cd.load_hand(cd.ALIASES, {})
    structure(doc, sectors)
    names(doc, merges, reg, aliases)
    lookups(doc, cd.load_hand(LOOKUPS, {}), os.path.exists(cd.raw_path(cd.SEC_RAW)))
    sources(doc, records)
    jobs(doc, employers)
    size(n)
    # what publish would drop and settle now, from the same inputs (pure; nothing written)
    _, _, publish_report = cd.build(reg, cd.mba_employers(), employers, records, aliases, merges, sectors)
    attach_report = None
    dir_records = cd.load_directory()
    if dir_records:
        from pipeline import merge_registry
        attach_report = cd.attach(merge_registry.build(), dir_records, cd.mba_employers(), merges, aliases=cd.load_hand(cd.ALIASES, {}))
    p = sum(v for (_, k), v in totals.items() if k == "pass")
    fl = sum(v for (_, k), v in totals.items() if k == "fail")
    out(f"\nTOTAL: {p} pass, {fl} fail")
    md = report(doc, n, publish_report, attach_report)
    print("\n" + "\n".join(md))
    if args.baseline:
        if fl:
            sys.exit("the baseline is written from a run with no failures")
        head = ["# Company directory baseline", "",
                f"Generated by `.venv/bin/python evals/run_directory.py --baseline` on {time.strftime('%Y-%m-%d')} from "
                f"`web/data/companies.json` (generated {doc['generated']}). Do not edit by hand.", "",
                "A change that lowers a count has removed companies or names; say why in the commit.", ""]
        with open(os.path.join(HERE, "directory_baseline.md"), "w") as fh:
            fh.write("\n".join(head + md + ["", "```", *lines, "```"]) + "\n")
        print("wrote evals/directory_baseline.md")
    sys.exit(1 if fl else 0)


if __name__ == "__main__":
    main()
