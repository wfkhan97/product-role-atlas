"""The Spring 2027 catalog as two files per campus (PLAN.md v19, step B3: the picker reads a public file, and sign-in
goes away). Nothing is uploaded and nothing is fetched: every row comes from the course catalog research folder.

  web/data/catalog/<campus>.json            public, committed: the rows the picker reads. Never holds
                                            roster_syllabus_md (the prior-term syllabus digest, matcher input only) or
                                            research_note_md.
  web/data/local/catalog_full[_<campus>].json  gitignored, this machine only: the same rows plus roster_syllabus_md per
                                            class, the input of pipeline/catalog_tags.mjs (the per-code skill tags).

Two campuses (web/data/sp27_campus.json names their files):
  cornell_tech  the curated Cornell Tech set, built by the course catalog's own loader in its dry-run mode
                (SP27_cornell_tech/db/load_to_supabase.py).
  ithaca        Johnson's graduate classes taught in Ithaca: every class of the newest public-roster snapshot
                (SP27_cornell_tech/raw_roster_api/snapshots/<date>/subjects/*.json, written by the folder's
                rescrape_sp27.py) whose career is GM (Johnson's graduate management career) and that has a section at
                the Ithaca location (ITH), with its Ithaca sections only. Roster facts alone: no professor profiles, no
                prior terms, no grading breakdown, no syllabus digest.

  .venv/bin/python -m pipeline.catalog_export [--campus cornell_tech|ithaca] [path to SP27_cornell_tech]
      default campus cornell_tech; default path ../GradBuddy Project/discovery&research/course_catalog/SP27_cornell_tech,
      else the same under the home folder
"""
import datetime, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
# the research folder beside the repository; a worktree sits deeper, so the home folder is the second place looked
RESEARCH = ("GradBuddy Project", "discovery&research", "course_catalog", "SP27_cornell_tech")
CANDIDATES = [os.path.join(ROOT, "..", *RESEARCH), os.path.join(os.path.expanduser("~"), *RESEARCH)]
DEFAULT_SRC = next((p for p in CANDIDATES if os.path.isdir(p)), CANDIDATES[0])
CATALOG_DIR = os.path.join(ROOT, "web", "data", "catalog")
LOCAL_DIR = os.path.join(ROOT, "web", "data", "local")
TERM = "SP27"
MAX_PUBLIC_BYTES = 2_000_000
# per campus: the public file, the local full file and the words of the public file's note
CAMPUSES = {
    "cornell_tech": {"public": "cornell_tech.json", "full": "catalog_full.json",
                     "note": "The Spring 2027 Cornell Tech catalog as the class picker reads it (pipeline/catalog_export.py). Public: no syllabus digest, no research note."},
    "ithaca": {"public": "ithaca.json", "full": "catalog_full_ithaca.json",
               "note": "Johnson's Spring 2027 graduate classes taught in Ithaca as the class picker reads it (pipeline/catalog_export.py --campus ithaca): career GM with an Ithaca section, from the newest public-roster snapshot of the research folder. Roster facts only."},
}
# kept for the tests and the old callers: Cornell Tech's paths
PUBLIC = os.path.join(CATALOG_DIR, CAMPUSES["cornell_tech"]["public"])
FULL = os.path.join(LOCAL_DIR, CAMPUSES["cornell_tech"]["full"])
CAMPUS = "cornell_tech"

# the columns the picker selects (web/catalog.js CLASS_COLS and PROF_COLS), without the two that never leave the loader
HIDDEN = ("roster_syllabus_md", "research_note_md")
CLASS = "code,subject,catalog_nbr,title,career,description,outcomes,prereq,credits,grading_basis,location_scope,eligibility_category,enrollment_limited_to,also_in_ithaca,roster_url,roster_syllabus_read,sp27_instructor_matches_syllabus,grading_summary,last_scraped".split(",")
PROF = "slug,name,identity,title,affiliation,expertise,official_profile_url,personal_site_url,scholar_url,linkedin_url,profile_md".split(",")
SECTION = "class_nbr,class_code,component,section,location,instruction_mode,topic,open_status,start_dt,end_dt,session,credits,notes".split(",")
MEETING = ["class_nbr", "pattern", "time_start", "time_end", "facility"]
INSTRUCTOR = ["class_code", "instructor_name", "professor_slug", "term"]
PRIOR = ["class_code", "term", "title", "instructors", "locations", "sections"]

# the Ithaca rule: Johnson's graduate management career, a section at the Ithaca location
ITHACA_CAREER, ITHACA_LOCATION = "GM", "ITH"
NO_RESTRICTION, LIMITED = "no_enrollment_restriction_listed", "limited_see_roster_note"
LIMIT = re.compile(r"Enrollment limited to:\s*([^\n]+)")


class Done(Exception):
    pass


