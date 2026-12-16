/* ---------- the bag and the garage: what the dice have given you, and the car you drive ----------
   The bag (a window beside the planet) keeps everything rolled, counted: the cars, then the tuning parts slot by slot,
   each its picture alone (no box round it, its tier's dot at its foot) and, on its corner, how many there are. Tap one
   and the row at the window's foot says what it is (its name) and does, with the way to drive it (a car) or fit it to
   the car you drive (a part; a fitted one comes off again). The Bag button on the planet's
   card shows how many things there are, and jumps as a roll lands in it.
   The garage is a screen of its own, on the planet's left: a white room with the car you drive in it, in 3D (the
   view's showroom), to drag round and look at from any side. Under it, what it does (its pace, what a lap pays, its
   nitro), then its four slots: tap one (or that part of the car) and the car opens up there (the shell lifts off and
   turns to glass for the engine, the turbo and the nitro; the car goes up on the lift and the wheels come out for the
   tyres), and the row under shows the parts you have for it: tap one and it is swapped in, in front of you. A part is
   on one car at a time: one with no spare in the bag comes off the car that has it. Fit the best does every slot at
   once. With no slot open the row is your cars: tap one to put it in the room, and to drive it. A dot on the Garage
   button: the bag has something rarer than what is fitted. */
const bagNum = $('#bagNum'), bagOpen = $('#bagOpen'), garageOpen = $('#garageOpen'), bagPick = $('#bagPick'), bagPickGo = $('#bagPickGo');
const bayView = $('#bayView'), tray = $('#tray'), trayList = $('#trayList'), slotRow = $('#slotRow'), fitBestBtn = $('#fitBest');
const slotBtns = {};
let bagPicked = null, baySlot = null, bagMade = false, bayOn = false, bagOn = false;   // bagOn: its window is open; bayOn: the garage is in view
const TICK = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.4l2.3 2.3 4.7-5.2"/></svg>';
const cashTimes = (x) => '×' + numText(x);
const listText = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);   // engine, turbo and tyres
// A tile: a thing's picture, how many (none: no corner), its name, and a line under it; ticked when it is in use. Bare
// (the bag's): the picture alone, no box, its tier's dot at its foot; its name is said, and shown in the bag's foot row.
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
  btn.setAttribute('aria-label', (o.name || it.name) + (it ? ', ' + tierName(it) : '') + (o.sub ? ', ' + o.sub.toLowerCase() : '') + (o.count > 1 ? ', ' + o.count + ' of them' : '') + (o.used ? ', ' + o.used : '') + '.');
  if (o.tap) btn.addEventListener('click', o.tap);
  li.append(btn);
  return li;
}
const usedBy = (it) => (it.slot === 'car' ? (dice.car === it.id ? 'the car you drive' : '') : fittedOn(it.id).includes(dice.car) ? 'fitted to your car' : '');
function showBag(landed) {          // landed: the things a roll has just put in (the Bag button jumps)
  const n = bagCount();
  bagNum.textContent = n ? n.toLocaleString('en-US') : '';
  bagOpen.setAttribute('aria-label', 'Bag' + (n ? ': ' + n + (n === 1 ? ' thing.' : ' things.') : ''));
  const better = betterParts().length > 0 || ownedCars().some((c) => c.n > carNow().n);
  $('#garageDot').hidden = !better;
  garageOpen.setAttribute('aria-label', better ? 'Garage. The bag has something rarer than what you drive.' : 'Garage');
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
  $('#bagPickWhat').textContent = tierName(it) + ' ' + DICE.slots[it.slot].toLowerCase() + ' · ' + oddsText(it.n) + ' · ' + effectText(it);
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
  // the garage's slots, each a tile to tap: what is fitted there
  for (const slot of PART_SLOTS) {
    const btn = make('button', 'cell'), pic = make('img', 'pic'), sub = make('span', 'cell-sub', DICE.slots[slot]), name = make('span', 'cell-name');
    btn.type = 'button';
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-controls', 'tray');
    pic.alt = ''; pic.width = pic.height = 56; pic.decoding = 'async';
    btn.append(pic, sub, name);
    btn.addEventListener('click', () => openSlot(baySlot === slot ? null : slot, true));
    slotRow.append(btn);
    slotBtns[slot] = { btn, pic, name };
  }
  fitBestBtn.addEventListener('click', fitBest);
  if (!(view && view.showroom)) { bayView.hidden = true; $('#bayPic').hidden = false; $('#bayNote').hidden = true; }   // no 3D: the car's picture stands there
  else view.showroom.onPick = (slot) => openSlot(slot, true);   // a tap on the car's engine cover, a wheel or its tail
  bayView.addEventListener('pointerdown', () => $('#bay').classList.add('is-turned'));
  bayView.addEventListener('keydown', (e) => {   // the arrow keys turn it
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d || !(view && view.showroom)) return;
    e.preventDefault();
    view.showroom.turn(d[0] * 0.3, d[1] * 0.2);
  });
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
  const c = carNow(), n = fitOf('nitro'), pace = diceSpeed();
  $('#bayName').textContent = c.name;
  $('#bayTier').textContent = c === DICE.starter ? 'Your first car' : tierName(c) + ' · ' + oddsText(c.n);
  tierOn($('#bayDot'), c);
  picOn($('#bayPic'), c);
  $('#bayPace').textContent = cashTimes(Math.round(pace * 100) / 100);
  $('#bayPay').textContent = cashTimes(c.pay);
  $('#bayNitro').textContent = n ? '+' + Math.round((n.gain - 1) * 100) + '%' : '-';
  if (n) $('#bayNitro').append(make('small', null, n.secs + ' s every ' + n.every + ' s'));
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
  const cars = ownedCars();
  $('#carList').replaceChildren(...cars.slice().reverse().map((it) => tileOf(it, { count: dice.found[it.id] || 0, sub: cashTimes(it.pay) + ' a lap', used: dice.car === it.id ? 'the car you drive' : '', pressed: dice.car === it.id, tap: () => { if (dice.car === it.id) blip(300, 0.05); else takeCar(it.id); } })));
}
function showTray() {               // the parts you have for the slot that is open: tap one to swap it in; first, the slot's stock (or nothing). None open: your cars
  tray.hidden = !baySlot;
  $('#carsBox').hidden = !!baySlot;
  if (!baySlot) return;
  const slot = baySlot, now = fitOf(slot), st = DICE.stock[slot], list = ownedParts(slot);
  $('#trayTitle').textContent = list.length ? DICE.slots[slot] + ': tap one to fit it' : DICE.slots[slot] + ': none in your bag yet';
  trayList.replaceChildren(
    tileOf(null, { name: st ? st.name : 'None', sub: st ? 'Stock' : 'Take it off', pic: slotPic(slot), none: !st, pressed: !now, used: now ? '' : 'fitted to your car', tap: () => swapPart(slot, null) }),
    ...list.map((it) => {
      const here = now === it, away = !here && spareOf(it.id) < 1 ? fittedOn(it.id)[0] : null;
      return tileOf(it, { count: dice.found[it.id], sub: away ? 'On ' + DICE_ITEM[away].name : 'Laps +' + numText((it.speed || it.gain - 1) * 100) + '%', pressed: here, used: here ? 'fitted to your car' : '', tap: () => swapPart(slot, here ? null : it.id) });
    }));
}
function openSlot(slot, tell) {     // the car opens up at a slot (none: it closes again)
  if (baySlot === slot) return;
  baySlot = slot;
  if (view && view.showroom && bayOn) view.showroom.service(slot);
  showGarage();
  if (tell) { blip(slot ? 620 : 480, 0.05); live.textContent = slot ? DICE.slots[slot] + ': ' + (ownedParts(slot).length ? 'tap a part to fit it.' : 'none in your bag yet.') : 'The car is closed up again.'; }
}
// Fit a part to the car you drive (none: back to stock), in front of you where the garage is open, and everywhere it shows.
function swapPart(slot, id) {
  const was = fitOf(slot);
  if ((was ? was.id : null) === id) return;
  fitPart(slot, id);
  const it = id && DICE_ITEM[id];
  if (view && view.showroom && bayOn) view.showroom.swap(slot, it ? it.model : DICE.stock[slot] ? DICE.stock[slot].model : null);
  wearDice();
  tone(it ? 700 : 420, 0.06, 0.04);
  setTimeout(() => tone(it ? 1050 : 320, 0.1, 0.035), 110);
  live.textContent = it ? it.name + ' fitted to your ' + carNow().name + ': ' + effectText(it).toLowerCase() + '.' : was.name + ' is off your ' + carNow().name + ', back in the bag.';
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
  live.textContent = 'You drive the ' + carNow().name + ' now: a lap pays ' + cashTimes(carNow().pay) + '.';
}
