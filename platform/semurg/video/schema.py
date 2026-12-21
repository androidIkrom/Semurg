"""Shapes of web/public/video/index.json and faces.json, and the int8 embedding codec the browser decodes."""

from __future__ import annotations

import base64

import numpy as np

COLOURS = ["qora", "oq", "kulrang", "qizil", "kök", "yaşil", "sariq", "jigarrang", "bejeviy"]
DIM = 128
CLIP_KEYS = ["id", "src", "cameraId", "cameraLabel", "tumanId", "startTs", "durationS", "width", "height", "licence",
             "author", "sourceUrl"]
TRACK_KEYS = ["id", "clipId", "t0", "t1", "boxes", "conf", "attrs", "hasFace", "thumb"]
NOTE = ("Haqiqiy köça videolari (litsenziyasi SOURCES.md da); yuzlar xiralaştirilgan. Kamera joyi va vaqti şartli "
        "(sintetik). Kuzatuvlar anonim, hec bir şaxs, iş yoki gumonlanuvçiga boğlanmagan.")


def encode(vec) -> str:
    """L2-normalise, scale by 127, round to int8, base64."""
    v = np.asarray(vec, dtype=np.float64)
    v = v / (np.linalg.norm(v) or 1.0)
    return base64.b64encode(np.clip(np.round(v * 127), -127, 127).astype(np.int8).tobytes()).decode("ascii")


def decode(s: str) -> np.ndarray:
    return np.frombuffer(base64.b64decode(s), dtype=np.int8).astype(np.float64) / 127.0


def cosine(a: str, b: str) -> float:
    x, y = decode(a), decode(b)
    return float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y)))
