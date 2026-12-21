"""Avtotransport reyestri (YHXB): plates, owners in upper-case 1995 Latin, PINFL mostly present."""

from ..rng import stream
from .common import noisy_name

ID, NAME, AGENCY = "avto", "Avtotransport reyestri", "IIV YHXB"
FIELDS = [("davlat_raqami", "vehicle.plate"), ("egasi_fio", "person.fullName"), ("egasi_pinfl", "person.pinfl"),
          ("marka", "vehicle.brand"), ("model", "vehicle.model"), ("rang", "vehicle.color"), ("yil", "vehicle.year")]


def records(w):
    rng = stream(w.seed, ID)
    out = []
    for i, plate in enumerate(sorted(w.vehicles)):
        v = w.vehicles[plate]
        o = v["owner"]
        out.append({"_id": f"YH{i + 1:07d}", "_truth": o.pinfl, "davlat_raqami": plate,
                    "egasi_fio": noisy_name(o, rng, old=1.0, swap=0.7, upper=True, patronymic=True),
                    "egasi_pinfl": o.pinfl if rng.random() < 0.9 else None, "egasi_tug_sana": o.birth.isoformat(),
                    "marka": v["brand"], "model": v["model"], "rang": v["color"], "yil": v["year"]})
    return out
