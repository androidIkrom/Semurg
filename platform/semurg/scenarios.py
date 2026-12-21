"""Demo scenarios A-D planted into the synthetic world with fixed ids (docs/product/semurg-spec.md)."""

from __future__ import annotations

from datetime import date, datetime, timedelta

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
C_PLATE = "01 B 707 SA"
D_DISTRICT = "TK-olmazor"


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


def plant(w: World) -> None:
    rng = stream(w.seed, "scenarios")
    taken: set[int] = set()
    dist = {d["id"]: d for d in w.districts}
    mah_by_d: dict[str, list] = {}
    for m in w.mahallas:
        mah_by_d.setdefault(m.districtId, []).append(m)

    # ---- A: one group, three districts ----
    group: list[Person] = []
    for i, (first, last, d) in enumerate(A_PEOPLE):
        p = _pick_person(w, d, False, taken)
        p.first, p.last = first, last
        p.birth = date(1990 + i * 2, 3 + i, 10 + i)
        group.append(p)
    shared_phone = _ensure_phone(w, group[0], "998901112233", "Beeline")
    for i, p in enumerate(group[1:], start=1):
        _ensure_phone(w, p, f"99893{4440000 + i * 1111:07d}", "Ucell")
    car_plate = "01 A 555 KA"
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
    w.cases.extend(cases)
    for i, a in enumerate(group):
        for b in group[i + 1:]:
            for _ in range(3 + i):
                t = NOW - timedelta(days=int(rng.integers(1, 55)), minutes=int(rng.integers(0, 1440)))
                w.calls.append((a.phones[0], b.phones[0], t, int(rng.integers(20, 400))))
    w.scenario["A"] = {"cases": [c.id for c in cases], "persons": group, "phone": shared_phone, "plate": car_plate}

    # ---- B: cyber fraud network ----
    droppers = []
    for first, last in B_DROPPERS:
        p = _pick_person(w, "TK-sergeli", False, taken)
        p.first, p.last = first, last
        droppers.append(p)
    org = _pick_person(w, "TK-yasnobod", False, taken)
    org.first, org.last = B_ORGANIZER
    phones = [_ensure_phone(w, droppers[0], "998951230001", "Uzmobile"),
              _ensure_phone(w, droppers[0], "998951230002", "Uzmobile"),
              _ensure_phone(w, None, "998971230003", "Mobiuz"),
              _ensure_phone(w, None, "998971230004", "Mobiuz"),
              _ensure_phone(w, None, "998331230005", "Humans")]
    cards = []
    for i, p in enumerate(droppers):
        num = f"98600000123400{i + 1:02d}"
        w.cards[num], w.card_bank[num] = p, "Anorbank"
        p.cards.insert(0, num)
        cards.append(num)
    collectors = []
    for i in range(2):
        num = f"86000000567800{i + 1:02d}"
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
    owner = _pick_person(w, "TK-mirzoulugbek", False, taken)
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
    w.scenario["D"] = {"mahalla": mah_by_d[D_DISTRICT][3].id}
    w.passes.sort(key=lambda x: (x[2], x[0], x[1]))
    w.calls.sort(key=lambda x: (x[2], x[0], x[1]))
    w.transfers.sort(key=lambda x: (x[2], x[0], x[1]))
