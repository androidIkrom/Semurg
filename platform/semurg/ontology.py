"""In-memory ontology store: objects with per-property provenance, aggregated links, timeline events."""

from __future__ import annotations

from collections import defaultdict, deque

LABELS = {
    "fullName": "F.I.Ş.", "birthDate": "Tuğilgan sana", "gender": "Jinsi", "pinfl": "JŞŞIR", "passport": "Pasport",
    "address": "Manzil", "mahalla": "Mahalla", "patronymic": "Otasining ismi", "plate": "Davlat raqami",
    "model": "Marka va model", "color": "Rangi", "year": "Işlab çiqarilgan yil", "number": "Raqam",
    "operator": "Operator", "bank": "Bank", "crimeType": "Jinoyat turi", "article": "Modda", "openedAt": "Qözğatilgan",
    "status": "Holati", "investigator": "Tergovçi", "district": "Tuman", "damage": "Zarar (söm)", "text": "Matn",
    "channel": "Kanal", "at": "Sana", "population": "Aholi soni", "youthNoWork": "Işsiz yoşlar ulushi",
    "probation": "Probatsiya hisobidagilar", "convicted": "Avval sudlanganlar", "name": "Nomi", "location": "Joylaşuv",
    "region": "Viloyat", "summary": "Fabula", "kind": "Turi",
}
MAX_PROV = 5
SOURCE_IDS = ["aholi", "avto", "mobil", "ishlar", "murojaat", "kamera", "bank", "chegara", "mahalla"]
SOURCE_BIT = {s: 1 << i for i, s in enumerate(SOURCE_IDS)}


def source_list(bits: int) -> list[str]:
    return [s for i, s in enumerate(SOURCE_IDS) if bits >> i & 1]


def mask_pinfl(v: str) -> str:
    return v[:2] + "*" * (len(v) - 5) + v[-3:]


def fmt_phone(num: str) -> str:
    loc = num[3:] if num.startswith("998") else num
    return f"+998 {loc[:2]} {loc[2:5]}-{loc[5:7]}-{loc[7:]}"


def mask_phone(num: str) -> str:
    loc = num[3:] if num.startswith("998") else num
    return f"+998 {loc[:2]} ***-**-{loc[7:]}"


def fmt_card(num: str) -> str:
    return " ".join(num[i:i + 4] for i in range(0, 16, 4))


def mask_card(num: str) -> str:
    return f"{num[:4]} **** **** {num[-4:]}"


def prov(source: str, record_id: str, field: str | None = None, raw: str | None = None, seen: str | None = None) -> tuple:
    """Provenance as a compact tuple (source, recordId, field, rawValue, seenAt); prov_dict() gives the contract shape."""
    return (source, record_id, field or None, None if raw is None else str(raw), seen or None)


def prop_dict(key: str, cur: list) -> dict:
    d = {"key": key, "label": LABELS.get(key, key), "value": cur[0]}
    if cur[1] is not None:
        d["sensitive"] = True
        d["rawValue"] = cur[1]
    d["provenance"] = [prov_dict(t) for t in cur[2]]
    return d


def prov_dict(t: tuple) -> dict:
    d = {"source": t[0], "recordId": t[1]}
    if t[2]:
        d["field"] = t[2]
    if t[3] is not None:
        d["rawValue"] = t[3]
    if t[4]:
        d["seenAt"] = t[4]
    return d


