"""Çegara kesişlari: crossings with passport (ICAO) names, birth date, PINFL in about 70 %."""

from ..rng import stream
from .common import icao, iso

ID, NAME, AGENCY = "chegara", "Çegara kesişlari", "DXX Çegara qöşinlari"
FIELDS = [("passport_no", "person.passport"), ("surname", "person.lastName"), ("given_name", "person.firstName"),
          ("dob", "person.birthDate"), ("pinfl", "person.pinfl"), ("checkpoint", "organization.name"),
          ("direction", "event.kind"), ("crossed_at", "event.at")]


def records(w):
    rng = stream(w.seed, ID)
    out = []
    for c in w.crossings:
        p = c["person"]
        out.append({"_id": c["id"], "_truth": p.pinfl, "passport_no": p.passport, "surname": icao(p.last),
                    "given_name": icao(p.first), "dob": p.birth.isoformat(),
                    "pinfl": p.pinfl if rng.random() < 0.7 else None, "checkpoint": c["post"][0],
                    "checkpoint_name": c["post"][1], "direction": c["dir"], "crossed_at": iso(c["at"])})
    return out
