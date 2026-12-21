"""Hierarchical seasonal count forecast (PF-241 module).

Per district x crime type: Poisson regression (log link) on a linear trend and 11 month-of-year effects, fitted by
IRLS on 2021-01..2026-11, over-dispersion from Pearson residuals; 90 % band = mean ± 1.645·sqrt(phi·mean).
Mahallas: the district forecast is allocated by the mahalla's share of the last 6 months (shrunk toward its population
share), so a local rise shows up in the mahalla while totals stay coherent. Regions and the country are bottom-up sums
(variances add). Baseline: seasonal naive (same month last year). Backtest: refit on data up to 2026-05, predict
2026-06..2026-11 and report MAE of both next to every forecast.
"""

from __future__ import annotations

import numpy as np

from .stats import Aggregates, by_level

H = 3
BACKTEST = 6
HISTORY = 24
Z90 = 1.645
SHRINK = 3.0
MODEL, BASELINE = "poisson-seasonal-v1", "seasonal-naive"


def _design(n: int, start_month: int) -> np.ndarray:
    t = np.arange(n)
    month = (start_month - 1 + t) % 12
    X = np.zeros((n, 13))
    X[:, 0] = 1.0
    X[:, 1] = t / 12.0
    for k in range(1, 12):
        X[:, 1 + k] = month == k
    return X


def fit_poisson(y: np.ndarray, X: np.ndarray, iters: int = 25) -> tuple[np.ndarray, float]:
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
        if np.max(np.abs(new - beta)) < 1e-7:
            beta = new
            break
        beta = new
    mu = np.exp(np.clip(X @ beta, -10, 12))
    dof = max(len(y) - X.shape[1], 1)
    phi = max(1.0, float(np.sum((y - mu) ** 2 / np.maximum(mu, 1e-6)) / dof))
    return beta, phi


def predict(y: np.ndarray, start_month: int, h: int) -> tuple[np.ndarray, np.ndarray]:
    """Mean and variance for the next h months after series y."""
    n = len(y)
    if y.sum() < 6:  # too sparse for a regression: seasonal mean of the last two years
        m = np.full(h, y[-24:].mean() if n else 0.0)
        return m, np.maximum(m, 1e-9)
    X = _design(n + h, start_month)
    beta, phi = fit_poisson(y.astype(float), X[:n])
    mu = np.exp(np.clip(X[n:] @ beta, -10, 12))
    return mu, mu * phi


def _band(mu: np.ndarray, var: np.ndarray):
    sd = np.sqrt(var)
    return np.maximum(0.0, mu - Z90 * sd), mu + Z90 * sd


def _fc_dict(scope, sid, ctype, months, fmonths, hist, mu, var, bt_model, bt_base) -> dict:
    lo, hi = _band(mu, var)
    hist = np.asarray(hist).tolist()
    mu_l, lo, hi = np.round(mu, 1).tolist(), np.round(lo, 1).tolist(), np.round(hi, 1).tolist()
    last_year = hist[-12] if len(hist) >= 12 else 0
    change = (mu[0] - last_year) / last_year * 100 if last_year > 0 else (100.0 if mu[0] > 0.5 else 0.0)
    return {"scope": scope, "scopeId": sid, "crimeType": ctype,
            "history": [{"month": m, "value": int(v)} for m, v in zip(months[-HISTORY:], hist[-HISTORY:], strict=True)],
            "forecast": [{"month": m, "value": a, "lo": b, "hi": c} for m, a, b, c in zip(fmonths, mu_l, lo, hi, strict=True)],
            "model": MODEL, "baseline": BASELINE,
            "backtest": {"metric": "MAE", "model": round(float(bt_model), 2), "baseline": round(float(bt_base), 2),
                         "months": BACKTEST},
            "changePct": round(float(change), 1)}


class ForecastResult:
    def __init__(self) -> None:
        self.regions: list[dict] = []
        self.districts: dict[str, list[dict]] = {}
        self.mahallas: dict[str, list[dict]] = {}
        self.mahalla_next: np.ndarray | None = None      # [mahalla, type] next-month mean
        self.mahalla_hist_mean: np.ndarray | None = None  # [mahalla, type] mean of same months, history
        self.national: dict | None = None


