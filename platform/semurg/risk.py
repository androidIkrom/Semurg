"""Mahalla risk (yaşil / sariq / qizil): forecast against the mahalla's own history plus social factors.

score = 100 x weighted percentile rank of: forecast rise of the worst crime type (35 %), forecast crimes per 1,000
residents (25 %), share of youth without work (15 %), previously convicted per 1,000 (15 %), people on probation per
1,000 (10 %). Red: top 4 % of scores, or a forecast spike (worst type at least 2.5x its usual level for that month and
at least 3 cases expected). Yellow: next 16 %. Green: the rest.
"""

from __future__ import annotations

import numpy as np

from .activity import CRIME_LABEL

AGENCY = {
    "patrol": "IIV Jamoat xavfsizligi departamenti", "hokim": "Tuman hokimligi",
    "inspector": "Profilaktika inspektori", "guard": "IIV Qöriqlaş xizmati", "cyber": "IIV Kiberxavfsizlik markazi",
    "cbu": "Markaziy bank", "drugs": "IIV Giyohvandlikka qarşi kuraş boşqarmasi", "traffic": "IIV YHXB",
    "family": "Mahalla va oila vazirligi", "jobs": "Bandlik va kambağallikni qisqartiriş vazirligi",
    "probation": "IIV Probatsiya xizmati", "youth": "Yoşlar işlari agentligi",
}
TEMPLATES = {
    "street_theft": [("Keçki soatlarda piyoda patrul marşrutlarini mahalla köçalariga yönaltiriş", "patrol"),
                     ("Köça yoritgiçlari va Xavfsiz şahar kameralarini qöşimça örnatiş", "hokim"),
                     ("Avval sudlanganlar va yoşlar bilan profilaktik suhbatlar", "inspector")],
    "theft": [("Turar joylarni qöriqlaş signalizatsiyasiga ulaşni targʼib qiliş", "guard"),
              ("Kirish yöllari va hovlilarga kamera örnatiş", "hokim")],
    "fraud": [("Aholi uçun firibgarlik usullari haqida tuşuntiriş uçraşuvlari", "inspector"),
              ("Şubhali ötkazmalarni tez blokirovka qiliş tartibini banklar bilan kelişiş", "cbu")],
    "cyber_fraud": [("Kiberfiribgarlik belgilari haqida mahalla Telegram guruhlarida ogohlantiriş", "cyber"),
                    ("Şubhali kartalar va raqamlar röyxatini banklar va operatorlarga yuboriş", "cbu")],
    "robbery": [("Tungi patrul va tezkor javob guruhlarini kuçaytiriş", "patrol"),
                ("Savdo nuqtalarini xavfsizlik tugmasiga ulaş", "guard")],
    "assault": [("Janjal bölgan oilalar va şaxslar bilan individual profilaktika", "inspector"),
                ("Dam oliş maskanlarida jamoat tartibini nazorat qiliş", "patrol")],
    "drugs": [("Yoşlar orasida giyohvandlikka qarşi targʼibot tadbirlari", "youth"),
              ("Tarqatiş nuqtalarini aniqlaş böyiça tezkor tadbirlar", "drugs")],
    "vehicle_theft": [("Avtoturargohlarni kamera va yoritiş bilan taʼminlaş", "hokim"),
                      ("Qidiruvdagi avtomobillar röyxatini ANPR tizimiga ulaş", "traffic")],
    "hooliganism": [("Yoşlarni sport va tögaraklarga jalb qiliş", "youth"),
                    ("Jamoat joylarida keçki patrulni kuçaytiriş", "patrol")],
    "domestic": [("Oilaviy nizoli xonadonlar bilan psixolog va inspektor işi", "family"),
                 ("Himoya orderi berilganlar ustidan nazorat", "inspector")],
    "other": [("Mahalla yettiligi bilan haftalik xavfsizlik yiğilişi", "family")],
}
FACTOR_RECS = {"youthNoWork": ("Işsiz yoşlarni bandlik va kasb-hunar dasturlariga jalb qiliş", "jobs"),
               "probation": ("Probatsiya nazoratidagilar bilan individual profilaktik iş", "probation")}
SPIKE_RATIO, SPIKE_MIN = 2.5, 3.0


