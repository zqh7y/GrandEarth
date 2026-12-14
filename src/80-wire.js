let view = null;
try { view = initView(); } catch (e) { view = null; if ('debug' in DEV) console.error(e); }
if (!view) stage.classList.remove('is-booting');      // no 3D picture to wait for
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

const soundBtn = $('#sound'), soundBtns = [soundBtn, $('#setSound')];   // the header's, and the same switch in the settings
const showSound = () => {
  for (const b of soundBtns) {
    b.setAttribute('aria-pressed', String(soundOn));
    b.setAttribute('aria-label', soundOn ? 'Sound is on. Turn sound off' : 'Sound is off. Turn sound on');
  }
};
showSound();
for (const b of soundBtns) b.addEventListener('click', () => {
  soundOn = !soundOn;
  store.set('sound', soundOn);
  showSound();
  blip(740, 0.08);
});

// The settings in the window: graphics, auto or held at one step, and your car's paint; a tap moves each to the next.
const qualityBtn = $('#setQuality'), paintBtn = $('#setPaint');
let qualityHeld = store.get('qualityHeld', null);
const showSettings = () => {
  const q = qualityHeld == null ? 'Auto' : QUALITY.steps[qualityHeld].name;
  qualityBtn.textContent = q;
  qualityBtn.setAttribute('aria-label', 'Graphics quality is ' + q + '. Change the graphics quality');
  $('#setQualityNote').textContent = qualityHeld == null ? 'Lighter when your phone slows down.' : 'Held here, even if it slows down.';
  $('#setPaintName').textContent = paint.name;
  paintBtn.setAttribute('aria-label', 'Your car is ' + paint.name + '. Change the paint');
};
showSettings();
qualityBtn.addEventListener('click', () => {
  qualityHeld = qualityHeld == null ? 0 : qualityHeld + 1 < QUALITY.steps.length ? qualityHeld + 1 : null;
  store.set('qualityHeld', qualityHeld);
  if (view) view.holdQuality(qualityHeld);
  showSettings();
  blip(600, 0.06);
});
paintBtn.addEventListener('click', () => {
  paint = PAINTS[(PAINTS.indexOf(paint) + 1) % PAINTS.length];
  store.set('paint', paint.id);
  applyPaint();
  showSettings();
  blip(600, 0.06);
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
  look = 'drift';
  store.set('look', null);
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
  swap: 450, same: 0.025,                      // a move to another reading (ms); readings closer than this share of the size look the same, small: one
  step: 3, least: 0.03, worse: 0.2,           // the line's least step (px); a drawing smaller than this share of the width is a tap; readings that keep this much less of it than the best are not shown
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
  dropReads();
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
window.addEventListener('resize', () => { if (!ghost.classList.contains('is-gone')) showGhost(true); placeReads(); });   // kept in the middle of the drawing space; the readings under the drawing
drawBtn.addEventListener('click', () => {
  if (building) return;
  drawMode(!drawingOn);
  blip(drawingOn ? 620 : 520, 0.06);
});
const sketchAt = (e) => { const r = sketch.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const traceSketch = (pts, closed) => sketchPath.setAttribute('d', pts.length ? 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + (closed ? 'Z' : '') : '');
sketch.addEventListener('pointerdown', (e) => {
  if (!drawingOn || stroke || building) return;
  e.preventDefault();
  sketch.setPointerCapture(e.pointerId);
  stroke = { id: e.pointerId, pts: [sketchAt(e)], held: !!reading };   // with readings up, a tap leaves them be
  if (!stroke.held) startStroke();
});
function startStroke() {                         // another go: the last go's readings and words are done
  dropReads();
  sketchPath.classList.remove('is-gone');
  showGhost(false);
  restStatus();
  traceSketch(stroke.pts);
}
const strokeBig = (pts, w) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) >= SKETCH.least * w;
};
sketch.addEventListener('pointermove', (e) => {
  if (!stroke || e.pointerId !== stroke.id) return;
  for (const m of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) {     // every point the finger passed, even between frames
    const p = sketchAt(m), q = stroke.pts[stroke.pts.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= SKETCH.step) stroke.pts.push(p);
  }
  if (stroke.held) { if (!strokeBig(stroke.pts, sketch.getBoundingClientRect().width || 1)) return; stroke.held = false; startStroke(); }   // a drawing after all
  traceSketch(stroke.pts);
});
sketch.addEventListener('pointercancel', (e) => { if (stroke && e.pointerId === stroke.id) { const held = stroke.held; stroke = null; if (!held) { traceSketch([]); showGhost(roadless); } } });
sketch.addEventListener('pointerup', (e) => {
  if (!stroke || e.pointerId !== stroke.id) return;
  const pts = stroke.pts, w = sketch.getBoundingClientRect().width || 1, held = stroke.held;
  stroke = null;
  if (held) return;                              // a tap with the readings up: nothing changes
  const big = strokeBig(pts, w);
  const shares = pts.map(([x, y]) => [Math.round(x / w * 1e4) / 1e4, Math.round(y / w * 1e4) / 1e4]);
  const refuse = (why) => {                      // no road to build: wiped, for another go
    sketchPath.classList.add('is-gone');
    showGhost(roadless);
    const [say, tell] = SKETCH.why[why] || SKETCH.why.loop;
    setStatus('draw', say, '');
    live.textContent = tell;
    blip(300, 0.08);
  };
  if (!big) { sketchPath.classList.add('is-gone'); showGhost(roadless); restStatus(); return; }   // a tap, not a drawing
  // The loop closes. The AI reads it a few ways and tidies your line into its best guess before your eyes (straighter,
  // with corners to drift); then you tap the reading you meant, under it, or draw again.
  busy(true);
  setStatus('build', 'AI is reading your drawing', '');
  live.textContent = 'AI is reading your drawing.';
  blip(660, 0.09);
  setTimeout(() => readingsOf(shares, w, (reads) => {   // once the words are on the screen: reading it takes a moment
    if (!reads.length) { busy(false); refuse(roadOfDrawing(shares).fail); return; }    // not one way to read it as a road
    shapeSketch(pts, reads[0].pts, () => { busy(false); if (!drawingOn) return; reading = { shares, reads }; showReads(); });
  }), 40);
});
// The AI's readings of your drawing (LOOKS), each as it would lie, back on the screen; ones that came out the same are
// one. One at a time, the page free between them (a wild drawing takes the AI a while), then `done(reads)`.
let reading = null;
function readingsOf(shares, w, done) {
  const reads = [];
  const next = (k) => {
    if (k === LOOKS.length) {                    // the ones that keep much less of the drawing than the best are dropped
      const good = reads.some((r) => !r.rough), best = Math.max(...reads.map((r) => (r.rough && good ? 0 : r.like)));
      done(reads.filter((r) => !(r.rough && good) && r.like >= best - SKETCH.worse));
      return;
    }
    const l = LOOKS[k], out = roadOfDrawing(shares, l.id);
    if (!out.fail && !(out.rough && reads.some((r) => !r.rough))) {
      const pts = loopOf(out.outline.map(([x, y]) => [x * w, y * w]), SKETCH.n);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      if (!reads.some((r) => { const b = matchLoop(r.pts, pts); return r.pts.reduce((s, p, i) => s + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / SKETCH.n < SKETCH.same * size; })) reads.push({ id: l.id, name: l.name, pts, rough: !!out.rough, like: out.like || 0 });
    }
    setTimeout(() => next(k + 1), 0);
  };
  next(0);
}
// A reading's shape, drawn like the page's other icons, for its button.
function thumbOf(pts) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), wide = Math.max(...xs) - x0, tall = Math.max(...ys) - y0, side = Math.max(wide, tall) || 1;
  svg.setAttribute('viewBox', [x0 - (side - wide) / 2, y0 - (side - tall) / 2, side, side].map((v) => v.toFixed(1)).join(' '));
  svg.setAttribute('aria-hidden', 'true');
  for (const [k, v] of [['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linejoin', 'round'], ['vector-effect', 'non-scaling-stroke']]) path.setAttribute(k, v);
  path.setAttribute('d', 'M' + pts.filter((_, i) => i % 3 === 0).map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z');
  svg.append(path);
  return svg;
}
// Under your drawing, the AI's readings of it as shapes: tap the one you meant and the AI builds it. Pointing at one (or
// moving to it with the keyboard) shows it big, with its name; or draw again over it.
const PICK_HINT = 'Tap the track you meant';
function showReads() {
  const reads = reading.reads;
  readsRow.replaceChildren(...reads.map((r, i) => {
    const b = make('button', 'read');
    b.type = 'button';
    b.setAttribute('aria-label', r.name);
    b.append(thumbOf(r.pts));
    const preview = () => { if (!reading) return; setStatus('draw', r.name, ''); shapeSketch(null, r.pts, null, SKETCH.swap); };
    const back = () => {                         // to the one the keyboard is on, if any; else to the AI's best guess
      if (!reading) return;
      const on = [...readsRow.children].indexOf(document.activeElement);
      setStatus('draw', on >= 0 ? reads[on].name : PICK_HINT, '');
      shapeSketch(null, reads[Math.max(0, on)].pts, null, SKETCH.swap);
    };
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') preview(); });
    b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') back(); });
    b.addEventListener('focus', preview);
    b.addEventListener('blur', () => setTimeout(back, 0));
    b.addEventListener('click', () => buildReading(i));
    return b;
  }));
  readsRow.hidden = false;
  placeReads();
  setStatus('draw', PICK_HINT, '');
  live.textContent = (reads.length > 1 ? 'The AI read your drawing ' + ['', 'one way', 'two ways', 'three ways'][reads.length] + ': ' + reads.map((r) => r.name).join(', ') + '. Pick the track you meant' : 'The AI read your drawing one way: ' + reads[0].name + '. Tap it to build it') + ', or draw again.';
}
// Just under the lowest any of the readings reaches, under its middle (kept on the screen); the status line, if the row
// comes down over it, goes under the row. On a short screen, where the two do not fit above the planet's name, the
// status line steps aside and the shapes get smaller; at the very least the row stays clear of the name.
function placeReads() {
  if (!reading) return;
  const U = parseFloat(getComputedStyle(stage).getPropertyValue('--u')) || 4;   // the page's spacing base, in px
  readsRow.classList.remove('is-small');
  slot.classList.remove('is-tight');
  const sr = sketch.getBoundingClientRect(), lr = slot.getBoundingClientRect(), stageW = stage.clientWidth;
  let low = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (const r of reading.reads) for (const p of r.pts) { low = Math.max(low, p[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
  const want = sr.top + low + U * 2 - lr.top, room = lr.height - want;
  let row = readsRow.getBoundingClientRect(), top = want, push = 0;
  if (room >= row.height + U * 3 + hint.offsetHeight) push = Math.max(0, want + row.height + U * 2 - hint.offsetTop);
  else {
    slot.classList.add('is-tight');
    if (room < row.height + U * 3) { readsRow.classList.add('is-small'); row = readsRow.getBoundingClientRect(); }
    top = Math.min(want, lr.height - row.height - U * 3);   // clear of the name and the New planet button's reach
  }
  const half = row.width / 2 + U * 4;
  readsRow.style.top = Math.max(0, Math.round(top)) + 'px';
  readsRow.style.left = Math.round(clamp(sr.left + (x0 + x1) / 2 - lr.left, half, Math.max(half, stageW - half))) + 'px';
  slot.style.setProperty('--push', Math.round(push) + 'px');
}
function dropReads() {
  if (!reading) return;
  reading = null;
  slot.style.removeProperty('--push');
  slot.classList.remove('is-tight');
  readsRow.classList.remove('is-small');
  if (readsRow.contains(document.activeElement)) drawBtn.focus();
  readsRow.hidden = true;
  readsRow.replaceChildren();
}
// The reading you picked drops onto the planet, and the AI builds the road round the whole of it, and the world to fit.
function buildReading(i) {
  const shares = reading.shares, r = reading.reads[i];
  dropReads();
  drawMode(false, true);
  shapeSketch(null, r.pts, null, SKETCH.swap / 2);
  drawing = shares;
  look = r.id;
  planet = planetOf(seed, drawing);
  roadless = false;
  store.set('drawn', drawing);
  store.set('look', look);
  store.set('bare', false);
  sketchPath.classList.add('is-gone');
  blip(660, 0.09);
  buildPlanet('AI is building your road round ' + planet.name + '.', 'Your road round ' + planet.name + ' is ready.');
}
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
// b (a loop of as many points as a) the same way round as a, and starting at the point nearest a's start.
function matchLoop(a, b0) {
  const n = a.length, area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const b = Math.sign(area(a)) === Math.sign(area(b0)) ? b0 : b0.slice().reverse();
  let shift = 0, least = Infinity;
  for (let k = 0; k < n; k++) {
    let e = 0;
    for (let i = 0; i < n; i += 3) { const p = a[i], q = b[(i + k) % n]; e += (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; }
    if (e < least) { least = e; shift = k; }
  }
  return a.map((_, i) => b[(i + shift) % n]);
}
// The line on the screen turns into another: each point moves to its place on the new loop. From null: from the line as
// it is now. Then `then`, if any, a moment after.
let shown = null, shaping = 0;
function shapeSketch(from, to, then, ms = SKETCH.shape) {
  const n = SKETCH.n, a = from ? loopOf(from, n) : shown || loopOf(to, n), b = matchLoop(a, loopOf(to, n)), id = ++shaping;
  const at = (e) => a.map((p, i) => [p[0] + (b[i][0] - p[0]) * e, p[1] + (b[i][1] - p[1]) * e]);
  const show = (pts) => { shown = pts; traceSketch(pts, true); };
  if (reduceMotion.matches) { show(b); if (then) setTimeout(then, ms); return; }
  const t0 = performance.now();
  const tick = (now) => {
    if (id !== shaping) return;                  // another took over
    const k = clamp((now - t0) / ms, 0, 1);
    show(at(k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2));
    if (k < 1) requestAnimationFrame(tick); else if (then) setTimeout(then, SKETCH.hold);
  };
  requestAnimationFrame(tick);
}
if (roadless) drawMode(true);                    // the first time: draw your race track


// ---------- the window beside the planet ----------
// Swipe the sky or the name to the left and the planet's screen steps aside, its right edge still showing on the left,
// and a window swings in beside it, as in a headset; it floats, and its bar moves it. Back: tap the planet's edge, swipe
// it back, or Escape. Two fingers sideways on a trackpad do the same.
const frame = $('#frame'), space = $('#space'), peek = $('#peek'), win = $('#window'), winPane = $('#windowPane'), winBar = $('#windowBar');
const ASIDE = { go: 0.3, flick: 0.5, start: 10, lean: 1.4, rubber: 0.25, settle: 140, edge: 2, key: 4, far: 4 };   // edge, key: in the page's spacing base   // go: past this share it goes on; flick: px a ms; start: px before it is clear which way; lean: how much more sideways than up and down
let aside = 0, away = false, swipe = null, asideT = 0, wheelHush = 0, winAt = [0, 0], winHold = null;
const unit = () => parseFloat(getComputedStyle(stage).getPropertyValue('--u')) || 4;
const asideW = () => frame.clientWidth * (parseFloat(getComputedStyle(frame).getPropertyValue('--aside')) || 0.6);
function canAside() { return !racing && !drawingOn && !building && !sheet.open; }
function setAside(p, moving) {
  aside = p;
  frame.classList.toggle('is-moving', moving);
  frame.style.setProperty('--pan', p.toFixed(4));
}
function goAside(on) {
  setAside(on ? 1 : 0, false);
  if (on === away) return;
  away = on;
  frame.classList.toggle('is-away', on);
  stage.inert = on;
  space.inert = !on;
  if (on) winPane.focus({ preventScroll: true });
  else canvas.focus({ preventScroll: true });
  blip(on ? 620 : 520, 0.06);
}
function swipeStart(x, y, from) { swipe = { x0: x, y0: y, from, on: false, lastX: x, lastT: performance.now(), v: 0 }; }
function swipeMove(x, y) {                       // 'pan' while it moves the screen, 'wait' until it is clear which way, 'no' if it is not a swipe
  if (!swipe) return 'no';
  const dx = x - swipe.x0, dy = y - swipe.y0;
  if (!swipe.on) {
    if (Math.hypot(dx, dy) < ASIDE.start) return 'wait';
    if (Math.abs(dx) < ASIDE.lean * Math.abs(dy) || (!swipe.from && dx > 0)) { swipe = null; return 'no'; }   // up and down, or right on the planet's screen: a spin
    swipe.on = true;
  }
  const now = performance.now();
  swipe.v = (x - swipe.lastX) / Math.max(8, now - swipe.lastT);
  swipe.lastX = x; swipe.lastT = now;
  let p = swipe.from - dx / asideW();
  if (p < 0) p *= ASIDE.rubber; else if (p > 1) p = 1 + (p - 1) * ASIDE.rubber;   // past either end it gives a little, and springs back
  setAside(p, true);
  return 'pan';
}
function swipeEnd() {
  const s = swipe;
  swipe = null;
  if (!s || !s.on) return false;
  goAside(Math.abs(s.v) > ASIDE.flick ? s.v < 0 : aside > (s.from ? 1 - ASIDE.go : ASIDE.go));
  return true;
}
function swipeCancel() { const s = swipe; swipe = null; if (s && s.on) goAside(!!s.from); }
function asideWheel(dx) {                        // past ASIDE.go it goes, and the rest of that swipe's glide does nothing
  if (!away && !canAside()) return;
  const now = performance.now();
  if (now < wheelHush) { wheelHush = now + ASIDE.settle; return; }
  const p = clamp(aside + dx / asideW(), 0, 1);
  clearTimeout(asideT);
  if (away ? p < 1 - ASIDE.go : p > ASIDE.go) { wheelHush = now + ASIDE.settle; goAside(!away); return; }
  setAside(p, true);
  asideT = setTimeout(() => goAside(away), ASIDE.settle * 2);   // let go short of it: back where it was
}
// On the window's side: a drag on the room or the planet's edge swipes back; a tap on the planet's edge goes back.
space.addEventListener('pointerdown', (e) => {
  if (!away || swipe || e.target.closest('.window')) return;
  swipeStart(e.clientX, e.clientY, 1);
  swipe.id = e.pointerId;
});
space.addEventListener('pointermove', (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  if (swipeMove(e.clientX, e.clientY) === 'pan' && !space.hasPointerCapture(e.pointerId)) space.setPointerCapture(e.pointerId);
});
space.addEventListener('pointerup', (e) => { if (swipe && swipe.id === e.pointerId) swipeEnd(); });
space.addEventListener('pointercancel', (e) => { if (swipe && swipe.id === e.pointerId) swipeCancel(); });
space.addEventListener('wheel', (e) => { if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); asideWheel(e.deltaX); } }, { passive: false });
peek.addEventListener('click', () => goAside(false));
// The window's bar: drag it, or use the arrow keys on it, and the window goes there, kept on the screen.
function moveWindow(x, y) {
  const W = frame.clientWidth, H = frame.clientHeight, m = ASIDE.edge * unit();
  const left = win.offsetLeft + winPane.offsetLeft, top = win.offsetTop + winPane.offsetTop;
  const right = left + winPane.offsetWidth, bottom = win.offsetTop + winBar.offsetTop + winBar.offsetHeight;
  winAt = [clamp(x, m - left, W - m - right), clamp(y, m - top, H - m - bottom)];
  win.style.setProperty('--wx', winAt[0].toFixed(1) + 'px');
  win.style.setProperty('--wy', winAt[1].toFixed(1) + 'px');
}
winBar.addEventListener('pointerdown', (e) => {
  if (!away) return;
  e.preventDefault();
  winBar.setPointerCapture(e.pointerId);
  winHold = { id: e.pointerId, x: e.clientX - winAt[0], y: e.clientY - winAt[1] };
  winBar.classList.add('is-held');
});
winBar.addEventListener('pointermove', (e) => { if (winHold && winHold.id === e.pointerId) moveWindow(e.clientX - winHold.x, e.clientY - winHold.y); });
const letWindow = (e) => { if (winHold && winHold.id === e.pointerId) { winHold = null; winBar.classList.remove('is-held'); } };
winBar.addEventListener('pointerup', letWindow);
winBar.addEventListener('pointercancel', letWindow);
winBar.addEventListener('keydown', (e) => {
  const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!k) return;
  e.preventDefault();
  const step = ASIDE.key * unit() * (e.shiftKey ? ASIDE.far : 1);
  moveWindow(winAt[0] + k[0] * step, winAt[1] + k[1] * step);
});
window.addEventListener('resize', () => moveWindow(...winAt));   // kept on the screen
