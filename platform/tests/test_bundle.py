import gzip
import json
from pathlib import Path

from semurg.normalize import index_term, normalize, search_key
from semurg.shard import shard_of

from .conftest import tree_hash


def load(root: Path, rel: str):
    if rel.startswith(("objects/", "links/", "events/", "search/")):
        raw = (root / (rel + ".gz")).read_bytes()
        assert raw[:2] == b"\x1f\x8b"
        return json.loads(gzip.decompress(raw).decode("utf-8"))
    return json.loads((root / rel).read_text("utf-8"))


def has(d: dict, *keys):
    missing = [k for k in keys if k not in d]
    assert not missing, (missing, d)


def test_manifest(bundle):
    m = load(bundle, "manifest.json")
    has(m, "version", "generatedAt", "seed", "synthetic", "shards", "counts", "months", "forecastMonths", "crimeTypes")
    assert m["synthetic"] is True and m["shards"] == 64
    assert m["counts"]["person"] >= 5000 and m["counts"]["links"] > 0 and m["counts"]["events"] > 0
    assert all(set(c) == {"id", "label"} for c in m["crimeTypes"])


def test_admin_and_geo(bundle):
    regions = load(bundle, "admin/regions.json")
    districts = load(bundle, "admin/districts.json")
    assert len(regions) == 14
    for r in regions:
        has(r, "id", "name", "population", "center")
        mah = load(bundle, f"admin/mahallas/{r['id']}.json")
        assert mah
        for m in mah[:5]:
            has(m, "id", "districtId", "regionId", "name", "population", "center", "category")
    rids = {r["id"] for r in regions}
    assert all(d["regionId"] in rids for d in districts)
    with_mahalla = {m["districtId"] for r in regions for m in load(bundle, f"admin/mahallas/{r['id']}.json")}
    assert with_mahalla == {d["id"] for d in districts}
    gr = load(bundle, "geo/regions.geojson")
    assert {f["properties"]["id"] for f in gr["features"]} == rids
    gd = load(bundle, "geo/districts.geojson")
    assert {f["properties"]["id"] for f in gd["features"]} <= {d["id"] for d in districts}
    assert all("/" not in d["id"] for d in districts)


POINT_ONLY = {"Yangihayot tumani", "Davlatobod tumani", "Yangi Namangan tumani", "Ğozğon şahri", "Şahrisabz tumani",
              "Şahrisabz şahri", "Kökdala tumani", "Bozatov tumani", "Taxiatoş şahri", "Bandixon tumani",
              "Tuproqqalʼa tumani"}


def test_point_only_districts_are_known(bundle):
    from semurg import admin
    assert {d["name"] for d in admin.point_only_districts()} == POINT_ONLY
    gd = load(bundle, "geo/districts.geojson")
    with_poly = {f["properties"]["id"] for f in gd["features"]}
    names = {d["id"]: d["name"] for d in load(bundle, "admin/districts.json")}
    assert {names[i] for i in names if i not in with_poly} == POINT_ONLY


def test_objects_links_events_shapes(bundle):
    m = load(bundle, "manifest.json")
    seen_types = set()
    for i in range(m["shards"]):
        objs = load(bundle, f"objects/{i}.json")
        for oid, o in objs.items():
            assert shard_of(oid, m["shards"]) == i
            assert "/" not in oid and oid == o["id"] and oid.split(":", 1)[0] == o["type"]
            has(o, "id", "type", "label", "properties", "sources")
            for p in o["properties"]:
                has(p, "key", "label", "value", "provenance")
                assert p["provenance"] and all("source" in x and "recordId" in x for x in p["provenance"])
            seen_types.add(o["type"])
        for oid, links in load(bundle, f"links/{i}.json").items():
            assert shard_of(oid, m["shards"]) == i
            for lk in links:
                has(lk, "id", "from", "to", "type", "dir", "toType", "toLabel", "weight", "provenance")
                assert lk["from"] == oid
                assert lk["dir"] in ("out", "in") and lk["id"].endswith(":r") == (lk["dir"] == "in")
        for evs in load(bundle, f"events/{i}.json").values():
            assert [e["at"] for e in evs] == sorted(e["at"] for e in evs)
            for e in evs:
                has(e, "id", "objectId", "at", "kind", "title", "related", "source")
    assert {"person", "vehicle", "phone", "card", "address", "mahalla", "case", "complaint", "camera",
            "organization"} <= seen_types


