"""web/data/skill_sentences.json (pipeline/skill_sentences.py): every skill of the three published taxonomies has one
plain sentence of at most 20 words or is listed as left out; no unknown id; "reviewed" is null or a date. The code
check of the writer is tested on small inline cases. No network."""
import json
import os
import re

import pytest

from pipeline import skill_sentences as ss

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILE = os.path.join(ROOT, "web", "data", "skill_sentences.json")


@pytest.fixture(scope="module")
def doc():
    if not os.path.exists(FILE):
        pytest.skip("web/data/skill_sentences.json not published yet")
    with open(FILE) as f:
        return json.load(f)


def test_every_skill_has_a_sentence_or_is_left_out(doc):
    every = set(ss.skills())
    covered = set(doc["skills"]) | {x["id"] for x in doc["left_out"]}
    assert every - covered == set(), "skills with neither a sentence nor a left-out entry"


def test_no_unknown_id_and_no_id_twice(doc):
    every = set(ss.skills())
    left = [x["id"] for x in doc["left_out"]]
    assert set(doc["skills"]) - every == set()
    assert set(left) - every == set()
    assert len(left) == len(set(left)) and not set(left) & set(doc["skills"])
    assert set(doc.get("second_rewrite", [])) - every == set(), "second_rewrite names an unknown id"


def test_each_sentence_is_one_sentence_of_at_most_20_words(doc):
    for sid, e in doc["skills"].items():
        s = e["sentence"]
        assert len(s.split()) <= 20, (sid, s)
        assert s.endswith(".") and not re.search(r"[.!?]\s+[A-Z]", s) and "\n" not in s, (sid, s)
        assert "—" not in s, (sid, s)


def test_sets_match_the_taxonomies(doc):
    S = ss.skills()
    for sid, e in doc["skills"].items():
        assert e["sets"] == S[sid]["sets"], sid


def test_reviewed_is_null_or_a_date(doc):
    r = doc["reviewed"]
    assert r is None or re.fullmatch(r"\d{4}-\d{2}-\d{2}", r), r
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", doc["generated"])


def test_the_code_check_refuses_what_the_rules_rule_out():
    assert ss.code_problems("You decide what the team builds first and what it drops.") == []
    assert ss.code_problems(" ".join(["word"] * 21) + ".")
    assert ss.code_problems("You plan. You ship.")
    assert ss.code_problems("You plan roadmaps — and ship them.")
    assert ss.code_problems("You leverage data to decide.")
    assert ss.code_problems("You plan roadmaps")
