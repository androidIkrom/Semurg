# Murosa demo: renders scene clips (smooth zoom + blur spotlight + subtitles), card clips, xfade transitions,
# and a numpy audio mix (voice placed on the action, ducked music and SFX). Built on the Nihol comp.py.
# Usage: python comp.py [clipname,...|audio|assemble]   (no args = everything)
import bisect, json, os, subprocess, sys, wave
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W = os.path.dirname(os.path.abspath(__file__))
FPS, OW, OH = 60, 1920, 1080
SR = 48000
MUSIC = os.environ.get("MUSIC", os.path.join(W, "music.mp3"))
MUSIC_LEN = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", MUSIC], capture_output=True, text=True).stdout)  # copy assets/music-*.mp3 here or set MUSIC
OUT = os.environ.get("OUT", os.path.join(W, "demo.mp4"))

DUR = json.load(open(f"{W}/durations.json"))
ORDER = ["story", "intro", "p1", "search", "p2", "cases", "graph", "p3", "camera", "vsearch", "p4", "forecast", "audit", "outro"]
CLIPS = [(n, DUR[n]) for n in ORDER]
CARDS = {"story", "intro", "outro", "p1", "p2", "p3", "p4"}
# card -> feature: circle opens; feature -> feature: smooth slide; feature -> card: slide; outro: fade
XF = []
for a, b in zip(ORDER, ORDER[1:]):
    if b == "outro": XF.append(("fade", .8))
    elif a == "story": XF.append(("fade", .6))
    elif a in CARDS and b not in CARDS: XF.append(("circleopen", .5))
    elif a not in CARDS and b not in CARDS: XF.append(("smoothleft", .5))
    else: XF.append(("smoothup" if a == "intro" else "smoothleft", .5))
START = [0.0]
for i in range(1, len(CLIPS)):
    START.append(START[-1] + CLIPS[i - 1][1] - XF[i - 1][1])
TOTAL = START[-1] + CLIPS[-1][1]
ST = {n: START[i] for i, (n, _) in enumerate(CLIPS)}
VOICE_AT = 0.6
VOICES = {"search": ["s1_0", "s1_1", "s1_2"], "cases": ["s2_0", "s2_1"], "graph": ["s2_2"], "camera": ["s3_0", "s3_1"], "vsearch": ["s3_2", "s3_3"],
          "forecast": ["s4_0", "s4_1"], "audit": ["s5_0", "s5_1"]}
# clicks in the graph form, grey map tiles and the page change in audit play faster (rec start, end, weight)
WARP = {"graph": [(0.8, 5.4, .55)], "camera": [(3.6, 5.0, .35)], "vsearch": [(5.5, 7.3, .45), (10.4, 16.3, .4)], "audit": [(5.3, 7.8, .4)]}
SKIP_SPOT_SMALL = 30
GROW = {}
TRIM = {}
SUB_TOP = set()
EXTRA = {}
# voice group anchors: (event type, index, offset in output seconds)
ANCHOR = {"search": {1: ("ding", 0, 0.0), 2: ("ding", 1, -0.3)}, "cases": {1: ("spot", 0, -0.4)}, "graph": {0: ("ding", 0, -0.6)},
          "camera": {1: ("ding", 1, 0.0)}, "vsearch": {1: ("click", 3, -0.2)}, "forecast": {1: ("zoom", 1, -1.2)}, "audit": {1: ("ding", 0, -0.2)}}
# where a solution chip lands on each problem card (matches cards.cjs)
SOL_AT = {f"p{i}": max(2.3, DUR[f"p{i}"] - 2.2) for i in range(1, 5)}

def ease(x):
    x = min(max(x, 0.0), 1.0)
    return 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2

