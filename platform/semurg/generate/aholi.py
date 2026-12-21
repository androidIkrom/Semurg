"""Aholi reyestri (population register): the reference for persons and addresses, 2026 alphabet, has PINFL."""

from ..rng import stream
from .common import dmy

ID, NAME, AGENCY = "aholi", "Aholi reyestri", "Adliya vazirligi / FHDYO"
FIELDS = [("JSHSHIR", "person.pinfl"), ("FAMILIYA", "person.lastName"), ("ISM", "person.firstName"),
          ("OTASINING_ISMI", "person.patronymic"), ("TUG_SANA", "person.birthDate"), ("JINSI", "person.gender"),
          ("PASPORT", "person.passport"), ("MANZIL", "address.text"), ("MFY_KOD", "mahalla.id")]


def records(w):
    stream(w.seed, ID)
    addr = {a.id: a for a in w.addresses}
    out = []
    for i, p in enumerate(w.persons):
        a = addr[p.address_id]
        out.append({"_id": f"AH{i + 1:07d}", "_truth": p.pinfl, "JSHSHIR": p.pinfl, "FAMILIYA": p.last, "ISM": p.first,
                    "OTASINING_ISMI": p.father, "TUG_SANA": dmy(p.birth), "JINSI": "A" if p.female else "E",
                    "PASPORT": p.passport, "MANZIL": a.text, "MANZIL_ID": a.id, "MFY_KOD": a.mahalla.id,
                    "GEO": list(a.geo)})
    return out
