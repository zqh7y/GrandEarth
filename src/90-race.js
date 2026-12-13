/* ---------- the run: endless road beside this planet's AI drivers, against the clock ---------- */
const raceBtn = $('#race'), pauseBtn = $('#pause'), hud = $('#hud'), countEl = $('#count');
const racePos = $('#racePos'), raceDist = $('#raceDist'), raceLeft = $('#raceLeft'), raceBest = $('#raceBest'), raceGates = $('#raceGates');
const menuParts = [$('.info'), $('#actions')];
const MENU_LABEL = canvas.getAttribute('aria-label');
const RACE_LABEL = 'The run, seen from behind your car. Hold anywhere, or hold the space bar, to drift into the next bend; let go and the tyres grip again. Reach each checkpoint before the clock runs out.';
const CUT_MS = parseFloat(getComputedStyle(stage).getPropertyValue('--fast')) * 1000 || 120;
const ROAD_NOTE = 'AI is building new road';
const NOTES = {
  boost: ['Boost', 1200], boost2: ['Big boost', 1400], pad: ['Boost pad', 1200],
  off: ['Off track', 1200], back: ['Back on the road', 1400], splash: ['Splash', 1400],
  japan: ['Cherry blossom country ahead', 2600], forest: ['Forest country ahead', 2600]
};
let racing = false, raceOver = false, lastResult = null, makingRoad = false, roadNoteUntil = 0, lastSecond = 0, gatesNow = 0, distNow = 0;
const kmOf = (units) => units * planet.kmPerUnit;
let noteTimer = 0, cutTimer = 0, countTimer = 0;
const keysDown = new Set();           // the keys that are the finger, while they are down
const dropKeys = () => { keysDown.clear(); if (view) view.hold(false); };
let swallowSpace = false;            // a space bar held into a pause must not press the sheet's button when it is let go
const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };

