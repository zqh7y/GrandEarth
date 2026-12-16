/* ---------- the dice (DICE): the die that rolls by itself, what it rolls, and its window beside the planet ----------
   The die rolls every DICE.every seconds while the first screen's show runs (with Auto roll off, at a tap on the die in
   its window, as often). A roll spins for DICE.spin s (names flick by over your car, the die tumbles), then lands: it is
   counted and kept, and if it is rarer than what your car has for that slot, your car takes it (its finish and what a
   lap pays, its pace, its nitro). It all shows on the roller under the top bar: the die tumbles as the names run by,
   slower and slower, then lands with the face of how rare (one pip for common, six for mythic) and the roll's tier,
   odds and name, lit in the tier's colour. What goes on your car says so over the car for a moment. From 1 in DICE.big
   it is shown big over everything, and the die waits till that has gone. The window shows the last roll, your luck,
   what is on your car, the lucky rolls to buy, and every roll there is. */
const diceOpen = $('#diceOpen'), rollNowBtn = $('#rollNow'), rollPop = $('#rollPop'), rollPopText = $('#rollPopText');
const reveal = $('#reveal'), allBtn = $('#allBtn'), allRowsEl = $('#allRows'), diceAutoBtn = $('#diceAuto');
const cube = $('#cube'), rollerName = $('#rollerName'), rollerTier = $('#rollerTier'), rollerOdds = $('#rollerOdds'), rollerDot = $('#rollerDot');
const dieBtns = [rollNowBtn];        // the flat die in the window (the roller has the cube)
// reel: ms the first name stays as it spins, each next one `grow` times longer, none after `stop` ms before it lands;
// show: seconds a roll's light stays, and what goes on your car stays over it (a rare one, rare); reveal: seconds a roll
// shown big stays, from Epic up (DICE.tiers); notes: the chime as it lands, a note more for each tier up; pips: the flat
// die's face for each tier; face: the cube's turn (x, y) that brings 1 to 6 pips to the front; tilt: how it leans, to
// read as a block; turns: whole turns (x, y) it tumbles through in a roll
const ROLL = {
  reel: 45, grow: 1.16, stop: 90, show: 1.8, rare: 3, reveal: [3.2, 4.2, 5.2], notes: [523, 659, 784, 988, 1175, 1568],
  pips: [[3], [0, 6], [0, 3, 6], [0, 1, 5, 6], [0, 1, 3, 5, 6], [0, 1, 2, 4, 5, 6]],
  grid: [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]],
  face: [[0, 0], [0, -90], [-90, 0], [90, 0], [0, 90], [0, 180]], tilt: [-16, 22], turns: [2, 3]
};
let cubeX = 0, cubeY = 0, glowTimer = 0;
const packRows = [], wornRows = {}, allRows = {};
let rollState = 'idle', rollReady = 0, revealUntil = 0, lastRoll = null, flickTimer = 0, popTimer = 0, revealTimer = 0, packShortTimer = 0, packShortI = -1;

