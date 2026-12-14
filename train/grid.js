// A race as the page runs it: four cars on the grid, all driven by the given net (at the rivals' paces), from a standing
// start, for `secs`; put-backs, knocks between them, wall knocks, spins, sideways share, and distance each.
// Args: weights.json [secs] [pool test|train]
const E = require('./env.js'), P = require('./pool.js'), fs = require('fs'), F = E.F;
const w = process.argv[2] === 'teacher' ? 'teacher' : JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const secs = +(process.argv[3] || 90), pool = P.build(E, process.argv[4] || 'test');
const tot = { backs: 0, hits: 0, walls: 0, spin: 0, side: 0, dist: 0, n: 0, t: 0 };
pool.forEach((st, k) => {
  const M = F.M, h = 1 / 60, paces = [1, 0.96, 0.92, 0.98], cars = [];
  for (let c = 0; c < 4; c++) { const i = (M - 30 - c * 18 + M) % M, o = F.aiNewCar(st, i, c % 2 ? -0.018 : 0.018, 0); o.pace = paces[c]; o.wait = 0.05 + 0.1 * c; cars.push(o); }
  const touching = new Set();
  for (let t = 0; t < secs; t += h) {
    for (const o of cars) {
      if (o.wait > 0) { o.wait -= h; continue; }
      if (o.down > 0) { o.down -= h; if (o.down <= 0) { const keep = { dist: o.dist, lap: o.lap, pace: o.pace }; Object.assign(o, F.aiNewCar(st, o.i, 0, st.v[o.i] * 0.5), keep); } continue; }
      let r;
      if (w === 'teacher') { o.think -= h; if (o.think <= 0) { o.think += 1 / F.AI.rate; o.act = F.autopilot(o, st, true, cars.filter((x) => x !== o)); } const s = o.think; o.think = 1e9; r = F.aiDrive(o, st, h, st.vmax * 1.04 * o.pace, cars, null); o.think = s; }
      else r = F.aiDrive(o, st, h, st.vmax * 1.04 * o.pace, cars, w);
      const c = o.car;
      if (r.blow > 0.02) tot.walls++;
      if (Math.abs(c.ang) > 1) tot.spin += h;
      if (Math.abs(c.ang) > 0.15) tot.side += h;
      tot.t += h;
      if (r.back) { o.down = 0.4; c.vx = c.vy = c.r = 0; tot.backs++; }
    }
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
      if (cars[a].down > 0 || cars[b].down > 0) continue;
      const vn = F.carsHit(cars[a], cars[b], st), key = a * 4 + b;
      if (vn > 0) { if (!touching.has(key)) tot.hits++; touching.add(key); }
      else if (F.dot(F.sub(cars[a].p, cars[b].p), F.sub(cars[a].p, cars[b].p)) > 0.0009) touching.delete(key);
    }
  }
  tot.dist += cars.reduce((s, o) => s + o.dist, 0); tot.n += 4;
});
const min = tot.t / 60;
console.log(JSON.stringify({ backsPerCarMin: +(tot.backs / min).toFixed(3), hitsPerMin: +(tot.hits / (tot.t / 4 / 60)).toFixed(2), wallsPerCarMin: +(tot.walls / min).toFixed(2), spinShare: +(tot.spin / tot.t).toFixed(4), sideways: +(tot.side / tot.t).toFixed(3), distPerCarMin: +(tot.dist / tot.n / (secs / 60)).toFixed(2) }));