def run(a: Aggregates, fmonths: list[str]) -> ForecastResult:
    months = a.months
    nT, nM = len(a.types), len(months)
    start_month = int(months[0][5:])
    dcube, _ = by_level(a)
    nD = len(a.district_ids)
    mu_d = np.zeros((nD, nT, H))
    var_d = np.zeros((nD, nT, H))
    bt_d = np.zeros((nD, nT, BACKTEST))      # backtest predictions
    cut = nM - BACKTEST
    for i in range(nD):
        for j in range(nT):
            y = dcube[i, j]
            mu_d[i, j], var_d[i, j] = predict(y, start_month, H)
            bt_d[i, j], _ = predict(y[:cut], start_month, BACKTEST)
    naive_bt = lambda c: c[..., cut - 12:cut - 12 + BACKTEST]  # noqa: E731
    actual_bt = lambda c: c[..., cut:]  # noqa: E731

    # mahalla allocation shares from the last 6 months, shrunk toward population share in the district
    pop = np.zeros(len(a.mahalla_ids))
    res = ForecastResult()
    c = a.counts
    return_shares = {}
    for when, end in (("now", nM), ("bt", cut)):
        recent = c[:, :, end - 6:end].sum(axis=2).astype(float)          # [m, t]
        drecent = np.zeros((nD, nT))
        np.add.at(drecent, a.district_of, recent)
        long = c[:, :, :end].sum(axis=2).astype(float)
        dlong = np.zeros((nD, nT))
        np.add.at(dlong, a.district_of, long)
        prior = (long + 0.5) / (dlong[a.district_of] + 0.5 * np.bincount(a.district_of, minlength=nD)[a.district_of][:, None])
        share = (recent + SHRINK * prior) / (drecent[a.district_of] + SHRINK)
        share /= np.bincount(a.district_of, weights=None, minlength=nD)[a.district_of][:, None] * 0 + 1
        # renormalize within district
        tot = np.zeros((nD, nT))
        np.add.at(tot, a.district_of, share)
        return_shares[when] = share / tot[a.district_of]
    del pop
    sh, sh_bt = return_shares["now"], return_shares["bt"]
    mu_m = sh[:, :, None] * mu_d[a.district_of]
    var_m = sh[:, :, None] * var_d[a.district_of] + 1e-9
    bt_m = sh_bt[:, :, None] * bt_d[a.district_of]

    def mae(pred, cube):
        return np.abs(pred - actual_bt(cube)).mean(axis=-1)

    # ---- mahallas ----
    mae_m, mae_mb = mae(bt_m, c), mae(naive_bt(c), c)
    for i, mid in enumerate(a.mahalla_ids):
        did = a.district_ids[a.district_of[i]]
        rows = res.mahallas.setdefault(did, [])
        for j, t in enumerate(a.types):
            rows.append(_fc_dict("mahalla", mid, t, months, fmonths, c[i, j], mu_m[i, j], var_m[i, j],
                                 mae_m[i, j], mae_mb[i, j]))
        allc = c[i].sum(axis=0)
        rows.append(_fc_dict("mahalla", mid, "all", months, fmonths, allc, mu_m[i].sum(axis=0),
                             var_m[i].sum(axis=0), np.abs(bt_m[i].sum(axis=0) - allc[cut:]).mean(),
                             np.abs(allc[cut - 12:cut - 12 + BACKTEST] - allc[cut:]).mean()))
    res.mahalla_next = mu_m[:, :, 0]
    same = [k for k in range(nM) if int(months[k][5:]) == int(fmonths[0][5:])]
    res.mahalla_hist_mean = c[:, :, same].mean(axis=2)

    # ---- districts and regions (bottom-up) ----
    def emit(scope, sid, cube, mu, var, bt):
        out = []
        for j, t in enumerate(a.types):
            out.append(_fc_dict(scope, sid, t, months, fmonths, cube[j], mu[j], var[j],
                                np.abs(bt[j] - cube[j, cut:]).mean(),
                                np.abs(cube[j, cut - 12:cut - 12 + BACKTEST] - cube[j, cut:]).mean()))
        allc = cube.sum(axis=0)
        out.append(_fc_dict(scope, sid, "all", months, fmonths, allc, mu.sum(axis=0), var.sum(axis=0),
                            np.abs(bt.sum(axis=0) - allc[cut:]).mean(),
                            np.abs(allc[cut - 12:cut - 12 + BACKTEST] - allc[cut:]).mean()))
        return out

    region_of_d = np.zeros(nD, dtype=int)
    region_of_d[a.district_of] = a.region_of
    for i, did in enumerate(a.district_ids):
        rid = a.region_ids[region_of_d[i]]
        res.districts.setdefault(rid, []).extend(emit("district", did, dcube[i], mu_d[i], var_d[i], bt_d[i]))
    for r, rid in enumerate(a.region_ids):
        idx = np.nonzero(region_of_d == r)[0]
        res.regions.extend(emit("region", rid, dcube[idx].sum(axis=0), mu_d[idx].sum(axis=0), var_d[idx].sum(axis=0),
                                bt_d[idx].sum(axis=0)))
    nat = emit("region", "UZ", dcube.sum(axis=0), mu_d.sum(axis=0), var_d.sum(axis=0), bt_d.sum(axis=0))
    res.national = {"all": nat[-1]}
    return res
