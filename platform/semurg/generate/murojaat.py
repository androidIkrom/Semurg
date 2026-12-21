"""Fuqarolar murojaatlari (102, virtual qabulxona): free text in Uzbek, Russian or mixed; no PINFL."""

import re

from ..rng import stream
from .common import iso, noisy_name

ID, NAME, AGENCY = "murojaat", "Fuqarolar murojaatlari", "IIV 102 / Virtual qabulxona"
FIELDS = [("murojaat_raqami", "complaint.number"), ("arizachi", "person.fullName"), ("ariz_tel", "phone.number"),
          ("matn", "complaint.text"), ("matn→telefon", "phone.number"), ("matn→karta", "card.number"),
          ("sana", "complaint.at")]

PHONE_RE = re.compile(r"(?<!\d)(?:\+?998[\s-]?)?\(?(\d{2})\)?[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})(?!\d)")
CARD_RE = re.compile(r"(?<!\d)(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})(?!\d)")


def extract(text: str) -> tuple[list[str], list[str]]:
    cards = ["".join(m.groups()) for m in CARD_RE.finditer(text)]
    rest = CARD_RE.sub(" ", text)
    phones = ["998" + "".join(m.groups()) for m in PHONE_RE.finditer(rest)]
    return phones, cards


def records(w):
    rng = stream(w.seed, ID)
    out = []
    for c in sorted(w.complaints, key=lambda c: (c["at"], c["id"])):
        p = c["person"]
        out.append({"_id": c["number"], "_truth": p.pinfl, "_complaint": c, "murojaat_raqami": c["number"],
                    "sana": iso(c["at"]), "kanal": c["channel"],
                    "arizachi": noisy_name(p, rng, cyr=0.4 if c["lang"] != "uz" else 0.1, swap=0.4, old=0.4),
                    "ariz_tel": p.phones[0] if p.phones else None, "hudud": c["district"], "matn": c["text"],
                    "zarar": c["amount"]})
    return out
