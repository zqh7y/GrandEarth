# Cuts the twenty cars and the shop's three roll upgrades out of the green sheets from cars.py (ROWS: what is where).
# The paper is not cut by its greenness alone (a lime, mint or teal car would go with it) but by its hue against the
# paper's own there (a smooth fit, the sheets shade a little from corner to corner): a pixel of the paper's hue, coloured
# and not dark, is paper or a shadow on it; a pixel part car, part paper takes the paper back out of its colour. Each thing is one patch of solid pixels, trimmed into a square,
# see-through round it: cars SIZE px, the shop's ICON px. Writes <out>/<id>.webp, <out>/car_uris.json (the data URIs
# for DICE_PIC, src/56-hztex.js), <out>/shop_uris.json (for SHOP_ART) and <out>/car_sheet.png (each on day paper and on
# night paper, to look at).
# usage: python3 cars_key.py <raw> <out>
import numpy as np, base64, io, json, os, sys
from PIL import Image
from scipy import ndimage
RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SIZE, ICON = 192, 128
FLIP = {'longtail', 'classicf1'}       # drawn nose to the left: turned round, so every car faces right
# each sheet, row by row, left then right: a car's id, 'shop:<id>' for one of the shop's upgrades, or None for what is
# not used ('b' came back with two of its cars run into others; 'c' has the two that were missing)
ROWS = {'a': [['roadster', 'coupe'], ['drift', 'gt'], ['track', 'spider'], ['supercar', 'v12'], ['gtracer', 'aero'], ['shop:faster', 'shop:more']],
        'b': [['electric', 'lemans'], ['hypercar', 'hybrid'], ['junior', 'concept'], ['retrof1', 'formula'], ['shop:luck', None]],
        'c': [['longtail', 'classicf1']]}

def paper_fit(rgb, mask):              # the paper's colour at every pixel: a smooth (quadratic) fit to the pixels in mask
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w] / max(h, w)
    terms = [np.ones_like(xx), xx, yy, xx * xx, xx * yy, yy * yy]
    pick = np.where(mask.ravel())[0][::7]
    A = np.stack([t.ravel()[pick] for t in terms], 1)
    out = np.empty_like(rgb)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, rgb[..., c].ravel()[pick], rcond=None)
        out[..., c] = sum(k * t for k, t in zip(coef, terms))
    return out

def hsv(rgb):                          # hue in degrees, saturation, value
    mx, mn = rgb.max(2), rgb.min(2)
    c = np.maximum(mx - mn, 1e-5)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(mx == r, ((g - b) / c) % 6, np.where(mx == g, (b - r) / c + 2, (r - g) / c + 4)) * 60
    return hue, (mx - mn) / np.maximum(mx, 1e-5), mx

def ramp(x, lo, hi):
    return np.clip((x - lo) / (hi - lo), 0, 1)

def cut(path):                         # the sheet as straight colour and alpha
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    edge = np.concatenate([rgb[:30].reshape(-1, 3), rgb[-30:].reshape(-1, 3), rgb[:, :30].reshape(-1, 3), rgb[:, -30:].reshape(-1, 3)])
    paper = np.linalg.norm(rgb - np.median(edge, 0), axis=2) < 0.04
    fit = paper_fit(rgb, ndimage.binary_erosion(paper, iterations=3))
    h, s, v = hsv(rgb); hp, sp, vp = hsv(fit)
    # paper, or a shadow on it: the paper's hue (a shadow is a darker, rather greener paper), about as coloured, not too
    # dark; a lime, mint or teal car is another hue, a silver, white or black part (even with the green in it) is less
    # coloured, a leaf is much more, a tyre is darker
    dh = np.abs((h - hp + 180) % 360 - 180)
    paperish = (1 - ramp(dh, 5, 11)) * ramp(s / sp, 0.75, 0.9) * (1 - ramp(s / sp, 1.5, 1.75)) * ramp(v / vp, 0.35, 0.5)
    a = 1 - paperish
    col = np.clip((rgb - (1 - a[..., None]) * fit) / np.maximum(a, 0.05)[..., None], 0, 1)   # the paper taken back out
    # a white or silver part with the paper's green thrown on it (its hue, far less coloured): the green taken off
    h2, s2, _ = hsv(col)
    tint = (1 - ramp(np.abs((h2 - hp + 180) % 360 - 180), 12, 20)) * (1 - ramp(s2 / sp, 0.75, 0.9))
    top = np.maximum(col[..., 0], col[..., 2])
    col[..., 1] = np.where(col[..., 1] > top, col[..., 1] - (col[..., 1] - top) * 0.8 * tint, col[..., 1])
    print(os.path.basename(path), 'paper', np.round(np.median(fit.reshape(-1, 3), 0), 3))
    return np.dstack([col, a])

