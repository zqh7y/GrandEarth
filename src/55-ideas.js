
/* ---------- the idea box: what you type, read as the nearest thing the planet can do ----------
   It runs on the phone, with no connection: each thing the game can do has its words, strong and weak ones (a few
   in Russian too), and what you type is weighed against them, a slip of a letter or two forgiven. Words of size make
   it bigger or smaller. What it settles on is said back in the game's own words, so you see how it was read. */
const IDEAS = [
  { id: 'meteors', name: 'Meteor shower',
    strong: ['meteor', 'meteors', 'meteorite', 'asteroid', 'comet', 'fireball', 'shooting star', 'space rock', 'armageddon', 'impact', 'метеор', 'метеорит', 'астероид', 'комета'],
    weak: { sky: 0.6, space: 0.9, star: 0.7, stars: 0.7, falling: 0.6, fall: 0.6, rock: 0.6, rocks: 0.7, crater: 1, craters: 1, hole: 0.8, holes: 0.8, hit: 0.3, небо: 0.6, космос: 0.9, камни: 0.6, дыра: 0.8 } },
  { id: 'tornado', name: 'Tornado',
    strong: ['tornado', 'twister', 'whirlwind', 'cyclone', 'hurricane', 'typhoon', 'vortex', 'funnel', 'dust devil', 'торнадо', 'смерч', 'ураган', 'вихрь', 'циклон'],
    weak: { wind: 1.2, windy: 1.2, spin: 0.5, spinning: 0.5, swirl: 1, blow: 0.8, gust: 1, air: 0.4, suck: 0.7, storm: 0.8, ветер: 1.2, буря: 0.8 } },
  { id: 'volcano', name: 'Volcano',
    strong: ['volcano', 'volcanic', 'eruption', 'erupt', 'erupting', 'lava', 'magma', 'вулкан', 'лава', 'извержение', 'магма'],
    weak: { mountain: 0.8, hot: 0.5, fire: 0.6, burn: 0.5, burning: 0.5, ash: 1, smoke: 0.5, molten: 1, explode: 0.4, explosion: 0.4, огонь: 0.6, гора: 0.8 } },
  { id: 'fire', name: 'Burning earth',
    strong: ['fire', 'fires', 'burn', 'burning', 'flame', 'flames', 'wildfire', 'inferno', 'blaze', 'огонь', 'пожар', 'пламя', 'горит', 'гореть', 'сжечь'],
    weak: { hot: 0.7, heat: 0.8, smoke: 0.8, ash: 0.6, hell: 0.8, sun: 0.3, жара: 0.8, дым: 0.8, ад: 0.8 } },
  { id: 'tire', name: 'Giant tire',
    strong: ['tire', 'tires', 'tyre', 'tyres', 'wheel', 'wheels', 'rubber', 'колесо', 'шина', 'покрышка', 'колеса'],
    weak: { roll: 1, rolling: 1, round: 0.6, ring: 0.6, donut: 0.8, circle: 0.6, car: 0.4, crush: 0.8, flatten: 0.9, squash: 0.8, катится: 1, круг: 0.6 } }
];
const IDEA_SIZE = {
  big: ['big', 'huge', 'giant', 'massive', 'mega', 'large', 'enormous', 'insane', 'crazy', 'extreme', 'strong', 'heavy', 'lots', 'many', 'super', 'monster', 'apocalypse', 'biggest', 'ultra', 'max', 'большой', 'огромный', 'много', 'сильный'],
  small: ['small', 'tiny', 'little', 'mini', 'light', 'weak', 'gentle', 'few', 'baby', 'soft', 'маленький', 'слабый', 'немного']
};
const IDEA_STOP = ['stop', 'calm', 'clear', 'end', 'enough', 'cancel', 'peace', 'nothing', 'no more', 'стоп', 'хватит', 'тихо'];
// how far apart two words are: the fewest letters put in, taken out, changed or swapped with the next to make one
// the other (past `most`, it stops counting)
function editGap(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let back = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (back && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], back[j - 2] + 1);
      low = Math.min(low, row[j]);
    }
    if (low > most) return most + 1;
    back = prev; prev = row;
  }
  return prev[b.length];
}
// how well one typed word stands for a word of ours: 1 the same, less for a stem or a slip, 0 not at all
function wordFit(w, k) {
  if (w === k) return 1;
  if (k.length >= 4 && (w.startsWith(k) || (w.length >= k.length - 2 && k.startsWith(w)))) return 0.8;   // meteors, meteo; not fire for fireball
  const most = k.length >= 8 ? 2 : k.length >= 4 ? 1 : 0;
  return most && editGap(w, k, most) <= most ? 0.7 : 0;
}
// What a line of typing asks for: { id, name, power, said } for the nearest thing, { stop: true } to calm it all, or
// { none: true } when nothing comes near.
function readIdea(text) {
  const clean = String(text || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return { none: true };
  const words = clean.split(' ');
  const has = (k) => k.includes(' ') ? (' ' + clean + ' ').includes(' ' + k + ' ') : words.some((w) => w === k);
  if (IDEA_STOP.some(has)) return { stop: true };          // "stop", "no more meteors": all of it calms
  let best = null;
  for (const d of IDEAS) {
    let score = 0;
    for (const k of d.strong) {
      if (k.includes(' ')) { if (has(k)) score += 3; continue; }
      let fit = 0;
      for (const w of words) fit = Math.max(fit, wordFit(w, k));
      score += fit * 2.5;
    }
    for (const [k, wt] of Object.entries(d.weak)) {
      let fit = 0;
      for (const w of words) fit = Math.max(fit, w === k ? 1 : k.length >= 4 && (w.startsWith(k) || (w.length >= k.length - 2 && k.startsWith(w))) ? 0.8 : 0);
      score += fit * wt;
    }
    if (!best || score > best.score) best = { d, score };
  }
  if (!best || best.score < 0.6) return { none: true };
  const own = best.d.name.toLowerCase().split(' ');      // the name's own words are not size: "giant tire" is the tire as it comes
  const size = (list) => words.some((w) => !own.includes(w) && list.some((k) => w === k || (k.length >= 5 && editGap(w, k, 1) <= 1)));   // whole words: not light in lightning
  const more = size(IDEA_SIZE.big), less = size(IDEA_SIZE.small);
  const power = more && !less ? 1.5 : less && !more ? 0.65 : 1;
  const said = (power > 1 ? 'Huge ' : power < 1 ? 'Small ' : '') + (power === 1 ? best.d.name : best.d.name.toLowerCase());
  return { id: best.d.id, name: best.d.name, power, said, sure: best.score >= 2 };
}
