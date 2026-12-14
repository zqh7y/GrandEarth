// Why the teacher gets put back: counts by reason, over the final test episodes.
const E = require('./env.js'), P = require('./pool.js');
const test = P.build(E, 'test'), eps = P.episodes(E, test, +(process.env.N || 48), 31337, 60);
const AO = JSON.parse(process.env.AUTO || '{}'); Object.assign(E.F.DRIVE.auto, AO); const CO = JSON.parse(process.env.CARX || '{}'); for (const k in CO) { if (k.includes('.')) { const [a, b] = k.split('.'); E.F.DRIVE.car[a][b] = CO[k]; } else E.F.DRIVE.car[k] = CO[k]; }
const why = {}; let backs = 0, secs = 0, dist = 0, walls = 0, drift = 0, off = 0, spin = 0;
for (const ep of eps) { const m = E.episode('teacher', ep, test); for (const k in m.why) why[k] = (why[k] || 0) + m.why[k]; backs += m.backs; secs += m.secs; dist += m.dist; walls += m.walls; drift += m.drift; off += m.off; spin += m.spin; }
console.log(JSON.stringify({ why, backsPerMin: +(backs / secs * 60).toFixed(2), distPerMin: +(dist / secs * 60).toFixed(2), wallsPerMin: +(walls / secs * 60).toFixed(2), drift: +(drift / secs).toFixed(3), off: +(off / secs).toFixed(3), spin: +(spin / secs).toFixed(4) }));
