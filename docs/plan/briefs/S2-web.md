# S2 web: P1+P2+P3: Semurg web app, all screens, GitHub Pages

2026-12-21 · from the coordinator · base `main` (first commit) · checkout `D:\projects\semurg\s2-web`
Source of truth: `docs/product/semurg-spec.md` (screens, scenarios, security), `contracts/contract.ts` (data). Plan: `docs/plan/coordination-plan.md`.

Branch `ikrom/s2-web`, one PR for today (P1+P2), a second for P3 if needed.

## Rules that do not change
- Never push to `main`; never push at all: the coordinator pushes after the user says go. Commit on your branch at every green checkpoint and logical step (user approved 2026-12-21).
- No AI co-author lines in commit messages.
- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` green before you report a checkpoint.
- Touch only `web/**` (except `web/public/data/`, generated and gitignored) and `.github/workflows/**`. Never edit `contracts/`, `docs/`, `platform/`, root files: ask the coordinator.
- Read data only through the contract shapes. Never invent a field or a number the data does not carry; if something is missing, ask.
- All UI text in Uzbek, 2026 alphabet (Ö ö Ğ ğ Ş ş Ç ç, tutuq ʼ U+02BC), all strings in `web/src/i18n/uz.ts`.
- Synthetic banner on every screen: "SINTETIK MAʼLUMOT: real şaxslarga aloqasi yöq".

## Stack
Vite + React + TypeScript (strict). Router: `HashRouter` (GitHub Pages, no 404 on reload). Styling: Tailwind CSS.
Graph: Cytoscape.js. Map: Leaflet (react-leaflet) with OSM tiles and attribution plus "Boundaries: geoBoundaries (OCHA ROCCA, CC BY 3.0 IGO; © OpenStreetMap contributors, ODbL)". Charts: ECharts or Recharts.
Tests: Vitest (+ Testing Library); one Playwright smoke test is welcome but optional today.
`vite.config.ts` `base: "/Semurg/"`.

Design: dark operations-centre look fits the audience (judges from a public-security university): dense, calm, readable, high contrast, one accent colour,
type badges per object type, source badges per source. It must also be clear on a projector. Use the `frontend-design` or `ui-toolkit` skill if you have it.
Nomination "Eng yaxşi UI/UX dizayn" exists: design quality earns points.

## Files
- Create `web/` (package.json, vite, tsconfig, tailwind, eslint), `web/src/main.tsx`, `App.tsx`, `routes/*`, `components/*`,
  `web/src/types/contract.ts` (re-export from `../../../contracts/contract.ts` via a path alias, do not copy),
  `web/src/data/client.ts` (`DataClient` interface; `StaticClient` reads `import.meta.env.BASE_URL + "data/..."` with shard logic from the contract; `ApiClient` stub for the final),
  `web/src/lib/normalize.ts` (port of the contract rules; test against `contracts/normalize_cases.json`), `web/src/lib/shard.ts` (fnv1a32 % shards),
  `web/src/i18n/uz.ts`, `web/src/fixtures/` (contract-shaped fixtures until checkpoint 1), `web/src/state/` (role, audit log in localStorage, watchlist acks)
- Create `.github/workflows/pages.yml`: on push to `main` and manual; Python 3.12, `pip install -e platform`, `python -m semurg.export --out web/public/data --scale full`,
  Node 24, `npm ci`, `npm run build`, upload `web/dist`, deploy with `actions/deploy-pages`. Cache pip and npm.

## Steps

### P1, due 12:30 (checkpoint 1)
1. Scaffold, lint, typecheck, test, build scripts; Tailwind theme; layout: left nav (all routes in the spec), top bar (search box, role, alerts count), synthetic banner, AI drawer toggle.
2. `/kirish` role choice (Tergovçi, Tahlilçi, Rahbar, Auditor), stored locally; role changes what is masked.
3. `/qidiruv`: results grouped by type with source badges; uses `search/<key>.json` and `normalize`.
4. `/obyekt/:type/:id`: properties with provenance per value (which source, raw spelling), merged-from list, linked objects grouped by link type, mini timeline, "Grafga qöşiş".
   Sensitive values masked; unmask asks for a purpose and writes an `AuditEntry`.
5. Report to the coordinator: screenshots path, what works on fixtures.

### P2, due 16:00 (checkpoint 2)
After checkpoint 1 switch to real data: `cd D:\projects\semurg\s1-platform\platform; python -m semurg.export --out D:\projects\semurg\s2-web\web\public\data --scale small`.
6. `/graf`: add objects, expand neighbours, filter link types, shortest path between two selected nodes (client-side BFS over loaded links, depth at most 4), community colouring, PNG export.
7. `/xarita`: region choropleth, district drill-down, layers (incidents, camera hits, red mahallas, heatmap), time slider.
8. `/vaqt/:type/:id`: timeline with source filter.
9. `/ogohlantirishlar`: alert list, severity, evidence objects, acknowledge (audit).
10. `/prognoz`: region to district to mahalla drill-down, crime-type filter, history + forecast with band, model vs baseline backtest number, red mahallas table with drivers and recommendations, causes register table with statuses.
11. `/ishlar`: case list with filters, case detail, linked-case suggestions with evidence ("shared phone ...", "same car seen by cameras ..."), "Birlaştiriş" merge into one investigation (local state + audit).
12. `/integratsiya`: sources with record counts, last sync, field mapping; entity resolution numbers and examples.
13. `/audit`: seed + local entries, filter by user and action.
14. `/` dashboard: KPIs, region choropleth, monthly trend, alerts, red mahalla count, scenario shortcuts (from `scenarios.json`).
15. AI drawer: rule-based intents in Uzbek over the loaded data (e.g. "Olmazor tumanida ötgan oydagi öğirliklar", "<name> kim bilan bog'liq", "qaysi mahallalar qizil"), each answer links the objects it used. Mark it "MVP: qoidaga asoslangan".
16. CI workflow; `PR.md` in `web/` (what, screenshots, how to run).

### P3, 17:00-19:00
17. Fixes from coordinator QA first. Then performance (lazy routes, shard caching), empty and error states, keyboard focus, projector check at 1366x768 and 1920x1080.

## Acceptance
- Every route in the spec renders on real `--scale small` data without console errors; reload on any route works under `/Semurg/`.
- Initial download at most 3 MB (data + JS), measured in DevTools.
- Scenarios A-D can be walked from the dashboard shortcuts.
- Unmask writes to the audit log and the audit screen shows it.
- Map shows all 14 top-level units and their districts with attribution.

## QA the coordinator runs
- The 10 rows in `docs/plan/coordination-plan.md` § QA, locally and on the Pages URL.

## Ask, do not guess
- Any data you need that the contract does not carry; route names; anything in `contracts/`.

## Not in scope
- Data generation, backend, real authentication, LLM calls, deck and video.
