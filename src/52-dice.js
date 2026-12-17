/* ---------- the dice (DICE): the rolls that come by themselves, what they give, and their window beside the planet ----------
   A roll comes every DICE.every seconds (sooner with the shop's faster rolls: rollEvery) while the first screen's show
   runs (with Auto roll off, at a tap on the die in the window, as often). It spins for DICE.spin s (less, if rolls come
   sooner: rollSpin), then lands on as many things as the shop's more rolls give (rollsAtOnce): each goes into your bag,
   counted. It all shows on the roller under the top bar, a reel for each thing, side by side and all one size: as they
   spin, the pictures of everything there is run through with their chances, slower and slower; then they land one
   after another, the commonest first and the rarest last, each on the picture of what it rolled (NEW on its corner the
   first time; how many you have is the bag's to say), and under it, small, its name, what it is and its chance in per
   cent (pctText): a compact row that keeps out of the planet's way. A new one from Rare up lands in its tier's light; one you had already lands plainly. The
   first time a thing from 1 in DICE.show comes, it is shown big over everything, in 3D, to turn with a finger (a
   repeat never is); the next roll waits till that has gone. Nothing goes on your car by itself: that is the garage's.
   The window, in four parts each under its name: the last roll (and the die), your rolls (luck, how many, the rarest;
   Auto roll), the lucky rolls to buy, and the collection: every roll there is by its tier, found or still a shadow. */
const diceOpen = $('#diceOpen'), rollNowBtn = $('#rollNow'), reels = $('#reels'), rollerSayEl = $('#rollerSay'), reelTpl = $('#reelTpl');
const reveal = $('#reveal'), revealView = $('#revealView'), dexEl = $('#dex'), diceAutoBtn = $('#diceAuto');
const dieBtns = [rollNowBtn];        // the die in the window, to tap for a roll
// reel: ms the first picture stays as it spins, each next one `grow` times longer, none after `stop` ms before it
// lands; gap: seconds from one reel landing to the next, at most; reveal: seconds a roll shown big stays, from Rare up
// (DICE.tiers), and `hold` more once a finger that turned it lets go; notes: the chime as it lands, a note more for
// each tier up; pips: the window's die's face for each tier
const ROLL = {
  reel: 45, grow: 1.16, stop: 90, gap: 0.16, reveal: [3.4, 4, 5, 6], hold: 1.6, notes: [523, 659, 784, 988, 1175, 1568],
  pips: [[3], [0, 6], [0, 3, 6], [0, 1, 5, 6], [0, 1, 3, 5, 6], [0, 1, 2, 4, 5, 6]]
};
const packRows = [], dexCells = {}, dexTiers = [];
let rollState = 'idle', rollReady = 0, revealUntil = 0, lastRoll = null, flickTimer = 0, revealTimer = 0, packShortTimer = 0, packShortI = -1;
let reelCells = [], landTimers = [];

