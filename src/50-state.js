/* ---------- page state ---------- */
const stage = $('#stage'), canvas = $('#scene'), slot = $('#slot'), hint = $('#hint'), readsRow = $('#reads');
const hintText = $('#hintText'), hintNum = $('#hintNum'), live = $('#live'), newBtn = $('#newPlanet');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let soundOn = store.get('sound', true) !== false;
let paint = PAINTS.find((p) => p.id === store.get('paint', 'vermilion')) || PAINTS[0];
let seed = Number(store.get('seed', DEFAULT_SEED));
if (!Number.isInteger(seed) || seed < 1000 || seed > 9999) seed = DEFAULT_SEED;
// A road you drew (points across the top half, in shares of its width), kept with the planet; null for the AI's roads.
let drawing = (() => { const d = store.get('drawn', null); return Array.isArray(d) && d.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) ? d : null; })();
// The planet, with the road you drew when it makes one; else (and if a drawing ever fails to build) the AI's own.
// How the AI was told to read it (one of LOOKS), picked by you.
let look = (() => { const l = store.get('look', 'drift'); return TIDY[l] ? l : 'drift'; })();
function planetOf(s, d) {
  if (d) try { const p = genPlanet(s, d, look); if (p.drawn) return p; } catch (e) { if ('debug' in DEV) console.error(e); }
  drawing = null;
  store.set('drawn', null);
  return genPlanet(s);
}
let planet = planetOf(seed, drawing);
// No road yet: the planet's land alone, waiting for you to draw a track on it. So it starts, the first time.
let roadless = !drawing && store.get('bare', true) !== false;
let building = false, hintDone = false, statusMode = 'hint';
const records = (() => { const r = store.get('runs', {}); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; })();
// Runs are kept per planet, and per road drawn on it.
const runKey = (p) => (p.drawn && drawing ? p.seed + '-' + drawing.reduce((h, [x, y]) => (Math.imul(h, 31) + Math.round(x * 1e3) * 7 + Math.round(y * 1e3)) | 0, 7).toString(36) + (look === 'drift' ? '' : '-' + look) : String(p.seed));
const recordOf = (s) => { const r = records[s]; return r && r.km > 0 && r.gates >= 0 && PLACES[r.place - 1] ? r : null; };   // your best run on a planet, if you have run there
const bestRunOf = (p) => { const r = recordOf(runKey(p)); return r && r.km > p.parKm ? r.km : p.parKm; };   // yours, or the fastest AI's par

