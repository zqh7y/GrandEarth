# The dice's things, a picture each, asked of Gemini through the same guarded tool as the shop's and the dice's (tools/hztex/gen.py:
# its key is read from a header file kept OUT of the repo, and one ledger and one spending cap count every picture).
# Nine pictures (the cars are cars.py's); the other parts are made from these and the shop's (items_key.py): the
# sport engine and sport tyres from the shop's engine and wheel, spark nitro and big nitro from the nitro
# bottle, hot slicks from the slicks.
# usage: python3 items.py <outdir> [<name> ...]   (names from PROMPTS, all by default; existing files are kept)
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hztex'))
import gen
gen.STYLE = ('Low-poly 3D render of one small object, an icon for a minimalist white mobile racing game: flat-shaded facets, '
             'clean simple chunky shapes, soft even studio light, a calm palette of light grey and graphite with one bright '
             'accent colour. Three-quarter view from slightly above. No text, no letters, no numbers, no logos, no badges, '
             'no watermark, no border, no frame, no ground, no cast shadow.')
PROMPTS = {
  'race': 'A racing V8 engine block in light grey metal with eight tall polished silver velocity-stack intake trumpets standing '
          'in two rows on top, a graphite oil pan, and orange-red ignition leads.' + gen.GREEN,
  'turbo': 'One big car turbocharger: a shiny snail-shaped compressor housing in light grey metal, a round intake opening with '
           'fan blades showing inside, a graphite turbine side, and a short orange-red outlet pipe.' + gen.GREEN,
  'twin': 'Two identical car turbochargers mounted side by side on one graphite manifold, both shiny snail-shaped housings in '
          'light grey metal with fan blades showing in their round intakes, orange-red pipes joining them.' + gen.GREEN,
  'rocket': 'A small rocket engine lying on its side: a bell-shaped graphite nozzle with a light grey metal combustion chamber '
            'and pipes, a bright blue-white flame and a soft glow blasting out of the nozzle.' + gen.GREEN,
  'slicks': 'A single racing wheel standing upright, turned a little: a smooth graphite slick tyre with no tread at all, a '
            'light grey multi-spoke racing rim with a central lock nut, an orange-red brake caliper behind the spokes.' + gen.GREEN,
  'magnet': 'A futuristic car wheel standing upright, turned a little: instead of a rubber tyre, a thick ring of glowing '
            'cyan-blue energy around a graphite rim, small arcs of blue light jumping off it.' + gen.GREEN,
  'nitro': 'One nitrous oxide bottle standing upright: a tall rounded metal cylinder painted bright cobalt blue, a graphite '
           'valve and handle on top, and a short braided silver hose curling from it.' + gen.GREEN,
  'plasma': 'A glowing plasma canister standing upright: a clear glass cylinder with chunky graphite metal caps at both ends, '
            'full of swirling bright violet and magenta plasma that glows, small sparks inside.' + gen.GREEN,
  'hyper': 'A hyperdrive core: a thick graphite metal ring standing upright, with a bright glowing white-and-cyan energy sphere '
           'floating in its centre, thin rings of light circling the sphere, small streaks of light around it.' + gen.GREEN,
}
outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
for name in (sys.argv[2:] or list(PROMPTS)):
    path = os.path.join(outdir, name + '.png')
    if os.path.exists(path): print(name, 'kept'); continue
    try:
        img = gen.ask(PROMPTS[name]); open(path, 'wb').write(img); print(name, 'ok', os.path.getsize(path))
    except SystemExit as e:
        print(name, 'STOPPED', e); break
    except Exception as e:
        print(name, 'FAILED', str(e)[:300])
    l = gen.ledger(); print(f'  spent so far, at most: ${(l["sent"] - l["refunded"]) * gen.PRICE_USD:.2f} of ${gen.CAP_USD:.2f}')
