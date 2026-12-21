"""The committed video bundle (web/public/video/) matches the agreed schema and publishes no face vectors."""

import json
from pathlib import Path

import numpy as np
import pytest

from semurg.video.schema import CLIP_KEYS, COLOURS, TRACK_KEYS, cosine, similar_items

VIDEO = Path(__file__).resolve().parents[2] / "web" / "public" / "video"


def load(name):
    return json.loads((VIDEO / name).read_text("utf-8"))


@pytest.fixture(scope="module")
def index():
    return load("index.json")


def test_index_schema(index):
    assert {"version", "generatedAt", "note", "clips", "tracks"} <= set(index)
    clips = {c["id"]: c for c in index["clips"]}
    for c in index["clips"]:
        assert list(c) == CLIP_KEYS
        assert c["cameraId"].startswith("camera:K") and c["tumanId"].startswith("TK-")
        assert c["startTs"].startswith("2026-12-20T")
        if "SA" in c["licence"] and not index["version"].startswith("stub"):
            assert "ostida" in c["licence"]  # derived files carry the share-alike licence
    for t in index["tracks"]:
        assert list(t) == TRACK_KEYS
        assert t["clipId"] in clips and 0 <= t["t0"] <= t["t1"] <= clips[t["clipId"]]["durationS"] + 0.5
        assert set(t["attrs"]) == {"upper", "lower"} and set(t["attrs"].values()) <= set(COLOURS)
        assert 0 < t["conf"] <= 1 and isinstance(t["hasFace"], bool)
        for b in t["boxes"]:
            assert len(b) == 5 and all(0 <= v <= 1 for v in b[1:]) and b[3] > 0 and b[4] > 0
    assert len({t["id"] for t in index["tracks"]}) == len(index["tracks"])


def test_tracks_are_anonymous(index):
    text = json.dumps(index, ensure_ascii=False)
    for marker in ("person:", "case:", "suspect", "complaint:"):
        assert marker not in text


def test_files_exist(index):
    if index["version"].startswith("stub"):
        pytest.skip("stub bundle has no media")
    for c in index["clips"]:
        assert (VIDEO / c["src"]).stat().st_size > 0
    for t in index["tracks"]:
        assert (VIDEO / t["thumb"]).stat().st_size > 0
    assert (VIDEO / "SOURCES.md").exists()
    total = sum(f.stat().st_size for f in VIDEO.rglob("*") if f.is_file())
    assert total <= 40e6


def test_faces_publish_scores_only(index):
    faces = load("faces.json")
    assert set(faces) == {"model", "metric", "threshold", "items"} and faces["metric"] == "cosine"
    ids = {t["id"] for t in index["tracks"]}
    clip_of = {t["id"]: t["clipId"] for t in index["tracks"]}
    with_face = {t["id"] for t in index["tracks"] if t["hasFace"]}
    for it in faces["items"]:
        assert set(it) == {"trackId", "similar"} and it["trackId"] in with_face
        assert len(it["similar"]) <= 10
        for s in it["similar"]:
            assert set(s) == {"trackId", "score", "sameClip"} and s["trackId"] in ids and s["trackId"] != it["trackId"]
            assert s["sameClip"] == (clip_of[s["trackId"]] == clip_of[it["trackId"]])
            assert faces["threshold"] <= s["score"] <= 1 and round(s["score"], 2) == s["score"]
    assert "emb" not in json.dumps(faces) and "vector" not in json.dumps(faces)


def test_cosine_of_identical_embeddings_is_one():
    v = np.random.default_rng(0).normal(size=128)
    assert abs(cosine(v, v) - 1) < 1e-12
    assert abs(cosine(v, -v) + 1) < 1e-12


def test_similar_items_threshold_and_order():
    rng = np.random.default_rng(1)
    a = rng.normal(size=128)
    embs = {"t1": a, "t2": a + 0.1 * rng.normal(size=128), "t3": rng.normal(size=128)}
    items = {i["trackId"]: i["similar"] for i in similar_items(embs, 0.5)}
    assert [s["trackId"] for s in items["t1"]] == ["t2"] and items["t3"] == []
