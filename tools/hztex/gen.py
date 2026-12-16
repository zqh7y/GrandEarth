# Ask Gemini for one image per prompt. The key is read from a header file kept OUT of the repo (HDR, default ../.hdr,
# one line: 'x-goog-api-key: <key>'), so it never lands in the code or on a command line.
# usage: python3 gen.py <outdir> <name> [<name> ...]   (names from PROMPTS; existing files are kept)
import json, subprocess, sys, base64, os
URL = 'https://generativelanguage.googleapis.com/v1beta/models/'
HDR = os.environ.get('HDR', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.hdr'))
TALL = {'bolt'}   # these are asked for in 9:16, the rest square
MODEL = os.environ.get('MODEL', 'gemini-2.5-flash-image')
# Spending guard: every request that could make an image is counted BEFORE it is sent (and only taken back when Google
# answers with a plain error, which is not billed). Each is priced at the dearer Gemini image rate, so the cap holds
# even if the cheaper model is not the one that answers. Hard stop at CAP_USD.
PRICE_USD, CAP_USD = 0.07, 2.94   # the owner's limit is $3: 42 pictures at the dearer rate is $2.94
LEDGER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ledger.json')
def ledger():
    return json.load(open(LEDGER)) if os.path.exists(LEDGER) else {'sent': 0, 'refunded': 0}
def spend(d):
    l = ledger(); l['sent' if d > 0 else 'refunded'] += 1; json.dump(l, open(LEDGER, 'w'))
    return (l['sent'] - l['refunded']) * PRICE_USD
STYLE = ('Stylized painterly texture art for a cinematic low-poly 3D mobile game, rich detail, natural colours. '
         'No text, no letters, no numbers, no logos, no watermark, no border, no frame.')
PLAIN = STYLE
BLACK = ' Exactly one subject, centered, with generous empty margin all around, isolated on a pure flat black (#000000) background.'
GREEN = ' Exactly one subject, centered, with generous empty margin all around, isolated on a pure flat bright green (#00ff00) chroma-key background.'
TILE = ' Seamless tileable square texture, evenly lit, no vignette, no perspective, fills the whole image edge to edge.'
PROMPTS = {
  # tornado: the funnel's spinning wall (keyed on its black)
  'funnel': 'Swirling bands of wind-blown dust, dirt and storm vapour streaked diagonally as if spinning very fast, grey-brown and pale white wisps, on a pure black background, high contrast.' + TILE,
  # meteors: their rock, and the hole one leaves
  'meteor': 'The surface of a meteorite: dark charred basalt rock, pitted and cratered, with thin glowing orange-red molten cracks running through it.' + TILE,
  'crater': 'A fresh meteor impact crater seen straight from above: a round blast of scorched black earth and ash, a glowing molten orange core in the centre, dark rays and cracks radiating outward, ragged soft edges.' + GREEN,
  # fire
  'flame': 'A wall of fire seen from the side: tall licking flame tongues rising from the bottom edge, white-yellow at the base, then orange, then deep red tips that fade into pure black towards the top. Tileable left to right.' + ' Square image, no vignette, flames fill the whole width.',
  'burnt': 'Scorched burnt ground seen straight from above: black charcoal and grey ash, cracked earth, with scattered small glowing orange embers.' + TILE,
  # the tire
  'tread': 'The print a giant tire tread leaves pressed into soft ground, seen straight from above: a repeating bold chevron lug pattern running top to bottom, black print on a pure white background, crisp rubber-stamp look.' + TILE,
  'sidewall': 'Black rubber tire sidewall seen side-on, close up: fine concentric raised ribs running horizontally across the image, soft satin rubber sheen, subtle dust and scuffs. Tileable left to right.' + TILE,
}
def ask(prompt, tall=False):
    l = ledger()
    if (l['sent'] - l['refunded'] + 1) * PRICE_USD > CAP_USD + 1e-9:
        raise SystemExit(f'STOP: the next picture would pass the ${CAP_USD:.2f} cap (so far at most ${(l["sent"] - l["refunded"]) * PRICE_USD:.2f})')
    style = STYLE
    body = json.dumps({'contents': [{'parts': [{'text': style + ' ' + prompt}]}],
                       'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '9:16' if tall else '1:1'}}})
    spend(+1)
    out = subprocess.run(['curl', '-s', '-m', '170', '-H', '@' + HDR, '-H', 'Content-Type: application/json',
                          '--data-binary', '@-', URL + MODEL + ':generateContent'], input=body.encode(), capture_output=True, timeout=180).stdout
    try: j = json.loads(out)
    except Exception: raise RuntimeError('no answer (counted as spent): ' + out[:200].decode('utf8', 'replace'))
    if 'error' in j:
        spend(-1)                                 # a refusal makes no picture and costs nothing
        raise RuntimeError(json.dumps(j['error'])[:400])
    for c in j.get('candidates', []):
        for part in (c.get('content') or {}).get('parts', []):
            d = part.get('inlineData') or part.get('inline_data')
            if d and d.get('data'): return base64.b64decode(d['data'])
    raise RuntimeError('no picture in the answer (counted as spent): ' + json.dumps(j)[:300])
if __name__ == '__main__':
    outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
    for name in sys.argv[2:]:
        path = os.path.join(outdir, name + '.png')
        if os.path.exists(path): print(name, 'kept'); continue
        try:
            img = ask(PROMPTS[name], name in TALL); open(path, 'wb').write(img); print(name, 'ok', os.path.getsize(path))
        except Exception as e:
            print(name, 'FAILED', e)
        l = ledger(); print(f'  spent so far, at most: ${(l["sent"] - l["refunded"]) * PRICE_USD:.2f} of ${CAP_USD:.2f}')