const oddsText = (n) => '1 in ' + n.toLocaleString('en-US');
const tierName = (it) => DICE.tiers[tierOf(it.n)].name;
const numText = (x) => String(+x.toFixed(1));
function effectText(it) {
  if (it.slot === 'car') return numText(it.pay) + '× money a lap';
  if (it.slot === 'nitro') return '+' + Math.round((it.gain - 1) * 100) + '% pace for ' + it.secs + ' s, every ' + it.every + ' s';
  return 'Laps ' + Math.round(it.speed * 100) + '% quicker';
}
function tierOn(el, it) {          // an element's dot (and light) in the colour of the thing's tier
  const t = it ? tierOf(it.n) : 0;
  el.style.setProperty('--tier', 'var(--tier-' + t + ')');
  el.classList.toggle('is-mythic', t === DICE.tiers.length - 1);
}
function dieFace(btn, t) {         // t: the tier, shown as that many pips and one
  const on = ROLL.pips[clamp(t, 0, ROLL.pips.length - 1)];
  btn.querySelectorAll('.die circle').forEach((c, i) => { c.style.display = on.includes(i) ? '' : 'none'; });
}
// The cube's six faces, one to six pips (on the face's 3×3 grid).
function makeCube() {
  ROLL.grid.forEach((on) => {
    const face = make('i');
    for (const k of on) { const pip = make('b'); pip.style.gridArea = (Math.floor(k / 3) + 1) + ' / ' + (k % 3 + 1); face.append(pip); }
    cube.append(face);
  });
}
// Turns the face with v pips to the front: on from where it is, through `spin` whole turns (none: straight there).
function cubeTo(v, spin) {
  const [fx, fy] = ROLL.face[v - 1], [tx, ty] = ROLL.tilt;
  const on = (cur, f) => f + 360 * Math.ceil((cur - f) / 360);   // the next angle from here that ends on that face
  if (spin) {                       // from the same place, in small numbers: what it shows does not change
    cubeX %= 360; cubeY %= 360;
    cube.style.transition = 'none';
    cube.style.transform = 'rotateX(' + tx + 'deg) rotateY(' + ty + 'deg) rotateX(' + cubeX + 'deg) rotateY(' + cubeY + 'deg)';
    void cube.offsetWidth;
    cube.style.transition = '';
  }
  cubeX = on(cubeX, fx) + (spin ? 360 * ROLL.turns[0] : 0);
  cubeY = on(cubeY, fy) + (spin ? 360 * ROLL.turns[1] : 0);
  cube.style.transform = 'rotateX(' + tx + 'deg) rotateY(' + ty + 'deg) rotateX(' + cubeX + 'deg) rotateY(' + cubeY + 'deg)';
}
// The roller's words: the tier (and slot) over the name, the odds at the right.
function rollerSay(tier, odds, name, it) {
  rollerTier.textContent = tier;
  rollerOdds.textContent = odds;
  rollerName.replaceChildren(make('span', null, name));
  tierOn(rollerDot, it);
}
function canRoll() { return !!view && !roadless && !building && !racing && !drawingOn && !document.hidden; }

function makeDice() {
  DICE.packs.forEach((p, i) => {   // the lucky rolls to buy: a die's picture, how lucky and how many, the price
    const li = make('li'), art = make('img', 'part'), who = make('div', 'who'), name = make('strong', null, '×' + p.luck + ' luck');
    const left = make('span', 'badge'), note = make('span', null, packNote(p)), btn = make('button', 'chip-btn is-text');
    art.src = DICE_ART[i]; art.alt = ''; art.width = art.height = 44; art.decoding = 'async';
    note.id = 'packNote-' + i;
    btn.type = 'button';
    btn.setAttribute('aria-describedby', note.id);
    btn.addEventListener('click', () => buyPack(i));
    name.append(left);
    who.append(name, note);
    li.append(art, who, btn);
    $('#packRows').append(li);
    packRows.push({ left, note, btn });
  });
  for (const slot in DICE.slots) {  // on your car: the rarest rolled for each slot
    const li = make('li'), dot = make('i', 'tier-dot'), who = make('div', 'who'), name = make('strong'), what = make('span'), odds = make('span', 'time');
    who.append(name, what);
    li.append(dot, who, odds);
    $('#wornRows').append(li);
    wornRows[slot] = { li, dot, name, what, odds };
  }
  DICE.items.slice().sort((a, b) => a.n - b.n).forEach((it) => {   // every roll there is, the commonest first
    const li = make('li'), dot = make('i', 'tier-dot'), who = make('div', 'who'), name = make('strong'), count = make('span', 'badge'), what = make('span'), odds = make('span', 'time', oddsText(it.n));
    tierOn(dot, it);
    who.append(name, what);
    li.append(dot, who, odds);
    allRowsEl.append(li);
    allRows[it.id] = { li, name, count, what };
  });
  allBtn.addEventListener('click', () => {
    const open = allRowsEl.hidden;
    allRowsEl.hidden = !open;
    allBtn.setAttribute('aria-expanded', String(open));
    blip(open ? 620 : 480, 0.05);
  });
  diceAutoBtn.addEventListener('click', () => {
    dice.auto = !dice.auto;
    keepDice();
    showDice();
    ringFill();
    blip(600, 0.06);
  });
  rollNowBtn.addEventListener('click', () => {
    if (!startRoll(true)) blip(300, 0.05);   // still spinning, or not ready yet
  });
  showDice();
  showWorn();
  makeCube();
  diceOpen.style.setProperty('--tumble', DICE.spin + 's');
  const best = RAREST.find((it) => dice.found[it.id]);   // till the first roll: your rarest, or what the die does
  if (best) { rollerSay('Your rarest', oddsText(best.n), best.name, best); cubeTo(tierOf(best.n) + 1, 0); diceOpen.setAttribute('aria-label', 'Dice. Your rarest: ' + best.name + ', ' + oddsText(best.n) + '.'); }
  else { rollerSay('Rolls by itself', '', 'Dice', null); cubeTo(1, 0); }
  dieFace(rollNowBtn, 0);
  rollReady = performance.now() + DICE.every * 1000;   // the first roll, once the ring has filled
  ringFill();
}
const packNote = (p) => p.rolls + ' rolls at ' + p.luck + ' times the luck.';

