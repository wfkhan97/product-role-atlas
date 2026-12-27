from .common import get, strip_html, job


def fetch(company, cfg, title_ok):
    """Workable career pages (apply.workable.com/<account>): the account's public widget endpoint gives every published
    posting with its text in one answer.

    config: account ("riot" in apply.workable.com/riot). A posting open in several cities comes once per city under
    one shortcode: it is one posting here, its cities joined with "; " (pipeline/geo.py reads each).
    """
    account = cfg["account"]
    r = get(f"https://apply.workable.com/api/v1/widget/accounts/{account}?details=true", listing=True)
    r.raise_for_status()
    rows, places = {}, {}
    for j in r.json()["jobs"]:
        if not title_ok(j.get("title", "")):
            continue
        code = j["shortcode"]
        rows.setdefault(code, j)
        place = ", ".join(x for x in [j.get("city"), j.get("state"), j.get("country")] if x)
        if place and place not in places.setdefault(code, []):
            places[code].append(place)
    return [job(company, j["title"], j.get("url"), strip_html(j.get("description")),
                location="; ".join(places.get(code, [])), posted=j.get("published_on"), external_id=code,
                extra={"department": j.get("department"), "type": j.get("employment_type"),
                       "remote": j.get("telecommuting")})
            for code, j in rows.items()]
