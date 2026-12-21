"""Shapes of web/public/video/index.json and faces.json, and the offline face-similarity helpers.

Face embeddings are biometric data of real passers-by: they are computed offline, used only to score track pairs,
and never written to the repo or the published output. faces.json carries only the precomputed similarity.
"""

from __future__ import annotations

import numpy as np

COLOURS = ["qora", "oq", "kulrang", "qizil", "kök", "yaşil", "sariq", "jigarrang", "bejeviy"]
DIM = 128
CLIP_KEYS = ["id", "src", "cameraId", "cameraLabel", "tumanId", "startTs", "durationS", "width", "height", "licence",
             "author", "sourceUrl"]
TRACK_KEYS = ["id", "clipId", "t0", "t1", "boxes", "conf", "attrs", "hasFace", "thumb"]
NOTE = ("Haqiqiy köça videolari (litsenziyasi SOURCES.md da); yuzlar xiralaştirilgan. Kamera joyi va vaqti şartli "
        "(sintetik). Kuzatuvlar anonim, hec bir şaxs, iş yoki gumonlanuvçiga boğlanmagan.")


FACE_MODEL, METRIC, TOP_K = "SFace 2021dec", "cosine", 10


def normalise(vec) -> np.ndarray:
    v = np.asarray(vec, dtype=np.float64)
    return v / (np.linalg.norm(v) or 1.0)


def cosine(a, b) -> float:
    return float(normalise(a) @ normalise(b))


def derived_licence(lic: str) -> str:
    """Licence text for a published clip: share-alike sources pass their licence on to the derived clip and thumbs."""
    if "SA" in lic.upper():
        return f"{lic}; kesilgan, kiçraytirilgan, yuzlari xiralaştirilgan klip va rasmlar ham {lic} ostida"
    return lic


def add_same_clip(faces: dict, index: dict) -> dict:
    """Mark each similar item with sameClip, so a match across clips can be shown as weaker evidence."""
    clip_of = {t["id"]: t["clipId"] for t in index["tracks"]}
    for it in faces["items"]:
        it["similar"] = [{"trackId": s["trackId"], "score": s["score"], "sameClip": clip_of[s["trackId"]] == clip_of[it["trackId"]]}
                         for s in it["similar"]]
    return faces


def similar_items(embs: dict[str, np.ndarray], threshold: float, top_k: int = TOP_K) -> list[dict]:
    """[{trackId, similar: [{trackId, score}]}] for every face track: its top_k most similar other face tracks with a
    score at or above the threshold, score rounded to 2 decimals. Only these scores are published."""
    ids = sorted(embs)
    if not ids:
        return []
    m = np.stack([normalise(embs[i]) for i in ids])
    sim = m @ m.T
    out = []
    for a, tid in enumerate(ids):
        order = [b for b in np.argsort(-sim[a], kind="stable") if b != a and sim[a, b] >= threshold][:top_k]
        out.append({"trackId": tid, "similar": [{"trackId": ids[b], "score": round(float(sim[a, b]), 2)} for b in order]})
    return out
