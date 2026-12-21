"""Xavfsiz şahar (ANPR): cameras and plate recognitions (plates as read, no spaces)."""

from ..rng import stream
from .common import iso

ID, NAME, AGENCY = "kamera", "Xavfsiz şahar (ANPR)", "IIV Xavfsiz şahar markazi"
FIELDS = [("kamera_id", "camera.id"), ("joylashuv", "camera.name"), ("lat/lon", "camera.geo"),
          ("raqam", "vehicle.plate"), ("vaqt", "event.at")]


def records(w):
    stream(w.seed, ID)
    cams = [{"_id": c.id.split(":", 1)[1], "kamera_id": c.id.split(":", 1)[1], "joylashuv": c.name, "tuman": c.district["id"],
             "lat": c.geo[0], "lon": c.geo[1]} for c in w.cameras]
    passes = [{"_id": f"P{i + 1:08d}", "kamera_id": cam.split(":", 1)[1], "raqam": plate.replace(" ", ""),
               "vaqt": iso(t)} for i, (cam, plate, t) in enumerate(w.passes)]
    return cams, passes
