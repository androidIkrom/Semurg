"""Demo scenarios A-D planted into the synthetic world with fixed ids (docs/product/semurg-spec.md)."""

from __future__ import annotations

import math
from datetime import date, datetime, timedelta

from . import scenario_ids as ids
from .activity import CRIME_ARTICLE, investigator_name
from .rng import stream
from .world import NOW, TZ, Case, Person, World

A_PEOPLE = [("Şerzod", "Karimov", "TK-olmazor"), ("Ötkir", "Yöldoşev", "TK-olmazor"),
            ("Ğayrat", "Ergaşev", "TK-cilonzor"), ("Maʼruf", "Çoriyev", "TK-yunusobod"),
            ("Jasur", "Qodirov", "TK-uctepa")]
A_CASES = [("case:A1", "TK-olmazor", datetime(2026, 11, 24, 21, 40, tzinfo=TZ)),
           ("case:A2", "TK-cilonzor", datetime(2026, 12, 3, 22, 15, tzinfo=TZ)),
           ("case:A3", "TK-yunusobod", datetime(2026, 12, 12, 20, 50, tzinfo=TZ))]
B_DROPPERS = [("Bahodir", "Toşmatov"), ("Sanjar", "Usmonov"), ("Elyor", "Haydarov")]
B_ORGANIZER = ("Alişer", "Nazarov")
C_PLATE = ids.C_PLATE
D_DISTRICT = "TK-olmazor"


def _pin(p: Person, pinfl: str) -> Person:
    p.pinfl = pinfl
    return p


def _involved(w: World) -> set[int]:
    """Persons already in background cases or complaints: scenario actors must not inherit their history."""
    out = {id(p) for c in w.cases for p in (*c.suspects, *c.victims, *c.witnesses)}
    out |= {id(c["person"]) for c in w.complaints}
    return out


def _pick_person(w: World, district: str, female: bool, taken: set[int]) -> Person:
    for p in w.persons:
        if p.mahalla.districtId == district and p.female == female and id(p) not in taken \
                and 22 <= (NOW.date() - p.birth).days // 365 <= 45:
            taken.add(id(p))
            return p
    for p in w.persons:  # small scale fallback: anyone in Tashkent city
        if p.mahalla.regionId == "TK" and p.female == female and id(p) not in taken:
            taken.add(id(p))
            return p
    raise RuntimeError("no person for scenario in " + district)


def _ensure_phone(w: World, p: Person, num: str, operator: str) -> str:
    if num not in w.phone_owner:
        w.phone_owner[num] = p
        w.phone_operator[num] = operator
        if p is not None:
            p.phones.insert(0, num)
    return num


def _nearest_camera(w: World, district: str, geo: tuple[float, float]):
    cams = [c for c in w.cameras if c.district["id"] == district] or [c for c in w.cameras
                                                                      if c.district["regionId"] == "TK"]
    return min(cams, key=lambda c: (c.geo[0] - geo[0]) ** 2 + (c.geo[1] - geo[1]) ** 2)


def _clear_scene_passes(w: World, cases: list[Case], keep_plate: str, km: float = 1.5, hours: int = 6) -> None:
    """Move background ANPR passes at cameras near the scenario scenes, inside the scene's time window, two days back.
    Link analysis flags a vehicle seen near two scenes; at full density ordinary traffic near a scenario scene would
    otherwise link the scenario case to unrelated background cases."""
    near: dict[str, list[datetime]] = {}
    for cam in w.cameras:
        for c in cases:
            dy = (cam.geo[0] - c.geo[0]) * 111.0
            dx = (cam.geo[1] - c.geo[1]) * 111.0 * math.cos(math.radians(c.geo[0]))
            if math.hypot(dx, dy) <= km:
                near.setdefault(cam.id, []).append(c.opened)
    span = timedelta(hours=hours)
    for k, (cid, plate, t) in enumerate(w.passes):
        if plate != keep_plate and any(abs(t - at) <= span for at in near.get(cid, ())):
            w.passes[k] = (cid, plate, t - timedelta(days=2))