def load_rec(name):
    d = json.load(open(f"{W}/frames/{name}.json", encoding="utf8"))
    t0 = d["t0"] + TRIM.get(name, 0.0)
    d["ft"] = [f - t0 for f in d["frames"]]
    d["R"] = d["end"] - t0
    d["evs"] = sorted([dict(e, t=e["t"] - t0) for e in d["ev"] if e["t"] - t0 >= 0] + EXTRA.get(name, []), key=lambda e: e["t"])
    zi = 0
    for e in d["evs"]:
        if e["type"] == "zoom":
            dh = GROW.get(name, {}).get(zi)
            if dh and e.get("r"): e["r"] = dict(e["r"], h=e["r"]["h"] + dh)
            zi += 1
    pts, w = [0.0], [1.0]
    for a, b, wt in WARP.get(name, []):
        pts += [a, b]; w += [wt, 1.0]
    pts.append(d["R"])
    seg = [(pts[i + 1] - pts[i]) * (w[i] if i < len(w) else 1) for i in range(len(pts) - 1)]
    g = DUR[name] / sum(seg)
    outp = np.concatenate([[0], np.cumsum(seg) * g])
    P = np.array(pts)
    d["r2o"] = lambda t: float(np.interp(t, P, outp))
    d["o2r"] = lambda t: float(np.interp(t, outp, P))
    return d

def cam_track(evs, VW, VH, smax=1.7):
    """f(t_rec) -> (s, cx, cy) in css px; each key eases from the value at its start over 0.8 s"""
    keys = []
    for e in evs:
        if e["type"] == "zoom" and e.get("r"):
            r = e["r"]
            # keep the target above the subtitle band (~150 output px at the bottom)
            s = max(1.0, min(smax, 0.88 * VW / r["w"], (0.86 * VH - 150 * VW / OW) / r["h"]))
            band = 150 * VW / OW / s
            hw, hh = VW / 2 / s, VH / 2 / s
            cx = min(max(r["x"] + r["w"] / 2, hw), VW - hw)
            cy = min(max(r["y"] + r["h"] / 2 + band / 2, hh), VH - hh)
            keys.append((e["t"], (s, cx, cy)))
        elif e["type"] == "unzoom":
            keys.append((e["t"], (1.0, VW / 2, VH / 2)))
    def g(t):
        v = (1.0, VW / 2, VH / 2)
        for i, (kt, tgt) in enumerate(keys):
            if t < kt: break
            nxt = keys[i + 1][0] if i + 1 < len(keys) else 1e9
            k = ease((min(t, nxt) - kt) / 0.8)
            v = tuple(a + (b - a) * k for a, b in zip(v, tgt))
        return v
    return g

SUBS = {s["id"]: s for s in json.load(open(f"{W}/subs.json", encoding="utf8"))}

