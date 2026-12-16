# Turns the four lights of fx.py's sheet (white on black, 2 x 2) into masks: each its own square, centred on its light
# (the rays and the star on their brightest point, so they turn about it), its brightness as how see-through it is.
# The page tints them with a tier's colour (mask-image). Writes <out>/<id>.webp, <out>/fx_uris.json (the data URIs for
# ROLL_FX in src/56-hztex.js) and <out>/fx_sheet.png (on day and on night paper, tinted, to look at).
# usage: python3 fx_key.py <raw> <out>
import numpy as np, base64, io, json, os, sys
from PIL import Image
RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SIZE = 256
# row, column, its middle, and a power on its light (under 1: its faint parts brighter, to stand out over the day)
CELLS = [('rays', 0, 0, 'peak', 0.7), ('star', 0, 1, 'peak', 0.85), ('ring', 1, 0, 'mean', 1), ('dust', 1, 1, 'mean', 0.7)]
lum = np.asarray(Image.open(os.path.join(RAW, 'fx.png')).convert('L')).astype(np.float32) / 255
h, w = lum.shape
uris, tiles = {}, []
for fid, r, c, mid, power in CELLS:
    cell = lum[r * h // 2:(r + 1) * h // 2, c * w // 2:(c + 1) * w // 2]
    cell = np.clip((cell - 0.03) / 0.97, 0, 1)                          # the black is not quite black
    ys, xs = np.mgrid[0:cell.shape[0], 0:cell.shape[1]]
    if mid == 'peak':
        k = np.argmax(cell); cy, cx = k // cell.shape[1], k % cell.shape[1]
    else:
        cy, cx = (cell * ys).sum() / cell.sum(), (cell * xs).sum() / cell.sum()
    far = np.hypot(ys - cy, xs - cx)[cell > 0.04].max() + 4                # out to its faintest light
    half = int(min(far, cy, cx, cell.shape[0] - cy, cell.shape[1] - cx))
    sq = cell[int(cy) - half:int(cy) + half, int(cx) - half:int(cx) + half]
    edge = np.clip((half - np.hypot(*np.mgrid[-half:half, -half:half])) / (half * 0.12), 0, 1)   # fades out before its square's edge
    a = (np.power(sq, power) * edge * 255).astype(np.uint8)
    im = Image.fromarray(np.dstack([np.full_like(a, 255)] * 3 + [a]), 'RGBA').resize((SIZE, SIZE), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=80, method=6)
    open(os.path.join(OUT, fid + '.webp'), 'wb').write(buf.getvalue())
    uris[fid] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
    tiles.append(im)
    print(fid, 'centre', (round(float(cx)), round(float(cy))), 'half', half, len(buf.getvalue()), 'bytes')
sheet = Image.new('RGB', (SIZE * 4, SIZE * 2), (0, 0, 0))
for k, im in enumerate(tiles):
    for j, (paper, tint) in enumerate([((255, 255, 255), (255, 154, 42)), ((13, 20, 51), (127, 233, 255))]):
        t = Image.new('RGBA', (SIZE, SIZE), paper + (255,)); col = Image.new('RGBA', (SIZE, SIZE), tint + (255,)); col.putalpha(im.getchannel('A'))
        t.alpha_composite(col); sheet.paste(t.convert('RGB'), (k * SIZE, j * SIZE))
sheet.save(os.path.join(OUT, 'fx_sheet.png'))
json.dump(uris, open(os.path.join(OUT, 'fx_uris.json'), 'w'))
