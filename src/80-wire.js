let view = null;
try { view = initView(); } catch (e) { view = null; if ('debug' in DEV) console.error(e); }
if (!view) {
  canvas.hidden = true;
  hint.hidden = true;
  $('#tagYou').hidden = true; $('#tagAi').hidden = true; $('#draw').hidden = true;
  slot.append(make('p', 'fallback', 'The 3D planet could not load here. Check your connection or try another browser, then reload the page.'));
}

/* ---------- wiring ---------- */
if (!view) roadless = false;       // with no planet to draw on, the AI's road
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

// New planet: you choose who makes the road, you (on the new planet's bare land) or the AI (the whole planet).
newBtn.addEventListener('click', () => {
  if (building) return;
  blip(600, 0.06);
  openSheet('newPlanet', newBtn);
});
SHEETS.newPlanet = {
  title: 'New planet',
  build() {
    const frag = document.createDocumentFragment();
    frag.append(make('p', 'sheet-note', 'Draw the track yourself, or let the AI make the whole planet.'),
      sheetActions('Draw my track', () => { closeSheet(true); newPlanet(true); }, 'Or', [['Let the AI make it', () => { closeSheet(true); newPlanet(false); }]]));
    return frag;
  }
};
function newPlanet(mine) {
  let next = seed;
  while (next === seed) next = 1000 + Math.floor(Math.random() * 9000);
  seed = next;
  store.set('seed', seed);
  drawing = null;                  // a new planet: no road of yours on it
  store.set('drawn', null);
  roadless = mine && !!view;
  store.set('bare', roadless);
  drawMode(false);
  planet = genPlanet(seed);
  blip(440, 0.09);
  if (roadless) barePlanet();
  else buildPlanet('AI is building a new planet.', 'New planet ' + planet.name + ' is ready.');
}
// The AI is at work: the planet's buttons wait (Race explains), and `building` says so.
function busy(on) {
  building = on;
  for (const b of [newBtn, drawBtn]) if (on) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
}
// A new planet's land, popped in bare for you to draw your track on.
function barePlanet() {
  const ready = () => { renderInfo(); drawMode(true); live.textContent = 'New planet ' + planet.name + ' is ready. Draw your race track on it.'; };
  if (reduceMotion.matches) { view.bareNow(planet); ready(); return; }
  busy(true);
  renderInfo();
  scrambleName(planet.name);
  setStatus('build', BUILD_TEXT.land, '');
  live.textContent = 'AI is making a new planet for your track.';
  view.bare(planet, { phase() {}, road() {}, step() {}, done() { busy(false); ready(); } });
}
// The AI builds `planet` before your eyes (at once without motion), saying what it does.
function buildPlanet(note, ready) {
  if (!view || reduceMotion.matches) {
    if (view) view.showNow(planet);
    renderInfo();
    restStatus();
    live.textContent = ready;
    return;
  }
  busy(true);
  setStatus('build', BUILD_TEXT.land, '');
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
const drawBtn = $('#draw'), sketch = $('#sketch'), sketchPath = $('#sketchPath'), ghost = $('#sketchGhost');
const SKETCH = {
  shape: 1000, hold: 200, n: 180,             // the AI's tidying of your line, shown: how long (ms), the pause after, how many points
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
// keep: the line stays (for the AI to tidy) as drawing goes off.
function drawMode(on, keep) {
  if (on && (building || !view)) return;
  const was = drawingOn;
  drawingOn = on;
  stroke = null;
  drawBtn.setAttribute('aria-pressed', String(on));
  drawBtn.setAttribute('aria-label', on ? 'Drawing is on. Stop drawing' : 'Drawing is off. Draw a road');
  stage.classList.toggle('is-drawing', on);
  if (on) { sketchPath.classList.remove('is-gone'); sketchPath.setAttribute('d', ''); }
  else if (!keep) sketchPath.classList.add('is-gone');      // a line left half-drawn fades away
  showGhost(on && roadless);
  if (!building && (on || was || roadless)) restStatus();
}
// On a planet with no road yet, an example loop draws itself where yours goes, until your finger starts.
function showGhost(on) {
  if (on) {
    const r = sketch.getBoundingClientRect(), cx = r.width / 2, cy = r.height * 0.56, a = r.width * 0.3, b = r.height * 0.27, pts = [];
    for (let i = 0; i < 64; i++) {
      const t = i / 64 * TAU, k = 1 + 0.16 * Math.cos(2 * t + 0.6) - 0.08 * Math.sin(3 * t);
      pts.push([cx + a * k * Math.cos(t), cy - b * k * Math.sin(t)]);
    }
    ghost.setAttribute('d', 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z');
  }
  ghost.classList.toggle('is-gone', !on);
}
window.addEventListener('resize', () => { if (!ghost.classList.contains('is-gone')) showGhost(true); });   // kept in the middle of the drawing space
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
  showGhost(false);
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
sketch.addEventListener('pointercancel', (e) => { if (stroke && e.pointerId === stroke.id) { stroke = null; traceSketch([]); showGhost(roadless); } });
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
    showGhost(roadless);
    const [say, tell] = SKETCH.why[why] || SKETCH.why.loop;
    setStatus('draw', say, '');
    live.textContent = tell;
    blip(300, 0.08);
    return;
  }
  // The loop closes; the AI tidies it into a track before your eyes (straighter, with corners to drift), and it drops
  // onto the planet, where the AI builds the road and the world round it.
  drawMode(false, true);
  busy(true);
  setStatus('build', 'AI is reading your drawing', '');
  live.textContent = 'AI is tidying your drawing into a race track.';
  blip(660, 0.09);
  shapeSketch(pts, roadOfDrawing(shares).outline.map(([x, y]) => [x * w, y * w]), () => {
    drawing = shares;
    planet = planetOf(seed, drawing);
    roadless = false;
    store.set('drawn', drawing);
    store.set('bare', false);
    sketchPath.classList.add('is-gone');
    busy(false);
    buildPlanet('AI is building your road round ' + planet.name + '.', 'Your road round ' + planet.name + ' is ready.');
  });
});
// A closed line as n points evenly spaced round it.
function loopOf(pts, n) {
  const ring = pts.concat([pts[0]]), gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let total = 0;
  for (let i = 1; i < ring.length; i++) total += gap(ring[i - 1], ring[i]);
  const out = [];
  for (let k = 0, j = 0, acc = 0; k < n; k++) {
    const want = (k / n) * total;
    while (j < ring.length - 2 && acc + gap(ring[j], ring[j + 1]) < want) { acc += gap(ring[j], ring[j + 1]); j++; }
    const f = Math.min(1, (want - acc) / (gap(ring[j], ring[j + 1]) || 1e-9));
    out.push([ring[j][0] + (ring[j + 1][0] - ring[j][0]) * f, ring[j][1] + (ring[j + 1][1] - ring[j][1]) * f]);
  }
  return out;
}
// Your line turns into the AI's: each point moves to its place on the tidy loop (the same way round, from the nearest start).
function shapeSketch(from, to, then) {
  const n = SKETCH.n, a = loopOf(from, n), b0 = loopOf(to, n);
  const area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const b = Math.sign(area(a)) === Math.sign(area(b0)) ? b0 : b0.slice().reverse();
  let shift = 0, least = Infinity;
  for (let k = 0; k < n; k++) {
    let e = 0;
    for (let i = 0; i < n; i += 3) { const p = a[i], q = b[(i + k) % n]; e += (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; }
    if (e < least) { least = e; shift = k; }
  }
  const at = (e) => a.map((p, i) => { const q = b[(i + shift) % n]; return [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e]; });
  if (reduceMotion.matches) { traceSketch(at(1), true); setTimeout(then, SKETCH.shape); return; }
  const t0 = performance.now();
  const tick = (now) => {
    const k = clamp((now - t0) / SKETCH.shape, 0, 1);
    traceSketch(at(k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), true);
    if (k < 1) requestAnimationFrame(tick); else setTimeout(then, SKETCH.hold);
  };
  requestAnimationFrame(tick);
}
if (roadless) drawMode(true);                    // the first time: draw your race track