def draw_spots(img, spots):
    """focus: outside the highlighted rect is blurred (never darkened); yellow ring around it"""
    if not spots: return img
    amax = max(a for _, a in spots)
    blur = img.resize((OW // 4, OH // 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1.6)).resize((OW, OH), Image.BICUBIC)
    mask = Image.new("L", (OW, OH), int(255 * amax)); md = ImageDraw.Draw(mask)
    for (x0, y0, x1, y1), a in spots:
        p = 14 + 10 * (1 - a)
        md.rounded_rectangle([x0 - p, y0 - p, x1 + p, y1 + p], radius=18, fill=0)
    mask = mask.filter(ImageFilter.GaussianBlur(6))
    img = Image.composite(blur, img, mask).convert("RGBA")
    ov = Image.new("RGBA", (OW, OH), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for (x0, y0, x1, y1), a in spots:
        p = 14 + 10 * (1 - a)
        od.rounded_rectangle([x0 - p, y0 - p, x1 + p, y1 + p], radius=18, outline=(255, 229, 138, int(255 * a)), width=5)
    return Image.alpha_composite(img, ov).convert("RGB")

def draw_subs(img, groups, t, subimg, cx):
    for g in groups:
        a0, a1 = g["t0"], g["t1"]
        if not (a0 <= t <= a1 + 0.2): continue
        k = min(1, (t - a0) / 0.2) * (1 - min(1, max(0, (t - a1) / 0.2)))
        sub = subimg[g["id"]]
        if k < 1:
            sub = sub.copy(); sub.putalpha(sub.getchannel("A").point(lambda v: int(v * k)))
        y = (40 if g["id"] in SUB_TOP else OH - 40 - sub.height) + int(14 * (1 - ease(min(1, (t - a0) / 0.25))))
        img.paste(sub, (cx - sub.width // 2, y), sub)
    return img

def voice_groups(name, rec):
    out, prev_end = [], VOICE_AT - 0.1
    for i, vid in enumerate(VOICES[name]):
        L = SUBS[vid]["end"]
        at = prev_end + 0.3 if i else VOICE_AT
        an = ANCHOR.get(name, {}).get(i)
        if an:
            cand = [e for e in rec["evs"] if e["type"] == an[0]]
            if an[1] < len(cand):
                at = max(at if i else 0.3, rec["r2o"](cand[an[1]]["t"]) + an[2])
        at = max(min(at, DUR[name] - 0.6 - L), prev_end + 0.3 if i else 0.3)
        out.append({"id": vid, "t0": round(at, 3), "t1": round(at + L + 0.05, 3)})
        prev_end = at + L
    if prev_end > DUR[name] - 0.3:
        print("WARNING voice overruns", name, round(prev_end, 2), DUR[name])
    return out

ENTRY = 1.2  # seconds of the 3D browser-window entry at the start of each desktop scene
STAGE = CHROME = None
CALLS = [dict(c, i=i) for i, c in enumerate(json.load(open(f"{W}/callouts.json", encoding="utf8")))]
TIPS = json.load(open(f"{W}/calls/tips.json"))

def persp_coeffs(dst, src):
    """PIL PERSPECTIVE coefficients mapping output (dst quad) pixels back to input (src) pixels"""
    A, B = [], []
    for (x, y), (u, v) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); B.append(v)
    return np.linalg.solve(np.array(A, float), np.array(B, float)).tolist()

RMASK = None
def stage25d(img, to, s, T):
    """2.5D: the screen is a floating panel over the stage; it drifts in a slow yaw/pitch arc with grid parallax,
    flattens to full frame while the camera is zoomed in (readable), and enters from a turned pose."""
    global STAGE, RMASK
    import math
    if STAGE is None:
        STAGE = Image.open(f"{W}/stage_bg.png").convert("RGB")
        RMASK = Image.new("L", (OW, OH), 0); ImageDraw.Draw(RMASK).rounded_rectangle([0, 0, OW - 1, OH - 1], radius=26, fill=255)
    flat = ease((s - 1.0) / 0.08)
    e = ease(to / 1.1)
    x = (1 - e)  # entry amount
    out_k = ease((to - (T - 0.9)) / 0.9)  # lift back a little before the cut
    depth = max(1 - flat, x, 0.6 * out_k)
    if depth < 0.004: return img
    ph = (hash(T) % 7) / 7 * math.tau
    yaw = (1 - flat) * math.radians(3.4) * math.sin(math.tau * to / 8.0 + ph) + x * math.radians(-16)
    pitch = (1 - flat) * math.radians(1.8) * math.sin(math.tau * to / 10.0 + ph + 1.3) + x * math.radians(7)
    sc = 1 - 0.115 * max(1 - flat, 0.6 * out_k) - 0.24 * x
    w, h, f = OW * sc / 2, OH * sc / 2, 2600.0
    cx = OW / 2 + (1 - flat) * 18 * math.sin(math.tau * to / 8.0 + ph + 2) + 60 * x
    cy = OH / 2 - 6 + 30 * x
    def proj(px, py):
        X = px * math.cos(yaw); Z = px * math.sin(yaw)
        Y = py * math.cos(pitch) - Z * math.sin(pitch); Z = Z * math.cos(pitch) + py * math.sin(pitch)
        k = f / (f + Z)
        return (cx + X * k, cy + Y * k)
    dst = [proj(-w, -h), proj(w, -h), proj(w, h), proj(-w, h)]
    src = [(0, 0), (OW, 0), (OW, OH), (0, OH)]
    rgba = img.convert("RGBA"); rgba.putalpha(RMASK)
    warped = rgba.transform((OW, OH), Image.PERSPECTIVE, persp_coeffs(dst, src), Image.BICUBIC)
    ox = int(min(max(140 - math.degrees(yaw) * 9, 0), 280)); oy = int(min(max(80 - math.degrees(pitch) * 9, 0), 160))
    out = STAGE.crop((ox, oy, ox + OW, oy + OH))
    q = 4
    sh = Image.new("L", (OW // q, OH // q), 0)
    ImageDraw.Draw(sh).polygon([((x0 + 14) / q, (y0 + 40) / q) for x0, y0 in dst], fill=int(170 * min(1, depth * 3)))
    sh = sh.filter(ImageFilter.GaussianBlur(9)).resize((OW, OH), Image.BILINEAR)
    out.paste((4, 7, 14), (0, 0, OW, OH), sh)
    out.paste(warped, (0, 0), warped)
    edge = Image.new("RGBA", (OW, OH), (0, 0, 0, 0))
    ImageDraw.Draw(edge).line(dst + [dst[0]], fill=(47, 155, 255, int(90 * min(1, depth * 2))), width=2)
    return Image.alpha_composite(out.convert("RGBA"), edge).convert("RGB")

CALL_IMG = {}
def draw_calls(img, name, t):
    for c in CALLS:
        if c["clip"] != name or not (c["t0"] <= t <= c["t1"] + 0.25): continue
        if c["i"] not in CALL_IMG: CALL_IMG[c["i"]] = Image.open(f"{W}/calls/{c['i']}.png").convert("RGBA")
        im = CALL_IMG[c["i"]]
        tx, ty = TIPS[str(c["i"])]
        kin = min(1, (t - c["t0"]) / 0.3); kout = 1 - min(1, max(0, (t - c["t1"]) / 0.25))
        sc = 0.7 + 0.3 * (1 - (1 - kin) ** 3) + 0.06 * np.sin(np.pi * kin)  # pop with a small overshoot
        a = kin * kout
        if sc != 1:
            im2 = im.resize((int(im.width * sc), int(im.height * sc)), Image.BICUBIC); tx2, ty2 = tx * sc, ty * sc
        else:
            im2, tx2, ty2 = im, tx, ty
        if a < 1:
            im2 = im2.copy(); im2.putalpha(im2.getchannel("A").point(lambda v: int(v * a)))
        img.paste(im2, (int(c["x"] - tx2), int(c["y"] - ty2)), im2)
    return img

def render_feature(name):
    rec = load_rec(name)
    T = DUR[name]
    phone = name == "phone"
    if phone:
        bg = Image.open(f"{W}/phone_bg.png").convert("RGB")
        pmask = Image.open(os.path.join(W, "phone_mask.png")).convert("L")
        VW, VH, dpr, evs = OW, OH, 1.0, []
    else:
        VW, VH, dpr, evs = rec["vp"]["width"], rec["vp"]["height"], rec["dpr"], rec["evs"]
    cam = cam_track(evs, VW, VH)
    spots = [e for e in rec["evs"] if e["type"] == "spot" and e.get("r") and e["r"]["h"] >= SKIP_SPOT_SMALL]
    groups = voice_groups(name, rec)
    json.dump(groups, open(f"{W}/clips/{name}_voice.json", "w"))
    subimg = {g["id"]: Image.open(f"{W}/subs/{g['id']}.png").convert("RGBA") for g in groups}
    files = sorted(os.listdir(f"{W}/frames/{name}"))
    ff = subprocess.Popen(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                           "-s", f"{OW}x{OH}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast",
                           "-pix_fmt", "yuv420p", f"{W}/clips/{name}.mp4"], stdin=subprocess.PIPE)
    cache = (None, None)
    n = int(round(T * FPS))
    for fi in range(n):
        to = fi / FPS
        tr = rec["o2r"](to)
        idx = max(0, min(len(files) - 1, bisect.bisect_right(rec["ft"], tr) - 1))
        if cache[0] != idx:
            src = Image.open(f"{W}/frames/{name}/{files[idx]}").convert("RGB")
            if phone:
                comp = bg.copy()
                scr = src.resize((440, int(round(src.height * 440 / src.width))), Image.LANCZOS).crop((0, 0, 440, 920))
                comp.paste(scr, (1156, 80), pmask)
                src = comp
            cache = (idx, src)
        src = cache[1]
        s, cx, cy = cam(tr)
        S = s * OW / VW
        x0 = min(max(0.0, (cx - OW / 2 / S) * dpr), src.width - OW / S * dpr)
        y0 = min(max(0.0, (cy - OH / 2 / S) * dpr), src.height - OH / S * dpr)
        box = (max(0.0, x0), max(0.0, y0), min(src.width, x0 + OW / S * dpr), min(src.height, y0 + OH / S * dpr))
        img = src.resize((OW, OH), Image.LANCZOS, box=box)
        act = []
        for e in spots:
            a = min(1, (tr - e["t"]) / 0.25) * (1 - min(1, max(0, (tr - e["t"] - e["d"]) / 0.3)))
            if a > 0.01:
                r = e["r"]
                x0 = (r["x"] - cx) * S + OW / 2; y0 = (r["y"] - cy) * S + OH / 2
                act.append(((x0, y0, x0 + r["w"] * S, y0 + r["h"] * S), a))
        img = draw_spots(img, act)
        if not phone: img = stage25d(img, to, s, T)
        img = draw_calls(img, name, to)
        img = draw_subs(img, groups, to, subimg, 590 if phone else OW // 2)
        ff.stdin.write(img.tobytes())
    ff.stdin.close(); ff.wait()
    return f"{name} rendered {n} frames; rec {round(rec['R'], 1)} -> {T}"

def render_card(name):
    n = int(round(DUR[name] * FPS))
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{W}/cards/{name}/%05d.jpg",
                    "-frames:v", str(n), "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast",
                    f"{W}/clips/{name}.mp4"], check=True)
    return f"{name} card {n}"

def dec(path, ch=1):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", str(ch), "-ar", str(SR), "-"], capture_output=True, check=True)
    a = np.frombuffer(r.stdout, np.float32)
    return a.reshape(-1, ch) if ch > 1 else a

rng = np.random.default_rng(3)
def sfx_click():
    n = int(.03 * SR); t = np.arange(n) / SR
    return (0.6 * rng.standard_normal(n) * np.exp(-t / .002) + np.sin(2 * np.pi * 2900 * t) * np.exp(-t / .006)) * .5
def sfx_ding():
    n = int(1.6 * SR); t = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(1568, 1, .55), (2093, .7, .45), (3136, .25, .25), (784, .3, .7)])
    return s * np.minimum(1, t / .004) * .35
def sfx_pop():
    n = int(.12 * SR); t = np.arange(n) / SR
    f = 700 + 900 * t / .12
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .04) * .5
def sfx_stamp():
    n = int(.35 * SR); t = np.arange(n) / SR
    thump = np.sin(2 * np.pi * np.cumsum(90 + 120 * np.exp(-t / .03)) / SR) * np.exp(-t / .09)
    return (thump + 0.25 * rng.standard_normal(n) * np.exp(-t / .01)) * .6
def sfx_whoosh(L=0.75):
    n = int(L * SR); t = np.arange(n) / SR
    w = rng.standard_normal(n)
    F = np.fft.rfft(w); fr = np.fft.rfftfreq(n, 1 / SR)
    F *= np.exp(-((np.log(fr + 1) - np.log(1800)) ** 2) / 1.2)
    w = np.fft.irfft(F, n); w /= np.abs(w).max()
    return w * np.sin(np.pi * np.clip(t / L, 0, 1)) ** 2 * .5

def movavg(x, w):  # O(N) centred moving average
    c = np.concatenate([[0.0], np.cumsum(x, dtype=np.float64)])
    i = np.arange(len(x)); lo = np.clip(i - w // 2, 0, len(x)); hi = np.clip(i + w - w // 2, 0, len(x))
    return ((c[hi] - c[lo]) / w).astype(np.float32)

def mix_audio():
    N = int(TOTAL * SR) + SR
    voice = np.zeros(N, np.float32); fx = np.zeros((N, 2), np.float32)
    def put(buf, a, at, gain=1.0, pan=0.0):
        i = int(at * SR)
        if i >= N or i < 0: return
        a = a[: N - i] * gain
        if buf.ndim == 2:
            buf[i:i + len(a), 0] += a * np.sqrt(.5 * (1 - pan)); buf[i:i + len(a), 1] += a * np.sqrt(.5 * (1 + pan))
        else:
            buf[i:i + len(a)] += a
    spans = []
    def say(vid, at):
        a = dec(f"{W}/tts/{vid}.mp3"); put(voice, a, at); spans.append((vid, at, at + len(a) / SR))
    say("st", ST["story"] + 0.5)
    say("s0", ST["intro"] + 0.6)
    say("s6", ST["outro"] + 0.5)
    for k in range(1, 5): say(f"p{k}", ST[f"p{k}"] + 0.4)
    for name in VOICES:
        for g in json.load(open(f"{W}/clips/{name}_voice.json")): say(g["id"], ST[name] + g["t0"])
    spans.sort(key=lambda s: s[1])
    for a, b in zip(spans, spans[1:]):
        if b[1] < a[2] + 0.2: print("WARNING voice overlap", a[0], b[0], round(b[1] - a[2], 2))
    for i in range(1, len(CLIPS)):
        put(fx, sfx_whoosh(), START[i] - 0.12, .35, pan=(-.4 if i % 2 else .4))
    for k in range(1, 5):
        put(fx, sfx_pop(), ST[f"p{k}"] + SOL_AT[f"p{k}"] + .35, .45)
        put(fx, sfx_ding(), ST[f"p{k}"] + SOL_AT[f"p{k}"] + .4, .2)
    for d in (1.3, 1.56, 1.82): put(fx, sfx_pop(), ST["story"] + d + .1, .45)
    for d in (3.4, 3.75, 4.1): put(fx, sfx_whoosh(.35), ST["story"] + d, .16)
    for d in (7.0, 7.2): put(fx, sfx_pop(), ST["story"] + d, .3)
    put(fx, sfx_whoosh(1.0), ST["intro"] + 0.2, .4)
    put(fx, sfx_stamp(), ST["intro"] + 1.5, .5); put(fx, sfx_ding(), ST["intro"] + 1.55, .22)
    put(fx, sfx_stamp(), ST["intro"] + 4.2 + .3, .4)
    put(fx, sfx_stamp(), ST["outro"] + 0.3 + .3, .5)
    for c in CALLS: put(fx, sfx_pop(), ST[c["clip"]] + c["t0"], .3)
    for name in VOICES:
        rec = load_rec(name)
        for e in rec["evs"]:
            at = ST[name] + rec["r2o"](e["t"])
            if e["type"] == "click": put(fx, sfx_click(), at + 0.25, .5)
            elif e["type"] == "ding": put(fx, sfx_ding(), at, .3)
            elif e["type"] == "spot" and e.get("r") and e["r"]["h"] >= SKIP_SPOT_SMALL: put(fx, sfx_pop(), at, .2)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", MUSIC, "-af", f"atempo={MUSIC_LEN / TOTAL:.4f}", "-ar", str(SR),
                    f"{W}/clips/music_fit.wav"], check=True)
    mus = dec(f"{W}/clips/music_fit.wav", 2)[:N]
    mus = np.pad(mus, ((0, N - len(mus)), (0, 0)))
    pres = movavg((np.abs(voice) > 0.02).astype(np.float32), int(.25 * SR)) > 0.02
    pres = movavg(pres.astype(np.float32), int(.35 * SR))
    gain = 0.36 * (1 - 0.55 * pres)
    end = int(TOTAL * SR); fade = np.ones(N); fi, fo = int(1.0 * SR), int(1.5 * SR)
    fade[:fi] = np.linspace(0, 1, fi); fade[end - fo:end] = np.linspace(1, 0, fo); fade[end:] = 0
    mix = mus * (gain * fade)[:, None] + fx * (1 - 0.75 * pres)[:, None] + voice[:, None]
    mix = mix[:end]
    pk = np.abs(mix).max()
    mix = np.tanh(mix / max(pk, 1e-6) * 1.15) / np.tanh(1.15) * 0.93
    with wave.open(f"{W}/clips/audio.wav", "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
    print("audio ok", round(TOTAL, 2))

def assemble():
    args, filt, last, acc = [], [], "[0:v]", CLIPS[0][1]
    for name, _ in CLIPS: args += ["-i", f"{W}/clips/{name}.mp4"]
    for i in range(1, len(CLIPS)):
        tr, d = XF[i - 1]
        off = acc - d
        filt.append(f"{last}[{i}:v]xfade=transition={tr}:duration={d}:offset={off:.3f}[x{i}]")
        last = f"[x{i}]"; acc = off + CLIPS[i][1]
    filt.append(f"{last}format=yuv420p[v]")
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"] + args + ["-i", f"{W}/clips/audio.wav",
                    "-filter_complex", ";".join(filt), "-map", "[v]", "-map", f"{len(CLIPS)}:a", "-r", str(FPS),
                    "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-color_range", "tv", "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart", OUT], check=True)
    print("done", round(TOTAL, 2), OUT)

def job(n):
    return render_feature(n) if n in VOICES else render_card(n)

if __name__ == "__main__":
    os.makedirs(f"{W}/clips", exist_ok=True)
    want = sys.argv[1].split(",") if len(sys.argv) > 1 else ORDER + ["audio", "assemble"]
    clips = [n for n in want if n in DUR]
    with ProcessPoolExecutor(3) as ex:  # 3 parallel renders (laptop RAM)
        for r in ex.map(job, clips): print(r)
    if "audio" in want: mix_audio()
    if "assemble" in want: assemble()