class Ontology:
    def __init__(self) -> None:
        self.objects: dict[str, dict] = {}
        self.links: dict[tuple[str, str, str], dict] = {}
        self.events: dict[str, list[dict]] = defaultdict(list)
        self.records_in: dict[str, int] = defaultdict(int)
        self.variants: dict[str, list[tuple[str, str]]] = defaultdict(list)
        self._ev = 0
        self._interest: set[str] | None = None
        self._caps: dict[str, int] = {}
        self._ordinary = 0

    def set_caps(self, interest: set[str], caps: dict[str, int], ordinary: int) -> None:
        """From now on new timelines of objects outside `interest` keep only their latest `ordinary` events."""
        self._interest, self._caps, self._ordinary = interest, caps, ordinary

    def cap_of(self, oid: str) -> int | None:
        if self._interest is None:
            return None
        o = self.objects.get(oid)
        t = o["type"] if o else None
        if t in ("case", "complaint", "person", "mahalla", "address", "organization"):
            return None
        if oid in self._interest or t == "camera":
            return self._caps.get(t)
        return self._ordinary

    # ---- objects ----
    def obj(self, oid: str, otype: str, label: str | None = None, **attrs) -> dict:
        o = self.objects.get(oid)
        if o is None:
            o = {"id": oid, "type": otype, "label": label or oid, "props": {}, "sources": 0, "mergedFrom": []}
            self.objects[oid] = o
        elif label and o["label"] == oid:
            o["label"] = label
        for k, v in attrs.items():
            if v is not None and k not in o:
                o[k] = v
        return o

    def merge(self, oid: str, p: dict) -> None:
        o = self.objects[oid]
        o["sources"] |= SOURCE_BIT[p[0]]
        o["mergedFrom"].append((p[0], p[1]))

    def prop(self, oid: str, key: str, value, p: dict, sensitive: bool = False, display: str | None = None) -> None:
        o = self.objects[oid]
        o["sources"] |= SOURCE_BIT[p[0]]
        cur = o["props"].get(key)  # [display value, raw value when sensitive, provenance tuples]
        if cur is None:
            cur = [display if display is not None else str(value), str(value) if sensitive else None, []]
            o["props"][key] = cur
        if len(cur[2]) < MAX_PROV:
            if p[3] is not None and (cur[1] is not None or p[3] == cur[0]):
                p = (p[0], p[1], p[2], None, p[4])
            cur[2].append(p)

    # ---- links ----
    def link(self, a: str, b: str, ltype: str, p: dict, at: str | None = None, weight: float = 1.0) -> None:
        """Links are aggregated per (from, to, type) as [weight, firstSeen, lastSeen, provenance of the first record]."""
        k = (a, b, ltype)
        lk = self.links.get(k)
        if lk is None:
            lk = [0.0, None, None, (p[0], p[1], None, p[3], p[4])]
            self.links[k] = lk
        lk[0] += weight
        if at:
            if lk[1] is None or at < lk[1]:
                lk[1] = at
            if lk[2] is None or at > lk[2]:
                lk[2] = at

    # ---- events ----
    def event(self, oid: str, at: str, kind: str, title: str, source: str, related: list[str],
              geo=None, detail: str | None = None) -> None:
        self._add(oid, (at, "g", kind, title, source, tuple(related), geo, detail))

    def fast_event(self, oid: str, at: str, code: str, other: str, extra=None) -> None:
        """High-volume events (calls, transfers, camera passes) as (at, code, other id, extra); text is built on export.
        codes: co/ci call out/in (extra = seconds), to/ti transfer out/in (extra = soum), pv vehicle seen by camera
        `other`, pc camera saw vehicle `other`."""
        self._add(oid, (at, code, other, extra))

    def _add(self, oid: str, row: tuple) -> None:
        evs = self.events.get(oid)
        if evs is None:
            cap = self.cap_of(oid)
            evs = self.events[oid] = deque(maxlen=cap) if cap else []
        evs.append(row)

    def _expand(self, oid: str, row: tuple) -> tuple:
        code = row[1]
        if code == "g":
            return row[2:]
        other, extra = row[2], row[3]
        if code in ("co", "ci"):
            num = other.split(":", 1)[1]
            title = ("Çiquvçi" if code == "co" else "Kiruvçi") + f" qönğiroq: {mask_phone(num)}"
            return "call", title, "mobil", (other,), None, f"{extra // 60}:{extra % 60:02d}"
        if code in ("to", "ti"):
            num = other.split(":", 1)[1]
            amount = f"{extra:,}".replace(",", " ") + " söm"
            title = f"Çiqim: {amount} → {mask_card(num)}" if code == "to" else f"Kirim: {amount} ← {mask_card(num)}"
            return "transfer", title, "bank", (other,), None, None
        if code == "pv":
            return "camera_pass", f"Kamera: {self.objects[other]['label']}", "kamera", (other,), self.objects[other].get("geo"), None
        if code == "pc":
            return "camera_pass", f"Avtomobil: {self.objects[other]['label']}", "kamera", (other,), self.objects[oid].get("geo"), None
        raise ValueError(code)

    def materialize(self, oid: str, rows) -> list[dict]:
        """Contract shape of one object's timeline; ids are numbered in export order."""
        out = []
        for row in rows:
            kind, title, source, related, geo, detail = self._expand(oid, row)
            self._ev += 1
            e = {"id": f"ev{self._ev}", "objectId": oid, "at": row[0], "kind": kind, "title": title}
            if detail:
                e["detail"] = detail
            if geo is not None:
                e["geo"] = [float(geo[0]), float(geo[1])]
            e["related"] = list(related)
            e["source"] = source
            out.append(e)
        return out
