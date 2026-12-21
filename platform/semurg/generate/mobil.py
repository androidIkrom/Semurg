"""Mobil operatorlar: subscribers (no PINFL, Cyrillic or Latin, swapped order, birth year only) and call records."""

from ..rng import stream
from .common import iso, noisy_name

ID, NAME, AGENCY = "mobil", "Mobil operatorlar", "Uyali aloqa operatorlari"
FIELDS = [("msisdn", "phone.number"), ("abonent", "person.fullName"), ("tug_yili", "person.birthYear"),
          ("operator", "phone.operator"), ("A_nomer", "call.from"), ("B_nomer", "call.to"), ("vaqt", "call.at")]


def records(w):
    rng = stream(w.seed, ID)
    subs = []
    for i, num in enumerate(sorted(w.phone_owner)):
        o = w.phone_owner[num]
        subs.append({"_id": f"AB{i + 1:07d}", "_truth": o.pinfl if o else None, "msisdn": num,
                     "abonent": noisy_name(o, rng, cyr=0.5, swap=0.5, old=0.3) if o else None,
                     "tug_yili": o.birth.year if o else None, "operator": w.phone_operator[num]})
    cdr = [{"_id": f"CDR{i + 1:08d}", "A_nomer": a, "B_nomer": b, "vaqt": iso(t), "davomiylik": s}
           for i, (a, b, t, s) in enumerate(w.calls)]
    return subs, cdr
