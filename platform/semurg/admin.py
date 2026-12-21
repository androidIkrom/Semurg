"""Regions, districts, synthetic mahallas and geometry helpers."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from functools import cache
from importlib import resources

import numpy as np

from .rng import stream

MAHALLA_WORDS = [
    "Navbahor", "Guliston", "Mustaqillik", "Yangi hayot", "Bunyodkor", "Ğalaba", "Tinçlik", "Döstlik", "Obod",
    "Oqtepa", "Bodomzor", "Çinor", "Bahor", "Nurafşon", "Şodlik", "Ziyokor", "Mehnatobod", "Istiqlol", "Oydin",
    "Boğbon", "Sarbon", "Uzumzor", "Yangiobod", "Kamolon", "Gulbahor", "Mevazor", "Paxtakor", "Qoraqamiş",
    "Beşyoğoç", "Çaqar", "Ipakçi", "Zarqaynar", "Xonobod", "Qatortol", "Sebzor", "Toşhovuz", "Yakkatut",
    "Olmazor", "Anorzor", "Gulzor", "Nurobod", "Bogʼişamol", "Çorsu", "Ötkir", "Ğayratli", "Mirobod",
    "Saxovat", "Mehribon", "Farovon", "Ezgulik", "Hamjihat", "Yuksalis", "Taraqqiyot", "Bunyod", "Çamanzor",
    "Lolazor", "Tolzor", "Ğuzar", "Qöryoğdi", "Ariqboşi", "Köprikboşi", "Baland", "Oqsaroy", "Qizilsuv",
    "Bekobod", "Navröz", "Umid", "Ilhom", "Zafar", "Ziyo", "Ma’rifat", "Maʼrifat", "Fayz", "Barakat", "Oltinvodiy",
    "Söğdiyona", "Turon", "Samarqand darvoza", "Qozirabot", "Elobod", "Navoiy", "Bobur", "Alpomiş", "Böston",
    "Kökterak", "Oqariq", "Qumariq", "Çuqurqişloq", "Yangiariq", "Sayxun", "Doniyorbek", "Islomobod", "Kökçа",
]
MAHALLA_WORDS = sorted({w.replace("’", "ʼ").replace("а", "a") for w in MAHALLA_WORDS})


@dataclass
class Mahalla:
    id: str
    districtId: str
    regionId: str
    name: str
    population: int
    center: tuple[float, float]
    category: str = "green"
    factors: dict = field(default_factory=dict)


@cache
def _ref() -> dict:
    return json.loads(resources.files("semurg.data").joinpath("admin.json").read_text("utf-8"))


def regions() -> list[dict]:
    return [dict(r) for r in _ref()["regions"]]


def districts() -> list[dict]:
    return [{k: v for k, v in d.items() if k not in ("gbName", "polygon")} for d in _ref()["districts"]]


def point_only_districts() -> list[dict]:
    return [d for d in _ref()["districts"] if d["polygon"] is None]


def geojson(name: str) -> dict:
    return json.loads(resources.files("semurg.data").joinpath(f"{name}.geojson").read_text("utf-8"))


@cache
def _polygons() -> dict[str, list[np.ndarray]]:
    """District id -> list of outer rings as (n, 2) arrays of (lon, lat)."""
    out: dict[str, list[np.ndarray]] = {}
    for f in geojson("districts")["features"]:
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        out[f["properties"]["id"]] = [np.asarray(p[0], dtype=float) for p in polys]
    return out


def _inside(ring: np.ndarray, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    xi, yi = ring[:, 0], ring[:, 1]
    xj, yj = np.roll(xi, 1), np.roll(yi, 1)
    res = np.zeros(x.shape, dtype=bool)
    for a, b, c, d in zip(xi, yi, xj, yj, strict=True):
        cond = ((b > y) != (d > y)) & (x < (c - a) * (y - b) / ((d - b) + 1e-15) + a)
        res ^= cond
    return res


def sample_points(district: dict, n: int, rng: np.random.Generator, spread: float = 0.03) -> np.ndarray:
    """n points (lat, lon) inside the district polygon; around the center for point-only districts."""
    rings = _polygons().get(district["id"])
    lat0, lon0 = district["center"]
    if not rings:
        return np.column_stack([rng.normal(lat0, spread, n), rng.normal(lon0, spread * 1.3, n)])
    allpts = np.concatenate(rings)
    lo, hi = allpts.min(axis=0), allpts.max(axis=0)
    got: list[np.ndarray] = []
    have = 0
    for _ in range(60):
        m = max(64, (n - have) * 4)
        x = rng.uniform(lo[0], hi[0], m)
        y = rng.uniform(lo[1], hi[1], m)
        ok = np.zeros(m, dtype=bool)
        for r in rings:
            ok |= _inside(r, x, y)
        pts = np.column_stack([y[ok], x[ok]])
        got.append(pts)
        have += len(pts)
        if have >= n:
            break
    pts = np.concatenate(got) if got else np.empty((0, 2))
    if len(pts) < n:
        extra = np.column_stack([rng.normal(lat0, 0.005, n - len(pts)), rng.normal(lon0, 0.005, n - len(pts))])
        pts = np.concatenate([pts, extra])
    return pts[:n]


def make_mahallas(seed: int, people_per_mahalla: int = 3800) -> list[Mahalla]:
    out: list[Mahalla] = []
    for d in districts():
        rng = stream(seed, "mahalla:" + d["id"])
        n = max(3, int(round(d["population"] / people_per_mahalla)))
        names = list(rng.permutation(MAHALLA_WORDS))
        while len(names) < n:
            names += [f"{w} {len(names) // len(MAHALLA_WORDS) + 1}" for w in MAHALLA_WORDS]
        weights = rng.gamma(4.0, 1.0, n)
        pops = np.maximum(400, np.round(d["population"] * weights / weights.sum(), -1)).astype(int)
        centers = sample_points(d, n, rng)
        youth = rng.beta(2, 12, n)
        probation = rng.poisson(pops / 1200)
        convicted = rng.poisson(pops / 140)
        for i in range(n):
            out.append(Mahalla(
                id=f"{d['id']}-m{i + 1:03d}", districtId=d["id"], regionId=d["regionId"],
                name=f"{names[i]} MFY", population=int(pops[i]),
                center=(round(float(centers[i, 0]), 5), round(float(centers[i, 1]), 5)),
                factors={"youthNoWork": round(float(youth[i]), 3), "probation": int(probation[i]),
                         "convicted": int(convicted[i])},
            ))
    return out
