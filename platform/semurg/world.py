"""Ground truth of the synthetic country. Sources render records from it with their own schemas and noise;
entity resolution never reads it (only tests do, to measure resolution quality)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone

import numpy as np

from . import admin
from .names import FEMALE, MALE, SURNAME_ROOTS, surname
from .rng import stream
from .scenario_ids import RESERVED_CARDS, RESERVED_PHONES, RESERVED_PLATES

TZ = timezone(timedelta(hours=5))
NOW = datetime(2026, 12, 21, 9, 0, tzinfo=TZ)  # fixed "generatedAt": output must not depend on the clock

SCALES = {
    "full": dict(persons=100_000, vehicles=35_000, phones=130_000, cards=60_000, cases=25_000, complaints=15_000,
                 passes=400_000, calls=300_000, transfers=150_000, crossings=20_000, cameras=1500),
    "small": dict(persons=5_000, vehicles=1_750, phones=6_500, cards=3_000, cases=1_250, complaints=750,
                  passes=20_000, calls=15_000, transfers=7_500, crossings=1_000, cameras=300),
}

PLATE_REGION = {"TK": "01", "TO": "10", "SI": "20", "JI": "25", "SA": "30", "FA": "40", "NG": "50", "AN": "60",
                "QA": "70", "SU": "75", "BU": "80", "NW": "85", "XO": "90", "QR": "95"}
OPERATORS = [("90", "Beeline"), ("91", "Beeline"), ("93", "Ucell"), ("94", "Ucell"), ("97", "Mobiuz"),
             ("88", "Mobiuz"), ("95", "Uzmobile"), ("99", "Uzmobile"), ("33", "Humans"), ("77", "Uzmobile")]
CAR_MODELS = [("Chevrolet", "Cobalt"), ("Chevrolet", "Nexia 3"), ("Chevrolet", "Spark"), ("Chevrolet", "Gentra"),
              ("Chevrolet", "Lacetti"), ("Chevrolet", "Damas"), ("Chevrolet", "Malibu"), ("Chevrolet", "Tracker"),
              ("Kia", "K5"), ("Hyundai", "Elantra"), ("BYD", "Song Plus"), ("Chevrolet", "Onix"), ("Lada", "Vesta")]
COLORS = ["oq", "qora", "kulrang", "kumuş", "qizil", "kök", "yaşil", "jigarrang"]
PLATE_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVXYZ"
STREETS = ["Navbahor", "Mustaqillik", "Bunyodkor", "Amir Temur", "Alişer Navoiy", "Bobur", "Ipak yöli", "Yangi hayot",
           "Döstlik", "Istiqlol"]


@dataclass
class Person:
    pinfl: str
    first: str
    last: str
    father: str
    female: bool
    birth: date
    mahalla: admin.Mahalla
    address_id: str
    passport: str
    phones: list[str] = field(default_factory=list)
    cards: list[str] = field(default_factory=list)
    vehicles: list[str] = field(default_factory=list)

    @property
    def full(self) -> str:
        return f"{self.first} {self.last}"


@dataclass
class Address:
    id: str
    text: str
    mahalla: admin.Mahalla
    geo: tuple[float, float]


@dataclass
class Camera:
    id: str
    name: str
    district: dict
    geo: tuple[float, float]


@dataclass
class Case:
    id: str
    number: str
    crime: str
    article: str
    opened: datetime
    status: str
    district: dict
    mahalla: admin.Mahalla
    geo: tuple[float, float]
    investigator: str
    suspects: list[Person] = field(default_factory=list)
    victims: list[Person] = field(default_factory=list)
    witnesses: list[Person] = field(default_factory=list)
    phones: list[str] = field(default_factory=list)      # phones written into the case file
    vehicles: list[str] = field(default_factory=list)    # plates written into the case file
    damage: int | None = None
    summary: str = ""


@dataclass
class World:
    seed: int
    scale: str
    size: dict
    regions: list[dict]
    districts: list[dict]
    mahallas: list[admin.Mahalla]
    persons: list[Person] = field(default_factory=list)
    addresses: list[Address] = field(default_factory=list)
    phone_owner: dict[str, Person | None] = field(default_factory=dict)
    phone_operator: dict[str, str] = field(default_factory=dict)
    cards: dict[str, Person] = field(default_factory=dict)
    card_bank: dict[str, str] = field(default_factory=dict)
    vehicles: dict[str, dict] = field(default_factory=dict)  # plate -> {owner, brand, model, color, year}
    cameras: list[Camera] = field(default_factory=list)
    cases: list[Case] = field(default_factory=list)
    complaints: list[dict] = field(default_factory=list)
    passes: list[tuple[str, str, datetime]] = field(default_factory=list)   # camera id, plate, time
    calls: list[tuple[str, str, datetime, int]] = field(default_factory=list)  # a, b, time, seconds
    transfers: list[tuple[str, str, datetime, int]] = field(default_factory=list)  # from card, to card, time, soum
    crossings: list[dict] = field(default_factory=list)
    households: list[list[Person]] = field(default_factory=list)
    scenario: dict = field(default_factory=dict)


def plate_str(region: str, rng: np.random.Generator) -> str:
    code = PLATE_REGION[region]
    a = PLATE_LETTERS[rng.integers(len(PLATE_LETTERS))]
    bc = "".join(PLATE_LETTERS[i] for i in rng.integers(len(PLATE_LETTERS), size=2))
    return f"{code} {a} {int(rng.integers(0, 1000)):03d} {bc}"


def build_people(w: World) -> None:
    rng = stream(w.seed, "people")
    n = w.size["persons"]
    mh = w.mahallas
    pop = np.array([m.population for m in mh], dtype=float)
    # people concentrate in cities a bit more than the census share (more records per person there)
    picks = rng.choice(len(mh), size=n, p=pop / pop.sum())
    used_pinfl: set[str] = set()
    used_pass: set[str] = set()
    persons: list[Person] = []
    by_mahalla: dict[int, list[int]] = {}
    for i, mi in enumerate(picks):
        by_mahalla.setdefault(int(mi), []).append(i)
    order = sorted(by_mahalla)
    addr_seq = 0
    for mi in order:
        m = mh[mi]
        idx = by_mahalla[mi]
        k = 0
        while k < len(idx):
            size = int(min(len(idx) - k, rng.integers(1, 7)))
            addr_seq += 1
            street = f"{STREETS[rng.integers(len(STREETS))]} köçasi"
            house = int(rng.integers(1, 180))
            jitter = rng.normal(0, 0.004, 2)
            addr = Address(id=f"address:A{addr_seq:06d}", text=f"{m.name}, {street}, {house}-uy", mahalla=m,
                           geo=(round(float(m.center[0] + jitter[0]), 5), round(float(m.center[1] + jitter[1]), 5)))
            w.addresses.append(addr)
            fam_last_root = SURNAME_ROOTS[rng.integers(len(SURNAME_ROOTS))]
            father = MALE[rng.integers(len(MALE))]
            household: list[Person] = []
            for j in range(size):
                female = bool(rng.random() < 0.5)
                first = (FEMALE if female else MALE)[rng.integers(len(FEMALE if female else MALE))]
                root = fam_last_root if (j < 3 or rng.random() < 0.6) else SURNAME_ROOTS[rng.integers(len(SURNAME_ROOTS))]
                age_days = int(rng.integers(16 * 365, 75 * 365))
                birth = (NOW.date() - timedelta(days=age_days))
                while True:
                    pin = "0" + str(int(rng.integers(1, 10))) + "".join(str(x) for x in rng.integers(0, 10, 12))
                    if pin not in used_pinfl:
                        used_pinfl.add(pin)
                        break
                while True:
                    pas = "A" + PLATE_LETTERS[rng.integers(len(PLATE_LETTERS))] + f"{int(rng.integers(0, 10_000_000)):07d}"
                    if pas not in used_pass:
                        used_pass.add(pas)
                        break
                p = Person(pinfl=pin, first=first, last=surname(root, female), father=father, female=female,
                           birth=birth, mahalla=m, address_id=addr.id, passport=pas)
                persons.append(p)
                household.append(p)
            w.households.append(household)
            k += size
    w.persons = persons


def build_assets(w: World) -> None:
    rng = stream(w.seed, "assets")
    persons = w.persons
    n = len(persons)
    # phones: everyone gets about one, some get two or more; a few phones are unregistered (owner None)
    for i in range(w.size["phones"]):
        owner = persons[i % n] if i < n else persons[int(rng.integers(n))]
        op_code, op_name = OPERATORS[rng.integers(len(OPERATORS))]
        while True:
            num = "998" + op_code + f"{int(rng.integers(0, 10_000_000)):07d}"
            if num not in w.phone_owner and num not in RESERVED_PHONES:
                break
        unregistered = rng.random() < 0.02
        w.phone_owner[num] = None if unregistered else owner
        w.phone_operator[num] = op_name
        if not unregistered:
            owner.phones.append(num)
    for _ in range(w.size["cards"]):
        owner = persons[int(rng.integers(n))]
        bank, prefix = [("Xalq banki", "8600"), ("Agrobank", "9860"), ("Kapitalbank", "8600"), ("Ipoteka bank", "9860"),
                        ("Hamkorbank", "8600"), ("TBC bank", "9860"), ("Anorbank", "9860")][rng.integers(7)]
        while True:
            num = prefix + "".join(str(x) for x in rng.integers(0, 10, 12))
            if num not in w.cards and num not in RESERVED_CARDS:
                break
        w.cards[num] = owner
        w.card_bank[num] = bank
        owner.cards.append(num)
    for _ in range(w.size["vehicles"]):
        owner = persons[int(rng.integers(n))]
        while True:
            plate = plate_str(owner.mahalla.regionId, rng)
            if plate not in w.vehicles and plate not in RESERVED_PLATES:
                break
        brand, model = CAR_MODELS[rng.integers(len(CAR_MODELS))]
        w.vehicles[plate] = {"owner": owner, "brand": brand, "model": model,
                             "color": COLORS[rng.integers(len(COLORS))], "year": int(rng.integers(2008, 2027))}
        owner.vehicles.append(plate)


def build_cameras(w: World) -> None:
    rng = stream(w.seed, "cameras")
    ds = w.districts
    wts = np.array([d["population"] * (3.0 if d["regionId"] == "TK" or d["id"].endswith("-sh") else 1.0)
                    for d in ds])
    counts = np.maximum(1, np.round(w.size["cameras"] * wts / wts.sum())).astype(int)
    seq = 0
    for d, c in zip(ds, counts, strict=True):
        pts = admin.sample_points(d, int(c), rng)
        for p in pts:
            seq += 1
            short = d["name"].rsplit(" ", 1)[0]
            w.cameras.append(Camera(id=f"camera:K{seq:05d}", name=f"{short}, ANPR-{seq:05d}", district=d,
                                    geo=(round(float(p[0]), 5), round(float(p[1]), 5))))


def build(seed: int, scale: str) -> World:
    w = World(seed=seed, scale=scale, size=SCALES[scale], regions=admin.regions(), districts=admin.districts(),
              mahallas=admin.make_mahallas(seed))
    build_people(w)
    build_assets(w)
    build_cameras(w)
    from . import activity, scenarios
    activity.build_cases(w)
    activity.build_complaints(w)
    activity.build_activity(w)
    scenarios.plant(w)
    return w
