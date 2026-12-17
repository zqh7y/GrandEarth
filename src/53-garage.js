/* ---------- the bag and the garage: what the dice have given you, and the car you drive ----------
   The bag (a window beside the planet) keeps everything rolled, counted: the cars, then the tuning parts slot by slot,
   each its picture alone (no box round it, its tier's dot at its foot) and, on its corner, how many there are. Tap one
   and the row at the window's foot says what it is (its name) and does, with the way to drive it (a car) or fit it to
   the car you drive (a part; a fitted one comes off again). The Bag button on the planet's
   card jumps as a roll lands in it, and has a red dot while there is something new in the bag you have not looked at
   (a car or a part you did not have before; one more of what you had is not news).
   The garage is a screen of its own, on the planet's left: a white room with the car you drive in it, in 3D (the
   view's showroom), big, to drag round and look at from any side. Over it its name, what kind of car it is, how rare
   (its tier and its chance, in per cent) and what a lap pays, and which of your cars it is (3 / 12); the arrows to
   either side of it (and the arrow keys) drive your next or last car, the commonest first, round and round: it rolls
   onto the lift, and onto the planet. Under it how it drives: speed, grip and acceleration, out of 100 (statsOf),
   then its four slots, words on hairlines: tap one (or that part of the car) and the car opens up there (the shell
   lifts off and turns to glass for the engine, the turbo and the nitro; the car goes up on the lift and the wheels
   come out for the tyres), and the row under shows the parts you have for it: point at one and the bars show what it
   would do, tap it and it is swapped in, in front of you. A part is on one car at a time: one with no spare in the
   bag comes off the car that has it. Fit the best does every slot at once. A red dot on the Tuning button: the bag has
   something rarer than what is fitted. */
const bagDot = $('#bagDot'), bagOpen = $('#bagOpen'), garageOpen = $('#garageOpen'), bagPick = $('#bagPick'), bagPickGo = $('#bagPickGo');
const bayView = $('#bayView'), tray = $('#tray'), trayList = $('#trayList'), slotRow = $('#slotRow'), fitBestBtn = $('#fitBest');
const carPrev = $('#carPrev'), carNext = $('#carNext'), bayNameBox = $('#bayNameBox');
const slotBtns = {}, statBars = {};
let bagPicked = null, baySlot = null, bagMade = false, bayOn = false, bagOn = false;   // bagOn: its window is open; bayOn: the garage is in view
let statPeek = null, nameW = 0;     // statPeek: a part pointed at in the row ({ slot, id }; id null: the stock one), its difference shown on the bars
// How a car drives, each out of 100: the car's own, by how rare it is (its odds, 1 in n, on a log scale up to the rarest
// car's) and what a lap pays (likewise), from `base` up to base + `range`, leaning its kind's way (CAR_FEEL: points of
// speed, grip and acceleration); then what is fitted, each part by how far it goes in its slot (the square root of its
// share of the best one's push: `speed` for the engine, the turbo and the tyres, the nitro's gain), times its points in
// `parts`, as the game uses them (tuneOf): the engine for speed and acceleration, the turbo for acceleration, the tyres
// for grip, the nitro's burst for both. At least `least`, at most 100.
const STAT = { base: 14, range: 62, least: 4, odds: 0.6,   // odds: the share of the car's own that is its rarity (the rest: its pay)
  parts: { engine: { speed: 10, accel: 5 }, turbo: { accel: 10 }, tyres: { grip: 14 }, nitro: { speed: 6, accel: 5 } } };
