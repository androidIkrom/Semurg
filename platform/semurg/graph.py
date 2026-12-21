"""Link analysis: linked-case suggestions with evidence, vehicles seen near several scenes, groups, paths."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta

import networkx as nx
import numpy as np

from .ontology import prov

NEAR_KM = 1.0
BEFORE, AFTER = timedelta(hours=4), timedelta(hours=1)


def _km(lat1, lon1, lat2, lon2):
    return np.hypot((lat2 - lat1) * 111.0, (lon2 - lon1) * 111.0 * np.cos(np.radians(lat1)))


def vehicles_near_scenes(res) -> dict[str, list[tuple[str, str, str, str]]]:
    """case id -> [(vehicle id, camera id, pass time, pass record id)] for passes near the scene around the incident."""
    cams = sorted(res.cam_passes)
    if not cams:
        return {}
    cg = np.array([res.cam_geo[c] for c in cams])
    out: dict[str, list] = defaultdict(list)
    for row in res.case_rows:
        opened = datetime.fromisoformat(row["openedAt"])
        lo, hi = (opened - BEFORE).isoformat(), (opened + AFTER).isoformat()
        if hi < res.first_pass:
            continue
        d = _km(row["geo"][0], row["geo"][1], cg[:, 0], cg[:, 1])
        for j in np.nonzero(d <= NEAR_KM)[0]:
            cid = cams[int(j)]
            for t, vid, rid in res.cam_passes[cid]:
                if lo <= t <= hi:
                    out[row["id"]].append((vid, cid, t, rid))
    return out


def link_cases(res) -> dict[str, list[dict]]:
    """Suggest links between cases that share a suspect, a phone or a vehicle (mentioned or seen near both scenes)."""
    o = res.o
    res.first_pass = min((p[0][0] for p in res.cam_passes.values() if p), default="9999")
    near = vehicles_near_scenes(res)
    by_obj: dict[str, set[str]] = defaultdict(set)
    seen_near: dict[tuple[str, str], tuple] = {}
    for row in res.case_rows:
        cid = row["id"]
        for pid, lt in row["personIds"]:
            if lt == "suspect_in":
                by_obj[pid].add(cid)
        for x in row["phones"] + row["vehicles"]:
            by_obj[x].add(cid)
    veh_cases: dict[str, set[str]] = defaultdict(set)
    for cid, hits in near.items():
        for vid, cam, t, rid in hits:
            veh_cases[vid].add(cid)
            seen_near.setdefault((vid, cid), (cam, t, rid))
    for vid, cs in veh_cases.items():
        if len(cs) >= 2:
            for cid in sorted(cs):
                cam, t, rid = seen_near[(vid, cid)]
                o.link(vid, cid, "co_located", prov("kamera", rid, "raqam", o.objects[vid]["label"], seen=t), at=t)
                o.event(cid, t, "camera_pass", f"Voqea joyi yaqinida: {o.objects[vid]['label']}", "kamera",
                        [vid, cam], geo=res.cam_geo[cam], detail=res.cam_name[cam])
                by_obj[vid].add(cid)
    evidence: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for x, cs in by_obj.items():
        if len(cs) < 2 or len(cs) > 12:  # an object in very many cases is not specific evidence
            continue
        for a in cs:
            for b in cs:
                if a != b:
                    evidence[a][b].append(x)
    out: dict[str, list[dict]] = {}
    for a, m in evidence.items():
        rows = []
        for b, via in m.items():
            via = sorted(set(via))
            reasons = []
            for x in via:
                t = o.objects[x]["type"] if x in o.objects else x.split(":", 1)[0]
                lbl = o.objects[x]["label"] if x in o.objects else x
                if t == "person":
                    reasons.append(f"umumiy gumonlanuvçi {lbl}")
                elif t == "phone":
                    reasons.append(f"ikkala işda bir telefon {lbl}")
                elif t == "vehicle":
                    near_both = (x, a) in seen_near and (x, b) in seen_near
                    reasons.append(f"avtomobil {lbl} ikkala voqea joyi yaqinida kamerada qayd etilgan" if near_both
                                   else f"ikkala işda avtomobil {lbl}")
            rows.append({"caseId": b, "via": via, "reason": _cap("; ".join(reasons))})
        rows.sort(key=lambda r: (-len(r["via"]), r["caseId"]))
        out[a] = rows[:8]
    return out


def _cap(s: str) -> str:
    return s[:1].upper() + s[1:]


def build_graph(links) -> nx.Graph:
    g = nx.Graph()
    for lk in links:
        g.add_edge(lk["from"], lk["to"])
    return g


def shortest_path(g: nx.Graph, a: str, b: str, max_len: int = 4) -> list[str]:
    try:
        p = nx.shortest_path(g, a, b)
    except (nx.NetworkXNoPath, nx.NodeNotFound):
        return []
    return p if len(p) - 1 <= max_len else []
