/* ---------- the dice (DICE): the rolls that come by themselves, what they give, and their window beside the planet ----------
   A roll comes every DICE.every seconds while the first screen's show runs (with Auto roll off, at a tap on the die in
   the window, as often). It spins for DICE.spin s, then lands: it is counted and kept, and if it is rarer than what your
   car has for that slot, your car takes it (a car: its colour and what a lap pays; an engine or tyres: its pace; a
   nitro). It all shows on the roller under the top bar: as it spins, the pictures of everything there is run through,
   slower and slower, then it lands on the picture of what it rolled, with its name, tier and odds (from Epic up with its
   aura). What goes on your car says so over the car for a moment. From 1 in DICE.big it is shown big over everything,
   and the next roll waits till that has gone. The window shows the last roll, your luck, what is on your car, the lucky
   rolls to buy, and every roll there is. */
const diceOpen = $('#diceOpen'), rollNowBtn = $('#rollNow'), rollPop = $('#rollPop'), rollPopText = $('#rollPopText');
const reveal = $('#reveal'), allBtn = $('#allBtn'), allRowsEl = $('#allRows'), diceAutoBtn = $('#diceAuto');
const rollerName = $('#rollerName'), rollerTier = $('#rollerTier'), rollerOdds = $('#rollerOdds'), rollerDot = $('#rollerDot'), rollerPic = $('#rollerPic');
const dieBtns = [rollNowBtn];        // the die in the window, to tap for a roll
// reel: ms the first picture stays as it spins, each next one `grow` times longer, none after `stop` ms before it
// lands; show: seconds what goes on your car stays over it (a rare one, rare); reveal: seconds a roll shown big stays,
// from Epic up (DICE.tiers); notes: the chime as it lands, a note more for each tier up; pips: the window's die's face
// for each tier
const ROLL = {
  reel: 45, grow: 1.16, stop: 90, show: 1.8, rare: 3, reveal: [3.2, 4.2, 5.2], notes: [523, 659, 784, 988, 1175, 1568],
  pips: [[3], [0, 6], [0, 3, 6], [0, 1, 5, 6], [0, 1, 3, 5, 6], [0, 1, 2, 4, 5, 6]]
};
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
// A roll's picture on an img: the thing (DICE_PIC), in its tier's light; from Epic up (DICE.tiers) an aura round it.
function picOn(img, it, found = true) {
  img.src = DICE_PIC[it.id];
  tierOn(img, it);
  img.classList.toggle('is-shiny', found && tierOf(it.n) >= 3);
}
function dieFace(btn, t) {         // t: the tier, shown as that many pips and one
  const on = ROLL.pips[clamp(t, 0, ROLL.pips.length - 1)];
  btn.querySelectorAll('.die circle').forEach((c, i) => { c.style.display = on.includes(i) ? '' : 'none'; });
}
// The roller: the picture of a thing (none: the plain die), its name, and under it its tier and odds.
function rollerSay(tier, odds, name, it) {
  if (it) picOn(rollerPic, it);
  else { rollerPic.src = DICE_ART[0]; rollerPic.classList.remove('is-shiny', 'is-mythic'); }
  rollerTier.textContent = tier;
  rollerOdds.textContent = odds;
  rollerName.replaceChildren(make('span', null, name));
  tierOn(rollerDot, it);
}
function canRoll() { return !!view && !roadless && !building && !racing && !drawingOn && !document.hidden; }

