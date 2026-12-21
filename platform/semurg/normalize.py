"""Search normalization shared with the web (web/src/lib/normalize.ts).

Rules (contracts/contract.ts, contracts/normalize_cases.json):
lowercase, Cyrillic to Latin first, then map the 1995 and 2026 Latin alphabets together
(o' oʻ o‘ ö -> o, g' gʻ g‘ ğ -> g, sh ş -> s, ch ç -> c), drop apostrophes, and keep only [a-z0-9].
"""

from __future__ import annotations

import re
import unicodedata

CYRILLIC = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo", "ж": "j", "з": "z",
    "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r",
    "с": "s", "т": "t", "у": "u", "ф": "f", "х": "x", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sh",
    "ъ": "", "ы": "i", "ь": "", "э": "e", "ю": "yu", "я": "ya", "ў": "o'", "қ": "q", "ғ": "g'", "ҳ": "h",
}

APOSTROPHES = "'`ʼʻ‘’´"
_APOS_RE = "[" + re.escape(APOSTROPHES) + "]"
_O_RE = re.compile("o" + _APOS_RE)
_G_RE = re.compile("g" + _APOS_RE)
_LATIN = {"ö": "o", "ğ": "g", "ş": "s", "ç": "c"}
_KEEP = re.compile(r"[^a-z0-9]")


def normalize(text: str) -> str:
    s = (text or "").lower()
    s = "".join(CYRILLIC.get(ch, ch) for ch in s)
    s = _O_RE.sub("o", s)
    s = _G_RE.sub("g", s)
    s = "".join(_LATIN.get(ch, ch) for ch in s)
    s = s.replace("sh", "s").replace("ch", "c")
    s = unicodedata.normalize("NFKD", s)
    return _KEEP.sub("", s)


def index_term(text: str) -> str:
    """Normalized term as stored in the index: 12-digit phones lose their leading 998."""
    t = normalize(text)
    if len(t) == 12 and t.isdigit() and t.startswith("998"):
        t = t[3:]
    return t


def key_of_term(t: str) -> str:
    if t.isdigit():
        n = 8 if len(t) == 16 else 4
    else:
        n = 2
    k = t[:n]
    return k + "_" * (n - len(k))


def search_key(text: str) -> str:
    """Index-side key (contracts/normalize_cases.json `_searchKey`)."""
    return key_of_term(index_term(text))


def terms_for(*values: str) -> list[str]:
    """Normalized search terms for an object: each value whole plus each word of it, unique, in order."""
    out: list[str] = []
    seen: set[str] = set()
    for v in values:
        if not v:
            continue
        for t in [index_term(v), *(index_term(w) for w in re.split(r"\s+", v))]:
            if len(t) >= 2 and t not in seen:
                seen.add(t)
                out.append(t)
    return out
