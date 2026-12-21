"""Background activity of the synthetic country: cases, complaints, camera passes, calls, transfers, crossings."""

from __future__ import annotations

from datetime import datetime, timedelta

import numpy as np

from .names import FEMALE, MALE, SURNAME_ROOTS, surname
from .rng import stream
from .world import NOW, TZ, Case, Person, World

CRIME_TYPES = [
    # id, Uzbek label (2026 alphabet), Criminal Code article, share of incidents
    ("theft", "Öğirlik", "169-modda 1-qism", 0.22),
    ("street_theft", "Köçadagi öğirlik", "169-modda 2-qism", 0.08),
    ("fraud", "Firibgarlik", "168-modda 2-qism", 0.12),
    ("cyber_fraud", "Kiberfiribgarlik", "168-modda 3-qism", 0.10),
    ("robbery", "Talonçilik", "166-modda 2-qism", 0.05),
    ("assault", "Badanga şikast yetkaziş", "105-modda 1-qism", 0.08),
    ("drugs", "Giyohvandlik vositalari", "273-modda 1-qism", 0.07),
    ("vehicle_theft", "Avtomobil öğirligi", "169-modda 3-qism", 0.03),
    ("hooliganism", "Bezorilik", "277-modda 1-qism", 0.07),
    ("domestic", "Oilaviy zöravonlik", "126-1-modda", 0.08),
    ("other", "Boşqa jinoyatlar", "—", 0.10),
]
CRIME_LABEL = {c[0]: c[1] for c in CRIME_TYPES}
CRIME_ARTICLE = {c[0]: c[2] for c in CRIME_TYPES}
# relative crime rate per 100k by region (Tashkent city highest, about 942 per 100k vs ~420 nationally)
REGION_RATE = {"TK": 2.25, "TO": 1.15, "SI": 1.05, "JI": 0.85, "SA": 0.8, "FA": 0.85, "NG": 0.75, "AN": 0.8,
               "QA": 0.75, "SU": 0.7, "BU": 0.95, "NW": 1.0, "XO": 0.85, "QR": 0.9}
BORDER_POSTS = [("organization:BP01", "«Ğişt Köprik» çegara posti", "TO"), ("organization:BP02", "«Oybek» çegara posti", "TO"),
                ("organization:BP03", "«Yallama» çegara posti", "TO"), ("organization:BP04", "«Ayritom» çegara posti", "SU"),
                ("organization:BP05", "«Döstlik» çegara posti", "AN"), ("organization:BP06", "«Olot» çegara posti", "BU"),
                ("organization:BP07", "Toşkent xalqaro aeroporti", "TK")]


def investigator_name(rng: np.random.Generator) -> str:
    female = rng.random() < 0.25
    first = (FEMALE if female else MALE)[rng.integers(len(FEMALE if female else MALE))]
    return f"{first[0]}. {surname(SURNAME_ROOTS[rng.integers(len(SURNAME_ROOTS))], female)}"


def persons_by_region(w: World) -> dict[str, list[Person]]:
    out: dict[str, list[Person]] = {}
    for p in w.persons:
        out.setdefault(p.mahalla.regionId, []).append(p)
    return out


def rand_time(rng: np.random.Generator, start: datetime, end: datetime) -> datetime:
    secs = int((end - start).total_seconds())
    t = start + timedelta(seconds=int(rng.integers(0, secs)))
    return t.replace(microsecond=0)


def build_cases(w: World) -> None:
    rng = stream(w.seed, "cases")
    by_region = persons_by_region(w)
    regions = [r for r in w.regions if r["id"] in by_region]
    wts = np.array([r["population"] * REGION_RATE[r["id"]] for r in regions])
    mah_by_region: dict[str, list] = {}
    for m in w.mahallas:
        mah_by_region.setdefault(m.regionId, []).append(m)
    dist = {d["id"]: d for d in w.districts}
    shares = np.array([c[3] for c in CRIME_TYPES])
    start, end = datetime(2024, 1, 1, tzinfo=TZ), NOW - timedelta(days=1)
    seqs: dict[tuple[int, str], int] = {}
    n = w.size["cases"]
    rpick = rng.choice(len(regions), size=n, p=wts / wts.sum())
    cpick = rng.choice(len(CRIME_TYPES), size=n, p=shares / shares.sum())
    for i in range(n):
        r = regions[rpick[i]]
        ms = mah_by_region[r["id"]]
        mp = np.array([m.population for m in ms], dtype=float)
        m = ms[rng.choice(len(ms), p=mp / mp.sum())]
        crime = CRIME_TYPES[cpick[i]][0]
        # the case base is weighted to recent months (old cases are archived): 25 % in the last 90 days
        opened = rand_time(rng, end - timedelta(days=90), end) if rng.random() < 0.25 else rand_time(rng, start, end)
        key = (opened.year, r["id"])
        seqs[key] = seqs.get(key, 0) + 1
        number = f"{r['id']}-{opened.year}-{seqs[key]:05d}"
        age = (NOW - opened).days
        status = ("open" if rng.random() < 0.7 else "suspended") if age < 60 else \
            ["closed", "court", "suspended", "open"][rng.choice(4, p=[0.45, 0.35, 0.12, 0.08])]
        pool = by_region[r["id"]]
        pick = lambda k: [pool[j] for j in rng.choice(len(pool), size=k, replace=False)]  # noqa: E731
        sus = pick(int(rng.choice([0, 0, 0, 1, 1, 1, 2])))
        vic = pick(int(rng.choice([0, 1, 1, 1, 2]))) if crime not in ("drugs",) else []
        wit = pick(int(rng.choice([0, 0, 1, 1, 2])))
        jit = rng.normal(0, 0.004, 2)
        c = Case(id=f"case:{number}", number=number, crime=crime, article=CRIME_ARTICLE[crime], opened=opened,
                 status=status, district=dist[m.districtId], mahalla=m,
                 geo=(round(float(m.center[0] + jit[0]), 5), round(float(m.center[1] + jit[1]), 5)),
                 investigator=investigator_name(rng), suspects=sus, victims=vic, witnesses=wit)
        for p in sus:
            if p.phones and rng.random() < 0.4:
                c.phones.append(p.phones[0])
            if p.vehicles and rng.random() < 0.15:
                c.vehicles.append(p.vehicles[0])
        if crime in ("theft", "street_theft", "fraud", "cyber_fraud", "robbery", "vehicle_theft"):
            c.damage = int(round(float(rng.lognormal(15.2, 1.0)), -3))
        w.cases.append(c)


