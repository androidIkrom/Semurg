# Semurg demo: storyboard (vizavi_motion v1.6.1 + pitch-video-deck)

Brief: ≤ 2:00, ≤ 100 MB, MP4 1920×1080, 60 fps, H.264 yuv420p, AAC. Uzbek AI voice (edge-tts Madina), subtitles in the
2026 alphabet. Recorded from the local build (small synthetic data). Style: 2.5D product motion.

## Single thread
Scattered points (nine agency databases, three cases in three districts) are joined by one gold thread. The thread is
Semurg: it finds, links, warns and predicts. Every card uses the same gold line; every product scene ends on a
result that the thread "lands" on (ding).

## Look
Ink #0E1726 / panel #15233A, gold #E3B341, light #EEF1F6; Rubik for display, Inter for body (deck fonts).
Product scenes: the real recording is a floating panel on a dark stage with a soft grid; it drifts in a slow
yaw/pitch arc (±4°) with parallax on the grid; on a zoom event the panel flattens and fills the frame so text is
readable; after the zoom it lifts back into depth. Cards: CSS 3D scene scrubbed per frame at 60 fps with a slow
camera dolly (perspective + rotateY drift), never ffmpeg zoompan.

## Scenes (variants → choice)

| # | Scene | Variants considered | Chosen and why |
|---|---|---|---|
| 1 | Story 7 s | a) map of Tashkent with 3 red pins; b) 3 case folders on 3 desks; c) 9 database tiles scattered, 3 case cards, no link; d) a clock of weeks | c+a: three case cards on a dim Tashkent district outline, nine database chips drifting apart; ends on "?" — sets up the thread |
| 2 | Intro 6 s | a) logo fade; b) gold thread links the 3 cases and draws the ✦ star; c) text slam | b: the thread is the product; PF-241 pill lands with "Semurg!" |
| 3 | 4 problem cards 4.5–5 s | a) red "!" pill + headline (Murosa style); b) number big in depth; c) split screen before/after | a+b: N‑MUAMMO pill, big faint number in depth, headline with gold brush underline, then the "Semurg:" chip tilts in |
| 4 | Topadi (search) | a) type a Latin name; b) type Cyrillic and get the Latin record; c) show the 5 spellings | b+c: type "Шерзод Каримов", one result; open the card; spotlight the five source spellings |
| 5 | Boğlaydi (cases + graph) | a) graph only; b) case workspace evidence then graph path; c) merge button | b: evidence (shared phone, car) then the shortest path Şerzod → Tamara in gold; merge decision stays with the investigator |
| 6 | Ogohlantiradi (camera) | a) alert list; b) alert → map route; c) vehicle card passes | b: the alert card zooms, then the 7-camera route on the map |
| 7 | Oldindan köradi (forecast) | a) national map; b) Bobur MFY chart with band; c) recommendations table | b+c: chart rising 2,3,5,7,9 and the forecast band; then the recommendation with the responsible agency |
| 8 | Audit (extra, no card) | a) audit table only; b) unmask dialog with purpose then audit row | b: shows the control, not just the log |
| 9 | Outro 6 s | a) logo + slogan; b) thread retracts into the star; c) URL + QR | a+c: Semurg, "Tarqoq maʼlumotdan — aniq qarorga", site URL |

## Sound
Music: Mixkit "Motivating Mornings" (Mixkit Free License), time-fitted, ducked under the voice. SFX synthesized:
click on real clicks, ding on each result, pop on callouts/solution chips, whoosh on transitions, a low "thread"
swell under the intro. Sync points: the ding lands on the result frame; the intro stamp lands on "Semurg!".

## Risks and probe
Main risk: the 2.5D panel warp blurring small UI text and render time at 60 fps. Probe: render the search clip
alone, check a zoomed frame for legibility and time per frame before the full build.
