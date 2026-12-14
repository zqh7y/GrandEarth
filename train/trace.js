// Drive the autopilot alone on a test planet and print what happens before it leaves the road.
const E = require('./env.js'), P = require('./pool.js'), F = E.F;
const test = P.build(E, 'test'), st = test[+(process.env.PL || 0)];
const h = 1 / 60, top = st.vmax * 1.04, drifter = process.env.D !== '0';
const o = F.aiNewCar(st, +(process.env.I || 100), 0, st.v[100] * 0.8);
const log = []; let n = 0;
for (let t = 0; t < 60 && n < +(process.env.NB || 2); t += h) {
  o.think -= h; if (o.think <= 0) { o.think += 1 / 30; o.act = F.autopilot(o, st, drifter, []); }
  const save = o.think; o.think = 1e9; const r = F.aiDrive(o, st, h, top, [o], null); o.think = save;
  const c = o.car, v = Math.hypot(c.vx, c.vy), ah = F.lookAhead(st, o.i, v + 0.05);
  log.push(`${t.toFixed(2)} i${o.i} v${v.toFixed(3)} K${st.K[o.i].toFixed(1)} pk${ah.peak.toFixed(1)} safe${Math.sqrt(F.DRIVE.car.grip * F.DRIVE.auto.fast / Math.max(Math.abs(ah.peak), 1)).toFixed(3)} st${o.act[0].toFixed(2)} br${+o.act[1]} s${c.s.toFixed(2)} ang${(c.ang * 57.3).toFixed(0)} turn${(c.om / Math.max(v, 0.01)).toFixed(1)} lat${(o.lat * 1000).toFixed(0)} D${c.drift}`);
  if (r.back) { n++; console.log('--- back:', r.back); console.log(log.slice(-50).filter((_, k) => k % 3 === 0).join('\n')); o.down = 0; Object.assign(o, F.aiNewCar(st, o.i, 0, st.v[o.i] * 0.5)); }
}
