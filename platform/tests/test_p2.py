import json
from datetime import datetime, timedelta

from semurg import scenario_ids as ids
from semurg.shard import shard_of

from .test_bundle import has, load


def gz(root, rel):
    import gzip
    return json.loads(gzip.decompress((root / rel).read_bytes()).decode("utf-8"))


def obj(root, oid, shards=64):
    return load(root, f"objects/{shard_of(oid, shards)}.json").get(oid)


def test_stats_calibrated(bundle):
    nat = load(bundle, "stats/national.json")
    has(nat, "scope", "total", "byType")
    pts = nat["total"]["points"]
    assert pts[0]["month"] == "2021-01" and pts[-1]["month"] == "2026-11"
    assert sum(p["value"] for p in pts if p["month"].startswith("2025")) == 155_002
    regions = load(bundle, "admin/regions.json")
    rates = {}
    for r in regions:
        s = load(bundle, f"stats/regions/{r['id']}.json")
        y25 = sum(p["value"] for p in s["total"]["points"] if p["month"].startswith("2025"))
        rates[r["id"]] = y25 / r["population"] * 1e5
    assert abs(rates["TK"] - 942) < 25 and max(rates, key=rates.get) == "TK"
    assert len(nat["byType"]) == 11


def test_forecast_every_scope(bundle):
    m = load(bundle, "manifest.json")
    regions = load(bundle, "admin/regions.json")
    districts = load(bundle, "admin/districts.json")
    fr = load(bundle, "forecast/regions.json")
    assert len(fr) == 14 * 12
    for f in fr[:3]:
        has(f, "scope", "scopeId", "crimeType", "history", "forecast", "model", "baseline", "backtest", "changePct")
        assert [x["month"] for x in f["forecast"]] == m["forecastMonths"] and len(f["history"]) == 24
        assert all(x["lo"] <= x["value"] <= x["hi"] for x in f["forecast"])
    for r in regions:
        fd = load(bundle, f"forecast/districts/{r['id']}.json")
        assert len(fd) == 12 * sum(d["regionId"] == r["id"] for d in districts)
    n = 0
    for d in districts:
        fm = gz(bundle, f"forecast/mahallas/{d['id']}.json.gz")
        n += len({f["scopeId"] for f in fm})
        assert all(f["scope"] == "mahalla" and f["scopeId"].startswith(d["id"] + "-m") for f in fm)
    assert n == sum(len(load(bundle, f"admin/mahallas/{r['id']}.json")) for r in regions)


def test_risk_and_categories(bundle):
    risk = gz(bundle, "risk/mahallas.json.gz")
    assert [r["score"] for r in risk] == sorted((r["score"] for r in risk), reverse=True)
    cats = {r["mahallaId"]: r["category"] for r in risk}
    for r in risk[:3]:
        has(r, "mahallaId", "districtId", "regionId", "name", "category", "score", "drivers", "topCrimeType",
            "recommendations")
        assert all(x["agency"] for x in r["recommendations"])
    admin_cats = {m["id"]: m["category"] for rr in load(bundle, "admin/regions.json")
                  for m in load(bundle, f"admin/mahallas/{rr['id']}.json")}
    assert admin_cats == cats
    share_red = sum(c == "red" for c in cats.values()) / len(cats)
    assert 0.02 < share_red < 0.1


def test_scenario_ids_pinned(bundle):
    for sc, oids in ids.object_ids().items():
        for oid in oids:
            assert obj(bundle, oid) is not None, (sc, oid)
    assert obj(bundle, f"person:{ids.A_PINFL[0]}")["label"] == "Şerzod Karimov"
    sc = load(bundle, "scenarios.json")
    assert [s["id"] for s in sc] == ["A", "B", "C", "D"]
    assert {s["id"]: s["objectIds"] for s in sc} == ids.object_ids()
    random_persons = [oid for i in range(64) for oid in load(bundle, f"objects/{i}.json") if oid.startswith("person:0")]
    assert not [p for p in random_persons if p.startswith("person:000") and p[7:] not in
                {*ids.A_PINFL, *ids.B_DROPPER_PINFL, ids.B_ORGANIZER_PINFL, ids.C_OWNER_PINFL}]