def plant(w: World) -> None:
    rng = stream(w.seed, "scenarios")
    taken: set[int] = _involved(w)
    dist = {d["id"]: d for d in w.districts}
    mah_by_d: dict[str, list] = {}
    for m in w.mahallas:
        mah_by_d.setdefault(m.districtId, []).append(m)

    # ---- A: one group, three districts ----
    group: list[Person] = []
    for i, (first, last, d) in enumerate(A_PEOPLE):
        p = _pin(_pick_person(w, d, False, taken), ids.A_PINFL[i])
        p.first, p.last = first, last
        p.birth = date(1990 + i * 2, 3 + i, 10 + i)
        group.append(p)
    shared_phone = _ensure_phone(w, group[0], ids.A_PHONE_SHARED, "Beeline")
    for p, num in zip(group[1:], ids.A_PHONES_OTHER, strict=True):
        _ensure_phone(w, p, num, "Ucell")
    car_plate = ids.A_PLATE
    if car_plate not in w.vehicles:
        w.vehicles[car_plate] = {"owner": group[2], "brand": "Chevrolet", "model": "Gentra", "color": "oq", "year": 2021}
        group[2].vehicles.insert(0, car_plate)
    cases = []
    for (cid, d, at), sus in zip(A_CASES, [[group[0], group[1]], [group[2], group[3]], [group[4]]], strict=True):
        m = mah_by_d[d][1]
        cam = _nearest_camera(w, d, m.center)
        geo = (round(cam.geo[0] + 0.0018, 5), round(cam.geo[1] - 0.0012, 5))
        c = Case(id=cid, number=f"TK-{at.year}-9{cid[-1]}{int(rng.integers(100, 999))}", crime="theft",
                 article=CRIME_ARTICLE["theft"], opened=at + timedelta(hours=1, minutes=20), status="open",
                 district=dist[d], mahalla=m, geo=geo, investigator=investigator_name(rng), suspects=list(sus),
                 victims=[_pick_person(w, d, bool(rng.random() < 0.5), taken)], witnesses=[],
                 damage=int(rng.integers(18, 60)) * 1_000_000,
                 summary="Turar joydan qimmatbaho buyumlar öğirlangan; guvohlar oq rangli Gentra avtomobilini körgan.")
        if cid in ("case:A1", "case:A2"):
            c.phones.append(shared_phone)
        cases.append(c)
        for dt in (-25, -8, 12, 31):
            w.passes.append((cam.id, car_plate, at + timedelta(minutes=dt)))
    # keep background cases away from the scenario scenes, so their evidence stays the scenario's own
    for bc in w.cases:
        for c in cases:
            near = abs(bc.geo[0] - c.geo[0]) < 0.02 and abs(bc.geo[1] - c.geo[1]) < 0.025
            if near and abs((bc.opened - c.opened).total_seconds()) < 12 * 3600:
                bc.opened -= timedelta(days=3)
    _clear_scene_passes(w, cases, car_plate)
    w.cases.extend(cases)
    for i, a in enumerate(group):
        for b in group[i + 1:]:
            for _ in range(3 + i):
                t = NOW - timedelta(days=int(rng.integers(1, 55)), minutes=int(rng.integers(0, 1440)))
                w.calls.append((a.phones[0], b.phones[0], t, int(rng.integers(20, 400))))
    w.scenario["A"] = {"cases": [c.id for c in cases], "persons": group, "phone": shared_phone, "plate": car_plate}

    # ---- B: cyber fraud network ----
    droppers = []
    for (first, last), pin in zip(B_DROPPERS, ids.B_DROPPER_PINFL, strict=True):
        p = _pin(_pick_person(w, "TK-sergeli", False, taken), pin)
        p.first, p.last = first, last
        droppers.append(p)
    org = _pin(_pick_person(w, "TK-yasnobod", False, taken), ids.B_ORGANIZER_PINFL)
    org.first, org.last = B_ORGANIZER
    bp = ids.B_PHONES
    phones = [_ensure_phone(w, droppers[0], bp[0], "Uzmobile"), _ensure_phone(w, droppers[0], bp[1], "Uzmobile"),
              _ensure_phone(w, None, bp[2], "Mobiuz"), _ensure_phone(w, None, bp[3], "Mobiuz"),
              _ensure_phone(w, None, bp[4], "Humans")]
    cards = []
    for p, num in zip(droppers, ids.B_CARDS, strict=True):
        w.cards[num], w.card_bank[num] = p, "Anorbank"
        p.cards.insert(0, num)
        cards.append(num)
    collectors = []
    for num in ids.B_COLLECTORS:
        w.cards[num], w.card_bank[num] = org, "Kapitalbank"
        org.cards.insert(0, num)
        collectors.append(num)
    from .activity import complaint_text
    victims = [p for p in w.persons if id(p) not in taken and p.cards and p.phones]
    step = max(1, len(victims) // 40)
    victims = victims[::step][:40]
    total = 0
    for i, v in enumerate(victims):
        ph, cd = phones[i % 5], cards[i % 3]
        amount = int(rng.integers(2, 40)) * 500_000
        total += amount
        at = NOW - timedelta(days=int(rng.integers(3, 80)), minutes=int(rng.integers(0, 1440)))
        text, lang = complaint_text(rng, ph, cd, v.phones[0], amount, True)
        w.complaints.append({"id": f"complaint:B{i + 1:02d}", "number": f"M-B{i + 1:04d}", "at": at, "person": v,
                             "phones": [ph], "cards": [cd], "text": text, "lang": lang, "amount": amount,
                             "district": v.mahalla.districtId, "channel": "102", "scenario": "B"})
        w.calls.append((ph, v.phones[0], at - timedelta(minutes=12), int(rng.integers(120, 600))))
        w.transfers.append((v.cards[0], cd, at - timedelta(minutes=3), amount))
        w.transfers.append((cd, collectors[i % 2], at + timedelta(hours=2), amount - amount // 50))
    w.scenario["B"] = {"phones": phones, "cards": cards, "collectors": collectors, "droppers": droppers,
                       "organizer": org, "damage": total, "complaints": [f"complaint:B{i + 1:02d}" for i in range(40)]}

    # ---- C: watch-listed vehicle ----
    owner = _pin(_pick_person(w, "TK-mirzoulugbek", False, taken), ids.C_OWNER_PINFL)
    if C_PLATE not in w.vehicles:
        w.vehicles[C_PLATE] = {"owner": owner, "brand": "Chevrolet", "model": "Malibu", "color": "qora", "year": 2023}
        owner.vehicles.insert(0, C_PLATE)
    route = [c for c in w.cameras if c.district["regionId"] == "TK"]
    route = sorted(route, key=lambda c: c.geo[1])[:: max(1, len(route) // 7)][:7]
    times = [NOW - timedelta(hours=22) + timedelta(minutes=40 * i + int(rng.integers(0, 15))) for i in range(len(route))]
    times[-1] = NOW - timedelta(minutes=35)
    for cam, t in zip(route, times, strict=True):
        w.passes.append((cam.id, C_PLATE, t))
    w.scenario["C"] = {"plate": C_PLATE, "owner": owner, "route": [c.id for c in route], "times": times}

    # ---- D: red mahalla in Olmazor (forecast spike is planted in the aggregates, P2) ----
    assert any(m.id == ids.D_MAHALLA for m in mah_by_d[D_DISTRICT]), ids.D_MAHALLA
    w.scenario["D"] = {"mahalla": ids.D_MAHALLA}
    w.passes.sort(key=lambda x: (x[2], x[0], x[1]))
    w.calls.sort(key=lambda x: (x[2], x[0], x[1]))
    w.transfers.sort(key=lambda x: (x[2], x[0], x[1]))
