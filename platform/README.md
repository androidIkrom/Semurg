# Semurğ platform (S1)

Synthetic Uzbekistan, ontology, entity resolution, link analysis and the static bundle exporter.
All data is synthetic: PINFL-like ids start with `0` (real PINFLs do not), `manifest.synthetic = true`.

## Run

```
pip install -e .            # add ".[dev]" for pytest and ruff
python -m semurg.export --out <dir> --scale small   # ~5,000 persons, about 10 s
python -m semurg.export --out <dir> --scale full    # 100,000 persons
pytest -q && ruff check .
```

Same `--seed` (default 2026) gives byte-identical output: the generation time is fixed (2026-12-21 09:00 +05:00) and every
module draws from its own named random stream (`semurg/rng.py`).

## Pipeline

1. `world.py`, `activity.py`, `scenarios.py`: ground truth of a synthetic country (persons, households, addresses,
   phones, cards, vehicles, ANPR cameras, cases, complaints, camera passes, calls, transfers, border crossings) and the
   demo scenarios A-C (D lives in the aggregates).
2. `generate/<source>.py`: nine agency sources render records from the truth, each with its own field names and spelling:
   `aholi` (2026 alphabet, PINFL), `avto` (upper-case 1995 Latin with patronymic, swapped order, PINFL in 90 %),
   `mobil` (Cyrillic or Latin, swapped order, birth year only, no PINFL), `ishlar` (Cyrillic / 1995, PINFL in 60 %),
   `murojaat` (free text in Uzbek, Russian or mixed, phones and cards inside the text, no PINFL),
   `kamera` (plates as read), `bank` (ICAO-style card holder names, PINFL), `chegara` (passport names, PINFL in 70 %),
   `mahalla` (population and risk factors).
3. `resolve.py`: entity resolution reads only the source records. Persons are anchored on the population register and
   matched by PINFL, then passport, then order-free normalized name tokens (patronymic dropped, any alphabet or Cyrillic)
   plus birth date, then name plus birth year. A name match must be unique; ambiguous or unmatched records become
   their own objects (no forced merges). Complainants are matched through the phone they called from when the name agrees.
   On the small run: about 17,000 person records resolve with 9 wrong merges (0.05 %) and 75 left unresolved.
   Every property keeps its provenance (source, record id, source field, raw spelling); `mergedFrom` lists the merged records.
4. `graph.py`: linked-case suggestions. Two cases are linked when they share a suspect, a phone or a vehicle written
   into the case file, or a vehicle that ANPR cameras within 1 km saw from 4 h before to 1 h after the case was opened
   at two or more scenes. `linkEvidence` names the shared objects and gives the reason in Uzbek.
5. `export.py`: the bundle in `contracts/contract.ts`. Links are stored under both ends (`dir: "in"`, id + `:r`).
   Timelines keep up to 80-120 latest events for objects tied to a case, complaint or watch-list and the latest 5 for
   other objects (their full history is in the aggregated links: weight, firstSeen, lastSeen); cameras keep the
   latest 40 passes. objects/links/events/search are written as deterministic `.json.gz` (level 6, mtime 0, no name),
   one shard at a time.

## Admin data

`semurg/data/` is built once by `tools/build_admin.py` from geoBoundaries UZB ADM2 (OCHA ROCCA 2020, CC BY 3.0 IGO)
and ADM1 (OpenStreetMap, ODbL). Map attribution: "Boundaries: geoBoundaries (OCHA ROCCA, CC BY 3.0 IGO; © OpenStreetMap
contributors, ODbL)". ADM1 assigns districts to regions and fills the places where ADM2 has no polygon.

- 14 regions (ids are ISO 3166-2:UZ suffixes: TK, TO, AN, ...), 208 districts and cities, ids like `TK-olmazor`, `AN-andijon-sh`.
  Region polygons are the union of their districts.
- Names are in the 2026 alphabet. Populations are approximate: rounded 2025 regional estimates, known sizes of the
  larger cities and the Tashkent city districts, the rest of a region split over its rural districts by area.
- 193 districts have their ADM2 polygon (each geoBoundaries name maps to ours in `semurg/admin_ref.py`).
- 15 districts are not in the 2020 ADM2 set at all (checked by name and by location, not a spelling issue):
  - 4 sit in places ADM2 leaves empty; their polygon is that hole of the region (ADM1 minus ADM2), split between them
    by nearest center: Çinoz, Oqqörğon (Toşkent viloyati), Sayxunobod, Sirdaryo (Sirdaryo viloyati).
  - 11 are newer or folded into a neighbour's ADM2 polygon, so they have a point center only and the map shows no hole:
    Yangihayot tumani (Toşkent şahri); Davlatobod, Yangi Namangan (Namangan); Ğozğon şahri (Navoiy);
    Şahrisabz tumani, Şahrisabz şahri (inside Kitob in ADM2), Kökdala (inside Qamaşi) (Qaşqadaryo);
    Bozatov, Taxiatoş şahri (inside Nukus tumani) (Qoraqalpoğiston); Bandixon (Surxondaryo); Tuproqqalʼa (Xorazm).
    `tests/test_bundle.py::test_point_only_districts_are_known` fails if this list changes.
- Mahallas are synthetic: about one per 3,800 residents (9,623 in total), generic names, centers sampled inside the
  district polygon, synthetic risk factors (share of youth without work, probation, previously convicted).

