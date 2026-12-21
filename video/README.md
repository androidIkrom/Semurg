# Demo video pipeline

Sources for the Semurğ demo video (1:54, 1920×1080, 60 fps). The rendered video is not stored here. The landing page serves a 720p copy at `web/public/media/semurg-demo-720p.mp4`.

| Step | Script | Output |
| --- | --- | --- |
| Record app scenes from a local preview (`vite preview` on port 4317) | `node rec.cjs all` | `frames/<scene>/*.jpg`, `frames/<scene>.json` |
| Narration (edge-tts `uz-UZ-MadinaNeural`) | `python tts.py [ids]` | `tts/` |
| Subtitles (2026 alphabet) | `python subs.py`, then `node cards.cjs subs` | `subs/` |
| Brand cards | `node cards.cjs cards` | `cards/` |
| Compose, mix and assemble | `MUSIC=<track.mp3> python comp.py` | `demo.mp4` |

Setup:
- `npm i` (Playwright uses the installed Chrome);
- `pip install edge-tts numpy pillow`;
- ffmpeg on PATH.

Music is not included. The video uses Mixkit "Digital Clouds" under the Mixkit free licence: download it yourself and pass its path in `MUSIC`.

The scenes are recorded on the small synthetic export. The video-search scene uses open-licence street footage with faces blurred (see `web/public/video/SOURCES.md`).