uris, shop, total, cells = {}, {}, 0, []
for sheet, rows_ids in ROWS.items():
    px = cut(os.path.join(RAW, 'cars_' + sheet + '.png'))
    h, w = px.shape[:2]
    # the patches: solid pixels, grown a little so a wing on its stands or a wheel on its arms stays one patch
    lab, n = ndimage.label(ndimage.binary_dilation(px[..., 3] > 0.5, iterations=1 if sheet == 'c' else 3))   # ('c': its two cars nearly touch)
    sizes = ndimage.sum(np.ones((h, w)), lab, range(1, n + 1))
    keep = [i + 1 for i, s in enumerate(sizes) if s > 5000]        # (not a smudge in a corner)
    cent = {i: ndimage.center_of_mass(lab == i) for i in keep}
    for col in range(2):
        named = [r[col] for r in rows_ids]           # one patch a row, top to bottom (None: not used)
        mine = sorted([i for i in keep if (cent[i][1] >= w / 2) == bool(col)], key=lambda i: cent[i][0])
        if len(rows_ids) == 1: mine = sorted(keep, key=lambda i: cent[i][1])[col:col + 1]
        assert len(mine) == len(named), (sheet, col, len(mine), named)
        for cid, i in zip(named, mine):
            if not cid: continue
            icon = cid.startswith('shop:'); cid = cid[5:] if icon else cid
            own = lab == i
            ys, xs = np.where(own)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            part = px[y0:y1, x0:x1].copy()
            part[..., 3] *= own[y0:y1, x0:x1]          # nothing of a neighbour's
            side = int(max(y1 - y0, x1 - x0) * 1.06)
            sq = np.zeros((side, side, 4), np.float32)
            ty, tx = (side - (y1 - y0)) // 2, (side - (x1 - x0)) // 2
            sq[ty:ty + (y1 - y0), tx:tx + (x1 - x0)] = part
            sq[..., :3] *= sq[..., 3:4]
            size = ICON if icon else SIZE
            im = Image.fromarray((np.clip(sq, 0, 1) * 255).astype(np.uint8), 'RGBa').resize((size, size), Image.LANCZOS).convert('RGBA')
            if cid in FLIP: im = im.transpose(Image.FLIP_LEFT_RIGHT)
            buf = io.BytesIO(); im.save(buf, 'WEBP', quality=82, method=6)
            open(os.path.join(OUT, cid + '.webp'), 'wb').write(buf.getvalue())
            (shop if icon else uris)[cid] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(); total += len(buf.getvalue())
            cells.append(im.resize((SIZE, SIZE)) if icon else im)
            print(' ', cid, (int(x1 - x0), int(y1 - y0)), len(buf.getvalue()), 'bytes')
sheet = Image.new('RGB', (SIZE * 12, SIZE * 4), (128, 128, 128))
for k, im in enumerate(cells):
    for j, paper in enumerate([(255, 255, 255), (13, 20, 51)]):
        tile = Image.new('RGBA', (SIZE, SIZE), paper + (255,)); tile.alpha_composite(im)
        sheet.paste(tile.convert('RGB'), ((k % 12) * SIZE, ((k // 12) * 2 + j) * SIZE))
sheet.save(os.path.join(OUT, 'car_sheet.png'))
json.dump(uris, open(os.path.join(OUT, 'car_uris.json'), 'w'))
json.dump(shop, open(os.path.join(OUT, 'shop_uris.json'), 'w'))
print(len(uris), 'cars,', len(shop), 'shop icons,', total, 'bytes in all')