// The engine's hum and the tyres' hiss, following the car.
let engine = null;
function stopEngine() {
  if (!engine) return;
  try { engine.osc.stop(); engine.noise.stop(); } catch (e) {}
  engine = null;
}
function engineSound(speed, skid) {
  if (!soundOn || !audio || audio.state !== 'running') { stopEngine(); return; }
  try {
    if (!engine) {
      const osc = audio.createOscillator(), low = audio.createBiquadFilter(), gain = audio.createGain();
      osc.type = 'sawtooth'; low.type = 'lowpass'; low.frequency.value = 420; gain.gain.value = 0;
      osc.connect(low); low.connect(gain); gain.connect(audio.destination); osc.start();
      const buf = audio.createBuffer(1, audio.sampleRate, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const noise = audio.createBufferSource(), band = audio.createBiquadFilter(), hiss = audio.createGain();
      noise.buffer = buf; noise.loop = true; band.type = 'bandpass'; band.frequency.value = 1900; band.Q.value = 1.2; hiss.gain.value = 0;
      noise.connect(band); band.connect(hiss); hiss.connect(audio.destination); noise.start();
      engine = { osc, gain, noise, hiss };
    }
    const t = audio.currentTime;
    engine.osc.frequency.setTargetAtTime(55 + speed * 120, t, 0.05);
    engine.gain.gain.setTargetAtTime(speed > 0 ? 0.012 + speed * 0.02 : 0, t, 0.08);
    engine.hiss.gain.setTargetAtTime(Math.min(1, skid) * 0.03, t, 0.05);
  } catch (e) { engine = null; }
}

// The status line in a race: a short message, then back to rest. While the AI is at work on the far side, rest says so.
function restNote() {
  clearTimeout(noteTimer);
  if (!racing) return;
  const left = roadNoteUntil - performance.now();
  if (makingRoad || left > 0) {
    setStatus('making', ROAD_NOTE, '');
    if (!makingRoad) noteTimer = setTimeout(restNote, left);
  } else setStatus('off');
}
function raceNote(text, ms) {
  clearTimeout(noteTimer);
  setStatus('race', text, '');
  noteTimer = setTimeout(restNote, ms);
}

const raceHooks = {
  count(n) {
    const text = n ? String(n) : 'Go';
    countEl.textContent = text;
    countEl.hidden = false;
    countEl.style.animation = 'none'; void countEl.offsetWidth; countEl.style.animation = '';   // play its entrance again
    live.textContent = text;
    tone(n ? 440 : 880, n ? 0.12 : 0.3, 0.06);
    clearTimeout(countTimer);
    if (!n) {
      countTimer = setTimeout(() => { countEl.hidden = true; }, 700);
      raceNote('Hold to drift', 2600);
    }
  },
  hud(pos, dist, left) {
    distNow = dist;
    write(racePos, String(pos)); write(raceDist, formatKm(kmOf(dist))); write(raceLeft, formatLeft(left));
    const sec = Math.ceil(left);                   // the last seconds tick
    if (!raceOver && left > 0 && sec <= RUN.low && sec !== lastSecond) tone(sec <= 2 ? 990 : 760, 0.05, 0.04);
    lastSecond = sec;
  },
  gate(n, add) {
    gatesNow = n;
    write(raceGates, gatesText(n));
    const text = 'Checkpoint +' + add.toFixed(1) + ' s';
    raceNote(text, 1600);
    live.textContent = text + '.';
    tone(700, 0.08, 0.05); setTimeout(() => tone(930, 0.12, 0.05), 90);
  },
  low() {
    raceNote('Low time', 1600);
    live.textContent = 'Low time. ' + RUN.low + ' seconds left.';
  },
  out() {
    raceOver = true;
    raceNote('Out of time', 2400);
    live.textContent = 'Out of time.';
    tone(660, 0.1, 0.06); setTimeout(() => tone(520, 0.1, 0.06), 120); setTimeout(() => tone(390, 0.3, 0.06), 240);
  },
  note(kind) {
    if (kind === 'making') {
      makingRoad = true; roadNoteUntil = performance.now() + 1600;
      if (statusMode !== 'race') restNote();
      return;
    }
    if (kind === 'made') { makingRoad = false; if (statusMode === 'making') restNote(); return; }
    if (raceOver) return;            // out of time the car rolls to a stop: nothing more to say
    if (kind === 'bump') { tone(150, 0.08, 0.05); return; }
    const n = NOTES[kind];
    if (n) raceNote(n[0], n[1]);
    if (kind === 'off') tone(110, 0.12, 0.05);
    else if (kind === 'splash') tone(300, 0.25, 0.05);
    else if (kind === 'back') tone(420, 0.08, 0.04);
    else { tone(520, 0.08, 0.05); setTimeout(() => tone(kind === 'boost' ? 780 : 1040, 0.14, 0.05), 70); }
  },
  finish(result) {
    const rec = recordOf(seed) || {}, km = Math.round(kmOf(result.dist) * 100) / 100;      // compared as it is shown
    result.km = km;
    result.newBest = km > 0 && (!rec.km || km > rec.km);
    if (result.newBest) { rec.km = km; rec.gates = result.gates; rec.place = result.place; }
    if (rec.km) { records[seed] = rec; store.set('runs', records); }
    lastResult = result;
    openSheet('result', null);
    live.textContent = 'Out of time after ' + formatKm(km) + '. You finished ' + PLACES[result.place - 1] + ' of ' + result.rows.length + '.';
  },
  sound: engineSound
};

function showRace(on) {
  stage.classList.toggle('is-racing', on);
  menuParts.forEach((e) => { e.hidden = on; });
  hud.hidden = pauseBtn.hidden = !on;
  canvas.setAttribute('aria-label', on ? RACE_LABEL : MENU_LABEL);
}
function beginRace(flying) {      // the cars on the grid, the count about to start; from the first screen the camera flies down to them
  racing = true; raceOver = false; makingRoad = false; roadNoteUntil = 0; lastSecond = 0; gatesNow = 0; distNow = 0;
  clearTimeout(noteTimer); clearTimeout(countTimer);
  countEl.hidden = true;
  showRace(true);
  const cars = planet.rivals.length + 1, mine = recordOf(seed);
  write(racePos, String(cars)); write($('#raceOf'), 'of ' + cars);
  write(raceDist, formatKm(0)); write(raceBest, 'Best ' + (mine ? formatKm(mine.km) : '-.-- km'));
  write(raceLeft, formatLeft(0)); write(raceGates, gatesText(0));
  setStatus('off');
  view.race(raceHooks, flying === true);
  canvas.focus({ preventScroll: true });
}
function cut(then) {              // the scene blinks out, changes, and comes back
  clearTimeout(cutTimer);
  if (reduceMotion.matches) { then(); return; }
  stage.classList.add('is-cut');
  cutTimer = setTimeout(() => { then(); stage.classList.remove('is-cut'); }, CUT_MS);
}
function startRace() {
  if (racing) return;
  if (!view) { say('The race needs the 3D planet, which could not load here.'); return; }
  if (building) { say('The AI is still building this planet. One moment.'); return; }
  blip(880, 0.1);
  beginRace(true);
}
function freshPlanet() {          // a race leaves the planet with new road: put back the one its number stands for
  planet = genPlanet(seed);
  view.showNow(planet);
}
function restartRace() {
  closeSheet(true);
  cut(() => { freshPlanet(); beginRace(); });
}
function endRace() {
  racing = raceOver = false;
  clearTimeout(noteTimer); clearTimeout(countTimer);
  countEl.hidden = true;
  live.textContent = '';
  stopEngine();
  showRace(false);
  view.leave();
  freshPlanet();
  renderInfo();
  restStatus();
}
function quitRace(then) {
  closeSheet(true);
  cut(() => { endRace(); if (typeof then === 'function') then(); else raceBtn.focus(); });
}
function pauseRace() {
  if (!racing || raceOver || sheet.open) return;
  swallowSpace = keysDown.has(' ');
  dropKeys();
  view.pause(true);
  openSheet('pause', canvas);          // back to the picture afterwards, so the space bar drifts at once
}

// The two rows of buttons at the foot of a race sheet: one main action, and the links, as on the first screen.
function sheetActions(mainText, mainDo, navLabel, links) {
  const box = make('div', 'sheet-actions'), main = make('button', 'primary'), nav = make('nav', 'links');
  main.type = 'button';
  main.append(mainText, raceBtn.querySelector('svg').cloneNode(true));
  main.addEventListener('click', mainDo);
  nav.setAttribute('aria-label', navLabel);
  for (const [text, act] of links) {
    const b = make('button', null, text);
    b.type = 'button';
    b.addEventListener('click', act);
    nav.append(b);
  }
  box.append(main, nav);
  return box;
}
SHEETS.pause = {
  title: 'Paused',
  build() {
    const frag = document.createDocumentFragment();
    frag.append(
      make('p', 'sheet-note', formatKm(kmOf(distNow)) + ' and ' + gatesText(gatesNow) + ' on ' + planet.name + ' so far. Hold anywhere to drift into the next bend; let go and the tyres grip again.'),
      sheetActions('Resume', () => closeSheet(), 'Run', [['Restart', restartRace], ['Quit run', quitRace]]));
    return frag;
  },
  dismiss() { view.pause(false); }
};
SHEETS.result = {
  title: () => (lastResult.place === 1 ? 'You won' : 'You finished ' + PLACES[lastResult.place - 1]),
  build() {
    const res = lastResult, frag = document.createDocumentFragment(), list = make('ol', 'rows');
    let note = 'Out of time after ' + formatKm(res.km) + ' and ' + gatesText(res.gates) + ' on ' + planet.name + '.';
    if (res.newBest) note += ' That is your new record here.';
    else if (res.km < planet.parKm) note += ' The fastest AI makes ' + formatKm(planet.parKm) + ' here.';
    res.rows.forEach((row, i) => {
      const li = make('li'), who = make('div', 'who'), nm = make('strong', null, row.name);
      if (row.ai) nm.append(make('span', 'badge', 'AI'));
      who.append(nm);
      li.append(make('span', 'rank', String(i + 1).padStart(2, '0')), who, make('span', 'time', formatKm(kmOf(row.dist))));
      list.append(li);
    });
    frag.append(make('p', 'sheet-note', note), list, sheetActions('Run again', restartRace, 'After the run', [
      ['Back to planet', quitRace],
      ['New planet', () => quitRace(() => { newBtn.focus(); newBtn.click(); })],
      ['Records', () => quitRace(() => openSheet('records', $('[data-sheet="records"]')))]
    ]));
    return frag;
  },
  dismiss: quitRace
};

raceBtn.addEventListener('click', startRace);
pauseBtn.addEventListener('click', () => { blip(500, 0.06); pauseRace(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseRace(); });
window.addEventListener('blur', dropKeys);

document.querySelectorAll('[data-sheet]').forEach((btn) => {
  btn.addEventListener('click', () => { blip(600, 0.06); openSheet(btn.dataset.sheet, btn); });
});
$('#sheetClose').addEventListener('click', closeSheet);
scrim.addEventListener('click', closeSheet);

// Keys: Escape closes a sheet or pauses; in a race, the space bar or an arrow key is the finger.
const HOLD_KEYS = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
document.addEventListener('keydown', (e) => {
  if (e.key === ' ' && swallowSpace) { e.preventDefault(); return; }
  if (e.key === 'Escape') { if (sheet.open) closeSheet(); else pauseRace(); return; }
  if (!racing || raceOver || sheet.open) return;
  if ((e.key === 'p' || e.key === 'P') && !e.repeat) { pauseRace(); return; }
  if (!HOLD_KEYS.has(e.key)) return;
  if (e.key === ' ' && e.target instanceof Element && e.target.closest('button')) return;   // on a button the space bar presses the button
  e.preventDefault();
  keysDown.add(e.key);
  view.hold(true);
});
document.addEventListener('keyup', (e) => {
  if (e.key === ' ' && swallowSpace) { e.preventDefault(); swallowSpace = false; return; }
  if (keysDown.delete(e.key) && view) view.hold(keysDown.size > 0);
});

if ('debug' in DEV) window.pebble = { view, planet: () => planet };
})();
</script>
</body>
</html>
