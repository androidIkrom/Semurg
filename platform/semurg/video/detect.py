"""Person detection, tracking, clothing colour, face detection and face embeddings for one clip (CPU, OpenCV DNN).

Models (opencv_zoo, Apache-2.0), kept in .cache/video/models/:
  object_detection_yolox_2022nov.onnx   YOLOX-S, COCO class 0 = person
  face_detection_yunet_2023mar.onnx     YuNet face detector
  face_recognition_sface_2021dec.onnx   SFace, 128-d face embedding
Face embeddings stay in memory: `analyse` returns them to the caller, nothing writes them to disk.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np

MODELS = Path(__file__).resolve().parents[2] / ".cache" / "video" / "models"
YOLOX = "object_detection_yolox_2022nov.onnx"
YUNET = "face_detection_yunet_2023mar.onnx"
SFACE = "face_recognition_sface_2021dec.onnx"
SAMPLE_FPS = 5
PERSON_CONF, NMS_IOU, MIN_H = 0.45, 0.45, 0.06    # MIN_H: tracked person box at least 6 % of the frame height
PERSON_CONF_BLUR = 0.2                             # weaker person boxes still get their head blurred
BLUR_SCORE = 0.35   # blurring errs on the side of blurring
FACE_SCORE, FACE_EMB_SCORE, FACE_EMB_MIN = 0.55, 0.85, 28   # px face width needed for an embedding
TRACK_IOU, MAX_GAP, MIN_LEN = 0.25, 3, 5          # samples


class Yolox:
    def __init__(self, path: Path, size: int = 640) -> None:
        self.net = cv2.dnn.readNet(str(path))
        self.size = size
        grids, strides = [], []
        for s in (8, 16, 32):
            n = size // s
            yv, xv = np.meshgrid(np.arange(n), np.arange(n), indexing="ij")
            grids.append(np.stack([xv, yv], 2).reshape(-1, 2))
            strides.append(np.full((n * n, 1), s))
        self.grids, self.strides = np.concatenate(grids), np.concatenate(strides)

    def persons(self, bgr: np.ndarray, conf: float = PERSON_CONF) -> list[tuple[float, float, float, float, float]]:
        h, w = bgr.shape[:2]
        r = min(self.size / h, self.size / w)
        img = np.full((self.size, self.size, 3), 114, np.uint8)
        img[:int(h * r), :int(w * r)] = cv2.resize(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), (int(w * r), int(h * r)))
        self.net.setInput(np.transpose(img, (2, 0, 1))[None].astype(np.float32))
        d = self.net.forward()[0]
        xy = (d[:, :2] + self.grids) * self.strides
        wh = np.exp(d[:, 2:4]) * self.strides
        score = d[:, 4] * d[:, 5]          # objectness x person
        keep = score > conf
        xy, wh, score = xy[keep] / r, wh[keep] / r, score[keep]
        boxes = [[float(x - bw / 2), float(y - bh / 2), float(bw), float(bh)] for (x, y), (bw, bh) in zip(xy, wh, strict=True)]
        idx = cv2.dnn.NMSBoxes(boxes, score.tolist(), conf, NMS_IOU)
        out = []
        for i in np.array(idx).reshape(-1):
            x, y, bw, bh = boxes[i]
            x0, y0 = max(0.0, x), max(0.0, y)
            x1, y1 = min(float(w), x + bw), min(float(h), y + bh)
            if (y1 - y0) >= (MIN_H * h if conf >= PERSON_CONF else 0) and x1 > x0:
                out.append((x0, y0, x1 - x0, y1 - y0, float(score[i])))
        return out


@dataclass
class Det:
    k: int                     # sample index
    frame: int
    box: tuple                 # x, y, w, h in pixels
    conf: float
    colours: tuple = ("", "")
    face: tuple | None = None  # face box in pixels, score
    emb: np.ndarray | None = None


@dataclass
class Track:
    dets: list[Det] = field(default_factory=list)


def iou(a, b) -> float:
    ax1, ay1, bx1, by1 = a[0] + a[2], a[1] + a[3], b[0] + b[2], b[1] + b[3]
    iw, ih = max(0.0, min(ax1, bx1) - max(a[0], b[0])), max(0.0, min(ay1, by1) - max(a[1], b[1]))
    inter = iw * ih
    return inter / (a[2] * a[3] + b[2] * b[3] - inter + 1e-9)


def track(samples: list[list[Det]]) -> list[Track]:
    """Greedy IoU tracker over the sampled frames; a track may miss up to MAX_GAP samples."""
    live: list[Track] = []
    done: list[Track] = []
    for k, dets in enumerate(samples):
        pairs = sorted(((iou(t.dets[-1].box, d.box), ti, di) for ti, t in enumerate(live) for di, d in enumerate(dets)),
                       reverse=True)
        used_t, used_d = set(), set()
        for v, ti, di in pairs:
            if v < TRACK_IOU:
                break
            if ti in used_t or di in used_d:
                continue
            live[ti].dets.append(dets[di])
            used_t.add(ti)
            used_d.add(di)
        for di, d in enumerate(dets):
            if di not in used_d:
                live.append(Track([d]))
        still = []
        for t in live:
            (still if k - t.dets[-1].k <= MAX_GAP else done).append(t)
        live = still
    return [t for t in done + live if len(t.dets) >= MIN_LEN]


# ---- clothing colour ----
NAMES = ["qora", "oq", "kulrang", "qizil", "kök", "yaşil", "sariq", "jigarrang", "bejeviy"]


def colour_index(hsv: np.ndarray) -> np.ndarray:
    """Per-pixel colour name index from OpenCV HSV (H 0-179, S and V 0-255)."""
    h, s, v = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    out = np.full(h.shape, 2)                                   # kulrang
    out[(s < 45) & (v >= 175)] = 1                              # oq
    chroma = s >= 45
    red = chroma & ((h < 8) | (h >= 160))
    orange = chroma & (h >= 8) & (h < 22)
    out[red] = 3
    out[orange & (v < 150)] = 7                                 # jigarrang
    out[orange & (v >= 150) & (s < 110)] = 8                    # bejeviy
    out[orange & (v >= 150) & (s >= 110)] = 6                   # sariq (orange)
    out[chroma & (h >= 22) & (h < 34)] = 6                      # sariq
    out[chroma & (h >= 34) & (h < 85)] = 5                      # yaşil
    out[chroma & (h >= 85) & (h < 135)] = 4                     # kök
    out[chroma & (h >= 135) & (h < 160)] = 3                    # pink / purple -> qizil
    out[(s < 110) & (h >= 8) & (h < 25) & (v >= 120) & (v < 175) & (s >= 30)] = 8   # beige, muted
    out[v < 55] = 0                                             # qora
    return out


def region_colour(bgr: np.ndarray, box, top: float, bottom: float) -> int:
    """Dominant colour name of a body band. Brightness is normalised to the light around the person (dusk and backlit
    scenes), and
    "qora" wins only when most of the band is dark, so shadows and dark background do not swamp the garment."""
    x, y, w, h = box
    x0, x1 = int(x + 0.3 * w), int(x + 0.7 * w)
    y0, y1 = int(y + top * h), int(y + bottom * h)
    patch = bgr[max(0, y0):max(0, y1), max(0, x0):max(0, x1)]
    if patch.size < 30:
        return -1
    hsv = cv2.cvtColor(cv2.GaussianBlur(patch, (5, 5), 0), cv2.COLOR_BGR2HSV)
    ref = _box_ref(bgr, box)
    hsv[..., 2] = np.clip(hsv[..., 2].astype(np.float32) * (210.0 / ref), 0, 255).astype(np.uint8)
    counts = np.bincount(colour_index(hsv).ravel(), minlength=len(NAMES)).astype(float)
    if counts[0] >= 0.6 * counts.sum():
        return 0
    counts[0] = 0
    return int(counts.argmax())


def _box_ref(bgr: np.ndarray, box) -> float:
    """Local exposure: 95th percentile brightness around the person (box grown by half), at least 90."""
    x, y, w, h = box
    H, W = bgr.shape[:2]
    roi = bgr[int(max(0, y - h / 4)):int(min(H, y + 1.25 * h)), int(max(0, x - w / 2)):int(min(W, x + 1.5 * w))]
    if roi.size == 0:
        return 210.0
    return float(max(90.0, np.percentile(cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)[..., 2], 95)))


def vote(values: list[int]) -> str:
    vals = [v for v in values if v >= 0]
    return NAMES[int(np.bincount(vals, minlength=len(NAMES)).argmax())] if vals else "kulrang"


# ---- faces ----
class Faces:
    def __init__(self) -> None:
        self.det = cv2.FaceDetectorYN.create(str(MODELS / YUNET), "", (320, 320), FACE_SCORE, 0.3, 5000)
        self.rec = cv2.FaceRecognizerSF.create(str(MODELS / SFACE), "")
        self.small = cv2.FaceDetectorYN.create(str(MODELS / YUNET), "", (320, 320), BLUR_SCORE, 0.3, 5000)

    def detect_for_blur(self, bgr: np.ndarray) -> np.ndarray:
        """Small and doubtful faces too: YuNet on the frame upscaled 2x at a low threshold; boxes in frame pixels."""
        up = cv2.resize(bgr, None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)
        self.small.setInputSize((up.shape[1], up.shape[0]))
        _, faces = self.small.detect(up)
        return faces[:, :4] / 2 if faces is not None else np.zeros((0, 4), np.float32)

    def detect(self, bgr: np.ndarray) -> np.ndarray:
        h, w = bgr.shape[:2]
        self.det.setInputSize((w, h))
        _, faces = self.det.detect(bgr)
        return faces if faces is not None else np.zeros((0, 15), np.float32)

    def embed(self, bgr: np.ndarray, face: np.ndarray) -> np.ndarray:
        f = self.rec.feature(self.rec.alignCrop(bgr, face)).reshape(-1).astype(np.float64)
        return f / (np.linalg.norm(f) or 1.0)


def face_in_box(faces: np.ndarray, box) -> np.ndarray | None:
    """The best face whose centre lies in the top 40 % of the person box."""
    x, y, w, h = box
    best = None
    for f in faces:
        cx, cy = f[0] + f[2] / 2, f[1] + f[3] / 2
        if x <= cx <= x + w and y <= cy <= y + 0.4 * h and (best is None or f[14] > best[14]):
            best = f
    return best


@dataclass
class ClipResult:
    fps: float
    n_frames: int
    width: int
    height: int
    tracks: list[Track]
    faces_per_frame: list[np.ndarray]
    person_heads: list[tuple[int, list]]   # (frame, person boxes at the low threshold) per sample, for blurring


def analyse(path: Path, yolox: Yolox, faces: Faces) -> ClipResult:
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    step = max(1, round(fps / SAMPLE_FPS))
    samples: list[list[Det]] = []
    per_frame: list[np.ndarray] = []
    heads: list[tuple[int, list]] = []
    i = 0
    w = h = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        h, w = frame.shape[:2]
        fs = faces.detect(frame)
        per_frame.append(np.vstack([fs[:, :4], faces.detect_for_blur(frame)]))
        if i % step == 0:
            k = len(samples)
            dets = []
            persons = yolox.persons(frame, PERSON_CONF_BLUR)
            heads.append((i, [p[:4] for p in persons]))
            for x, y, bw, bh, conf in persons:
                if conf < PERSON_CONF:
                    continue
                d = Det(k, i, (x, y, bw, bh), conf)
                d.colours = (region_colour(frame, d.box, 0.20, 0.50), region_colour(frame, d.box, 0.58, 0.88))
                f = face_in_box(fs, d.box)
                if f is not None:
                    d.face = (tuple(float(v) for v in f[:4]), float(f[14]))
                    if f[14] >= FACE_EMB_SCORE and f[2] >= FACE_EMB_MIN:
                        d.emb = faces.embed(frame, f)
                dets.append(d)
            samples.append(dets)
        i += 1
    cap.release()
    return ClipResult(fps, i, w, h, track(samples), per_frame, heads)
