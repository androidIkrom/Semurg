# Semurg: coordination plan (2 streams + coordinator)

2026-12-21 · coordinator · repo https://github.com/androidIkrom/Semurg (public) · deadline 2026-12-21 23:59, target submit 22:00 (Tashkent time).

## Verdict

Full scale (whole country, all screens in `docs/product/semurg-spec.md`) as a **static web app on the full synthetic dataset**, hosted on GitHub Pages,
because stage 1 needs a hosted MVP tonight and a static site cannot go down during review. The live backend (same contract over HTTP) is built in parallel by S1
and becomes the demo mode for the final on 2026-12-25.

## Streams

| stream | checkout | branch | owns |
| --- | --- | --- | --- |
| S1 platform | `D:\projects\semurg\s1-platform` (worktree) | `ikrom/s1-platform` | `platform/**`, `backend/**` |
| S2 web | `D:\projects\semurg\s2-web` (worktree) | `ikrom/s2-web` | `web/**` (not `web/public/data/`), `.github/workflows/**` |
| coordinator | `D:\projects\semurg\Semurg` (main clone, QA) | `main` | `docs/**`, `contracts/**`, `CLAUDE.md`, `README.md`, root `.gitignore`, deck, video, form texts |

Shared-file owners: `contracts/contract.ts` and `contracts/normalize_cases.json` are the coordinator's; a stream that needs a change asks, the coordinator edits main and tells both.
`web/public/data/` is generated, gitignored, and written only by `python -m semurg.export`.

## Interface between streams

- Contract: `contracts/contract.ts` (bundle layout in its header, shapes, API list).
- Build command, frozen: `python -m semurg.export --out <dir> [--scale full|small] [--seed 2026]`, run from `platform/` after `pip install -e .`.
  `--scale small` (~5,000 persons) must finish in under 30 s for S2's development loop; `--scale full` must finish in under 10 minutes and 2.5 GB RAM in CI.
- S2 gets data before S1 merges by running S1's exporter from S1's worktree into its own folder:
  `cd D:\projects\semurg\s1-platform\platform; python -m semurg.export --out D:\projects\semurg\s2-web\web\public\data --scale small`
  Until checkpoint 1, S2 works on its own fixtures in `web/src/fixtures/` that follow the contract.
- CI (S2 writes it): checkout, set up Python 3.12, `pip install -e platform`, export `--scale full` into `web/public/data`, `npm ci && npm run build` in `web/`, deploy to Pages.

## Timeline (Tashkent time)

| time | S1 platform | S2 web | coordinator |
| --- | --- | --- | --- |
| 10:45 | start P1 | start P1 | dispatch, answer questions |
| **12:30 checkpoint 1** | `--scale small` export with admin, geo, objects, links, events, search, sources, er_stats, cases | shell, routing, design, search, object card on fixtures | run S1's export into S2, check contract fit |
| 12:30-16:00 P2 | incidents, stats, forecast, risk, causes, alerts, watchlist, scenarios A-D; `--scale full`; tests | graph, map, timeline, alerts, prognoz, cases, integratsiya, audit, AI drawer, dashboard; CI workflow | write deck skeleton and form texts |
| **16:00 checkpoint 2** | full export done, PR draft | all screens on small data, PR draft | QA both locally |
| 16:00-17:00 | PR S1 opened (coordinator pushes after user go), user merges | rebase on main after S1 merge, PR S2, user merges | Pages live, QA on the public URL |
| 17:00-19:00 P3 | backend FastAPI on the same contract (final mode), fixes from QA | fixes from QA, polish, performance | screenshots, deck, video recording |
| 19:00-21:00 | fixes only | fixes only, second PR if needed | video final, deck PDF, sizes checked |
| 21:00-22:00 | stop | stop | user registers and submits; buffer until 23:59 |

After submission (2026-12-23..25): live backend mode, LLM assistant, Postgres, more tests, IP registration step, rehearsal. Planned separately.

## Rules for both streams

- Never push to `main`. Commit only when the user types `/commit` in that window. The coordinator pushes branches and opens PRs after the user says go; the user merges.
- No AI co-author lines in commits (user rule).
- Ask the coordinator, do not guess: contract gaps, a shape you want changed, anything another stream owns.
- One Gradle-free laptop with about 5 GB free RAM: no parallel heavy builds; S1's full export and S2's production build should not run at the same minute (tell the coordinator before a full run).
- All UI and generated Uzbek text in the 2026 alphabet (Ö ö, Ğ ğ, Ş ş, Ç ç, tutuq ʼ U+02BC).
- Every screen and every export carries the synthetic-data marker.

## QA the coordinator runs (in a browser, on the public URL and locally)

1. Fresh browser opens the Pages URL; first paint under 3 s on a normal connection; synthetic banner visible.
2. Search "Şerzod", "Sherzod" and "Шерзод" return the same person; plate and phone search work.
3. Scenario A: from the case list, linked-case suggestion shows evidence; graph shows the group of 5; path between two suspects found.
4. Scenario B: complaints network with 5 phones and 3 cards; damage total shown.
5. Scenario C: alert opens the vehicle, the map shows the route.
6. Scenario D: prognoz drill-down region to district to mahalla; the mahalla is red with recommendations and a backtest number.
7. Unmasking a PINFL asks for a purpose and appears in the audit log.
8. Every route reloads without 404 on Pages.
9. All 14 regions and their districts appear on the map and in the prognoz drill-down.
10. No console errors on any screen.

## Risks

| risk | mitigation |
| --- | --- |
| Full bundle too large for Pages or the browser | sharded files; initial load only manifest, admin, geo, dashboard stats; budget: initial download at most 3 MB, big files gzipped (`.json.gz`), compressed bundle at most 250 MB |
| District boundaries for Uzbekistan | S1 uses geoBoundaries UZB ADM2 (OCHA ROCCA 2020, CC BY 3.0 IGO, attribution "Boundaries: geoBoundaries (OCHA ROCCA), CC BY 3.0 IGO"); regions merged from districts; newer districts missing in 2020 (e.g. Yangihayot); if a district has no polygon, it gets a point |
| Merge conflict between streams | disjoint folders; only the coordinator touches contracts and root files |
| Deadline | at 19:00 whatever is green ships; screens not done get hidden, not shown broken |
| Video longer than 2:00 or larger than 100 MB | coordinator checks with ffprobe before upload |

## Verified vs assumed

Verified: rules text (nizom.docx), scoring, deadline on the site, PF-241 contents (UzDaily), repo is public and empty, Python 3.13 and Node 24 on the laptop.
Assumed: the platform form accepts a URL for the MVP and file uploads for the deck and video (check after login); geoBoundaries has usable UZB ADM2; GitHub Pages is enabled for the repo (Actions source).
