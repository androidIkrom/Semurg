# S1 platform: P1+P2+P3: synthetic Uzbekistan, ontology, entity resolution, graph, forecast, export, backend

2026-12-21 · from the coordinator · base `main` (first commit) · checkout `D:\projects\semurg\s1-platform`
Source of truth: `docs/product/semurg-spec.md`, `contracts/contract.ts`, `contracts/normalize_cases.json`. Plan: `docs/plan/coordination-plan.md`.

Branch `ikrom/s1-platform`, one PR for today (P1+P2), a second for P3 if needed.

## Rules that do not change
- Never push to `main`; never push at all: the coordinator pushes after the user says go. Commit on your branch at every green checkpoint and logical step (user approved 2026-12-21).
- No AI co-author lines in commit messages.
- `pytest` green and `ruff check` clean before you report a checkpoint.
- Touch only `platform/**` and `backend/**`. Never edit `contracts/`, `docs/`, `web/`, root files: ask the coordinator.
- Output must match `contracts/contract.ts` exactly. If a shape is wrong or missing, stop and ask.
- All Uzbek text you generate (labels, titles, recommendations, names of crime types) in the 2026 alphabet (Ö ö Ğ ğ Ş ş Ç ç, tutuq ʼ U+02BC).
- Synthetic only. PINFL-like ids start with `0`. `manifest.synthetic = true`.
- Deterministic: same `--seed` gives byte-identical output.

## Stack
Python, `requires-python >= 3.11` (CI uses 3.12, laptop has 3.13). Package `platform/semurg/` with `pyproject.toml` (setuptools).
Dependencies: numpy, pandas, networkx, statsmodels (or scikit-learn) for the forecast, shapely only if you need it for geo, pytest, ruff; backend: fastapi, uvicorn.
Keep the install under 2 minutes in CI. No GPU, no heavy ML.

## Files
- Create `platform/pyproject.toml`, `platform/README.md`
- Create `platform/semurg/__init__.py`, `normalize.py`, `admin.py` (regions, districts, mahallas, geo), `names.py` (Uzbek name pools, Cyrillic and 1995-alphabet variants),
  `generate/` (one module per source: `aholi.py`, `avto.py`, `mobil.py`, `ishlar.py`, `murojaat.py`, `kamera.py`, `bank.py`, `chegara.py`, `mahalla.py`),
  `scenarios.py` (A-D), `ontology.py`, `resolve.py` (entity resolution), `graph.py`, `stats.py`, `forecast.py`, `risk.py`, `causes.py`, `alerts.py`,
  `export.py` (`python -m semurg.export`), `shard.py` (fnv1a32 % 64)
- Create `platform/semurg/data/` for committed reference data: name lists, admin list, simplified geoBoundaries GeoJSON (keep files small: simplify polygons, at most 3 MB total)
- Create `platform/tests/` (normalize cases from `contracts/normalize_cases.json`, determinism, contract shape checks, scenario presence, forecast sanity)
- P3: create `backend/` (FastAPI app serving the API list at the bottom of `contracts/contract.ts` from the same in-memory model or SQLite), `backend/tests/`

## Steps

### P1, due 12:30 (checkpoint 1)
1. `normalize.py` passing every case in `contracts/normalize_cases.json`, plus `search_key()`.
2. Admin: Tashkent city, Karakalpakstan and 12 regions, all districts with real names and populations (approximate is fine, say so in `platform/README.md`), centers;
   region and district polygons from geoBoundaries UZB ADM2 (OCHA ROCCA 2020, CC BY 3.0 IGO; regions = merged districts, ADM1 is ODbL and not used), simplified, `properties.id` = our ids; synthetic mahallas in every district
   (realistic generic names, population, center inside the district).
3. Generators for every source in the spec with their own field names and spelling noise (Cyrillic, 1995 vs 2026 alphabet, swapped order, missing PINFL).
4. Entity resolution into ontology objects with `provenance` on every property and `mergedFrom`; `er_stats.json` with real counts and 5 good examples.
5. Links (both directions) and timeline events; search index sharded by `search_key`.
6. Export at `--scale small`: `manifest.json`, `admin/*`, `geo/*`, `sources.json`, `er_stats.json`, `objects/*`, `links/*`, `events/*`, `search/*`, `cases/index.json`.
7. Report to the coordinator: command, run time, file count and size, and anything in the contract you had to interpret.

### P2, due 16:00 (checkpoint 2)
8. Incidents with coordinates; monthly aggregates 2021-01..2026-11 per mahalla x crime type, calibrated so 2025 national total is 155,002 and regional rates are plausible (Tashkent city highest, ~942 per 100k); `stats/*`.
9. Forecast: hierarchical seasonal count model with a seasonal-naive baseline, 3 months ahead with bands, backtest on the last 6 months; `forecast/*` for every region, district and mahalla, per crime type and `all`.
   Must run within the 4-minute full-export budget: fit per district and type, then allocate to mahallas by their share, or similar. Write the method in `platform/README.md` (the deck quotes it).
10. Risk: `risk/mahallas.json` for every mahalla with drivers and recommendations (template per crime type, each with a responsible agency).
11. `causes.json` (PF-241 causes register), `alerts.json`, `watchlist.json`, `scenarios.json`, `audit_seed.json`.
12. Scenarios A-D exactly as in the spec, findable by search, with stable ids listed in `scenarios.json`.
13. `--scale full` (100,000 persons and the other sizes in the spec) under 4 minutes on this laptop; report time, total size, largest file. Total bundle at most 300 MB, every single file at most 5 MB.
14. Tests green; PR draft text in `platform/PR.md` (what, how to run, numbers).

### P3, 17:00-19:00 (after the coordinator's go)
15. `backend/`: FastAPI on the same contract, CORS for localhost and the Pages origin, `/api/audit` appends to a file, `/api/assistant` rule-based for now. Tests with `TestClient`.
16. Fixes from coordinator QA come first, before P3 work.

## Acceptance
- `pip install -e platform && python -m semurg.export --out /tmp/x --scale small` works on a clean venv, under 30 s.
- Every file listed in the contract header exists and parses; a test validates required keys of each shape.
- "Şerzod", "Sherzod", "Шерзод" land on the same search key and the same object for a scenario person.
- Scenario A: three cases in Olmazor, Çilonzor, Yunusobod share one phone (two cases) and one vehicle seen by cameras near all three; `linkEvidence` names them; a group of 5 persons.
- Scenario B: 40 complaints, 5 phones, 3 cards, transfers converge on 2 cards, damage total.
- Scenario C: watch-listed plate with an alert and camera events of the last 24 h.
- Scenario D: an Olmazor mahalla is `red` with `topCrimeType = street_theft`, a forecast spike alert and a causes entry.
- Full export: 14 regions, all districts, every district has mahallas, forecasts exist for every scope.

## QA the coordinator runs
- Runs both exports, checks sizes and timing, opens random files against the contract, searches the scenario names, checks determinism by diffing two runs.

## Ask, do not guess
- Any contract shape that does not fit; district lists if geoBoundaries names do not match; anything about the forecast that would break the time budget.

## Not in scope
- UI of any kind, CI workflow, deck, real data of any kind, LLM calls.
