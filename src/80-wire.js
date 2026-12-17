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
makeShop();
makeDice();
makeBag();
if (view) view.tune(tuneOf());     // your car as the dice have made it
renderInfo();
restStatus();
applyPaint();
wearDice();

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
  store.set('paintOn', carNow() === DICE.starter ? null : carNow().id);   // over the colour of the car you drive, till you drive another
  applyPaint();
  wearDice();
  showSettings();
  blip(600, 0.06);
});

// On the planet's card (a pill) the name shares its line with the money and the buttons; if it would not fit whole there, it is given a
// line of its own (is-tight). Looked at again when the name or the money changes, or the screen's size.
const infoEl = $('#info'), nameEl = $('#planetName');
function fitPill() {
  if (scrambleTimer) return;                            // a new name still scrambling: fitted to it when it lands
  infoEl.classList.remove('is-tight');
  const room = nameEl.getBoundingClientRect().width;
  nameEl.style.width = 'max-content';                   // its whole width, to the fraction of a pixel
  const need = nameEl.getBoundingClientRect().width;
  nameEl.style.width = '';
  if (need > room + 0.25) infoEl.classList.add('is-tight');
}
new MutationObserver(fitPill).observe(nameEl, { childList: true, characterData: true, subtree: true });
new MutationObserver(fitPill).observe($('#purse'), { childList: true, characterData: true, subtree: true });
new ResizeObserver(fitPill).observe($('#stage'));
fitPill();
document.fonts.ready.then(fitPill);                     // again once the title's font has come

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
  showMoney();                   // nothing to be paid while it builds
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
  if (view) view.quiet(on);                     // no disaster starts while you draw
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
  if (room >= row.height + U * 5 + hint.offsetHeight) push = Math.max(0, want + row.height + U * 2 - hint.offsetTop);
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