const oddsText = (n) => '1 in ' + n.toLocaleString('en-US');
const pctText = (n) => (100 / n).toLocaleString('en-US', { maximumSignificantDigits: 2 }) + '%';   // the same odds as a chance: 1 in 12 is 8.3%, 1 in 1,000,000 is 0.0001%
const chanceSay = (n) => pctText(n) + ' chance (' + oddsText(n) + ')';   // said aloud: the per cent first, 1 in n after it
const tierName = (it) => DICE.tiers[tierOf(it.n)].name;
const numText = (x) => String(+x.toFixed(1));
function effectText(it) {
  if (it.slot === 'car') return numText(it.pay) + '× money a lap';
  if (it.slot === 'nitro') return '+' + Math.round((it.gain - 1) * 100) + '% pace for ' + it.secs + ' s, every ' + it.every + ' s';
  return 'Laps ' + numText(it.speed * 100) + '% quicker';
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
// The roller's reels: as many as a roll gives things (one, till the shop's more rolls).
function setReels(n) {
  if (reelCells.length !== n) {
    reelCells = [];
    reels.replaceChildren();
    for (let i = 0; i < n; i++) {
      const el = reelTpl.content.firstElementChild.cloneNode(true);
      reels.append(el);
      reelCells.push({ el, pic: $('.roller-pic', el), name: $('.reel-name', el), what: $('.reel-what', el), odds: $('.reel-odds', el), dot: $('.tier-dot', el), badge: $('.count-badge', el) });
    }
    diceOpen.dataset.n = n;
  }
  for (const c of reelCells) { c.el.classList.remove('is-rolling', 'is-landed', 'is-rare', 'is-epic'); c.badge.textContent = ''; }
  return reelCells;
}
// A reel: the picture of a thing (none: the plain die), its name, and under it what it is and its odds.
function reelSay(c, what, odds, name, it, shiny = true) {   // shiny: its aura from Epic up (not on one you had already)
  if (it) picOn(c.pic, it, shiny);
  else { c.pic.src = DICE_ART[0]; c.pic.classList.remove('is-shiny', 'is-mythic'); }
  c.what.textContent = what;
  c.odds.textContent = odds;
  c.name.replaceChildren(make('span', null, name));
  tierOn(c.dot, it);
  tierOn(c.el, it);
}
const reelWhat = (it) => DICE.slots[it.slot];   // what it is (its tier: the dot's colour; new: the corner of its picture says so)
function canRoll() { return !!view && !roadless && !building && !racing && !drawingOn && !document.hidden; }

function rowPic() {                // a row's picture, the size of the shop's
  const pic = make('img', 'part pic');
  pic.alt = ''; pic.width = pic.height = 44; pic.decoding = 'async';
  return pic;
}
function makeDice() {
  $('#luckHow').textContent = 'Every ' + DICE.lucky + 'th roll is lucky: rarer cars and parts come up more often.';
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
  // the collection: every car and part there is, by its tier (the commonest first), each with its chance
  DICE.tiers.forEach((tier, t) => {
    const items = DICE.items.filter((it) => tierOf(it.n) === t).sort((a, b) => a.n - b.n);
    if (!items.length) return;
    const sec = make('section', 'dex-tier'), head = make('p', 'eyebrow dex-head'), dot = make('i', 'tier-dot'), count = make('b');
    head.id = 'dexT-' + t;
    dot.setAttribute('aria-hidden', 'true');
    tierOn(dot, items[0]);
    head.append(dot, make('span', null, tier.name), count, make('span', 'dex-range', pctText(items[0].n) + (items.length > 1 ? ' to ' + pctText(items[items.length - 1].n) : '')));
    const grid = make('ul', 'bag-grid');
    grid.setAttribute('aria-labelledby', head.id);
    for (const it of items) {
      const li = make('li', 'cell is-bare dex-cell'), pic = make('img', 'pic'), name = make('span', 'cell-name'), sub = make('span', 'cell-sub', pctText(it.n));
      pic.alt = ''; pic.width = pic.height = 48; pic.decoding = 'async';
      li.append(pic, name, sub);
      grid.append(li);
      dexCells[it.id] = { li, pic, name };
    }
    sec.append(head, grid);
    dexEl.append(sec);
    dexTiers.push({ items, count });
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
  revealTurn();
  showDice();
  const best = RAREST.find((it) => dice.found[it.id]), c = setReels(1)[0];   // till the first roll: your rarest, or the die and what it does
  if (best) { reelSay(c, 'Your rarest', pctText(best.n), best.name, best); diceOpen.setAttribute('aria-label', 'Dice. Your rarest: ' + best.name + ', ' + chanceSay(best.n) + '.'); }
  else reelSay(c, 'Rolls by itself', '', 'Dice', null);
  dieFace(rollNowBtn, 0);
  rollReady = performance.now() + rollEvery() * 1000;   // the first roll, once the ring has filled
  ringFill();
}
const packNote = (p) => p.rolls + ' rolls at ' + p.luck + ' times the luck.';

// Everything the window shows that money, luck or a roll changes.
function showDice() {
  if (!packRows.length) return;
  $('#diceSum').textContent = formatCash(money);
  const b = packNow(), luck = luckNow(), left = dice.packs.reduce((s, n) => s + n, 0), best = RAREST.find((it) => dice.found[it.id]);
  const toLucky = DICE.lucky - (dice.rolls % DICE.lucky);
  const luckEl = $('#diceLuck'), many = rollsAtOnce();
  luckEl.textContent = '×' + numText(luck);
  luckEl.append(make('small', null, left ? left + (left === 1 ? ' lucky roll left' : ' lucky rolls left') : toLucky === 1 ? 'Lucky next' : 'Lucky in ' + toLucky));
  const rollsEl = $('#diceRolls');
  rollsEl.textContent = dice.rolls.toLocaleString('en-US');
  rollsEl.append(make('small', null, dice.auto ? 'Every ' + numText(rollEvery()) + ' s' : 'Auto off'));
  const bestEl = $('#diceBest');
  bestEl.textContent = best ? pctText(best.n) : '-';
  if (best) bestEl.append(make('small', null, best.name));
  diceAutoBtn.textContent = dice.auto ? 'On' : 'Off';
  diceAutoBtn.setAttribute('aria-pressed', String(dice.auto));
  diceAutoBtn.setAttribute('aria-label', 'Auto roll is ' + (dice.auto ? 'on' : 'off') + '. Turn it ' + (dice.auto ? 'off' : 'on'));
  $('#diceAutoNote').textContent = (dice.auto ? 'A roll every ' + numText(rollEvery()) + ' s' : 'Off: tap the die to roll') + (many > 1 ? ', ' + many + ' at once.' : '.');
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
    const cell = dexCells[it.id], n = dice.found[it.id] || 0;
    if (n) found++;
    cell.li.classList.toggle('is-unfound', !n);
    picOn(cell.pic, it, !!n);          // not rolled yet: only its shadow
    cell.name.textContent = n ? it.name : 'Not found yet';
    cell.li.setAttribute('aria-label', (n ? it.name : 'Not found yet') + ', ' + DICE.slots[it.slot].toLowerCase() + ', ' + tierName(it) + ', ' + pctText(it.n) + ' chance.');
  }
  for (const g of dexTiers) g.count.textContent = g.items.filter((it) => dice.found[it.id]).length + '/' + g.items.length;
  $('#dexN').textContent = found + '/' + DICE.items.length;
  $('#dexBar').style.width = (found / DICE.items.length * 100).toFixed(1) + '%';
}
// A slot with nothing rolled in it: its stock part's picture (the engine, the tyres), else the commonest part's, to dim.
const slotPic = (slot) => DICE_PIC['stock_' + slot] || DICE_PIC[RAREST.findLast((x) => x.slot === slot).id];
// Your car on the planet as the garage has it: the car you drive, in its colour (unless you have picked a paint since)
// and its tier's finish, with the pace and nitro of what is fitted, and what a lap pays.
function wearDice() {
  if (view) {
    const c = carNow(), stock = c === DICE.starter, own = !stock && store.get('paintOn', null) === c.id;
    view.setFinish(stock ? null : Object.assign({ kind: c.id, hex: own ? null : c.hex }, DICE.finish[tierOf(c.n)]));   // its own model
    view.tune(tuneOf());
    $('#setPaintNote').textContent = stock ? DICE.starter.name + '.' : c.name + (own ? ', in your paint.' : ', in its own colour.');   // the settings say which car, and whose colour
  }
  showMoney();
  showBag();
  showGarage();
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
  const b = packNow(), lucky = luckyNext(), luck = luckNow();   // a lucky roll is spent when it lands, so closing the page mid-spin keeps it
  const got = [];                  // what it lands on, each by itself: the rarest that comes up, else the commonest
  for (let k = rollsAtOnce(); k > 0; k--) {
    let it = RAREST[RAREST.length - 1];
    for (const x of RAREST) if (Math.random() * x.n < luck) { it = x; break; }
    got.push(it);
  }
  got.sort((a, b) => a.n - b.n);   // the commonest first: the rarest lands last
  for (const btn of dieBtns) btn.classList.add('is-rolling');
  for (const btn of dieBtns) btn.classList.remove('is-filling');
  const calm = reduceMotion.matches, cells = setReels(got.length);
  // a bought one, or every DICE.lucky-th, says so; where each name will be, the odds of each picture as it runs by;
  // with reduced motion no pictures run by: the die stands there, over the odds there are, from the commonest to the rarest
  rollerSayEl.textContent = (lucky || b >= 0 ? 'Lucky roll' : 'Rolling') + (luck > 1 ? ' · Luck ×' + numText(luck) : '');
  for (const c of cells) {
    reelSay(c, '', '', calm ? pctText(RAREST[RAREST.length - 1].n) + ' to ' + pctText(RAREST[0].n) : '', null);
    c.name.firstChild.classList.add('is-odds');
    c.el.classList.add('is-rolling');
    c.was = -1;
  }
  // the pictures run by, slower and slower (and the window's die with them), each dropping in with a tick; the reels
  // land one after another, the last as the spin ends
  clearTimeout(flickTimer);
  const spin = rollSpin(), step = got.length > 1 ? Math.min(ROLL.gap, spin * 0.5 / (got.length - 1)) : 0, t0 = performance.now(), end = t0 + spin * 1000 - ROLL.stop;
  let gap = ROLL.reel;
  const flick = () => {
    for (const c of cells) {
      if (!c.el.classList.contains('is-rolling')) continue;
      let i = Math.floor(Math.random() * (DICE.items.length - 1));
      if (i >= c.was) i++;           // never the same picture twice running
      c.was = i;
      const x = DICE.items[i];
      c.pic.src = DICE_PIC[x.id];
      c.name.firstChild.textContent = pctText(x.n);   // its chance where the name will be
      c.pic.style.animation = 'none'; void c.pic.offsetWidth; c.pic.style.animation = '';   // it drops in again
    }
    diceOpen.style.setProperty('--reel', Math.round(Math.min(gap, 160)) + 'ms');
    for (const btn of dieBtns) dieFace(btn, Math.floor(Math.random() * ROLL.pips.length));
    tone(900 - Math.min(gap, 300), 0.02, 0.012);
    gap *= ROLL.grow;
    if (performance.now() + gap < end) flickTimer = setTimeout(flick, gap);
  };
  if (!calm) flick();
  setTimeout(() => land(got, luck, lucky, tapped, calm ? 0 : step, b), (spin - step * (got.length - 1)) * 1000);
  if (tapped) wakeAudio();
  return true;
}
// It lands: everything goes into the bag at once; on the roller the reels land `step` seconds one after another.
function land(got, luck, lucky, tapped, step = 0, pack = -1) {
  const it = got[got.length - 1], isNew = !dice.found[it.id], t = tierOf(it.n), cells = setReels(got.length);
  const star = got.filter((x) => !dice.found[x.id] && x.n >= DICE.show).pop();   // the rarest one new to you that is rare enough to show big (got: the commonest first)
  const shown = got.map((x) => { const was = dice.found[x.id] || 0; dice.found[x.id] = was + 1; return { it: x, n: was + 1 }; });   // how many of each there are, as each lands
  dice.rolls++;
  if (pack >= 0 && dice.packs[pack] > 0) dice.packs[pack]--;
  keepDice();
  lastRoll = { id: it.id, ids: got.map((x) => x.id), luck, lucky, isNew };
  rollerSayEl.textContent = '';
  for (const c of cells) c.el.classList.add('is-rolling');
  landTimers.forEach(clearTimeout);
  const alone = got.length === 1;
  const landOne = (i) => {         // a reel: its picture pops in (from Epic up with its aura), NEW if it is, its name, what it is and its chance
    const c = cells[i], x = shown[i].it, fresh = shown[i].n === 1, tx = fresh ? tierOf(x.n) : 0;   // one you had already lands plainly
    reelSay(c, reelWhat(x), pctText(x.n), x.name, x, fresh);
    c.badge.textContent = fresh ? 'NEW' : '';   // how many you have is the bag's to say: here, only that it is new
    c.el.classList.remove('is-rolling');
    c.el.classList.toggle('is-rare', tx >= 2);     // its light: a ring for any, rays and stars from Rare up, glitter from Epic up
    c.el.classList.toggle('is-epic', tx >= 3);
    void c.el.offsetWidth;
    c.el.classList.add('is-landed');               // it stays till the next roll
    tone(ROLL.notes[tx], 0.09, 0.03);
    if (i === got.length - 1) landed();
  };
  const landed = () => {           // the last one is down
    clearTimeout(flickTimer);
    for (const btn of dieBtns) { btn.classList.remove('is-rolling'); dieFace(btn, t); }
    if (star) bigShow(star);       // only the first time: a repeat stays in its reel
    rollState = 'idle';
    rollReady = performance.now() + (rollEvery() - rollSpin()) * 1000;
    ringFill();
  };
  landTimers = got.map((_, i) => (step > 0 && i > 0 ? setTimeout(() => landOne(i), step * i * 1000) : (landOne(i), 0)));
  diceOpen.setAttribute('aria-label', 'Dice. Last roll: ' + it.name + ', ' + chanceSay(it.n) + (alone ? '' : ', and ' + (got.length - 1) + ' more') + '.');
  // in the window
  const roll = $('#roll');
  $('#rollName').textContent = it.name;
  picOn($('#rollPic'), it);
  $('#rollPic').hidden = false;
  $('#rollOdds').textContent = pctText(it.n) + ' chance' + (luck > 1 ? ' · luck ×' + numText(luck) : '') + (got.length > 1 ? ' · best of ' + got.length : '');
  $('#rollTier').textContent = tierName(it) + ' · ' + DICE.slots[it.slot] + (isNew ? ' · New' : '');
  tierOn($('#rollDot'), it);
  roll.classList.remove('is-landed'); void roll.offsetWidth; roll.classList.add('is-landed');
  showDice();
  showBag(got.map((x) => x.id));     // into the bag (its button on the planet's card says so)
  showGarage();
  // said aloud for a roll you tapped, and for Rare and up; the rolls that come by themselves every 3 s stay quiet
  const fitted = it.slot === 'car' ? carNow() : fitOf(it.slot), better = !fitted || it.n > fitted.n;
  if (tapped || t >= 2) live.textContent = 'Rolled ' + it.name + ', ' + chanceSay(it.n) + ', ' + tierName(it).toLowerCase() + (got.length > 1 ? ', the best of ' + got.length : '') + '. It is in your bag.'
    + (better ? (it.slot === 'car' ? ' Drive it from the garage.' : ' Fit it in the garage: ' + effectText(it).toLowerCase() + '.') : '');
}
// A rare roll, big over everything with no box: a flash, the thing itself slamming down into its tier's light, in 3D,
// to turn with a finger (its picture where there is no 3D), its words rising in, with a rising chime: the rarer, the
// longer. While a finger is on it, it stays; let go, and it stays ROLL.hold s more.
function bigShow(it) {
  const t = tierOf(it.n), secs = ROLL.reveal[clamp(t - 2, 0, ROLL.reveal.length - 1)], room = view && view.showroom;
  $('#revealTier').textContent = tierName(it) + ' · ' + DICE.slots[it.slot];
  $('#revealName').textContent = it.name;
  picOn($('#revealPic'), it);
  const ro = $('#revealOdds'), ro2 = document.createElement('small');
  ro2.textContent = oddsText(it.n);
  ro.replaceChildren(pctText(it.n) + ' · ', ro2);
  tierOn(reveal, it);
  reveal.style.setProperty('--reveal', secs + 's');
  reveal.classList.remove('is-held', 'is-leaving');
  reveal.hidden = true; void reveal.offsetWidth; reveal.hidden = false;
  const in3d = !!room && room.reveal(revealView, it);   // the thing in 3D, on the reveal's own canvas
  revealView.hidden = !in3d;
  $('#revealPic').hidden = in3d;
  reveal.classList.toggle('is-flat', !in3d);
  stage.classList.add('is-revealing');   // the cars' tags step aside for it
  revealFor(secs);
  ROLL.notes.slice(0, t + 1).forEach((f, i) => setTimeout(() => tone(f, 0.18, 0.04), 120 * i));
}
function revealFor(secs) {          // it goes after this long (the next roll waits for it)
  revealUntil = performance.now() + secs * 1000;
  clearTimeout(revealTimer);
  revealTimer = setTimeout(revealEnd, secs * 1000);
}
function revealEnd() {
  clearTimeout(revealTimer);
  reveal.hidden = true;
  reveal.classList.remove('is-held', 'is-leaving');
  stage.classList.remove('is-revealing');
  revealUntil = 0;
  if (view && view.showroom) view.showroom.reveal(null);
}
function revealTurn() {             // a finger on the thing: the reveal holds, and goes a moment after it lets go
  revealView.addEventListener('pointerdown', () => { clearTimeout(revealTimer); revealUntil = Infinity; reveal.classList.add('is-held'); });
  const up = () => { if (reveal.classList.contains('is-held')) { reveal.classList.remove('is-held'); reveal.style.setProperty('--hold', ROLL.hold + 's'); reveal.classList.add('is-leaving'); revealFor(ROLL.hold); } };
  revealView.addEventListener('pointerup', up);
  revealView.addEventListener('pointercancel', up);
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
  showDice();
});
