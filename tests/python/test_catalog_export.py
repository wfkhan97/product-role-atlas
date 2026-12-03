"""pipeline.catalog_export's Ithaca reader: Johnson's graduate classes (career GM) with an Ithaca section, read from a
public-roster snapshot, with their Ithaca sections only and the roster's enrollment limits."""
import json

from pipeline import catalog_export as ce


def section(nbr, location, notes=(), pattern="MW", who=("Pat", "Lee")):
    return {"ssrComponent": "LEC", "section": f"{nbr % 1000:03d}", "classNbr": nbr, "location": location, "instrModeDescr": "In Person",
            "topicDescription": "", "openStatus": "O", "startDt": "01/25/2027", "endDt": "05/22/2027",
            "notes": [{"descrlong": n} for n in notes],
            "meetings": [{"pattern": pattern, "timeStart": "01:25PM", "timeEnd": "02:40PM", "facilityDescr": "Sage Hall 101",
                          "instructors": [{"firstName": who[0], "lastName": who[1]}]}]}


def klass(subject, nbr, career, sections, combos=(), units=(1.5, 1.5)):
    return {"subject": subject, "catalogNbr": nbr, "titleLong": f"{subject} {nbr} title", "acadCareer": career, "description": "Valuation and forecasting.",
            "catalogOutcomes": None, "catalogPrereq": "NCC 5060.",
            "enrollGroups": [{"classSections": sections, "unitsMinimum": units[0], "unitsMaximum": units[1], "gradingBasisLong": "Letter grades only (no audit)",
                              "sessionLong": "Seven Week - First", "simpleCombinations": [{"subject": s, "catalogNbr": n} for s, n in combos]}]}


RAW = [
    klass("NBA", "5060", "GM", [section(15034, "ITH", ["Enrollment limited to: Master of Business Administration (MBA) students."]),
                                section(15035, "ITH", ["Enrollment limited to: graduate students, seniors and juniors.\nDeadline: March 22."])]),
    klass("NBA", "6340", "GM", [section(15109, "ITH", ["Add/Drop dates: January 19."]), section(17647, "NYCTECH")], combos=[("AEM", "4015")]),
    klass("NBAY", "5600", "GM", [section(17000, "NYCTECH")]),
    klass("AEM", "4015", "UG", [section(15200, "ITH")]),
    klass("NBA", "5075", "GM", [section(15300, "ITH", ["Course is a year long commitment.  Enrollment limited to: Fall 2026 NBA 5075 students."])], units=(1, 4)),
]


def test_ithaca_keeps_gm_classes_with_an_ithaca_section_and_only_those_sections():
    T = ce.ithaca_tables(RAW, "2026-11-15")
    assert [c["code"] for c in T["classes"]] == ["NBA 5060", "NBA 6340", "NBA 5075"], "NBAY (Cornell Tech only) and AEM (undergraduate) are out"
    assert {s["location"] for s in T["sections"]} == {"ITH"}
    assert 17647 not in {s["class_nbr"] for s in T["sections"]}, "Cornell Tech's section of a shared class stays out"
    assert {m["class_nbr"] for m in T["meetings"]} == {s["class_nbr"] for s in T["sections"]}
    assert T["class_crosslists"] == [{"code": "NBA 6340", "other_code": "AEM 4015"}]
    assert T["professors"] == [] and T["prior_offerings"] == []
    assert {(i["class_code"], i["instructor_name"], i["professor_slug"]) for i in T["class_instructors"]} == {("NBA 5060", "Pat Lee", None), ("NBA 6340", "Pat Lee", None), ("NBA 5075", "Pat Lee", None)}


def test_ithaca_eligibility_reads_the_roster_limits():
    by = {c["code"]: c for c in ce.ithaca_tables(RAW, "2026-11-15")["classes"]}
    assert by["NBA 5060"]["eligibility_category"] == ce.LIMITED
    assert by["NBA 5060"]["enrollment_limited_to"] == "Master of Business Administration (MBA) students | graduate students, seniors and juniors"
    assert by["NBA 6340"]["eligibility_category"] == ce.NO_RESTRICTION and by["NBA 6340"]["enrollment_limited_to"] is None
    assert by["NBA 5075"]["enrollment_limited_to"] == "Fall 2026 NBA 5075 students", "a limit inside a longer note"
    assert by["NBA 5075"]["credits"] == "1-4" and by["NBA 5060"]["credits"] == "1.5"
    assert by["NBA 5060"]["roster_url"] == "https://classes.cornell.edu/browse/roster/SP27/class/NBA/5060"
    assert by["NBA 5060"]["last_scraped"] == "2026-11-15" and by["NBA 5060"]["location_scope"] == "ithaca"


def test_build_the_public_shape_has_no_hidden_column_and_names_the_campus():
    pub = ce.build(ce.ithaca_tables(RAW, "2026-11-15"), "ithaca")
    assert pub["campus"] == "ithaca" and pub["term"] == "SP27" and pub["rosterDate"] == "2026-11-15"
    text = json.dumps(pub)
    assert "roster_syllabus_md" not in text and "research_note" not in text
    assert set(pub["classes"][0]) == set(ce.CLASS)


def test_parse_args_takes_a_campus_and_a_path():
    assert ce.parse_args([]) == ("cornell_tech", ce.DEFAULT_SRC)
    assert ce.parse_args(["--campus", "ithaca"]) == ("ithaca", ce.DEFAULT_SRC)
    assert ce.parse_args(["--campus=ithaca", "/x"]) == ("ithaca", "/x")
    try:
        ce.parse_args(["--campus", "paris"])
        assert False, "an unknown campus stops"
    except SystemExit:
        pass


def test_latest_snapshot_is_the_newest_dated_folder(tmp_path):
    for d in ("2026-11-01", "2026-11-15", "notes"):
        (tmp_path / "raw_roster_api" / "snapshots" / d / "subjects").mkdir(parents=True)
    (tmp_path / "raw_roster_api" / "snapshots" / "2026-11-15" / "subjects" / "NBA.json").write_text(json.dumps({"status": "success", "data": {"classes": RAW[:2]}}))
    date, subjects = ce.latest_snapshot(str(tmp_path))
    assert date == "2026-11-15"
    assert [c["catalogNbr"] for c in ce.read_snapshot(subjects)] == ["5060", "6340"]
