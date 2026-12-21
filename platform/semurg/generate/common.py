"""Helpers shared by the source renderers: spelling noise and date formats."""

from __future__ import annotations

from datetime import date, datetime

import numpy as np

from ..names import to_1995, to_cyrillic
from ..world import Person


def iso(t: datetime) -> str:
    return t.isoformat()


def dmy(d: date) -> str:
    return d.strftime("%d.%m.%Y")


def icao(text: str) -> str:
    """Passport (ICAO) transliteration: ASCII uppercase, ö->O, ğ->G, ş->SH, ç->CH, tutuq dropped."""
    for a, b in (("ö", "o"), ("Ö", "O"), ("ğ", "g"), ("Ğ", "G"), ("ş", "sh"), ("Ş", "Sh"), ("ç", "ch"), ("Ç", "Ch"),
                 ("ʼ", "")):
        text = text.replace(a, b)
    return text.upper()


def noisy_name(p: Person, rng: np.random.Generator, cyr: float = 0.0, swap: float = 0.0, old: float = 0.0,
               upper: bool = False, patronymic: bool = False) -> str:
    first, last = p.first, p.last
    parts = [last, first] if rng.random() < swap else [first, last]
    if patronymic:
        parts.append(p.father + (" qizi" if p.female else " öğli"))
    s = " ".join(parts)
    r = rng.random()
    if r < cyr:
        s = to_cyrillic(s)
    elif r < cyr + old:
        s = to_1995(s, ascii_apostrophe=bool(rng.random() < 0.5))
    return s.upper() if upper else s
