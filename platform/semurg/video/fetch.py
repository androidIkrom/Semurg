"""Download the source footage from Wikimedia Commons and cut it into short clips (offline, not in CI).

    python -m semurg.video.fetch            # -> .cache/video/raw/<file>, .cache/video/cut/<clipId>.mp4, .cache/video/sources.json

Every clip records its Commons page, file URL, author and licence; only CC0 / CC BY / CC BY-SA files are used.
"""

from __future__ import annotations

import html
import json
import re
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

CACHE = Path(__file__).resolve().parents[2] / ".cache" / "video"
UA = {"User-Agent": "semurg-video-fetch/0.1 (hackathon demo; offline pipeline)"}
ALLOWED = re.compile(r"^(CC0|Public domain|CC BY(-SA)? \d\.\d)", re.I)

# clip id, Commons file, start second, length in seconds, synthetic camera (full-scale ids), synthetic time on 2026-12-20
CLIPS = [
    ("clip01", "Calle Preciados Madrid.ogv", 4, 16, "camera:K01129", "Olmazor, ANPR-01129", "TK-olmazor", "08:42:10"),
    ("clip02", "Calle preciados.ogv", 2, 15, "camera:K01130", "Olmazor, ANPR-01130", "TK-olmazor", "12:15:40"),
    ("clip03", "Cruce peatonal de Eje Central Lázaro Cárdenas y Avenida Madero, Ciudad de México.webm", 20, 16,
     "camera:K01061", "Çilonzor, ANPR-01061", "TK-cilonzor", "18:05:00"),
    ("clip04", "Tbilisi Georgia - Mobile Graphy - ambience sound - lifestyle 03.ogv", 2, 16, "camera:K01062",
     "Çilonzor, ANPR-01062", "TK-cilonzor", "10:31:25"),
    ("clip05", "Tbilisi Georgia - Mobile Graphy - ambience sound - lifestyle 07.ogv", 2, 15, "camera:K01131",
     "Olmazor, ANPR-01131", "TK-olmazor", "19:47:50"),
    ("clip06", "Tbilisi Georgia - Mobile Graphy - ambience sound - lifestyle 02.ogv", 1, 15, "camera:K01063",
     "Çilonzor, ANPR-01063", "TK-cilonzor", "14:02:05"),
    ("clip07", "Alfama P1000761.ogv", 2, 16, "camera:K01132", "Olmazor, ANPR-01132", "TK-olmazor", "16:20:30"),
]


def api(**p) -> dict:
    p.update(format="json", action="query")
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(p)
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(20 * (attempt + 1))
    raise RuntimeError("Commons API rate limit")


def strip_html(s: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def info(title: str) -> dict:
    d = api(titles="File:" + title, prop="videoinfo", viprop="url|size|extmetadata|derivatives",
            viextmetadatafilter="LicenseShortName|LicenseUrl|Artist")
    page = next(iter(d["query"]["pages"].values()))
    vi = page["videoinfo"][0]
    meta = vi["extmetadata"]
    lic = meta["LicenseShortName"]["value"]
    if not ALLOWED.match(lic) or "NC" in lic or "ND" in lic:
        raise ValueError(f"{title}: licence {lic} not allowed")
    # smallest derivative at least 1280 px wide, else the original
    derivs = [x for x in vi.get("derivatives", []) if x.get("width", 0) >= 1280 and "webm" in x.get("type", "")]
    src = min(derivs, key=lambda x: x["width"])["src"] if derivs else vi["url"]
    return {"title": title, "page": vi["descriptionurl"], "fileUrl": vi["url"], "downloadUrl": src, "licence": lic,
            "licenceUrl": meta.get("LicenseUrl", {}).get("value", ""), "author": strip_html(meta["Artist"]["value"]),
            "width": vi["width"], "height": vi["height"]}


def download(url: str, dest: Path) -> None:
    if dest.exists() and dest.stat().st_size > 0:
        return
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r, tmp.open("wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    tmp.replace(dest)


def cut(src: Path, dest: Path, start: float, length: float) -> None:
    """Cut, scale to 1280 px wide, drop audio; near-lossless intermediate for detection and the final encode."""
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", str(start), "-i", str(src), "-t", str(length), "-an",
                    "-vf", "scale=1280:-2,fps=25", "-c:v", "libx264", "-crf", "14", "-preset", "fast", "-pix_fmt",
                    "yuv420p", str(dest)], check=True)


def main() -> None:
    (CACHE / "raw").mkdir(parents=True, exist_ok=True)
    (CACHE / "cut").mkdir(parents=True, exist_ok=True)
    sources = []
    for cid, title, start, length, cam, cam_label, tuman, at in CLIPS:
        meta = info(title)
        raw = CACHE / "raw" / (re.sub(r"[^A-Za-z0-9._-]+", "_", title) + Path(urllib.parse.urlparse(meta["downloadUrl"]).path).suffix)
        print(f"{cid}: {title} [{meta['licence']}] <- {meta['downloadUrl']}", flush=True)
        download(meta["downloadUrl"], raw)
        cut(raw, CACHE / "cut" / f"{cid}.mp4", start, length)
        sources.append({"id": cid, **meta, "start": start, "length": length, "cameraId": cam, "cameraLabel": cam_label,
                        "tumanId": tuman, "startTs": f"2026-12-20T{at}+05:00"})
        time.sleep(2)
    (CACHE / "sources.json").write_text(json.dumps(sources, ensure_ascii=False, indent=1), "utf-8")


if __name__ == "__main__":
    main()
