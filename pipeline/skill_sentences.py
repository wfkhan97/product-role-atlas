"""One plain sentence for every skill: what it means, at most 20 words, in words a student knows.

    .venv/bin/python -m pipeline.skill_sentences --ids a,b,c          # write and check these skills only (a pilot)
    .venv/bin/python -m pipeline.skill_sentences --sample 30          # a spread across kinds and sets, to read
    .venv/bin/python -m pipeline.skill_sentences --all                # every skill of the three published taxonomies
    .venv/bin/python -m pipeline.skill_sentences --publish            # web/data/skill_sentences.json from the saved answers
    .venv/bin/python -m pipeline.skill_sentences --spent              # what the saved answers cost; no call

The skills are every id that web/data/taxonomy.json (product), taxonomy_mba.json and taxonomy_tech.json hold; the
grounding is the skill's entry in pipeline/evidence.json, its name, kind and cluster, and up to four of its field
readings in pipeline/fields.json. Steps:

1. write    claude-sonnet-5-5, twelve skills per call: one sentence each
2. code     one sentence, at most 20 words, no em dash, no semicolon, none of the banned words
3. check    claude-opus-5-5 (another model), twelve per call: faithful to the entry (says nothing it does not support,
            neither narrows nor widens the skill), plain, at most 20 words; a reason when it fails
4. rewrite  once, from the checker's reason (claude-sonnet-5-5), then 2 and 3 again; a sentence that still fails is
            left out and listed in the published file

Needs ANTHROPIC_API_KEY in the environment. Every answer is saved under data/experiments/skill_sentences/ (a pipeline
cache, pushed to the caches store), keyed by the model and the request, so a rerun sends only new requests. Calls stop
at the budget (BUDGET, over every saved answer) and after the credit deadline (DEADLINE). The published file says
"reviewed": null until a person has read it; set it by hand to the date of that read.
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from pipeline import tax  # noqa: E402

OUT_DIR = os.path.join(ROOT, "data", "experiments", "skill_sentences")
PUBLISH = os.path.join(ROOT, "web", "data", "skill_sentences.json")
ENDPOINT = "https://api.anthropic.com/v1/messages"
WRITER, CHECKER = "claude-sonnet-5-5", "claude-opus-5-5"
# per million tokens (the claude-api skill's model table, cached 2026-11-03): input, output, cache read, cache write
RATES = {"claude-sonnet-5-5": (2.0, 10.0, 0.10, 2.5), "claude-opus-5-5": (4.0, 20.0, 0.20, 5.0)}
BUDGET = 8.0
# the credits end 2026-12-09 19:00 New York; no call after 18:00 New York (EST, UTC-5, in December)
DEADLINE = datetime.datetime(2026, 12, 9, 23, 0, tzinfo=datetime.timezone.utc)
PER_CALL = 12
# the ten skills the full run of 2026-12-08 left out; they alone get a second rewrite (see run)
SECOND_PASS = ["cryptography", "events_field_marketing", "exec_equity_comp", "model_risk", "re_tools", "risk_mgmt",
               "supply_chain", "technology_strategy", "trade_compliance", "transformation_programs"]
MAX_WORDS = 20
SETS = {"product": "web/data/taxonomy.json", "mba": "web/data/taxonomy_mba.json", "tech": "web/data/taxonomy_tech.json"}
BANNED = re.compile(r"\b(leverag\w*|utili[sz]\w*|robust|seamless\w*|synerg\w*|holistic\w*|empower\w*|unlock\w*|"
                    r"cutting[- ]edge|world[- ]class|best[- ]in[- ]class|in order to|stakeholder alignment|"
                    r"drive[sn]? value|value[- ]add\w*|ensures?|various|key|crucial|essential)\b", re.I)


# ---------- the skills and their grounding ----------
def skills():
    """{id: {"name", "kind", "cluster", "sets": [...]}} over the three published taxonomies, sets in SETS order."""
    out = {}
    for s, path in SETS.items():
        with open(os.path.join(ROOT, path)) as f:
            t = json.load(f)
        for sk in t["skills"]:
            e = out.setdefault(sk["id"], {"name": sk["name"], "kind": sk.get("kind"), "cluster": sk.get("cluster"), "sets": []})
            e["sets"].append(s)
    return out


def grounding(sid, sk, evidence, fields, clusters):
    """The entry the writer and the checker both read: name, kind, cluster, evidence entry, field readings."""
    ev = {k: v for k, v in (evidence.get(sid) or {}).items() if k != "shown_by" and v}
    shown_by = (evidence.get(sid) or {}).get("shown_by") or []
    reads = [(f, x.get("reads_as")) for f, x in sorted((fields.get(sid) or {}).items()) if isinstance(x, dict) and x.get("reads_as")][:4]
    kind = tax.KINDS.get(sk["kind"], {})
    lines = [f"id: {sid}", f"name: {sk['name']}", f"kind: {sk['kind']} ({kind.get('label', '')}: {kind.get('meaning', '')})",
             f"cluster: {(clusters.get(sk['cluster']) or {}).get('label', sk['cluster'])}",
             f"role sets: {', '.join(sk['sets'])}",
             "evidence entry: " + json.dumps(ev, ensure_ascii=False)]
    if shown_by:
        lines.append("shown through work in: " + ", ".join(shown_by))
    for f, r in reads:
        lines.append(f"in the {f} field it reads as: {r}")
    return "\n".join(lines)


# ---------- the prompts ----------
STYLE = f"""Rules for the sentence:
- ONE sentence, at most {MAX_WORDS} words (aim for 12 to 16), ending with a full stop. American spelling ("organize", "analyze", "program").
- No closing clause that only adds a claim of value ("so others can read it", "so the team succeeds") unless the entry says it.
- Say what a person with the skill actually does, in plain words a university student knows. Start with "You" ("You decide ...", "You write ...").
- Use a term of the field only when the skill's name itself forces it (a sentence about SQL may say "database"; one about prioritization should not say "RICE").
- Stay inside the entry: say nothing the entry does not support, and do not make the skill narrower or wider than its name and entry. For a tool, say what you do with it. For a credential, say what you hold or have done ("You have at least three years of work experience, in one job or across several."), and add what it shows only when the entry says so. Years of experience count across jobs unless the name says otherwise.
- No marketing voice, no em dashes, no semicolons, no brackets, no lists of more than three things. Never "leverage", "utilize", "robust", "ensure", "key", "various", "drive value"."""


def write_prompt(entries, fixes=None):
    head = ("You explain the skills that job postings ask for to students choosing a career. For each skill below, write "
            "what the skill means as one plain sentence.\n\n" + STYLE)
    if fixes:
        # 2026-12-08: the first full run left out 26 sentences whose rewrite ran past 20 words (a fix that adds words
        # without cutting others); the rewrite now has its own, harder ceiling. Its earlier answers stay in the cache.
        head += ("\n\nThese sentences were checked and failed. Write each one again, fixing exactly what the reviewer says. "
                 "Keep what was right. The new sentence must have at most 16 words: when the fix adds words, cut others "
                 "(drop a list item, an example or a closing clause). Count the words before you answer.")
    body = []
    for sid, g in entries:
        block = g
        if fixes and sid in fixes:
            block += f"\nfailed sentence: {fixes[sid]['sentence']}\nreviewer's reason: {fixes[sid]['reason']}"
        body.append(block)
    return head + "\n\nSkills:\n\n" + "\n\n".join(body) + '\n\nAnswer as JSON: {"items": [{"id": ..., "sentence": ...}]}, one item per skill, in the order given.'


def check_prompt(entries, sentences):
    body = "\n\n".join(f"{g}\nSENTENCE: {sentences[sid]}" for sid, g in entries)
    return f"""You review one-sentence explanations of job skills written for students. Each skill comes with its grounding entry and the sentence to check. Judge each sentence against its entry only.

