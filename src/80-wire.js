let view = null;
try { view = initView(); } catch (e) { view = null; if ('debug' in DEV) console.error(e); }
if (!view) {
  canvas.hidden = true;
  hint.hidden = true;
  $('#tagYou').hidden = true; $('#tagAi').hidden = true;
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
  planet = genPlanet(seed);
  blip(440, 0.09);
  if (!view || reduceMotion.matches) {
    if (view) view.showNow(planet);
    renderInfo();
    live.textContent = 'New planet ' + planet.name + ' is ready.';
    return;
  }
  building = true;
  newBtn.setAttribute('aria-disabled', 'true');
  $('#planetNo').textContent = planet.seed;
  scrambleName(planet.name);
  $('#bestLap').textContent = '-.-- km';
  $('#bestBy').textContent = 'AI test run next';
  $('#lapLen').textContent = formatKm(0);
  live.textContent = 'AI is building a new planet.';
  view.build(planet, buildHooks(planet));
});

