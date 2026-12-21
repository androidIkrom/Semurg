# Natural narration v3: each line is a list of SENTENCE pieces, each with its own mood (rate, pitch, volume),
# joined only at natural pauses (sentence ends, dashes, commas) so no word is cut. Emphasis marks are for subtitles.
# Output: tts/<id>.mp3 and tts/timing.json (same format as tts.py, used by subs.py and comp.py).
import asyncio, json, os, subprocess, sys, wave
import numpy as np
import edge_tts

W = os.path.dirname(os.path.abspath(__file__))
T = os.path.join(W, "tts")
VOICE = "uz-UZ-MadinaNeural"
SR = 24000

# moods: (rate, pitch, volume)
SAD = ("-8%", "-5Hz", "+0%")      # story: slower, lower, heavier
SERIOUS = ("-3%", "-3Hz", "+2%")  # problem statements
LABEL = ("+0%", "+2Hz", "+8%")    # "Birinchi muammo."
BRIGHT = ("+5%", "+6Hz", "+10%")  # solution opener: lifted, smiling
WARM = ("+3%", "+3Hz", "+6%")     # solution details
HYPE = ("-2%", "+9Hz", "+16%")    # hook and final call

# id -> list of (mood, pause_after_ms, [(phrase, emphasised), ...])
LINES = {
    "st": [(SERIOUS, 300, [("Toshkent.", 1)]),
           (SERIOUS, 240, [("Uch tumanda —", 0), ("uchta oʻgʻirlik.", 1)]),
           (SERIOUS, 260, [("Uch tergovchi,", 0), ("toʻqqiz xil baza.", 1)]),
           (SAD, 0, [("Ular bitta guruh ekanini", 0), ("aniqlash qiyin…", 1)])],
    "s0": [(("-6%", "+4Hz", "+8%"), 320, [("Yechim bu —", 1)]), (HYPE, 380, [("Semurgʻ!", 1)]),
           (WARM, 0, [("Jamoat xavfsizligi uchun", 0), ("yagona maʼlumot platformasi.", 1)])],
    "p1": [(LABEL, 300, [("Birinchi muammo.", 1)]), (SERIOUS, 0, [("Maʼlumot toʻqqiz xil bazada tarqoq,", 1), ("bir odam esa har joyda har xil yozilgan.", 0)])],
    "s1_0": [(BRIGHT, 0, [("Semurgʻ bilan esa,", 1), ("bitta qidiruv barcha bazalar boʻyicha ishlaydi.", 0)])],
    "s1_1": [(WARM, 0, [("Lotin yoki kirill —", 0), ("natija bitta shaxs.", 1)])],
    "s1_2": [(WARM, 0, [("Har bir qiymat", 0), ("qaysi bazadan kelgani", 1), ("koʻrinib turadi.", 0)])],
    "p2": [(LABEL, 300, [("Ikkinchi muammo.", 1)]), (SERIOUS, 0, [("Turli tumandagi ishlar", 0), ("bitta guruhniki ekani", 1), ("koʻrinmaydi.", 0)])],
    "s2_0": [(BRIGHT, 0, [("Semurgʻ bilan esa,", 1), ("tizim ishlarni umumiy telefon va avtomobil orqali", 0), ("oʻzi bogʻlaydi.", 1)])],
    "s2_1": [(WARM, 0, [("Birlashtirish qarorini esa", 0), ("tergovchining oʻzi", 1), ("qabul qiladi.", 0)])],
    "s2_2": [(WARM, 0, [("Grafda esa —", 0), ("gumondorning kuzatilgan marshruti.", 1)])],
    "p3": [(LABEL, 300, [("Uchinchi muammo.", 1)]), (SERIOUS, 0, [("Qidiruvdagi mashina kameraga tushsa,", 0), ("uni topish", 1), ("vaqt oladi.", 0)])],
    "s3_0": [(BRIGHT, 0, [("Semurgʻ bilan esa,", 1), ("avtomobil kameraga tushishi bilan", 0), ("ogohlantirish keladi.", 1)])],
    "s3_1": [(WARM, 0, [("Xaritada esa", 0), ("uning oxirgi bir kunlik yoʻli.", 1)])],
    "s3_2": [(BRIGHT, 0, [("Video yozuvlarda esa", 0), ("odamni koʻrinishiga qarab", 1), ("topadi.", 0)])],
    "s3_3": [(WARM, 0, [("Yuz boʻyicha qidiruv esa —", 0), ("faqat asos bilan.", 1)])],
    "p4": [(LABEL, 300, [("Toʻrtinchi muammo.", 1)]), (SERIOUS, 0, [("Choralar odatda jinoyat", 0), ("sodir boʻlgandan keyin", 1), ("koʻriladi.", 0)])],
    "s4_0": [(BRIGHT, 0, [("Semurgʻ bilan esa,", 1), ("Prezident farmoni talab qilgan prognoz", 0), ("har bir mahalla uchun", 1), ("tuziladi.", 0)])],
    "s4_1": [(WARM, 120, [("Bobur mahallasida koʻcha oʻgʻriligi oʻsishi", 0), ("oldindan koʻrinadi —", 1)]),
             (WARM, 0, [("tavsiya va masʼul idora bilan.", 0)])],
    "s5_0": [(BRIGHT, 0, [("Qolaversa,", 0), ("maxfiy maʼlumot", 0), ("faqat asos bilan", 1), ("ochiladi,", 0)])],
    "s5_1": [(WARM, 0, [("har bir ochish esa", 0), ("audit jurnaliga", 1), ("yoziladi.", 0)])],
    "s6": [(HYPE, 420, [("Semurgʻ.", 1)]), (WARM, 160, [("Tarqoq maʼlumotdan —", 0)]), (HYPE, 0, [("aniq qarorga!", 1)])],
}