def test_scenario_b(bundle):
    phones, cards = set(), set()
    for cid in ids.B_COMPLAINTS:
        links = load(bundle, f"links/{shard_of(cid)}.json")[cid]
        phones |= {lk["to"] for lk in links if lk["type"] == "mentioned_in" and lk["toType"] == "phone"}
        cards |= {lk["to"] for lk in links if lk["type"] == "mentioned_in" and lk["toType"] == "card"}
    assert phones == {f"phone:{p}" for p in ids.B_PHONES} and cards == {f"card:{c}" for c in ids.B_CARDS}
    for c in ids.B_CARDS:
        cid = f"card:{c}"
        out = {lk["to"] for lk in load(bundle, f"links/{shard_of(cid)}.json")[cid] if lk["type"] == "transferred"
               and lk["dir"] == "out"}
        assert out & {f"card:{x}" for x in ids.B_COLLECTORS}
    assert "zarar" in load(bundle, "scenarios.json")[1]["summary"]


def test_scenario_c(bundle):
    vid = ids.plate_id(ids.C_PLATE)
    assert vid in {w["objectId"] for w in load(bundle, "watchlist.json")}
    alerts = [a for a in load(bundle, "alerts.json") if a["kind"] == "watchlist_camera"]
    assert alerts and all(vid in a["objectIds"] for a in alerts)
    gen = datetime.fromisoformat(load(bundle, "manifest.json")["generatedAt"])
    evs = load(bundle, f"events/{shard_of(vid)}.json")[vid]
    recent = [e for e in evs if e["kind"] == "camera_pass" and datetime.fromisoformat(e["at"]) >= gen - timedelta(hours=24)]
    assert len(recent) >= 5 and all("geo" in e for e in recent)


def test_scenario_d(bundle):
    risk = {r["mahallaId"]: r for r in gz(bundle, "risk/mahallas.json.gz")}
    d = risk[ids.D_MAHALLA]
    assert d["category"] == "red" and d["topCrimeType"] == "street_theft" and d["districtId"] == "TK-olmazor"
    assert any(a["kind"] == "forecast_spike" and f"mahalla:{ids.D_MAHALLA}" in a["objectIds"]
               for a in load(bundle, "alerts.json"))
    assert any(c.get("mahallaId") == ids.D_MAHALLA for c in load(bundle, "causes.json"))
    fm = gz(bundle, "forecast/mahallas/TK-olmazor.json.gz")
    st = next(f for f in fm if f["scopeId"] == ids.D_MAHALLA and f["crimeType"] == "street_theft")
    recent = [h["value"] for h in st["history"][-4:]]
    assert recent == sorted(recent) and recent[-1] >= 3 * max(1, st["history"][-12]["value"])
    fc = [f["value"] for f in st["forecast"]]
    assert min(fc) > sum(recent[-3:]) / 3 and fc == sorted(fc)
    assert st["changePct"] >= 100


def test_forecast_beats_baseline_at_region_and_district(bundle):
    for rel in ["forecast/regions.json", "forecast/districts/TK.json"]:
        rows = load(bundle, rel)
        wins = sum(f["backtest"]["model"] < f["backtest"]["baseline"] for f in rows)
        assert wins / len(rows) > 0.6, rel
    tk = next(f for f in load(bundle, "forecast/regions.json") if f["scopeId"] == "TK" and f["crimeType"] == "all")
    assert tk["backtest"]["model"] < tk["backtest"]["baseline"]


def test_uzbek_text_uses_decimal_comma(bundle):
    import re
    for a in load(bundle, "alerts.json"):
        assert not re.search(r"\d\.\d", a["title"] + a["detail"]), a
    for r in gz(bundle, "risk/mahallas.json.gz")[:200]:
        for x in r["recommendations"]:
            assert not re.search(r"\d\.\d", x["text"])


def test_registers_shapes(bundle):
    for c in load(bundle, "causes.json")[:20]:
        has(c, "id", "districtId", "cause", "kind", "agency", "official", "measure", "status", "dueDate")
    for a in load(bundle, "alerts.json"):
        has(a, "id", "at", "kind", "severity", "title", "detail", "objectIds")
    assert {a["kind"] for a in load(bundle, "alerts.json")} == {"watchlist_camera", "linked_cases", "forecast_spike",
                                                               "new_complaint_match"}
    for wi in load(bundle, "watchlist.json"):
        has(wi, "objectId", "reason", "addedAt", "addedBy")
    for e in load(bundle, "audit_seed.json"):
        has(e, "id", "at", "user", "role", "action", "target")
    inc = load(bundle, "incidents/TK.json")
    assert inc and all(set(i) >= {"id", "crimeType", "at", "geo", "regionId", "districtId"} for i in inc[:20])