// Everything the window shows that money, luck or a roll changes.
function showDice() {
  if (!packRows.length) return;
  $('#diceSum').textContent = formatCash(money);
  const b = packNow(), luck = luckNow(), left = dice.packs.reduce((s, n) => s + n, 0), best = RAREST.find((it) => dice.found[it.id]);
  const toLucky = DICE.lucky - (dice.rolls % DICE.lucky);
  const luckEl = $('#diceLuck');
  luckEl.textContent = '×' + luck;
  luckEl.append(make('small', null, left ? left + (left === 1 ? ' lucky roll left' : ' lucky rolls left') : toLucky === 1 ? 'Lucky roll next' : 'Lucky in ' + toLucky));
  const bestEl = $('#diceBest');
  bestEl.textContent = best ? oddsText(best.n) : '-';
  if (best) bestEl.append(make('small', null, best.name));
  diceAutoBtn.textContent = dice.auto ? 'On' : 'Off';
  diceAutoBtn.setAttribute('aria-pressed', String(dice.auto));
  diceAutoBtn.setAttribute('aria-label', 'Auto roll is ' + (dice.auto ? 'on' : 'off') + '. Turn it ' + (dice.auto ? 'off' : 'on'));
  $('#diceAutoNote').textContent = (dice.auto ? 'A roll every ' + DICE.every + ' s.' : 'Tap the die to roll.') + ' Every ' + DICE.lucky + 'th is lucky. ' + dice.rolls.toLocaleString('en-US') + (dice.rolls === 1 ? ' roll' : ' rolls') + ' so far.';
  DICE.packs.forEach((p, i) => {
    const row = packRows[i], short = money < p.cost;
    row.left.textContent = dice.packs[i] ? dice.packs[i] + ' left' : '';
    row.left.hidden = !dice.packs[i];
    row.btn.textContent = formatCash(p.cost);
    if (short) row.btn.setAttribute('aria-disabled', 'true'); else row.btn.removeAttribute('aria-disabled');
    row.btn.setAttribute('aria-label', p.rolls + ' rolls at ' + p.luck + ' times the luck, for ' + formatCash(p.cost) + (short ? ': you need ' + formatCash(p.cost - money) + ' more.' : '.') + (dice.packs[i] ? ' You have ' + dice.packs[i] + ' left.' : '') + (i === b ? ' The next roll uses one.' : ''));
  });
  let found = 0;
  for (const it of DICE.items) {
    const row = allRows[it.id], n = dice.found[it.id] || 0;
    if (n) found++;
    row.li.classList.toggle('is-unfound', !n);
    row.name.textContent = n ? it.name : '?????';
    row.count.textContent = '×' + n;
    if (n) row.name.append(row.count);
    row.what.textContent = DICE.slots[it.slot] + (n ? ' · ' + effectText(it) : '');
  }
  allBtn.textContent = 'All rolls ' + found + '/' + DICE.items.length;
}
function showWorn() {              // what is on your car, slot by slot
  for (const slot in DICE.slots) {
    const it = wornOf(slot), row = wornRows[slot];
    tierOn(row.dot, it);
    row.li.classList.toggle('is-unfound', !it);
    row.name.textContent = it ? it.name : 'Nothing yet';
    row.what.textContent = DICE.slots[slot] + (it ? ' · ' + effectText(it) : '');
    row.odds.textContent = it ? oddsText(it.n) : '';
  }
}
// Your car as the dice have made it: its finish, its pace and nitro, what a lap pays.
function wearDice() {
  if (view) { const c = wornOf('car'); view.setFinish(c ? c.id : 'stock'); view.tune(tuneOf()); }
  showMoney();
  showWorn();
}

