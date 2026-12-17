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
// Which world the planet is: an earth, or the Moon (MOON). Kept with the planet.
let planetWorld = store.get('world', 'earth') === 'moon' ? 'moon' : 'earth';
function planetOf(s, d) {
  if (d) try { const p = genPlanet(s, d, look, planetWorld); if (p.drawn) return p; } catch (e) { if ('debug' in DEV) console.error(e); }
  drawing = null;
  store.set('drawn', null);
  return genPlanet(s, null, 'drift', planetWorld);
}
let planet = planetOf(seed, drawing);
// No road yet: the planet's land alone, waiting for you to draw a track on it. So it starts, the first time.
let roadless = !drawing && store.get('bare', true) !== false;
let building = false, hintDone = false, statusMode = 'hint';
const records = (() => { const r = store.get('runs', {}); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; })();
// Runs are kept per planet, and per road drawn on it (the Moons' apart from the earths').
const runKey = (p) => (p.lunar ? 'moon-' : '') + (p.drawn && drawing ? p.seed + '-' + drawing.reduce((h, [x, y]) => (Math.imul(h, 31) + Math.round(x * 1e3) * 7 + Math.round(y * 1e3)) | 0, 7).toString(36) + (look === 'drift' ? '' : '-' + look) : String(p.seed));
const recordOf = (s) => { const r = records[s]; return r && r.km > 0 && r.gates >= 0 && PLACES[r.place - 1] ? r : null; };   // your best run on a planet, if you have run there
const bestRunOf = (p) => { const r = recordOf(runKey(p)); return r && r.km > p.parKm ? r.km : p.parKm; };   // yours, or the fastest AI's par

/* ---------- money: every lap your car drives on the first screen pays, and buys roll upgrades in the shop (SHOP) ---------- */
const keptMoney = () => { const m = Number(store.get('money', 0)); return Number.isFinite(m) && m > 0 ? Math.min(SHOP.most, Math.floor(m)) : 0; };
const levelsOf = (k) => SHOP.parts[k].levels || SHOP.levels;
function keptParts(o) {           // how many times each upgrade has been bought, as kept
  const kept = store.get('parts', null);
  for (const k in SHOP.parts) o[k] = kept && Number.isInteger(kept[k]) ? clamp(kept[k], 0, levelsOf(k)) : 0;
  return o;
}
let money = keptMoney();
const parts = keptParts({});
if (store.get('given', 0) !== SHOP.start) {   // the testers' money, once (again only if the amount changes)
  money = Math.min(SHOP.most, Math.max(money, SHOP.start));
  store.set('money', money);
  store.set('given', SHOP.start);
}
let lastLap = null;               // your car's last lap: { key: the road it was on, secs }
const priceOf = (k) => (parts[k] >= levelsOf(k) ? null : roundPrice(SHOP.parts[k].cost * Math.pow(SHOP.parts[k].grow, parts[k])));   // the next level's; none once it has them all
const lapKm = () => planet.lengthKm / planet.kmPerUnit / METRE_PR / 1000;   // the road's length at the size of the cars and the houses on it (the planet's own kilometres are bigger: its name for its size)

