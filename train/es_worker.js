// A worker for the evolution: builds the planets once, then drives candidates (the mean plus or minus a step of noise
// from a seed) through the episodes it is sent, and the test drives.
const { parentPort } = require('worker_threads');
const E = require('./env.js'), P = require('./pool.js');
const pool = P.build(E, 'train'), test = P.build(E, 'test');
const N = E.nParams();
function noise(seed) { const r = E.rng(seed), e = new Float64Array(N); for (let k = 0; k < N; k += 2) { const u = r() + 1e-12, v = r(), m = Math.sqrt(-2 * Math.log(u)); e[k] = m * Math.cos(2 * Math.PI * v); if (k + 1 < N) e[k + 1] = m * Math.sin(2 * Math.PI * v); } return e; }
parentPort.on('message', (msg) => {
  if (msg.kind === 'cand') {
    const e = noise(msg.seed), w = new Array(N);
    for (let k = 0; k < N; k++) w[k] = msg.theta[k] + msg.sign * msg.sigma * e[k];
    let f = 0;
    for (const ep of msg.eps) f += E.episode(w, ep, pool).fit;
    parentPort.postMessage({ id: msg.id, f: f / msg.eps.length });
  } else if (msg.kind === 'eval') {
    const ms = msg.eps.map((ep) => E.episode(msg.pilot, ep, test));
    parentPort.postMessage({ id: msg.id, ms });
  }
});
parentPort.postMessage({ ready: true });
