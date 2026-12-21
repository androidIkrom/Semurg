"""Monthly crime aggregates 2021-01..2026-11 per mahalla x crime type, calibrated to published totals.

Yearly national totals are fixed (2025 = 155,002, the published figure; other years follow the published upward
trend approximately) and split over mahalla x type x month cells by a multinomial draw whose probabilities come from
population, a regional rate (Tashkent city ~942 per 100k in 2025), crime-type shares with their own seasonality and
trend, and the mahalla's social factors. So totals are exact and every lower level is a plausible random split.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .activity import CRIME_TYPES, REGION_RATE
from .rng import stream

MONTHS = [f"{y}-{m:02d}" for y in range(2021, 2027) for m in range(1, 13)][:71]  # 2021-01 .. 2026-11
YEAR_TOTAL = {2021: 98_400, 2022: 111_800, 2023: 127_300, 2024: 142_600, 2025: 155_002, 2026: 151_900}  # 2026: Jan-Nov
TASHKENT_RATE_2025 = 942.0
TYPES = [c[0] for c in CRIME_TYPES]
SHARE = np.array([c[3] for c in CRIME_TYPES])
# peak month (1..12) and amplitude of seasonality; yearly growth factor of the type's share
SEASON = {"theft": (7, 0.18), "street_theft": (12, 0.25), "fraud": (11, 0.10), "cyber_fraud": (12, 0.12),
          "robbery": (11, 0.20), "assault": (7, 0.20), "drugs": (5, 0.10), "vehicle_theft": (9, 0.15),
          "hooliganism": (6, 0.25), "domestic": (1, 0.15), "other": (6, 0.05)}
GROWTH = {"cyber_fraud": 1.28, "fraud": 1.06, "street_theft": 1.0, "drugs": 1.02, "domestic": 1.05}


@dataclass
class Aggregates:
    months: list[str]
    types: list[str]
    mahalla_ids: list[str]
    district_of: np.ndarray        # mahalla index -> district index
    region_of: np.ndarray          # mahalla index -> region index
    district_ids: list[str]
    region_ids: list[str]
    counts: np.ndarray             # [mahalla, type, month] int32


def build(w) -> Aggregates:
    rng = stream(w.seed, "stats")
    mh = w.mahallas
    regions = [r["id"] for r in w.regions]
    districts = [d["id"] for d in w.districts]
    r_index = {r: i for i, r in enumerate(regions)}
    d_index = {d: i for i, d in enumerate(districts)}
    pop = np.array([m.population for m in mh], dtype=float)
    reg = np.array([r_index[m.regionId] for m in mh])
    dis = np.array([d_index[m.districtId] for m in mh])
    # regional rate: Tashkent city pinned to 942 per 100k of the 2025 total, other regions relative to REGION_RATE
    rpop = np.array([sum(m.population for m in mh if m.regionId == r) for r in regions], dtype=float)
    rel = np.array([REGION_RATE[r] for r in regions])
    tk = r_index["TK"]
    tk_total = TASHKENT_RATE_2025 * rpop[tk] / 1e5
    k = (YEAR_TOTAL[2025] - tk_total) / float(np.sum(np.delete(rpop * rel, tk)))
    rate = rel * k
    rate[tk] = tk_total / rpop[tk]
    youth = np.array([m.factors["youthNoWork"] for m in mh])
    conv = np.array([m.factors["convicted"] for m in mh]) / np.maximum(pop, 1) * 1000
    social = np.exp(1.2 * (youth - youth.mean()) + 0.08 * (conv - conv.mean()))
    social *= rng.lognormal(0, 0.25, len(mh))
    base = pop * rate[reg] * social                         # [mahalla]
    nT, nM = len(TYPES), len(MONTHS)
    type_mix = np.tile(SHARE, (len(mh), 1)) * rng.lognormal(0, 0.2, (len(mh), nT))
    month_no = np.array([int(m[5:]) for m in MONTHS])
    year = np.array([int(m[:4]) for m in MONTHS])
    season = np.ones((nT, nM))
    for j, t in enumerate(TYPES):
        peak, amp = SEASON[t]
        season[j] = 1 + amp * np.cos(2 * np.pi * (month_no - peak) / 12)
        season[j] *= GROWTH.get(t, 0.98) ** (year - 2025)
    lam = base[:, None, None] * type_mix[:, :, None] * season[None, :, :]   # [m, t, month]
    # scenario D: street theft in one Olmazor mahalla rises over the last months
    d_mid = w.scenario["D"]["mahalla"]
    di = next(i for i, m in enumerate(mh) if m.id == d_mid)
    st = TYPES.index("street_theft")
    lam[di, st, :] *= 1.5
    counts = np.zeros(lam.shape, dtype=np.int32)
    for y, total in YEAR_TOTAL.items():
        cols = np.nonzero(year == y)[0]
        p = lam[:, :, cols].ravel()
        draw = rng.multinomial(total, p / p.sum())
        counts[:, :, cols] = draw.reshape(len(mh), nT, len(cols))
    _plant_d(counts, dis, di, st, D_RECENT)
    return Aggregates(MONTHS, TYPES, [m.id for m in mh], dis, reg, districts, regions, counts)


D_RECENT = [2, 3, 5, 7, 9]  # scenario D: street theft in the last 5 months (2026-07..11), a steady climb


def _plant_d(counts: np.ndarray, dis: np.ndarray, di: int, st: int, target: list[int]) -> None:
    """Set the scenario mahalla's last months exactly and move the difference to its district neighbours,
    so national, regional and district totals stay what the multinomial gave."""
    peers = [int(i) for i in np.nonzero(dis == dis[di])[0] if i != di]
    for k, want in enumerate(target):
        col = counts.shape[2] - len(target) + k
        delta = want - int(counts[di, st, col])
        counts[di, st, col] = want
        for i in sorted(peers, key=lambda i: (-int(counts[i, st, col]), i)):
            if delta <= 0:
                break
            take = min(delta, int(counts[i, st, col]))
            counts[i, st, col] -= take
            delta -= take
        if delta < 0:
            counts[peers[0], st, col] += -delta


def series_set(scope: str, cube: np.ndarray, months: list[str], labels: dict[str, str]) -> dict:
    """cube [type, month] -> SeriesSet."""
    def ser(key, label, vals):
        return {"key": key, "label": label, "points": [{"month": m, "value": int(v)} for m, v in zip(months, vals, strict=True)]}
    return {"scope": scope, "total": ser("all", "Jami", cube.sum(axis=0)),
            "byType": [ser(t, labels[t], cube[j]) for j, t in enumerate(TYPES)]}


def by_level(a: Aggregates):
    """Sum the cube to district and region level: ([district, type, month], [region, type, month])."""
    def group(index: np.ndarray, n: int) -> np.ndarray:
        out = np.zeros((n, *a.counts.shape[1:]), dtype=np.int64)
        order = np.argsort(index, kind="stable")
        idx = index[order]
        starts = np.r_[0, np.nonzero(np.diff(idx))[0] + 1]
        out[idx[starts]] = np.add.reduceat(a.counts[order].astype(np.int64), starts, axis=0)
        return out
    return group(a.district_of, len(a.district_ids)), group(a.region_of, len(a.region_ids))
