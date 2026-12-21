"""In-memory ontology store: objects with per-property provenance, aggregated links, timeline events."""

from __future__ import annotations

from collections import defaultdict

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


def prov(source: str, record_id: str, field: str | None = None, raw: str | None = None, seen: str | None = None) -> dict:
    p = {"source": source, "recordId": record_id}
    if field:
        p["field"] = field
    if raw is not None:
        p["rawValue"] = str(raw)
    if seen:
        p["seenAt"] = seen
    return p


class Ontology:
    def __init__(self) -> None:
        self.objects: dict[str, dict] = {}
        self.links: dict[tuple[str, str, str], dict] = {}
        self.events: dict[str, list[dict]] = defaultdict(list)
        self.records_in: dict[str, int] = defaultdict(int)
        self.variants: dict[str, list[tuple[str, str]]] = defaultdict(list)
        self._ev = 0

    # ---- objects ----
    def obj(self, oid: str, otype: str, label: str | None = None, **attrs) -> dict:
        o = self.objects.get(oid)
        if o is None:
            o = {"id": oid, "type": otype, "label": label or oid, "props": {}, "sources": set(), "mergedFrom": []}
            self.objects[oid] = o
        elif label and o["label"] == oid:
            o["label"] = label
        for k, v in attrs.items():
            if v is not None and k not in o:
                o[k] = v
        return o

    def merge(self, oid: str, p: dict) -> None:
        o = self.objects[oid]
        o["sources"].add(p["source"])
        o["mergedFrom"].append({k: v for k, v in p.items() if k in ("source", "recordId")})

    def prop(self, oid: str, key: str, value, p: dict, sensitive: bool = False, display: str | None = None) -> None:
        o = self.objects[oid]
        o["sources"].add(p["source"])
        cur = o["props"].get(key)
        if cur is None:
            cur = {"key": key, "label": LABELS.get(key, key), "value": display if display is not None else str(value),
                   "provenance": []}
            if sensitive:
                cur["sensitive"] = True
                cur["rawValue"] = str(value)
            o["props"][key] = cur
        if len(cur["provenance"]) < MAX_PROV:
            if "rawValue" in p and (sensitive or p["rawValue"] == cur["value"]):
                p = {k: v for k, v in p.items() if k != "rawValue"}
            cur["provenance"].append(p)

    # ---- links ----
    def link(self, a: str, b: str, ltype: str, p: dict, at: str | None = None, weight: float = 1.0) -> None:
        k = (a, b, ltype)
        lk = self.links.get(k)
        if lk is None:
            lk = {"from": a, "to": b, "type": ltype, "weight": 0.0, "provenance": []}
            self.links[k] = lk
        lk["weight"] += weight
        if at:
            if "firstSeen" not in lk or at < lk["firstSeen"]:
                lk["firstSeen"] = at
            if "lastSeen" not in lk or at > lk["lastSeen"]:
                lk["lastSeen"] = at
        if not lk["provenance"]:
            lk["provenance"].append({k: v for k, v in p.items() if k != "field"})

    # ---- events ----
    def event(self, oid: str, at: str, kind: str, title: str, source: str, related: list[str],
              geo=None, detail: str | None = None) -> None:
        """Events are kept as compact tuples until finish() caps the timelines and gives them ids."""
        self.events[oid].append((at, kind, title, source, related, geo, detail))

    def materialize(self, oid: str, rows: list[tuple]) -> list[dict]:
        out = []
        for at, kind, title, source, related, geo, detail in rows:
            self._ev += 1
            e = {"id": f"ev{self._ev}", "objectId": oid, "at": at, "kind": kind, "title": title}
            if detail:
                e["detail"] = detail
            if geo is not None:
                e["geo"] = [float(geo[0]), float(geo[1])]
            e["related"] = related
            e["source"] = source
            out.append(e)
        return out
