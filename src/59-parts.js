/* ---------- the tuning parts as 3D models: engines, turbos, nitro bottles, wheels and brakes (seen close in the garage, and as the bag's pictures) ----------
   Low-poly toys in the cars' style, with no maker's names or badges. Model units, as the cars': z forward, y up, x across.
   Each part returns its shapes by material (steel, alu, iron, black, carbon, red, blue, gold, copper, white, yellow, glow) and what the
   garage needs to know of it: an engine its size and where turbos and a blower bolt on, a wheel its rim's radius. */
function partModels(h) {
  const { T3, box, slab } = h;
  const PI = Math.PI, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t;
  const raw = (P, N) => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T3.BufferAttribute(new Float32Array(N), 3)); return g; };
  // A profile turned round the x axis: points are [along, radius], run so that the outside is on their left (along to the right, radius up).
  // Round about, crisp where the profile turns.
  const turn = (pts, seg = 12) => {
    const P = [], N = [];
    for (let j = 0; j + 1 < pts.length; j++) {
      const [a0, r0] = pts[j], [a1, r1] = pts[j + 1], L = Math.hypot(a1 - a0, r1 - r0);
      if (L < 1e-9) continue;
      const na = -(r1 - r0) / L, nr = (a1 - a0) / L;
      for (let i = 0; i < seg; i++) {
        const t0 = TAU * i / seg, t1 = TAU * (i + 1) / seg, c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        if (r0 > 1e-9) { P.push(a0, r0 * c0, r0 * s0, a0, r0 * c1, r0 * s1, a1, r1 * c0, r1 * s0); N.push(na, nr * c0, nr * s0, na, nr * c1, nr * s1, na, nr * c0, nr * s0); }
        if (r1 > 1e-9) { P.push(a0, r0 * c1, r0 * s1, a1, r1 * c1, r1 * s1, a1, r1 * c0, r1 * s0); N.push(na, nr * c1, nr * s1, na, nr * c1, nr * s1, na, nr * c0, nr * s0); }
      }
    }
    return raw(P, N);
  };
  const turnZ = (pts, seg) => turn(pts, seg).rotateY(-PI / 2), turnY = (pts, seg) => turn(pts, seg).rotateZ(PI / 2);   // the same, round z or y
  // A round pipe along a path of points, its radius a number or a function of how far along (0 to 1); ends: 1 closes the start, 2 the end, 3 both.
  const sweep = (path, rad, seg = 6, ends = 0) => {
    const v = path.map((p) => new T3.Vector3(p[0], p[1], p[2])), n = v.length, rings = [], P = [], N = [];
    let nrm = null;
    for (let i = 0; i < n; i++) {
      const t = v[Math.min(i + 1, n - 1)].clone().sub(v[Math.max(i - 1, 0)]).normalize();
      if (!nrm) nrm = Math.abs(t.y) < 0.9 ? new T3.Vector3(0, 1, 0) : new T3.Vector3(1, 0, 0);
      nrm = nrm.clone().addScaledVector(t, -nrm.dot(t)).normalize();
      const b = t.clone().cross(nrm), r = typeof rad === 'function' ? rad(i / (n - 1)) : rad, ring = [];
      for (let k = 0; k < seg; k++) { const f = TAU * k / seg, d = nrm.clone().multiplyScalar(Math.cos(f)).addScaledVector(b, Math.sin(f)); ring.push([v[i].clone().addScaledVector(d, r), d]); }
      rings.push({ ring, t, c: v[i] });
    }
    const tri = (a, b, c) => { for (const q of [a, b, c]) { P.push(q[0].x, q[0].y, q[0].z); N.push(q[1].x, q[1].y, q[1].z); } };
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < seg; k++) {
      const a = rings[i].ring[k], b = rings[i].ring[(k + 1) % seg], c = rings[i + 1].ring[k], d = rings[i + 1].ring[(k + 1) % seg];
      tri(a, b, c); tri(b, d, c);
    }
    if (ends & 1) { const e = rings[0], m = e.t.clone().negate(); for (let k = 0; k < seg; k++) tri([e.c, m], [e.ring[(k + 1) % seg][0], m], [e.ring[k][0], m]); }
    if (ends & 2) { const e = rings[n - 1]; for (let k = 0; k < seg; k++) tri([e.c, e.t], [e.ring[k][0], e.t], [e.ring[(k + 1) % seg][0], e.t]); }
    return raw(P, N);
  };
  const bend = (pts, n = 7) => new T3.CatmullRomCurve3(pts.map((p) => new T3.Vector3(p[0], p[1], p[2]))).getPoints(n).map((p) => [p.x, p.y, p.z]);   // a smooth line through points
  const pipe = (pts, r, seg = 6, n = 7, ends = 0) => sweep(bend(pts, n), r, seg, ends);
  const outline = (pts, holes) => { const s = new T3.Shape(); pts.forEach(([x, y], i) => { if (i) s.lineTo(x, y); else s.moveTo(x, y); }); (holes || []).forEach((hp) => s.holes.push(new T3.Path(hp.map(([x, y]) => new T3.Vector2(x, y))))); return s; };
  // A front view (x across, y up) pushed along z from z0 to z1, its two ends chamfered.
  const prism = (pts, z0, z1, bevel = 0, holes) => new T3.ExtrudeGeometry(outline(pts, holes), { depth: z1 - z0 - bevel * 2, steps: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 }).translate(0, 0, z0 + bevel);
  // A block with all its edges chamfered: w across, hh up, d along z.
  const rb = (w, hh, d, x = 0, y = 0, z = 0, b = 0.00025) => prism([[-w / 2 + b, -hh / 2], [w / 2 - b, -hh / 2], [w / 2, -hh / 2 + b], [w / 2, hh / 2 - b], [w / 2 - b, hh / 2], [-w / 2 + b, hh / 2], [-w / 2, hh / 2 - b], [-w / 2, -hh / 2 + b]], -d / 2, d / 2, b).translate(x, y, z);
  const cylZ = (r, len, x, y, z, seg = 12) => new T3.CylinderGeometry(r, r, len, seg).rotateX(PI / 2).translate(x, y, z);
  const cylX = (r, len, x, y, z, seg = 12) => new T3.CylinderGeometry(r, r, len, seg).rotateZ(PI / 2).translate(x, y, z);
  const cylY = (r, len, x, y, z, seg = 12) => new T3.CylinderGeometry(r, r, len, seg).translate(x, y, z);
  // A thin sheet seen from both sides.
  const plate = (a, b, c, d) => {
    const u = new T3.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), w = new T3.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = u.cross(w).normalize(), P = [], N = [];
    for (const [q, s] of [[[a, b, c, a, c, d], 1], [[a, c, b, a, d, c], -1]]) for (const p of q) { P.push(p[0], p[1], p[2]); N.push(n.x * s, n.y * s, n.z * s); }
    return raw(P, N);
  };
  // A flat round dot facing +x (a drilled hole, a bolt's head).
  const dotX = (r, x, y, z, n = 6) => { const P = [], N = []; for (let i = 0; i < n; i++) { const t0 = TAU * i / n, t1 = TAU * (i + 1) / n; P.push(x, y, z, x, y + r * Math.cos(t0), z + r * Math.sin(t0), x, y + r * Math.cos(t1), z + r * Math.sin(t1)); N.push(1, 0, 0, 1, 0, 0, 1, 0, 0); } return raw(P, N); };
  // The other side's copy of a shape: x turned over, its faces still facing out.
  const flipX = (g0) => {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(), p = g.attributes.position.array, n = g.attributes.normal.array;
    for (const a of [p, n]) for (let i = 0; i < a.length; i += 9) { a[i] = -a[i]; for (let k = 0; k < 3; k++) { const t = a[i + 3 + k] * (k ? 1 : -1); a[i + 3 + k] = a[i + 6 + k] * (k ? 1 : -1); a[i + 6 + k] = t; } }
    g.deleteAttribute('uv');
    return g;
  };
  // A belt's line round wheels ([x, y, radius], going round anticlockwise), grown outward by its thickness.
  const hull = (cs, grow = 0) => {
    const out = [], n = cs.length;
    const lean = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), s = (a[2] - b[2]) / L, c = Math.sqrt(1 - s * s), ux = dx / L, uy = dy / L; return Math.atan2(s * uy - c * ux, s * ux + c * uy); };
    cs.forEach((c, i) => {
      const a0 = lean(cs[(i + n - 1) % n], c);
      let a1 = lean(c, cs[(i + 1) % n]);
      while (a1 < a0) a1 += TAU;
      const steps = Math.max(1, Math.ceil((a1 - a0) / (TAU / 14)));
      for (let k = 0; k <= steps; k++) { const f = a0 + (a1 - a0) * k / steps; out.push([c[0] + (c[2] + grow) * Math.cos(f), c[1] + (c[2] + grow) * Math.sin(f)]); }
    });
    return out;
  };
  // A part being put together: shapes by material.
  const kit = () => {
    const m = {};
    const put = (name, ...gs) => { (m[name] = m[name] || []).push(...gs.flat(3)); };
    const add = (o, f) => { for (const k in o) if (Array.isArray(o[k])) put(k, f ? o[k].map(f) : o[k]); };
    return { m, put, add };
  };
  const each = (m, f) => { const o = {}; for (const k in m) if (Array.isArray(m[k])) o[k] = m[k].map(f); return o; };
  const span = (m) => { const b = new T3.Box3(); for (const k in m) if (Array.isArray(m[k])) for (const g of m[k]) { g.computeBoundingBox(); b.union(g.boundingBox); } return b; };
  // Stand a part on y = 0 with the middle of its footprint on the origin; its points (anchors) move with it.
  const seat = (m, points = []) => {
    const b = span(m), dx = -(b.min.x + b.max.x) / 2, dy = -b.min.y, dz = -(b.min.z + b.max.z) / 2;
    each(m, (g) => g.translate(dx, dy, dz));
    for (const p of points) { p[0] += dx; p[1] += dy; p[2] += dz; }
    return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
  };

  /* ---- engines: the crankshaft along z, the front (its pulleys and belt) toward +z, the flywheel and clutch at the back ---- */
  const coil = (K, o, x, y, z) => { K.put('black', turnY([[0, 0.00046], [0.00055, 0.00046], [0.00055, 0]], 7).translate(x, y, z)); K.put(o.coil || 'steel', turnY([[0.00055, 0.00025], [0.0008, 0.00025], [0.0008, 0]], 5).translate(x, y, z)); };
  // the belt drive on the front: wheels [x, y, radius] anticlockwise from the crank's
  const drive = (K, z, wheels) => {
    wheels.forEach(([x, y, R], i) => K.put('steel', turnZ(i ? [[0, R], [0.0007, R], [0.0007, R * 0.5], [0.00045, R * 0.42], [0.00045, 0]]
      : [[0, R], [0.0007, R], [0.0007, R * 0.62], [0.0004, R * 0.54], [0.0004, R * 0.26], [0.0009, R * 0.22], [0.0009, 0]], i ? 9 : 12).translate(x, y, z)));
    K.put('black', prism(hull(wheels, 0.00016), z + 0.0001, z + 0.0006, 0, [hull(wheels, 0)]));
  };
  // the flywheel and the clutch on the back
  const clutch = (K, zr, yc, R) => {
    const z1 = zr - 0.00085;
    K.put('alu', turnZ([[zr - 0.0004, R + 0.00015], [zr, R + 0.00015]], 16).translate(0, yc, 0), turnZ([[zr - 0.0004, R], [zr - 0.0004, R + 0.00015]], 16).translate(0, yc, 0));
    K.put('steel', turnZ([[z1, R * 0.8], [z1, R], [zr - 0.0004, R]], 18).translate(0, yc, 0), turnZ([[z1 - 0.0011, 0], [z1 - 0.0011, R * 0.13], [z1 - 0.0005, R * 0.13]], 6).translate(0, yc, 0));
    K.put('iron', turnZ([[z1 - 0.00055, R * 0.34], [z1 - 0.0007, R * 0.34], [z1 - 0.0007, R * 0.6], [z1 - 0.0002, R * 0.82], [z1, R * 0.82]], 12).translate(0, yc, 0));
    K.put('black', turnZ([[z1 - 0.00055, R * 0.13], [z1 - 0.00055, R * 0.34]], 12).translate(0, yc, 0));
  };
  const sump = (zr, L, w, deep = 0.0025) => slab([[zr + 0.0005, deep], [zr + 0.0007, 0.0004], [zr + 0.0012, 0], [zr + L * 0.5, 0], [zr + L * 0.62, 0.001], [zr + L - 0.0008, 0.0012], [zr + L - 0.0005, deep]], w, 0.0003);
  const log = (z0, z1, r, seg = 10) => turnZ([[z0, 0], [z0, r * 0.62], [z0 + r * 0.4, r], [z1 - r * 0.4, r], [z1, r * 0.7], [z1, 0]], seg);   // a plenum: a round log along z
  const mouth = (K, r, x, y, z) => { K.put('steel', turnZ([[z - 0.0004, r], [z + 0.0003, r], [z + 0.0003, r * 0.74]], 10).translate(x, y, 0)); K.put('black', turnZ([[z + 0.0003, r * 0.74], [z + 0.0003, 0]], 10).translate(x, y, 0)); };   // a throttle facing forward

  // An engine with its cylinders in one upright row: the exhaust down its +x side, the intake on its -x side.
  const inline = (n, o) => {
    const K = kit(), p = 0.0024, L = n * p + 0.0012, zf = L / 2, zr = -L / 2, yc = 0.0034, zc = (i) => zf - 0.0006 - p * (i + 0.5);
    K.put('black', sump(zr, L, 0.0038), box(0.0042, 0.00014, L - 0.0004, 0, 0.0089, 0));                // the sump, the cover's gasket
    K.put(o.block, rb(0.0046, 0.0047, L, 0, 0.00455, 0));
    for (let i = 1; i < n; i++) K.put(o.block, box(0.0003, 0.0034, 0.0004, -0.0023, 0.0047, zc(i) + p / 2));   // ribs down the block's side
    K.put('copper', box(0.0047, 0.00012, L + 0.00006, 0, 0.0069, 0));                                  // the head gasket
    K.put('alu', rb(0.0048, 0.002, L, 0, 0.0079, 0), rb(0.0042, 0.0072, 0.0005, 0, 0.0058, zf + 0.00025, 0.0002));   // the head, the timing cover
    K.put(o.cover, rb(0.004, 0.0017, L - 0.0006, 0, 0.00975, 0, 0.0004));
    for (let i = 0; i < n; i++) coil(K, o, 0, 0.0106, zc(i));
    K.put('black', turnY([[0, 0.0005], [0.0003, 0.0005], [0.0003, 0]], 8).translate(0.0011, 0.0106, zf - 0.0009));   // the oil cap
    if (o.ribs) K.put(o.cover, ...[-1, 1].map((s) => box(0.0003, 0.0003, L - 0.0016, s * 0.00125, 0.0106, 0)));
    // the exhaust: a pipe from each cylinder, gathered in threes or all together, then down and back
    const packs = o.split ? [[0, 1, 2], [3, 4, 5]] : [[...Array(n).keys()]];
    K.put('steel', box(0.0003, 0.0009, L - 0.0008, 0.00245, 0.0079, 0));
    for (const pack of packs) {
      const zk = pack.reduce((s, i) => s + zc(i), 0) / pack.length - 0.0004;
      for (const i of pack) K.put('steel', pipe([[0.0023, 0.0079, zc(i)], [0.0034, 0.0078, zc(i)], [0.0041, 0.0066, mix(zc(i), zk, 0.4)], [0.0041, 0.0052, mix(zc(i), zk, 0.9)], [0.0041, 0.0044, zk]], 0.00042, 6, 6));
      K.put('steel', pipe([[0.0041, 0.0048, zk], [0.0041, 0.0032, zk - 0.0002], [0.0039, 0.0017, zk - 0.001], [0.0036, 0.0009, zk - 0.0024]], 0.00068, 8, 5, 1));
      K.put('black', dotX(0.0005, 0, 0, 0, 8).rotateY(PI / 2).rotateX(-0.32).translate(0.0036, 0.0009, zk - 0.00242));
    }
    // the intake: a log along the side, a runner over to each cylinder, the throttle at its front
    K.put(o.intake, log(zr + 0.0006, zf - 0.0006, 0.0011).translate(-0.0043, 0.007, 0));
    for (let i = 0; i < n; i++) K.put(o.intake, pipe([[-0.0022, 0.0081, zc(i)], [-0.0032, 0.009, zc(i)], [-0.0043, 0.0088, zc(i)], [-0.0045, 0.0074, zc(i)]], 0.00046, 6, 5));
    mouth(K, 0.00075, -0.0043, 0.007, zf - 0.0002);
    // the alternator, the oil filter, the dipstick, the starter
    K.put('alu', cylZ(0.001, 0.0015, -0.003, 0.0052, zf - 0.0003, 9));
    K.put(o.filter || 'white', cylX(0.00062, 0.0012, -0.0029, 0.0033, zf - 0.003, 8));
    K.put('steel', cylY(0.0001, 0.003, 0.0018, 0.0098, zr + 0.0012, 4), cylZ(0.00065, 0.0022, -0.0024, 0.0027, zr + 0.0009, 7));
    K.put('yellow', box(0.0005, 0.00025, 0.0005, 0.0018, 0.0113, zr + 0.0012));
    drive(K, zf + 0.0005, [[0, yc, 0.0015], [0.0019, 0.0064, 0.0009], [-0.003, 0.0052, 0.0008]]);
    clutch(K, zr, yc, 0.0031);
    const an = { sides: [[0.0047, 0.0038, L * 0.24], [-0.0053, 0.0038, L * 0.24], [0.0047, 0.0038, -L * 0.24], [-0.0053, 0.0038, -L * 0.24]], top: [0, 0.0106, 0], crank: [0, yc, zf + 0.0014] };
    const size = seat(K.m, [...an.sides, an.top, an.crank]);
    return Object.assign(K.m, { size, anchors: an });
  };

  // A trumpet standing on y = 0: a flared mouth you can see down.
  const stack = (hh, r, x, y, z, seg = 7) => turnY([[0, r], [hh * 0.55, r], [hh, r * 1.75], [hh, r * 1.45], [hh * 0.4, r * 0.72]], seg).translate(x, y, z);
  // An engine with two banks leant apart in a V (or, with two rows a bank, the four banks of a W).
  const vee = (n, o) => {
    const K = kit(), H = kit(), B = kit(), a = o.half * PI / 180, sa = Math.sin(a), ca = Math.cos(a), p = o.pitch, rows = o.rows || 1, many = n * rows > 6;
    const wb = o.wb, d0 = 0.0008, d1 = o.d1, dh = 0.0018, dc = 0.0014, top = d1 + dh + dc, yc = o.yc, hb = o.hb || 0.0026, y0 = 0.0022;
    const L = (n + (rows > 1 ? 0.5 : 0)) * p + 0.0012, zf = L / 2, zr = -L / 2, zc = (i, row) => zf - 0.0006 - p * (i + 0.5 + (row ? 0.5 : 0));
    const G = (lx, ly) => [lx * ca + ly * sa, -lx * sa + ly * ca + yc];                    // from a bank's own across and up to the engine's
    // one bank, stood upright over the crank, then leant over to +x: block, gasket, head, cover(s), coils, the plate the pipes bolt to
    B.put(o.block, rb(wb, d1 - d0, L, 0, (d0 + d1) / 2, 0));
    B.put('copper', box(wb + 0.0001, 0.00012, L + 0.00006, 0, d1, 0));
    B.put('alu', rb(wb + 0.0002, dh, L, 0, d1 + dh / 2, 0));
    B.put('steel', box(0.0003, dh * 0.72, L - 0.0008, wb / 2 + 0.00015, d1 + dh / 2, 0));
    (rows > 1 ? [wb / 4, -wb / 4] : [0]).forEach((cx, row) => {    // a W's two covers a bank lean apart a little, so its four rows read
      const C = kit(), cw = rows > 1 ? wb / 2 - 0.0005 : wb - 0.0006, tilt = rows > 1 ? (row ? 0.2 : -0.2) : 0;
      C.put('black', box(cw + 0.0002, 0.00014, L - 0.0004, 0, 0, 0));
      C.put(o.cover, rb(cw, dc, L - 0.0006, 0, dc / 2 - 0.00005, 0, 0.00035));
      for (let i = 0; i < n; i++) coil(C, o, 0, dc - 0.00005, zc(i, row));
      B.add(C.m, (g) => g.rotateZ(tilt).translate(cx, d1 + dh + (rows > 1 ? cw * 0.09 : 0), 0));
    });
    if (rows > 1) B.put('alu', prism([[-wb / 2, d1 + dh - 0.0002], [wb / 2, d1 + dh - 0.0002], [wb / 4, d1 + dh + (wb / 2 - 0.0005) * 0.19], [0, d1 + dh + 0.0001], [-wb / 4, d1 + dh + (wb / 2 - 0.0005) * 0.19]], -L / 2 + 0.0002, L / 2 - 0.0002));
    H.add(each(B.m, (g) => g.rotateZ(-a).translate(0, yc, 0)));
    // its exhaust: a pipe from each cylinder, swept down and back into one fat pipe along the block
    const out = [ca, -sa], xc = G(wb / 2, d1 + dh / 2)[0] + (o.reach || 0.0013), yk = yc + (o.drop || 0), rc = o.rc || 0.00072;
    for (let row = 0; row < rows; row++) for (let i = 0; i < n; i++) {
      const [px, py] = G(wb / 2, d1 + dh * (rows > 1 ? (row ? 0.3 : 0.72) : 0.5)), z = zc(i, row);
      H.put(o.header, pipe([[px - out[0] * 0.0002, py - out[1] * 0.0002, z], [px + out[0] * 0.0008, py + out[1] * 0.0008, z], [xc, mix(py, yk, 0.55), z - 0.0005], [xc, yk + 0.0003, z - 0.0013]], 0.0004, rows > 1 ? 5 : 6, many ? 5 : 6));
    }
    H.put(o.header, pipe([[xc, yk, zc(0, 0) - 0.0009], [xc, yk, mix(zf, zr, 0.5)], [xc, yk, zr - 0.0002], [xc - 0.0005, yk - 0.0007, zr - 0.0013]], rc, 8, 6, 1));
    H.put('black', dotX(rc * 0.74, 0, 0, 0, 8).rotateY(PI / 2).rotateX(-0.55).rotateY(0.3).translate(xc - 0.00051, yk - 0.00072, zr - 0.00131));
    // the intake between the banks
    const vf = yc + wb / 2 / sa, [ix, iy] = G(-wb / 2 + 0.0002, d1 + dh * 0.6), [tx, ty] = G(-wb / 2, top);
    let high = ty;
    if (o.intake === 'plenum') {                       // one log with a runner out to each cylinder, the throttle at its front
      const rp = o.rp || 0.0012, yp = o.yp, z1 = zf - 0.0003;
      K.put(o.inMat, log(zr + 0.0008, z1, rp).translate(0, yp, 0));
      mouth(K, rp * 0.62, 0, yp, z1 + 0.0003);
      for (let i = 0; i < n; i++) H.put(o.inMat, pipe([[rp * 0.3, yp + rp * 0.55, zc(i)], [Math.max(rp + 0.0006, ix + 0.0009), yp + rp * 0.45, zc(i)], [ix + 0.0006, mix(yp, iy, 0.5), zc(i)], [ix, iy - 0.0002, zc(i)]], 0.00042, 6, 6));
      high = yp + rp;
    } else if (o.intake === 'airbox') {               // a big box over the valley, two mouths at its front
      const hw = tx - 0.0003, yb = ty - 0.0005, yt = ty + 0.0021, z0 = zr + 0.0008, z1 = zf - 0.0001;
      K.put(o.inMat, prism([[-hw, yb], [hw, yb], [hw + 0.0003, yb + 0.0011], [hw - 0.0009, yt], [-hw + 0.0009, yt], [-hw - 0.0003, yb + 0.0011]], z0, z1, 0.0004));
      K.put('red', box(0.0007, 0.0002, (z1 - z0) * 0.8, 0, yt + 0.00005, (z0 + z1) / 2));
      for (const s of [-1, 1]) mouth(K, 0.00085, s * hw * 0.48, yb + 0.00125, z1 + 0.0002);
      for (let i = 0; i < n; i++) H.put('alu', sweep([[ix + 0.0001, yb + 0.0003, zc(i)], [ix, iy - 0.0002, zc(i)]], 0.00046, 6));
      high = yt + 0.00015;
    } else if (o.intake === 'stacks') {               // a trumpet for each cylinder, in two rows, a fuel rail along each
      const sx = Math.max(ix + 0.0001, 0.00115), hh = o.yt - iy;
      for (let i = 0; i < n; i++) { H.put(o.inMat, stack(hh, 0.00046, sx, iy, zc(i))); H.put('black', turnY([[hh * 0.4, 0.00033], [hh * 0.4, 0]], 7).translate(sx, iy, zc(i))); }
      H.put('alu', box(0.0015, 0.0005, L - 0.0008, sx, iy + 0.0001, 0));
      H.put('red', cylZ(0.00017, L - 0.0012, sx + 0.00085, iy + 0.0008, 0, 5));
      high = o.yt;
    } else {                                          // 'logs': a block between the banks with two logs on it, a throttle on each
      const rp = 0.00115, yb = vf + 0.0004, yp = ty + 0.0003, z0 = zr + 0.0009, z1 = zf - 0.0003, lx = Math.min(tx - rp * 0.7, rp + 0.0003);
      K.put('carbon', rb(lx * 2 + 0.0008, yp - yb, z1 - z0 - 0.0008, 0, (yb + yp) / 2, (z0 + z1) / 2 - 0.0002, 0.0003));
      K.put('red', box(0.0005, 0.0003, (z1 - z0) * 0.7, 0, yp + 0.0001, (z0 + z1) / 2 - 0.0002));
      for (const s of [-1, 1]) { K.put(o.inMat, log(z0, z1, rp).translate(s * lx, yp, 0)); mouth(K, rp * 0.62, s * lx, yp, z1 + 0.0003); }
      high = yp + rp;
    }
    K.add(H.m); K.add(each(H.m, flipX));
    // the middle: the crankcase and sump, the timing cover on the front, the accessories and their belt, the clutch
    K.put(o.block, prism([[-hb, y0], [hb, y0], [hb + 0.0004, yc], [0.001, vf + 0.0002], [-0.001, vf + 0.0002], [-hb - 0.0004, yc]], zr, zf, 0.0002));
    K.put(o.sump || 'black', sump(zr, L, hb * 2 - 0.0008));
    const c1 = G(wb / 2, d1 * 0.62), c2 = G(wb / 2, d1 + dh), c3 = G(-wb / 2, d1 + dh);
    K.put('alu', prism([[-hb, y0 + 0.0001], [hb, y0 + 0.0001], c1, c2, c3, [0, vf], [-c3[0], c3[1]], [-c2[0], c2[1]], [-c1[0], c1[1]]], zf, zf + 0.0005, 0.00015));
    const ax = hb + 0.0012, ay = yc + 0.0028, zb = zf + 0.0014;
    K.put('alu', cylZ(0.001, 0.001, ax, ay, zf + 0.0009, 9), cylZ(0.0007, 0.001, 0, yc + 0.0027, zf + 0.0009, 7));
    K.put('black', cylZ(0.00095, 0.001, -ax, ay, zf + 0.0009, 9));
    K.put('steel', cylZ(0.0007, 0.001, 0, yc, zf + 0.0009, 7), turnZ([[0, 0.00095], [0.0007, 0.00095], [0.0007, 0.0005], [0.00045, 0.0004], [0.00045, 0]], 9).translate(0, yc + 0.0027, zb));
    drive(K, zb, [[0, yc, 0.0016], [ax, ay, 0.00085], [-ax, ay, 0.00085]]);
    K.put(o.filter || 'white', cylX(0.00062, 0.0012, -hb - 0.0004, y0 + 0.0006, zf - 0.0028, 8));
    K.put('steel', cylZ(0.00065, 0.0022, hb + 0.0002, y0 + 0.0003, zr + 0.0009, 7));
    clutch(K, zr, yc, Math.min(yc - 0.0003, 0.0034));
    const xs = xc + rc - 0.0001, an = { sides: [[xs, yk, L * 0.22], [-xs, yk, L * 0.22], [xs, yk, -L * 0.26], [-xs, yk, -L * 0.26]], top: [0, high, 0], crank: [0, yc, zb + 0.0009] };
    const size = seat(K.m, [...an.sides, an.top, an.crank]);
    return Object.assign(K.m, { size, anchors: an });
  };

  // A boxer: two banks lying flat, three cylinders a side with cooling fins, a big fan on top at the front.
  const boxer = (o) => {
    const K = kit(), H = kit(), n = 3, p = 0.003, L = n * p + 0.0012, zf = L / 2, zr = -L / 2, yc = 0.0036, zc = (i) => zf - 0.0006 - p * (i + 0.5);
    K.put('alu', rb(0.0052, 0.005, L, 0, yc + 0.0002, 0, 0.0005), rb(0.004, 0.0046, 0.0004, 0, yc + 0.0002, zf + 0.0002, 0.00012));
    K.put('iron', rb(0.0034, 0.0014, L * 0.72, 0, 0.0007, 0, 0.0003));
    for (let i = 0; i < n; i++) {
      H.put('iron', cylX(0.0012, 0.0032, 0.0042, yc, zc(i), 10));
      H.put('black', turn([[0.0081, 0.00046], [0.00865, 0.00046], [0.00865, 0]], 7).translate(0, yc, zc(i))); H.put(o.coil || 'steel', turn([[0.00865, 0.00025], [0.0089, 0.00025], [0.0089, 0]], 5).translate(0, yc, zc(i)));
      H.put('steel', pipe([[0.0064, yc - 0.0016, zc(i)], [0.0064, yc - 0.0025, zc(i) - 0.0002], [0.006, 0.001, zc(i) - 0.001], [0.0056, 0.0008, zc(i) - 0.0019]], 0.0004, 6, 5));
    }
    for (const x of [0.0031, 0.0038, 0.0045, 0.0052]) H.put('alu', box(0.0002, 0.0033, L - 0.0002, x, yc, 0));
    H.put('alu', rb(0.0016, 0.0037, L, 0.0064, yc, 0));
    H.put('black', box(0.00014, 0.0031, L - 0.0004, 0.0072, yc, 0));
    H.put(o.cover, rb(0.0011, 0.0029, L - 0.0006, 0.0077, yc, 0, 0.00035));
    H.put('steel', pipe([[0.0056, 0.0008, zc(0) - 0.0014], [0.0056, 0.0008, 0], [0.0056, 0.0008, zr - 0.0004], [0.0052, 0.0008, zr - 0.0014]], 0.00064, 8, 6, 1));
    H.put('black', dotX(0.00047, 0, 0, 0, 8).rotateY(PI / 2 + 0.38).translate(0.0052, 0.0008, zr - 0.00141));
    // the intake: a box on top behind the fan, a runner down to each cylinder
    const pz = (zr + 0.0006 + zf - 0.0016) / 2, pl = zf - 0.0022 - zr;
    for (let i = 0; i < n; i++) H.put(o.intake, pipe([[0.0011, 0.0076, pz + (1 - i) * pl * 0.32], [0.003, 0.0082, mix(pz + (1 - i) * pl * 0.32, zc(i), 0.5)], [0.0052, 0.0077, zc(i)], [0.0062, yc + 0.0017, zc(i)]], 0.0004, 6, 6));
    K.add(H.m); K.add(each(H.m, flipX));
    K.put(o.plenum || 'carbon', rb(0.003, 0.0018, pl, 0, 0.0074, pz, 0.0004));
    K.put('red', box(0.0006, 0.0002, pl * 0.7, 0, 0.00835, pz));
    // the fan: a ring, its blades, the pulley in front, the belt down to the crank
    const R = 0.0022, yf = 0.0077, za = zf - 0.0008, zb = zf + 0.0008;
    K.put('carbon', turnZ([[za, 0], [za, R], [zb, R], [zb, R * 0.88], [za + 0.0004, R * 0.88]], 14).translate(0, yf, 0));
    K.put('black', turnZ([[za + 0.0004, R * 0.88], [za + 0.0004, 0]], 14).translate(0, yf, 0));
    for (let k = 0; k < 9; k++) {
      const t = TAU * k / 9, q = (r, dt, z) => [r * Math.cos(t + dt), yf + r * Math.sin(t + dt), z];
      K.put('alu', plate(q(R * 0.3, 0, zb - 0.0003), q(R * 0.84, 0.1, zb - 0.0002), q(R * 0.84, 0.5, za + 0.0006), q(R * 0.3, 0.45, za + 0.0006)));
    }
    K.put('alu', cylZ(R * 0.34, 0.0013, 0, yf, zb - 0.0004, 9));
    K.put('steel', cylZ(0.0006, 0.0009, 0, yc, zf + 0.00075, 7));
    drive(K, zf + 0.001, [[0, yc, 0.0014], [0, yf, 0.0009]]);
    clutch(K, zr, yc, 0.0032);
    const an = { sides: [[0.0081, 0.0022, L * 0.22], [-0.0081, 0.0022, L * 0.22], [0.0081, 0.0022, -L * 0.26], [-0.0081, 0.0022, -L * 0.26]], top: [0, 0.0083, pz], crank: [0, yc, zf + 0.0019] };
    const size = seat(K.m, [...an.sides, an.top, an.crank]);
    return Object.assign(K.m, { size, anchors: an });
  };

  /* ---- turbos ---- */
  // One turbocharger, its shaft along z: the compressor (the cold snail, its mouth and wheel showing) at the front, the turbine (the hot
  // snail) behind it; the flange that bolts to the engine is at the origin, facing -x, and the turbo hangs out to +x of it.
  // lite: 0 all its detail, 1 less (one of two), 2 least (one of four).
  const snail = (o) => {
    const K = kit(), R = o.R, lite = o.lite || 0, sg = [12, 10, 7][lite], vs = [8, 6, 5][lite], arc = [10, 7, 6][lite], nb = [7, 6, 4][lite], X = R * 1.2, Y = R * 0.5, hot = o.hot || 'copper';
    const at = (g) => g.translate(X, Y, 0), ring = (Rr, t, z) => [X + Rr * Math.cos(t), Y + Rr * Math.sin(t), z];
    // the compressor: a pipe wound round the shaft, growing as it goes, then off up and inboard; a hose and a short pipe on its end
    const cp = [], zc = R * 0.62, d = [-0.5, 0.866];
    for (let k = 0; k <= arc; k++) cp.push(ring(R * mix(0.54, 0.66, k / arc), PI / 2 + (PI * 5 / 3) * k / arc, zc));
    const e = ring(R * 0.66, PI / 6, zc), tip = (f, g = 0) => [e[0] + d[0] * R * f - R * g, e[1] + d[1] * R * f, zc];
    cp.push(...(lite > 1 ? [tip(0.6)] : [tip(0.3), tip(0.6)]));
    K.put('alu', sweep(cp, (t) => R * mix(0.12, 0.34, Math.min(1, t * (cp.length - 1) / arc)), vs, lite > 1 ? 0 : 1));
    K.put(o.hose || 'black', sweep([tip(0.5), tip(0.86)], R * 0.39, vs, 2));
    if (lite < 2) {
      K.put('alu', sweep([tip(0.8), tip(1.02), tip(1.24, 0.1), tip(1.36, 0.42)], R * 0.29, vs));
      K.put('black', flipX(dotX(R * 0.29, 0, 0, 0, vs)).rotateZ(-0.36).translate(...tip(1.36, 0.42)));
    }
    // its middle and its mouth: the back plate, a cone up to the mouth, the mouth's lip, the wheel inside
    const zb = R * 0.26, zm = R * 1.3;
    if (lite > 1) { K.put('alu', at(turnZ([[zb, R * 0.3], [zb, R * 0.8], [R * 0.82, R * 0.56], [zm - R * 0.12, R * 0.5]], sg))); K.put(o.ring || 'alu', at(turnZ([[zm - R * 0.12, R * 0.5], [zm, R * 0.5], [zm, R * 0.41], [R * 0.84, R * 0.39]], sg))); } else {
      K.put('alu', at(turnZ([[zb, R * 0.3], [zb, R * 0.8], [zb + R * 0.1, R * 0.8], [R * 0.82, R * 0.56], [R * 0.95, R * 0.5], [zm - R * 0.12, R * 0.5]], sg)), at(turnZ([[zm - R * 0.12, R * 0.41], [R * 0.84, R * 0.39]], sg)));
      K.put(o.ring || 'alu', at(turnZ([[zm - R * 0.12, R * 0.5], [zm, R * 0.5], [zm + R * 0.03, R * 0.455], [zm, R * 0.41], [zm - R * 0.12, R * 0.41]], sg)));
    }
    K.put('black', at(turnZ([[R * 0.84, R * 0.39], [R * 0.84, 0]], sg)));
    K.put(o.nut || 'steel', at(turnZ(lite > 1 ? [[R * 0.84, R * 0.2], [R * 1.16, 0]] : [[R * 0.84, R * 0.2], [R * 1.1, R * 0.1], [R * 1.18, 0]], lite ? 5 : 6)));
    for (let k = 0; k < nb; k++) { const t = TAU * k / nb; K.put('steel', plate(ring(R * 0.12, t, R * 1.1), ring(R * 0.37, t + 0.25, R * 1.08), ring(R * 0.37, t + 0.85, R * 0.86), ring(R * 0.2, t + 0.55, R * 0.86))); }
    // the middle: the bearing housing, its oil feed, the heat shield
    K.put('iron', at(turnZ(lite ? [[-R * 0.3, R * 0.34], [zb, R * 0.34]] : [[-R * 0.26, R * 0.3], [-R * 0.08, R * 0.3], [-R * 0.08, R * 0.42], [R * 0.08, R * 0.42], [R * 0.08, R * 0.3], [zb, R * 0.3]], lite > 1 ? 4 : 8)));
    if (!lite) {
      K.put(o.nut || 'steel', turnY([[0, R * 0.08], [R * 0.22, R * 0.08], [R * 0.22, 0]], 6).translate(X, Y + R * 0.4, 0));
      K.put('steel', at(turnZ([[-R * 0.3, R * 0.5], [-R * 0.3, R * 0.64], [-R * 0.24, R * 0.64], [-R * 0.24, R * 0.3]], sg)));
    }
    // the turbine: in from the flange along the bottom, wound round the shaft, shrinking as it goes; out through the round mouth at the back
    const zt = -R * 0.62, tp = [];
    for (let k = 0; k <= arc; k++) tp.push(ring(R * mix(0.5, 0.42, k / arc), PI * 1.5 + (PI * 5 / 3) * k / arc, zt));
    const feed = (dz, rr) => sweep([[R * 0.08, 0, zt + dz], [X * 0.45, 0, zt + dz * 0.8], [X * 0.8, 0, zt + dz * 0.3], ...tp.slice(0, 2)], rr, vs);
    if (o.split) K.put(hot, feed(R * 0.27, R * 0.25), feed(-R * 0.27, R * 0.25)); else K.put(hot, sweep([[R * 0.08, 0, zt], [X * 0.55, 0, zt]], R * 0.36, vs));
    K.put(o.scroll || hot, sweep(tp, (t) => R * mix(0.36, 0.15, t), vs, 2));
    K.put('iron', box(R * 0.12, R * (o.split ? 0.8 : 0.95), R * (o.split ? 1.3 : 0.95), R * 0.06, 0, zt));
    if (lite < 2) for (const dz of o.split ? [R * 0.27, -R * 0.27] : [0]) K.put('black', flipX(dotX(R * (o.split ? 0.2 : 0.3), 0.00004, 0, zt + dz, 8)));
    const zo = -R * 1.32;
    if (lite) K.put(hot, at(turnZ(lite > 1 ? [[-R, R * 0.33], [zo, R * 0.33], [zo, R * 0.44], [-R * 0.94, R * 0.6], [-R * 0.3, R * 0.6]] : [[-R, R * 0.33], [zo, R * 0.33], [zo, R * 0.45], [-R * 0.98, R * 0.45], [-R * 0.98, R * 0.6], [-R * 0.3, R * 0.6]], sg)));
    else {
      K.put(hot, at(turnZ([[-R, R * 0.33], [zo, R * 0.33]], sg)), at(turnZ([[zo + R * 0.1, R * 0.4], [-R * 0.98, R * 0.4], [-R * 0.98, R * 0.6], [-R * 0.3, R * 0.6]], sg)));
      K.put('steel', at(turnZ([[zo, R * 0.33], [zo, R * 0.47], [zo + R * 0.1, R * 0.47], [zo + R * 0.1, R * 0.4]], sg)), at(turnZ([[-R * 1.24, 0], [-R * 1.18, R * 0.1], [-R, R * 0.14]], 5)));
    }
    K.put(o.core || 'black', at(turnZ([[-R, 0], [-R, R * 0.33]], sg)));
    if (lite < 2) for (let k = 0; k < nb; k++) { const t = TAU * k / nb; K.put('steel', plate(ring(R * 0.1, t, -R * 1.2), ring(R * 0.3, t - 0.25, -R * 1.18), ring(R * 0.3, t - 0.85, -R * 1.02), ring(R * 0.16, t - 0.55, -R * 1.02))); }
    // the wastegate's can on the outboard side, its rod back to the turbine
    K.put(o.can || 'steel', cylZ(R * 0.21, R * 0.36, X + R * 0.9, Y - R * 0.18, R * 0.05, [8, 6, 5][lite]));
    if (lite < 2) K.put('steel', cylZ(R * 0.04, R * 0.6, X + R * 0.9, Y - R * 0.18, -R * 0.42, 4));
    if (!lite) K.put('steel', box(R * 0.24, R * 0.08, R * 0.12, X + R * 0.86, Y - R * 0.18, R * 0.28), box(R * 0.14, R * 0.2, R * 0.1, X + R * 0.86, Y - R * 0.18, -R * 0.72));
    return K.m;
  };
  // A set of turbos on an engine's side anchors (those on its -x side turned over), or with no engine a tidy group standing on y = 0.
  const turbos = (o, slots, an) => {
    const K = kit(), g = o.R * 0.8, zq = o.R * 2, free = [[g, 0, slots.length > 2 ? zq : 0], [-g, 0, slots.length > 2 ? zq : 0], [g, 0, -zq], [-g, 0, -zq]];
    for (const i of slots) { const s = (an ? an.sides : free)[i], m = snail(o); K.add(s[0] < 0 ? each(m, flipX) : m, (q) => q.translate(s[0], s[1], s[2])); }
    if (!an) seat(K.m);
    return K.m;
  };
  // A supercharger: a long ribbed case on the engine's top, a toothed pulley on its snout and a wide belt down to the crank, a scoop on top.
  const blower = (an) => {
    const K = kit(), W = 0.0027, Hc = 0.0034, Lc = 0.0086, zf = Lc / 2, yp = Hc * 0.55;
    const side = (g) => [[-W + 0.0004 - g, -g], [W - 0.0004 + g, -g], [W + g, 0.0005], [W + g, Hc - 0.0009], [W - 0.0008 + g * 0.5, Hc + g], [-W + 0.0008 - g * 0.5, Hc + g], [-W - g, Hc - 0.0009], [-W - g, 0.0005]];
    K.put('alu', prism(side(0), -zf, zf, 0.0002));
    K.put('steel', prism(side(0.00025), zf, zf + 0.0004, 0.0001), prism(side(0.00025), -zf - 0.0004, -zf, 0.0001), box(W * 2 + 0.0008, 0.0004, Lc + 0.0012, 0, -0.0002, 0));
    for (const s of [-1, 1]) for (const y of [0.0009, 0.0016, 0.0023]) K.put('alu', box(0.0003, 0.00024, Lc - 0.0006, s * (W + 0.0001), y, 0));
    for (let k = 0; k < 5; k++) K.put('alu', box(W * 2 - 0.002, 0.00022, 0.0003, 0, Hc + 0.00008, -zf + 0.0009 + k * (Lc - 0.0018) / 4));
    // the scoop: a hat with its mouth forward, three red butterflies in the mouth
    K.put('steel', box(0.0032, 0.0005, 0.0038, 0, Hc + 0.00025, -0.0002));
    K.put('alu', slab([[-0.0026, Hc + 0.0005], [0.002, Hc + 0.0005], [0.0025, Hc + 0.001], [0.0025, Hc + 0.0027], [0.0018, Hc + 0.0031], [-0.0008, Hc + 0.0026], [-0.0026, Hc + 0.0012]], 0.0046, 0.0004));
    K.put('black', box(0.0038, 0.0015, 0.0002, 0, Hc + 0.00185, 0.00252));
    for (const x of [-0.00125, 0, 0.00125]) K.put('red', cylZ(0.00056, 0.00012, x, Hc + 0.00185, 0.00262, 10));
    // the drive: the snout, its pulley, the pulley on the crank, the belt
    const top = an ? an.top : [0, 0, 0], gap = an && an.crank ? an.crank[2] + 0.0002 - (top[2] + zf + 0.0004) : 0.0014, shift = Math.max(0, gap - 0.0022) * 0.75, snout = gap - shift;
    const low = an && an.crank ? [an.crank[0] - top[0], an.crank[1] - top[1] - 0.0004] : [0, -0.0016], zp = zf + 0.0004 + snout, pair = [[low[0], low[1], 0.0012], [0, yp, 0.0013]];
    K.put('steel', cylZ(0.00085, snout, 0, yp, zf + 0.0004 + snout / 2, 8));
    for (const [x, y, r] of pair) K.put('steel', turnZ([[0, r + 0.00022], [0.00012, r + 0.00022], [0.00012, r], [0.00098, r], [0.00098, r + 0.00022], [0.0011, r + 0.00022], [0.0011, r * 0.45], [0.0008, r * 0.4], [0.0008, 0]], 12).translate(x, y, zp));
    K.put('black', prism(hull(pair, 0.00016), zp + 0.00014, zp + 0.00096, 0, [hull(pair, 0)]));
    if (!an) K.put('iron', prism([[-W - 0.0002, -0.0004], [W + 0.0002, -0.0004], [W - 0.0006, -0.003], [-W + 0.0006, -0.003]], -zf + 0.0004, zf - 0.0004, 0.0003));   // with no engine it stands on its manifold
    each(K.m, (g) => g.translate(top[0], top[1] + 0.0004, top[2] + shift));
    if (!an) seat(K.m);
    return K.m;
  };

  /* ---- nitro: bottles lying along z in their cradles, the valve toward +z ---- */
  const bottle = (K, L, r, x, sd, bare) => {
    const yb = r + 0.0008, z0 = -L / 2, z1 = L / 2, at = (g) => g.translate(x, yb, 0), zs = [z0 + L * 0.22, z1 - r * 1.3 - L * 0.1], sg = 10;
    K.put('blue', at(turnZ([[z0, 0], [z0, r * 0.55], [z0 + r * 0.2, r * 0.88], [z0 + r * 0.55, r], [z1 - r * 1.05, r], [z1 - r * 0.62, r * 0.9], [z1 - r * 0.28, r * 0.66], [z1 - r * 0.08, r * 0.4], [z1 + r * 0.15, r * 0.36]], sg)));
    K.put('white', at(turnZ([[-L * 0.1, r + 0.00007], [L * 0.16, r + 0.00007]], sg)));
    for (const z of zs) {                              // a strap and the saddle under it
      K.put('black', at(turnZ([[z - 0.00045, r], [z - 0.00045, r + 0.00015], [z + 0.00045, r + 0.00015], [z + 0.00045, r]], sg)));
      K.put('steel', box(r * 1.8, yb - r * 0.5, 0.0011, x, (yb - r * 0.5) / 2, z), box(r * 2.5, 0.0003, 0.0015, x, 0.00015, z), box(0.0007, 0.0003, 0.0006, x, yb + r + 0.00025, z));
    }
    if (!bare) for (const s of [-1, 1]) K.put('steel', box(0.0004, 0.0004, zs[1] - zs[0], x + s * r * 0.75, 0.0004, (zs[0] + zs[1]) / 2));
    // the valve: collar, body, hand wheel, the outlet on its side, the gauge on top
    const zv = z1 + r * 0.55;
    K.put('steel', at(turnZ([[z1 + r * 0.1, r * 0.4], [z1 + r * 0.4, r * 0.4]], 6)), cylX(r * 0.15, r * 0.6, x + sd * r * 0.5, yb, zv, 5), turnY([[0, r * 0.36], [r * 0.14, r * 0.36], [r * 0.14, r * 0.29]], 8).translate(x, yb + r * 0.72, zv));
    K.put('gold', box(r * 0.56, r * 0.7, r * 0.5, x, yb + r * 0.05, zv), box(r * 0.2, r * 0.36, r * 0.2, x, yb + r * 0.55, zv), cylX(r * 0.22, r * 0.2, x + sd * r * 0.85, yb, zv, 6));
    K.put('red', at(turnZ([[zv + r * 0.3, r * 0.42], [zv + r * 0.6, r * 0.42], [zv + r * 0.6, 0]], 8)), at(turnZ([[zv + r * 0.3, 0], [zv + r * 0.3, r * 0.42]], 8)));
    K.put('white', turnY([[r * 0.14, r * 0.29], [r * 0.14, 0]], 8).translate(x, yb + r * 0.72, zv));
    K.put('black', box(r * 0.05, r * 0.02, r * 0.26, x + r * 0.04, yb + r * 0.875, zv + r * 0.06));
    return [x + sd * r * 0.95, yb, zv];                 // where its line starts
  };
  const nitroSet = (o) => {
    const K = kit(), xs = o.twin ? [o.gap, -o.gap] : [0], outs = xs.map((x, i) => bottle(K, o.L, o.r, x, i ? -1 : 1, o.port));
    if (o.port) {                                     // a rail across the front fed by both bottles, two solenoids on it, a thin line to each of eight jets
      const zr = o.L / 2 + o.r * 1.9 + 0.0012, hw = 0.0052, yr = 0.0022, zn = zr + 0.0042;
      K.put('alu', box(hw * 2, 0.0011, 0.0011, 0, yr, zr));
      for (const s of [-1, 1]) {
        K.put('steel', box(0.0007, yr, 0.0007, s * (hw - 0.0008), yr / 2, zr), box(0.0018, 0.0003, 0.0014, s * (hw - 0.0008), 0.00015, zr), turnY([[0.0016, 0.00045], [0.002, 0.00045], [0.002, 0]], 5).translate(s * 0.0012, yr + 0.0005, zr));
        K.put(s > 0 ? 'blue' : 'red', turnY([[0, 0.00075], [0.0016, 0.00075], [0.0016, 0]], 7).translate(s * 0.0012, yr + 0.0005, zr));
      }
      outs.forEach((q, i) => { const sd = i ? -1 : 1; K.put('steel', pipe([q, [q[0] + sd * 0.0008, q[1] - 0.0002, q[2] + 0.0007], [sd * (hw + 0.0016), yr + 0.0003, zr - 0.0008], [sd * (hw - 0.0003), yr, zr]], 0.0002, 4, 4)); });
      for (let k = 0; k < 8; k++) {
        const x0 = (k - 3.5) * 0.0011, x1 = (k - 3.5) * 0.0019;
        K.put(k % 2 ? 'red' : 'blue', pipe([[x0, yr, zr + 0.0005], [mix(x0, x1, 0.3), yr + 0.0006, zr + 0.0016], [x1, yr - 0.0002, zn - 0.0008], [x1, 0.0011, zn]], 0.00012, 3, 3));
        K.put('gold', turnY([[0.0003, 0.00032], [0.0012, 0.00024], [0.0012, 0]], 4).translate(x1, 0, zn));
      }
      K.put('steel', box(8 * 0.0019 + 0.0006, 0.0003, 0.0011, 0, 0.00015, zn));
    } else outs.forEach((q, i) => {                    // a braided line down from the valve to a fitting on the floor
      const s = i ? -1 : 1;
      K.put('steel', pipe([q, [q[0] + s * 0.0007, q[1] - 0.0002, q[2] + 0.0002], [q[0] + s * 0.0012, 0.0012, q[2] - 0.0012], [q[0] + s * 0.0012, 0.0005, q[2] - 0.0032]], 0.0002, 5, 5));
      K.put('blue', cylZ(0.00034, 0.0008, q[0] + s * 0.0012, 0.0005, q[2] - 0.0034, 6));
    });
    seat(K.m);
    return K.m;
  };

  /* ---- wheels and brakes: the axle along x, the outer face toward +x ---- */
  // A solid with six faces from its eight corners: the four of one end, then the four of the other in the same order.
  const hexa = (c) => {
    const P = [], N = [], mid = [0, 1, 2].map((k) => c.reduce((s, q) => s + q[k], 0) / 8);
    for (const [i, j, k, l] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
      const a = c[i], b = c[j], d = c[k], e = c[l], u = new T3.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), w = new T3.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), n = u.cross(w).normalize();
      const outward = n.x * (a[0] + d[0] - 2 * mid[0]) + n.y * (a[1] + d[1] - 2 * mid[1]) + n.z * (a[2] + d[2] - 2 * mid[2]) > 0;
      if (!outward) n.negate();
      for (const q of outward ? [a, b, d, a, d, e] : [a, d, b, a, e, d]) { P.push(q[0], q[1], q[2]); N.push(n.x, n.y, n.z); }
    }
    return raw(P, N);
  };
  // rim: its radius as a share of the tyre's; wide: a spoke's width at the hub and at the rim; twin: spokes in pairs, this far apart; hub, lip: how far
  // out the hub's face and the spokes' ends sit; round: how round the shoulder; grooves: where across the tread, cut: how wide.
  const WHEELS = {
    stock: { rim: 0.72, face: 'alu', spokes: 5, wide: [0.34, 0.24], hub: 0.46, lip: 0.62, round: 0.4, grooves: [-0.6, 0, 0.6], cut: 0.16 },
    sport: { rim: 0.78, face: 'steel', spokes: 10, wide: [0.11, 0.085], hub: 0.3, lip: 0.66, round: 0.32, grooves: [-0.68, -0.23, 0.23, 0.68], cut: 0.1, fine: true },
    semi: { rim: 0.74, face: 'carbon', spokes: 6, wide: [0.11, 0.09], twin: 0.2, hub: 0.26, lip: 0.6, round: 0.3, grooves: [-0.3, 0.3], cut: 0.07, cap: 'red' },
    hard: { rim: 0.72, face: 'alu', spokes: 8, wide: [0.16, 0.12], hub: 0.3, lip: 0.56, round: 0.26, stripe: 'white', nut: 'steel' },
    medium: { rim: 0.72, face: 'carbon', spokes: 5, wide: [0.12, 0.09], twin: 0.27, hub: 0.3, lip: 0.56, round: 0.26, stripe: 'yellow', nut: 'red' },
    soft: { rim: 0.72, face: 'gold', spokes: 7, wide: [0.1, 0.08], twin: 0.16, hub: 0.28, lip: 0.56, round: 0.26, stripe: 'red', nut: 'red' }
  };
  const wheel = (kind, r = 0.0125, w = 0.013) => {
    const S = WHEELS[kind] || WHEELS.stock, K = kit(), hw = w / 2, rim = r * S.rim, seg = 20;
    // the tyre: bead, sidewall, a rounded shoulder, the tread and its grooves, and down the other side
    const sh = Math.min(hw * S.round, (r - rim) * 0.6), ym = rim + (r - rim) * 0.4, tw = hw - sh, gd = r * 0.045, gw = hw * (S.cut || 0);
    const side = (s) => [[s * hw * 0.82, rim * 0.99], [s * hw, ym], [s * (hw - sh * 0.1), r - sh], [s * (hw - sh * 0.5), r - sh * 0.3], [s * tw, r]];
    const tread = (S.grooves || []).flatMap((f) => S.fine ? [[f * tw - gw / 2, r], [f * tw, r - gd], [f * tw + gw / 2, r]] : [[f * tw - gw / 2, r], [f * tw - gw * 0.2, r - gd], [f * tw + gw * 0.2, r - gd], [f * tw + gw / 2, r]]);
    K.put('black', turn([...side(-1), ...tread, ...side(1).reverse()], seg));
    if (S.stripe) {                                    // a slick's coloured ring round the sidewall
      const [d, c, b] = side(1), e = r * 0.008, q = (u, v, t) => [mix(u[0], v[0], t), mix(u[1], v[1], t)], q0 = q(b, c, 0.12), q1 = q(c, d, 0.42);
      K.put(S.stripe, turn([q0, [q0[0] + e, q0[1]], [c[0] + e, c[1]], [q1[0] + e, q1[1]], q1], seg));
    }
    // the rim: its outer lip, the barrel seen through the spokes, the inner lip
    const xf = hw * S.lip, xh = hw * S.hub, xb = hw * 0.05, rb1 = rim * 0.93;
    K.put(S.face, turn([[hw * 0.84, rim * 1.02], [hw * 0.9, rim * 0.985], [hw * 0.86, rim * 0.945], [xf, rb1], [-hw * 0.84, rb1], [-hw * 0.9, rim * 0.96], [-hw * 0.9, rim], [-hw * 0.8, rim * 1.02]], seg));
    // the spokes, from the hub out to the barrel
    const r0 = rim * 0.2, r1 = rim * 0.945, t = hw * 0.16, pol = (rr, a, x) => [x, rr * Math.cos(a), rr * Math.sin(a)];
    const spoke = (a0, a1) => { const h0 = S.wide[0] * rim / r0 / 2, h1 = S.wide[1] * rim / r1 / 2; return hexa([pol(r0, a0 - h0, xh), pol(r0, a0 + h0, xh), pol(r1, a1 + h1, xf), pol(r1, a1 - h1, xf), pol(r0, a0 - h0, xh - t), pol(r0, a0 + h0, xh - t), pol(r1, a1 + h1, xf - t), pol(r1, a1 - h1, xf - t)]); };
    for (let k = 0; k < S.spokes; k++) { const a = TAU * k / S.spokes; if (S.twin) K.put(S.face, spoke(a - S.twin * 0.22, a - S.twin), spoke(a + S.twin * 0.22, a + S.twin)); else K.put(S.face, spoke(a, a)); }
    // the hub: its face, then five nuts and a cap, or one big nut on the axle's end
    K.put(S.face, turn([[xb, 0], [xb, rim * 0.27], [xh - hw * 0.03, rim * 0.27], [xh + hw * 0.02, rim * 0.23], [xh + hw * 0.02, rim * 0.1]], 12));
    if (S.nut) {
      K.put(S.nut, turn([[xh + hw * 0.02, rim * 0.17], [xh + hw * 0.14, rim * 0.155], [xh + hw * 0.14, rim * 0.09], [xh + hw * 0.06, rim * 0.085]], 6));
      K.put('steel', turn([[xh + hw * 0.06, rim * 0.085], [xh + hw * 0.18, rim * 0.05], [xh + hw * 0.18, 0]], 8));
    } else {
      K.put(S.cap || 'black', turn([[xh + hw * 0.02, rim * 0.11], [xh + hw * 0.07, rim * 0.09], [xh + hw * 0.07, 0]], 10));
      for (let k = 0; k < 5; k++) { const a = TAU * (k + 0.5) / 5; K.put('steel', turn([[xh + hw * 0.02, rim * 0.035], [xh + hw * 0.08, rim * 0.03], [xh + hw * 0.08, 0]], 5).translate(0, rim * 0.175 * Math.cos(a), rim * 0.175 * Math.sin(a))); }
    }
    return Object.assign(K.m, { rim });
  };
  // A drilled, vented disc and its caliper over the top rear, just inboard of the wheel's hub.
  const brake = (r = 0.0125) => {
    const K = kit(), rd = r * 0.57, x0 = -r * 0.14, x1 = -r * 0.05, t = r * 0.03;
    K.put('steel', turn([[x0, rd * 0.5], [x0, rd], [x0 + t, rd], [x0 + t, rd * 0.94], [x1 - t, rd * 0.94], [x1 - t, rd], [x1, rd], [x1, rd * 0.5]], 16));
    K.put('iron', turn([[x0, 0], [x0, rd * 0.54], [x0 + t, rd * 0.54]], 12), turn([[x1 - t, rd * 0.54], [x1, rd * 0.54], [x1, rd * 0.47], [0, rd * 0.42], [0, 0]], 12));
    for (let k = 0; k < 20; k++) { const a = TAU * k / 20, rr = rd * (k % 2 ? 0.66 : 0.84); K.put('black', dotX(r * 0.016, x1 + r * 0.003, rr * Math.cos(a), rr * Math.sin(a), 5)); }
    // the caliper: a red bridge over the disc, two pistons' bumps on its face, its bolts
    const ro = r * 0.652, ri = rd * 0.6, c = 50 * PI / 180, hs = 27 * PI / 180, pt = (rr, f) => [-rr * Math.sin(f), rr * Math.cos(f)], pts = [];
    for (let k = 0; k <= 4; k++) pts.push(pt(ro, c - hs + hs * 2 * k / 4));
    for (let k = 3; k >= 0; k--) pts.push(pt(ri, c - hs * 0.8 + hs * 1.6 * k / 3));
    K.put('red', slab(pts, r * 0.2, r * 0.016).translate(-r * 0.12, 0, 0));
    for (const f of [c - hs * 0.45, c + hs * 0.45]) {
      const q = pt(ro * 0.74, f), b = pt(ro * 0.93, f * 1.0);
      K.put('red', turn([[0, r * 0.075], [r * 0.02, r * 0.065], [r * 0.02, 0]], 8).translate(-r * 0.02, q[1], q[0]));
      K.put('steel', dotX(r * 0.018, -r * 0.016, b[1], b[0], 6));
    }
    return K.m;
  };

  return {
    engine: {
      i4: () => inline(4, { block: 'iron', cover: 'carbon', intake: 'black' }),
      i6: () => inline(6, { block: 'iron', cover: 'alu', intake: 'alu', split: true, ribs: true, coil: 'red' }),
      v6: () => vee(3, { half: 30, pitch: 0.0026, wb: 0.0032, d1: 0.0042, yc: 0.0036, block: 'iron', cover: 'alu', header: 'steel', intake: 'plenum', inMat: 'carbon', yp: 0.0113, rp: 0.0013 }),
      flat6: () => boxer({ cover: 'red', intake: 'alu' }),
      v8: () => vee(4, { half: 45, pitch: 0.0026, wb: 0.0034, d1: 0.0046, yc: 0.0038, block: 'iron', cover: 'red', header: 'steel', intake: 'plenum', inMat: 'alu', yp: 0.0109 }),
      v10: () => vee(5, { half: 36, pitch: 0.0026, wb: 0.0034, d1: 0.0046, yc: 0.0038, block: 'alu', sump: 'iron', cover: 'alu', coil: 'red', header: 'steel', intake: 'airbox', inMat: 'carbon' }),
      v12: () => vee(6, { half: 30, pitch: 0.0026, wb: 0.0033, d1: 0.0046, yc: 0.004, block: 'alu', sump: 'iron', cover: 'carbon', coil: 'gold', header: 'copper', intake: 'stacks', inMat: 'gold', yt: 0.0139 }),
      w16: () => vee(4, { half: 40, pitch: 0.0033, rows: 2, wb: 0.0066, d1: 0.0055, yc: 0.0047, hb: 0.0032, block: 'iron', cover: 'carbon', coil: 'red', header: 'copper', intake: 'logs', inMat: 'alu', rc: 0.0009, filter: 'red' })
    },
    turbo: {
      single: (an) => turbos({ R: 0.0033 }, [0], an),
      scroll: (an) => turbos({ R: 0.004, split: true, ring: 'blue' }, [0], an),
      charger: (an) => blower(an),
      twin: (an) => turbos({ R: 0.003, lite: 1 }, [0, 1], an),
      quad: (an) => turbos({ R: 0.0026, lite: 2, ring: 'gold', nut: 'gold', can: 'gold', scroll: 'glow', core: 'glow' }, [0, 1, 2, 3], an)
    },
    nitro: {
      small: () => nitroSet({ L: 0.012, r: 0.0028 }),
      big: () => nitroSet({ L: 0.021, r: 0.0031 }),
      twin: () => nitroSet({ L: 0.018, r: 0.0029, twin: true, gap: 0.0042 }),
      port: () => nitroSet({ L: 0.015, r: 0.0029, twin: true, gap: 0.0044, port: true })
    },
    wheel, brake
  };
}
