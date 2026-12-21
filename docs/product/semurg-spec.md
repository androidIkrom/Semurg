# Semurg: product specification

Version 1, 2026-12-21. Owner: coordinator. Streams read this; changes go through the coordinator.

## One line

Semurg connects the scattered databases of Uzbekistan's public-safety agencies into one ontology, so an investigator finds in minutes what now takes
weeks of letters, and leadership sees where crime will rise before it happens (decree PF-241).

## Problem

- Data sits in separate agency systems: population register, vehicles, mobile operators, criminal cases, complaints, Safe City cameras, bank transfers, border crossings.
- Investigators gather it by hand through requests and letters; links between cases in different districts stay invisible, so one group looks like many small cases.
- Response is reactive. PF-241 (2026-11-06) orders a platform that forecasts crime by region, mahalla and crime type and tracks the causes register; pilot in Olmazor by end of 2027.
- No Gotham-class integration and investigation platform found in Uzbek open sources (see `docs/research/research.md`).

## What Semurg does (four verbs, keep this order everywhere: UI, deck, pitch)

1. **Topadi** (finds): one search over every connected source.
2. **Bog'laydi** (links): ontology, entity resolution and link analysis graph.
3. **Ogohlantiradi** (alerts): watch-lists, camera hits, linked-case alerts, forecast spikes.
4. **Oldindan köradi** (forecasts): PF-241 module, region to mahalla, crime type, red mahallas, recommendations, causes register.

## Scale (do not cut)

Whole country: Tashkent city, Republic of Karakalpakstan and 12 regions (14 top-level units), every district, synthetic mahallas in every district.

| Dataset | Size (full) | Notes |
| --- | --- | --- |
| Persons | 100,000 | synthetic; PINFL-like 14-digit ids that start with `0` (real PINFLs do not), so no id can belong to a real person |
| Vehicles | ~35,000 | plate format like `01 A 123 BC` |
| Phones | ~130,000 | +998 numbers |
| Bank cards | ~60,000 | shown masked `8600 **** **** 1234` |
| Criminal cases (incident level, with persons) | ~25,000 | 2024-2026 |
| Crime aggregates | monthly series 2021-01 .. 2026-11, mahalla x crime type | national yearly total calibrated to published 155,002 (2025) and regional rates (Tashkent city ~942 per 100k) |
| Complaints (murojaatlar) | ~15,000 | free text in Uzbek, Russian and mixed, with phones and cards inside |
| Safe City ANPR passes | ~400,000 | camera id, plate, time |
| Call records (CDR) | ~300,000 | phone to phone |
| Transfers | ~150,000 | card to card |
| Border crossings | ~20,000 | |

**Every screen shows the banner "SINTETIK MA'LUMOT: real şaxslarga aloqasi yöq".** Generated records must never be presentable as real records.

## Connected sources (synthetic "agency systems")

Each source has its own schema and its own spellings on purpose, so integration and entity resolution are visible.

| id | Uzbek name on screen | Owner agency (label only) | Objects it feeds |
| --- | --- | --- | --- |
| `aholi` | Aholi reyestri | Adliya / FHDYO | Person, Address |
| `avto` | Avtotransport reyestri | IIV YHXB | Vehicle, ownership links |
| `mobil` | Mobil operatorlar | operators | Phone, subscriber links, call links |
| `ishlar` | Jinoiy işlar bazasi | IIV | Case, Event, suspect / victim / witness links |
| `murojaat` | Fuqarolar murojaatlari | IIV, 102 | Complaint, extracted phones / cards |
| `kamera` | Xavfsiz şahar (ANPR) | IIV | Camera, Event (vehicle seen) |
| `bank` | Bank ötkazmalari | banks (label only) | Card, transfer links |
| `chegara` | Çegara kesişlari | border service (label only) | Event (crossing) |
| `mahalla` | Mahallalar reyestri | hokimliklar | Mahalla, category, population, risk factors |