const STAT_KEYS = ['speed', 'grip', 'accel'], STAT_NAMES = { speed: 'speed', grip: 'grip', accel: 'acceleration' };
const CAR_FEEL = {                  // [speed, grip, acceleration]: what each kind of car is good at, and not
  rotary: [0, -2, 3], roadster: [-4, 5, 0], coupe: [0, 1, 3], drift: [-2, -8, 5], gt: [6, -3, -3], track: [-3, 8, 2],
  spider: [0, 2, 2], supercar: [3, 0, 4], v12: [7, -4, 0], gtracer: [2, 6, 0], aero: [0, 9, 2], electric: [-3, 0, 10],
  lemans: [6, 4, -2], hypercar: [6, 0, 4], hybrid: [3, 0, 8], longtail: [10, -4, 0], junior: [-8, 10, -3],
  classicf1: [-4, -3, -2], retrof1: [3, 0, 6], concept: [4, 4, 4], formula: [4, 10, 6]
};
const partPush = (it) => (it.slot === 'nitro' ? it.gain - 1 : it.speed);
const PART_TOP = {}, CAR_TOP = { n: 1, pay: 1 };
for (const it of DICE.items) {
  if (it.slot === 'car') { CAR_TOP.n = Math.max(CAR_TOP.n, it.n); CAR_TOP.pay = Math.max(CAR_TOP.pay, it.pay); }
  else PART_TOP[it.slot] = Math.max(PART_TOP[it.slot] || 0, partPush(it));
}
function statsOf(id, swap) {        // a car's (its id), with what it has fitted; swap: { slot, id } in place of what is fitted there (id null: its stock)
  const c = DICE_ITEM[id] || DICE.starter, feel = CAR_FEEL[c.id] || [0, 0, 0];
  const own = STAT.odds * Math.log(c.n) / Math.log(CAR_TOP.n) + (1 - STAT.odds) * Math.log(c.pay) / Math.log(CAR_TOP.pay);
  const o = {};
  STAT_KEYS.forEach((k, i) => { o[k] = STAT.base + STAT.range * own + feel[i]; });
  for (const slot of PART_SLOTS) {
    const it = swap && swap.slot === slot ? swap.id && DICE_ITEM[swap.id] : fitOf(slot, c.id);
    if (!it) continue;
    const k = Math.sqrt(partPush(it) / PART_TOP[slot]);
    for (const s in STAT.parts[slot]) o[s] += STAT.parts[slot][s] * k;
  }
  for (const k of STAT_KEYS) o[k] = clamp(o[k], STAT.least, 100);
  return o;
}
const statDiff = (a, b) => STAT_KEYS.map((k) => [k, Math.round(b[k]) - Math.round(a[k])]).filter((x) => x[1]);
const signed = (d) => (d > 0 ? '+' : '\u2212') + Math.abs(d);
const diffText = (dd) => dd.map(([k, d]) => STAT_NAMES[k] + ' ' + signed(d)).join(', ');   // speed +4, grip −2
const TICK = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.4l2.3 2.3 4.7-5.2"/></svg>';
const cashTimes = (x) => '×' + numText(x);
const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);   // engine, turbo and tyres
// A tile: a thing's picture, how many (none: no corner), its name, and a line under it; ticked when it is in use. Bare
// (the bag's): the picture alone, no box, its tier's dot at its foot; its name is said, and shown in the bag's foot row.
// more: said after the rest (the garage's: what it would do to how the car drives).
function tileOf(it, o = {}) {
  const li = make('li'), btn = make('button', 'cell' + (o.none ? ' is-none' : '') + (o.bare ? ' is-bare' : '')), pic = make('img', 'pic'), name = make('span', 'cell-name', o.name || it.name);
  btn.type = 'button';
  pic.alt = ''; pic.width = pic.height = 56; pic.decoding = 'async';
  btn.append(pic);
  if (it) {                         // its tier's dot: before its name, or (bare) at the picture's foot
    btn.dataset.id = it.id;
    picOn(pic, it);
    const dot = make('i', 'tier-dot'); dot.setAttribute('aria-hidden', 'true'); tierOn(dot, it);
    if (o.bare) { dot.classList.add('cell-dot'); btn.append(dot); } else name.prepend(dot);
  } else pic.src = o.pic;
  if (!o.bare) btn.append(name);
  if (o.sub && !o.bare) btn.append(make('span', 'cell-sub', o.sub));
  if (o.count > 1) btn.append(make('b', 'count-badge', '×' + o.count));
  if (o.used) { const t = make('i', 'tick'); t.innerHTML = TICK; btn.append(t); }
  if (o.pressed != null) btn.setAttribute('aria-pressed', String(o.pressed));
  btn.setAttribute('aria-label', (o.name || it.name) + (it ? ', ' + tierName(it) : '') + (o.sub ? ', ' + o.sub.toLowerCase() : '') + (o.count > 1 ? ', ' + o.count + ' of them' : '') + (o.used ? ', ' + o.used : '') + (o.more ? ', ' + o.more : '') + '.');
  if (o.tap) btn.addEventListener('click', o.tap);
  li.append(btn);
  return li;
}
const usedBy = (it) => (it.slot === 'car' ? (dice.car === it.id ? 'the car you drive' : '') : fittedOn(it.id).includes(dice.car) ? 'fitted to your car' : '');
// How many different things the bag has, and how many it had when you last looked in it (kept): more now is the red dot
const kinds = () => Object.keys(dice.found).filter((id) => dice.found[id] > 0).length;
let bagSeen = Number(store.get('bagSeen', -1));
if (!Number.isInteger(bagSeen) || bagSeen < 0) store.set('bagSeen', bagSeen = kinds());   // a save from before: nothing new yet
function showBag(landed) {          // landed: the things a roll has just put in (the Bag button jumps)
  const n = bagCount(), k = kinds();
  if (bagOn && document.getElementById('frame').classList.contains('is-away') && k !== bagSeen) store.set('bagSeen', bagSeen = k);   // looking at it: seen
  const news = Math.max(0, k - bagSeen);
  bagDot.hidden = $('#bagDockDot').hidden = !news;   // a red dot on the Bag button and on its tab: something new in it
  bagOpen.setAttribute('aria-label', 'Bag' + (n ? ': ' + n + (n === 1 ? ' thing' : ' things') : '') + (news ? ', ' + news + ' new.' : '.'));
  const better = betterParts().length > 0 || ownedCars().some((c) => c.n > carNow().n);
  $('#garageDot').hidden = !better;
  garageOpen.setAttribute('aria-label', better ? 'Tuning. The bag has something rarer than what you drive.' : 'Tuning');
  if (landed) { bagOpen.classList.remove('is-bumped'); void bagOpen.offsetWidth; bagOpen.classList.add('is-bumped'); }
  if (!bagMade || !bagOn) return;   // (the window fills in as it opens)
  $('#bagSum').textContent = n.toLocaleString('en-US');
  const cars = ownedCars().slice(1), parts = PART_SLOTS.flatMap((s) => ownedParts(s).slice().reverse());
  $('#bagEmpty').hidden = n > 0;
  for (const [title, list, items, all] of [['#bagCarsTitle', '#bagCars', cars, 20], ['#bagPartsTitle', '#bagParts', parts, DICE.items.length - 20]]) {
    $(title).hidden = $(list).hidden = !items.length;
    $(title).lastElementChild.textContent = items.length + '/' + all;
    $(list).replaceChildren(...items.map((it) => tileOf(it, { bare: true, count: dice.found[it.id], sub: it.slot === 'car' ? null : DICE.slots[it.slot], used: usedBy(it), pressed: bagPicked === it.id, tap: () => pickBag(it.id) })));
  }
  if (bagPicked && !dice.found[bagPicked]) bagPicked = null;
  showPick();
}
function pickBag(id) {              // a tile tapped: the row at the window's foot is about it (tapped again: gone)
  const kept = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.id === id;
  bagPicked = bagPicked === id ? null : id;
  blip(bagPicked ? 620 : 480, 0.04);
  showBag();
  if (kept) { const t = document.querySelector('#bagCars [data-id="' + id + '"], #bagParts [data-id="' + id + '"]'); if (t) t.focus({ preventScroll: true }); }   // the tiles are made again: focus stays on this one
}
function showPick() {
  const it = bagPicked && DICE_ITEM[bagPicked];
  bagPick.hidden = !it;
  if (!it) return;
  const car = it.slot === 'car', on = car ? dice.car === it.id : fittedOn(it.id).includes(dice.car), others = car ? [] : fittedOn(it.id).filter((c) => c !== dice.car);
  picOn($('#bagPickPic'), it);
  $('#bagPickName').textContent = it.name;
  $('#bagPickWhat').textContent = tierName(it) + ' ' + DICE.slots[it.slot].toLowerCase() + ' · ' + pctText(it.n) + ' · ' + effectText(it);
  $('#bagPickNote').textContent = car ? (on ? 'You drive it.' : '') : on ? 'Fitted to your ' + carNow().name + '.' : spareOf(it.id) < 1 && others.length ? 'On your ' + DICE_ITEM[others[0]].name + ': fitting it here takes it off.' : '';
  bagPickGo.textContent = car ? (on ? 'Driving' : 'Drive it') : on ? 'Take it off' : 'Fit it';
  if (car && on) bagPickGo.setAttribute('aria-disabled', 'true'); else bagPickGo.removeAttribute('aria-disabled');
}
function makeBag() {
  bagMade = true;
  bagPickGo.addEventListener('click', () => {
    const it = bagPicked && DICE_ITEM[bagPicked];
    if (!it) return;
    if (it.slot === 'car') { if (dice.car === it.id) { blip(300, 0.05); return; } takeCar(it.id); }
    else swapPart(it.slot, fittedOn(it.id).includes(dice.car) ? null : it.id);
  });
  winShown.bag = (on) => { bagOn = on; if (on) showBag(); };
  // the garage's slots, words on hairlines to tap: what is fitted there, its picture small beside it
  for (const slot of PART_SLOTS) {
    const btn = make('button', 'slot-btn'), pic = make('img', 'pic slot-pic'), words = make('span', 'slot-words'), sub = make('span', 'slot-label', DICE.slots[slot]), name = make('span', 'slot-name');
    btn.type = 'button';
    btn.dataset.slot = slot;
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-controls', 'tray');
    pic.alt = ''; pic.width = pic.height = 56; pic.decoding = 'async';
    words.append(sub, name);
    btn.append(pic, words);
    btn.addEventListener('click', () => openSlot(baySlot === slot ? null : slot, true));
    slotRow.append(btn);
    slotBtns[slot] = { btn, pic, name };
  }
  fitBestBtn.addEventListener('click', fitBest);
  // the arrows beside the car: your next car, or your last
  carPrev.addEventListener('click', () => stepCar(-1));
  carNext.addEventListener('click', () => stepCar(1));
  // how it drives, a bar each
  for (const row of document.querySelectorAll('#bayBars .bar-row')) statBars[row.dataset.stat] = { row, bar: $('.bar', row), num: $('.bar-num b', row), diff: $('.bar-num small', row) };
  // a part pointed at (or focused) in the row: the bars show what it would do
  const peekAt = (e) => { const b = e.target instanceof Element && e.target.closest('.cell'); if (b && baySlot) peekPart({ slot: baySlot, id: b.dataset.id || null }); };
  trayList.addEventListener('pointerover', peekAt);
  trayList.addEventListener('focusin', peekAt);
  trayList.addEventListener('pointerleave', () => { const f = trayList.contains(document.activeElement) && document.activeElement.closest('.cell'); peekPart(f && baySlot ? { slot: baySlot, id: f.dataset.id || null } : null); });   // back to the one focused, if any
  trayList.addEventListener('focusout', (e) => { if (!trayList.contains(e.relatedTarget)) peekPart(null); });
  if (!(view && view.showroom)) { bayView.hidden = true; $('#bayPic').hidden = false; $('#bayNote').hidden = true; }   // no 3D: the car's picture stands there
  else view.showroom.onPick = (slot) => openSlot(slot, true);   // a tap on the car's engine cover, a wheel or its tail
  bayView.addEventListener('pointerdown', () => $('#bay').classList.add('is-turned'));
  bayView.addEventListener('keydown', (e) => {   // the arrow keys turn it
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d || !(view && view.showroom)) return;
    e.preventDefault();
    view.showroom.turn(d[0] * 0.3, d[1] * 0.2);
  });
  // Left and right, anywhere else in the garage: your last or next car. In the slots and in the row of parts they go
  // from one to the next; on the car they turn it (above); typing, they are the caret's
  $('#garage').addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], t = e.target instanceof Element ? e.target : null;
    if (!d || !bayOn || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (t && t.closest('input, textarea, .bay-view'))) return;
    e.preventDefault();
    const group = t && t.closest('#slotRow, #trayList'), here = group && t.closest('button');
    if (here) { const all = [...group.querySelectorAll('button')]; all[(all.indexOf(here) + d + all.length) % all.length].focus(); return; }
    if (!e.repeat) stepCar(d);
  });
  // the name as big as fits on one line: again when the garage changes width (and once the fonts are in)
  if (window.ResizeObserver) new ResizeObserver(() => { if (bayNameBox.clientWidth !== nameW) fitName(); }).observe(bayNameBox);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitName);
  showBag();
  showGarage();
}
// The garage comes into view (on: it starts drawing the car) or has gone (it stops, and the car closes up again).
function garageShown(on) {
  if (on === bayOn) return;
  bayOn = on;
  if (!on) openSlot(null, false);
  if (view && view.showroom) view.showroom.bay(on ? bayView : null, bayState());
  if (on) showGarage();
}
// What the showroom needs to build the car on the lift: which car, its colour, and the models of what is fitted.
function bayState() {
  const c = carNow(), own = c !== DICE.starter && store.get('paintOn', null) === c.id, m = (slot) => { const it = fitOf(slot), st = DICE.stock[slot]; return it ? it.model : st ? st.model : null; };
  return { kind: c.id, hex: c === DICE.starter || own ? paint.hex : c.hex, tier: tierOf(c.n), engine: m('engine'), turbo: m('turbo'), tyres: m('tyres'), nitro: m('nitro'), slot: baySlot };
}
function showGarage() {
  if (!bagMade) return;
  const c = carNow();
  $('#bayName').textContent = c.name;
  $('#bayTier').textContent = c === DICE.starter ? 'Your first car' : tierName(c) + ' · ' + pctText(c.n);
  $('#bayType').textContent = c.type + ' · ' + cashTimes(c.pay) + ' a lap';
  tierOn($('#bayDot'), c);
  picOn($('#bayPic'), c);
  $('#bayPic').alt = c.name;
  bayView.setAttribute('aria-label', 'Your ' + c.name + ', in 3D. Drag to turn it, tap a part to open it up.');
  fitName();
  showSteps();
  showStats();
  for (const slot of PART_SLOTS) {
    const it = fitOf(slot), st = DICE.stock[slot], row = slotBtns[slot];
    if (it) picOn(row.pic, it); else { row.pic.src = slotPic(slot); row.pic.classList.remove('is-shiny', 'is-mythic'); tierOn(row.pic, null); }
    row.btn.classList.toggle('is-none', !it && !st);
    row.name.textContent = it ? it.name : st ? st.name : 'None';
    if (it) { const dot = make('i', 'tier-dot'); dot.setAttribute('aria-hidden', 'true'); tierOn(dot, it); row.name.prepend(dot); }   // its tier's dot, as on every tile
    row.btn.setAttribute('aria-pressed', String(baySlot === slot));
    row.btn.setAttribute('aria-label', DICE.slots[slot] + ': ' + (it ? it.name + ', ' + tierName(it) + ', ' + effectText(it).toLowerCase() : st ? st.name + ', stock' : 'none') + '.');
  }
  const best = betterParts();
  $('#fitBestNote').textContent = best.length ? 'Your bag has a rarer ' + listText(best.map((b) => DICE.slots[b.slot].toLowerCase())) + '.' : '';
  if (best.length) fitBestBtn.removeAttribute('aria-disabled'); else fitBestBtn.setAttribute('aria-disabled', 'true');
  if (!bayOn) return;
  showTray();
}
// Which of your cars this is, and the arrows to the next and the last (the commonest first, round and round). With one
// car they stay, but do nothing, and say why.
function showSteps() {
  const cars = ownedCars(), n = cars.length, i = Math.max(0, cars.indexOf(carNow())), count = $('#bayCount');
  count.replaceChildren(make('span', null, (i + 1) + ' / ' + n), make('span', 'sr-only', ' (car ' + (i + 1) + ' of your ' + n + ')'));
  count.firstChild.setAttribute('aria-hidden', 'true');
  for (const [btn, d, word] of [[carPrev, -1, 'Previous'], [carNext, 1, 'Next']]) {
    if (n < 2) { btn.setAttribute('aria-disabled', 'true'); btn.setAttribute('aria-label', word + ' car: none yet. The ' + carNow().name + ' is your only car; the dice roll more.'); }
    else { btn.removeAttribute('aria-disabled'); btn.setAttribute('aria-label', word + ' car: ' + cars[(i + d + n) % n].name); }
  }
}
function stepCar(d) {               // drive your next car (d 1) or your last (-1)
  const cars = ownedCars();
  if (cars.length < 2) { blip(300, 0.05); live.textContent = 'The ' + carNow().name + ' is your only car for now. The dice roll more.'; return; }
  takeCar(cars[(cars.indexOf(carNow()) + d + cars.length) % cars.length].id);
}
// The name, as big as its type size, smaller if that is what keeps it on one line (its line keeps its height: the car
// under it stays where it is from one car to the next).
function fitName() {
  const box = bayNameBox, name = box.firstElementChild;
  nameW = box.clientWidth;
  if (!nameW) return;
  box.style.setProperty('--fit', '1');
  box.style.setProperty('--fit', Math.min(1, nameW / Math.max(1, name.getBoundingClientRect().width)).toFixed(3));
}
// How it drives, on its bars: the car you drive with what is fitted; a part pointed at in the row shows, lighter, what
// it would add (or, the bar drawn back to it, take away), and its difference by the figure. Swapped, the bars move.
function showStats() {
  const now = statsOf(dice.car), peek = statPeek ? statsOf(dice.car, statPeek) : now, it = statPeek && statPeek.id && DICE_ITEM[statPeek.id];
  const with_ = statPeek ? ' with ' + (it ? 'the ' + it.name : DICE.stock[statPeek.slot] ? 'the ' + DICE.stock[statPeek.slot].name.toLowerCase() : 'none') : '';
  for (const k of STAT_KEYS) {
    const b = statBars[k], a = now[k], p = peek[k], d = Math.round(p) - Math.round(a);
    b.bar.style.setProperty('--lo', Math.min(a, p).toFixed(2));
    b.bar.style.setProperty('--hi', Math.max(a, p).toFixed(2));
    b.row.classList.toggle('is-up', d > 0);
    b.row.classList.toggle('is-down', d < 0);
    b.num.textContent = Math.round(a);
    b.diff.textContent = d ? signed(d) : '';
    b.bar.setAttribute('aria-valuenow', String(Math.round(a)));
    b.bar.setAttribute('aria-valuetext', Math.round(a) + ' of 100' + (d ? ', ' + signed(d) + with_ : ''));
  }
}
function peekPart(p) {
  if (JSON.stringify(p) === JSON.stringify(statPeek)) return;
  statPeek = p;
  showStats();
}
function showTray() {               // the parts you have for the slot that is open: tap one to swap it in; first, the slot's stock (or nothing)
  tray.hidden = !baySlot;
  if (!baySlot) { if (statPeek) peekPart(null); return; }
  const slot = baySlot, now = fitOf(slot), st = DICE.stock[slot], list = ownedParts(slot), base = statsOf(dice.car);
  const had = trayList.contains(document.activeElement) ? document.activeElement.dataset.id || '' : null;   // focus stays on the tile it was on, made again
  const more = (id) => { const dd = statDiff(base, statsOf(dice.car, { slot, id })); return dd.length ? diffText(dd) : ''; };
  $('#trayTitle').textContent = list.length ? DICE.slots[slot] + ': tap one to fit it' : DICE.slots[slot] + ': none in your bag yet';
  trayList.replaceChildren(
    tileOf(null, { name: st ? st.name : 'None', sub: st ? 'Stock' : 'Take it off', pic: slotPic(slot), none: !st, pressed: !now, used: now ? '' : 'fitted to your car', more: more(null), tap: () => swapPart(slot, null) }),
    ...list.map((it) => {
      const here = now === it, away = !here && spareOf(it.id) < 1 ? fittedOn(it.id)[0] : null;
      return tileOf(it, { count: dice.found[it.id], sub: away ? 'On ' + DICE_ITEM[away].name : 'Laps +' + numText((it.speed || it.gain - 1) * 100) + '%', pressed: here, used: here ? 'fitted to your car' : '', more: more(it.id), tap: () => swapPart(slot, here ? null : it.id) });
    }));
  if (had !== null) { const t = [...trayList.querySelectorAll('.cell')].find((b) => (b.dataset.id || '') === had); if (t) t.focus({ preventScroll: true }); }
  if (statPeek && statPeek.slot !== slot) peekPart(null);
}
function openSlot(slot, tell) {     // the car opens up at a slot (none: it closes again)
  if (baySlot === slot) return;
  baySlot = slot;
  if (!slot) statPeek = null;       // (no row of parts: nothing pointed at)
  $('#bay').classList.toggle('is-open', !!slot);
  if (view && view.showroom && bayOn) view.showroom.service(slot);
  showGarage();
  if (tell) { blip(slot ? 620 : 480, 0.05); live.textContent = slot ? DICE.slots[slot] + ': ' + (ownedParts(slot).length ? 'tap a part to fit it.' : 'none in your bag yet.') : 'The car is closed up again.'; }
}
// Fit a part to the car you drive (none: back to stock), in front of you where the garage is open, and everywhere it shows.
function swapPart(slot, id) {
  const was = fitOf(slot), before = statsOf(dice.car);
  if ((was ? was.id : null) === id) return;
  fitPart(slot, id);
  const it = id && DICE_ITEM[id];
  if (view && view.showroom && bayOn) view.showroom.swap(slot, it ? it.model : DICE.stock[slot] ? DICE.stock[slot].model : null);
  wearDice();
  tone(it ? 700 : 420, 0.06, 0.04);
  setTimeout(() => tone(it ? 1050 : 320, 0.1, 0.035), 110);
  const dd = statDiff(before, statsOf(dice.car));
  live.textContent = (it ? it.name + ' fitted to your ' + carNow().name + ': ' + effectText(it).toLowerCase() : was.name + ' is off your ' + carNow().name + ', back in the bag') + (dd.length ? '; ' + diffText(dd) : '') + '.';
}
function fitBest() {                 // the rarest you have in every slot, one after another
  const best = betterParts();
  if (!best.length) { blip(300, 0.05); return; }
  best.forEach((b, i) => setTimeout(() => { if (bayOn) openSlot(b.slot, false); swapPart(b.slot, b.it.id); }, i * 900));
  setTimeout(() => { openSlot(null, false); live.textContent = 'The rarest parts you have are on your ' + carNow().name + '.'; }, best.length * 900 + 500);
}
function takeCar(id) {               // drive another car: it goes on the lift, and on the planet
  openSlot(null, false);
  driveCar(id);
  store.set('paintOn', null);
  if (view && view.showroom && bayOn) view.showroom.bay(bayView, bayState());
  wearDice();
  blip(660, 0.07);
  setTimeout(() => tone(990, 0.12, 0.05), 90);
  const st = statsOf(dice.car), how = STAT_KEYS.map((k) => STAT_NAMES[k] + ' ' + Math.round(st[k])).join(', ');
  live.textContent = 'You drive the ' + carNow().name + ' now, ' + carNow().type.toLowerCase() + ': a lap pays ' + cashTimes(carNow().pay) + '. ' + how[0].toUpperCase() + how.slice(1) + ' out of 100.';
}
