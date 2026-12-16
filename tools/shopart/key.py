# Cuts each part picture out of its green backdrop, trims it to the part, and makes the small see-through pictures
# the shop shows. Reads <dir>/<name>.png (from gen.py), writes <dir>/<name>.webp (128 px), <dir>/uris.json (the data
# URIs for SHOP_ART in src/56-hztex.js) and <dir>/cut_sheet.png (each on day paper and on night paper, to look at).
# usage: python3 key.py <dir>
import numpy as np, base64, io, json, os, sys
from PIL import Image
D = sys.argv[1]
NAMES = ['engine', 'tyres', 'sponsor']
SIZE = 128
def cut(name):
    rgb = np.asarray(Image.open(os.path.join(D, name + '.png')).convert('RGB')).astype(np.float32) / 255
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = g - np.maximum(r, b)                          # how green: the backdrop is, the part is not
    edge = np.concatenate([green[:40].ravel(), green[-40:].ravel(), green[:, :40].ravel(), green[:, -40:].ravel()])
    bg = np.median(edge)
    a = 1 - np.clip((green - bg * 0.22) / (bg * 0.5), 0, 1)
    spill = np.maximum(r, b) + 0.02                        # the green the backdrop threw on the part, taken back out
    g2 = np.where(g > spill, spill + (g - spill) * 0.15, g)
    out = np.dstack([r, g2, b, a])
    ys, xs = np.where(a > 0.5)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    side = int(max(y1 - y0, x1 - x0) * 1.08)
    cy, cx = (y0 + y1) // 2, (x0 + x1) // 2
    sq = np.zeros((side, side, 4), np.float32)
    ty, tx = side // 2 - (cy - y0), side // 2 - (cx - x0)
    sq[ty:ty + (y1 - y0), tx:tx + (x1 - x0)] = out[y0:y1, x0:x1]
    sq[..., :3] *= sq[..., 3:4]                            # shrunk with its edge's colour weighed by how solid it is
    return Image.fromarray((np.clip(sq, 0, 1) * 255).astype(np.uint8), 'RGBa').resize((SIZE, SIZE), Image.LANCZOS).convert('RGBA')
sheet = Image.new('RGB', (SIZE * len(NAMES) * 2, SIZE * 2 * 2))
uris = {}
for i, k in enumerate(NAMES):
    im = cut(k)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=88, method=6)
    open(os.path.join(D, k + '.webp'), 'wb').write(buf.getvalue())
    uris[k] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
    print(k, len(buf.getvalue()), 'bytes')
    for j, paper in enumerate([(255, 255, 255), (13, 20, 51)]):
        tile = Image.new('RGBA', (SIZE, SIZE), paper + (255,)); tile.alpha_composite(im)
        sheet.paste(tile.convert('RGB').resize((SIZE * 2, SIZE * 2), Image.LANCZOS), (i * SIZE * 2, j * SIZE * 2))
sheet.save(os.path.join(D, 'cut_sheet.png'))
json.dump(uris, open(os.path.join(D, 'uris.json'), 'w'))