// ---------- beside the planet: the shop and the settings ----------
// Swipe the sky or the name to the left and the view pans right, as one wide screen: the planet stays in view on the
// left (while the windows leave it room), and the windows come in beside it on the same sky. Back: tap the planet, swipe it back, or Escape. Two fingers
// sideways on a trackpad do the same.
const frame = $('#frame'), space = $('#space'), peek = $('#peek');
const ASIDE = { go: 0.3, flick: 0.5, start: 10, lean: 1.4, rubber: 0.25, settle: 140 };   // go: past this share it goes on; flick: px a ms; start: px before it is clear which way; lean: how much more sideways than up and down
let aside = 0, away = false, swipe = null, asideT = 0, wheelHush = 0;
const asideW = () => frame.clientWidth * (parseFloat(getComputedStyle(frame).getPropertyValue('--aside')) || 0.6);
function canAside() { return !racing && !drawingOn && !building && !sheet.open; }
function setAside(p, moving) {
  aside = p;
  frame.classList.toggle('is-moving', moving);
  frame.style.setProperty('--pan', p.toFixed(4));
  if (!panRaf) panRaf = requestAnimationFrame(followPan);
}
// The planet's camera pans with the screen, as the style eases --pan (or the finger moves it), till it settles.
let panRaf = 0;
function followPan() {
  const p = parseFloat(getComputedStyle(frame).getPropertyValue('--pan')) || 0;
  if (view) view.lookAside(p * (parseFloat(getComputedStyle(frame).getPropertyValue('--aside')) || 0.6));
  panRaf = Math.abs(p - aside) > 1e-4 || performance.now() < panUntil ? requestAnimationFrame(followPan) : 0;
}
let asideFrom = null;              // the button that opened the window, if one did: the focus goes back to it
function goAside(on, from) {
  setAside(on ? 1 : 0, false);
  if (on === away) return;
  away = on;
  frame.classList.toggle('is-away', on);
  stage.inert = on;
  space.inert = !on;
  if (on) { asideFrom = from || null; if (!ideaBar.hidden) openIdeas(false, false); winFocus(); }
  else { (asideFrom && !asideFrom.hidden ? asideFrom : canvas).focus({ preventScroll: true }); asideFrom = null; }
  blip(on ? 620 : 520, 0.06);
}
function swipeStart(x, y, from) { swipe = { x0: x, y0: y, from, on: false, lastX: x, lastT: performance.now(), v: 0 }; }
function swipeMove(x, y) {                       // 'pan' while it moves the screen, 'wait' until it is clear which way, 'no' if it is not a swipe
  if (!swipe) return 'no';
  const dx = x - swipe.x0, dy = y - swipe.y0;
  if (!swipe.on) {
    if (Math.hypot(dx, dy) < ASIDE.start) return 'wait';
    if (Math.abs(dx) < ASIDE.lean * Math.abs(dy) || (swipe.from === 'garage' && dx > 0)) { swipe = null; return 'no'; }   // up and down: a spin (or a scroll); right in the garage: nothing
    swipe.left = swipe.from === 'garage' || (!swipe.from && dx > 0);   // right on the planet's screen: the garage comes in from the left
    swipe.on = true;
  }
  const now = performance.now();
  swipe.v = (x - swipe.lastX) / Math.max(8, now - swipe.lastT);
  swipe.lastX = x; swipe.lastT = now;
  if (swipe.left) {
    let q = (swipe.from ? 1 : 0) + dx / frame.clientWidth;
    if (q < 0) q *= ASIDE.rubber; else if (q > 1) q = 1 + (q - 1) * ASIDE.rubber;
    setLeft(q, true);
    return 'pan';
  }
  let p = swipe.from - dx / asideW();
  if (p < 0) p *= ASIDE.rubber; else if (p > 1) p = 1 + (p - 1) * ASIDE.rubber;   // past either end it gives a little, and springs back
  setAside(p, true);
  return 'pan';
}
function swipeEnd() {
  const s = swipe;
  swipe = null;
  if (!s || !s.on) return false;
  if (s.left) goGarage(Math.abs(s.v) > ASIDE.flick ? s.v > 0 : left > (s.from ? 1 - ASIDE.go : ASIDE.go));
  else goAside(Math.abs(s.v) > ASIDE.flick ? s.v < 0 : aside > (s.from ? 1 - ASIDE.go : ASIDE.go));
  return true;
}
function swipeCancel() { const s = swipe; swipe = null; if (s && s.on) { if (s.left) goGarage(!!s.from); else goAside(!!s.from); } }
function asideWheel(dx) {                        // past ASIDE.go it goes, and the rest of that swipe's glide does nothing
  if (!away && !canAside()) return;
  const now = performance.now();
  if (now < wheelHush) { wheelHush = now + ASIDE.settle; return; }
  if (leftOn || (!away && aside <= 0 && (left > 0 || dx < 0))) {   // the other way on the planet's screen, or in the garage: the garage
    const q = clamp(left - dx / frame.clientWidth, 0, 1);
    clearTimeout(asideT);
    if (leftOn ? q < 1 - ASIDE.go : q > ASIDE.go) { wheelHush = now + ASIDE.settle; goGarage(!leftOn); return; }
    setLeft(q, true);
    asideT = setTimeout(() => goGarage(leftOn), ASIDE.settle * 2);
    return;
  }
  const p = clamp(aside + dx / asideW(), 0, 1);
  clearTimeout(asideT);
  if (away ? p < 1 - ASIDE.go : p > ASIDE.go) { wheelHush = now + ASIDE.settle; goAside(!away); return; }
  setAside(p, true);
  asideT = setTimeout(() => goAside(away), ASIDE.settle * 2);   // let go short of it: back where it was
}
// On the windows' side: a drag anywhere but on a window swipes back; a tap on the planet goes back.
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