def test_sources_and_er(bundle):
    src = load(bundle, "sources.json")
    assert [s["id"] for s in src] == ["aholi", "avto", "mobil", "ishlar", "murojaat", "kamera", "bank", "chegara",
                                      "mahalla"]
    for s in src:
        has(s, "id", "name", "agency", "records", "lastSync", "fields")
        assert s["records"] > 0
    er = load(bundle, "er_stats.json")
    has(er, "recordsIn", "objectsOut", "byType", "examples")
    assert er["recordsIn"] > er["objectsOut"] and len(er["examples"]) == 5
    first = er["examples"][0]
    norms = {normalize(v["rawValue"]).replace("ogli", "") for v in first["variants"]}
    assert len({v["source"] for v in first["variants"]}) >= 3 and norms


def find_hits(root: Path, query: str):
    q = index_term(query)
    p = root / "search" / f"{search_key(query)}.json.gz"
    hits = load(root, f"search/{search_key(query)}.json") if p.exists() else []
    return [h for h in hits if any(t.startswith(q) for t in h["terms"])]


def test_search_across_spellings(bundle):
    ids = [{h["id"] for h in find_hits(bundle, q)} for q in ("Şerzod Karimov", "Sherzod Karimov", "Шерзод Каримов")]
    assert ids[0] == ids[1] == ids[2] and ids[0]
    a1 = load(bundle, "objects/" + str(shard_of("case:A1")) + ".json")["case:A1"]
    assert a1["type"] == "case"
    assert any(h["id"] == "phone:998901112233" for h in find_hits(bundle, "+998 90 111-22-33"))
    assert any(h["id"] == "vehicle:01A555KA" for h in find_hits(bundle, "01 A 555 KA"))
    for h in load(bundle, "search/se.json"):
        has(h, "id", "type", "label", "terms", "sources")
        assert all(search_key(t) == "se" or t.startswith("se") for t in h["terms"])


def test_search_hits_carry_link_degree(bundle):
    from semurg import scenario_ids as ids
    hits = load(bundle, f"search/{search_key('serzod')}.json")
    assert all(isinstance(h["degree"], int) and h["degree"] >= 0 for h in hits)
    serzod = f"person:{ids.A_PINFL[0]}"
    names = [h for h in hits if h["type"] == "person" and "Karimov" in h["label"] and h["label"].startswith("Şerzod")]
    me = next(h for h in names if h["id"] == serzod)
    assert me["degree"] == len(load(bundle, f"links/{shard_of(serzod)}.json")[serzod])
    assert me["caseLinks"] >= 1
    rank = sorted(names, key=lambda h: (-h.get("caseLinks", 0), -h["degree"], h["id"]))
    assert rank[0]["id"] == serzod


def test_scenario_a_cases(bundle):
    idx = {c["id"]: c for c in load(bundle, "cases/index.json")}
    a = [idx[f"case:A{i}"] for i in (1, 2, 3)]
    assert [c["districtId"] for c in a] == ["TK-olmazor", "TK-cilonzor", "TK-yunusobod"]
    assert len({c["investigator"] for c in a}) == 3
    for c, others in zip(a, [{"case:A2", "case:A3"}, {"case:A1", "case:A3"}, {"case:A1", "case:A2"}], strict=True):
        assert set(c["linkedCaseIds"]) == others, c["id"]
    ev = {e["caseId"]: e for e in a[0]["linkEvidence"]}
    assert "phone:998901112233" in ev["case:A2"]["via"] and "vehicle:01A555KA" in ev["case:A3"]["via"]
    for c in a:
        has(c, "id", "number", "crimeType", "article", "openedAt", "status", "regionId", "districtId", "investigator",
            "persons", "linkedCaseIds", "linkEvidence")
    regional = load(bundle, "cases/regions/TK.json")
    assert {"case:A1", "case:A2", "case:A3"} <= {c["id"] for c in regional}


def test_file_budget(bundle):
    files = [p for p in bundle.rglob("*") if p.is_file()]
    assert max(p.stat().st_size for p in files) < 5_000_000
    assert not [p for p in bundle.rglob("*.json") if p.parts[-2] in ("objects", "links", "events", "search")]


def test_deterministic(bundle, tmp_path):
    from semurg import export
    export.run(tmp_path, "small", 2026)
    assert tree_hash(tmp_path) == tree_hash(bundle)


def test_product_name_is_semurg_with_breve(bundle):
    """Display text writes the product name "Semurğ"; ids, paths and the package name stay ascii "semurg"."""
    import re
    bad = re.compile(r"Semurg(?!ğ)")
    for f in sorted(bundle.rglob("*")):
        if f.is_file() and f.suffix in (".json", ".gz"):
            raw = f.read_bytes()
            text = (gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw).decode("utf-8")
            assert not bad.search(text), f
    video = Path(__file__).resolve().parents[2] / "web" / "public" / "video"
    for name in ("index.json", "faces.json", "SOURCES.md"):
        assert not bad.search((video / name).read_text("utf-8")), name
    assert "Semurğ" in json.dumps(load(bundle, "scenarios.json"), ensure_ascii=False)
