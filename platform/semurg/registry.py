"""PF-241 causes register, alerts, watch-list, demo scenarios and the seed audit log."""

from __future__ import annotations

from datetime import datetime, timedelta

from . import scenario_ids as ids
from .activity import CRIME_LABEL, investigator_name
from .ontology import mask_phone
from .risk import num_uz
from .rng import stream
from .world import NOW

CAUSES = {
    "street_theft": [("Köçalar keçasi yoritilmagan, kamera qamrovi yetarli emas", "objective", "hokim",
                      "Yoritgiçlar va 4 ta ANPR kamera örnatiş"),
                     ("Işsiz yoşlar keçki vaqtda nazoratsiz", "subjective", "jobs", "Yoşlarni bandlik dasturiga jalb qiliş")],
    "theft": [("Köp qavatli uylarda kirish eşiklari qulflanmaydi", "objective", "hokim", "Domofon va kodli qulflar örnatiş"),
              ("Aholining huşyorligi past", "subjective", "inspector", "Tuşuntiriş uçraşuvlari")],
    "fraud": [("Firibgarlik usullari haqida aholi xabardor emas", "subjective", "inspector", "Targʼibot uçraşuvlari")],
    "cyber_fraud": [("Bank kartasi maʼlumotlarini telefon orqali beriş holatlari", "subjective", "cyber",
                     "Ogohlantiriş xabarlarini tarqatiş"),
                    ("Şubhali kartalarni bloklaş keç amalga oşiriladi", "objective", "cbu", "Bloklaş muddatini qisqartiriş")],
    "robbery": [("Tungi savdo nuqtalari qöriqlanmaydi", "objective", "guard", "Xavfsizlik tugmasiga ulaş")],
    "assault": [("Spirtli içimliklar sotiliş tartibi buzilgan", "objective", "hokim", "Sotiş vaqtini nazorat qiliş")],
    "drugs": [("Yoşlar orasida targʼibot yetarli emas", "subjective", "youth", "Maktab va kollejlarda tadbirlar")],
    "vehicle_theft": [("Avtoturargohlar qöriqlanmaydi", "objective", "hokim", "Turargohlarni kamera bilan taʼminlaş")],
    "hooliganism": [("Yoşlar uçun bös vaqtni ötkaziş joylari yöq", "objective", "youth", "Sport maydonçasi quriş")],
    "domestic": [("Oilaviy nizolar vaqtida aniqlanmaydi", "subjective", "family", "Nizoli oilalar röyxati va psixolog")],
    "other": [("Mahalla profilaktika inspektori bilan aloqa sust", "subjective", "inspector", "Haftalik qabul kunlari")],
}


