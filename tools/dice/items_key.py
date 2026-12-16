# Cuts the dice's parts out of their green backdrop (as tools/shopart/key.py cuts the shop's parts) and makes the ones
# drawn from others (the cars are cars_key.py's): the tuned engine and
# street tyres from the shop's engine and wheel with their orange-red parts turned plain grey, the sport engine and sport
# tyres as the shop's, spark nitro from the nitro bottle turned amber, big nitro as two bottles, hot slicks from the
# slicks with the rubber glowing hot. Reads <raw>/<name>.png (items.py) and <shop>/engine.png, tyres.png (the shop's);
# writes <out>/<id>.webp (SIZE px), <out>/uris.json (the data URIs for DICE_PIC in src/56-hztex.js) and
# <out>/cut_sheet.png (each on day paper and on night paper, to look at).
# usage: python3 items_key.py <raw> <shop> <out>
import numpy as np, base64, io, json, os, sys
from PIL import Image, ImageFilter
RAW, SHOP, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
SIZE = 192

def keyed(path):                    # the thing, cut out and trimmed into a square, straight (not premultiplied) colour
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = g - np.maximum(r, b)
    edge = np.concatenate([green[:40].ravel(), green[-40:].ravel(), green[:, :40].ravel(), green[:, -40:].ravel()])
    bg = np.median(edge)
    a = 1 - np.clip((green - bg * 0.22) / (bg * 0.5), 0, 1)
    spill = np.maximum(r, b) + 0.02
    g2 = np.where(g > spill, spill + (g - spill) * 0.15, g)
    out = np.dstack([r, g2, b, a])
    ys, xs = np.where(a > 0.5)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    side = int(max(y1 - y0, x1 - x0) * 1.08)
    cy, cx = (y0 + y1) // 2, (x0 + x1) // 2
    sq = np.zeros((side, side, 4), np.float32)
    ty, tx = side // 2 - (cy - y0), side // 2 - (cx - x0)
    sq[ty:ty + (y1 - y0), tx:tx + (x1 - x0)] = out[y0:y1, x0:x1]
    return sq

def hsv(c):                         # hue 0..1, saturation, value of straight colour
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    mx, mn = np.max(c[..., :3], -1), np.min(c[..., :3], -1)
    d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
    return h, d / (mx + 1e-6), mx

def red(c):                         # how much a pixel is of the orange-red paint (0..1)
    h, s, v = hsv(c)
    hd = np.minimum(np.abs(h - 0.03), 1 - np.abs(h - 0.03))
    return np.clip((0.07 - hd) / 0.03, 0, 1) * np.clip((s - 0.35) / 0.2, 0, 1) * np.clip((v - 0.15) / 0.1, 0, 1) * (c[..., 3] > 0.02)

def ramp(t, stops):                 # t 0..1 through colours
    stops = [(p, np.array(col, np.float32)) for p, col in stops]
    out = np.zeros(t.shape + (3,), np.float32)
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        k = np.clip((t - p0) / (p1 - p0 + 1e-6), 0, 1)[..., None]
        on = ((t >= p0) & (t <= p1))[..., None] if p0 > 0 else (t <= p1)[..., None]
        out = np.where(on, c0 + (c1 - c0) * k, out)
    return np.where((t > stops[-1][0])[..., None], stops[-1][1], out)

def hexc(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]

def repaint(c, fn):                 # the paint only, by how much of it a pixel is
    m = red(c)[..., None]
    lum = (0.3 * c[..., 0] + 0.59 * c[..., 1] + 0.11 * c[..., 2])
    lo, hi = np.percentile(lum[m[..., 0] > 0.9], [2, 98])
    L = np.clip((lum - lo) / (hi - lo + 1e-6), 0, 1)
    n = c.copy(); n[..., :3] = c[..., :3] * (1 - m) + fn(L, c) * m
    return n

def plain(c):                       # the orange-red parts in plain light grey
    return repaint(c, lambda L, cc: (0.42 + 0.48 * L)[..., None] * np.array([1, 1, 1.03], np.float32))

def hue_to(c, frm, to, width=0.12):  # one colour's pixels turned to another hue, keeping their light
    h, s, v = hsv(c)
    hd = np.minimum(np.abs(h - frm), 1 - np.abs(h - frm))
    m = (np.clip((width - hd) / (width * 0.4), 0, 1) * np.clip((s - 0.25) / 0.15, 0, 1))[..., None]
    nh = (h + (to - frm)) % 1
    i = np.floor(nh * 6); f = nh * 6 - i; i = i.astype(int) % 6
    p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
    r = np.choose(i, [v, q, p, p, t, v]); g = np.choose(i, [t, v, v, q, p, p]); b = np.choose(i, [p, p, t, v, v, q])
    n = c.copy(); n[..., :3] = c[..., :3] * (1 - m) + np.dstack([r, g, b]) * m
    return n