/* ---------- sound: short blips and ticks, only while sound is on ---------- */
let audio = null;
function wakeAudio() {           // call from a tap or a released drag
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch (e) {}
}
function tone(freq, dur, level) {
  if (!soundOn || !audio || audio.state !== 'running') return;
  try {
    const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(audio.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch (e) {}
}
function blip(freq, dur) { wakeAudio(); tone(freq, dur, 0.05); }
function rumble(freq, dur, level) { tone(freq, dur, level); }   // the disasters' sounds (the view has a `tone` of its own: its colours)

/* ---------- the words on the screen ---------- */
function renderInfo() {
  $('#planetNo').textContent = planet.seed;
  $('#planetKind').textContent = kindOf(planet);
  $('#planetName').textContent = planet.name;
  $('#tagAiText').textContent = planet.rivals[0].name + ' · AI';
}
function applyPaint() {
  stage.style.setProperty('--accent', paint.hex);
  $('#space').style.setProperty('--accent', paint.hex);   // the settings' paint swatch
  if (view) view.setPaint(paint.hex);
}

// The one status line: the spin hint, the live spin speed, what the AI is building, or a word about the race.
function setStatus(mode, text, num) {
  if (mode !== statusMode) {
    statusMode = mode;
    hint.classList.toggle('is-gone', mode === 'off');
    if (mode !== 'off') {            // while it fades out, it keeps the look it had
      hint.classList.toggle('is-busy', mode === 'build' || mode === 'making' || mode === 'place');
      hint.classList.toggle('is-plain', mode === 'race' || mode === 'draw');
    }
  }
  if (text != null && hintText.textContent !== text) hintText.textContent = text;
  if (hintNum.textContent !== (num || '')) hintNum.textContent = num || '';
}
// What to try on the first screen: spin the planet; once you have, zoom in. (Tapping the planet no longer starts a race:
// a new way in is coming.)
const restHint = () => (hintDone ? (matchMedia('(pointer: coarse)').matches ? 'Pinch' : 'Scroll') + ' to zoom in' : 'Drag to spin the planet');
const gatesText = (n) => n + (n === 1 ? ' checkpoint' : ' checkpoints');
const CLOSE_HINT = 'Drag to look around';
let closeView = false;
let drawingOn = false;           // the pencil is on: a finger draws a road on the top half
const DRAW_HINT = 'Draw a loop', FIRST_HINT = 'Draw your race track', PENCIL_HINT = 'Tap the pencil to draw your track';
const kindOf = (p) => (roadless ? 'No road yet' : p.drawn ? 'Your road' : 'AI-made planet');
function restStatus() {
  if (drawingOn) setStatus('draw', roadless ? FIRST_HINT : DRAW_HINT, '');
  else if (roadless) setStatus('draw', PENCIL_HINT, '');
  else if (closeView) setStatus('hint', CLOSE_HINT, '');
  else setStatus('hint', restHint(), '');
}
function onClose(on) {           // the view came down behind your car, or went back up
  closeView = on;
  stage.classList.toggle('is-close', on);
  if (on ? statusMode === 'off' || statusMode === 'hint' : statusMode === 'hint' && hintText.textContent === CLOSE_HINT) restStatus();
}
// After dark where the view looks (0 day to 1 night): the stage takes the night's colours (--night and --dusk in the
// style). The paper warms first, as the sun goes down, and dims a little; once it is more night than day (a little
// either side of halfway, so it never flickers) the text turns light and the paper steps over to the night's blue in
// one soft move (the style eases it). It never stops half way, where neither dark nor light text would read.
const PAPER_NIGHT = { day: 0.1, night: 0.8 };   // how far to the night's blue the paper goes: most by day, least by night
let nightWas = -1, paperNow = 0;
function onNight(k) {             // gives back how far the paper has gone to the night, for the glow round the planet
  if (Math.abs(k - nightWas) < 0.004 && !((k === 0 || k === 1) && k !== nightWas)) return paperNow;
  nightWas = k;
  const dark = smooth(0.35, 0.65, k);
  if (dark > 0.6 || dark < 0.4) stage.classList.toggle('is-night', dark > 0.6);
  const paper = stage.classList.contains('is-night') ? PAPER_NIGHT.night + (1 - PAPER_NIGHT.night) * smooth(0.4, 1, dark) : PAPER_NIGHT.day * smooth(0, 0.6, dark);
  stage.parentElement.style.setProperty('--night', paper.toFixed(3));     // on the frame: the sky beside the planet too
  stage.parentElement.style.setProperty('--dusk', clamp(1 - Math.abs(k - 0.3) / 0.3, 0, 1).toFixed(3));
  return paperNow = paper;
}
function onSpin(speed) { setStatus('spin', 'Spinning', Math.round(speed * 60 / TAU) + ' rpm'); }
function onSpinEnd() { if (statusMode === 'spin') restStatus(); }
function onTurned() {            // the player has turned the planet by hand or by key: that half of the hint has done its job
  if (hintDone) return;
  hintDone = true;
  if (statusMode === 'hint' && !closeView) restStatus();
}
function onSpinTick(speed, held) {
  tone(900 + Math.min(speed, 9) * 130, 0.03, 0.022);
  // A tiny buzz under the finger, once the browser allows it (after the first completed tap or drag).
  const allowed = !navigator.userActivation || navigator.userActivation.hasBeenActive;
  if (held && allowed && navigator.vibrate) { try { navigator.vibrate(3); } catch (e) {} }
}

let scrambleTimer = 0;
function scrambleName(target) {
  const nameEl = $('#planetName'), letters = 'ABDEIKLMNORSTUVXYZ';
  clearInterval(scrambleTimer);
  let step = 0;
  const total = 16;
  scrambleTimer = setInterval(() => {
    step++;
    const fixed = Math.floor(step / total * target.length);
    let s = target.slice(0, fixed);
    for (let i = fixed; i < target.length; i++) s += letters[Math.floor(Math.random() * letters.length)];
    nameEl.textContent = step >= total ? target : s;
    if (step >= total) clearInterval(scrambleTimer);
  }, 45);
}

const BUILD_TEXT = {
  land: 'AI is shaping the land',
  road: 'AI is building the road',
  decor: 'AI is adding the scenery',
  cars: 'AI drivers are lining up'
};
function buildHooks(data) {
  return {
    phase(name) { setStatus('build', BUILD_TEXT[name], ''); },
    road(p, u) {
      setStatus('build', BUILD_TEXT.road, Math.round(p * 100) + '%');
    },
    step(i) { tone(380 + i * 42, 0.05, 0.04); },
    done() {
      busy(false);
      renderInfo();
      restStatus();
      live.textContent = data.drawn ? 'Your road round ' + data.name + ' is ready.' : 'New planet ' + data.name + ' is ready.';
      tone(660, 0.09, 0.05);
      setTimeout(() => tone(990, 0.16, 0.05), 110);
    }
  };
}

const toast = $('#toast');
let toastTimer = 0;
function say(text) {
  toast.textContent = text;
  toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-on'), 3200);
}

/* ---------- bottom sheet ---------- */
const sheet = $('#sheet'), scrim = $('#scrim'), sheetBody = $('#sheetBody'), sheetTitle = $('#sheetTitle');
const behind = [$('#top'), $('#mid'), canvas];
let opener = null;

function recordsContent() {
  const frag = document.createDocumentFragment(), mine = roadless ? null : recordOf(runKey(planet));
  frag.append(make('p', 'sheet-note', roadless ? 'No road on ' + planet.name + ' yet. Draw your track, and your longest run on it shows here.' : mine && planet.drawn ? 'Your longest run on the road you drew round ' + planet.name + '.' : mine
    ? 'Your longest run on ' + planet.name + '. The AI builds new road on the far side while you drive, so the road never ends and never repeats.'
    : 'Your longest run on each planet shows here after your first run.'));
  const list = make('ul', 'rows');
  const ai = make('li'), aiWho = make('div', 'who'), aiName = make('strong', null, planet.rivals[0].name);
  aiName.append(make('span', 'badge', 'AI'));
  aiWho.append(aiName, make('span', null, roadless ? 'Sets the par once there is a road.' : 'Par for ' + planet.name + ', the fastest AI.'));
  ai.append(make('span', 'rank'), aiWho, roadless ? make('span', 'time is-empty', 'No road yet') : make('span', 'time', formatKm(planet.parKm)));
  const you = make('li'), youWho = make('div', 'who');
  youWho.append(make('strong', null, 'You'), make('span', null, mine ? gatesText(mine.gates) + ', finished ' + PLACES[mine.place - 1] + '.' : planet.name + '.'));
  you.append(make('span', 'rank'), youWho, make('span', mine ? 'time' : 'time is-empty', mine ? formatKm(mine.km) : 'No run yet'));
  const first = mine && mine.km > planet.parKm ? you : ai, second = first === you ? ai : you;
  first.firstChild.textContent = roadless ? '––' : '01';
  second.firstChild.textContent = mine ? '02' : '––';
  list.append(first, second);
  frag.append(list);
  return frag;
}
const SHEETS = {
  records: { title: 'Records', build: recordsContent }
};
let sheetKind = null;
function openSheet(kind, from) {
  const def = SHEETS[kind];
  sheetKind = kind;
  sheetTitle.textContent = typeof def.title === 'function' ? def.title() : def.title;
  sheetBody.replaceChildren(def.build());
  opener = from;
  scrim.hidden = false;
  behind.forEach((e) => { e.inert = true; });
  sheet.show();
  $('#sheetClose').focus();
}
function closeSheet(quiet) {     // quiet: a button of the sheet closed it, and does the rest itself
  if (!sheet.open) return;
  const def = SHEETS[sheetKind];
  sheet.close();
  scrim.hidden = true;
  behind.forEach((e) => { e.inert = false; });
  if (opener) opener.focus();
  opener = null;
  if (quiet !== true && def.dismiss) def.dismiss();
}

