/* ---------- the planet generator: one seed makes one planet, its land, its road and its AI drivers ----------
   The road is a loop bent by waves. The waves and the land come in four overlapping quarters, so that during
   a race the AI can remake the quarter on the far side of the planet while nobody is looking at it. */
/* ---------- a road you draw: a loop drawn on the screen, laid round the whole planet ----------
   The drawing is laid on the planet like a map round its pole: the drawing's middle (a point the loop goes round once,
   as far from the loop as can be) on the pole, the way round the middle the longitude, and the distance from it the
   angle from the pole, in proportion, so the drawing keeps its shape; sized to go round the whole planet, whatever size
   it was drawn (the loop on average DRAWN.mean from the pole, about the equator, and its furthest point no further than
   DRAWN.edge, well into the far half). Seen from over the pole, the road is the drawing, the right way round, its top
   toward longitude `up`. Before that the AI tidies it the way a track is drawn, in one of a few ways (LOOKS, see
   TIDY): the finger's wobbles straightened out (anything within `eps` of the size from a straight line is that line)
   and each corner rounded for a drift (on a radius `round` of the size, taking at most DRAWN.cut of the straight either
   side); `outline` is the tidied loop as it lies, back on the screen, for showing. A corner too tight for the road is
   rounded off where it is, measured as it lies on the planet. Cut into the four quarters where the loop runs most steadily round, exactly on the quarters' edges, with the
   level at each cut. { fail } when it makes no road: 'loop' (no loop: too few points, or no middle it goes round) or
   'tangle' (it crosses itself too often or too flat, or passes too close by itself, or one quarter would hold too much
   of it). pts: [x, y] on the screen, y down. */
const FIT = { n: 160, reach: Math.PI, road: 0.16, shore: [0.1, 0.3], infield: 0.08, deep: 0.24, sea: [0.28, 0.75] };   // how a drawn road shapes its land (see landOfRoad)
const DRAWN = { xAngle: 1.2, xTurn: 1.75, round: 2.4, edge: 2.0, mean: 1.4, cut: 0.45, loops: 6, widen: 1.8, meant: 0.25, n: 720, smooth: 0.006, least: 6, room: 0.04, grid: 24, tight: 0.7, step: 4, passes: 900, bend: 0.02, most: 4.4, cross: 8, square: 30, clear: 0.09, side: 0.055, grow: 1.7, stuck: 600, apart: 0.45, spread: 30, ends: 0.06, thin: 0.45, like: 0.8, slim: 0.03, soft: [0, 3, 7, 14], reach: 0.7, open: 0.25, tails: 0.3, paint: 150, bigger: 1.25 };
// However it is drawn, the AI tries to keep your idea: round the middle with the most room first; if one quarter of the
// planet would hold too much of it, round a middle that shares it out more evenly; then laid smaller, step by step.
const FITS = [{ even: false, shrink: 1 }, { even: true, shrink: 1 }, { even: true, shrink: 0.85 }, { even: true, shrink: 0.72 }, { even: true, shrink: 0.6 }];
// The ways the AI reads a drawing, offered to you to choose from; the first is its own best guess.
// Far enough apart that their shapes look different, small, side by side.
const TIDY = { drift: { eps: 0.06, round: 0.16 }, drawn: { eps: 0.006, round: 0.04 }, flow: { eps: 0.12, round: 0.6 } };
const LOOKS = [{ id: 'drift', name: 'Drift track' }, { id: 'drawn', name: 'Just as drawn' }, { id: 'flow', name: 'Fast and flowing' }];
function roadOfDrawing(raw, look = 'drift') {
  const was = roadOfDrawing.last;
  if (was && was.raw === raw && was.outs[look]) return was.outs[look];      // checked once, built once
  if (!was || was.raw !== raw) roadOfDrawing.last = { raw, outs: {} };
  // with its loops kept if it can, else with them cut off, else as drawn; each laid as FITS says, until one fits
  // the line, its silhouette, and what a road is held up to (the silhouette: a road needs none of the crossings inside)
  const seen = roadOfDrawing.last;
  if (!seen.line) {
    seen.line = endsOf(raw);
    const L = seen.line, xs = L.map((p) => p[0]), ys = L.map((p) => p[1]);
    seen.open = Math.hypot(L[0][0] - L[L.length - 1][0], L[0][1] - L[L.length - 1][1]) > Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * DRAWN.open;
    seen.outer = outerOf(seen.line);
    const area = (Q) => { let a = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (area(seen.outer) < size * size * DRAWN.slim) { seen.outer = null; seen.open = true; }   // it closes in next to nothing (a line, or one drawn back over itself): a stroke
  }
  const line = seen.line, outer = seen.outer, like = (o) => likeness(o.outline, outer || line), tidy = TIDY[look] || TIDY.drift;
  const lay = (pts, keeps) => {
    let o = { fail: 'loop' };
    for (const keep of keeps) {
      for (const fit of FITS) { o = layDrawing(pts, keep, tidy, fit); if (!o.fail || (o.fail !== 'long' && keep <= 0)) break; }   // with its Os kept, every way of laying it is tried before they are given up
      if (!o.fail) break;
    }
    if (!o.fail) o.like = like(o);
    return o;
  };
  // a stroke left open (its ends far apart): read as drawn, the road goes round the stroke itself, up one side and back
  const open = seen.open, round = open ? lay(widened(line, true), [-1]) : null;
  let out = round && !round.fail && round.like >= DRAWN.like && (look === 'drawn' || !outer) ? round : lay(line, [DRAWN.loops, 0, -1]);
  // too little of the drawing in it (petals through one middle, a star's points, a knot's lobes cut off): the drawing's
  // silhouette, its outer edge all the way round, if that keeps more of it: its thin parts widened for a road, else
  // softened till it is one
  if (outer && (out.fail || out.like < DRAWN.like)) {
    for (const soft of [-1].concat(DRAWN.soft)) {
      const o = lay(soft < 0 ? widened(outer, false) : soft ? softened(outer, soft) : outer, [-1]);
      if (!o.fail) { if (out.fail || o.like > out.like) out = o; if (o.like >= DRAWN.like) break; }
    }
  }
  if (round && !round.fail && (out.fail || round.like > out.like)) out = round;
  // nothing fits: its outline, all the way round it; failing that (a line, or a line drawn back over itself), a ring
  // round it. Every drawing makes a road.
  for (const last of [hullOf, ringOf]) {
    if (!out.fail) break;
    const o = layDrawing(last(line), -1, tidy, FITS[0]);
    if (!o.fail) out = Object.assign(o, { rough: true, like: like(o) });
  }
  roadOfDrawing.last.outs[look] = out;
  return out;
}
// The drawing's silhouette: its outer edge, all the way round (petals, points and lobes kept, the crossings inside
// left out). One loop, no crossings.
const outerOf = (raw) => paintedOuter(raw, 0, true);
// The outer edge of everything within `reach` of a line (closed: the line joined end to start), found by painting the
// line on a fine grid, filling what it closes in, and walking round the edge of that; sure where a line runs back
// over itself or only touches itself, which walking the line itself is not.
function paintedOuter(raw, reach, closed) {
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1e-6;
  const N = DRAWN.paint, cell = (size + 2 * reach) / (N - 8), rc = Math.max(1, reach / cell), G = N + Math.ceil(2 * rc) + 8, ox = x0 - reach - 4 * cell, oy = y0 - reach - 4 * cell;
  const on = new Uint8Array(G * G), r2 = rc * rc, R = Math.ceil(rc);
  const stamp = (x, y) => {
    const cx = (x - ox) / cell, cy = (y - oy) / cell;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(G - 1, Math.ceil(cy + R)); j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(G - 1, Math.ceil(cx + R)); i++) if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= r2) on[j * G + i] = 1;
  };
  const m = raw.length;
  for (let k = 0; k < (closed ? m : m - 1); k++) {
    const p = raw[k], q = raw[(k + 1) % m], steps = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (cell * 0.5)));
    for (let t = 0; t < steps; t++) stamp(p[0] + (q[0] - p[0]) * t / steps, p[1] + (q[1] - p[1]) * t / steps);
  }
  // outside: reached from the grid's edge without crossing the line; everything else is in
  const out = new Uint8Array(G * G), stack = [0];
  out[0] = 1;
  while (stack.length) {
    const c = stack.pop(), i = c % G, j = (c - i) / G;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, d = b * G + a;
      if (a >= 0 && b >= 0 && a < G && b < G && !out[d] && !on[d]) { out[d] = 1; stack.push(d); }
    }
  }
  const inside = (i, j) => i >= 0 && j >= 0 && i < G && j < G && !out[j * G + i];
  // round the edge of the inside, along the cells' sides, keeping it on the right
  let start = -1;
  for (let c = 0; c < G * G && start < 0; c++) if (!out[c]) start = c;
  if (start < 0) return raw;
  const si = start % G, sj = (start - si) / G, corners = [];
  let x = si, y = sj, dir = 0;                              // at the cell's top-left corner, going right along its top
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];             // right, down, left, up (y down)
  for (let steps = 0; steps < 8 * G * G; steps++) {
    corners.push([x, y]);
    x += D[dir][0]; y += D[dir][1];
    if (x === si && y === sj && steps > 0) break;
    // the cells either side of the way on, ahead: keep the inside on the right, the outside on the left
    for (const turn of [3, 0, 1, 2]) {                     // left first (round the outside), then straight, right, back
      const nd = (dir + turn) % 4;
      // the cell to the right of the step from (x,y) in direction nd, and the one to its left
      const rc0 = nd === 0 ? [x, y] : nd === 1 ? [x - 1, y] : nd === 2 ? [x - 1, y - 1] : [x, y - 1];
      const lc0 = nd === 0 ? [x, y - 1] : nd === 1 ? [x, y] : nd === 2 ? [x - 1, y] : [x - 1, y - 1];
      if (inside(rc0[0], rc0[1]) && !inside(lc0[0], lc0[1])) { dir = nd; break; }
    }
  }
  // on the grid's own scale, smoothed off its steps, back to the drawing's
  const pts = corners.map(([i, j]) => [ox + i * cell, oy + j * cell]), w = 2, n = pts.length;
  return pts.map((_, k) => {
    let sx = 0, sy = 0, st = 0;
    for (let d = -2 * w; d <= 2 * w; d++) { const g = Math.exp(-d * d / (2 * w * w)), q = pts[(k + d + n * 4) % n]; sx += q[0] * g; sy += q[1] * g; st += g; }
    return [sx / st, sy / st];
  });
}
// Everything within reach of a line, as its outer edge: a road all the way round it. Thin parts (petals, points, the
// strokes of an open line) get just wide enough for a car to turn round their ends, instead of being cut off.
// open: the line is a stroke with two ends (the road goes up one side and back down the other).
function widened(pts, open) {
  const ring = open ? pts.concat(pts.slice(1, -1).reverse()) : pts.slice();
  let a2 = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a2 += p[0] * q[1] - q[0] * p[1]; }
  if (!open && a2 > 0) ring.reverse();                     // walked so that its outside is on the left
  const reachOf = (Q) => {                                 // as far as two roads side by side need, at the scale it will lie
    const m = Q.length, cx = Q.reduce((a, p) => a + p[0], 0) / m, cy = Q.reduce((a, p) => a + p[1], 0) / m, rho = Q.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
    const scale = Math.min(DRAWN.edge / Math.max(...rho), DRAWN.mean / (rho.reduce((x, r) => x + r, 0) / m));
    return Math.max(1 / (KMAX * DRAWN.tight * scale), DRAWN.side / scale) * DRAWN.reach;
  };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), wide = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * DRAWN.room * 1.5;   // room for a middle, even round a straight line
  const offset = (d) => {
    const m = ring.length, out = [];
    for (let i = 0; i < m; i++) {
      const o = ring[(i - 1 + m) % m], p = ring[i], q = ring[(i + 1) % m];
      const ax = p[0] - o[0], ay = p[1] - o[1], bx = q[0] - p[0], by = q[1] - p[1], la = Math.hypot(ax, ay) || 1e-9, lb = Math.hypot(bx, by) || 1e-9;
      const na = Math.atan2(ax / la, -ay / la);           // the left of the way in, as an angle
      let turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
      if (turn > Math.PI - 1e-6) turn = -Math.PI;          // back the way it came (an end): round it
      out.push([p[0] + Math.cos(na) * d, p[1] + Math.sin(na) * d]);
      if (turn < 0) { const k = Math.ceil(-turn / 0.3); for (let j = 1; j <= k; j++) { const t = na + turn * j / k; out.push([p[0] + Math.cos(t) * d, p[1] + Math.sin(t) * d]); } }
    }
    return out;
  };
  let d = Math.max(wide, reachOf(ring)), W = paintedOuter(pts, d, !open);
  const d2 = Math.max(wide, reachOf(W));                                   // the wider line lies a little smaller: once more at that scale
  if (d2 > d * 1.1) { d = d2; W = paintedOuter(pts, d, !open); }
  return W;
}
// A closed line blurred along itself over `w` of its points either side: sharp points become round ones.
function softened(pts, w) {
  const m = pts.length;
  return pts.map((_, i) => {
    let x = 0, y = 0, t = 0;
    for (let k = -2 * w; k <= 2 * w; k++) { const g = Math.exp(-k * k / (2 * w * w)), q = pts[(i + k + m * 4) % m]; x += q[0] * g; y += q[1] * g; t += g; }
    return [x / t, y / t];
  });
}
// How much of the drawing a road keeps: the share of the drawing's points with the road near them; less for a road
// grown much bigger than the drawing.
function likeness(road, line) {
  const span = (P) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
  const size = span(line), near = (size * 0.08) ** 2, R = road.filter((_, i) => i % 2 === 0);
  let kept = 0;
  for (const p of line) { for (const q of R) if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < near) { kept++; break; } }
  return kept / line.length / Math.max(1, span(road) / size / DRAWN.bigger);
}
// The drawing's silhouette: its outer edge, walked all the way round. Where the line crosses itself the walk takes
// the outermost way on, so petals, points and lobes are kept and the crossings inside are left out. One loop, no crossings.
function walkedOuter(raw) {
  const n = 400, gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ring = raw.concat([raw[0]]), S = [0];
  for (let i = 1; i < ring.length; i++) S.push(S[i - 1] + gap(ring[i - 1], ring[i]));
  if (!(S[S.length - 1] > 0)) return raw;
  const P = [];
  for (let k = 0, j = 0; k < n; k++) {
    const want = k / n * S[S.length - 1];
    while (j < ring.length - 2 && S[j + 1] < want) j++;
    const f = Math.min(1, (want - S[j]) / (S[j + 1] - S[j] || 1e-9));
    P.push([ring[j][0] + (ring[j + 1][0] - ring[j][0]) * f, ring[j][1] + (ring[j + 1][1] - ring[j][1]) * f]);
  }
  const crossAt = (p, q, r, t) => {
    const den = (q[0] - p[0]) * (t[1] - r[1]) - (q[1] - p[1]) * (t[0] - r[0]);
    if (!den) return null;
    const a = ((r[0] - p[0]) * (t[1] - r[1]) - (r[1] - p[1]) * (t[0] - r[0])) / den, b = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / den;
    return a > 0 && a < 1 && b > 0 && b < 1 ? [a, b] : null;
  };
  // every crossing, on both the stretches that make it
  const on = P.map(() => []);
  let id = 0;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const p = P[i], q = P[i + 1], r = P[j], t = P[(j + 1) % n];
    if (Math.max(r[0], t[0]) < Math.min(p[0], q[0]) || Math.min(r[0], t[0]) > Math.max(p[0], q[0]) || Math.max(r[1], t[1]) < Math.min(p[1], q[1]) || Math.min(r[1], t[1]) > Math.max(p[1], q[1])) continue;
    const c = crossAt(p, q, r, t);
    if (!c) continue;
    const x = [p[0] + (q[0] - p[0]) * c[0], p[1] + (q[1] - p[1]) * c[0]];
    on[i].push({ t: c[0], x, id }); on[j].push({ t: c[1], x, id }); id++;
  }
  if (!id) return P;
  const seq = [], at = Array.from({ length: id }, () => []);
  P.forEach((p, i) => { seq.push({ p, node: -1 }); for (const c of on[i].sort((a, b) => a.t - b.t)) { at[c.id].push(seq.length); seq.push({ p: c.x, node: c.id }); } });
  const L = seq.length, wrap = (k) => ((k % L) + L) % L;
  const walk = (start, dir, turn) => {
    const out = [];
    let k = start, d = dir;
    for (let steps = 0; steps < 3 * L; steps++) {
      out.push(seq[k].p);
      let nk = wrap(k + d);
      if (nk === start && steps > 0) return out;
      const s = seq[nk];
      if (s.node >= 0) {                          // a crossing: on by the way that turns most to the outside
        const vin = [s.p[0] - seq[k].p[0], s.p[1] - seq[k].p[1]];
        let best = null;
        for (const o of at[s.node]) for (const dd of [1, -1]) {
          if (o === nk && dd === -d) continue;     // not back the way it came
          const q = seq[wrap(o + dd)].p, v = [q[0] - s.p[0], q[1] - s.p[1]];
          const ang = Math.atan2(vin[0] * v[1] - vin[1] * v[0], vin[0] * v[0] + vin[1] * v[1]) * turn;
          if (!best || ang > best[0]) best = [ang, o, dd];
        }
        out.push(s.p);
        k = best[1]; d = best[2];
        if (k === start) return out;
        continue;
      }
      k = nk;
    }
    return null;
  };
  const area = (Q) => { let a = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
  const simple = (Q) => { const m = Q.length; for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) { if (i === 0 && j === m - 1) continue; if (crossAt(Q[i], Q[(i + 1) % m], Q[j], Q[(j + 1) % m])) return false; } return true; };
  let start = 0;
  seq.forEach((s, k) => { if (s.node < 0 && s.p[0] < seq[start].p[0]) start = k; });
  let best = null;
  for (const dir of [1, -1]) for (const turn of [1, -1]) {
    const Q = walk(start, dir, turn);
    if (!Q || Q.length < 8) continue;
    const a = area(Q);
    if ((!best || a > best[0]) && simple(Q)) best = [a, Q];
  }
  return best ? best[1] : P;
}
// A line whose ends do not meet: if it runs back by itself near its ends (a tail drawn on past where the loop closed,
// or a start overshot), the loop is the part between, the tails dropped; else the ends are joined as they are.
function endsOf(raw) { return forward(endsCut(raw)); }
function endsCut(raw) {
  const m = raw.length, gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (m < DRAWN.least) return raw;
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const near = size * DRAWN.ends;
  const S = [0];
  for (let i = 1; i < m; i++) S.push(S[i - 1] + gap(raw[i - 1], raw[i]));
  // drawn on past where it began (an O's end over its start): both ends cut where the end crosses the start, so the loop
  // closes there, going on round, not back over itself
  let over = null;
  for (let i = 0; i < m - 1 && S[i] < S[m - 1] * DRAWN.tails; i++) {
    const p = raw[i], q = raw[i + 1];
    for (let j = m - 2; j > i + 1 && S[m - 1] - S[j] < S[m - 1] * DRAWN.tails; j--) {
      const r = raw[j], t = raw[j + 1], den = (q[0] - p[0]) * (t[1] - r[1]) - (q[1] - p[1]) * (t[0] - r[0]);
      if (!den) continue;
      const a = ((r[0] - p[0]) * (t[1] - r[1]) - (r[1] - p[1]) * (t[0] - r[0])) / den, b = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / den;
      if (a < 0 || a > 1 || b < 0 || b > 1) continue;
      if (!over || S[j] - S[i] > over.len) over = { i, j, len: S[j] - S[i], x: [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a] };
    }
  }
  if (over && over.len > S[m - 1] * (1 - 2 * DRAWN.tails)) return [over.x, ...raw.slice(over.i + 1, over.j + 1)];
  if (gap(raw[0], raw[m - 1]) <= near) return raw;
  let best = null;
  for (let i = 0; i < m && S[i] < S[m - 1] * DRAWN.tails; i++) {
    for (let j = m - 1; j > i && S[m - 1] - S[j] < S[m - 1] * DRAWN.tails; j--) {
      if (S[j] - S[i] < S[m - 1] * (1 - DRAWN.tails)) break;
      if (gap(raw[i], raw[j]) <= near && (!best || S[j] - S[i] > best[2])) { best = [i, j, S[j] - S[i]]; break; }
    }
  }
  return best ? raw.slice(best[0], best[1] + 1) : raw;
}
// A line closed from its end to its start: the ends trimmed (no more than DRAWN.tails of it) till the closing step goes on
// the way the line was going, not back over where it has just been (a finger that drew on a little past its start).
function forward(L) {
  const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), most = Math.floor(L.length * DRAWN.tails / 2);
  if (L.length < DRAWN.least * 2) return L;
  let s = 0, e = L.length - 1;
  const back = () => {
    const c = [L[s][0] - L[e][0], L[s][1] - L[e][1]], tin = [L[e][0] - L[e - 1][0], L[e][1] - L[e - 1][1]], tout = [L[s + 1][0] - L[s][0], L[s + 1][1] - L[s][1]];
    if (gap(L[s], L[e]) < 1e-9) return 0;
    return (c[0] * tin[0] + c[1] * tin[1] < 0 ? 1 : 0) + (c[0] * tout[0] + c[1] * tout[1] < 0 ? 2 : 0);
  };
  for (let k = 0; k < 2 * most; k++) {
    const b = back();
    if (!b) break;
    if (b & 1 && e - 1 > L.length - 1 - most) e--; else if (b & 2 && s + 1 < most) s++; else break;
  }
  return s || e < L.length - 1 ? L.slice(s, e + 1) : L;
}
// A ring round the line, along its longest way and at least DRAWN.thin of that across: for a drawing with no loop in it.
function ringOf(raw) {
  const m = raw.length, cx = raw.reduce((a, p) => a + p[0], 0) / m, cy = raw.reduce((a, p) => a + p[1], 0) / m;
  let xx = 0, xy = 0, yy = 0;
  for (const [x, y] of raw) { xx += (x - cx) ** 2; xy += (x - cx) * (y - cy); yy += (y - cy) ** 2; }
  const ang = 0.5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(ang), uy = Math.sin(ang);
  let a = 0, b = 0;
  for (const [x, y] of raw) { a = Math.max(a, Math.abs((x - cx) * ux + (y - cy) * uy)); b = Math.max(b, Math.abs(-(x - cx) * uy + (y - cy) * ux)); }
  a = Math.max(a, 1e-3); b = Math.max(b, a * DRAWN.thin);
  return Array.from({ length: Math.max(64, m) }, (_, k) => { const t = k / Math.max(64, m) * TAU, p = a * Math.cos(t), q = b * Math.sin(t); return [cx + p * ux - q * uy, cy + p * uy + q * ux]; });
}
// The line's convex outline, as many points round it as the line had.
function hullOf(raw) {
  const P = raw.map((p) => p.slice()).sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of P) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.reverse()) { while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  const H = lo.slice(0, -1).concat(hi.slice(0, -1)), out = [];
  if (H.length < 3) return raw;
  const per = Math.max(2, Math.ceil(raw.length / H.length));
  H.forEach((p, i) => { const q = H[(i + 1) % H.length]; for (let k = 0; k < per; k++) out.push([p[0] + (q[0] - p[0]) * k / per, p[1] + (q[1] - p[1]) * k / per]); });
  return out;
}
function layDrawing(raw, keep = DRAWN.loops, tidy = TIDY.drift, fit = FITS[0]) {
  const n = DRAWN.n, span = TAU / SECTORS, h = DRAWN.step, no = (why) => ({ fail: why });
  if (!raw || raw.length < DRAWN.least || !raw.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) return no('loop');
  const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const closed = raw.map(([x, y]) => [-x, y]);       // mirrored: seen from over the pole, longitude runs clockwise
  closed.push(closed[0]);
  let total = 0;
  for (let i = 1; i < closed.length; i++) total += gap(closed[i - 1], closed[i]);
  if (!(total > 0)) return no('loop');
  // evenly spaced along it, then the finger's tremble smoothed away (round the loop)
  let pts = [];
  for (let k = 0, j = 0, acc = 0; k < n; k++) {
    const want = (k / n) * total;
    while (j < closed.length - 2 && acc + gap(closed[j], closed[j + 1]) < want) { acc += gap(closed[j], closed[j + 1]); j++; }
    const f = Math.min(1, (want - acc) / (gap(closed[j], closed[j + 1]) || 1e-9));
    pts.push([closed[j][0] + (closed[j + 1][0] - closed[j][0]) * f, closed[j][1] + (closed[j + 1][1] - closed[j][1]) * f]);
  }
  const w = Math.max(2, Math.round(n * DRAWN.smooth));
  pts = pts.map((_, i) => {
    let x = 0, y = 0, t = 0;
    for (let k = -w; k <= w; k++) { const g = Math.exp(-2 * k * k / (w * w)), q = pts[(i + k + n) % n]; x += q[0] * g; y += q[1] * g; t += g; }
    return [x / t, y / t];
  });
  const box = (P) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
  let [x0, x1, y0, y1] = box(pts);
  const size = Math.max(x1 - x0, y1 - y0);
  if (!(size > 0)) return no('loop');
  pts = spreadLoop(tidyLoop(pts, size, n, keep, tidy, fit.shrink), fit.shrink);
  [x0, x1, y0, y1] = box(pts);
  // the middle (the winding counted on the screen, y down)
  const winding = (c) => {                       // on every third point: plenty, the line is dense
    let a = 0;
    for (let i = 0; i < n; i += 3) { const p = pts[i], q = pts[(i + 3) % n]; let d = Math.atan2(q[1] - c[1], q[0] - c[0]) - Math.atan2(p[1] - c[1], p[0] - c[0]); d -= TAU * Math.round(d / TAU); a += d; }
    return Math.round(a / TAU);
  };
  const mids = [];
  for (let gx = 0; gx <= DRAWN.grid; gx++) for (let gy = 0; gy <= DRAWN.grid; gy++) {
    const c = [x0 + (x1 - x0) * gx / DRAWN.grid, y0 + (y1 - y0) * gy / DRAWN.grid], turns = winding(c);
    if (Math.abs(turns) !== 1) continue;
    let room = Infinity;
    for (const p of pts) room = Math.min(room, gap(p, c));
    mids.push({ c, room, turns });
  }
  mids.sort((a, b) => b.room - a.room);
  let mid = mids[0];
  if (!mid || mid.room < size * DRAWN.room) return no('loop');
  if (fit.even) {                                // the middle that leaves the least of the line in any one quarter round it
    const lens = [];
    for (let i = 0; i < n; i += 4) lens.push(gap(pts[i], pts[(i + 4) % n]));
    let least = Infinity;
    for (const m of mids.slice(0, 80)) {
      if (m.room < Math.max(size * DRAWN.room, mids[0].room * 0.3)) break;
      const az = lens.map((_, k) => Math.atan2(m.c[1] - pts[4 * k][1], pts[4 * k][0] - m.c[0]));
      let most = Infinity;
      for (let r = 0; r < 8; r++) {
        const bins = [0, 0, 0, 0];
        for (let i = 0; i < az.length; i++) { const a = az[i] - (r / 8) * span; bins[Math.floor((((a % TAU) + TAU) % TAU) / span) % SECTORS] += lens[i]; }
        most = Math.min(most, Math.max(...bins));
      }
      if (most < least) { least = most; mid = m; }
    }
  }
  if (mid.turns > 0) pts.reverse();              // round the middle the way the road runs: anticlockwise as drawn
  const c = mid.c;
  // laid on the planet: the longitude (unbroken round the loop) and latitude of each point
  const lay = () => {
    const az = [], rho = [];
    for (const p of pts) { rho.push(gap(p, c)); az.push(Math.atan2(c[1] - p[1], p[0] - c[0])); }
    for (let i = 1; i < n; i++) { let d = az[i] - az[i - 1]; d -= TAU * Math.round(d / TAU); az[i] = az[i - 1] + d; }
    let mean = 0, along = 0;
    for (let i = 0; i < n; i++) { const s = gap(pts[i], pts[(i + 1) % n]); mean += rho[i] * s; along += s; }
    mean /= along;
    const s = Math.min(DRAWN.edge / Math.max(...rho), DRAWN.mean / mean) * fit.shrink;   // radians of the planet to a unit of the drawing
    return { az, lat: rho.map((r) => Math.PI / 2 - r * s), s };
  };
  // a corner too tight for the road, as it lies on the planet, is rounded off there, on the planet, and the rest kept
  const laid = lay(), W = Math.round((laid.az[n - 1] - laid.az[0]) / TAU);
  if (Math.abs(W) !== 1) return no('loop');
  let { az, lat } = laid;
  const azAt = (j) => az[((j % n) + n) % n] + W * TAU * Math.floor(j / n);
  for (let it = 0, fewest = Infinity, since = 0; it <= DRAWN.passes; it++) {
    const sharp = new Uint8Array(n), C = [0];
    for (let i = 1; i <= n; i++) {                 // how far along it is on the planet, to measure each bend over the same stretch
      const a = i - 1, b = i % n, d = azAt(i) - azAt(a);
      C.push(C[a] + Math.hypot(d * Math.cos((lat[a] + lat[b]) / 2), lat[b] - lat[a]));
    }
    const step = (j) => C[((j % n) + n) % n + 1] - C[((j % n) + n) % n];
    const ahead = (i, by) => {                    // the point `by` along the planet from i (back when negative)
      let j = i, s = 0;
      while (s < Math.abs(by) && Math.abs(j - i) < n / 4) { s += step(by > 0 ? j : j - 1); j += Math.sign(by); }
      return j;
    };
    let any = false;
    for (let i = 0; i < n; i++) {
      const a = ahead(i, -DRAWN.bend), b = ahead(i, DRAWN.bend), k = Math.cos(lat[i]), la = (j) => lat[((j % n) + n) % n];
      const ax = (azAt(a) - az[i]) * k, ay = la(a) - lat[i], bx = (azAt(b) - az[i]) * k, by = la(b) - lat[i];
      const bend = 2 * Math.abs(ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) * Math.hypot(bx - ax, by - ay) || 1e-12);
      if (bend > KMAX * DRAWN.tight) { sharp[i] = 1; any = true; }
    }
    if (!any) break;
    const left = sharp.reduce((a, b) => a + b, 0);
    if (left < fewest) { fewest = left; since = 0; } else since++;
    if (it === DRAWN.passes || since > DRAWN.stuck) return no('knot');       // a knot too tight to round off (or no nearer after `stuck` goes)
    const near = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (sharp[i]) for (let k = -3 * h; k <= 3 * h; k++) near[((i + k) % n + n) % n] = 1;
    for (let sweep = 0; sweep < 3; sweep++) {
      const az2 = az.slice(), lat2 = lat.slice();
      for (let i = 0; i < n; i++) {
        if (!near[i]) continue;
        let x = 0, y = 0;
        for (let k = -h; k <= h; k++) { const g = h + 1 - Math.abs(k); x += (azAt(i + k) - az[i]) * g; y += lat[((i + k) % n + n) % n] * g; }
        az2[i] = az[i] + x / ((h + 1) * (h + 1)); lat2[i] = y / ((h + 1) * (h + 1));
      }
      az = az2; lat = lat2;
    }
  }
  // where to cut: turned so the cuts fall where the loop runs forward round the middle and bends least, and no quarter
  // holds more road than its samples can carry
  const lenOf = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] + b[1]) / 2), b[1] - a[1]);
  const ringFrom = (start) => {
    let i0 = 0;
    while (i0 < n && az[i0] < start) i0++;
    if (i0 >= n) return null;
    const ring = [];
    for (let k = 0; k <= n; k++) { const i = (i0 + k) % n; ring.push([az[i] - start + (i0 + k >= n ? TAU : 0), lat[i]]); }
    return ring;
  };
  const cutRing = (ring) => {           // the four quarters' points, each from its edge exactly to the next
    const at = (k) => (k < 0 ? [ring[n + k][0] - TAU, ring[n + k][1]] : ring[k]);
    const edge = (k, th) => { const a = at(k - 1), b = at(k), f = (th - a[0]) / ((b[0] - a[0]) || 1e-12); return [th, a[1] + (b[1] - a[1]) * clamp(f, 0, 1)]; };
    const ks = [0], edges = [edge(0, 0)];
    for (let b = 1; b < SECTORS; b++) {
      let k = ks[b - 1];
      while (k < n && ring[k][0] < b * span) k++;
      if (k >= n || k < 1) return null;
      ks.push(k); edges.push(edge(k, b * span));
    }
    ks.push(n); edges.push([TAU, edges[0][1]]);
    const quarters = [];
    for (let s = 0; s < SECTORS; s++) {
      const q = [edges[s], ...ring.slice(ks[s], ks[s + 1]), edges[s + 1]];
      let len = 0;
      for (let k = 1; k < q.length; k++) len += lenOf(q[k - 1], q[k]);
      quarters.push({ q, len });
    }
    return quarters;
  };
  let best = null;
  for (let r = 0; r < 36; r++) {
    const rot = (r / 36) * span, ring = ringFrom(az[0] + rot), quarters = ring && cutRing(ring);
    if (!quarters || Math.max(...quarters.map((q) => q.len)) > DRAWN.most) continue;
    let bad = 0;
    for (let b = 0; b < SECTORS; b++) {
      const th = az[0] + rot + b * span;
      for (let i = 0; i < n; i++) {
        const a = az[i], q = i === n - 1 ? az[0] + TAU : az[i + 1];
        if ((a - th) * (q - th) > 0) continue;
        bad += (q - a <= 0 ? 10 : 0) + 50 * Math.abs(lat[(i + 3) % n] - 2 * lat[i] + lat[(i - 3 + n) % n]);
      }
    }
    if (!best || bad < best.bad) best = { bad, quarters, start: az[0] + rot };
  }
  if (!best) return no('long');
  // where it crosses itself there must be room for a bridge: a few crossings, steep enough, apart; and nowhere may it
  // run by itself closer than two roads' width without crossing
  const flat = [];
  best.quarters.forEach(({ q }, s) => q.forEach((p, k) => { if (k < q.length - 1 || s === SECTORS - 1) flat.push(p); }));
  const L = flat.length, S = [0];
  for (let k = 1; k < L; k++) S.push(S[k - 1] + lenOf(flat[k - 1], flat[k]));
  const loopLen = S[L - 1];
  const along = (a, b) => { const d = Math.abs(S[a] - S[b]); return Math.min(d, loopLen - d); };
  const xings = [], at3 = flat.map(([lo, la]) => [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)]);
  for (let a = 0; a < L - 1; a++) for (let b = a + 2; b < L - 1; b++) {
    if (along(a, b) < DRAWN.apart) continue;
    const p = at3[a], d = sub(at3[b], p);
    if (dot(d, d) > DRAWN.clear * DRAWN.clear) continue;
    const [e1, e2] = frameAt(p), U = sub(at3[a + 1], p), V = sub(at3[b + 1], at3[b]);   // flat on the planet at p
    const dx = dot(d, e1), dy = dot(d, e2), ux = dot(U, e1), uy = dot(U, e2), vx = dot(V, e1), vy = dot(V, e2);
    const den = ux * vy - uy * vx, sA = den ? (dx * vy - dy * vx) / den : -1, sB = den ? (dx * uy - dy * ux) / den : -1;
    const hit = sA >= 0 && sA <= 1 && sB >= 0 && sB <= 1;
    if (!hit && dot(d, d) >= DRAWN.side * DRAWN.side) continue;       // side by side, apart enough: two roads, no bridge
    const near = xings.find((x) => along(a, x.a) < DRAWN.apart && along(b, x.b) < DRAWN.apart);
    const steep = hit ? Math.abs(den) / Math.hypot(ux, uy) / Math.hypot(vx, vy) : 0;
    if (near) { near.steep = Math.max(near.steep, steep); continue; }
    xings.push({ a, b, steep });
  }
  if (xings.length > DRAWN.cross || xings.some((x) => x.steep < Math.sin(DRAWN.square * Math.PI / 180))) return no('tangle');
  const parts = best.quarters.map(({ q }, s) => {
    const lon = q.map((p) => p[0] - (s + 0.5) * span), la = q.map((p) => p[1]), S = [0];
    for (let k = 1; k < q.length; k++) S.push(S[k - 1] + lenOf(q[k - 1], q[k]));
    return { lon, ys: la, S, top: Math.max(...la), low: Math.min(...la), big: 0, crossings: 0 };
  });
  const up = Math.PI / 2 - best.start;            // the longitude the drawing's top lies toward
  const outline = az.map((a, i) => { const r = (Math.PI / 2 - lat[i]) / laid.s; return [-(c[0] + r * Math.cos(a)), c[1] - r * Math.sin(a)]; });
  return { parts, levels: parts.map((q) => q.ys[0]), up: up - TAU * Math.floor(up / TAU), outline };
}
// An O drawn in the road (a small loop where it crosses itself) is kept and made big enough for a car to drift round:
// widened from the crossing, so it still crosses at the same angle. Only the biggest DRAWN.loops are; a curl too small
// to be meant (a shake of the finger) is cut off at its crossing. Closed loop in, closed loop out, n points evenly spaced.
// keep: how many Os to keep (-1: leave the loop as drawn).
function openLoops(pts, n, keep, shrink = 1) {
  if (keep < 0) return { pts, mask: new Uint8Array(pts.length) };
  const m = pts.length, gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), S = [0];
  for (let i = 1; i <= m; i++) S.push(S[i - 1] + gap(pts[i - 1], pts[i % m]));
  const total = S[m];
  // the least loop a car can take, on the screen: the tightest bend the road allows, at about the scale it will be laid
  const cx = pts.reduce((a, p) => a + p[0], 0) / m, cy = pts.reduce((a, p) => a + p[1], 0) / m, rho = pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
  const scale = Math.min(DRAWN.edge / Math.max(...rho), DRAWN.mean / (rho.reduce((a, r) => a + r, 0) / m)) * shrink;
  const need = TAU / (KMAX * DRAWN.tight * scale) * DRAWN.widen;
  const found = [];
  for (let i = 0; i < m; i++) {
    const p = pts[i], q = pts[(i + 1) % m];
    for (let j = i + 2; j < m; j++) {
      if (i === 0 && j === m - 1) continue;
      const r = pts[j], t = pts[(j + 1) % m];
      if (Math.max(r[0], t[0]) < Math.min(p[0], q[0]) || Math.min(r[0], t[0]) > Math.max(p[0], q[0]) || Math.max(r[1], t[1]) < Math.min(p[1], q[1]) || Math.min(r[1], t[1]) > Math.max(p[1], q[1])) continue;
      const den = (q[0] - p[0]) * (t[1] - r[1]) - (q[1] - p[1]) * (t[0] - r[0]);
      if (!den) continue;
      const a = ((r[0] - p[0]) * (t[1] - r[1]) - (r[1] - p[1]) * (t[0] - r[0])) / den, b = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / den;
      if (a < 0 || a >= 1 || b < 0 || b >= 1) continue;
      const len = S[j] - S[i + 1];
      if (len < total * 0.4) found.push({ i, j, len, x: [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a] });
    }
  }
  if (!found.length) return { pts, mask: new Uint8Array(m) };
  found.sort((a, b) => b.len - a.len);
  // how tight the line bends at k (1 / its radius), over a few points either side
  const bendAt = (k, h = 6) => {
    const p = pts[k], a = pts[(k - h + m) % m], c = pts[(k + h) % m], ax = a[0] - p[0], ay = a[1] - p[1], bx = c[0] - p[0], by = c[1] - p[1];
    return 2 * Math.abs(ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) * Math.hypot(bx - ax, by - ay) || 1e-12);
  };
  const least = 1 / (KMAX * DRAWN.tight * scale);
  const cut = new Uint8Array(m), inO = new Uint8Array(m), moved = pts.map((p) => p.slice()), taken = [];
  // A finger draws an o nearly along the line it leaves, so it crosses it too flat for a bridge: the road is turned into
  // it and out of it, either side of the crossing, till the two cross at DRAWN.xAngle, like a ribbon's loop. Each point
  // turns about the crossing, the most at the crossing, less and less away from it, out along the line and round the o.
  const steepen = (o) => {
    const X = o.x, dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), wrapA = (x) => x - TAU * Math.round(x / TAU);
    let area = 0;
    for (let k = o.i + 1; k < o.j; k++) area += (moved[k][0] - X[0]) * (moved[k + 1][1] - X[1]) - (moved[k + 1][0] - X[0]) * (moved[k][1] - X[1]);
    const sgn = Math.sign(area) || 1, into = dir(pts[o.i], pts[o.i + 1]), outOf = dir(pts[o.j], pts[(o.j + 1) % m]);
    const turn = Math.min(DRAWN.xTurn, DRAWN.xAngle - sgn * wrapA(into - outOf));
    if (!(turn > 0)) return;
    const half = (o.j - o.i) / 2, reach = Math.min(half, m / 12);
    const twist = (k, phi) => {
      const p = moved[k], dx = p[0] - X[0], dy = p[1] - X[1], c = Math.cos(phi), sn = Math.sin(phi);
      moved[k] = [X[0] + dx * c - dy * sn, X[1] + dx * sn + dy * c];
    };
    const fade = (d, span) => 1 - smooth(0, span, d);
    for (let d = 0; d < reach; d++) {                                 // along the line, before and after (kept as it is turned)
      const w = fade(d + 0.5, reach), a = (o.i - d + m) % m, b = (o.j + 1 + d) % m;
      twist(a, sgn * turn / 2 * w); twist(b, -sgn * turn / 2 * w);
      inO[a] = inO[b] = 1;
    }
    for (let k = o.i + 1; k <= o.j; k++) {                            // round the o: into it on the way in, out of it at the end
      const from = k - o.i - 0.5, to = o.j + 0.5 - k;
      twist(k, (sgn * turn / 2) * (from < to ? fade(from, half) : -fade(to, half)));
    }
  };
  let kept = 0;
  for (const o of found) {
    if (taken.some(([a, b]) => o.i < b && o.j > a)) continue;            // inside or across one already done
    taken.push([o.i, o.j + 1]);
    if (kept < keep && o.len > need * DRAWN.meant) {
      kept++;
      let tight = 0, f = 1;
      const h = Math.max(6, Math.round((o.j - o.i) / 14));             // over a stretch of the loop: the finger's shake is no bend
      for (let k = o.i + 1; k <= o.j; k++) tight = Math.max(tight, bendAt(k, h));
      // far from the middle the planet squeezes the drawing across (sin r / r), so an O out there is made bigger still
      for (let it = 0; it < 3; it++) {
        let gx = 0, gy = 0;
        for (let k = o.i + 1; k <= o.j; k++) { gx += o.x[0] + (pts[k][0] - o.x[0]) * f; gy += o.x[1] + (pts[k][1] - o.x[1]) * f; }
        const r = Math.hypot(gx / (o.j - o.i) - cx, gy / (o.j - o.i) - cy) * scale, squeeze = Math.max(0.3, r > 1e-3 ? Math.sin(Math.min(r, 3)) / r : 1);
        f = Math.min(DRAWN.grow, Math.max(1, need / squeeze / o.len, tight * least / squeeze * DRAWN.widen));   // no loop grown past `grow`: your drawing keeps its proportions
      }
      for (let k = o.i + 1; k <= o.j; k++) { moved[k] = [o.x[0] + (pts[k][0] - o.x[0]) * f, o.x[1] + (pts[k][1] - o.x[1]) * f]; inO[k] = 1; }
      steepen(o);
    } else for (let k = o.i + 1; k <= o.j; k++) cut[k] = 1;
  }
  const out = [], flag = [];
  moved.forEach((p, k) => { if (!cut[k]) { out.push(p); flag.push(inO[k]); } });
  out.push(out[0]); flag.push(flag[0]);
  let len = 0;
  for (let i = 1; i < out.length; i++) len += gap(out[i - 1], out[i]);
  const res = [], mask = new Uint8Array(n);
  for (let k = 0, j = 0, acc = 0; k < n; k++) {
    const want = (k / n) * len;
    while (j < out.length - 2 && acc + gap(out[j], out[j + 1]) < want) { acc += gap(out[j], out[j + 1]); j++; }
    const f = Math.min(1, (want - acc) / (gap(out[j], out[j + 1]) || 1e-9));
    res.push([out[j][0] + (out[j + 1][0] - out[j][0]) * f, out[j][1] + (out[j + 1][1] - out[j][1]) * f]);
    mask[k] = flag[j] && flag[j + 1] ? 1 : 0;
  }
  return { pts: res, mask };
}
// How unevenly a loop (closed, evenly spaced) turns: the most it turns over a sixteenth of its length, against a
// sixteenth of a whole turn. About 1 for an O, 2 for an egg, 4 and more where it has corners or crosses itself.
function roundness(pts) {
  const m = pts.length, w = Math.max(2, Math.round(m / 16)), dirs = [];
  for (let i = 0; i < m; i++) { const p = pts[i], q = pts[(i + 1) % m]; dirs.push(Math.atan2(q[1] - p[1], q[0] - p[0])); }
  const turn = dirs.map((d, i) => { let t = dirs[(i + 1) % m] - d; t -= TAU * Math.round(t / TAU); return t; });
  let sum = 0, most = 0;
  for (let i = 0; i < w; i++) sum += turn[i];
  for (let i = 0; i < m; i++) { most = Math.max(most, Math.abs(sum)); sum += turn[(i + w) % m] - turn[i]; }
  return most / (TAU / 16);
}
// The AI's tidy drawing of a loop (closed, evenly spaced): its wobbles straightened, its corners rounded; n points again.
// Where the line runs by itself closer than two roads need, without crossing it, the two stretches are eased apart (on
// the screen, at about the scale it will lie on the planet), so a drawing that grazes itself still makes a road.
function spreadLoop(pts, shrink = 1) {
  const m = pts.length, gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const cx = pts.reduce((a, p) => a + p[0], 0) / m, cy = pts.reduce((a, p) => a + p[1], 0) / m, rho = pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
  const scale = Math.min(DRAWN.edge / Math.max(...rho), DRAWN.mean / (rho.reduce((a, r) => a + r, 0) / m)) * shrink;
  const apart = DRAWN.apart / scale, w = 8, at = (i) => ((i % m) + m) % m;
  const xs0 = pts.map((p) => p[0]), ys0 = pts.map((p) => p[1]), size = Math.max(Math.max(...xs0) - Math.min(...xs0), Math.max(...ys0) - Math.min(...ys0));
  const most = size * 0.08, step = size * 0.006;   // no pair is pushed apart further than this, nor any point further than `step` a go
  const crosses = (p, q, r, t) => {
    const den = (q[0] - p[0]) * (t[1] - r[1]) - (q[1] - p[1]) * (t[0] - r[0]);
    if (!den) return false;
    const a = ((r[0] - p[0]) * (t[1] - r[1]) - (r[1] - p[1]) * (t[0] - r[0])) / den, b = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / den;
    return a >= 0 && a < 1 && b >= 0 && b < 1;
  };
  pts = pts.map((p) => p.slice());
  for (let it = 0; it < DRAWN.spread; it++) {
    const S = [0];
    for (let i = 1; i <= m; i++) S.push(S[i - 1] + gap(pts[i - 1], pts[i % m]));
    const total = S[m], along = (i, j) => { const d = Math.abs(S[i] - S[j]); return Math.min(d, total - d); };
    const xs = [];
    for (let i = 0; i < m; i += 2) for (let j = i + 4; j < m; j += 2) if (along(i, j) >= apart / 2 && crosses(pts[i], pts[at(i + 2)], pts[j], pts[at(j + 2)])) xs.push([i, j]);
    const move = pts.map(() => [0, 0]);
    let any = false;
    for (let i = 0; i < m; i += 2) {
      const r = rho[i] * scale, squeeze = Math.max(0.3, r > 1e-3 ? Math.sin(Math.min(r, 3)) / r : 1), need = Math.min(most, DRAWN.side * 1.4 / (scale * squeeze));
      for (let j = i + 2; j < m; j += 2) {
        const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1], d2 = dx * dx + dy * dy;
        if (d2 >= need * need || along(i, j) < apart) continue;
        if (xs.some(([a, b]) => (along(i, a) < apart && along(j, b) < apart) || (along(i, b) < apart && along(j, a) < apart))) continue;
        const d = Math.sqrt(d2) || 1e-9, f = (need - d) / 4;
        any = true;
        for (let k = -w; k <= w; k++) {
          const g = Math.exp(-3 * k * k / (w * w));
          move[at(i + k)][0] -= dx / d * f * g; move[at(i + k)][1] -= dy / d * f * g;
          move[at(j + k)][0] += dx / d * f * g; move[at(j + k)][1] += dy / d * f * g;
        }
      }
    }
    if (!any) break;
    pts = pts.map((p, i) => { const l = Math.hypot(move[i][0], move[i][1]), k = l > step ? step / l : 1; return [p[0] + move[i][0] * k, p[1] + move[i][1] * k]; });
  }
  return pts;
}
function tidyLoop(pts, size, n, loops, tidy = TIDY.drift, shrink = 1) {
  const opened = openLoops(pts, n, loops, shrink), mask = opened.mask;
  pts = opened.pts;
  // an O (a drawing that bends all the way round, with no corner in it) is tidied as an O: smoothed, not made straight
  if (roundness(pts) < DRAWN.round) tidy = TIDY.drawn;
  const m = pts.length, eps = tidy.eps * size, gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const off = (p, a, b) => {                       // how far p is from the line a to b
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (!l) return gap(p, a);
    const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1);
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
  };
  // the corners: from the two points furthest apart, each side kept straight until a point strays more than eps
  let i0 = 0, i1 = 0, far = -1;
  const mx = pts.reduce((s, p) => s + p[0], 0) / m, my = pts.reduce((s, p) => s + p[1], 0) / m;
  pts.forEach((p, i) => { const d = Math.hypot(p[0] - mx, p[1] - my); if (d > far) { far = d; i0 = i; } });
  far = -1;
  pts.forEach((p, i) => { const d = gap(p, pts[i0]); if (d > far) { far = d; i1 = i; } });
  const at = (k) => pts[((k % m) + m) % m], keep = new Set([i0, i1]);
  const span = (a, b) => {                         // a to b, round the loop forward
    if (b - a < 2) return;
    let best = -1, bi = -1;
    for (let k = a + 1; k < b; k++) { const d = off(at(k), at(a), at(b)); if (d > best) { best = d; bi = k; } }
    if (best > eps) { keep.add(((bi % m) + m) % m); span(a, bi); span(bi, b); }
  };
  const lo = Math.min(i0, i1), hi = Math.max(i0, i1);
  span(lo, hi); span(hi, lo + m);
  for (let k = 0; k < m; k += 3) if (mask[k]) keep.add(k);     // an O keeps its own round shape
  const order = [...keep].sort((a, b) => a - b);
  let V = order.map((k) => pts[k]), held = order.map((k) => mask[k]);
  // a corner that hardly turns is no corner
  for (let again = true; again && V.length > 3;) {
    again = false;
    for (let j = 0; j < V.length && V.length > 3; j++) {
      const a = V[(j + V.length - 1) % V.length], b = V[j], c = V[(j + 1) % V.length];
      if (!held[j] && off(b, a, c) < eps * 0.5) { V.splice(j, 1); held.splice(j, 1); again = true; break; }
    }
  }
  if (V.length < 3) return pts;
  // each corner rounded on a curve that leaves the straights where they meet it
  const out = [], v = V.length;
  for (let j = 0; j < v; j++) {
    const a = V[(j + v - 1) % v], b = V[j], c = V[(j + 1) % v], la = gap(a, b), lc = gap(b, c);
    if (!la || !lc) continue;
    const ux = (a[0] - b[0]) / la, uy = (a[1] - b[1]) / la, vx = (c[0] - b[0]) / lc, vy = (c[1] - b[1]) / lc;
    const turn = Math.PI - Math.acos(clamp(ux * vx + uy * vy, -1, 1));
    const d = Math.min(DRAWN.cut * la, DRAWN.cut * lc, tidy.round * size * Math.tan(Math.min(turn, 3.0) / 2));
    const p = [b[0] + ux * d, b[1] + uy * d], q = [b[0] + vx * d, b[1] + vy * d];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, s = 1 - t;
      out.push([s * s * p[0] + 2 * s * t * b[0] + t * t * q[0], s * s * p[1] + 2 * s * t * b[1] + t * t * q[1]]);
    }
  }
  out.push(out[0]);
  let total = 0;
  for (let i = 1; i < out.length; i++) total += gap(out[i - 1], out[i]);
  const res = [];
  for (let k = 0, j = 0, acc = 0; k < n; k++) {
    const want = (k / n) * total;
    while (j < out.length - 2 && acc + gap(out[j], out[j + 1]) < want) { acc += gap(out[j], out[j + 1]); j++; }
    const f = Math.min(1, (want - acc) / (gap(out[j], out[j + 1]) || 1e-9));
    res.push([out[j][0] + (out[j + 1][0] - out[j][0]) * f, out[j][1] + (out[j + 1][1] - out[j][1]) * f]);
  }
  return res;
}

