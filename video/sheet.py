import json, os, sys
from PIL import Image
W = os.path.dirname(os.path.abspath(__file__))
names = sys.argv[1].split(",")
rows = []
for n in names:
    d = json.load(open(f"{W}/frames/{n}.json")); fs = sorted(os.listdir(f"{W}/frames/{n}"))
    ims = []
    for k in range(6):
        i = min(len(fs) - 1, int(k * (len(fs) - 1) / 5))
        im = Image.open(f"{W}/frames/{n}/{fs[i]}").convert("RGB")
        im.thumbnail((420, 420)); ims.append(im)
    h = max(i.height for i in ims); row = Image.new("RGB", (6 * 424, h), "white")
    for k, im in enumerate(ims): row.paste(im, (k * 424, 0))
    rows.append(row)
S = Image.new("RGB", (6 * 424, sum(r.height + 6 for r in rows)), "black"); y = 0
for r in rows: S.paste(r, (0, y)); y += r.height + 6
S.save(f"{W}/sheet.jpg", quality=78); print(S.size)