// ---------- the garage, on the planet's left ----------
// The Garage button, or a swipe to the right on the planet's screen (where a swipe left brings the windows), and the
// main screen goes off to the right as the garage comes in from the left. Back: its arrow, Escape, or swipe it to the
// left (on its words and its rows, not on the car, which a drag turns). It draws the car only while it is in view.
const garage = $('#garage');
let left = 0, leftOn = false, leftT = 0, coverT = 0, garageFrom = null;
function setLeft(p, moving) {
  left = p;
  frame.classList.toggle('is-moving', moving);
  if (p > 0) { frame.classList.add('is-garage'); garageShown(true); }
  frame.style.setProperty('--left', p.toFixed(4));
  clearTimeout(coverT);                           // all the way in and still: the planet under it need not be drawn
  if (p >= 1 && !moving) coverT = setTimeout(() => { if (left >= 1 && !frame.classList.contains('is-moving') && view) view.cover(true); }, 450);
  else if (view) view.cover(false);
}
function goGarage(on, from) {
  if (on && !leftOn && !canAside()) on = false;      // (a race, a drawing, the AI building: it stays where it is)
  if (on && away) goAside(false);
  setLeft(on ? 1 : 0, false);
  clearTimeout(leftT);
  if (!on) leftT = setTimeout(() => { if (!leftOn && left === 0) { frame.classList.remove('is-garage'); garageShown(false); } }, 450);   // gone out of view: it stops drawing
  if (on === leftOn) return;
  leftOn = on;
  stage.inert = on;
  garage.inert = !on;
  if (on) { garageFrom = from || null; if (!ideaBar.hidden) openIdeas(false, false); garage.focus({ preventScroll: true }); live.textContent = 'The garage: your ' + carNow().name + '.'; }
  else { (garageFrom && !garageFrom.hidden ? garageFrom : canvas).focus({ preventScroll: true }); garageFrom = null; }
  blip(on ? 560 : 520, 0.06);
}
garage.tabIndex = -1;
$('#garageOpen').addEventListener('click', (e) => {
  if (!canAside()) { if (building || drawingOn) say(building ? 'The AI is still building this planet. One moment.' : 'Finish your road first.'); return; }
  goGarage(true, e.currentTarget);
});
$('#garageBack').addEventListener('click', () => goGarage(false));
garage.addEventListener('pointerdown', (e) => {   // a swipe to the left, from anywhere but the car and the rows to slide
  if (!leftOn || swipe || e.target.closest('.bay-view, .strip')) return;
  swipeStart(e.clientX, e.clientY, 'garage');
  swipe.id = e.pointerId;
});
garage.addEventListener('pointermove', (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  if (swipeMove(e.clientX, e.clientY) === 'pan' && !garage.hasPointerCapture(e.pointerId)) garage.setPointerCapture(e.pointerId);
});
garage.addEventListener('pointerup', (e) => { if (swipe && swipe.id === e.pointerId) swipeEnd(); });
garage.addEventListener('pointercancel', (e) => { if (swipe && swipe.id === e.pointerId) swipeCancel(); });
garage.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.target.closest('.strip') && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); asideWheel(e.deltaX); } }, { passive: false });

