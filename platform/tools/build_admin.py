"""Build committed admin reference data from geoBoundaries UZB ADM1/ADM2 (run once, needs shapely).

Usage: python tools/build_admin.py <dir with adm1.geojson and adm2.geojson>
Downloads (simplified geometry):
  https://www.geoboundaries.org/api/current/gbOpen/UZB/ADM2/  (OCHA ROCCA 2020, CC BY 3.0 IGO)
  https://www.geoboundaries.org/api/current/gbOpen/UZB/ADM1/  (used only to assign districts to regions, not shipped)
Writes semurg/data/admin.json, semurg/data/districts.geojson, semurg/data/regions.geojson.
Region polygons are the union of their districts, so only ADM2 (CC BY 3.0 IGO) geometry is shipped.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from shapely.geometry import MultiPoint, Point, mapping, shape
from shapely.ops import unary_union, voronoi_diagram

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from semurg.admin_ref import (  # noqa: E402
    ADM1_TO_REGION,
    CITY_POPULATION,
    DISTRICT_NAMES,
    MISSING_DISTRICTS,
    REGION_OVERRIDE,
    REGIONS,
)
from semurg.normalize import normalize  # noqa: E402
from semurg.shard import fnv1a32  # noqa: E402

DATA = Path(__file__).resolve().parents[1] / "semurg" / "data"


def rnd(geom, nd=4):
    def r(c):
        if isinstance(c, (list, tuple)) and c and isinstance(c[0], (int, float)):
            return [round(c[0], nd), round(c[1], nd)]
        return [r(x) for x in c]

    g = mapping(geom)
    return {"type": g["type"], "coordinates": r(g["coordinates"])}


def district_id(rid: str, name: str) -> str:
    base, _, kind = name.rpartition(" ")
    return f"{rid}-{normalize(base)}" + ("-sh" if kind == "şahri" else "")


def rural_weight(d: dict) -> float:
    """Rural share: about equal per district, desert-size districts get less, plus fixed noise from the name."""
    a = d["area"]
    w = 0.8 if a == 0 else (1.0 if a < 0.3 else max((0.3 / a) ** 0.6, 0.3))
    return w * (0.8 + 0.4 * (fnv1a32(d["name"]) % 1000) / 1000)


def main(raw: Path) -> None:
    adm1 = json.loads((raw / "adm1.geojson").read_text("utf-8"))["features"]
    adm2 = json.loads((raw / "adm2.geojson").read_text("utf-8"))["features"]
    regions = [(ADM1_TO_REGION[f["properties"]["shapeName"]], shape(f["geometry"])) for f in adm1]

    districts = []
    used_ids = set()
    for f in adm2:
        gb = f["properties"]["shapeName"]
        geom = shape(f["geometry"]).buffer(0)
        rid = REGION_OVERRIDE.get(gb) or max(regions, key=lambda r: r[1].intersection(geom).area)[0]
        key = (rid, gb)
        if key not in DISTRICT_NAMES:
            raise SystemExit(f"no Uzbek name for {key}")
        name = DISTRICT_NAMES[key]
        did = district_id(rid, name)
        assert did not in used_ids, did
        used_ids.add(did)
        c = geom.representative_point()
        districts.append({"id": did, "regionId": rid, "name": name, "gbName": gb, "geom": geom,
                          "center": [round(c.y, 4), round(c.x, 4)], "area": geom.area})
    # districts missing from the 2020 ADM2 set: where ADM2 leaves a hole inside the region (ADM1), the hole becomes
    # their polygon (split between them by nearest center); districts that ADM2 folded into a neighbour stay points
    covered = unary_union([d["geom"] for d in districts]).buffer(0.003)
    region_geom = dict(regions)
    holes: dict[str, list] = {}
    for rid in {m[0] for m in MISSING_DISTRICTS}:
        g = region_geom[rid].buffer(0).difference(covered)
        holes[rid] = [x for x in getattr(g, "geoms", [g]) if x.area > 0.02]
    for rid, name, lat, lon in MISSING_DISTRICTS:
        did = district_id(rid, name)
        assert did not in used_ids, did
        used_ids.add(did)
        geom = None
        mine = [h for h in holes.get(rid, []) if h.distance(Point(lon, lat)) < 0.15]
        if mine:
            rivals = [(m[3], m[2]) for m in MISSING_DISTRICTS if m[0] == rid and m[1] != name
                      and any(h.distance(Point(m[3], m[2])) < 0.15 for h in mine)]
            geom = unary_union(mine)
            if rivals:
                cells = voronoi_diagram(MultiPoint([(lon, lat), *rivals]), envelope=geom.envelope.buffer(1))
                cell = next(c for c in cells.geoms if c.contains(Point(lon, lat)))
                geom = geom.intersection(cell)
            geom = geom.buffer(0.004).intersection(region_geom[rid].buffer(0)).buffer(0)
        c = geom.representative_point() if geom is not None else None
        districts.append({"id": did, "regionId": rid, "name": name, "gbName": None, "geom": geom,
                          "center": [round(c.y, 4), round(c.x, 4)] if c else [lat, lon],
                          "area": geom.area if geom is not None else 0.0, "filled": geom is not None})

    # populations: known city sizes, the rest of the region split over rural districts by sqrt(area) with a floor
    for rid, _, rpop in REGIONS:
        ds = [d for d in districts if d["regionId"] == rid]
        fixed = {d["id"]: CITY_POPULATION[d["name"]] for d in ds if d["name"] in CITY_POPULATION}
        rest = [d for d in ds if d["id"] not in fixed]
        left = rpop - sum(fixed.values())
        assert left >= 0 and (left > 0 or not rest), rid
        w = {d["id"]: rural_weight(d) for d in rest}
        tot = sum(w.values()) or 1.0
        for d in ds:
            d["population"] = fixed.get(d["id"]) or int(round(left * w[d["id"]] / tot, -2))

    region_rows, region_feats = [], []
    for rid, rname, _ in REGIONS:
        ds = [d for d in districts if d["regionId"] == rid]
        geom = unary_union([d["geom"].buffer(0.002) for d in ds if d["geom"] is not None]).buffer(-0.002)
        geom = geom.simplify(0.01, preserve_topology=True)
        c = geom.representative_point()
        center = [round(c.y, 4), round(c.x, 4)]
        if rid == "TK":
            center = [41.3111, 69.2797]
        region_rows.append({"id": rid, "name": rname, "population": sum(d["population"] for d in ds), "center": center})
        region_feats.append({"type": "Feature", "properties": {"id": rid, "name": rname}, "geometry": rnd(geom, 3)})

    district_rows, district_feats = [], []
    for d in sorted(districts, key=lambda d: (d["regionId"], d["id"])):
        district_rows.append({"id": d["id"], "regionId": d["regionId"], "name": d["name"],
                              "population": d["population"], "center": d["center"], "gbName": d["gbName"],
                              "polygon": "adm2" if d["gbName"] else ("adm1-hole" if d.get("filled") else None)})
        if d["geom"] is not None:
            g = d["geom"].simplify(0.003, preserve_topology=True)
            district_feats.append({"type": "Feature", "properties": {"id": d["id"], "name": d["name"]},
                                   "geometry": rnd(g)})

    DATA.mkdir(parents=True, exist_ok=True)
    dump = {"ensure_ascii": False, "separators": (",", ":")}
    (DATA / "admin.json").write_text(json.dumps({"regions": region_rows, "districts": district_rows},
                                                ensure_ascii=False, indent=1), "utf-8")
    for fname, feats in (("regions.geojson", region_feats), ("districts.geojson", district_feats)):
        (DATA / fname).write_text(json.dumps({"type": "FeatureCollection", "features": feats}, **dump), "utf-8")
    print("filled from holes:", [d["name"] for d in districts if d.get("filled")])
    print("point only:", [d["name"] for d in districts if d["geom"] is None])
    print(len(region_rows), "regions", len(district_rows), "districts",
          sum(r["population"] for r in region_rows), "people")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