def load_tables(src):
    """Run the loader's build step as it runs under --dry-run and return its table rows instead of its exit."""
    loader = os.path.join(src, "db", "load_to_supabase.py")
    if not os.path.exists(loader):
        sys.exit(f"no loader at {loader}")
    argv, exit_ = sys.argv, sys.exit
    sys.argv = [loader, "--dry-run"]
    sys.exit = lambda *a: (_ for _ in ()).throw(Done())
    ns = {"__file__": loader, "__name__": "__main__"}
    try:
        exec(compile(open(loader).read(), loader, "exec"), ns)
    except Done:
        pass
    finally:
        sys.argv, sys.exit = argv, exit_
    return ns["T"]


def latest_snapshot(src):
    """The newest dated folder of the research folder's public-roster snapshots, as (date, subjects folder)."""
    snaps = sorted(d for d in glob.glob(os.path.join(src, "raw_roster_api", "snapshots", "*")) if re.fullmatch(r"\d{4}-\d{2}-\d{2}", os.path.basename(d)))
    if not snaps:
        sys.exit(f"no roster snapshot under {os.path.join(src, 'raw_roster_api', 'snapshots')}")
    return os.path.basename(snaps[-1]), os.path.join(snaps[-1], "subjects")


def read_snapshot(subjects_dir):
    """Every class of a snapshot's subject files (the roster API's search answers), in file order."""
    out = []
    for f in sorted(glob.glob(os.path.join(subjects_dir, "*.json"))):
        d = json.load(open(f, encoding="utf-8"))
        if d.get("status") == "success":
            out.extend(d["data"]["classes"])
    return out


def _units(g):
    lo, hi = g.get("unitsMinimum"), g.get("unitsMaximum")
    if lo is None:
        return None
    return f"{lo}-{hi}" if hi is not None and hi != lo else str(lo)


def limits(notes):
    """The 'Enrollment limited to:' lines of a section's notes, each without its closing full stop."""
    return [m.group(1).strip().rstrip(" .").strip() for n in notes for m in [LIMIT.search(n or "")] if m]


def ithaca_tables(raw_classes, scraped_on):
    """The loader's table shape (T) for the Ithaca campus from a snapshot's classes: GM classes with an ITH section,
    those sections only. Eligibility: no restriction listed when any Ithaca section carries no 'Enrollment limited to'
    note, else LIMITED with the limits as the roster words them (joined ' | ')."""
    T = {k: [] for k in ("classes", "class_crosslists", "sections", "meetings", "class_instructors", "prior_offerings", "professors", "rescrape_log")}
    seen_codes, seen_nbrs = set(), set()
    for c in raw_classes:
        if c.get("acadCareer") != ITHACA_CAREER:
            continue
        groups = [(g, [s for s in g.get("classSections", []) if s.get("location") == ITHACA_LOCATION]) for g in c.get("enrollGroups", [])]
        groups = [(g, ss) for g, ss in groups if ss]
        if not groups:
            continue
        code = f"{c['subject']} {c['catalogNbr']}"
        if code in seen_codes:
            continue
        seen_codes.add(code)
        secs = [(g, s) for g, ss in groups for s in ss]
        per_section = [limits([n.get("descrlong", "") for n in s.get("notes", [])]) for _, s in secs]
        lim = list(dict.fromkeys(x for l in per_section for x in l))
        open_somewhere = any(not l for l in per_section)
        outcomes = c.get("catalogOutcomes")
        T["classes"].append({
            "code": code, "subject": c["subject"], "catalog_nbr": c["catalogNbr"], "title": c.get("titleLong") or c.get("titleShort"),
            "career": c.get("acadCareer"), "description": c.get("description") or None,
            "outcomes": ("\n".join(outcomes) if isinstance(outcomes, list) else outcomes) or None,
            "prereq": c.get("catalogPrereq") or c.get("catalogPrereqCoreq") or None,
            "credits": _units(groups[0][0]), "grading_basis": groups[0][0].get("gradingBasisLong"),
            "location_scope": "ithaca", "eligibility_category": NO_RESTRICTION if open_somewhere else LIMITED,
            "enrollment_limited_to": " | ".join(lim) if lim and not open_somewhere else None,
            "also_in_ithaca": None, "roster_url": f"https://classes.cornell.edu/browse/roster/{TERM}/class/{c['subject']}/{c['catalogNbr']}",
            "roster_syllabus_read": None, "sp27_instructor_matches_syllabus": None, "grading_summary": None,
            "research_note_md": None, "roster_syllabus_md": None, "last_scraped": scraped_on})
        for other in sorted({f"{x['subject']} {x['catalogNbr']}" for g, _ in groups for x in g.get("simpleCombinations", [])} - {code}):
            T["class_crosslists"].append({"code": code, "other_code": other})
        names = []
        for g, s in secs:
            for m in s.get("meetings", []):
                for i in m.get("instructors", []):
                    n = f"{i.get('firstName', '')} {i.get('lastName', '')}".strip()
                    if n and n not in names:
                        names.append(n)
        for n in names:
            T["class_instructors"].append({"class_code": code, "instructor_name": n, "professor_slug": None, "term": TERM})
        for g, s in secs:
            if s["classNbr"] in seen_nbrs:
                continue
            seen_nbrs.add(s["classNbr"])
            T["sections"].append({"class_nbr": s["classNbr"], "class_code": code, "component": s.get("ssrComponent"), "section": s.get("section"),
                                  "location": s.get("location"), "instruction_mode": s.get("instrModeDescr"), "topic": s.get("topicDescription") or None,
                                  "open_status": s.get("openStatus"), "start_dt": s.get("startDt"), "end_dt": s.get("endDt"), "session": g.get("sessionLong"),
                                  "credits": _units(g), "notes": [n.get("descrlong") for n in s.get("notes", []) if n.get("descrlong")]})
            for m in s.get("meetings", []):
                T["meetings"].append({"class_nbr": s["classNbr"], "pattern": m.get("pattern") or None, "time_start": m.get("timeStart") or None,
                                      "time_end": m.get("timeEnd") or None, "facility": m.get("facilityDescr") or m.get("bldgDescr") or None})
    T["rescrape_log"].append({"scraped_on": scraped_on})
    return T


