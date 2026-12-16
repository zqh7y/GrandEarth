# The dice's twenty cars, asked of Gemini as two tall sheets of ten (2 columns, 6 rows: the sixth holds the shop's three
# roll upgrades and a spare) and a third of the two that 'b' ran together, through the same guarded tool as the shop's
# (tools/hztex/gen.py: its key is read from a header file kept OUT of the repo, and one ledger and one spending cap count
# every picture). cars_key.py cuts each car out.
# usage: python3 cars.py <outdir> [a|b|c ...]   (all by default; existing files are kept)
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hztex'))
import gen
gen.STYLE = ('Low-poly 3D renders of small toy-like sports cars, supercars and race cars, icons for a minimalist white mobile '
             'racing game: flat-shaded facets, clean simple chunky shapes, soft even studio light. Every car seen the same way, from '
             'the front-left three-quarter, slightly above, the whole car in view, all at the same scale. Each a generic car of no '
             'real make, no famous livery. No text, no letters, no numbers, no logos, no badges, no number plates, no watermark, '
             'no border, no frame, no ground, no cast shadow.')
GRID = (' A neat sheet in a grid of 2 columns and 6 rows: ten cars in the first five rows and two small objects in the last '
        'row, each alone in its own cell with wide empty gaps all around it, nothing touching or overlapping, all on one pure '
        'flat bright green (#00ff00) chroma-key background. ')
SHEETS = {
  'a': GRID + ('Row 1: left a pink two-seat sports roadster with its roof down and round headlights; right an orange low sports '
               'coupe with a long fastback roof and a small duck-tail. '
               'Row 2: left a yellow wide-body drift car: a low notchback coupe with bolted-on wheel arch flares, a front lip '
               'and a small rear wing; right a navy-blue grand tourer coupe with a very long bonnet and a sleek fastback. '
               'Row 3: left a sky-blue stripped lightweight open track car with no roof, a roll hoop behind its two seats and '
               'a rear wing on tall stands; right a purple open-top mid-engined supercar spider with no roof and two humps '
               'behind the seats. '
               'Row 4: left a lime-green low wedge-shaped mid-engined supercar with sharp edges and big side air intakes; '
               'right a dark racing-green long aggressive front-engined supercar with bonnet vents and four exhaust pipes. '
               'Row 5: left a blue GT race car: a fastback race coupe with wide arches, a big rear wing, white stripes and '
               'plain white circles on its doors; right a deep magenta track-only supercar with a huge rear wing, a shark '
               'fin on its engine cover, a big front splitter and thin white stripes. '
               'Row 6: left a white stopwatch with a small red die leaning on it; right a neat stack of three white dice '
               'with red dots.'),
  'b': GRID + ('Row 1: left a teal smooth electric supercar with no grille, a thin light bar across its full width front and '
               'back, and a glass roof; right a white endurance prototype race car with a closed cockpit, a long tail fin, '
               'a wide rear wing and red stripes. '
               'Row 2: left a black very low hypercar with a teardrop glass canopy, silver side blades and glowing cyan '
               'lights; right a copper-orange hybrid hypercar with a shark fin, an air scoop on its roof, flying buttresses '
               'and a big rear diffuser. '
               'Row 3: left a gold long-tail speed-record hypercar with a very long smooth low tail and two small tail fins; '
               'right a pearl-white futuristic concept hypercar with a bubble canopy set far forward, sharp fins and glowing '
               'cyan light lines. '
               'Row 4: left a mint-green small junior open-wheel single-seater race car, simple, with front and rear wings '
               'and no halo; right a silver 1960s cigar-shaped open-wheel single-seater race car with no wings, tall thin '
               'tyres, a small wraparound windscreen and a plain white circle on its side. '
               'Row 5: left a burgundy and gold 1980s open-wheel single-seater race car with flat wide sidepods, a big rear '
               'wing and no halo; right a red modern open-wheel single-seater race car with a long nose, wide front and rear '
               'wings, sidepods, an air intake above the driver and the curved halo safety bar over the cockpit. '
               'Row 6: left a bright green four-leaf clover; right a shiny golden die.'),
  # 'b' came back with two of its cars run into others (the black hypercar took the gold one's fins, the silver one is a
  # futuristic single-seater); 'c' asks for the two that were missing, side by side
  'c': (' A neat sheet of exactly two cars side by side in one row, each alone in its own half with wide empty gaps all around '
        'it, nothing touching, on one pure flat bright green (#00ff00) chroma-key background. Left: a champagne-gold long-tail '
        'speed-record hypercar with a very long smooth low tail stretching far behind its rear wheels, a low teardrop glass '
        'canopy and two small tail fins at the very back. Right: a cream-white 1960s cigar-shaped open-wheel single-seater race '
        'car: a long thin round cigar body, no wings at all, four tall thin tyres sticking out, a small wraparound windscreen, '
        'a roll hoop behind the driver and a plain white circle on its side.'),
}
outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
for name in (sys.argv[2:] or list(SHEETS)):
    path = os.path.join(outdir, 'cars_' + name + '.png')
    if os.path.exists(path): print(name, 'kept'); continue
    try:
        img = gen.ask(SHEETS[name], tall=name != 'c'); open(path, 'wb').write(img); print(name, 'ok', os.path.getsize(path))
    except SystemExit as e:
        print(name, 'STOPPED', e); break
    except Exception as e:
        print(name, 'FAILED', str(e)[:300])
    l = gen.ledger(); print(f'  spent so far, at most: ${(l["sent"] - l["refunded"]) * gen.PRICE_USD:.2f} of ${gen.CAP_USD:.2f}')