COMPLAINT_TEMPLATES_UZ = [
    "Menga {phone} raqamidan qönğiroq qilişdi, bank xodimi ekanini aytib SMS kodni söradi. "
    "Söng {card} kartaga {sum} söm ötkazib yuborildi.",
    "{phone} raqamli şaxs Telegramda arzon telefon sotaman deb {sum} söm oldi, pulni {card} kartaga taşladim, telefon kelmadi.",
    "Qöşnimiz bilan janjal bölib, u menga tahdid qildi. Telefon raqamim {own}.",
    "Köçamizda tunda yoritgiçlar işlamaydi, yoşlar töplanib baqir-çaqir qiladi.",
    "Oğlim {phone} raqami orqali onlayn işga taklif qilindi, oldindan {sum} söm tölab olindi ({card}).",
]
COMPLAINT_TEMPLATES_RU = [
    "Мне позвонили с номера {phone}, представились сотрудником банка и попросили код из СМС. С карты списали {sum} сум на карту {card}.",
    "Продавец по номеру {phone} взял предоплату {sum} сум на карту {card} и перестал отвечать.",
    "Шумят соседи по ночам, прошу принять меры. Мой номер {own}.",
]
COMPLAINT_TEMPLATES_MIX = [
    "Assalomu alaykum, {phone} nomerdan zvonok bölib, kartamdan {sum} söm spisat qilindi, karta {card}.",
    "Olx da obyavleniye bor edi, {phone} ga yozdim, predoplata {sum} söm {card} ga taşladim, keyin blok qildi.",
]


def fmt_phone(num: str, style: int) -> str:
    local = num[3:]
    if style == 0:
        return f"+998 {local[:2]} {local[2:5]}-{local[5:7]}-{local[7:]}"
    if style == 1:
        return f"{local[:2]} {local[2:5]} {local[5:7]} {local[7:]}"
    return num


def fmt_card(num: str, style: int) -> str:
    return " ".join(num[i:i + 4] for i in range(0, 16, 4)) if style else num


def complaint_text(rng: np.random.Generator, phone: str | None, card: str | None, own: str | None,
                   amount: int, fraud: bool) -> tuple[str, str]:
    lang = rng.choice(3, p=[0.55, 0.25, 0.2])
    if fraud:
        pool = [COMPLAINT_TEMPLATES_UZ[0], COMPLAINT_TEMPLATES_UZ[1], COMPLAINT_TEMPLATES_UZ[4]] if lang == 0 else \
            [COMPLAINT_TEMPLATES_RU[0], COMPLAINT_TEMPLATES_RU[1]] if lang == 1 else COMPLAINT_TEMPLATES_MIX
    else:
        pool = [COMPLAINT_TEMPLATES_UZ[2], COMPLAINT_TEMPLATES_UZ[3]] if lang != 1 else [COMPLAINT_TEMPLATES_RU[2]]
    t = pool[rng.integers(len(pool))]
    text = t.format(phone=fmt_phone(phone, int(rng.integers(3))) if phone else "",
                    card=fmt_card(card, int(rng.integers(2))) if card else "",
                    own=fmt_phone(own, 0) if own else "nomaʼlum", sum=f"{amount:,}".replace(",", " "))
    return text, ["uz", "ru", "mix"][lang]