def causes(w, risks: list[dict], case_rows: list[dict], agency: dict) -> list[dict]:
    rng = stream(w.seed, "causes")
    out = []
    n = 0
    for r in risks:
        if r["category"] != "red":
            continue
        for cause, kind, ag, measure in CAUSES[r["topCrimeType"]]:
            n += 1
            special = r["mahallaId"] == ids.D_MAHALLA
            due = NOW + timedelta(days=int(rng.integers(20, 120)))
            status = "planned" if special else ["planned", "in_progress", "done", "overdue"][int(rng.integers(4))]
            if status == "overdue":
                due = NOW - timedelta(days=int(rng.integers(3, 40)))
            out.append({"id": f"cause:{n:05d}", "mahallaId": r["mahallaId"], "districtId": r["districtId"],
                        "cause": cause, "kind": kind, "agency": agency[ag], "official": investigator_name(rng),
                        "measure": measure, "status": status, "dueDate": due.date().isoformat()})
    closed = [c for c in case_rows if c["status"] in ("closed", "court")]
    for c in closed[:: max(1, len(closed) // 300)][:300]:
        cause, kind, ag, measure = CAUSES[c["crimeType"]][0]
        n += 1
        st = "done" if c["status"] == "closed" else "in_progress"
        out.append({"id": f"cause:{n:05d}", "caseId": c["id"], "mahallaId": c["mahallaId"], "districtId": c["districtId"],
                    "cause": cause, "kind": kind, "agency": agency[ag], "official": investigator_name(rng), "measure": measure,
                    "status": st, "dueDate": (datetime.fromisoformat(c["openedAt"]) + timedelta(days=90)).date().isoformat()})
    return out


def alerts(w, onto, risks, cases, cam_name) -> list[dict]:
    out = []
    # C: watch-listed vehicle passing cameras in the last 24 h
    vid = ids.plate_id(ids.C_PLATE)
    passes = [{"at": e[0], "related": [e[2]]} for e in onto.events.get(vid, []) if e[1] == "pv"
              and e[0] >= (NOW - timedelta(hours=24)).isoformat()]
    for k, e in enumerate(passes[-3:]):
        cam = e["related"][0]
        o = onto.objects[cam]
        out.append({"id": f"alert:C{k + 1}", "at": e["at"], "kind": "watchlist_camera",
                    "severity": "high" if k == len(passes[-3:]) - 1 else "medium",
                    "title": f"Qidiruvdagi avtomobil {ids.C_PLATE} kamerada", "detail": f"{cam_name[cam]}, {e['at'][11:16]}",
                    "objectIds": [vid, cam], "regionId": o.get("regionId"), "districtId": o.get("districtId")})
    # linked cases across districts
    by_id = {c["id"]: c for c in cases}
    n = 0
    for c in cases:
        if not c["linkedCaseIds"]:
            continue
        other = [by_id[x] for x in c["linkedCaseIds"] if x in by_id]
        if not any(o["districtId"] != c["districtId"] for o in other):
            continue
        if c["id"] != "case:A1" and (n >= 25 or c["openedAt"] < (NOW - timedelta(days=120)).isoformat()):
            continue
        n += 1
        via = sorted({v for e in c["linkEvidence"] for v in e["via"]})
        sev = "high" if c["id"] == "case:A1" else "medium"
        out.append({"id": f"alert:L{n:03d}" if c["id"] != "case:A1" else "alert:A1", "at": c["openedAt"],
                    "kind": "linked_cases", "severity": sev,
                    "title": f"Boğliq işlar: {len(other) + 1} ta iş, {len({o['districtId'] for o in other + [c]})} ta tuman",
                    "detail": c["linkEvidence"][0]["reason"], "objectIds": [c["id"], *c["linkedCaseIds"], *via],
                    "regionId": c["regionId"], "districtId": c["districtId"], "mahallaId": c.get("mahallaId")})
    # forecast spikes
    n = 0
    for r in risks:
        if not r["_spike"]:
            continue
        special = r["mahallaId"] == ids.D_MAHALLA
        if not special and n >= 40:
            continue
        n += 1
        rise = r["drivers"][0]["value"]
        out.append({"id": "alert:D1" if special else f"alert:F{n:03d}", "at": (NOW - timedelta(hours=3)).isoformat(),
                    "kind": "forecast_spike", "severity": "high" if special or rise >= 4 else "medium",
                    "title": f"Prognoz: {r['name']}da {CRIME_LABEL[r['topCrimeType']].lower()} keskin ösadi",
                    "detail": f"Keyingi oy odatdagidan {num_uz(rise)} baravar köp kutilmoqda; mahalla qizil toifaga ötdi.",
                    "objectIds": [f"mahalla:{r['mahallaId']}"], "regionId": r["regionId"], "districtId": r["districtId"],
                    "mahallaId": r["mahallaId"]})
    # B: complaints mentioning numbers already seen in earlier complaints
    first_seen: dict[str, int] = {}
    hits = []
    comp = sorted((o for o in onto.objects.values() if o["type"] == "complaint"), key=lambda o: (o["props"]["at"]["value"], o["id"]))
    mentions: dict[str, list[str]] = {}
    for (a, b, t) in onto.links:
        if t == "mentioned_in" and b.startswith("complaint:"):
            mentions.setdefault(b, []).append(a)
    for o in comp:
        ms = sorted(mentions.get(o["id"], []))
        repeat = [m for m in ms if first_seen.get(m, 0) >= 2]
        for m in ms:
            first_seen[m] = first_seen.get(m, 0) + 1
        if repeat:
            hits.append((o, repeat))
    b_hits = [h for h in hits if h[0]["id"] in ids.B_COMPLAINTS]
    other_hits = [h for h in hits if h[0]["id"] not in ids.B_COMPLAINTS][-10:]
    for k, (o, rep) in enumerate(b_hits[-1:] + other_hits):
        at = o["props"]["at"]["provenance"][0][3] or o["props"]["at"]["value"]
        label = ", ".join(mask_phone(x.split(":", 1)[1]) if x.startswith("phone:") else onto.objects[x]["label"] for x in rep)
        out.append({"id": "alert:B1" if k == 0 and b_hits else f"alert:M{k:03d}", "at": at,
                    "kind": "new_complaint_match", "severity": "high" if k == 0 and b_hits else "low",
                    "title": "Yangi murojaat avvalgi murojaatlardagi raqamlar bilan mos keldi",
                    "detail": f"Takrorlangan: {label}", "objectIds": [o["id"], *rep],
                    "regionId": o.get("regionId"), "districtId": o.get("districtId")})
    out.sort(key=lambda a: (a["at"], a["id"]), reverse=True)
    return [{k: v for k, v in a.items() if v is not None} for a in out]


def watchlist(w) -> list[dict]:
    rng = stream(w.seed, "watchlist")
    rows = [(ids.plate_id(ids.C_PLATE), "Öğirlangan transport vositasi sifatida qidiruvda", 6),
            (f"phone:{ids.A_PHONE_SHARED}", "Ikki tumandagi öğirlik işlarida qayd etilgan raqam", 2),
            (ids.plate_id(ids.A_PLATE), "Üç öğirlik joyi yaqinida kamerada qayd etilgan avtomobil", 1),
            (f"person:{ids.A_PINFL[0]}", "Öğirlik işlari böyiça gumonlanuvçi", 2)]
    rows += [(f"phone:{p}", "Kiberfiribgarlik murojaatlarida takrorlangan raqam", 9) for p in ids.B_PHONES]
    rows += [(f"card:{c}", "Firibgarlik pullari tuşgan karta", 9) for c in ids.B_CARDS + ids.B_COLLECTORS]
    return [{"objectId": oid, "reason": reason, "addedAt": (NOW - timedelta(days=days, hours=int(rng.integers(0, 12)))).isoformat(),
             "addedBy": investigator_name(rng)} for oid, reason, days in rows]


def scenarios(w) -> list[dict]:
    o = ids.object_ids()
    b = w.scenario["B"]
    dmg = f"{b['damage']:,}".replace(",", " ")
    return [
        {"id": "A", "title": "Bir guruh, üç tuman",
         "summary": "Olmazor, Çilonzor va Yunusobodda üç öğirlik, üç tergovçi. Bitta telefon ikki işda, bitta avtomobil üç "
                    "voqea joyi yaqinida kamerada. Semurg ularni 5 kişilik bitta guruhga boğlaydi.",
         "entryRoute": "/ishlar/case:A1", "objectIds": o["A"]},
        {"id": "B", "title": "Kiberfiribgarlik tarmoği",
         "summary": f"Turli viloyatlardan 40 ta murojaat 5 ta telefon va 3 ta kartani tilga oladi; ötkazmalar 2 ta kartada "
                    f"yiğiladi. Jami zarar {dmg} söm.",
         "entryRoute": f"/obyekt/phone/phone:{ids.B_PHONES[0]}", "objectIds": o["B"]},
        {"id": "C", "title": "Qidiruvdagi avtomobil",
         "summary": f"Qidiruvdagi {ids.C_PLATE} Xavfsiz şahar kamerasidan ötdi: ogohlantiriş avtomobil kartoçkasini, egasini "
                    "va oxirgi 24 soatlik yönalişni xaritada oçadi.",
         "entryRoute": f"/obyekt/vehicle/{ids.plate_id(ids.C_PLATE)}", "objectIds": o["C"]},
        {"id": "D", "title": "Qizil mahalla",
         "summary": "Olmazordagi mahallada köçadagi öğirlik prognozi çegaradan oşdi: mahalla qizil toifaga ötdi, tavsiyalar "
                    "va sabablar reyestri yozuvi bor.",
         "entryRoute": f"/prognoz?scope=mahalla&id={ids.D_MAHALLA}&type=street_theft", "objectIds": o["D"]},
    ]


def audit_seed(w) -> list[dict]:
    rng = stream(w.seed, "audit")
    users = [("t.karimova", "Tergovçi"), ("a.rasulov", "Tergovçi"), ("d.nazarova", "Tahlilçi"), ("b.usmonov", "Rahbar"),
             ("s.ismoilova", "Auditor")]
    acts = [("search", "Şerzod Karimov", None), ("view", "case:A1", None),
            ("unmask", f"person:{ids.A_PINFL[0]}", "Jinoyat işi TK-2026 böyiça tergov harakatlari"),
            ("view", f"phone:{ids.A_PHONE_SHARED}", None), ("merge_cases", "case:A1", "Bir guruh tomonidan sodir etilgan"),
            ("search", "01 B 707 SA", None), ("ack_alert", "alert:C1", None), ("view", f"mahalla:{ids.D_MAHALLA}", None),
            ("export", "risk/mahallas.json", "Hokimlik uçun haftalik hisobot"),
            ("unmask", f"phone:{ids.B_PHONES[0]}", "Kiberfiribgarlik murojaatlari böyiça tekşiruv")]
    out = []
    for k in range(40):
        a, target, purpose = acts[k % len(acts)]
        u, role = users[int(rng.integers(len(users)))] if a != "unmask" else users[k % 2]
        row = {"id": f"audit:{k + 1:04d}", "at": (NOW - timedelta(hours=2 * (40 - k), minutes=int(rng.integers(0, 60)))).isoformat(),
               "user": u, "role": role, "action": a, "target": target}
        if purpose:
            row["purpose"] = purpose
        out.append(row)
    return out
