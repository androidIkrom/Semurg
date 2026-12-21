# Research: market, Palantir, Uzbekistan context

Collected 2026-12-21. Every number has a source; market forecasts disagree, so quote ranges.

## Palantir (FY2025, Form 10-K and 10-Q)

- Revenue 2025: **$4.48 bn**, +56% vs 2024 ($2.87 bn).
- Government: $2.40 bn (+53%). Commercial: $2.07 bn (+60%).
- US government $1.9 bn (2024: $1.2 bn). US commercial $1.5 bn (2024: $702 mln).
- Customers: 911 (TTM to 2025-09-30), 629 a year earlier.
- First nine months of 2025: ~55% of revenue from government, 73% from the US.
- Top-20 customers: average $83.0 mln each (TTM, +38%).

Sources: [10-K FY2025](https://www.sec.gov/Archives/edgar/data/0001321655/000132165526000011/pltr-20251231.htm),
[10-Q Q3 2025](https://www.sec.gov/Archives/edgar/data/1321655/000132165525000131/pltr-20250930.htm),
[Nasdaq Q2](https://www.nasdaq.com/articles/palantir-pltr-q2-revenue-surges-48).

## What Palantir Gotham does in public safety

1. Data integration: connects many databases (cases, complaints, plate readers, call records, transfers, border crossings) without moving them into one format.
2. Ontology: everything becomes typed objects (Person, Phone, Vehicle, Address, Event, Organization); entity resolution merges duplicate records of one real person.
3. Federated search: one query returns linked records from every source.
4. Link analysis: graph of who is connected to whom; group structure and central nodes.
5. Geospatial: events and movements on a map, hotspots.
6. Timeline: chronology of one person or case.
7. Alerts: watch-listed vehicle seen by a camera, watched number appears in a new case.
8. Collaboration and control: shared case work, need-to-know access, full audit log.
9. AIP: LLM agents over the ontology ("summarize this person's contacts for the last 30 days").

Known deployments and controversies: LAPD and New Orleans (predictive policing; New Orleans program ended 2018 after it was revealed it ran without public oversight);
US ICE; Germany (Hessen "HessenData", Bavaria "VeRA", NRW). In February 2023 the German Federal Constitutional Court found the Hessen and Hamburg
automated-analysis provisions partly unconstitutional because of overly broad use of personal data. Denmark POL-INTEL, Europol.
Lesson for Semurg: privacy, purpose limitation, audit and legal basis must be in the design, not an afterthought.

## Market size (research-firm forecasts, scopes differ)

- Public safety analytics: about **$9-18 bn in 2025**; Mordor: $16.87 bn (2026) to $34.56 bn (2031), CAGR 15.4%; predictive analytics was 38.6% of it in 2025.
  [Mordor](https://www.mordorintelligence.com/industry-reports/public-safety-analytics-market),
  [Transpire](https://www.transpireinsight.com/report/public-safety-analytics-marke),
  [Intel MR](https://www.intelmarketresearch.com/public-safety-analytics-market-63300)
- Predictive policing only: about **$2.5-7 bn in 2025**.
  [360iResearch](https://www.marketresearch.com/360iResearch-v4164/Predictive-Policing-Offering-Services-Solutions-43415083),
  [MarketResearch.biz](https://marketresearch.biz/report/predictive-policing-market)

## Uzbekistan

- **2025: 155,002 crimes registered**, 412.9 per 100,000 people; Tashkent city 942.6 per 100,000.
  [Daryo](https://daryo.uz/en/2026/03/12/uzbekistan-solves-893-of-preventable-crimes-in-2025/)
- 2024: 132,298 crimes registered. [UzDaily](https://www.uzdaily.uz/en/the-number-of-crimes-in-uzbekistan-in-2024-exceeded-132000-cases/)
  Sources disagree on whether 2025 rose or fell ([Zamin](https://zamin.uz/en/uzbekistan/178160-the-number-of-crimes-in-uzbekistan-has-decreased-official-statistics.html) says it fell): **do not claim a trend.**
- Tashkent city 2025: 30,600 crimes (2024: 32,100), of them **16,248 cybercrime**.
  [Kun.uz](https://www.kun.uz/en/news/2026/03/25/tashkent-overturns-954-unlawful-refusals-to-open-criminal-cases-in-2025)
- "Xavfsiz shahar" (Safe City): 13 data centers, a single electronic map, **42,750 intelligent cameras**, 17 fire-safety monitoring systems (official, January 2026).
  It is a camera and monitoring complex meant to integrate with Interior Ministry and e-government systems; third stage: a data processing center and wide AI use.
  [gov.uz IIV](https://gov.uz/en/iiv/news/view/224306), [gov.uz IIV](https://gov.uz/en/iiv/news/view/13388),
  [Yuz.uz](https://yuz.uz/uz/news/xavfsiz-shahar-loyihasi--aktga-asoslangan-osoyishta-hayot)
- Officials' targets (not results): full Safe City rollout to cut crime 30-40%; photo and video to help solve 40-50% of crimes.

### PF-241 (Presidential decree, 2026-11-06): the anchor of the pitch

Creates the **"Kriminogen ma'lumotlarning yagona platformasi"** (single platform of criminogenic data). Per the decree the platform:

- keeps an electronic register of objective and subjective causes of crimes, responsible agencies and officials, and the measures taken;
- tracks results automatically, "without the human factor", monthly, half-yearly and yearly;
- **forecasts crime dynamics by region, mahalla and crime type**;
- sends notifications with stabilization recommendations to the districts with the hardest situation;
- covers "red" (qizil) category mahallas; adds a national victimization survey and sociological surveys of safety feeling and trust in law enforcement.

Pilot: Olmazor district of Tashkent by the end of 2027; nationwide rollout in stages from 2028.
[UzDaily, 2026-11-09](https://www.uzdaily.uz/uz/özbekistonda-kriminogen-malumotlarning-yagona-platformasi-yaratiladi/)

Pitch line: *Semurg is a working prototype of the platform PF-241 requires, with Gotham-class investigation tools on top.*

### Existing products in Uzbekistan

No public source found for a Gotham-class integration and investigation platform in Uzbekistan (searches 2026-12-21). Safe City is cameras and
monitoring; PF-241's platform is planned, not running. Say "we found no such platform in open sources", not "none exists".

### Name check: "Semurg"

The brand is used in Uzbekistan by Semurg Insurance (2020) and Semurg VC (2021), different fields (insurance, venture).
[Modern Diplomacy](https://moderndiplomacy.eu/2025/11/05/ulugbek-mirzamukhamedov-and-semurg-insurance-venture-capital-and-a-new-logic-of-development-in-uzbekistan/),
[Spot.uz](https://www.spot.uz/ru/2021/05/31/semurgvc). Expect a question; full product name option: "Semurg Platform".

### Law to cite

Law "On personal data" (2019) with the localization requirement: personal data of Uzbek citizens is stored on servers in Uzbekistan.
Semurg is deployed on-premise in the agency's own data center.