`semurg/data/districts.geojson` and `semurg/data/regions.geojson` contain derived OpenStreetMap geometry (ODbL) for
the four hole-filled districts and the regions built from them; they stay in this public repository as they are.

## Aggregates, forecast, risk (P2)

- `stats.py`: monthly counts 2021-01..2026-11 per mahalla x crime type. Yearly national totals are fixed
  (2021 98,400; 2022 111,800; 2023 127,300; 2024 142,600; 2025 155,002, the published figure; 2026 Jan-Nov 151,900)
  and split by a multinomial draw over mahalla x type x month with probabilities from population, a regional rate
  (Tashkent city pinned to 942 per 100k in 2025, others relative), crime-type shares with their own seasonality and
  trend (cyber fraud grows ~28 % a year), and the mahalla's social factors. Totals are exact, lower levels are random.
- `forecast.py` (model `poisson-seasonal-v2/<candidate>`): every region series and every district series (11 crime
  types and "all") is fitted on its own counts with three Poisson regression candidates (log link, IRLS,
  over-dispersion from Pearson residuals): `trend` (linear trend + 11 month effects, whole history), `recent` (the same
  on the last 36 months), `lag` (month effects + trend + log of the count 12 months and 1 month before, forecast
  recursively). The candidate with the lowest MAE on a validation window (2025-12..2026-05, trained on the months
  before) is chosen per series; the reported backtest refits it on data up to 2026-05 and predicts 2026-06..2026-11,
  next to the `seasonal-naive` baseline (same month last year); the forecast refits it on all data. 90 % band
  mean ± 1.645·sqrt(phi·mean). Mahalla counts (about 1 crime of a type per month) are too sparse to fit alone: a mahalla
  gets its district's forecast times its recent share (last 3 months weighted 1:2:3, shrunk toward its long-run
  share, times a local momentum factor of at most 1.4), so a local rise carries into the forecast and mahallas add up
  to their district. `changePct` = next month vs the same month last year.
  Backtest on the small run (same aggregates at every scale; the seed fixes them):

  | level | series | model beats baseline | MAE model / baseline | MAPE model / baseline |
  | --- | --- | --- | --- | --- |
  | region | 168 | 69 % | 11.6 / 17.0 | 13.2 % / 15.5 % |
  | district | 2,496 | 66 % | 2.74 / 3.13 | 52.5 % / 56.4 % |
  | mahalla | 105,853 | 31 % | 0.22 / 0.21 | 84.2 % / 87.3 % |

  At mahalla level most months are 0 or 1, where same-month-last-year is often exactly right, so the model does not
  beat the baseline there on MAE; the mahalla forecast is used for ranking risk, not as a point estimate.
- `risk.py`: score 0..100 = weighted percentile rank of the forecast rise of the worst crime type (35 %), expected
  crimes per 1,000 residents (25 %), youth without work (15 %), previously convicted (15 %), probation (10 %).
  Red = top 4 % or a forecast spike (worst type at least 2.5x its usual level for the month and at least 3 cases
  expected); yellow = next 16 %. Recommendations are templates per crime type and risk factor, each with an agency.
- `registry.py`: PF-241 causes register (two entries for every red mahalla plus entries for closed cases), alerts
  (watch-list camera hits, linked cases across districts, forecast spikes, complaints repeating earlier numbers),
  watch-list, scenarios and a seed audit log.

## Demo scenarios: fixed ids

All ids are constants in `semurg/scenario_ids.py` and asserted by `tests/test_p2.py`; random PINFLs never start with
`000`, and scenario phones, cards and plates are reserved before random numbers are drawn.

- A "Bir guruh, üç tuman": cases `case:A1` (Olmazor), `case:A2` (Çilonzor), `case:A3` (Yunusobod); persons
  `person:00020260000001` Şerzod Karimov, `...002` Ötkir Yöldoşev, `...003` Ğayrat Ergaşev, `...004` Maʼruf Çoriyev,
  `...005` Jasur Qodirov; shared phone `phone:998901112233` (in A1 and A2); vehicle `vehicle:01A555KA` (01 A 555 KA,
  owner Ğayrat Ergaşev) seen by ANPR near all three scenes. Entry `/ishlar/case:A1`.
- B "Kiberfiribgarlik tarmoği": phones `phone:998951230001`, `...0002`, `phone:998971230003`, `...0004`,
  `phone:998331230005`; cards `card:9860000012340001..3`; collector cards `card:8600000056780001..2`; droppers
  `person:00020260000011..13`, organizer `person:00020260000014`; complaints `complaint:B01..B40`.
- C "Qidiruvdagi avtomobil": `vehicle:01B707SA` (01 B 707 SA), owner `person:00020260000021`, 7 camera passes in the
  last 22 h, alerts `alert:C1..C3`.
- D "Qizil mahalla": `mahalla:TK-olmazor-m004` (Bobur MFY, Olmazor), red, top crime type street theft, alert `alert:D1`,
  causes entries. Entry `/prognoz?scope=mahalla&id=TK-olmazor-m004&type=street_theft`.

Admin, forecast and risk files use bare ids (`TK`, `TK-olmazor`, `TK-olmazor-m004`); ontology objects use
type-prefixed ids (`mahalla:TK-olmazor-m004`).
