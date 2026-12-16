# The dice's picture for the lucky-roll packs, asked of Gemini through the same guarded tool as the disasters' and the
# shop's (tools/hztex/gen.py: its key is read from a header file kept OUT of the repo, and one ledger and one spending
# cap count every picture). One picture of three dice: a plain one, one of glass, a gold one.
# usage: python3 gen.py <outdir>   (an existing dice.png is kept)
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hztex'))
import gen
gen.STYLE = ('Low-poly 3D render of small objects, icons for a minimalist white mobile racing game: flat-shaded facets, '
             'clean simple chunky shapes, soft even studio light, a calm palette. Three-quarter view from slightly above. '
             'No text, no letters, no numbers, no logos, no watermark, no border, no frame, no ground, no cast shadow.')
PROMPT = ('Three dice standing in one row, well apart from each other with wide empty gaps between them, each the same size and turned '
          'the same way, showing round pips: on the left a plain white die with graphite pips; in the middle a die of pale sky-blue '
          'translucent glass with white pips and a soft inner glow; on the right a polished warm gold die with dark pips and small '
          'sparkles of light on its edges. Rounded cube corners.' + gen.GREEN)
outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
path = os.path.join(outdir, 'dice.png')
if os.path.exists(path): print('kept')
else:
    try:
        img = gen.ask(PROMPT); open(path, 'wb').write(img); print('ok', os.path.getsize(path))
    except Exception as e:
        print('FAILED', str(e)[:300])
l = gen.ledger(); print(f'spent so far, at most: ${(l["sent"] - l["refunded"]) * gen.PRICE_USD:.2f} of ${gen.CAP_USD:.2f}')
