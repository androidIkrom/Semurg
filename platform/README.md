# Semurg platform (S1)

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
   latest 40 passes. objects/links/events/search are written as deterministic `.json.gz` (level 9, mtime 0, no name),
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
