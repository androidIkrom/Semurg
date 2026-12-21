"""Seasonal count forecast for the PF-241 module, fitted at every level.

Candidates (Poisson regression, log link, IRLS, over-dispersion phi from Pearson residuals):
  trend  - linear trend + 11 month-of-year effects on the whole history (2021-01..)
  recent - the same on the last 36 months only (adapts to a changed level)
  lag    - month effects + trend + log(1 + count 12 months ago) + log(1 + last month), forecast recursively
Each region series and each district series (11 crime types and "all") is fitted on its own counts. For every series
the candidate with the lowest MAE on a validation window (months -12..-7, trained on data before it) is chosen;
the reported backtest refits that choice on data up to month -7 and predicts the last 6 months (2026-06..2026-11),
next to the seasonal-naive baseline (same month last year). The forecast refits the choice on all data.
90 % band = mean ± 1.645·sqrt(phi·mean). Mahalla counts are too sparse to fit alone: a mahalla gets its district's
forecast times its recent share (last 3 months weighted 1:2:3, shrunk toward its long-run share, times a local momentum
factor of at most 1.4 when its last 3 months run above the 6 before), so a local rise carries into the forecast while
mahallas still add up to the district.
"""

from __future__ import annotations

import numpy as np

from .stats import Aggregates, by_level

H = 3
BACKTEST = 6
VALID = 6
HISTORY = 24
Z90 = 1.645
SHRINK = 3.0
CANDIDATES = ("trend", "recent", "lag")
MODEL, BASELINE = "poisson-seasonal-v2", "seasonal-naive"


def fit_poisson(y: np.ndarray, X: np.ndarray, iters: int = 30) -> tuple[np.ndarray, float]:
    """IRLS for Poisson regression with a small ridge; returns (beta, dispersion)."""
    beta = np.zeros(X.shape[1])
    beta[0] = np.log(max(y.mean(), 0.1))
    ridge = np.eye(X.shape[1]) * 1e-3
    ridge[0, 0] = 0
    for _ in range(iters):
        eta = np.clip(X @ beta, -10, 12)
        mu = np.exp(eta)
        z = eta + (y - mu) / mu
        XtW = X.T * mu
        new = np.linalg.solve(XtW @ X + ridge, XtW @ z)
        done = np.max(np.abs(new - beta)) < 1e-6
        beta = new
        if done:
            break
    mu = np.exp(np.clip(X @ beta, -10, 12))
    dof = max(len(y) - X.shape[1], 1)
    phi = max(1.0, float(np.sum((y - mu) ** 2 / np.maximum(mu, 1e-6)) / dof))
    return beta, phi


_SEASON = np.vstack([np.zeros(11), np.eye(11)])  # row = month index 0..11 (January is the reference)


def _season(t: np.ndarray, start_month: int) -> np.ndarray:
    return _SEASON[(start_month - 1 + t) % 12]


def predict(y: np.ndarray, start_month: int, h: int, kind: str) -> tuple[np.ndarray, np.ndarray]:
    """Mean and variance for the h months after series y (y[0] is month `start_month`)."""
    y = np.asarray(y, dtype=float)
    n = len(y)
    if y.sum() < 6 or n < 26:  # too sparse for a regression: mean of the last two years
        m = np.full(h, y[-24:].mean() if n else 0.0)
        return m, np.maximum(m, 1e-9)
    t_all = np.arange(n + h)
    if kind in ("trend", "recent"):
        lo = max(0, n - 36) if kind == "recent" else 0
        X = np.column_stack([np.ones(n + h), t_all / 12.0, _season(t_all, start_month)])
        beta, phi = fit_poisson(y[lo:], X[lo:n])
        mu = np.exp(np.clip(X[n:] @ beta, -10, 12))
        return mu, mu * phi
    # lag model, rows from t = 12
    rows = np.arange(12, n)
    X = np.column_stack([np.ones(len(rows)), rows / 12.0, _season(rows, start_month),
                         np.log1p(y[rows - 12]), np.log1p(y[rows - 1])])
    beta, phi = fit_poisson(y[12:], X)
    ext = list(y)
    mu = np.zeros(h)
    season = _season(np.arange(n, n + h), start_month)
    for k in range(h):
        t = n + k
        x = np.concatenate([[1.0, t / 12.0], season[k], [np.log1p(ext[t - 12]), np.log1p(ext[t - 1])]])
        mu[k] = np.exp(np.clip(x @ beta, -10, 12))
        ext.append(mu[k])
    return mu, mu * phi * (1 + 0.15 * np.arange(h))  # recursive steps carry more uncertainty