// The ring round the die fills to its next roll (with Auto roll off: to when a tap can roll again).
function ringFill() {
  const ms = Math.max(0, rollReady - performance.now());
  for (const b of [...dieBtns, diceOpen]) {
    b.classList.remove('is-filling');
    b.style.setProperty('--roll-for', ms + 'ms');
    void b.offsetWidth;
    b.classList.add('is-filling');
  }
}
function startRoll(tapped) {
  if (rollState !== 'idle' || !canRoll() || performance.now() < Math.max(rollReady, revealUntil)) return false;
  rollState = 'spin';
  const b = packNow(), lucky = luckyNext(), luck = luckNow();
  if (b >= 0) dice.packs[b]--;
  let it = RAREST[RAREST.length - 1];
  for (const x of RAREST) if (Math.random() * x.n < luck) { it = x; break; }   // the rarest that comes up, else the commonest
  for (const btn of [...dieBtns, diceOpen]) { btn.classList.add('is-rolling'); btn.classList.remove('is-filling'); }
  diceOpen.classList.remove('is-landed');
  tierOn(diceOpen, null);           // no tier's colour till it lands
  const calm = reduceMotion.matches;
  // a bought one, or every DICE.lucky-th, says so; with reduced motion no names run by, and the name says it rolls
  rollerSay(lucky || b >= 0 ? 'Lucky roll' : calm ? 'Dice' : 'Rolling', luck > 1 ? 'Luck ×' + luck : '', calm ? 'Rolling' : '', null);
  cubeTo(tierOf(it.n) + 1, !calm);  // it tumbles, and comes to rest on the face of how rare
  // the names run by, slower and slower (and the window's die with them), each with a tick
  clearTimeout(flickTimer);
  const end = performance.now() + DICE.spin * 1000 - ROLL.stop;
  let gap = ROLL.reel;
  const flick = () => {
    const x = DICE.items[Math.floor(Math.random() * DICE.items.length)];
    diceOpen.style.setProperty('--reel', Math.round(Math.min(gap, 160)) + 'ms');
    rollerName.replaceChildren(make('span', null, x.name));
    for (const btn of dieBtns) dieFace(btn, Math.floor(Math.random() * ROLL.pips.length));
    tone(900 - Math.min(gap, 300), 0.02, 0.012);
    gap *= ROLL.grow;
    if (performance.now() + gap < end) flickTimer = setTimeout(flick, gap);
  };
  if (!calm) flick();
  setTimeout(() => land(it, luck, lucky, tapped), DICE.spin * 1000);
  if (tapped) wakeAudio();
  return true;
}
function land(it, luck, lucky, tapped) {
  clearTimeout(flickTimer);
  const was = wornOf(it.slot), isNew = !dice.found[it.id], better = !was || it.n > was.n, t = tierOf(it.n);
  dice.found[it.id] = (dice.found[it.id] || 0) + 1;
  dice.rolls++;
  keepDice();
  lastRoll = { id: it.id, luck, lucky, isNew, better };
  if (better) wearDice();
  // on the roller: the die on its face, the tier and odds over the name, lit in the tier's colour
  const show = t >= 2 ? ROLL.rare : ROLL.show;
  for (const btn of [...dieBtns, diceOpen]) btn.classList.remove('is-rolling');
  for (const btn of dieBtns) dieFace(btn, t);
  cubeTo(t + 1, false);
  rollerSay(tierName(it) + (isNew ? ' · New' : ''), oddsText(it.n), it.name, it);   // (the name says what it is for; the window says the slot)
  tierOn(diceOpen, it);
  diceOpen.style.setProperty('--roll-show', show + 's');
  void diceOpen.offsetWidth;
  diceOpen.classList.add('is-landed');
  clearTimeout(glowTimer);
  glowTimer = setTimeout(() => diceOpen.classList.remove('is-landed'), show * 1000);   // its light gone (with reduced motion it stands till then)
  diceOpen.setAttribute('aria-label', 'Dice. Last roll: ' + it.name + ', ' + oddsText(it.n) + '.');
  // over your car, when it goes on it (the AI's tag gives it room)
  clearTimeout(popTimer);
  rollPop.classList.remove('is-landed');
  if (better) {
    rollPopText.replaceChildren(it.name + ' ', make('b', null, 'on your car'));
    tierOn(rollPop, it);
    view.rollTag(true);
    rollPop.style.setProperty('--roll-show', show + 's');
    void rollPop.offsetWidth;
    rollPop.classList.add('is-landed');
    popTimer = setTimeout(() => { rollPop.classList.remove('is-landed'); view.rollTag(false); }, show * 1000);   // gone (with reduced motion it does not fade by itself)
  } else view.rollTag(false);
  // in the window
  const roll = $('#roll');
  $('#rollName').textContent = it.name;
  $('#rollOdds').textContent = oddsText(it.n) + (luck > 1 ? ' · luck ×' + luck : '');
  $('#rollTier').textContent = tierName(it) + ' · ' + DICE.slots[it.slot] + (isNew ? ' · New' : '');
  tierOn($('#rollDot'), it);
  roll.classList.remove('is-landed'); void roll.offsetWidth; roll.classList.add('is-landed');
  showDice();
  tone(ROLL.notes[t], 0.09, 0.03);
  // said aloud for a roll you tapped, and for Rare and up; the rolls that come by themselves every 3 s stay quiet
  if (tapped || t >= 2) live.textContent = 'Rolled ' + it.name + ', ' + oddsText(it.n) + ', ' + tierName(it).toLowerCase() + '.' + (better ? ' Your car has it on now: ' + effectText(it).toLowerCase() + '.' : '');
  if (it.n >= DICE.big) bigShow(it);
  rollState = 'idle';
  rollReady = performance.now() + (DICE.every - DICE.spin) * 1000;
  ringFill();
}
// A rare roll, big over everything, in its tier's light, with a rising chime: the rarer, the longer.
function bigShow(it) {
  const t = tierOf(it.n), secs = ROLL.reveal[clamp(t - 3, 0, ROLL.reveal.length - 1)];
  $('#revealTier').textContent = tierName(it) + ' · ' + DICE.slots[it.slot];
  $('#revealName').textContent = it.name;
  $('#revealOdds').textContent = oddsText(it.n);
  tierOn(reveal, it);
  reveal.style.setProperty('--reveal', secs + 's');
  reveal.hidden = true; void reveal.offsetWidth; reveal.hidden = false;
  revealUntil = performance.now() + secs * 1000;
  clearTimeout(revealTimer);
  revealTimer = setTimeout(() => { reveal.hidden = true; }, secs * 1000);
  ROLL.notes.slice(0, t + 1).forEach((f, i) => setTimeout(() => tone(f, 0.18, 0.04), 120 * i));
}
function onNitro(secs) {           // the view: a burst of the dice's nitro has started
  tone(180, secs * 0.4, 0.025);
  setTimeout(() => tone(360, 0.12, 0.02), 90);
}
function buyPack(i) {
  const p = DICE.packs[i], row = packRows[i];
  if (money < p.cost) {            // short of it: the pack's line says how much is missing, for a moment
    const need = formatCash(p.cost - money);
    packShort();
    row.note.style.minHeight = row.note.offsetHeight + 'px';
    row.note.textContent = 'You need ' + need + ' more.';
    row.note.classList.add('is-short');
    packShortI = i;
    packShortTimer = setTimeout(packShort, 1800);
    live.textContent = 'You need ' + need + ' more for these lucky rolls.';
    blip(300, 0.08);
    return;
  }
  money -= p.cost;
  dice.packs[i] += p.rolls;
  store.set('money', money);
  keepDice();
  showMoney();
  live.textContent = p.rolls + ' rolls at ' + p.luck + ' times the luck. The luckiest you have go first.';
  blip(660, 0.07);
  setTimeout(() => tone(1175, 0.12, 0.05), 90);
}
function packShort() {
  clearTimeout(packShortTimer);
  if (packShortI < 0) return;
  const note = packRows[packShortI].note;
  note.textContent = packNote(DICE.packs[packShortI]);
  note.classList.remove('is-short');
  note.style.minHeight = '';
  packShortI = -1;
}
// Another tab rolled or bought: take what it kept.
addEventListener('storage', (e) => {
  if (e.key !== 'pebblegp.dice') return;
  keptDice(dice);
  wearDice();
});
