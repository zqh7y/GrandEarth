// The AI drivers' gym: the page's own car and AI code, cut out of the parts, planets to drive on, and one episode of
// driving scored for training.
const fs = require('fs');
const SRC = process.env.SRC || require('path').join(__dirname, '..', 'src');   // the page's parts
const base = fs.readFileSync(SRC + '/30-base.js', 'utf8').split('\n').filter((l) => !/document|^const \$|DEV =/.test(l)).join('\n');
const view = fs.readFileSync(SRC + '/70-view.js', 'utf8');
const cut = (a, b) => { const i = view.indexOf(a), j = view.indexOf(b, i); if (i < 0 || j < 0) throw new Error('cut ' + a); return view.slice(i, j); };
const helpers = cut('  function lookAhead(st, i, v) {', "  /* Every car, yours and the AI drivers'");
const body = '';
const car = cut('  const CAR = DRIVE.car;', '  // What steers the car:');
const glue = 'const DEV = {};\nconst wrap = (i) => ((i % M) + M) % M;\n';
const F = new Function(base + glue + helpers + body + car + '\nreturn { newCar, carStep, carMove, carWalls, autopilot, locateOn, wallAt, aiSee, aiNet, aiThink, aiNewCar, aiDrive, carsHit, lookAhead, DRIVE, AI, AI_NET, HW, M, clamp, dot, norm, add, scale, cross, sub, wrap };')();

// planets: the road and what drives on it, nothing else
function slim(d) {
  return { P: d.P, T: d.T, B: d.B, K: d.K, v: d.v, ds: d.ds, E: d.E, tun: d.tun, bank: d.bank, gorge: d.gorge, vmax: d.vmax, L: d.L,
    cells: d.cells.map(() => ({})) };
}
let G = null;
function planet(seed, japan) {
  G = G || require('./gen.js');
  const d = G.genPlanet(seed);
  if (japan) for (const q of [0, 1, 2, 3]) { const pl = d.plan(q, 'japan'); pl.steps.forEach((f) => f()); d.adopt(pl.st); }
  return slim(d);
}
const nParams = () => { const L = F.AI.layers; let n = 0; for (let k = 1; k < L.length; k++) n += L[k] * L[k - 1] + L[k]; return n; };

// a small seeded random source
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function ahead(st, i, arc) { let j = i, s = 0; while (s < arc) { s += st.ds[j]; j = (j + 1) % F.M; } return j; }

// One episode. ep: { planet (index into pool), i (start sample), lat, yaw, v0 (share of the road's speed), pace (share of
// top speed), secs, traffic: [[gap ahead in radii, lane, pace]] (cars driven by the drifting autopilot), seed }.
// pilot: a net (array) for the AI, or 'teacher'. record: an array to push [inputs, teacher's action] at each decision.
function episode(pilot, ep, pool, record, mix) {
  const st = pool[ep.planet], h = 1 / 60, top = st.vmax * 1.04 * ep.pace, M = F.M;
  const me = F.aiNewCar(st, ep.i, ep.lat, st.v[ep.i] * ep.v0);
  if (ep.yaw) { const t = st.T[ep.i], b = st.B[ep.i]; me.h = F.norm(F.add(F.scale(t, Math.cos(ep.yaw)), F.scale(b, Math.sin(ep.yaw)))); }
  const cars = [me];
  for (const [gap, lane, pace] of ep.traffic || []) { const o = F.aiNewCar(st, ahead(st, ep.i, gap), lane, st.v[ep.i] * ep.v0 * 0.9); o.teach = true; o.pace = pace; cars.push(o); }
  const rand = rng(ep.seed || 1);
  const m = { dist: 0, backs: 0, walls: 0, contact: 0, jerk: 0, drift: 0, spin: 0, off: 0, decisions: 0, brake: 0, hand: 0, why: {} };
  let last = 0, lastAct = null, teacherFor = 0;
  const touching = new Set();
  for (let t = 0; t < ep.secs; t += h) {
    for (const o of cars) {
      if (o.down > 0) { o.down -= h; if (o.down <= 0) { const keep = { dist: o.dist, lap: o.lap, teach: o.teach, pace: o.pace }; Object.assign(o, F.aiNewCar(st, o.i, 0, st.v[o.i] * 0.5), keep); } continue; }
      const mine = o === me;
      if (o.teach || (mine && pilot === 'teacher' && !record)) {
        o.think -= h;
        if (o.think <= 0) { o.think += 1 / F.AI.rate; o.act = F.autopilot(o, st, true, cars.filter((x) => x !== o)); }
        const save = o.think; o.think = 1e9;
        var r = F.aiDrive(o, st, h, top * (o.pace || 1), cars, null);
        o.think = save;
      } else if (mine && record) {
        // the AI drives, mixed with the teacher for a while now and then; the teacher's action is recorded each decision
        o.think -= h;
        if (o.think <= 0) {
          o.think += 1 / F.AI.rate;
          const x = F.aiSee(o, st, cars, top), teach = F.autopilot(o, st, true, cars.filter((w) => w !== o));
          record.push([x, [teach[0], teach[1] ? 1 : 0, teach[2] ? 1 : 0]]);
          if (teacherFor <= 0 && rand() < (mix || 0) * 0.05) teacherFor = 0.5 + rand();
          o.act = pilot === 'teacher' || teacherFor > 0 ? teach : F.aiThink(x, pilot);
        }
        teacherFor -= h;
        const save = o.think; o.think = 1e9;
        var r = F.aiDrive(o, st, h, top, cars, null);
        o.think = save;
      } else var r = F.aiDrive(o, st, h, top, cars, pilot);
      if (mine) {
        const c = o.car;
        if (o.act !== lastAct) { lastAct = o.act; m.jerk += Math.abs(o.act[0] - last); last = o.act[0]; m.decisions++; if (o.act[1]) m.brake++; if (o.act[2]) m.hand++; }
        if (r.blow > 0.02) m.walls++;
        if (c.drift !== 0 && Math.abs(c.ang) > 0.15) m.drift += h;
        if (Math.abs(c.ang) > 1.0) m.spin += h;
        if (Math.abs(o.lat) > F.HW + 0.006) m.off += h;
      }
      if (r.back) { o.down = 0.4; o.car.vx = o.car.vy = o.car.r = 0; if (mine) { m.backs++; m.why[r.back] = (m.why[r.back] || 0) + 1; } }
    }
    for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
      if (cars[a].down > 0 || cars[b].down > 0) continue;
      const vn = F.carsHit(cars[a], cars[b], st), key = a * 8 + b;
      if (vn > 0) { if (a === 0 && !touching.has(key)) { m.contact += 0.1 + vn; m.hits = (m.hits || 0) + 1; } touching.add(key); }
      else if (F.dot(F.sub(cars[a].p, cars[b].p), F.sub(cars[a].p, cars[b].p)) > 0.0009) touching.delete(key);
    }
  }
  m.dist = me.dist;
  m.secs = ep.secs;
  m.fit = m.dist - 1.5 * m.backs - 0.1 * m.walls - 1 * m.contact - 0.004 * m.jerk - 0.3 * m.spin - 0.3 * m.off + 0.04 * m.drift;
  return m;
}
module.exports = { F, planet, slim, episode, nParams, rng, ahead };
