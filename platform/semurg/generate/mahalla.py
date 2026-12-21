"""Mahallalar reyestri (hokimliklar): mahallas with population and social risk factors."""

from ..rng import stream

ID, NAME, AGENCY = "mahalla", "Mahallalar reyestri", "Hokimliklar / Mahalla va oila vazirligi"
FIELDS = [("mfy_id", "mahalla.id"), ("nomi", "mahalla.name"), ("aholi_soni", "mahalla.population"),
          ("yoshlar_ishsiz_ulushi", "mahalla.youthNoWork"), ("probatsiya", "mahalla.probation"),
          ("sudlanganlar", "mahalla.convicted")]


def records(w):
    stream(w.seed, ID)
    return [{"_id": m.id, "mfy_id": m.id, "nomi": m.name, "tuman": m.districtId, "viloyat": m.regionId,
             "aholi_soni": m.population, "markaz": list(m.center), "yoshlar_ishsiz_ulushi": m.factors["youthNoWork"],
             "probatsiya": m.factors["probation"], "sudlanganlar": m.factors["convicted"]} for m in w.mahallas]
