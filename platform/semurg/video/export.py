"""Run detection on the cut clips and write the published video bundle (offline, not in CI).

    python -m semurg.video.fetch     # once: download and cut
    python -m semurg.video.export    # -> web/public/video/{clips/*.mp4, thumbs/*.jpg, index.json, faces.json, SOURCES.md}

Privacy: every published pixel has faces blurred (YuNet boxes from the frame and its neighbours, plus the head region
of every detected person). Face embeddings exist only in this process's memory; faces.json gets similarity scores.
Tracks are anonymous and are never linked to synthetic persons, cases or suspects.
"""

from __future__ import annotations

import json
import subprocess
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np

from . import detect as D
from .schema import FACE_MODEL, METRIC, NOTE, add_same_clip, derived_licence, similar_items

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / "platform" / ".cache" / "video"
OUT = ROOT / "web" / "public" / "video"
DEBUG = ROOT / "platform" / "out" / "video_debug"
VERSION = "1"
GENERATED = "2026-12-21T18:00:00+05:00"
FACE_THRESHOLD = 0.363          # SFace cosine threshold for "same person" (OpenCV reference value)
FACE_DILATE = 3                 # frames: a face box also blurs the 3 frames before and after
CRF = 28


def blur_box(img: np.ndarray, x: float, y: float, w: float, h: float, grow: float = 0.3) -> None:
    H, W = img.shape[:2]
    cx, cy = x + w / 2, y + h / 2
    w, h = w * (1 + grow), h * (1 + grow)
    x0, y0, x1, y1 = int(max(0, cx - w / 2)), int(max(0, cy - h / 2)), int(min(W, cx + w / 2)), int(min(H, cy + h / 2))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return
    roi = img[y0:y1, x0:x1]
    small = cv2.resize(roi, (max(1, (x1 - x0) // 10), max(1, (y1 - y0) // 10)), interpolation=cv2.INTER_AREA)
    k = max(3, ((min(x1 - x0, y1 - y0) // 2) | 1))
    img[y0:y1, x0:x1] = cv2.GaussianBlur(cv2.resize(small, (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR), (k, k), 0)


def head_box(box) -> tuple:
    x, y, w, h = box
    hw = min(w * 0.7, h * 0.22)
    return (x + w / 2 - hw / 2, y, hw, h * 0.2)


def interp_boxes(t: D.Track) -> dict[int, tuple]:
    """Per-frame boxes between the track's sampled detections (linear)."""
    out = {}
    for a, b in zip(t.dets, t.dets[1:], strict=False):
        for f in range(a.frame, b.frame):
            u = (f - a.frame) / (b.frame - a.frame)
            out[f] = tuple((1 - u) * p + u * q for p, q in zip(a.box, b.box, strict=True))
    out[t.dets[-1].frame] = t.dets[-1].box
    return out


def best_embedding(t: D.Track, n: int = 5) -> np.ndarray | None:
    faces = sorted((d for d in t.dets if d.emb is not None), key=lambda d: -d.face[1] * d.face[0][2])[:n]
    if not faces:
        return None
    m = np.mean([d.emb for d in faces], axis=0)
    return m / (np.linalg.norm(m) or 1.0)


def process(src: dict, yolox: D.Yolox, faces: D.Faces, embs: dict) -> tuple[dict, list[dict]]:
    cid = src["id"]
    path = CACHE / "cut" / f"{cid}.mp4"
    r = D.analyse(path, yolox, faces)
    W, H = r.width, r.height
    tracks = sorted(r.tracks, key=lambda t: (t.dets[0].frame, t.dets[0].box[0]))
    rows, thumb_at, heads = [], {}, {}
    for n, t in enumerate(tracks, 1):
        tid = f"trk-{cid}-{n:02d}"
        for f, b in interp_boxes(t).items():
            heads.setdefault(f, []).append(head_box(b))
        # thumbnail: the largest confident box away from the frame edge
        pick = max(t.dets, key=lambda d: d.box[3] * d.conf * (0.5 if d.box[0] < 2 or d.box[0] + d.box[2] > W - 2 else 1))
        thumb_at.setdefault(pick.frame, []).append((tid, pick.box))
        e = best_embedding(t)
        if e is not None:
            embs[tid] = e
        rows.append({"id": tid, "clipId": cid, "t0": round(t.dets[0].frame / r.fps, 2), "t1": round(t.dets[-1].frame / r.fps, 2),
                     "boxes": [[round(d.frame / r.fps, 2), round(d.box[0] / W, 4), round(d.box[1] / H, 4),
                                round(d.box[2] / W, 4), round(d.box[3] / H, 4)] for d in t.dets],
                     "conf": round(float(np.mean([d.conf for d in t.dets])), 2),
                     "attrs": {"upper": D.vote([d.colours[0] for d in t.dets]), "lower": D.vote([d.colours[1] for d in t.dets])},
                     "hasFace": e is not None, "thumb": f"thumbs/{tid}.jpg"})
    # every person box at the low threshold (also those too short for a track) blurs its head around its frame
    half = max(1, round(r.fps / D.SAMPLE_FPS))
    for f, boxes in r.person_heads:
        for g in range(max(0, f - half), min(r.n_frames, f + half + 1)):
            heads.setdefault(g, []).extend(head_box(b) for b in boxes)
    debug_frame = max(thumb_at, key=lambda f: len(thumb_at[f])) if thumb_at else 0
    write_clip(path, OUT / "clips" / f"{cid}.mp4", r, heads, thumb_at, rows, debug_frame, r.fps)
    clip = {"id": cid, "src": f"clips/{cid}.mp4", "cameraId": src["cameraId"], "cameraLabel": src["cameraLabel"],
            "tumanId": src["tumanId"], "startTs": src["startTs"], "durationS": round(r.n_frames / r.fps, 2),
            "width": W, "height": H, "licence": derived_licence(src["licence"]), "author": src["author"], "sourceUrl": src["page"]}
    return clip, rows


def write_clip(src: Path, dest: Path, r: D.ClipResult, heads: dict, thumb_at: dict, rows: list[dict], debug_frame: int,
               fps: float) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    (OUT / "thumbs").mkdir(parents=True, exist_ok=True)
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{r.width}x{r.height}",
                            "-r", str(fps), "-i", "-", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", str(CRF),
                            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dest)], stdin=subprocess.PIPE)
    cap = cv2.VideoCapture(str(src))
    n = len(r.faces_per_frame)
    for i in range(n):
        ok, frame = cap.read()
        if not ok:
            break
        for j in range(max(0, i - FACE_DILATE), min(n, i + FACE_DILATE + 1)):
            for x, y, w, h in r.faces_per_frame[j]:
                blur_box(frame, x, y, w, h)
        for b in heads.get(i, []):
            blur_box(frame, *b, grow=0.35)
        for tid, (x, y, w, h) in thumb_at.get(i, []):
            pad = 0.06 * h
            crop = frame[int(max(0, y - pad)):int(min(r.height, y + h + pad)), int(max(0, x - pad)):int(min(r.width, x + w + pad))]
            th = 160
            crop = cv2.resize(crop, (max(1, round(crop.shape[1] * th / crop.shape[0])), th), interpolation=cv2.INTER_AREA)
            cv2.imwrite(str(OUT / "thumbs" / f"{tid}.jpg"), crop, [cv2.IMWRITE_JPEG_QUALITY, 82])
        if i == debug_frame:
            dbg = frame.copy()
            t = i / fps
            for row in rows:
                for bt, bx, by, bw, bh in row["boxes"]:
                    if abs(bt - t) < 0.11:
                        p0 = (int(bx * r.width), int(by * r.height))
                        p1 = (int((bx + bw) * r.width), int((by + bh) * r.height))
                        cv2.rectangle(dbg, p0, p1, (0, 255, 255), 2)
                        tag = f"{row['id'][-2:]} {row['attrs']['upper']}/{row['attrs']['lower']}" + (" F" if row["hasFace"] else "")
                        cv2.putText(dbg, tag,
                                    (p0[0], max(12, p0[1] - 4)), 0, 0.45, (0, 255, 255), 1)
            DEBUG.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(DEBUG / f"{dest.stem}.jpg"), dbg)
        enc.stdin.write(frame.tobytes())
    cap.release()
    enc.stdin.close()
    if enc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {dest}")


def sources_md(srcs: list[dict]) -> str:
    lines = ["# Video sources", "",
             "Real open-licence footage is a user-approved exception to the synthetic-only rule; no biometric vectors are published.",
             "",
             "All clips are from Wikimedia Commons. Changes for every clip: cut to the time range below, scaled to 1280 px "
             "wide at 25 fps, audio removed, every face blurred (YuNet face boxes expanded 30 %, plus the head region of "
             "every detected person), re-encoded as H.264 (CRF 28). The camera id, district and time in index.json are "
             "synthetic and conditional; the real places are listed here.", "",
             "Licence of the published files: every source is CC BY-SA, so each derived clip and its thumbnails (cut, "
             "scaled, faces blurred) are released under the same CC BY-SA version as their source, with the attribution "
             "below (author, title, link). Semurg's code is not covered by this.", "",
             "| clip | title | author | licence | source | cut |", "| --- | --- | --- | --- | --- | --- |"]
    for s in srcs:
        lines.append(f"| {s['id']} | {s['title']} | {s['author']} | [{s['licence']}]({s['licenceUrl']}) | {s['page']} | "
                     f"{s['start']} s - {s['start'] + s['length']} s |")
    lines += ["", "## Models", "",
              "| model | use | licence |", "| --- | --- | --- |",
              "| YOLOX-S `object_detection_yolox_2022nov.onnx` (opencv_zoo) | person detection, 5 fps | Apache-2.0 |",
              "| YuNet `face_detection_yunet_2023mar.onnx` (opencv_zoo) | face detection for blurring and matching | Apache-2.0 |",
              "| SFace `face_recognition_sface_2021dec.onnx` (opencv_zoo) | face similarity, computed offline | Apache-2.0 |",
              "", "Face embeddings are never stored: faces.json holds only the top-10 cosine scores per face track. "
              "Tracks are anonymous and are not linked to any synthetic person, case or suspect.", ""]
    return "\n".join(lines)


def main() -> None:
    srcs = json.loads((CACHE / "sources.json").read_text("utf-8"))
    yolox, faces = D.Yolox(D.MODELS / D.YOLOX), D.Faces()
    for sub in ("clips", "thumbs"):
        for f in (OUT / sub).glob("*"):
            f.unlink()
    embs: dict[str, np.ndarray] = {}
    clips, tracks = [], []
    for s in srcs:
        start = datetime.now()
        clip, rows = process(s, yolox, faces, embs)
        clips.append(clip)
        tracks.extend(rows)
        print(f"{clip['id']}: {len(rows)} tracks, {sum(t['hasFace'] for t in rows)} with a face, "
              f"{(OUT / clip['src']).stat().st_size / 1e6:.1f} MB, {(datetime.now() - start).seconds} s", flush=True)
    index = {"version": VERSION, "generatedAt": GENERATED, "note": NOTE, "clips": clips, "tracks": tracks}
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), "utf-8")
    faces_json = add_same_clip({"model": FACE_MODEL, "metric": METRIC, "threshold": FACE_THRESHOLD,
                                "items": similar_items(embs, FACE_THRESHOLD)}, index)
    (OUT / "faces.json").write_text(json.dumps(faces_json, ensure_ascii=False, indent=1), "utf-8")
    (OUT / "SOURCES.md").write_text(sources_md(srcs), "utf-8")
    embs.clear()
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"video bundle: {len(clips)} clips, {len(tracks)} tracks, {sum(t['hasFace'] for t in tracks)} with a face, "
          f"{size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
