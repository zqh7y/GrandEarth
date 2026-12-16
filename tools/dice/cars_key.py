# Cuts the twenty cars out of the two green sheets from cars.py (2 columns, 5 rows each), as tools/shopart/key.py cuts
# the shop's parts: each car trimmed into a square, SIZE px, see-through round it. Writes <out>/<id>.webp,
# <out>/car_uris.json (the data URIs for the cars in DICE_PIC, src/56-hztex.js) and <out>/car_sheet.png (each on day
# paper and on night paper, to look at).
# usage: python3 cars_key.py <raw> <out>
import numpy as np, base64, io, json, os, sys
from PIL import Image
RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SIZE = 192
IDS = {'a': ['hatch', 'sedan', 'wagon', 'minivan', 'pickup', 'suv', 'coupe', 'roadster', 'offroad', 'muscle'],
       'b': ['rally', 'classic', 'monster', 'supercar', 'touring', 'lemans', 'hypercar', 'formula', 'jetcar', 'hover']}

def key(path):                      # the sheet with its green taken out (straight colour, alpha)
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = g - np.maximum(r, b)
    edge = np.concatenate([green[:30].ravel(), green[-30:].ravel(), green[:, :30].ravel(), green[:, -30:].ravel()])
    bg = np.median(edge)
    a = 1 - np.clip((green - bg * 0.22) / (bg * 0.5), 0, 1)
    spill = np.maximum(r, b) + 0.02
    g2 = np.where(g > spill, spill + (g - spill) * 0.15, g)
    return np.dstack([r, g2, b, a])

uris, total = {}, 0
cells = []
for sheet, ids in IDS.items():
    px = key(os.path.join(RAW, 'cars_' + sheet + '.png'))
    h, w = px.shape[:2]
    # each car is a patch of solid pixels: the column (left or right half) it is in, and in it the runs of rows with
    # any car, top to bottom (the gaps between cars are wide; the cars do not sit evenly in the rows)
    solid = px[..., 3] > 0.5
    boxes = []
    for col in range(2):
        xa, xb = col * w // 2, (col + 1) * w // 2
        rows = solid[:, xa:xb].sum(1) > 2
        runs, on = [], None
        for y, c in enumerate(rows):
            if c and on is None: on = y
            if not c and on is not None: runs.append((on, y)); on = None
        if on is not None: runs.append((on, h))
        runs = [r for r in runs if r[1] - r[0] > 30]
        assert len(runs) == 5, (sheet, col, runs)
        for ya, yb in runs:
            xs = np.where(solid[ya:yb, xa:xb].sum(0) > 0)[0]
            boxes.append((ya, yb, xa + xs.min(), xa + xs.max() + 1, col))
    boxes = [bx for r in range(5) for bx in (boxes[r], boxes[5 + r])]   # read row by row, left then right
    for k, cid in enumerate(ids):
        y0, y1, x0, x1, _ = boxes[k]
        cell = px
        side = int(max(y1 - y0, x1 - x0) * 1.08)
        cy, cx = (y0 + y1) // 2, (x0 + x1) // 2
        sq = np.zeros((side, side, 4), np.float32)
        ty, tx = side // 2 - (cy - y0), side // 2 - (cx - x0)
        sq[ty:ty + (y1 - y0), tx:tx + (x1 - x0)] = cell[y0:y1, x0:x1]
        sq[..., :3] *= sq[..., 3:4]
        im = Image.fromarray((np.clip(sq, 0, 1) * 255).astype(np.uint8), 'RGBa').resize((SIZE, SIZE), Image.LANCZOS).convert('RGBA')
        buf = io.BytesIO(); im.save(buf, 'WEBP', quality=82, method=6)
        open(os.path.join(OUT, cid + '.webp'), 'wb').write(buf.getvalue())
        uris[cid] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(); total += len(buf.getvalue())
        cells.append(im)
        print(cid, (x1 - x0, y1 - y0), len(buf.getvalue()), 'bytes')
sheet = Image.new('RGB', (SIZE * 10, SIZE * 4), (128, 128, 128))
for k, im in enumerate(cells):
    for j, paper in enumerate([(255, 255, 255), (13, 20, 51)]):
        tile = Image.new('RGBA', (SIZE, SIZE), paper + (255,)); tile.alpha_composite(im)
        sheet.paste(tile.convert('RGB'), ((k % 10) * SIZE, ((k // 10) * 2 + j) * SIZE))
sheet.save(os.path.join(OUT, 'car_sheet.png'))
json.dump(uris, open(os.path.join(OUT, 'car_uris.json'), 'w'))
print(len(uris), 'cars,', total, 'bytes in all')
