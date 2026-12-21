"""Jinoiy işlar bazasi (IIV): cases with persons by role; names in Cyrillic or 1995 Latin, PINFL often missing."""

from ..rng import stream
from .common import dmy, iso, noisy_name

ID, NAME, AGENCY = "ishlar", "Jinoiy işlar bazasi", "IIV Tergov departamenti"
FIELDS = [("ish_raqami", "case.number"), ("modda", "case.article"), ("jinoyat_turi", "case.crimeType"),
          ("qozgatilgan", "case.openedAt"), ("holati", "case.status"), ("tergovchi", "case.investigator"),
          ("shaxslar[].fio", "person.fullName"), ("shaxslar[].jshshir", "person.pinfl"),
          ("shaxslar[].tug_sana", "person.birthDate"), ("telefonlar[]", "phone.number"),
          ("transport[]", "vehicle.plate"), ("zarar_som", "case.damageSoum")]
ROLE = {"suspects": "gumonlanuvçi", "victims": "jabrlanuvçi", "witnesses": "guvoh"}


def records(w):
    rng = stream(w.seed, ID)
    out = []
    for i, c in enumerate(sorted(w.cases, key=lambda c: (c.opened, c.id))):
        persons = []
        for attr, role in ROLE.items():
            for p in getattr(c, attr):
                persons.append({"rol": role, "_truth": p.pinfl,
                                "fio": noisy_name(p, rng, cyr=0.45, swap=0.5, old=0.4, patronymic=rng.random() < 0.5),
                                "jshshir": p.pinfl if rng.random() < 0.6 else None, "tug_sana": dmy(p.birth)})
        out.append({"_id": f"JI{i + 1:07d}", "_case": c, "ish_raqami": c.number, "modda": c.article,
                    "jinoyat_turi": c.crime, "qozgatilgan": iso(c.opened), "holati": c.status,
                    "tergovchi": c.investigator, "tuman": c.district["id"], "mfy": c.mahalla.id,
                    "voqea_joyi": list(c.geo), "shaxslar": persons, "telefonlar": list(c.phones),
                    "transport": list(c.vehicles), "zarar_som": c.damage, "fabula": c.summary})
    return out