def choose(y: np.ndarray, start_month: int) -> str:
    n = len(y)
    v0 = n - BACKTEST - VALID
    best, best_err = CANDIDATES[0], np.inf
    for kind in CANDIDATES:
        mu, _ = predict(y[:v0], start_month, VALID, kind)
        err = float(np.abs(mu - y[v0:v0 + VALID]).mean())
        if err < best_err - 1e-9:
            best, best_err = kind, err
    return best


def fit_series(y: np.ndarray, start_month: int) -> dict:
    kind = choose(y, start_month)
    cut = len(y) - BACKTEST
    bt, _ = predict(y[:cut], start_month, BACKTEST, kind)
    mu, var = predict(y, start_month, H, kind)
    return {"kind": kind, "mu": mu, "var": var, "bt": bt}


def _fmt(vals) -> list:
    return np.round(np.asarray(vals, dtype=float), 1).tolist()


def _fc_dict(scope, sid, ctype, months, fmonths, hist, mu, var, bt, kind) -> dict:
    hist = np.asarray(hist)
    cut = len(hist) - BACKTEST
    actual = hist[cut:]
    naive = hist[cut - 12:cut - 12 + BACKTEST]
    sd = np.sqrt(var)
    lo, hi = np.maximum(0.0, mu - Z90 * sd), mu + Z90 * sd
    last_year = float(hist[-12])
    change = (mu[0] - last_year) / last_year * 100 if last_year > 0 else (100.0 if mu[0] > 0.5 else 0.0)
    hl = hist[-HISTORY:].tolist()
    return {"scope": scope, "scopeId": sid, "crimeType": ctype,
            "history": [{"month": m, "value": int(v)} for m, v in zip(months[-HISTORY:], hl, strict=True)],
            "forecast": [{"month": m, "value": a, "lo": b, "hi": c}
                         for m, a, b, c in zip(fmonths, _fmt(mu), _fmt(lo), _fmt(hi), strict=True)],
            "model": f"{MODEL}/{kind}", "baseline": BASELINE,
            "backtest": {"metric": "MAE", "model": round(float(np.abs(bt - actual).mean()), 2),
                         "baseline": round(float(np.abs(naive - actual).mean()), 2), "months": BACKTEST},
            "changePct": round(float(change), 1)}


def mape(pred, actual) -> float | None:
    m = actual > 0
    return float(np.mean(np.abs(pred[m] - actual[m]) / actual[m]) * 100) if m.any() else None


class ForecastResult:
    def __init__(self) -> None:
        self.regions: list[dict] = []
        self.districts: dict[str, list[dict]] = {}
        self.mahalla_rows = None                          # district id -> list of mahalla Forecast dicts
        self.mahalla_districts: list[str] = []
        self.mahalla_next: np.ndarray | None = None      # [mahalla, type] next-month mean
        self.mahalla_hist_mean: np.ndarray | None = None  # [mahalla, type] mean of the same calendar month, history
        self.summary: dict = {}


def _shares(c: np.ndarray, district_of: np.ndarray, nD: int, end: int) -> np.ndarray:
    """[mahalla, type] share of its district: last 3 months weighted 1:2:3, shrunk toward the long-run share."""
    w = np.array([1.0, 2.0, 3.0])
    recent = (c[:, :, end - 3:end] * w).sum(axis=2) / w.sum() * 3
    long = c[:, :, :end].sum(axis=2).astype(float)
    nT = c.shape[1]

    def dsum(x):
        out = np.zeros((nD, nT))
        np.add.at(out, district_of, x)
        return out
    n_in = np.bincount(district_of, minlength=nD)[district_of][:, None]
    prior = (long + 0.5) / (dsum(long)[district_of] + 0.5 * n_in)
    share = (recent + SHRINK * prior) / (dsum(recent)[district_of] + SHRINK)
    # local momentum: a mahalla whose last 3 months run above its previous 6 gets a larger share (at most x1.4)
    prev = c[:, :, end - 9:end - 3].mean(axis=2)
    last = c[:, :, end - 3:end].mean(axis=2)
    share = share * np.sqrt(np.clip((last + 1.0) / (prev + 1.0), 1.0, 2.0))
    return share / dsum(share)[district_of]