/* ---------- the dice (DICE): what they have rolled, kept in your bag, and what is fitted to the car you drive ---------- */
const DICE_ITEM = {};
DICE.items.forEach((it) => { DICE_ITEM[it.id] = it; });
DICE_ITEM[DICE.starter.id] = DICE.starter;
const RAREST = DICE.items.slice().sort((a, b) => b.n - a.n);   // as a roll looks at them
const PART_SLOTS = Object.keys(DICE.slots).filter((s) => s !== 'car');
function keptDice(o) {
  const k = store.get('dice', null) || {};
  o.rolls = Number.isInteger(k.rolls) && k.rolls >= 0 ? k.rolls : 0;   // how many it has rolled, ever
  o.found = {};                                                        // the bag: how many of each thing there are
  for (const id in k.found || {}) {                                    // (a part from before they had their names counts as what it is now: DICE.old)
    const now = Object.hasOwn(DICE.old, id) ? DICE.old[id] : id, c = k.found[id];
    if (Object.hasOwn(DICE_ITEM, now) && now !== DICE.starter.id && Number.isInteger(c) && c > 0) o.found[now] = (o.found[now] || 0) + c;
  }
  o.packs = DICE.packs.map((p, i) => { const c = k.packs && k.packs[i]; return Number.isInteger(c) && c > 0 ? c : 0; });   // bought rolls left, per pack
  o.auto = k.auto !== false;                                            // rolls by itself
  // the car you drive, and what is fitted to each car you have: { car: { engine, turbo, tyres, nitro } }, never more of
  // a part than the bag has
  const mine = (c) => c === DICE.starter.id || (Object.hasOwn(DICE_ITEM, c) && DICE_ITEM[c].slot === 'car' && o.found[c] > 0);
  o.fit = {};
  const used = {};
  if (k.fit && typeof k.fit === 'object') for (const c in k.fit) {
    const f = k.fit[c], g = {};
    if (!mine(c) || !f || typeof f !== 'object') continue;
    for (const s of PART_SLOTS) {
      const id = f[s];
      if (typeof id !== 'string' || !Object.hasOwn(DICE_ITEM, id) || DICE_ITEM[id].slot !== s || (used[id] || 0) >= (o.found[id] || 0)) continue;
      g[s] = id;
      used[id] = (used[id] || 0) + 1;
    }
    o.fit[c] = g;
  }
  if (typeof k.car === 'string' && mine(k.car)) o.car = k.car;
  else {                          // a save from before the garage (or none): its rarest car, with the rarest of each part on it, as it drove then
    const c = RAREST.find((it) => it.slot === 'car' && o.found[it.id]);
    o.car = c ? c.id : DICE.starter.id;
    if (!k.fit) { const g = o.fit[o.car] = {}; for (const s of PART_SLOTS) { const it = RAREST.find((x) => x.slot === s && o.found[x.id]); if (it) g[s] = it.id; } }
  }
  return o;
}
const dice = keptDice({});
const keepDice = () => store.set('dice', { rolls: dice.rolls, found: dice.found, packs: dice.packs, auto: dice.auto, car: dice.car, fit: dice.fit });
const carNow = () => DICE_ITEM[dice.car] || DICE.starter;                 // the car you drive
const fitOf = (slot, car = dice.car) => { const f = dice.fit[car]; return (f && DICE_ITEM[f[slot]]) || null; };   // what a car has fitted in a slot (none: its stock)
const ownedCars = () => [DICE.starter, ...DICE.items.filter((it) => it.slot === 'car' && dice.found[it.id])];   // the commonest first
const ownedParts = (slot) => RAREST.filter((it) => it.slot === slot && dice.found[it.id]);                       // the rarest first
const fittedOn = (id) => Object.keys(dice.fit).filter((c) => dice.fit[c][DICE_ITEM[id].slot] === id);          // the cars a part is on
const spareOf = (id) => (dice.found[id] || 0) - fittedOn(id).length;                                             // how many of a part lie in the bag, on no car
const bagCount = () => Object.values(dice.found).reduce((s, n) => s + n, 0);
// Fit a part to a car (none: take off what is there, back into the bag). With no spare one in the bag, it comes off
// the car that has it.
function fitPart(slot, id, car = dice.car) {
  const f = dice.fit[car] || (dice.fit[car] = {});
  if (id && f[slot] !== id && spareOf(id) < 1) { const from = fittedOn(id).find((c) => c !== car); if (from) delete dice.fit[from][slot]; }
  if (id) f[slot] = id; else delete f[slot];
  keepDice();
}
function driveCar(id) { dice.car = id; keepDice(); }
// What the bag has that is rarer than what the car you drive has fitted, slot by slot: [{ slot, it }].
const betterParts = () => PART_SLOTS.map((slot) => { const it = ownedParts(slot)[0], now = fitOf(slot); return it && (!now || it.n > now.n) ? { slot, it } : null; }).filter(Boolean);
const tierOf = (n) => DICE.tiers.reduce((t, x, i) => (n >= x.n ? i : t), 0);
const packNow = () => { let b = -1; DICE.packs.forEach((p, i) => { if (dice.packs[i] > 0 && (b < 0 || p.luck > DICE.packs[b].luck)) b = i; }); return b; };   // the bought roll the next roll uses
const luckyNext = () => (dice.rolls + 1) % DICE.lucky === 0;
const luckNow = () => { const b = packNow(); return (1 + SHOP.parts.luck.step * parts.luck) * (b < 0 ? 1 : DICE.packs[b].luck) * (luckyNext() ? DICE.luckyGain : 1); };
const rollEvery = () => DICE.every * Math.pow(SHOP.parts.faster.step, parts.faster);   // seconds from one roll to the next
const rollSpin = () => Math.min(DICE.spin, rollEvery() * 0.45);                       // of them, spinning
const rollsAtOnce = () => 1 + parts.more;
const carPay = () => carNow().pay;
const diceSpeed = (car = dice.car) => ['engine', 'turbo', 'tyres'].reduce((k, s) => { const it = fitOf(s, car); return k * (1 + (it ? it.speed : 0)); }, 1);
const lapPay = () => Math.max(1, Math.round(SHOP.perKm * lapKm() * carPay()));
function tuneOf() {              // for the first screen's cars (the view's tune): the engine, turbo, tyres and nitro fitted to your car
  const n = fitOf('nitro');
  return { tempo: Math.min(DICE.cap, diceSpeed()), top: SHOP.top,
    nitro: n ? { every: n.every, secs: n.secs, gain: n.gain } : null, burst: DICE.burst };
}