def ff(args):
    r = subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"] + args, capture_output=True, text=True)
    if r.returncode: print(r.stderr); sys.exit(1)

def trimmed(mp3):
    wav = mp3[:-4] + ".wav"
    trim = "silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.08"  # keeps 80 ms before the first word
    ff(["-i", mp3, "-af", f"{trim},areverse,{trim},areverse", "-ac", "1", "-ar", str(SR), wav])
    with wave.open(wav) as w:
        return np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32)

async def main():
    os.makedirs(os.path.join(T, "parts"), exist_ok=True)
    only = sys.argv[1].split(",") if len(sys.argv) > 1 else None
    tp = os.path.join(T, "timing.json")
    timing, report = (json.load(open(tp, encoding="utf8")) if only and os.path.exists(tp) else {}), []
    for sid, sents in LINES.items():
        if only and sid not in only: continue
        chunks = []
        for k, (mood, pause, phr) in enumerate(sents):
            text = " ".join(t for t, _ in phr)
            p = os.path.join(T, "parts", f"{sid}_{k}.mp3")
            await edge_tts.Communicate(text, VOICE, rate=mood[0], pitch=mood[1], volume=mood[2]).save(p)
            a = trimmed(p)
            # 12 ms fades at the joins (the pieces already start and end on silence)
            f = int(.012 * SR); a[:f] *= np.linspace(0, 1, f); a[-f:] *= np.linspace(1, 0, f)
            chunks += [a, np.zeros(int(pause * SR / 1000), np.float32)]
            n = sum(len(t.replace(" ", "")) for t, _ in phr)
            report.append(f"{sid}_{k} {len(a) / SR:5.2f}s {n / (len(a) / SR):5.1f} ch/s  {text}")
        a = np.concatenate(chunks)
        dur = len(a) / SR
        timing[sid] = [{"text": t, "emph": bool(e), "start": 0.0, "end": round(dur, 3)} for _, _, phr in sents for t, e in phr]
        raw = os.path.join(T, "parts", f"{sid}_raw.wav")
        with wave.open(raw, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes(np.clip(a, -32768, 32767).astype("<i2").tobytes())
        af = ("highpass=f=90,equalizer=f=220:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1.2:g=3,"
              "equalizer=f=7500:t=q:w=1:g=-2,acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=3")
        proc = os.path.join(T, "parts", f"{sid}_proc.wav")
        ff(["-i", raw, "-af", af, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", proc])
        with wave.open(proc) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32) / 32768
        act = x[np.abs(x) > 0.01]
        x = np.clip(x * 10 ** (-17 / 20) / (np.sqrt((act ** 2).mean()) + 1e-9), -0.89, 0.89)
        with wave.open(proc, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100); w.writeframes((x * 32767).astype("<i2").tobytes())
        ff(["-i", proc, "-c:a", "libmp3lame", "-b:a", "192k", os.path.join(T, f"{sid}.mp3")])
    json.dump(timing, open(os.path.join(T, "timing.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print("\n".join(report))

asyncio.run(main())
