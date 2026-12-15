# The new disasters' pictures (Gemini's), cut and tiled for the game, written into a page part as data URIs.
# usage: python3 -I pack2.py <srcdir> <outdir> <part.js>
import sys, os, io, base64
import numpy as np
from PIL import Image
src, out, part = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
def load(name, size=None):
    im = Image.open(os.path.join(src, name + '.png')).convert('RGB')
    if size: im = im.resize(size, Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255
def seamless(rgb, band=0.12, x_only=False):   # a tile that wraps: cross-faded with itself shifted by half, near its edges only
    h, w = rgb.shape[:2]
    lr = np.abs(rgb[:, 0] - rgb[:, -1]).mean(); tb = np.abs(rgb[0] - rgb[-1]).mean()
    if lr < 0.03 and (x_only or tb < 0.03): return rgb
    sh = np.roll(rgb, w // 2, 1) if x_only else np.roll(np.roll(rgb, h // 2, 0), w // 2, 1)
    y, x = np.mgrid[0:h, 0:w]
    ex = np.minimum(x, w - 1 - x) / (w * band)
    e = ex if x_only else np.minimum(ex, np.minimum(y, h - 1 - y) / (h * band))
    t = np.clip(e, 0, 1)[..., None]
    return rgb * t + sh * (1 - t)
def key_black(rgb, gain):                    # black to see-through: alpha from brightness, the colour un-darkened
    a = np.clip((rgb.max(axis=2) - 0.03) / gain, 0, 1)
    return np.clip(rgb / np.maximum(a[..., None], 1e-3), 0, 1), a
def img(arr, mode): return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), mode)
def uri(im, q=82):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
tex = {}
def put(name, im, q=82): im.save(os.path.join(out, name + '.png')); tex[name] = uri(im, q)

# tornado: the funnel's wall of spinning dust, see-through between the streaks
rgb = seamless(load('funnel', (256, 256))); col, a = key_black(rgb, 0.35)
body = np.array([0.74, 0.68, 0.6]) * (0.7 + 0.45 * a[..., None]) + col * 0.25 * a[..., None]   # a body of dust, the streaks lighter on it
put('funnel', img(np.dstack([body, 0.38 + 0.62 * a]), 'RGBA'))
# meteor: its rock, and the glow of its cracks on their own
rgb = seamless(load('meteor', (256, 256)))
put('meteor', img(np.clip(rgb * 1.25, 0, 1), 'RGB'))
glow = np.clip((rgb[..., 0] - np.maximum(rgb[..., 1], rgb[..., 2]) * 1.05 - 0.06) * 4, 0, 1)[..., None] * np.array([1, 0.55, 0.2])
put('meteorGlow', img(glow, 'RGB'))
# crater: cut out of its green
rgb = load('crater')
bg = np.median(np.concatenate([rgb[:40, :40].reshape(-1, 3), rgb[-40:, -40:].reshape(-1, 3), rgb[:40, -40:].reshape(-1, 3)]), axis=0)
a = np.clip((np.linalg.norm(rgb - bg, axis=2) - 0.18) / 0.3, 0, 1)                 # how far from the green behind it
rgb = np.clip((rgb - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3), 0, 1)   # and the green taken back out of its edge
ys, xs = np.where(a > 0.1); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); s = max(x1 - x0, y1 - y0); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
box = (cx - s // 2 - 8, cy - s // 2 - 8, cx + s // 2 + 8, cy + s // 2 + 8)
cut = img(np.dstack([rgb, a]), 'RGBA').crop(box).resize((256, 256), Image.LANCZOS)
c = np.asarray(cut).astype(np.float32) / 255; yy, xx = np.mgrid[0:256, 0:256]; r = np.hypot(xx + 0.5 - 128, yy + 0.5 - 128) / 128
c[..., 3] *= np.clip((1 - r) / 0.12, 0, 1)
put('crater', img(c, 'RGBA'))
# fire: a wall of flames that tiles left to right, see-through where it is black
rgb = seamless(load('flame', (256, 256)), x_only=True); col, a = key_black(rgb, 0.4)
put('flame', img(np.dstack([col, a]), 'RGBA'))
# burnt ground
put('burnt', img(seamless(load('burnt', (256, 256))), 'RGB'), 80)
# the tire's print on the ground: the black of the tread, and nothing between
rgb = seamless(load('tread', (256, 256))); a = np.clip((0.75 - rgb.max(axis=2)) / 0.5, 0, 1)
put('tread', img(np.dstack([np.zeros_like(rgb) + 0.08, a]), 'RGBA'))
# the tire's rubber
put('rubber', img(seamless(load('sidewall', (256, 256))), 'RGB'), 80)
with open(part, 'w') as f:
    f.write("/* ---------- the disasters' pictures: drawn with Gemini, cut and tiled for the game (tools/hztex) ----------\n")
    f.write("   The tornado's wall of dust, a meteor's rock and the glow of its cracks, the hole one leaves, a wall of flames,\n   burnt ground, the giant tire's print and its rubber. */\n")
    f.write('const HZ_TEX = {\n' + ',\n'.join(f"  {k}: '{v}'" for k, v in tex.items()) + '\n};\n')
print('part', part, os.path.getsize(part), 'bytes;', ', '.join(f'{k} {len(v) // 1024}k' for k, v in tex.items()))