def pick(rows, cols):
    return [{k: r.get(k) for k in cols} for r in rows]


def build(T, campus=CAMPUS, note=None):
    """The public shape; the full file adds roster_syllabus_md to each class."""
    return {
        "_note": note or CAMPUSES[campus]["note"],
        "campus": campus,
        "term": TERM,
        "generated": datetime.date.today().isoformat(),
        "rosterDate": max((r["scraped_on"] for r in T["rescrape_log"]), default=None),
        "classes": sorted(pick(T["classes"], CLASS), key=lambda r: r["code"]),
        "crosslists": sorted(pick(T["class_crosslists"], ["code", "other_code"]), key=lambda r: (r["code"], r["other_code"])),
        "sections": sorted(pick(T["sections"], SECTION), key=lambda r: r["class_nbr"]),
        "meetings": [{"id": i + 1, **{k: m.get(k) for k in MEETING}} for i, m in enumerate(T["meetings"])],
        "instructors": sorted(pick(T["class_instructors"], INSTRUCTOR), key=lambda r: (r["class_code"], r["instructor_name"])),
        "priors": sorted(pick(T["prior_offerings"], PRIOR), key=lambda r: (r["class_code"], r["term"])),
        "professors": sorted(pick(T["professors"], PROF), key=lambda r: r["slug"]),
    }


def parse_args(argv):
    campus, src, rest = "cornell_tech", None, list(argv)
    while rest:
        a = rest.pop(0)
        if a == "--campus":
            campus = rest.pop(0) if rest else ""
        elif a.startswith("--campus="):
            campus = a.split("=", 1)[1]
        else:
            src = a
    if campus not in CAMPUSES:
        sys.exit(f"unknown campus {campus!r}: one of {', '.join(CAMPUSES)}")
    return campus, src or DEFAULT_SRC


def main():
    campus, src = parse_args(sys.argv[1:])
    if campus == "ithaca":
        date, subjects = latest_snapshot(src)
        T = ithaca_tables(read_snapshot(subjects), date)
    else:
        T = load_tables(src)
    public = build(T, campus)
    for c in public["classes"]:
        assert not any(k in c for k in HIDDEN), f"{c['code']} carries a hidden column"
    digest = {c["code"]: c.get("roster_syllabus_md") for c in T["classes"]}
    full = dict(public, _note="The public catalog plus roster_syllabus_md per class, for pipeline/catalog_tags.mjs. Gitignored; this machine only.",
                classes=[dict(c, roster_syllabus_md=digest[c["code"]]) for c in public["classes"]])

    out_public = os.path.join(CATALOG_DIR, CAMPUSES[campus]["public"]); out_full = os.path.join(LOCAL_DIR, CAMPUSES[campus]["full"])
    os.makedirs(CATALOG_DIR, exist_ok=True); os.makedirs(LOCAL_DIR, exist_ok=True)
    text = json.dumps(public, ensure_ascii=False, separators=(",", ":"))
    assert "roster_syllabus_md" not in text and "research_note" not in text, "a hidden column reached the public text"
    size = len(text.encode("utf-8"))
    assert size < MAX_PUBLIC_BYTES, f"public file is {size} bytes, over {MAX_PUBLIC_BYTES}"
    with open(out_public, "w", encoding="utf-8") as f:
        f.write(text + "\n")
    with open(out_full, "w", encoding="utf-8") as f:
        json.dump(full, f, ensure_ascii=False, separators=(",", ":"))
    counts = {k: len(v) for k, v in public.items() if isinstance(v, list)}
    print("wrote", os.path.relpath(out_public, ROOT), f"{size} bytes", counts, "roster", public["rosterDate"])
    print("wrote", os.path.relpath(out_full, ROOT), "with roster_syllabus_md for", sum(1 for v in digest.values() if v), "classes")


if __name__ == "__main__":
    main()