def run(a: Aggregates, fmonths: list[str]) -> ForecastResult:
    months = a.months
    nT, nM = len(a.types), len(months)
    start_month = int(months[0][5:])
    dcube, rcube = by_level(a)
    nD = len(a.district_ids)
    res = ForecastResult()
    stats: dict[str, list] = {"region": [], "district": [], "mahalla": []}

    def series_rows(scope, sid, cube):
        rows, fits = [], []
        for j, t in enumerate([*a.types, "all"]):
            y = cube[j] if j < nT else cube.sum(axis=0)
            f = fit_series(y, start_month)
            fits.append(f)
            rows.append(_fc_dict(scope, sid, t, months, fmonths, y, f["mu"], f["var"], f["bt"], f["kind"]))
            stats[scope].append((f["bt"], y[nM - BACKTEST:], y[nM - BACKTEST - 12:nM - 12]))
        return rows, fits

    for r, rid in enumerate(a.region_ids):
        rows, _ = series_rows("region", rid, rcube[r])
        res.regions.extend(rows)
    region_of_d = np.zeros(nD, dtype=int)
    region_of_d[a.district_of] = a.region_of
    mu_d = np.zeros((nD, nT, H))
    var_d = np.zeros((nD, nT, H))
    bt_d = np.zeros((nD, nT, BACKTEST))
    kind_d = np.empty((nD, nT), dtype=object)
    for i, did in enumerate(a.district_ids):
        rows, fits = series_rows("district", did, dcube[i])
        res.districts.setdefault(a.region_ids[region_of_d[i]], []).extend(rows)
        for j in range(nT):
            mu_d[i, j], var_d[i, j], bt_d[i, j], kind_d[i, j] = fits[j]["mu"], fits[j]["var"], fits[j]["bt"], fits[j]["kind"]

    c = a.counts
    cut = nM - BACKTEST
    sh = _shares(c, a.district_of, nD, nM)
    sh_bt = _shares(c, a.district_of, nD, cut)
    mu_m = sh[:, :, None] * mu_d[a.district_of]
    var_m = sh[:, :, None] * var_d[a.district_of] + 1e-9
    bt_m = sh_bt[:, :, None] * bt_d[a.district_of]
    for i in range(len(a.mahalla_ids)):
        for j in range(nT):
            stats["mahalla"].append((bt_m[i, j], c[i, j, cut:], c[i, j, cut - 12:cut - 12 + BACKTEST]))
    by_d: dict[str, list[int]] = {}
    for i in range(len(a.mahalla_ids)):
        by_d.setdefault(a.district_ids[a.district_of[i]], []).append(i)

    def rows_for(did: str) -> list[dict]:
        rows = []
        for i in by_d.get(did, []):
            mid, d = a.mahalla_ids[i], a.district_of[i]
            for j, t in enumerate(a.types):
                rows.append(_fc_dict("mahalla", mid, t, months, fmonths, c[i, j], mu_m[i, j], var_m[i, j], bt_m[i, j],
                                     kind_d[d, j]))
            rows.append(_fc_dict("mahalla", mid, "all", months, fmonths, c[i].sum(axis=0), mu_m[i].sum(axis=0),
                                 var_m[i].sum(axis=0), bt_m[i].sum(axis=0), "allocated"))
        return rows

    res.mahalla_rows = rows_for
    res.mahalla_districts = sorted(by_d)
    res.mahalla_next = mu_m[:, :, 0]
    same = [k for k in range(nM) if int(months[k][5:]) == int(fmonths[0][5:])]
    res.mahalla_hist_mean = c[:, :, same].mean(axis=2)
    for level, rows in stats.items():
        wins = [float(np.abs(p - y).mean()) < float(np.abs(b - y).mean()) for p, y, b in rows]
        ties = [float(np.abs(p - y).mean()) == float(np.abs(b - y).mean()) for p, y, b in rows]
        mp = [mape(p, y) for p, y, _ in rows]
        mb = [mape(b, y) for _, y, b in rows]
        res.summary[level] = {
            "series": len(rows), "modelBetter": round(100 * float(np.mean(wins)), 1), "ties": round(100 * float(np.mean(ties)), 1),
            "maeModel": round(float(np.mean([np.abs(p - y).mean() for p, y, _ in rows])), 2),
            "maeBaseline": round(float(np.mean([np.abs(b - y).mean() for _, y, b in rows])), 2),
            "mapeModel": round(float(np.mean([x for x in mp if x is not None])), 1),
            "mapeBaseline": round(float(np.mean([x for x in mb if x is not None])), 1)}
    return res
