let view = null;
try { view = initView(); } catch (e) { view = null; if ('debug' in DEV) console.error(e); }
if (!view) {
  canvas.hidden = true;
  hint.hidden = true;
  $('#tagYou').hidden = true; $('#tagAi').hidden = true; $('#draw').hidden = true;
  slot.append(make('p', 'fallback', 'The 3D planet could not load here. Check your connection or try another browser, then reload the page.'));
}

/* ---------- wiring ---------- */
renderInfo();
restStatus();
applyPaint();

const soundBtn = $('#sound');
const showSound = () => {
  soundBtn.setAttribute('aria-pressed', String(soundOn));
  soundBtn.setAttribute('aria-label', soundOn ? 'Sound is on. Turn sound off' : 'Sound is off. Turn sound on');
};
showSound();
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  store.set('sound', soundOn);
  showSound();
  blip(740, 0.08);
});

newBtn.addEventListener('click', () => {
  if (building) return;
  let next = seed;
  while (next === seed) next = 1000 + Math.floor(Math.random() * 9000);
  seed = next;
  store.set('seed', seed);
  drawing = null;                  // a new planet: the AI's own road again
  store.set('drawn', null);
  drawMode(false);
  planet = genPlanet(seed);
  blip(440, 0.09);
  buildPlanet('AI is building a new planet.', 'New planet ' + planet.name + ' is ready.');
});
// The AI builds `planet` before your eyes (at once without motion), saying what it does.
function buildPlanet(note, ready) {
  if (!view || reduceMotion.matches) {
    if (view) view.showNow(planet);
    renderInfo();
    live.textContent = ready;
    return;
  }
  building = true;
  newBtn.setAttribute('aria-disabled', 'true');
  drawBtn.setAttribute('aria-disabled', 'true');
  $('#planetNo').textContent = planet.seed;
  $('#planetKind').textContent = kindOf(planet);
  scrambleName(planet.name);
  $('#bestLap').textContent = '-.-- km';
  $('#bestBy').textContent = 'AI test run next';
  $('#lapLen').textContent = formatKm(0);
  live.textContent = note;
  view.build(planet, buildHooks(planet));
}

/* ---------- draw your road ----------
   The pencil turns drawing on: a finger (or the mouse) draws a loop anywhere on the top half of the screen. Let go and
   the loop closes, drops onto the planet, and the AI builds the road round the planet in its shape, and the world round
   the road. A line that is no loop, or too small, is wiped for another go. */
const drawBtn = $('#draw'), sketch = $('#sketch'), sketchPath = $('#sketchPath');
const SKETCH = {
  step: 3, least: 0.22,                        // the line's least step (px), and the least size of a loop (a share of the width)
  why: {                                       // what to say when a drawing makes no road: on the status line, and aloud
    small: ['Draw a bigger loop', 'That loop is too small. Draw a bigger loop.'],
    loop: ['Draw a closed loop', 'That line is not a loop. Draw a closed loop.'],
    tangle: ['Draw a simpler loop', 'That loop crosses itself too much. Draw a simpler loop.'],
    knot: ['Draw a simpler loop', 'That loop is too tangled for a road. Draw a simpler loop.'],
    long: ['Draw a simpler loop', 'That loop winds round too much. Draw a simpler loop.'],
  },
};
let stroke = null;
function drawMode(on) {
  if (on && (building || !view)) return;
  const was = drawingOn;
  drawingOn = on;
  stroke = null;
  drawBtn.setAttribute('aria-pressed', String(on));
  drawBtn.setAttribute('aria-label', on ? 'Drawing is on. Stop drawing' : 'Drawing is off. Draw a road');
  stage.classList.toggle('is-drawing', on);
  if (on) { sketchPath.classList.remove('is-gone'); sketchPath.setAttribute('d', ''); }
  else sketchPath.classList.add('is-gone');      // a line left half-drawn fades away
  if (!building && (on || was)) restStatus();
}
drawBtn.addEventListener('click', () => {
  if (building) return;
  drawMode(!drawingOn);
  blip(drawingOn ? 620 : 520, 0.06);
});
const sketchAt = (e) => { const r = sketch.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const traceSketch = (pts, closed) => sketchPath.setAttribute('d', pts.length ? 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + (closed ? 'Z' : '') : '');
sketch.addEventListener('pointerdown', (e) => {
  if (!drawingOn || stroke) return;
  e.preventDefault();
  sketch.setPointerCapture(e.pointerId);
  stroke = { id: e.pointerId, pts: [sketchAt(e)] };
  sketchPath.classList.remove('is-gone');
  restStatus();                                  // a new go: the last go's words are done
  traceSketch(stroke.pts);
});
sketch.addEventListener('pointermove', (e) => {
  if (!stroke || e.pointerId !== stroke.id) return;
  for (const m of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) {     // every point the finger passed, even between frames
    const p = sketchAt(m), q = stroke.pts[stroke.pts.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= SKETCH.step) stroke.pts.push(p);
  }
  traceSketch(stroke.pts);
});
sketch.addEventListener('pointercancel', (e) => { if (stroke && e.pointerId === stroke.id) { stroke = null; traceSketch([]); } });
sketch.addEventListener('pointerup', (e) => {
  if (!stroke || e.pointerId !== stroke.id) return;
  const pts = stroke.pts, w = sketch.getBoundingClientRect().width || 1;
  stroke = null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const big = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) >= SKETCH.least * w;
  const shares = pts.map(([x, y]) => [Math.round(x / w * 1e4) / 1e4, Math.round(y / w * 1e4) / 1e4]);
  const why = !big ? 'small' : roadOfDrawing(shares).fail;
  if (why) {                                     // no road to build: wiped, for another go
    sketchPath.classList.add('is-gone');
    const [say, tell] = SKETCH.why[why] || SKETCH.why.loop;
    setStatus('draw', say, '');
    live.textContent = tell;
    blip(300, 0.08);
    return;
  }
  traceSketch(pts, true);
  drawMode(false);                               // the loop closes, and drops onto the planet
  drawing = shares;
  planet = planetOf(seed, drawing);
  store.set('drawn', drawing);
  blip(660, 0.09);
  buildPlanet('AI is building your road round ' + planet.name + '.', 'Your road round ' + planet.name + ' is ready.');
});

