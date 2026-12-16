# The light the dice's rolls land in, asked of Gemini as one square sheet of four, white light on black, through the same
# guarded tool as the cars' (tools/hztex/gen.py: its key is read from a header file kept OUT of the repo, and one ledger and one
# spending cap count every picture). fx_key.py turns its light into see-through masks the page tints with a tier's colour.
# usage: python3 fx.py <outdir>   (an existing file is kept)
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hztex'))
import gen
gen.STYLE = ('Glowing light effects for a mobile game, drawn in pure white light on a pure flat black background, white and grey '
             'only, no colour. No text, no letters, no numbers, no logos, no watermark, no border, no frame.')
PROMPT = ('A neat sheet in a grid of 2 columns and 2 rows, four separate light effects, each centred alone in its own cell with '
          'wide pure black gaps all around it, nothing touching. Top left: a radial burst of many long sharp rays of light '
          'shooting straight out from the centre in every direction, thin and thick rays mixed, bright at the centre and fading '
          'out before their tips. Top right: one single four-pointed sparkle star, long thin points with a soft round glow in '
          'the middle. Bottom left: a thin glowing shockwave ring, a perfect circle, soft on both edges, empty inside. Bottom '
          'right: a soft round cloud of tiny glittering sparkles and specks of light, densest in the middle.')
outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
path = os.path.join(outdir, 'fx.png')
if os.path.exists(path): print('kept')
else:
    try:
        img = gen.ask(PROMPT); open(path, 'wb').write(img); print('ok', os.path.getsize(path))
    except SystemExit as e: print('STOPPED', e)
    except Exception as e: print('FAILED', str(e)[:300])
l = gen.ledger(); print(f'  spent so far, at most: ${(l["sent"] - l["refunded"]) * gen.PRICE_USD:.2f} of ${gen.CAP_USD:.2f}')