def hot(c):                         # the dark rubber glowing hot, brightest at its rim, with a warm haze round it
    h, s, v = hsv(c)
    dark = (np.clip((0.42 - v) / 0.2, 0, 1) * np.clip((0.35 - s) / 0.2, 0, 1) * (c[..., 3] > 0.5))
    hh, ww = c.shape[:2]
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    ys, xs = np.where(c[..., 3] > 0.5); cy, cx = ys.mean(), xs.mean(); rr = np.hypot(yy - cy, xx - cx)
    rim = np.clip(rr / (np.percentile(rr[c[..., 3] > 0.5], 99) + 1e-6), 0, 1) ** 2
    glow = ramp(np.clip(v * 1.6 + rim * 0.7, 0, 1), [(0, [0.35, 0.04, 0.02]), (0.5, [0.95, 0.25, 0.05]), (0.8, [1, 0.6, 0.15]), (1, [1, 0.9, 0.5])])
    n = c.copy(); m = dark[..., None]; n[..., :3] = c[..., :3] * (1 - m) + glow * m
    return haze(n, [1, 0.45, 0.1], 0.55)

def haze(c, col, k):                # a soft glow of a colour behind the thing
    a = Image.fromarray((c[..., 3] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(c.shape[0] * 0.035))
    ga = np.asarray(a).astype(np.float32) / 255 * k
    out = np.zeros_like(c); out[..., :3] = np.array(col, np.float32); out[..., 3] = ga
    return over(c, out)

def over(top, under):               # straight-alpha top over under
    a = top[..., 3:4] + under[..., 3:4] * (1 - top[..., 3:4])
    rgb = (top[..., :3] * top[..., 3:4] + under[..., :3] * under[..., 3:4] * (1 - top[..., 3:4])) / np.maximum(a, 1e-6)
    return np.dstack([rgb, a])

def place(c, side, scale, dx, dy):  # the thing scaled and moved on a square of `side`
    im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8), 'RGBA')
    n = int(c.shape[0] * scale); im = im.resize((n, n), Image.LANCZOS)
    can = Image.new('RGBA', (side, side), (0, 0, 0, 0)); can.paste(im, (int(side / 2 - n / 2 + dx * side), int(side / 2 - n / 2 + dy * side)), im)
    return np.asarray(can).astype(np.float32) / 255

def two(c):                         # two bottles: one behind, a little to the left, and one in front
    s = c.shape[0]
    back = place(c, s, 0.86, -0.16, -0.03); back[..., :3] *= 0.86
    front = place(c, s, 0.9, 0.14, 0.04)
    return over(front, back)

def small(c, k): return place(c, c.shape[0], k, 0, 0)

def save(arr, name):
    a = arr.copy(); a[..., :3] *= a[..., 3:4]
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBa').resize((SIZE, SIZE), Image.LANCZOS).convert('RGBA')
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=82, method=6)
    open(os.path.join(OUT, name + '.webp'), 'wb').write(buf.getvalue())
    return im, 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), len(buf.getvalue())

raw = lambda n: keyed(os.path.join(RAW, n + '.png'))
eng = keyed(os.path.join(SHOP, 'engine.png')); wheel = keyed(os.path.join(SHOP, 'tyres.png'))
slick = raw('slicks'); bottle = raw('nitro')
things = dict({
    'tuned': plain(eng), 'sport': eng, 'race': raw('race'), 'turbo': raw('turbo'), 'twin': raw('twin'), 'rocket': raw('rocket'),
    'street': plain(wheel), 'grippy': wheel, 'slicks': slick, 'hot': hot(slick), 'magnet': raw('magnet'),
    'spark': small(hue_to(bottle, 0.57, 0.11), 0.86), 'nitro': bottle, 'big': two(bottle), 'plasma': raw('plasma'), 'hyper': raw('hyper'),
})
ORDER = ['tuned', 'sport', 'race', 'turbo', 'twin', 'rocket',
         'street', 'grippy', 'slicks', 'hot', 'magnet', 'spark', 'nitro', 'big', 'plasma', 'hyper']
uris, total = {}, 0
sheet = Image.new('RGB', (SIZE * 8, SIZE * 2 * 2), (128, 128, 128))
for k, name in enumerate(ORDER):
    im, uri, n = save(things[name], name); uris[name] = uri; total += n
    for j, paper in enumerate([(255, 255, 255), (13, 20, 51)]):
        tile = Image.new('RGBA', (SIZE, SIZE), paper + (255,)); tile.alpha_composite(im)
        sheet.paste(tile.convert('RGB'), ((k % 8) * SIZE, ((k // 8) * 2 + j) * SIZE))
sheet.save(os.path.join(OUT, 'cut_sheet.png'))
json.dump(uris, open(os.path.join(OUT, 'uris.json'), 'w'))
print(len(uris), 'pictures,', total, 'bytes in all')
