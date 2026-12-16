# Cuts the three dice out of their green backdrop (as tools/shopart/key.py cuts the shop's parts), split where no column
# holds any of a die, into three small see-through pictures. Reads <dir>/dice.png (from gen.py), writes <dir>/plain.webp,
# glass.webp, gold.webp (128 px), <dir>/uris.json (the data URIs for DICE_ART in src/56-hztex.js) and <dir>/cut_sheet.png
# (each on day paper and on night paper, to look at).
# usage: python3 key.py <dir>
import numpy as np, base64, io, json, os, sys
from PIL import Image
D = os.path.join(sys.argv[1], '')
SIZE = 128
rgb = np.asarray(Image.open(D + 'dice.png').convert('RGB')).astype(np.float32) / 255
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
green = g - np.maximum(r, b)
edge = np.concatenate([green[:40].ravel(), green[-40:].ravel(), green[:, :40].ravel(), green[:, -40:].ravel()])
bg = np.median(edge)
a = 1 - np.clip((green - bg * 0.22) / (bg * 0.5), 0, 1)
spill = np.maximum(r, b) + 0.02
g2 = np.where(g > spill, spill + (g - spill) * 0.15, g)
out = np.dstack([r, g2, b, a])
# the three: split where no column holds any of a die
cols = (a > 0.5).sum(0) > 2
runs, on = [], None
for x, c in enumerate(cols):
    if c and on is None: on = x
    if not c and on is not None: runs.append((on, x)); on = None
if on is not None: runs.append((on, len(cols)))
runs = [rr for rr in runs if rr[1] - rr[0] > 60]
print('dice found at', runs)
assert len(runs) == 3, runs
names = ['plain', 'glass', 'gold']
sheet = Image.new('RGB', (SIZE * 3 * 2, SIZE * 2 * 2))
uris = {}
for i, (x0, x1) in enumerate(runs):
    sub = a[:, x0:x1]
    ys = np.where(sub.max(1) > 0.5)[0]
    y0, y1 = ys.min(), ys.max() + 1
    piece = out[y0:y1, x0:x1]
    side = int(max(y1 - y0, x1 - x0) * 1.12)
    sq = np.zeros((side, side, 4), np.float32)
    ty, tx = (side - (y1 - y0)) // 2, (side - (x1 - x0)) // 2
    sq[ty:ty + (y1 - y0), tx:tx + (x1 - x0)] = piece
    sq[..., :3] *= sq[..., 3:4]
    im = Image.fromarray((np.clip(sq, 0, 1) * 255).astype(np.uint8), 'RGBa').resize((SIZE, SIZE), Image.LANCZOS).convert('RGBA')
    im.save(D + names[i] + '.webp', 'WEBP', quality=88, method=6)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=88, method=6)
    uris[names[i]] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
    print(names[i], len(buf.getvalue()), 'bytes')
    for j, paper in enumerate([(255, 255, 255), (13, 20, 51)]):
        tile = Image.new('RGBA', (SIZE, SIZE), paper + (255,)); tile.alpha_composite(im)
        sheet.paste(tile.convert('RGB').resize((SIZE * 2, SIZE * 2), Image.LANCZOS), (i * SIZE * 2, j * SIZE * 2))
sheet.save(D + 'cut_sheet.png')
json.dump(uris, open(D + 'uris.json', 'w'))