// ---------- the windows beside the planet: the shop, the dice, the bag and the settings ----------
// Up to TILES.most of them are open at once, and they tile themselves: each has its own part of the screen beside the
// planet, none over another. How they are laid out is one of LAYOUTS, picked on the bar (the dock) under them:
//   auto   the script chooses: one over another while they fit so, each as tall as what it holds needs (what is left
//          over goes to the ones that need more); four, or a screen wide enough: by the lines below;
//   rows   one over another;
//   split  side by side: two halves; three: one down the left, two on the right; four: quarters;
//   focus  the first one big on top, the others side by side under it (on a phone, two to a row).
// The windows get as much of the screen's width as they need (each has its own least width, `w`; side by side these add
// up), from TILES.room of it up to all of it: the planet keeps the rest, and the view pans to it (--aside).
// The dock opens and closes each window (opening a fifth closes the one used longest ago), goes back to the planet, and
// picks the layout. A window held by its title follows the finger, and changes places with the one it is let go over;
// Alt and an arrow key moves it a place. Closing the last one goes back to the planet. Which are open, in which order
// and how laid out, is kept for next time.
const winInner = $('#windowInner'), dock = $('#dock'), dockLayout = $('#dockLayout');
const TILES = { most: 4, start: 6, room: 0.6, top: [0.56, 0.5], wide: 620 };   // start: px before a held window moves; top: the big one's share of the height (focus; with one row under it, with two); wide: px of screen from which auto lays windows side by side
const LAYOUTS = { auto: 'tidy by itself', rows: 'one over another', split: 'side by side', focus: 'one big, the others under it' };
const WINS = {                    // w: the least width it reads well at, h: the least height, px
  shop: { name: 'Shop', the: 'the shop', w: 184, h: 156 },
  dice: { name: 'Dice', the: 'the dice', w: 184, h: 156 },
  bag: { name: 'Bag', the: 'the bag', w: 236, h: 196 },
  set: { name: 'Settings', the: 'the settings', w: 184, h: 156 }
};
const WIN_LIST = Object.values(WINS);
let winOrder = [], winLayout = 'auto', winTick = 0, grab = null, tileRaf = 0, asideShare = TILES.room, panUntil = 0;
const openWins = () => winOrder.map((k) => WINS[k]);
const keepWins = () => store.set('wins', { open: winOrder, layout: winLayout });
// The open windows' places for a layout, as rows of columns: [[w, ...], ...] (rows: every window its own row).
function tileRows(list, layout, W) {
  const n = list.length;
  if (layout === 'auto') layout = n < 2 ? 'rows' : W >= TILES.wide ? (n === 2 ? 'rows' : n === 3 ? 'focus' : 'split') : n === 4 ? 'split' : 'rows';
  if (n < 2 || layout === 'rows') return { kind: 'rows', rows: list.map((w) => [w]) };
  if (layout === 'focus') {        // on a phone the others go two to a row: three side by side are too narrow to read
    const rest = list.slice(1), per = W >= TILES.wide ? rest.length : 2, rows = [[list[0]]];
    for (let i = 0; i < rest.length; i += per) rows.push(rest.slice(i, i + per));
    return { kind: 'focus', rows };
  }
  return n === 3 ? { kind: 'left', rows: [[list[0], list[1]], [list[0], list[2]]] } : { kind: 'split', rows: n === 2 ? [list] : [list.slice(0, 2), list.slice(2)] };
}
function layoutWins() {
  tileRaf = 0;
  const list = openWins(), W = frame.clientWidth, box = winInner.getBoundingClientRect();
  if (!W || !box.width) return;
  const cs = getComputedStyle(winInner), gap = parseFloat(cs.getPropertyValue('--win-gap')) || 8, edge = (W - box.width) / 2;
  const plan = tileRows(list, winLayout, W);
  // the share of the screen they need: the widest row of them, side by side
  const need = Math.max(WINS.shop.w, ...plan.rows.map((r) => r.reduce((s, w) => s + w.w, 0) + gap * (r.length - 1)));
  const share = clamp((need + edge * 2) / W, TILES.room, 1);
  if (Math.abs(share - asideShare) > 1e-3) { asideShare = share; frame.style.setProperty('--aside', share.toFixed(4)); panUntil = performance.now() + 600; if (!panRaf) panRaf = requestAnimationFrame(followPan); }
  const RW = share * W - edge * 2, RH = box.height - dock.offsetHeight - gap, x0 = box.width - RW;
  const put = (w, x, y, ww, hh) => {
    const st = w.pane.style;
    st.setProperty('--tx', Math.round(x0 + x) + 'px'); st.setProperty('--ty', Math.round(y) + 'px');
    st.setProperty('--tw', Math.round(ww) + 'px'); st.setProperty('--th', Math.round(hh) + 'px');
    w.box = { x: x0 + x, y, w: ww, h: hh };
  };
  if (plan.kind === 'rows') {      // the one opened last as tall as what it holds needs, the others left at least their least; then each of them as tall as it needs, while there is room
    const room = RH - gap * (list.length - 1), want = list.map((w) => w.panel.scrollHeight + 2), h = [];
    const least = list.map((w, i) => Math.min(want[i], w.h)), lead = list.reduce((a, w, i) => ((w.lead || 0) > (list[a].lead || 0) ? i : a), 0);
    h[lead] = Math.max(least[lead], Math.min(want[lead], room - least.reduce((sum, v, i) => (i === lead ? sum : sum + v), 0)));
    let left = room - h[lead], n = list.length - 1;
    for (const i of want.map((_, i) => i).filter((i) => i !== lead).sort((p, q) => want[p] - want[q])) { h[i] = Math.min(want[i], left / n); left -= h[i]; n--; }
    if (left > 1) h[lead] = Math.min(want[lead], h[lead] + left);
    let y = 0;
    list.forEach((w, i) => { put(w, 0, y, RW, h[i]); y += h[i] + gap; });
  } else if (plan.kind === 'left') {
    const cw = (RW - gap) / 2, ch = (RH - gap) / 2;
    put(list[0], 0, 0, cw, RH); put(list[1], cw + gap, 0, cw, ch); put(list[2], cw + gap, ch + gap, cw, ch);
  } else {
    const under = Math.max(1, plan.rows.length - 1), top = TILES.top[Math.min(under, 2) - 1], low = ((1 - top) * (RH - gap) - gap * (under - 1)) / under;
    const hs = plan.rows.length < 2 ? [RH] : plan.kind === 'focus' ? [top * (RH - gap), ...Array(under).fill(low)] : [(RH - gap) / 2, (RH - gap) / 2];
    let y = 0;
    plan.rows.forEach((r, j) => {
      const cw = (RW - gap * (r.length - 1)) / r.length;
      r.forEach((w, i) => put(w, i * (cw + gap), y, cw, hs[j]));
      y += hs[j] + gap;
    });
  }
}
const tidy = () => { if (!tileRaf) tileRaf = requestAnimationFrame(layoutWins); };   // soon: after what changed has its size
function showWin(w, on, focus) {  // open or close one; the rest make room
  if (on === !!w.open) { if (on) { w.used = w.lead = ++winTick; tidy(); if (focus) w.pane.focus({ preventScroll: true }); } return; }   // (lead: opened or called last; it gets the room)
  if (on && winOrder.length >= TILES.most) showWin(openWins().reduce((a, b) => (a.used < b.used ? a : b)), false, false);   // a fifth: the one used longest ago goes
  w.open = on;
  w.used = w.lead = ++winTick;
  w.pane.hidden = !on;
  w.btn.setAttribute('aria-pressed', String(on));
  winOrder = on ? [...winOrder, w.key] : winOrder.filter((k) => k !== w.key);
  if (on) { w.pane.classList.add('is-new'); requestAnimationFrame(() => requestAnimationFrame(() => w.pane.classList.remove('is-new'))); }
  if (winShown[w.key]) winShown[w.key](on);
  keepWins();
  layoutWins();
  if (focus) (on ? w.pane : w.btn).focus({ preventScroll: true });
}
function winFocus() {            // coming in: the window last used; with none open, the shop opens
  if (!winOrder.length) showWin(WINS.shop, true, false);
  openWins().reduce((a, b) => (a.used > b.used ? a : b)).pane.focus({ preventScroll: true });
}
function moveWin(w, to) {         // to another place among the open ones: the one there takes its place
  const i = winOrder.indexOf(w.key);
  if (to < 0 || to >= winOrder.length || to === i) return false;
  const o = WINS[winOrder[to]];
  winOrder[to] = w.key; winOrder[i] = o.key;
  keepWins();
  layoutWins();
  live.textContent = w.name + ' and ' + o.name + ' changed places.';
  return true;
}
function grabStart(e, w) {
  if (grab || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button')) return;
  grab = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, w, over: null };
  e.currentTarget.setPointerCapture(e.pointerId);
}
function grabMove(e) {
  if (!grab || grab.id !== e.pointerId) return;
  const dx = e.clientX - grab.x0, dy = e.clientY - grab.y0, pane = grab.w.pane;
  if (!grab.on) {
    if (Math.hypot(dx, dy) < TILES.start) return;
    grab.on = true;
    pane.classList.add('is-grabbed');
  }
  pane.style.setProperty('--dx', dx + 'px');
  pane.style.setProperty('--dy', dy + 'px');
  // the window under the finger: where it would go
  const box = winInner.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
  const over = openWins().find((o) => o !== grab.w && x >= o.box.x && x <= o.box.x + o.box.w && y >= o.box.y && y <= o.box.y + o.box.h) || null;
  if (over !== grab.over) { if (grab.over) grab.over.pane.classList.remove('is-drop'); if (over) over.pane.classList.add('is-drop'); grab.over = over; }
}
function grabEnd(e, cancel) {
  if (!grab || grab.id !== e.pointerId) return;
  const g = grab;
  grab = null;
  if (!g.on) return;
  g.w.pane.classList.remove('is-grabbed');
  g.w.pane.style.setProperty('--dx', '0px'); g.w.pane.style.setProperty('--dy', '0px');
  if (g.over) g.over.pane.classList.remove('is-drop');
  if (!cancel && g.over && moveWin(g.w, winOrder.indexOf(g.over.key))) blip(560, 0.04);
}
for (const k in WINS) {
  const w = WINS[k];
  Object.assign(w, { key: k, open: false, used: 0, box: { x: 0, y: 0, w: 0, h: 0 }, pane: $('#' + k + 'Pane'), panel: $('#' + k + 'Panel'), hide: $('#' + k + 'Hide'), head: $('#' + k + 'Head'), btn: $('#' + k + 'Dock') });
  w.hide.addEventListener('click', () => {
    showWin(w, false, true);
    blip(480, 0.05);
    if (!winOrder.length && away) goAside(false);   // the last one: back to the planet
  });
  w.btn.addEventListener('click', () => {
    showWin(w, !w.open, !w.open);
    blip(w.open ? 620 : 480, 0.05);
    live.textContent = w.name + (w.open ? ' is open.' : ' is closed.');
  });
  w.head.addEventListener('pointerdown', (e) => grabStart(e, w));
  w.head.addEventListener('pointermove', grabMove);
  w.head.addEventListener('pointerup', (e) => grabEnd(e, false));
  w.head.addEventListener('pointercancel', (e) => grabEnd(e, true));
  w.pane.addEventListener('keydown', (e) => {
    const step = e.altKey && { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    if (moveWin(w, winOrder.indexOf(k) + step)) w.pane.focus({ preventScroll: true });
  });
  w.pane.addEventListener('pointerdown', () => { w.used = ++winTick; });
  w.pane.addEventListener('focusin', () => { w.used = ++winTick; });
}
{                                 // as kept: which are open, in their order, and the layout (the first time: the shop)
  const kept = store.get('wins', null);
  const open = kept && Array.isArray(kept.open) ? [...new Set(kept.open)].filter((k) => Object.hasOwn(WINS, k)).slice(0, TILES.most) : ['shop'];
  if (kept && Object.hasOwn(LAYOUTS, kept.layout)) winLayout = kept.layout;
  for (const k of open) showWin(WINS[k], true, false);
}
function setLayout(l, tell) {
  winLayout = l;
  dockLayout.dataset.layout = l;
  dockLayout.setAttribute('aria-label', 'Layout: ' + LAYOUTS[l] + '. Change it');
  if (!tell) return;
  keepWins();
  layoutWins();
  live.textContent = 'Layout: ' + LAYOUTS[l] + '.';
  blip(600, 0.05);
}
setLayout(winLayout, false);
dockLayout.addEventListener('click', () => { const ks = Object.keys(LAYOUTS); setLayout(ks[(ks.indexOf(winLayout) + 1) % ks.length], true); });
$('#dockBack').addEventListener('click', () => goAside(false));
// what a window holds changes its size, and so the others' places: tidy again
if ('ResizeObserver' in window) new ResizeObserver(tidy).observe(winInner);
new MutationObserver(tidy).observe(winInner, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
layoutWins();
for (const [btn, w] of [[shopOpen, WINS.shop], [diceOpen, WINS.dice], [$('#bagOpen'), WINS.bag]]) btn.addEventListener('click', () => {
  if (!canAside()) { if (building || drawingOn) say(building ? 'The AI is still building this planet. One moment.' : 'Finish your road first.'); return; }
  showWin(w, true, false);
  goAside(true, btn);
  w.pane.focus({ preventScroll: true });
});
// The die rolls by itself (DICE: Auto roll), while the show runs; it is on the main screen while there is a show to watch.
setInterval(() => {
  const shown = !!view && !roadless && !racing && !drawingOn && !building;
  if (diceOpen.hidden === shown) diceOpen.hidden = !shown;
  if (dice.auto) startRoll(false);
}, 250);
// Your car's lap, as the line over your money fills (on the planet's card, and in the shop).
const lapLines = [$('#purse'), $('#shopStats')];
let lapShown = -1;
setInterval(() => {
  if (document.hidden || !view) return;
  const k = roadless ? 0 : view.lapShare();
  if (Math.abs(k - lapShown) < 0.004) return;
  lapShown = k;
  for (const el of lapLines) el.style.setProperty('--lap', k.toFixed(3));
}, 100);
// ---------- the idea box ----------
// The sparkle in the top bar opens it over the foot of the screen. Type anything: it is read (readIdea) as the weather,
// the hour and the place nearest to it, set on the planet, and said back in the game's words, so you see how it was
// taken. The chips under it, in three rows (weather, time, place), set one at a tap, and show which is set: tapped again,
// a chosen one is let go (the sky clears, the day goes on, the country goes back). It works on the first screen and in a
// race; sent, it closes so you can watch. While a place is on its way the status line counts down to it. (The disasters
// come by themselves, now and then.)
const ideaBtn = $('#ideaBtn'), ideaBar = $('#ideaBar'), ideaText = $('#ideaText'), ideaNote = $('#ideaNote'), ideaField = $('#ideaField');
const ideaHour = $('#ideaHour'), ideaHourName = $('#ideaHourName');
const IDEA_NOTE = ideaNote.textContent;
let ideaShut = 0;
if (!view) ideaBtn.hidden = true;
function openIdeas(on, focusBack) {
  clearTimeout(ideaShut);
  ideaBar.hidden = !on;
  ideaBtn.setAttribute('aria-expanded', String(on));
  if (on) { ideaNote.textContent = IDEA_NOTE; ideaText.value = ''; syncIdeas(); kickGlow(); ideaText.focus({ preventScroll: true }); }
  else { ideaText.blur(); if (focusBack) (racing ? canvas : ideaBtn).focus({ preventScroll: true }); }   // in a race the keys go back to the car
}
function ideaSaid(text) {                     // the note under the field, and the line at the top (read out, once)
  ideaNote.textContent = text;
  say(text);
}
function shutIdeas() {                         // a moment to read how it was taken, then out of the way; focus back on its button
  ideaShut = setTimeout(() => openIdeas(false, ideaBar.contains(document.activeElement)), cssMs('--fall'));
}
// The chips as the planet is: the one set in each row pressed (an hour with no chip of its own on a chip of its own)
const hourName = (h) => { const d = IDEAS.find((x) => x.kind === 'time' && Math.abs(x.at - h) < 0.01); return d ? d : { id: '', name: String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0') }; };
function syncIdeas() {
  if (!view) return;
  const c = view.chosen(), hour = c.hour == null ? null : hourName(c.hour), on = { weather: c.weather, time: hour && hour.id, place: c.place };
  for (const b of ideaBar.querySelectorAll('[data-kind]')) if (b !== ideaHour) b.setAttribute('aria-pressed', String(!!on[b.dataset.kind] && b.dataset.idea === on[b.dataset.kind]));
  const own = hour && !ideaBar.querySelector('[data-kind="time"][data-idea="' + hour.id + '"]:not(#ideaHour)');
  ideaHour.hidden = !own;
  if (own) { ideaHour.dataset.idea = hour.id; ideaHourName.textContent = hour.name; }
}
// The field's light, moved a new way: the colours turned on by a random amount, either way round
function kickGlow(big) {
  if (reduceMotion.matches) return;              // with motion off the colours stay where they are
  const k = parseFloat(getComputedStyle(ideaField).getPropertyValue('--kick')) || 0, by = (big ? 300 : 40) + Math.random() * (big ? 120 : 100);
  ideaField.style.setProperty('--kick', (k + (Math.random() < 0.5 ? -by : by)).toFixed(1) + 'deg');
}
// A length of time the stylesheet keeps (its seconds), in ms, so a class comes off as its animation ends
const cssMs = (name) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return parseFloat(v) * (v.endsWith('ms') ? 1 : 1000) || 0; };
function flash(el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); clearTimeout(el['t' + cls]); el['t' + cls] = setTimeout(() => el.classList.remove(cls), ms); }
// A place on its way: the status line (and the Place chip) count down to it, so you know it is coming
let placeAsked = false, placeTimer = 0;
const PLACE_GOING = { ocean: 'The sea is coming in', land: 'The sea is going back', japan: 'Turning to Japan', forest: 'Turning to forest' };
function placeTick() {
  const st = view && placeAsked ? view.placeState() : null;
  for (const b of ideaBar.querySelectorAll('[data-kind="place"]')) {
    const going = !!st && b.dataset.idea === st.to;
    b.classList.toggle('is-going', going);
    if (going) b.style.setProperty('--k', st.k.toFixed(3));
  }
  if (!st) {
    clearInterval(placeTimer); placeTimer = 0;
    if (placeAsked) { placeAsked = false; if (statusMode === 'place') restStatus(); else if (racing && statusMode === 'making') setStatus('making', null, ''); }
    return;
  }
  if (racing) { if (statusMode === 'making') setStatus('making', null, st.quarters.join('/')); return; }
  if (['hint', 'place', 'off'].includes(statusMode)) setStatus('place', PLACE_GOING[st.to] || 'Changing the place', st.left + ' s');
}
function watchPlace() { placeAsked = true; if (!placeTimer) placeTimer = setInterval(placeTick, 250); placeTick(); }
// Lets go of what a chosen chip set, and says so
const IDEA_STOP = {
  weather: () => (view.weatherFree(), 'Clear skies again'),
  time: () => (view.hourFree(), 'The day goes on'),
  place: (id) => { const how = view.placeFree(); if (how !== 'same') watchPlace(); return id === 'ocean' ? 'The sea goes back' : id === 'japan' ? 'Back to forest' : 'The country goes its own way'; }
};
function stopIdea(b) {
  if (!view) return;
  const said = IDEA_STOP[b.dataset.kind](b.dataset.idea);
  syncIdeas();
  blip(220, 0.12);
  ideaSaid(said);
  shutIdeas();
}
// Sets what `r` asks for (readIdea's answer, or one chip's) and says back what was set; `lead` before it, `from` after
function runIdea(r, lead, from) {
  const set = { power: r.power || 1 };
  let later = false;
  if (view && r.weather && view.weather(r.weather.id, set.power)) set.weather = r.weather;
  if (view && r.time) { view.hour(r.time.at); set.time = r.time; }
  if (view && r.place) { const how = view.place(r.place.id); if (how !== 'busy') { set.place = r.place; later = how === 'later'; } }
  if (!set.weather && !set.time && !set.place) { ideaSaid('The planet is busy. Try again in a moment.'); return; }
  const said = sayIdea(set);
  syncIdeas();
  let when = '';
  if (set.place) { watchPlace(); const st = view.placeState(); if (st && st.left) when = ' (in about ' + st.left + ' s)'; }
  blip(300, 0.12);
  ideaSaid((lead || '') + said + (later ? ' (after the race)' : when) + (from && from.toLowerCase() !== said.toLowerCase() ? ' (from “' + from.slice(0, 40) + '”)' : ''));
  shutIdeas();
}
ideaBtn.addEventListener('click', () => openIdeas(ideaBar.hidden, false));
ideaBar.addEventListener('submit', (e) => {
  e.preventDefault();
  const typed = ideaText.value.trim(), r = readIdea(typed);
  flash(ideaField, 'is-sent', cssMs('--fall')); kickGlow(true);
  if (r.none) { ideaNote.textContent = typed ? 'Not on the planet yet. Try one of these:' : IDEA_NOTE; ideaText.select(); return; }
  runIdea(r, r.sure ? '' : 'Closest I have: ', typed);
});
ideaBar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-kind]');
  if (!b) return;
  flash(b, 'is-tapped', cssMs('--slow'));
  if (b.getAttribute('aria-pressed') === 'true') { stopIdea(b); return; }
  const d = IDEAS.find((x) => x.id === b.dataset.idea);
  if (d) runIdea({ [d.kind]: { id: d.id, name: d.name, at: d.at }, power: 1 });
});
ideaText.addEventListener('input', () => { flash(ideaField, 'is-typing', cssMs('--slow')); kickGlow(); });
ideaField.addEventListener('pointerdown', () => flash(ideaField, 'is-pressed', cssMs('--slow')));
ideaBar.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); openIdeas(false, true); } });