const winShown = {};              // told when a window beside the planet opens or closes: winShown[key](open), set by what the window holds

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
  showMoney();                   // a lap pays by this planet's road
}
// Your money, on the planet's card and in the shop: what there is, what a lap pays here, your last lap, and each
// upgrade: its level, what it does now and what the next level gives, and one button to buy it (its price; how much
// is missing while you save for it; or that it has every level).
const purseSum = $('#purseSum'), purseRate = $('#purseRate'), shopDot = $('#shopDot'), shopOpen = $('#shopOpen');
const shopRows = {};
const oneDp = (x) => String(+x.toFixed(1));
// What an upgrade does at level `l`, in a few words: the roll's wait, the rolls at once, the luck.
const partNow = {
  faster: (l) => 'A roll every ' + oneDp(DICE.every * Math.pow(SHOP.parts.faster.step, l)) + ' s',
  more: (l) => (1 + l) + (l ? ' rolls at once' : ' roll at a time'),
  luck: (l) => 'Luck ×' + oneDp(1 + SHOP.parts.luck.step * l)
};
function makeShop() {            // the shop's rows, one for each upgrade: its picture, its name and level, what it does, now and next, and its button
  for (const k in SHOP.parts) {
    const def = SHOP.parts[k], li = make('li'), art = make('img', 'part'), who = make('div', 'who'), name = make('strong', null, def.name);
    const level = make('span', 'badge'), note = make('span', null, def.note), step = make('p', 'shop-step'), btn = make('button', 'chip-btn is-text');
    art.src = SHOP_ART[k]; art.alt = ''; art.width = art.height = 44; art.decoding = 'async';
    step.id = 'shopStep-' + k;
    btn.type = 'button';
    btn.setAttribute('aria-describedby', step.id);
    btn.addEventListener('click', () => buyPart(k));
    name.append(level);
    who.append(name, note);
    li.append(art, who, step, btn);
    $('#shopRows').append(li);
    shopRows[k] = { level, step, btn };
  }
}
function showMoney() {
  const sum = formatCash(money), pay = formatCash(lapPay());
  let can = false;
  purseSum.textContent = sum;
  $('#shopSum').textContent = sum;
  const idle = roadless || !view || building;   // no lap to be paid for: no road yet, no 3D planet, or one still being built
  purseRate.textContent = idle ? '' : '+' + pay + ' a lap';
  $('#shopRate').textContent = !view ? 'No 3D planet' : building ? 'Building' : roadless ? 'No road yet' : pay;
  $('#shopRate').classList.toggle('is-empty', idle);
  $('#shopLap').textContent = lastLap && lastLap.key === runKey(planet) && !idle ? formatLeft(lastLap.secs) : '-:--.-';
  for (const k in shopRows) {
    const row = shopRows[k], def = SHOP.parts[k], l = parts[k], top = levelsOf(k), price = priceOf(k), short = price == null || money < price;
    row.level.textContent = 'Level ' + l + ' of ' + top;
    row.step.replaceChildren(make('span', null, 'Now'), make('b', null, partNow[k](l)));
    if (price != null) row.step.append(make('span', null, 'Next'), make('b', null, partNow[k](l + 1)));
    row.btn.textContent = price == null ? 'Every level bought' : short ? 'Need ' + formatCash(price - money) + ' more' : 'Buy for ' + formatCash(price);
    row.btn.classList.toggle('is-buy', !short);
    if (short) row.btn.setAttribute('aria-disabled', 'true'); else row.btn.removeAttribute('aria-disabled');
    row.btn.setAttribute('aria-label', row.btn.textContent + ': ' + (price == null ? def.name + '.' : 'level ' + (l + 1) + ' of ' + def.name + (short ? ' (' + formatCash(price) + ').' : '.')));   // its words first, as on the button
    if (!short) can = true;
  }
  shopDot.hidden = !can;         // a red dot on the Shop button, and on the Shop tab: there is something you can pay for
  $('#shopDockDot').hidden = !can;
  shopOpen.setAttribute('aria-label', can ? 'Shop. You can pay for an upgrade.' : 'Shop');
  showDice();                    // and the dice's window: the money, and the lucky rolls you can pay for
}
function onLap(secs) {           // your car has driven a whole lap on the first screen (the view tells)
  money = Math.min(SHOP.most, money + lapPay());
  store.set('money', money);
  lastLap = { key: runKey(planet), secs };
  showMoney();
  purseRate.classList.remove('is-paid');
  void purseRate.offsetWidth;    // so the flash starts again
  purseRate.classList.add('is-paid');
  tone(880, 0.07, 0.035);
  setTimeout(() => tone(1320, 0.1, 0.035), 80);
}
function buyPart(k) {
  const def = SHOP.parts[k], price = priceOf(k);
  if (price == null) return;
  if (money < price) {           // short of it: the button already says how much is missing; a low blip, and the same words read out
    live.textContent = 'You need ' + formatCash(price - money) + ' more for the next level of ' + def.name + '.';
    blip(300, 0.08);
    return;
  }
  money -= price;
  parts[k]++;
  store.set('money', money);
  store.set('parts', parts);
  showMoney();
  if (k === 'faster') { rollReady = Math.min(rollReady, performance.now() + (rollEvery() - rollSpin()) * 1000); ringFill(); }   // the next roll comes sooner
  live.textContent = def.name + ' is now level ' + parts[k] + ' of ' + levelsOf(k) + '. ' + partNow[k](parts[k]) + '.';
  blip(660, 0.07);
  setTimeout(() => tone(990, 0.12, 0.05), 90);
}
// Another tab of the game paid or bought: take its money and upgrades, so neither tab undoes the other's.
addEventListener('storage', (e) => {
  if (e.key !== 'pebblegp.money' && e.key !== 'pebblegp.parts') return;
  money = keptMoney();
  keptParts(parts);
  showMoney();
});
function applyPaint() {
  for (const el of [stage, $('#space')]) {   // the space: the settings' paint swatch, and the shop's lap line
    el.style.setProperty('--accent', paint.hex);
    el.style.setProperty('--accent-night', paint.night || paint.hex);
  }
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
const kindOf = (p) => (p.lunar ? (roadless ? 'Moon · no road yet' : p.drawn ? 'Your road on the Moon' : 'The Moon') : roadless ? 'No road yet' : p.drawn ? 'Your road' : 'AI-made planet');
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
    if (step >= total) { clearInterval(scrambleTimer); scrambleTimer = 0; }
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
      live.textContent = data.drawn ? 'Your road round ' + data.name + ' is ready.' : (data.lunar ? 'Moon ' : 'New planet ') + data.name + ' is ready.';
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

