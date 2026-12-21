"""Static bundle exporter: python -m semurg.export --out <dir> [--scale full|small] [--seed 2026]

Writes the files listed in contracts/contract.ts. Output is byte-identical for the same seed and scale.
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import shutil
import sys
import time
from collections import defaultdict
from pathlib import Path

from . import admin, forecast, graph, registry, risk, stats, world
from .activity import CRIME_LABEL, CRIME_TYPES
from .normalize import index_term, key_of_term
from .ontology import prop_dict, prov_dict, source_list
from .resolve import Resolver, source_info
from .shard import shard_of

MONTHS = {"first": "2021-01", "last": "2026-11"}
FORECAST_MONTHS = ["2026-12", "2027-01", "2027-02"]


def dump(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def dump_gz(path: Path, data) -> None:
    """Deterministic gzip: no file name, mtime 0, level 6."""
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    buf = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=buf, compresslevel=6, mtime=0) as gz:
        gz.write(raw)
    path.write_bytes(buf.getvalue())


def by_shard(ids, shards: int) -> list[list[str]]:
    out: list[list[str]] = [[] for _ in range(shards)]
    for oid in ids:
        out[shard_of(oid, shards)].append(oid)
    return out


def object_out(o: dict) -> dict:
    out = {"id": o["id"], "type": o["type"], "label": o["label"]}
    if o.get("subtitle"):
        out["subtitle"] = o["subtitle"]
    out["properties"] = [prop_dict(k, cur) for k, cur in o["props"].items()]
    out["sources"] = source_list(o["sources"])
    seen, merged = set(), []
    for k in o["mergedFrom"]:
        if k not in seen:
            seen.add(k)
            merged.append({"source": k[0], "recordId": k[1]})
    if len(merged) > 1:
        out["mergedFrom"] = merged[:25]
    if o.get("geo") is not None:
        out["geo"] = [float(o["geo"][0]), float(o["geo"][1])]
    for k in ("regionId", "districtId", "mahallaId", "risk"):
        if o.get(k) is not None:
            out[k] = o[k]
    return out


def link_index(onto) -> tuple[dict[str, list[tuple]], int]:
    """Adjacency: object id -> [(link key, dir)], with link ids numbered in insertion order (only both ends present)."""
    objs = onto.objects
    adj: dict[str, list[tuple]] = defaultdict(list)
    n = 0
    for k in onto.links:
        a, b, _ = k
        if a not in objs or b not in objs:
            continue
        n += 1
        adj[a].append((k, "out", n))
        adj[b].append((k, "in", n))
    return adj, n


def link_entries(onto, refs: list[tuple]) -> list[dict]:
    objs = onto.objects
    out = []
    for k, d, n in refs:
        weight, first, last, pv = onto.links[k]
        a, b, t = k
        src, dst = (a, b) if d == "out" else (b, a)
        e = {"id": f"L{n}" + (":r" if d == "in" else ""), "from": src, "to": dst, "type": t, "dir": d,
             "toType": objs[dst]["type"], "toLabel": objs[dst]["label"], "weight": weight}
        if first:
            e["firstSeen"] = first
            e["lastSeen"] = last
        e["provenance"] = [prov_dict(pv)]
        out.append(e)
    return out


def search_terms(o: dict) -> list[str]:
    t, p = o["type"], o["props"]
    vals: list[str] = []
    if t == "person":
        label = o["label"]
        parts = label.split()
        vals = [label, " ".join(reversed(parts)), *parts]
        for k in ("pinfl", "passport"):
            if k in p:
                vals.append(p[k][1] or p[k][0])
    elif t in ("phone", "card"):
        vals = [p["number"][1]]
    elif t == "vehicle":
        vals = [o["label"]]
    elif t in ("case", "complaint"):
        vals = [p["number"][0]]
    elif t in ("mahalla", "organization", "camera"):
        vals = [o["label"], *o["label"].split()]
    terms, seen = [], set()
    for v in vals:
        x = index_term(v)
        if len(x) >= 2 and x not in seen and x not in ("mfy",):
            seen.add(x)
            terms.append(x)
    return terms


def er_stats(res: Resolver, onto) -> dict:
    out_counts: dict[str, int] = defaultdict(int)
    for o in onto.objects.values():
        out_counts[o["type"]] += 1
    by_type = [{"type": t, "recordsIn": onto.records_in[t], "objectsOut": out_counts[t]}
               for t in ("person", "address", "vehicle", "phone", "card", "case", "complaint", "camera", "mahalla",
                         "organization") if onto.records_in.get(t)]
    # examples: scenario persons first, then the persons with the most different spellings
    prefer = [p for p in res.w.scenario["A"]["persons"]]
    ids = [f"person:{p.pinfl}" for p in prefer]

    def variety(oid):
        return len({v for _, v in onto.variants[oid]})
    rest = sorted((k for k in onto.variants if k not in ids and k.startswith("person:0")),
                  key=lambda k: (-variety(k), k))
    examples = []
    for oid in ids[:3] + rest[:2]:
        seen, vs = set(), []
        for s, v in onto.variants[oid]:
            if (s, v) not in seen:
                seen.add((s, v))
                vs.append({"source": s, "rawValue": v})
        examples.append({"objectId": oid, "variants": vs[:10]})
    return {"recordsIn": sum(b["recordsIn"] for b in by_type), "objectsOut": sum(b["objectsOut"] for b in by_type),
            "byType": by_type, "examples": examples}


def case_summaries(res: Resolver, linked: dict[str, list[dict]]) -> list[dict]:
    rows = []
    for r in sorted(res.case_rows, key=lambda r: (r["openedAt"], r["id"]), reverse=True):
        ev = linked.get(r["id"], [])
        s = {"id": r["id"], "number": r["number"], "crimeType": r["crimeType"], "article": r["article"],
             "openedAt": r["openedAt"], "status": r["status"], "regionId": r["regionId"], "districtId": r["districtId"],
             "mahallaId": r["mahallaId"], "investigator": r["investigator"], "persons": r["persons"]}
        if r["damageSoum"]:
            s["damageSoum"] = r["damageSoum"]
        s["linkedCaseIds"] = [e["caseId"] for e in ev]
        s["linkEvidence"] = ev
        rows.append(s)
    return rows


def recent_cut(gen_at: str) -> str:
    from datetime import datetime, timedelta
    return (datetime.fromisoformat(gen_at) - timedelta(days=90)).isoformat()


def run(out: Path, scale: str, seed: int) -> dict:
    t0 = time.time()
    w = world.build(seed, scale)
    res = Resolver(w)
    res.extra_interest = {x["objectId"] for x in registry.watchlist(w)}
    onto = res.run()
    linked = graph.link_cases(res)
    res.cam_passes = None
    res.finish()
    agg = stats.build(w)
    fc = forecast.run(agg, FORECAST_MONTHS)
    risks = risk.compute(w, agg, fc)
    by_mid = {r["mahallaId"]: r for r in risks}
    for m in w.mahallas:
        r = by_mid[m.id]
        m.category = r["category"]
        onto.objects[f"mahalla:{m.id}"]["risk"] = {"score": r["score"], "reasons": risk.reasons(r)}
    shards = 64 if scale == "small" else 128
    if out.exists():
        for sub in ("objects", "links", "events", "search", "admin", "geo", "cases", "incidents", "stats", "forecast",
                    "risk"):
            shutil.rmtree(out / sub, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    gen_at = world.NOW.isoformat()

    # admin and geo
    dump(out / "admin/regions.json", admin.regions())
    dump(out / "admin/districts.json", admin.districts())
    by_region: dict[str, list[dict]] = defaultdict(list)
    for m in w.mahallas:
        by_region[m.regionId].append({"id": m.id, "districtId": m.districtId, "regionId": m.regionId, "name": m.name,
                                      "population": m.population, "center": list(m.center), "category": m.category})
    for rid, rows in sorted(by_region.items()):
        dump(out / f"admin/mahallas/{rid}.json", rows)
    dump(out / "geo/regions.geojson", admin.geojson("regions"))
    dump(out / "geo/districts.geojson", admin.geojson("districts"))

    # objects, links, events: written shard by shard so only one serialized shard is in memory
    for i, ids in enumerate(by_shard(onto.objects, shards)):
        dump_gz(out / f"objects/{i}.json.gz", {oid: object_out(onto.objects[oid]) for oid in ids})
    adj, n_links = link_index(onto)
    for i, ids in enumerate(by_shard(sorted(adj), shards)):
        dump_gz(out / f"links/{i}.json.gz", {oid: link_entries(onto, adj[oid]) for oid in ids})
    degree = {oid: len(refs) for oid, refs in adj.items()}  # = length of the object's list in links/<shard>
    case_links = {oid: n for oid, refs in adj.items()
                  if (n := sum((k[1] if d == "out" else k[0]).startswith(("case:", "complaint:")) for k, d, _ in refs))}
    del adj
    n_events = 0
    ev_ids = [oid for oid in sorted(onto.events) if oid in onto.objects]
    for i, ids in enumerate(by_shard(ev_ids, shards)):
        dump_gz(out / f"events/{i}.json.gz", {oid: onto.materialize(oid, onto.events[oid]) for oid in ids})
        n_events += sum(len(onto.events[oid]) for oid in ids)

    # search
    buckets: dict[str, list[tuple]] = defaultdict(list)
    for oid, o in onto.objects.items():
        if o["type"] == "address":
            continue
        terms = search_terms(o)
        by_key: dict[str, list[str]] = defaultdict(list)
        for t in terms:
            by_key[key_of_term(t)].append(t)
        for k, ts in by_key.items():
            buckets[k].append((ts[0], oid, ts))
    for k in sorted(buckets):
        hits = []
        for _, oid, ts in sorted(buckets[k]):
            o = onto.objects[oid]
            hit = {"id": oid, "type": o["type"], "label": o["label"]}
            if o.get("subtitle"):
                hit["subtitle"] = o["subtitle"]
            hit["terms"] = ts
            hit["sources"] = source_list(o["sources"])
            hit["degree"] = degree.get(oid, 0)
            if oid in case_links:
                hit["caseLinks"] = case_links[oid]
            hits.append(hit)
        dump_gz(out / f"search/{k}.json.gz", hits)
    del buckets, degree, case_links

    # sources, entity resolution, cases
    dump(out / "sources.json", source_info(res, gen_at))
    dump(out / "er_stats.json", er_stats(res, onto))
    cases = case_summaries(res, linked)
    scen = set(w.scenario["A"]["cases"])
    cut = recent_cut(gen_at)
    dump(out / "cases/index.json", [c for c in cases if c["openedAt"] >= cut or c["linkedCaseIds"] or c["id"] in scen])
    per_region: dict[str, list[dict]] = defaultdict(list)
    for c in cases:
        per_region[c["regionId"]].append(c)
    for rid in sorted(per_region):
        dump(out / f"cases/regions/{rid}.json", per_region[rid])

    # P2: incidents, aggregates, forecast, risk, registers
    inc: dict[str, list[dict]] = defaultdict(list)
    for r in sorted(res.case_rows, key=lambda r: (r["openedAt"], r["id"])):
        inc[r["regionId"]].append({"id": "incident:" + r["id"].split(":", 1)[1], "caseId": r["id"],
                                   "crimeType": r["crimeType"], "at": r["openedAt"], "geo": [float(x) for x in r["geo"]],
                                   "regionId": r["regionId"], "districtId": r["districtId"], "mahallaId": r["mahallaId"]})
    for rid in sorted(inc):
        dump(out / f"incidents/{rid}.json", inc[rid])
    dcube, rcube = stats.by_level(agg)
    dump(out / "stats/national.json", stats.series_set("UZ", rcube.sum(axis=0), agg.months, CRIME_LABEL))
    for i, rid in enumerate(agg.region_ids):
        dump(out / f"stats/regions/{rid}.json", stats.series_set(rid, rcube[i], agg.months, CRIME_LABEL))
    dump(out / "forecast/regions.json", fc.regions)
    for rid, rows in sorted(fc.districts.items()):
        dump(out / f"forecast/districts/{rid}.json", rows)
    for did in fc.mahalla_districts:
        dump_gz(out / f"forecast/mahallas/{did}.json.gz", fc.mahalla_rows(did))
    dump_gz(out / "risk/mahallas.json.gz", [{k: v for k, v in r.items() if not k.startswith("_")} for r in risks])
    dump(out / "causes.json", registry.causes(w, risks, res.case_rows, risk.AGENCY))
    dump(out / "alerts.json", registry.alerts(w, onto, risks, cases, res.cam_name))
    dump(out / "watchlist.json", registry.watchlist(w))
    dump(out / "scenarios.json", registry.scenarios(w))
    dump(out / "audit_seed.json", registry.audit_seed(w))

    counts: dict[str, int] = defaultdict(int)
    for o in onto.objects.values():
        counts[o["type"]] += 1
    manifest = {"version": "1", "generatedAt": gen_at, "seed": seed, "synthetic": True, "shards": shards,
                "counts": {**dict(sorted(counts.items())), "links": n_links, "events": n_events},
                "months": MONTHS, "forecastMonths": FORECAST_MONTHS,
                "crimeTypes": [{"id": c[0], "label": c[1]} for c in CRIME_TYPES]}
    dump(out / "manifest.json", manifest)
    return {"seconds": round(time.time() - t0, 1), "objects": len(onto.objects), "links": n_links,
            "events": n_events, "er": dict(res.truth_hits), "unresolved": res.unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="python -m semurg.export", description=__doc__.splitlines()[0])
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--scale", choices=["full", "small"], default="full")
    ap.add_argument("--seed", type=int, default=2026)
    a = ap.parse_args(argv)
    info = run(a.out, a.scale, a.seed)
    files = [p for p in a.out.rglob("*") if p.is_file()]
    size = sum(p.stat().st_size for p in files)
    big = max(files, key=lambda p: p.stat().st_size)
    print(f"semurg export: scale={a.scale} seed={a.seed} files={len(files)} size={size / 1e6:.1f} MB "
          f"largest={big.relative_to(a.out).as_posix()} {big.stat().st_size / 1e6:.2f} MB "
          f"objects={info['objects']} links={info['links']} events={info['events']} in {info['seconds']} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
