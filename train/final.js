// A fair last test: episodes the training never used for choosing (another seed), longer, on the test planets.
// Args: pilots (teacher or weights files)
const E = require('./env.js'), P = require('./pool.js'), fs = require('fs');
const test = P.build(E, 'test'), eps = P.episodes(E, test, 48, 31337, 60);
for (const arg of process.argv.slice(2)) {
  const pilot = arg === 'teacher' ? 'teacher' : JSON.parse(fs.readFileSync(arg, 'utf8'));
  const s = { dist: 0, backs: 0, walls: 0, hits: 0, jerk: 0, drift: 0, spin: 0, off: 0, secs: 0 };
  for (const ep of eps) { const m = E.episode(pilot, ep, test); for (const k in s) s[k] += m[k] || 0; }
  const per = s.secs / 60;
  console.log(arg.split('/').pop().padEnd(16), JSON.stringify({ distPerMin: +(s.dist / per).toFixed(2), backsPerMin: +(s.backs / per).toFixed(3), wallsPerMin: +(s.walls / per).toFixed(2), hitsPerMin: +(s.hits / per).toFixed(2), steerChangePerSec: +(s.jerk / s.secs).toFixed(2), drifting: +(s.drift / s.secs).toFixed(3), spinShare: +(s.spin / s.secs).toFixed(4), offShare: +(s.off / s.secs).toFixed(4) }));
}
