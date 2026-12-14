// Step one: the network learns to drive by copying the drifting autopilot (and, as it drives itself, the autopilot's
// corrections: DAgger). Writes train/bc.json.
const E = require('./env.js'), P = require('./pool.js'), fs = require('fs');
const L = E.F.AI.layers, N = E.nParams();
const r = E.rng(7);
const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function init() {
  const w = new Float64Array(N); let k = 0;
  for (let n = 1; n < L.length; n++) { const s = 1 / Math.sqrt(L[n - 1]); for (let q = 0; q < L[n] * L[n - 1]; q++) w[k++] = gauss() * s; for (let q = 0; q < L[n]; q++) w[k++] = 0; }
  return w;
}
// forward with what backprop needs
function forward(w, x) {
  const acts = [x]; let k = 0, a = x;
  for (let n = 1; n < L.length; n++) {
    const out = new Float64Array(L[n]);
    for (let rr = 0; rr < L[n]; rr++) { let z = 0; for (let q = 0; q < L[n - 1]; q++) z += w[k++] * a[q]; out[rr] = z; }
    for (let rr = 0; rr < L[n]; rr++) { out[rr] += w[k++]; if (n < L.length - 1) out[rr] = Math.tanh(out[rr]); }
    acts.push(out); a = out;
  }
  return acts;
}
const sig = (z) => 1 / (1 + Math.exp(-z));
function train(w, data, epochs, lr) {
  const m = new Float64Array(N), v = new Float64Array(N), g = new Float64Array(N);
  let t = 0;
  const offs = []; { let k = 0; for (let n = 1; n < L.length; n++) { offs.push(k); k += L[n] * L[n - 1] + L[n]; } }
  for (let ep = 0; ep < epochs; ep++) {
    for (let i = data.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [data[i], data[j]] = [data[j], data[i]]; }
    let loss = 0;
    for (let b0 = 0; b0 < data.length; b0 += 128) {
      g.fill(0);
      const bs = Math.min(128, data.length - b0);
      for (let s = b0; s < b0 + bs; s++) {
        const [x, y] = data[s], acts = forward(w, x), out = acts[acts.length - 1];
        const st = Math.tanh(out[0]), pb = sig(out[1]), ph = sig(out[2]);
        loss += (st - y[0]) ** 2 + 0.3 * -(y[1] * Math.log(pb + 1e-9) + (1 - y[1]) * Math.log(1 - pb + 1e-9)) + 0.3 * -(y[2] * Math.log(ph + 1e-9) + (1 - y[2]) * Math.log(1 - ph + 1e-9));
        let delta = Float64Array.from([2 * (st - y[0]) * (1 - st * st), 0.3 * (pb - y[1]), 0.3 * (ph - y[2])]);
        for (let n = L.length - 1; n >= 1; n--) {
          const a = acts[n - 1], o = offs[n - 1], nin = L[n - 1], nout = L[n];
          const prev = new Float64Array(nin);
          for (let rr = 0; rr < nout; rr++) {
            const d = delta[rr];
            for (let q = 0; q < nin; q++) { g[o + rr * nin + q] += d * a[q]; prev[q] += d * w[o + rr * nin + q]; }
            g[o + nout * nin + rr] += d;
          }
          if (n > 1) for (let q = 0; q < nin; q++) prev[q] *= 1 - a[q] * a[q];
          delta = prev;
        }
      }
      t++;
      for (let k = 0; k < N; k++) {
        const gk = g[k] / bs + 1e-5 * w[k];
        m[k] = 0.9 * m[k] + 0.1 * gk; v[k] = 0.999 * v[k] + 0.001 * gk * gk;
        w[k] -= lr * (m[k] / (1 - 0.9 ** t)) / (Math.sqrt(v[k] / (1 - 0.999 ** t)) + 1e-8);
      }
    }
    if (ep % 5 === 4 || ep === epochs - 1) console.log('  epoch', ep + 1, 'loss', (loss / data.length).toFixed(4));
  }
}
function evaluate(pilot, pool, eps) {
  const sum = { dist: 0, backs: 0, walls: 0, hits: 0, jerk: 0, drift: 0, spin: 0, fit: 0, secs: 0 };
  for (const ep of eps) { const m = E.episode(pilot, ep, pool); for (const k in sum) sum[k] += m[k] || 0; }
  const per = sum.secs / 60;
  return { fit: +(sum.fit / eps.length).toFixed(2), distPerMin: +(sum.dist / per).toFixed(2), backsPerMin: +(sum.backs / per).toFixed(2), wallsPerMin: +(sum.walls / per).toFixed(2), hitsPerMin: +(sum.hits / per).toFixed(2), steerChangePerSec: +(sum.jerk / sum.secs).toFixed(2), drift: +(sum.drift / sum.secs).toFixed(2), spin: +(sum.spin / sum.secs).toFixed(3) };
}
const t0 = Date.now();
const pool = P.build(E, 'train'), test = P.build(E, 'test');
console.log('pools', pool.length, test.length, ((Date.now() - t0) / 1000).toFixed(1), 's');
const testEps = P.episodes(E, test, 24, 99, 45);
console.log('teacher on test', JSON.stringify(evaluate('teacher', test, testEps)));
const w = init(), data = [];
const rounds = [[1, 0], [0.5, 1], [0.25, 2], [0.1, 3], [0, 4]];
for (const [mix, k] of rounds) {
  const eps = P.episodes(E, pool, 60, 1000 + k, 40);
  for (const ep of eps) E.episode(k === 0 ? 'teacher' : Array.from(w), ep, pool, data, mix);
  console.log('round', k, 'mix', mix, 'samples', data.length);
  train(w, data, k === 0 ? 30 : 15, 0.003);
  console.log('student on test', JSON.stringify(evaluate(Array.from(w), test, testEps)), ((Date.now() - t0) / 1000).toFixed(0), 's');
}
fs.writeFileSync(__dirname + '/bc.json', JSON.stringify(Array.from(w)));
