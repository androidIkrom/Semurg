# One subtitle per narration file (new Uzbek alphabet), emphasis phrases in yellow.
import json, os, re
W = os.path.dirname(os.path.abspath(__file__))
tm = json.load(open(os.path.join(W, "tts", "timing.json"), encoding="utf8"))
def newalpha(s):
    for a, b in [("Oʻ", "Ö"), ("oʻ", "ö"), ("Gʻ", "Ğ"), ("gʻ", "ğ"), ("Sh", "Ş"), ("sh", "ş"), ("Ch", "Ç"), ("ch", "ç"), ("-", "‑")]:
        s = s.replace(a, b)
    return s
out = []
for key in sorted((k for k in tm if re.fullmatch(r"s[1-5]_\d+", k)), key=lambda k: (k.split("_")[0], int(k.split("_")[1]))):
    g = tm[key]
    html = " ".join(f'<b>{newalpha(p["text"])}</b>' if p["emph"] else newalpha(p["text"]) for p in g)
    out.append({"id": key, "end": g[-1]["end"], "html": html, "narrow": False})
json.dump(out, open(os.path.join(W, "subs.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
print(len(out), "subs")