A sentence passes only when all of these hold:
1. faithful: it says nothing the entry and the skill's name do not support, and it neither narrows the skill (one example given as the whole skill) nor widens it (claims more than the name and entry cover);
2. plain: a university student understands it; it uses no jargon the skill's name does not force, no marketing voice;
3. one sentence of at most {MAX_WORDS} words;
4. concrete: it says what a person with the skill does, not that the skill "matters" or "is important".

For a failing sentence give the reason in one short sentence a writer can act on (what to remove, add or change). For a passing one give reason "".

{body}

Answer as JSON: {{"items": [{{"id": ..., "pass": true|false, "faithful": true|false, "plain": true|false, "reason": "..."}}]}}, one item per skill, in the order given."""


WRITE_SCHEMA = {"type": "object", "properties": {"items": {"type": "array", "items": {"type": "object", "properties": {
    "id": {"type": "string"}, "sentence": {"type": "string"}}, "required": ["id", "sentence"], "additionalProperties": False}}},
    "required": ["items"], "additionalProperties": False}
CHECK_SCHEMA = {"type": "object", "properties": {"items": {"type": "array", "items": {"type": "object", "properties": {
    "id": {"type": "string"}, "pass": {"type": "boolean"}, "faithful": {"type": "boolean"}, "plain": {"type": "boolean"},
    "reason": {"type": "string"}}, "required": ["id", "pass", "faithful", "plain", "reason"], "additionalProperties": False}}},
    "required": ["items"], "additionalProperties": False}


# ---------- the code check ----------
def word_count(s):
    return len(s.split())


def code_problems(s):
    """What the code finds wrong with a sentence: [] when it holds."""
    out = []
    s = (s or "").strip()
    if not s:
        return ["empty"]
    if word_count(s) > MAX_WORDS:
        out.append(f"{word_count(s)} words, more than {MAX_WORDS}")
    if not s.endswith("."):
        out.append("does not end with a full stop")
    # one sentence: no sentence end before the last character (a stop followed by a space and a capital)
    if re.search(r"[.!?]\s+[A-Z]", s) or "\n" in s:
        out.append("more than one sentence")
    if "—" in s or " -- " in s:
        out.append("em dash")
    if ";" in s or "(" in s:
        out.append("semicolon or bracket")
    m = BANNED.search(s)
    if m:
        out.append(f"banned word: {m.group(0)}")
    return out


# ---------- the model call, saved ----------
def cost(model, usage):
    r = RATES[model]
    u = usage or {}
    return (u.get("input_tokens", 0) * r[0] + u.get("output_tokens", 0) * r[1]
            + u.get("cache_read_input_tokens", 0) * r[2] + u.get("cache_creation_input_tokens", 0) * r[3]) / 1e6


def spent():
    """Dollars over every saved answer of this job, pilots included."""
    total, n = 0.0, 0
    if not os.path.isdir(OUT_DIR):
        return 0.0, 0
    for f in os.listdir(OUT_DIR):
        if f.endswith(".json"):
            with open(os.path.join(OUT_DIR, f)) as fh:
                rec = json.load(fh)
            total += cost(rec["model"], rec.get("usage"))
            n += 1
    return total, n


class Caller:
    def __init__(self, key, budget=BUDGET, reserve=0.15):
        self.key, self.budget, self.reserve = key, budget, reserve
        self.base, _ = spent()
        self.new = 0.0
        self.calls = {}

    def __call__(self, stage, model, prompt, schema, effort, max_tokens=8000):
        body = {"model": model, "max_tokens": max_tokens, "messages": [{"role": "user", "content": prompt}],
                "output_config": {"effort": effort, "format": {"type": "json_schema", "schema": schema}}}
        h = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:24]
        path = os.path.join(OUT_DIR, f"{stage}_{h}.json")
        if os.path.exists(path):
            with open(path) as f:
                return json.load(f)
        now = datetime.datetime.now(datetime.timezone.utc)
        if now >= DEADLINE:
            raise SystemExit(f"refused: no model call after 2026-12-09 18:00 New York (now {now.isoformat()})")
        if self.base + self.new + self.reserve > self.budget:
            raise SystemExit(f"refused: ${self.base + self.new:.2f} spent of the ${self.budget:.2f} budget")
        if not self.key:
            raise SystemExit("no ANTHROPIC_API_KEY in the environment")
        import requests
        # one retry after a network failure or a read timeout (two runs on 2026-12-08 stopped on one)
        for attempt in (0, 1):
            try:
                r = requests.post(ENDPOINT, headers={"x-api-key": self.key, "anthropic-version": "2026-10-21", "content-type": "application/json"},
                                  json=body, timeout=300)
                break
            except requests.exceptions.RequestException:
                if attempt:
                    raise
        if r.status_code != 200:
            raise RuntimeError(f"anthropic {r.status_code}")   # never the body: it may echo the request
        msg = r.json()
        text = "".join(c.get("text", "") for c in msg.get("content", []) if c.get("type") == "text")
        try:
            answer = json.loads(text) if msg.get("stop_reason") not in ("refusal", "max_tokens") else {"items": []}
        except ValueError:
            answer = {"items": []}
        rec = {"stage": stage, "model": msg.get("model") or model, "requested": model, "at": now.isoformat(),
               "stop": msg.get("stop_reason"), "usage": msg.get("usage"), "answer": answer, "raw_text": text}
        os.makedirs(OUT_DIR, exist_ok=True)
        with open(path, "w") as f:
            json.dump(rec, f, indent=1, ensure_ascii=False)
        self.new += cost(model, msg.get("usage"))
        self.calls[model] = self.calls.get(model, 0) + 1
        return rec


# ---------- one pass over some skills ----------
def chunks(xs, n):
    return [xs[i:i + n] for i in range(0, len(xs), n)]


def run(ids, call, workers=4):
    """{id: {"sentence", "status": "kept"|"left_out", "reason", "history": [...]}} for the given ids."""
    S, ev, fl = skills(), tax.load_evidence(), tax.load_fields()
    clusters = tax.load()["clusters"]
    G = {sid: grounding(sid, S[sid], ev, fl, clusters) for sid in ids}
    result = {sid: {"history": []} for sid in ids}

    def write(batch, fixes=None, stage="write"):
        rec = call(stage, WRITER, write_prompt([(s, G[s]) for s in batch], fixes), WRITE_SCHEMA, "medium")
        # a format slip of the structured answer (a trailing "}" or NUL inside the string, a stray character on the id;
        # seen in two rewrite answers on 2026-12-08) is cleaned in code before the checks; the words are not touched
        clean = lambda t: re.sub(r"[\x00-\x1f}\s]+$", "", str(t or "")).strip()
        got = {clean(i.get("id")): clean(i.get("sentence")) for i in rec["answer"].get("items", [])}
        got = {k: v for k, v in got.items() if k in batch}
        return got

    def check(batch, sents, stage="check"):
        rec = call(stage, CHECKER, check_prompt([(s, G[s]) for s in batch], sents), CHECK_SCHEMA, "medium")
        return {i["id"]: i for i in rec["answer"].get("items", []) if i.get("id") in batch}

    def judge(batch, sents, stage):
        """Code first, then the checker on those the code passes. {id: (ok, reason)}"""
        out, to_model = {}, {}
        for s in batch:
            if s not in sents:
                out[s] = (False, "no sentence came back")
                continue
            p = code_problems(sents[s])
            if p:
                out[s] = (False, "; ".join(p))
            else:
                to_model[s] = sents[s]
        if to_model:
            got = check(sorted(to_model), to_model, stage)
            for s in to_model:
                v = got.get(s)
                if not v:
                    out[s] = (False, "the checker gave no verdict")
                else:
                    ok = bool(v["pass"] and v["faithful"] and v["plain"])
                    out[s] = (ok, v.get("reason", "") if not ok else "")
        return out

    def one(batch):
        sents = write(batch)
        verdict = judge(batch, sents, "check")
        local = {}
        for s in batch:
            ok, why = verdict[s]
            local[s] = {"history": [{"sentence": sents.get(s), "ok": ok, "reason": why}]}
        fails = [s for s in batch if not verdict[s][0]]
        if fails:
            fixes = {s: {"sentence": sents.get(s) or "(none)", "reason": verdict[s][1]} for s in fails}
            again = write(fails, fixes, "rewrite")
            v2 = judge(fails, again, "recheck")
            for s in fails:
                local[s]["history"].append({"sentence": again.get(s), "ok": v2[s][0], "reason": v2[s][1]})
        for s in batch:
            last = local[s]["history"][-1]
            local[s].update({"sentence": last["sentence"] if last["ok"] else None,
                             "status": "kept" if last["ok"] else "left_out", "reason": last["reason"]})
        return local

    with ThreadPoolExecutor(workers) as pool:
        for local in pool.map(one, chunks(sorted(ids), PER_CALL)):
            result.update(local)

    # The second rewrite (owner's word, 2026-12-08): only the skills in SECOND_PASS that the first rewrite left out get
    # one more rewrite from the last reason, checked as strictly; one that still fails stays left out.
    again_ids = [s for s in SECOND_PASS if s in result and result[s].get("status") == "left_out"]
    for batch in chunks(again_ids, PER_CALL):
        fixes = {s: {"sentence": result[s]["history"][-1]["sentence"] or "(none)", "reason": result[s]["reason"]} for s in batch}
        again = write(batch, fixes, "rewrite2")
        v3 = judge(batch, again, "recheck2")
        for s in batch:
            result[s]["history"].append({"sentence": again.get(s), "ok": v3[s][0], "reason": v3[s][1], "second_rewrite": True})
            result[s].update({"sentence": again.get(s) if v3[s][0] else None, "status": "kept" if v3[s][0] else "left_out",
                              "reason": v3[s][1], "second_rewrite": True})
    return result


def sample(n, S):
    """A spread across kinds and sets: round-robin over (kind, first set), sorted, deterministic."""
    groups = {}
    for sid in sorted(S):
        groups.setdefault((S[sid]["kind"], S[sid]["sets"][-1]), []).append(sid)
    keys, out, i = sorted(groups), [], 0
    while len(out) < n and any(groups.values()):
        g = groups[keys[i % len(keys)]]
        if g:
            out.append(g.pop(len(g) // 2))
        i += 1
    return out


# ---------- the published file ----------
def publish(result, S, date=None):
    kept = {sid: {"sentence": r["sentence"], "sets": S[sid]["sets"]} for sid, r in sorted(result.items()) if r.get("status") == "kept"}
    left = [{"id": sid, "reason": r.get("reason") or ""} for sid, r in sorted(result.items()) if r.get("status") != "kept"]
    return {
        "_about": ("What each skill of the three published taxonomies (product, mba, tech) means, in one plain sentence of "
                   "at most 20 words. Written by pipeline/skill_sentences.py: claude-sonnet-5-5 wrote each sentence from the "
                   "skill's name, kind, cluster, its entry in pipeline/evidence.json and its field readings in "
                   "pipeline/fields.json; claude-opus-5-5 checked each against that entry (faithful, plain, at most 20 words); "
                   "a failing sentence was rewritten once from the checker's reason and checked again, and one that still "
                   "failed is listed under left_out. The ten skills that run left out (listed under second_rewrite) had one "
                   "more rewrite from the last reason, checked as strictly; those that failed again stay under left_out. Model-written: \"reviewed\" is null until a person has read it, then the "
                   "date of that read. Nothing on the site reads this file yet."),
        "generated": date or datetime.date.today().isoformat(),
        "models": {"writer": WRITER, "checker": CHECKER},
        "reviewed": None,
        "skills": kept,
        "left_out": left,
        "second_rewrite": sorted(sid for sid, r in result.items() if r.get("second_rewrite")),
    }


def saved_result(ids):
    """Rebuild the result from the saved answers only (no call): a Caller that refuses to call."""
    class Offline(Caller):
        def __init__(self):
            super().__init__(None, budget=0)

        def __call__(self, stage, model, prompt, schema, effort, max_tokens=8000):
            body = {"model": model, "max_tokens": max_tokens, "messages": [{"role": "user", "content": prompt}],
                    "output_config": {"effort": effort, "format": {"type": "json_schema", "schema": schema}}}
            h = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:24]
            path = os.path.join(OUT_DIR, f"{stage}_{h}.json")
            if not os.path.exists(path):
                raise SystemExit(f"--publish: no saved answer for a {stage} call; run --all first")
            with open(path) as f:
                return json.load(f)
    return run(ids, Offline(), workers=1)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--ids")
    ap.add_argument("--sample", type=int)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--publish", action="store_true")
    ap.add_argument("--spent", action="store_true")
    ap.add_argument("--budget", type=float, default=BUDGET)
    a = ap.parse_args(argv)
    S = skills()
    if a.spent:
        d, n = spent()
        print(f"{n} saved answers, ${d:.4f}")
        return
    if a.publish:
        res = saved_result(sorted(S))
        doc = publish(res, S)
        with open(PUBLISH, "w") as f:
            f.write(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
        print(f"wrote {os.path.relpath(PUBLISH, ROOT)}: {len(doc['skills'])} sentences, {len(doc['left_out'])} left out")
        return
    ids = sorted(S) if a.all else a.ids.split(",") if a.ids else sample(a.sample, S) if a.sample else None
    if not ids:
        ap.error("--ids, --sample, --all, --publish or --spent")
    unknown = [i for i in ids if i not in S]
    if unknown:
        ap.error(f"unknown ids: {unknown}")
    call = Caller(os.environ.get("ANTHROPIC_API_KEY"), budget=a.budget)
    res = run(ids, call)
    for sid in ids:
        r = res[sid]
        tries = " -> ".join(f"[{'ok' if h['ok'] else 'FAIL: ' + h['reason']}] {h['sentence']}" for h in r["history"])
        print(f"{sid} ({S[sid]['kind']}; {','.join(S[sid]['sets'])}): {tries}")
    d, n = spent()
    print(f"\nthis run: ${call.new:.4f}, calls {call.calls}; all saved answers: {n}, ${d:.4f}")


if __name__ == "__main__":
    main()