function genPlanet(seed, drawing = null, look = 'drift', world = 'earth') {
  const rnd = mulberry32(seed), lunar = world === 'moon';   // (`lunar`: the Moon, MOON; `moon` is the one in an earth's sky)
  const rint = (a, b, r = rnd) => a + Math.floor(r() * (b - a + 1));
  const pick = (arr, r = rnd) => arr[Math.floor(r() * arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const unit = (r) => {
    const y = r() * 2 - 1, phi = r() * TAU, c = Math.sqrt(1 - y * y);
    return [c * Math.cos(phi), y, c * Math.sin(phi)];
  };
  const mixSeed = (a, b) => (Math.imul(seed + a * 7919, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA6B)) | 0;
  const wrap = (i) => ((i % M) + M) % M;

  const SYL = ['ve', 'lo', 'ra', 'ki', 'no', 'ta', 'mi', 'su', 'el', 'or', 'an', 'zu', 'pa', 'il', 'en', 'dra', 'tha', 'io', 'ka', 'ri', 'mo', 'sa', 'ne', 'ul', 'vi', 'to', 'ya', 'xe', 'bo', 'li'];
  let name = '';
  do {
    name = '';
    const n = rnd() < 0.4 ? 3 : 2;
    for (let i = 0; i < n; i++) name += pick(SYL);
  } while (name.length < 4 || name.length > 7 || /(..)\1/.test(name));
  name = name[0].toUpperCase() + name.slice(1);
  const biome0 = pick(BIOMES), biome = lunar ? MOON_BIOME : biome0;

  const tilt = { a: 0.1 + rnd() * 0.22, p: rnd() * TAU };
  const laid = drawing ? roadOfDrawing(drawing, look) : null, drawn = laid && !laid.fail ? laid : null;   // a road you drew lies round the planet's own pole, unleaned
  if (drawn) tilt.a = 0;
  const freq = 1.5 + rnd() * 0.9, sea = -0.2 + rnd() * 0.18, peak = 0.1 + rnd() * 0.07, vmax = 0.23 + rnd() * 0.03;
  const treeStyle = pick(['pine', 'round', 'mixed']);
  const detail = makeNoise((seed * 7919 + 13) | 0), polar = makeNoise(mixSeed(40, 0)), woodsN = makeNoise(mixSeed(41, 0)), farmN = makeNoise(mixSeed(42, 0));
  const span = TAU / SECTORS, PIECE = M / PIECES;
  // The Moon's craters, a draw of their own: where, how wide (radians) and how deep. A crater's bowl, its rim and the
  // land thrown out round it, as a meteor's dent is drawn (the view's hzDent).
  const craters = [];
  if (lunar) {
    const cr = mulberry32(mixSeed(70, 0));
    for (let n = rint(MOON.craters[0], MOON.craters[1], cr); n > 0; n--) {
      const rad = MOON.rad[0] + Math.pow(cr(), 1.8) * (MOON.rad[1] - MOON.rad[0]);
      craters.push({ c: unit(cr), rad, deep: Math.min(MOON.deep, rad * 0.2), reach: Math.cos(rad * 1.8) });
    }
  }
  let rimNow = 0, bowlNow = 0;                   // craterAt's last place: how near a crater's rim, how far down in its bowl (0 to 1)
  const craterAt = (p) => {
    let h = 0;
    rimNow = bowlNow = 0;
    for (const k of craters) {
      const dt = p[0] * k.c[0] + p[1] * k.c[1] + p[2] * k.c[2];
      if (dt < k.reach) continue;
      const x = Math.acos(Math.min(1, dt)) / k.rad;
      h += x < 1 ? -k.deep * (1 - x * x) + 0.25 * k.deep * x * x * x * x : 0.25 * k.deep * Math.exp(-((x - 1) / 0.32) * ((x - 1) / 0.32));
      if (x < 1) bowlNow = Math.max(bowlNow, 1 - x * x);
      rimNow = Math.max(rimNow, Math.exp(-((x - 1) / 0.22) * ((x - 1) / 0.22)));
    }
    return Math.max(-MOON.deep, h);                // (where two overlap, no deeper than the deepest)
  };
  const centres = Array.from({ length: SECTORS }, (_, s) => [Math.cos(s * span), 0, Math.sin(s * span)]);

  /* the road */
  // Where one quarter meets the next: a straight along the loop at a level of its own, fixed for the planet, so a
  // quarter remade still meets its neighbours. A draw of its own, so the land and the rest are as they were.
  const levelRnd = mulberry32(mixSeed(30, 0));
  const levels = drawn ? drawn.levels.slice() : Array.from({ length: SECTORS }, (_, b) => {
    const base = tilt.a * Math.sin(b * span - span / 2 + tilt.p), room = ROAD_SHAPE.reach * 0.6;
    return clamp((levelRnd() * 2 - 1) * ROAD_SHAPE.level, -room - base, room - base);
  });
  const DEG = Math.PI / 180;
  // Where an arc takes the road: from heading a, turning t (radians, left positive) on a radius 1 / k.
  const arcMove = (a, t, k) => { const s = Math.sign(t) / k; return [s * (Math.sin(a + t) - Math.sin(a)), s * (Math.cos(a) - Math.cos(a + t))]; };
  // A quarter's road, as a turtle drives it: straights and arcs, laid flat along the loop (x, planet radii from the
  // quarter's middle) and across it (y, latitude), from a straight at one level to a straight at the next. Besides its
  // ordinary corners a quarter may have big ones (BIG): a C, a long bend that turns right round, and an O, a loop that
  // turns all the way round and crosses its own road, which a bridge takes over. Null when the draw does not fit;
  // then the caller draws again. `loop` asks for an O.
  const drawCorners = (C, r, ya, yb, X, loop) => {
    const within = ([lo, hi]) => lo + r() * (hi - lo), head = (C.head || ROAD_SHAPE.head) * DEG, least = ROAD_SHAPE.least * DEG;
    const most = C.turn[1] * DEG, hairs = rint(C.C[0], C.C[1], r);
    const c = Math.max(hairs + (loop ? 3 : 2), rint(C.n[0], C.n[1], r) - hairs - (loop ? 2 : 0)), segs = c - 1;
    // which corners are Cs: never the first or the last
    const isC = new Array(c).fill(false);
    for (let n = 0, t = 0; n < hairs && t < 40; t++) { const j = 1 + Math.floor(r() * (c - 2)); if (!isC[j]) { isC[j] = true; n++; } }
    // the straights' headings, one after another: each corner turns between `least` and `most` (a C between BIG.C.turn)
    const pickIn = (H, bands) => {
      const ok = [];
      for (const [lo, hi] of bands) {
        const a = Math.max(lo, H - most), b = Math.min(hi, H + most);
        if (b > a && b > H + least) ok.push([Math.max(a, H + least), b]);
        if (b > a && a < H - least) ok.push([a, Math.min(b, H - least)]);
      }
      const len = ok.reduce((s, [a, b]) => s + b - a, 0);
      if (len <= 0) return null;
      let x = r() * len;
      for (const [a, b] of ok) { if (x <= b - a) return a + x; x -= b - a; }
      return ok[ok.length - 1][1];
    };
    const psi = [];
    let H = 0, sign = r() < 0.5 ? -1 : 1;
    for (let j = 0; j < segs; j++) {
      let h;
      if (isC[j]) h = H - Math.sign(H) * within(BIG.C.turn) * DEG;           // the C turns right round, back over its own run-up
      else {
        const steep = [BIG.C.into[0] * DEG, BIG.C.into[1] * DEG], plain = [0.35 * head, head];
        const band = isC[j + 1] ? steep : plain, mine = sign > 0 ? [band] : [[-band[1], -band[0]]], other = sign > 0 ? [[-band[1], -band[0]]] : [band];
        h = pickIn(H, mine);
        if (h === null) h = pickIn(H, other);
        if (h === null) return null;
        if (r() < 0.8) sign = -Math.sign(h); else sign = Math.sign(h);
      }
      psi.push(h); H = h;
    }
    if (isC[c - 1] || Math.abs(H) < least || Math.abs(H) > most) return null;
    const turns = psi.map((h, j) => h - (j ? psi[j - 1] : 0)).concat([-H]);
    const big = Math.max(...turns.filter((t, j) => !isC[j]).map(Math.abs)) / DEG;
    if (big > C.turn[1] + 0.01 || (!hairs && !loop && big < C.turn[0])) return null;
    const k = turns.map((t, j) => within(isC[j] ? BIG.C.k : C.k));
    // the O: a run in on an easy arc, a straight to where the road will cross itself, the loop, the same straight out over
    // the crossing, and an easy arc back onto the heading it came in on. It goes in the straight that runs most along the loop.
    let host = -1, ring = null;
    if (loop) {
      for (let j = 0; j < segs; j++) if (Math.abs(psi[j]) < BIG.O.along * DEG && (host < 0 || Math.abs(psi[j]) < Math.abs(psi[host]))) host = j;
      if (host < 0) return null;
      const ph = within(BIG.O.lean) * DEG, kO = within(BIG.O.k), kIn = within(BIG.O.kIn), side = r() < 0.5 ? -1 : 1;
      const run = Math.tan(ph) / kO + within(BIG.O.run);
      ring = [{ t: side * ph, k: kIn }, { g: run }, { t: side * (TAU - 2 * ph), k: kO }, { g: run }, { t: side * ph, k: kIn }];
    }
    // where everything but the straights takes the road; the straights then share the rest
    let fx = 0, fy = 0, a = 0;
    const lead = [ROAD_SHAPE.lead + r() * 0.1, ROAD_SHAPE.lead + r() * 0.1];
    fx += lead[0] + lead[1];
    for (let j = 0; j < c; j++) { const [dx, dy] = arcMove(a, turns[j], k[j]); fx += dx; fy += dy; a += turns[j]; }
    if (ring) {
      let ra = psi[host];
      for (const el of ring) {
        if (el.g) { fx += Math.cos(ra) * el.g; fy += Math.sin(ra) * el.g; } else { const [dx, dy] = arcMove(ra, el.t, el.k); fx += dx; fy += dy; ra += el.t; }
      }
    }
    // every straight's length is `sc` times its weight, but for the steepest, solved to end the quarter at its level
    const wt = psi.map(() => 0.6 + r());
    let sy = -1;
    for (let j = 0; j < segs; j++) if (j !== host && (sy < 0 || Math.abs(Math.sin(psi[j])) > Math.abs(Math.sin(psi[sy])))) sy = j;
    if (sy < 0) return null;
    let a0 = 0, a1 = 0;
    for (let j = 0; j < segs; j++) if (j !== sy) { a0 += wt[j] * Math.cos(psi[j]); a1 += wt[j] * Math.sin(psi[j]); }
    const b0 = Math.cos(psi[sy]), b1 = Math.sin(psi[sy]), rx = X - fx, ry = yb - ya - fy, det = a0 * b1 - b0 * a1;
    if (Math.abs(det) < 1e-4) return null;
    const sc = (rx * b1 - b0 * ry) / det, gy = (a0 * ry - a1 * rx) / det;
    const len = psi.map((h, j) => (j === sy ? gy : sc * wt[j]));
    const split = r() * 0.4 + 0.3;                                       // where along its straight the O stands
    for (let j = 0; j < segs; j++) if (!(len[j] >= C.gap) || len[j] > X || (j === host && Math.min(split, 1 - split) * len[j] < BIG.O.room)) return null;
    // walk it, sampled finely
    const xs = [-X / 2], ys = [ya], S = [0], step = 0.002;
    let px = -X / 2, py = ya, dir = 0;
    const put = (x, y) => { S.push(S[S.length - 1] + Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1])); xs.push(x); ys.push(y); };
    const go = (l) => { const n = Math.max(1, Math.ceil(l / step)); for (let i = 1; i <= n; i++) put(px + Math.cos(dir) * l * i / n, py + Math.sin(dir) * l * i / n); px += Math.cos(dir) * l; py += Math.sin(dir) * l; };
    const bend = (t, kk) => {
      const n = Math.max(2, Math.ceil(Math.abs(t) / kk / step)), rr = 1 / kk, sg = Math.sign(t);
      const cxp = px - Math.sin(dir) * rr * sg, cyp = py + Math.cos(dir) * rr * sg;
      for (let i = 1; i <= n; i++) { const an = dir + t * i / n; put(cxp + Math.sin(an) * rr * sg, cyp - Math.cos(an) * rr * sg); }
      dir += t; px = xs[xs.length - 1]; py = ys[ys.length - 1];
    };
    go(lead[0]);
    for (let j = 0; j < c; j++) {
      bend(turns[j], k[j]);
      if (j === segs) break;
      if (j === host) {
        go(len[j] * split);
        for (const el of ring) if (el.g) go(el.g); else bend(el.t, el.k);
        go(len[j] * (1 - split));
      } else go(len[j]);
    }
    go(lead[1]);
    if (Math.hypot(px - X / 2, py - yb) > 0.005) return null;
    // It must keep off its neighbours, and off itself but where it crosses itself, square enough for a bridge.
    const total = S[S.length - 1], ends = BIG.ends;
    for (let i = 0; i < xs.length; i++) {
      if (xs[i] < -X / 2 - 1e-6 || xs[i] > X / 2 + 1e-6) return null;
      if ((S[i] > ends && xs[i] < -X / 2 + 0.1) || (S[i] < total - ends && xs[i] > X / 2 - 0.1)) return null;
    }
    const pts = [];
    for (let i = 0, next = 0; i < xs.length; i++) if (S[i] >= next) { pts.push(i); next = S[i] + 0.01; }
    const crossings = [];
    for (let m = 0; m < pts.length - 1; m++) for (let n = m + 1; n < pts.length - 1; n++) {
      const p = pts[m], q = pts[n];
      if (S[q] - S[p] < BIG.apart) continue;
      const dx = xs[q] - xs[p], dy = ys[q] - ys[p];
      if (dx * dx + dy * dy > BIG.clear * BIG.clear) continue;
      const near = crossings.find((cr) => Math.abs(S[p] - cr.s0) < BIG.apart && Math.abs(S[q] - cr.s1) < BIG.apart);
      // do the two short stretches cross?
      const p2 = pts[m + 1], q2 = pts[n + 1], ux = xs[p2] - xs[p], uy = ys[p2] - ys[p], vx = xs[q2] - xs[q], vy = ys[q2] - ys[q];
      const den = ux * vy - uy * vx, sA = den ? (dx * vy - dy * vx) / den : -1, sB = den ? (dx * uy - dy * ux) / den : -1;
      const hit = sA >= 0 && sA <= 1 && sB >= 0 && sB <= 1;
      if (near) { if (hit) near.hit = Math.abs(den) / Math.hypot(ux, uy) / Math.hypot(vx, vy); continue; }
      crossings.push({ s0: S[p], s1: S[q], hit: hit ? Math.abs(den) / Math.hypot(ux, uy) / Math.hypot(vx, vy) : 0 });
    }
    // every near pass must be a crossing, at a good angle, not too near another, and never by the quarter's ends
    for (const cr of crossings) if (cr.hit < Math.sin(BIG.square * DEG) || cr.s0 < 0.3 || cr.s1 > total - 0.3) return null;
    if (crossings.length > 2) return null;
    return { xs, ys, S, top: Math.max(...ys), low: Math.min(...ys), corners: c, k, big: hairs + (loop ? 1 : 0), hairs, ring: !!loop, crossings: crossings.length };
  };
  // One quarter's own corners and its own land, in a character of its own (ROADS, or TOUGE in Japan). `gen` counts how
  // often the AI has remade it; `area` is the kind of country it is; `loop` asks for an O.
  const makeSector = (s, gen, draw = 0, area = 'forest', loop = null) => {
    const r = mulberry32(mixSeed(s + 1 + draw * 101, gen)), table = COUNTRY[area];
    let roll = r(), kind = Object.keys(table)[0];
    for (const key in table) { if (roll < table[key].odds) { kind = key; break; } roll -= table[key].odds; }
    const ya = levels[s], yb = levels[(s + 1) % SECTORS], base = tilt.a * Math.sin(s * span + tilt.p);
    const cx = Math.cos(base + (ya + yb) / 2), X = span * cx;          // east-west distances shrink away from the equator
    const ring = loop === null ? r() < table[kind].O : loop;
    let shape = null;
    for (let t = 0; t < 160 && !shape; t++) {
      shape = drawCorners(table[kind], r, ya, yb, X, ring && t < 120);
      if (shape && Math.max(Math.abs(base + shape.top), Math.abs(base + shape.low)) > ROAD_SHAPE.reach) shape = null;
    }
    // how far round the planet each point of it is: its steps east are longer away from the equator
    if (shape) {
      const { xs, ys } = shape, lon = new Float64Array(xs.length);
      for (let i = 1; i < xs.length; i++) lon[i] = lon[i - 1] + (xs[i] - xs[i - 1]) / Math.cos(base + (ys[i] + ys[i - 1]) / 2);
      const k = span / lon[xs.length - 1];
      for (let i = 0; i < xs.length; i++) lon[i] = lon[i] * k - span / 2;
      shape.lon = lon;
    }
    return { gen, area, kind, amp: shape ? 1 : 0, ya, yb, cx, shape, noise: makeNoise(mixSeed(s + 11, gen)) };
  };
  // The quarter that owns an angle round the loop, and how far from its middle the angle is.
  const ownerOf = (th) => { const s = wrapTo(Math.round(th / span), SECTORS); let d = th - s * span; d -= TAU * Math.round(d / TAU); return [s, d]; };
  const share = (d) => { d -= TAU * Math.round(d / TAU); return [d >= -span / 2 && d < span / 2 ? 1 : 0, d]; };
  // Where a quarter's road is, d of the way through it (as an angle round the loop from its middle): how far round
  // from its middle, and its latitude off the loop's lean. Its samples are spread evenly along its road. Without its
  // corners, an easy S from level to level; `amp` takes it part of the way from that to its corners.
  const easeAt = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const placeOf = (sec, d) => {
    const plain = sec.ya + (sec.yb - sec.ya) * easeAt(clamp(d / span + 0.5, 0, 1));
    if (!sec.shape || !sec.amp) return [d, plain];
    const { lon, ys, S } = sec.shape, u = clamp(d / span + 0.5, 0, 1) * S[S.length - 1];
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= u) lo = m; else hi = m; }
    const f = clamp((u - S[lo]) / ((S[hi] - S[lo]) || 1), 0, 1), x = lon[lo] + (lon[hi] - lon[lo]) * f, y = ys[lo] + (ys[hi] - ys[lo]) * f;
    return [d + Math.min(1, sec.amp) * (x - d), plain + sec.amp * (y - plain)];
  };
  const LAT_MOST = drawn ? 1.53 : 1.1;           // how near a pole the road may run: a drawn road goes round its pole
  const layTrack = (sectors, i0) => {
    const P = new Array(M), T = new Array(M), B = new Array(M), ds = new Array(M), cum = new Array(M + 1);
    let off = 0;                                   // how far any sample strays round the loop from its own place, in samples
    for (let i = 0; i < M; i++) {
      const th = TAU * (i + i0) / M, [s, d] = ownerOf(th), [dl, y] = placeOf(sectors[s], d), lon = th + dl - d;
      const lat = clamp(tilt.a * Math.sin(lon + tilt.p) + y, -LAT_MOST, LAT_MOST);
      const c = Math.cos(lat);
      P[i] = [c * Math.cos(lon), Math.sin(lat), c * Math.sin(lon)];
      off = Math.max(off, Math.abs(dl - d) * M / TAU);
    }
    cum[0] = 0;
    for (let i = 0; i < M; i++) {
      const a = P[i], b = P[(i + 1) % M];
      ds[i] = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      cum[i + 1] = cum[i] + ds[i];
    }
    for (let i = 0; i < M; i++) {
      const n = P[i];
      let t = sub(P[(i + 1) % M], P[(i - 1 + M) % M]);
      t = norm(sub(t, scale(n, dot(t, n))));
      T[i] = t; B[i] = cross(n, t);            // B points to the driver's left
    }
    let K = new Array(M);
    for (let i = 0; i < M; i++) K[i] = dot(sub(T[(i + 1) % M], T[(i - 1 + M) % M]), B[i]) / (ds[(i - 1 + M) % M] + ds[i]);
    K = blur(K, 3, 2);                         // signed curvature, positive turns left
    return { P, T, B, K, ds, cum, L: cum[M], off: Math.ceil(off) };
  };
  // Too tight for the road width: soften the waves of the quarter that bends there, and lay it again.
  const soften = (sectors, i0, only, limit = KMAX) => {
    let tr = null;
    for (let it = 0; it < 24; it++) {
      tr = layTrack(sectors, i0);
      const hit = new Array(SECTORS).fill(false);
      let any = false;
      for (let i = 0; i < M; i++) {
        if (Math.abs(tr.K[i]) <= limit) continue;
        const s = ownerOf(TAU * (i + i0) / M)[0];
        if (only != null && s !== only) continue;
        hit[s] = any = true;
      }
      if (!any) break;
      for (let s = 0; s < SECTORS; s++) if (hit[s]) sectors[s].amp *= 0.88;
    }
    return tr;
  };
  const wrapTo = (i, n) => ((i % n) + n) % n;
  // A quarter must be drivable with plain neighbours too (only their easy S from level to level).
  const alone = (sectors, q) => sectors.map((sec, s) => (s === q ? sec : Object.assign({}, sec, { amp: 0 })));
  const SOLO = KMAX * 0.9;                       // a quarter on its own keeps a little in hand for its neighbours
  const tight = (tr, i0, q, limit) => tr.K.some((k, i) => Math.abs(k) > limit && share(TAU * (i + i0) / M - q * span)[0] > 0);
  const findCorners = (K) => {
    const at = [];
    for (let i = 0; i < M; i++) {
      const a = Math.abs(K[i]);
      if (a < 2.4) continue;
      let top = Math.abs(K[(i - 1 + M) % M]) < a;
      for (let d = -8; d <= 8 && top; d++) if (d && Math.abs(K[(i + d + M) % M]) > a) top = false;
      if (top) at.push(i);
    }
    return at;
  };
  // How the fastest AI drives it: as fast as its tyres allow in each bend, braking before it and
  // accelerating out of it as hard as its car can.
  const profile = (st) => {
    const v = st.K.map((k) => Math.min(vmax, Math.sqrt(DRIVE.aiGrip / Math.max(Math.abs(k), 0.1))));
    for (let j = 2 * M - 1; j >= 0; j--) { const i = j % M, nx = v[(i + 1) % M]; v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * DRIVE.aiBrake * st.ds[i])); }
    for (let j = 0; j < 2 * M; j++) { const i = j % M, pv = (i + M - 1) % M; v[i] = Math.min(v[i], Math.sqrt(v[pv] * v[pv] + 2 * DRIVE.aiPower * st.ds[pv])); }
    st.v = blur(v, 2, 1);
    st.calm = blur(st.K.map(Math.abs), 8, 1);
    st.cornerAt = findCorners(st.K);
  };
  const lapOf = (st) => { let t = 0; for (let i = 0; i < M; i++) t += st.ds[i] / st.v[i]; return t; };
  // The endless run's checkpoints: one at the middle of each quarter, where passing it sets the AI to work on the far side.
  const gatesOf = (st) => Array.from({ length: SECTORS }, (_, s) => wrap(s * M / SECTORS - st.i0));
  const timeBetween = (st, a, b) => { let t = 0; for (let i = a; i !== b; i = (i + 1) % M) t += st.ds[i] / st.v[i]; return t; };
  const lengthBetween = (st, a, b) => { let s = 0; for (let i = a; i !== b; i = (i + 1) % M) s += st.ds[i]; return s; };
  const bonusShare = (n) => Math.max(RUN.least, RUN.bonus - RUN.fade * n);
  const arcLen = (st, a, n) => { let s = 0; for (let j = 0; j < n; j++) s += st.ds[wrap(a + j)]; return s; };

  /* the land: sea, beaches, rolling plains and mountains. The road runs on flat land, on a bridge or in a tunnel. */
  // A road you drew shapes its planet (`fit`): land all along the road and in the loop it closes, the open sea further
  // out, where the land's own hills still break through as islands. Worked out once, on a grid round the pole (the
  // drawing's middle) laid out as the drawing was, by the angle from the pole and the longitude.
  let fit = null;
  const landOfRoad = (P) => {
    const N = FIT.n, G = FIT.reach, cell = 2 * G / N, ring = [], flat = [];
    for (let i = 0; i < M; i += 4) {
      const p = P[i], r = Math.acos(clamp(p[1], -1, 1)), a = Math.atan2(p[2], p[0]);
      ring.push(p); flat.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    const field = new Float32Array((N + 1) * (N + 1));
    for (let gy = 0; gy <= N; gy++) for (let gx = 0; gx <= N; gx++) {
      const X = -G + gx * cell, Y = -G + gy * cell, r = Math.hypot(X, Y), a = Math.atan2(Y, X), sr = Math.sin(r);
      const q = [sr * Math.cos(a), Math.cos(r), sr * Math.sin(a)];
      let best = -2;
      for (const p of ring) { const d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; if (d > best) best = d; }
      const d = Math.acos(Math.min(1, best));
      let inn = false;
      for (let i = 0, j = flat.length - 1; i < flat.length; j = i++) {
        const [xi, yi] = flat[i], [xj, yj] = flat[j];
        if ((yi > Y) !== (yj > Y) && X < (xj - xi) * (Y - yi) / (yj - yi) + xi) inn = !inn;
      }
      field[gy * (N + 1) + gx] = FIT.road * (1 - smooth(FIT.shore[0], FIT.shore[1], d)) + (inn ? FIT.infield : -FIT.deep * smooth(FIT.sea[0], FIT.sea[1], d));
    }
    return (p) => {
      const r = Math.acos(clamp(p[1], -1, 1));
      if (r >= G - cell) return -FIT.deep;
      const a = Math.atan2(p[2], p[0]), fx = (r * Math.cos(a) + G) / cell, fy = (r * Math.sin(a) + G) / cell;
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, k = iy * (N + 1) + ix;
      return (field[k] * (1 - tx) + field[k + 1] * tx) * (1 - ty) + (field[k + N + 1] * (1 - tx) + field[k + N + 2] * tx) * ty;
    };
  };
  const levelOf = (sectors, p) => {              // above 0 is land
    let sum = 0, land = 0, sq = 0, rest = 1;
    for (let s = 0; s < SECTORS; s++) {
      const c = centres[s], d = p[0] * c[0] + p[2] * c[2];
      if (d <= 0) continue;
      const w = d * d, n = sectors[s].noise(p, freq);
      rest -= w; land += w * n; sum += w * (sectors[s].area === 'ocean' ? -OCEAN.deep : n); sq += w * w;
    }
    const wet = oceanOf(sectors, p);              // the sea sinks only the land of its own quarters (and near the poles, its share)
    if (rest > 0.001) { const n = polar(p, freq); land += rest * n; sum += rest * (wet ? n * (1 - wet) - OCEAN.deep * wet : n); sq += rest * rest; }
    const lv = sum / Math.sqrt(sq) - sea + (fit ? fit(p) * (1 - wet) : 0);
    // (the Moon: where an earth's sea would be, flat plains a shade darker; the land a little lower than an earth's)
    if (lunar) return 0.06 + (lv >= 0 ? lv * 0.8 : Math.max(-0.035, lv * 0.25));
    if (!wet) return lv;
    const high = land / Math.sqrt(sq) - sea + (fit ? fit(p) : 0);   // the land as it stood: its mountains stay up as islands
    return lv + (high - lv) * smooth(OCEAN.isle, OCEAN.isle + OCEAN.coast, high);
  };
  // Where a mountain stands up out of the sea, and well up its side (for what stood there to stay on it).
  const isleOf = (st, p) => { const g = terrainOf(st, p); return !g.water && g.v > OCEAN.isle + OCEAN.coast && g.d > HW + 0.06; };
  // How Japanese the land is here, 0 to 1: the quarters' kinds, each weighed by how near its middle the place is.
  const shareOf = (sectors, p, area) => {
    let sum = 0, all = 0;
    for (let s = 0; s < SECTORS; s++) {
      const c = centres[s], d = p[0] * c[0] + p[2] * c[2];
      if (d <= 0) continue;
      const w = Math.pow(d, AREA.sharp);
      all += w; if (sectors[s].area === area) sum += w;
    }
    if (all > 1e-6) return sum / all;
    return sectors.filter((sec) => sec.area === area).length / SECTORS;     // at the poles, a share of all four
  };
  const areaOf = (sectors, p) => shareOf(sectors, p, 'japan');
  // and how far out in the open sea, 0 to 1 (none of it unless some quarter is sea)
  const anyOcean = (sectors) => sectors.some((sec) => sec.area === 'ocean');
  const oceanOf = (sectors, p) => (anyOcean(sectors) ? shareOf(sectors, p, 'ocean') : 0);
  // The nearest point of the road: how far it is, and which sample. Only samples at about the same longitude can be near
  // (give or take how far any strays from its own place round the loop, where the road turns back on itself).
  const nearest = (st, p) => {
    const P = st.P, flat = Math.sqrt(p[0] * p[0] + p[2] * p[2]);
    let w = M >> 1;
    if (flat > 0.36) w = Math.min(w, Math.ceil((0.17 + Math.asin(0.36 / flat)) * M / TAU) + st.off);
    const ic = Math.round(Math.atan2(p[2], p[0]) * M / TAU) - st.i0;
    let best = -2, bi = 0;
    for (let j = -w, i = wrap(ic - w); j <= w; j += 4) {          // every 4th sample in the window, then the ones round the best
      const q = P[i], d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      if (d > best) { best = d; bi = i; }
      i += 4; if (i >= M) i -= M;
    }
    for (let k = -3, b0 = bi; k <= 3; k++) {
      if (!k) continue;
      const i = (b0 + M + k) % M, q = P[i], d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      if (d > best) { best = d; bi = i; }
    }
    const q = P[bi], t = st.T[bi], far = Math.acos(Math.min(1, best));
    const along = (p[0] - q[0]) * t[0] + (p[1] - q[1]) * t[1] + (p[2] - q[2]) * t[2];
    return { d: far < 0.3 ? Math.sqrt(Math.max(0, far * far - along * along)) : far, i: bi };
  };
  const terrainOf = (st, p) => {
    const near = nearest(st, p), d = near.d, i = near.i;
    let bank = 0.12 - 5 * Math.max(0, d - (HW + 0.02));                 // the road's own strip of land, falling away gently on both sides
    if (d < 0.1 || (anyOcean(st.sectors) && oceanOf(st.sectors, p) > 0.5)) bank -= (1 - st.bank[i]) * 0.7;   // no strip of land under a bridge
    const lv = Math.max(levelOf(st.sectors, p), bank), jp = areaOf(st.sectors, p);
    if (lv < 0) return { water: true, h: -0.05 * Math.sqrt(Math.min(1, -lv / 0.4)), v: lv, d, i, jp };   // a short beach, then the seabed falls away
    const open = smooth(HW + 0.025, HW + 0.13, d);                         // 0 beside the road, 1 in open country
    const hills = 0.012 * smooth(0.05, 0.3, lv) * (0.6 + 0.4 * detail(p, 12.2));
    const ridge = 1 - Math.abs(detail(p, 15));                           // sharp crests, soft valleys
    const peaks = Math.pow(smooth(0.2, 0.7, lv), 1.5) * peak * (0.4 + 0.6 * ridge * ridge) * (1 + (AREA.peaks - 1) * jp);
    let h = (hills + peaks + (lunar ? MOON.lift + craterAt(p) : 0)) * open, top = h, tint = h;
    const over = d < 0.2 ? st.hill[i] : 0, gorge = d < CANYON.back[1] ? st.gorge[i] : 0;
    // `tint` is the height the land is coloured by: a tunnel's hill stays green and a canyon's rims stay rock, with no
    // snow cap on either, as the country round them is coloured.
    if (over > 0) {                               // the hill a tunnel runs under, and the cutting down to its mouths
      const mount = TUNNEL.hill * over * (1 - smooth(0.06, 0.17, d)) * (0.84 + 0.16 * detail(p, 18.6)) * smooth(0.02, 0.2, lv);
      top = Math.max(h, mount);
      tint = Math.max(h, Math.min(mount, peak * 0.18));
      const floor = Math.min(0, st.E[i]) - 0.003;
      h = floor + (top - floor) * smooth(HW + 0.015, HW + 0.0375, d);
    } else if (gorge > 0) {                       // a canyon: the land stands high either side, and falls sheer to the road
      const mount = CANYON.high * gorge * (1 - smooth(CANYON.back[0], CANYON.back[1], d)) * (0.78 + 0.22 * detail(p, 16.3));
      top = Math.max(h, mount);
      tint = Math.max(h, Math.min(mount, peak * 0.4));
      h = -0.003 + (top + 0.003) * smooth(CANYON.wi - 0.004, CANYON.wo, d);
    }
    if (!lunar) return { water: false, h, top, tint, v: lv, d, i, jp };
    // on the Moon a crater's rim shows pale (coloured as if higher) and its floor dark (as the plains)
    return { water: false, h, top, tint: tint + rimNow * MOON.bright * open, v: lv + (0.03 - lv) * Math.min(1, bowlNow * 1.6) * open, d, i, jp };
  };

  /* what stands on the road: bridges over water, a tunnel and corner signs, worked out piece by piece */
  const deckTop = (len) => clamp(0.05 + 0.06 * len, 0.055, 0.07);     // how high a bridge's deck stands: longer bridges a little higher
  const nearStart = (i, pad = 0) => i > M - 70 - pad || i < 24 + pad;     // the grid and the line stay plain
  const cellOf = (st, i) => Math.floor(wrap(i + st.i0) / PIECE);
  // Where the road crosses itself: the two samples (one on each way, the first the earlier on the lap) and how square
  // the crossing is (the sine of its angle). Samples are filed by place, so only near ones are compared.
  const crossingsOf = (st) => {
    const P = st.P, T = st.T, B = st.B, cells = new Map(), F = 20, key = (p) => (Math.floor(p[0] * F) + 64) * 16384 + (Math.floor(p[1] * F) + 64) * 128 + Math.floor(p[2] * F) + 64;
    for (let i = 0; i < M; i++) { const k = key(P[i]), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
    const out = [];
    for (let i = 0; i < M; i++) {
      const p = P[i], cx = Math.floor(p[0] * F), cy = Math.floor(p[1] * F), cz = Math.floor(p[2] * F);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const l = cells.get((cx + x + 64) * 16384 + (cy + y + 64) * 128 + cz + z + 64);
        if (l) for (const j of l) {
          if (j <= i || j - i < 40 || M - (j - i) < 40) continue;
          const q = P[j];
          if (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) > 0.03) continue;
          // the two short stretches from i and from j, flat on the ground at i: do they cross?
          const at = (v) => [dot(sub(v, p), T[i]), dot(sub(v, p), B[i])];
          const [ax, ay] = at(P[(i + 1) % M]), [bx, by] = at(q), [cx2, cy2] = at(P[(j + 1) % M]), vx = cx2 - bx, vy = cy2 - by;
          const den = ax * vy - ay * vx;
          if (!den) continue;
          const sA = (bx * vy - by * vx) / den, sB = (bx * ay - by * ax) / den;
          if (sA < 0 || sA >= 1 || sB < 0 || sB >= 1) continue;
          if (out.some((c) => Math.abs(c.i - i) < 20 && Math.abs(c.j - j) < 20)) continue;
          out.push({ i, j, sin: Math.abs(den) / Math.hypot(ax, ay) / Math.hypot(vx, vy) });
        }
      }
    }
    return out;
  };
  // A crossing can be bridged only if one of its ways is clear of the grid.
  const clearOfStart = (tr) => crossingsOf(tr).every(({ i, j }) => [i, j].some((x) => {
    for (let d = -50; d <= 50; d++) if (nearStart(wrap(x + d))) return false;
    return true;
  }));
  // Where bridges follow one another on the road with their ramps meeting, it stays up between their decks: each sample
  // of a run of bridge (on) is raised to the lower of the highest before it and the highest after it in that run, and
  // the corners of what was filled are rounded off, so the road neither dips into a V nor kinks onto a ramp. A run of
  // one bridge alone (up, level, down) is left as it is.
  const levelBetween = (E, on) => {
    let s0 = 0;
    while (s0 < M && on[s0]) s0++;
    if (s0 === M) return;
    for (let j = 0; j < M;) {
      const a = wrap(s0 + j);
      if (!on[a]) { j++; continue; }
      let n = 0;
      while (n < M && on[wrap(a + n)]) n++;
      const before = new Float32Array(n), after = new Float32Array(n);
      for (let k = 0, m = 0; k < n; k++) before[k] = m = Math.max(m, E[wrap(a + k)]);
      for (let k = n - 1, m = 0; k >= 0; k--) after[k] = m = Math.max(m, E[wrap(a + k)]);
      let lo = -1, hi = -1;
      for (let k = 0; k < n; k++) {
        const i = wrap(a + k), up = Math.min(before[k], after[k]);
        if (up > E[i] + 1e-5) { E[i] = up; if (lo < 0) lo = k; hi = k; }
      }
      if (lo >= 0) {                               // rounded: a few passes of a short average over it and its edges
        const from = Math.max(1, lo - OVER.round), to = Math.min(n - 2, hi + OVER.round), was = new Float32Array(to - from + 3);
        for (let pass = 0; pass < OVER.round; pass++) {
          for (let k = from - 1; k <= to + 1; k++) was[k - from + 1] = E[wrap(a + k)];
          for (let k = from; k <= to; k++) E[wrap(a + k)] = Math.max(0, (was[k - from] + 2 * was[k - from + 1] + was[k - from + 2]) / 4);
        }
      }
      j += n;
    }
  };
  const masks = (st) => {
    const E = new Float32Array(M), bank = new Float32Array(M).fill(1), tun = new Float32Array(M), hill = new Float32Array(M), gorge = new Float32Array(M);
    const on = new Uint8Array(M);                  // the road on a bridge or its ramps (on its walls, or its deck)
    for (const cell of st.cells) {
      if (!cell) continue;
      for (const br of cell.bridges) {             // a ramp up from the land, a level deck over the water (or the road), a ramp down
        const ramp = br.ramp || BRIDGE_RAMP, total = br.n + ramp * 2, top = br.over ? br.top : deckTop(br.len);
        for (let j = 0; j <= total; j++) { const i = wrap(br.a - ramp + j); E[i] = Math.max(E[i], top * smooth(0, ramp, j) * smooth(0, ramp, total - j)); if (j > 0 && j < total) on[i] = 1; }
        if (!br.over) for (let j = -3; j < br.n + 3; j++) { const i = wrap(br.a + j); bank[i] = Math.min(bank[i], 1 - smooth(0, 3, Math.min(j + 3, br.n + 2 - j))); }
      }
    }
    // Two bridges whose ramps meet (an overpass beside a bridge over water) are one run of bridge: the road stays up
    // between their decks, as high as the lower of them, instead of dipping down into a V and up again. Only where the
    // road stands on one of them all the way between, so it is never left in the air over the land.
    levelBetween(E, on);
    for (const cell of st.cells) {
      if (!cell) continue;
      if (cell.tunnel) {                           // the road sinks into a cutting, runs under a hill, and climbs out again
        const { a, n } = cell.tunnel, cut = TUNNEL.cut;
        for (let j = -cut - 8; j <= n + cut + 8; j++) {
          const i = wrap(a + j), sink = smooth(-cut, -2, j) * smooth(-cut, -2, n - j);
          if (sink > 0) E[i] = Math.min(E[i], -TUNNEL.dip * sink);   // only in its cutting: a bridge's ramp just before it comes down whole, not cut off
          hill[i] = Math.max(hill[i], smooth(-cut - 8, -2, j) * smooth(-cut - 8, -2, n - j));
          if (j >= -4 && j <= n + 4) tun[i] = Math.max(tun[i], smooth(0, 4, Math.min(j + 4, n + 4 - j)));
        }
      }
      if (cell.canyon) {                           // rock walls rise beside the road, and fall back at its ends
        const { a, n } = cell.canyon, ramp = CANYON.ramp;
        for (let j = -ramp; j <= n + ramp; j++) { const i = wrap(a + j); gorge[i] = Math.max(gorge[i], smooth(-ramp, 0, j) * smooth(-ramp, 0, n - j)); }
      }
    }
    st.E = E; st.bank = bank; st.tun = tun; st.hill = hill; st.gorge = gorge;
  };
  const features = (st, cells, r) => {
    const { P, B, K } = st, doing = new Set(cells);
    st.nat = P.map((p) => levelOf(st.sectors, p));
    // out in the open sea (none on a planet without) the road keeps to its own strip of land, a causeway, all the way
    const open = anyOcean(st.sectors) ? P.map((p) => oceanOf(st.sectors, p) > 0.5) : null;
    const wet = (i) => st.nat[i] < -0.04;
    // every stretch of road that would lie in the sea
    const runs = [];
    let s0 = 0;
    while (s0 < M && wet(s0)) s0++;
    for (let j = 0; s0 < M && j < M;) {
      const i = (s0 + j) % M;
      if (!wet(i)) { j++; continue; }
      let n = 0;
      while (n < M && wet((i + n) % M)) n++;
      runs.push({ a: i, n, len: arcLen(st, i, n) });
      j += n;
    }
    // A tunnel never crosses from one block of two pieces into the next: a far-side rebuild remakes whole blocks,
    // so the road under a kept tunnel never moves. A bridge may reach over: it is laid again with the new road.
    const blockAt = (c) => wrap((c >> 1) * 2 * PIECE - st.i0), BLOCK = 2 * PIECE;
    const reach = (x) => ({ a: wrap(x.a - (x.ramp || BRIDGE_RAMP)), n: x.n + (x.ramp || BRIDGE_RAMP) * 2 });       // a bridge with its ramps
    const overlaps = (x, y) => wrap(y.a - x.a) <= x.n || wrap(x.a - y.a) <= y.n;
    const kept = [];
    st.cells.forEach((cell, c) => { if (cell && !doing.has(c)) kept.push(...cell.bridges.map(reach)); });
    // and no new causeway climbs under an overpass that is kept: the road under it stays at the height it was built for
    st.cells.forEach((cell, c) => { if (cell && !doing.has(c)) for (const br of cell.bridges) if (br.over) kept.push({ a: wrap(br.under - OVER.keep), n: 2 * OVER.keep }); });
    for (const c of cells) st.cells[c] = { bridges: [], tunnel: null, canyon: null, signs: [], o: r() };
    // stretches of sea close together make one bridge, over the island between them
    const joined = [];
    for (const run of runs) {
      const last = joined[joined.length - 1];
      if (last && wrap(run.a - (last.a + last.n)) < BRIDGE_RAMP * 2 + 6) { last.n = wrap(run.a + run.n - last.a); last.len = arcLen(st, last.a, last.n); }
      else joined.push(Object.assign({}, run));
    }
    for (const run of joined) {
      // a stretch that reaches out into the open sea keeps to its causeway, however long: no bridges out there
      if (open) { let sea = false; for (let j = 0; j < run.n && !sea; j++) sea = open[wrap(run.a + j)]; if (sea) continue; }
      const c = cellOf(st, run.a + (run.n >> 1)), all = reach(run);
      if (!doing.has(c) || run.len < 0.05 || run.len > 0.6 || kept.some((k) => overlaps(k, all))) continue;   // a puddle needs no bridge; a sea gets a causeway
      let plain = true;
      for (let j = 0; j <= all.n && plain; j++) if (nearStart(wrap(all.a + j))) plain = false;
      if (plain) { st.cells[c].bridges.push(run); kept.push(all); }
    }
    masks(st);
    // Where the road crosses itself, one way goes over the other on a bridge: the way that bends least round the
    // crossing, but never on the grid. A crossing in a piece kept keeps its bridge.
    const busy = new Uint8Array(M);
    for (const { i, j, sin } of crossingsOf(st)) {
      for (const x of [i, j]) for (let d = -OVER.keep; d <= OVER.keep; d++) busy[wrap(x + d)] = 1;
      const span = (x, ds) => Math.ceil((2 * HW + OVER.margin) / sin / ds);
      const ways = [[j, i], [i, j]].map(([up, low]) => {
        const n = span(up, st.ds[up]);
        let under = 0;                                 // the road below at its highest under the deck (it may be climbing a causeway)
        for (let d = -(n >> 1) - 4; d <= (n >> 1) + 4; d++) under = Math.max(under, st.E[wrap(low + d)]);
        const lay = (ramp) => {
          const from = wrap(up - (n >> 1) - ramp);
          let bend = 0, plain = true;
          for (let d = 0; d <= n + 2 * ramp; d++) { const x = wrap(from + d); bend = Math.max(bend, Math.abs(K[x])); if (nearStart(x)) plain = false; }
          return { up, low, n, bend, plain, ramp, top: under + OVER.clear };
        };
        // Over a road that is up on a bridge itself, the deck stands that much higher: its ramps are as much longer, so
        // they climb no steeper than any other overpass's (shorter again only where the long ones would reach the grid).
        let w = lay(under > OVER.deck ? Math.round(OVER.ramp * (under + OVER.clear) / OVER.clear) : OVER.ramp);
        while (!w.plain && w.ramp > OVER.ramp) w = lay(Math.max(OVER.ramp, w.ramp - 4));
        return w;
      }).filter((w) => w.plain).sort((x, y) => x.bend - y.bend);
      if (!ways.length) continue;
      const { up, low, n, ramp, top } = ways[0], c = cellOf(st, up);
      if (!doing.has(c)) continue;
      const a = wrap(up - (n >> 1));
      st.cells[c].bridges.push({ a, n, len: arcLen(st, a, n), over: true, ramp, up, under: low, top });
    }
    masks(st);
    st.busy = busy;
    // In Japan, a canyon in most blocks: rock walls each side of the bendiest stretch of dry road there, for drifting.
    // It keeps inside its block, like a tunnel, and clear of crossings and bridges.
    const banks = (i) => [-1, 1].every((side) => levelOf(st.sectors, norm(add(P[i], scale(B[i], side * CANYON.back[0])))) > 0.04);
    const firm = (i) => st.nat[i] > 0.04 && st.bank[i] === 1 && st.E[i] === 0 && !busy[i] && !nearStart(i, 10) && banks(i);   // land on both sides
    for (const c0 of cells) {
      if (c0 % 2 || r() > CANYON.odds) continue;
      const a = blockAt(c0), mid = wrap(a + (BLOCK >> 1));
      if (areaOf(st.sectors, st.P[mid]) < AREA.japan) continue;
      const foot = CANYON.ramp + 2, want = rint(CANYON.n[0], CANYON.n[1], r);
      let best = null;
      for (let j = foot; j < BLOCK - foot;) {
        const i = wrap(a + j);
        if (!firm(i)) { j++; continue; }
        let n = 0;
        while (j + n < BLOCK - foot && firm(wrap(a + j + n))) n++;
        if (n >= CANYON.n[0]) {
          const len = Math.min(n, want);
          for (let s0 = 0; s0 + len <= n; s0 += 4) {               // the bendiest stretch of the run
            let bend = 0;
            for (let d = 0; d < len; d++) bend += Math.abs(K[wrap(i + s0 + d)]);
            if (!best || bend > best.bend) best = { a: wrap(i + s0), n: len, bend };
          }
        }
        j += n;
      }
      if (best) st.cells[cellOf(st, best.a + (best.n >> 1))].canyon = { a: best.a, n: best.n };
    }
    masks(st);
    // At most one tunnel in each block, through the longest stretch of dry, inland road there.
    const dry = (i) => st.nat[i] > 0.1 && st.bank[i] === 1 && st.E[i] === 0 && !busy[i] && !st.gorge[i] && Math.abs(K[i]) < 12 && !nearStart(i, 6);
    const foot = 8, room = TUNNEL.cut + 1;       // the hill's foot stays inside the block; the cuttings need dry land too
    for (const c0 of cells) {
      if (c0 % 2 || r() > 0.9) continue;
      const a = blockAt(c0);
      let best = null;
      for (let j = foot; j < BLOCK - foot;) {
        const i = wrap(a + j);
        if (!dry(i)) { j++; continue; }
        let n = 0;
        while (j + n < BLOCK - foot && dry(wrap(a + j + n))) n++;
        if (!best || n > best.n) best = { a: i, n };
        j += n;
      }
      if (!best || best.n < room * 2 + 16) continue;
      const most = best.n - room * 2, perUnit = best.n / arcLen(st, best.a, best.n);
      const n = Math.max(16, Math.min(most, Math.round(perUnit * (0.09 + r() * 0.08))));
      const at = wrap(best.a + room + Math.floor(r() * (most - n + 1)));
      st.cells[cellOf(st, at + (n >> 1))].tunnel = { a: at, n };
    }
    masks(st);
    for (const c of cells) {
      const cell = st.cells[c], a = wrap(c * PIECE - st.i0);
      r();                                       // once the draw for a boost pad (there are none now): still made, so every planet stays as it was
      const sharp = st.cornerAt.filter((i) => cellOf(st, i) === c && Math.abs(K[i]) >= 6.4 && !st.hill[i] && !st.gorge[i] && Math.abs(st.E[i]) < 0.004 && !nearStart(i))
        .sort((x, y) => Math.abs(K[y]) - Math.abs(K[x])).slice(0, 2);
      for (const i of sharp) {
        const p = norm(add(P[i], scale(B[i], (K[i] > 0 ? -1 : 1) * (HW + 0.03))));      // on the outside of the bend
        if (!terrainOf(st, p).water) cell.signs.push({ i, p });
      }
    }
  };

  /* the living world: the land filled in. Villages with streets, pavements and lamps; farms with their fields; forests,
     meadows with bushes, grass and flowers; rocks up high; landmarks; herds that roam; boats on their rounds. All kept
     off the road and the beach and clear of each other. `inside` says which part of the planet to fill, `part` about
     how much of the planet that is, `holes` which groups were taken away there (their room is filled in again). */
  // Where forests and farms are: fixed for the planet, so the ground's colour can follow them too.
  const zoneOf = (p) => ({ woods: woodsN(p, 2.3), farm: farmN(p, 1.8) });
  const along = (c, f, s) => norm(add(scale(c, Math.cos(s)), scale(f, Math.sin(s))));   // s along the great circle from c heading f
  const across = (p, f) => norm(cross(p, f));                                            // to the left of heading f
  const offset = (p, f, x, y) => norm(add(p, add(scale(f, x), scale(across(p, f), y))));  // x ahead, y to the left
  const turnTo = (p, f) => norm(sub(f, scale(p, dot(f, p))));                             // a heading made to lie along the ground at p
  const grow = (st, within, part, r, holes = new Set()) => {
    const decor = st.decor, CELL = 0.04, SMALL = 0.02, small = new Map(), wide = [];
    // Out in the open sea nothing is built and nothing grazes: the road's strip of land there keeps only what grows on it
    // (planted along both verges first), and the boats and dolphins round it. `inside` is where anything may go.
    const wild = anyOcean(st.sectors) ? (p) => oceanOf(st.sectors, p) > 0.5 : () => false;
    const inside = (p) => within(p) && !wild(p);
    // What already stands where: small things in a hash of cells, big ones in a list.
    const cellKey = (x, y, z) => (x + 32) * 4096 + (y + 32) * 64 + (z + 32);
    const hold = (p, rad) => {
      if (rad > SMALL) { wide.push({ p, c: rad }); return; }
      const k = cellKey(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL)), list = small.get(k);
      if (list) list.push({ p, c: rad }); else small.set(k, [{ p, c: rad }]);
    };
    const clear = (p, rad) => {
      for (const o of wide) if (dot(p, o.p) > Math.cos(rad + o.c)) return false;
      const reach = Math.ceil((rad + SMALL) / CELL), x = Math.floor(p[0] / CELL), y = Math.floor(p[1] / CELL), z = Math.floor(p[2] / CELL);
      for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (let k = -reach; k <= reach; k++) {
        const list = small.get(cellKey(x + i, y + j, z + k));
        if (list) for (const o of list) if (dot(p, o.p) > Math.cos(rad + o.c)) return false;
      }
      return true;
    };
    for (const d of decor) hold(d.p, d.rad);
    for (const cell of st.cells) for (const sg of cell.signs) hold(sg.p, 0.015);
    for (const w of st.ways) { for (const p of w.pts) hold(p, w.w + w.walk); if (w.square) hold(w.square, LIFE.street.plaza); }
    for (const f of st.fields) for (const p of f.cover) hold(p, f.cr);
    for (const cy of (st.cities || []).concat(st.airports || [])) for (const p of cy.cover) hold(p, cy.cr);
    for (const h of st.herds) for (const p of h.spots) hold(p, 0.006);
    const holeList = [...holes];
    const fillable = (p) => within(p) || holeList.some((g) => dot(p, g.at) > Math.cos(g.ext));
    const somewhere = (where = inside) => { for (let t = 0; t < 30; t++) { const p = unit(r); if (where(p)) return p; } return null; };
    const ground = (p) => terrainOf(st, p);
    const offRoad = (g, rad) => g.d >= HW + rad + 0.0125 && !(g.d < HW + 0.07 && st.hill[g.i] > 0);
    const plain = (g) => g.h < 0.02 && g.v > 0.09, flat = (g) => g.h < 0.03 && g.v > 0.07;
    const rockLine = peak * 0.22;
    const many = (a, b) => Math.max(1, Math.round(rint(a, b, r) * part * R * R));   // the land's room grows as the square of the radius
    const byRoad = (a, b) => Math.max(1, Math.round(rint(a, b, r) * part * R));     // and the road's length as the radius
    const few = (a, b) => Math.round((a + r() * (b - a)) * part * R * R);         // how many of a big thing, over all the land: none in a small part
    const between = ([lo, hi]) => lo + r() * (hi - lo);           // somewhere in a [least, most] range from LIFE
    // The height a building stands at: a little above the lowest ground under it, so it never floats. Null on water.
    const baseOf = (p, rad) => {
      const [t, s] = frameAt(p);
      let lo = Infinity, hi = -Infinity;
      for (const [x, y] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) {
        const g = ground(norm(add(p, add(scale(t, x * rad), scale(s, y * rad)))));
        if (g.water) return null;
        lo = Math.min(lo, g.h); hi = Math.max(hi, g.h);
      }
      return { e: lo + (hi - lo) * 0.3, steep: hi - lo };
    };
    // A place for one thing: clear of the rest, on dry land off the road, and as `ok` wants it.
    const site = (rad, ok, around, spread, keepOut = 0.0125) => {
      for (let t = 0; t < 30; t++) {
        const p = around ? norm(add(around, scale(unit(r), spread * (0.25 + r())))) : somewhere();
        if (!p || !inside(p) || !clear(p, rad)) continue;
        const g = ground(p);
        if (g.water || g.d < HW + rad + keepOut || (g.d < HW + 0.07 && st.hill[g.i] > 0) || !ok(g, p)) continue;
        return { p, g };
      }
      return null;
    };
    // Something that stands on its own footing: a building or a landmark.
    const raise = (type, rad, ok, extra, around, spread, keepOut) => {
      for (let t = 0; t < 4; t++) {
        const at = site(rad, ok, around, spread, keepOut);
        if (!at) return null;
        const b = baseOf(at.p, rad);
        if (!b || b.steep > 0.018 * Math.max(1, rad / 0.04)) continue;      // a wide thing (a farm's barn) may stand on rougher ground: it sits down into it
        const d = Object.assign({ type, p: at.p, e: b.e, rad, yaw: r() * TAU, o: r(), s: 1 }, typeof extra === 'function' ? extra(at.p, at.g) : extra);
        decor.push(d); hold(at.p, rad);
        return d;
      }
      return null;
    };
    const group = (at, ext, kind) => ({ at, ext, kind });

    /* villages: a main street, sometimes cross streets that meet it at a paved square (a fountain in the first), houses
       facing the streets, pavements and lamps. A street's pavements run on round its dead ends, so they never stop short;
       one end of the main street runs on as a lane to the race road where it can, and a chapel closes the other.
       People stroll along the pavements. */
    const ST = LIFE.street;
    const layStreet = (c, f, half) => {                      // the street's points, trimmed where the ground stops being good
      const good = (s) => {
        const p = along(c, f, s), g = ground(p);
        return !g.water && g.v > 0.06 && g.h < 0.034 && g.d > HW + ST.w + ST.walk + 0.025 && !(st.hill[g.i] > 0 && g.d < HW + 0.11) && inside(p) && clear(p, ST.w + ST.walk) ? p : null;
      };
      const ahead = [], behind = [];
      for (let s = 0; s <= half; s += ST.step) { const p = good(s); if (!p) break; ahead.push(p); }
      for (let s = -ST.step; s >= -half; s -= ST.step) { const p = good(s); if (!p) break; behind.push(p); }
      return behind.reverse().concat(ahead);
    };
    // Where the road runs on the ground, plain, away from the start: a lane may join it there.
    const joinable = (i) => {
      if (nearStart(i, ST.lane.calm)) return false;
      for (let j = -ST.lane.calm; j <= ST.lane.calm; j++) { const k = wrap(i + j); if (st.E[k] !== 0 || st.tun[k] > 0 || st.hill[k] > 0 || st.bank[k] !== 1) return false; }
      return true;
    };
    // A lane on from the last of `pts` to the race road: it turns toward the nearest stretch of road, never tighter than a
    // street can, and stops just outside the kerb. `others` are the village's other points, which it keeps clear of. Null where it cannot.
    const laneFrom = (pts, others) => {
      const n = pts.length, out = [], room = 2 * (ST.w + ST.walk), edge = HW + ST.lane.join;
      let p = pts[n - 1], h = turnTo(p, sub(p, pts[n - 2])), gp = ground(p);
      for (let k = 0; k < ST.lane.most; k++) {
        const to = roadTo(p, gp), aim = turnTo(p, sub(to ? to.q : st.P[gp.i], p));   // (toward where it may join, squarely)
        const a = Math.atan2(dot(cross(h, aim), p), dot(h, aim)), turn = clamp(a, -ST.lane.turn, ST.lane.turn);
        h = norm(add(scale(h, Math.cos(turn)), scale(cross(p, h), Math.sin(turn))));
        const q = along(p, h, ST.step), g = ground(q);
        if (g.d <= edge) {                                   // at the kerb: the lane ends on it, meeting the road squarely enough
          const end = norm(lerp(p, q, clamp((gp.d - edge) / Math.max(1e-6, gp.d - g.d), 0, 1)));
          if (!joinable(g.i) || Math.abs(dot(h, st.T[g.i])) > ST.lane.slant || !inside(end)) return null;
          out.push(end);
          return out;
        }
        if (g.water || g.h > ST.lane.high || (st.hill[g.i] > 0 && g.d < HW + 0.11) || !inside(q)) return null;
        if (!clear(q, ST.w + ST.walk) || others.some((o) => dot(q, o) > Math.cos(room))) return null;
        out.push(q); p = q; gp = g; h = turnTo(q, h);
      }
      return null;
    };
    const villages = [], stages = [], farms = [];
    const jpAt = (p) => areaOf(st.sectors, p) > AREA.japan, JP = LIFE.japan;

    /* The plan (LIFE.plan): nothing is built on its own. Each building is one of a group laid out by rules (a village's
       streets and plots, a farm's yard, a landmark with its own few buildings), and each group is joined to the rest by a
       street, a lane or a footpath: on to the race road, into a lane already laid, or at a gate, the free end of a
       village street, which then runs on into the lane. A group that cannot be joined so is not built. */
    const PL = LIFE.plan, EDGE = HW + ST.lane.join, gates = [], LANES = ['lane'], PATHS = ['lane', 'path'];
    const apart = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));
    const gateOf = (w, e) => {
      const n = w.pts.length, end = w.pts[e ? n - 1 : 0], out = turnTo(end, sub(end, w.pts[e ? n - 2 : 1]));
      return { p: end, out, aim: along(end, out, PL.gate), w, e, g: w.g, used: false };
    };
    const addGates = (ways) => { for (const w of ways) if (!w.kind && w.ends && w.pts.length > 2) for (const e of [0, 1]) if (w.ends[e] === 'cap') gates.push(gateOf(w, e)); };
    addGates(st.ways);                                   // the streets already laid (a far side remade keeps the rest)
    // Where a lane may meet the race road (see joinable), and the nearest such place to p (its ground gp): the lane
    // makes for a point just off the kerb there (`a`), then turns in square to the road.
    const joinOK = Uint8Array.from({ length: M }, (_, i) => (joinable(i) ? 1 : 0));
    const roadTo = (p, gp) => {
      let i = -1, bc = -2;
      for (let j = -90; j <= 90; j += 3) { const k = wrap(gp.i + j); if (!joinOK[k]) continue; const c = dot(p, st.P[k]); if (c > bc) { bc = c; i = k; } }
      if (i < 0) return null;
      const side = dot(sub(p, st.P[i]), st.B[i]) < 0 ? -1 : 1, a = norm(add(st.P[i], scale(st.B[i], side * (EDGE + PL.approach))));
      const d = apart(p, a);
      return d < PL.approach * 1.5 ? { kind: 'road', gap: gp.d - EDGE, q: st.P[i], i } : { kind: 'road', gap: d + PL.approach, q: a, i };
    };
    // The nearest of the network from p (its ground gp), but for the group's own: the race road, a lane (`into`: the
    // kinds of way it may run into), or a gate with nothing standing in it.
    const targetOf = (p, gp, own, into = LANES) => {
      let best = roadTo(p, gp) || { kind: 'none', gap: Infinity, q: st.P[gp.i] };
      for (const w of st.ways) {
        if (w.g === own || !into.includes(w.kind)) continue;
        for (const q of w.pts) { const d = apart(p, q) - w.w; if (d < best.gap) best = { kind: 'lane', gap: d, q, w }; }
      }
      for (const gt of gates) {
        if (gt.used || gt.g === own) continue;
        const d = apart(p, gt.aim);
        if (d < best.gap && clear(gt.aim, PL.lane)) best = { kind: 'gate', gap: d, q: gt.aim, gt };
      }
      return best;
    };
    // within reach of the network, and not right on it
    const reach = (p, g, into) => { const t = targetOf(p, g, null, into); return t.gap > PL.reach[0] && t.gap < PL.reach[1]; };
    const TURNS = [0, -1 / 3, 1 / 3, -2 / 3, 2 / 3, -1, 1], SHARP = [-1.6, 1.6, -2.3, 2.3, -3, 3];   // (SHARP: only where none of the rest will do)
    // A lane from p0 (setting off along h0; `from`: points it carries on from) into the network: its points and what it
    // reaches, or null. Step by step it heads for the nearest of the network, turning no more than PL.turn (more only
    // where nothing else will do) and climbing no steeper than PL.grade (`grade`; so up a hill it winds), over dry land,
    // clear of all that stands and of `avoid` (the group's own, not built yet), never back over itself; it meets the
    // race road square on, just outside the kerb, on a plain stretch, and a street only at its end, coming in along it.
    const laneTo = (p0, h0, o = {}) => {
      const half = o.w || PL.lane, avoid = o.avoid || [], into = o.into || LANES, rise = (o.grade || PL.grade) * ST.step * R, near = Math.cos(ST.step * 0.75);
      const g0 = ground(p0);
      if (g0.water || !inside(p0)) return null;
      const pts = o.from ? o.from.slice() : [p0];
      const free = (q, g) => !g.water && inside(q) && !(st.hill[g.i] > 0 && g.d < HW + 0.11) && clear(q, half)
        && avoid.every((a) => dot(q, a.p) < Math.cos(a.rad + half)) && pts.every((x, k) => k === pts.length - 1 || dot(q, x) < near);
      let p = p0, gp = g0, h = h0 ? turnTo(p0, h0) : null;
      for (let k = 0; k < (o.most || PL.most); k++) {
        const t = targetOf(p, gp, o.g, into);
        if (t.kind === 'none') return null;
        if (t.kind !== 'road' && t.gap < half + ST.step * 1.2) {           // at a lane (on to its edge) or a gate (on to the street's end)
          if (t.kind === 'gate' && dot(turnTo(t.gt.p, sub(p, t.gt.p)), t.gt.out) < 0.3) return null;
          const ends = t.kind === 'gate' ? [t.q, t.gt.p] : [norm(lerp(p, t.q, clamp(1 - t.w.w / Math.max(1e-6, apart(p, t.q)), 0, 1)))];
          let last = gp, from = p;
          for (const e of ends) {
            const ge = ground(e), d = apart(from, e);
            if (ge.water || Math.abs(ge.h - last.h) > rise * Math.max(1, d / ST.step)) return null;
            if (d > ST.step * 0.3) { pts.push(e); last = ge; from = e; }
          }
          return { pts, t };
        }
        if (!h) h = turnTo(p, sub(t.q, p));
        let best = null;
        for (const s of TURNS.concat(SHARP)) {
          if (best && Math.abs(s) > 1) break;
          const a = s * (o.turn || PL.turn), hh = norm(add(scale(h, Math.cos(a)), scale(cross(p, h), Math.sin(a))));
          const q = along(p, hh, ST.step), g = ground(q), climb = Math.abs(g.h - gp.h);
          if (g.d <= EDGE) {                                              // the race road: the lane ends at its kerb, where it may
            if (!joinable(g.i) || Math.abs(dot(hh, st.T[g.i])) > ST.lane.slant || climb > rise) continue;
            const end = norm(lerp(p, q, clamp((gp.d - EDGE) / Math.max(1e-6, gp.d - g.d), 0, 1)));
            if (!inside(end)) continue;
            best = { q: end, g, done: true };
            break;
          }
          if (climb > rise || !free(q, g)) continue;
          const score = apart(q, t.q) + PL.bend * Math.abs(s) + PL.climb * climb / rise;
          if (!best || score < best.score) best = { q, g, hh, score };
        }
        if (!best) return null;
        pts.push(best.q);
        if (best.done) return { pts, t: { kind: 'road', i: best.g.i } };
        p = best.q; gp = best.g; h = turnTo(p, best.hh);
      }
      return null;
    };
    // A lane laid: held, and noted where it joins (the group it runs into, `to`; at a gate the street's end opens on to
    // it, a street kept from before copied rather than changed). `start`: what its first end is (a farm's yard, ...).
    const layLane = (got, g, o = {}) => {
      const t = got.t, w = { pts: got.pts, w: o.w || PL.lane, walk: 0, g, at: got.pts[0], o: (o.rnd || r)(), people: [], ends: [o.start || 'cap', t.kind === 'road' ? 'road' : 'join'],
        square: null, kind: o.kind || 'lane', to: t.kind === 'lane' ? t.w.g : t.kind === 'gate' ? t.gt.g : null };
      if (o.yard) w.yard = o.yard;
      if (t.kind === 'gate') {
        const gt = t.gt, i = st.ways.indexOf(gt.w), sw = Object.assign({}, gt.w, { ends: gt.w.ends.slice() });
        sw.ends[gt.e] = 'join';
        if (i >= 0) st.ways[i] = sw;
        for (const x of gates) if (x.w === gt.w) x.w = sw;
        gt.used = true;
        w.gate = { g: gt.g, e: gt.e, p: gt.p };
      }
      for (const p of w.pts) hold(p, w.w);
      st.ways.push(w);
      return w;
    };
    // A building planned: may it stand at p (room, dry ground off the road, not too steep)? Its footing, or null.
    const lot = (p, rad, steep = 0.016) => {
      if (!inside(p) || !clear(p, rad)) return null;
      const g = ground(p);
      if (g.water || !offRoad(g, rad)) return null;
      const b = baseOf(p, rad);
      return b && b.steep <= steep ? b : null;
    };
    const build = (list, g) => { for (const d of list) { decor.push(Object.assign({ o: r(), s: 1, g }, d)); hold(d.p, d.rad); } };
    // How far a building reaches across its face and from front to back (planet radii): a house by its size, the rest by
    // their models (half of each, scene units) at the size they are drawn
    const FOOT = { barn: [0.017, 0.024], silo: [0.0094, 0.0094], greenhouse: [0.022, 0.015], shed: [0.017, 0.021], factory: [0.032, 0.022] };
    const footOf = (type, x) => (type === 'house' || type === 'jhouse' ? [x.w, x.d].map((v) => v * (type === 'jhouse' ? 0.67 : 0.53) / R)
      : FOOT[type].map((v) => v * (x.s || 1) * (TRUE[type] || 1) / R));
    // A yard round O (radius PL.yard, its way in toward -f): its buildings round it, each facing in, the way in left
    // open. Each at its angle from f (left positive), stepped out till it is clear of the others; one that must be there
    // (`need`) and cannot, and there is no yard.
    const yardOf = (O, f, items) => {
      const made = [];
      for (const it of items) {
        const [, hd] = footOf(it.type, it.x), rad = Math.max(...footOf(it.type, it.x)) * 0.92;
        let p = null;
        for (let dist = PL.yard + hd, n = 0; n < 5 && !p; n++, dist += 0.006) {
          const q = offset(O, f, Math.cos(it.at) * dist, Math.sin(it.at) * dist);
          if (made.every((m) => apart(q, m.p) > m.rad + rad + 0.003)) p = q;
        }
        const b = p && lot(p, rad, 0.02);
        if (!b) { if (it.need) return null; continue; }
        made.push(Object.assign({ type: it.type, p, e: b.e, rad, yaw: yawOf(p, turnTo(p, sub(O, p))) }, it.x));
      }
      return made;
    };
    // the way from p to the nearest of the network
    const toward = (p, g, into) => turnTo(p, sub(targetOf(p, g, null, into).q, p));

    /* Japan's own, first while there is room: a snow-capped volcano, and shrine gates over the race road on its straighter
       stretches. The volcano is a mountain of its own, so it stands where nothing is built: on open land well inland and
       far from the road, the land round its foot kept clear (no village or farm comes up against it). */
    stages.push(() => {
      const V = JP.volcano, cones = decor.filter((d) => d.type === 'volcano').map((d) => d.p);
      for (let n = many(...V.n); n > 0; n--) {
        let best = null;
        for (let k = 0; k < 60; k++) {
          const p = somewhere();
          if (!p || !jpAt(p)) continue;
          const g = ground(p);
          if (g.water || g.v < 0.1 || g.h > 0.03 || g.d < HW + V.rad + V.out || !clear(p, V.rad + V.ring) || cones.some((c) => apart(p, c) < V.alone)) continue;
          const b = baseOf(p, V.rad);
          if (!b || b.steep > 0.018) continue;
          const score = g.v + Math.min(g.d, 0.4);
          if (!best || score > best.score) best = { p, b, score };
        }
        if (!best) break;
        decor.push({ type: 'volcano', p: best.p, e: best.b.e, rad: V.rad, yaw: r() * TAU, o: r(), s: between(V.s) });
        cones.push(best.p);
        hold(best.p, V.rad + V.ring);
      }
      const checks = gatesOf(st);
      for (let n = byRoad(...JP.gate.n), tries = 0; n > 0 && tries < 80 * R; tries++) {
        const i = Math.floor(r() * M), p = st.P[i];
        if (nearStart(i, 20) || st.E[i] !== 0 || st.tun[i] > 0 || st.hill[i] > 0 || st.bank[i] !== 1 || Math.abs(st.K[i]) > JP.gate.bend) continue;
        if (!inside(p) || !jpAt(p) || !clear(p, JP.gate.room) || checks.some((gi) => Math.abs(wrap(i - gi + M / 2) - M / 2) < JP.gate.clear)) continue;
        decor.push({ type: 'roadTorii', p, e: 0, rad: JP.gate.rad, yaw: yawOf(p, st.T[i]), o: r(), s: 1 });
        hold(p, JP.gate.room);
        n--;
      }
    });
    /* cities: a grid of tall buildings in blocks of two by two, with streets between the blocks and a pavement round
       each, on wide dry ground clear of the road; the tallest stand in the middle. A lane runs from the end of one of
       its streets to the race road: where none can, no city. A size that finds no room gives way to the next smaller. */
    const CT = LIFE.city, CITY_COVER = 0.019;
    const cityAt = ([nx, ny]) => {
      if (r() < 0.5) [nx, ny] = [ny, nx];
      const bx = nx / 2, by = ny / 2, B = 2 * CT.lot + 2 * CT.walk, P = B + CT.street, X = bx * P + CT.street, Y = by * P + CT.street;
      const step = P / 2, most = CT.floors[1] + (CT.floors[2] - CT.floors[1]) * Math.sqrt(nx * ny / 192);
      for (let tries = 0; tries < 24; tries++) {
        const c = somewhere();
        if (!c || !plain(ground(c))) continue;
        const f = turnTo(c, unit(r)), left = across(c, f), at = (x, y) => norm(add(c, add(scale(f, x), scale(left, y))));
        // the ground under all of it: dry, low, off the road, clear of what stands already; each block about level
        const cover = [];
        let ok = true;
        for (let x = -X / 2; x <= X / 2 + 1e-9 && ok; x += step) for (let y = -Y / 2; y <= Y / 2 + 1e-9 && ok; y += step) {
          const p = at(x, y), g = ground(p);
          if (!inside(p) || g.water || g.v < 0.05 || g.h > 0.05 || !offRoad(g, 0.02) || !clear(p, CITY_COVER)) ok = false;
          else cover.push(p);
        }
        if (!ok) continue;
        const blocks = [];
        for (let i = 0; i < bx && ok; i++) for (let j = 0; j < by && ok; j++) {
          const x = (i - (bx - 1) / 2) * P, y = (j - (by - 1) / 2) * P;
          let lo = Infinity, hi = -Infinity;
          for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const h = ground(at(x + u * B / 2, y + v * B / 2)).h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
          if (hi - lo > 0.022) ok = false;
          blocks.push([x, y]);
        }
        if (!ok) continue;
        const g = group(c, Math.hypot(X, Y) / 2 + 0.03, 'city'), J = jpAt(c), top = ST.lift + ST.curb;
        // a lane on to the race road, from the end of a street: worked out before the city holds its ground
        const others = blocks.map(([x, y]) => at(x, y));
        let lane = null;
        const tryLane = (a, b) => {
          if (ground(b).d - HW - ST.lane.join > ST.lane.most * ST.step) return;   // too far from the road for a lane to reach it
          const got = laneFrom([a, b], others);
          if (got && (!lane || got.length < lane.length - 1)) lane = [b, ...got];
        };
        for (const sd of [1, -1]) {
          for (let j = 0; j <= by; j++) { const y = (j - by / 2) * P; tryLane(at(sd * (X / 2 - step), y), at(sd * X / 2, y)); }
          for (let i = 0; i <= bx; i++) { const x = (i - bx / 2) * P; tryLane(at(x, sd * (Y / 2 - step)), at(x, sd * Y / 2)); }
        }
        if (!lane) continue;                       // a city that cannot be driven to is not built
        for (const p of cover) hold(p, CITY_COVER);
        // the buildings, four to a block, the tallest in the middle; now and then a little park toward the edge
        blocks.forEach(([x, y]) => {
          for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const lx = x + u * CT.lot / 2, ly = y + v * CT.lot / 2, p = at(lx, ly);
            const mid = Math.max(0, 1 - Math.hypot(lx / (X / 2), ly / (Y / 2)) / 1.25);   // 1 in the middle, 0 out at the corners
            if (r() < CT.park * (1 - mid)) {
              decor.push({ type: J ? 'sakura' : 'round', p, e: ground(p).h + top, rad: CT.lot * 0.4, yaw: r() * TAU, o: r(), s: 0.32 + r() * 0.1, c: rint(0, 2, r), g });
              continue;
            }
            const fl = Math.max(CT.floors[0], Math.round((CT.floors[0] + (most - CT.floors[0]) * mid * mid) * (0.7 + r() * 0.55)));
            const b = baseOf(p, CT.lot * 0.5);
            decor.push({ type: 'tower', p, e: b ? b.e - b.steep * 0.3 : ground(p).h, rad: CT.lot * 0.5, yaw: yawOf(p, f), o: r(),
              w: CT.lot * between(CT.fill) * R, d: CT.lot * between(CT.fill) * R, fl, hh: fl * CT.floor, c: rint(0, 2, r), v: rint(0, 3, r), g });
          }
          // a street lamp on one corner of each block's pavement
          const lp = at(x + (B - CT.walk) / 2, y + (B - CT.walk) / 2);
          decor.push({ type: J ? 'lantern' : 'lamp', p: lp, e: ground(lp).h + top, rad: 0.002, yaw: yawOf(lp, scale(left, -1)), o: r(), s: 1, g });
        });
        st.cities.push({ c, f, left, X, Y, P, B, blocks, cover, cr: CITY_COVER, g, size: [nx, ny] });
        if (lane) {
          const w = { pts: lane, w: CT.street / 2, walk: CT.walk, g, at: c, o: r(), people: [], ends: ['square', 'road'], square: null };
          for (const p of w.pts) hold(p, w.w + w.walk);
          st.ways.push(w);
        }
        return true;
      }
      return false;
    };
    stages.push(() => {
      const all = CT.odds.reduce((a, b) => a + b, 0);
      for (let t = few(...CT.n); t > 0; t--) {
        let x = r() * all, k = 0;
        while (k < CT.odds.length - 1 && x > CT.odds[k]) { x -= CT.odds[k]; k++; }
        while (k >= 0 && !cityAt(CT.sizes[k])) k--;
      }
    });
    /* an airport: one at most on a planet, laid out square (LIFE.airport): a runway, a taxiway beside it with links
       between the two, an apron beyond where planes stand parked, and along its back a hangar, the terminal and the
       control tower, a windsock out by the runway. A lane runs on from a forecourt behind the terminal into the
       network: where none can, no airport. On wide, level, dry land clear of all, picked in an order of its own (`ra`),
       so the rest of the planet is laid as it would be wherever the airport is not. */
    const AP = LIFE.airport;
    stages.push(() => {
      if (!st.airports) st.airports = [];
      if (st.airports.length) return;
      const ra = mulberry32(mixSeed(91, decor.length + 7 * st.ways.length));
      const L2 = AP.len / 2, ay0 = AP.taxiAt + AP.taxi, ay1 = ay0 + AP.apron[1], yLo = AP.sock[1] - 0.02, yHi = ay1 + 0.01;
      const mid = (yLo + ay1 + AP.hangar[1] * 2) / 2;          // the middle of all of it, across: where it is centred
      // where to look first: low open land with the most room round it (how far out it stays open, in eight ways)
      const open = (p) => { if (!inside(p)) return false; const g = ground(p); return !g.water && g.v >= 0.012 && g.h < 0.04 && offRoad(g, AP.cover) && clear(p, AP.cover); };
      const spots = [];
      for (let t = 0; t < AP.looks; t++) {
        const p = unit(ra);
        if (!inside(p)) continue;
        const g = ground(p);
        if (g.water || g.v < 0.05 || g.v > 0.24 || g.h > 0.02 || !offRoad(g, 0.12)) continue;   // (lowland: higher, the hills rise)
        const [t1, s1] = frameAt(p);
        let room = Infinity;
        for (let k = 0; k < 8 && room >= AP.room; k++) {           // (given up on as soon as one way is too short)
          const a = k * TAU / 8, h = add(scale(t1, Math.cos(a)), scale(s1, Math.sin(a)));
          let x = 0;
          for (const reach of [0.1, 0.16, 0.22, 0.28]) { if ((reach > room && x >= AP.room) || !open(along(p, h, reach))) break; x = reach; }
          room = Math.min(room, x);
        }
        if (room >= AP.room) spots.push({ p, score: room - 4 * g.h });
      }
      spots.sort((u, v) => v.score - u.score);
      const fits = (c, f) => {                                   // all of it laid round c, the runway along f: its ground, or null
        const left = across(c, f), at = (x, y) => norm(add(c, add(scale(f, x), scale(left, y - mid))));
        for (const [x, y] of [[-L2, yLo], [L2, yLo], [-L2, yHi], [L2, yHi], [0, ay1 + AP.hangar[1]]]) { const p = at(x, y); if (ground(p).water || !inside(p)) return null; }
        let lo = Infinity, hi = -Infinity;                       // the runway level along its length
        for (let x = -L2; x <= L2 + 1e-9; x += AP.step) for (const y of [-AP.half, AP.half]) {
          const g = ground(at(x, y));
          if (g.water) return null;
          lo = Math.min(lo, g.h); hi = Math.max(hi, g.h);
        }
        if (hi - lo > AP.level) return null;
        const cover = [];                                        // and all of its ground dry, low, off the road and clear
        for (let x = -L2 - 0.02; x <= L2 + 0.02 + 1e-9; x += AP.step) for (let y = yLo; y <= yHi + 1e-9; y += AP.step) {
          const p = at(x, y), g = ground(p);
          if (!inside(p) || g.water || g.v < 0.012 || g.h > 0.04 || !offRoad(g, AP.cover) || !clear(p, AP.cover)) return null;
          cover.push(p);
        }
        return { c, f, left, at, cover };
      };
      const build = ({ c, f, left, at, cover }) => {             // its buildings, its planes and its lane: false where they cannot be
        // the buildings along the back: each on a lot of its own, facing the apron
        const toApron = scale(left, -1), list = [];
        for (const [type, [x, behind, rad]] of [['hangar', AP.hangar], ['terminal', AP.terminal], ['controlTower', AP.tower]]) {
          const p = at(x, ay1 + behind), b = lot(p, rad, 0.032);
          if (!b) return false;
          list.push({ type, p, e: b.e, rad, yaw: yawOf(p, toApron) });
        }
        // a forecourt behind the terminal (or failing that off one end of the apron), and the lane on from it, clear of
        // the airfield and its buildings
        const g = group(c, L2 + 0.1, 'airport'), avoid = list.map((d) => ({ p: d.p, rad: d.rad * 0.8 })).concat(cover.map((p) => ({ p, rad: AP.cover })));
        let court = null, got = null;
        for (const [x, y, h] of [[AP.terminal[0], ay1 + AP.terminal[1] + 0.05, left], [L2 + 0.05, (ay0 + ay1) / 2, f], [-L2 - 0.05, (ay0 + ay1) / 2, scale(f, -1)]]) {
          const q = at(x, y), lane = lot(q, 0.02, 0.03) && laneTo(q, h, { g, avoid, most: AP.lane });
          if (lane) { court = q; got = lane; break; }
        }
        if (!got) return false;
        // the planes parked on the apron, noses to the terminal (now and then a stand left empty), and the windsock
        AP.stands.forEach((x, k) => {
          if (k === 1 && ra() < 0.25) return;
          const p = at(x, ay0 + 0.06);                           // (its tail a little in from the apron's front edge)
          list.push({ type: 'parkedPlane', p, e: ground(p).h + LIFE.street.lift, rad: 0.08, yaw: yawOf(p, left), c: k % 2 });
        });
        const sp = at(...AP.sock);
        list.push({ type: 'windsock', p: sp, e: ground(sp).h, rad: 0.006, yaw: ra() * TAU });
        const lamp = (type, x, y) => { const p = at(x, y); list.push({ type, p, e: ground(p).h + LIFE.street.lift, rad: 0.002, yaw: 0 }); };
        for (let x = -L2 + 0.01; x <= L2 - 0.01 + 1e-9; x += (AP.len - 0.02) / 8) for (const y of [-AP.half - 0.004, AP.half + 0.004]) lamp('runwayLight', x, y);
        for (const x of [-L2 - 0.006, L2 + 0.006]) for (let k = 0; k < 4; k++) lamp('runwayEnd', x, -AP.half + 0.008 + k * (2 * AP.half - 0.016) / 3);
        for (const d of list) { decor.push(Object.assign({ o: ra(), s: 1, g }, d)); hold(d.p, d.rad); }
        for (const p of cover) hold(p, AP.cover);
        hold(court, 0.03);
        layLane(got, g, { start: 'yard', yard: 0.02, rnd: ra });
        st.airports.push({ c, f, left, mid, cover, cr: AP.cover, g });
        return true;
      };
      for (const sp of spots.slice(0, AP.tries)) {
        const [t1, s1] = frameAt(sp.p), a0 = ra() * TAU;
        for (let k = 0; k < AP.turns; k++) {
          const a = a0 + k * TAU / AP.turns, got = fits(sp.p, turnTo(sp.p, add(scale(t1, Math.cos(a)), scale(s1, Math.sin(a)))));
          if (got && build(got)) return;
        }
      }
    });
    /* villages: a main street, sometimes cross streets that meet it at a paved square (a fountain in the first), houses
       on plots in a row along both sides, facing the street, pavements and lamps. A street's pavements run on round its
       dead ends, so they never stop short. One end of a street runs on as a street to the race road where it can, else a
       country lane runs from a free end of a street into the network (the road, a lane, another village); a village that
       cannot be reached is not built. A chapel closes the main street's other end; the water tower has a plot of its
       own along the main street; the free ends left are gates, where farms and landmarks may join. People stroll along
       the pavements. */
    // the street's point and heading this far along it
    const frameOn = (w, sArc) => {
      const n = w.pts.length, x = clamp(sArc / ST.step, 0, n - 1.001), k = Math.floor(x), q = norm(lerp(w.pts[k], w.pts[k + 1], x - k));
      return { q, fw: turnTo(q, norm(sub(w.pts[k + 1], w.pts[k]))) };
    };
    const reachable = LIFE.village.main[1] / 2 + ST.lane.most * ST.step;   // how far from the network a village's middle may be
    stages.push(() => { for (let t = many(...LIFE.village.n), tries = 0, links = 0; t > 0 && tries < 40 * R * R; tries++) {
      const c = site(0.03, (g, p) => plain(g) && (links < 8 ? targetOf(p, g) : roadTo(p, g) || { gap: Infinity }).gap < reachable, null, 0, 0.08);   // (no country lanes left: by the road)
      if (!c) continue;
      const f0 = turnTo(c.p, unit(r)), J = jpAt(c.p);           // a Japanese village: machiya, stone lanterns, a shrine
      let main = layStreet(c.p, f0, between(LIFE.village.main));
      if (main.length * ST.step < LIFE.village.least) continue;
      const mid = main[Math.floor(main.length / 2)], g = group(mid, main.length * ST.step * 0.5 + 0.04, 'village');
      const sides = [], squares = [];
      const crossAt = main.length > 22 ? [0.3, 0.72] : main.length > 10 ? [0.4 + r() * 0.2] : [];
      for (const f of crossAt) {                             // cross streets, each meeting the main street at a square
        if (r() < LIFE.village.skip) continue;
        const k = Math.floor(main.length * f), q = main[k], fm = norm(sub(main[k + 1], main[k - 1]));
        const side = layStreet(q, across(q, fm), between(LIFE.village.side));
        if (side.length * ST.step >= LIFE.village.sideLeast) { sides.push({ pts: side, at: q }); squares.push(q); }
      }
      // the lane: from the end of a street that reaches the road soonest; that end becomes the street's last point
      const lines = [main, ...sides.map((sd) => sd.pts)];
      let lane = null, from = -1;
      lines.forEach((pts, j) => {
        for (const back of [false, true]) {
          const own = back ? pts.slice().reverse() : pts;
          if (ground(own[own.length - 1]).d - HW - ST.lane.join > ST.lane.most * ST.step) continue;   // too far from the road for a lane to reach it
          const others = lines.flatMap((o, k) => (k === j ? own.slice(0, own.length - 3) : o)), got = laneFrom(own, others);
          if (got && (!lane || got.length < lane.length)) { lane = got; from = j; if (back) lines[j] = own; }
        }
      });
      // none: a country lane from a free end of a street into the network
      let link = null, linkAt = null;
      if (!lane && links < 8) {
        const all = lines.flat().map((p) => ({ p, rad: ST.w + ST.walk }));
        for (let j = 0; j < lines.length && !link; j++) for (const e of [1, 0]) {
          const pts = lines[j], n = pts.length, end = e ? pts[n - 1] : pts[0], out = turnTo(end, sub(end, e ? pts[n - 2] : pts[1]));
          links++;
          const got = laneTo(along(end, out, PL.gate), out, { g, avoid: all });
          if (got) { link = got; linkAt = [j, e]; break; }
        }
      }
      if (!lane && !link) continue;                         // a village that cannot be reached is not built
      const homes = lines.map((pts) => (pts.length - 1) * ST.step + 0.015);   // the houses keep to the village; the way out runs on bare
      if (lane) lines[from] = lines[from].concat(lane);
      const ends = (pts, last) => [0, pts.length - 1].map((k) => (squares.some((q) => dot(pts[k], q) > Math.cos(ST.plaza)) ? 'square' : k && last ? last : 'cap'));
      const street = (pts, at, last, square) => ({ pts, w: ST.w, walk: ST.walk, g, at, o: r(), people: [], ends: ends(pts, last), square });
      const ways = lines.map((pts, j) => street(pts, j ? sides[j - 1].at : mid, j === from ? 'road' : null, j ? sides[j - 1].at : null));
      if (link) ways[linkAt[0]].ends[linkAt[1]] = 'join';
      for (const w of ways) { for (const p of w.pts) hold(p, ST.w + ST.walk); st.ways.push(w); }
      if (link) { const [j, e] = linkAt, pts = ways[j].pts; layLane({ pts: [pts[e ? pts.length - 1 : 0], ...link.pts], t: link.t }, g); }
      squares.forEach((q, k) => {                           // the first square has a fountain, the next a shade tree, standing on its paving
        const e = ground(q).h + ST.lift + ST.curb + ST.plazaLift;
        if (k === 0) decor.push(J ? { type: 'pagoda', p: q, e, rad: 0.008, yaw: r() * TAU, o: r(), s: JP.pagoda.square, g } : { type: 'fountain', p: q, e, rad: 0.008, yaw: r() * TAU, o: r(), s: 1, g });
        else decor.push({ type: J ? 'sakura' : 'round', p: q, e, rad: 0.006, yaw: r() * TAU, o: r(), s: ST.shade, c: rint(0, 2, r), g });
        hold(q, ST.plaza);
      });
      // the water tower: a plot of its own along the main street, set back as the houses are, before they are built
      if (!J && r() < 0.6) {
        const w = ways[0], len = (w.pts.length - 1) * ST.step;
        for (const f of [0.62, 0.38, 0.8, 0.2]) {
          const { q, fw } = frameOn(w, f * len), left = across(q, fw), side = r() < 0.5 ? 1 : -1;
          const p = norm(add(q, scale(left, side * (w.w + w.walk + 0.004 + 0.011)))), b = lot(p, 0.011);
          if (!b) continue;
          build([{ type: 'waterTower', p, e: b.e, rad: 0.011, yaw: yawOf(p, scale(left, -side)), s: 0.9 + r() * 0.2 }], g);
          break;
        }
      }
      // houses in a row on both sides, facing the street, now and then a garden between; lamps on the pavements
      ways.forEach((w, j) => {
        const n = w.pts.length, len = (n - 1) * ST.step, room = Math.min(len, homes[j]);
        const frame = (sArc) => frameOn(w, sArc);
        const onSquare = (q) => squares.some((sq) => dot(q, sq) > Math.cos(ST.plaza + 0.002));
        for (let sArc = ST.step, side = 1; sArc < len - ST.step; sArc += LIFE.lampGap, side = -side) {
          const { q, fw } = frame(sArc), left = across(q, fw), p = norm(add(q, scale(left, side * (w.w + w.walk * 0.62)))), lg = ground(p);
          if (!lg.water && inside(p) && !onSquare(p) && lg.d > HW + ST.lane.join + 0.005) decor.push({ type: J ? 'lantern' : 'lamp', p, e: lg.h, rad: 0.002, yaw: yawOf(p, scale(left, -side)), o: r(), s: 1, g });
        }
        for (const side of [1, -1]) {
          for (let sArc = between(LIFE.house.first); sArc < room - LIFE.house.first[0];) {
            const hw = between(LIFE.house.w), hd = between(LIFE.house.d), hh = between(LIFE.house.h);
            const at = frame(sArc + hw / 2), left = across(at.q, at.fw), off = w.w + w.walk + 0.0025 + hd / 2 + r() * 0.002;
            const p = norm(add(at.q, scale(left, side * off))), rad = Math.min(hw, hd) * 0.5;
            sArc += hw + between(LIFE.house.gap) + (r() < LIFE.house.gardens ? LIFE.house.garden : 0);   // the next house, or a garden first
            if (sArc > room + 0.005 || !inside(p) || !clear(p, rad)) continue;
            const hg = ground(p);
            if (hg.water || !offRoad(hg, rad) || hg.v < 0.05) continue;
            const b = baseOf(p, rad * 1.3);
            if (!b || b.steep > 0.016) continue;
            decor.push({ type: J ? 'jhouse' : 'house', p, e: b.e, rad, yaw: yawOf(p, scale(left, -side)), o: r(), w: hw * R, hh, d: hd * R, c: rint(0, 2, r), wc: rint(0, 2, r), lit: r() < 0.8, g });
            hold(p, rad);
          }
        }
        // a few people out for a walk
        for (let n2 = rint(1, 4, r); n2 > 0; n2--) w.people.push({ side: r() < 0.5 ? 1 : -1, speed: LIFE.walker.speed * (0.7 + r() * 0.6), phase: r() * 100, c: rint(0, SCENE.cloth.length - 1, r), k: rint(0, SCENE.skin.length - 1, r) });
      });
      // a chapel closing the main street's capped end, beyond its pavement, facing down it
      const mw = ways[0], mp = mw.pts, end = mw.ends[0] === 'cap' ? 0 : mw.ends[1] === 'cap' ? mp.length - 1 : -1;
      if (end >= 0 && mp.length > 2) {
        const inward = norm(sub(mp[end === 0 ? 2 : end - 2], mp[end])), cp = norm(add(mp[end], scale(inward, -(ST.w + ST.walk + ST.chapel))));
        if (inside(cp) && clear(cp, 0.015)) {
          const cg = ground(cp), b = baseOf(cp, 0.015);
          if (!cg.water && offRoad(cg, 0.015) && b && b.steep < 0.016) {
            decor.push({ type: J ? 'shrine' : 'chapel', p: cp, e: b.e, rad: 0.015, yaw: yawOf(cp, inward), o: r(), s: 1, g }); hold(cp, 0.015);
            if (J) {                                         // and a gate over the street's end, before the shrine
              const tp = mp[end === 0 ? 1 : end - 1];
              decor.push({ type: 'streetTorii', p: tp, e: ground(tp).h + ST.lift, rad: 0.002, yaw: yawOf(tp, inward), o: r(), s: 1, g });
            }
          }
        }
      }
      addGates(ways);
      villages.push({ at: mid, size: main.length, g, J });
      t--;
    }
    // a fair at the biggest village: the Ferris wheel on a plot of its own beyond the free end of one of its streets
    if (villages.length && r() < 0.85 * Math.min(1, part * 1.6)) {
      const big = villages.reduce((a, b) => (b.size > a.size ? b : a));
      if (!big.J) for (const gt of gates) {
        if (gt.used || gt.g !== big.g) continue;
        const p = along(gt.p, gt.out, ST.w + ST.walk + 0.019 + 0.004), b = lot(p, 0.019, 0.014);
        if (!b) continue;
        build([{ type: 'ferris', p, e: b.e, rad: 0.019, yaw: yawOf(p, scale(gt.out, -1)) }], big.g);   // its wheel facing down the street
        gt.used = true;
        break;
      }
    }
    });

    /* farms: a farmstead round a yard (a farmhouse, a barn, a silo or two, maybe a greenhouse; in Japan a farmhouse, its
       storehouse and a greenhouse), a lane from the yard to the nearest of the network, and behind the yard the fields,
       a patchwork of crops in rows lined up with the lane; hay bales on the wheat, sometimes a tractor working a field */
    const crops = biome.crops.length;
    stages.push(() => { for (let t = few(0.5, 0.9), tries = 0, lanes = 0; t > 0 && tries < 40 * R * R && lanes < 16; tries++) {   // (fewer: each field is real size)
      const c = site(PL.yard + 0.03, (g, p) => plain(g) && (zoneOf(p).farm > LIFE.farms || tries > 8 * R * R) && reach(p, g), null, 0, 0.08);
      if (!c) continue;
      const J = jpAt(c.p), O = c.p, F = LIFE.field, fIn = turnTo(O, sub(O, targetOf(O, c.g).q));   // the fields lie away from the way in
      const items = J ? [
        { type: 'jhouse', at: 0, need: true, x: { w: JP.farmhouse.w, hh: JP.farmhouse.h, d: JP.farmhouse.d, c: rint(0, 2, r), wc: rint(0, 2, r), lit: true } },
        { type: 'jhouse', at: 1.75, x: { w: JP.store.w, hh: JP.store.h, d: JP.store.d, c: rint(0, 2, r), wc: 0, lit: false } },
        { type: 'greenhouse', at: -1.9, x: {} }
      ] : [
        { type: 'barn', at: 0, need: true, x: {} },
        { type: 'house', at: 1.8, need: true, x: { w: LIFE.house.w[1] * R, hh: LIFE.house.h[1] * 0.9, d: LIFE.house.d[1] * R, c: rint(0, 2, r), wc: rint(0, 2, r), lit: true } },
        { type: 'silo', at: -1.05, x: { s: 0.9 + r() * 0.2 } },
        r() < 0.5 ? { type: 'greenhouse', at: -2.05, x: {} } : { type: 'silo', at: -1.6, x: { s: 0.8 + r() * 0.15 } }
      ];
      // the fields, in a block behind the yard: two rows either side of the yard's line, two or three deep. Where the
      // land behind will not take the first of them, the whole farmstead is turned a little, then more.
      const ni = rint(2, 3, r), nj = 2, a = between(F.a), b = between(F.b), gap = F.gap;
      let yard = null, fields = [], f0 = fIn, g = null;
      const landFor = (p, fwd) => [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].every(([u, v]) => {   // (a first look: the land under a field)
        const q = offset(p, fwd, u * a, v * b), qg = ground(q);
        return inside(q) && !qg.water && qg.v >= 0.06 && qg.h <= 0.034 && offRoad(qg, 0.015);
      });
      for (const turn of [0, 0.45, -0.45, 0.9, -0.9]) {
        f0 = turnTo(O, add(scale(fIn, Math.cos(turn)), scale(cross(O, fIn), Math.sin(turn))));
        yard = null;
        if (![-1, 1].some((j) => { const p = offset(O, f0, PL.yard + 0.035 + a, j * (b + gap / 2)); return landFor(p, turnTo(p, f0)); })) continue;
        yard = yardOf(O, f0, items);
        if (!yard) continue;
        const x0 = Math.max(...yard.map((d) => dot(sub(d.p, O), f0) + d.rad)) + 0.012;
        g = group(O, x0 + ni * (2 * a + gap) + 0.05, 'farm');
        fields = [];
        for (let i = 0; i < ni && (!i || fields.length); i++) for (let j = 0; j < nj; j++) {
          const x = x0 + a + i * (2 * a + gap), y = (j - (nj - 1) / 2) * (2 * b + gap), p = offset(O, f0, x, y);
          const fa = a * (0.85 + r() * 0.15), fb = b * (0.85 + r() * 0.15), fwd = turnTo(p, f0);
          // the field's corners and edges: dry, fairly flat, off the road, clear of everything
          const cover = [], cr = Math.hypot(fa, fb) / 2;
          for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) cover.push(offset(p, fwd, u * fa, v * fb));
          let ok = inside(p);
          for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
            if (!ok) break;
            const q = offset(p, fwd, u * fa, v * fb), qg = ground(q);
            if (!inside(q) || qg.water || qg.v < 0.06 || qg.h > 0.034 || !offRoad(qg, 0.015)) ok = false;
          }
          if (ok) for (const q of cover) if (!clear(q, cr * 0.85)) { ok = false; break; }
          if (!ok) continue;
          fields.push({ p, f: fwd, a: fa, b: fb, crop: rint(0, (J ? biome.japan.paddy.length : crops) - 1, r), paddy: J, cover, cr, g, o: r(), tractor: null, i });
        }
        if (fields.some((fl) => fl.i === 0)) break;         // the first fields come right up to the yard
      }
      if (!yard || !fields.some((fl) => fl.i === 0)) continue;
      lanes++;
      const got = laneTo(O, scale(f0, -1), { g, avoid: yard.concat(fields.flatMap((fl) => fl.cover.map((q) => ({ p: q, rad: fl.cr * 0.85 })))) });
      if (!got) continue;
      build(yard, g);
      for (const fl of fields) { delete fl.i; st.fields.push(fl); for (const q of fl.cover) hold(q, fl.cr); }
      layLane(got, g, { start: 'yard', yard: PL.yard + 0.006 });
      hold(O, PL.yard);
      farms.push({ O, f: f0, g });
      t--;
      // hay bales on a field of wheat, a tractor working another
      for (const fl of fields) {
        if (fl.crop === 0 && !fl.paddy && r() < 0.7) for (let n = rint(2, 5, r); n > 0; n--) {
          const p = offset(fl.p, fl.f, (r() - 0.5) * fl.a * 1.6, (r() - 0.5) * fl.b * 1.6), hg = ground(p);
          decor.push({ type: 'hay', p, e: hg.h, rad: 0.013, yaw: r() * TAU, o: r(), s: 0.85 + r() * 0.3, g });
        }
      }
      const worked = fields.filter((fl) => fl.crop !== 0 && !fl.paddy);
      if (worked.length && r() < 0.75) worked[0].tractor = { speed: (2 + r()) * METRE_PR, phase: r() * 100 };   // 2 to 3 m/s
    } });

    /* landmarks, each where it belongs, each with its own few buildings and its lane into the network */
    const nearSea = (p, reach) => {                          // the way to the sea from here, if the sea is that close
      const [t, s] = frameAt(p);
      let dir = [0, 0, 0], wet = 0;
      for (let k = 0; k < 8; k++) {
        const a = k * TAU / 8, v = add(scale(t, Math.cos(a)), scale(s, Math.sin(a)));
        if (ground(norm(add(p, scale(v, reach)))).water) { dir = add(dir, v); wet++; }
      }
      return wet >= 2 && wet <= 5 ? turnTo(p, norm(dir)) : null;
    };
    const coast = (g, p) => g.v > 0.02 && g.v < 0.12 && g.h < 0.02 && nearSea(p, 0.035);
    const jetty = (g, p) => {                                // a jetty runs out over the water from here
      const sea = coast(g, p);
      if (!sea) return false;
      for (let k = 1; k <= 4; k++) { const q = norm(add(p, scale(sea, 0.011 * k))), qg = ground(q); if (k > 1 && !qg.water) return false; if (qg.d < HW + 0.04) return false; }
      return sea;
    };
    // Houses along the first stretch of a lane, either side, facing it (a harbour's cottages)
    const alongLane = (w, n, J) => {
      for (let k = 2, side = r() < 0.5 ? 1 : -1, made = 0; k < w.pts.length - 2 && made < n; k += 2, side = -side) {
        const q = w.pts[k], fw = turnTo(q, sub(w.pts[k + 1], w.pts[k - 1])), left = across(q, fw);
        const hw = between(LIFE.house.w), hd = between(LIFE.house.d), hh = between(LIFE.house.h), rad = Math.min(hw, hd) * 0.5;
        const p = norm(add(q, scale(left, side * (w.w + 0.004 + hd / 2)))), b = lot(p, rad);
        if (!b) continue;
        build([{ type: J ? 'jhouse' : 'house', p, e: b.e, rad, yaw: yawOf(p, scale(left, -side)), w: hw * R, hh, d: hd * R, c: rint(0, 2, r), wc: rint(0, 2, r), lit: r() < 0.8 }], w.g);
        made++;
      }
    };
    stages.push(() => {
      // a harbour: a lighthouse on the coast, a jetty out into the water beside it (a crane at its end), and a lane in
      // with two or three fishermen's cottages along it
      for (let n = many(1, 2), tries = 0; n > 0 && tries < 12; tries++) {
        const c = site(0.008, (g, p) => g.v > 0.02 && g.v < 0.12 && g.h < 0.02 && reach(p, g) && coast(g, p), null, 0, 0.06);
        if (!c) continue;
        const sea = nearSea(c.p, 0.035), lb = lot(c.p, 0.008, 0.018);
        if (!sea || !lb) continue;
        const list = [{ type: 'lighthouse', p: c.p, e: lb.e, rad: 0.008, yaw: yawOf(c.p, sea), s: 0.95 + r() * 0.2 }];
        for (const side of [1, -1]) for (const s of [0.032, 0.046]) {
          if (list.length > 1) break;
          const p = offset(c.p, sea, 0, side * s), g = ground(p), sd = !g.water && jetty(g, p), b = sd && lot(p, 0.01, 0.02);
          if (b) list.push({ type: 'dock', p, e: b.e, rad: 0.01, yaw: yawOf(p, sd) });
        }
        const mid = list.length > 1 ? norm(lerp(list[0].p, list[1].p, 0.5)) : c.p, inland = turnTo(mid, scale(sea, -1));
        const g = group(mid, 0.08, 'harbour'), got = laneTo(along(mid, inland, 0.02), inland, { g, avoid: list });
        if (!got) continue;
        build(list, g);
        alongLane(layLane(got, g), rint(2, 3, r), jpAt(mid));
        n--;
      }
    });
    stages.push(() => {
      // the highest ground: a radio mast, an observatory, castles; each faces the lane that winds up to it
      const best = [];
      for (let k = 0; k < 160 * R * R; k++) {
        const p = somewhere();
        if (!p) continue;
        const g = ground(p);
        if (!g.water && offRoad(g, 0.025) && g.d > HW + 0.06) best.push({ p, g, h: g.h });
      }
      best.sort((x, y) => y.h - x.h);
      const top = (type, rad, extra, here = (p) => !jpAt(p)) => {
        for (let k = 0, tries = 0; k < best.length && tries < 5; k++) {
          const c = best[k];
          if (!here(c.p) || !clear(c.p, rad + 0.025) || targetOf(c.p, c.g).gap > PL.hill * ST.step * 0.6) continue;
          const b = baseOf(c.p, rad);
          if (!b || b.steep > (type === 'castle' || type === 'jcastle' ? 0.03 : 0.02)) continue;
          tries++;
          const dir = toward(c.p, c.g), g = group(c.p, 0.1, 'landmark');
          const got = laneTo(along(c.p, dir, rad + 0.008), dir, { g, avoid: [{ p: c.p, rad }], most: PL.hill, grade: PL.steep });
          if (!got) continue;
          build([Object.assign({ type, p: c.p, e: b.e, rad, yaw: yawOf(c.p, dir) }, extra)], g);
          layLane(got, g);
          return true;
        }
        return false;
      };
      if (r() < 0.9) top('radioMast', 0.007, {});
      if (r() < 0.7 * part + 0.3) top('observatory', 0.013, {});
      if (r() < 0.8) top('castle', 0.025, {});
      if (r() < 0.8) top('jcastle', 0.025, {}, jpAt);
    });
    stages.push(() => {
      // wind turbines in a line along a ridge, a service track along their feet, and on from its end as a lane
      for (let n = many(1, 2), tries = 0; n > 0 && tries < 10; tries++) {
        const c = site(0.008, (g, p) => g.h > 0.01 && g.v > 0.12 && !jpAt(p) && reach(p, g), null, 0, 0.05);
        if (!c) continue;
        const [t1, s1] = frameAt(c.p);
        let f0 = null, least = Infinity;                     // along the ridge: the way the ground changes least
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 6, f = add(scale(t1, Math.cos(a)), scale(s1, Math.sin(a)));
          const dh = Math.abs(ground(along(c.p, f, 0.05)).h - c.g.h) + Math.abs(ground(along(c.p, f, -0.05)).h - c.g.h);
          if (dh < least) { least = dh; f0 = f; }
        }
        f0 = turnTo(c.p, f0);
        const towers = [];
        for (let k = -2; k <= 2 && towers.length < 4; k++) {
          const p = offset(c.p, f0, k * 0.025, 0), tg = ground(p), b = baseOf(p, 0.006);
          if (!inside(p) || !clear(p, 0.008) || tg.water || !offRoad(tg, 0.015) || !b || b.steep > 0.03) { if (towers.length >= 3) break; towers.length = 0; continue; }
          towers.push({ type: 'turbine', p, e: b.e, rad: 0.008, yaw: yawOf(p, f0) + Math.PI / 2, s: 0.9 + r() * 0.25, spin: 0.7 + r() * 0.5 });
        }
        if (towers.length < 3) continue;
        // the track: beside their feet from the first to the last, starting from the end farther from the network
        const ta = towers[0].p, tb = towers[towers.length - 1].p, len = apart(ta, tb), fa = turnTo(ta, sub(tb, ta)), rise = PL.grade * ST.step * R;
        let track = [];
        for (let s = -0.012; s <= len + 0.0121; s += ST.step) track.push(offset(ta, fa, s, 0.009));
        let last = null, ok = true;
        for (const q of track) { const g = ground(q); if (g.water || !inside(q) || !clear(q, PL.lane) || (last && Math.abs(g.h - last.h) > rise)) { ok = false; break; } last = g; }
        if (!ok) continue;
        if (targetOf(track[0], ground(track[0])).gap < targetOf(track[track.length - 1], ground(track[track.length - 1])).gap) track = track.reverse();
        const e = track[track.length - 1], g = group(c.p, 0.08, 'turbines');
        const got = laneTo(e, turnTo(e, sub(e, track[track.length - 2])), { g, avoid: towers.map((d) => ({ p: d.p, rad: 0.004 })), from: track });
        if (!got) continue;
        build(towers, g);
        layLane(got, g);
        n--;
      }
      // filling stations by the road, facing it, a forecourt on to it: near where a lane meets the road if one can
      const joins = st.ways.filter((w) => w.ends && w.ends[1] === 'road').map((w) => ground(w.pts[w.pts.length - 1]).i);
      for (let n = byRoad(1, 2); n > 0; n--) {
        for (let k = 0; k < 40; k++) {
          const i = k < 16 && joins.length ? wrap(joins[Math.floor(r() * joins.length)] + (r() < 0.5 ? -1 : 1) * rint(14, 34, r)) : Math.floor(r() * M);
          if (nearStart(i, 10) || st.E[i] !== 0 || st.tun[i] > 0 || st.hill[i] > 0 || Math.abs(st.K[i]) > 6 || !joinable(i)) continue;
          const side = r() < 0.5 ? 1 : -1, p = norm(add(st.P[i], scale(st.B[i], side * (HW + 0.031)))), g = ground(p);
          if (!inside(p) || g.water || !flat(g) || g.d < HW + 0.025 || !clear(p, 0.017)) continue;
          const b = baseOf(p, 0.015);
          if (!b || b.steep > 0.014) continue;
          const gs = group(p, 0.03, 'station'), toRoad = scale(st.B[i], -side);
          build([{ type: 'station', p, e: b.e, rad: 0.017, yaw: yawOf(p, toRoad) }], gs);
          layLane({ pts: [norm(add(p, scale(toRoad, 0.012))), norm(add(st.P[i], scale(st.B[i], side * EDGE)))], t: { kind: 'road', i } }, gs, { w: PL.apron, kind: 'apron', start: 'apron' });
          break;
        }
      }
      // a factory on an industrial plot near a town or the road: its two sheds beside it, a forecourt and a lane in
      for (let n = r() < 0.8 ? 1 : 0, tries = 0; n > 0 && tries < 10; tries++) {
        const c = site(0.035, (g, p) => plain(g) && !jpAt(p) && reach(p, g), null, 0, 0.06);
        if (!c) continue;
        const O = c.p, f0 = toward(O, c.g), [fw, fd] = footOf('factory', {}), [sw, sd] = footOf('shed', {}), fb = lot(O, Math.max(fw, fd) * 0.95);
        if (!fb) continue;
        const list = [{ type: 'factory', p: O, e: fb.e, rad: Math.max(fw, fd) * 0.95, yaw: yawOf(O, f0) }];
        for (const side of [1, -1]) {
          const p = offset(O, f0, fd - sd, side * (fw + 0.006 + sw)), b = lot(p, Math.max(sw, sd) * 0.95);
          if (b && apart(p, O) > list[0].rad) list.push({ type: 'shed', p, e: b.e, rad: Math.max(sw, sd) * 0.95, yaw: yawOf(p, f0), c: rint(0, 2, r) });
        }
        const court = offset(O, f0, fd + PL.court + 0.003, 0), g = group(O, 0.07, 'works');
        const got = laneTo(court, f0, { g, avoid: list });
        if (!got) continue;
        build(list, g);
        layLane(got, g, { start: 'yard', yard: PL.court });
        hold(court, PL.court);
        n--;
      }
    });
    stages.push(() => {
      // a campsite: tents round a fire at the edge of a wood or by the water, the footpath to it left open between them
      const edge = (p) => { const w = zoneOf(p).woods; return w > LIFE.woods - 0.12 && w < LIFE.woods; };
      for (let n = many(1, 2), tries = 0; n > 0 && tries < 12; tries++) {
        const c = site(0.03, (g, p) => plain(g) && reach(p, g, PATHS) && (edge(p) || nearSea(p, 0.05)), null, 0, 0.04);
        if (!c) continue;
        const dir = toward(c.p, c.g, PATHS), [t1, s1] = frameAt(c.p), a0 = Math.atan2(dot(dir, s1), dot(dir, t1));
        const list = [{ type: 'campfire', p: c.p, e: c.g.h, rad: 0.006, yaw: r() * TAU }];
        for (let k = 0, tents = rint(2, 3, r); k < tents; k++) {
          const a = a0 + (k + 0.5) * TAU / tents + (r() - 0.5) * 0.4, v = add(scale(t1, Math.cos(a)), scale(s1, Math.sin(a)));
          const p = norm(add(c.p, scale(v, 0.015 + r() * 0.004))), tg = ground(p);
          if (!inside(p) || tg.water || !offRoad(tg, 0.006) || !clear(p, 0.0055)) continue;
          list.push({ type: 'tent', p, e: tg.h, rad: 0.0055, yaw: yawOf(p, scale(v, -1)), s: 0.9 + r() * 0.25, c: rint(0, SCENE.canvas.length - 1, r) });
        }
        if (list.length < 3) continue;
        const g = group(c.p, 0.03, 'camp'), got = laneTo(along(c.p, dir, 0.008), dir, { g, w: PL.path, into: PATHS, avoid: list });
        if (!got) continue;
        build(list, g);
        layLane(got, g, { w: PL.path, kind: 'path' });
        n--;
      }
      // standing stones, a footpath out to them
      for (let n = r() < 0.75 ? 1 : 0, tries = 0; n > 0 && tries < 8; tries++) {
        const c = site(0.015, (g, p) => (plain(g) || (g.h < 0.04 && g.v > 0.1)) && !jpAt(p) && reach(p, g, PATHS), null, 0, 0.05), b = c && lot(c.p, 0.015, 0.018);
        if (!b) continue;
        const dir = toward(c.p, c.g, PATHS), g = group(c.p, 0.03, 'stones'), list = [{ type: 'stones', p: c.p, e: b.e, rad: 0.015, yaw: r() * TAU }];
        const got = laneTo(along(c.p, dir, 0.018), dir, { g, w: PL.path, into: PATHS, avoid: list });
        if (!got) continue;
        build(list, g);
        layLane(got, g, { w: PL.path, kind: 'path' });
        n--;
      }
      // sunshades on a beach, a footpath down to them
      for (let n = many(2, 4), tries = 0; n > 0 && tries < 16; tries++) {
        const c = site(0.004, (g, p) => g.v > 0.0 && g.v < 0.06 && g.h < 0.004 && reach(p, g, PATHS), null, 0, 0.025);
        if (!c) continue;
        const list = [];
        for (let k = rint(2, 4, r); k > 0; k--) {
          const p = norm(add(c.p, scale(unit(r), 0.0125))), tg = ground(p);
          if (!inside(p) || tg.water || tg.v > 0.07 || !offRoad(tg, 0.005) || !clear(p, 0.004) || list.some((d) => apart(d.p, p) < 0.009)) continue;
          list.push({ type: 'parasol', p, e: tg.h, rad: 0.004, yaw: r() * TAU, s: 0.9 + r() * 0.2, c: rint(0, SCENE.canvas.length - 1, r) });
        }
        if (list.length < 2) continue;
        const g = group(c.p, 0.025, 'beach'), got = laneTo(c.p, toward(c.p, c.g, PATHS), { g, w: PL.path, into: PATHS, avoid: list });
        if (!got) continue;
        build(list, g);
        layLane(got, g, { w: PL.path, kind: 'path' });
        n--;
      }
      // in Japan, temples: a five-storey pagoda, a koi pond beside it, stone lanterns either side of the way in, a lane
      for (let n = many(...JP.pagoda.n), tries = 0; n > 0 && tries < 12; tries++) {
        const c = site(0.03, (g, p) => jpAt(p) && flat(g) && reach(p, g), null, 0, JP.pagoda.out), b = c && lot(c.p, JP.pagoda.rad, 0.016);
        if (!b) continue;
        const dir = toward(c.p, c.g), list = [{ type: 'pagoda', p: c.p, e: b.e, rad: JP.pagoda.rad, yaw: yawOf(c.p, dir), s: between(JP.pagoda.s) }];
        const kp = offset(c.p, dir, 0.004, (r() < 0.5 ? 1 : -1) * 0.025), kb = lot(kp, JP.koi.rad);
        if (kb) list.push({ type: 'koi', p: kp, e: kb.e, rad: JP.koi.rad, yaw: r() * TAU });
        for (const side of [1, -1]) { const lp = offset(c.p, dir, 0.022, side * 0.0095), lg = ground(lp); if (!lg.water && clear(lp, 0.002)) list.push({ type: 'lantern', p: lp, e: lg.h, rad: 0.002, yaw: yawOf(lp, dir) }); }
        const g = group(c.p, 0.05, 'temple'), got = laneTo(along(c.p, dir, 0.016), dir, { g, avoid: list });
        if (!got) continue;
        build(list, g);
        layLane(got, g);
        n--;
      }
    });

    /* herds: a few places each herd likes to stand, out in the open; the animals walk between them, and run from cars */
    const herds = st.herds;
    const grazing = (g) => g.v > 0.04;
    const herdAt = (kind, where, land = grazing, around = null, spread = 0) => {
      const H = LIFE.herd[kind], c = site(0.01, where, around, spread, 0.03);
      if (!c) return false;
      const spots = [c.p];
      for (let k = 0; k < 40 && spots.length < 10; k++) {
        const p = norm(add(c.p, scale(unit(r), H.roam))), g = ground(p);
        if (inside(p) && !g.water && land(g) && offRoad(g, 0.01) && clear(p, 0.005)) spots.push(p);
      }
      if (spots.length < 4) return false;
      const h = { kind, home: c.p, spots, n: rint(H.n[0], H.n[1], r), o: r(), g: null, seed: Math.floor(r() * 1e9) };
      h.g = group(c.p, H.roam + 0.015, 'herd');
      herds.push(h);
      for (const p of spots) hold(p, 0.006);
      return true;
    };
    const open = (g, p) => g.v > 0.08 && g.h < 0.03 && zoneOf(p).woods < LIFE.woods;
    stages.push(() => {
    const west = (g, p) => open(g, p) && !jpAt(p);              // sheep, cows and rabbits are the forest's; Japan has its tame deer
    const pasture = () => (farms.length && r() < 0.7 ? farms[Math.floor(r() * farms.length)].O : null);   // sheep and cows graze by a farm, where there is one
    for (let n = many(2, 4); n > 0; n--) { const by = pasture(); herdAt('sheep', west, grazing, by, 0.14); }
    for (let n = many(2, 3); n > 0; n--) { const by = pasture(); herdAt('cow', (g, p) => plain(g) && zoneOf(p).woods < LIFE.woods && !jpAt(p), grazing, by, 0.14); }
    for (let n = many(1, 3); n > 0; n--) herdAt('deer', (g, p) => g.v > 0.08 && g.h < 0.05 && Math.abs(zoneOf(p).woods - LIFE.woods) < 0.1);
    for (let n = many(...JP.deer); n > 0; n--) herdAt('deer', (g, p) => open(g, p) && jpAt(p));
    for (let n = many(2, 4); n > 0; n--) herdAt('rabbit', west);
    });

    /* the rest of the land, place by place: forest where the woods are, a patchwork of bushes, flowers and grass on the
       meadows, rocks and pines up high */
    const N = LIFE.lattice, GOLD = Math.PI * (3 - Math.sqrt(5)), FILLS = 24;   // the lattice is filled in this many steps, one a frame in a race
    // On a slope a rock sits down to the lowest ground under it, and a tree's trunk to the lowest round its foot, so
    // nothing hangs over the downhill side.
    const seat = (p, g, rad) => {
      if (g.h < rockLine * 0.4) return g.h;
      const e1 = norm(cross(p, Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(p, e1);
      let lo = g.h;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const q = ground(norm(add(p, add(scale(e1, a * rad), scale(e2, b * rad)))));
        if (!q.water) lo = Math.min(lo, q.h);
      }
      return lo;
    };
    const plant = (type, p, g, rad, s, extra) => {
      const e = type === 'rock' ? seat(p, g, rad * 0.5) : type === 'pine' || type === 'round' ? seat(p, g, rad * 0.15) : g.h;
      decor.push(Object.assign({ type, p, e, rad, yaw: r() * TAU, o: r(), s, c: rint(0, 2, r) }, extra)); hold(p, rad);
    };
    const tryAt = (p0, jit, rad) => {
      const p = jit ? norm(add(p0, scale(unit(r), jit))) : p0;
      if (!fillable(p) || !clear(p, rad)) return null;
      const g = ground(p);
      if (g.water || g.v < (lunar ? 0 : 0.055) || !offRoad(g, rad)) return null;   // (on the Moon its dark plains too)
      return { p, g };
    };
    const style = () => (treeStyle === 'mixed' ? (r() < 0.5 ? 'pine' : 'round') : treeStyle);
    const fill = (from, to) => { for (let i = from; i < to; i++) {
      const y = 1 - 2 * (i + 0.5) / N, rr = Math.sqrt(1 - y * y), ph = i * GOLD;
      const p0 = norm(add([rr * Math.cos(ph), y, rr * Math.sin(ph)], scale(unit(r), 0.009)));
      if (!fillable(p0)) continue;
      const g0 = ground(p0);
      if (g0.water || g0.v < 0.055 || g0.d < HW + 0.0175) continue;
      const z = zoneOf(p0), high = g0.h > rockLine, J = jpAt(p0);
      if (high) {                                            // up high: rocks and a few pines
        const roll = r();
        if (roll < 0.45) { const s = 0.5 + r() * 0.8, at = tryAt(p0, 0.005, 0.015 * s); if (at) plant('rock', at.p, at.g, 0.015 * s, s); }
        else if (roll < 0.75) { const s = 0.4 + r() * 0.25, at = tryAt(p0, 0.006, 0.008); if (at) plant('pine', at.p, at.g, 0.008, s); }
      } else if (z.woods > LIFE.woods && J) {                // Japan's woods: cherry groves, bamboo where they are thickest
        const deep = z.woods > LIFE.woods + JP.bamboo.deep;
        for (let k = 0, n = deep ? 2 : 2 + Math.round(smooth(LIFE.woods, LIFE.woods + 0.2, z.woods)); k < n; k++) {
          const s = deep ? between(JP.bamboo.s) : between(JP.sakura.s), rad = deep ? JP.bamboo.rad : JP.sakura.rad, at = tryAt(p0, 0.015, rad);
          if (at) plant(deep ? 'bamboo' : 'sakura', at.p, at.g, rad, s);
        }
      } else if (z.woods > LIFE.woods) {                     // forest: trees close together, a darker floor between them
        const thick = smooth(LIFE.woods, LIFE.woods + 0.2, z.woods);
        for (let k = 0, n = 2 + Math.round(thick * 2); k < n; k++) {
          const s = 0.48 + r() * 0.3, rad = 0.00825 + 0.002 * r(), at = tryAt(p0, 0.015, rad);
          if (at) plant(z.woods > LIFE.woods + 0.15 && treeStyle === 'mixed' ? 'pine' : style(), at.p, at.g, rad, s);
        }
        if (r() < 0.35) { const at = tryAt(p0, 0.015, 0.004); if (at) plant('bush', at.p, at.g, 0.004, 0.7 + r() * 0.4); }
      } else {                                               // open country: a patchwork
        const roll = r(), farmland = z.farm > LIFE.farms;
        if (roll < (farmland ? 0.06 : 0.16)) { const s = 0.55 + r() * 0.3, at = tryAt(p0, 0.0075, 0.01); if (at) plant(J ? 'sakura' : style(), at.p, at.g, 0.01, s); }
        else if (roll < (farmland ? 0.3 : 0.42)) {
          for (let k = rint(1, 3, r); k > 0; k--) { const at = tryAt(p0, 0.011, 0.004); if (at) plant('bush', at.p, at.g, 0.004, 0.6 + r() * 0.6); }
        } else if (roll < (farmland ? 0.4 : 0.62)) { const at = tryAt(p0, 0.01, 0.004); if (at) plant('flowers', at.p, at.g, 0.004, 0.8 + r() * 0.5, { c: rint(0, biome.flowers.length - 1, r) }); }
        else if (roll < 0.66 && !farmland) { const s = 0.35 + r() * 0.4, at = tryAt(p0, 0.01, 0.0125 * s); if (at) plant('rock', at.p, at.g, 0.0125 * s, s); }
      }
      // grass everywhere it is green
      if (!high) for (let k = z.woods > LIFE.woods ? 1 : 2; k > 0; k--) { const at = tryAt(p0, 0.015, 0.002); if (at) plant('tuft', at.p, at.g, 0.002, 0.8 + r() * 0.6); }
    } };
    // The causeway's verges in the open sea, both sides of the road: grass and flowers, bushes, now and then a small tree.
    const VERGE = LIFE.verge;
    const verge = () => {
      if (!anyOcean(st.sectors)) return;
      for (let i = 0; i < M; i += VERGE.step) {
        const p0 = st.P[i];
        if (!within(p0) || !wild(p0) || st.E[i] !== 0 || nearStart(i)) continue;
        for (const side of [-1, 1]) {
          const roll = r(), tree = roll < VERGE.trees, rad = tree ? 0.0085 : roll < VERGE.trees + VERGE.bushes ? 0.004 : 0.002;
          const p = norm(add(p0, scale(st.B[i], side * (HW + rad + 0.0125 + r() * (tree ? 0.004 : 0.012)))));
          const at = tryAt(p, 0, rad);
          if (!at) continue;
          if (tree) plant(jpAt(at.p) ? 'sakura' : style(), at.p, at.g, rad, between(VERGE.treeS));
          else if (rad > 0.003) plant('bush', at.p, at.g, rad, 0.6 + r() * 0.6);
          else if (r() < VERGE.flowers) plant('flowers', at.p, at.g, 0.004, 0.8 + r() * 0.5, { c: rint(0, biome.flowers.length - 1, r) });
          else plant('tuft', at.p, at.g, rad, 0.8 + r() * 0.6);
        }
      }
    };
    // Lanes, paths and yards are kept a little clearer than they are wide, so no tree's crown hangs over them.
    const margin = () => {
      for (const w of st.ways) if (w.kind) {
        for (let k = 0; k < w.pts.length; k++) {
          hold(w.pts[k], w.w + 0.004);
          if (k) hold(norm(lerp(w.pts[k - 1], w.pts[k], 0.5)), w.w + 0.004);
        }
        if (w.yard) hold(w.pts[0], w.yard + 0.006);
      }
    };
    for (let k = 0; k < FILLS; k++) stages.push(() => { if (!k) { margin(); verge(); } fill(Math.floor(N * k / FILLS), Math.floor(N * (k + 1) / FILLS)); });

    /* boats: each sails or motors round a course of its own, in open water, clear of the road and of the other courses */
    const boats = st.boats, roundAt = (b, a) => {
      const [e1, e2] = frameAt(b.p), c = Math.cos(b.rho), s = Math.sin(b.rho);
      return norm(add(scale(b.p, c), scale(add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a))), s)));
    };
    stages.push(() => { for (let want = few(1, 1.5), tries = 0; want > 0 && tries < 220 * R * R; tries++) {   // (fewer: each is true size, on a wider round)
      const p = somewhere(within);
      if (!p) continue;
      const g = ground(p);
      if (!g.water || g.v > -0.18) continue;
      const b = { p, rho: 0.09 + r() * 0.1, kind: r() < 0.55 ? 'sail' : 'motor', dir: r() < 0.5 ? 1 : -1, phase: r() * TAU, o: r() };
      if (boats.some((o) => Math.acos(clamp(dot(o.p, p), -1, 1)) < b.rho + o.rho + 0.06)) continue;
      let ok = true;
      for (let k = 0; k < 28 && ok; k++) {
        const q = roundAt(b, k * TAU / 28), qg = ground(q);
        if (!within(q) || !qg.water || qg.v > -0.07 || qg.d < HW + 0.055) ok = false;
      }
      if (!ok) continue;
      b.s = b.kind === 'sail' ? 3.1 + r() * 1.2 : 2.2 + r() * 0.7;   // a sailing boat 7.4 to 10 m long, a motor boat 5.7 to 7.5
      b.w = LIFE.boat[b.kind] * (0.8 + r() * 0.4) / Math.sin(b.rho);   // turns a second round the course
      b.edge = Array.from({ length: 8 }, (_, k) => roundAt(b, k * TAU / 8));
      boats.push(b);
      want--;
    } });

    /* crocodiles basking on the sand, and dolphins out at sea: last of all, so the rest of the land is as it was */
    const pods = st.pods;
    stages.push(() => {
      const sand = (g) => g.v > 0 && g.v < 0.05 && g.h < 0.005, beach = (g) => sand(g);
      for (let want = many(1, 2), tries = 0; want > 0 && tries < 24 * R * R; tries++) if (herdAt('croc', beach, sand)) want--;
      for (let want = many(1, 3), tries = 0; want > 0 && tries < 220 * R * R; tries++) {
        const p = somewhere(within);
        if (!p) continue;
        const g = ground(p);
        if (!g.water || g.v > -0.12) continue;
        const d = { p, rho: 0.02 + r() * 0.025, n: rint(LIFE.pod.n[0], LIFE.pod.n[1], r), dir: r() < 0.5 ? 1 : -1, phase: r() * TAU, o: r() };
        if (boats.concat(pods).some((o) => Math.acos(clamp(dot(o.p, p), -1, 1)) < d.rho + o.rho + 0.015)) continue;
        let ok = true;
        for (let k = 0; k < 24 && ok; k++) {
          const q = roundAt(d, k * TAU / 24), qg = ground(q);
          if (!within(q) || !qg.water || qg.v > -0.05 || qg.d < HW + 0.05) ok = false;
        }
        if (!ok) continue;
        d.w = LIFE.pod.speed * (0.85 + r() * 0.3) / Math.sin(d.rho);
        d.edge = Array.from({ length: 8 }, (_, k) => roundAt(d, k * TAU / 8));
        pods.push(d);
        want--;
      }
    });
    if (!lunar) return stages;

    /* the Moon: no villages, farms, animals or trees, no boats. Its sites (MOON), each laid square on level ground clear of
       all with a lane on from its front: the base, a mine out at the end of a monorail from it, the spaceport, a solar
       farm, a science station and the way down into a lava tube; two old landers out on their own, each with its flag;
       astronauts about the sites; then boulders over the land, more on the craters' rims and up high. Each is made
       again (in a quarter remade) only when none stands. */
    // A site: `span` round its middle, its length along the way it is turned, on ground no more than `level` up or down,
    // dry, off the road and clear of all. `places`: where to try it (a middle and a heading, as it must lie); else the
    // flattest of `looks` places off the road (and as `where` wants) are tried, each turned MOON.turns ways. `build`
    // lays what stands there with `put` (false: not here). Where `lane` (its longest), a lane runs on from the front, or
    // failing that an end, into the network; where none can anywhere, it goes without. Gives what was laid, or null.
    const square = (o) => {
      const rc = mulberry32(mixSeed(o.seed, decor.length + 7 * st.ways.length)), [x0, x1, y0, y1] = o.span, CV = MOON.cover;
      const fits = (c, f) => {
        const left = across(c, f), at = (x, y) => norm(add(c, add(scale(f, x), scale(left, y)))), cover = [];
        let lo = Infinity, hi = -Infinity;
        for (let x = x0; x <= x1 + 1e-9; x += MOON.step) for (let y = y0; y <= y1 + 1e-9; y += MOON.step) {
          const p = at(x, y), g = ground(p);
          if (!inside(p) || g.water || !offRoad(g, CV) || !clear(p, CV)) return null;
          lo = Math.min(lo, g.h); hi = Math.max(hi, g.h);
          if (hi - lo > o.level) return null;
          cover.push(p);
        }
        return { c, f, left, at, cover };
      };
      const lay = (got, lane) => {
        const { c, f, left, at, cover } = got, g = group(c, Math.max(x1 - x0, y1 - y0) / 2 + 0.04, o.kind), list = [];
        const put = (type, [x, y], rad, h, extra) => { const p = at(x, y), b = baseOf(p, rad); if (!b) return null; const d = Object.assign({ type, p, e: b.e, rad, yaw: yawOf(p, h) }, extra); list.push(d); return d; };
        if (o.build(Object.assign({ put, list, rc, g }, got)) === false) return null;
        let way = null;
        if (lane) {
          const avoid = cover.map((p) => ({ p, rad: CV }));
          for (const [x, y, h] of [[0, y1 + 0.045, left], [x1 + 0.045, 0, f], [x0 - 0.045, 0, scale(f, -1)]]) {
            const q = at(x, y);
            way = lot(q, 0.02, 0.03) && laneTo(q, h, { g, avoid, most: o.lane });
            if (way) break;
          }
          if (!way) return null;
        }
        for (const d of list) { decor.push(Object.assign({ o: rc(), s: 1, g }, d)); hold(d.p, d.rad); }
        for (const p of cover) hold(p, CV);
        if (way) { hold(way.pts[0], 0.03); layLane(way, g, { start: 'yard', yard: 0.02, rnd: rc }); }
        return Object.assign({ g, rc }, got);
      };
      let places = o.places;
      if (!places) {                                             // the flattest places first
        const spots = [];
        for (let t = 0; t < o.looks; t++) {
          const p = unit(rc);
          if (!inside(p)) continue;
          const g = ground(p);
          if (g.water || !offRoad(g, 0.1) || g.h > (o.high || 0.05) || (o.where && !o.where(g, p))) continue;
          const [t1, s1] = frameAt(p);
          let rough = 0;
          for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) rough += Math.abs(ground(norm(add(p, add(scale(t1, a * 0.12), scale(s1, b * 0.12))))).h - g.h);
          spots.push({ p, rough });
        }
        spots.sort((u, v) => u.rough - v.rough);
        places = spots.slice(0, o.tries).flatMap((sp) => {
          const [t1, s1] = frameAt(sp.p), a0 = rc() * TAU;
          return Array.from({ length: MOON.turns }, (_, k) => { const a = a0 + k * TAU / MOON.turns; return { p: sp.p, f: turnTo(sp.p, add(scale(t1, Math.cos(a)), scale(s1, Math.sin(a)))) }; });
        });
      }
      for (const lane of o.lane ? [true, false] : [false]) for (const pl of places) {
        const got = fits(pl.p, pl.f), done = got && lay(got, lane);
        if (done) return done;
      }
      return null;
    };
    const has = (type) => decor.some((d) => d.type === type);
    const CP = MOON.camp;
    const camp = () => {                                         // the base
      if (has('moonDome')) return;
      square({ seed: 71, kind: 'base', span: CP.span, level: CP.level, looks: CP.looks, tries: CP.tries, lane: CP.lane, build: ({ put, list, at, c, f, left, rc }) => {
        const D = CP.dome, domes = CP.domes.map(([x, y, s]) => put('moonDome', [x, y], D * s, left, { s }));
        if (domes.some((d) => !d)) return false;
        domes[0].site = { c, f, left };                         // where the base lies, for the monorail out to the mine
        for (let k = 1; k < domes.length; k++) {               // a tube from the big dome to each small one, its ends inside both
          const [xa, ya] = CP.domes[0], [xb, yb, sb] = CP.domes[k], dx = xb - xa, dy = yb - ya, dl = Math.hypot(dx, dy);
          const a = D * 0.8, b = dl - D * sb * 0.8, mid = (a + b) / 2, p = at(xa + dx / dl * mid, ya + dy / dl * mid);
          list.push({ type: 'moonTube', p, e: (domes[0].e + domes[k].e) / 2, rad: 0.008, yaw: yawOf(p, turnTo(p, sub(at(xb, yb), at(xa, ya)))), len: (b - a) * R });
        }
        for (const xy of CP.solar) if (!put('moonSolar', xy, 0.016, left)) return false;
        if (!put('moonDish', CP.dish, 0.02, turnTo(at(...CP.dish), add(scale(f, rc() - 0.5), left)))) return false;
        const pad = put('moonPad', CP.pad, 0.034, left);
        if (!pad) return false;
        list.push({ type: 'moonLander', p: pad.p, e: pad.e + 0.004, rad: 0.02, yaw: pad.yaw + 0.7 });
        if (!put('moonRover', CP.rover, 0.012, f) || !put('moonFlag', CP.flag, 0.004, left)) return false;
        if (!put('moonPrint', CP.print, 0.036, left) || !put('moonGarage', CP.garage, 0.03, left)) return false;
        for (const xy of CP.parked) if (!put('moonRover', xy, 0.012, scale(left, -1))) return false;   // nose in at its charger
      } });
    };
    // The mine, out at the end of the monorail: the rail sets off from behind the base or off either end, square to it
    // or fanned a little either way, as far as it can run straight over level ground clear of all, and the mine is
    // laid where it ends. The rail's beam stands level, MOON.rail.high over the highest ground under it, on pylons.
    const MI = MOON.mine, RL = MOON.rail;
    const mine = () => {
      const home = decor.find((d) => d.type === 'moonDome' && d.site);
      if (!home || has('moonDigger')) return;
      const { c, f, left } = home.site, [x0, x1, y0] = CP.span, at = (x, y) => norm(add(c, add(scale(f, x), scale(left, y))));
      for (const [s0, h0] of [[at(0.02, y0 - 0.045), scale(left, -1)], [at(x0 - 0.045, -0.05), scale(f, -1)], [at(x1 + 0.045, -0.06), f]]) {
        for (const reach of RL.reach) for (const fan of [0, -RL.fan, RL.fan]) {
          const h = turnTo(s0, add(scale(h0, Math.cos(fan)), scale(cross(s0, h0), Math.sin(fan)))), hs = [];
          let ok = true;
          for (let s = 0; s <= reach + 1e-9 && ok; s += 0.01) {
            const p = along(s0, h, s), g = ground(p);
            if (!inside(p) || g.water || !offRoad(g, 0.015) || !clear(p, 0.008)) ok = false;
            else hs.push(g.h);
          }
          if (!ok || Math.max(...hs) - Math.min(...hs) > RL.level) continue;
          const sm = reach - MI.station[0], mc = along(s0, h, sm), fm = norm(add(scale(s0, -Math.sin(sm)), scale(h, Math.cos(sm))));
          const top = Math.max(...hs) + RL.high;                 // (the beam's height, above the highest ground under it)
          const site = square({ seed: 73, kind: 'mine', span: MI.span, level: MI.level, places: [{ p: mc, f: fm }], lane: 0, build: ({ put, list, at: am, f: fw, left: lf }) => {
            const end = put('moonStation', MI.station, 0.014, fw);
            if (!end || !put('moonHopper', MI.hopper, 0.016, lf)) return false;
            end.tall = Math.max(0.01, top - end.e);
            const [b0, b1] = MI.belt, bp = am((b0[0] + b1[0]) / 2, b0[1]), bl = b1[0] - b0[0];
            list.push({ type: 'moonConveyor', p: bp, e: ground(bp).h, rad: 0.008, yaw: yawOf(bp, scale(fw, -1)), len: bl * R });   // (its high end at the hopper)
            if (!put('moonDigger', MI.digger, 0.03, fw)) return false;   // (its bucket wheel to the face it digs)
            for (const [x, y, sz] of MI.ore) if (!put('moonOre', [x, y], 0.022 * sz, lf, { s: sz })) return false;
          } });
          if (!site) continue;
          // the rail: a station at the base's end, pylons every RL.step, the beam between them
          const n = Math.round(reach / RL.step), pts = [];
          for (let k = 0; k <= n; k++) pts.push(along(s0, h, reach * k / n));
          const sb = baseOf(s0, 0.014), se = sb ? sb.e : ground(s0).h;
          decor.push({ type: 'moonStation', p: s0, e: se, tall: Math.max(0.01, top - se), rad: 0.014, yaw: yawOf(s0, scale(h, -1)), o: site.rc(), s: 1, g: site.g });
          for (const [p0, d0] of [[s0, h], [along(s0, h, reach), scale(h, -1)]]) hold(along(p0, turnTo(p0, d0), 0.025), 0.03);   // (the decks, along the beam)
          pts.forEach((p, k) => {
            const e = ground(p).h;
            decor.push({ type: 'railPylon', p, e, tall: top - e, rad: 0.004, yaw: yawOf(p, h), o: site.rc(), s: 1, g: site.g });
            if (k) { const q = norm(lerp(pts[k - 1], p, 0.5)); decor.push({ type: 'railBeam', p: q, e: top, len: apart(pts[k - 1], p) * R, rad: 0.004, yaw: yawOf(q, turnTo(q, sub(p, pts[k - 1]))), o: site.rc(), s: 1, g: site.g }); }
          });
          const w = { pts, w: 0.006, walk: 0, g: site.g, to: home.g, at: pts[0], o: site.rc(), people: [], ends: ['cap', 'cap'], square: null, kind: 'rail', top };
          for (const p of pts) hold(p, w.w);
          st.ways.push(w);
          return;
        }
      }
    };
    const PT = MOON.port, SO = MOON.solar, LB = MOON.lab, CA = MOON.cave;
    const port = () => {                                         // the spaceport: rocket and tower, the tanks, the cargo depot
      if (has('moonRocket')) return;
      square({ seed: 74, kind: 'port', span: PT.span, level: PT.level, looks: PT.looks, tries: PT.tries, lane: PT.lane, build: ({ put, list, left }) => {
        const pad = put('moonLaunch', PT.pad, 0.045, left);
        if (!pad) return false;
        list.push({ type: 'moonRocket', p: pad.p, e: pad.e + 0.006, rad: 0.02, yaw: pad.yaw });
        if (!put('moonGantry', PT.tower, 0.02, left) || !put('moonTanks', PT.tanks, 0.035, left) || !put('moonCargo', PT.cargo, 0.045, left)) return false;
      } });
    };
    const solar = () => {                                        // a solar farm: rows of panels, and the box they feed
      if (has('moonBox')) return;
      square({ seed: 75, kind: 'solar', span: SO.span, level: SO.level, looks: SO.looks, tries: SO.tries, lane: SO.lane, build: ({ put, f, left }) => {
        for (const y of SO.rows) for (const x of SO.cols) if (!put('moonSolar', [x, y], 0.016, left)) return false;
        if (!put('moonBox', SO.box, 0.012, f)) return false;
      } });
    };
    const lab = () => {                                          // a science station
      if (has('moonHut')) return;
      square({ seed: 76, kind: 'lab', span: LB.span, level: LB.level, looks: LB.looks, tries: LB.tries, lane: LB.lane, build: ({ put, left }) => {
        if (!put('moonHut', LB.hut, 0.026, left) || !put('moonMast', LB.mast, 0.008, left) || !put('moonSeismo', LB.seismo, 0.012, left) || !put('moonMirror', LB.mirror, 0.014, left)) return false;
      } });
    };
    const cave = () => {                                         // the way down into a lava tube, up in the highlands
      if (has('moonCave')) return;
      square({ seed: 77, kind: 'cave', span: CA.span, level: CA.level, looks: CA.looks, tries: CA.tries, lane: CA.lane, high: 0.08, where: (g) => g.v > 0.1,
        build: ({ put, left }) => { if (!put('moonCave', [0, 0], 0.045, left)) return false; } });
    };
    const crew = () => {                                         // astronauts about each site: two bands at the base, one at the others
      for (const type of ['moonDome', 'moonRocket', 'moonDigger', 'moonHut']) {
        const d = decor.find((x) => x.type === type);
        if (!d || herds.some((h) => h.kind === 'astro' && dot(h.home, d.p) > Math.cos(0.32))) continue;
        for (let n = type === 'moonDome' ? 2 : 1; n > 0; n--) herdAt('astro', () => true, () => true, d.p, type === 'moonDome' ? 0.22 : 0.15);
      }
    };
    const landers = () => {
      for (let n = part >= 1 ? 2 : 1; n > 0; n--) {
        const d = raise('moonLander', 0.02, (g) => g.h < 0.05, { s: 0.85 });
        if (d) raise('moonFlag', 0.004, () => true, {}, d.p, 0.035);
      }
    };
    const rimOf = (p) => { let k = 0; for (const c of craters) { const x = Math.acos(Math.min(1, dot(p, c.c))) / c.rad; if (x < 1.6) k = Math.max(k, Math.exp(-((x - 1) / 0.22) * ((x - 1) / 0.22))); } return k; };
    const boulders = (from, to) => { for (let i = from; i < to; i++) {
      const y = 1 - 2 * (i + 0.5) / N, rr = Math.sqrt(1 - y * y), ph = i * GOLD;
      const p0 = norm(add([rr * Math.cos(ph), y, rr * Math.sin(ph)], scale(unit(r), 0.009)));
      if (!fillable(p0)) continue;
      const g0 = ground(p0);
      if (g0.water || g0.d < HW + 0.0175) continue;
      const odds = MOON.rocks * (1 + 3 * rimOf(p0) + (g0.h > rockLine ? 1.5 : 0));
      for (let k = r() < odds % 1 ? Math.ceil(odds) : Math.floor(odds); k > 0; k--) {
        const s = 0.25 + Math.pow(r(), 2.2) * 1.2, rad = 0.0125 * s, at = tryAt(p0, 0.012, rad);
        if (at) plant('rock', at.p, at.g, rad, s);
      }
    } };
    return [camp, mine, port, solar, lab, cave, landers, crew, ...Array.from({ length: FILLS }, (_, k) => () => { if (!k) margin(); boulders(Math.floor(N * k / FILLS), Math.floor(N * (k + 1) / FILLS)); })];
  };
  const growAll = (...args) => grow(...args).forEach((stage) => stage());
  const GROW_STAGES = 36;                                    // how many stages grow() has (Japan, cities, the airport, villages, farms, four of landmarks, herds, 24 fills, boats, dolphins)

  /* the planet as first made */
  // Each quarter is drawn again until it fits on its own without its big corners softened; one of them has an O.
  const loopAt = Math.floor(mulberry32(mixSeed(31, 0))() * SECTORS), sectors = [];
  if (drawn) for (let s = 0; s < SECTORS; s++) {   // a road you drew: your shape in each quarter, softened only where too tight
    const ya = levels[s], yb = levels[(s + 1) % SECTORS];
    sectors[s] = { gen: 0, area: 'forest', kind: 'drawn', amp: 1, ya, yb, cx: Math.cos((ya + yb) / 2), shape: drawn.parts[s], noise: makeNoise(mixSeed(s + 11, 0)) };
  }
  else for (let s = 0; s < SECTORS; s++) {
    for (let draw = 0; draw < 6; draw++) {
      const sec = makeSector(s, 0, draw, 'forest', s === loopAt ? true : null);
      sectors[s] = sec;
      soften(Array.from({ length: SECTORS }, (_, t) => (t === s ? sec : { ya: levels[t], yb: levels[(t + 1) % SECTORS], amp: 0 })), 0, s, SOLO);
      if (!sec.shape || !sec.shape.big || sec.amp > 0.999) break;
    }
  }
  const first = soften(sectors, 0);
  for (const sec of sectors) if (sec.shape && sec.shape.big && sec.amp < 0.999) sec.amp = 0;   // a big corner softened is no corner
  const still = blur(first.K.map(Math.abs), 16, 1), crossAt = crossingsOf(first).flatMap(({ i, j }) => [i, j]);
  let i0 = -1;                                   // the start line goes on the straightest stretch, away from any crossing
  for (let i = 0; i < M; i++) if (!crossAt.some((x) => Math.abs(wrap(i - x + M / 2) - M / 2) < 130) && (i0 < 0 || still[i] < still[i0])) i0 = i;
  if (i0 < 0) i0 = 0;
  const st = Object.assign({ i0, sectors, cells: new Array(PIECES).fill(null), decor: [], boats: [], ways: [], fields: [], herds: [], pods: [], cities: [], airports: [] }, layTrack(sectors, i0));
  if (drawn) fit = landOfRoad(st.P);             // the land takes the shape of the road you drew
  profile(st);
  features(st, Array.from({ length: PIECES }, (_, c) => c), mulberry32(mixSeed(60, 0)));
  growAll(st, () => true, 1, mulberry32(mixSeed(80, 0)));

  const lapTime = lapOf(st);
  let pole = [0, 0, 0];                          // the loop's own pole, used to spin the planet like a globe
  for (let i = 0; i < M; i += 4) pole = add(pole, cross(st.P[i], st.P[(i + 4) % M]));
  pole = norm(pole);

  const clouds = [];
  for (let c = rint(2, 5); c > 0; c--) {
    let at = unit(rnd);
    for (let t = 0; t < 12 && dot(at, st.P[0]) > 0.35; t++) at = unit(rnd);   // not parked over the start line
    clouds.push({ at, axis: unit(rnd), speed: (0.015 + rnd() * 0.025) * (rnd() < 0.5 ? -1 : 1), alt: R + 0.21 + rnd() * 0.07, s: 0.7 + rnd() * 0.5 });
  }
  const moon = rnd() < 0.55 ? { axis: norm([rnd() - 0.5, 1.4, rnd() - 0.5]), speed: 0.16 + rnd() * 0.12, r: 0.04 + rnd() * 0.025, phase: rnd() * TAU } : null;
  // Hot-air balloons fly rounds that never cross high ground; one that finds none stays home.
  const balloons = [], sky = mulberry32(mixSeed(90, 0));
  const clearRound = (bl) => {
    const k = bl.axis, v = bl.at, c = cross(k, v), kv = dot(k, v);
    for (let s = 0; s < 90; s++) {
      const ph = TAU * s / 90, co = Math.cos(ph), si = Math.sin(ph), f = kv * (1 - co);
      const p = norm([v[0] * co + c[0] * si + k[0] * f, v[1] * co + c[1] * si + k[1] * f, v[2] * co + c[2] * si + k[2] * f]);
      if (terrainOf(st, p).h > bl.alt - R - 0.035) return false;
    }
    return true;
  };
  for (let n = rint(1, 2); n > 0; n--) {
    const bl = { at: unit(rnd), axis: unit(rnd), speed: (0.01 + rnd() * 0.015) * (rnd() < 0.5 ? -1 : 1), alt: R + 0.06 + rnd() * 0.026, s: 0.8 + rnd() * 0.3, c: rint(0, 1), phase: rnd() * TAU };
    let ok = clearRound(bl);
    for (let t = 0; t < 24 && !ok; t++) { bl.at = unit(sky); bl.axis = unit(sky); ok = clearRound(bl); }
    if (ok) balloons.push(bl);
  }
  const birds = { at: unit(rnd), axis: unit(rnd), speed: 0.1 + rnd() * 0.06, alt: R + 0.1 + rnd() * 0.04, n: rint(3, 5) };
  // More birds, and a little plane that flies a round of its own above them: a draw of their own, so the rest is as it was.
  const airRnd = mulberry32(mixSeed(95, 0));
  const flocks = [birds].concat(Array.from({ length: rint(1, 2, airRnd) }, () => ({ at: unit(airRnd), axis: unit(airRnd), speed: (0.08 + airRnd() * 0.07) * (airRnd() < 0.5 ? -1 : 1), alt: R + 0.08 + airRnd() * 0.05, n: rint(3, 6, airRnd) })));
  // A plane flies a full round of the planet: its axis is turned square to where it starts (as drawn, a plane could start
  // close to its own axis and only circle on the spot).
  const fullRound = (o) => { const a = sub(o.axis, scale(o.at, dot(o.axis, o.at))); o.axis = Math.hypot(a[0], a[1], a[2]) > 1e-3 ? norm(a) : frameAt(o.at)[0]; return o; };
  const plane = fullRound({ at: unit(airRnd), axis: unit(airRnd), speed: 0.3 + airRnd() * 0.08, alt: R + 1.05 + airRnd() * 0.05 });   // high, at its true size, and at a plane's speed: about 140 km/h against the car's 90
  // Two more: a little plane lower down, in a colour of its own, and an airliner above the clouds. A draw of their own too.
  const jetRnd = mulberry32(mixSeed(97, 0)), roundOf = (lo, hi) => fullRound({ at: unit(jetRnd), axis: unit(jetRnd), speed: lo + jetRnd() * (hi - lo) });
  const planes = [Object.assign({ kind: 'prop', c: 0 }, plane),
    Object.assign(roundOf(0.3, 0.38), { kind: 'prop', c: 1, alt: R + 0.92 + jetRnd() * 0.05 }),
    Object.assign(roundOf(0.46, 0.54), { kind: 'jet', c: 0, alt: R + 1.4 + jetRnd() * 0.05 })];   // the jet half as fast again

  // The AI drivers of this planet.
  const names = shuffle(['KIRO', 'NOVA', 'ZETA', 'ORBI', 'LUMA', 'VEGA', 'TACT', 'ECHO', 'MIRA', 'ONYX', 'PIXL', 'RUNE', 'AXIS', 'HALO']);
  const styles = shuffle(['Late braker', 'Smooth lines', 'Risk taker', 'Drift artist', 'Steady pace', 'Corner cutter']);
  const gaps = [1, 1.025 + rnd() * 0.03, 1.07 + rnd() * 0.05];
  const rivals = gaps.map((g, i) => ({ name: names[i] + '-' + rint(2, 99), style: styles[i], lap: lapTime * g }));

  const radiusM = rint(300, 520);           // metres in a planet radius
  // The AI's par for the endless run: how far the fastest AI driver gets before its clock runs out, on this road.
  const par = (() => {
    const g = gatesOf(st).sort((a, b) => a - b), first = g.find((i) => i > 0) ?? g[0];
    let at = g.indexOf(first), left = RUN.start, dist = lengthBetween(st, 0, first);
    for (let n = 0; n < 400; n++) {
      const a = g[at], b = g[(at + 1) % g.length], t = timeBetween(st, a, b), len = lengthBetween(st, a, b);
      left += bonusShare(n) * t;
      if (left < t) return dist + len * left / t;
      left -= t; dist += len; at = (at + 1) % g.length;
    }
    return dist;
  })();
  // The sky: how far the sun's path leans off the road's pole, and which way; the hour on the grid when the planet is
  // first seen; the moon's path. A draw of its own, so the land and the road are what they were.
  const skyRnd = mulberry32(seed * 7919 + 17);
  const heavens = { tilt: 0.3 + skyRnd() * 0.3, toward: skyRnd() * TAU, hour: 8.5 + skyRnd() * 4, moonTilt: 0.35 + skyRnd() * 0.5, moonToward: skyRnd() * TAU, moonPhase: skyRnd() * TAU };
  // The Moon has no air: no clouds, balloons, birds or planes in its sky (all drawn all the same, so the rest is as it
  // was); satellites go round it instead, each on a round of its own, higher and slower than a plane
  if (lunar) {
    for (const list of [clouds, balloons, flocks]) list.length = 0;
    const sr = mulberry32(mixSeed(72, 0));
    planes.splice(0, planes.length, ...Array.from({ length: MOON.sats }, (_, k) => Object.assign(fullRound({ at: unit(sr), axis: unit(sr), speed: 0.1 + sr() * 0.08 }), { kind: 'sat', c: k % 2, alt: R + 0.6 + k * 0.22 + sr() * 0.05 })));
  }
  const data = {
    seed, world, lunar, drawn: !!drawn, up: drawn ? drawn.up : 0, name, biome, pole, peak, centres, noise: detail, clouds, moon, sky: heavens, balloons, birds, flocks, plane, planes, rivals,
    lapTime, corners: st.cornerAt.length, cornerAt: st.cornerAt, lengthKm: st.L * radiusM / 1000, topKmh: vmax * radiusM * 3.6,
    kmPerUnit: radiusM / 1000, parKm: par * radiusM / 1000, vmax,
    terrainOf, lapOf, gatesOf, timeBetween, bonusShare,
    terrain: (p) => terrainOf(data.st, p), zoneOf, areaOf: (st, p) => areaOf(st.sectors, p),
    // A new far side: quarter q gets new waves and new land. Nothing changes until the result is adopted;
    // the steps are for the view to run one per frame.
    plan(q, area = 'forest') {
      if (lunar) area = 'forest';                 // (the Moon stays the Moon)
      const cur = data.st, next = cur.sectors.slice(), cq = centres[q], gen = cur.sectors[q].gen + 1;
      let growing = null;
      const made = { i0: cur.i0, sectors: next, cells: cur.cells.slice(), decor: null, boats: null, ways: null, fields: null, herds: null, pods: null, cities: null, airports: null };
      const inside = (p) => p[0] * cq[0] + p[2] * cq[2] > -0.1;
      const per = PIECES / SECTORS, pieces = Array.from({ length: per * 2 }, (_, k) => wrapTo(q * per - per + k, PIECES));
      // A draw of the new quarter: softened on its own, then beside its neighbours. One that had to be
      // flattened to fit is drawn again, and the liveliest of the draws is kept.
      let best = null;
      const draw = (n) => () => {
        if (best && best.amp >= (best.shape && best.shape.big ? 0.999 : 0.6)) return;
        const sec = makeSector(q, gen, n, area);
        next[q] = sec;
        soften(alone(next, q), cur.i0, q, SOLO);
        soften(next, cur.i0, q);
        if (sec.shape && sec.shape.big && sec.amp < 0.999) sec.amp = 0;   // a big corner softened is no corner
        if (sec.amp && sec.shape && sec.shape.crossings && !clearOfStart(layTrack(next, cur.i0))) sec.amp = 0;   // nor one that crosses itself on the grid
        if (!best || sec.amp > best.amp) best = sec;
      };
      return {
        st: made, centre: cq,
        steps: [
          draw(0), draw(1), draw(2), draw(3),
          () => {
            const lay = () => { Object.assign(made, layTrack(next, cur.i0)); profile(made); return lapOf(made); };
            next[q] = best;
            // the lap stays about as long as the planet's first one, so lap times can be compared
            // (a quarter that swings toward a pole is shorter as it bends more, so a change is kept only if it helps)
            let t = lay();
            if (best.shape && best.shape.big) return;          // big corners keep their shape; the lap is as long as they make it
            for (let it = 0; it < 10 && t > lapTime * 1.07; it++) {
              const was = best.amp;
              best.amp = was * 0.93;
              const t2 = lay();
              if (t2 >= t) { best.amp = was; t = lay(); break; }
              t = t2;
            }
            for (let it = 0; it < 8 && t < lapTime * 0.93 && best.amp * 1.08 <= ROAD_SHAPE.stretch; it++) {
              const was = best.amp;
              best.amp = was * 1.08;
              if (tight(layTrack(alone(next, q), cur.i0), cur.i0, q, SOLO) || tight(layTrack(next, cur.i0), cur.i0, q, KMAX)) { best.amp = was; break; }
              const t2 = lay();
              if (t2 <= t) { best.amp = was; t = lay(); break; }
              t = t2;
            }
          },
          () => {
            features(made, pieces, mulberry32(mixSeed(60 + q, gen)));
            // a kept bridge that reaches onto the new road is laid again, on the road as it is now
            const doing = new Set(pieces), reaches = (br) => {
              const ramp = br.ramp || BRIDGE_RAMP;
              for (let j = -ramp; j <= br.n + ramp; j++) if (doing.has(cellOf(made, br.a + j))) return true;
              return false;
            };
            made.cells.forEach((cell, c) => { if (!doing.has(c) && cell.bridges.some(reaches)) made.cells[c] = Object.assign({}, cell); });
          },
          () => {
            // A village, a farm or a herd goes as a whole if any of it stands in the part remade; its room is filled again.
            const gone = new Set();
            for (const d of cur.decor) if (d.g && inside(d.p)) gone.add(d.g);
            // and a village whose lane no longer meets the road where it ran
            const met = (w) => { const g = terrainOf(made, w.pts[w.pts.length - 1]); return Math.abs(g.d - HW - LIFE.street.lane.join) < LIFE.street.lane.miss && made.E[g.i] === 0 && !(made.hill[g.i] > 0); };
            for (const w of cur.ways) if (w.pts.some(inside) || (w.ends && w.ends[1] === 'road' && !met(w))) gone.add(w.g);
            for (const f of cur.fields) if (f.cover.some(inside) || inside(f.p)) gone.add(f.g);
            for (const h of cur.herds) if (h.spots.some(inside)) gone.add(h.g);
            for (const cy of (cur.cities || []).concat(cur.airports || [])) if (cy.cover.some(inside)) gone.add(cy.g);
            // and a group whose lane runs into one that goes goes with it: its lane would lead nowhere
            for (let more = true; more;) { more = false; for (const w of cur.ways) if (w.to && gone.has(w.to) && !gone.has(w.g)) { gone.add(w.g); more = true; } }
            const keep = (x) => (x.g ? !gone.has(x.g) : !inside(x.p));
            made.decor = cur.decor.filter(keep); made.ways = cur.ways.filter(keep); made.fields = cur.fields.filter(keep); made.herds = cur.herds.filter(keep);
            // a street a lane ran on from, kept when the lane goes: its end a dead end again (copied, not changed)
            for (const w of cur.ways) if (w.gate && gone.has(w.g) && !gone.has(w.gate.g)) {
              const i = made.ways.findIndex((x) => x.g === w.gate.g && !x.kind && x.pts[w.gate.e ? x.pts.length - 1 : 0] === w.gate.p);
              if (i >= 0) { const sw = Object.assign({}, made.ways[i], { ends: made.ways[i].ends.slice() }); sw.ends[w.gate.e] = 'cap'; made.ways[i] = sw; }
            }
            made.cities = (cur.cities || []).filter(keep); made.airports = (cur.airports || []).filter(keep);
            made.boats = cur.boats.filter((b) => !b.edge.some(inside) && !inside(b.p));
            made.pods = cur.pods.filter((d) => !d.edge.some(inside) && !inside(d.p));
            growing = grow(made, inside, 0.55, mulberry32(mixSeed(80 + q, gen)), gone);
          },
          ...Array.from({ length: GROW_STAGES }, (_, k) => () => { if (growing && growing[k]) growing[k](); })   // one a frame: as many as grow() has
        ]
      };
    },
    // The whole planet turned to the other kind of country, for the first screen's slow change: each thing that has a
    // counterpart there becomes it where it stands (a house a machiya, a barn a farmhouse, a chapel a shrine, a lamp a
    // stone lantern, a fountain or a factory a pagoda, a castle a Japanese castle, the trees cherry trees and bamboo but
    // the pines up on the mountains, the crops rice), what has none there goes (the torii, the koi ponds), and the herds
    // change kind. The road and the land stay as they are. Gives the new state and what each thing became: itself if it
    // stays, null if it goes.
    restyle(to) {
      const cur = data.st, J = to === 'japan', JP = LIFE.japan, high = data.peak * 0.22, mid = (a) => (a[0] + a[1]) / 2;
      const three = (d) => ({ c: Math.floor(d.o * 3) % 3, wc: Math.floor(d.o * 7) % 3 });
      const into = J ? {
        house: () => ({ type: 'jhouse' }),
        barn: (d) => Object.assign({ type: 'jhouse', w: JP.farmhouse.w, hh: JP.farmhouse.h, d: JP.farmhouse.d, lit: true }, three(d)),
        chapel: () => ({ type: 'shrine' }),
        fountain: () => ({ type: 'pagoda', s: JP.pagoda.square }),
        factory: () => ({ type: 'pagoda', s: mid(JP.pagoda.s) }),
        lamp: () => ({ type: 'lantern' }),
        castle: () => ({ type: 'jcastle' }),
        round: () => ({ type: 'sakura' }),
        pine: (d) => (d.e > high ? undefined : { type: 'bamboo', s: d.s * 0.68 })
      } : {
        jhouse: () => ({ type: 'house' }),
        shrine: () => ({ type: 'chapel' }),
        pagoda: (d) => (!d.g || d.g.kind === 'works' ? { type: 'factory', s: 1 } : d.g.kind === 'temple' ? { type: 'chapel', s: 1 } : { type: 'fountain', s: 1 }),
        lantern: () => ({ type: 'lamp' }),
        jcastle: () => ({ type: 'castle' }),
        sakura: () => ({ type: 'round' }),
        bamboo: (d) => ({ type: 'pine', s: d.s / 0.68 }),
        roadTorii: () => null, streetTorii: () => null, koi: () => null
      };
      const map = new Map(), decor = [];
      for (const d of cur.decor) {
        const f = into[d.type], change = f ? f(d) : undefined;
        const now = change === undefined ? d : change && Object.assign({}, d, change);
        map.set(d, now);
        if (now) decor.push(now);
      }
      const fields = cur.fields.map((f) => {
        if (!!f.paddy === J) return f;
        const n = J ? data.biome.japan.paddy.length : data.biome.crops.length, now = Object.assign({}, f, { paddy: J, crop: Math.floor(f.o * n) % n });
        map.set(f, now);
        return now;
      });
      const kinds = J ? { cow: 'deer', sheep: 'deer', rabbit: 'deer' } : { deer: 'cow' };
      const herds = cur.herds.map((h) => (kinds[h.kind] ? Object.assign({}, h, { kind: kinds[h.kind] }) : h));
      const sectors = cur.sectors.map((sec) => Object.assign({}, sec, { area: to }));
      return { st: Object.assign({}, cur, { sectors, decor, fields, herds }), map };
    },
    // The whole planet under the sea, for the first screen: the land of every quarter sinks deep but for its mountains, which
    // stay as islands with what stood on them; the road keeps its shape on its own strip of land all the way round, with
    // plants along it, and boats and dolphins fill the new sea (in steps
    // to run one a frame). Nothing changes until the result is adopted; the land as it was is kept by whoever wants it back.
    flood() {
      const was = data.st, sectors = was.sectors.map((sec) => Object.assign({}, sec, { area: 'ocean' }));
      const made = Object.assign({}, was, { sectors, cells: was.cells.map(() => null), decor: [], ways: [], fields: [], herds: [], boats: [], pods: [], cities: [], airports: [] });
      let growing = null;
      return {
        st: made,
        steps: [
          () => features(made, made.cells.map((_, c) => c), mulberry32(mixSeed(97, data.seed))),
          () => {
            // what stood up on the mountains stays on the islands they make: a thing on its own, or a group (a farm, a
            // landmark) all of it there, with its lane as far as it keeps to the island; but no village or city with
            // streets (they go under with the rest)
            const streets = new Set(was.ways.filter((w) => !w.kind).map((w) => w.g).concat((was.cities || []).concat(was.airports || []).map((cy) => cy.g))), whole = new Map();
            for (const d of was.decor) if (d.g) whole.set(d.g, (whole.has(d.g) ? whole.get(d.g) : true) && isleOf(made, d.p));
            made.decor = was.decor.filter((d) => (d.g ? whole.get(d.g) && !streets.has(d.g) : isleOf(made, d.p)));
            made.ways = was.ways.filter((w) => w.kind && whole.get(w.g) && !streets.has(w.g)).map((w) => {
              let n = 0;
              while (n < w.pts.length && isleOf(made, w.pts[n])) n++;
              return n >= 2 ? Object.assign({}, w, { pts: w.pts.slice(0, n), ends: [w.ends[0], n === w.pts.length ? w.ends[1] : 'cap'], to: null, gate: null }) : null;
            }).filter(Boolean);
          },
          () => { growing = grow(made, () => true, 1, mulberry32(mixSeed(98, data.seed))); },
          ...Array.from({ length: GROW_STAGES }, (_, k) => () => { if (growing && growing[k]) growing[k](); })
        ]
      };
    },
    adopt(next) {
      data.st = next;
      for (const key of ['i0', 'sectors', 'cells', 'decor', 'boats', 'ways', 'fields', 'herds', 'pods', 'cities', 'airports', 'P', 'T', 'B', 'K', 'v', 'ds', 'cum', 'L', 'off', 'E', 'tun', 'bank', 'hill', 'gorge']) data[key] = next[key];
    }
  };
  data.adopt(st);
  return data;
}

