// The planets the AI learns on and is tested on: first planets, and the same remade all-Japanese (canyons, more walls).
const TRAIN = [2607, 5, 77, 11, 1234, 3001, 4242, 5150, 7777, 8080, 1111, 2222, 3333, 4444, 5555, 6666, 9001, 1717, 2828, 3939];
const TRAIN_JP = [2607, 4242, 5150, 8080, 1111, 6666];
const TEST = [1357, 2468, 9753, 8642, 1001, 7070];
const TEST_JP = [1357, 7070];
function build(E, which) {
  const list = which === 'test' ? [...TEST.map((s) => [s, 0]), ...TEST_JP.map((s) => [s, 1])] : [...TRAIN.map((s) => [s, 0]), ...TRAIN_JP.map((s) => [s, 1])];
  return list.map(([s, jp]) => Object.assign(E.planet(s, jp), { name: s + (jp ? 'jp' : '') }));
}
// episodes for a round: random planet, start, small errors in place and heading, pace; a third with slower traffic ahead
function episodes(E, pool, n, seed, secs) {
  const r = E.rng(seed), out = [];
  for (let k = 0; k < n; k++) {
    const planet = Math.floor(r() * pool.length), st = pool[planet], i = Math.floor(r() * E.F.M);
    const traffic = k % 3 === 2 ? [[0.05 + r() * 0.04, (r() < 0.5 ? 1 : -1) * 0.015, 0.84 + r() * 0.08], [0.13 + r() * 0.05, (r() < 0.5 ? 1 : -1) * 0.015, 0.84 + r() * 0.08]] : [];
    out.push({ planet, i, lat: (r() - 0.5) * 0.03, yaw: (r() - 0.5) * 0.2, v0: r() < 0.12 ? 0 : 0.4 + r() * 0.5, pace: 0.88 + r() * 0.2, secs, traffic, seed: Math.floor(r() * 1e9) });
  }
  return out;
}
module.exports = { build, episodes, TRAIN, TEST };