def build_complaints(w: World) -> None:
    rng = stream(w.seed, "complaints")
    phones = sorted(p for p, o in w.phone_owner.items() if o is not None)
    cards = sorted(w.cards)
    start = NOW - timedelta(days=365)
    for i in range(w.size["complaints"]):
        who = w.persons[int(rng.integers(len(w.persons)))]
        fraud = rng.random() < 0.55
        ph = phones[int(rng.integers(len(phones)))] if fraud else None
        cd = cards[int(rng.integers(len(cards)))] if fraud else None
        amount = int(round(float(rng.lognormal(14.5, 0.9)), -3))
        text, lang = complaint_text(rng, ph, cd, who.phones[0] if who.phones else None, amount, fraud)
        w.complaints.append({"id": f"complaint:M{i + 1:06d}", "number": f"M-{i + 1:06d}",
                             "at": rand_time(rng, start, NOW - timedelta(hours=2)), "person": who,
                             "phones": [ph] if ph else [], "cards": [cd] if cd else [], "text": text, "lang": lang,
                             "amount": amount if fraud else None, "district": who.mahalla.districtId,
                             "channel": ["102", "Virtual qabulxona", "Mahalla yettiligi"][int(rng.integers(3))]})


def build_activity(w: World) -> None:
    rng = stream(w.seed, "activity")
    # camera passes, last 30 days, each vehicle around its own region's cameras
    cams_by_region: dict[str, list] = {}
    for c in w.cameras:
        cams_by_region.setdefault(c.district["regionId"], []).append(c)
    plates = sorted(w.vehicles)
    vr = [w.vehicles[p]["owner"].mahalla.regionId for p in plates]
    start = NOW - timedelta(days=30)
    span = int((NOW - start).total_seconds())
    n = w.size["passes"]
    act = rng.gamma(0.7, 1.0, len(plates))
    vi = rng.choice(len(plates), size=n, p=act / act.sum())
    secs = np.sort(rng.integers(0, span, size=n))
    home: dict[int, list] = {}
    for k in range(n):
        v = int(vi[k])
        if v not in home:
            pool = cams_by_region.get(vr[v]) or w.cameras
            home[v] = [pool[j] for j in rng.choice(len(pool), size=min(len(pool), 3), replace=False)]
        cam = home[v][int(rng.integers(len(home[v])))] if rng.random() < 0.9 else \
            w.cameras[int(rng.integers(len(w.cameras)))]
        w.passes.append((cam.id, plates[v], start + timedelta(seconds=int(secs[k]))))
    # calls, last 60 days: household members and region acquaintances
    phone_list = sorted(w.phone_owner)
    owner_idx: dict[int, list[str]] = {}
    pidx = {id(p): i for i, p in enumerate(w.persons)}
    for ph in phone_list:
        o = w.phone_owner[ph]
        if o is not None:
            owner_idx.setdefault(pidx[id(o)], []).append(ph)
    hh_of: dict[int, list[Person]] = {}
    for h in w.households:
        for p in h:
            hh_of[pidx[id(p)]] = h
    start = NOW - timedelta(days=60)
    span = int((NOW - start).total_seconds())
    contacts: dict[str, list[str]] = {}
    n = w.size["calls"]
    callers = rng.choice(len(phone_list), size=n)
    secs = np.sort(rng.integers(0, span, size=n))
    for k in range(n):
        a = phone_list[int(callers[k])]
        if a not in contacts:
            o = w.phone_owner[a]
            cs: list[str] = []
            if o is not None:
                for q in hh_of.get(pidx[id(o)], []):
                    if q is not o and q.phones:
                        cs.append(q.phones[0])
            cs += [phone_list[j] for j in rng.choice(len(phone_list), size=2)]
            contacts[a] = [c for c in cs if c != a] or [phone_list[0]]
        b = contacts[a][int(rng.integers(len(contacts[a])))]
        w.calls.append((a, b, start + timedelta(seconds=int(secs[k])), int(rng.integers(5, 900))))
    # transfers, last 90 days
    card_list = sorted(w.cards)
    start = NOW - timedelta(days=90)
    span = int((NOW - start).total_seconds())
    n = w.size["transfers"]
    fa = rng.choice(len(card_list), size=n)
    partners = rng.choice(len(card_list), size=(len(card_list), 2))  # each card pays mostly the same two cards
    tb = np.where(rng.random(n) < 0.85, partners[fa, rng.integers(0, 2, n)], rng.choice(len(card_list), size=n))
    secs = np.sort(rng.integers(0, span, size=n))
    for k in range(n):
        if fa[k] == tb[k]:
            continue
        amt = int(round(float(rng.lognormal(12.6, 1.1)), -3)) or 1000
        w.transfers.append((card_list[int(fa[k])], card_list[int(tb[k])], start + timedelta(seconds=int(secs[k])), amt))
    # border crossings, last 2 years
    start = NOW - timedelta(days=730)
    for k in range(w.size["crossings"]):
        p = w.persons[int(rng.integers(len(w.persons)))]
        post = BORDER_POSTS[int(rng.choice(len(BORDER_POSTS), p=[0.25, 0.2, 0.1, 0.05, 0.1, 0.05, 0.25]))]
        w.crossings.append({"id": f"C{k + 1:06d}", "person": p, "post": post, "at": rand_time(rng, start, NOW),
                            "dir": "çiqiş" if rng.random() < 0.5 else "kiriş"})
    w.crossings.sort(key=lambda c: (c["at"], c["id"]))
