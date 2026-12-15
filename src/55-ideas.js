/* ---------- the idea box: what you type, read as the weather, the hour and the place to set on the planet ----------
   It runs on the phone, with no connection: each thing it can set has its words, strong and weak ones (a few in
   Russian too), and what you type is weighed against them, a slip of a letter or two forgiven. One line can set one
   of each kind ("rainy night in Japan"), and a clock time ("7pm", "18:30") sets the hour. Words of size make the
   weather heavier or lighter. What it settles on is said back in the game's own words, so you see how it was read. */
const IDEAS = [
  // the weather
  { id: 'clear', kind: 'weather', name: 'Sunny',
    strong: ['sunny', 'sun', 'sunshine', 'clear', 'clear sky', 'blue sky', 'bright', 'fine', 'nice weather', 'good weather', 'солнце', 'солнечно', 'ясно'],
    weak: { warm: 0.7, summer: 0.7, calm: 0.8, nice: 0.5, hot: 0.5, тепло: 0.7, лето: 0.7 } },
  { id: 'cloudy', kind: 'weather', name: 'Cloudy',
    strong: ['cloudy', 'clouds', 'cloud', 'overcast', 'grey', 'gray', 'gloomy', 'облака', 'облачно', 'пасмурно', 'тучи'],
    weak: { dull: 0.8, shade: 0.6, autumn: 0.6, осень: 0.6 } },
  { id: 'rain', kind: 'weather', name: 'Rain',
    strong: ['rain', 'rainy', 'raining', 'rainfall', 'shower', 'showers', 'drizzle', 'downpour', 'wet', 'дождь', 'дождик', 'ливень'],
    weak: { umbrella: 1, puddle: 1, puddles: 1, water: 0.4, drops: 0.8, лужи: 1, зонт: 1 } },
  { id: 'storm', kind: 'weather', name: 'Thunderstorm',
    strong: ['storm', 'stormy', 'thunder', 'thunderstorm', 'lightning', 'lightening', 'гроза', 'буря', 'гром', 'молния', 'шторм'],
    weak: { tornado: 0.8, hurricane: 0.9, typhoon: 0.9, wind: 0.7, windy: 0.7, dark: 0.3, ветер: 0.7, ураган: 0.9 } },
  { id: 'snow', kind: 'weather', name: 'Snow',
    strong: ['snow', 'snowy', 'snowing', 'snowfall', 'blizzard', 'winter', 'frost', 'frozen', 'снег', 'снегопад', 'зима', 'метель', 'мороз'],
    weak: { christmas: 1, cold: 0.9, ice: 0.8, icy: 0.8, freeze: 0.9, white: 0.4, холод: 0.9, лед: 0.8, новый: 0.2 } },
  { id: 'fog', kind: 'weather', name: 'Fog',
    strong: ['fog', 'foggy', 'mist', 'misty', 'haze', 'hazy', 'smog', 'туман', 'дымка', 'мгла'],
    weak: { spooky: 0.7, mystery: 0.6, creepy: 0.6, silent: 0.4, damp: 0.6, жутко: 0.7 } },
  // the hour (at: the hour on the planet's clock, where you look)
  { id: 'sunrise', kind: 'time', at: 6.3, name: 'Sunrise',
    strong: ['sunrise', 'dawn', 'daybreak', 'first light', 'рассвет', 'восход'], weak: { early: 0.8, рано: 0.8 } },
  { id: 'morning', kind: 'time', at: 8.5, name: 'Morning',
    strong: ['morning', 'breakfast', 'утро', 'утром'], weak: { coffee: 0.6 } },
  { id: 'noon', kind: 'time', at: 12, name: 'Midday',
    strong: ['noon', 'midday', 'day', 'daytime', 'daylight', 'lunch', 'полдень', 'день', 'днем'], weak: { light: 0.4, свет: 0.4 } },
  { id: 'afternoon', kind: 'time', at: 15.5, name: 'Afternoon',
    strong: ['afternoon', 'после обеда'], weak: {} },
  { id: 'sunset', kind: 'time', at: 18.3, name: 'Sunset',
    strong: ['sunset', 'dusk', 'golden hour', 'twilight', 'sundown', 'закат', 'сумерки'], weak: { orange: 0.6, golden: 0.7, romantic: 0.5 } },
  { id: 'evening', kind: 'time', at: 19.6, name: 'Evening',
    strong: ['evening', 'вечер', 'вечером'], weak: { dinner: 0.7 } },
  { id: 'night', kind: 'time', at: 22.5, name: 'Night',
    strong: ['night', 'nighttime', 'tonight', 'stars', 'starry', 'moon', 'moonlight', 'ночь', 'ночью', 'звезды', 'луна'], weak: { dark: 1, sleep: 0.7, темно: 1, темнота: 1 } },
  { id: 'midnight', kind: 'time', at: 0, name: 'Midnight',
    strong: ['midnight', 'полночь'], weak: {} },
  // the place (the kinds of country the planet has)
  { id: 'forest', kind: 'place', name: 'Forest',
    strong: ['forest', 'forests', 'woods', 'woodland', 'trees', 'nature', 'countryside', 'лес', 'леса', 'природа'],
    weak: { green: 0.7, tree: 0.9, pine: 0.9, village: 0.5, camping: 0.8, land: 0.5, зелень: 0.7, деревья: 0.9, деревня: 0.5 } },
  { id: 'japan', kind: 'place', name: 'Japan',
    strong: ['japan', 'japanese', 'sakura', 'cherry blossom', 'blossom', 'tokyo', 'kyoto', 'япония', 'сакура', 'токио'],
    weak: { pink: 0.7, asia: 0.8, temple: 0.9, anime: 0.7, spring: 0.6, cherry: 0.9, petals: 0.8, азия: 0.8, весна: 0.6 } },
  { id: 'ocean', kind: 'place', name: 'Ocean',
    strong: ['ocean', 'sea', 'seas', 'flood', 'island', 'islands', 'tsunami', 'beach', 'waterworld', 'океан', 'море', 'остров', 'пляж', 'потоп'],
    weak: { water: 0.6, waves: 0.9, wave: 0.9, boat: 0.7, boats: 0.7, swim: 0.7, blue: 0.4, вода: 0.6, волны: 0.9 } }
];
const IDEA_KINDS = ['weather', 'time', 'place'];
const IDEA_SIZE = {
  big: ['big', 'huge', 'giant', 'massive', 'mega', 'large', 'enormous', 'insane', 'crazy', 'extreme', 'strong', 'heavy', 'lots', 'super', 'monster', 'biggest', 'ultra', 'max', 'thick', 'dense', 'большой', 'огромный', 'сильный', 'сильная', 'густой'],
  small: ['small', 'tiny', 'little', 'mini', 'light', 'weak', 'gentle', 'few', 'soft', 'bit', 'маленький', 'слабый', 'легкий', 'немного']
};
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
  if (k.length >= 4 && (w.startsWith(k) || (w.length >= k.length - 2 && k.startsWith(w)))) return 0.8;   // rainy, morn; not sun for sunset
  const most = k.length >= 8 ? 2 : k.length >= 4 ? 1 : 0;
  return most && editGap(w, k, most) <= most ? 0.7 : 0;
}
// A clock time in what was typed: "7pm", "7 pm", "18:30", "6.15am", "9 o'clock"; the hour (0 to 24), or null.
function readClock(text) {
  const t = String(text || '').toLowerCase();
  const m = t.match(/(?:^|[^0-9])([0-9]{1,2})(?:\s*[:.h]\s*([0-5][0-9]))?\s*(a\.?m\.?|p\.?m\.?|o'?\s?clock|часов|час)?(?![0-9])/);
  if (!m || (!m[2] && !m[3])) return null;   // a number alone is not a time
  let h = +m[1];
  const min = m[2] ? +m[2] : 0, ap = m[3] ? m[3].replace(/[^ap]/g, '') : '';
  if (h > 24 || (ap && (h < 1 || h > 12))) return null;
  if (ap === 'p' && h < 12) h += 12;
  if (ap === 'a' && h === 12) h = 0;
  return (h + min / 60) % 24;
}
const clockName = (h) => {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  return (hh % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (hh < 12 ? ' am' : ' pm');
};
// What a line of typing asks for: { weather, time, place, power, said, sure }, each set part { id, name } (the time
// with its hour, `at`), or { none: true } when nothing comes near.
function readIdea(text) {
  const clean = String(text || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return { none: true };
  const all = clean.split(' ');
  const sized = (w, list) => list.some((k) => w === k || (k.length >= 6 && editGap(w, k, 1) <= 1));   // a slip forgiven only in long ones: night is not light
  const more = all.some((w) => sized(w, IDEA_SIZE.big)), less = all.some((w) => sized(w, IDEA_SIZE.small));
  const words = all.filter((w) => !sized(w, IDEA_SIZE.big) && !sized(w, IDEA_SIZE.small));   // "light rain": light is its size, not the daylight
  const has = (k) => (' ' + words.join(' ') + ' ').includes(' ' + k + ' ');
  const best = {};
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
    if (score >= 0.6 && (!best[d.kind] || score > best[d.kind].score)) best[d.kind] = { d, score };
  }
  const clock = readClock(text);
  if (clock != null) best.time = { d: { id: 'clock', kind: 'time', at: clock, name: clockName(clock) }, score: 3 };
  const got = IDEA_KINDS.filter((k) => best[k]);
  if (!got.length) return { none: true };
  const out = { power: more && !less ? 1.5 : less && !more ? 0.6 : 1, sure: got.every((k) => best[k].score >= 2) };
  for (const k of got) out[k] = best[k].d.kind === 'time' ? { id: best[k].d.id, name: best[k].d.name, at: best[k].d.at } : { id: best[k].d.id, name: best[k].d.name };
  out.said = sayIdea(out);
  return out;
}
// The settings as words: "Heavy rain, night, Japan"
function sayIdea(r) {
  const parts = [];
  if (r.weather) parts.push((r.power > 1 && r.weather.id !== 'clear' ? 'Heavy ' : r.power < 1 && r.weather.id !== 'clear' ? 'Light ' : '') + (r.power !== 1 && r.weather.id !== 'clear' ? r.weather.name.toLowerCase() : r.weather.name));
  if (r.time) parts.push(r.time.name);
  if (r.place) parts.push(r.place.name);
  return parts.map((p, i) => (i && p !== 'Japan' && !/^[0-9]/.test(p) ? p.toLowerCase() : p)).join(', ');
}
