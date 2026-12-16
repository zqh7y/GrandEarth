# The shop's part pictures, asked of Gemini through the same guarded tool as the disasters' (tools/hztex/gen.py: its
# key is read from a header file kept OUT of the repo, and one ledger and one spending cap count every picture).
# usage: python3 gen.py <outdir> <name> [<name> ...]   (names from PROMPTS; existing files are kept)
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hztex'))
import gen
gen.STYLE = ('Low-poly 3D render of one small object, an icon for a minimalist white mobile racing game: flat-shaded facets, '
             'clean simple chunky shapes, soft even studio light, matte materials, a calm palette of light grey and graphite with one '
             'warm orange-red accent. Three-quarter view from slightly above. No text, no letters, no numbers, no logos, no watermark, '
             'no border, no frame, no ground, no cast shadow.')
PROMPTS = {
  'engine': 'A compact inline four-cylinder car engine: a smooth ribbed valve cover in the orange-red accent on top, four curved exhaust pipes joining down one side, a round belt pulley at the front and a small snail-shaped turbo, the block in light grey metal. A real engine, not a toy brick: no studs, no pegs, no knobs on top.' + gen.GREEN,
  'tyres': 'A single car wheel standing upright, turned a little: a chunky graphite tyre with bold tread blocks on a light grey five-spoke rim, an orange-red brake caliper showing behind the spokes.' + gen.GREEN,
  'sponsor': 'A small neat stack of five thick gold coins with one more gold coin leaning against it, warm matte gold, plain faces with no markings.' + gen.GREEN,
}
outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
for name in sys.argv[2:]:
    path = os.path.join(outdir, name + '.png')
    if os.path.exists(path): print(name, 'kept'); continue
    try:
        img = gen.ask(PROMPTS[name]); open(path, 'wb').write(img); print(name, 'ok', os.path.getsize(path))
    except Exception as e:
        print(name, 'FAILED', str(e)[:300])
    l = gen.ledger(); print(f'  spent so far, at most: ${(l["sent"] - l["refunded"]) * gen.PRICE_USD:.2f} of ${gen.CAP_USD:.2f}')