Spelling noise between sources: Cyrillic forms (Каримов Шерзод), 1995 vs 2026 alphabet (Sherzod / Şerzod, O'tkir / Ötkir), swapped name order, missing PINFL in `mobil` and `murojaat`.

## Ontology (object types)

`person`, `vehicle`, `phone`, `card`, `address`, `mahalla`, `case`, `complaint`, `camera`, `event`, `organization`.
Link types: `owns`, `uses_phone`, `holds_card`, `lives_at`, `called`, `transferred`, `suspect_in`, `victim_in`, `witness_in`, `mentioned_in`, `seen_by`, `crossed_border`, `relative_of`, `co_located`.
Exact shapes: `contracts/contract.ts`.

## Screens (web, Uzbek UI in the 2026 alphabet)

| Route | Screen | Must show |
| --- | --- | --- |
| `/kirish` | Login with role choice | roles: Tergovçi, Tahlilçi, Rahbar, Auditor; no real auth in MVP |
| `/` | Boşqaruv paneli | KPIs, region choropleth, monthly trend, active alerts, red mahalla count |
| `/qidiruv` | Yagona qidiruv | results grouped by type, source badges, fuzzy match across spellings |
| `/obyekt/:type/:id` | Object card | properties with the source of each value, linked objects, mini timeline, "Grafga qöşiş" |
| `/graf` | Link analysis | expand neighbours, filter link types, shortest path between two objects, community colouring, PNG export |
| `/xarita` | Geospatial | layers: incidents, camera hits, red mahallas, hotspot heatmap; time slider; region to district drill-down |
| `/vaqt/:type/:id` | Timeline | all events of one object, filter by source |
| `/ogohlantirişlar` | Alerts | watch-list camera hits, linked-case alerts, forecast spikes; acknowledge |
| `/prognoz` | PF-241 module | forecast region to district to mahalla, crime type, 1 and 3 months, confidence band, backtest error, red mahallas, recommendations, causes register |
| `/işlar` | Cases | list, case detail, "bog'liq işlar" suggestions with the evidence link, merge into one investigation |
| `/integratsiya` | Sources | each source: records, last sync, fields mapped; entity resolution: records in, objects out, merge examples |
| `/audit` | Audit log | who opened what, when, with what stated purpose |
| drawer | AI yordamçi | Uzbek questions; MVP answers from the data with rule-based intents; final: LLM over the ontology |

Use ASCII route slugs in code if a library mishandles non-ASCII paths (`/ogohlantirishlar`, `/ishlar`); screen titles stay in the 2026 alphabet.

## Demo scenarios (hidden in the data, deterministic seed)

- **A. Bir guruh, üç tuman.** Three thefts in Olmazor, Çilonzor and Yunusobod, three investigators. Same phone appears in two cases; the same car is seen by cameras near all three scenes. Semurg links them into one group of 5 persons.
- **B. Kiberfiribgarlik tarmoği.** 40 complaints across regions mention 5 phones and 3 cards; transfers converge on 2 cards; total damage shown in so'm.
- **C. Qidiruvdagi avtomobil.** A watch-listed plate passes a Safe City camera; alert opens the vehicle card, owner, last 24 h route on the map.
- **D. Qizil mahalla.** Forecast for a mahalla in Olmazor rises above threshold for street theft; it turns red with recommendations and a causes-register entry.

The 2-minute video walks A then D. The 5-minute pitch shows A, C, D live.

## Forecast method (scientific novelty, explain in the deck)

- Monthly counts per mahalla x crime type, 2021-2026.
- Model: hierarchical (mahalla, district, region) seasonal model, e.g. Poisson / negative binomial regression with month seasonality, trend and lagged counts, reconciled bottom-up; compare with a seasonal-naive baseline.
- Report backtest error (MAPE or MAE on the last 6 months) next to every forecast.
- Risk category of a mahalla (yaşil / sariq / qizil) = forecast vs. its own history plus factors (share of youth without work, people on probation, previously convicted residents), all synthetic.
- Recommendations: rule templates per crime type and cause, each tied to a responsible agency (PF-241 register).

Novelty claims for the deck: Uzbek-first ontology with cross-alphabet and Cyrillic entity resolution; hierarchical mahalla-level forecast tied to a causes register; explainable alerts (every alert shows the evidence links).

## Information security (stage 3, 10 points)

- Roles with need-to-know: an analyst sees aggregates; an investigator sees persons in their cases; unmasking PINFL / phone / card needs a stated purpose (asos), and every unmask is written to the audit log.
- Audit log of every view and search.
- On-premise deployment, data stays in Uzbekistan (personal data law, localization).
- No real data in the demo; synthetic banner on every screen.
- Final: encryption at rest and in transit, SSO with the agency directory, signed audit chain.

## Business (stage 2, financial calculations, 10 points)

Customers: IIV first (PF-241), then DXX, Prosecutor General, Customs, Emergencies, khokimiyats (mahalla analytics), banks (anti-fraud).
Model: licence per agency or per region, deployment project, yearly support; export to Central Asia later.
The deck carries a cost and revenue table; numbers are the coordinator's task with the user, not the streams'.

## Phases

- Today (2026-12-21, by 22:00): hosted static MVP with all screens on the full synthetic dataset, deck, video, form texts.
- 2026-12-23..25: live backend mode, LLM assistant, Postgres, more tests, IP registration step, rehearsal.
