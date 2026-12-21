# S2: Semurg web app

Branch `ikrom/s2-web`. The whole web client (`web/`) and the Pages workflow (`.github/workflows/pages.yml`).

## What

A static React app that reads the bundle exported by `python -m semurg.export` and shows it in Uzbek (2026 Latin alphabet). Every screen carries the synthetic-data banner, and so does every PNG export.

| Route | Screen |
|---|---|
| `/` (no session), `/haqida` | Public landing: hero, the problem in figures, PF-241 band, the four verbs with app screenshots linking to scenarios, demo video (lazy, `preload="none"`), security, live counts from `manifest.json`, roadmap, footer with attribution. Signed-in users get the dashboard on `/`; the sidebar links "Loyiha haqida". The team name is `TEAM_NAME` in `src/lib/project.ts` |
| `/kirish` | Role sign-in: tergovçi, tahlilçi, rahbar, auditor |
| `/` | Dashboard: last month's crimes against a year ago, red mahallas, active alerts, ontology size, scenario shortcuts A–D, region choropleth (SVG), national trend, top crime types, latest alerts |
| `/qidiruv` | Unified search: Latin, Cyrillic and old-alphabet spellings, phone, plate, card and PINFL keys. Equal matches order by register-resolved, watch-listed, case links, link degree, sources, label, id |
| `/obyekt/:type/:id` | Object card: properties with provenance per source, masked sensitive values (unmask needs a purpose and writes to the audit log), links, mini timeline, map route link |
| `/graf` | Link graph (Cytoscape): `?ids=a,b,c` seeds the working set; expand, filter link types, community colours, shortest path in gold, legend, node list for keyboard users, PNG export with banner |
| `/ishlar`, `/ishlar/:id` | Cases: recent and per region; linked-case suggestions with evidence chips; merge (audited); open the group in the graph |
| `/xarita` | Map (Leaflet): region choropleth per 10 000 people, district drill-down, point-only districts as dashed markers; nationally choropleth and camera alerts only, inside a region also incidents (month window), density and red mahallas; `?object=<id>` draws the last 24 hours of camera passes as a numbered route |
| `/vaqt/:type/:id` | Timeline of one object's events (unknown ids show "Obyekt topilmadi", as on the card) |
| `/ogohlantirishlar` | Alerts with evidence, acknowledge (audited), watchlist; camera alerts link to the map route |
| `/prognoz` | Forecast (PF-241): `?scope=region\|district\|mahalla&id=<id>&type=<CrimeType>`; fact + forecast + band, model vs seasonal-naive backtest, child table, red mahallas with drivers and recommendations, causes register |
| `/video-qidiruv` | Video search (Tergovçi, Tahlilçi; lazy chunk ~5 KB gz): reads `public/video/index.json` and `faces.json` (from S1) only on this route. Filters by camera, tuman, time range, upper/lower clothing colour and face only, with a live count; result cards show thumb, "Kuzatuv #N", camera, time, attributes and confidence. The player opens at the track start (`preload="metadata"`) and draws every visible box over the video, interpolated per frame (`requestVideoFrameCallback`, `timeupdate` fallback), the selected one gold; a timeline strip of track segments seeks on click. "Öxşaş yuzlarni topiş" opens the reason dialog, writes the `face_search` audit entry, and only then shows up to 10 precomputed matches with "öxşaşlik %". No embeddings ship, and tracks are anonymous: no names or case links. `?track=<id>` opens a track, `?camera=<id>` presets the camera. Missing files, fields or cameras read as empty. The camera card lists its tracks under "Video yozuvlar" |
| `/integratsiya` | Connected sources, field mappings, entity-resolution stats |
| `/audit` | Audit log (seed + this session), filters |

The AI drawer is rule-based, and every answer links the objects it used. It handles "qaysi mahallalar qizil", "<name> kim bilan boğliq", "<tuman>da ötgan oydagi <jinoyat>" and falls back to search.

Media: `web/public/media/` holds the demo video (720p, 9 MB, loaded only when played), its poster and four WebP screenshots (~25–70 KB, lazy).

Shards are read by FNV-1a over the full id (`manifest.shards`, never hardcoded); `.json.gz` files are decoded with `DecompressionStream`. Graph, map and forecast load as separate chunks, and the first screen loads no chart or map library (index ≈109 KB gzip).

## Screenshots

Video search on S1's real clips (7 clips, 272 tracks) at 1366×768: `v-1366-results.png`, `v-1366-player.png` (clip06, busy frame), `v-1366-faces.png` (a track with a "boşqa kamera" match), `v-1366-sources.png`; at 390×844: `v-390-results.png`, `v-390-player.png`.

Landing at 1366×768: `l-1366-hero.png`, `l-1366-pf241.png`, `l-1366-yecim.png`, `l-1366-footer.png`; at 390×844: `l-390-hero.png`, `l-390-pf241.png`.

App:

Taken on `--scale small` at 1440×900, in `out/screens/` of the S2 checkout (gitignored; attach to the PR):
`p2-15-dashboard.png`, `p2-16-dashboard-map.png`, `p2-01-qidiruv-real.png`, `p2-02-obyekt-real.png`, `p2-03-ish-A1.png`, `p2-05-graf-yol.png`, `p2-07-prognoz-D.png`, `p2-08-prognoz-region.png`, `p2-11-prognoz-causes.png`, `p2-12-xarita.png`, `p2-13-xarita-TK.png`, `p2-14-xarita-C.png`, `p2-06-integratsiya.png`, `p2-17-ai-olmazor.png`.

## How to run

```sh
# 1. Data (from the platform checkout; small is enough locally)
cd platform
python -m semurg.export --out ../web/public/data --scale small

# 2. Web
cd ../web
npm ci
npm run dev        # http://localhost:5173/Semurg/
npm run lint && npm run typecheck && npm test
npm run build      # dist/, served under /Semurg/
```

With no data bundle, the app falls back to the built-in fixtures (`VITE_DATA=fixtures` forces them).

`pages.yml` runs on a push to `main` or by hand (`scale` = full or small): it exports the bundle with seed 2026, runs lint, typecheck and tests, builds, and deploys `web/dist` to GitHub Pages.
