// Step two: evolution strategies. From the copied driver, try many small changes of the weights at once (each and its
// opposite), drive each on the same episodes, and move the weights toward the changes that drove further, cleaner,
// smoother and more sideways. Every few generations the mean is tested on planets it never trains on; the best is kept.
// Args: start.json minutes [out prefix]
const { Worker } = require('worker_threads'), fs = require('fs'), os = require('os');
const E = require('./env.js'), P = require('./pool.js');
const N = E.nParams();
const start = JSON.parse(fs.readFileSync(process.argv[2] || __dirname + '/bc.json', 'utf8'));
const minutes = +(process.argv[3] || 30), out = process.argv[4] || __dirname + '/es';
const POP = +(process.env.POP || 64), EPS = +(process.env.EPS || 5), SECS = +(process.env.SECS || 30);
const SIGMA0 = +(process.env.SIGMA || 0.02); let sigma = SIGMA0; const LR = +(process.env.LR || 0.006), DECAY = 0.0005;
function noise(seed) { const r = E.rng(seed), e = new Float64Array(N); for (let k = 0; k < N; k += 2) { const u = r() + 1e-12, v = r(), m = Math.sqrt(-2 * Math.log(u)); e[k] = m * Math.cos(2 * Math.PI * v); if (k + 1 < N) e[k + 1] = m * Math.sin(2 * Math.PI * v); } return e; }
const workers = [], waiting = new Map();
let nextId = 0;
function call(wk, msg) { return new Promise((res) => { const id = nextId++; waiting.set(id, res); wk.postMessage(Object.assign({ id }, msg)); }); }
async function runAll(msgs) {        // spread messages over the workers, each taking the next as it frees up
  const results = new Array(msgs.length); let k = 0;
  await Promise.all(workers.map(async (wk) => { while (k < msgs.length) { const my = k++; results[my] = await call(wk, msgs[my]); } }));
  return results;
}
// a test drive: the given weights on fixed episodes on the test planets, summed up
const testEps = P.episodes(E, new Array(8).fill(0), 32, 4242, 45).map((ep, k) => Object.assign(ep, { planet: k % 8 }));
async function test(w) {
  const chunks = [[], [], [], []]; testEps.forEach((ep, k) => chunks[k % 4].push(ep));
  const rs = await runAll(chunks.map((eps) => ({ kind: 'eval', pilot: typeof w === 'string' ? w : Array.from(w), eps })));
  const ms = rs.flatMap((r) => r.ms), s = { dist: 0, backs: 0, walls: 0, hits: 0, jerk: 0, drift: 0, spin: 0, fit: 0, secs: 0, off: 0 };
  for (const m of ms) for (const k in s) s[k] += m[k] || 0;
  const per = s.secs / 60;
  return { fit: +(s.fit / ms.length).toFixed(3), distPerMin: +(s.dist / per).toFixed(2), backsPerMin: +(s.backs / per).toFixed(3), wallsPerMin: +(s.walls / per).toFixed(2), hitsPerMin: +(s.hits / per).toFixed(2), steerChangePerSec: +(s.jerk / s.secs).toFixed(2), drift: +(s.drift / s.secs).toFixed(3), offShare: +(s.off / s.secs).toFixed(3), spin: +(s.spin / s.secs).toFixed(4) };
}
(async () => {
  const n = Math.min(+(process.env.WORKERS || 4), os.cpus().length);
  for (let k = 0; k < n; k++) {
    const wk = new Worker(__dirname + '/es_worker.js');
    wk.on('message', (m) => { if (m.ready) return; const res = waiting.get(m.id); waiting.delete(m.id); res(m); });
    wk.on('error', (e) => { console.error('worker error', e); process.exit(1); });
    workers.push(wk);
  }
  await Promise.all(workers.map((wk) => new Promise((res) => wk.once('message', res))));
  const theta = Float64Array.from(start), m1 = new Float64Array(N), m2 = new Float64Array(N);
  if (process.env.TEACHER) console.log('teacher test', JSON.stringify(await test('teacher')));
  let best = await test(theta), bestW = Float64Array.from(theta);
  console.log('gen 0 test', JSON.stringify(best));
  const pool = new Array(P.TRAIN.length + 6).fill(0);
  const t0 = Date.now(); let gen = 0;
  while ((Date.now() - t0) / 60000 < minutes) {
    gen++;
    const eps = P.episodes(E, pool, EPS, 777 + gen * 31, SECS);
    const seeds = Array.from({ length: POP / 2 }, (_, k) => (gen * 100003 + k * 7919) >>> 0);
    const frac = Math.min(1, (Date.now() - t0) / 60000 / minutes), lr = LR * (1 - 0.7 * frac);
    sigma = SIGMA0 * (1 - 0.5 * frac);                                // smaller steps as it settles
    const msgs = []; for (const seed of seeds) for (const sign of [1, -1]) msgs.push({ kind: 'cand', theta: Array.from(theta), seed, sign, sigma, eps });
    const fs_ = (await runAll(msgs)).map((r) => r.f);
    // centred ranks
    const order = fs_.map((f, k) => [f, k]).sort((a, b) => a[0] - b[0]), rank = new Float64Array(POP);
    order.forEach(([, k], r) => { rank[k] = r / (POP - 1) - 0.5; });
    const g = new Float64Array(N);
    seeds.forEach((seed, k) => { const e = noise(seed), d = rank[2 * k] - rank[2 * k + 1]; for (let q = 0; q < N; q++) g[q] += d * e[q]; });
    for (let q = 0; q < N; q++) {
      const gq = g[q] / (POP * sigma) - DECAY * theta[q];
      m1[q] = 0.9 * m1[q] + 0.1 * gq; m2[q] = 0.999 * m2[q] + 0.001 * gq * gq;
      theta[q] += lr * (m1[q] / (1 - 0.9 ** gen)) / (Math.sqrt(m2[q] / (1 - 0.999 ** gen)) + 1e-8);
    }
    const mean = fs_.reduce((a, b) => a + b, 0) / POP, top = Math.max(...fs_);
    if (gen % 5 === 0) console.log('gen', gen, 'train mean', mean.toFixed(3), 'best', top.toFixed(3), 'min', ((Date.now() - t0) / 60000).toFixed(1));
    if (gen % 20 === 0) {
      const tr = await test(theta);
      const better = tr.fit > best.fit;
      if (better) { best = tr; bestW = Float64Array.from(theta); fs.writeFileSync(out + '_best.json', JSON.stringify(Array.from(bestW))); }
      fs.writeFileSync(out + '_cur.json', JSON.stringify(Array.from(theta)));
      console.log('gen', gen, 'test', JSON.stringify(tr), better ? 'BEST' : '');
    }
  }
  console.log('done', gen, 'generations; best test', JSON.stringify(best));
  if (!fs.existsSync(out + '_best.json')) fs.writeFileSync(out + '_best.json', JSON.stringify(Array.from(bestW)));
  process.exit(0);
})();
