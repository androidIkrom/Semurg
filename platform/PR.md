# S1 platform: synthetic Uzbekistan, ontology, entity resolution, forecast, static export

## What

- `platform/semurg`: a synthetic country (14 regions, 208 districts, 9,623 mahallas) and nine agency sources with
  their own schemas and spellings (2026 / 1995 alphabet, Cyrillic, swapped name order, missing PINFL).
- Entity resolution into one ontology (persons, vehicles, phones, cards, addresses, mahallas, cases, complaints,
  cameras, border posts), with source provenance on every property and `mergedFrom` on every merged object.
- Link analysis: linked-case suggestions with evidence (shared suspect, phone or vehicle, or a vehicle that ANPR saw
  near two or more scenes).
- PF-241 module: calibrated monthly aggregates (2025 = 155,002; Tashkent city about 942 per 100k), a seasonal Poisson
  forecast with model selection for every region, district and mahalla, a seasonal-naive baseline and a 6-month
  backtest; mahalla risk with drivers and recommendations; causes register; alerts; watch-list.
- Demo scenarios A-D with fixed ids (`semurg/scenario_ids.py`).
- `python -m semurg.export --out <dir> [--scale small|full] [--seed 2026]` writes every file in `contracts/contract.ts`;
  output is byte-identical for the same seed.

## How to run

```
pip install -e "platform[dev]"
cd platform
python -m semurg.export --out ../web/public/data --scale small    # about 20 s
python -m semurg.export --out ../web/public/data --scale full     # see numbers below
pytest -q && ruff check .
```

## Numbers

| | small | full |
| --- | --- | --- |
| persons | 5,000 | 100,000 |
| objects | 32,224 | see the full run |
| links | 48,017 | |
| timeline events | 74,219 | |
| files | 5,309 | |
| bundle (gzip where the contract says) | 21.7 MB | about 210 MB (estimated from a 1/5-scale run) |
| largest file | 0.38 MB | under 5 MB |
| run time on the laptop | 20 s | about 2-2.5 min (estimated) |
| peak RAM | 382 MB | about 2.4 GB (estimated) |

Entity resolution (small): about 17,000 person records resolve with 9 wrong merges (0.05 %), 75 left unresolved.

Forecast backtest, model vs seasonal naive (share of series where the model wins; MAE; MAPE):
region 69 %, 11.6 vs 17.0, 13.2 % vs 15.5 %; district 66 %, 2.74 vs 3.13, 52.5 % vs 56.4 %;
mahalla 31 %, 0.22 vs 0.21 (mahalla months are mostly 0 or 1).

Tests: 63 (normalize cases shared with the web, shapes of every bundle file, determinism, scenarios A-D and their
pinned ids, entity-resolution precision, forecast vs baseline, decimal comma in Uzbek text, point-only districts).

## Data and licences

All data is synthetic; PINFL-like ids start with `0`, `manifest.synthetic = true`. Boundaries: geoBoundaries
(OCHA ROCCA, CC BY 3.0 IGO; © OpenStreetMap contributors, ODbL), see `platform/README.md`.
