# Turns the part pictures rendered from the 3D models (snap.js, one PNG each) into src/57-partpic.js: small WebPs,
# their backgrounds left clear, as data URLs in PART_PIC, which goes into DICE_PIC with the rest of the pictures.
#   python3 tools/parts/make.py <folder of PNGs> src/57-partpic.js
import base64, io, os, sys
from PIL import Image
SIZE, QUALITY = 160, 78
src, out = sys.argv[1], sys.argv[2]
rows = []
for f in sorted(os.listdir(src)):
    if not f.endswith('.png'): continue
    im = Image.open(os.path.join(src, f)).convert('RGBA').resize((SIZE, SIZE), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=QUALITY, method=6)
    rows.append("  %s: 'data:image/webp;base64,%s'" % (f[:-4], base64.b64encode(b.getvalue()).decode()))
head = """/* ---------- the tuning parts' pictures: rendered from their 3D models (tools/parts), so a tile shows the very part the
   garage fits. With them the stock engine and tyres, and the rotary coupe you start in ---------- */
const PART_PIC = {
"""
open(out, 'w').write(head + ',\n'.join(rows) + '\n};\nObject.assign(DICE_PIC, PART_PIC);\n')
print(len(rows), 'pictures,', os.path.getsize(out), 'bytes')