def num_uz(x: float, nd: int = 1) -> str:
    """Number for Uzbek text: decimal comma, trailing zeros dropped (4,99; 5; 23,3)."""
    t = f"{x:.{nd}f}".rstrip("0").rstrip(".")
    return t.replace(".", ",")


def _rank(x: np.ndarray) -> np.ndarray:
    order = np.argsort(np.argsort(x, kind="stable"), kind="stable")
    return order / max(len(x) - 1, 1)


def compute(w, agg, fc) -> list[dict]:
    mh = w.mahallas
    pop = np.array([m.population for m in mh], dtype=float)
    nxt, hist = fc.mahalla_next, fc.mahalla_hist_mean              # [m, t]
    ratio = (nxt + 0.5) / (hist + 0.5)
    excess = nxt - hist
    top = np.argmax(excess, axis=1)
    worst_ratio = ratio[np.arange(len(mh)), top]
    rate = nxt.sum(axis=1) * 12 / pop * 1000
    youth = np.array([m.factors["youthNoWork"] for m in mh])
    conv = np.array([m.factors["convicted"] for m in mh]) / pop * 1000
    prob = np.array([m.factors["probation"] for m in mh]) / pop * 1000
    score = 100 * (0.35 * _rank(worst_ratio) + 0.25 * _rank(rate) + 0.15 * _rank(youth) + 0.15 * _rank(conv)
                   + 0.10 * _rank(prob))
    spike = (worst_ratio >= SPIKE_RATIO) & (nxt[np.arange(len(mh)), top] >= SPIKE_MIN)
    red_cut, yellow_cut = np.quantile(score, 0.96), np.quantile(score, 0.80)
    types = agg.types
    out = []
    for i, m in enumerate(mh):
        s = float(score[i])
        if spike[i]:
            s = max(s, red_cut + (100 - red_cut) * 0.5)
        cat = "red" if s >= red_cut or spike[i] else ("yellow" if s >= yellow_cut else "green")
        t = types[int(top[i])]
        recs = [{"text": txt, "agency": AGENCY[a]} for txt, a in TEMPLATES[t]][: {"green": 1, "yellow": 2}.get(cat, 9)]
        if youth[i] > 0.22 and cat != "green":
            recs.append({"text": FACTOR_RECS["youthNoWork"][0], "agency": AGENCY[FACTOR_RECS["youthNoWork"][1]]})
        if prob[i] > 1.2 and cat != "green":
            recs.append({"text": FACTOR_RECS["probation"][0], "agency": AGENCY[FACTOR_RECS["probation"][1]]})
        out.append({
            "mahallaId": m.id, "districtId": m.districtId, "regionId": m.regionId, "name": m.name,
            "category": cat, "score": round(min(s, 100.0), 1),
            "drivers": [
                {"key": "forecastRise", "label": "Prognoz ösişi, baravar", "value": round(float(worst_ratio[i]), 2)},
                {"key": "ratePer1k", "label": "Jinoyat / 1000 kişi", "value": round(float(rate[i]), 1)},
                {"key": "youthNoWork", "label": "Işsiz yoşlar, %", "value": round(float(youth[i]) * 100, 1)},
                {"key": "convicted", "label": "Sudlanganlar / 1000", "value": round(float(conv[i]), 1)},
                {"key": "probation", "label": "Probatsiya / 1000", "value": round(float(prob[i]), 1)},
            ],
            "topCrimeType": t, "recommendations": recs, "_spike": bool(spike[i]),
        })
    out.sort(key=lambda r: (-r["score"], r["mahallaId"]))
    return out


def reasons(r: dict) -> list[str]:
    d = {x["key"]: x for x in r["drivers"]}
    out = [f"Prognoz ösişi ({CRIME_LABEL[r['topCrimeType']].lower()}): {num_uz(d['forecastRise']['value'])} baravar"]
    if d["youthNoWork"]["value"] > 22:
        out.append(f"Işsiz yoşlar ulushi yuqori: {num_uz(d['youthNoWork']['value'])} %")
    out.append(f"Kutilayotgan jinoyatlar: {num_uz(d['ratePer1k']['value'])} / 1000 kişi yiliga")
    return out
