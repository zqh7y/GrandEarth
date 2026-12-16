# The dice's twenty cars, asked of Gemini as two tall sheets of ten (2 columns, 5 rows), through the same guarded tool
# as the shop's and the dice's (tools/hztex/gen.py: its key is read from a header file kept OUT of the repo, and one ledger and
# one spending cap count every picture). cars_key.py cuts each car out.
# usage: python3 cars.py <outdir> [a|b ...]   (both by default; existing files are kept)
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hztex'))
import gen
gen.STYLE = ('Low-poly 3D renders of small toy-like cars, icons for a minimalist white mobile racing game: flat-shaded facets, '
             'clean simple chunky shapes, soft even studio light. Every car seen the same way, from the front-left '
             'three-quarter, slightly above, the whole car in view, all at the same scale. Each a generic car of no real make. '
             'No text, no letters, no numbers, no logos, no badges, no number plates, no watermark, no border, no frame, no '
             'ground, no cast shadow.')
GRID = (' A neat sheet of ten cars in a grid of 2 columns and 5 rows, each car alone in its own cell with wide empty gaps all '
        'around it, nothing touching or overlapping, all on one pure flat bright green (#00ff00) chroma-key background. ')
SHEETS = {
  'a': GRID + ('Row 1: left a small rounded yellow hatchback; right a plain sky-blue compact four-door sedan. '
               'Row 2: left a tan-brown station wagon with roof rails; right a silver-white minivan with a sliding side door. '
               'Row 3: left a red pickup truck with an open cargo bed; right a tall navy-blue SUV. '
               'Row 4: left a low orange-red sports coupe with pop-up headlights folded down and a small rear wing; right a '
               'pink two-seat roadster convertible with its roof down. '
               'Row 5: left a sand-beige boxy off-road 4x4 with chunky tyres and a spare wheel on the back; right a long '
               'black muscle car with two white racing stripes over the hood.'),
  'b': GRID + ('Row 1: left a white rally car with blue and orange stripes, mud flaps and a roof scoop; right a cream '
               'vintage classic car from the 1950s with round headlights and chrome bumpers. '
               'Row 2: left a purple monster truck with huge tyres and a lifted body; right a bright orange low wedge-shaped '
               'supercar with scissor doors closed. '
               'Row 3: left a blue and white touring race car with a big rear wing; right a red and white endurance '
               'prototype race car with a closed cockpit and a long tail fin. '
               'Row 4: left a black and silver hypercar with glowing blue accent lights; right a red open-wheel formula '
               'race car with front and rear wings. '
               'Row 5: left a long silver land-speed rocket car with a jet engine at the back and a bright flame; right a '
               'futuristic white hover car with no wheels, floating on a soft glowing cyan light underneath.'),
}
outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
for name in (sys.argv[2:] or list(SHEETS)):
    path = os.path.join(outdir, 'cars_' + name + '.png')
    if os.path.exists(path): print(name, 'kept'); continue
    try:
        img = gen.ask(SHEETS[name], tall=True); open(path, 'wb').write(img); print(name, 'ok', os.path.getsize(path))
    except SystemExit as e:
        print(name, 'STOPPED', e); break
    except Exception as e:
        print(name, 'FAILED', str(e)[:300])
    l = gen.ledger(); print(f'  spent so far, at most: ${(l["sent"] - l["refunded"]) * gen.PRICE_USD:.2f} of ${gen.CAP_USD:.2f}')