function rowPic() {                // a row's picture, the size of the shop's
  const pic = make('img', 'part pic');
  pic.alt = ''; pic.width = pic.height = 44; pic.decoding = 'async';
  return pic;
}
function rowOdds(odds, it) {       // a row's odds, after a dot in the colour of its tier
  const dot = make('i', 'tier-dot');
  tierOn(dot, it);
  odds.replaceChildren(dot, oddsText(it.n));
}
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
    const li = make('li'), pic = rowPic(), who = make('div', 'who'), name = make('strong'), what = make('span'), odds = make('span', 'time');
    who.append(name, what);
    li.append(pic, who, odds);
    $('#wornRows').append(li);
    wornRows[slot] = { li, pic, name, what, odds };
  }
  DICE.items.slice().sort((a, b) => a.n - b.n).forEach((it) => {   // every roll there is, the commonest first
    const li = make('li'), pic = rowPic(), who = make('div', 'who'), name = make('strong'), count = make('span', 'badge'), what = make('span'), odds = make('span', 'time');
    rowOdds(odds, it);
    who.append(name, what);
    li.append(pic, who, odds);
    allRowsEl.append(li);
    allRows[it.id] = { li, pic, name, count, what };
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
  const best = RAREST.find((it) => dice.found[it.id]);   // till the first roll: your rarest, or the die and what it does
  if (best) { rollerSay('Your rarest', oddsText(best.n), best.name, best); diceOpen.setAttribute('aria-label', 'Dice. Your rarest: ' + best.name + ', ' + oddsText(best.n) + '.'); }
  else rollerSay('Rolls by itself', '', 'Dice', null);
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
    picOn(row.pic, it, !!n);           // not rolled yet: only its shadow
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
    picOn(row.pic, it || RAREST.findLast((x) => x.slot === slot), !!it);   // nothing yet: the shadow of the commonest
    row.li.classList.toggle('is-unfound', !it);
    row.name.textContent = it ? it.name : 'Nothing yet';
    row.what.textContent = DICE.slots[slot] + (it ? ' · ' + effectText(it) : '');
    if (it) rowOdds(row.odds, it); else row.odds.replaceChildren();
  }
}
// Your car as the dice have made it: the colour of the car they gave you (unless you have picked a paint since) and its
// tier's finish, its pace and nitro, what a lap pays.
function wearDice() {
  if (view) {
    const c = wornOf('car'), own = c && store.get('paintOn', null) === c.id;
    view.setFinish(c ? Object.assign({ hex: own ? null : c.hex }, DICE.finish[tierOf(c.n)]) : null);
    view.tune(tuneOf());
    $('#setPaintNote').textContent = c && !own ? 'Rotary coupe, in your ' + c.name.toLowerCase() + "'s colour." : 'Rotary coupe.';   // the settings say whose colour it wears
  }
  showMoney();
  showWorn();
}

// The ring round the die fills to its next roll (with Auto roll off: to when a tap can roll again).
function ringFill() {
  const ms = Math.max(0, rollReady - performance.now());
  for (const b of dieBtns) {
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
  for (const btn of [...dieBtns, diceOpen]) btn.classList.add('is-rolling');
  for (const btn of dieBtns) btn.classList.remove('is-filling');
  diceOpen.classList.remove('is-landed');
  const calm = reduceMotion.matches;
  // a bought one, or every DICE.lucky-th, says so; the name is not known yet (as in the window); with reduced motion no
  // pictures run by: the die stands there
  rollerSay(lucky || b >= 0 ? 'Lucky roll' : 'Rolling', luck > 1 ? 'Luck ×' + luck : '', '?????', null);
  // the pictures run by, slower and slower (and the window's die with them), each dropping in with a tick
  clearTimeout(flickTimer);
  const end = performance.now() + DICE.spin * 1000 - ROLL.stop;
  let gap = ROLL.reel, was = -1;
  const flick = () => {
    let i = Math.floor(Math.random() * (DICE.items.length - 1));
    if (i >= was) i++;               // never the same picture twice running
    was = i;
    rollerPic.src = DICE_PIC[DICE.items[i].id];
    diceOpen.style.setProperty('--reel', Math.round(Math.min(gap, 160)) + 'ms');
    rollerPic.style.animation = 'none'; void rollerPic.offsetWidth; rollerPic.style.animation = '';   // it drops in again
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
  // on the roller: its picture pops in (from Epic up with its aura), its name, and under it the tier and odds
  const show = t >= 2 ? ROLL.rare : ROLL.show;
  for (const btn of [...dieBtns, diceOpen]) btn.classList.remove('is-rolling');
  for (const btn of dieBtns) dieFace(btn, t);
  rollerSay(tierName(it) + (isNew ? ' · New' : ''), oddsText(it.n), it.name, it);   // (the name says what it is for; the window says the slot)
  void diceOpen.offsetWidth;
  diceOpen.classList.add('is-landed');   // it stays till the next roll
  diceOpen.setAttribute('aria-label', 'Dice. Last roll: ' + it.name + ', ' + oddsText(it.n) + '.');
  // over your car, when it goes on it (the AI's tag gives it room)
  clearTimeout(popTimer);
  rollPop.classList.remove('is-landed');
  if (better) {
    rollPopText.replaceChildren(it.name + ' ', make('b', null, 'on your car'));
    tierOn(rollPop, it);
    picOn($('#rollPopPic'), it);
    view.rollTag(true);
    rollPop.style.setProperty('--roll-show', show + 's');
    void rollPop.offsetWidth;
    rollPop.classList.add('is-landed');
    popTimer = setTimeout(() => { rollPop.classList.remove('is-landed'); view.rollTag(false); }, show * 1000);   // gone (with reduced motion it does not fade by itself)
  } else view.rollTag(false);
  // in the window
  const roll = $('#roll');
  $('#rollName').textContent = it.name;
  picOn($('#rollPic'), it);
  $('#rollPic').hidden = false;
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
  picOn($('#revealPic'), it);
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
