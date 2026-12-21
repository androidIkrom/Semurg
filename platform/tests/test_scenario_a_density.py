"""Scenario A must link only its own three cases at full-scale traffic density.

A full export is too heavy for a test, but the leak it guards against comes from the world alone: ordinary vehicles
that pass ANPR cameras near an A scene inside its time window and also near some other case scene. This builds the
full-scale world (about 20 s, 400 MB) and runs the same co-location rule as `graph.link_cases`.
"""

from collections import defaultdict
from types import SimpleNamespace

from semurg import world
from semurg.graph import vehicles_near_scenes

A = {"case:A1", "case:A2", "case:A3"}


def co_located_cases(w) -> dict[str, set[str]]:
    cam_passes = defaultdict(list)
    for cid, plate, at in w.passes:
        cam_passes[cid].append((at.isoformat(), plate, ""))
    res = SimpleNamespace(
        cam_passes=cam_passes, cam_geo={c.id: c.geo for c in w.cameras},
        case_rows=[{"id": c.id, "openedAt": c.opened.isoformat(), "geo": c.geo} for c in w.cases],
        first_pass=min(p[2] for p in w.passes).isoformat())
    by_vehicle: dict[str, set[str]] = defaultdict(set)
    for case_id, hits in vehicles_near_scenes(res).items():
        for plate, *_ in hits:
            by_vehicle[plate].add(case_id)
    return by_vehicle


def test_scenario_a_links_only_itself_at_full_density():
    w = world.build(2026, "full")
    by_vehicle = co_located_cases(w)
    leaks = {p: sorted(cs) for p, cs in by_vehicle.items() if len(cs) >= 2 and cs & A and cs - A}
    assert leaks == {}
    assert by_vehicle[w.scenario["A"]["plate"]] == A
